// 店铺日报：把运营每天手填的「店铺数据表」搬进中台。
// 订单、成交额、产品成本、打包费复用经营贡献事实；流量、推广费、测评由导入或紫鸟采集写入；
// 费率按店铺 > 平台+国家 > 国家 > 全局默认 逐级匹配，所有汇率和利润公式统一在这里计算。

import { shopDirectoryKey } from "./shop-directory.js";
import { normalizedCountryKey } from "./performance-analytics.js";

function text(value) {
  return String(value ?? "").trim();
}

function number(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function nullableNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const raw = text(value).replace(/[,\s，]/g, "").replace(/^[¥￥$]/, "");
  if (!raw || raw === "-" || raw === "—") return null;
  const percent = raw.endsWith("%");
  const numeric = Number(percent ? raw.slice(0, -1) : raw);
  if (!Number.isFinite(numeric)) return null;
  return percent ? numeric / 100 : numeric;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((number(value) + Number.EPSILON) * factor) / factor;
}

function ratio(numerator, denominator) {
  const bottom = number(denominator);
  return bottom > 0 ? number(numerator) / bottom : null;
}

function normalizedToken(value) {
  return text(value).normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}_]+/gu, "");
}

function normalizedPlatform(value) {
  const token = normalizedToken(value);
  if (!token) return "";
  if (token.includes("tiktok") || token.includes("tokopedia") || token === "tk" || token === "tt") return "tiktok";
  if (token.includes("shopee") || token.includes("虾皮")) return "shopee";
  if (token.includes("lazada")) return "lazada";
  if (token.includes("ozon")) return "ozon";
  return token;
}

export const COUNTRY_CURRENCY = Object.freeze({ ID: "IDR", MY: "MYR", VN: "VND", PH: "PHP", TH: "THB", SG: "SGD", RU: "RUB", BR: "BRL", MX: "MXN" });
const COUNTRY_NAMES = Object.freeze({ ID: "印度尼西亚", MY: "马来西亚", VN: "越南", PH: "菲律宾", TH: "泰国", SG: "新加坡", RU: "俄罗斯" });

export function currencyForCountry(country) {
  return COUNTRY_CURRENCY[normalizedCountryKey(country)] || "";
}

// ---------------------------------------------------------------------------
// 费率规则
// ---------------------------------------------------------------------------

export const SHOP_FEE_RULE_MODES = Object.freeze(["standard", "stacked"]);

const RULE_DEFAULTS = Object.freeze({
  mode: "standard",
  commissionRate: 0.165,
  perOrderFee: 0,
  perOrderFeeCurrency: "LOCAL",
  adTaxRate: 0,
  reviewUnitCostCny: 10.4,
  fixedLocalPerCny: 0,
  stackedNetRate: 0.868,
  stackedFactor1: 0.97,
  stackedFactor2: 0.95,
  stackedExtraRate: 0.05,
  useSystemProductCost: true,
  useSystemOperationFee: true,
});

export const DEFAULT_SHOP_FEE_RULES = Object.freeze([
  Object.freeze({ ...RULE_DEFAULTS, id: "default", scope: "default", label: "全局默认" }),
  Object.freeze({ ...RULE_DEFAULTS, id: "country:ID", scope: "country", countryKey: "ID", label: "印度尼西亚", perOrderFee: 1250, adTaxRate: 0.11 }),
  Object.freeze({ ...RULE_DEFAULTS, id: "country:MY", scope: "country", countryKey: "MY", label: "马来西亚", adTaxRate: 0.08 }),
]);

function ruleId(rule) {
  if (rule.scope === "default") return "default";
  if (rule.scope === "country") return `country:${rule.countryKey}`;
  if (rule.scope === "platform") return `platform:${rule.platform}|${rule.countryKey}`;
  return `shop:${rule.shopKey}`;
}

function boundedRate(value, fallback, max = 1) {
  const numeric = nullableNumber(value);
  if (numeric === null) return fallback;
  return Math.min(max, Math.max(0, numeric));
}

function nonNegative(value, fallback) {
  const numeric = nullableNumber(value);
  return numeric === null ? fallback : Math.max(0, numeric);
}

export function normalizeShopFeeRule(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const scope = ["default", "country", "platform", "shop"].includes(text(source.scope)) ? text(source.scope) : "default";
  const rule = {
    scope,
    countryKey: scope === "country" || scope === "platform" ? normalizedCountryKey(source.countryKey || source.country) : "",
    platform: scope === "platform" ? normalizedPlatform(source.platform) : "",
    shopKey: scope === "shop" ? text(source.shopKey) : "",
    label: text(source.label),
    mode: SHOP_FEE_RULE_MODES.includes(text(source.mode)) ? text(source.mode) : RULE_DEFAULTS.mode,
    commissionRate: boundedRate(source.commissionRate, RULE_DEFAULTS.commissionRate),
    perOrderFee: nonNegative(source.perOrderFee, RULE_DEFAULTS.perOrderFee),
    perOrderFeeCurrency: text(source.perOrderFeeCurrency).toUpperCase() === "CNY" ? "CNY" : "LOCAL",
    adTaxRate: boundedRate(source.adTaxRate, RULE_DEFAULTS.adTaxRate),
    reviewUnitCostCny: nonNegative(source.reviewUnitCostCny, RULE_DEFAULTS.reviewUnitCostCny),
    fixedLocalPerCny: nonNegative(source.fixedLocalPerCny, 0),
    stackedNetRate: boundedRate(source.stackedNetRate, RULE_DEFAULTS.stackedNetRate),
    stackedFactor1: boundedRate(source.stackedFactor1, RULE_DEFAULTS.stackedFactor1),
    stackedFactor2: boundedRate(source.stackedFactor2, RULE_DEFAULTS.stackedFactor2),
    stackedExtraRate: boundedRate(source.stackedExtraRate, RULE_DEFAULTS.stackedExtraRate),
    useSystemProductCost: source.useSystemProductCost === undefined ? RULE_DEFAULTS.useSystemProductCost : Boolean(source.useSystemProductCost),
    useSystemOperationFee: source.useSystemOperationFee === undefined ? RULE_DEFAULTS.useSystemOperationFee : Boolean(source.useSystemOperationFee),
    updatedAt: text(source.updatedAt),
    updatedBy: text(source.updatedBy),
  };
  rule.id = ruleId(rule);
  if (!rule.label) {
    rule.label = scope === "default" ? "全局默认"
      : scope === "country" ? (COUNTRY_NAMES[rule.countryKey] || rule.countryKey)
        : scope === "platform" ? `${rule.platform} · ${COUNTRY_NAMES[rule.countryKey] || rule.countryKey}`
          : rule.shopKey;
  }
  return rule;
}

export function validateShopFeeRule(rule) {
  if (rule.scope === "country" && !/^[A-Z]{2}$/.test(rule.countryKey)) return "国家规则需要有效的国家。";
  if (rule.scope === "platform" && (!/^[A-Z]{2}$/.test(rule.countryKey) || !rule.platform)) return "平台规则需要国家和平台。";
  if (rule.scope === "shop" && !rule.shopKey) return "店铺规则需要选择店铺。";
  return "";
}

export function normalizeShopFeeRules(rules) {
  const list = Array.isArray(rules) && rules.length ? rules : DEFAULT_SHOP_FEE_RULES;
  const byId = new Map();
  for (const item of list) {
    const rule = normalizeShopFeeRule(item);
    if (validateShopFeeRule(rule)) continue;
    byId.set(rule.id, rule);
  }
  if (!byId.has("default")) byId.set("default", normalizeShopFeeRule({ scope: "default" }));
  const order = { default: 0, country: 1, platform: 2, shop: 3 };
  return [...byId.values()].sort((left, right) => order[left.scope] - order[right.scope] || left.id.localeCompare(right.id));
}

export function resolveShopFeeRule(rules, shop = {}) {
  const byId = new Map(normalizeShopFeeRules(rules).map((rule) => [rule.id, rule]));
  return lookupFeeRule(byId, shop);
}

function lookupFeeRule(byId, shop) {
  const countryKey = normalizedCountryKey(shop.country);
  const platform = normalizedPlatform(shop.platform);
  return byId.get(`shop:${text(shop.shopKey || shop.key)}`)
    || (platform && countryKey ? byId.get(`platform:${platform}|${countryKey}`) : null)
    || (countryKey ? byId.get(`country:${countryKey}`) : null)
    || byId.get("default");
}

// ---------------------------------------------------------------------------
// 汇率
// ---------------------------------------------------------------------------

export function buildRateLookup(exchangeRates = []) {
  const lookup = new Map();
  for (const row of Array.isArray(exchangeRates) ? exchangeRates : []) {
    const currency = text(row.currency).toUpperCase();
    const rateToCny = number(row.rateToCny);
    if (!currency || rateToCny <= 0) continue;
    const values = lookup.get(currency) || [];
    values.push({ effectiveDate: text(row.effectiveDate).slice(0, 10) || "2000-01-01", rateToCny });
    lookup.set(currency, values);
  }
  for (const values of lookup.values()) values.sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  return lookup;
}

export function marketRateToCny(lookup, currency, date) {
  if (!currency) return 0;
  if (["CNY", "RMB"].includes(currency)) return 1;
  const values = lookup.get(currency) || [];
  let lo = 0, hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (!date || values[mid].effectiveDate <= date) lo = mid + 1;
    else hi = mid;
  }
  const matched = values[lo - 1];
  // 当日之前没有汇率时，退回最早的一条，避免整行无法换算。
  return matched?.rateToCny || lookup.get(currency)?.[0]?.rateToCny || 0;
}

// ---------------------------------------------------------------------------
// 日报计算
// ---------------------------------------------------------------------------

const METRIC_FIELDS = Object.freeze([
  "payAmount", "orderCount", "impressions", "visitors", "addToCart",
  "reviewAmount", "reviewReceived", "reviewCount",
  "adOnsite", "adOffsite", "adRebate", "productCostCny", "operationFeeCny",
  "buyerCount", "sellerGmv", "affiliateGmv",
  "productCardGmv", "videoGmv", "liveGmv", "unattributedGmv",
  "adsCost", "adsGrossRevenue", "refundAmount", "cancelAmount", "stockOnHand",
  "productClicks", "confirmedOrderCount", "cancelledOrderCount",
]);

export { METRIC_FIELDS };

function emptySums() {
  return {
    payCny: 0, payLocal: 0, impressions: 0, visitors: 0, orderCount: 0, addToCart: 0,
    reviewAmountCny: 0, reviewReceivedCny: 0, reviewLossCny: 0, reviewCount: 0, reviewCostCny: 0,
    realSalesCny: 0, realSalesLocal: 0, realOrders: 0,
    adOnsiteCny: 0, adOffsiteCny: 0, adTotalCny: 0, adOnsiteLocal: 0, adOffsiteLocal: 0,
    adRebateCny: 0, adRebateLocal: 0, adNetLocal: 0, adRebateEligibleDays: 0, adRebateKnownDays: 0,
    adOnsiteKnownDays: 0, adOffsiteKnownDays: 0,
    productCostCny: 0, operationFeeCny: 0, platformFeeCny: 0, profitCny: 0,
    systemOrderCount: 0, systemSalesCny: 0,
    productClicks: 0, cancelledOrderCount: 0,
    days: 0, shopeeDays: 0, shopeeClickDays: 0, shopeeCancellationDays: 0,
    unverifiedOrderDays: 0, shopeeImpressions: 0, shopeeOrders: 0,
  };
}

const SNAPSHOT_METRIC_FIELDS = new Set(["stockOnHand"]);

function mergeChannelMetrics(rows = []) {
  const sourceRows = Array.isArray(rows) ? rows.filter(Boolean) : [];
  if (!sourceRows.length) return {};
  const firstRow = sourceRows[0];
  const merged = {
    ...firstRow,
    salesChannel: sourceRows.length === 1 ? text(firstRow.salesChannel) : "ALL",
    salesChannels: [...new Set(sourceRows.map((row) => text(row.salesChannel)).filter(Boolean))],
    missingModules: [...new Set(sourceRows.flatMap((row) => Array.isArray(row.missingModules) ? row.missingModules : []))],
    fieldSources: {},
  };
  for (const field of METRIC_FIELDS) {
    const supplied = sourceRows.map((row) => nullableNumber(row[field])).filter((value) => value !== null);
    merged[field] = supplied.length
      ? SNAPSHOT_METRIC_FIELDS.has(field) ? Math.max(...supplied) : supplied.reduce((sum, value) => sum + value, 0)
      : null;
    for (const row of sourceRows) {
      if (row.fieldSources?.[field]) merged.fieldSources[field] = row.fieldSources[field];
    }
  }
  const statuses = sourceRows.map((row) => text(row.dataStatus).toUpperCase()).filter(Boolean);
  merged.dataStatus = statuses.length
    ? statuses.every((status) => status === "COMPLETE") ? "COMPLETE" : "PARTIAL"
    : "";
  if (sourceRows.length > 1 && nullableNumber(merged.buyerCount) !== null) {
    merged.missingModules = [...new Set([...merged.missingModules, "buyer_dedup"])];
    merged.dataStatus = "PARTIAL";
  }
  merged.updatedAt = sourceRows.map((row) => text(row.updatedAt)).sort().at(-1) || "";
  return merged;
}

function addSums(target, row) {
  for (const key of Object.keys(target)) target[key] += number(row[key]);
  if(row.tkVerified){
    for(const key of ["ttOrders","tokoOrders","ttSalesCny","tokoSalesCny","adAccountUsd","autoTrialCount","ttTrafficOrders"]){
      if(!(key in target))target[key]=number(row[key]);
    }
    target.tkDays=(target.tkDays||0)+1;
    if(row.productClicks!=null)target.tkClickDays=(target.tkClickDays||0)+1;
    if(row.addToCart!=null)target.tkCartDays=(target.tkCartDays||0)+1;
    if(row.tokoOrders!=null)target.tokoDays=(target.tokoDays||0)+1;
    if(row.ttOrders!=null)target.ttDays=(target.ttDays||0)+1;
    if(row.adAccountUsd!=null)target.adAccountDays=(target.adAccountDays||0)+1;
    if(row.realSalesCny==null)target.unknownSalesDays=(target.unknownSalesDays||0)+1;
    if(row.productCostCny==null)target.unknownCostDays=(target.unknownCostDays||0)+1;
    if(row.reviewReceivedCny==null)target.unknownReceiptDays=(target.unknownReceiptDays||0)+1;
    if(row.adTotalCny==null)target.unknownAdDays=(target.unknownAdDays||0)+1;
    if(row.profitCny==null)target.unknownProfitDays=(target.unknownProfitDays||0)+1;
    if(row.visitors==null)target.unknownVisitDays=(target.unknownVisitDays||0)+1;
    if(row.impressions==null)target.unknownImpressionDays=(target.unknownImpressionDays||0)+1;
  }
  target.days += 1;
  if (row.adOnsiteLocal !== null) target.adOnsiteKnownDays += 1;
  if (row.adOffsiteLocal !== null) target.adOffsiteKnownDays += 1;
  if (normalizedPlatform(row.platform) === "shopee") {
    target.shopeeDays += 1;
    target.adRebateEligibleDays += 1;
    if (row.adRebateLocal !== null) target.adRebateKnownDays += 1;
    if (row.productClicks !== null && row.impressions > 0) {
      target.shopeeClickDays += 1;
      target.shopeeImpressions += row.impressions;
    } else if (row.productClicks === 0 && row.impressions === 0) {
      target.shopeeClickDays += 1;
    }
    if (row.cancelledOrderCount !== null) {
      target.shopeeCancellationDays += 1;
      target.shopeeOrders += row.orderCount;
    }
    if (row.realOrders === null) target.unverifiedOrderDays += 1;
  }
}

function withRatios(sums, { singleCurrency = true } = {}) {
  const { shopeeDays, shopeeClickDays, shopeeCancellationDays, unverifiedOrderDays, shopeeImpressions, shopeeOrders,
    adOnsiteKnownDays, adOffsiteKnownDays, ...result } = sums;
  const hasShopee = shopeeDays > 0;
  const tkOnly=sums.tkDays>0&&sums.tkDays===sums.days;
  result.productClicks = (tkOnly&&sums.tkClickDays===sums.days)||(hasShopee&&shopeeDays===sums.days&&shopeeClickDays===shopeeDays) ? sums.productClicks : null;
  result.cancelledOrderCount = hasShopee && shopeeCancellationDays === shopeeDays ? sums.cancelledOrderCount : null;
  result.realOrders = unverifiedOrderDays ? null : sums.realOrders;
  for (const key of Object.keys(result)) {
    if (typeof result[key] === "number") result[key] = round(result[key], key.endsWith("Local") && !key.startsWith("ad") ? 0 : 2);
  }
  if (!adOnsiteKnownDays) result.adOnsiteLocal = null;
  if (!adOffsiteKnownDays) result.adOffsiteLocal = null;
  if (!adOnsiteKnownDays && !adOffsiteKnownDays && !result.adRebateKnownDays) result.adNetLocal = null;
  if (!result.adRebateKnownDays) {
    result.adRebateCny = null;
    result.adRebateLocal = null;
  }
  result.cancellationRate = result.cancelledOrderCount === null ? null : ratio(result.cancelledOrderCount, shopeeOrders);
  result.roi = ratio(sums.realSalesCny, sums.adTotalCny);
  result.costPerVisitorCny = ratio(sums.adOnsiteCny, sums.visitors);
  result.visitRate = tkOnly ? (result.productClicks==null?null:ratio(result.productClicks,sums.impressions)) : hasShopee
    ? (shopeeDays === sums.days && result.productClicks !== null ? ratio(result.productClicks, shopeeImpressions) : null)
    : ratio(sums.visitors, sums.impressions);
  result.addToCartRate = ratio(sums.addToCart, sums.visitors);
  result.conversionRate = result.realOrders === null ? null : ratio(result.realOrders, sums.visitors);
  result.aovCny = result.realOrders === null ? null : ratio(sums.realSalesCny, result.realOrders);
  result.aovLocal = singleCurrency && result.realOrders !== null ? ratio(sums.realSalesLocal, result.realOrders) : null;
  result.profitMargin = ratio(sums.profitCny, sums.realSalesCny);
  if(sums.tkDays){
    if(!sums.adAccountDays)result.adAccountUsd=null;
    if(!sums.tokoDays){result.tokoOrders=null;result.tokoSalesCny=null}
    if(!sums.ttDays){result.ttOrders=null;result.ttSalesCny=null}
    if(sums.tkCartDays!==sums.tkDays){result.addToCart=null;result.addToCartRate=null}
    if(sums.unknownVisitDays){result.visitors=null;result.conversionRate=null;result.costPerVisitorCny=null;result.addToCartRate=null}
    if(sums.unknownImpressionDays){result.impressions=null;result.visitRate=null}
    if(sums.unknownSalesDays){
      for(const k of ["realSalesCny","realSalesLocal","realOrders","roi","aovCny","aovLocal","conversionRate"])result[k]=null;
    }
    if(sums.unknownCostDays){result.productCostCny=null;result.operationFeeCny=null}
    if(sums.unknownReceiptDays){
      for(const k of ["reviewReceivedLocal","reviewReceivedCny","reviewCostCny","reviewLossCny"])result[k]=null;
    }
    if(tkOnly)result.profitCny=round(Number(sums.profitCny.toFixed(8)));
    if(sums.unknownProfitDays){result.profitCny=null;result.profitMargin=null;result.platformFeeCny=null}
    if(sums.unknownAdDays){
      for(const key of ["adTotalCny","adOnsiteLocal","adOnsiteCny","adNetLocal","roi","costPerVisitorCny"])result[key]=null;
    }
    if(tkOnly){
      if(!adOffsiteKnownDays)result.adOffsiteCny=null;
      result.conversionRate=!sums.unknownSalesDays&&result.visitors!==null&&sums.ttDays===sums.days?ratio(sums.ttTrafficOrders,result.visitors):null;
    }
  }
  if (!singleCurrency) {
    result.payLocal = null;
    result.realSalesLocal = null;
    result.adOnsiteLocal = null;
    result.adOffsiteLocal = null;
    result.adRebateLocal = null;
    result.adNetLocal = null;
  }
  for (const key of ["roi", "cancellationRate", "costPerVisitorCny", "visitRate", "addToCartRate", "conversionRate", "aovCny", "aovLocal", "profitMargin"]) {
    if (result[key] !== null) result[key] = round(result[key], key === "aovLocal" ? 0 : 4);
  }
  return result;
}

function fieldSource(metric, field) {
  return text(metric?.fieldSources?.[field]) || text(metric?.source) || "import";
}

function shopIdentity(shop) {
  return {
    shopKey: text(shop.key || shop.shopKey),
    shopName: text(shop.displayName || shop.shopName || shop.rawName),
    rawShopName: text(shop.rawName || shop.rawShopName || shop.shopName),
    country: text(shop.country),
    countryKey: normalizedCountryKey(shop.country),
    platform: text(shop.platform),
    projectGroup: text(shop.projectGroup),
  };
}

export function formatDailyRow(row) {
  const values = emptySums();
  addSums(values, row);
  const sums = withRatios(values);
  const { days: _days, ...ratios } = sums;
  return {
    ...row,
    ...ratios,
    impressions: row.impressions === null ? null : ratios.impressions,
    payLocal: row.payLocal === null ? null : round(row.payLocal, 0),
    realSalesLocal: row.realSalesLocal === null ? null : round(row.realSalesLocal, 0),
    aovLocal: row.realSalesLocal === null ? null : ratios.aovLocal,
    reviewAmountLocal: round(row.reviewAmountLocal, 0),
    reviewReceivedLocal: row.reviewReceivedLocal===null?null:round(row.reviewReceivedLocal, 0),
  };
}

/**
 * @param {object} input
 * @param {Array} input.shops            店铺目录（经营贡献的店铺归属），用于名称、国家、平台、项目组
 * @param {Array} input.systemDaily      经营贡献事实按 店铺+日期 汇总后的结果
 * @param {Array} input.metrics          导入/采集写入的店铺日数据
 * @param {Array} input.reviewOrders     测评订单登记
 * @param {object} input.reviewOrderLookup 订单号 -> 系统订单金额
 * @param {Array} input.rules            费率规则
 * @param {Array} input.exchangeRates    经营汇率
 * @param {object} input.filters         dateFrom/dateTo/shopKey/projectGroup/country/platform
 */
export function buildShopDailyReport({
  deferDetails = false,
  shops = [],
  systemDaily = [],
  metrics = [],
  reviewOrders = [],
  reviewOrderLookup = {},
  rules = DEFAULT_SHOP_FEE_RULES,
  exchangeRates = [],
  filters = {},
} = {}) {
  const dateFrom = text(filters.dateFrom);
  const dateTo = text(filters.dateTo);
  const normalizedRules = normalizeShopFeeRules(rules);
  const ruleIndex = new Map(normalizedRules.map(rule => [rule.id, rule]));
  const shopRules = new Map();
  const rateLookup = buildRateLookup(exchangeRates);
  const shopByKey = new Map();
  for (const shop of Array.isArray(shops) ? shops : []) {
    const identity = shopIdentity(shop);
    if (identity.shopKey) shopByKey.set(identity.shopKey, identity);
  }
  const cells = new Map();
  function cell(shopKey, date) {
    const key = `${shopKey}\u0000${date}`;
    let current = cells.get(key);
    if (!current) {
      current = { shopKey, date, system: null, metrics: [], reviews: [] };
      cells.set(key, current);
    }
    return current;
  }
  function inRange(date) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
  }
  function ensureShop(shopKey, fallback = {}) {
    if (shopByKey.has(shopKey)) return shopByKey.get(shopKey);
    const [site = "", platform = ""] = shopKey.split("|");
    const identity = {
      shopKey,
      shopName: text(fallback.shopName) || shopKey.split("|").slice(2).join("|") || shopKey,
      rawShopName: text(fallback.shopName),
      country: text(fallback.country) || site,
      countryKey: normalizedCountryKey(fallback.country || site),
      platform: text(fallback.platform) || platform,
      projectGroup: text(fallback.projectGroup),
      standalone: true,
    };
    shopByKey.set(shopKey, identity);
    return identity;
  }

  for (const row of Array.isArray(systemDaily) ? systemDaily : []) {
    const shopKey = text(row.shopKey);
    const date = text(row.date);
    if (!shopKey || !inRange(date)) continue;
    ensureShop(shopKey, row);
    cell(shopKey, date).system = row;
  }
  for (const row of Array.isArray(metrics) ? metrics : []) {
    const shopKey = text(row.shopKey);
    const date = text(row.date);
    if (!shopKey || !inRange(date)) continue;
    ensureShop(shopKey, row);
    cell(shopKey, date).metrics.push(row);
  }
  for (const row of Array.isArray(reviewOrders) ? reviewOrders : []) {
    const shopKey = text(row.shopKey);
    const date = text(row.date);
    if (!shopKey || !inRange(date)) continue;
    ensureShop(shopKey, row);
    cell(shopKey, date).reviews.push(row);
  }

  const shopFilter = text(filters.shopKey || filters.shopName);
  const groupFilter = text(filters.projectGroup);
  const countryFilter = text(filters.country) ? normalizedCountryKey(filters.country) : "";
  const platformFilter = normalizedPlatform(filters.platform);
  const salesChannelFilter = text(filters.salesChannel).toUpperCase();
  const matchesShop = (shop) => (!shopFilter || shop.shopKey === shopFilter)
    && (!groupFilter || shop.projectGroup === groupFilter)
    && (!countryFilter || shop.countryKey === countryFilter)
    && (!platformFilter || normalizedPlatform(shop.platform) === platformFilter);

  const rows = [];
  const quality = {
    rowsWithoutTraffic: 0,
    rowsWithoutAd: 0,
    rowsUsingSystemRevenue: 0,
    rowsWithoutRate: 0,
    reviewOrdersWithoutAmount: 0,
    reviewOrdersWithoutReceived: 0,
    standaloneShopCount: 0,
    completeRows: 0,
    incompleteRows: 0,
    incompleteByReason: {},
  };

  for (const entry of cells.values()) {
    const shop = shopByKey.get(entry.shopKey);
    if (!matchesShop(shop)) continue;
    const matchingMetrics = salesChannelFilter
      ? entry.metrics.filter((metricRow) => text(metricRow.salesChannel).toUpperCase() === salesChannelFilter)
      : entry.metrics;
    if (salesChannelFilter && !matchingMetrics.length) continue;

    let rule = shopRules.get(entry.shopKey);
    if (!rule) {
      rule = lookupFeeRule(ruleIndex, shop);
      shopRules.set(entry.shopKey, rule);
    }
    const metric = mergeChannelMetrics(matchingMetrics);
    const tk=metric.tk, tokoOnly=!!tk&&salesChannelFilter==="TOKOPEDIA";
    const isTk=normalizedPlatform(shop.platform)==="tiktok";
    const splitCost=!!tk&&(tokoOnly||(salesChannelFilter==="TIKTOK_SHOP"&&tk.id&&(!tk.toko||tk.toko.orders>0||tk.toko.gmv>0)));
    // Both channels are shop revenue. Traffic and content have different definitions.
    if(tk&&!tokoOnly)metric.visitors=tk.ttVisitors;
    const system = entry.system || {};
    const currency = text(metric.currency).toUpperCase() || text(system.currency).toUpperCase() || currencyForCountry(shop.country) || "CNY";
    const rateToCny = rule.fixedLocalPerCny > 0 ? 1 / rule.fixedLocalPerCny : marketRateToCny(rateLookup, currency, entry.date);
    const localPerCny = rateToCny > 0 ? 1 / rateToCny : 0;
    const toCny = (value) => (rateToCny > 0 ? number(value) * rateToCny : 0);
    const nullableToCny = (value) => {
      const numeric = nullableNumber(value);
      return numeric === null || rateToCny <= 0 ? null : numeric * rateToCny;
    };
    const flags = [];
    if(metric.joinUnavailable)flags.push("tk_data_missing");
    if(isTk&&metric.definitionVersion==="tiktok-daily-v1"&&entry.date>="2026-12-07"&&entry.date<="2026-12-09")flags.push("tk_legacy");
    if(tk){
      if(tk.id&&!tk.toko)flags.push("tk_channel_missing");
      if(splitCost)flags.push("tk_channel_cost");
      if(tk.discrepancy)flags.push("tk_total_conflict");
      if(!tokoOnly&&tk.gap)flags.push("tk_ad_gap");
      if(!tokoOnly&&tk.adZone&&tk.adZone!==(shop.shopKey.startsWith("MY|")?"+08:00":"+07:00"))flags.push("tk_ad_zone");
    }
    const sourceMissingModules = Array.isArray(metric.missingModules) ? metric.missingModules : [];
    if (text(metric.dataStatus).toUpperCase() === "PARTIAL" || sourceMissingModules.length) flags.push("source_partial");
    if (rateToCny <= 0) {
      flags.push("missing_rate");
      quality.rowsWithoutRate += 1;
    }

    // 支付金额 / 订单数：平台口径优先（导入或紫鸟），否则退回中台订单事实。
    const metricPay = nullableNumber(metric.payAmount);
    const isShopee = normalizedPlatform(shop.platform) === "shopee";
    const confirmedValue = nullableNumber(metric.confirmedOrderCount);
    const confirmedOrders = isShopee && Number.isInteger(confirmedValue) && confirmedValue >= 0 ? confirmedValue : null;
    const metricOrders = confirmedOrders ?? nullableNumber(metric.orderCount);
    let payLocal;
    let payCny;
    let paySource;
    if (metricPay !== null) {
      payLocal = metricPay;
      payCny = toCny(metricPay);
      paySource = fieldSource(metric, "payAmount");
    } else if (entry.system) {
      payLocal = text(system.currency).toUpperCase() === currency ? number(system.salesAmount) : null;
      payCny = number(system.salesCny);
      paySource = "system";
      flags.push("system_revenue");
      quality.rowsUsingSystemRevenue += 1;
    } else {
      payLocal = 0;
      payCny = 0;
      paySource = "none";
    }
    const orderCount = metricOrders !== null ? metricOrders : number(system.orderCount);
    if (metricPay === null) flags.push("missing_platform_revenue");
    if (metricOrders === null) flags.push("missing_platform_orders");

    // 测评：有订单登记时以登记为准，否则使用导入的当日测评汇总。
    let reviewAmountLocal = 0;
    let reviewReceivedLocal = 0;
    let reviewCount = 0;
    let reviewSource = "none";
    const appliedReviews=splitCost?[]:entry.reviews;
    if (appliedReviews.length) {
      reviewSource = "registry";
      for (const review of appliedReviews) {
        const lookup = reviewOrderLookup[text(review.orderNo)];
        let amount = nullableNumber(review.amount);
        if (amount === null && lookup && text(lookup.currency).toUpperCase() === currency) amount = number(lookup.amount);
        if (amount === null) {
          flags.push("review_amount_missing");
          quality.reviewOrdersWithoutAmount += 1;
        }
        const received = nullableNumber(review.receivedAmount);
        if (received === null) {
          flags.push("review_received_missing");
          quality.reviewOrdersWithoutReceived += 1;
        }
        reviewAmountLocal += number(amount);
        reviewReceivedLocal += number(received);
        reviewCount += Math.max(1, number(review.quantity) || 1);
      }
    } else if (nullableNumber(metric.reviewAmount) !== null || nullableNumber(metric.reviewCount) !== null) {
      reviewSource = "import";
      const importedReviewAmount = nullableNumber(metric.reviewAmount);
      const importedReviewReceived = nullableNumber(metric.reviewReceived);
      const importedReviewCount = nullableNumber(metric.reviewCount);
      reviewAmountLocal = number(importedReviewAmount);
      reviewReceivedLocal = number(importedReviewReceived);
      reviewCount = number(importedReviewCount);
      const hasImportedReview = reviewAmountLocal > 0 || reviewCount > 0;
      if (hasImportedReview && importedReviewAmount === null) {
        flags.push("review_amount_missing");
        quality.reviewOrdersWithoutAmount += 1;
      }
      if (hasImportedReview && importedReviewReceived === null) {
        flags.push("review_received_missing");
        quality.reviewOrdersWithoutReceived += 1;
      }
    }
    if(tk&&(reviewCount>orderCount||reviewAmountLocal>payLocal))flags.push("tk_review_conflict");
    const reviewAmountCny = toCny(reviewAmountLocal);
    const reviewReceivedCny = toCny(reviewReceivedLocal);
    const reviewLossCny = reviewAmountCny - reviewReceivedCny;
    const reviewCostCny = reviewLossCny + reviewCount * rule.reviewUnitCostCny;

    // 真实成交 = 支付 − 测评；当支付金额来自中台订单且无法确定本币时，用人民币直接扣减。
    const realSalesCny = Math.max(0, payCny - reviewAmountCny);
    const realSalesLocal = payLocal === null ? null : Math.max(0, payLocal - reviewAmountLocal);
    const cancellationValue = nullableNumber(metric.cancelledOrderCount);
    const cancelledOrderCount = confirmedOrders !== null && Number.isInteger(cancellationValue) && cancellationValue >= 0 && cancellationValue <= confirmedOrders
      ? cancellationValue : null;
    if (isShopee && cancelledOrderCount === null) flags.push("missing_shopee_cancellations");
    // Preserve the legacy handling-fee estimate where the cancellation split is unavailable.
    const reviewOrders = isShopee && entry.reviews.length
      ? new Set(entry.reviews.map((review, index) => text(review.orderNo) || index)).size
      : reviewCount;
    const feeCount = cancelledOrderCount === null ? (nullableNumber(metric.orderCount) ?? orderCount) : orderCount - cancelledOrderCount;
    const feeOrderCount = Math.max(0, feeCount - reviewOrders);
    const realOrders = isShopee && cancelledOrderCount === null ? null : feeOrderCount;

    // 推广费：外币，含税换算人民币。
    const accountCost=tk&&!tokoOnly?nullableNumber(tk.cost):null;
    const adFx=accountCost===null?0:tk.adCurrency===currency?rateToCny:
      (tk.adCurrency==="CNY"?1:(rateLookup.get(tk.adCurrency)||[]).filter(x=>x.effectiveDate<=entry.date).at(-1)?.rateToCny||0);
    const adCny=adFx>0?accountCost*adFx:null;
    if(tk&&!tokoOnly&&accountCost!==null&&!adFx)flags.push("tk_fx_missing");
    const adOnsiteLocal = adCny!==null&&rateToCny>0 ? adCny/rateToCny : nullableNumber(metric.adOnsite);
    if(tk&&!tokoOnly&&adOnsiteLocal===null)flags.push("tk_ads_missing");
    const adOffsiteLocal = nullableNumber(metric.adOffsite);
    if (adOnsiteLocal === null && adOffsiteLocal === null) {
      flags.push("missing_ad");
      quality.rowsWithoutAd += 1;
    }
    const adOnsiteCny = toCny(number(adOnsiteLocal) * (1 + rule.adTaxRate));
    const adOffsiteCny = toCny(number(adOffsiteLocal) * (1 + rule.adTaxRate));
    const receivedAdCredit = isShopee ? nullableNumber(metric.adRebate) : null;
    const adRebateLocal = receivedAdCredit !== null && receivedAdCredit >= 0 ? receivedAdCredit : null;
    const adRebateCny = adRebateLocal === null ? null : toCny(adRebateLocal);
    const adNetLocal = (number(adOnsiteLocal) + number(adOffsiteLocal)) * (1 + rule.adTaxRate) - number(adRebateLocal);
    const adTotalCny = adOnsiteCny + adOffsiteCny - number(adRebateCny);

    const rawImpressions = nullableNumber(metric.impressions);
    const impressions = isShopee && !validTrafficCount(rawImpressions) ? null : rawImpressions;
    const visitors = nullableNumber(metric.visitors);
    const clickValue = nullableNumber(metric.productClicks);
    const productClicks = (isShopee||tk&&!tokoOnly) && validTrafficCount(clickValue) ? clickValue : null;
    const addToCart = nullableNumber(metric.addToCart);
    if (!tokoOnly&&(impressions === null || visitors === null || addToCart === null || (tk&&productClicks===null))) {
      flags.push("missing_traffic");
      quality.rowsWithoutTraffic += 1;
    }
    if (shop.standalone) flags.push("missing_system_orders");
    if(tk&&!splitCost&&orderCount>0&&((rule.useSystemProductCost&&metric.productCostCny==null&&!(system.productCostCny>0))||
      (rule.useSystemOperationFee&&metric.operationFeeCny==null&&system.packagingFeeCny==null)))flags.push("tk_cost_missing");

    // 广告费为空可能代表当天确实没有投放，只提示、不阻断完整性。
    // 其余关键原始数据缺失会让成交、流量、测评或利润口径失真，必须从经营合计中隔离。
    const incompleteReasons = [...new Set(flags.filter((flag) => [
      "missing_platform_revenue",
      "missing_platform_orders",
      "missing_traffic",
      "missing_rate",
      "review_amount_missing",
      "review_received_missing",
      "missing_system_orders",
      "source_partial","tk_ads_missing","tk_fx_missing","tk_channel_missing","tk_data_missing","tk_cost_missing",
      "tk_channel_cost","tk_total_conflict","tk_review_conflict","tk_legacy",
    ].includes(flag)))];
    const dataStatus = incompleteReasons.length ? "incomplete" : "complete";
    quality[dataStatus === "complete" ? "completeRows" : "incompleteRows"] += 1;
    for (const reason of incompleteReasons) quality.incompleteByReason[reason] = (quality.incompleteByReason[reason] || 0) + 1;

    // 成本：导入值优先；未导入且规则允许时，使用中台产品成本 / 打包费。
    const metricProductCost = nullableNumber(metric.productCostCny);
    const metricOperationFee = nullableNumber(metric.operationFeeCny);
    const productCostCny = metricProductCost !== null ? metricProductCost
      : rule.useSystemProductCost ? number(system.productCostCny) : 0;
    const productCostSource = metricProductCost !== null ? "import" : rule.useSystemProductCost && entry.system ? "system" : "none";
    const operationFeeCny = metricOperationFee !== null ? metricOperationFee
      : rule.useSystemOperationFee ? number(system.packagingFeeCny) : 0;
    const operationFeeSource = metricOperationFee !== null ? "import" : rule.useSystemOperationFee && entry.system ? "system" : "none";

    const perOrderFeeCny = rule.perOrderFeeCurrency === "CNY" ? rule.perOrderFee : toCny(rule.perOrderFee);
    let profitCny;
    if (rule.mode === "stacked") {
      profitCny = ((realSalesCny * rule.stackedNetRate - adTotalCny) * rule.stackedFactor1) * rule.stackedFactor2
        - reviewCostCny - feeOrderCount * perOrderFeeCny - productCostCny - realSalesCny * rule.stackedExtraRate - operationFeeCny;
    } else {
      profitCny = realSalesCny * (1 - rule.commissionRate) - feeOrderCount * perOrderFeeCny
        - adTotalCny - reviewCostCny - productCostCny - operationFeeCny;
    }
    // 平台扣费 = 收入中除显式成本以外被公式扣掉的部分（佣金、每单费用、税费系数等）。
    const platformFeeCny = realSalesCny - adTotalCny - reviewCostCny - productCostCny - operationFeeCny - profitCny;

    const row = {
      date: entry.date,
      shopKey: shop.shopKey,
      shopName: shop.shopName,
      country: shop.country,
      platform: shop.platform,
      projectGroup: shop.projectGroup,
      currency,
      localPerCny: round(localPerCny, 4),
      rateSource: rule.fixedLocalPerCny > 0 ? "fixed" : "market",
      ruleId: rule.id,
      ruleMode: rule.mode,
      payLocal,
      payCny,
      impressions: isShopee ? impressions : number(impressions),
      visitors: number(visitors),
      orderCount,
      productClicks,
      cancelledOrderCount,
      addToCart: number(addToCart),
      reviewAmountLocal,
      reviewReceivedLocal,
      reviewAmountCny,
      reviewReceivedCny,
      reviewLossCny,
      reviewCount,
      reviewCostCny,
      realSalesLocal,
      realSalesCny,
      realOrders,
      adOnsiteLocal,
      adOffsiteLocal,
      adOnsiteCny,
      adOffsiteCny,
      adRebateLocal,
      adRebateCny,
      adNetLocal,
      adTotalCny,
      productCostCny,
      operationFeeCny,
      platformFeeCny,
      profitCny,
      salesChannel: text(metric.salesChannel),
      salesChannels: Array.isArray(metric.salesChannels) ? metric.salesChannels : [],
      purchaseChannel: text(metric.purchaseChannel),
      timezone: text(metric.timezone),
      definitionVersion: text(metric.definitionVersion),
      sourceDataStatus: text(metric.dataStatus).toUpperCase(),
      missingModules: sourceMissingModules,
      buyerCount: nullableNumber(metric.buyerCount),
      sellerGmvCny: nullableToCny(metric.sellerGmv),
      affiliateGmvCny: nullableToCny(metric.affiliateGmv),
      productCardGmvCny: nullableToCny(metric.productCardGmv),
      videoGmvCny: nullableToCny(metric.videoGmv),
      liveGmvCny: nullableToCny(metric.liveGmv),
      unattributedGmvCny: nullableToCny(metric.unattributedGmv),
      adsCostCny: nullableToCny(metric.adsCost),
      adsGrossRevenueCny: nullableToCny(metric.adsGrossRevenue),
      refundAmountCny: nullableToCny(metric.refundAmount),
      cancelAmountCny: nullableToCny(metric.cancelAmount),
      stockOnHand: nullableNumber(metric.stockOnHand),
      systemOrderCount: number(system.orderCount),
      systemSalesCny: number(system.salesCny),
      sources: {
        revenue: paySource,
        traffic: visitors !== null ? fieldSource(metric, "visitors") : impressions !== null ? fieldSource(metric, "impressions") : "none",
        ad: adCny!==null?"ziniao":adOnsiteLocal !== null ? fieldSource(metric, "adOnsite") : adOffsiteLocal !== null ? fieldSource(metric, "adOffsite") : "none",
        review: appliedReviews.length&&appliedReviews.every(x=>x.autoTrial)?"warehouse":reviewSource,
        productCost: productCostSource,
        operationFee: operationFeeSource,
      },
      flags: [...new Set(flags)],
      dataStatus,
      incompleteReasons,
      standaloneShop: Boolean(shop.standalone),
      updatedAt: text(metric.updatedAt),
      updatedBy: text(metric.updatedBy),
    };
    if(tk||metric.joinUnavailable){
      const hasAd=adOnsiteLocal!==null&&!tokoOnly&&rateToCny>0;
      Object.assign(row,{
        tkVerified:true,ttOrders:tokoOnly?null:metric.tk?.ttOrders??metricOrders,
        ttSalesCny:tokoOnly?null:nullableToCny(tk?.ttPay??metricPay),
        tokoOrders:salesChannelFilter==="TIKTOK_SHOP"?null:tk?.toko?.orders??null,tokoSalesCny:salesChannelFilter==="TIKTOK_SHOP"?null:nullableToCny(tk?.toko?.gmv),
        ttTrafficOrders:tokoOnly?null:Math.max(0,(tk?.ttOrders??metricOrders)-reviewCount),
        autoTrialCount:appliedReviews.filter(x=>x.autoTrial).length,
        impressions,visitors,addToCart,
        adAccountUsd:tk?.adCurrency==="USD"?accountCost:null,
        adsCostCny:adCny,adsGrossRevenueCny:adFx&&tk?.adRevenue!=null?tk.adRevenue*adFx:null,
        adTotalCny:hasAd?adTotalCny:null,adOnsiteCny:hasAd?adOnsiteCny:null,
        profitCny:incompleteReasons.length?null:profitCny,platformFeeCny:incompleteReasons.length?null:platformFeeCny,
        sourceDataStatus:incompleteReasons.length?"PARTIAL":"COMPLETE",
      });
      if(flags.includes("tk_review_conflict")||flags.includes("review_amount_missing")){
        row.realOrders=null;row.realSalesCny=null;row.realSalesLocal=null;
      }
      if(splitCost||flags.includes("tk_cost_missing")){row.productCostCny=null;row.operationFeeCny=null}
      if(flags.includes("review_received_missing")){row.reviewReceivedLocal=null;row.reviewReceivedCny=null;row.reviewCostCny=null;row.reviewLossCny=null}
    }
    rows.push(row);
  }

  rows.sort((left, right) => right.date.localeCompare(left.date) || left.shopName.localeCompare(right.shopName, "zh-CN"));

  function summarize(sourceRows, dataStatus) {
    const shopSummaries = new Map();
    const total = emptySums();
    const currencies = new Set();
    for (const row of sourceRows) {
      const summary = shopSummaries.get(row.shopKey) || {
        shopKey: row.shopKey,
        shopName: row.shopName,
        country: row.country,
        platform: row.platform,
        projectGroup: row.projectGroup,
        currency: row.currency,
        ruleId: row.ruleId,
        ruleMode: row.ruleMode,
        standaloneShop: row.standaloneShop,
        dataStatus,
        flagCounts: {},
        sums: emptySums(),
      };
      addSums(summary.sums, row);
      for (const flag of row.flags) summary.flagCounts[flag] = (summary.flagCounts[flag] || 0) + 1;
      shopSummaries.set(row.shopKey, summary);
      addSums(total, row);
      currencies.add(row.currency);
    }
    return { shopSummaries, total, currencies };
  }

  const complete = summarize(rows.filter((row) => row.dataStatus === "complete"), "complete");
  const incomplete = summarize(rows.filter((row) => row.dataStatus === "incomplete"), "incomplete");
  quality.standaloneShopCount = new Set(rows.filter((row) => row.standaloneShop).map((row) => row.shopKey)).size;

  // Summary requests do not need thousands of individual margin and ROI calculations.
  const publicRows = deferDetails ? rows : rows.map(formatDailyRow);
  const observed=rows.filter(row=>row.tkVerified);
  const verified=summarize(observed,"verified");
  const tiktokRows = publicRows.filter(row => row.tkVerified || (normalizedPlatform(row.platform) === "tiktok" &&
    !row.flags.includes("tk_legacy") && !row.flags.includes("missing_platform_orders") && !row.flags.includes("missing_platform_revenue")));
  const sumTikTok = (field) => {
    // The public daily rows round these two fields before the TikTok rollup.
    const roundDaily = deferDetails && (field === "payCny" || field === "orderCount");
    const supplied = tiktokRows.map(row => nullableNumber(roundDaily ? round(row[field], 2) : row[field]))
      .filter(value => value !== null);
    return supplied.length ? round(supplied.reduce((sum, value) => sum + value, 0), 2) : null;
  };
  const latestStockByShop = new Map();
  for (const row of [...tiktokRows].sort((left, right) => left.date.localeCompare(right.date))) {
    const stock = nullableNumber(row.stockOnHand);
    if (stock !== null) latestStockByShop.set(row.shopKey, stock);
  }
  const stockOnHand = latestStockByShop.size
    ? round([...latestStockByShop.values()].reduce((sum, value) => sum + value, 0), 2)
    : null;
  const adsCostCny = sumTikTok("adsCostCny");
  const adsGrossRevenueCny = sumTikTok("adsGrossRevenueCny");
  const tiktok = {
    available: tiktokRows.length > 0,
    coverage:{days:observed.length,ttOrders:sumTikTok("ttOrders"),tokoOrders:sumTikTok("tokoOrders"),
      tokoDays:observed.filter(x=>x.tokoOrders!=null).length,idDays:observed.filter(x=>x.shopKey.startsWith("ID|")).length,
      adDays:observed.filter(x=>x.adsCostCny!=null).length,trials:sumTikTok("autoTrialCount")},
    channels: [...new Set(tiktokRows.flatMap((row) => row.salesChannels?.length ? row.salesChannels : [row.salesChannel]).filter(Boolean))],
    dataStatus: tiktokRows.length && tiktokRows.every((row) => row.sourceDataStatus === "COMPLETE" && !row.missingModules?.length) ? "COMPLETE" : "PARTIAL",
    missingModules: [...new Set(tiktokRows.flatMap((row) => row.missingModules || []))],
    business: {
      gmvCny: sumTikTok("payCny"),
      orders: sumTikTok("orderCount"),
      buyers: sumTikTok("buyerCount"),
      refundCny: sumTikTok("refundAmountCny"),
      cancelCny: sumTikTok("cancelAmountCny"),
      stockOnHand,
    },
    source: { sellerGmvCny: sumTikTok("sellerGmvCny"), affiliateGmvCny: sumTikTok("affiliateGmvCny") },
    content: {
      productCardGmvCny: sumTikTok("productCardGmvCny"),
      videoGmvCny: sumTikTok("videoGmvCny"),
      liveGmvCny: sumTikTok("liveGmvCny"),
      unattributedGmvCny: sumTikTok("unattributedGmvCny"),
    },
    ads: {
      costCny: adsCostCny,
      grossRevenueCny: adsGrossRevenueCny,
      roas: adsCostCny === null || adsGrossRevenueCny === null ? null : ratio(adsGrossRevenueCny, adsCostCny),
    },
  };

  const channelShops = salesChannelFilter ? new Set(publicRows.map((row) => row.shopKey)) : null;
  return {
    filters: { dateFrom, dateTo, shopKey: shopFilter, projectGroup: groupFilter, country: text(filters.country), platform: text(filters.platform), salesChannel: salesChannelFilter },
    shopRoster: [...shopByKey.values()].filter((shop) => matchesShop(shop) && (!channelShops || channelShops.has(shop.shopKey))),
    rows: publicRows,
    shops: [...complete.shopSummaries.values()]
      .map((summary) => {
        const { sums, ...rest } = summary;
        return { ...rest, incompleteDays: incomplete.shopSummaries.get(summary.shopKey)?.sums.days || 0, ...withRatios(sums, { singleCurrency: true }) };
      })
      .sort((left, right) => right.realSalesCny - left.realSalesCny || left.shopName.localeCompare(right.shopName, "zh-CN")),
    verifiedRowCount:observed.length,
    verifiedShops:[...verified.shopSummaries.values()].map(({sums,...summary})=>({
      ...summary,incompleteDays:incomplete.shopSummaries.get(summary.shopKey)?.sums.days||0,...withRatios(sums)
    })).sort((a,b)=>a.shopName.localeCompare(b.shopName,"zh-CN")),
    incompleteShops: [...incomplete.shopSummaries.values()]
      .map((summary) => {
        const { sums, ...rest } = summary;
        return { ...rest, completeDays: complete.shopSummaries.get(summary.shopKey)?.sums.days || 0, ...withRatios(sums, { singleCurrency: true }) };
      })
      .sort((left, right) => right.days - left.days || left.shopName.localeCompare(right.shopName, "zh-CN")),
    totals: withRatios(complete.total, { singleCurrency: complete.currencies.size <= 1 }),
    incompleteTotals: withRatios(incomplete.total, { singleCurrency: incomplete.currencies.size <= 1 }),
    currencies: [...complete.currencies],
    incompleteCurrencies: [...incomplete.currencies],
    quality,
    rules: normalizedRules,
    tiktok,
  };
}

// ---------------------------------------------------------------------------
// 导入：支持运营现有 Excel 直接复制粘贴（制表符）或 CSV
// ---------------------------------------------------------------------------

const HEADER_ALIASES = [
  ["date", ["日期", "date", "统计日期", "数据日期"]],
  ["shop", ["店铺", "店铺名称", "店铺名", "shop", "shopname", "store"]],
  ["shopKey", ["店铺键", "shopkey"]],
  ["country", ["国家", "站点", "country", "site"]],
  ["platform", ["平台", "platform"]],
  ["currency", ["币种", "currency"]],
  ["payAmount", ["支付金额", "销售额", "gmv", "payamount"]],
  ["impressions", ["展示数", "曝光数", "曝光", "展示", "impressions"]],
  ["visitors", ["访客数", "访客", "visitors"]],
  ["orderCount", ["订单数", "订单量", "orders", "ordercount"]],
  ["addToCart", ["加购人数", "加购数", "加购", "addtocart"]],
  ["reviewAmount", ["测评金额", "reviewamount"]],
  ["reviewReceived", ["实际收款金额", "实际收款", "reviewreceived"]],
  ["reviewCount", ["测评数量", "测评单数", "reviewcount"]],
  ["adOnsite", ["站内推广费", "站内推广", "广告费", "adonsite"]],
  ["adRebate", ["广告返现", "广告返现本币", "Shopee广告返现(本币)", "免费广告额度", "adrebate"]],
  ["adOffsite", ["站外推广费", "站外推广", "adoffsite"]],
  ["productCostCny", ["产品成本", "productcost", "productcostcny"]],
  ["operationFeeCny", ["操作费", "operationfee", "operationfeecny"]],
  ["salesChannel", ["销售渠道", "渠道", "saleschannel"]],
  ["purchaseChannel", ["购买渠道", "purchasechannel"]],
  ["timezone", ["时区", "timezone"]],
  ["definitionVersion", ["口径版本", "定义版本", "definitionversion"]],
  ["dataStatus", ["数据状态", "完整度", "datastatus"]],
  ["missingModules", ["缺失模块", "missingmodules"]],
  ["buyerCount", ["买家数", "买家人数", "buyers", "buyercount"]],
  ["sellerGmv", ["商家自营gmv", "自营gmv", "sellergmv"]],
  ["affiliateGmv", ["达人gmv", "联盟gmv", "affiliategmv"]],
  ["productCardGmv", ["商品卡gmv", "productcardgmv"]],
  ["videoGmv", ["短视频gmv", "videogmv"]],
  ["liveGmv", ["直播gmv", "livegmv"]],
  ["unattributedGmv", ["未归因gmv", "unattributedgmv"]],
  ["adsCost", ["广告消耗", "广告成本", "adscost"]],
  ["adsGrossRevenue", ["广告成交额", "广告归因收入", "adsgrossrevenue"]],
  ["refundAmount", ["退款金额", "refundamount"]],
  ["cancelAmount", ["取消金额", "cancelamount"]],
  ["productClicks", ["商品点击数", "商品卡点击数", "productclicks"]],
  ["confirmedOrderCount", ["已确认订单数", "确认订单数", "confirmedorders", "confirmedordercount"]],
  ["cancelledOrderCount", ["取消订单数", "已取消订单数", "cancelledorders", "canceledorders", "cancelledordercount"]],
  ["stockOnHand", ["期末库存", "可用库存", "stockonhand"]],
];

function headerKey(value) {
  const raw = text(value);
  // 带「人民币」的列是表格里的换算结果，统一由中台重新计算，不导入。
  if (!raw || raw.includes("人民币")) return "";
  const token = normalizedToken(raw);
  for (const [key, aliases] of HEADER_ALIASES) {
    if (aliases.some((alias) => normalizedToken(alias) === token)) return key;
  }
  return "";
}

function splitDelimited(textContent) {
  const content = String(textContent ?? "").replace(/^﻿/, "");
  const firstLine = content.split(/\r?\n/, 1)[0] || "";
  const delimiter = content.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    if (quoted) {
      if (char === '"') {
        if (content[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && content[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cellValue) => text(cellValue)));
}

function pad(value) {
  return String(value).padStart(2, "0");
}

export function parseReportDate(value, defaultYear = new Date().getFullYear()) {
  const raw = text(value);
  if (!raw) return "";
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Math.floor(Number(raw));
    if (serial > 30000 && serial < 80000) {
      const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    }
  }
  let match = raw.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (match) return `${match[1]}-${pad(match[2])}-${pad(match[3])}`;
  match = raw.match(/^(\d{1,2})[-/.月](\d{1,2})[日号]?$/);
  if (match) return `${defaultYear}-${pad(match[1])}-${pad(match[2])}`;
  match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) return `${match[3]}-${pad(match[1])}-${pad(match[2])}`;
  return "";
}

function locateHeader(rows) {
  for (let index = 0; index < Math.min(rows.length, 10); index += 1) {
    const keys = rows[index].map(headerKey);
    if (keys.includes("shop") || keys.includes("shopKey")) {
      const previous = index > 0 ? rows[index - 1] : [];
      // 运营表第二行是字段名，被合并的列（如「产品成本」）名字在第一行。
      const merged = rows[index].map((cellValue, column) => headerKey(cellValue) || (text(cellValue) ? "" : headerKey(previous[column])));
      return { index, keys: merged };
    }
  }
  return null;
}

/**
 * 解析导入文本，返回规范化后的行；不访问数据库。
 */
export function parseShopDailyImport(content, { defaultYear = new Date().getFullYear(), defaultCountry = "", defaultPlatform = "" } = {}) {
  const table = splitDelimited(content);
  const header = locateHeader(table);
  if (!header) {
    return { rows: [], errors: [{ line: 0, message: "没有找到表头：至少需要「日期」和「店铺」两列。" }], skipped: 0, columns: [] };
  }
  if (!header.keys.includes("date")) {
    return { rows: [], errors: [{ line: header.index + 1, message: "表头缺少「日期」列。" }], skipped: 0, columns: [] };
  }
  const columns = [...new Set(header.keys.filter(Boolean))];
  const rows = [];
  const errors = [];
  let skipped = 0;
  let carriedDate = "";
  for (let index = header.index + 1; index < table.length; index += 1) {
    const cells = table[index];
    const record = {};
    header.keys.forEach((key, column) => {
      if (key && record[key] === undefined) record[key] = cells[column];
    });
    const rawDate = text(record.date);
    if (/汇总|合计|总计/.test(rawDate) || /汇总|合计|总计/.test(text(record.shop))) {
      skipped += 1;
      continue;
    }
    const parsedDate = parseReportDate(rawDate, defaultYear);
    if (rawDate && !parsedDate) {
      errors.push({ line: index + 1, message: `无法识别日期「${rawDate}」` });
      continue;
    }
    if (parsedDate) carriedDate = parsedDate;
    const shop = text(record.shop);
    const shopKey = text(record.shopKey);
    // 运营表为每天预留了用数字占位的空行。
    if ((!shop && !shopKey) || /^\d+$/.test(shop)) {
      skipped += 1;
      continue;
    }
    const values = {};
    for (const field of METRIC_FIELDS) {
      if (record[field] === undefined) continue;
      const numeric = nullableNumber(record[field]);
      if (["productClicks", "confirmedOrderCount", "cancelledOrderCount"].includes(field)
        && numeric !== null && (!Number.isInteger(numeric) || numeric < 0)) {
        errors.push({ line: index + 1, message: "「" + (shop || shopKey) + "」的商品点击、已确认订单和取消订单须为非负整数。" });
        continue;
      }
      if (field === "adRebate" && numeric !== null && numeric < 0) {
        errors.push({ line: index + 1, message: "Shopee 广告返现须为非负金额。" });
        continue;
      }
      if (numeric === null && text(record[field])) {
        errors.push({ line: index + 1, message: `「${shop || shopKey}」的 ${field} 不是数字：${text(record[field])}` });
      }
      if (numeric !== null) values[field] = numeric;
    }
    if (!Object.keys(values).length) {
      skipped += 1;
      continue;
    }
    if (!carriedDate) {
      errors.push({ line: index + 1, message: `「${shop}」缺少日期` });
      continue;
    }
    rows.push({
      line: index + 1,
      date: carriedDate,
      shopName: shop,
      shopKey,
      country: text(record.country) || defaultCountry,
      platform: text(record.platform) || defaultPlatform,
      currency: text(record.currency).toUpperCase(),
      salesChannel: text(record.salesChannel).toUpperCase(),
      purchaseChannel: text(record.purchaseChannel).toUpperCase(),
      timezone: text(record.timezone),
      definitionVersion: text(record.definitionVersion),
      dataStatus: text(record.dataStatus).toUpperCase(),
      missingModules: text(record.missingModules).split(/[|,，、]/u).map(text).filter(Boolean),
      ...values,
    });
  }
  return { rows, errors, skipped, columns };
}

// ---------------------------------------------------------------------------
// 店铺匹配
// ---------------------------------------------------------------------------

export function buildShopMatcher(shops = []) {
  const index = new Map();
  const known = new Map();
  for (const shop of Array.isArray(shops) ? shops : []) {
    const identity = shopIdentity(shop);
    if (!identity.shopKey) continue;
    known.set(identity.shopKey, identity);
    const names = [shop.displayName, shop.rawName, shop.alias, shop.miaoshouShopName, shop.miaoshouAlias, shop.shopName]
      .map(normalizedToken)
      .filter(Boolean);
    for (const name of new Set(names)) {
      const list = index.get(name) || [];
      list.push(identity);
      index.set(name, list);
    }
  }
  return function match({ shopKey = "", shopName = "", country = "", platform = "" } = {}) {
    if (text(shopKey)) {
      const exact = known.get(text(shopKey));
      return exact ? { status: "matched", shop: exact } : { status: "unknown_key", shop: null };
    }
    const countryKey = text(country) ? normalizedCountryKey(country) : "";
    const platformKey = normalizedPlatform(platform);
    let candidates = index.get(normalizedToken(shopName)) || [];
    if (countryKey) candidates = candidates.filter((shop) => !shop.countryKey || shop.countryKey === countryKey);
    if (platformKey) candidates = candidates.filter((shop) => normalizedPlatform(shop.platform) === platformKey);
    const unique = [...new Map(candidates.map((shop) => [shop.shopKey, shop])).values()];
    if (unique.length === 1) return { status: "matched", shop: unique[0] };
    if (unique.length > 1) return { status: "ambiguous", shop: null, candidates: unique.map((shop) => `${shop.shopName}（${shop.platform || "未知平台"}·${shop.country}）`) };
    // 中台订单里还没有的店铺（例如新店），按 国家|平台|店铺名 建立独立店铺键。
    const standaloneKey = shopDirectoryKey({ country: countryKey || country, platform: platformKey || "manual", rawShopName: shopName });
    return {
      status: "standalone",
      shop: standaloneKey ? {
        shopKey: standaloneKey,
        shopName: text(shopName),
        country: COUNTRY_NAMES[countryKey] || text(country),
        countryKey,
        platform: platformKey || "manual",
        projectGroup: "",
      } : null,
    };
  };
}

function validTrafficCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function invalidShopeeTrafficFields(platform, values = {}) {
  if (normalizedPlatform(platform) !== "shopee") return [];
  return ["impressions", "productClicks"].filter(field =>
    values[field] != null && !validTrafficCount(nullableNumber(values[field])));
}

/** 解析并匹配店铺，产出可写入数据库的指标行。 */
export function prepareShopDailyMetrics(parsedRows = [], shops = []) {
  const match = buildShopMatcher(shops);
  const prepared = [];
  const errors = [];
  const warnings = [];
  const standalone = new Map();
  for (const row of parsedRows) {
    const result = match(row);
    if (!result.shop) {
      const label = row.shopName || row.shopKey;
      errors.push({
        line: row.line || 0,
        message: result.status === "ambiguous"
          ? `「${label}」匹配到多个店铺：${result.candidates.join("、")}。请补充「平台」或「国家」列。`
          : `「${label}」不是有效的店铺。`,
      });
      continue;
    }
    if (result.status === "standalone") standalone.set(result.shop.shopKey, result.shop.shopName);
    const values = {};
    for (const field of METRIC_FIELDS) if (row[field] !== undefined && row[field] !== null) values[field] = row[field];
    // Historical product-card responses can contain -1000000. Strip invalid counts
    // before merging rows so a late retry cannot erase an earlier valid sample.
    const invalid = invalidShopeeTrafficFields(result.shop.platform, values);
    if (invalid.length) {
      for (const field of invalid) delete values[field];
      const labels = invalid.map(field => field === "impressions" ? "曝光" : "商品点击");
      warnings.push({ line: row.line || 0, message: `Shopee ${row.date} 的${labels.join("、")}不是有效的非负整数，已跳过异常字段并保留原值。` });
      if (!Object.keys(values).length) continue;
    }
    prepared.push({
      shopKey: result.shop.shopKey,
      shopName: result.shop.shopName,
      country: result.shop.country,
      platform: result.shop.platform,
      date: row.date,
      currency: row.currency || "",
      salesChannel: text(row.salesChannel).toUpperCase(),
      purchaseChannel: text(row.purchaseChannel).toUpperCase(),
      timezone: text(row.timezone),
      definitionVersion: text(row.definitionVersion),
      dataStatus: text(row.dataStatus).toUpperCase(),
      missingModules: Array.isArray(row.missingModules) ? row.missingModules : [],
      standalone: result.status === "standalone",
      values,
      lines: row.line ? [row.line] : [],
    });
  }
  for (const [key, name] of standalone) {
    warnings.push({ shopKey: key, message: `「${name}」在中台订单里还没有出现，已作为独立店铺记录，后续出现订单后可在店铺归属中核对。` });
  }
  // 同一店铺同一天出现多次时，以最后一行为准。
  const merged = new Map();
  for (const row of prepared) {
    const key = `${row.shopKey}\u0000${row.date}\u0000${text(row.salesChannel).toUpperCase()}`;
    const current = merged.get(key);
    merged.set(key, current ? { ...current, ...row, values: { ...current.values, ...row.values }, lines: [...(current.lines || []), ...(row.lines || [])] } : row);
  }
  return { rows: [...merged.values()], errors, warnings };
}

// ---------------------------------------------------------------------------
// 经营贡献事实 -> 店铺日汇总（在查询 Worker 中运行）
// ---------------------------------------------------------------------------

export function aggregateSystemShopDaily(facts = [], { dateFrom = "", dateTo = "", orderNos = [] } = {}) {
  const wanted = new Set((Array.isArray(orderNos) ? orderNos : []).map(text).filter(Boolean));
  const groups = new Map();
  const orderLookup = {};
  for (const fact of Array.isArray(facts) ? facts : []) {
    const date = text(fact.orderDate);
    const orderNo = text(fact.orderNo || fact.sourceOrderId);
    if (wanted.size && orderNo && wanted.has(orderNo)) {
      const current = orderLookup[orderNo] || { shopKey: text(fact.shopKey), date, amount: 0, currency: text(fact.currency).toUpperCase() };
      if (fact.salesAmountValid) current.amount += number(fact.salesAmount);
      orderLookup[orderNo] = current;
    }
    const shopKey = text(fact.shopKey);
    if (!shopKey || !date || (dateFrom && date < dateFrom) || (dateTo && date > dateTo)) continue;
    const key = `${shopKey}\u0000${date}`;
    const group = groups.get(key) || {
      shopKey,
      date,
      shopName: text(fact.shopName),
      country: text(fact.country),
      platform: text(fact.platform),
      projectGroup: text(fact.projectGroup),
      orders: new Set(),
      quantity: 0,
      currencies: new Map(),
      salesCny: 0,
      productCostCny: 0,
      packagingFeeCny: 0,
      revenueCoveredLines: 0,
      lines: 0,
    };
    group.orders.add(text(fact.orderIdentity) || orderNo);
    group.quantity += number(fact.quantity);
    group.lines += 1;
    if (fact.salesAmountValid && text(fact.currency)) {
      const currency = text(fact.currency).toUpperCase();
      group.currencies.set(currency, (group.currencies.get(currency) || 0) + number(fact.salesAmount));
    }
    if (fact.revenueCovered) {
      group.salesCny += number(fact.salesCny);
      group.revenueCoveredLines += 1;
    }
    group.productCostCny += number(fact.productCostCny);
    group.packagingFeeCny += number(fact.packagingFeeCny);
    groups.set(key, group);
  }
  const rows = [...groups.values()].map((group) => {
    const [currency = "", salesAmount = 0] = [...group.currencies.entries()].sort((left, right) => right[1] - left[1])[0] || [];
    return {
      shopKey: group.shopKey,
      date: group.date,
      shopName: group.shopName,
      country: group.country,
      platform: group.platform,
      projectGroup: group.projectGroup,
      orderCount: group.orders.size,
      quantity: round(group.quantity, 4),
      currency,
      salesAmount: group.currencies.size === 1 ? round(salesAmount, 4) : 0,
      salesCny: round(group.salesCny, 4),
      productCostCny: round(group.productCostCny, 4),
      packagingFeeCny: round(group.packagingFeeCny, 4),
      revenueCoverageRate: group.lines ? round(group.revenueCoveredLines / group.lines, 4) : 0,
    };
  });
  return { rows, orderLookup };
}

// ---------------------------------------------------------------------------
// 订单穿透：按平台订单合并商品行，供店铺日报查看具体订单。
// ---------------------------------------------------------------------------

export function buildShopDailyOrderDrilldown(facts = [], options = {}) {
  return dailyOrderPage(prepareDailyOrders(facts, options), options);
}

export function prepareDailyOrders(facts = [], {
  dateFrom = "",
  dateTo = "",
  shopKey = "",
  platform = "",
  search = "",
} = {}) {
  const from = text(dateFrom);
  const to = text(dateTo);
  const targetShop = text(shopKey);
  const targetPlatform = normalizedPlatform(platform);
  const keyword = text(search).normalize("NFKC").toLowerCase();
  const groups = new Map();

  for (const fact of Array.isArray(facts) ? facts : []) {
    const date = text(fact.orderDate).slice(0, 10);
    if (!date || (from && date < from) || (to && date > to)) continue;
    if (targetShop && text(fact.shopKey) !== targetShop) continue;
    if (targetPlatform && normalizedPlatform(fact.platform) !== targetPlatform) continue;
    const orderNo = text(fact.orderNo || fact.sourceOrderId || fact.orderIdentity);
    const identity = text(fact.orderIdentity) || [text(fact.sourceSystem), text(fact.shopKey), orderNo].join("|");
    if (!identity || !orderNo) continue;
    let order = groups.get(identity);
    if (!order) {
      order = {
        orderKey: identity,
        orderNo,
        sourceOrderId: text(fact.sourceOrderId),
        orderDate: date,
        createdAt: text(fact.createdAt),
        shippedAt: text(fact.shippedAt),
        shopKey: text(fact.shopKey),
        shopName: text(fact.shopName || fact.rawShopName || fact.shopKey),
        shopUrl: text(fact.shopUrl),
        platform: text(fact.platform),
        country: text(fact.country),
        projectGroup: text(fact.projectGroup),
        status: text(fact.status),
        sourceSystem: text(fact.sourceSystem),
        currency: text(fact.currency).toUpperCase(),
        quantity: 0,
        salesAmount: 0,
        salesCny: 0,
        productCostCny: 0,
        packagingFeeCny: 0,
        items: new Map(),
      };
      groups.set(identity, order);
    }
    order.quantity += Math.max(0, number(fact.quantity));
    order.salesAmount += Math.max(0, number(fact.salesAmount));
    order.salesCny += Math.max(0, number(fact.salesCny));
    order.productCostCny += Math.max(0, number(fact.productCostCny));
    order.packagingFeeCny += Math.max(0, number(fact.packagingFeeCny));
    if (!order.status && fact.status) order.status = text(fact.status);
    if (!order.createdAt && fact.createdAt) order.createdAt = text(fact.createdAt);
    if (!order.shippedAt && fact.shippedAt) order.shippedAt = text(fact.shippedAt);
    if (!order.shopUrl && fact.shopUrl) order.shopUrl = text(fact.shopUrl);
    const sku = text(fact.sku || fact.skuNo || fact.countrySku);
    const productName = text(fact.productName) || sku || "未识别商品";
    const itemKey = `${sku}\u0000${productName}`;
    const item = order.items.get(itemKey) || {
      sku,
      productName,
      imageUrl: text(fact.imageUrl),
      quantity: 0,
      salesCny: 0,
      productCostCny: 0,
    };
    item.quantity += Math.max(0, number(fact.quantity));
    item.salesCny += Math.max(0, number(fact.salesCny));
    item.productCostCny += Math.max(0, number(fact.productCostCny));
    order.items.set(itemKey, item);
  }

  // These buckets are owned by this query. Finish them in place without
  // copying the input facts or allocating a second set of order objects.
  let orders = [...groups.values()];
  for (const order of orders) {
    order.quantity = round(order.quantity, 4);
    order.salesAmount = round(order.salesAmount, 4);
    order.salesCny = round(order.salesCny);
    order.productCostCny = round(order.productCostCny);
    order.packagingFeeCny = round(order.packagingFeeCny);
    order.items = [...order.items.values()];
    for (const item of order.items) {
      item.quantity = round(item.quantity, 4);
      item.salesCny = round(item.salesCny);
      item.productCostCny = round(item.productCostCny);
    }
    order.items.sort((left, right) => right.quantity - left.quantity || left.sku.localeCompare(right.sku));
  }

  if (keyword) {
    orders = orders.filter((order) => [
      order.orderNo,
      order.sourceOrderId,
      order.shopName,
      order.status,
      order.platform,
      ...order.items.flatMap((item) => [item.sku, item.productName]),
    ].some((value) => text(value).normalize("NFKC").toLowerCase().includes(keyword)));
  }
  orders.sort((left, right) => right.orderDate.localeCompare(left.orderDate)
    || text(right.createdAt).localeCompare(text(left.createdAt))
    || left.orderNo.localeCompare(right.orderNo));

  return {
    orders,
    totals: {
      quantity: round(orders.reduce((sum, order) => sum + order.quantity, 0), 4),
      salesCny: round(orders.reduce((sum, order) => sum + order.salesCny, 0)),
      productCostCny: round(orders.reduce((sum, order) => sum + order.productCostCny, 0)),
      packagingFeeCny: round(orders.reduce((sum, order) => sum + order.packagingFeeCny, 0)),
    },
  };
}

export function dailyOrderPage({ orders, totals }, { page = 1, pageSize = 50 } = {}) {
  const safePageSize = Math.min(200, Math.max(1, Math.trunc(number(pageSize)) || 50));
  const total = orders.length;
  const pageCount = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(pageCount, Math.max(1, Math.trunc(number(page)) || 1));
  const matched = orders.slice((safePage - 1) * safePageSize, safePage * safePageSize);
  return {
    total,
    page: safePage,
    pageSize: safePageSize,
    pageCount,
    totals,
    orders: matched,
  };
}
