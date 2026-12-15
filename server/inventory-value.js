import { buildPerformanceProductLookup, normalizedCountryKey } from "./performance-analytics.js";

function text(value) {
  return String(value ?? "").trim();
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((number(value) + Number.EPSILON) * factor) / factor;
}

export function normalizeInventoryValueEffectiveDate(value) {
  const raw = text(value);
  const match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (!match) return raw;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
}

function dateKey(value) {
  const normalized = normalizeInventoryValueEffectiveDate(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : "";
}

function normalizedSkuKeys(value) {
  const raw = text(value).toUpperCase();
  if (!raw) return [];
  const keys = new Set([raw]);
  const match = raw.match(/(TZKJ-[A-Z0-9-]+)$/i);
  if (match) keys.add(match[1].toUpperCase());
  return [...keys];
}

function periodBucket(snapshotDate, period) {
  const value = dateKey(snapshotDate);
  if (!value) return null;
  if (period === "month") {
    return { key: value.slice(0, 7), label: value.slice(0, 7) };
  }
  if (period === "week") {
    const date = new Date(`${value}T00:00:00.000Z`);
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() - day + 1);
    const from = date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 6);
    const to = date.toISOString().slice(0, 10);
    return { key: from, label: `${from.slice(5)} 至 ${to.slice(5)}` };
  }
  return { key: value, label: value.slice(5) };
}

export function latestSnapshotsByPeriod(snapshots, period) {
  const grouped = new Map();
  for (const snapshot of Array.isArray(snapshots) ? snapshots : []) {
    const bucket = periodBucket(snapshot?.date, period);
    if (!bucket) continue;
    const current = grouped.get(bucket.key);
    if (!current || dateKey(snapshot.date) > dateKey(current.snapshot.date)) {
      grouped.set(bucket.key, { ...bucket, snapshot });
    }
  }
  return [...grouped.values()].sort((left, right) => left.key.localeCompare(right.key));
}

function buildSupplementalLookup(rows) {
  const lookup = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const countryKey = normalizedCountryKey(row?.countryKey || row?.countryName || row?.country);
    const effectiveDate = dateKey(row?.effectiveDate);
    if (!countryKey || !effectiveDate) continue;
    for (const skuKey of normalizedSkuKeys(row?.sku)) {
      const key = `${skuKey}|${countryKey}`;
      const versions = lookup.get(key) || [];
      versions.push({ ...row, countryKey, effectiveDate });
      lookup.set(key, versions);
    }
  }
  for (const versions of lookup.values()) versions.sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  return lookup;
}

function buildWarehouseCostLookup(rows, scopes = []) {
  const byKey = new Map();
  const scopedWarehouseCodes = new Set((Array.isArray(scopes) ? scopes : [])
    .map((row) => text(row?.warehouseCode).toUpperCase())
    .filter(Boolean));
  for (const row of Array.isArray(rows) ? rows : []) {
    const warehouseCode = text(row?.warehouseCode).toUpperCase();
    const unitCostCny = number(row?.unitCostCny);
    if (!warehouseCode) continue;
    scopedWarehouseCodes.add(warehouseCode);
    if (unitCostCny <= 0) continue;
    for (const skuKey of normalizedSkuKeys(row?.sku)) {
      const key = `${warehouseCode}|${skuKey}`;
      const versions = byKey.get(key) || [];
      versions.push({
        ...row,
        warehouseCode,
        unitCostCny,
        effectiveDate: dateKey(row?.effectiveDate || row?.effectiveAt) || "2000-01-01",
      });
      byKey.set(key, versions);
    }
  }
  for (const versions of byKey.values()) versions.sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  return { byKey, scopedWarehouseCodes };
}

function warehouseCodeForItem(item) {
  return text(item?.providerWarehouseCode || item?.warehouseCode).toUpperCase();
}

function warehouseCostFor(lookup, item, sku, snapshotDate) {
  const warehouseCode = warehouseCodeForItem(item);
  if (!warehouseCode || !lookup.scopedWarehouseCodes.has(warehouseCode)) {
    return { warehouseCode, scoped: false, row: null };
  }
  const row = normalizedSkuKeys(sku)
    .flatMap((skuKey) => lookup.byKey.get(`${warehouseCode}|${skuKey}`) || [])
    .filter((version) => version.effectiveDate <= snapshotDate)
    .sort((left, right) => right.effectiveDate.localeCompare(left.effectiveDate))[0] || null;
  return { warehouseCode, scoped: true, row };
}

function supplementalCostFor(lookup, sku, country, snapshotDate) {
  const countryKey = normalizedCountryKey(country);
  const versions = normalizedSkuKeys(sku).flatMap((skuKey) => lookup.get(`${skuKey}|${countryKey}`) || []);
  let matched = null;
  for (const version of versions) {
    if (version.effectiveDate <= snapshotDate && (!matched || version.effectiveDate > matched.effectiveDate)) matched = version;
  }
  return matched?.enabled === false ? null : matched;
}

function buildRateLookup(rows) {
  const lookup = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const currency = text(row?.currency).toUpperCase();
    const rateToCny = number(row?.rateToCny);
    if (!currency || rateToCny <= 0) continue;
    const values = lookup.get(currency) || [];
    values.push({ effectiveDate: dateKey(row?.effectiveDate) || "2000-01-01", rateToCny });
    lookup.set(currency, values);
  }
  for (const values of lookup.values()) values.sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  return lookup;
}

function rateFor(lookup, currency, snapshotDate) {
  const normalized = text(currency).toUpperCase();
  if (["CNY", "RMB"].includes(normalized)) return { rateToCny: 1, effectiveDate: snapshotDate };
  let matched = null;
  for (const row of lookup.get(normalized) || []) {
    if (row.effectiveDate <= snapshotDate) matched = row;
    else break;
  }
  return matched;
}

function productForCountry(lookup, sku, country) {
  const candidates = normalizedSkuKeys(sku).flatMap((key) => lookup.get(key) || []);
  const countryKey = normalizedCountryKey(country);
  const exact = candidates.filter((candidate) => candidate.countryKey === countryKey);
  if (exact.length) return exact.find((candidate) => number(candidate.directCostPrice) > 0) || exact[0];
  return candidates.find((candidate) => !candidate.countryKey) || null;
}

function resolveCost({ productLookup, supplementalLookup, warehouseCostLookup, rateLookup, sku, country, snapshotDate, item, preferDatedCost = false }) {
  const product = productForCountry(productLookup, sku, country);
  const warehouseCost = warehouseCostFor(warehouseCostLookup, item, sku, snapshotDate);
  if (number(warehouseCost.row?.unitCostCny) > 0) {
    return {
      unitCostCny: round(warehouseCost.row.unitCostCny, 6),
      source: "warehouse_weighted_price",
      sourceLabel: "俄罗斯2仓加权供货价",
      costBasis: "effective_dated_warehouse_cost",
      costEffectiveDate: warehouseCost.row.effectiveDate,
      rateEffectiveDate: snapshotDate,
      currency: "CNY", rateToCny: 1,
      product,
      warehouseCost: warehouseCost.row,
    };
  }
  if (warehouseCost.scoped) {
    return {
      unitCostCny: null,
      source: "missing",
      sourceLabel: "俄罗斯2仓加权供货价缺失",
      requiresWarehouseCost: true,
      costBasis: "missing",
      costEffectiveDate: "",
      rateEffectiveDate: "",
      product,
    };
  }
  const supplemental = supplementalCostFor(supplementalLookup, sku, country, snapshotDate);
  const directPrice = number(product?.directCostPrice);
  if (directPrice > 0 && !(preferDatedCost && number(supplemental?.unitCostCny) > 0)) {
    const currency = text(product?.directCostCurrency || "CNY").toUpperCase();
    const rate = rateFor(rateLookup, currency, snapshotDate);
    if (rate) {
      return {
        unitCostCny: round(directPrice * rate.rateToCny, 6),
        source: "direct_price",
        sourceLabel: "直营供货价",
        costBasis: "current_direct_price",
        costEffectiveDate: "",
        rateEffectiveDate: rate.effectiveDate || "",
        currency, foreignUnitCost: directPrice, rateToCny: rate.rateToCny,
        product,
      };
    }
  }
  if (number(supplemental?.unitCostCny) > 0) {
    return {
      unitCostCny: round(supplemental.unitCostCny, 6),
      source: "manual_supplement",
      sourceLabel: "手工补录",
      costBasis: "effective_dated_manual_cost",
      costEffectiveDate: supplemental.effectiveDate,
      rateEffectiveDate: snapshotDate,
      currency: "CNY", rateToCny: 1,
      product,
      supplemental,
    };
  }
  return { unitCostCny: null, source: "missing", sourceLabel: "缺失", costBasis: "missing", costEffectiveDate: "", rateEffectiveDate: "", product };
}

function materializedCost(item, productLookup, country) {
  if (item?.materializedValuation !== true) return null;
  const unitCostCny = item.unitCostCny === null || item.unitCostCny === undefined ? null : number(item.unitCostCny);
  const costBasis = text(item.costBasis || (unitCostCny === null ? "missing" : "materialized_daily_ledger"));
  const source = costBasis === "effective_dated_warehouse_cost"
    ? "warehouse_weighted_price"
    : costBasis === "effective_dated_manual_cost"
      ? "manual_supplement"
      : costBasis === "missing" || unitCostCny === null
        ? "missing"
        : "direct_price";
  return {
    unitCostCny,
    source,
    sourceLabel: source === "warehouse_weighted_price" ? "历史仓库成本" : source === "manual_supplement" ? "历史补录成本" : source === "missing" ? "缺失" : "历史核算成本",
    costBasis,
    costEffectiveDate: text(item.costEffectiveDate),
    rateEffectiveDate: text(item.rateEffectiveDate),
    product: productForCountry(productLookup, item.sku || item.countrySku, country),
  };
}

function quantities(row) {
  const availableQty = Math.max(0, number(row?.availableQty));
  const lockedQty = Math.max(0, number(row?.lockedQty));
  const faultyQty = Math.max(0, number(row?.faultyQty));
  const temporaryQty = Math.max(0, number(row?.temporaryQty));
  const waitInQty = Math.max(0, number(row?.waitInQty));
  const inTransitQty = Math.max(0, number(row?.inTransitQty));
  const onHandQty = availableQty + lockedQty;
  const totalQty = onHandQty;
  return { availableQty, lockedQty, onHandQty, waitInQty, inTransitQty, faultyQty, temporaryQty, totalQty };
}

function aggregateSnapshot(snapshot, context) {
  const rows = new Map();
  const missing = new Map();
  const summary = {
    date: dateKey(snapshot?.date),
    onHandQty: 0,
    waitInQty: 0,
    inTransitQty: 0,
    faultyQty: 0,
    temporaryQty: 0,
    totalQty: 0,
    coveredOnHandQty: 0,
    unvaluedOnHandQty: 0,
    onHandValueCny: 0,
    inTransitValueCny: 0,
    totalValueCny: 0,
    missingCostSkuCount: 0,
    costCoverageRate: 0,
  };

  for (const item of snapshot?.rows || []) {
    const countryKey = normalizedCountryKey(item.country);
    const sku = text(item.sku || item.countrySku).toUpperCase();
    if (!sku) continue;
    const qty = quantities(item);
    const cost = materializedCost(item, context.productLookup, item.country)
      || resolveCost({ ...context, sku, country: item.country, snapshotDate: summary.date, item });
    const warehouseIdentity = text(item.warehouseId || item.providerWarehouseCode || item.warehouseName);
    const identity = `${countryKey}|${sku}|${warehouseIdentity}`;
    const current = rows.get(identity) || {
      key: identity,
      sku,
      country: text(item.country),
      countryKey,
      warehouseId: text(item.warehouseId),
      providerWarehouseCode: warehouseCodeForItem(item),
      productName: text(item.productName || cost.product?.productName || sku),
      imageUrl: text(cost.product?.imageUrl),
      warehouseNames: new Set(),
      onHandQty: 0,
      waitInQty: 0,
      inTransitQty: 0,
      faultyQty: 0,
      temporaryQty: 0,
      totalQty: 0,
      unitCostCny: cost.unitCostCny,
      costSource: cost.source,
      costSourceLabel: cost.sourceLabel,
      costBasis: cost.costBasis,
      costEffectiveDate: cost.costEffectiveDate,
      rateEffectiveDate: cost.rateEffectiveDate,
      onHandValueCny: 0,
      inTransitValueCny: 0,
      totalValueCny: 0,
    };
    if (item.warehouseName || item.warehouseId) current.warehouseNames.add(text(item.warehouseName || item.warehouseId));
    current.onHandQty += qty.onHandQty;
    current.waitInQty += qty.waitInQty;
    current.inTransitQty += qty.inTransitQty;
    current.faultyQty += qty.faultyQty;
    current.temporaryQty += qty.temporaryQty;
    current.totalQty += qty.totalQty;
    if (cost.unitCostCny !== null) {
      current.onHandValueCny += qty.onHandQty * cost.unitCostCny;
      current.inTransitValueCny += qty.inTransitQty * cost.unitCostCny;
      current.totalValueCny += qty.totalQty * cost.unitCostCny;
      summary.coveredOnHandQty += qty.onHandQty;
    }
    rows.set(identity, current);

    summary.onHandQty += qty.onHandQty;
    summary.waitInQty += qty.waitInQty;
    summary.inTransitQty += qty.inTransitQty;
    summary.faultyQty += qty.faultyQty;
    summary.temporaryQty += qty.temporaryQty;
    summary.totalQty += qty.totalQty;
    if (cost.unitCostCny !== null) {
      summary.onHandValueCny += qty.onHandQty * cost.unitCostCny;
      summary.inTransitValueCny += qty.inTransitQty * cost.unitCostCny;
      summary.totalValueCny += qty.totalQty * cost.unitCostCny;
    } else if (qty.onHandQty > 0) {
      const gap = missing.get(identity) || {
        key: identity,
        sku,
        country: text(item.country),
        countryKey,
        warehouseId: text(item.warehouseId),
        providerWarehouseCode: warehouseCodeForItem(item),
        productName: text(item.productName || cost.product?.productName || sku),
        onHandQty: 0,
        warehouseNames: new Set(),
      };
      gap.onHandQty += qty.onHandQty;
      if (item.warehouseName || item.warehouseId) gap.warehouseNames.add(text(item.warehouseName || item.warehouseId));
      missing.set(identity, gap);
    }
  }

  summary.onHandValueCny = round(summary.onHandValueCny);
  summary.inTransitValueCny = round(summary.inTransitValueCny);
  summary.totalValueCny = round(summary.totalValueCny);
  summary.missingCostSkuCount = missing.size;
  summary.unvaluedOnHandQty = Math.max(0, summary.onHandQty - summary.coveredOnHandQty);
  summary.costCoverageRate = summary.onHandQty > 0 ? round(summary.coveredOnHandQty / summary.onHandQty, 4) : 1;
  return {
    summary,
    rows: [...rows.values()].map((row) => ({
      ...row,
      warehouseNames: [...row.warehouseNames],
      onHandValueCny: round(row.onHandValueCny),
      inTransitValueCny: round(row.inTransitValueCny),
      totalValueCny: round(row.totalValueCny),
    })),
    missing: [...missing.values()].map((row) => ({ ...row, warehouseNames: [...row.warehouseNames] })),
  };
}

function keywordMatch(row, keyword) {
  if (!keyword) return true;
  return [row?.sku, row?.productName, row?.country, ...(row?.warehouseNames || [])]
    .join(" ")
    .toLowerCase()
    .includes(keyword);
}

function filterAggregatedValue(value, keyword) {
  if (!keyword) return value;
  const rows = (value?.rows || []).filter((row) => keywordMatch(row, keyword));
  const missing = (value?.missing || []).filter((row) => keywordMatch(row, keyword));
  const summary = {
    date: text(value?.summary?.date),
    onHandQty: 0,
    waitInQty: 0,
    inTransitQty: 0,
    faultyQty: 0,
    temporaryQty: 0,
    totalQty: 0,
    coveredOnHandQty: 0,
    unvaluedOnHandQty: 0,
    onHandValueCny: 0,
    inTransitValueCny: 0,
    totalValueCny: 0,
    missingCostSkuCount: missing.length,
    costCoverageRate: 0,
  };
  for (const row of rows) {
    for (const field of ["onHandQty", "waitInQty", "inTransitQty", "faultyQty", "temporaryQty", "totalQty", "onHandValueCny", "inTransitValueCny", "totalValueCny"]) {
      summary[field] += number(row?.[field]);
    }
    if (row?.unitCostCny !== null && row?.unitCostCny !== undefined) summary.coveredOnHandQty += number(row.onHandQty);
  }
  summary.onHandValueCny = round(summary.onHandValueCny);
  summary.inTransitValueCny = round(summary.inTransitValueCny);
  summary.totalValueCny = round(summary.totalValueCny);
  summary.unvaluedOnHandQty = Math.max(0, summary.onHandQty - summary.coveredOnHandQty);
  summary.costCoverageRate = summary.onHandQty > 0 ? round(summary.coveredOnHandQty / summary.onHandQty, 4) : 1;
  return { summary, rows, missing };
}

function matchesFilters(row, filters) {
  if (filters.warehouseId && text(row.warehouseId) !== filters.warehouseId) return false;
  if (filters.country && normalizedCountryKey(row.country) !== normalizedCountryKey(filters.country)) return false;
  return true;
}

function hasWarehouseCredentials(connection) {
  return Boolean(
    connection?.credentials?.appKey
      || connection?.credentials?.appSecret
      || connection?.credentials?.clientId
      || connection?.credentials?.clientSecret
      || connection?.credentials?.token,
  );
}

function isActiveInventoryWarehouse(connection) {
  if (!connection || connection.enabled === false || !hasWarehouseCredentials(connection)) return false;
  const status = text(connection.status).toLowerCase();
  if (["disabled", "inactive", "停用", "已停用", "禁用", "未启用"].some((value) => status.includes(value))) return false;
  const syncScope = Array.isArray(connection.syncScope) ? connection.syncScope.map(text).filter(Boolean) : [];
  return !syncScope.length || syncScope.includes("库存同步");
}

export function buildActiveInventoryWarehouseOptions({ connections = [], scopes = {} } = {}) {
  const warehouseIds = new Set((scopes.warehouseIds || []).map(text).filter(Boolean));
  const countries = new Set((scopes.countries || []).map(normalizedCountryKey).filter(Boolean));
  const identities = new Set();
  const options = [];

  for (const connection of Array.isArray(connections) ? connections : []) {
    const value = text(connection?.id);
    const label = text(connection?.name || connection?.id);
    const country = text(connection?.country);
    if (!value || !label || !isActiveInventoryWarehouse(connection)) continue;
    if (warehouseIds.size && !warehouseIds.has(value)) continue;
    if (countries.size && !countries.has(normalizedCountryKey(country))) continue;

    const providerId = text(connection?.providerId).toLowerCase();
    const baseUrl = text(connection?.baseUrl).replace(/\/$/, "").toLowerCase();
    const physicalWarehouseId = text(connection?.resolvedWarehouseId || connection?.warehouseId || connection?.warehouseCode).toLowerCase();
    const identity = physicalWarehouseId ? `${providerId}|${baseUrl}|${physicalWarehouseId}` : `connection|${value}`;
    if (identities.has(identity)) continue;
    identities.add(identity);
    options.push({ value, label, country });
  }

  return options.sort((left, right) => left.label.localeCompare(right.label, "zh-CN"));
}

function inventoryValuationContext(products, supplementalCosts, exchangeRates) {
  return {
    productLookup: buildPerformanceProductLookup(products),
    supplementalLookup: buildSupplementalLookup(supplementalCosts),
    warehouseCostLookup: buildWarehouseCostLookup(products?.warehouseCosts, products?.warehouseCostScopes),
    rateLookup: buildRateLookup(exchangeRates),
  };
}

export function createInventoryValuationResolver(products, supplementalCosts, exchangeRates) {
  const context = inventoryValuationContext(products, supplementalCosts, exchangeRates);
  return {
    costFor: (item, snapshotDate, options = {}) => resolveCost({
      ...context, item, sku: item.sku, country: item.country, snapshotDate, preferDatedCost: options.preferDatedCost,
    }),
    rateFor: (currency, snapshotDate) => rateFor(context.rateLookup, currency, snapshotDate),
  };
}

// Current sellable units only. Locked stock and inbound orders are excluded.
export function buildStockupCapital({ movement, products, supplementalCosts, exchangeRates, date, warehouseCodes, overview = false }) {
  const urgent = [];
  let urgentCount = 0, slowCount = 0, slowMissing = 0;
  const prioritize = (a, b) => Number(b.status === "缺货") - Number(a.status === "缺货")
    || (a.daysCover ?? Infinity) - (b.daysCover ?? Infinity) || b.sales30 - a.sales30;
  const byValue = (a, b) => (b.value ?? -1) - (a.value ?? -1);
  function keepFirstThree(list, item, compare) {
    if (list.length === 3 && compare(item, list[2]) >= 0) return;
    list.push(item);
    list.sort(compare);
    if (list.length > 3) list.pop();
  }
  const context = inventoryValuationContext(products, supplementalCosts, exchangeRates);
  const slow = [];
  const quotes = [];
  let knownCents = 0, slowCents = 0, missing = 0, uncertain = 0, evaluated = 0;
  for (const row of movement.items) {
    const { sku, country, availableQty, status } = row;
    const price = item => resolveCost({ ...context, sku, country, snapshotDate: date, item });
    const warehouses = row.warehouseBreakdown || [];
    const parts = warehouses.length ? warehouses.map(wh => ({
      quantity: wh.availableQty,
      cost: price({ providerWarehouseCode: warehouseCodes.get(wh.warehouseId) || wh.providerWarehouseCode }),
    })) : [{ quantity: availableQty, cost: price({}) }];
    const costs = new Set(parts.map(part => part.cost.unitCostCny));
    const valid = Boolean(text(sku) && text(country) && !row.dataGap);
    const uniform = valid && costs.size === 1 && parts[0].cost.unitCostCny > 0;
    const reliable = valid && row.dataCompleteness === "complete" && movement.orderDataComplete && movement.inventorySyncedAt;
    if (overview && reliable && ["缺货", "补货预警"].includes(status)) {
      urgentCount++;
      keepFirstThree(urgent, { sku, country, status, daysCover: row.daysCover, sales30: row.sales30, unit: row.unit }, prioritize);
    }
    if (!overview && (row.replenishQty > 0 || ["缺货", "补货预警"].includes(status))) {
      quotes.push({
        sku, country, unit: row.unit || "", unitCost: uniform ? parts[0].cost.unitCostCny : null,
        source: uniform ? [...new Set(parts.map(part => part.cost.sourceLabel))].join(" / ")
          : costs.size > 1 ? "仓间价格不一致" : "待核价",
      });
    }
    if (!(availableQty > 0)) continue;
    const balanced = Math.abs(parts.reduce((sum, part) => sum + part.quantity, 0) - availableQty) < 0.0001;
    const priced = valid && balanced && parts.every(part => part.quantity >= 0 && (!part.quantity || part.cost.unitCostCny > 0));
    const cents = priced ? Math.round(parts.reduce((sum, part) => sum + part.quantity * part.cost.unitCostCny, 0) * 100) : null;
    if (cents === null) missing++;
    else knownCents += cents;
    if (!reliable) {
      uncertain++;
      continue;
    }
    evaluated++;
    if (!["滞销", "慢销"].includes(status)) continue;
    if (cents !== null) slowCents += cents;
    else slowMissing++;
    slowCount++;
    const entry = { sku, country, status, unit: row.unit || "", availableQty, sales30: row.sales30,
      sales90: row.sales90, daysCover: row.daysCover, value: cents === null ? null : cents / 100 };
    if (overview) keepFirstThree(slow, entry, byValue);
    else slow.push(entry);
  }
  if (!overview) slow.sort(byValue);
  return {
    date, inventorySyncedAt: movement.inventorySyncedAt, orderSyncedAt: movement.orderSyncedAt,
    complete: Boolean(movement.orderDataComplete && movement.inventorySyncedAt),
    knownValue: knownCents / 100, slowValue: slowCents / 100, missing, evaluated, uncertain, slow,
    ...(overview ? { slowCount, slowMissing, urgentCount, urgent } : { quotes }),
  };
}

export function buildInventoryValuePayload({
  snapshots = [],
  products = {},
  supplementalCosts = [],
  exchangeRates = [],
  warehouseOptions = null,
  filters = {},
  manageCosts = false,
} = {}) {
  const period = ["day", "week", "month"].includes(filters.period) ? filters.period : "day";
  const warehouseId = text(filters.warehouseId);
  const country = text(filters.country);
  const keyword = text(filters.keyword).toLowerCase();
  const scopedSnapshots = (Array.isArray(snapshots) ? snapshots : []).map((snapshot) => ({
    ...snapshot,
    rows: (snapshot?.rows || []).filter((row) => matchesFilters(row, { warehouseId, country })),
  }));
  const periods = latestSnapshotsByPeriod(scopedSnapshots, period);
  const context = inventoryValuationContext(products, supplementalCosts, exchangeRates);
  const valuedPeriods = periods.map((item) => ({
    ...item,
    value: filterAggregatedValue(aggregateSnapshot(item.snapshot, context), keyword),
  }));
  const current = valuedPeriods.at(-1) || null;
  const previous = valuedPeriods.at(-2) || null;
  const previousRows = new Map((previous?.value.rows || []).map((row) => [row.key, row]));
  const currentRows = new Map((current?.value.rows || []).map((row) => [row.key, row]));
  const rowKeys = new Set([...currentRows.keys(), ...previousRows.keys()]);
  let rows = [...rowKeys].map((key) => {
    const currentRow = currentRows.get(key);
    const previousRow = previousRows.get(key);
    const row = currentRow || {
      ...previousRow,
      onHandQty: 0,
      waitInQty: 0,
      inTransitQty: 0,
      faultyQty: 0,
      temporaryQty: 0,
      totalQty: 0,
      onHandValueCny: 0,
      inTransitValueCny: 0,
      totalValueCny: 0,
    };
    const previousValueCny = number(previousRow?.onHandValueCny);
    const valueChangeCny = round(row.onHandValueCny - previousValueCny);
    return {
      ...row,
      previousOnHandQty: number(previousRow?.onHandQty),
      previousValueCny,
      quantityChange: round(row.onHandQty - number(previousRow?.onHandQty), 4),
      valueChangeCny,
      valueChangeRate: previousValueCny > 0 ? round(valueChangeCny / previousValueCny, 4) : null,
    };
  });
  rows.sort((left, right) => Math.abs(right.valueChangeCny) - Math.abs(left.valueChangeCny) || right.onHandValueCny - left.onHandValueCny);

  const currentSummary = current?.value.summary || aggregateSnapshot({ date: "", rows: [] }, context).summary;
  const previousSummary = previous?.value.summary || null;
  const periodChangeCny = round(currentSummary.onHandValueCny - number(previousSummary?.onHandValueCny));
  const warehouseOptionMap = new Map();
  const countryOptions = new Map();
  if (Array.isArray(warehouseOptions)) {
    for (const option of warehouseOptions) {
      const value = text(option?.value || option?.id || option?.warehouseId);
      if (!value || warehouseOptionMap.has(value)) continue;
      warehouseOptionMap.set(value, text(option?.label || option?.name || option?.warehouseName || value));
      const key = normalizedCountryKey(option?.country);
      if (key) countryOptions.set(key, text(option.country || key));
    }
  } else {
    for (const snapshot of snapshots) {
      for (const row of snapshot?.rows || []) {
        if (row.warehouseId) warehouseOptionMap.set(String(row.warehouseId), text(row.warehouseName || row.warehouseId));
        const key = normalizedCountryKey(row.country);
        if (key) countryOptions.set(key, text(row.country || key));
      }
    }
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    basis: (current?.snapshot?.rows || []).some((row) => row.materializedValuation === true) ? "materialized_daily_ledger" : "current_direct_price",
    period,
    filters: { warehouseId, country, keyword: text(filters.keyword) },
    permissions: { manageCosts: Boolean(manageCosts) },
    options: {
      warehouses: [...warehouseOptionMap].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
      countries: [...countryOptions].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    },
    currentPeriod: current ? { key: current.key, label: current.label, snapshotDate: current.value.summary.date } : null,
    previousPeriod: previous ? { key: previous.key, label: previous.label, snapshotDate: previous.value.summary.date } : null,
    summary: {
      ...currentSummary,
      previousOnHandValueCny: number(previousSummary?.onHandValueCny),
      periodChangeCny,
      periodChangeRate: number(previousSummary?.onHandValueCny) > 0 ? round(periodChangeCny / previousSummary.onHandValueCny, 4) : null,
    },
    timeline: valuedPeriods.slice(-24).map((item) => ({
      key: item.key,
      label: item.label,
      snapshotDate: item.value.summary.date,
      onHandValueCny: item.value.summary.onHandValueCny,
      inTransitValueCny: item.value.summary.inTransitValueCny,
      onHandQty: item.value.summary.onHandQty,
      costCoverageRate: item.value.summary.costCoverageRate,
      missingCostSkuCount: item.value.summary.missingCostSkuCount,
    })),
    rows,
    missingCosts: (current?.value.missing || []).sort((left, right) => right.onHandQty - left.onHandQty),
    supplementalCostCount: supplementalCosts.length,
  };
}
