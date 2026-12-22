import React from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, ClipboardPaste, Download, ExternalLink, FileUp, ListChecks, Maximize2, Minimize2, PackageSearch, Plus, RefreshCw, Save, Search, Settings, Store, Trash2, X } from "lucide-react";
import {
  deleteShopDailyMetric,
  deleteShopReviewOrder,
  fetchShopDailyOrders,
  fetchShopDailyReport,
  fillShopReviewReceipt,
  fetchDailyRows,
  importShopDailyReport,
  saveShopReviewOrders,
  updateShopFeeRules,
  type ShopDailyImportResult,
  type ShopDailyMetrics,
  type ShopDailyOrder,
  type ShopDailyOrderDrilldownPayload,
  type ShopDailyReportPayload,
  type ShopDailyRow,
  type ShopDailyShopSummary,
  type ShopFeeRule,
} from "../api";
import { matchingShopDailyPreset, shopDailyDateRange, SHOP_DAILY_DATE_PRESETS, type ShopDailyDatePreset } from "./date-ranges";
import { ShopDailyPending } from "./ShopDailyPending";
import { countryKey, countryOptions } from "./country-filter";
import { isTikTokScope, metricExportFields, reportColumns, reportScope, type ReportMetric, type ReportScope } from "./report-columns";
import "./shop-daily.css";

type Filters = { dateFrom?: string; dateTo?: string; shopKey?: string; projectGroup?: string; country?: string; platform?: string; salesChannel?: string };
type Section = "report" | "import" | "reviews" | "rules";
type ReviewFocus = { shopKey: string; date: string };
type View = "shops" | "days";
type DataStatus = "complete" | "incomplete" | "verified";
const inReport = (row: ShopDailyRow, status: DataStatus) =>
  status === "verified" ? row.tkVerified : (row.dataStatus || "complete") === status;

function openProducts(shopKey = "", day = "") {
  const q = new URLSearchParams();
  if (shopKey.includes("|tiktok|")) q.set("shopKey", shopKey);
  if (day) q.set("day", day);
  window.location.hash = "#tiktok-daily" + (q.size ? "?" + q : "");
}

function productLink(row: ShopDailyRow) {
  return row.tkVerified ? <button className="shop-daily-order-link compact" type="button" onClick={() => openProducts(row.shopKey, row.date)}>查看商品</button> : null;
}
const DAY_PAGE_SIZE = 50;
type OrderDrilldownTarget = { shopKey: string; shopName: string; platform: string; dateFrom: string; dateTo: string; label: string };

const cnyFormatter = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });
const numberFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });

function fmtCny(value: number | null | undefined) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : cnyFormatter.format(value);
}

function fmtNum(value: number | null | undefined) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : numberFormatter.format(value);
}

function safeExternalUrl(value: string | null | undefined) {
  if (!value) return "";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

function formatOrderStatus(value: string | null | undefined) {
  const raw = String(value || "").trim();
  const normalized = raw.toLowerCase();
  const labels: Record<string, string> = {
    completed: "已完成",
    delivered: "已送达",
    shipped: "已发货",
    paid: "已付款",
    processing: "处理中",
    pending: "待处理",
    cancelled: "已取消",
    canceled: "已取消",
    refunded: "已退款",
    has_out_storage: "已出库",
  };
  return labels[normalized] || raw || "状态未同步";
}

function fmtPct(value: number | null | undefined, digits = 2) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : `${(value * 100).toFixed(digits)}%`;
}

function fmtRatio(value: number | null | undefined) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : value.toFixed(2);
}

function fmtLocal(value: number | null | undefined, currency: string) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return `${numberFormatter.format(value)} ${currency}`;
}

const adMoneyFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

function fmtAdLocal(value: number | null | undefined, currency: string) {
  return currency && value != null && Number.isFinite(value) ? `${adMoneyFormatter.format(value)} ${currency}` : "";
}

function rebateCoverage(row: ShopDailyMetrics) {
  const expected = row.adRebateEligibleDays || 0;
  const known = row.adRebateKnownDays || 0;
  if (!expected || known === expected) return "";
  return known ? `已核对 ${known}/${expected} 个店铺日` : "返现待核";
}

const SOURCE_LABEL: Record<string, string> = {
  import: "导入",
  ziniao: "紫鸟",
  system: "中台订单",
  registry: "订单登记",
  warehouse: "仓库和妙手核对",
  none: "未录入",
};

const FLAG_LABEL: Record<string, string> = {
  tk_channel_missing: "Tokopedia 待补", tk_channel_cost: "成本仅按整店核算", tk_total_conflict: "店铺成交待核对",
  tk_ad_gap: "按广告账户总额计费", tk_ad_zone: "广告按账户时区", tk_ads_missing: "广告账户待补",
  tk_fx_missing: "广告汇率待补", tk_cost_missing: "订单成本待补", tk_legacy: "旧版日报待核对",
  tk_review_conflict: "测评与成交不符", tk_data_missing: "商品日报待核对", source_partial: "来源待补",
  missing_shopee_cancellations: "取消订单数待核实",
  missing_traffic: "流量未填",
  missing_ad: "推广费未填",
  system_revenue: "用中台订单",
  missing_platform_revenue: "平台支付金额未采集",
  missing_platform_orders: "平台订单数未采集",
  missing_rate: "缺汇率",
  review_amount_missing: "测评金额待补",
  review_received_missing: "测评实收待补",
  missing_system_orders: "未匹配中台订单",
};

type PlatformOption = { key: string; value: string; label: string; count: number; mark: string };

function normalizedPlatformKey(value: string) {
  const token = String(value || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}_]+/gu, "");
  if (token.includes("shopee") || token.includes("虾皮")) return "shopee";
  if (token.includes("tiktok") || token === "tk" || token === "tt") return "tiktok";
  if (token.includes("tokopedia")) return "tokopedia";
  if (token.includes("lazada")) return "lazada";
  if (token.includes("ozon")) return "ozon";
  return token || "other";
}

function platformPresentation(value: string) {
  const key = normalizedPlatformKey(value);
  const known: Record<string, { label: string; mark: string }> = {
    shopee: { label: "Shopee", mark: "S" },
    tiktok: { label: "TikTok Shop", mark: "♪" },
    tokopedia: { label: "Tokopedia", mark: "T" },
    lazada: { label: "Lazada", mark: "L" },
    ozon: { label: "Ozon", mark: "O₃" },
  };
  return { key, label: known[key]?.label || value || "其他平台", mark: known[key]?.mark || String(value || "其").slice(0, 2).toUpperCase() };
}

function PlatformMark({ platform }: { platform: string }) {
  const presentation = platformPresentation(platform);
  return <span className={`shop-daily-platform-mark is-${presentation.key}`} aria-hidden="true">{presentation.mark}</span>;
}

function salesChannelLabel(value: string) {
  const normalized = String(value || "").trim().toUpperCase();
  const labels: Record<string, string> = {
    TIKTOK_SHOP: "TikTok Shop",
    TOKOPEDIA: "Tokopedia",
    UNSPECIFIED: "待确认渠道",
  };
  return labels[normalized] || value || "未标记渠道";
}

const RECOGNIZED_COLUMNS = "日期、店铺、国家、平台、支付金额、展示数、访客数、订单数、加购人数、测评金额、实际收款金额、测评数量、站内推广费、站外推广费、产品成本、操作费";

function emptyRule(scope: ShopFeeRule["scope"], base?: ShopFeeRule): ShopFeeRule {
  return {
    scope,
    mode: base?.mode || "standard",
    commissionRate: base?.commissionRate ?? 0.165,
    perOrderFee: base?.perOrderFee ?? 0,
    perOrderFeeCurrency: base?.perOrderFeeCurrency || "LOCAL",
    adTaxRate: base?.adTaxRate ?? 0,
    reviewUnitCostCny: base?.reviewUnitCostCny ?? 10.4,
    fixedLocalPerCny: base?.fixedLocalPerCny ?? 0,
    stackedNetRate: base?.stackedNetRate ?? 0.868,
    stackedFactor1: base?.stackedFactor1 ?? 0.97,
    stackedFactor2: base?.stackedFactor2 ?? 0.95,
    stackedExtraRate: base?.stackedExtraRate ?? 0.05,
    useSystemProductCost: base?.useSystemProductCost ?? true,
    useSystemOperationFee: base?.useSystemOperationFee ?? true,
  };
}

function ruleKey(rule: ShopFeeRule) {
  if (rule.scope === "default") return "default";
  if (rule.scope === "country") return `country:${rule.countryKey || ""}`;
  if (rule.scope === "platform") return `platform:${rule.platform || ""}|${rule.countryKey || ""}`;
  return `shop:${rule.shopKey || ""}`;
}

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function downloadCsv(name: string, header: string[], lines: Array<Array<unknown>>) {
  const csv = `﻿${[header, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

type MetricDefinitionKey = ReportMetric | "trafficSummary" | "reviewCost"
  | "syncedOrders" | "itemQuantity" | "systemSales" | "systemProductCost";

type MetricDefinition = {
  label: string;
  source: string;
  formula?: string | string[];
  note?: string;
};

const MetricScope = React.createContext<ReportScope>("all");
const TK_DEFINITIONS: Partial<Record<MetricDefinitionKey, MetricDefinition>> = {
  payAmount: { label: "平台成交额", source: "按已采渠道汇总店铺成交额，未扣测评。人民币金额按店铺费率规则换算。缺少渠道时只计已采部分。" },
  impressions: { label: "TikTok 展示数", source: "TikTok 店铺概览的展示次数。合并查看时不叠加 Tokopedia 流量。" },
  realSales: { label: "扣测评后成交额", source: "从平台成交额中扣除已匹配的测评金额。", formula: "扣测评后成交额 = 平台成交额 − 测评金额" },
  roi: { label: "成交投产比", source: "按所选范围的成交额和广告费核算。顶部 ROAS 使用广告归因成交额和税前广告费。", formula: "成交投产比 = 扣测评后成交额 ÷ 含税广告费" },
  aov: { label: "客单价", source: "由扣除测评后的成交额和订单数计算。", formula: "客单价 = 扣测评后成交额 ÷ 扣测评后订单数" },
  trafficSummary: { label: "TikTok 访客与转化", source: "转化率按扣除已归属测评的 TikTok 订单数除以 TikTok 访客数计算。加购为逐商品人次，跨商品未去重。" },
  reviewCost: { label: "测评成本", source: "合并登记记录与已匹配的仓库测评单。缺少实收依据时留空。", formula: "测评成本 = 测评金额 − 实收金额 + 测评单量 × 每单成本" },
  orderCount: { label: "平台订单", source: "按已采渠道的店铺订单相加。商品订单不重复计入。" },
  productClicks: { label: "商品点击数", source: "TikTok 商品日报中各链接点击数之和。" },
  addToCart: { label: "商品加购人次", source: "各链接加购人数相加。同一人加购两个商品计两次。" },
  visitRate: { label: "点击率", source: "TikTok 商品点击数 ÷ TikTok 展示次数。" },
  addToCartRate: { label: "加购人次/访客", source: "商品加购人次 ÷ TikTok 访客数。跨商品未去重，可能超过 100%。" },
  visitors: { label: "TikTok 访客", source: "取 TikTok 店铺当天的访客数。跨天相加，跨渠道不合并。" },
  conversionRate: { label: "TikTok 转化率", source: "仅用 TikTok 订单扣除已识别测评后除以 TikTok 访客数。Tokopedia 订单不计入。" },
  review: { label: "测评单", source: "优先采用已登记的测评单。已出库的 kongbao-001 需与妙手订单号、站点、店铺匹配，按当地下单日扣一次。" },
  realOrders: { label: "扣测评后订单", source: "订单按所选渠道合计，再扣已确认归属的测评单。无法区分渠道的测评只在整店扣除。" },
  adTotal: { label: "广告费（含税）", source: "采用广告账户所在时区的当日总额。美元原额按汇率折算，加上店铺规则中的税费。" },
  profit: { label: "预估利润", source: "按中台店铺费率规则计算。渠道、广告、成本或测评实收缺失时留空。" },
};
const METRIC_DEFINITIONS: Record<MetricDefinitionKey, MetricDefinition> = {
  payAmount: {
    label: "支付金额",
    source: "优先取平台导入或紫鸟采集；Shopee 使用官方订单导表并按平台订单号去重。缺少平台数据时，暂用中台已同步订单成交额。外币按费率规则中的固定汇率或经营汇率换算成人民币。",
    formula: [
      "Shopee 本币支付销售额 = 订单小计 − 卖家承担优惠券",
      "人民币支付金额 = 本币支付金额 ÷ 汇率（1¥ = 本币）",
    ],
    note: "平台承担的优惠券、平台折扣和金币不扣减；商品折扣已经包含在订单小计内，不重复扣减。",
  },
  impressions: {
    label: "展示数",
    source: "取平台导入或紫鸟采集的展示/曝光字段。",
    formula: "汇总展示数 = Σ 每日展示数",
  },
  visitors: {
    label: "店铺访客数",
    source: "取平台导入或紫鸟采集的访客字段；Shopee 使用商业分析的去重访客口径（hybrid_uv）。",
    formula: "汇总访客数 = Σ 每日访客数",
    note: "跨日汇总为每日访客相加，不做跨日用户去重。",
  },
  productClicks: {
    label: "商品卡点击数",
    source: "Shopee 商业分析概览「商品卡流量来源」的商品卡合计 Product Clicks。",
  },
  orderCount: {
    label: "订单数",
    source: "Shopee 优先用商业分析概览的已确认订单数，历史未采集时保留原订单数。其他平台沿用原订单口径。",
  },
  cancelledOrders: {
    label: "取消订单数",
    source: "Shopee 商业分析概览，在「已确认订单」口径下核对的 Cancelled Orders。",
    note: "缺少核对数据时显示「—」。",
  },
  cancellationRate: {
    label: "取消率",
    source: "使用相同店铺、日期和已确认订单口径。",
    formula: "取消率 = 取消订单数 ÷ 已确认订单数 × 100%",
  },
  realOrders: {
    label: "真实订单数",
    source: "Shopee 用已确认订单扣减已核对的取消订单和测评订单。",
    formula: "真实订单数 = max(0, 订单数 − 取消订单数 − 测评订单数)",
    note: "Shopee 取消数待核实时，真实订单数及其衍生指标显示「—」。",
  },
  addToCart: {
    label: "加购",
    source: "取平台导入或紫鸟采集的加购人数。",
    formula: "汇总加购人数 = Σ 每日加购人数",
  },
  review: {
    label: "测评",
    source: "有测评订单登记时按登记订单统计；没有登记时使用导入的测评金额、实际收款和测评数量。",
    formula: [
      "测评损失 = 测评金额 − 实际收款",
      "测评成本 = 测评损失（折人民币）+ 测评数量 × 测评单位成本",
    ],
    note: "表格主值显示测评数量；拥有成本权限时，下方同时显示测评成本。",
  },
  realSales: {
    label: "真实成交",
    source: "由支付金额和测评登记计算，不直接采集。",
    formula: [
      "真实成交 = max(0, 支付金额（人民币）− 测评金额（人民币）)",
    ],
  },
  adOnsite: {
    label: "站内推广",
    source: "取平台导入或紫鸟采集的站内广告费，再按费率规则计税并换算人民币。",
    formula: "站内推广费（人民币）= 本币站内广告费 × (1 + 推广税率) ÷ 汇率",
  },
  adOffsite: {
    label: "站外推广",
    source: "取平台导入或紫鸟采集的站外广告费，再按费率规则计税并换算人民币。",
    formula: "站外推广费（人民币）= 本币站外广告费 × (1 + 推广税率) ÷ 汇率",
  },
  adRebate: {
    label: "Shopee 广告返现",
    source: "Shopee 广告账户里已收到的免费广告额度，按店铺当地收到日期归集。",
    note: "待核日期保留原推广费；汇总显示已核对的返现小计。",
  },
  roi: {
    label: "ROI",
    source: "由真实成交和扣除已确认返现后的含税推广费计算。",
    formula: "ROI = 真实成交 ÷ 净推广费",
    note: "净推广费为零或负数时显示“—”。汇总值按合计金额重新计算。",
  },
  visitRate: {
    label: "点击率",
    source: "Shopee 取同一张商品卡流量来源表内的点击数和展示数。其他平台沿用原有流量口径。",
    formula: "Shopee 商品卡点击率 = 商品卡点击数 ÷ 商品卡展示数 × 100%",
    note: "汇总跨平台口径时，选择单一平台查看点击率。",
  },
  addToCartRate: {
    label: "加购率",
    source: "由加购人数和访客数计算。",
    formula: "加购率 = 加购人数 ÷ 访客数 × 100%",
  },
  conversionRate: {
    label: "转化率",
    source: "由真实订单数和访客数计算。",
    formula: "转化率 = 真实订单数 ÷ 访客数 × 100%",
  },
  aov: {
    label: "客单价",
    source: "由真实成交和真实订单数计算。",
    formula: "客单价 = 真实成交（人民币）÷ 真实订单数",
  },
  productCost: {
    label: "产品成本",
    source: "优先使用运营导入的产品成本；未导入且费率规则允许时，使用中台订单按 SKU、国家匹配的直营产品成本。",
    formula: "产品成本 = Σ 订单商品数量 × 对应产品成本单价",
  },
  operationFee: {
    label: "操作费",
    source: "优先使用运营导入的操作费；未导入且费率规则允许时，使用中台订单打包费。",
    formula: "操作费 = Σ 每笔订单对应的操作费/打包费",
  },
  platformFee: {
    label: "平台扣费",
    source: "不是独立采集字段，而是用利润公式倒推出佣金、每单费用和叠乘系数等未单列扣费。",
    formula: "平台扣费 = 真实成交 − 推广费 − 测评成本 − 产品成本 − 操作费 − 利润预估",
  },
  profit: {
    label: "利润预估",
    source: "按每个店铺命中的费率规则逐日计算，汇总值为各行利润之和。",
    formula: [
      "标准公式：真实成交 × (1 − 佣金率) − 真实单量 × 每单费用 − 推广费 − 测评成本 − 产品成本 − 操作费",
      "叠乘公式：((真实成交 × 净收比例 − 推广费) × 系数1) × 系数2 − 测评成本 − 真实单量 × 每单费用 − 产品成本 − 真实成交 × 额外扣点 − 操作费",
    ],
  },
  profitMargin: {
    label: "利润率",
    source: "由利润预估和真实成交计算。",
    formula: "利润率 = 利润预估 ÷ 真实成交 × 100%",
    note: "汇总值使用合计利润和合计真实成交重新计算。",
  },
  adTotal: {
    label: "净推广费（含税）",
    source: "站内、站外推广费先按费率规则计税，再扣除当日收到并已确认的 Shopee 免费广告额度。",
    formula: "净推广费 = 站内推广费（含税）+ 站外推广费（含税）− 已确认广告返现",
  },
  trafficSummary: {
    label: "访客 / 转化率",
    source: "访客取平台导入或紫鸟采集；转化率、加购率由汇总后的订单、加购和访客重新计算。",
    formula: ["转化率 = 真实订单数 ÷ 访客数 × 100%", "加购率 = 加购人数 ÷ 访客数 × 100%"],
  },
  reviewCost: {
    label: "测评成本",
    source: "优先取测评订单登记；没有登记时使用导入的测评数据和费率规则中的测评单位成本。",
    formula: "测评成本 = (测评金额 − 实际收款)折人民币 + 测评数量 × 测评单位成本",
  },
  syncedOrders: {
    label: "已同步订单",
    source: "取中台已同步订单事实，按订单唯一标识去重。",
    formula: "已同步订单 = 当前店铺与日期范围内的去重订单数",
  },
  itemQuantity: {
    label: "商品件数",
    source: "取中台订单商品明细数量。",
    formula: "商品件数 = Σ 订单商品行数量",
  },
  systemSales: {
    label: "成交金额",
    source: "取中台已同步订单中具备有效收入覆盖的订单商品行。",
    formula: "成交金额（人民币）= Σ 有效订单商品行成交额（人民币）",
  },
  systemProductCost: {
    label: "产品成本",
    source: "取中台订单按 SKU、国家匹配的直营产品成本。",
    formula: "产品成本 = Σ 订单商品数量 × 对应产品成本单价",
  },
};

const COMMON_DEFINITIONS: Partial<Record<MetricDefinitionKey, MetricDefinition>> = {
  payAmount: { label: "支付金额", source: "优先使用平台采集或导入的成交数据，缺少时按行标明中台订单来源。" },
  visitors: { label: "店铺访客", source: "按各平台的访客口径统计。不同日期的访客直接相加。" },
  orderCount: { label: "订单数", source: "按店铺所属平台的订单口径统计。" },
  realOrders: { label: "真实订单数", source: "从平台订单中扣除该平台适用的取消订单和已确认测评单。" },
  adTotal: { label: "净推广费（含税）", source: "按各店铺费率计税，适用广告返现的平台扣除已确认金额。" },
  productClicks: { label: "商品点击数", source: "按平台提供的商品点击口径统计。跨平台汇总时请分平台核对。" },
  addToCart: { label: "加购", source: "不同平台分别提供加购人数或逐商品加购人次，建议按平台查看。" },
  visitRate: { label: "点击率", source: "请按平台查看对应的点击或访问口径。" },
};

function metricDefinition(scope: ReportScope, metric: MetricDefinitionKey): MetricDefinition {
  if (scope === "tokopedia" && metric === "payAmount") return { label: "平台成交额", source: "只统计 Tokopedia 的渠道成交额，按店铺汇率换算成人民币。" };
  if (scope === "tokopedia" && metric === "orderCount") return { label: "平台订单", source: "只统计 Tokopedia 的渠道订单。整店测评单不在这里扣减。" };
  if (scope === "tokopedia" && metric === "visitors") return { label: "Tokopedia 访客", source: "取 Tokopedia 渠道的店铺访客，跨日不去重。" };
  if (isTikTokScope(scope)) return TK_DEFINITIONS[metric] || METRIC_DEFINITIONS[metric];
  if (scope === "other" && metric === "visitRate") return { label: "访问率", source: "店铺访客数 ÷ 展示数。" };
  if (scope !== "shopee" && COMMON_DEFINITIONS[metric]) return COMMON_DEFINITIONS[metric];
  return METRIC_DEFINITIONS[metric];
}

type MetricTooltipPosition = { left: number; top: number; width: number; above: boolean };

function MetricExplain({
  metric,
  children,
  detail,
  variant = "value",
}: {
  metric: MetricDefinitionKey;
  children?: React.ReactNode;
  detail?: string;
  variant?: "label" | "value";
}) {
  const definition = metricDefinition(React.useContext(MetricScope), metric);
  const tooltipId = React.useId();
  const triggerRef = React.useRef<HTMLSpanElement>(null);
  const [position, setPosition] = React.useState<MetricTooltipPosition | null>(null);

  const show = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(380, Math.max(260, window.innerWidth - 24));
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
    const above = window.innerHeight - rect.bottom < 250 && rect.top > 250;
    setPosition({ left, top: above ? rect.top - 8 : rect.bottom + 8, width, above });
  }, []);

  const hide = React.useCallback(() => setPosition(null), []);

  React.useEffect(() => {
    if (!position) return undefined;
    window.addEventListener("resize", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("resize", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, [hide, position]);

  const formulas = definition.formula ? (Array.isArray(definition.formula) ? definition.formula : [definition.formula]) : [];
  return (
    <>
      <span
        ref={triggerRef}
        className={`shop-daily-metric-help is-${variant}`}
        tabIndex={0}
        aria-describedby={position ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        <span className="shop-daily-metric-help-content">{children ?? definition.label}</span>
        {variant === "label" ? <CircleHelp size={12} aria-hidden="true" /> : null}
      </span>
      {position ? createPortal(
        <div
          id={tooltipId}
          className={`shop-daily-metric-tooltip${position.above ? " is-above" : ""}`}
          role="tooltip"
          style={{ left: position.left, top: position.top, width: position.width }}
        >
          <strong>{definition.label}</strong>
          <section><b>数据来源</b><span>{definition.source}</span></section>
          {formulas.length ? <section><b>计算公式</b>{formulas.map((formula) => <code key={formula}>{formula}</code>)}</section> : null}
          {detail ? <section><b>当前数据</b><span>{detail}</span></section> : null}
          {definition.note ? <small>{definition.note}</small> : null}
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function sourceName(value: string | undefined) {
  return value ? SOURCE_LABEL[value] || value : "";
}

function metricDetail(metric: MetricDefinitionKey, row: ShopDailyMetrics, currency: string, scope: ReportScope) {
  if (isTikTokScope(scope)) {
    if (metric === "realOrders") return row.realOrders == null ? "测评数据待核对" : "扣测评后 " + fmtNum(row.realOrders) + " 单";
    if (metric === "adTotal") return "含税 " + fmtCny(row.adTotalCny) + (row.adAccountUsd == null ? "" : " · 已采税前 USD " + row.adAccountUsd.toFixed(2));
    if (metric === "productClicks") return "商品点击 " + fmtNum(row.productClicks);
    if (metric === "addToCart") return "商品加购 " + fmtNum(row.addToCart) + " 人次";
    if (metric === "conversionRate") return row.conversionRate == null ? "" : fmtNum(row.ttTrafficOrders) + " ÷ " + fmtNum(row.visitors) + " = " + fmtPct(row.conversionRate);
  }
  const sourced = row as ShopDailyMetrics & {
    sources?: { revenue?: string; traffic?: string; ad?: string; review?: string; productCost?: string; operationFee?: string };
    ruleMode?: "standard" | "stacked";
  };
  const sourceFor = (key: keyof NonNullable<typeof sourced.sources>) => sourceName(sourced.sources?.[key]);
  const withSource = (value: string, ...sources: Array<string>) => {
    const names = [...new Set(sources.filter(Boolean))];
    return names.length ? `${value}；本行来源：${names.join("、")}` : value;
  };
  switch (metric) {
    case "payAmount": return withSource(`当前结果 ${fmtCny(row.payCny)}${row.payLocal == null ? "" : `（${fmtLocal(row.payLocal, currency)}）`}`, sourceFor("revenue"));
    case "impressions": return withSource(`当前结果 ${fmtNum(row.impressions)}`, sourceFor("traffic"));
    case "productClicks": return "当前商品卡点击 " + fmtNum(row.productClicks);
    case "cancelledOrders": return "当前取消 " + fmtNum(row.cancelledOrderCount) + " 单";
    case "cancellationRate": return row.cancellationRate == null ? "" : "当前取消率 " + fmtPct(row.cancellationRate);
    case "realOrders": return row.realOrders == null ? "取消订单数待核实" : "当前真实订单 " + fmtNum(row.realOrders) + " 单";
    case "visitors": return withSource(`当前结果 ${fmtNum(row.visitors)}`, sourceFor("traffic"));
    case "orderCount": return withSource(`当前结果 ${fmtNum(row.orderCount)} 单`, sourceFor("revenue"));
    case "addToCart": return withSource(`当前结果 ${fmtNum(row.addToCart)} 人`, sourceFor("traffic"));
    case "review": return withSource(`当前 ${fmtNum(row.reviewCount)} 单；测评金额 ${fmtCny(row.reviewAmountCny)}；测评成本 ${fmtCny(row.reviewCostCny)}`, sourceFor("review"));
    case "realSales": return withSource(`${fmtCny(row.payCny)} − ${fmtCny(row.reviewAmountCny)} = ${fmtCny(row.realSalesCny)}；真实订单 ${fmtNum(row.realOrders)} 单`, sourceFor("revenue"), sourceFor("review"));
    case "adOnsite": return withSource(`本币原始花费 ${fmtAdLocal(row.adOnsiteLocal, currency) || "—"} · 含税 ${fmtCny(row.adOnsiteCny)}`, sourceFor("ad"));
    case "adOffsite": return withSource(`本币原始花费 ${fmtAdLocal(row.adOffsiteLocal, currency) || "—"} · 含税 ${fmtCny(row.adOffsiteCny)}`, sourceFor("ad"));
    case "adRebate": return [fmtAdLocal(row.adRebateLocal, currency), rebateCoverage(row)].filter(Boolean).join(" · ");
    case "adTotal": return `${fmtCny(row.adOnsiteCny)} + ${fmtCny(row.adOffsiteCny)} − ${fmtCny(row.adRebateCny ?? 0)} = ${fmtCny(row.adTotalCny)}`;
    case "roi": return `${fmtCny(row.realSalesCny)} ÷ ${fmtCny(row.adTotalCny)} = ${fmtRatio(row.roi)}`;
    case "visitRate": return row.visitRate == null ? "" : fmtNum(row.productClicks ?? row.visitors) + " ÷ " + fmtNum(row.impressions) + " = " + fmtPct(row.visitRate);
    case "addToCartRate": return `${fmtNum(row.addToCart)} ÷ ${fmtNum(row.visitors)} = ${fmtPct(row.addToCartRate)}`;
    case "conversionRate": return `${fmtNum(row.realOrders)} ÷ ${fmtNum(row.visitors)} = ${fmtPct(row.conversionRate)}`;
    case "aov": return `${fmtCny(row.realSalesCny)} ÷ ${fmtNum(row.realOrders)} 单 = ${fmtCny(row.aovCny)}`;
    case "productCost": return withSource(`当前结果 ${fmtCny(row.productCostCny)}`, sourceFor("productCost"));
    case "operationFee": return withSource(`当前结果 ${fmtCny(row.operationFeeCny)}`, sourceFor("operationFee"));
    case "platformFee": return `${fmtCny(row.realSalesCny)} − ${fmtCny(row.adTotalCny)} − ${fmtCny(row.reviewCostCny)} − ${fmtCny(row.productCostCny)} − ${fmtCny(row.operationFeeCny)} − ${fmtCny(row.profitCny)} = ${fmtCny(row.platformFeeCny)}`;
    case "profit": return `当前结果 ${fmtCny(row.profitCny)}${sourced.ruleMode ? `；使用${sourced.ruleMode === "stacked" ? "叠乘" : "标准"}公式` : ""}`;
    case "profitMargin": return `${fmtCny(row.profitCny)} ÷ ${fmtCny(row.realSalesCny)} = ${fmtPct(row.profitMargin, 1)}`;
    default: return "";
  }
}

function MetricLabel({ metric, label, detail }: { metric: MetricDefinitionKey; label?: string; detail?: string }) {
  return <MetricExplain metric={metric} variant="label" detail={detail}>{label}</MetricExplain>;
}

function MetricValue({ metric, row, currency, children }: { metric: MetricDefinitionKey; row: ShopDailyMetrics; currency: string; children: React.ReactNode }) {
  const scope = React.useContext(MetricScope);
  return <MetricExplain metric={metric} detail={metricDetail(metric, row, currency, scope)}>{children}</MetricExplain>;
}

const MetricCells = React.memo(function MetricCells({ row, permissions, currency, columns }: {
  row: ShopDailyMetrics; permissions: ShopDailyReportPayload["permissions"]; currency: string; columns: ReportMetric[];
}) {
  const scope = React.useContext(MetricScope);
  const ownPlatform = "platform" in row ? normalizedPlatformKey(String(row.platform)) : "";
  const rowScope = scope === "all" && ownPlatform ? reportScope(ownPlatform) : scope;
  const isTikTok = isTikTokScope(rowScope);
  return <MetricScope.Provider value={rowScope}>{columns.map(metric => {
    switch (metric) {
      case "payAmount": return <td key={metric} className="num"><MetricValue metric="payAmount" row={row} currency={currency}><strong>{fmtCny(row.payCny)}</strong><small>{fmtLocal(row.payLocal, currency)}</small>{row.tkDays && row.tokoSalesCny != null && row.ttSalesCny != null ? <small>TK {fmtCny(row.ttSalesCny)} · Toko {fmtCny(row.tokoSalesCny)}</small> : null}</MetricValue></td>;
      case "impressions": return <td key={metric} className="num"><MetricValue metric="impressions" row={row} currency={currency}>{fmtNum(row.impressions)}</MetricValue></td>;
      case "productClicks": return <td key={metric} className="num"><MetricValue metric="productClicks" row={row} currency={currency}>{fmtNum(row.productClicks)}</MetricValue></td>;
      case "visitors": return <td key={metric} className="num"><MetricValue metric="visitors" row={row} currency={currency}>{fmtNum(row.visitors)}</MetricValue></td>;
      case "orderCount": return <td key={metric} className="num"><MetricValue metric="orderCount" row={row} currency={currency}>{fmtNum(row.orderCount)}{row.tkDays && row.tokoOrders != null && row.ttOrders != null ? <small>TK {fmtNum(row.ttOrders)} · Toko {fmtNum(row.tokoOrders)}</small> : null}</MetricValue></td>;
      case "cancelledOrders": return <td key={metric} className="num"><MetricValue metric="cancelledOrders" row={row} currency={currency}>{fmtNum(row.cancelledOrderCount)}</MetricValue></td>;
      case "cancellationRate": return <td key={metric} className="num"><MetricValue metric="cancellationRate" row={row} currency={currency}>{fmtPct(row.cancellationRate)}</MetricValue></td>;
      case "addToCart": return <td key={metric} className="num"><MetricValue metric="addToCart" row={row} currency={currency}>{fmtNum(row.addToCart)}</MetricValue></td>;
      case "review": return <td key={metric} className="num"><MetricValue metric="review" row={row} currency={currency}>{row.reviewCount ? <>{fmtNum(row.reviewCount)} 单{row.autoTrialCount ? <small>自动识别 {fmtNum(row.autoTrialCount)}</small> : null}{permissions.cost ? <small>{fmtCny(row.reviewCostCny)}</small> : null}</> : "—"}</MetricValue></td>;
      case "realOrders": return <td key={metric} className="num"><MetricValue metric="realOrders" row={row} currency={currency}>{fmtNum(row.realOrders)}</MetricValue></td>;
      case "realSales": return <td key={metric} className="num"><MetricValue metric="realSales" row={row} currency={currency}><strong>{fmtCny(row.realSalesCny)}</strong></MetricValue></td>;
      case "adOnsite": return <td key={metric} className="num"><MetricValue metric="adOnsite" row={row} currency={currency}>{fmtCny(row.adOnsiteCny)}<small>{row.adAccountUsd != null ? "税前 USD " + row.adAccountUsd.toFixed(2) : fmtAdLocal(row.adOnsiteLocal, currency)}</small></MetricValue></td>;
      case "adOffsite": return <td key={metric} className="num"><MetricValue metric="adOffsite" row={row} currency={currency}>{fmtCny(row.adOffsiteCny)}<small>{fmtAdLocal(row.adOffsiteLocal, currency)}</small></MetricValue></td>;
      case "adRebate": return <td key={metric} className="num"><MetricValue metric="adRebate" row={row} currency={currency}>{fmtCny(row.adRebateCny)}<small>{fmtAdLocal(row.adRebateLocal, currency)}</small>{rebateCoverage(row) ? <small>{rebateCoverage(row)}</small> : null}</MetricValue></td>;
      case "adTotal": return <td key={metric} className="num"><MetricValue metric="adTotal" row={row} currency={currency}>{fmtCny(row.adTotalCny)}<small>{isTikTok ? (row.adAccountUsd == null ? "" : "税前 USD " + row.adAccountUsd.toFixed(2)) : fmtAdLocal(row.adNetLocal, currency)}</small></MetricValue></td>;
      case "roi": return <td key={metric} className="num"><MetricValue metric="roi" row={row} currency={currency}><strong>{fmtRatio(row.roi)}</strong></MetricValue></td>;
      case "visitRate": return <td key={metric} className="num"><MetricValue metric="visitRate" row={row} currency={currency}>{fmtPct(row.visitRate)}</MetricValue></td>;
      case "addToCartRate": return <td key={metric} className="num"><MetricValue metric="addToCartRate" row={row} currency={currency}>{fmtPct(row.addToCartRate)}</MetricValue></td>;
      case "conversionRate": return <td key={metric} className="num"><MetricValue metric="conversionRate" row={row} currency={currency}>{fmtPct(row.conversionRate)}</MetricValue></td>;
      case "aov": return <td key={metric} className="num"><MetricValue metric="aov" row={row} currency={currency}>{fmtCny(row.aovCny)}</MetricValue></td>;
      case "productCost": return <td key={metric} className="num"><MetricValue metric="productCost" row={row} currency={currency}>{fmtCny(row.productCostCny)}</MetricValue></td>;
      case "operationFee": return <td key={metric} className="num"><MetricValue metric="operationFee" row={row} currency={currency}>{fmtCny(row.operationFeeCny)}</MetricValue></td>;
      case "platformFee": return <td key={metric} className="num"><MetricValue metric="platformFee" row={row} currency={currency}>{fmtCny(row.platformFeeCny)}</MetricValue></td>;
      case "profit": return <td key={metric} className={`num ${row.profitCny == null ? "" : row.profitCny < 0 ? "negative" : "positive"}`}><MetricValue metric="profit" row={row} currency={currency}><strong>{fmtCny(row.profitCny)}</strong></MetricValue></td>;
      case "profitMargin": return <td key={metric} className="num"><MetricValue metric="profitMargin" row={row} currency={currency}>{fmtPct(row.profitMargin, 1)}</MetricValue></td>;
    }
  })}</MetricScope.Provider>;
});

export function ShopDailyReport({ filters }: { filters: Filters }) {
  const initialRange = React.useMemo(() => filters.dateFrom && filters.dateTo
    ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo } : shopDailyDateRange("yesterday"), []);
  const [reportFilters, setReportFilters] = React.useState<Filters>(() => ({
    ...filters,
    ...initialRange,
  }));
  const [dateDraft, setDateDraft] = React.useState(initialRange);
  const [payload, setPayload] = React.useState<ShopDailyReportPayload | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [section, setSection] = React.useState<Section>("report");
  const [reviewFocus, setReviewFocus] = React.useState<ReviewFocus | null>(null);
  const [view, setView] = React.useState<View>("shops");
  const [dataStatus, setDataStatus] = React.useState<DataStatus>(normalizedPlatformKey(filters.platform || "") === "tiktok" ? "verified" : "complete");
  const [showPendingMetrics, setShowPendingMetrics] = React.useState(false);
  const [pendingShop, setPendingShop] = React.useState("");
  const [tableFullscreen, setTableFullscreen] = React.useState(false);
  const [expandedShop, setExpandedShop] = React.useState("");
  const requestRef = React.useRef<AbortController | null>(null);
  const [loadedKey, setLoadedKey] = React.useState("");
  const [detail, setDetail] = React.useState<{ key: string; rows: ShopDailyRow[] } | null>(null);
  const [page, setPage] = React.useState(1);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const exportRef = React.useRef<AbortController | null>(null);
  const tableRef = React.useRef<HTMLDivElement>(null);
  const [orderTarget, setOrderTarget] = React.useState<OrderDrilldownTarget | null>(null);
  const [orderPayload, setOrderPayload] = React.useState<ShopDailyOrderDrilldownPayload | null>(null);
  const [orderSearch, setOrderSearch] = React.useState("");
  const [orderPage, setOrderPage] = React.useState(1);
  const [orderLoading, setOrderLoading] = React.useState(false);
  const [orderError, setOrderError] = React.useState("");
  const [orderExporting, setOrderExporting] = React.useState(false);
  const orderExportRef = React.useRef<AbortController | null>(null);
  const orderRequestRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (!tableFullscreen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTableFullscreen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [tableFullscreen]);

  React.useEffect(() => {
    setReportFilters(current => ({ ...current, shopKey: filters.shopKey, projectGroup: filters.projectGroup,
      country: filters.country, platform: filters.platform, salesChannel: filters.salesChannel }));
  }, [filters.shopKey, filters.projectGroup, filters.country, filters.platform, filters.salesChannel]);

  const filterKey = JSON.stringify(reportFilters);
  const load = React.useCallback(async () => {
    requestRef.current?.abort();
    exportRef.current?.abort();
    orderExportRef.current?.abort();
    setOrderTarget(null);
    setOrderPayload(null);
    setExpandedShop("");
    setDetail(null);
    setLoadedKey("");
    setPage(1);
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const next = await fetchShopDailyReport(reportFilters, controller.signal, { rows: false });
      if (controller.signal.aborted) return;
      setPayload(next);
      setLoadedKey(filterKey);
    } catch (requestError) {
      if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : "店铺日报读取失败");
    } finally {
      if (requestRef.current === controller) setLoading(false);
    }
  }, [filterKey]);

  React.useEffect(() => {
    void load();
    return () => {
      requestRef.current?.abort();
      exportRef.current?.abort();
    };
  }, [load]);

  const showPendingReasons = dataStatus === "incomplete" && !showPendingMetrics && Boolean(payload?.coverage);

  function toggleShop(shopKey: string) {
    setExpandedShop(current => current === shopKey ? "" : shopKey);
  }

  React.useEffect(() => {
    if (!orderTarget) {
      orderRequestRef.current?.abort();
      return;
    }
    const timer = window.setTimeout(() => {
      orderRequestRef.current?.abort();
      const controller = new AbortController();
      orderRequestRef.current = controller;
      setOrderLoading(true);
      setOrderError("");
      void fetchShopDailyOrders({
        dateFrom: orderTarget.dateFrom,
        dateTo: orderTarget.dateTo,
        shopKey: orderTarget.shopKey,
        platform: orderTarget.platform,
        search: orderSearch,
        page: orderPage,
        pageSize: 30,
      }, controller.signal).then(next => { if (!controller.signal.aborted) setOrderPayload(next); }).catch((requestError) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setOrderError(requestError instanceof Error ? requestError.message : "订单明细读取失败");
      }).finally(() => {
        if (orderRequestRef.current === controller) setOrderLoading(false);
      });
    }, orderSearch ? 250 : 0);
    return () => { window.clearTimeout(timer); orderRequestRef.current?.abort(); };
  }, [orderTarget, orderSearch, orderPage]);

  const permissions = payload?.permissions || { view: false, edit: false, revenue: false, cost: false, profit: false, manageRules: false, allShops: false, collectorManage: false };
  const totals = payload?.totals;
  const quality = payload?.quality;
  const coverage = payload?.coverage;
  const coverageTotals = coverage?.totals;
  const coverageByShop = new Map(coverage?.shops.map((shop) => [shop.shopKey, shop]));
  const pendingCount = coverageTotals ? coverageTotals.incompleteDays + coverageTotals.missingDays : quality?.incompleteRows || 0;
  const singleCurrency = (payload?.currencies.length || 0) <= 1 ? payload?.currencies[0] || "" : "";
  const completeShopRows = payload?.shops || [];
  const incompleteShopRows = payload?.incompleteShops || [];
  const shopRows = dataStatus === "verified" ? payload?.verifiedShops || [] : dataStatus === "complete" ? completeShopRows : incompleteShopRows;
  const ready = loadedKey === filterKey && !!payload;
  const inlineRows = payload && (payload.rowsIncluded || payload.rowCount === undefined) ? payload.rows : null;
  const dayRowCount = (dataStatus === "verified" ? payload?.verifiedRowCount : dataStatus === "complete"
    ? payload?.completeRowCount ?? quality?.completeRows
    : payload?.incompleteRowCount ?? quality?.incompleteRows)
    ?? inlineRows?.filter(row => inReport(row, dataStatus)).length ?? 0;
  const pageCount = Math.max(1, Math.ceil((view === "days" ? dayRowCount : shopRows.length) / DAY_PAGE_SIZE));
  const offset = (page - 1) * DAY_PAGE_SIZE;
  const detailKey = JSON.stringify([filterKey, payload?.reportVersion, view, page, dataStatus, expandedShop]);
  const dayRows = detail?.key === detailKey ? detail.rows : [];
  React.useEffect(() => {
    if (tableRef.current) tableRef.current.scrollTop = 0;
  }, [page, view, dataStatus, filterKey]);
  React.useEffect(() => {
    setDetail(null);
    setDetailLoading(false);
    if (!ready || section !== "report" || showPendingReasons || !dayRowCount || (view === "shops" && !expandedShop)) return;
    const controller = new AbortController();
    const { signal } = controller;
    setDetailLoading(true);
    async function readRows() {
      try {
        const result = inlineRows ? { rows: inlineRows, reportVersion: undefined } :
          await fetchDailyRows(reportFilters, view === "days"
            ? { page, pageSize: DAY_PAGE_SIZE, status: dataStatus }
            : { detailShop: expandedShop, status: dataStatus }, signal);
        if (signal.aborted) return;
        if (result.reportVersion && result.reportVersion !== payload?.reportVersion) {
          setError("日报已更新，请刷新汇总后查看明细。");
          return;
        }
        let rows = result.rows;
        // Support servers still returning the entire report during a split deployment.
        if (!result.reportVersion) {
          rows = rows.filter(row => inReport(row, dataStatus));
          rows = view === "days" ? rows.slice(offset, offset + DAY_PAGE_SIZE) : rows.filter(row => row.shopKey === expandedShop);
        }
        setDetail({ key: detailKey, rows });
      } catch (error) {
        if (!signal.aborted) setError(error instanceof Error ? error.message : "读取明细失败，请刷新重试");
      } finally {
        if (!signal.aborted) setDetailLoading(false);
      }
    }
    void readRows();
    return () => controller.abort();
  }, [detailKey, ready, section, payload, dayRowCount, showPendingReasons]);

  function changePage(next: number) {
    setExpandedShop("");
    setPage(Math.max(1, Math.min(pageCount, next)));
  }
  function changeView(next: View) {
    if (view !== next) { changePage(1); setView(next); }
  }
  const yesterday = shopDailyDateRange("yesterday").dateTo;
  const productDay = reportFilters.dateTo && reportFilters.dateTo < yesterday ? reportFilters.dateTo : yesterday;
  const activeDatePreset = matchingShopDailyPreset(reportFilters.dateFrom || "", reportFilters.dateTo || "");
  const activePlatformKey = reportFilters.platform ? normalizedPlatformKey(reportFilters.platform) : "all";
  const tiktok = payload?.tiktok;
  const selectedShop = reportFilters.shopKey ? payload?.options.shops.find(shop => shop.value === reportFilters.shopKey) : undefined;
  const platform = reportFilters.platform || selectedShop?.platform || reportFilters.shopKey?.split("|")[1] || "";
  const scope = reportScope(platform ? normalizedPlatformKey(platform) : "all", reportFilters.salesChannel);
  const isTikTok = isTikTokScope(scope);
  const showSalesChannels = isTikTok || scope === "all";
  const activeCountry = countryKey(reportFilters.country);
  const salesChannels = [...new Set([
    ...(isTikTok ? ["TIKTOK_SHOP", "TOKOPEDIA"] : []),
    ...(payload?.options.salesChannels || []).filter(c => !isTikTok || ["TIKTOK_SHOP", "TOKOPEDIA"].includes(c)),
  ])].filter(channel => channel !== "TOKOPEDIA" || !activeCountry || activeCountry === "ID");
  const metricColumns = React.useMemo(() => reportColumns(scope, permissions), [scope, permissions]);
  const showFlag = (flag: string) => scope !== "tokopedia" || flag !== "missing_ad";
  React.useEffect(() => {
    if (!isTikTok && dataStatus === "verified") selectDataStatus("complete");
  }, [isTikTok, dataStatus]);
  const tk = tiktok?.coverage;
  const showTikTokPanel = isTikTok || (scope === "all" && Boolean(tiktok?.available));
  const countryShops = React.useMemo(() => (payload?.options.shops || []).filter(shop =>
    !activeCountry || countryKey(shop.country) === activeCountry
  ), [payload?.options.shops, activeCountry]);
  const platformOptions = React.useMemo<PlatformOption[]>(() => {
    const counts = new Map<string, number>();
    const values = new Map<string, string>();
    for (const shop of countryShops) {
      const key = normalizedPlatformKey(shop.platform);
      if (!shop.platform) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
      if (!values.has(key)) values.set(key, shop.platform);
    }
    for (const value of payload?.options.platforms || []) {
      const key = normalizedPlatformKey(value);
      if (!values.has(key)) values.set(key, value);
    }
    if (reportFilters.platform) values.set(activePlatformKey, reportFilters.platform);
    const order = ["shopee", "tiktok", "tokopedia", "lazada", "ozon"];
    return [...values.entries()].map(([key, value]) => {
      const presentation = platformPresentation(value);
      return { ...presentation, value, count: counts.get(key) || 0 };
    }).sort((left, right) => {
      const leftIndex = order.indexOf(left.key);
      const rightIndex = order.indexOf(right.key);
      if (leftIndex !== rightIndex) return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
      return left.label.localeCompare(right.label, "zh-CN");
    });
  }, [countryShops, payload?.options.platforms, reportFilters.platform, activePlatformKey]);
  const scopeShops = React.useMemo(() => (payload?.options.shops || []).filter(shop =>
    (!reportFilters.projectGroup || shop.projectGroup === reportFilters.projectGroup) &&
    (activePlatformKey === "all" || normalizedPlatformKey(shop.platform) === activePlatformKey)
  ), [payload?.options.shops, reportFilters.projectGroup, activePlatformKey]);
  const countries = React.useMemo(() => countryOptions(scopeShops, reportFilters.country), [scopeShops, reportFilters.country]);
  const availableShopOptions = activeCountry ? scopeShops.filter(shop => countryKey(shop.country) === activeCountry) : scopeShops;
  async function exportCsv() {
    if (!ready || exporting) return;
    const controller = new AbortController();
    exportRef.current = controller;
    setExporting(true);
    setError("");
    try {
      const result = await fetchShopDailyReport(reportFilters, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.reportVersion || result.reportVersion !== payload.reportVersion) {
        setError("日报已更新，请刷新后重新导出。");
        return;
      }
      const { rows, permissions, filters } = result;
      const selectedRows = (rows || []).filter((row) => inReport(row, dataStatus));
      if (!selectedRows.length) {
        setError("当前范围没有可导出的店铺日报。");
        return;
      }
      type Column = [string, (row: ShopDailyRow) => unknown];
      const columns: Column[] = [];
      const field = (label: string, key: keyof ShopDailyRow) => columns.push([label, (row) => row[key]]);
      field("日期", "date");
      field("店铺", "shopName");
      field("国家", "country");
      field("平台", "platform");
      columns.push(["销售渠道", (row) => (row.salesChannels?.length ? row.salesChannels : [row.salesChannel]).filter(Boolean).map((value) => salesChannelLabel(String(value))).join(" / ")]);
      field("购买渠道", "purchaseChannel");
      field("统计时区", "timezone");
      field("口径版本", "definitionVersion");
      field("来源完整度", "sourceDataStatus");
      columns.push(["缺失模块", (row) => (row.missingModules || []).join(" / ")]);
      field("项目组", "projectGroup");
      columns.push(["数据状态", (row) => row.dataStatus === "incomplete" ? "待补数据" : "完整数据"]);
      if (permissions.revenue || permissions.cost) field("币种", "currency");
      for (const [label, key] of metricExportFields(scope, permissions)) {
        field(label, key);
        if (key === "adRebateCny") columns.push(["返现核对状态", rebateCoverage]);
      }
      // Keep the additional channel breakdowns when present, including historical templates.
      if ((isTikTok || scope === "all") && scope !== "tokopedia") {
        const optional = (label: string, key: keyof ShopDailyRow) => {
          if (selectedRows.some(row => row[key] != null)) field(label, key);
        };
        optional("TikTok买家数", "buyerCount");
        if (permissions.revenue) {
          optional("卖家自营GMV(人民币)", "sellerGmvCny");
          optional("联盟达人GMV(人民币)", "affiliateGmvCny");
          optional("商品卡GMV(人民币)", "productCardGmvCny");
          optional("短视频GMV(人民币)", "videoGmvCny");
          optional("直播GMV(人民币)", "liveGmvCny");
          optional("未归因GMV(人民币)", "unattributedGmvCny");
          optional("广告归因成交额(人民币)", "adsGrossRevenueCny");
          optional("退款金额(人民币)", "refundAmountCny");
          optional("取消金额(人民币)", "cancelAmountCny");
        }
        optional("期末库存", "stockOnHand");
      }
      if (permissions.revenue) columns.push([isTikTok ? "成交额来源" : "支付金额来源", (row) => SOURCE_LABEL[row.sources.revenue] || row.sources.revenue]);
      columns.push(["提示", (row) => row.flags.filter(showFlag).map((flag) => FLAG_LABEL[flag] || flag).join(" / ")]);
      const header = columns.map(([label]) => label);
      const lines = selectedRows.map((row) => columns.map(([, read]) => read(row)));
      const countryLabel = countries.find(item => item.value === activeCountry)?.label;
      downloadCsv(`店铺日报-${countryLabel ? countryLabel + "-" : ""}${dataStatus === "verified" ? "已采日报" : dataStatus === "complete" ? "完整数据" : "待补数据"}-${filters.dateFrom || ""}-${filters.dateTo || ""}.csv`, header, lines);
    } catch (requestError) {
      if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : "店铺日报导出失败。");
    } finally {
      if (exportRef.current === controller) setExporting(false);
    }
  }

  function openOrderDrilldown(target: OrderDrilldownTarget) {
    setOrderTarget(target);
    setOrderPayload(null);
    setOrderSearch("");
    setOrderPage(1);
    setOrderError("");
  }

  React.useEffect(() => () => orderExportRef.current?.abort(), [orderSearch, orderTarget]);

  function closeOrderDrilldown() {
    orderRequestRef.current?.abort();
    setOrderTarget(null);
    setOrderPayload(null);
    setOrderSearch("");
    setOrderError("");
  }

  async function exportOrderDetails() {
    if (!orderTarget || orderExporting || !ready) return;
    const controller = new AbortController();
    orderExportRef.current = controller;
    setOrderExporting(true);
    setOrderError("");
    try {
      const allOrders: ShopDailyOrder[] = [];
      let page = 1;
      let pageCount = 1;
      do {
        const result = await fetchShopDailyOrders({
          dateFrom: orderTarget.dateFrom,
          dateTo: orderTarget.dateTo,
          shopKey: orderTarget.shopKey,
          platform: orderTarget.platform,
          search: orderSearch,
          page,
          pageSize: 200,
        }, controller.signal);
        if (controller.signal.aborted) return;
        if (!result.scopeVersion || result.scopeVersion !== payload.scopeVersion) {
          setOrderError("数据或权限已变更，请刷新日报后重新导出。");
          return;
        }
        allOrders.push(...result.orders);
        pageCount = result.pageCount;
        page += 1;
      } while (page <= pageCount && allOrders.length < 20_000);
      const header = ["日期", "平台订单号", "店铺", "平台", "状态", "商品明细", "商品数量", "支付金额(本币)", "币种", "成交额(人民币)", "数据来源",
        ...(permissions.cost ? ["产品成本(人民币)", "打包费(人民币)"] : [])];
      const lines = allOrders.map((order) => [
        order.orderDate,
        order.orderNo,
        order.shopName,
        order.platform,
        order.status,
        order.items.map((item) => `${item.sku || "无SKU"} ${item.productName} ×${fmtNum(item.quantity)}`).join("；"),
        order.quantity,
        order.salesAmount,
        order.currency,
        order.salesCny,
        order.sourceSystem,
        ...(permissions.cost ? [order.productCostCny ?? "", order.packagingFeeCny ?? ""] : []),
      ]);
      downloadCsv(`店铺订单-${orderTarget.shopName}-${orderTarget.dateFrom}-${orderTarget.dateTo}.csv`, header, lines);
    } catch (requestError) {
      if (!controller.signal.aborted) setOrderError(requestError instanceof Error ? requestError.message : "订单导出失败");
    } finally {
      setOrderExporting(false);
    }
  }

  async function clearMetric(row: ShopDailyRow) {
    if (!window.confirm(`清除「${row.shopName}」${row.date} 的导入数据？中台订单数据不受影响。`)) return;
    try {
      await deleteShopDailyMetric(row.shopKey, row.date);
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "清除失败");
    }
  }

  function selectDatePreset(preset: ShopDailyDatePreset) {
    const range = shopDailyDateRange(preset);
    setDateDraft(range);
    setError("");
    setReportFilters((current) => ({ ...current, ...range }));
  }

  function applyCustomDateRange() {
    if (!dateDraft.dateFrom || !dateDraft.dateTo) {
      setError("请选择完整的开始和结束日期。");
      return;
    }
    if (dateDraft.dateFrom > dateDraft.dateTo) {
      setError("开始日期不能晚于结束日期。");
      return;
    }
    setError("");
    setReportFilters((current) => ({ ...current, ...dateDraft }));
  }

  function selectPlatform(value: string) {
    selectDataStatus(isTikTokScope(reportScope(normalizedPlatformKey(value))) ? "verified" : "complete");
    setError("");
    setExpandedShop("");
    setReportFilters((current) => {
      const selectedShop = (payload?.options.shops || []).find((shop) => shop.value === current.shopKey);
      const keepShop = !value || !selectedShop || normalizedPlatformKey(selectedShop.platform) === normalizedPlatformKey(value);
      return { ...current, platform: value, salesChannel: normalizedPlatformKey(value) === "tiktok" ? current.salesChannel : "", shopKey: keepShop ? current.shopKey : "" };
    });
  }

  function selectProjectGroup(value: string) {
    setError("");
    setExpandedShop("");
    setReportFilters((current) => {
      const selectedShop = (payload?.options.shops || []).find((shop) => shop.value === current.shopKey);
      const keepShop = !value || !selectedShop || selectedShop.projectGroup === value;
      return { ...current, projectGroup: value, shopKey: keepShop ? current.shopKey : "" };
    });
  }

  function selectCountry(country: string) {
    setError("");
    setPendingShop("");
    setExpandedShop("");
    setReportFilters(current => ({
      ...current, country,
      shopKey: !country || countryKey(selectedShop?.country) === country ? current.shopKey : "",
      salesChannel: country && country !== "ID" && current.salesChannel === "TOKOPEDIA" ? "" : current.salesChannel,
    }));
  }

  function selectShop(value: string) {
    const nextPlatform = reportFilters.platform || payload?.options.shops.find(shop => shop.value === value)?.platform || value.split("|")[1] || "";
    const nextTikTok = isTikTokScope(reportScope(normalizedPlatformKey(nextPlatform)));
    if (nextTikTok !== isTikTok) selectDataStatus(nextTikTok ? "verified" : "complete");
    setError("");
    setExpandedShop("");
    setReportFilters((current) => ({ ...current, shopKey: value, salesChannel: nextTikTok ? current.salesChannel : "" }));
  }

  function selectDataStatus(value: DataStatus) {
    setDataStatus(value);
    setShowPendingMetrics(false);
    setPendingShop("");
    setExpandedShop("");
    setPage(1);
  }

  const headCells = metricColumns.map(metric => <th key={metric} scope="col" data-metric={metric}><MetricLabel metric={metric} /></th>);

  return (
    <div className="shop-daily">
      <MetricScope.Provider value={scope}>
      <div className="shop-daily-head">
        <div>
          <p>{isTikTok ? "展开店铺可按天核对订单和商品，利润按中台费率规则估算。" : "按店铺和日期核对平台成交、流量和订单成本。汇率与利润按中台费率规则计算。"}</p>
        </div>
        <div className="shop-daily-actions">
          {showSalesChannels ? <button className="ghost-button" type="button" onClick={() => openProducts(reportFilters.shopKey, productDay)}>TikTok 商品日报</button> : null}
          <button className="ghost-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />{loading ? "计算中" : "刷新"}</button>
          <button className="ghost-button" type="button" onClick={() => void exportCsv()} disabled={!ready || !dayRowCount || exporting}><Download size={15} />{exporting ? "准备中…" : "下载 CSV"}</button>
        </div>
      </div>

      <div className="shop-daily-sections" role="tablist">
        <button className={section === "report" ? "active" : ""} type="button" onClick={() => setSection("report")}><Store size={15} />日报</button>
        {permissions.edit ? <button className={section === "import" ? "active" : ""} type="button" onClick={() => setSection("import")}><FileUp size={15} />导入数据</button> : null}
        {permissions.edit ? <button className={section === "reviews" ? "active" : ""} type="button" onClick={() => { setReviewFocus(null); setSection("reviews"); }}><ListChecks size={15} />测评登记 <span>{payload?.reviewOrders.length || 0}</span></button> : null}
        {permissions.cost ? <button className={section === "rules" ? "active" : ""} type="button" onClick={() => setSection("rules")}><Settings size={15} />费率规则 <span>{payload?.rules.length || 0}</span></button> : null}
      </div>

      {error ? <div className="notice shop-daily-error">{error}</div> : null}

      {section === "report" ? (
        <>
          <section className="shop-daily-filter-console" aria-label="店铺日报快捷筛选">
            <div className="shop-daily-filter-row date-row">
              <div className="shop-daily-filter-title">
                <CalendarDays size={18} />
                <span><strong>统计周期</strong><small>默认查看昨天的完整日报</small></span>
              </div>
              <div className="shop-daily-period-presets" role="group" aria-label="快捷日期范围">
                {SHOP_DAILY_DATE_PRESETS.map((preset) => (
                  <button
                    className={activeDatePreset === preset.value ? "active" : ""}
                    type="button"
                    key={preset.value}
                    aria-pressed={activeDatePreset === preset.value}
                    onClick={() => selectDatePreset(preset.value)}
                  >{preset.label}</button>
                ))}
              </div>
              <div className="shop-daily-custom-range">
                <label><span>开始日期</span><input type="date" value={dateDraft.dateFrom} onChange={(event) => setDateDraft((current) => ({ ...current, dateFrom: event.target.value }))} /></label>
                <i>至</i>
                <label><span>结束日期</span><input type="date" value={dateDraft.dateTo} onChange={(event) => setDateDraft((current) => ({ ...current, dateTo: event.target.value }))} /></label>
                <button className="ghost-button" type="button" onClick={applyCustomDateRange}>查询</button>
              </div>
            </div>
            <div className="shop-daily-filter-row platform-row">
              <div className="shop-daily-filter-title">
                <Store size={18} />
                <span><strong>销售平台</strong><small>按平台重算全部经营指标</small></span>
              </div>
              <div className="shop-daily-platform-presets" role="group" aria-label="快捷平台筛选">
                <button className={activePlatformKey === "all" ? "active" : ""} type="button" aria-pressed={activePlatformKey === "all"} onClick={() => selectPlatform("")}>
                  <span className="shop-daily-platform-mark is-all" aria-hidden="true">ALL</span>
                  <span><strong>全部平台</strong><small>{countryShops.length} 家店铺</small></span>
                </button>
                {platformOptions.map((option) => (
                  <button className={activePlatformKey === option.key ? "active" : ""} type="button" key={option.key} aria-pressed={activePlatformKey === option.key} onClick={() => selectPlatform(option.value)}>
                    <PlatformMark platform={option.value} />
                    <span><strong>{option.label}</strong><small>{option.count} 家店铺</small></span>
                  </button>
                ))}
              </div>
            </div>
            <div className="shop-daily-filter-row scope-row">
              <div className="shop-daily-filter-title">
                <Search size={18} />
                <span><strong>归属与店铺</strong><small>可组合筛选，指标会同步重算</small></span>
              </div>
              <div className="shop-daily-scope-controls">
                <label>
                  <span>项目组</span>
                  <select value={reportFilters.projectGroup || ""} onChange={(event) => selectProjectGroup(event.target.value)}>
                    <option value="">全部项目组</option>
                    {(payload?.options.projectGroups || []).map((group) => <option key={group} value={group}>{group}</option>)}
                  </select>
                </label>
                <label className="country-select">
                  <span>国家</span>
                  <select aria-label="国家" value={activeCountry} onChange={event => selectCountry(event.target.value)}>
                    <option value="">全部国家（{scopeShops.length} 家）</option>
                    {countries.map(item => <option key={item.value} value={item.value}>{item.label}（{item.count} 家）</option>)}
                  </select>
                </label>
                <label className="shop-select">
                  <span>店铺</span>
                  <select value={reportFilters.shopKey || ""} onChange={(event) => selectShop(event.target.value)}>
                    <option value="">全部店铺（{availableShopOptions.length}）</option>
                    {availableShopOptions.map((shop) => (
                      <option key={shop.value} value={shop.value}>{shop.label}{[shop.platform, shop.country].filter(Boolean).length ? ` · ${[shop.platform, shop.country].filter(Boolean).join(" / ")}` : ""}</option>
                    ))}
                  </select>
                </label>
                {showSalesChannels && salesChannels.length ? (
                  <label>
                    <span>销售渠道</span>
                    <select value={reportFilters.salesChannel || ""} onChange={(event) => {
                      const salesChannel = event.target.value;
                      const next = reportScope(platform ? normalizedPlatformKey(platform) : "all", salesChannel);
                      selectDataStatus(isTikTokScope(next) ? "verified" : "complete");
                      setReportFilters(current => ({ ...current, salesChannel }));
                    }}>
                      <option value="">全部销售渠道</option>
                      {salesChannels.map((channel) => <option key={channel} value={channel}>{salesChannelLabel(channel)}</option>)}
                    </select>
                  </label>
                ) : null}
                {(reportFilters.projectGroup || reportFilters.country || reportFilters.shopKey || reportFilters.salesChannel) ? (
                  <button className="ghost-button" type="button" onClick={() => { setPendingShop(""); setReportFilters(current => ({ ...current, projectGroup: "", country: "", shopKey: "", salesChannel: "" })); }}>清除筛选</button>
                ) : null}
              </div>
            </div>
          </section>

          {countryKey(payload?.filters.country) !== activeCountry ? (
            <div className="shop-daily-empty" role="status">{error ? "所选国家的日报加载失败，请刷新重试。" : "正在按国家重新计算日报…"}</div>
          ) : <>
          {scope === "tokopedia" || (isTikTok && (dataStatus !== "complete" || !quality?.completeRows)) ? null : <>
          <div className="shop-daily-summary-scope"><ListChecks size={15} /><span>经营合计仅统计 <b>{fmtNum(quality?.completeRows)}</b> 行完整数据；待补数据单独查看，不参与下方指标与利润。</span></div>

          <div className="shop-daily-kpis">
            <article><small><MetricLabel metric="orderCount" /></small><b>{fmtNum(totals?.orderCount)}</b><span>{isTikTok ? "扣测评后订单 " : <>{metricColumns.includes("cancelledOrders") ? <>取消 {fmtNum(totals?.cancelledOrderCount)} · 取消率 {fmtPct(totals?.cancellationRate)} · </> : null}真实订单 </>}{fmtNum(totals?.realOrders)}</span></article>
            {permissions.revenue ? <article><small><MetricLabel metric="payAmount" detail={totals ? metricDetail("payAmount", totals, singleCurrency, scope) : undefined} /></small><b>{fmtCny(totals?.payCny)}</b><span>{fmtNum(totals?.orderCount)} 单</span></article> : null}
            {permissions.revenue ? <article><small><MetricLabel metric="realSales" detail={totals ? metricDetail("realSales", totals, singleCurrency, scope) : undefined} /></small><b>{fmtCny(totals?.realSalesCny)}</b><span>{fmtNum(totals?.realOrders)} 单 · 客单 {fmtCny(totals?.aovCny)}</span></article> : null}
            {permissions.cost ? <article><small><MetricLabel metric="adTotal" detail={totals ? metricDetail("adTotal", totals, singleCurrency, scope) : undefined} /></small><b>{fmtCny(totals?.adTotalCny)}</b>{isTikTok && totals?.adAccountUsd != null ? <span>税前 USD {totals.adAccountUsd.toFixed(2)}</span> : !isTikTok && totals && fmtAdLocal(totals.adNetLocal, singleCurrency) ? <span>{fmtAdLocal(totals.adNetLocal, singleCurrency)}</span> : null}{metricColumns.includes("adRebate") && totals && rebateCoverage(totals) ? <span>{rebateCoverage(totals)}</span> : null}{permissions.revenue ? <span>{isTikTok ? "成交投产比" : "ROI"} {fmtRatio(totals?.roi)}</span> : null}</article> : null}
            <article><small><MetricLabel metric="trafficSummary" detail={totals ? `${fmtNum(isTikTok ? totals.ttTrafficOrders : totals.realOrders)} ÷ ${fmtNum(totals.visitors)} = ${fmtPct(totals.conversionRate)}；${fmtNum(totals.addToCart)} ÷ ${fmtNum(totals.visitors)} = ${fmtPct(totals.addToCartRate)}` : undefined} /></small><b>{fmtNum(totals?.visitors)}</b><span>转化 {fmtPct(totals?.conversionRate)} · {isTikTok ? "加购人次/访客" : "加购"} {fmtPct(totals?.addToCartRate)}</span></article>
            {permissions.cost ? <article><small><MetricLabel metric="reviewCost" detail={totals ? `当前 ${fmtNum(totals.reviewCount)} 单；测评损失 ${fmtCny(totals.reviewLossCny)}；测评成本 ${fmtCny(totals.reviewCostCny)}` : undefined} /></small><b>{fmtCny(totals?.reviewCostCny)}</b><span>{fmtNum(totals?.reviewCount)} 单</span></article> : null}
            {permissions.profit ? <article className={Number(totals?.profitCny) < 0 ? "negative" : "positive"}><small><MetricLabel metric="profit" detail={totals ? metricDetail("profit", totals, singleCurrency, scope) : undefined} /></small><b>{fmtCny(totals?.profitCny)}</b>{permissions.revenue ? <span>利润率 {fmtPct(totals?.profitMargin, 1)}</span> : null}</article> : null}
          </div>

          </>}
          {showTikTokPanel ? (
            <section className="shop-daily-tiktok" aria-label="TikTok 经营拆解">
              <header>
                <div><PlatformMark platform="tiktok" /><span><strong>{scope === "tokopedia" ? "Tokopedia 渠道数据" : "TikTok 经营拆解"}</strong><small>汇总已采数据，含仍有缺项的店铺。每家店每天计一条。</small></span></div>
                <div className="shop-daily-tiktok-status">
                  <span className={tiktok?.dataStatus === "COMPLETE" ? "is-complete" : "is-partial"}>{tiktok?.dataStatus === "COMPLETE" ? "数据完整" : "数据待补"}</span>
                  {(tiktok?.channels || []).map((channel) => <em key={channel}>{salesChannelLabel(channel)}</em>)}
                </div>
              </header>
              {tiktok?.missingModules?.length ? <div className="shop-daily-tiktok-warning"><AlertTriangle size={15} />缺少：{tiktok.missingModules.join("、")}。缺失数据以“—”展示，不按 0 参与判断。</div> : null}
              <div className="shop-daily-tiktok-grid">
                {scope === "tokopedia" ? <>
                  {permissions.revenue ? <article><small>平台成交额</small><b>{fmtCny(tiktok?.business.gmvCny)}</b><span>Tokopedia 渠道</span></article> : null}
                  <article><small>平台订单</small><b>{fmtNum(tiktok?.business.orders)}</b><span>仅计该渠道的订单</span></article>
                  <article><small>已采日报</small><b>{fmtNum(tk?.days)} 条</b><span>每家店每天一条</span></article>
                </> : tk ? <>
                  <article><small>已采渠道成交 · 扣测评前</small>
                    <b>{permissions.revenue ? fmtCny(tiktok?.business.gmvCny) : fmtNum(tiktok?.business.orders) + " 单"}</b>
                    <span>{fmtNum(tiktok?.business.orders)} 单 · 已采 {fmtNum(tk.days)} 条</span>
                    <p>自动识别测评 {fmtNum(tk.trials)} 单</p>
                  </article>
                  <article><small>平台订单</small>
                    <b>{"TikTok " + fmtNum(tk.ttOrders)}</b>
                    {!reportFilters.salesChannel && tk.idDays > 0 ? <>
                      <span>Tokopedia {fmtNum(tk.tokoOrders)} 单</span>
                      <p>印尼渠道已采 {tk.tokoDays} / {tk.idDays} 条</p>
                    </> : <span>按所选渠道统计</span>}
                  </article>
                  {permissions.revenue ? <article><small>TikTok 商品成交</small>
                    <b>{fmtCny(tiktok?.content.videoGmvCny)}</b><span>短视频成交</span>
                    <p>商品卡 {fmtCny(tiktok?.content.productCardGmvCny)} · 直播 {fmtCny(tiktok?.content.liveGmvCny)}</p>
                  </article> : null}
                  {permissions.cost ? <article><small>广告账户花费 · 税前</small>
                    <b>{fmtCny(tiktok?.ads.costCny)}</b><span>已采 {fmtNum(tk.adDays)} / {fmtNum(tk.days)} 条</span>
                    {permissions.revenue ? <p>广告归因成交 {fmtCny(tiktok?.ads.grossRevenueCny)} · ROAS {fmtRatio(tiktok?.ads.roas)}</p> : null}
                  </article> : null}
                </> : <>
                <article><small>业务大盘</small>{permissions.revenue ? <b>{fmtCny(tiktok?.business.gmvCny)}</b> : null}<span>{fmtNum(tiktok?.business.orders)} 单 · {fmtNum(tiktok?.business.buyers)} 位买家</span><p>{permissions.revenue ? <>退款 {fmtCny(tiktok?.business.refundCny)} · 取消 {fmtCny(tiktok?.business.cancelCny)} · </> : null}库存 {fmtNum(tiktok?.business.stockOnHand)}</p></article>
                {permissions.revenue ? <>
                  <article><small>订单来源</small><b>{fmtCny(tiktok?.source.sellerGmvCny)}</b><span>卖家自营</span><p>联盟达人 {fmtCny(tiktok?.source.affiliateGmvCny)}</p></article>
                  <article><small>内容归因</small><b>{fmtCny(tiktok?.content.videoGmvCny)}</b><span>短视频成交</span><p>商品卡 {fmtCny(tiktok?.content.productCardGmvCny)} · 直播 {fmtCny(tiktok?.content.liveGmvCny)} · 未归因 {fmtCny(tiktok?.content.unattributedGmvCny)}</p></article>
                </> : null}
                <article><small>广告口径（不重复计入 GMV）</small>
                  {permissions.cost ? <><b>{fmtCny(tiktok?.ads.costCny)}</b><span>广告花费{permissions.revenue ? " · ROAS " + fmtRatio(tiktok?.ads.roas) : ""}</span></> : null}
                  {permissions.revenue ? <p>广告归因成交 {fmtCny(tiktok?.ads.grossRevenueCny)}</p> : null}
                </article>
                </>}
              </div>
              <footer>{scope === "tokopedia" ? "Tokopedia 单独展示渠道原数。整店成本和测评单请切回全部渠道查看。" : scope === "tiktok-only" ? "仅统计 TikTok 渠道。双渠道店铺的共同成本和测评单请切回全部渠道查看。" : "印尼双渠道合计只计已采订单，流量按 TikTok 统计。广告归因成交不重复加到销售额。"} “—”表示缺数据或不适用。缺少核算依据时利润留空。</footer>
            </section>
          ) : null}

          {quality && scope !== "tokopedia" && (!isTikTok || dataStatus !== "verified") && (quality.incompleteRows || quality.rowsUsingSystemRevenue || quality.rowsWithoutTraffic || quality.rowsWithoutAd || quality.rowsWithoutRate || quality.reviewOrdersWithoutAmount || quality.standaloneShopCount) ? (
            <div className="shop-daily-quality">
              <AlertTriangle size={16} />
              <span>
                {quality.incompleteRows ? `${quality.incompleteRows} 行关键数据待补，已从经营合计中排除；` : ""}
                {quality.rowsUsingSystemRevenue ? `${quality.rowsUsingSystemRevenue} 行未导入平台支付金额，暂用中台出库订单；` : ""}
                {quality.rowsWithoutTraffic ? `${quality.rowsWithoutTraffic} 行未填展示/访客/加购；` : ""}
                {quality.rowsWithoutAd ? (isTikTok ? `${quality.rowsWithoutAd} 行没有可用的广告费。` : `${quality.rowsWithoutAd} 行未填推广费（没有投放可忽略）。`) : ""}
                {quality.rowsWithoutRate ? `${quality.rowsWithoutRate} 行缺汇率；` : ""}
                {quality.reviewOrdersWithoutAmount ? `${quality.reviewOrdersWithoutAmount} 条测评订单找不到金额；` : ""}
                {quality.reviewOrdersWithoutReceived ? `${quality.reviewOrdersWithoutReceived} 条测评订单未填实际收款；` : ""}
                {quality.standaloneShopCount ? `${quality.standaloneShopCount} 个店铺在中台订单中尚未出现。` : ""}
              </span>
            </div>
          ) : null}

          {coverageTotals ? <div className="shop-daily-coverage-summary">
            <strong>所选期间覆盖</strong>
            <span>全期完整 {coverageTotals.completeShops} 家 · 部分完整 {coverageTotals.partialShops} 家 · 无完整日报 {coverageTotals.noCompleteShops} 家</span>
          </div> : null}
          <div className={`shop-daily-table-shell ${tableFullscreen ? "is-fullscreen" : ""}`}>
            <div className="shop-daily-table-toolbar">
              <div className="shop-daily-view-toggle">
                <button className={view === "shops" ? "active" : ""} type="button" onClick={() => changeView("shops")}>按店铺汇总 <span>{showPendingReasons ? coverage?.shops.filter((shop) => shop.incompleteDays || shop.missingDays).length : shopRows.length}</span></button>
                <button className={view === "days" ? "active" : ""} type="button" onClick={() => changeView("days")}>按日明细 <span>{showPendingReasons ? pendingCount : dayRowCount}</span></button>
              </div>
              <div className="shop-daily-data-toggle" role="group" aria-label="数据完整性筛选">
                {isTikTok ? <button className={dataStatus === "verified" ? "active" : ""} type="button" onClick={() => selectDataStatus("verified")}>已采日报 <span>{payload?.verifiedRowCount || 0}</span></button> : null}
                <button className={dataStatus === "complete" ? "active complete" : ""} type="button" onClick={() => selectDataStatus("complete")}>完整日报 <span>{quality?.completeRows || 0}</span></button>
                <button className={dataStatus === "incomplete" ? "active incomplete" : ""} type="button" onClick={() => selectDataStatus("incomplete")}>待补数据 <span>{pendingCount}</span></button>
              </div>
              {dataStatus === "incomplete" && coverage ? <button className="shop-daily-fullscreen-button" type="button" onClick={() => setShowPendingMetrics((value) => !value)}>{showPendingReasons ? "查看指标" : "查看待补原因"}</button> : null}
              {!showPendingReasons && pageCount > 1 && <nav className="daily-pager" aria-label="日报翻页">
                <button type="button" aria-label="上一页" disabled={!ready || page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft size={16}/></button>
                <span aria-live="polite">第 {page} / {pageCount} 页</span>
                {pageCount > 5 && <form onSubmit={event => {
                  event.preventDefault();
                  const input = event.currentTarget.elements.namedItem("page") as HTMLInputElement;
                  changePage(input.valueAsNumber);
                  input.value = "";
                }}>
                  <input name="page" type="number" required min={1} max={pageCount} aria-label="跳至页码" placeholder="页码" disabled={!ready} />
                  <button type="submit" disabled={!ready}>跳转</button>
                </form>}
                <button type="button" aria-label="下一页" disabled={!ready || page >= pageCount} onClick={() => changePage(page + 1)}><ChevronRight size={16}/></button>
              </nav>}
              <small className="shop-daily-table-range">{!ready && payload ? "上次结果 · " : ""}{payload ? `${payload.filters.dateFrom} 至 ${payload.filters.dateTo}` : `${reportFilters.dateFrom || ""} 至 ${reportFilters.dateTo || ""}`}{payload?.materializationStale ? " · 中台订单正在后台更新" : ""}</small>
              <button className="shop-daily-fullscreen-button" type="button" onClick={() => setTableFullscreen((current) => !current)} aria-label={tableFullscreen ? "退出全屏" : "全屏查看数据表"} title={tableFullscreen ? "退出全屏（Esc）" : "全屏查看数据表"}>
                {tableFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}{tableFullscreen ? "退出全屏" : "全屏"}
              </button>
            </div>

            {tableFullscreen && error && <div className="notice shop-daily-error" role="alert">{error}
              <button type="button" onClick={() => void load()} disabled={loading}>刷新</button></div>}
            {showPendingReasons && coverage ? <ShopDailyPending
              key={`${filterKey}-${payload?.generatedAt}-${pendingShop}`}
              coverage={coverage} filters={reportFilters} view={view} initialShop={pendingShop}
              onFillReviewReceipt={(focus) => { setReviewFocus(focus); setTableFullscreen(false); setSection("reviews"); }}
            /> : <div className="shop-daily-table-wrap" ref={tableRef} aria-busy={loading || detailLoading}>
            <table className="shop-daily-table" data-scope={scope}>
              <thead><tr><th className="sticky">{view === "shops" ? "店铺" : "日期 / 店铺"}</th>{headCells}{view === "days" && permissions.edit ? <th /> : null}</tr></thead>
              <tbody>
                {view === "shops" ? shopRows.slice(offset, offset + DAY_PAGE_SIZE).map((shop: ShopDailyShopSummary) => {
                  const coverageShop = coverageByShop.get(shop.shopKey);
                  return (
                  <React.Fragment key={shop.shopKey}>
                    <tr className={`shop-row ${dataStatus === "incomplete" ? "is-incomplete" : ""}`} onClick={() => ready && toggleShop(shop.shopKey)}>
                      <td className="sticky">
                        <strong>{shop.shopName}</strong>
                        {shop.tkDays ? <button className="shop-daily-order-link compact" type="button" onClick={event => {
                          event.stopPropagation();
                          openProducts(shop.shopKey, productDay);
                        }}>查看商品{reportFilters.dateFrom !== reportFilters.dateTo ? " · " + productDay : ""}</button> : null}
                        <small>{[shop.platform, shop.country, shop.projectGroup].filter(Boolean).join(" · ")} · {dataStatus === "verified" ? "已采 " + shop.days + " 天" + (shop.incompleteDays ? " · 待补 " + shop.incompleteDays + " 天" : "") : dataStatus === "complete" ? (coverageShop ? `完整 ${coverageShop.completeDays}/${coverageShop.days} 天` : `完整 ${shop.days} 天${shop.incompleteDays ? ` · 待补 ${shop.incompleteDays} 天` : ""}`) : `待补 ${shop.days} 天 · 已排除出合计${shop.completeDays ? ` · 另有完整 ${shop.completeDays} 天` : ""}`}{shop.standaloneShop ? " · 未匹配中台" : ""}</small>
                        {dataStatus === "complete" && coverageShop && (coverageShop.incompleteDays || coverageShop.missingDays) ? <button className="shop-daily-gap-link attention" type="button" onClick={(event) => {
                          event.stopPropagation();
                          selectDataStatus("incomplete");
                          setView("shops");
                          setPendingShop(shop.shopKey);
                        }}>待补 {coverageShop.incompleteDays} 天 · 无日报 {coverageShop.missingDays} 天</button> : null}
                        <span className="shop-daily-flags">{Object.entries(shop.flagCounts).filter(([flag]) => showFlag(flag)).map(([flag, count]) => <i key={flag}>{FLAG_LABEL[flag] || flag} {count}</i>)}</span>
                        {permissions.revenue ? <button className="shop-daily-order-link" type="button" onClick={(event) => {
                          event.stopPropagation();
                          openOrderDrilldown({
                            shopKey: shop.shopKey,
                            shopName: shop.shopName,
                            platform: shop.platform,
                            dateFrom: payload?.filters.dateFrom || reportFilters.dateFrom || "",
                            dateTo: payload?.filters.dateTo || reportFilters.dateTo || "",
                            label: `${payload?.filters.dateFrom || reportFilters.dateFrom || ""} 至 ${payload?.filters.dateTo || reportFilters.dateTo || ""}`,
                          });
                        }}><PackageSearch size={14} />查看具体订单 <b>{fmtNum(shop.systemOrderCount)}</b></button> : null}
                      </td>
                      <MetricCells columns={metricColumns} row={shop} permissions={permissions} currency={shop.currency} />
                    </tr>
                    {expandedShop === shop.shopKey && detailLoading ? (
                      <tr className="day-row"><td className="sticky"><small>正在读取逐日明细…</small></td></tr>
                    ) : null}
                    {expandedShop === shop.shopKey ? dayRows.map((row) => (
                      <tr className={`day-row ${row.dataStatus === "incomplete" ? "is-incomplete" : ""}`} key={`${row.shopKey}-${row.date}`}>
                        <td className="sticky"><span>{row.date}</span>{productLink(row)}<small>收入来源：{SOURCE_LABEL[row.sources.revenue] || row.sources.revenue}</small>
                          {permissions.revenue ? <button className="shop-daily-order-link compact" type="button" onClick={() => openOrderDrilldown({ shopKey: row.shopKey, shopName: row.shopName, platform: row.platform, dateFrom: row.date, dateTo: row.date, label: row.date })}><PackageSearch size={13} />订单 {fmtNum(row.systemOrderCount)}</button> : null}
                        </td>
                        <MetricCells columns={metricColumns} row={row} permissions={permissions} currency={row.currency} />
                      </tr>
                    )) : null}
                  </React.Fragment>
                  );
                }) : dayRows.map((row) => (
                  <tr className={row.dataStatus === "incomplete" ? "is-incomplete" : ""} key={`${row.shopKey}-${row.date}`}>
                    <td className="sticky">
                      <strong>{row.date} · {row.shopName}</strong>{productLink(row)}
                      <small>{row.currency} {row.localPerCny ? `1¥=${fmtNum(row.localPerCny)}` : ""} · 收入来源 {SOURCE_LABEL[row.sources.revenue] || row.sources.revenue}</small>
                      <span className="shop-daily-flags">{row.flags.filter(showFlag).map((flag) => <i key={flag}>{FLAG_LABEL[flag] || flag}</i>)}</span>
                      {permissions.revenue ? <button className="shop-daily-order-link compact" type="button" onClick={() => openOrderDrilldown({ shopKey: row.shopKey, shopName: row.shopName, platform: row.platform, dateFrom: row.date, dateTo: row.date, label: row.date })}><PackageSearch size={13} />查看 {fmtNum(row.systemOrderCount)} 笔订单</button> : null}
                    </td>
                    <MetricCells columns={metricColumns} row={row} permissions={permissions} currency={row.currency} />
                    {permissions.edit ? <td>{row.updatedAt ? <button className="shop-daily-icon" type="button" title="清除这一天的导入数据" onClick={() => void clearMetric(row)}><Trash2 size={14} /></button> : null}</td> : null}
                  </tr>
                ))}
              </tbody>
              {dataStatus === "complete" && totals && (view === "shops" ? shopRows.length : dayRowCount) ? (
                <tfoot><tr><td className="sticky"><strong>合计</strong><small>比率按合计重新计算</small></td><MetricCells columns={metricColumns} row={totals} permissions={permissions} currency={singleCurrency} />{view === "days" && permissions.edit ? <td /> : null}</tr></tfoot>
              ) : null}
            </table>
            {view === "days" && detailLoading ? <div className="shop-daily-empty" role="status"><p>正在读取本页明细…</p></div> : null}
            {!loading && !dayRowCount ? (
              <div className="shop-daily-empty">
                <Store size={30} />
                <h4>{dataStatus === "verified" ? "所选范围还没有可核对的新版店铺日报" : dataStatus === "complete" ? "当前筛选范围暂无完整日报数据" : "当前筛选范围没有待补数据"}</h4>
                <p>{dataStatus !== "incomplete" ? "可切换到「待补数据」查看缺口，或调整上方日期和店铺筛选。" : "当前范围的数据均已满足经营合计口径。"}</p>
              </div>
            ) : null}
            </div>}
          </div>
          </>}
        </>
      ) : section === "import" && permissions.edit ? (
        <ImportPanel payload={payload} onImported={load} />
      ) : section === "reviews" && permissions.edit ? (
        <ReviewPanel key={reviewFocus ? `${reviewFocus.shopKey}|${reviewFocus.date}` : "all-reviews"}
          payload={payload} onChanged={load} focus={reviewFocus} onBack={() => { setReviewFocus(null); setSection("report"); }} />
      ) : section === "rules" && permissions.cost ? (
        <RulesPanel payload={payload} onSaved={load} />
      ) : null}
      {orderTarget && permissions.revenue ? (
        <OrderDrilldownDrawer
          target={orderTarget}
          payload={orderPayload}
          permissions={permissions}
          loading={orderLoading}
          error={orderError}
          search={orderSearch}
          page={orderPage}
          exporting={orderExporting}
          onClose={closeOrderDrilldown}
          onSearch={(value) => { setOrderSearch(value); setOrderPage(1); }}
          onPage={setOrderPage}
          onExport={() => void exportOrderDetails()}
        />
      ) : null}
      </MetricScope.Provider>
    </div>
  );
}

function OrderDrilldownDrawer({
  target,
  payload,
  permissions,
  loading,
  error,
  search,
  page,
  exporting,
  onClose,
  onSearch,
  onPage,
  onExport,
}: {
  target: OrderDrilldownTarget;
  payload: ShopDailyOrderDrilldownPayload | null;
  permissions: ShopDailyReportPayload["permissions"];
  loading: boolean;
  error: string;
  search: string;
  page: number;
  exporting: boolean;
  onClose: () => void;
  onSearch: (value: string) => void;
  onPage: (page: number) => void;
  onExport: () => void;
}) {
  const shopUrl = safeExternalUrl(payload?.orders.find((order) => order.shopUrl)?.shopUrl);
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="shop-daily-order-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="shop-daily-order-drawer" role="dialog" aria-modal="true" aria-label={`${target.shopName}订单明细`}>
        <header>
          <div className="shop-daily-order-heading">
            <span className="shop-daily-eyebrow">ORDER DRILLDOWN</span>
            <h3>{target.shopName}</h3>
            <p><PlatformMark platform={target.platform} /> {target.platform || "未知平台"} · {target.label}</p>
            {shopUrl ? <a className="shop-daily-shop-link" href={shopUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />打开店铺</a> : null}
          </div>
          <button className="shop-daily-drawer-close" type="button" onClick={onClose} aria-label="关闭订单明细"><X size={20} /></button>
        </header>

        <div className="shop-daily-order-summary">
          <article><small><MetricLabel metric="syncedOrders" detail={payload ? `当前范围去重后共 ${fmtNum(payload.total)} 笔` : undefined} /></small><strong>{fmtNum(payload?.total)}</strong><span>笔</span></article>
          <article><small><MetricLabel metric="itemQuantity" detail={payload ? `当前范围合计 ${fmtNum(payload.totals.quantity)} 件` : undefined} /></small><strong>{fmtNum(payload?.totals.quantity)}</strong><span>件</span></article>
          <article><small><MetricLabel metric="systemSales" detail={payload ? `当前范围合计 ${fmtCny(payload.totals.salesCny)}` : undefined} /></small><strong>{fmtCny(payload?.totals.salesCny)}</strong><span>人民币口径</span></article>
          {permissions.cost ? <article><small><MetricLabel metric="systemProductCost" detail={payload ? `当前范围合计 ${fmtCny(payload.totals.productCostCny)}` : undefined} /></small><strong>{fmtCny(payload?.totals.productCostCny)}</strong><span>中台成本口径</span></article> : null}
        </div>

        <div className="shop-daily-order-toolbar">
          <label><Search size={16} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="搜索订单号、SKU 或商品名称" /></label>
          <button className="ghost-button" type="button" onClick={onExport} disabled={exporting || !payload?.total}><Download size={15} />{exporting ? "导出中" : "导出明细"}</button>
        </div>

        <div className="shop-daily-order-scope-note">
          <AlertTriangle size={15} />
          <span>这里展示中台已同步到的具体订单。日报中的平台订单数来自运营导入时，两种口径可能因同步时点不同而暂时不一致。</span>
        </div>
        {error ? <div className="notice shop-daily-error">{error}</div> : null}

        <div className={`shop-daily-order-list ${loading ? "is-loading" : ""}`}>
          {payload?.orders.map((order) => (
            <article className="shop-daily-order-card" key={order.orderKey}>
              <div className="shop-daily-order-card-head">
                <div>
                  <small>{order.orderDate} · {order.sourceSystem || "中台订单"}</small>
                  <strong>{order.orderNo}</strong>
                  <div className="shop-daily-order-meta">
                    {order.sourceOrderId && order.sourceOrderId !== order.orderNo ? <span>平台单号：{order.sourceOrderId}</span> : null}
                    {order.country ? <span>国家：{order.country}</span> : null}
                    {order.projectGroup ? <span>项目组：{order.projectGroup}</span> : null}
                    {order.createdAt ? <span>下单：{order.createdAt}</span> : null}
                    {order.shippedAt ? <span>发货：{order.shippedAt}</span> : null}
                  </div>
                </div>
                <div className="shop-daily-order-amount">
                  <strong>{fmtCny(order.salesCny)}</strong>
                  <small>{order.salesAmount ? fmtLocal(order.salesAmount, order.currency) : "暂无平台金额"}</small>
                </div>
                <span className="shop-daily-order-status" title={order.status || ""}>{formatOrderStatus(order.status)}</span>
              </div>
              <div className="shop-daily-order-products">
                {order.items.map((item) => (
                  <div className="shop-daily-order-product" key={`${order.orderKey}-${item.sku}-${item.productName}`}>
                    {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span className="shop-daily-product-placeholder"><PackageSearch size={17} /></span>}
                    <span><strong>{item.productName}</strong><small>{item.sku || "未匹配 SKU"}</small></span>
                    <b>× {fmtNum(item.quantity)}</b>
                  </div>
                ))}
              </div>
              <footer>
                <span>{order.items.length} 种商品 · 共 {fmtNum(order.quantity)} 件</span>
                {permissions.cost ? <span>产品成本 {fmtCny(order.productCostCny)} · 打包费 {fmtCny(order.packagingFeeCny)}</span> : null}
              </footer>
            </article>
          ))}
          {!loading && payload && !payload.orders.length ? (
            <div className="shop-daily-order-empty"><PackageSearch size={32} /><strong>没有找到具体订单</strong><span>{search ? "换一个订单号、SKU 或商品名称试试。" : "该店铺在这个周期内还没有同步到中台的订单明细。"}</span></div>
          ) : null}
          {loading && !payload ? <div className="shop-daily-order-empty"><RefreshCw className="spin" size={28} /><strong>正在读取订单明细</strong></div> : null}
        </div>

        <footer className="shop-daily-order-pagination">
          <span>共 {fmtNum(payload?.total)} 笔 · 第 {payload?.page || page} / {payload?.pageCount || 1} 页</span>
          <div>
            <button type="button" onClick={() => onPage(Math.max(1, page - 1))} disabled={loading || page <= 1}><ChevronLeft size={16} />上一页</button>
            <button type="button" onClick={() => onPage(Math.min(payload?.pageCount || 1, page + 1))} disabled={loading || page >= (payload?.pageCount || 1)}>下一页<ChevronRight size={16} /></button>
          </div>
        </footer>
      </aside>
    </div>
  );
}

function ImportPanel({ payload, onImported }: { payload: ShopDailyReportPayload | null; onImported: () => Promise<void> }) {
  const [content, setContent] = React.useState("");
  const [defaultYear, setDefaultYear] = React.useState(new Date().getFullYear());
  const [defaultPlatform, setDefaultPlatform] = React.useState("");
  const [preview, setPreview] = React.useState<ShopDailyImportResult | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  async function run(dryRun: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const result = await importShopDailyReport({ content, dryRun, defaultYear, defaultPlatform });
      setPreview(result);
      if (!dryRun) {
        setMessage(`已写入 ${result.written || 0} 行（${result.shopCount} 个店铺，${result.dateFrom} 至 ${result.dateTo}）。`);
        setContent("");
        await onImported();
      }
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : "导入失败");
    } finally {
      setBusy(false);
    }
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setMessage("暂不直接读取 .xlsx 文件：请在 Excel 中选中表格区域复制粘贴到下方，或另存为「CSV UTF-8」后上传。");
      return;
    }
    setContent(await file.text());
    setPreview(null);
  }

  const sampleKeys = ["date", "shopName", "payAmount", "impressions", "productClicks", "visitors", "orderCount", "confirmedOrderCount", "cancelledOrderCount", "addToCart", "reviewAmount", "reviewCount", "adOnsite", "adOffsite", "productCostCny", "operationFeeCny"];
  const sampleLabels: Record<string, string> = { date: "日期", shopName: "店铺", payAmount: "支付金额", impressions: "展示", visitors: "店铺访客", productClicks: "商品卡点击数", orderCount: "订单", confirmedOrderCount: "已确认订单数", cancelledOrderCount: "取消订单数", addToCart: "加购", reviewAmount: "测评金额", reviewCount: "测评数", adOnsite: "站内推广", adOffsite: "站外推广", productCostCny: "产品成本", operationFeeCny: "操作费" };

  return (
    <div className="shop-daily-panel">
      <div className="shop-daily-import-help">
        <h4><ClipboardPaste size={16} />从运营表导入</h4>
        <ol>
          <li>在 Excel 里选中包含表头（两行表头也可以）的整块区域，复制后粘贴到下方；也可以上传 CSV。</li>
          <li>只导入原始数据列：{RECOGNIZED_COLUMNS}。带「人民币」的换算列、ROI、利润等由中台统一计算，不会导入。</li>
          <li>空单元格不会覆盖已有数据；同一店铺同一天再次导入时只更新本次有值的列。</li>
        </ol>
      </div>
      <div className="shop-daily-import-options">
        <label><span>年份（日期只写月日时使用）</span><input type="number" value={defaultYear} onChange={(event) => setDefaultYear(Number(event.target.value) || new Date().getFullYear())} /></label>
        <label><span>默认平台（表里没有平台列时）</span><select value={defaultPlatform} onChange={(event) => setDefaultPlatform(event.target.value)}><option value="">不指定</option><option value="shopee">Shopee</option><option value="tiktok">TikTok</option>{(payload?.options.platforms || []).filter((item) => !["shopee", "tiktok"].includes(item.toLowerCase())).map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <button className="ghost-button" type="button" onClick={() => fileRef.current?.click()}><FileUp size={15} />选择 CSV</button>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx,.xls" hidden onChange={(event) => { void readFile(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      <textarea className="shop-daily-paste" value={content} onChange={(event) => { setContent(event.target.value); setPreview(null); }} placeholder="在这里粘贴 Excel 表格…" rows={10} />
      <div className="shop-daily-panel-actions">
        <button className="ghost-button" type="button" disabled={busy || !content.trim()} onClick={() => void run(true)}>预览</button>
        <button className="sync-button" type="button" disabled={busy || !preview || !preview.rowCount} onClick={() => void run(false)}><Save size={15} />确认导入 {preview?.rowCount ? `${preview.rowCount} 行` : ""}</button>
        {message ? <span className="shop-daily-message">{message}</span> : null}
      </div>
      {preview ? (
        <div className="shop-daily-preview">
          <p>识别 {preview.rowCount} 行 · {preview.shopCount} 个店铺 · {preview.dateFrom || "—"} 至 {preview.dateTo || "—"} · 跳过空行/汇总行 {preview.skipped} 行</p>
          {preview.errorCount ? <div className="notice shop-daily-error"><strong>{preview.errorCount} 个问题：</strong>{preview.errors.slice(0, 8).map((item, index) => <div key={index}>{item.line ? `第 ${item.line} 行：` : ""}{item.message}</div>)}</div> : null}
          {preview.warnings.length ? <div className="notice">{preview.warnings.map((item) => <div key={item.shopKey}>{item.message}</div>)}</div> : null}
          {preview.sample.length ? (
            <div className="shop-daily-table-wrap">
              <table className="shop-daily-table compact">
                <thead><tr>{sampleKeys.map((key) => <th key={key}>{sampleLabels[key]}</th>)}</tr></thead>
                <tbody>{preview.sample.map((row, index) => <tr key={index}>{sampleKeys.map((key) => <td key={key} className={key === "date" || key === "shopName" ? "" : "num"}>{row[key] === undefined ? "" : typeof row[key] === "number" ? fmtNum(row[key] as number) : String(row[key])}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
      {payload?.permissions.collectorManage ? <div className="shop-daily-ingest">
        <h4>紫鸟自动采集</h4>
        <p>采集脚本把每天的展示、访客、加购、推广费以 JSON 推送到 <code>POST /api/shop-daily-report/ingest</code>（请求头 <code>X-Ingest-Token</code>）。字段名与导入一致：<code>date, shopName / shopKey, country, platform, impressions, visitors, addToCart, payAmount, orderCount, adOnsite, adOffsite</code>。</p>
        <p>状态：{payload?.ingestConfigured ? "服务器已配置采集令牌。" : "服务器尚未配置 SHOP_METRICS_INGEST_TOKEN，采集写入未启用。"}</p>
        {payload?.importLog.length ? (
          <ul>{payload.importLog.slice(0, 6).map((item) => <li key={item.id}>{new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false })} · {SOURCE_LABEL[item.source] || item.source} · {item.rowCount} 行 · {item.dateFrom} 至 {item.dateTo} · {item.createdBy}</li>)}</ul>
        ) : null}
      </div> : null}
    </div>
  );
}

function ReviewPanel({ payload, onChanged, focus, onBack }: {
  payload: ShopDailyReportPayload | null;
  onChanged: () => Promise<void>;
  focus: ReviewFocus | null;
  onBack: () => void;
}) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [draft, setDraft] = React.useState({ shopKey: "", date: todayKey, orderNo: "", amount: "", receivedAmount: "", quantity: "1", note: "" });
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [receipt, setReceipt] = React.useState<{ id: string; amount: string } | null>(null);
  const shops = payload?.options.shops || [];
  const shopLabel = new Map(shops.map((shop) => [shop.value, shop.label]));
  const reviews = (payload?.reviewOrders || []).filter((row) => !focus || (row.shopKey === focus.shopKey && row.date === focus.date));
  const receiptAmount = receipt?.amount.trim() ? Number(receipt.amount) : NaN;

  async function saveReceipt() {
    if (!receipt || !Number.isFinite(receiptAmount) || receiptAmount < 0) return;
    setBusy(true);
    setMessage("");
    try {
      await fillShopReviewReceipt(receipt.id, receiptAmount);
      setReceipt(null);
      setMessage("已补录实际收款。");
      await onChanged();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : "补录失败");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await saveShopReviewOrders([{
        shopKey: draft.shopKey,
        shopName: shopLabel.get(draft.shopKey) || "",
        date: draft.date,
        orderNo: draft.orderNo.trim(),
        amount: draft.amount === "" ? null : Number(draft.amount),
        receivedAmount: draft.receivedAmount === "" ? null : Number(draft.receivedAmount),
        quantity: Number(draft.quantity) || 1,
        note: draft.note,
      }]);
      setDraft({ ...draft, orderNo: "", amount: "", receivedAmount: "", quantity: "1", note: "" });
      setMessage("已登记。");
      await onChanged();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : "登记失败");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("删除这条测评登记？")) return;
    try {
      await deleteShopReviewOrder(id);
      await onChanged();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : "删除失败");
    }
  }

  return (
    <div className="shop-daily-panel">
      {focus ? <div className="shop-daily-gap-actions">
        <button className="ghost-button" type="button" onClick={onBack}>返回待补数据</button>
        <strong>补录测评实收 · {focus.date} · {shopLabel.get(focus.shopKey) || reviews[0]?.shopName || focus.shopKey}</strong>
      </div> : <>
      <p className="shop-daily-hint">登记测评订单后，系统会从支付金额和订单数里扣除，并按「差额 + 数量 × 单位成本」计入测评成本。测评金额留空时，自动取中台同订单号的金额。某店某天有登记时，以登记为准，不再使用导入表里的测评列。</p>
      <div className="shop-daily-review-form">
        <label><span>店铺</span><select value={draft.shopKey} onChange={(event) => setDraft({ ...draft, shopKey: event.target.value })}><option value="">选择店铺</option>{shops.map((shop) => <option key={shop.value} value={shop.value}>{shop.label}{shop.platform ? ` · ${shop.platform}` : ""}</option>)}</select></label>
        <label><span>日期</span><input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} /></label>
        <label><span>订单号</span><input value={draft.orderNo} onChange={(event) => setDraft({ ...draft, orderNo: event.target.value })} placeholder="平台订单号" /></label>
        {payload?.permissions.revenue ? <label><span>测评金额（本币）</span><input type="number" min="0" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} placeholder="留空自动取" /></label> : null}
        {payload?.permissions.revenue ? <label><span>实际收款（本币）</span><input type="number" min="0" value={draft.receivedAmount} onChange={(event) => setDraft({ ...draft, receivedAmount: event.target.value })} /></label> : null}
        <label><span>数量</span><input type="number" min="1" value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} /></label>
        <label className="wide"><span>备注</span><input value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></label>
        <button className="sync-button" type="button" disabled={busy || !draft.shopKey || !draft.date} onClick={() => void save()}><Plus size={15} />登记</button>
      </div>
      </>}
      {message ? <span className="shop-daily-message" role="status">{message}</span> : null}
      <div className="shop-daily-table-wrap">
        <table className="shop-daily-table compact">
          <thead><tr><th>日期</th><th>店铺</th><th>订单号</th>{payload?.permissions.revenue ? <><th>测评金额</th><th>实际收款</th></> : null}<th>数量</th><th>备注</th><th>登记人</th><th /></tr></thead>
          <tbody>
            {reviews.map((row) => (
              <tr key={row.id}>
                <td>{row.date}</td>
                <td>{shopLabel.get(row.shopKey) || row.shopName || row.shopKey}</td>
                <td>{row.orderNo || "—"}</td>
                {payload?.permissions.revenue ? <td className="num">{row.amount === null ? <span className="muted">自动取订单</span> : fmtNum(row.amount)}</td> : null}
                {payload?.permissions.revenue ? <td className="num">
                  {focus && receipt?.id === row.id ? <div className="shop-daily-gap-actions">
                    <input aria-label="实际收款（本币）" type="number" min="0" step="any" value={receipt.amount}
                      disabled={busy} onChange={(event) => setReceipt({ ...receipt, amount: event.target.value })} />
                    <button className="ghost-button" type="button" disabled={busy || !Number.isFinite(receiptAmount) || receiptAmount < 0}
                      onClick={() => void saveReceipt()}>保存</button>
                    <button className="ghost-button" type="button" disabled={busy} onClick={() => setReceipt(null)}>取消</button>
                  </div> : row.receivedAmount === null ? <span className="muted">未填</span> : fmtNum(row.receivedAmount)}
                </td> : null}
                <td className="num">{row.quantity}</td>
                <td>{row.note}</td>
                <td>{row.createdBy}</td>
                <td>{focus ? row.receivedAmount === null && receipt?.id !== row.id && payload?.permissions.revenue ?
                  <button className="ghost-button" type="button" disabled={busy} onClick={() => {
                    setMessage(""); setReceipt({ id: row.id, amount: "" });
                  }}>录入实收</button> : null
                  : <button className="shop-daily-icon" type="button" title="删除" onClick={() => void remove(row.id)}><Trash2 size={14} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!reviews.length ? <div className="shop-daily-empty"><p>{focus ? "该店当天没有测评登记。" : "当前日期范围内没有测评登记。"}</p></div> : null}
      </div>
    </div>
  );
}

function RulesPanel({ payload, onSaved }: { payload: ShopDailyReportPayload | null; onSaved: () => Promise<void> }) {
  const [rules, setRules] = React.useState<ShopFeeRule[]>(payload?.rules || []);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [newScope, setNewScope] = React.useState<ShopFeeRule["scope"]>("shop");
  const [newTarget, setNewTarget] = React.useState("");
  const [newCountry, setNewCountry] = React.useState("ID");
  const [newPlatform, setNewPlatform] = React.useState("shopee");
  const canEdit = Boolean(payload?.permissions.manageRules);
  const shops = payload?.options.shops || [];
  const shopLabel = new Map(shops.map((shop) => [shop.value, `${shop.label}${shop.platform ? ` · ${shop.platform}` : ""}`]));

  React.useEffect(() => {
    setRules((payload?.rules || []).map((rule) => ({ ...rule })));
  }, [payload?.generatedAt]);

  function update(index: number, patch: Partial<ShopFeeRule>) {
    setRules((current) => current.map((rule, position) => (position === index ? { ...rule, ...patch } : rule)));
  }

  function addRule() {
    const base = rules.find((rule) => rule.scope === "default");
    const rule = emptyRule(newScope, base);
    if (newScope === "shop") {
      if (!newTarget) return;
      rule.shopKey = newTarget;
      rule.label = shopLabel.get(newTarget) || newTarget;
    } else {
      rule.countryKey = newCountry.trim().toUpperCase();
      if (newScope === "platform") rule.platform = newPlatform;
    }
    if (rules.some((item) => ruleKey(item) === ruleKey(rule))) {
      setMessage("这个范围已经有费率规则了。");
      return;
    }
    setRules([...rules, rule]);
    setMessage("");
  }

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await updateShopFeeRules(rules);
      setMessage("费率已保存，日报已按新费率重算。");
      await onSaved();
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  const percent = (value: number) => Number((value * 100).toFixed(4));
  const fromPercent = (value: string) => (value === "" ? 0 : Number(value) / 100);

  return (
    <div className="shop-daily-panel">
      <p className="shop-daily-hint">
        优先级：店铺 &gt; 平台+国家 &gt; 国家 &gt; 全局默认。<b>标准公式</b>：真实成交 ×（1 − 佣金率）− 真实单量 × 每单费用 − 推广费 − 测评成本 − 产品成本 − 操作费。
        <b>叠乘公式</b>：((真实成交 × 净收比例 − 推广费) × 系数1) × 系数2 − 测评成本 − 真实单量 × 每单费用 − 产品成本 − 真实成交 × 额外扣点 − 操作费。
        固定汇率为 0 时使用「经营汇率」每日自动汇率。
      </p>
      <div className="shop-daily-table-wrap">
        <table className="shop-daily-table compact rules">
          <thead><tr><th className="sticky">范围</th><th>公式</th><th>佣金率 %</th><th>每单费用</th><th>推广税率 %</th><th>测评单位成本 ¥</th><th>固定汇率（1¥=本币）</th><th>叠乘：净收/系数1/系数2/额外扣点 %</th><th>产品成本用中台</th><th>操作费用中台打包费</th><th /></tr></thead>
          <tbody>
            {rules.map((rule, index) => (
              <tr key={ruleKey(rule)}>
                <td className="sticky"><strong>{rule.scope === "shop" ? shopLabel.get(rule.shopKey || "") || rule.label : rule.label}</strong><small>{{ default: "全局默认", country: "国家", platform: "平台+国家", shop: "店铺" }[rule.scope]}{rule.updatedBy ? ` · ${rule.updatedBy}` : ""}</small></td>
                <td><select disabled={!canEdit} value={rule.mode} onChange={(event) => update(index, { mode: event.target.value as ShopFeeRule["mode"] })}><option value="standard">标准</option><option value="stacked">叠乘</option></select></td>
                <td><input disabled={!canEdit || rule.mode === "stacked"} type="number" step="0.1" value={percent(rule.commissionRate)} onChange={(event) => update(index, { commissionRate: fromPercent(event.target.value) })} /></td>
                <td className="pair"><input disabled={!canEdit} type="number" step="0.01" value={rule.perOrderFee} onChange={(event) => update(index, { perOrderFee: Number(event.target.value) || 0 })} /><select disabled={!canEdit} value={rule.perOrderFeeCurrency} onChange={(event) => update(index, { perOrderFeeCurrency: event.target.value as ShopFeeRule["perOrderFeeCurrency"] })}><option value="LOCAL">本币</option><option value="CNY">人民币</option></select></td>
                <td><input disabled={!canEdit} type="number" step="0.1" value={percent(rule.adTaxRate)} onChange={(event) => update(index, { adTaxRate: fromPercent(event.target.value) })} /></td>
                <td><input disabled={!canEdit} type="number" step="0.1" value={rule.reviewUnitCostCny} onChange={(event) => update(index, { reviewUnitCostCny: Number(event.target.value) || 0 })} /></td>
                <td><input disabled={!canEdit} type="number" step="1" value={rule.fixedLocalPerCny} onChange={(event) => update(index, { fixedLocalPerCny: Number(event.target.value) || 0 })} /></td>
                <td className="quad">{(["stackedNetRate", "stackedFactor1", "stackedFactor2", "stackedExtraRate"] as const).map((key) => <input key={key} disabled={!canEdit || rule.mode !== "stacked"} type="number" step="0.1" value={percent(rule[key])} onChange={(event) => update(index, { [key]: fromPercent(event.target.value) } as Partial<ShopFeeRule>)} />)}</td>
                <td><input disabled={!canEdit} type="checkbox" checked={rule.useSystemProductCost} onChange={(event) => update(index, { useSystemProductCost: event.target.checked })} /></td>
                <td><input disabled={!canEdit} type="checkbox" checked={rule.useSystemOperationFee} onChange={(event) => update(index, { useSystemOperationFee: event.target.checked })} /></td>
                <td>{canEdit && rule.scope !== "default" ? <button className="shop-daily-icon" type="button" title="删除" onClick={() => setRules(rules.filter((_, position) => position !== index))}><Trash2 size={14} /></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? (
        <div className="shop-daily-rule-add">
          <select value={newScope} onChange={(event) => setNewScope(event.target.value as ShopFeeRule["scope"])}><option value="shop">按店铺</option><option value="platform">按平台+国家</option><option value="country">按国家</option></select>
          {newScope === "shop" ? (
            <select value={newTarget} onChange={(event) => setNewTarget(event.target.value)}><option value="">选择店铺</option>{shops.map((shop) => <option key={shop.value} value={shop.value}>{shopLabel.get(shop.value)}</option>)}</select>
          ) : (
            <>
              <select value={newCountry} onChange={(event) => setNewCountry(event.target.value)}>{["ID", "MY", "VN", "PH", "TH", "SG"].map((code) => <option key={code} value={code}>{code}</option>)}</select>
              {newScope === "platform" ? <select value={newPlatform} onChange={(event) => setNewPlatform(event.target.value)}><option value="shopee">Shopee</option><option value="tiktok">TikTok</option></select> : null}
            </>
          )}
          <button className="ghost-button" type="button" onClick={addRule}><Plus size={15} />新增规则</button>
          <button className="sync-button" type="button" disabled={busy} onClick={() => void save()}><Save size={15} />保存费率</button>
          {message ? <span className="shop-daily-message">{message}</span> : null}
        </div>
      ) : <div className="notice">当前账号可以查看费率，修改需要「维护经营分析规则」和「经营成本」权限。</div>}
    </div>
  );
}
