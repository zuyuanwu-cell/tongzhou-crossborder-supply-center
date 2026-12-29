import { Worker } from "node:worker_threads";
import { digest } from "./storage-postgres.js";
import { openProjection, storageUrl } from "./storage-projection.js";
import { storeSchemas } from "./storage-schemas.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import initSqlJs from "sql.js";
import { createPersistScheduler } from "./sqljs-persist-scheduler.js";

function all(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function firstText(...values) {
  return values.map((value) => String(value ?? "").trim()).find(Boolean) || "";
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateKey(value) {
  return firstText(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";
}

export function orderKey(order, index = 0) {
  return [
    firstText(order?.warehouseId, order?.warehouseName),
    firstText(order?.orderId, order?.orderNo, order?.externalOrderNo),
    firstText(order?.lineId, order?.orderItemId, index),
    firstText(order?.sku, order?.countrySku).toUpperCase(),
    firstText(order?.shippedAt, order?.createdAt),
  ].join("::");
}

function orderFromDb(row) {
  try {
    return JSON.parse(row.payload_json || "{}");
  } catch {
    return {};
  }
}

function ledgerFromDb(row) {
  return {
    bizDate: row.biz_date || "",
    timezone: row.timezone || "",
    warehouseId: row.warehouse_id || "",
    warehouseName: row.warehouse_name || "",
    sku: row.sku || "",
    productName: row.product_name || "",
    openingQty: number(row.opening_qty),
    inboundQty: number(row.inbound_qty),
    returnRestockQty: number(row.return_restock_qty),
    transferInQty: number(row.transfer_in_qty),
    transferOutQty: number(row.transfer_out_qty),
    orderOutboundQty: number(row.order_outbound_qty),
    otherOutboundQty: number(row.other_outbound_qty),
    adjustQty: number(row.adjust_qty),
    closingQty: number(row.closing_qty),
    faultyQty: number(row.faulty_qty),
    temporaryQty: number(row.temporary_qty),
    inTransitQty: number(row.in_transit_qty),
    varianceQty: number(row.variance_qty),
    unitCostCny: row.unit_cost_cny === null ? null : number(row.unit_cost_cny),
    inventoryValueCny: number(row.inventory_value_cny),
    costBasis: row.cost_basis || "",
    costEffectiveDate: row.cost_effective_date || "",
    rateEffectiveDate: row.rate_effective_date || "",
    dataFlags: (() => { try { return JSON.parse(row.data_flags_json || "[]"); } catch { return []; } })(),
    updatedAt: row.updated_at || "",
  };
}

export async function initInventoryLedgerStore(dbPath, legacyOrderPayload = {}) {
  const url = storageUrl("ledger", dbPath);
  const SQL = await initSqlJs();
  mkdirSync(dirname(dbPath), { recursive: true });
  // The first cutover can reuse the exact, migration-verified SQLite image.
  // Subsequent starts always hydrate from PostgreSQL after outbox replay.
  const bootstrap = url && !existsSync(dbPath + ".pg-log") ? readFileSync(dbPath) : null;
  const fingerprint = bootstrap && digest(bootstrap);
  const db = bootstrap ? new SQL.Database(bootstrap) :
    !url && existsSync(dbPath) ? new SQL.Database(readFileSync(dbPath)) : new SQL.Database();
  const orderQueryCache = new Map();
  const orderQueryCacheLimit = 2;

  let orderRevision = 0;
  function invalidateOrderQueryCache() {
    orderRevision++;
    orderQueryCache.clear();
  }

  function cacheOrderQuery(key, rows) {
    orderQueryCache.delete(key);
    orderQueryCache.set(key, rows);
    while (orderQueryCache.size > orderQueryCacheLimit) orderQueryCache.delete(orderQueryCache.keys().next().value);
    return rows;
  }

  db.run(storeSchemas.ledger.sql);

  const projection = url ? await openProjection(db, dbPath, "ledger", url, fingerprint) : null;

  function persistNow() {
    if (projection) throw Error("PostgreSQL projection cannot be exported directly");
    writeFileSync(dbPath, Buffer.from(db.export()));
  }
  // 合并写盘：30 秒内的多次改动只整库写一次；退出、备份前会立即写完（见 sqljs-persist-scheduler.js）。
  const persistScheduler = createPersistScheduler({ name: "inventory-ledger", persistNow, delayMs: 30000 });
  function persist() {
    if (!projection) persistScheduler.request();
  }

  function setMeta(key, value) {
    db.run("INSERT OR REPLACE INTO inventory_ledger_meta (key, value) VALUES (?, ?)", [key, typeof value === "string" ? value : JSON.stringify(value)]);
  }

  function getMeta(key) {
    return all(db, "SELECT value FROM inventory_ledger_meta WHERE key = ?", [key])[0]?.value || "";
  }

  function insertOrderRows(rows, updatedAt = new Date().toISOString(), positions = null) {
    const statement = db.prepare(`INSERT INTO warehouse_orders
      (order_key, warehouse_id, sku, ship_date, quantity, order_no, line_id, payload_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(order_key) DO UPDATE SET warehouse_id=excluded.warehouse_id,sku=excluded.sku,
        ship_date=excluded.ship_date,quantity=excluded.quantity,order_no=excluded.order_no,line_id=excluded.line_id,
        payload_json=excluded.payload_json,updated_at=excluded.updated_at
      WHERE warehouse_orders.payload_json IS NOT excluded.payload_json OR warehouse_orders.line_id IS NOT excluded.line_id`);
    try {
      rows.forEach((order, offset) => {
        const index = positions ? positions[offset] : offset;
        statement.run([
          orderKey(order, index),
          firstText(order?.warehouseId, order?.warehouseName),
          firstText(order?.sku, order?.countrySku).toUpperCase(),
          dateKey(order?.shippedAt || order?.createdAt),
          number(order?.quantity || order?.shippedQty),
          firstText(order?.orderNo, order?.orderId, order?.externalOrderNo),
          firstText(order?.lineId, order?.orderItemId, index),
          JSON.stringify(order || {}),
          updatedAt,
        ]);
      });
    } finally {
      statement.free();
    }
  }

  function upsertOrders(orders, { persist: shouldPersist = true } = {}) {
    const rows = Array.isArray(orders) ? orders : [];
    const updatedAt = new Date().toISOString();
    db.run("BEGIN TRANSACTION");
    try {
      insertOrderRows(rows, updatedAt);
      setMeta("ordersUpdatedAt", updatedAt);
      if (projection) projection.commit();
      else db.run("COMMIT");
      invalidateOrderQueryCache();
      if (shouldPersist) persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    return rows.length;
  }

  function replaceAllOrders(orders, metadata = {}, { persist: shouldPersist = true } = {}) {
    const rows = Array.isArray(orders) ? orders : [];
    const updatedAt = new Date().toISOString();
    db.run("BEGIN TRANSACTION");
    try {
      // Preserve unchanged rows. Rewriting every order for a one-row correction would
      // make the outbox and memory demand proportional to the entire order history.
      db.run("DELETE FROM warehouse_orders WHERE order_key NOT IN (SELECT value FROM json_each(?))",
        [JSON.stringify(rows.map((order, index) => orderKey(order, index)))]);
      insertOrderRows(rows, updatedAt);
      setMeta("ordersUpdatedAt", updatedAt);
      setMeta("orderSyncMetadata", metadata);
      if (projection) projection.commit();
      else db.run("COMMIT");
      invalidateOrderQueryCache();
      if (shouldPersist) persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
  }

  async function syncOrderFile(snapshotPath, metadata, isCurrent) {
    if (!projection) throw Error("PostgreSQL required for background comparison");
    const revision = orderRevision;
    await projection.drain();
    const diff = await new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./order-delta-worker.js", import.meta.url), { workerData: { snapshotPath, dbPath } });
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => reject(Error("Order comparison exited without a result")));
    });
    // A later write always wins. No SQLite transaction is held across an await.
    if (!isCurrent()) return null;
    if (revision !== orderRevision) throw Error("Order projection changed during comparison");
    const at = new Date().toISOString();
    db.run("BEGIN");
    try {
      if (diff.remove.length) db.run("DELETE FROM warehouse_orders WHERE order_key IN (SELECT value FROM json_each(?))", [JSON.stringify(diff.remove)]);
      insertOrderRows(diff.rows, at, diff.positions);
      setMeta("ordersUpdatedAt", at);
      setMeta("orderSyncMetadata", metadata);
      projection.commit();
      invalidateOrderQueryCache();
    } catch (error) { db.run("ROLLBACK"); throw error; }
    return { version:diff.version, upserted:diff.rows.length, removed:diff.remove.length };
  }

  function replaceWarehouseOrders(warehouseIds, orders, { persist: shouldPersist = true } = {}) {
    const ids = [...new Set((Array.isArray(warehouseIds) ? warehouseIds : []).map((value) => firstText(value)).filter(Boolean))];
    db.run("BEGIN TRANSACTION");
    try {
      for (const warehouseId of ids) db.run("DELETE FROM warehouse_orders WHERE warehouse_id = ?", [warehouseId]);
      insertOrderRows(Array.isArray(orders) ? orders : []);
      if (projection) projection.commit();
      else db.run("COMMIT");
      invalidateOrderQueryCache();
      if (shouldPersist) persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
  }

  // Close every statement before yielding. sql.js exports during a background
  // flush invalidate open statements. Only read dates present in the ledger.
  function* comparisonBatches({ from, to, warehouseIds }) {
    const scope = warehouseIds.length ? " AND warehouse_id IN (SELECT value FROM json_each(?))" : "";
    const ids = warehouseIds.length ? [JSON.stringify(warehouseIds)] : [];
    const days = all(db, `SELECT DISTINCT ship_date FROM warehouse_orders
      WHERE ship_date BETWEEN ? AND ?${scope} ORDER BY ship_date`, [from, to, ...ids]);
    for (const { ship_date } of days) {
      const rows = all(db, `SELECT payload_json FROM warehouse_orders
        WHERE ship_date = ?${scope} ORDER BY warehouse_id, order_key`, [ship_date, ...ids]);
      for (let offset = 0; offset < rows.length; offset += 1500) {
        yield rows.slice(offset, offset + 1500).map(row => row.payload_json);
      }
    }
  }

  function orderQuery({ warehouseIds = [], warehouseId = "", sku = "", from = "", to = "", fromExclusive = "" } = {}) {
    const clauses = [];
    const params = [];
    const ids = [...new Set([warehouseId, ...(Array.isArray(warehouseIds) ? warehouseIds : [])].map((value) => firstText(value)).filter(Boolean))];
    if (ids.length) {
      clauses.push(`warehouse_id IN (${ids.map(() => "?").join(", ")})`);
      params.push(...ids);
    }
    if (sku) {
      clauses.push("sku = ?");
      params.push(firstText(sku).toUpperCase());
    }
    if (fromExclusive) {
      clauses.push("ship_date > ?");
      params.push(dateKey(fromExclusive));
    } else if (from) {
      clauses.push("ship_date >= ?");
      params.push(dateKey(from));
    }
    if (to) {
      clauses.push("ship_date <= ?");
      params.push(dateKey(to));
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return { sql:`SELECT payload_json FROM warehouse_orders ${where} ORDER BY ship_date ASC, warehouse_id ASC, order_key ASC`, params };
  }

  function listOrders(filters) {
    const { sql, params } = orderQuery(filters);
    const cacheKey = JSON.stringify([sql, params]);
    const cached = orderQueryCache.get(cacheKey);
    if (cached) {
      orderQueryCache.delete(cacheKey);
      orderQueryCache.set(cacheKey, cached);
      return cached;
    }
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) rows.push(orderFromDb({ payload_json: statement.get()[0] }));
      return cacheOrderQuery(cacheKey, rows);
    } finally {
      statement.free();
    }
  }

  function upsertDailyLedger(rows, { persist: shouldPersist = true } = {}) {
    const statement = db.prepare(`INSERT OR REPLACE INTO inventory_daily_ledger (
      biz_date, timezone, warehouse_id, warehouse_name, sku, product_name,
      opening_qty, inbound_qty, return_restock_qty, transfer_in_qty, transfer_out_qty,
      order_outbound_qty, other_outbound_qty, adjust_qty, closing_qty, faulty_qty,
      temporary_qty, in_transit_qty, variance_qty, unit_cost_cny, inventory_value_cny,
      cost_basis, cost_effective_date, rate_effective_date, data_flags_json, updated_at
    ) VALUES (${Array.from({ length: 26 }, () => "?").join(", ")})`);
    const updatedAt = new Date().toISOString();
    db.run("BEGIN TRANSACTION");
    try {
      for (const row of Array.isArray(rows) ? rows : []) statement.run([
        row.bizDate, row.timezone || "Asia/Shanghai", row.warehouseId, row.warehouseName || "", firstText(row.sku).toUpperCase(), row.productName || "",
        number(row.openingQty), number(row.inboundQty), number(row.returnRestockQty), number(row.transferInQty), number(row.transferOutQty),
        number(row.orderOutboundQty), number(row.otherOutboundQty), number(row.adjustQty), number(row.closingQty), number(row.faultyQty),
        number(row.temporaryQty), number(row.inTransitQty), number(row.varianceQty), row.unitCostCny === null || row.unitCostCny === undefined ? null : number(row.unitCostCny), number(row.inventoryValueCny),
        row.costBasis || "", row.costEffectiveDate || "", row.rateEffectiveDate || "", JSON.stringify(row.dataFlags || []), updatedAt,
      ]);
      setMeta("ledgerUpdatedAt", updatedAt);
      if (projection) projection.commit();
      else db.run("COMMIT");
      if (shouldPersist) persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    } finally {
      statement.free();
    }
  }

  function ledgerQuery({ from = "", to = "", warehouseId = "", sku = "", timezone = "", dates = [], warehouseIds = [] } = {}) {
    const clauses = [];
    const params = [];
    for (const [column, value] of [["biz_date >=", from], ["biz_date <=", to], ["warehouse_id =", warehouseId], ["sku =", sku ? firstText(sku).toUpperCase() : ""], ["timezone =", timezone]]) {
      if (!value) continue;
      clauses.push(`${column} ?`);
      params.push(value);
    }
    for (const [column, values] of [["biz_date", dates], ["warehouse_id", warehouseIds]]) {
      if (!values.length) continue;
      clauses.push(`${column} IN (${values.map(() => "?").join(",")})`);
      params.push(...values);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    return { sql:`SELECT * FROM inventory_daily_ledger ${where} ORDER BY biz_date ASC, warehouse_id ASC, sku ASC`, params };
  }

  function listDailyLedger(filters) {
    const { sql, params } = ledgerQuery(filters);
    return all(db, sql, params).map(ledgerFromDb);
  }

  async function readRows(query, filters, convert, local) {
    if (!projection) return local(filters);
    const { sql, params } = query(filters);
    let i = 0;
    const result = await projection.read(sql.replaceAll("?", () => "$" + (++i)), params);
    const output = [];
    for (let j = 0; j < result.length; j++) {
      if (j && j % 2000 === 0) await new Promise(resolve => setImmediate(resolve));
      output.push(convert(result[j]));
    }
    return output;
  }

  function listDailyLedgerDates({ from, timezone, warehouseIds }) {
    if (!warehouseIds.length) return [];
    return all(db, `SELECT DISTINCT biz_date FROM inventory_daily_ledger
      WHERE biz_date >= ? AND timezone = ? AND warehouse_id IN (${warehouseIds.map(() => "?").join(",")}) ORDER BY biz_date`,
    [from, timezone, ...warehouseIds]).map((row) => row.biz_date);
  }

  function getDailyLedgerCoverage({ warehouseIds = [], skus = [], timezone = "" } = {}) {
    const clauses = [];
    const params = [];
    const scopedWarehouseIds = [...new Set((Array.isArray(warehouseIds) ? warehouseIds : []).map((warehouseId) => firstText(warehouseId)).filter(Boolean))];
    const scopedSkus = [...new Set((Array.isArray(skus) ? skus : []).map((sku) => firstText(sku).toUpperCase()).filter(Boolean))];
    if (timezone) {
      clauses.push("timezone = ?");
      params.push(timezone);
    }
    if (scopedWarehouseIds.length) {
      clauses.push(`warehouse_id IN (${scopedWarehouseIds.map(() => "?").join(", ")})`);
      params.push(...scopedWarehouseIds);
    }
    if (scopedSkus.length) {
      clauses.push(`sku IN (${scopedSkus.map(() => "?").join(", ")})`);
      params.push(...scopedSkus);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const row = all(db, `SELECT MIN(biz_date) AS from_date, MAX(biz_date) AS to_date, COUNT(*) AS row_count FROM inventory_daily_ledger ${where}`, params)[0] || {};
    return { from: row.from_date || "", to: row.to_date || "", rowCount: number(row.row_count) };
  }

  function aggregateDailyLedger(filters = {}) {
    const rows = listDailyLedger(filters);
    const fields = ["openingQty", "inboundQty", "returnRestockQty", "transferInQty", "transferOutQty", "orderOutboundQty", "otherOutboundQty", "adjustQty", "closingQty", "faultyQty", "temporaryQty", "inTransitQty", "varianceQty", "inventoryValueCny"];
    return fields.reduce((summary, field) => ({ ...summary, [field]: rows.reduce((sum, row) => sum + number(row[field]), 0) }), { rowCount: rows.length });
  }

  function listIndexes() {
    return all(db, "SELECT name, tbl_name AS tableName, sql FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC");
  }

  const existingOrderCount = number(all(db, "SELECT COUNT(*) AS count FROM warehouse_orders")[0]?.count);
  if (!projection && !existingOrderCount && Array.isArray(legacyOrderPayload?.orders) && legacyOrderPayload.orders.length) {
    upsertOrders(legacyOrderPayload.orders, { persist: false });
    setMeta("orderSyncMetadata", { ...legacyOrderPayload, orders: undefined });
  }
  if (!projection) persistNow();

  return {
    close: () => { db.close(); return projection?.close(); }, flush: () => projection ? projection.drain() : persistScheduler.flush(),
    dbPath,
    aggregateDailyLedger,
    getDailyLedgerCoverage,
    getMeta,
    listDailyLedger,
    readDailyLedger: filters => readRows(ledgerQuery, filters, ledgerFromDb, listDailyLedger),
    readOrders: filters => readRows(orderQuery, filters, orderFromDb, listOrders),
    listDailyLedgerDates,
    listIndexes,
    comparisonBatches,
    listOrders,
    persist,
    replaceAllOrders,
    syncOrderFile: projection ? syncOrderFile : null,
    replaceWarehouseOrders,
    upsertDailyLedger,
    upsertOrders,
  };
}
