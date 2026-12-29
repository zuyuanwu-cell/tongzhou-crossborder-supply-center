import { parentPort } from "node:worker_threads";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildPerformanceAnalyticsPayload, normalizedCountryKey, summarizeProfitRisk } from "./performance-analytics.js";
import { buildOrderAnalysisFromFacts, prepareOrderAnalysis } from "./order-analysis.js";
import { canonicalDailyFacts } from "./shopee-bindings.js";
import { aggregateSystemShopDaily, prepareDailyOrders, dailyOrderPage } from "./shop-daily-report.js";
import { readPartitionIndex, readPartitionRows } from "./performance-partitions.js";

let dataVersion = "";
let facts = [];
let exchangeRates = [];
let packagingFeeRules = [];
const dailyVisibleShopCache = new Map();

function text(value) {
  return String(value ?? "").trim();
}

// Compile membership tests once per worker message, including an explicitly empty shop scope.
const scopeIndexes = new WeakMap();
function withinScope(row, scopes) {
  let index = scopeIndexes.get(scopes);
  if (!index) {
    const keys = list => new Set(Array.isArray(list) ? list : []);
    index = { warehouses: keys(scopes.warehouseIds), countries: keys(scopes.countries),
      shops: keys(scopes.shopKeys), skus: keys(scopes.skus) };
    scopeIndexes.set(scopes, index);
  }
  if (index.warehouses.size && !index.warehouses.has(text(row.warehouseId))) return false;
  if (index.countries.size && !index.countries.has(text(row.country))) return false;
  if (scopes.shopScopeApplied === true && !index.shops.has(text(row.shopKey))) return false;
  if (!index.skus.size) return true;
  return [row.sku, row.skuNo, row.countrySku].some(value => {
    const sku = text(value).toUpperCase();
    return sku && index.skus.has(sku);
  });
}

function hasDataScope(scopes = {}) {
  if (scopes.shopScopeApplied === true) return true;
  return [scopes.warehouseIds, scopes.countries, scopes.skus]
    .some((values) => Array.isArray(values) && values.length > 0);
}

// Keep references, never duplicate fact objects. Scope keys include the explicit
// shop restriction bit (an empty allowlist must not become unrestricted).
const scopeViews = new Map();
function fullScope(scopes) {
  if (!hasDataScope(scopes)) return { rows: facts, visibleShopKeys: null };
  const key = JSON.stringify(scopes);
  const hit = scopeViews.get(key);
  if (hit) {
    scopeViews.delete(key);
    scopeViews.set(key, hit);
    return hit;
  }
  const rows = [];
  const shops = new Set();
  for (const row of facts) {
    if (!withinScope(row, scopes)) continue;
    rows.push(row);
    const shop = text(row.shopKey);
    if (shop) shops.add(shop);
  }
  const view = { rows, visibleShopKeys: [...shops] };
  if (key.length <= 65536 && rows.length <= 300000) {
    if (scopeViews.size >= 4) scopeViews.delete(scopeViews.keys().next().value);
    scopeViews.set(key, view);
  }
  return view;
}

function lowerBound(rows, date) {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (text(rows[middle]?.orderDate) < date) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBound(rows, date) {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (text(rows[middle]?.orderDate) <= date) low = middle + 1;
    else high = middle;
  }
  return low;
}

function dateSlice(filters = {}, source = facts) {
  const from = text(filters.dateFrom);
  const to = text(filters.dateTo);
  const start = from ? lowerBound(source, from) : 0;
  const end = to ? upperBound(source, to) : source.length;
  return source.slice(start, end);
}

// One scoped scan per visible page. Keep gross profit and contribution separate.
function stockupProfit(items, filters, scopes, scoped) {
  const grouped = new Map();
  for (const item of items) {
    const key = JSON.stringify([item.sku, item.country]);
    grouped.set(key, { total: 0, missing: 0, negative: 0, gross: null, contribution: null });
  }
  const skus = new Set(items.map(item => item.sku));
  for (const row of dateSlice(filters)) {
    const sku = text(row.sku).toUpperCase();
    if (!skus.has(sku)) continue;
    const group = grouped.get(JSON.stringify([sku, normalizedCountryKey(row.country)]));
    if (!group || (scoped && !withinScope(row, scopes))) continue;
    group.total++;
    const allocated = row.salesAmountScope === "miaoshou_order_allocated";
    const profit = allocated ? row.contributionProfitCny : row.estimatedProfitCny;
    if (!(allocated ? row.contributionCovered : row.profitCovered) || !Number.isFinite(profit)) {
      group.missing++;
      continue;
    }
    if (profit < 0) group.negative++;
    const metric = allocated ? "contribution" : "gross";
    const bucket = group[metric] ||= { lines: 0, amount: 0, sales: 0 };
    bucket.sales += row.salesCny;
    bucket.lines++;
    bucket.amount += profit;
  }
  for (const group of grouped.values()) {
    for (const bucket of [group.gross, group.contribution]) {
      if (!bucket) continue;
      bucket.margin = bucket.sales > 0 ? bucket.amount / bucket.sales : null;
      delete bucket.sales;
      bucket.amount = Math.round(bucket.amount * 100) / 100;
    }
  }
  return { items: items.map(item => grouped.get(JSON.stringify([item.sku, item.country]))) };
}

function queryPerformance(message) {
  const startedAt = Date.now();
  const scopes = message.scopes || {};
  const scoped = hasDataScope(scopes);
  if (message.queryType === "stockup-profit") {
    return { payload: stockupProfit(message.params.items, message.filters, scopes, scoped) };
  }
  if (message.queryType === "profit-risk") {
    const ranged = dateSlice(message.filters);
    const visible = scoped ? ranged.filter(row => withinScope(row, scopes)) : ranged;
    return { payload: summarizeProfitRisk(visible) };
  }
  if (message.queryType === "shop-identities") {
    const keys = new Set();
    if (scoped) for (const row of facts) if (withinScope(row, scopes)) keys.add(text(row.shopKey));
    return { visibleShopKeys: scoped ? [...keys] : null };
  }
  const { rows: scopedAllFacts, visibleShopKeys } = fullScope(scopes);
  // Resolve only requested ledger identities against authorized facts.
  const allowedCosts = new Set();
  if (scoped && message.params?.costKeys?.length) {
    const wanted = new Set(message.params.costKeys);
    for (const row of scopedAllFacts) {
      const country = normalizedCountryKey(row.country || row.countryKey);
      for (const sku of [row.sku, row.skuNo, row.countrySku]) {
        if (!sku) continue;
        const key = JSON.stringify([text(sku).toUpperCase(), country]);
        if (wanted.has(key)) allowedCosts.add(key);
      }
      if (allowedCosts.size === wanted.size) break;
    }
  }
  const queryFacts = dateSlice(message.filters, scopedAllFacts);
  const payload = buildPerformanceAnalyticsPayload({
    materializedFacts: queryFacts,
    exchangeRates,
    packagingFeeRules,
    filters: message.filters || {},
    limits: message.limits || {},
  });
  return {
    payload,
    visibleShopKeys,
    allowedCosts: [...allowedCosts],
    workerQueryDurationMs: Date.now() - startedAt,
    scannedFactCount: queryFacts.length,
  };
}

// Retain only the last authorized scope. Rebuild on snapshot or permission changes.
// Options must cover the full scope even when a query spans just one day.
let lastOrderScope;
function queryOrderAnalysis(message) {
  const startedAt = Date.now();
  const scopes = message.scopes || {};
  const key = JSON.stringify([scopes, message.scope, message.onlyRussia]);
  if (!lastOrderScope || lastOrderScope.key !== key || lastOrderScope.facts !== facts) {
    const { rows: allowed, visibleShopKeys } = fullScope(scopes);
    const prepared = prepareOrderAnalysis(allowed, message.scope, message.onlyRussia !== false);
    const indexed = prepared.sourceRows.every((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.orderDate));
    lastOrderScope = { key, facts, prepared, indexed, visibleShopKeys, count: allowed.length };
  }
  const { prepared, indexed, visibleShopKeys, count } = lastOrderScope;
  const { sourceRows } = prepared;
  const from = text(message.filters?.dateFrom);
  const to = text(message.filters?.dateTo);
  const start = indexed && from ? lowerBound(sourceRows, from) : 0;
  const end = indexed && to ? upperBound(sourceRows, to) : sourceRows.length;
  const payload = buildOrderAnalysisFromFacts({
    prepared: { ...prepared, sourceRows: sourceRows.slice(start, end) },
    filters: message.filters || {},
    onlyRussia: message.onlyRussia !== false,
    scope: message.scope || "",
    recentLimit: message.limits?.recentOrders || 200,
  });
  return {
    payload,
    visibleShopKeys,
    workerQueryDurationMs: Date.now() - startedAt,
    scannedFactCount: count,
    rangedFactCount: Math.max(0, end - start),
  };
}

// Shop visibility is independent of the selected date. A grant also covers
// shops with no shipped orders when no warehouse/country/SKU scope applies.
function shopDailyVisibleKeys(scopes) {
  const hasFactScope = [scopes.warehouseIds, scopes.countries, scopes.skus].some((values) => values?.length);
  if (!hasFactScope) return scopes.shopScopeApplied ? (scopes.shopKeys || []) : null;
  const cacheKey = JSON.stringify(scopes);
  if (!dailyVisibleShopCache.has(cacheKey)) {
    const keys = new Set();
    for (const row of facts) if (row.shopKey && withinScope(row, scopes)) keys.add(row.shopKey);
    if (dailyVisibleShopCache.size >= 64) dailyVisibleShopCache.delete(dailyVisibleShopCache.keys().next().value);
    dailyVisibleShopCache.set(cacheKey, [...keys]);
  }
  return dailyVisibleShopCache.get(cacheKey);
}

function queryShopDaily(message) {
  const startedAt = Date.now();
  const scopes = message.scopes || {};
  const scoped = hasDataScope(scopes);
  const filters = message.filters || {};
  const orderNos = Array.isArray(message.params?.orderNos) ? message.params.orderNos : [];
  const visibleShopKeys = shopDailyVisibleKeys(scopes);
  if (message.params?.scopeOnly) return { visibleShopKeys, workerQueryDurationMs: Date.now() - startedAt, scannedFactCount: 0 };
  // 测评订单号可能早于查询区间，需要在全部事实里查找；否则只扫描日期区间。
  const source = orderNos.length ? facts : dateSlice(filters);
  // Imported totals and review records have no SKU/warehouse dimension.
  // Keep them separate from order facts when only part of a shop-day is in scope.
  const restricted = scopes.skus?.length || scopes.warehouseIds?.length || scopes.countries?.length;
  const wholeDays = restricted ? new Map() : null;
  const scopedFacts = scoped ? source.filter((row) => {
    const allowed = withinScope(row, scopes);
    if (wholeDays) {
      const key = JSON.stringify([row.shopKey, row.orderDate]);
      if (!allowed || !wholeDays.has(key)) wholeDays.set(key, allowed);
    }
    return allowed;
  }) : source;
  const dailyFacts = canonicalDailyFacts(scopedFacts, message.params?.aliases, visibleShopKeys);
  const payload = aggregateSystemShopDaily(dailyFacts, { dateFrom: text(filters.dateFrom), dateTo: text(filters.dateTo), orderNos });
  return {
    payload,
    visibleShopKeys,
    wholeDays: wholeDays ? [...wholeDays].filter(([, allowed]) => allowed).map(([key]) => key) : null,
    workerQueryDurationMs: Date.now() - startedAt,
    scannedFactCount: scopedFacts.length,
  };
}

// Hold at most one already scoped order list. Pagination must not change
// the matched order set, sorting, permission projection, or financial totals.
let dailyOrders;
let dailyOrdersTimer;
function clearDailyOrders() {
  clearTimeout(dailyOrdersTimer);
  dailyOrders = undefined;
}

function canKeepDailyOrders(view) {
  if (view.key.length > 65536 || (view.visibleShopKeys?.length || 0) > 30000) return false;
  let entries = view.list.orders.length;
  for (const order of view.list.orders) {
    entries += order.items.length;
    if (entries > 30000) return false;
  }
  return true;
}

function queryShopDailyOrders(message) {
  const startedAt = Date.now();
  const scopes = message.scopes || {};
  const { page, pageSize, ...params } = message.params || {};
  const filters = message.filters || {};
  const key = JSON.stringify([dataVersion, scopes, filters, params]);
  const hit = dailyOrders?.key === key && startedAt - dailyOrders.createdAt < 60_000;
  let view = dailyOrders;
  if (!hit) {
    clearDailyOrders();
    const scoped = hasDataScope(scopes);
    const rangedFacts = dateSlice(filters);
    const scopedFacts = scoped ? rangedFacts.filter(row => withinScope(row, scopes)) : rangedFacts;
    const dailyFacts = canonicalDailyFacts(scopedFacts, params.aliases, shopDailyVisibleKeys(scopes));
    const list = prepareDailyOrders(dailyFacts, { ...filters, ...params });
    view = {
      key, list, createdAt: startedAt, scannedFactCount: scopedFacts.length,
      visibleShopKeys: scoped ? [...new Set(scopedFacts.map(row => text(row.shopKey)).filter(Boolean))] : null,
    };
    if (canKeepDailyOrders(view)) {
      dailyOrders = view;
      dailyOrdersTimer = setTimeout(clearDailyOrders, 60_000);
      dailyOrdersTimer.unref();
    }
  }
  return {
    payload: dailyOrderPage(view.list, { page: page ?? filters.page, pageSize: pageSize ?? filters.pageSize }),
    visibleShopKeys: view.visibleShopKeys,
    workerQueryDurationMs: Date.now() - startedAt,
    scannedFactCount: hit ? 0 : view.scannedFactCount,
    reusedOrderList: hit,
  };
}

// One order can span dates, so the partition key alone cannot order the rows.
let partitionCache = new Map();
let partitionRows;

function groupByDate(rows) {
  const groups = new Map();
  for (const row of rows) {
    const date = text(row.orderDate);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(row);
  }
  return groups;
}

function loadPartitions(partitionDir) {
  const startedAt = Date.now();
  const index = readPartitionIndex(partitionDir);
  const entries = Object.entries(index.partitions || {});
  if (!entries.length && !(index.updatedAt && index.staticHash && !Array.isArray(index.partitions))) throw new Error("经营分析分区尚未生成，请稍后重试。");
  let reloaded = 0;
  const next = new Map();
  for (const [key, meta] of entries) {
    const hash = text(meta?.hash);
    const cached = partitionCache.get(key);
    if (cached && cached.hash === hash) {
      next.set(key, cached);
      continue;
    }
    next.set(key, { hash, groups: groupByDate(readPartitionRows(partitionDir, key, hash)) });
    reloaded += 1;
  }
  const previousKeys = [...partitionCache.keys()];
  const unchanged = partitionRows && !reloaded && next.size === partitionCache.size &&
    entries.every(([key], index) => key === previousKeys[index]);
  if (!unchanged) {
    // Keep stable partition and line order within each date. Only sort distinct dates.
    const dates = new Map();
    for (const { groups } of next.values()) {
      for (const [date, batch] of groups) {
        if (!dates.has(date)) dates.set(date, []);
        dates.get(date).push(batch);
      }
    }
    const rows = [];
    for (const date of [...dates.keys()].sort()) {
      for (const batch of dates.get(date)) for (const row of batch) rows.push(row);
    }
    partitionCache = next;
    partitionRows = rows;
  }
  return { rows: partitionRows, stats: {
    partitionCount: entries.length, reloadedPartitionCount: reloaded,
    reusedDateIndex: Boolean(unchanged), durationMs: Date.now() - startedAt,
  } };
}

function initialize(message = {}) {
  let initialFacts = Array.isArray(message.facts) ? message.facts : null;
  if (!initialFacts && message.partitionDir) {
    initialFacts = loadPartitions(message.partitionDir).rows;
  }
  if (!initialFacts && message.cachePath && existsSync(message.cachePath)) {
    const snapshot = JSON.parse(gunzipSync(readFileSync(message.cachePath)).toString("utf8"));
    if (text(message.dataVersion) && text(snapshot.dataVersion) !== text(message.dataVersion)) {
      throw new Error("经营分析快照版本已变化，请稍后重试。");
    }
    initialFacts = Array.isArray(snapshot.facts) ? snapshot.facts : [];
  }
  lastOrderScope = undefined;
  clearDailyOrders();
  dataVersion = text(message.dataVersion);
  facts = initialFacts || [];
  dailyVisibleShopCache.clear();
  if (!message.partitionDir || Array.isArray(message.facts)) facts.sort((left, right) => text(left.orderDate).localeCompare(text(right.orderDate)));
  exchangeRates = Array.isArray(message.exchangeRates) ? message.exchangeRates : [];
  packagingFeeRules = Array.isArray(message.packagingFeeRules) ? message.packagingFeeRules : [];
  parentPort.postMessage({ type: "ready", dataVersion, factCount: facts.length });
}

parentPort.on("message", (message = {}) => {
  if (message.type === "initialize") {
    try {
      initialize(message);
    } catch (error) {
      parentPort.postMessage({
        type: "initialization-error",
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : "",
      });
    }
    return;
  }
  if (message.type === "refresh") {
    try {
      // 读取失败（物化线程正在替换文件）时重试一次。
      let loaded;
      try {
        loaded = loadPartitions(message.partitionDir);
      } catch {
        loaded = loadPartitions(message.partitionDir);
      }
      scopeViews.clear();
      lastOrderScope = undefined;
      clearDailyOrders();
      facts = loaded.rows;
      dailyVisibleShopCache.clear();
      dataVersion = text(message.dataVersion);
      exchangeRates = Array.isArray(message.exchangeRates) ? message.exchangeRates : exchangeRates;
      packagingFeeRules = Array.isArray(message.packagingFeeRules) ? message.packagingFeeRules : packagingFeeRules;
      parentPort.postMessage({ type: "refreshed", dataVersion, factCount: facts.length, stats: loaded.stats });
    } catch (error) {
      parentPort.postMessage({ type: "refresh-error", message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (message.type !== "query") return;
  try {
    const result = message.queryType === "order-analysis"
      ? queryOrderAnalysis(message)
      : message.queryType === "shop-daily-orders"
        ? queryShopDailyOrders(message)
      : message.queryType === "shop-daily"
        ? queryShopDaily(message)
        : queryPerformance(message);
    parentPort.postMessage({ type: "result", id: message.id, dataVersion, ...result });
  } catch (error) {
    parentPort.postMessage({
      type: "error",
      id: message.id,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : "",
    });
  }
});
