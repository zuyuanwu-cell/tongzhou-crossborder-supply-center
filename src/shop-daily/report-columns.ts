import type { ShopDailyReportPayload, ShopDailyRow } from "../api";

type Access = Pick<ShopDailyReportPayload["permissions"], "revenue" | "cost" | "profit">;
export type ReportScope = "all" | "shopee" | "tiktok" | "tiktok-only" | "tokopedia" | "other";

export function reportScope(platform: string, channel = ""): ReportScope {
  if (platform === "tokopedia") return "tokopedia";
  if (platform === "all" || platform === "tiktok") {
    if (channel === "TOKOPEDIA") return "tokopedia";
    if (channel === "TIKTOK_SHOP") return "tiktok-only";
    return platform;
  }
  return platform === "shopee" ? "shopee" : "other";
}

export const isTikTokScope = (scope: ReportScope) =>
  scope === "tiktok" || scope === "tiktok-only" || scope === "tokopedia";

const standard = [
  "payAmount", "impressions", "productClicks", "visitors", "orderCount", "cancelledOrders", "cancellationRate",
  "addToCart", "review", "realOrders", "realSales", "adOnsite", "adOffsite", "adRebate", "adTotal", "roi",
  "visitRate", "addToCartRate", "conversionRate", "aov", "productCost", "operationFee", "platformFee", "profit", "profitMargin",
] as const;
export type ReportMetric = typeof standard[number];

// One ordered list drives headers, shop rows, expanded days, daily rows, totals and CSV.
// TikTok has one account spend. Count it once and keep the original currency as detail.
const tiktok: ReportMetric[] = [
  "payAmount", "orderCount", "review", "realOrders", "realSales", "aov",
  "impressions", "productClicks", "visitRate", "visitors", "addToCart", "addToCartRate", "conversionRate",
  "adTotal", "roi", "productCost", "operationFee", "platformFee", "profit", "profitMargin",
];
const tokopedia: ReportMetric[] = ["payAmount", "orderCount", "visitors"];
const other = standard.filter(k => !["adRebate", "cancelledOrders", "cancellationRate", "productClicks"].includes(k));

export function reportColumns(scope: ReportScope, access: Access): ReportMetric[] {
  const metrics = scope === "tokopedia" ? tokopedia : isTikTokScope(scope) ? tiktok : scope === "other" ? other : standard;
  return metrics.filter(metric => {
    switch (metric) {
      case "payAmount": case "realSales": case "aov": return access.revenue;
      case "adOnsite": case "adOffsite": case "adRebate": case "adTotal":
      case "productCost": case "operationFee": case "platformFee": return access.cost;
      case "roi": return access.revenue && access.cost;
      case "profit": return access.profit;
      case "profitMargin": return access.profit && access.revenue;
      default: return true;
    }
  });
}

type Field = [string, keyof ShopDailyRow];
export function metricExportFields(scope: ReportScope, access: Access): Field[] {
  const tk = isTikTokScope(scope);
  const split = scope === "tiktok" || scope === "all";
  const fields: Field[] = [];
  for (const metric of reportColumns(scope, access)) {
    switch (metric) {
      case "payAmount": {
        const name = tk ? "平台成交额" : "支付金额";
        fields.push(["汇率(本币/人民币)", "localPerCny"], [name + "(本币)", "payLocal"], [name + "(人民币)", "payCny"]);
        if (split) fields.push(["TikTok 成交额(人民币)", "ttSalesCny"], ["Tokopedia 成交额(人民币)", "tokoSalesCny"]);
        break;
      }
      case "orderCount":
        fields.push([tk ? "平台订单" : "订单数", "orderCount"]);
        if (split) fields.push(["TikTok 订单", "ttOrders"], ["Tokopedia 订单", "tokoOrders"]);
        break;
      case "impressions": fields.push([tk ? "TikTok 展示数" : "展示数", "impressions"]); break;
      case "productClicks": fields.push([scope === "shopee" ? "商品卡点击数" : "商品点击数", "productClicks"]); break;
      case "visitors": fields.push([scope === "tokopedia" ? "Tokopedia 访客" : tk ? "TikTok 访客" : "店铺访客数", "visitors"]); break;
      case "cancelledOrders": fields.push(["取消订单数", "cancelledOrderCount"]); break;
      case "cancellationRate": fields.push(["取消率", "cancellationRate"]); break;
      case "addToCart": fields.push([tk ? "商品加购人次" : scope === "all" ? "加购" : "加购人数", "addToCart"]); break;
      case "review":
        fields.push(["测评单", "reviewCount"]);
        if (tk || split) fields.push(["自动识别测评单", "autoTrialCount"]);
        if (access.revenue) fields.push(["测评金额(人民币)", "reviewAmountCny"], ["测评实收(人民币)", "reviewReceivedCny"]);
        if (access.cost) fields.push(["测评成本(人民币)", "reviewCostCny"]);
        break;
      case "realOrders": fields.push([tk ? "扣测评后订单" : "真实订单数", "realOrders"]); break;
      case "realSales": fields.push([tk ? "扣测评后成交额(人民币)" : "真实成交(人民币)", "realSalesCny"]); break;
      case "adOnsite": fields.push(["站内推广费(本币)", "adOnsiteLocal"], ["站内推广费(人民币含税)", "adOnsiteCny"]); break;
      case "adOffsite": fields.push(["站外推广费(本币)", "adOffsiteLocal"], ["站外推广费(人民币含税)", "adOffsiteCny"]); break;
      case "adRebate": fields.push(["Shopee广告返现(本币)", "adRebateLocal"], ["Shopee广告返现(人民币)", "adRebateCny"]); break;
      case "adTotal":
        if (tk || scope === "all") fields.push(["广告账户花费 USD（税前）", "adAccountUsd"], ["广告账户花费(人民币税前)", "adsCostCny"]);
        if (!tk) fields.push(["净推广费(本币含税)", "adNetLocal"]);
        fields.push([tk ? "广告费(人民币含税)" : "净推广费(人民币含税)", "adTotalCny"]);
        break;
      case "roi": fields.push([tk ? "成交投产比" : "ROI", "roi"]); break;
      case "visitRate": fields.push([scope === "other" ? "访问率" : "点击率", "visitRate"]); break;
      case "addToCartRate": fields.push([tk ? "加购人次/访客" : "加购率", "addToCartRate"]); break;
      case "conversionRate": fields.push([tk ? "TikTok 转化率" : "转化率", "conversionRate"]); break;
      case "aov": fields.push(["客单价(人民币)", "aovCny"]); break;
      case "productCost": fields.push(["产品成本", "productCostCny"]); break;
      case "operationFee": fields.push(["操作费", "operationFeeCny"]); break;
      case "platformFee": fields.push(["平台扣费", "platformFeeCny"]); break;
      case "profit": fields.push(["预估利润", "profitCny"]); break;
      case "profitMargin": fields.push(["利润率", "profitMargin"]); break;
    }
  }
  return fields;
}
