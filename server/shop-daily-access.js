import { effectivePermissions, normalizeDataScopes } from "./access-control.js";

export function shopDailyPermissions(authOrUser) {
  const user = authOrUser?.user || authOrUser;
  const permissions = new Set(effectivePermissions(user));
  const enabled = Boolean(user?.id) && user.status !== "disabled";
  const legacyView = permissions.has("performance_analysis") && permissions.has("performance_revenue");
  const view = enabled && ["admin", "direct"].includes(user.role) && !user.permissionOverrides?.deny?.includes("shop_daily_view")
    && (permissions.has("shop_daily_view") || permissions.has("shop_daily_edit") || legacyView);
  const scopes = normalizeDataScopes(user?.dataScopes);
  const allShops = enabled && permissions.has("performance_manage")
    && !scopes.countries.length && !scopes.warehouseIds.length && !scopes.skus.length;
  return {
    view,
    edit: view && permissions.has("shop_daily_edit"),
    revenue: view && permissions.has("performance_revenue"),
    cost: view && permissions.has("performance_cost"),
    profit: view && permissions.has("performance_profit"),
    manageRules: view && allShops && permissions.has("performance_cost"),
    allShops,
    collectorView: enabled && legacyView,
    collectorManage: allShops && legacyView,
  };
}

const REVENUE_FIELDS = [
  "ttSalesCny", "tokoSalesCny", "payLocal", "payCny", "realSalesLocal", "realSalesCny", "aovCny", "aovLocal",
  "systemSalesCny", "reviewAmountLocal", "reviewReceivedLocal", "reviewAmountCny", "reviewReceivedCny",
  "sellerGmvCny", "affiliateGmvCny", "productCardGmvCny", "videoGmvCny", "liveGmvCny", "unattributedGmvCny",
  "adsGrossRevenueCny", "refundAmountCny", "cancelAmountCny", "localPerCny",
];
const COST_FIELDS = [
  "adAccountUsd", "adAccountDays", "productCostCny", "operationFeeCny", "platformFeeCny", "reviewCostCny", "reviewLossCny",
  "adOnsiteLocal", "adOffsiteLocal", "adOnsiteCny", "adOffsiteCny", "adTotalCny", "adsCostCny", "costPerVisitorCny",
  "adRebateLocal", "adRebateCny", "adNetLocal", "adRebateEligibleDays", "adRebateKnownDays",
  "ruleId", "ruleMode", "rateSource",
];

export function projectShopDailyRow(row, permissions) {
  const next = { ...row };
  if (!permissions.revenue) for (const field of REVENUE_FIELDS) delete next[field];
  if (!permissions.cost) for (const field of COST_FIELDS) delete next[field];
  if (!permissions.revenue || !permissions.cost) delete next.roi;
  if (!permissions.cost) {
    if(next.flags)next.flags=next.flags.filter(k=>!["tk_ad_zone","tk_ad_gap"].includes(k));
    if(next.flagCounts){next.flagCounts={...next.flagCounts};delete next.flagCounts.tk_ad_zone;delete next.flagCounts.tk_ad_gap}
  }
  if (!permissions.profit) delete next.profitCny;
  if (!permissions.profit || !permissions.revenue) delete next.profitMargin;
  return next;
}

export function projectShopDailyTikTok({ available, channels, dataStatus, missingModules, business, source, content, ads, coverage }, permissions) {
  const { gmvCny, refundCny, cancelCny, ...counts } = business;
  return {
    available, channels, dataStatus, missingModules, coverage:coverage?{...coverage,adDays:permissions.cost?coverage.adDays:undefined}:undefined,
    business: permissions.revenue ? business : counts,
    source: permissions.revenue ? source : {},
    content: permissions.revenue ? content : {},
    ads: {
      ...(permissions.cost ? { costCny: ads.costCny } : {}),
      ...(permissions.revenue ? { grossRevenueCny: ads.grossRevenueCny } : {}),
      ...(permissions.cost && permissions.revenue ? { roas: ads.roas } : {}),
    },
  };
}

export function projectShopReviewOrder(row, permissions) {
  const { amount, receivedAmount, ...details } = row;
  return permissions.revenue ? row : details;
}
