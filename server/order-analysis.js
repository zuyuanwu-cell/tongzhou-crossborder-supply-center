function text(value, fallback = "") {
  const result = String(value ?? "").trim();
  return result || fallback;
}

function number(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function orderIdentity(row = {}) {
  return text(row.orderIdentity)
    || [row.sourceSystem, row.warehouseId, row.sourceOrderId || row.orderId || row.orderNo || row.id]
      .map((value) => text(value))
      .join("|");
}

function optionRows(values) {
  return [...values]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "zh-CN"))
    .map((value) => ({ value, label: value }));
}

function validAmount(row) {
  const currency = text(row.currency).toUpperCase();
  const amount = Number(row.salesAmount);
  return currency && text(row.salesAmount) && Number.isFinite(amount) && row.salesAmountValid !== false
    ? { currency, amount } : null;
}

function addAmount(bucket, valid) {
  if (!valid) {
    bucket.excludedLines++;
    return;
  }
  const { currency, amount } = valid;
  bucket.totals.set(currency, (bucket.totals.get(currency) || 0) + amount);
}

function amounts({ totals, excludedLines }) {
  const amountsByCurrency = [];
  for (const [currency, amount] of totals) amountsByCurrency.push({ currency, amount });
  if (amountsByCurrency.length > 1) amountsByCurrency.sort((a, b) => a.currency.localeCompare(b.currency));
  const single = amountsByCurrency.length === 1 && !excludedLines ? amountsByCurrency[0] : null;
  return { salesAmount: single?.amount ?? null, currency: single?.currency ?? "", amountsByCurrency, excludedLines };
}

// A single-line order is unique in every dimension. Only multi-line orders
// need per-bucket membership checks (they can span shops, dates and warehouses).
function addDimension(result, key, id, repeated, sku, quantity, amount) {
  let bucket = result.get(key);
  if (!bucket) {
    bucket = { key, orderCount: 0, orderLines: 0, quantity: 0, totals: new Map(), excludedLines: 0, skuSet: new Set() };
    result.set(key, bucket);
  }
  if (repeated) {
    bucket.orderIds ??= new Set();
    bucket.orderIds.add(id);
  } else {
    bucket.orderCount++;
  }
  bucket.orderLines++;
  bucket.quantity += quantity;
  addAmount(bucket, amount);
  if (sku) bucket.skuSet.add(sku);
}

function finishDimension(result) {
  return [...result.values()]
    .map((row) => ({
      key: row.key,
      orderCount: row.orderCount + (row.orderIds?.size || 0),
      orderLines: row.orderLines,
      quantity: row.quantity,
      ...amounts(row),
      skuCount: row.skuSet.size,
    }))
    .sort((left, right) => right.orderCount - left.orderCount || right.quantity - left.quantity);
}

// Preserve input order on ties and bound the sort to at most two pages.
function recentRows(rows, limit) {
  let candidates = [];
  const trim = () => {
    candidates.sort((a, b) => b.date.localeCompare(a.date));
    candidates.length = Math.min(limit, candidates.length);
  };
  let cutoff = "";
  for (const row of rows) {
    const date = text(row.shippedAt || row.createdAt || row.orderDate);
    if (cutoff && date.localeCompare(cutoff) <= 0) continue;
    candidates.push({ row, date });
    if (candidates.length === limit * 2) {
      trim();
      cutoff = candidates[limit - 1].date;
    }
  }
  trim();
  return candidates.map(({ row }) => row);
}

function matchesKeyword(row, keyword) {
  if (!keyword) return true;
  return [
    row.orderNo,
    row.externalOrderNo,
    row.sourceOrderId,
    row.sku,
    row.productName,
    row.shopName,
    row.rawShopName,
    row.shopAlias,
    row.projectGroup,
    row.platform,
    row.warehouseName,
  ].some((value) => text(value).toLowerCase().includes(keyword));
}

function isRussian(row) {
  return text(row.providerId) === "yunwms_ru" || ["俄罗斯", "俄罗斯联邦", "RU"].includes(text(row.country).toUpperCase());
}

function seaCountryKey(value) {
  const country = text(value).toLowerCase();
  if (/马来|malay|\bmy\b/.test(country)) return "my";
  if (/印尼|印度尼西亚|indonesia|\bid\b/.test(country)) return "id";
  if (/越南|vietnam|\bvn\b/.test(country)) return "vn";
  return "";
}

export function selectSeaThreeWarehouseIds(rows = []) {
  const byCountry = new Map(["my", "id", "vn"].map((country) => [country, new Map()]));
  for (const row of rows || []) {
    if (text(row.providerId) !== "sea_wms") continue;
    const country = seaCountryKey(row.country);
    const warehouseId = text(row.id || row.warehouseId);
    if (!country || !warehouseId) continue;
    const warehouses = byCountry.get(country);
    if (!warehouses.has(warehouseId)) {
      warehouses.set(warehouseId, {
        warehouseId,
        warehouseName: text(row.warehouseName || row.name),
      });
    }
  }
  const selected = new Set();
  for (const warehouses of byCountry.values()) {
    const candidates = [...warehouses.values()];
    const branded = candidates.filter((row) => /神牛/i.test(row.warehouseName));
    for (const row of branded.length ? branded : candidates) selected.add(row.warehouseId);
  }
  return selected;
}

export function prepareOrderAnalysis(facts, scope, onlyRussia) {
  const resolvedScope = ["russia", "shenniu", "all"].includes(scope) ? scope : onlyRussia ? "russia" : "all";
  const seaThreeWarehouseIds = resolvedScope === "shenniu" ? selectSeaThreeWarehouseIds(facts) : new Set();
  const sourceRows = (Array.isArray(facts) ? facts : []).filter((row) => {
    if (resolvedScope === "russia") return isRussian(row);
    if (resolvedScope === "shenniu") return seaThreeWarehouseIds.has(text(row.warehouseId));
    return true;
  });
  const countries = new Set(), platforms = new Set(), projectGroups = new Set();
  const warehouses = new Map(), shops = new Map();
  for (const row of sourceRows) {
    const country = text(row.country);
    const warehouseId = text(row.warehouseId);
    countries.add(country);
    platforms.add(text(row.platform, "未识别平台"));
    projectGroups.add(text(row.projectGroup));
    if (warehouseId) warehouses.set(warehouseId, row);
    const rawName = text(row.rawShopName || row.shopName, "未识别店铺");
    shops.set(rawName, row);
  }
  const options = {
    countries: optionRows(countries),
    warehouses: Array.from(warehouses, ([warehouseId, row]) => ({
      warehouseId, warehouseName: text(row.warehouseName, warehouseId), country: text(row.country),
    })).sort((a, b) => a.warehouseName.localeCompare(b.warehouseName, "zh-CN")),
    platforms: optionRows(platforms),
    shops: Array.from(shops, ([rawName, row]) => ({
      value: rawName, label: text(row.shopName, rawName), alias: text(row.shopAlias), rawName,
    })).sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    projectGroups: optionRows(projectGroups),
  };

  return { sourceRows, resolvedScope, options };
}

export function buildOrderAnalysisFromFacts({ facts = [], filters = {}, scope = "", onlyRussia = true, recentLimit = 200, prepared } = {}) {
  const { sourceRows, resolvedScope, options } = prepared || prepareOrderAnalysis(facts, scope, onlyRussia);
  const keyword = text(filters.keyword).toLowerCase();
  const dateFrom = text(filters.dateFrom);
  const dateTo = text(filters.dateTo);
  const providerIdFilter = text(filters.providerId);
  const projectGroupFilter = text(filters.projectGroup);
  const shopNameFilter = text(filters.shopName);
  const platformFilter = text(filters.platform);
  const warehouseIdFilter = text(filters.warehouseId);
  const countryFilter = text(filters.country);
  const rows = sourceRows.filter((row) => {
    const date = text(row.orderDate || row.date || row.shippedAt || row.createdAt).slice(0, 10);
    if (!date || (dateFrom && date < dateFrom) || (dateTo && date > dateTo)) return false;
    if (countryFilter && text(row.country) !== countryFilter) return false;
    if (warehouseIdFilter && text(row.warehouseId) !== warehouseIdFilter) return false;
    if (platformFilter && text(row.platform, "未识别平台") !== platformFilter) return false;
    if (shopNameFilter && text(row.rawShopName || row.shopName, "未识别店铺") !== shopNameFilter) return false;
    if (projectGroupFilter && text(row.projectGroup) !== projectGroupFilter) return false;
    if (providerIdFilter && text(row.providerId) !== providerIdFilter) return false;
    return matchesKeyword(row, keyword);
  });

  const orderIds = new Map();
  const identities = new Uint32Array(rows.length);
  const repeated = new Uint8Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const identity = orderIdentity(rows[i]);
    let id = orderIds.get(identity);
    if (id === undefined) {
      id = orderIds.size;
      orderIds.set(identity, id);
    } else {
      repeated[id] = 1;
    }
    identities[i] = id;
  }
  const orderCount = orderIds.size;
  orderIds.clear();
  const days = new Map(), shops = new Map(), projects = new Map();
  const platforms = new Map(), warehouses = new Map(), countries = new Map();
  const shopNames = new Set(), projectNames = new Set(), platformNames = new Set();
  let unrecognizedShopRows = 0;
  let totalQuantity = 0;
  const cancelled = new Set(), returned = new Set(), exceptions = new Set();
  const total = { totals: new Map(), excludedLines: 0 };
  const skuSet = new Set();
  const byProductMap = new Map();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const id = identities[i];
    const multi = repeated[id];
    const sku = text(row.sku);
    const amount = validAmount(row);
    const quantity = number(row.quantity);
    const shop = text(row.shopName);
    const project = text(row.projectGroup);
    const platform = text(row.platform);
    totalQuantity += quantity;
    if (sku) skuSet.add(sku);
    if (shop) shopNames.add(shop);
    else unrecognizedShopRows++;
    if (project) projectNames.add(project);
    if (platform) platformNames.add(platform);
    addAmount(total, amount);
    addDimension(days, text(text(row.orderDate || row.date).slice(0, 10), "未识别"), id, multi, sku, quantity, amount);
    addDimension(shops, shop || "未识别店铺", id, multi, sku, quantity, amount);
    addDimension(projects, project || "未识别项目组", id, multi, sku, quantity, amount);
    addDimension(platforms, platform || "未识别平台", id, multi, sku, quantity, amount);
    addDimension(warehouses, text(row.warehouseName || row.warehouseId, "未识别仓库"), id, multi, sku, quantity, amount);
    addDimension(countries, text(row.country, "未识别国家"), id, multi, sku, quantity, amount);
    const status = text(row.status);
    if (/取消|作废|cancel/i.test(status)) cancelled.add(id);
    if (/退货|退款|return|refund/i.test(status)) returned.add(id);
    if (/异常|拦截|隔离|exception|intercept|hold/i.test(status)) exceptions.add(id);
    const key = text(row.sku || row.productName, "未识别产品");
    const current = byProductMap.get(key) || {
      key,
      sku: text(row.sku),
      productName: text(row.productName || row.sku, "未识别产品"),
      imageUrl: text(row.imageUrl),
      orderIds: new Set(),
      orderLines: 0,
      quantity: 0,
      totals: new Map(), excludedLines: 0,
      shops: new Set(),
      platforms: new Set(),
    };
    current.orderIds.add(id);
    current.orderLines += 1;
    current.quantity += quantity;
    addAmount(current, amount);
    if (shop) current.shops.add(shop);
    if (platform) current.platforms.add(platform);
    if (!current.imageUrl && text(row.imageUrl)) current.imageUrl = text(row.imageUrl);
    byProductMap.set(key, current);
  }
  const byProduct = Array.from(byProductMap.values(), row => {
    const { salesAmount, currency, amountsByCurrency, excludedLines } = amounts(row);
    return {
      key: row.key,
      sku: row.sku,
      productName: row.productName,
      imageUrl: row.imageUrl,
      orderCount: row.orderIds.size,
      orderLines: row.orderLines,
      quantity: row.quantity,
      salesAmount, currency, amountsByCurrency, excludedLines,
      shopCount: row.shops.size,
      platformCount: row.platforms.size,
    };
  }).sort((left, right) => right.quantity - left.quantity || right.orderCount - left.orderCount);

  const recentOrders = recentRows(rows, Math.max(1, Math.floor(Number(recentLimit) || 200))).map((row) => ({
    orderId: text(row.orderId || row.sourceOrderId),
    orderNo: text(row.orderNo),
    externalOrderNo: text(row.externalOrderNo),
    date: text(row.orderDate || row.date).slice(0, 10),
    shippedAt: text(row.shippedAt),
    createdAt: text(row.createdAt),
    country: text(row.country),
    warehouseId: text(row.warehouseId),
    warehouseName: text(row.warehouseName),
    platform: text(row.platform, "未识别平台"),
    shopName: text(row.shopName, "未识别店铺"),
    rawShopName: text(row.rawShopName),
    shopAlias: text(row.shopAlias),
    projectGroup: text(row.projectGroup, "未识别项目组"),
    sku: text(row.sku),
    productName: text(row.productName),
    productDisplayName: text(row.productName || row.sku),
    imageUrl: text(row.imageUrl),
    quantity: number(row.quantity),
    salesAmount: validAmount(row)?.amount ?? null,
    currency: text(row.currency),
    status: text(row.status),
  }));

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    scope: resolvedScope,
    filters: {
      dateFrom,
      dateTo,
      country: text(filters.country),
      warehouseId: text(filters.warehouseId),
      platform: text(filters.platform),
      shopName: text(filters.shopName),
      projectGroup: text(filters.projectGroup),
      providerId: text(filters.providerId),
      keyword: text(filters.keyword),
    },
    counts: {
      orderCount,
      orderLines: rows.length,
      quantity: totalQuantity,
      skuCount: skuSet.size,
      ...amounts(total),
      shopCount: shopNames.size,
      projectGroupCount: projectNames.size,
      platformCount: platformNames.size,
      unrecognizedShopRows,
      cancelledOrderCount: cancelled.size,
      returnedOrderCount: returned.size,
      exceptionOrderCount: exceptions.size,
    },
    options,
    daily: finishDimension(days).sort((left, right) => left.key.localeCompare(right.key)),
    byShop: finishDimension(shops),
    byProduct,
    byProjectGroup: finishDimension(projects),
    byPlatform: finishDimension(platforms),
    byWarehouse: finishDimension(warehouses),
    byCountry: finishDimension(countries),
    recentOrders,
  };
}
