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

function addAmount(bucket, row) {
  const valid = validAmount(row);
  if (!valid) {
    bucket.excludedLines++;
    return;
  }
  const { currency, amount } = valid;
  bucket.totals.set(currency, (bucket.totals.get(currency) || 0) + amount);
}

function amounts({ totals, excludedLines }) {
  const amountsByCurrency = Array.from(totals, ([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
  const single = amountsByCurrency.length === 1 && !excludedLines ? amountsByCurrency[0] : null;
  return { salesAmount: single?.amount ?? null, currency: single?.currency ?? "", amountsByCurrency, excludedLines };
}

function aggregate(rows, identities, keyFor) {
  const result = new Map();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const key = text(keyFor(row), "未识别");
    let current = result.get(key);
    if (!current) {
      current = { key, orderIds: new Set(), orderLines: 0, quantity: 0, totals: new Map(), excludedLines: 0, skuSet: new Set() };
      result.set(key, current);
    }
    current.orderIds.add(identities[i]);
    current.orderLines++;
    current.quantity += number(row.quantity);
    addAmount(current, row);
    if (text(row.sku)) current.skuSet.add(text(row.sku));
  }
  return [...result.values()]
    .map((row) => ({
      key: row.key,
      orderCount: row.orderIds.size,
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
    if (warehouseId) warehouses.set(warehouseId, { warehouseId, warehouseName: text(row.warehouseName, warehouseId), country });
    const rawName = text(row.rawShopName || row.shopName, "未识别店铺");
    shops.set(rawName, { value: rawName, label: text(row.shopName, rawName), alias: text(row.shopAlias), rawName });
  }
  const options = {
    countries: optionRows(countries),
    warehouses: [...warehouses.values()].sort((a, b) => a.warehouseName.localeCompare(b.warehouseName, "zh-CN")),
    platforms: optionRows(platforms),
    shops: [...shops.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    projectGroups: optionRows(projectGroups),
  };

  return { sourceRows, resolvedScope, options };
}

export function buildOrderAnalysisFromFacts({ facts = [], filters = {}, scope = "", onlyRussia = true, recentLimit = 200, prepared } = {}) {
  const { sourceRows, resolvedScope, options } = prepared || prepareOrderAnalysis(facts, scope, onlyRussia);
  const keyword = text(filters.keyword).toLowerCase();
  const dateFrom = text(filters.dateFrom);
  const dateTo = text(filters.dateTo);
  const rows = sourceRows.filter((row) => {
    const date = text(row.orderDate || row.date || row.shippedAt || row.createdAt).slice(0, 10);
    if (!date || (dateFrom && date < dateFrom) || (dateTo && date > dateTo)) return false;
    if (text(filters.country) && text(row.country) !== text(filters.country)) return false;
    if (text(filters.warehouseId) && text(row.warehouseId) !== text(filters.warehouseId)) return false;
    if (text(filters.platform) && text(row.platform, "未识别平台") !== text(filters.platform)) return false;
    if (text(filters.shopName) && text(row.rawShopName || row.shopName, "未识别店铺") !== text(filters.shopName)) return false;
    if (text(filters.projectGroup) && text(row.projectGroup) !== text(filters.projectGroup)) return false;
    if (text(filters.providerId) && text(row.providerId) !== text(filters.providerId)) return false;
    return matchesKeyword(row, keyword);
  });

  const orderIds = new Map();
  const identities = [];
  const cancelled = new Set(), returned = new Set(), exceptions = new Set();
  const total = { totals: new Map(), excludedLines: 0 };
  const skuSet = new Set();
  const byProductMap = new Map();
  for (const row of rows) {
    const identity = orderIdentity(row);
    if (!orderIds.has(identity)) orderIds.set(identity, orderIds.size);
    const id = orderIds.get(identity);
    identities.push(id);
    if (text(row.sku)) skuSet.add(text(row.sku));
    addAmount(total, row);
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
    current.quantity += number(row.quantity);
    addAmount(current, row);
    if (text(row.shopName)) current.shops.add(text(row.shopName));
    if (text(row.platform)) current.platforms.add(text(row.platform));
    if (!current.imageUrl && text(row.imageUrl)) current.imageUrl = text(row.imageUrl);
    byProductMap.set(key, current);
  }
  const byProduct = [...byProductMap.values()].map((row) => ({
    key: row.key,
    sku: row.sku,
    productName: row.productName,
    imageUrl: row.imageUrl,
    orderCount: row.orderIds.size,
    orderLines: row.orderLines,
    quantity: row.quantity,
    ...amounts(row),
    shopCount: row.shops.size,
    platformCount: row.platforms.size,
  })).sort((left, right) => right.quantity - left.quantity || right.orderCount - left.orderCount);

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
      orderCount: orderIds.size,
      orderLines: rows.length,
      quantity: rows.reduce((sum, row) => sum + number(row.quantity), 0),
      skuCount: skuSet.size,
      ...amounts(total),
      shopCount: new Set(rows.map((row) => text(row.shopName)).filter(Boolean)).size,
      projectGroupCount: new Set(rows.map((row) => text(row.projectGroup)).filter(Boolean)).size,
      platformCount: new Set(rows.map((row) => text(row.platform)).filter(Boolean)).size,
      unrecognizedShopRows: rows.filter((row) => !text(row.shopName)).length,
      cancelledOrderCount: cancelled.size,
      returnedOrderCount: returned.size,
      exceptionOrderCount: exceptions.size,
    },
    options,
    daily: aggregate(rows, identities, (row) => text(row.orderDate || row.date).slice(0, 10)).sort((left, right) => left.key.localeCompare(right.key)),
    byShop: aggregate(rows, identities, (row) => text(row.shopName, "未识别店铺")),
    byProduct,
    byProjectGroup: aggregate(rows, identities, (row) => text(row.projectGroup, "未识别项目组")),
    byPlatform: aggregate(rows, identities, (row) => text(row.platform, "未识别平台")),
    byWarehouse: aggregate(rows, identities, (row) => text(row.warehouseName || row.warehouseId, "未识别仓库")),
    byCountry: aggregate(rows, identities, (row) => text(row.country, "未识别国家")),
    recentOrders,
  };
}
