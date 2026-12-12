import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import initSqlJs from "sql.js";
import { dateKeyInTimezone } from "./date-time.js";
import { openingBasisForDate, openingSnapshotTimezone } from "./opening-inventory-snapshot.js";

export const firstValuationMonth = "2026-01";
const optionalQuantities = ["waitInQty", "inTransitQty", "faultyQty", "temporaryQty"];
const rowKey = (row) => JSON.stringify([row.warehouseId, row.sku]);
const qty = (value) => value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
const cents = (value) => Math.round((value + Number.EPSILON) * 100);
const sumKnown = (rows, key) => rows.length && rows.every((row) => row[key] !== null)
  ? rows.reduce((sum, row) => sum + row[key], 0) : null;

export function shiftValuationMonth(month, offset) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function valuationMonthBoundary(month) {
  const date = shiftValuationMonth(month, 1) + "-01";
  return {
    date,
    costDate: new Date(Date.parse(date + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10),
    basis: openingBasisForDate(date),
  };
}

function selectedCost(valuation, recorded, earlier, capture, boundary, today, refreshEstimate) {
  const effective = (cost) => cost?.unitCostCny > 0 && cost.costBasis.startsWith("effective_dated_");
  const direct = (cost) => cost?.unitCostCny > 0 && cost.costBasis === "current_direct_price";
  // The Russian weighted-cost scope keeps its own mandatory basis.
  if (valuation.costBasis === "effective_dated_warehouse_cost" || valuation.requiresWarehouseCost) {
    if (effective(valuation)) return { ...valuation, reliability: "confirmed", costEvidence: "历史仓库成本版本" };
    if (recorded?.costBasis === "effective_dated_warehouse_cost" && effective(recorded)) return { ...recorded, reliability: "confirmed", costEvidence: "日结台账" };
    return { ...valuation, reliability: "missing" };
  }
  if (effective(valuation)) return { ...valuation, reliability: "confirmed", costEvidence: "历史补录成本版本" };
  if (effective(recorded)) return { ...recorded, reliability: "confirmed", costEvidence: "日结台账" };
  if (effective(earlier) || (direct(earlier) && earlier.reliability === "confirmed")) return earlier;
  if (direct(recorded) && recorded.updatedAt && Date.parse(recorded.updatedAt) <= Date.parse(capture.capturedAt)) {
    return { ...recorded, reliability: "confirmed", costEvidence: "日结台账" };
  }
  if (!refreshEstimate && direct(earlier) && earlier.reliability === "estimated") return earlier;
  if (direct(valuation)) {
    const contemporary = boundary.basis === "formal" && today === boundary.date;
    return { ...valuation, reliability: contemporary ? "confirmed" : "estimated", costEvidence: contemporary ? "月结采集日直营供货价" : "当前商品资料" };
  }
  return { ...valuation, unitCostCny: null, reliability: "missing" };
}

export function buildMonthlyValuation({ month, warehouses, captures, ledgerRows, previousRows = [], costFor, now, refreshEstimate = false }) {
  const boundary = valuationMonthBoundary(month);
  const today = dateKeyInTimezone(now, openingSnapshotTimezone);
  const historical = new Map(ledgerRows.map((row) => [rowKey({ ...row, sku: String(row.sku).toUpperCase() }), row]));
  const frozen = new Map(previousRows.map((row) => [rowKey(row), row]));
  const rows = [];
  const coverage = [];
  for (const warehouse of warehouses) {
    const { id: warehouseId, label: warehouseName, country } = warehouse;
    const capture = captures.get(warehouseId);
    const buckets = new Map();
    let valid = Boolean(capture);
    for (const item of capture?.rows || []) {
      const sku = String(item.sku || item.countrySku || "").trim().toUpperCase();
      const availableQty = qty(item.availableQty);
      const lockedQty = qty(item.lockedQty);
      if (!sku || availableQty === null || lockedQty === null) {
        valid = false;
        continue;
      }
      const initial = { ...item, warehouseId, warehouseName, country, sku, availableQty, lockedQty };
      for (const key of optionalQuantities) initial[key] = qty(item[key]);
      const row = buckets.get(sku);
      if (row) {
        row.availableQty += availableQty;
        row.lockedQty += lockedQty;
        for (const key of optionalQuantities) row[key] = sumKnown([row, initial], key);
      } else {
        buckets.set(sku, initial);
      }
    }
    const start = rows.length;
    if (valid) for (const item of [...buckets.values()].sort((a, b) => a.sku.localeCompare(b.sku))) {
      const key = rowKey(item);
      const valuation = costFor({ ...item, warehouseCode: item.warehouseCode || warehouse.warehouseCode }, boundary.costDate);
      const prior = frozen.get(key);
      const cost = selectedCost(valuation, historical.get(key), prior?.capturedAt === capture.capturedAt ? prior : null, capture, boundary, today, refreshEstimate);
      const onHandQty = item.availableQty + item.lockedQty;
      const valueCents = onHandQty === 0 ? 0 : cost.unitCostCny == null ? null : cents(onHandQty * cost.unitCostCny);
      const transitValueCents = item.inTransitQty === 0 ? 0 : (item.inTransitQty == null || cost.unitCostCny == null) ? null : cents(item.inTransitQty * cost.unitCostCny);
      rows.push({
        warehouseId, warehouseName, country, sku: item.sku, productName: item.productName || cost.product?.title || item.sku,
        availableQty: item.availableQty, lockedQty: item.lockedQty, onHandQty,
        ...Object.fromEntries(optionalQuantities.map((field) => [field, item[field]])),
        valueCents, transitValueCents, unitCostCny: cost.unitCostCny, reliability: cost.reliability,
        costBasis: cost.costBasis || "missing", costEffectiveDate: cost.costEffectiveDate || "", rateEffectiveDate: cost.rateEffectiveDate || "",
        currency: cost.currency || "", foreignUnitCost: cost.foreignUnitCost ?? (cost.currency === "CNY" ? cost.unitCostCny : null), rateToCny: cost.rateToCny ?? null,
        providerWarehouseCode: item.providerWarehouseCode || warehouse.warehouseCode || "",
        costEvidence: cost.costEvidence || "",
        costRevision: cost.warehouseCost?.effectiveAt || cost.supplemental?.updatedAt || cost.updatedAt || cost.costRevision || "",
        capturedAt: capture.capturedAt, source: capture.source || (boundary.basis === "formal" ? "北京时间 03:00 正式快照" : "库存快照存档"),
      });
    }
    coverage.push({
      warehouseId, warehouseName, country, warehouseCode: warehouse.warehouseCode || "", known: valid,
      capturedAt: capture?.capturedAt || "", source: valid ? rows[start]?.source || (boundary.basis === "formal" ? "北京时间 03:00 正式快照" : "库存快照存档") : "",
      ...summarizeValuation(rows.slice(start), valid),
    });
  }
  return { month, boundary, warehouses: coverage, rows };
}

export function summarizeValuation(rows, covered) {
  const unknown = rows.filter((row) => row.onHandQty > 0 && row.reliability === "missing");
  const estimated = rows.filter((row) => row.onHandQty > 0 && row.reliability === "estimated");
  const confirmed = rows.filter((row) => row.onHandQty > 0 && row.reliability === "confirmed");
  const complete = covered && !unknown.length && !estimated.length;
  const aggregate = (key) => covered && !rows.length ? 0 : sumKnown(rows, key);
  return {
    complete, rowCount: rows.length, missingCostCount: unknown.length, estimatedCostCount: estimated.length,
    onHandQty: covered ? aggregate("onHandQty") : null, knownQty: confirmed.reduce((sum, row) => sum + row.onHandQty, 0),
    confirmedCents: confirmed.length || complete ? confirmed.reduce((sum, row) => sum + row.valueCents, 0) : null,
    estimatedCents: estimated.length ? estimated.reduce((sum, row) => sum + row.valueCents, 0) : null,
    valueCents: complete ? aggregate("valueCents") : null,
    transitValueCents: rows.some((row) => row.inTransitQty > 0 && row.reliability !== "confirmed") || !covered ? null : aggregate("transitValueCents"),
    ...Object.fromEntries(optionalQuantities.map((key) => [key, covered ? aggregate(key) : null])),
  };
}

export function compareValuations(current, previous, currentWarehouses, previousWarehouses) {
  const currentIds = new Set(currentWarehouses.filter((item) => item.known).map((item) => item.warehouseId));
  const previousIds = new Set(previousWarehouses.filter((item) => item.known).map((item) => item.warehouseId));
  const before = new Map(previous.map((row) => [rowKey(row), row]));
  const after = new Map(current.map((row) => [rowKey(row), row]));
  return [...new Set([...after.keys(), ...before.keys()])].map((key) => {
    const end = after.get(key) || null;
    const start = before.get(key) || null;
    const item = end || start;
    const baselineKnown = previousIds.has(item.warehouseId);
    const endKnown = currentIds.has(item.warehouseId);
    const startQty = start?.onHandQty ?? (baselineKnown ? 0 : null);
    const endQty = end?.onHandQty ?? (endKnown ? 0 : null);
    const knownValue = (row, quantity) => quantity === 0 ? 0 : row?.reliability === "confirmed" ? row.valueCents : null;
    const startValue = knownValue(start, startQty);
    const endValue = knownValue(end, endQty);
    const changeCents = startValue === null || endValue === null ? null : endValue - startValue;
    const basis = startQty > 0 ? start?.unitCostCny : end?.unitCostCny;
    const quantityCents = changeCents === null ? null : cents((endQty - startQty) * (basis || 0));
    return {
      warehouseId: item.warehouseId, warehouseName: item.warehouseName, country: item.country, sku: item.sku, productName: item.productName,
      current: end, previous: start, startQty, endQty, startValue, endValue, changeCents, quantityCents,
      priceCents: changeCents === null ? null : changeCents - quantityCents,
    };
  }).sort((a, b) => Math.abs(b.changeCents ?? 0) - Math.abs(a.changeCents ?? 0) || a.sku.localeCompare(b.sku));
}

export async function initMonthlyValuationStore(path) {
  const SQL = await initSqlJs();
  let db = existsSync(path) ? new SQL.Database(readFileSync(path)) : new SQL.Database();
  function setup() {
    db.run(`
    CREATE TABLE IF NOT EXISTS valuation_versions (
      id TEXT PRIMARY KEY, month TEXT NOT NULL, version INTEGER NOT NULL, fingerprint TEXT NOT NULL,
      status TEXT NOT NULL, generated_at TEXT NOT NULL, confirmed_at TEXT NOT NULL DEFAULT '',
      confirmed_by TEXT NOT NULL DEFAULT '', confirmed_by_id TEXT NOT NULL DEFAULT '', previous_id TEXT, reason TEXT NOT NULL DEFAULT '',
      snapshot TEXT NOT NULL, UNIQUE(month, version)
    );
    CREATE INDEX IF NOT EXISTS valuation_versions_month ON valuation_versions(month, status, version DESC);
    CREATE TABLE IF NOT EXISTS valuation_rows (
      version_id TEXT NOT NULL, warehouse_id TEXT NOT NULL, sku TEXT NOT NULL, name TEXT NOT NULL,
      payload TEXT NOT NULL, PRIMARY KEY(version_id, warehouse_id, sku)
    );
    `);
  }
  setup();
  const all = (sql, params = []) => {
    const statement = db.prepare(sql, params);
    try {
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally { statement.free(); }
  };
  const parse = (row) => row && ({
    id: row.id, month: row.month, version: row.version, status: row.status, fingerprint: row.fingerprint,
    generatedAt: row.generated_at, confirmedAt: row.confirmed_at, confirmedBy: row.confirmed_by, confirmedById: row.confirmed_by_id,
    previousId: row.previous_id, reason: row.reason, ...JSON.parse(row.snapshot),
  });
  function write(run) {
    const temporary = path + ".tmp";
    db.run("BEGIN");
    try {
      const result = run();
      db.run("COMMIT");
      try {
        writeFileSync(temporary, db.export());
        renameSync(temporary, path);
      } catch (error) {
        // Restore the in-memory view to the durable state when publishing fails.
        rmSync(temporary, { force: true });
        const persisted = existsSync(path) ? new SQL.Database(readFileSync(path)) : new SQL.Database();
        db.close();
        db = persisted;
        setup();
        throw error;
      }
      return result;
    } catch (error) {
      try { db.run("ROLLBACK"); } catch {}
      throw error;
    }
  }
  const get = (id) => parse(all("SELECT * FROM valuation_versions WHERE id = ?", [id])[0]);
  const versions = (month) => all("SELECT * FROM valuation_versions WHERE month = ? ORDER BY version DESC", [month]).map(parse);
  const preferred = (month) => {
    const options = versions(month);
    return options.find((row) => row.status === "confirmed") || options[0] || null;
  };
  let historicalWarehouses = null;
  function warehouses() {
    historicalWarehouses ??= [...new Map(all("SELECT snapshot FROM valuation_versions ORDER BY month, version")
      .flatMap((row) => JSON.parse(row.snapshot).warehouses)
      .map((row) => [row.warehouseId, row])).values()];
    return historicalWarehouses;
  }

  function listRows(id, { warehouseIds, skus = [], keyword = "" } = {}) {
    if (!id || warehouseIds?.length === 0) return [];
    const clauses = ["version_id = ?"];
    const params = [id];
    for (const [field, values] of [["warehouse_id", warehouseIds], ["sku", skus]]) {
      if (!values?.length) continue;
      clauses.push(field + " IN (" + values.map(() => "?").join(",") + ")");
      params.push(...values);
    }
    if (keyword) {
      clauses.push("(instr(lower(sku), ?) OR instr(lower(name), ?))");
      params.push(keyword, keyword);
    }
    return all("SELECT payload FROM valuation_rows WHERE " + clauses.join(" AND "), params).map((row) => JSON.parse(row.payload));
  }

  function save({ rows, month, ...snapshot }, { previousId = null, generatedAt = new Date().toISOString(), reason = "" } = {}) {
    const latest = versions(month)[0];
    const fingerprint = createHash("sha256").update(JSON.stringify([snapshot, rows, previousId])).digest("hex");
    if (latest?.fingerprint === fingerprint) return latest;
    historicalWarehouses = null;
    const id = randomUUID();
    return write(() => {
      db.run("INSERT INTO valuation_versions (id, month, version, fingerprint, status, generated_at, previous_id, reason, snapshot) VALUES (?,?,?,?,?,?,?,?,?)",
        [id, month, (latest?.version || 0) + 1, fingerprint, "draft", generatedAt, previousId, reason, JSON.stringify(snapshot)]);
      const statement = db.prepare("INSERT INTO valuation_rows VALUES (?,?,?,?,?)");
      try {
        for (const row of rows) statement.run([id, row.warehouseId, row.sku, row.productName, JSON.stringify(row)]);
      } finally { statement.free(); }
      return get(id);
    });
  }

  function confirm(id, actor, now, actorId) {
    const current = get(id);
    if (!current || current.status !== "draft" || current.id !== versions(current.month)[0]?.id ||
      !current.warehouses.length || current.warehouses.some((warehouse) => !warehouse.complete)) return null;
    return write(() => {
      db.run("UPDATE valuation_versions SET status = 'confirmed', confirmed_at = ?, confirmed_by = ?, confirmed_by_id = ? WHERE id = ?", [now, actor, actorId || "", id]);
      return get(id);
    });
  }

  return { save, get, versions, preferred, listRows, warehouses, confirm };
}
