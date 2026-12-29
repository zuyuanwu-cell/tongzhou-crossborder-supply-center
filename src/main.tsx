import ShopManagement from "./ShopManagement";
import { WelcomeCaptain } from "./captain/WelcomeCaptain";
import { FeedbackActions } from "./FeedbackActions";
import { OzonQuality } from "./OzonQuality";
import { ReportRows, afterSummary } from "./ReportRows";
import { clearReportViews, watchReportSession } from "./api";
import { AgentConnect } from "./AgentConnect";
import { Home } from "lucide-react";
import { Launchpad, MenuFinder, destinations, remember, landing, useRouteTab } from "./Launchpad";
import { RiskTab, RiskCenter } from "./RiskCenter";
import { RoleVersions } from "./RoleVersions";
import { ProjectPermissions, LeaderRequests } from "./ProjectPermissions";
import { AccessInspector, RoleImpact } from "./AccessReview";
import { reviewRole, type RoleReview } from "./api";
import { DirectoryPanel } from "./DirectoryPanel";
import { UserProfile } from "./UserProfile";
import { PartnersPanel, PartnerTeam } from "./PartnersPanel";
import { OrganizationPanel } from "./OrganizationPanel";
import { Network } from "lucide-react";
import { SystemPerformance } from "./SystemPerformance";
import { useAccountDraft } from "./account-draft";
import { RuWarehouseMonthly } from "./RuWarehouseMonthly";
import { DecisionBoard } from "./DecisionBoard";
import { InventoryReview, ReviewDelta } from "./QualityReview";
import { CostPreview, ProfitReview, RiskStrip, useDashboardRisk } from "./ProfitReview";
import { StockupChecksPanel } from "./stockup/StockupChecksPanel";
import { MovementReview } from "./MovementReview";
import { useMovementPage } from "./useMovementPage";
import type { RiskExportItem } from "../shared/movement-page.js";
import React from "react";
import { LoginAuditPanel } from "./LoginAuditPanel";
import { AccessAuditPanel, BlocklistPanel, reportActivity, usePageAudit, type Trace } from "./AccessAuditPanel";
import { CatalogShareDialog, SharedCatalogPage } from "./CatalogShare";
import { ReportWatermark } from "./ReportWatermark";
import { UserShopAccessEditor } from "./UserShopAccessEditor";
import { createRoot } from "react-dom/client";
import { DataContextBar, OverflowMenu, ResourceBoundary } from "../collaboration/shared/OperationalUi";
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Bot,
  Boxes,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Check,
  Calculator,
  ClipboardList,
  Clock3,
  Coins,
  Container as ContainerIcon,
  Copy,
  DatabaseZap,
  Download,
  ExternalLink,
  Factory,
  FileText,
  FlaskConical,
  Grid2X2,
  Globe2,
  GitBranch,
  Handshake,
  Image,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  List,
  LoaderCircle,
  Lock,
  LogOut,
  Menu,
  Minus,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Video,
  Server,
  Truck,
  Upload,
  Warehouse as WarehouseIcon,
  X,
} from "lucide-react";
import {
  AiConfigPayload,
  AiChatAttachment,
  AiChatMessage,
  ActionLogPayload,
  AgentApiKey,
  AssetPayload,
  AssetRecord,
  AuthUser,
  UiLocale,
  CatalogProduct,
  DistributorApplicationPayload,
  InventorySnapshotPayload,
  InventoryValuePayload,
  InventoryValuePeriod,
  MovementComparisonPayload,
  MovementComparisonPeriod,
  MovementHistoryPayload,
  MovementWarehouseDiagnostic,
  MovementPayload,
  MiaoshouOrderAliasJob,
  MiaoshouOrderAliasJobDetail,
  MiaoshouPayload,
  MiaoshouScope,
  OrderAnalysisPayload,
  OrderSyncJob,
  PerformanceAnalyticsPayload,
  PerformanceContributionRow,
  PerformancePackagingFeeRule,
  PerformanceSupplementalProductCost,
  ProductBase,
  ProductPayload,
  QuickNavPayload,
  QualificationPayload,
  QualificationRecord,
  StockupPayload,
  StockupCostPreview,
  StockupWorkflowPayload,
  UserManagementPayload,
  UserRoleDefinition,
  WecomNotificationPayload,
  WecomProjectTeam,
  WecomRobot,
  WecomSchedule,
  WecomSceneConfig,
  WarehousePayload,
  WarehouseInfoPayload,
  WarehouseInfoRecord,
  DashboardSummaryPayload,
  acceptStockupRecommendation,
  abandonStockupRecommendation,
  restoreStockupRecommendation,
  createStockupCollaborationRequest,
  createStockupCustomProcessingHandoff,
  createStockupPlan,
  createShipmentFee,
  createStockupCostBatches,
  createWorkflowDemand,
  createWorkflowExecution,
  createWorkflowShipment,
  confirmWorkflowWmsPush,
  cancelWorkflowExecution,
  completeWorkflowProductCoding,
  rollbackWorkflowExecutionLine,
  updateWorkflowExecutionLine,
  voidWorkflowShipment,
  createWarehouseConnection,
  createMiaoshouOrderAliasJob,
  createQuickNavCategory,
  createQuickNavLink,
  accessMcpKeySecret,
  createAgentApiKey,
  createRole,
  createUser,
  deleteWecomRobot,
  deleteWecomSchedule,
  deleteQuickNavCategory,
  deleteQuickNavLink,
  captureInventorySnapshot,
  captureMovementHistory as captureMovementHistoryRequest,
  deleteUser,
  deleteRole,
  deleteWarehouseConnection,
  exportWarehouseConnections,
  fetchAssets,
  fetchActionLog,
  fetchAgentApiKeys,
  fetchCurrentUser,
  fetchDashboardSummary,
  fetchDistributorApplications,
  fetchDomesticWarehouses,
  fetchInventorySnapshots,
  fetchInventoryValue,
  fetchMovementComparison,
  fetchMovementHistory,
  fetchLatestOrderSyncJob,
  fetchMiaoshou,
  fetchMiaoshouOrderAliasJob,
  fetchMiaoshouOrderAliasJobs,
  fetchOrderAnalysis,
  fetchPerformanceAnalytics,
  fetchProducts,
  fetchMiaoshouWaybill,
  fetchQuickNav,
  fetchQualifications,
  fetchSetupStatus,
  fetchStockup,
  fetchStockupWorkflow,
  fetchUsers,
  fetchWarehouses,
  fetchWecomNotifications,
  fetchWarehouseInfo,
  getStoredUser,
  hasInternalToken,
  importWarehouseConnections,
  initializeAdmin,
  downloadInventorySnapshotCsv,
  downloadMovementHistoryCsv,
  downloadMiaoshouOrderAliasJob,
  loginInternal,
  lockStockupCostVersion,
  logoutInternal,
  previewStockupCost,
  qualificationFileDownloadUrl,
  revokeAgentApiKey,
  syncAssets,
  syncOutsourcingOrders,
  syncOrders,
  syncMiaoshouPerformance,
  syncPerformanceExchangeRates,
  startOrderSyncJob,
  submitDistributorApplication,
  syncProducts,
  syncQualifications,
  syncStockupOrders,
  syncWarehouses,
  syncWarehouseInfo,
  testWarehouseConnection,
  testMiaoshouConnection,
  testWecomNotification,
  testWecomStockupWarning,
  testWecomProjectTeam,
  updateDistributorApplicationStatus,
  updateOrderShopAlias,
  updatePerformanceExchangeRates,
  updatePerformancePackagingFeeRules,
  getPerformanceRefreshStatus,
  previewSupplementalCosts,
  importPerformanceSupplementalProductCosts,
  importInventoryValueCosts,
  updatePerformanceRevenueSource,
  updateStockupPlanStatus,
  updateUserPermissions,
  updateReportWatermark,
  updateUserDisplayName,
  updateUserRole,
  updateUsersRole,
  updateRole,
  updateUserNotificationProfile,
  updateUserStatus,
  updateCurrentUserPreferences,
  updateWarehouseConnection,
  updateMiaoshouConfig,
  updateMiaoshouShop,
  batchUpdateMiaoshouShops,
  syncMiaoshouShops,
  runMiaoshouAutomation,
  retryMiaoshouTask,
  updateWecomScenes,
  updateWecomProjectTeams,
  upsertWecomRobot,
  upsertWecomSchedule,
  fetchAiConfig,
  fetchAiVideoStatus,
  runAiImage,
  runAiText,
  runAiVideo,
  sendWecomOperatingSummary,
  resolveApiUrl,
  streamAiText,
  updateAiConfig,
  uploadAiImage,
} from "./api";
import { ShopDailyReport } from "./shop-daily/ShopDailyReport";
const TikTokProducts = React.lazy(() => import("./shop-daily/TikTokProducts"));
const ShopWallet = React.lazy(() => import("./shop-daily/ShopWallet"));
import { CollectorCenter } from "./collector/CollectorCenter";
import { WmsProductPriceSyncDialog } from "./WmsProductPriceSyncDialog";
import { WmsProductAttributeSyncDialog } from "./WmsProductAttributeSyncDialog";
import { DistributorApplicationsAdmin } from "./DistributorApplicationsAdmin";
import { MiaoshouReconciliationDetails } from "./miaoshou/ReconciliationDetails";
import { RoleHome } from "./RoleHome";
import { I18nProvider, LegacyUiTranslator, localeOptions, normalizeUiLocale, translate, useI18n } from "./i18n";
import { getQualificationExpiryInfo, qualificationExpiryRank, type QualificationExpiryStatus } from "./qualification-expiry";
import { handoffToHermes } from "./hermes/handoff";
import "./styles.css";
import "./theme-refresh.css";
import "./movement-review.css";
import { OutboundTrend } from "./OutboundTrend";
import "./workspace-polish.css";
import "./report-layout.css";
import "./analysis-layout.css";
import "./stockup/supply-layout.css";
import "./catalog-tools.css";
import "../collaboration/shared/ui-tokens.css";
import "../collaboration/shared/operational-ui.css";
import "./feedback.css";
import loginBackgroundVideoUrl from "./assets/login-bg.mp4";
import loginBackgroundPosterUrl from "./assets/login-poster.jpg";

const OzonOrderCenter = React.lazy(() => import("./OzonOrderCenter").then(module => ({ default: module.OzonOrderCenter })));
const DomesticInventoryCenter = React.lazy(() => import("./domestic-inventory/DomesticInventoryCenter").then(module => ({ default: module.DomesticInventoryCenter })));
const BusinessChainCenter = React.lazy(() => import("./business-chain/BusinessChainCenter").then(module => ({ default: module.BusinessChainCenter })));
const WarehouseCollaborationTasks = React.lazy(() => import("./WarehouseCollaborationTasks").then(module => ({ default: module.WarehouseCollaborationTasks })));
const CollaborationIdentityAdmin = React.lazy(() => import("./CollaborationIdentityAdmin").then(module => ({ default: module.CollaborationIdentityAdmin })));
const ShopCenter = React.lazy(() => import("./ShopCenter").then(module => ({ default: module.ShopCenter })));
const PartnerCollaborationWorkspace = React.lazy(() => import("./PartnerCollaborationWorkspace").then(module => ({ default: module.PartnerCollaborationWorkspace })));
const ReviewCenter = React.lazy(() => import("./ReviewCenter"));
const QualificationCoveragePage = React.lazy(() => import("./QualificationCoveragePage"));
const StockupCollaborationCenter = React.lazy(() => import("./stockup/StockupCollaborationCenter").then(module => ({ default: module.StockupCollaborationCenter })));
const MiaoshouListingWorkspace = React.lazy(() => import("./MiaoshouListingWorkspace").then(module => ({ default: module.MiaoshouListingWorkspace })));
const TongzhouCanvasAiPanel = React.lazy(() => import("./TongzhouCanvasAiPanel").then(module => ({ default: module.TongzhouCanvasAiPanel })));
const ProductLaunchCenter = React.lazy(() => import("./ProductLaunchCenter").then(module => ({ default: module.ProductLaunchCenter })));
const SystemBackupPage = React.lazy(() => import("./SystemBackupPage").then(module => ({ default: module.SystemBackupPage })));

class ModuleBoundary extends React.Component<{ label: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <section className="notice warning" role="alert">
      <span>「{this.props.label}」暂时无法打开。请检查网络后重新加载，或切换到其他页面。</span>
      <button type="button" className="ghost-button" onClick={() => window.location.reload()}>重新加载页面</button>
    </section>;
    return <React.Suspense fallback={<div className="notice" role="status">
      <LoaderCircle size={18} className="spinning" />正在加载{this.props.label}…
    </div>}>{this.props.children}</React.Suspense>;
  }
}

const ContainerLoadingPage = React.lazy(() => import("./container-loading/ContainerLoadingPage"));
const HermesAgentWorkspace = React.lazy(() => import("./hermes/HermesAgentWorkspace").then((module) => ({ default: module.HermesAgentWorkspace })));
const SlowMovingRiskPage = React.lazy(() => import("./SlowMovingRiskPage"));
const InventoryValuePage = React.lazy(() => import("./InventoryValuePage").then((module) => ({ default: module.InventoryValuePage })));
const OverseasInventoryReconciliationPage = React.lazy(() => import("./OverseasInventoryReconciliationPage").then((module) => ({ default: module.OverseasInventoryReconciliationPage })));
const WarehouseCollaborationCenter = React.lazy(() => import("./WarehouseCollaborationCenter").then((module) => ({ default: module.WarehouseCollaborationCenter })));

type AlertType = "补货" | "断货" | "健康" | "滞销";
type MovementSortKey = "sku" | "country" | "availableQty" | "sales3" | "sales7" | "sales15" | "sales30" | "sales60" | "sales90" | "avgDaily7" | "daysCover" | "status";
type SortDirection = "asc" | "desc";
type HeatmapPeriod = "day" | "week" | "month";
type MovementFilterPreset = {
  id: string;
  name: string;
  country: string;
  warehouse: string;
  status: string;
  keyword: string;
  createdAt: string;
};
type StockupDraftSeed = {
  sku: string;
  productName: string;
  country: string;
  warehouseName: string;
  requestedQty: number;
  unit: string;
  reason: string;
  snapshotAt: string;
};
type BundleSkuItem = {
  product: CatalogProduct;
  quantity: number;
};
const ALL_RECORDS = "__all__";
const AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const STOCKUP_DEMAND_DRAFT_KEY = "tongzhou:stockup-demand-draft:v2";

type Warehouse = {
  name: string;
  country: string;
  provider: string;
  baseUrl: string;
  status: "正常" | "延迟" | "异常";
  lastSyncedAt: string;
};

type DailyOrder = {
  date: string;
  country: string;
  orders: number;
  amount: number;
  exceptions: number;
};

const fallbackCatalog: CatalogProduct[] = [
  {
    id: "fallback-1",
    skuNo: "00001",
    sku: "TZ-RU-CP-1024",
    name: "黑麦能量饼干组合",
    nameEn: "Rye Energy Cookie Set",
    country: "俄罗斯",
    channel: "分销",
    category: "食品",
    unit: "箱",
    brand: "同舟",
    distributionPrice: 11.8,
    distributionCurrency: "USD",
    stockQty: 1840,
    status: "在售",
    alert: "补货",
    visualTone: "food",
  },
  {
    id: "fallback-2",
    skuNo: "00002",
    sku: "TZ-VN-HC-8801",
    name: "便携护颈热敷仪",
    nameEn: "Portable Neck Warmer",
    country: "越南",
    channel: "直营",
    category: "个护",
    unit: "台",
    brand: "同舟",
    distributionPrice: 29.8,
    distributionCurrency: "USD",
    stockQty: 426,
    status: "预警",
    alert: "断货",
    visualTone: "care",
  },
  {
    id: "fallback-3",
    skuNo: "00003",
    sku: "TZ-MY-KT-7302",
    name: "厨房密封收纳套装",
    nameEn: "Kitchen Storage Set",
    country: "马来西亚",
    channel: "分销",
    category: "家居",
    unit: "套",
    brand: "同舟",
    distributionPrice: 8.9,
    distributionCurrency: "USD",
    stockQty: 3860,
    status: "在售",
    alert: "滞销",
    visualTone: "home",
  },
  {
    id: "fallback-4",
    skuNo: "00004",
    sku: "TZ-ID-BB-4126",
    name: "婴童柔纸巾箱装",
    nameEn: "Baby Soft Tissue Box",
    country: "印尼",
    channel: "直营",
    category: "母婴",
    unit: "箱",
    brand: "同舟",
    distributionPrice: 15.4,
    distributionCurrency: "USD",
    stockQty: 2260,
    status: "在售",
    alert: "健康",
    visualTone: "baby",
  },
];

const warehouses: Warehouse[] = [
  { name: "莫斯科一仓", country: "俄罗斯", provider: "YunWMS RU", baseUrl: "fsdd.yunwms.com", status: "正常", lastSyncedAt: "10:42" },
  { name: "越南斗仓 A", country: "越南", provider: "SEA WMS", baseUrl: "vn-api.partner-wms.local", status: "延迟", lastSyncedAt: "09:18" },
  { name: "马来神牛一仓", country: "马来西亚", provider: "SEA WMS", baseUrl: "my-api.partner-wms.local", status: "正常", lastSyncedAt: "10:39" },
  { name: "印尼神牛雅加达仓", country: "印尼", provider: "SEA WMS", baseUrl: "id-api.partner-wms.local", status: "正常", lastSyncedAt: "10:41" },
];

const dailyOrders: DailyOrder[] = [
  { date: "06-05", country: "俄罗斯", orders: 218, amount: 6320, exceptions: 3 },
  { date: "06-06", country: "越南", orders: 166, amount: 5140, exceptions: 7 },
  { date: "06-07", country: "马来西亚", orders: 142, amount: 3920, exceptions: 2 },
  { date: "06-08", country: "印尼", orders: 246, amount: 7480, exceptions: 4 },
  { date: "06-09", country: "俄罗斯", orders: 238, amount: 6810, exceptions: 2 },
  { date: "06-10", country: "越南", orders: 191, amount: 5680, exceptions: 5 },
  { date: "06-11", country: "印尼", orders: 264, amount: 8010, exceptions: 3 },
];

// Presentation only. Always filter by authorization before grouping.
const secondaryRoutes = new Set([
  "#qualification-coverage", "#inventory-snapshots", "#inventory", "#warehouse-info",
  "#container-loading", "#business-chain", "#partner-collaboration",
  "#ozon-orders", "#miaoshou", "#review-center", "#verification-codes",
  "#api-access", "#wecom-notifications", "#action-log", "#system-backup",
]);

const navSections = [
  { id: "workbench", label: "工作台" },
  { id: "catalog", label: "商品与资料" },
  { id: "inventory", label: "库存与仓库" },
  { id: "stockup", label: "备货与生产" },
  { id: "analysis", label: "店铺与经营" },
  { id: "finance", label: "成本与货值" },
  { id: "tools", label: "工具与接入" },
  { id: "settings", label: "组织与系统" },
];

const navItems = [
  { label: "我的工作台", icon: Home, hash: "#home", section: "workbench", permission: "personal_home" },
  { label: "项目负责人工作台", icon: LayoutDashboard, hash: "#project-home", section: "workbench", permission: "" },
  { label: "直营运营工作台", icon: LayoutDashboard, hash: "#operations-home", section: "workbench", permission: "" },
  { label: "海外仓工作台", icon: WarehouseIcon, hash: "#warehouse-home", section: "workbench", permission: "" },
  { label: "经营总览", icon: LayoutDashboard, hash: "#dashboard", section: "workbench", permission: "dashboard" },
  { label: "产品库", icon: ShoppingBag, hash: "#products", section: "catalog", permission: "product_view" },
  { label: "开品需求", icon: Lightbulb, hash: "#product-launch", section: "catalog", childOf: "产品库", permission: "product_launch_view" },
  { label: "素材库", icon: Boxes, hash: "#assets", section: "catalog", childOf: "产品库", permission: "assets" },
  { label: "资质库", icon: FileText, hash: "#qualifications", section: "catalog", childOf: "产品库", permission: "qualifications" },
  { label: "资质覆盖", icon: ShieldCheck, hash: "#qualification-coverage", section: "catalog", childOf: "产品库", permission: "qualifications", requiredPermissions: ["qualifications", "inventory"] },
  { label: "动销监控", icon: BarChart3, hash: "#movement", section: "inventory", permission: "movement" },
  { label: "滞销预警", icon: AlertTriangle, hash: "#slow-moving-risk", section: "inventory", permission: "inventory_value" },
  { label: "动销分析", icon: CalendarDays, hash: "#movement-analysis", section: "inventory", permission: "movement_analysis" },
  { label: "国内仓进销存", icon: WarehouseIcon, hash: "#domestic-inventory", section: "inventory", permission: "domestic_inventory_view" },
  { label: "海外仓协同", icon: ShieldCheck, hash: "#after-sales", section: "inventory", permission: "after_sales_report", alternativePermission: "after_sales_warehouse", additionalPermissions: ["warehouse_ticket_report", "warehouse_ticket_warehouse", "warehouse_return_query", "warehouse_liability_settlement"] },
  { label: "海外仓库存对账", icon: Activity, hash: "#inventory-reconciliation", section: "inventory", permission: "inventory_reconciliation" },
  { label: "库存快照", icon: Boxes, hash: "#inventory-snapshots", section: "inventory", permission: "inventory_snapshots" },
  { label: "仓库信息", icon: Truck, hash: "#warehouse-info", section: "inventory", permission: "warehouse_info" },
  { label: "库存同步", icon: DatabaseZap, hash: "#inventory", section: "inventory", permission: "inventory_sync" },
  { label: "备货中心", icon: PackageCheck, hash: "#stockup", section: "stockup", permission: "stockup_request_view_own", additionalPermissions: ["stockup_request_view_all", "stockup_workflow_view", "stockup_execution_view"] },
  { label: "备货建议", icon: ClipboardList, hash: "#stockup-recommendations", section: "stockup", childOf: "备货中心", permission: "stockup_recommendations_view" },
  { label: "供应链执行", icon: PackageCheck, hash: "#stockup-execution", section: "stockup", childOf: "备货中心", permission: "stockup_request_accept", additionalPermissions: ["stockup_execution_update", "stockup_execution_view"] },
  { label: "生产中心", icon: Factory, hash: "#production", section: "stockup", childOf: "备货中心", permission: "production_view" },
  { label: "智能装柜", icon: ContainerIcon, hash: "#container-loading", section: "stockup", childOf: "备货中心", permission: "container_loading_view", additionalPermissions: ["container_loading_manage", "container_loading_confirm"] },
  { label: "物流与到仓", icon: Truck, hash: "#stockup-logistics", section: "stockup", childOf: "备货中心", permission: "stockup_shipment_update", additionalPermissions: ["stockup_receipt_confirm", "stockup_execution_manage"] },
  { label: "伙伴协同", icon: Handshake, hash: "#partner-collaboration", section: "stockup", permission: "collaboration_task_view", alternativePermission: "collaboration_task_publish" },
  { label: "业务链路", icon: GitBranch, hash: "#business-chain", section: "stockup", childOf: "备货中心", permission: "business_chain_view", adminOnly: true },
  { label: "经营贡献", icon: BarChart3, hash: "#performance", section: "analysis", permission: "performance_analysis" },
  { label: "订单分析", icon: FileText, hash: "#order-analysis", section: "analysis", permission: "order_analysis" },
  { label: "店铺关联治理", icon: Store, hash: "#shop-center", section: "analysis", permission: "performance_analysis" },
  { label: "店铺管理", icon: Store, hash: "#shop-management", section: "analysis", permission: "performance_analysis" },
  { label: "店铺日报", icon: Store, hash: "#shop-daily", section: "analysis", permission: "shop_daily_view" },
  { label: "TikTok 商品日报", icon: Store, hash: "#tiktok-daily", section: "analysis", permission: "shop_daily_view" },
  { label: "店铺余额", icon: Coins, hash: "#shop-wallet", section: "analysis", permission: "shop_wallet_view" },
  { label: "俄罗斯仓月结", icon: FileText, hash: "#ru-warehouse-monthly", section: "analysis", permission: "ru_monthly" },
  { label: "Ozon 订单", icon: ShoppingBag, hash: "#ozon-orders", section: "analysis", permission: "ozon_orders", additionalPermissions: ["ozon_order_push", "ozon_config"] },
  { label: "妙手 ERP", icon: Store, hash: "#miaoshou", section: "analysis", permission: "miaoshou_alias", additionalPermissions: ["miaoshou_automation", "miaoshou_config"] },
  { label: "复盘中心", icon: Activity, hash: "#review-center", section: "analysis", permission: "action_log", adminOnly: true },
  { label: "成本结算", icon: Coins, hash: "#stockup-cost", section: "finance", childOf: "备货中心", permission: "stockup_cost_edit", additionalPermissions: ["stockup_cost_review", "stockup_cost_lock", "stockup_workflow_manage"] },
  { label: "月度成本", icon: Calculator, hash: "#stockup-cost-report", section: "finance", childOf: "备货中心", permission: "stockup_cost_report_view", additionalPermissions: ["stockup_workflow_manage"] },
  { label: "仓库货值", icon: Coins, hash: "#inventory-value", section: "finance", permission: "inventory_value" },
  { label: "快捷导航", icon: Globe2, hash: "#quick-nav", section: "tools", permission: "quick_nav" },
  { label: "同舟AI", icon: Bot, hash: "#tongzhou-ai", section: "tools", beta: true, permission: "tongzhou_ai" },
  { label: "智能体工作台", icon: Bot, hash: "#hermes-agent", section: "tools", beta: true, permission: "hermes_agent_use" },
  { label: "采集中心", icon: Server, hash: "#collectors", section: "tools", permission: "performance_analysis" },
  { label: "API 接入", icon: KeyRound, hash: "#api-access", section: "tools", permission: "api_access" },
  { label: "用户管理", icon: Lock, hash: "#users", section: "settings", permission: "users" },
  { label: "协同组织与账号", icon: ShieldCheck, hash: "#collaboration-accounts", section: "settings", permission: "operations" },
  { label: "仓库授权", icon: ShieldCheck, hash: "#warehouses", section: "settings", permission: "warehouses" },
  { label: "企业微信通知", icon: BellRing, hash: "#wecom-notifications", section: "settings", permission: "notifications" },
  { label: "操作日志", icon: List, hash: "#action-log", section: "settings", permission: "action_log" },
  { label: "系统备份", icon: ArchiveRestore, hash: "#system-backup", section: "settings", permission: "system_backup", adminOnly: true },
  { label: "委外加工协同", icon: Factory, hash: "#outsourcing-collaboration", section: "stockup", permission: "operations", hidden: true },
  { label: "物料采购协同", icon: PackageCheck, hash: "#procurement-collaboration", section: "stockup", permission: "operations", hidden: true },
  { label: "料体打样协同", icon: FlaskConical, hash: "#material-sampling-collaboration", section: "stockup", permission: "operations", hidden: true },
  { label: "包材打样协同", icon: Boxes, hash: "#packaging-sampling-collaboration", section: "stockup", permission: "operations", hidden: true },
];

const hermesHandoffRoutes = new Set(["#inventory", "#movement", "#movement-analysis", "#stockup", "#stockup-recommendations", "#stockup-execution", "#production"]);

const navigationDisplayLabels: Record<string, string> = {
  "TikTok 商品日报": "TikTok 商品报表",
  "API 接入": "MCP 与 API",
  经营总览: "经营工作台",
  动销监控: "库存风险",
  动销分析: "动销趋势与对账",
  库存同步: "库存同步",
  备货中心: "备货单",
  海外仓协同: "海外仓工单与售后",
  物流与到仓: "物流与收货",
  成本结算: "备货成本结算",
  快捷导航: "常用网址",
  仓库授权: "仓库连接与授权",
  用户管理: "用户与权限",
};

function navigationDisplayLabel(view: string) {
  return navigationDisplayLabels[view] || view;
}

const viewHashMap = Object.fromEntries(navItems.map((item) => [item.hash, item.label]));
viewHashMap["#orders"] = "经营总览";

function dailyRoute() {
  const params = new URLSearchParams(window.location.hash.split("?", 2)[1] || "");
  const day = params.get("day") || "";
  const shopKey = params.get("shopKey") || "";
  const query = new URLSearchParams();
  const validDay = /^20\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day &&
    day < new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
  if (validDay) query.set("day", day);
  if (/^(ID|MY|VN)\|tiktok\|.+/.test(shopKey)) query.set("shopKey", shopKey);
  return {
    products: { day: query.get("day") || "", shopKey: query.get("shopKey") || "" },
    filters: params.get("platform") === "tiktok" ? {
      platform: "tiktok", shopKey: query.get("shopKey") || "",
      ...(validDay ? { dateFrom: day, dateTo: day } : {}),
    } : {},
  };
}

function getInitialView() {
  const routeHash = window.location.hash.split("?", 1)[0];
  if (routeHash === "#performance" && new URLSearchParams(window.location.hash.split("?", 2)[1] || "").get("tab") === "shops") return "店铺管理";
  if (routeHash === "#after-sales" && new URLSearchParams(window.location.hash.split("?", 2)[1] || "").get("module") === "collaboration_tasks") return "伙伴协同";
  return viewHashMap[routeHash] ?? "我的工作台";
}

function hashForView(view: string) {
  return navItems.find((item) => item.label === view)?.hash ?? "#dashboard";
}

function authorizedNavItems(user: AuthUser, includeHidden = false) {
  const allowedItems = navItems.filter((item) => {
    if (item.hash === "#project-home") return !!user.leaderGroups?.length && ["direct", "admin"].includes(user.role);
    if (item.hash === "#operations-home") return user.role === "direct";
    if (item.hash === "#warehouse-home") return user.role === "warehouse";
    if (item.hash === "#home") return user.role !== "guest";
    if (!includeHidden && "hidden" in item && item.hidden) return false;
    if ("adminOnly" in item && item.adminOnly && user.role !== "admin") return false;
    if (item.label === "店铺日报" || item.label === "TikTok 商品日报") return canViewShopDaily(user);
    const requiredPermissions = "requiredPermissions" in item && Array.isArray(item.requiredPermissions) ? item.requiredPermissions : [];
    if (!requiredPermissions.every((permission) => hasUserPermission(user, permission))) return false;
    const permissions = [
      item.permission,
      ...("alternativePermission" in item && item.alternativePermission ? [item.alternativePermission as string] : []),
      ...("additionalPermissions" in item && Array.isArray(item.additionalPermissions) ? item.additionalPermissions : []),
    ];
    return permissions.some((permission) => (
      permission.startsWith("miaoshou_")
        ? hasMiaoshouCapability(user, permission as MiaoshouCapability)
        : hasUserPermission(user, permission)
    ));
  });
  return allowedItems;
}

function visibleNavItems(user: AuthUser) {
  return authorizedNavItems(user, false);
}

const zhNumber = new Intl.NumberFormat("zh-CN");
const zhDecimal = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const zhAmount = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const zhCny = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });
const zhOriginal = [0, 2].map(maximumFractionDigits => new Intl.NumberFormat("zh-CN", { maximumFractionDigits }));

function formatNumber(value: number) {
  return zhNumber.format(value);
}

function formatDecimal(value: number) {
  return zhDecimal.format(value);
}

function formatMoney(value?: number) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "0.00";
}

function formatCurrencyAmount(value: number, currency: string) {
  return `${currency || "未标币种"} ${zhAmount.format(Number(value || 0))}`;
}

function formatDate(value?: string) {
  if (!value) return "未配置";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("zh-CN");
}

function formatDateTime(value?: string) {
  if (!value) return "未配置";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function daysSince(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
}

function syncAgeText(value?: string) {
  const days = daysSince(value);
  if (days === null) return "未同步";
  if (days === 0) return "今日已更新";
  return `${days} 天前`;
}

function nextAutoSyncText(lastAutoSyncAt?: string, intervalMs?: number) {
  if (!intervalMs || intervalMs <= 0) return "未配置";
  if (!lastAutoSyncAt) return "等待首次自动同步";
  const last = new Date(lastAutoSyncAt);
  if (Number.isNaN(last.getTime())) return "等待首次自动同步";
  const next = new Date(last.getTime() + intervalMs);
  if (next.getTime() <= Date.now()) return "到点后自动触发";
  return formatDateTime(next.toISOString());
}

const MOVEMENT_FILTER_PRESETS_KEY = "tongzhou:movement-filter-presets";

function readMovementFilterPresets(): MovementFilterPreset[] {
  try {
    const raw = window.localStorage.getItem(MOVEMENT_FILTER_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        id: String(item.id || ""),
        name: String(item.name || ""),
        country: String(item.country || "全部"),
        warehouse: String(item.warehouse || "全部"),
        status: String(item.status || "全部"),
        keyword: String(item.keyword || ""),
        createdAt: String(item.createdAt || ""),
      }))
      .filter((item) => item.id && item.name)
      .slice(0, 12);
  } catch {
    return [];
  }
}

function saveMovementFilterPresets(presets: MovementFilterPreset[]) {
  window.localStorage.setItem(MOVEMENT_FILTER_PRESETS_KEY, JSON.stringify(presets.slice(0, 12)));
}

function parseTimeToMinutes(value?: string) {
  const match = String(value || "").match(/(\d{1,2})[:：](\d{1,2})|(\d{1,2})\s*(?:点|时|h)/i);
  if (!match) return null;
  const hour = Number(match[1] ?? match[3]);
  const minute = Number(match[2] ?? 0);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23 || !Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function timezoneOffsetMinutes(value?: string) {
  const text = String(value || "");
  const match = text.match(/UTC\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?|GMT\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?/i);
  if (!match) return null;
  const sign = (match[1] || match[4]) === "-" ? -1 : 1;
  const hour = Number(match[2] || match[5] || 0);
  const minute = Number(match[3] || match[6] || 0);
  return sign * (hour * 60 + minute);
}

function minutesInWarehouseTimezone(timezone?: string) {
  const now = new Date();
  const offset = timezoneOffsetMinutes(timezone);
  if (offset !== null) {
    const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    return (utcMinutes + offset + 24 * 60) % (24 * 60);
  }

  try {
    if (timezone && /[A-Za-z]+\/[A-Za-z_]+/.test(timezone)) {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(now);
      const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
      const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
      return hour * 60 + minute;
    }
  } catch {
    // Fall back to local time if the configured timezone is not an IANA name.
  }

  return now.getHours() * 60 + now.getMinutes();
}

function isWarehouseWorking(record?: WarehouseInfoRecord) {
  const start = parseTimeToMinutes(record?.workStartTime);
  const end = parseTimeToMinutes(record?.workEndTime);
  if (start === null || end === null) return true;
  const current = minutesInWarehouseTimezone(record?.timezone);
  if (start <= end) return current >= start && current <= end;
  return current >= start || current <= end;
}

function isConfiguredText(value?: string) {
  return Boolean(value && value.trim() && value.trim() !== "未配置");
}

function isWarehouseAddressValue(record: WarehouseInfoRecord, value: string) {
  return [record.shopShippingAddress, record.shopReturnAddress, record.firstMileReceivingAddress].some((address) => address === value && isConfiguredText(address));
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

function CopyableSku({ sku, className = "" }: { sku: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);

  async function handleCopy(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    await copyText(sku);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <button className={`copyable-sku ${copied ? "copied" : ""} ${className}`} type="button" onClick={handleCopy} title="点击复制 SKU">
      <span>{copied ? "已复制" : sku}</span>
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}

function flagCodeForCountry(country: string) {
  if (/俄罗斯|RU\b/i.test(country)) return "ru";
  if (/越南|VN\b/i.test(country)) return "vn";
  if (/马来|MY\b/i.test(country)) return "my";
  if (/印尼|印度尼西亚|ID\b/i.test(country)) return "id";
  if (/泰国|TH\b/i.test(country)) return "th";
  if (/菲律宾|PH\b/i.test(country)) return "ph";
  if (/新加坡|SG\b/i.test(country)) return "sg";
  if (/中国|CN\b/i.test(country)) return "cn";
  return "global";
}

function uniqueSorted(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function canManage(user: AuthUser) {
  return hasUserPermission(user, "operations");
}

function canViewPartnerAssets(user: AuthUser) {
  return ["qualifications", "assets", "warehouse_info"].some((permission) => hasUserPermission(user, permission));
}

function canViewInventory(user: AuthUser) {
  return hasUserPermission(user, "inventory");
}

function canViewInternalCatalog(user: AuthUser) {
  return hasUserPermission(user, "direct_price");
}

function hasUserPermission(user: AuthUser, permission: string) {
  // The built-in administrator role is defined by the backend as the complete
  // permission set. Older browser sessions can still carry a pre-migration
  // user snapshot whose `permissions` array is incomplete, so do not demote an
  // administrator while /api/me is refreshing. Explicit denies still win.
  if (user.permissionOverrides?.deny?.includes(permission)) return false;
  if (user.role === "admin") return true;
  return Boolean(user.permissions?.includes(permission));
}

function canViewShopDaily(user: AuthUser) {
  if (user.status === "disabled" || !["admin", "direct"].includes(user.role) || user.permissionOverrides?.deny?.includes("shop_daily_view")) return false;
  return hasUserPermission(user, "shop_daily_view") || hasUserPermission(user, "shop_daily_edit")
    || (hasUserPermission(user, "performance_analysis") && hasUserPermission(user, "performance_revenue"));
}

type MiaoshouCapability = "miaoshou_alias" | "miaoshou_listing" | "miaoshou_automation" | "miaoshou_config";

function hasMiaoshouCapability(user: AuthUser, permission: MiaoshouCapability) {
  if (user.permissionOverrides?.deny?.includes(permission)) return false;
  if (hasUserPermission(user, permission)) return true;
  if (!hasUserPermission(user, "miaoshou")) return false;
  return permission === "miaoshou_alias" || hasUserPermission(user, "operations");
}

function includesFuzzy(product: CatalogProduct, keyword: string) {
  const normalizedKeyword = keyword.trim().toLowerCase();
  if (!normalizedKeyword) return true;
  const haystack = [
    product.skuNo,
    product.sku,
    product.barcode,
    product.name,
    product.nameEn,
    product.country,
    product.category,
    product.brand,
    product.unit,
    product.countrySku,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedKeyword);
}

function alertClass(alert: AlertType | string) {
  return {
    补货: "warning",
    补货预警: "warning",
    断货: "danger",
    缺货: "danger",
    健康: "good",
    滞销: "muted",
    慢销: "warning",
    无动销数据: "muted",
  }[alert] || "muted";
}

function priceFor(product: CatalogProduct, channel: "全部" | "直营" | "分销", internal: boolean) {
  if (internal && (channel === "直营" || (channel === "全部" && product.channel === "直营"))) {
    return {
      price: product.directCostPrice ?? product.directPrice ?? 0,
      currency: product.directCostCurrency || product.directCurrency || product.distributionCurrency,
      label: "直营成本价",
    };
  }
  return {
    price: product.distributionCostPrice ?? product.distributionCost ?? product.distributionPrice ?? 0,
    currency: product.distributionCostCurrency || product.distributionCurrency,
    label: "分销成本价",
  };
}

function canShowCostPrice(product: CatalogProduct, channel: "全部" | "直营" | "分销", showDistributionPrice: boolean, showDirectPrice: boolean) {
  const directChannel = channel === "直营" || (channel === "全部" && product.channel === "直营");
  return directChannel ? showDirectPrice : showDistributionPrice;
}

function salesPriceFor(product: CatalogProduct) {
  const fallbackPrice = product.channel === "直营"
    ? product.directPrice ?? product.distributionPrice ?? 0
    : product.distributionPrice ?? product.directPrice ?? 0;
  return {
    price: product.salesPrice ?? fallbackPrice,
    currency: product.salesCurrency || (product.channel === "直营" ? product.directCurrency : product.distributionCurrency) || product.distributionCurrency,
    label: "销售价",
  };
}

function bundleSkuProductCode(product: CatalogProduct) {
  return product.sku || product.skuNo || product.id;
}

function bundleSkuCode(items: BundleSkuItem[]) {
  return items.map((item) => `${bundleSkuProductCode(item.product)}*${Math.max(1, item.quantity)}`).join("+");
}

function bundleTotals(items: BundleSkuItem[], channel: "全部" | "直营" | "分销", internal: boolean) {
  const costCurrency = priceFor(items[0]?.product || fallbackCatalog[0], channel, internal).currency;
  const salesCurrency = salesPriceFor(items[0]?.product || fallbackCatalog[0]).currency;
  return items.reduce(
    (totals, item) => {
      const quantity = Math.max(1, item.quantity);
      totals.cost += priceFor(item.product, channel, internal).price * quantity;
      totals.sales += salesPriceFor(item.product).price * quantity;
      return totals;
    },
    { cost: 0, sales: 0, costCurrency, salesCurrency },
  );
}

function csvCell(value: string | number | undefined | null) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function parseCsvGrid(source: string) {
  const input = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') quoted = false;
      else value += character;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === ",") {
      row.push(value.trim());
      value = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else value += character;
  }
  if (quoted) throw new Error("CSV 存在未闭合的双引号，请检查文件格式。");
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function supplementalCostCsv(rows: PerformanceSupplementalProductCost[]) {
  const header = ["SKU", "国家", "人民币单位成本", "生效日期", "启用", "产品名称", "备注", "更新人", "更新时间"];
  const body = rows.map((row) => [row.sku, row.countryName || row.countryKey, row.unitCostCny, row.effectiveDate, row.enabled ? "是" : "否", row.productName || "", row.note || "", row.updatedBy || "", row.updatedAt || ""]);
  return `\uFEFF${[header, ...body].map((cells) => cells.map(csvCell).join(",")).join("\r\n")}`;
}

function parseSupplementalCostCsv(source: string) {
  if (source.includes("�")) throw new Error("CSV 编码无法识别，请下载系统模板并用 UTF-8 CSV 格式保存。");
  const grid = parseCsvGrid(source);
  if (grid.length < 2) throw new Error("CSV 只有表头，没有可导入的成本数据。");
  const headers = grid[0].map((value) => value.replace(/[\s()（）_\-]/g, "").toLowerCase());
  const indexOf = (...aliases: string[]) => headers.findIndex((header) => aliases.map((alias) => alias.replace(/[\s()（）_\-]/g, "").toLowerCase()).includes(header));
  const indexes = {
    sku: indexOf("SKU", "商品SKU", "产品SKU"),
    country: indexOf("国家", "国家代码", "country", "countrykey"),
    cost: indexOf("人民币单位成本", "单位成本CNY", "成本CNY", "unitcostcny"),
    effectiveDate: indexOf("生效日期", "成本生效日期", "effectivedate"),
    enabled: indexOf("启用", "状态", "enabled"),
    productName: indexOf("产品名称", "商品名称", "productname"),
    note: indexOf("备注", "说明", "note"),
  };
  const missingHeaders = [
    [indexes.sku, "SKU"],
    [indexes.country, "国家"],
    [indexes.cost, "人民币单位成本"],
    [indexes.effectiveDate, "生效日期"],
  ].filter(([index]) => Number(index) < 0).map(([, label]) => label);
  if (missingHeaders.length) throw new Error(`CSV 缺少必填列：${missingHeaders.join("、")}。请使用系统模板。`);
  const errors: string[] = [];
  const identities = new Set<string>();
  const rows: PerformanceSupplementalProductCost[] = [];
  grid.slice(1).forEach((cells, rowIndex) => {
    const rowNumber = rowIndex + 2;
    const sku = String(cells[indexes.sku] || "").trim().toUpperCase();
    const country = String(cells[indexes.country] || "").trim();
    const unitCostCny = Number(String(cells[indexes.cost] || "").replace(/,/g, ""));
    const effectiveDate = String(cells[indexes.effectiveDate] || "").trim();
    const enabledValue = indexes.enabled >= 0 ? String(cells[indexes.enabled] || "").trim().toLowerCase() : "是";
    const enabled = !["否", "0", "false", "停用", "禁用", "disabled"].includes(enabledValue);
    const identity = `${sku}|${country.toLowerCase()}|${effectiveDate}`;
    const rowErrors: string[] = [];
    if (!sku) rowErrors.push("SKU 为空");
    if (!country) rowErrors.push("国家为空");
    if (!Number.isFinite(unitCostCny) || unitCostCny <= 0) rowErrors.push("人民币单位成本必须大于 0");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) rowErrors.push("生效日期应为 YYYY-MM-DD");
    if (identities.has(identity)) rowErrors.push("SKU、国家和生效日期重复");
    identities.add(identity);
    if (rowErrors.length) {
      errors.push(`第 ${rowNumber} 行：${rowErrors.join("；")}`);
      return;
    }
    rows.push({
      sku,
      countryKey: country,
      countryName: country,
      productName: indexes.productName >= 0 ? String(cells[indexes.productName] || "").trim() : "",
      unitCostCny,
      effectiveDate,
      enabled,
      note: indexes.note >= 0 ? String(cells[indexes.note] || "").trim() : "",
    });
  });
  if (errors.length) throw new Error(`${errors.slice(0, 8).join("；")}。共 ${errors.length} 行错误，未导入任何数据。`);
  if (!rows.length) throw new Error("CSV 没有可导入的有效数据行。");
  if (rows.length > 5000) throw new Error("单次最多导入 5000 条产品成本。");
  return rows;
}

function bundleQuoteCsv(
  items: BundleSkuItem[],
  channel: Parameters<typeof bundleTotals>[1],
  internal: boolean,
  visibility: { showDistributionPrice: boolean; showDirectPrice: boolean; showSalesPrice: boolean },
) {
  const header = ["SKU", "产品名称", "国家", "数量", "成本币种", "成本单价", "成本小计", "销售币种", "销售单价", "销售小计"];
  const rows = items.map((item) => {
    const cost = priceFor(item.product, channel, internal);
    const sales = salesPriceFor(item.product);
    const quantity = Math.max(1, item.quantity);
    const showCost = canShowCostPrice(item.product, channel, visibility.showDistributionPrice, visibility.showDirectPrice);
    return [
      bundleSkuProductCode(item.product),
      item.product.name,
      item.product.country,
      quantity,
      showCost ? cost.currency : "",
      showCost ? formatMoney(cost.price) : "",
      showCost ? formatMoney(cost.price * quantity) : "",
      visibility.showSalesPrice ? sales.currency : "",
      visibility.showSalesPrice ? formatMoney(sales.price) : "",
      visibility.showSalesPrice ? formatMoney(sales.price * quantity) : "",
    ];
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function downloadTextFile(fileName: string, text: string, type = "text/plain;charset=utf-8") {
  const blob = new Blob(["\uFEFF", text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

type ConfirmOptions = {
  title: string;
  body: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "danger" | "warning";
  details?: string[];
};

type ConfirmRequest = ConfirmOptions & {
  resolve: (confirmed: boolean) => void;
};

const ConfirmContext = React.createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);
const sidebarCollapsedStorageKey = "tongzhou_sidebar_collapsed";

function useConfirm() {
  return React.useContext(ConfirmContext);
}

function getStoredSidebarCollapsed() {
  try {
    return localStorage.getItem(sidebarCollapsedStorageKey) === "true";
  } catch {
    return false;
  }
}

function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: (confirmed: boolean) => void }) {
  if (!request) return null;
  return (
    <div className="confirm-layer" role="dialog" aria-modal="true" aria-label={request.title}>
      <button className="confirm-backdrop" type="button" aria-label="取消操作" onClick={() => onClose(false)} />
      <section className={`confirm-dialog ${request.tone || "warning"}`}>
        <div className="confirm-icon">
          <AlertTriangle size={22} />
        </div>
        <div className="confirm-content">
          <p className="eyebrow">{request.tone === "danger" ? "High Impact Action" : "Confirm Action"}</p>
          <h2>{request.title}</h2>
          <p>{request.body}</p>
          {request.details?.length ? (
            <ul>
              {request.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          ) : null}
          <div className="confirm-actions">
            <button className="ghost-button" type="button" onClick={() => onClose(false)}>{request.cancelText || "取消"}</button>
            <button className={`sync-button ${request.tone === "danger" ? "danger-button" : ""}`} type="button" onClick={() => onClose(true)}>{request.confirmText || "确认"}</button>
          </div>
        </div>
      </section>
    </div>
  );
}

type CoreResourceState = { phase: "idle" | "loading" | "refreshing" | "success" | "error"; error: string };

function createBrowserIdempotencyKey(prefix: string) {
  const browserCrypto = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  const value = browserCrypto && typeof browserCrypto.randomUUID === "function"
    ? browserCrypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${value}`;
}

function isDailyRoute(hash: string) {
  const [path, query] = hash.split("?");
  return path === "#performance" && new URLSearchParams(query).get("tab") === "daily";
}

function App() {
  const [activeView, setActiveView] = React.useState(getInitialView);
  const [currentHash,setCurrentHash]=React.useState(window.location.hash);
  const [dashboardReason, setDashboardReason] = React.useState("");
  React.useEffect(() => {
    if (activeView !== "经营贡献") setDashboardReason("");
  }, [activeView]);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(getStoredSidebarCollapsed);
  const [payload, setPayload] = React.useState<ProductPayload | null>(null);
  const dashboardController = React.useRef<AbortController | null>(null);
  const [dashboardBusy, setDashboardBusy] = React.useState(false);
  const [dashboardSummary, setDashboardSummary] = React.useState<DashboardSummaryPayload | null>(null);
  const [productDetailLoaded, setProductDetailLoaded] = React.useState(false);
  const [productDetailLoading, setProductDetailLoading] = React.useState(false);
  const productDetailRequestRef = React.useRef<Promise<void> | null>(null);
  const [warehousePayload, setWarehousePayload] = React.useState<WarehousePayload | null>(null);
  const [inventorySnapshotPayload, setInventorySnapshotPayload] = React.useState<InventorySnapshotPayload | null>(null);
  const [inventoryValuePayload, setInventoryValuePayload] = React.useState<InventoryValuePayload | null>(null);
  const [inventoryValueLoading, setInventoryValueLoading] = React.useState(false);
  const inventoryValueAbortRef = React.useRef<AbortController | null>(null);
  const [movementRefresh, refreshMovement] = React.useReducer((revision) => revision + 1, 0);
  const [movementHistoryPayload, setMovementHistoryPayload] = React.useState<MovementHistoryPayload | null>(null);
  const inventorySnapshotIdempotencyRef = React.useRef("");
  const movementSnapshotIdempotencyRef = React.useRef<{ fingerprint: string; key: string }>({ fingerprint: "", key: "" });
  const orderRequest = React.useRef<AbortController | null>(null);
  const [orderAnalysisPayload, setOrderAnalysisPayload] = React.useState<OrderAnalysisPayload | null>(null);
  const [performanceAnalyticsPayload, setPerformanceAnalyticsPayload] = React.useState<PerformanceAnalyticsPayload | null>(null);
  const [performanceAnalyticsLoading, setPerformanceAnalyticsLoading] = React.useState(false);
  const performanceAnalyticsAbortRef = React.useRef<AbortController | null>(null);
  const performanceAnalyticsRequestRef = React.useRef(0);
  const [orderSyncJob, setOrderSyncJob] = React.useState<OrderSyncJob | null>(null);
  const [movementWarehouseFilter, setMovementWarehouseFilter] = React.useState("");
  const [stockupDraftSeed, setStockupDraftSeed] = React.useState<StockupDraftSeed | null>(null);
  const [stockupPayload, setStockupPayload] = React.useState<StockupPayload | null>(null);
  const stockupRequestRef = React.useRef<{ view: string; request: Promise<StockupPayload> } | null>(null);
  const stockupLatestViewRef = React.useRef("");
  const [stockupWorkflowPayload, setStockupWorkflowPayload] = React.useState<StockupWorkflowPayload | null>(null);
  const [qualificationPayload, setQualificationPayload] = React.useState<QualificationPayload | null>(null);
  const [assetPayload, setAssetPayload] = React.useState<AssetPayload | null>(null);
  const [warehouseInfoPayload, setWarehouseInfoPayload] = React.useState<WarehouseInfoPayload | null>(null);
  const [quickNavPayload, setQuickNavPayload] = React.useState<QuickNavPayload | null>(null);
  const [aiConfigPayload, setAiConfigPayload] = React.useState<AiConfigPayload | null>(null);
  const [wecomNotificationPayload, setWecomNotificationPayload] = React.useState<WecomNotificationPayload | null>(null);
  const [actionLogPayload, setActionLogPayload] = React.useState<ActionLogPayload | null>(null);
  const [userPayload, setUserPayload] = React.useState<UserManagementPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [moduleErrors, setModuleErrors] = React.useState<Record<string, string>>({});
  const stockupLoadErrorsRef = React.useRef({ summary: "", workflow: "" });
  const [currentUser, setCurrentUser] = React.useState<AuthUser>(getStoredUser);
  const [reportWatermarkEnabled, setReportWatermarkEnabled] = React.useState(false);
  const [authReady, setAuthReady] = React.useState(false);
  const [languageSaving, setLanguageSaving] = React.useState(false);
  const [blockedView, setBlockedView] = React.useState("");
  const [globalSearch, setGlobalSearch] = React.useState("");
  const [productSearchKeyword, setProductSearchKeyword] = React.useState("");
  const [confirmRequest, setConfirmRequest] = React.useState<ConfirmRequest | null>(null);
  const internal = canViewInternalCatalog(currentUser);
  const permissionSignature = JSON.stringify([currentUser.id, currentUser.role, currentUser.leaderGroups, currentUser.externalOrg, currentUser.permissionOverrides, currentUser.dataScopes, [...(currentUser.permissions || [])].sort()]);

  const dailyTabActive = activeView === "经营贡献" && isDailyRoute(currentHash) && canViewShopDaily(currentUser);
  const historyRequest = React.useRef<AbortController | null>(null);
  const lastOrder = React.useRef<Parameters<typeof fetchOrderAnalysis>[0]>({ scope: "shenniu" });
  const lastPerformance = React.useRef<Parameters<typeof fetchPerformanceAnalytics>[0]>({});
  const lastHistory = React.useRef<NonNullable<Parameters<typeof fetchMovementHistory>[0]>>({});

  React.useLayoutEffect(() => {
    clearReportViews();
    lastOrder.current = { scope: "shenniu" };
    lastPerformance.current = {};
    lastHistory.current = {};
    setMovementHistoryPayload(null);
    setOrderAnalysisPayload(null);
    setPerformanceAnalyticsPayload(null);
  }, [permissionSignature]);

  // Keep inactive reports only in the conditional cache, never in the next render.
  React.useLayoutEffect(() => {
    if (activeView !== "动销分析") setMovementHistoryPayload(null);
    if (hashForView(activeView) !== "#order-analysis") setOrderAnalysisPayload(null);
    if (activeView !== "经营贡献") setPerformanceAnalyticsPayload(null);
  }, [activeView]);
  React.useLayoutEffect(() => () => {
    historyRequest.current?.abort();
    orderRequest.current?.abort();
    performanceAnalyticsAbortRef.current?.abort();
  }, [activeView, dailyTabActive, permissionSignature]);
  const catalog = payload?.catalog?.length ? payload.catalog : fallbackCatalog;
  const totalInventory = dashboardSummary?.counts.totalInventory ?? catalog.reduce((sum, product) => sum + (product.stockQty || 0), 0);
  const totalOrders = dashboardSummary?.counts.todayOrders ?? 0;
  const salesAmount = dashboardSummary?.counts.salesAmount90 ?? 0;
  const riskCount = dashboardSummary?.counts.riskSku ?? catalog.filter((product) => product.alert !== "健康").length;

  React.useEffect(() => {
    try {
      localStorage.setItem(sidebarCollapsedStorageKey, String(sidebarCollapsed));
    } catch {
      // Ignore storage failures so navigation still works in private contexts.
    }
  }, [sidebarCollapsed]);

  React.useEffect(() => {
    const invalidate = () => handleLogout(true);
    window.addEventListener("tongzhou-session-expired", invalidate);
    void loadCurrentUser();
    const unwatch = watchReportSession(() => {
      setAuthReady(false);
      setMovementHistoryPayload(null);
      setOrderAnalysisPayload(null);
      setPerformanceAnalyticsPayload(null);
      void loadCurrentUser();
    });
    return () => { unwatch(); window.removeEventListener("tongzhou-session-expired", invalidate); };
  }, []);

  React.useEffect(() => {
    if (!authReady) return;
    let checking = false;
    const refreshPermissions = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try { await loadCurrentUser({ preserveOnError: true }); }
      finally { checking = false; }
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) refreshPermissions();
    };
    const timer = window.setInterval(refreshPermissions, 30_000);
    window.addEventListener("focus", refreshPermissions);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshPermissions);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [authReady]);

  React.useEffect(() => {
    const syncViewFromHash = () => {
      setActiveView(getInitialView());
      setCurrentHash(window.location.hash);
      setMobileNavOpen(false);
      setBlockedView("");
    };
    window.addEventListener("hashchange", syncViewFromHash);
    return () => window.removeEventListener("hashchange", syncViewFromHash);
  }, [permissionSignature]);

  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    setError("");
  }, [activeView]);

  React.useEffect(() => {
    // Load only the data needed by the page the user is actually viewing. The
    // previous eager boot requested every authorized dataset at once, allowing
    // heavyweight order and stockup queries to delay small operational pages
    // such as after-sales.
    if (!authReady || !currentUser.id || currentUser.role === "guest") return;
    // The permission-keyed MovementBoard already loads its first page on mount.
    // Explicit refreshes, completed syncs and the periodic refresh still use the shell.
    if (hashForView(activeView) !== "#movement") loadVisibleViewData();
    return () => {
      if (hashForView(activeView) === "#dashboard") dashboardController.current?.abort();
    };
  }, [authReady, activeView, permissionSignature, dailyTabActive]);

  React.useEffect(() => {
    if (!authReady || !currentUser.id || currentUser.role === "guest") return;
    // Hidden routes are valid deep links from administrator workspaces. They
    // stay out of the sidebar, but must participate in the active-route guard;
    // otherwise an authorized administrator is redirected to the first visible
    // menu item before the hidden workspace can render.
    const allowedItems = authorizedNavItems(currentUser, true);
    const allowed = allowedItems.some((item) => item.label === activeView);
    if (allowed) return;
    const fallbackView = allowedItems[0]?.label || "产品库";
    setActiveView(fallbackView);
    history.replaceState(null,"",hashForView(fallbackView));
    setCurrentHash(hashForView(fallbackView));
  }, [authReady, permissionSignature, activeView]);

  React.useEffect(() => {
    if (!hasUserPermission(currentUser, "production_view") || !stockupPayload?.outsourcingRefreshing || hashForView(activeView) !== "#production") return;
    const timer = window.setInterval(() => { if (!document.hidden) void loadStockup(); }, 10000);
    return () => window.clearInterval(timer);
  }, [permissionSignature, activeView, stockupPayload?.outsourcingRefreshing]);

  React.useEffect(() => {
    let overdue = false;
    const resume = () => {
      if (!overdue || document.hidden) return;
      overdue = false;
      loadVisibleViewData(true);
    };
    const timer = window.setInterval(() => {
      overdue = true;
      resume();
    }, AUTO_SYNC_INTERVAL_MS);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [permissionSignature, activeView, dailyTabActive]);

  React.useEffect(() => {
    if (!hasUserPermission(currentUser, "order_sync_run")) return;
    if (!orderSyncJob || !["queued", "running"].includes(orderSyncJob.status)) return;
    const timer = window.setInterval(async () => {
      const job = await loadLatestOrderJob();
      if (job && !["queued", "running"].includes(job.status)) {
        loadVisibleViewData(true);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [permissionSignature, activeView, dailyTabActive, orderSyncJob?.id, orderSyncJob?.status]);

  function setModuleLoadError(viewHashes: string[], message = "") {
    setModuleErrors((current) => {
      const next = { ...current };
      for (const viewHash of viewHashes) {
        if (message) next[viewHash] = message;
        else delete next[viewHash];
      }
      return next;
    });
  }

  function setStockupLoadError(source: "summary" | "workflow", message = "") {
    stockupLoadErrorsRef.current = { ...stockupLoadErrorsRef.current, [source]: message };
    const combined = Object.values(stockupLoadErrorsRef.current).filter(Boolean).join("；");
    setModuleLoadError(["#stockup", "#stockup-recommendations", "#stockup-execution", "#production"], combined);
  }

  async function loadCurrentUser(options: { preserveOnError?: boolean } = {}) {
    try {
      const data = await fetchCurrentUser();
      if (data.user.id && data.user.role !== "guest") {
        if (window.location.pathname === "/login") window.history.replaceState(null, "", "/" + window.location.hash);
        if (!window.location.hash && !options.preserveOnError) {
          const start = landing(data.user,visibleNavItems(data.user));
          setActiveView(start.label);
          window.history.replaceState(null, "", "/" + start.hash);
          setCurrentHash(start.hash);
        }
        setCurrentUser(data.user);
        setReportWatermarkEnabled(data.reportWatermarkEnabled === true);
      } else if (hasInternalToken()) {
        handleLogout(true);
      } else {
        window.history.replaceState(null, "", "/login" + window.location.hash);
        setCurrentUser(data.user);
        setReportWatermarkEnabled(false);
      }
    } catch {
      if (!options.preserveOnError) {
        window.history.replaceState(null, "", "/login" + window.location.hash);
        setCurrentUser({ role: "guest", roleLabel: "游客", permissions: [], locale: "zh-CN" });
      }
    } finally {
      setAuthReady(true);
    }
  }

  async function loadProducts(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError("");
    try {
      const data = await fetchProducts(productDetailLoaded ? "detail" : "list");
      setPayload(data);
      setProductDetailLoaded(data.mode === "detail");
      if (data.user) setCurrentUser((current) => current.id === data.user?.id ? { ...current, ...data.user } : current);
    } catch (requestError) {
      if (!silent) setError(requestError instanceof Error ? requestError.message : "产品数据读取失败");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function loadProductDetails() {
    if (productDetailLoaded) return;
    if (productDetailRequestRef.current) return productDetailRequestRef.current;

    const request = (async () => {
      setProductDetailLoading(true);
      try {
        const data = await fetchProducts("detail");
        setPayload(data);
        setProductDetailLoaded(true);
        if (data.user) setCurrentUser((current) => current.id === data.user?.id ? { ...current, ...data.user } : current);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "产品详情数据读取失败");
      } finally {
        setProductDetailLoading(false);
        productDetailRequestRef.current = null;
      }
    })();

    productDetailRequestRef.current = request;
    return request;
  }

  async function loadDashboardSummary() {
    dashboardController.current?.abort();
    const controller = new AbortController();
    dashboardController.current = controller;
    setDashboardBusy(true);
    try {
      const data = await fetchDashboardSummary(controller.signal);
      if (controller.signal.aborted) return;
      setDashboardSummary(data);
      setModuleLoadError(["#dashboard"]);
    } catch (requestError) {
      if (!controller.signal.aborted) setModuleLoadError(["#dashboard"], requestError instanceof Error ? requestError.message : "经营总览读取失败");
    } finally {
      if (!controller.signal.aborted) setDashboardBusy(false);
    }
  }

  async function loadWarehouses() {
    try {
      const data = await fetchWarehouses();
      setWarehousePayload(data);
      setModuleLoadError(["#inventory", "#warehouses"]);
    } catch (requestError) {
      setModuleLoadError(["#inventory", "#warehouses"], requestError instanceof Error ? requestError.message : "仓库数据读取失败");
    }
  }

  async function loadInventorySnapshots(date?: string, kind?: "opening" | "reference") {
    try {
      const data = await fetchInventorySnapshots(date, kind);
      setInventorySnapshotPayload(data);
      setModuleLoadError(["#inventory-snapshots"]);
    } catch (requestError) {
      setModuleLoadError(["#inventory-snapshots"], requestError instanceof Error ? requestError.message : "库存快照读取失败");
    }
  }

  async function loadMovementHistory(input: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}) {
    try {
      historyRequest.current?.abort();
      const controller = new AbortController();
      historyRequest.current = controller;
      const data = await fetchMovementHistory(input, controller.signal);
      if (controller.signal.aborted) return;
      lastHistory.current = input;
      setMovementHistoryPayload(data);
      setModuleLoadError(["#movement-analysis"]);
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") return;
      setModuleLoadError(["#movement-analysis"], requestError instanceof Error ? requestError.message : "动销趋势读取失败");
    }
  }

  async function loadOrderAnalysis(input: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; keyword?: string; scope?: "russia" | "shenniu" | "all" } = {}) {
    orderRequest.current?.abort();
    const controller = new AbortController();
    orderRequest.current = controller;
    try {
      const data = await fetchOrderAnalysis(input, controller.signal);
      if (controller.signal.aborted) return;
      lastOrder.current = input;
      setOrderAnalysisPayload(data);
      setModuleLoadError(["#order-analysis"]);
    } catch (requestError) {
      if (controller.signal.aborted) return;
      setModuleLoadError(["#order-analysis"], requestError instanceof Error ? requestError.message : "订单分析读取失败");
    }
  }

  async function loadPerformanceAnalytics(input: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; brand?: string; keyword?: string } = {}) {
    performanceAnalyticsAbortRef.current?.abort();
    const controller = new AbortController();
    const requestId = performanceAnalyticsRequestRef.current + 1;
    performanceAnalyticsAbortRef.current = controller;
    performanceAnalyticsRequestRef.current = requestId;
    setPerformanceAnalyticsLoading(true);
    try {
      const data = await fetchPerformanceAnalytics(input, controller.signal);
      if (!controller.signal.aborted && performanceAnalyticsRequestRef.current === requestId) {
        lastPerformance.current = input;
        setPerformanceAnalyticsPayload(data);
        setModuleLoadError(["#performance"]);
      }
    } catch (requestError) {
      if (controller.signal.aborted || performanceAnalyticsRequestRef.current !== requestId) return;
      // Keep the last successful result visible so a transient query failure does
      // not turn the entire analysis page into an empty state.
      setModuleLoadError(["#performance"], requestError instanceof Error ? requestError.message : "经营贡献数据读取失败");
    } finally {
      if (performanceAnalyticsRequestRef.current === requestId) {
        setPerformanceAnalyticsLoading(false);
        performanceAnalyticsAbortRef.current = null;
      }
    }
  }

  async function loadLatestOrderJob() {
    try {
      const data = await fetchLatestOrderSyncJob();
      setOrderSyncJob(data.job);
      return data.job;
    } catch {
      return null;
    }
  }

  async function loadStockup(options: { inboundLimit?: number } = {}) {
    const view = hashForView(activeView).slice(1) || "dashboard";
    const inboundLimit = view === "stockup-recommendations" ? Math.max(100, options.inboundLimit || 100) : undefined;
    const requestKey = `${view}:${inboundLimit || 0}`;
    stockupLatestViewRef.current = requestKey;
    let pending = stockupRequestRef.current?.view === requestKey ? stockupRequestRef.current : null;
    if (!pending) {
      const request = fetchStockup(view, { inboundLimit });
      pending = { view: requestKey, request };
      stockupRequestRef.current = pending;
      void request.then(
        () => { if (stockupRequestRef.current?.request === request) stockupRequestRef.current = null; },
        () => { if (stockupRequestRef.current?.request === request) stockupRequestRef.current = null; },
      );
    }
    try {
      const data = await pending.request;
      if (stockupLatestViewRef.current === requestKey) setStockupPayload(data);
      setStockupLoadError("summary");
    } catch (requestError) {
      // Keep the last successful snapshot visible during a transient refresh failure.
      setStockupLoadError("summary", requestError instanceof Error ? requestError.message : "备货与生产数据读取失败");
    }
  }

  async function handleCaptureMovementHistory(input: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}) {
    const fingerprint = JSON.stringify(input);
    if (!movementSnapshotIdempotencyRef.current.key || movementSnapshotIdempotencyRef.current.fingerprint !== fingerprint) {
      movementSnapshotIdempotencyRef.current = { fingerprint, key: createBrowserIdempotencyKey("movement-snapshot") };
    }
    try {
      const data = await captureMovementHistoryRequest(input, movementSnapshotIdempotencyRef.current.key);
      setMovementHistoryPayload(data);
      setModuleLoadError(["#movement-analysis"]);
      movementSnapshotIdempotencyRef.current = { fingerprint: "", key: "" };
      return data;
    } catch (requestError) {
      setModuleLoadError(["#movement-analysis"], requestError instanceof Error ? requestError.message : "Snapshot capture failed");
      throw requestError;
    }
  }

  async function loadInventoryValue(input: { period?: InventoryValuePeriod; warehouseId?: string; country?: string; keyword?: string } = {}) {
    inventoryValueAbortRef.current?.abort();
    const controller = new AbortController();
    inventoryValueAbortRef.current = controller;
    setInventoryValueLoading(true);
    try {
      const data = await fetchInventoryValue(input, controller.signal);
      setInventoryValuePayload(data);
      setModuleLoadError(["#inventory-value"]);
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") return;
      setModuleLoadError(["#inventory-value"], requestError instanceof Error ? requestError.message : "仓库货值读取失败");
    } finally {
      if (inventoryValueAbortRef.current === controller) {
        inventoryValueAbortRef.current = null;
        setInventoryValueLoading(false);
      }
    }
  }

  async function handleProductionRefresh() {
    setSyncing(true);
    setError("");
    try {
      await syncOutsourcingOrders();
      await loadStockup();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "生产数据刷新失败");
    } finally {
      setSyncing(false);
    }
  }

  async function loadStockupWorkflow() {
    try {
      const data = await fetchStockupWorkflow();
      setStockupWorkflowPayload(data);
      setStockupLoadError("workflow");
      return data;
    } catch (requestError) {
      setStockupLoadError("workflow", requestError instanceof Error ? requestError.message : "备货执行数据读取失败");
      throw requestError;
    }
  }

  async function loadQualifications() {
    try {
      const data = await fetchQualifications();
      setQualificationPayload(data);
      setModuleLoadError(["#qualifications"]);
    } catch (requestError) {
      setModuleLoadError(["#qualifications"], requestError instanceof Error ? requestError.message : "资质数据读取失败");
    }
  }

  async function loadAssets() {
    try {
      const data = await fetchAssets();
      setAssetPayload(data);
      setModuleLoadError(["#assets"]);
    } catch (requestError) {
      setModuleLoadError(["#assets"], requestError instanceof Error ? requestError.message : "素材数据读取失败");
    }
  }

  async function loadWarehouseInfo() {
    try {
      const data = await fetchWarehouseInfo();
      setWarehouseInfoPayload(data);
      setModuleLoadError(["#warehouse-info"]);
    } catch (requestError) {
      setModuleLoadError(["#warehouse-info"], requestError instanceof Error ? requestError.message : "仓库资料读取失败");
    }
  }

  async function loadQuickNav() {
    try {
      const data = await fetchQuickNav();
      setQuickNavPayload(data);
      setModuleLoadError(["#quick-nav"]);
    } catch (requestError) {
      setModuleLoadError(["#quick-nav"], requestError instanceof Error ? requestError.message : "快捷导航读取失败");
    }
  }

  async function loadAiConfig() {
    try {
      const data = await fetchAiConfig();
      setAiConfigPayload(data);
      setModuleLoadError(["#tongzhou-ai"]);
    } catch (requestError) {
      setModuleLoadError(["#tongzhou-ai"], requestError instanceof Error ? requestError.message : "AI 配置读取失败");
    }
  }

  async function loadWecomNotifications() {
    try {
      const data = await fetchWecomNotifications();
      setWecomNotificationPayload(data);
      setModuleLoadError(["#wecom-notifications"]);
    } catch (requestError) {
      setModuleLoadError(["#wecom-notifications"], requestError instanceof Error ? requestError.message : "通知配置读取失败");
    }
  }

  async function loadActionLog() {
    try {
      const data = await fetchActionLog();
      setActionLogPayload(data);
      setModuleLoadError(["#action-log"]);
    } catch (requestError) {
      setModuleLoadError(["#action-log"], requestError instanceof Error ? requestError.message : "操作日志读取失败");
    }
  }

  async function loadUsers() {
    try {
      const data = await fetchUsers();
      setUserPayload(data);
      setModuleLoadError(["#users"]);
    } catch (requestError) {
      setModuleLoadError(["#users"], requestError instanceof Error ? requestError.message : "用户数据读取失败");
    }
  }

  function loadVisibleViewData(silent = false) {
    const activeHash = hashForView(activeView);
    switch (activeHash) {
      case "#dashboard":
        if (hasUserPermission(currentUser, "dashboard")) void loadDashboardSummary();
        if (hasUserPermission(currentUser, "product_view")) void loadProducts(silent);
        if (hasUserPermission(currentUser, "stockup_recommendations_view")) void loadStockup();
        if (hasUserPermission(currentUser, "notifications")) void loadWecomNotifications();
        break;
      case "#products":
        if (hasUserPermission(currentUser, "product_view")) void loadProducts(silent);
        break;
      case "#qualifications":
        if (hasUserPermission(currentUser, "qualifications")) void loadQualifications();
        if (canViewPartnerAssets(currentUser)) void loadProductDetails();
        break;
      case "#qualification-coverage":
        if (hasUserPermission(currentUser, "qualifications")) void loadQualifications();
        if (canViewPartnerAssets(currentUser)) void loadProductDetails();
        break;
      case "#assets":
        if (hasUserPermission(currentUser, "assets")) void loadAssets();
        if (canViewPartnerAssets(currentUser)) void loadProductDetails();
        break;
      case "#warehouse-info":
        if (hasUserPermission(currentUser, "warehouse_info")) void loadWarehouseInfo();
        break;
      case "#domestic-inventory":
        if (hasUserPermission(currentUser, "product_view")) void loadProducts(silent);
        break;
      case "#inventory":
      case "#warehouses":
        if (hasUserPermission(currentUser, "warehouses") || hasUserPermission(currentUser, "inventory_sync")) void loadWarehouses();
        break;
      case "#movement":
        if (hasUserPermission(currentUser, "movement")) refreshMovement();
        break;
      case "#inventory-snapshots":
        if (hasUserPermission(currentUser, "inventory_snapshots")) void loadInventorySnapshots();
        if (hasUserPermission(currentUser, "warehouses") || hasUserPermission(currentUser, "inventory_sync")) void loadWarehouses();
        break;
      case "#inventory-reconciliation":
        // The reconciliation page owns its date filters and refresh lifecycle.
        break;
      case "#system-backup":
      case "#ru-warehouse-monthly":
        // The backup page owns its job polling and credentials lifecycle.
        break;
      case "#inventory-value":
        break;
      case "#movement-analysis":
        if (hasUserPermission(currentUser, "movement_analysis")) void loadMovementHistory(lastHistory.current);
        break;
      case "#order-analysis":
        if (hasUserPermission(currentUser, "order_analysis")) void loadOrderAnalysis(lastOrder.current);
        break;
      case "#performance":
        // Daily has its own scoped endpoint and does not consume contribution totals.
        if (dailyTabActive) {
          performanceAnalyticsAbortRef.current?.abort();
          setModuleLoadError(["#performance"]);
        } else if (hasUserPermission(currentUser, "performance_analysis")) {
          void loadPerformanceAnalytics(lastPerformance.current);
        }
        break;
      case "#stockup":
        if (hasUserPermission(currentUser, "product_view")) void loadProducts(silent);
        break;
      case "#stockup-recommendations":
        if (hasUserPermission(currentUser, "stockup_recommendations_view")) {
          void loadStockup();
          void loadStockupWorkflow();
        }
        break;
      case "#stockup-execution":
      case "#stockup-logistics":
      case "#stockup-cost":
      case "#stockup-cost-report":
        if (hasUserPermission(currentUser, "product_view")) void loadProducts(silent);
        break;
      case "#production":
        if (hasUserPermission(currentUser, "production_view")) {
          void loadStockup();
          void loadStockupWorkflow();
        }
        break;
      case "#quick-nav":
        if (hasUserPermission(currentUser, "quick_nav")) void loadQuickNav();
        break;
      case "#tongzhou-ai":
        if (hasUserPermission(currentUser, "tongzhou_ai")) void loadAiConfig();
        break;
      case "#wecom-notifications":
        if (hasUserPermission(currentUser, "notifications")) void loadWecomNotifications();
        if (hasUserPermission(currentUser, "warehouses") || hasUserPermission(currentUser, "inventory_sync")) void loadWarehouses();
        break;
      case "#users":
        if (hasUserPermission(currentUser, "users")) void loadUsers();
        if (hasUserPermission(currentUser, "warehouses") || hasUserPermission(currentUser, "inventory_sync")) void loadWarehouses();
        break;
      case "#action-log":
        if (hasUserPermission(currentUser, "action_log")) void loadActionLog();
        break;
      default:
        // Pages such as Miaoshou and after-sales own their focused data loader,
        // so the app shell deliberately does not start unrelated requests.
        break;
    }
  }

  async function handleSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await syncProducts();
      setPayload(data);
      loadVisibleViewData(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleWarehouseSync() {
    setSyncing(true);
    setError("");
    try {
      await syncWarehouses();
      loadVisibleViewData(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "仓库同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleCaptureInventorySnapshot() {
    setError("");
    if (!inventorySnapshotIdempotencyRef.current) inventorySnapshotIdempotencyRef.current = createBrowserIdempotencyKey("inventory-snapshot");
    try {
      const data = await captureInventorySnapshot(inventorySnapshotIdempotencyRef.current);
      setInventorySnapshotPayload(data);
      inventorySnapshotIdempotencyRef.current = "";
      return data;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "库存快照生成失败");
      throw requestError;
    }
  }

  async function handleOrderSync(warehouseIds: string[] = []) {
    setSyncing(true);
    setError("");
    try {
      const selectedWarehouseIds = Array.isArray(warehouseIds) ? warehouseIds : [];
      const data = await startOrderSyncJob({ days: 90, warehouseIds: selectedWarehouseIds });
      setOrderSyncJob(data.job);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "订单同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleStockupSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await syncStockupOrders();
      setStockupPayload(data);
      await Promise.all([loadDashboardSummary(), loadStockupWorkflow()]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "备货单明细同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleStockupDecision(item: StockupPayload["recommendations"][number], action: "accept" | "abandon" | "restore") {
    setSyncing(true);
    setError("");
    try {
      const input = { recommendationKey: item.recommendationKey, recommendation: item };
      const data = action === "accept"
        ? await acceptStockupRecommendation(input)
        : action === "restore"
          ? await restoreStockupRecommendation(input)
          : await abandonStockupRecommendation(input);
      setStockupPayload(data);
      if (action === "accept") await loadStockupWorkflow();
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "更新备货建议状态失败");
      return false;
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreateStockupPlan(item: StockupPayload["recommendations"][number], input: { quantity: number; planType: "purchase" | "outsourcing"; owner: string; expectedArrivalAt: string; note: string }) {
    setSyncing(true);
    setError("");
    try {
      const destination = item.warehouseBreakdown?.[0];
      const sourceSnapshot = { recommendationKey: item.recommendationKey, sku: item.sku, country: item.country, suggestion: item.suggestion, replenishQty: item.replenishQty, netReplenishQty: item.netReplenishQty, warehouseBreakdown: item.warehouseBreakdown };
      if (input.planType === "purchase") {
        await createStockupCollaborationRequest({
          workflowVersion: 2,
          submit: false,
          sourceType: "recommendation",
          sourceRef: item.recommendationKey || item.id,
          sourceSnapshot,
          project: input.owner || "备货建议",
          destinationCountry: item.country,
          destinationWarehouseId: destination?.warehouseId || `recommendation-${item.country}`,
          destinationWarehouseName: destination?.warehouseName || `${item.country}待定海外仓`,
          expectedArrivalAt: input.expectedArrivalAt,
          priority: "常规",
          reason: item.suggestion || "备货建议采纳",
          note: input.note,
          lines: [{ sku: item.sku, productName: item.name, imageUrl: item.imageUrl || "", requestedQty: input.quantity, unit: item.unit, shelfLifeManaged: false }],
        });
      } else {
        await createStockupCustomProcessingHandoff({ sourceType: "recommendation", sourceRef: item.recommendationKey || item.id, sourceSnapshot, productName: item.name, sku: item.sku, quantity: input.quantity, unit: item.unit, expectedAt: input.expectedArrivalAt, note: input.note });
      }
      const data = await createStockupPlan({
        recommendationKey: item.recommendationKey,
        recommendation: item,
        ...input,
      });
      setStockupPayload(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "创建备货计划失败");
      throw requestError;
    } finally {
      setSyncing(false);
    }
  }

  async function handleUpdateStockupPlanStatus(id: string, status: Parameters<typeof updateStockupPlanStatus>[1]) {
    setSyncing(true);
    setError("");
    try {
      const data = await updateStockupPlanStatus(id, status);
      setStockupPayload(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "更新备货计划状态失败");
      throw requestError;
    } finally {
      setSyncing(false);
    }
  }

  async function handleQualificationSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await syncQualifications();
      setQualificationPayload(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "资质库同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleAssetSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await syncAssets();
      setAssetPayload(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材库同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleWarehouseInfoSync() {
    setSyncing(true);
    setError("");
    try {
      const data = await syncWarehouseInfo();
      setWarehouseInfoPayload(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "仓库信息同步失败");
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreateWarehouse(input: Parameters<typeof createWarehouseConnection>[0]) {
    setError("");
    try {
      await createWarehouseConnection(input);
      await loadWarehouses();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "新增仓库失败");
      throw requestError;
    }
  }

  async function handleUpdateWarehouse(id: string, input: Parameters<typeof updateWarehouseConnection>[1]) {
    setError("");
    try {
      await updateWarehouseConnection(id, input);
      await loadWarehouses();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "更新仓库失败");
      throw requestError;
    }
  }

  async function handleTestWarehouse(input: Parameters<typeof testWarehouseConnection>[0]) {
    setError("");
    try {
      const result = await testWarehouseConnection(input);
      if (result.warehouses) {
        setWarehousePayload((current) => current ? { ...current, warehouses: result.warehouses || current.warehouses } : current);
      }
      return result;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "浠撳簱杩炴帴妫€娴嬪け璐?");
      throw requestError;
    }
  }

  async function handleDeleteWarehouse(id: string) {
    setError("");
    try {
      await deleteWarehouseConnection(id);
      await Promise.all([loadWarehouses(), loadProducts(), refreshMovement(), loadOrderAnalysis({ scope: "shenniu" }), loadPerformanceAnalytics(), loadStockup()]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "删除仓库失败");
      throw requestError;
    }
  }

  async function handleExportWarehouses() {
    setError("");
    try {
      const data = await exportWarehouseConnections();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `tongzhou-warehouse-connections-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "导出仓库配置失败");
      throw requestError;
    }
  }

  async function handleImportWarehouses(file: File) {
    setError("");
    try {
      const content = await file.text();
      const payload = JSON.parse(content);
      await importWarehouseConnections(payload);
      await loadWarehouses();
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "导入仓库配置失败";
      setError(message);
      throw requestError;
    }
  }

  async function activateLoggedInUser(user: AuthUser, targetView = blockedView) {
    setCurrentUser(user);
    setBlockedView("");
    const requestedView = targetView || (window.location.hash ? getInitialView() : landing(user,visibleNavItems(user)).label);
    const allowed = authorizedNavItems(user, true).some(item => item.label === requestedView);
    const view = allowed ? requestedView : visibleNavItems(user)[0]?.label || "经营总览";
    const hash = allowed && getInitialView() === view && window.location.hash ? window.location.hash : hashForView(view);
    window.history.replaceState(null, "", "/" + hash);
    setActiveView(view);
    setCurrentHash(hash);
  }

  async function handleLogin(input: { username: string; password: string }) {
    const targetView = blockedView;
    const result = await loginInternal(input);
    setReportWatermarkEnabled(result.reportWatermarkEnabled === true);
    await activateLoggedInUser(result.user, targetView);
  }

  async function handleInitialAdmin(input: { username: string; password: string; displayName?: string }) {
    const result = await initializeAdmin(input);
    await activateLoggedInUser(result.user, "经营总览");
  }

  function handleLogout(rememberPage = false) {
    dashboardController.current?.abort();
    setDashboardSummary(null);
    setDashboardBusy(false);
    logoutInternal();
    setAuthReady(false);
    window.location.replace("/login" + (rememberPage ? window.location.hash : ""));
  }

  async function handleLocaleChange(nextLocale: UiLocale) {
    const previousUser = currentUser;
    const normalizedLocale = normalizeUiLocale(nextLocale);
    if (normalizedLocale === normalizeUiLocale(previousUser.locale) || languageSaving) return;
    if (previousUser.role === "guest") {
      setCurrentUser({ ...previousUser, locale: normalizedLocale });
      return;
    }
    setError("");
    setLanguageSaving(true);
    setCurrentUser({ ...previousUser, locale: normalizedLocale });
    try {
      const result = await updateCurrentUserPreferences({ locale: normalizedLocale });
      setCurrentUser({ ...previousUser, ...result.user });
    } catch (requestError) {
      setCurrentUser(previousUser);
      setError(requestError instanceof Error ? requestError.message : translate(normalizeUiLocale(previousUser.locale), "语言偏好保存失败，请重试。"));
    } finally {
      setLanguageSaving(false);
    }
  }

  function handleViewChange(view: string, options: { clearBlocked?: boolean } = { clearBlocked: true }) {
    if (options.clearBlocked !== false) setBlockedView("");
    setError("");
    setActiveView(view);
    window.location.hash = hashForView(view);
    setMobileNavOpen(false);
  }

  function handleGlobalSearch(event: React.FormEvent) {
    event.preventDefault();
    const keyword = globalSearch.trim();
    if (!keyword) return;
    setProductSearchKeyword(keyword);
    handleViewChange("产品库");
  }

  const confirmAction = React.useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    setConfirmRequest({ ...options, resolve });
  }), []);

  function closeConfirm(confirmed: boolean) {
    setConfirmRequest((current) => {
      current?.resolve(confirmed);
      return null;
    });
  }

  const menu = destinations(visibleNavItems(currentUser).map(item=>({
    hash:item.hash, name:navigationDisplayLabel(item.label), old:item.label,
    group:navSections.find(g=>g.id===item.section)?.label || "", icon:item.icon
  })), currentUser);
  React.useEffect(()=>{
    if(!authReady || currentUser.role==="guest") return;
    const hash=hashForView(activeView);
    const exact=currentHash.split("?")[0]===hash && menu.some(i=>i.hash===currentHash);
    if(menu.some(i=>i.hash===hash)) remember(currentUser,exact ? currentHash : hash);
  },[activeView,currentHash,authReady,currentUser.id,permissionSignature]);
  const currentLocale = normalizeUiLocale(currentUser.locale);
  const canRenderActiveView = authReady && authorizedNavItems(currentUser, true).some((item) => item.label === activeView);
  usePageAudit(canRenderActiveView && currentUser.role !== "guest", navigationDisplayLabel(activeView), currentUser.id || "");
  const currentNavItem = authorizedNavItems(currentUser, true).find((item) => item.label === activeView);
  const currentTitle=menu.find(i=>i.hash===currentHash && currentHash.startsWith(hashForView(activeView)+"?"))?.name || navigationDisplayLabel(activeView);
  const currentNavSection = navSections.find((section) => section.id === currentNavItem?.section);
  const activeRoute = hashForView(activeView);
  const canHandoffToHermes = activeView !== "智能体工作台"
    && hasUserPermission(currentUser, "hermes_agent_use")
    && hermesHandoffRoutes.has(activeRoute);

  function openCurrentPageInHermes() {
    const filters = activeRoute === "#movement" && movementWarehouseFilter
      ? { warehouseId: movementWarehouseFilter }
      : undefined;
    handoffToHermes({ route: activeRoute, filters });
  }

  if (!authReady) return <main className="loading-screen" role="status"><LoaderCircle className="spinning" size={24} />正在验证登录状态…</main>;
  if (!currentUser.id || currentUser.role === "guest") return <LoginButton onLogin={handleLogin} onSetupAdmin={handleInitialAdmin} standalone />;

  return (
    <I18nProvider locale={currentLocale}>
    <ConfirmContext.Provider value={confirmAction}>
      <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
        <Sidebar
          key={`${currentUser.id || currentUser.role}-${permissionSignature}`}
          activeView={activeView}
          currentUser={currentUser}
          collapsed={sidebarCollapsed}
          onChange={handleViewChange}
          onClose={() => setMobileNavOpen(false)}
          onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
          open={mobileNavOpen}
        />
        <div className="workspace">
        {authReady && <nav className="lp-mobile" aria-label="移动快捷入口">
          <button onClick={()=>{handleViewChange("我的工作台");window.scrollTo(0,0)}}><Home size={17}/>首页</button>
          <a href="#home?tab=tasks" onClick={()=>document.getElementById("lp-tasks")?.scrollIntoView()}>待办</a>
          <button onClick={()=>setMobileNavOpen(true)}><Menu size={17}/>全部</button>
        </nav>}
        <header className="topbar">
          <button className="icon-button mobile-only" onClick={() => setMobileNavOpen(true)} aria-label="打开导航">
            <Menu size={20} />
          </button>
          <div className="topbar-context">
            <div className="topbar-breadcrumb" aria-label="当前位置">
              <span>{translate(currentLocale, currentNavSection?.label || "工作台")}</span>
              <ChevronRight size={13} />
              <strong>{translate(currentLocale, currentTitle)}</strong>
            </div>
            <h1>{translate(currentLocale, currentTitle)}</h1>
          </div>
          <div className="topbar-actions">
            {authReady && <MenuFinder key={"menu:" + currentUser.id + ":" + permissionSignature} user={currentUser} items={menu} onPick={()=>{setBlockedView("");setMobileNavOpen(false)}}/>}
            {canHandoffToHermes ? <button className="hermes-handoff-button" type="button" onClick={openCurrentPageInHermes}><Bot size={16} />交给智能体</button> : null}
            {hasUserPermission(currentUser,"product_view") && <form className="search-box" onSubmit={handleGlobalSearch}>
              <Search size={16} />
              <input aria-label="全局搜索商品或 SKU" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="全局搜索商品 / SKU" />
            </form>}
            <label className={`language-switcher ${languageSaving ? "is-saving" : ""}`} title={translate(currentLocale, languageSaving ? "正在保存语言偏好" : "切换语言")} data-i18n-skip>
              <Globe2 size={16} />
              <select
                aria-label={translate(currentLocale, "切换语言")}
                value={currentLocale}
                disabled={languageSaving}
                onChange={(event) => void handleLocaleChange(event.target.value as UiLocale)}
              >
                {localeOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
            </label>
            <FeedbackActions key={"feedback:" + currentUser.id} page={navigationDisplayLabel(activeView)}
              manager={currentUser.role === "admin" && hasUserPermission(currentUser, "users")} />
                {currentUser.role === "direct" && !hasUserPermission(currentUser, "users") && <LeaderRequests key={"leader-requests:" + currentUser.id} />}
                {currentUser.externalOrg?.leader && <PartnerTeam key={"partner-team:" + currentUser.id}/>}
                <button className="account-button" onClick={() => handleLogout()} aria-label={`${translate(currentLocale, "退出")} ${currentUser.displayName || currentUser.roleLabel}`}>
                  <span className="account-avatar" aria-hidden="true">
                    {String(currentUser.displayName || currentUser.username || currentUser.roleLabel || "用").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="account-copy">
                    <strong>{currentUser.displayName || currentUser.username || translate(currentLocale, currentUser.roleLabel)}</strong>
                    <small>{translate(currentLocale, currentUser.roleLabel)}</small>
                  </span>
                  <LogOut size={16} />
                </button>
          </div>
        </header>

        {error ? <div className="notice danger">{error}</div> : null}
        {moduleErrors[hashForView(activeView)] ? <div className="notice warning" role="status">{((hashForView(activeView) === "#performance" && performanceAnalyticsPayload) ||
          (hashForView(activeView) === "#order-analysis" && orderAnalysisPayload)) ? "当前显示上一次成功数据。" : ""}{moduleErrors[hashForView(activeView)]}<button className="ghost-button compact-button" type="button" onClick={() => loadVisibleViewData()}>重新读取</button></div> : null}
        {payload?.warning ? <div className="notice warning">{payload.warning}</div> : null}
        {blockedView ? (
          <section className="blocked-view-notice" role="status" aria-live="polite">
            <div className="blocked-view-icon">
              <Lock size={18} />
            </div>
            <div className="blocked-view-copy">
              <strong>当前账号无权访问「{blockedView}」</strong>
              <span>如需查看，请联系管理员调整角色或授权范围。</span>
            </div>
            <div className="blocked-view-actions">
              <button className="ghost-button" type="button" onClick={() => setBlockedView("")}>我知道了</button>
            </div>
          </section>
        ) : null}

        <ModuleBoundary key={activeView} label={activeView}>
        {!canRenderActiveView ? (
          <section className="blocked-view-notice" role="status" aria-live="polite">
            <div className="blocked-view-icon"><Lock size={18} /></div>
            <div className="blocked-view-copy">
              <strong>{authReady ? "正在切换到可访问页面" : "正在验证访问权限"}</strong>
              <span>系统确认账号权限后再读取页面数据，避免无权限接口被提前请求。</span>
            </div>
          </section>
        ) : ["项目负责人工作台", "直营运营工作台", "海外仓工作台"].includes(activeView) ? (
          <RoleHome key={JSON.stringify([activeView, permissionSignature])} user={currentUser}
            view={activeView} dailyAllowed={canViewShopDaily(currentUser)}
            allowed={visibleNavItems(currentUser).map((item) => item.hash)} />
        ) : activeView === "我的工作台" ? (
          <Launchpad key={JSON.stringify([currentUser.id,permissionSignature,currentUser.dataScopes,currentUser.externalOrg])}
            items={menu} user={currentUser} searchProduct={keyword=>{setProductSearchKeyword(keyword);handleViewChange("产品库")}} />
        ) : activeView === "智能体工作台" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载智能体工作台…</span></div>}>
            <HermesAgentWorkspace currentUser={currentUser} />
          </React.Suspense>
        ) : activeView === "产品库" ? (
          <ProductLibrary
            products={catalog}
            syncAction={hasUserPermission(currentUser, "product_sync") ? (
              <button className="ghost-button compact-button catalog-sync-products" type="button" onClick={handleSync} disabled={syncing}>
                <RefreshCw size={16} className={syncing ? "spinning" : ""} />
                {translate(currentLocale, syncing ? "同步中" : "同步产品数据")}
              </button>
            ) : null}
            internal={internal}
            currentUser={currentUser}
            loading={loading}
            detailsLoading={productDetailLoading}
            payload={payload}
            qualificationPayload={qualificationPayload}
            assetPayload={assetPayload}
            productBase={payload?.productBase || []}
            externalKeyword={productSearchKeyword}
            onNeedDetails={loadProductDetails}
            resourceState={{ phase: loading ? (payload ? "refreshing" : "loading") : "success", error: "" }}
          />
        ) : activeView === "资质库" ? (
          <QualificationLibrary products={catalog} qualificationPayload={qualificationPayload} onSyncQualifications={handleQualificationSync} syncing={syncing} canSync={hasUserPermission(currentUser, "qualification_sync")} canQuality={hasUserPermission(currentUser, "ozon_quality_view")} />
        ) : activeView === "资质覆盖" ? (
          <QualificationCoveragePage products={catalog} productBase={payload?.productBase || []} warehouseOnlyInventory={payload?.warehouseOnlyInventory || []} qualificationPayload={qualificationPayload} />
        ) : activeView === "开品需求" ? (
          <ProductLaunchCenter currentUser={currentUser} />
        ) : activeView === "素材库" ? (
          <AssetLibrary
            products={catalog}
            productBase={payload?.productBase || []}
            assetPayload={assetPayload}
            onSyncAssets={handleAssetSync}
            syncing={syncing}
            canSync={hasUserPermission(currentUser, "asset_sync")}
          />
        ) : activeView === "仓库信息" ? (
          <WarehouseInfoLibrary warehouseInfoPayload={warehouseInfoPayload} onSyncWarehouseInfo={handleWarehouseInfoSync} syncing={syncing} canSync={hasUserPermission(currentUser, "warehouse_info_sync")} />
        ) : activeView === "国内仓进销存" ? (
          <DomesticInventoryCenter
            products={catalog}
            canManage={hasUserPermission(currentUser, "domestic_inventory_manage")}
            canReceive={hasUserPermission(currentUser, "domestic_inventory_receive")}
            canIssue={hasUserPermission(currentUser, "domestic_inventory_issue")}
            canTransfer={hasUserPermission(currentUser, "domestic_inventory_transfer")}
            canAdjust={hasUserPermission(currentUser, "domestic_inventory_adjust")}
          />
        ) : activeView === "快捷导航" ? (
          <QuickNavPage quickNavPayload={quickNavPayload} currentUser={currentUser} onRefresh={loadQuickNav} />
        ) : activeView === "同舟AI" ? (
          <TongzhouCanvasAiPanel aiConfig={aiConfigPayload} currentUser={currentUser} onRefreshConfig={loadAiConfig} />
        ) : activeView === "API 接入" ? (
          <AgentApiAccessPage currentUser={currentUser} />
        ) : activeView === "妙手 ERP" ? (
          <MiaoshouPage currentUser={currentUser} />
        ) : activeView === "Ozon 订单" ? (
          <OzonOrderCenter currentUser={currentUser} />
        ) : activeView === "伙伴协同" ? (
          <WarehouseCollaborationTasks currentUser={currentUser} />
        ) : activeView === "委外加工协同" ? (
          <PartnerCollaborationWorkspace taskType="production_order" />
        ) : activeView === "物料采购协同" ? (
          <PartnerCollaborationWorkspace taskType="purchase_order" />
        ) : activeView === "料体打样协同" ? (
          <PartnerCollaborationWorkspace taskType="sampling_task" sampleCategory="inner_material" />
        ) : activeView === "包材打样协同" ? (
          <PartnerCollaborationWorkspace taskType="sampling_task" sampleCategory="packaging" />
        ) : activeView === "海外仓协同" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载海外仓协同中心…</span></div>}><WarehouseCollaborationCenter currentUser={currentUser} /></React.Suspense>
        ) : activeView === "库存快照" ? (
          <InventorySnapshotPage
            inventorySnapshotPayload={inventorySnapshotPayload}
            onLoadInventorySnapshots={loadInventorySnapshots}
            onCaptureInventorySnapshot={handleCaptureInventorySnapshot}
            canManageActions={hasUserPermission(currentUser, "inventory_snapshot_manage")}
          />
        ) : activeView === "海外仓库存对账" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载海外仓对账台账…</span></div>}><OverseasInventoryReconciliationPage currentUser={currentUser} /></React.Suspense>
        ) : activeView === "滞销预警" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载滞销预警…</span></div>}>
            <SlowMovingRiskPage />
          </React.Suspense>
        ) : activeView === "仓库货值" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载仓库货值台账…</span></div>}><InventoryValuePage
            payload={inventoryValuePayload}
            loading={inventoryValueLoading}
            onLoad={loadInventoryValue}
            onImportCosts={async (rows) => {
              const result = await importInventoryValueCosts(rows);
              await loadInventoryValue({ ...inventoryValuePayload?.filters, period: inventoryValuePayload?.period });
              return result;
            }}
          /></React.Suspense>
        ) : activeView === "TikTok 商品日报" ? (
          <React.Suspense fallback={<div className="loading-screen">正在读取商品报表…</div>}>
            <TikTokProducts key={window.location.hash} {...dailyRoute().products} />
          </React.Suspense>
        ) : activeView === "店铺日报" ? (
          <ShopDailyReport filters={dailyRoute().filters} />
        ) : activeView === "店铺余额" ? (
          <React.Suspense fallback={<div className="loading-screen">正在读取店铺余额…</div>}><ShopWallet /></React.Suspense>
        ) : activeView === "店铺关联治理" ? (
          <ShopCenter key={currentUser.id} />
        ) : activeView === "店铺管理" ? (
          <ShopManagement key={currentUser.id} />
        ) : activeView === "经营贡献" ? (
          <PerformanceAnalysisPage key={permissionSignature}
            canViewDaily={canViewShopDaily(currentUser)}
            canReadRevenue={hasUserPermission(currentUser,"performance_revenue")}
            canReadCost={hasUserPermission(currentUser,"performance_cost")}
            canReconcile={hasUserPermission(currentUser, "inventory_reconciliation")}
            canViewProducts={hasUserPermission(currentUser, "product_view")}
            initialReason={dashboardReason}
            payload={performanceAnalyticsPayload}
            loading={performanceAnalyticsLoading}
            orderSyncJob={orderSyncJob}
            onLoad={loadPerformanceAnalytics}
            onSaveRates={async (rates) => {
              await updatePerformanceExchangeRates(rates);
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
            }}
            onSavePackagingRules={async (rules) => {
              await updatePerformancePackagingFeeRules(rules);
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
            }}
            onImportSupplementalCosts={async (rows, token) => {
              const result = await importPerformanceSupplementalProductCosts(rows, token);
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
              return result;
            }}
            onSyncRates={async () => {
              const result = await syncPerformanceExchangeRates();
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
              return result.sync;
            }}
            onSyncMiaoshou={async (range) => {
              const result = await syncMiaoshouPerformance(range);
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
              return result.sync;
            }}
            onChangeRevenueSource={async (source) => {
              await updatePerformanceRevenueSource(source);
              await loadPerformanceAnalytics(performanceAnalyticsPayload?.filters || {});
            }}
            onSyncOrders={() => handleOrderSync()}
            syncing={syncing}
            canSync={hasUserPermission(currentUser, "order_sync_run")}
          />
        ) : activeView === "复盘中心" ? (
          <ReviewCenter />
        ) : activeView === "俄罗斯仓月结" ? (
          <RuWarehouseMonthly key={currentUser.id} />
        ) : activeView === "订单分析" ? (
          <OrderAnalysisPage key={permissionSignature}
            payload={orderAnalysisPayload}
            onLoadOrderAnalysis={loadOrderAnalysis}
            onUpdateShopAlias={async (shopName, alias) => {
              await updateOrderShopAlias({ shopName, alias });
              await loadOrderAnalysis(orderAnalysisPayload?.filters ? {
                dateFrom: orderAnalysisPayload.filters.dateFrom,
                dateTo: orderAnalysisPayload.filters.dateTo,
                country: orderAnalysisPayload.filters.country,
                warehouseId: orderAnalysisPayload.filters.warehouseId,
                platform: orderAnalysisPayload.filters.platform,
                shopName: orderAnalysisPayload.filters.shopName,
                projectGroup: orderAnalysisPayload.filters.projectGroup,
                keyword: orderAnalysisPayload.filters.keyword,
                scope: orderAnalysisPayload.scope === "all" ? "all" : orderAnalysisPayload.scope === "russia" ? "russia" : "shenniu",
              } : { scope: "shenniu" });
            }}
            onSyncOrders={handleOrderSync}
            syncing={syncing}
            canSync={hasUserPermission(currentUser, "order_sync_run")}
            canManageSettings={hasUserPermission(currentUser, "order_analysis_manage")}
          />
        ) : activeView === "仓库授权" || activeView === "库存同步" ? (
          <WarehouseBoard
            mode={activeView === "库存同步" ? "inventory" : "authorization"}
            warehousePayload={warehousePayload}
            onSync={handleWarehouseSync}
            syncing={syncing}
            onCreate={handleCreateWarehouse}
            onUpdate={handleUpdateWarehouse}
            onDelete={handleDeleteWarehouse}
            onExport={handleExportWarehouses}
            onImport={handleImportWarehouses}
            onTest={handleTestWarehouse}
            canConfigure={canManage(currentUser) && hasUserPermission(currentUser, "warehouses")}
            canSync={hasUserPermission(currentUser, "inventory_sync_run")}
          />
        ) : activeView === "动销监控" ? (
          <MovementBoard
            key={permissionSignature}
            refresh={movementRefresh}
            onJob={setOrderSyncJob}
            orderSyncJob={orderSyncJob}
            initialWarehouse={movementWarehouseFilter}
            onSyncOrders={handleOrderSync}
            syncing={syncing}
            canSync={hasUserPermission(currentUser, "order_sync_run")}
            canExport={hasUserPermission(currentUser, "movement_export")}
            canDiagnose={hasUserPermission(currentUser, "movement_sync")}
            canCreateStockupDraft={hasUserPermission(currentUser, "stockup_workflow_manage")}
            onCreateStockupDraft={(item, snapshotAt) => {
              setStockupDraftSeed({
                sku: item.sku,
                productName: item.name,
                country: item.country,
                warehouseName: item.warehouseBreakdown?.[0]?.warehouseName || "",
                requestedQty: Math.max(0, item.replenishQty || 0),
                unit: item.unit || "件",
                reason: `${item.status}：${item.suggestion}`,
                snapshotAt,
              });
              handleViewChange("备货中心");
            }}
          />
        ) : activeView === "动销分析" ? (
          <MovementAnalysisPage key={permissionSignature}
            initialFilters={lastHistory.current}
            movementHistoryPayload={movementHistoryPayload}
            onLoadMovementHistory={loadMovementHistory}
            onCaptureMovementHistory={handleCaptureMovementHistory}
            canCapture={hasUserPermission(currentUser, "movement_sync")}
            canExport={hasUserPermission(currentUser, "movement_export")}
            canCompare={hasUserPermission(currentUser, "movement_inventory")}
          />
        ) : activeView === "备货中心" ? (
          <StockupCollaborationCenter user={currentUser} products={catalog} warehouses={warehousePayload?.warehouses || []} initialSection="requests" />
        ) : activeView === "备货建议" ? (
          <StockupCenter
            canViewCapital={["inventory_value", "movement", "movement_inventory", "movement_warehouse"]
              .every(permission => hasUserPermission(currentUser, permission))}
            pageMode="recommendations"
            stockupPayload={stockupPayload}
            workflowPayload={stockupWorkflowPayload}
            onRefreshWorkflow={loadStockupWorkflow}
            onSyncStockup={handleStockupSync}
            onDecision={handleStockupDecision}
            onCreatePlan={handleCreateStockupPlan}
            onUpdatePlanStatus={handleUpdateStockupPlanStatus}
            onLoadMoreInbound={(limit) => loadStockup({ inboundLimit: limit })}
            onOpenExecution={() => handleViewChange("供应链执行")}
            syncing={syncing}
            canManage={hasUserPermission(currentUser, "stockup_recommendations_manage")}
            draftSeed={stockupDraftSeed}
            onDraftSeedConsumed={() => setStockupDraftSeed(null)}
          />
        ) : activeView === "供应链执行" ? (
          <StockupCollaborationCenter user={currentUser} products={catalog} warehouses={warehousePayload?.warehouses || []} initialSection="execution" />
        ) : activeView === "物流与到仓" ? (
          <StockupCollaborationCenter user={currentUser} products={catalog} warehouses={warehousePayload?.warehouses || []} initialSection="logistics" />
        ) : activeView === "智能装柜" ? (
          <React.Suspense fallback={<div className="loading-screen"><LoaderCircle className="spinning" size={24} /><span>正在加载3D装柜工作台…</span></div>}><ContainerLoadingPage currentUser={currentUser} products={catalog} /></React.Suspense>
        ) : activeView === "成本结算" ? (
          <StockupCollaborationCenter user={currentUser} products={catalog} warehouses={warehousePayload?.warehouses || []} initialSection="costs" />
        ) : activeView === "月度成本" ? (
          <StockupCollaborationCenter user={currentUser} products={catalog} warehouses={warehousePayload?.warehouses || []} initialSection="report" />
        ) : activeView === "生产中心" ? (
          <ProductionCenter stockupPayload={stockupPayload} onRefresh={handleProductionRefresh} syncing={syncing} canRefresh={hasUserPermission(currentUser, "production_sync")} />
        ) : activeView === "业务链路" ? (
          <BusinessChainCenter user={currentUser} />
        ) : activeView === "企业微信通知" ? (
          <WecomNotificationCenter payload={wecomNotificationPayload} warehousePayload={warehousePayload} onRefresh={loadWecomNotifications} />
        ) : activeView === "采集中心" ? (
          <CollectorCenter />
        ) : activeView === "操作日志" ? (
          <AdminLogs payload={actionLogPayload} onRefresh={loadActionLog} canViewLoginAudit={currentUser.role === "admin"} canBlock={hasUserPermission(currentUser,"users")} />
        ) : activeView === "系统备份" ? (
          <SystemBackupPage />
        ) : activeView === "用户管理" ? (
          <UserManagement
            userPayload={userPayload}
            currentUserId={currentUser.id}
            warehousePayload={warehousePayload}
            canManageShopAccess={hasUserPermission(currentUser, "users") && hasUserPermission(currentUser, "performance_manage")}
            isAdmin={currentUser.role === "admin"}
            watermarkEnabled={reportWatermarkEnabled}
            onWatermarkChange={setReportWatermarkEnabled}
            onUserRenamed={(user) => {
              setCurrentUser((current) => current.id === user.id ? { ...current, displayName: user.displayName } : current);
            }}
          />
        ) : activeView === "协同组织与账号" ? (
          <CollaborationIdentityAdmin />
        ) : (
          <Dashboard
            currentUser={currentUser}
            products={catalog}
            payload={payload}
            stockupPayload={stockupPayload}
            wecomNotificationPayload={wecomNotificationPayload}
            internal={internal}
            totalInventory={totalInventory}
            totalOrders={totalOrders}
            salesAmount={salesAmount}
            riskCount={riskCount}
            summary={dashboardSummary}
            onOpenBudget={() => handleViewChange("备货建议")}
            onOpenRisk={reason => {
              setDashboardReason(reason);
              setPerformanceAnalyticsPayload(null);
              handleViewChange("经营贡献");
            }}
            onOpenMovement={() => handleViewChange("动销监控")}
            onOpenStockup={() => handleViewChange("备货中心")}
            onOpenWecom={() => handleViewChange("企业微信通知")}
            onOpenMovementWarehouse={(warehouseId) => {
              setMovementWarehouseFilter(warehouseId);
              handleViewChange("动销监控");
            }}
            syncing={syncing}
            onRefresh={() => void loadDashboardSummary()}
            resourceState={{ phase: dashboardBusy ? (dashboardSummary ? "refreshing" : "loading") : moduleErrors["#dashboard"] ? "error" : dashboardSummary ? "success" : "loading", error: moduleErrors["#dashboard"] || "" }}
            onOpenWarehouses={() => handleViewChange("仓库授权")}
          />
        )}
        </ModuleBoundary>
        </div>
        <ConfirmDialog request={confirmRequest} onClose={closeConfirm} />
        {canRenderActiveView && reportWatermarkEnabled && currentUser.username ? (
          <ReportWatermark view={activeView} username={currentUser.username} displayName={currentUser.displayName} />
        ) : null}
        <LegacyUiTranslator />
      </div>
    </ConfirmContext.Provider>
    </I18nProvider>
  );
}

function stockLabel(product: CatalogProduct) {
  if ((product.stockQty || 0) > 0) return `${formatNumber(product.stockQty || 0)} ${product.unit}`;
  if (product.dataGap === "warehouse_missing") return "仓库缺失";
  return "待 WMS";
}

function StockFact({ product }: { product: CatalogProduct }) {
  const details = product.warehouseBreakdown || [];
  return (
    <span className={`stock-fact ${details.length ? "has-tooltip" : ""}`}>
      <Boxes size={15} />
      {stockLabel(product)}
      {details.length ? (
        <span className="stock-tooltip">
          <strong>库存分布</strong>
          {details.map((detail) => (
            <small key={`${detail.warehouseId}-${detail.warehouseName}`}>
              {detail.warehouseName || detail.warehouseId}：可售 {formatNumber(detail.availableQty)}，锁定 {formatNumber(detail.lockedQty)}，在途 {formatNumber(detail.inTransitQty)}
            </small>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function LoginButton({
  onLogin,
  onSetupAdmin,
  standalone = false,
}: {
  onLogin: (input: { username: string; password: string }) => Promise<void>;
  onSetupAdmin: (input: { username: string; password: string; displayName?: string }) => Promise<void>;
  standalone?: boolean;
}) {
  const [open, setOpen] = React.useState(standalone);
  const [applicationOpen, setApplicationOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"account" | "setup">("account");
  const [setupRequired, setSetupRequired] = React.useState(false);
  const [setupChecked, setSetupChecked] = React.useState(false);
  const [username, setUsername] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [showSecret, setShowSecret] = React.useState(false);
  const [backgroundPlaying, setBackgroundPlaying] = React.useState(false);
  const firstFieldRef = React.useRef<HTMLInputElement>(null);
  const loginTriggerRef = React.useRef<HTMLButtonElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const glowRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSetupChecked(false);
    void fetchSetupStatus()
      .then((status) => {
        if (cancelled) return;
        setSetupRequired(status.setupRequired);
        if (status.setupRequired) setMode("setup");
        else setMode((current) => (current === "setup" ? "account" : current));
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : "初始化状态检查失败");
      })
      .finally(() => {
        if (!cancelled) setSetupChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && applicationOpen) setApplicationOpen(false);
      else if (event.key === "Escape" && !submitting && !standalone) setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, submitting, standalone, applicationOpen]);

  React.useEffect(() => {
    if (open && setupChecked) firstFieldRef.current?.focus();
  }, [open, setupChecked, mode]);

  React.useEffect(() => {
    setShowSecret(false);
  }, [mode, open]);

  React.useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    if (!video) return;
    void video.play().catch(() => {});
    return () => video.pause();
  }, [open]);

  // 鼠标互动：视差、柔光、浪花粒子与水波
  React.useEffect(() => {
    if (!open || !backgroundPlaying) return;
    const stage = stageRef.current;
    const video = videoRef.current;
    const glow = glowRef.current;
    const canvas = canvasRef.current;
    if (!stage || !video || !glow || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let lastRing = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, active: false };
    const spray: Array<{ x: number; y: number; vx: number; vy: number; r: number; a: number; life: number; max: number }> = [];
    const rings: Array<{ x: number; y: number; r: number; max: number; a: number }> = [];

    const makeSpray = () => ({
      x: Math.random() * width * 0.7,
      y: height * (0.74 + Math.random() * 0.28),
      vx: 0.5 + Math.random() * 1.1,
      vy: -(0.25 + Math.random() * 0.7),
      r: 0.6 + Math.random() * 1.6,
      a: 0.15 + Math.random() * 0.4,
      life: 0,
      max: 220 + Math.random() * 260,
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const addRing = (x: number, y: number, size: number) => {
      rings.push({ x, y, r: 6, max: size, a: 0.5 });
      if (rings.length > 40) rings.shift();
    };

    const onMove = (event: PointerEvent) => {
      pointer.tx = event.clientX;
      pointer.ty = event.clientY;
      pointer.active = true;
      glow.style.opacity = "1";
      const now = performance.now();
      if (event.clientY > height * 0.66 && now - lastRing > 130) {
        lastRing = now;
        addRing(event.clientX, event.clientY, 70 + Math.random() * 50);
      }
    };

    const onLeave = () => {
      pointer.active = false;
      glow.style.opacity = "0";
    };

    const onClick = (event: MouseEvent) => {
      if (event.clientY > height * 0.6) addRing(event.clientX, event.clientY, 170);
    };

    const frame = () => {
      pointer.x += (pointer.tx - pointer.x) * 0.07;
      pointer.y += (pointer.ty - pointer.y) * 0.07;
      if (pointer.active) {
        const nx = (pointer.x / width - 0.5) * 2;
        const ny = (pointer.y / height - 0.5) * 2;
        video.style.transform = `scale(1.04) translate3d(${(-nx * 16).toFixed(2)}px, ${(-ny * 10).toFixed(2)}px, 0)`;
        glow.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0)`;
      }
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < spray.length; i += 1) {
        const particle = spray[i];
        particle.life += 1;
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (pointer.active) {
          const dx = particle.x - pointer.x;
          const dy = particle.y - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < 130 && distance > 0.1) {
            particle.x += (dx / distance) * (130 - distance) * 0.045;
            particle.y += (dy / distance) * (130 - distance) * 0.045;
          }
        }
        const fade = Math.sin((particle.life / particle.max) * Math.PI);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(particle.a * fade).toFixed(3)})`;
        ctx.fill();
        if (particle.life >= particle.max || particle.y < -10 || particle.x > width + 10) spray[i] = makeSpray();
      }
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.r += (ring.max - ring.r) * 0.06;
        ring.a *= 0.965;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.34, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,255,255,${(ring.a * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (ring.a < 0.02) rings.splice(i, 1);
      }
      raf = window.requestAnimationFrame(frame);
    };

    resize();
    for (let i = 0; i < 46; i += 1) spray.push(makeSpray());
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    stage.addEventListener("click", onClick);
    raf = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("click", onClick);
      video.style.removeProperty("transform");
      glow.style.removeProperty("opacity");
      ctx.clearRect(0, 0, width, height);
    };
  }, [open, backgroundPlaying]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "setup") await onSetupAdmin({ username, password, displayName });
      else await onLogin({ username, password });
      setOpen(false);
      setUsername("");
      setDisplayName("");
      setPassword("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : mode === "setup" ? "初始化管理员失败" : "账号或密码不正确");
    } finally {
      setSubmitting(false);
    }
  }

  function toggleBackgroundVideo() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setBackgroundPlaying(false));
    else video.pause();
  }

  const canSubmit = setupChecked && !submitting && Boolean(username.trim() && password);

  function handleLoginPageKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const application = event.currentTarget.querySelector('[aria-label="申请分销账号"]');
    const focusScope = application || event.currentTarget;
    const focusable = Array.from(focusScope.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
    )).filter((element) => element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (application && !application.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="login-wrap">
      {!standalone && <button ref={loginTriggerRef} className="ghost-button" onClick={() => { setBackgroundPlaying(false); setOpen(true); }}>
        <Lock size={16} />
        登录
      </button>}
      {open ? (
        <section className="login-screen" role="dialog" aria-modal="true" aria-labelledby="login-page-title" onKeyDown={handleLoginPageKeyDown}>
          <div className="login-stage" ref={stageRef} aria-hidden="true">
            <video
              className="login-stage-video"
              ref={videoRef}
              src={loginBackgroundVideoUrl}
              poster={loginBackgroundPosterUrl}
              autoPlay
              muted
              loop
              playsInline
              onPlay={() => setBackgroundPlaying(true)}
              onPause={() => setBackgroundPlaying(false)}
              onError={() => setBackgroundPlaying(false)}
            />
            <div className="login-stage-glow" ref={glowRef} />
            <canvas ref={canvasRef} />
            <div className="login-stage-scrim" />
          </div>

          <aside className="login-panel">
            {!standalone && <button className="login-close-button" type="button" onClick={() => { setOpen(false); window.setTimeout(() => loginTriggerRef.current?.focus(), 0); }} aria-label="关闭登录页面" disabled={submitting}>
              <X size={18} />
            </button>}

            <header className="login-brand">
              <img src="/tongzhou-logo.png" alt="同舟跨境" />
              <div>
                <strong>同舟供应链</strong>
                <span>TONGZHOU SUPPLY CENTER</span>
              </div>
            </header>

            <form className="login-page-form" onSubmit={submit}>
              <p className="login-kicker">SECURE ACCESS</p>
              <h1 id="login-page-title">欢迎登船</h1>
              <p className="login-page-intro">
                {mode === "setup"
                  ? "创建首位管理员，开启同舟供应链协作空间。"
                  : "进入同舟供应链数智化系统，继续今天的协作。"}
              </p>

              {setupRequired ? <p className="login-setup-note">初始化管理员</p> : null}

              {!setupChecked ? <div className="login-page-status" role="status"><RefreshCw size={15} /> 正在检查系统状态...</div> : null}

              <div className="login-fields">
                {mode === "setup" ? (
                  <>
                    <label><span>管理员账号</span><span className="login-input-box"><input ref={firstFieldRef} value={username} onChange={(event) => setUsername(event.target.value)} placeholder="请输入管理员账号" autoComplete="username" /></span></label>
                    <label><span>显示名称</span><span className="login-input-box"><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="团队成员如何称呼你" autoComplete="name" /></span></label>
                    <label><span>管理员密码</span><span className="login-input-box has-toggle"><input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 8 位" type={showSecret ? "text" : "password"} autoComplete="new-password" /><button className="login-toggle" type="button" onClick={() => setShowSecret((value) => !value)}>{showSecret ? "隐藏" : "显示"}</button></span></label>
                  </>
                ) : (
                  <>
                    <label><span>账号</span><span className="login-input-box"><input ref={firstFieldRef} value={username} onChange={(event) => setUsername(event.target.value)} placeholder="请输入账号" autoComplete="username" /></span></label>
                    <label><span>密码</span><span className="login-input-box has-toggle"><input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="请输入密码" type={showSecret ? "text" : "password"} autoComplete="current-password" /><button className="login-toggle" type="button" onClick={() => setShowSecret((value) => !value)}>{showSecret ? "隐藏" : "显示"}</button></span></label>
                  </>
                )}
              </div>

              {mode === "setup" ? <p className="login-setup-note">初始化仅在没有启用管理员时开放，完成后入口将自动关闭。</p> : null}
              {error ? <div className="login-page-error" role="alert"><AlertTriangle size={16} /> {error}</div> : null}

              <button className="login-submit-button" disabled={!canSubmit}>
                <span>{submitting ? "正在验证..." : mode === "setup" ? "创建账号并启航" : "进入协作空间"}</span>
                {submitting ? <RefreshCw className="spin" size={18} /> : <ArrowUpRight size={18} />}
              </button>

              <p className="login-trust-note"><ShieldCheck size={15} /><span>登录信息仅用于本系统身份验证，传输过程受安全保护。</span></p>
            </form>

            <div className="login-panel-foot">
              <span>© 2026 同舟供应链</span>
              {standalone && mode === "account" ? <button type="button" className="login-application-link" onClick={() => setApplicationOpen(true)}>申请分销账号</button> : <span>与世界一起，向前航行</span>}
            </div>
          </aside>

          <button
            className="login-video-toggle"
            type="button"
            onClick={toggleBackgroundVideo}
            aria-label={backgroundPlaying ? "暂停背景视频" : "播放背景视频"}
            title={backgroundPlaying ? "暂停背景视频" : "播放背景视频"}
          >
            {backgroundPlaying ? <Pause size={17} /> : <Play size={17} />}
          </button>
          {applicationOpen && <DistributorApplicationModal onClose={() => setApplicationOpen(false)} />}
        </section>
      ) : null}
    </div>
  );
}

function Sidebar({
  activeView,
  currentUser,
  collapsed,
  onChange,
  onClose,
  onToggleCollapse,
  open,
}: {
  activeView: string;
  currentUser: AuthUser;
  collapsed: boolean;
  onChange: (view: string) => void;
  onClose: () => void;
  onToggleCollapse: () => void;
  open: boolean;
}) {
  const { t } = useI18n();
  const items = visibleNavItems(currentUser);
  const [expandedGroups, setExpandedGroups] = React.useState<string[]>([]);
  const dailyAllowed = canViewShopDaily(currentUser);
  const [dailyOpen,showDaily]=React.useState(false);
  React.useEffect(()=>{
    const update = () => {
      const [path, query] = window.location.hash.split("?");
      showDaily(path === "#performance" && new URLSearchParams(query).get("tab") === "daily");
    };
    update();
    window.addEventListener("hashchange",update);
    return ()=>window.removeEventListener("hashchange",update);
  },[]);
  const activeSectionId = items.find((item) => item.label === activeView)?.section || "";
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const activeItemRef = React.useRef<HTMLButtonElement | null>(null);
  const [collapsedSections, setCollapsedSections] = React.useState<Set<string>>(() => new Set(
    navSections.map((section) => section.id).filter((sectionId) => sectionId !== activeSectionId),
  ));

  React.useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeView, open]);

  React.useEffect(() => {
    if (!activeSectionId) return;
    setCollapsedSections((current) => {
      if (!current.has(activeSectionId)) return current;
      const next = new Set(current);
      next.delete(activeSectionId);
      return next;
    });
  }, [activeSectionId]);

  function toggleSection(sectionId: string) {
    setCollapsedSections((current) => {
      const next = new Set(current);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }

  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark">
            <img src="/tongzhou-logo.png" alt="同舟跨境" />
          </div>
          <div>
            <strong>同舟供应链</strong>
            <span>Supply Center</span>
          </div>
          <button className="icon-button close-nav" onClick={onClose} aria-label="关闭导航">
            <X size={18} />
          </button>
          <button
            className="icon-button sidebar-collapse-button"
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
          >
            <CollapseIcon size={18} />
          </button>
        </div>
        <div className="sidebar-scroll-region">
          <nav aria-label="主导航">
            {currentUser.role!=="guest" && <button type="button" className={"lp-home-link "+(activeView==="我的工作台"?"active":"")} title="我的工作台" onClick={()=>onChange("我的工作台")}><Home size={18}/><span className="nav-label-wrap">{t("我的工作台")}</span></button>}
            {navSections.map((section) => {
              const sectionItems = items.filter(item=>item.section===section.id && item.hash!=="#home");
              if (!sectionItems.length) return null;
              const extra = sectionItems.filter(item => secondaryRoutes.has(item.hash) && item.label !== activeView);
              const fold = !collapsed && sectionItems.length > 4 && extra.length > 0 && sectionItems.length - extra.length >= 3;
              const expanded = expandedGroups.includes(section.id);
              const shownItems = fold && !expanded ? sectionItems.filter(item => !extra.includes(item)) : sectionItems;
              const standalone = section.id === "workbench" && sectionItems.length === 1;
              const sectionCollapsed = !standalone && collapsedSections.has(section.id);
              return (
                <section className="sidebar-nav-section" key={section.id}>
                  {!standalone && (
                  <button
                    className="nav-section-toggle"
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={!sectionCollapsed}
                  >
                    <span>{t(section.label)}</span>
                    <span className="nav-section-meta">
                      {sectionItems.length}
                      <ChevronDown size={13} className={sectionCollapsed ? "section-collapsed" : ""} />
                    </span>
                  </button>
                  )}
                  <div className={`sidebar-nav-items ${sectionCollapsed ? "is-collapsed" : ""}`}>
                    {shownItems.map((item) => {
                      const Icon = item.icon;
                      const daily = item.hash === "#shop-daily";
                      const active = daily ? activeView === item.label || (activeView === "经营贡献" && dailyAllowed && dailyOpen) :
                        activeView===item.label && !(item.hash==="#performance" && dailyAllowed && dailyOpen);
                      return (
                        <button
                          key={item.label}
                          ref={active ? activeItemRef : undefined}
                          className={active ? "active" : ""}
                          onClick={() => onChange(item.label)}
                          title={collapsed ? t(navigationDisplayLabel(item.label)) : undefined}
                        >
                          <Icon size={18} />
                          <span className="nav-label-wrap">
                            {item.beta ? <small>Beta</small> : null}
                            <span>{t(navigationDisplayLabel(item.label))}</span>
                          </span>
                        </button>
                      );
                    })}
                    {fold && (
                      <button type="button" className="lp-more" aria-expanded={expanded}
                        aria-label={t(section.label) + (expanded ? t("收起更多") : t("查看更多"))}
                        title={extra.map(item => t(navigationDisplayLabel(item.label))).join(" · ")}
                        onClick={() => setExpandedGroups(groups => expanded
                          ? groups.filter(id => id !== section.id) : [...groups, section.id])}>
                        <ChevronDown size={15} />
                        <span>{expanded ? t("收起更多") : t("更多") + " · " + extra.length}</span>
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </nav>
          <div className="integration-card">
            <p>同舟供应链</p>
            <strong>{t("同舟供应链数智化系统")}</strong>
            <span>{t("产品 · 仓库 · 备货协同")}</span>
          </div>
        </div>
      </aside>
      {open ? <button className="scrim" onClick={onClose} aria-label="关闭导航" /> : null}
    </>
  );
}

function Dashboard({
  onOpenBudget,
  onOpenRisk,
  currentUser,
  products,
  payload,
  stockupPayload,
  wecomNotificationPayload,
  internal,
  totalInventory,
  totalOrders,
  salesAmount,
  riskCount,
  summary,
  onOpenMovement,
  onOpenStockup,
  onOpenWecom,
  onOpenMovementWarehouse,
  onOpenWarehouses,
  onRefresh,
  syncing,
  resourceState,
}: {
  currentUser: AuthUser;
  products: CatalogProduct[];
  payload: ProductPayload | null;
  stockupPayload: StockupPayload | null;
  wecomNotificationPayload: WecomNotificationPayload | null;
  internal: boolean;
  totalInventory: number;
  totalOrders: number;
  salesAmount: number;
  riskCount: number;
  onOpenBudget: () => void;
  onOpenRisk: (reason: string) => void;
  summary: DashboardSummaryPayload | null;
  onOpenMovement: () => void;
  onOpenStockup: () => void;
  onOpenWecom: () => void;
  onOpenMovementWarehouse: (warehouseId: string) => void;
  onOpenWarehouses: () => void;
  onRefresh: () => void;
  syncing: boolean;
  resourceState: CoreResourceState;
}) {
  const [diagnosticsOpen, setDiagnosticsOpen] = React.useState(false);
  const [heatmapPeriod, setHeatmapPeriod] = React.useState<HeatmapPeriod>("day");
  const [attentionCopyMessage, setAttentionCopyMessage] = React.useState("");
  const dataHealth = summary?.sync.dataHealth;
  const dashboardDataComplete = summary?.dataContext?.completeness === "complete";
  const dashboardMetric = (value: number) => dashboardDataComplete || value !== 0 ? formatNumber(value) : "—";
  const salesDisplay = summary?.counts.salesAmount90Display;
  const salesMetricValue = salesDisplay?.displayMode === "single" && salesDisplay.displayValue !== null
    ? dashboardDataComplete || salesDisplay.displayValue !== 0 ? formatCurrencyAmount(salesDisplay.displayValue, salesDisplay.displayCurrency) : "—"
    : salesDisplay?.displayMode === "multiple"
      ? `${salesDisplay.currencyCount} 种币种`
      : "未提供";
  const salesMetricNote = salesDisplay?.amountsByCurrency?.length
    ? `${salesDisplay.amountsByCurrency.slice(0, 3).map((item) => formatCurrencyAmount(item.amount, item.currency)).join(" · ")}${salesDisplay.excludedLines ? ` · ${formatNumber(salesDisplay.excludedLines)} 条未纳入` : ""}`
    : `${dashboardMetric(summary?.counts.orderCount90 ?? 0)} 条出库明细，金额口径待补齐`;
  const staleSources = [
    { label: "产品", value: summary?.sync.productsSyncedAt },
    { label: "库存", value: summary?.sync.inventorySyncedAt },
    { label: "订单", value: summary?.sync.orderSyncedAt },
  ].filter((item) => {
    const age = daysSince(item.value);
    return age === null || age >= 2;
  });
  const catalogSkuCount = summary?.counts.visibleCatalog ?? payload?.counts.catalog ?? products.length;
  const movementSkuCount = summary?.counts.movementSku ?? 0;
  const warehouseOnlySkuCount = summary?.counts.warehouseOnlySku ?? 0;
  const riskReady = hasUserPermission(currentUser, "movement") && hasUserPermission(currentUser, "movement_inventory") &&
    Boolean(summary?.sync.orderSyncedAt && summary?.sync.inventorySyncedAt);
  const failedWarehouses = summary?.sync.failedWarehouses ?? [];
  const inventoryIssueWarehouses = (summary?.warehouses ?? []).filter(warehouse => !warehouse.dataState?.inventory.complete);
  const scheduler = summary?.sync.scheduler;
  const schedulerTasks = scheduler?.tasks ?? [];
  const schedulerTask = (id: string) => schedulerTasks.find((task) => task.id === id);
  const schedulerFailedTasks = schedulerTasks.filter((task) => task.enabled && task.status === "failed");
  const nextScheduledTask = schedulerTasks
    .filter((task) => task.enabled && task.nextRunAt)
    .sort((left, right) => new Date(left.nextRunAt).getTime() - new Date(right.nextRunAt).getTime())[0];
  const nextAutoSync = nextScheduledTask?.running
    ? `${nextScheduledTask.label}更新中`
    : nextScheduledTask?.nextRunAt
      ? formatDateTime(nextScheduledTask.nextRunAt)
      : nextAutoSyncText(summary?.sync.lastAutoSyncAt, summary?.sync.autoSyncIntervalMs);
  const taskNextText = (id: string) => {
    const task = schedulerTask(id);
    if (!task?.enabled) return "未启用";
    if (task.running) return "更新中";
    return task.nextRunAt ? formatDateTime(task.nextRunAt) : "等待调度";
  };
  const todayOrderNote = !summary?.sync.orderSyncedAt
    ? "订单未同步，不能判断是否真实为 0"
    : failedWarehouses.length
      ? `${failedWarehouses.length} 个仓库订单失败，今日订单可能不完整`
      : !dashboardDataComplete ? "按已同步明细统计，覆盖不完整"
      : totalOrders === 0
        ? "订单链路已同步，今日暂无出库"
        : "今日 WMS 出库明细已同步";
  const syncHealthRows = [
    {
      id: "products",
      label: "产品目录",
      last: summary?.sync.productsSyncedAt,
      status: payload?.warning ? "有提醒" : summary?.sync.productsSyncedAt ? "正常" : "待同步",
      tone: payload?.warning || !summary?.sync.productsSyncedAt ? "warning" : "good",
      reason: payload?.warning || (summary?.sync.productsSyncedAt ? "产品库缓存可用于当前页面。" : "尚未完成产品目录同步。"),
      next: taskNextText("products"),
    },
    {
      id: "inventory",
      label: "仓库库存",
      last: summary?.sync.inventorySyncedAt,
      status: inventoryIssueWarehouses.length ? `${inventoryIssueWarehouses.length} 仓需检查` : summary?.sync.inventorySyncedAt ? "正常" : "待同步",
      tone: inventoryIssueWarehouses.length || !summary?.sync.inventorySyncedAt ? "warning" : "good",
      reason: inventoryIssueWarehouses.length
        ? inventoryIssueWarehouses.slice(0, 3).map((warehouse) => `${warehouse.name}${warehouse.message ? `：${warehouse.message}` : ""}`).join("；")
        : summary?.sync.inventorySyncedAt ? "库存快照已生成。" : "尚未完成仓库库存同步。",
      next: taskNextText("warehouse-inventory"),
    },
    {
      id: "orders",
      label: "订单出库",
      last: summary?.sync.orderSyncedAt,
      status: failedWarehouses.length ? `${failedWarehouses.length} 仓失败` : summary?.sync.orderSyncedAt ? "正常" : "待同步",
      tone: failedWarehouses.length || !summary?.sync.orderSyncedAt ? "warning" : "good",
      reason: failedWarehouses.length
        ? failedWarehouses.slice(0, 3).map((warehouse) => `${warehouse.warehouseId}${warehouse.message ? `：${warehouse.message}` : ""}`).join("；")
        : todayOrderNote,
      next: taskNextText("warehouse-orders"),
    },
    {
      id: "scheduler",
      label: "后台自动更新",
      last: schedulerTasks.map((task) => task.lastSuccessAt).filter(Boolean).sort().at(-1) || "",
      status: !scheduler?.enabled ? "未运行" : schedulerFailedTasks.length ? `${schedulerFailedTasks.length} 项待重试` : scheduler.counts.running ? `${scheduler.counts.running} 项更新中` : "错峰运行中",
      tone: !scheduler?.enabled || schedulerFailedTasks.length ? "warning" : "good",
      reason: schedulerFailedTasks.length
        ? `${schedulerFailedTasks.slice(0, 2).map((task) => `${task.label}：${task.lastError || "等待自动重试"}`).join("；")}。已有快照不会被清空。`
        : `${scheduler?.counts.tasks ?? 0} 项数据按不同周期自动更新，页面只读取已准备好的快照。`,
      next: nextAutoSync,
    },
  ];
  const wecomRobots = wecomNotificationPayload?.robots ?? [];
  const enabledWecomRobots = wecomRobots.filter((robot) => robot.enabled);
  const enabledWecomSchedules = (wecomNotificationPayload?.schedules ?? []).filter((schedule) => schedule.enabled);
  const enabledWecomScenes = Object.entries(wecomNotificationPayload?.scenes ?? {})
    .filter(([, scene]) => scene.enabled);
  const wecomErrors = [
    ...wecomRobots.filter((robot) => robot.lastError).map((robot) => `${robot.name}：${robot.lastError}`),
    ...(wecomNotificationPayload?.schedules ?? []).filter((schedule) => schedule.lastError).map((schedule) => `${schedule.name}：${schedule.lastError}`),
  ];
  const wecomHealthTone = !enabledWecomRobots.length || wecomErrors.length ? "warning" : enabledWecomSchedules.length || enabledWecomScenes.length ? "good" : "warning";
  const wecomHealthLabel = !wecomRobots.length
    ? "未配置机器人"
    : !enabledWecomRobots.length
      ? "机器人已停用"
      : wecomErrors.length
        ? `${wecomErrors.length} 个错误`
        : enabledWecomSchedules.length || enabledWecomScenes.length
          ? "通知可用"
          : "未启用推送";
  const wecomSceneLabels: Record<string, string> = {
    stockupRecommendation: "备货建议",
    inventorySnapshot: "库存快照",
    qualificationExpiry: "资质过期",
  };
  const enabledWecomSceneText = enabledWecomScenes.length
    ? enabledWecomScenes.map(([key]) => wecomSceneLabels[key] || key).join("、")
    : "未启用场景推送";
  const wecomHealthDetail = wecomErrors.length
    ? wecomErrors.slice(0, 2).join("；")
    : enabledWecomRobots.length
      ? `启用机器人 ${formatNumber(enabledWecomRobots.length)} 个，定时 ${formatNumber(enabledWecomSchedules.length)} 个，场景：${enabledWecomSceneText}。`
      : "企业微信通知尚未形成主动推送能力，备货、库存快照和资质过期仍需要人工进系统查看。";
  const diagnosticIssues = (summary?.movementDiagnostics ?? [])
    .filter((item) => item.reason !== "ok" && item.reason !== "ok_with_sku_fallback")
    .sort((a, b) => Number(b.failed) - Number(a.failed) || Number(!b.hasCredentials) - Number(!a.hasCredentials) || b.unmatchedOrderRows - a.unmatchedOrderRows);
  const staleDetail = staleSources.map((item) => `${item.label} ${syncAgeText(item.value)}`).join("、");
  const showRisk = ["dashboard", "performance_analysis", "performance_revenue", "performance_cost", "performance_profit"]
    .every(permission => hasUserPermission(currentUser, permission));
  const { risk, retry } = useDashboardRisk(showRisk, summary);
  const [expanded, setExpanded] = React.useState(false);
  const [urgentOnly, setUrgentOnly] = React.useState(false);
  const attentionItems = [
    ...(showRisk && risk.state === "ready" && risk.missing > 0 ? [{
      id: "missing-profit",
      tone: "danger" as const,
      title: "利润计算缺少资料",
      metric: `${formatNumber(risk.missing)} 行`,
      detail: `近 90 天有 ${formatNumber(risk.missingCost)} 行缺产品成本。请核对成本、汇率和费用后再判断盈亏。`,
      actionLabel: "校对资料",
      onAction: () => onOpenRisk(risk.missingCost ? "缺产品成本" : "待补资料"),
    }] : []),
    ...(showRisk && risk.state === "ready" && risk.negative > 0 ? [{
      id: "negative-profit",
      tone: "warning" as const,
      title: "亏损订单行待复核",
      metric: `${formatNumber(risk.negative)} 行`,
      detail: `近 90 天贡献亏损 ${formatNumber(risk.contributionLoss)} 行，毛利亏损 ${formatNumber(risk.grossLoss)} 行。仅统计资料齐全的明细。`,
      actionLabel: "复核亏损",
      onAction: () => onOpenRisk(risk.contributionLoss ? "贡献亏损" : "毛利亏损"),
    }] : []),
    ...(summary?.activity?.invalidDates ? [{
      id: "invalid-dates",
      tone: "warning" as const,
      title: "出库日期待核对",
      metric: `${formatNumber(summary.activity.invalidDates)} 行`,
      detail: "日期缺失或无效的明细已从出库趋势和金额中排除。",
      actionLabel: "查看动销",
      onAction: onOpenMovement,
    }] : []),
    ...(staleSources.length ? [{
      id: "stale-data",
      tone: "danger" as const,
      title: "数据新鲜度需确认",
      metric: `${staleSources.length} 项`,
      detail: `${staleDetail}。用于备货或经营复盘前建议先完成同步。`,
      actionLabel: "去同步",
      onAction: onOpenWarehouses,
    }] : []),
    ...(failedWarehouses.length ? [{
      id: "warehouse-sync-failed",
      tone: "danger" as const,
      title: "仓库订单同步失败",
      metric: `${failedWarehouses.length} 仓`,
      detail: failedWarehouses.slice(0, 3).map((item) => `${item.warehouseId}${item.message ? `：${item.message}` : ""}`).join("；"),
      actionLabel: "查仓库",
      onAction: onOpenWarehouses,
    }] : []),
    ...diagnosticIssues.map((item) => ({
      id: `movement-${item.warehouseId}`,
      tone: item.failed || !item.hasCredentials ? "danger" as const : "warning" as const,
      title: `${item.warehouseName} 动销诊断`,
      metric: item.reasonLabel,
      detail: `库存 SKU ${formatNumber(item.inventorySku)}，近 90 天订单 ${formatNumber(item.recentOrderRows)}，已匹配订单 ${formatNumber(item.matchedOrderRows)}。`,
      actionLabel: "看动销",
      onAction: () => onOpenMovementWarehouse(item.warehouseId),
    })),
    ...((stockupPayload?.counts.recommendations ?? 0) > 0 ? [{
      id: "stockup-recommendations",
      tone: "warning" as const,
      title: "备货建议待处理",
      metric: `${formatNumber(stockupPayload?.counts.recommendations ?? 0)} SKU`,
      detail: `净建议备货 ${formatNumber(stockupPayload?.counts.netRecommendedQty ?? 0)}，请确认采纳、放弃或创建备货计划。`,
      actionLabel: "处理备货",
      onAction: onOpenStockup,
    }] : []),
    ...((stockupPayload?.counts.acceptedRecommendations ?? 0) > (stockupPayload?.counts.openStockupPlans ?? 0) ? [{
      id: "accepted-without-plan",
      tone: "warning" as const,
      title: "已采纳建议待建计划",
      metric: `${formatNumber((stockupPayload?.counts.acceptedRecommendations ?? 0) - (stockupPayload?.counts.openStockupPlans ?? 0))} 条`,
      detail: "已采纳的备货建议需要继续落到采购或委外计划，避免只停留在页面状态。",
      actionLabel: "建计划",
      onAction: onOpenStockup,
    }] : []),
    ...(hasUserPermission(currentUser, "notifications") && wecomNotificationPayload && wecomHealthTone === "warning" ? [{
      id: "wecom-health",
      tone: "warning" as const,
      title: "企业微信通知需配置",
      metric: wecomHealthLabel,
      detail: wecomHealthDetail,
      actionLabel: "配通知",
      onAction: onOpenWecom,
    }] : []),
    ...(warehouseOnlySkuCount > 0 ? [{
      id: "warehouse-only-sku",
      tone: "warning" as const,
      title: "仓库孤儿 SKU 待治理",
      metric: `${formatNumber(warehouseOnlySkuCount)} SKU`,
      detail: "仓库有库存但产品库未建档，需补齐产品档案或确认 SKU 映射。",
      actionLabel: "看明细",
      onAction: onOpenMovement,
    }] : []),
  ].sort((a, b) => Number(b.tone === "danger") - Number(a.tone === "danger"));
  const urgent = attentionItems.filter(item => item.tone === "danger");
  const selectedItems = urgentOnly ? urgent : attentionItems;
  const shownItems = expanded ? selectedItems : selectedItems.slice(0, 6);
  const riskPending = showRisk && risk.state !== "ready";
  const emptyQueueText = resourceState.phase === "loading" ? "正在读取待办"
    : resourceState.phase === "error" ? "待办数据可能不完整"
    : riskPending ? "利润风险待确认" : "当前可见范围内暂无待办";

  function attentionQueueText() {
    if (!attentionItems.length) return "今日需要处理：暂无阻断项，继续巡检备货建议、同步健康度和动销风险。";
    return [
      `今日需要处理：${formatNumber(attentionItems.length)} 项`,
      "",
      ...attentionItems.map((item, index) => [
        `${index + 1}. ${item.title}｜${item.metric}`,
        `优先级：${item.tone === "danger" ? "高" : "中"}`,
        `详情：${item.detail}`,
        `动作：${item.actionLabel}`,
      ].join("\n")),
    ].join("\n");
  }

  async function copyAttentionQueue() {
    await copyText(attentionQueueText());
    setAttentionCopyMessage(`已复制 ${formatNumber(attentionItems.length)} 项首页待办`);
    window.setTimeout(() => setAttentionCopyMessage(""), 1800);
  }

  function downloadAttentionQueueCsv() {
    const rows = [
      ["标题", "指标", "优先级", "详情", "动作"],
      ...attentionItems.map((item) => [
        item.title,
        item.metric,
        item.tone === "danger" ? "高" : "中",
        item.detail,
        item.actionLabel,
      ]),
    ];
    downloadTextFile(`tongzhou-dashboard-action-queue-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(value => csvCell(/^\s*[=+@-]/.test(value) ? "'" + value : value)).join(",")).join("\n"), "text/csv;charset=utf-8");
    setAttentionCopyMessage("已下载首页待办 CSV");
    window.setTimeout(() => setAttentionCopyMessage(""), 1800);
  }

  const riskBreakdown = [
    { id: "stockout", label: "缺货", detail: "有销量但可售为 0", value: summary?.counts.stockout ?? 0, tone: "danger" },
    { id: "replenish", label: "补货预警", detail: "可售天数低于补货周期", value: summary?.counts.replenish ?? 0, tone: "warning" },
    { id: "slow", label: "慢销 / 滞销", detail: "库存覆盖过高或无销量", value: (summary?.counts.slow ?? 0) + (summary?.counts.stagnant ?? 0), tone: "muted" },
    { id: "warehouse-only", label: "仓库未建档", detail: "仓库有库存但产品库缺失", value: warehouseOnlySkuCount, tone: "blue" },
  ];
  const priorityProducts = products.filter((product) => product.alert !== "健康").slice(0, 6);

  if (resourceState.error && !summary) {
    return <main className="dashboard-grid dashboard-overview"><DataContextBar error={resourceState.error} onRetry={onRefresh} /></main>;
  }
  if (resourceState.phase === "loading" && !summary) {
    return <main className="dashboard-grid dashboard-overview"><DataContextBar loading /><ResourceBoundary loading hasData={false}><span /></ResourceBoundary></main>;
  }

  return (
    <main className="dashboard-grid dashboard-overview">
      <DataContextBar onRetry={onRefresh} context={summary?.dataContext} loading={resourceState.phase === "loading"} refreshing={resourceState.phase === "refreshing"} error={resourceState.error} />
      <section className="dashboard-command-center" aria-labelledby="dashboard-command-title">
        <div className="dashboard-command-grid" aria-hidden="true" />
        <header className="dashboard-command-header">
          <WelcomeCaptain>
            <div className="dashboard-command-copy">
              <p className="dashboard-command-kicker">
                <span>快照</span>
                <time>{summary?.generatedAt ? formatDateTime(summary.generatedAt) : "等待数据同步"}</time>
              </p>
              <h2 id="dashboard-command-title">欢迎回来，{currentUser.displayName || currentUser.username || currentUser.roleLabel}。</h2>
              <p>{attentionItems.length ? `有 ${attentionItems.length} 项提醒，优先核对数据完整性。` : emptyQueueText}</p>
            </div>
          </WelcomeCaptain>
          <div className="dashboard-command-actions">
            <button
              className={`dashboard-health-signal ${dataHealth?.complete ? "good" : dataHealth?.code === "failed" ? "danger" : "warning"}`}
              type="button"
              onClick={onOpenWarehouses}
            >
              <span className="dashboard-health-dot" />
              <span className="dashboard-health-copy">
                <strong>{dataHealth?.label || "等待数据状态"}{dataHealth ? ` · ${formatNumber(dataHealth.completeCount)}/${formatNumber(dataHealth.warehouseCount)} 仓` : ""}</strong>
                <small>更新于 <time>{summary?.generatedAt ? new Date(summary.generatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "--:--"}</time></small>
              </span>
              {attentionItems.length ? <em>{formatNumber(attentionItems.length)} 项提示</em> : null}
            </button>
            <button className="dashboard-sync-action" type="button" onClick={onRefresh} disabled={syncing || resourceState.phase === "refreshing"}>
              <RefreshCw size={16} className={resourceState.phase === "refreshing" ? "spinning" : ""} />
              刷新总览
            </button>
          </div>
        </header>

        <section className="metric-strip dashboard-command-metrics" aria-label="经营核心指标">
          <Metric title="已建档可售库存" value={summary && hasUserPermission(currentUser, "inventory") ? dashboardMetric(totalInventory) : "—"} note={summary ? `${formatNumber(catalogSkuCount)} 个可见商品 · 不含未建档` : "等待库存口径"} icon={Boxes} tone="blue" />
          <Metric title="今日出库明细（行）" value={summary ? dashboardMetric(totalOrders) : "—"} note={summary ? todayOrderNote : "等待订单口径"} icon={PackageCheck} tone="green" />
          <article className="metric-card orange dashboard-sales-metric">
            <div className="metric-icon"><Coins size={20} /></div>
            <span>近 90 天订单金额</span>
            {salesDisplay?.displayMode === "multiple" && salesDisplay.amountsByCurrency?.length ? (
              <div className="dashboard-currency-list">
                {salesDisplay.amountsByCurrency.slice(0, 3).map((item) => (
                  <div key={item.currency}><small>{item.currency}</small><strong>{formatCurrencyAmount(item.amount, item.currency).replace(`${item.currency} `, "")}</strong></div>
                ))}
              </div>
            ) : <strong>{summary ? salesMetricValue : "—"}</strong>}
            <small>{salesDisplay?.excludedLines ? `${formatNumber(salesDisplay.excludedLines)} 行金额未纳入统计` : salesMetricNote}</small>
          </article>
          <Metric title="风险 SKU × 国家" value={riskReady ? dashboardMetric(riskCount) : "—"} note={riskReady ? `缺货 ${dashboardMetric(summary?.counts.stockout ?? 0)} · 补货预警 ${dashboardMetric(summary?.counts.replenish ?? 0)}` : "暂无可用风险统计"} icon={AlertTriangle} tone="red" />
        </section>
      </section>

      {showRisk && summary && <RiskStrip risk={risk} retry={retry} open={onOpenRisk} />}
      {summary && ["stockup_recommendations_view", "inventory_value", "movement", "movement_inventory", "movement_warehouse"]
        .every(permission => hasUserPermission(currentUser, permission)) &&
        <DecisionBoard key={JSON.stringify([currentUser.username, summary.generatedAt, summary.dataContext?.scopeKey])}
          openBudget={onOpenBudget} openRisk={onOpenRisk} risk={showRisk ? risk : null} />}
      {summary?.activity && <OutboundTrend activity={summary.activity} synced={Boolean(summary.sync.orderSyncedAt)} complete={dashboardDataComplete} />}
      <GlobalMarketClock snapshot={summary?.marketSnapshot} />

      {staleSources.length ? (
        <section className="notice danger data-freshness-notice">
          <strong>数据可能已过期</strong>
          <span>
            {staleSources.map((item) => `${item.label} ${syncAgeText(item.value)}`).join("、")}。请先同步后再用于备货、补货或经营复盘判断。
          </span>
        </section>
      ) : null}

      <section className="panel attention-panel" id="dashboard-attention">
        <div className="panel-heading dashboard-section-heading">
          <div className="dashboard-title-with-count">
            <h2>今天需要处理</h2>
            <span>{formatNumber(attentionItems.length)}</span>
          </div>
          <div className="attention-toolbar">
            <button className="dashboard-text-action" type="button" aria-pressed={urgentOnly} onClick={() => { setUrgentOnly(!urgentOnly); setExpanded(false); }}>
              {urgentOnly ? "显示全部" : `只看高优先级 · ${urgent.length}`}
            </button>
            <button className="dashboard-text-action" type="button" onClick={() => void copyAttentionQueue()} disabled={!attentionItems.length}>
              <Copy size={14} />复制全部待办
            </button>
            <button className="dashboard-text-action" type="button" onClick={downloadAttentionQueueCsv} disabled={!attentionItems.length}>
              <Download size={14} />下载全部 CSV
            </button>
          </div>
        </div>
        {attentionCopyMessage ? <div className="notice good compact-notice">{attentionCopyMessage}</div> : null}
        {selectedItems.length ? (
          <div className="attention-list">
            {shownItems.map((item) => (
              <article className={`attention-item ${item.tone}`} key={item.id}>
                <div className="attention-marker" />
                <div className="attention-copy">
                  <div><strong>{item.tone === "danger" ? "优先 · " : ""}{item.title}</strong><em>{item.metric}</em></div>
                  <span>{item.detail}</span>
                </div>
                <button className="attention-link" type="button" onClick={item.onAction}>
                  {item.actionLabel}<ArrowUpRight size={15} />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="attention-empty">
            <Check size={18} />
            <span>{urgentOnly && attentionItems.length ? "当前没有高优先级待办。" : emptyQueueText}</span>
          </div>
        )}
        {selectedItems.length > 6 && <button type="button" className="dashboard-text-action" onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起" : `展开剩余 ${selectedItems.length - 6} 项`}
        </button>}
      </section>

      <section className="dashboard-insight-grid" aria-label="经营洞察">
        <section className="panel movement-overview-panel">
          <WarehouseMovementHeatmap summary={summary} period={heatmapPeriod} onPeriodChange={setHeatmapPeriod} onWarehouseClick={onOpenMovementWarehouse} />
        </section>

        <section className="panel risk-distribution-panel">
          <div className="panel-heading dashboard-section-heading">
            <div>
              <h2>库存风险分布</h2>
              <p>{riskReady ? `${formatNumber(movementSkuCount)} 个分析 SKU 中 ${dashboardMetric(riskCount)} 个存在风险，未建档单列` : "暂无可用风险统计"}</p>
            </div>
            <button className="dashboard-panel-link" type="button" onClick={onOpenMovement}>风险工作台<ArrowUpRight size={14} /></button>
          </div>
          {riskReady && <><div className="risk-distribution-bar" aria-label="风险类型分布">
            {riskBreakdown.filter(item => item.id !== "warehouse-only" && item.value > 0).map((item) => <span key={item.id} className={item.tone} style={{ flex: item.value }} />)}
          </div>
          <div className="risk-distribution-list">
            {riskBreakdown.map((item) => (
              <button type="button" key={item.id} onClick={onOpenMovement}>
                <span className={`risk-dot ${item.tone}`} />
                <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                <em>{dashboardMetric(item.value)}</em>
              </button>
            ))}
          </div></>}
        </section>
      </section>

      <section className="dashboard-support-grid" aria-label="经营支持信息">
        <section className="panel priority-products-panel">
          <div className="panel-heading dashboard-section-heading">
            <div><h2>优先关注的 SKU</h2><p>按库存风险优先级展示，完整明细进入动销监控查看</p></div>
            <button className="dashboard-panel-link" type="button" onClick={onOpenMovement}>查看全部<ArrowUpRight size={14} /></button>
          </div>
          {priorityProducts.length ? (
            <div className="priority-product-list">
              {priorityProducts.map((product) => (
                <button type="button" key={product.id} onClick={onOpenMovement}>
                  <span><strong>{product.name}</strong><small>{product.sku} · {product.country}</small></span>
                  <span><strong>{formatNumber(product.stockQty ?? 0)}</strong><small>可售库存</small></span>
                  <em className={`status-pill ${alertClass(product.alert)}`}>{product.alert}</em>
                </button>
              ))}
            </div>
          ) : <div className="dashboard-empty-state"><Check size={18} />当前产品没有库存风险提醒</div>}
        </section>

        <section className="panel product-sync-panel">
          <div className="panel-heading dashboard-section-heading">
            <div><h2>产品数据同步</h2><p>{payload?.source === "jiandaoyun" ? "当前为真实业务数据" : "当前为样例数据"}</p></div>
            <span className={`status-pill ${payload?.source === "jiandaoyun" ? "good" : "warning"}`}>{payload?.source === "jiandaoyun" ? "已连接" : "待连接"}</span>
          </div>
          <div className="sync-summary dashboard-sync-summary">
            <div><strong>{payload?.counts.productBase ?? 0}</strong><span>产品基础信息</span></div>
            <div><strong>{payload?.counts.catalog ?? products.length}</strong><span>产品库记录</span></div>
            <div><strong>{payload?.counts.distributionCatalog ?? products.filter((product) => product.channel === "分销").length}</strong><span>分销公开</span></div>
            <div><strong>{payload?.counts.directCatalog ?? products.filter((product) => product.channel === "直营").length}</strong><span>{internal ? "直营内部" : "直营隐藏"}</span></div>
          </div>
          <details className="dashboard-metric-details">
            <summary><ChevronRight size={14} />指标口径说明</summary>
            <div className="metric-definition-grid">
              <div><strong>{formatNumber(catalogSkuCount)}</strong><span>产品库 SKU</span><small>当前页面可见商品集合</small></div>
              <div><strong>{formatNumber(movementSkuCount)}</strong><span>动销分析 SKU</span><small>库存与订单合并分析集合</small></div>
              <div><strong>{formatNumber(warehouseOnlySkuCount)}</strong><span>仓库孤儿 SKU</span><small>库存存在但产品库未建档</small></div>
              <div><strong>{formatNumber(riskCount)}</strong><span>风险 SKU</span><small>全部风险口径合计</small></div>
            </div>
          </details>
        </section>
      </section>

      <details className="panel dashboard-diagnostics" onToggle={event => setDiagnosticsOpen(event.currentTarget.open)}>
        <summary>
          <span className="dashboard-diagnostics-title"><Activity size={18} /><span><strong>系统诊断</strong><small>同步健康、通知配置与仓库连接状态</small></span></span>
          <span className="dashboard-diagnostics-status">
            <span className={`status-pill ${schedulerFailedTasks.length ? "danger" : "good"}`}>{schedulerFailedTasks.length ? `${schedulerFailedTasks.length} 项同步异常` : !scheduler ? "状态待加载" : !scheduler.enabled ? "调度已暂停" : "同步正常"}</span>
            <span className={`status-pill ${wecomHealthTone}`}>{wecomHealthLabel}</span>
            <ChevronDown size={17} />
          </span>
        </summary>
        <div className="dashboard-diagnostics-body">
          {diagnosticsOpen && currentUser.role === "admin" && <SystemPerformance />}
          <section className="dashboard-diagnostic-section">
            <div className="panel-heading dashboard-section-heading"><div><h3>同步健康度</h3><p>下一次自动更新：{nextAutoSync}</p></div></div>
            <div className="sync-health-grid">
              {syncHealthRows.map((row) => (
                <article className="sync-health-row" key={row.id}>
                  <div className="sync-health-title"><strong>{row.label}</strong><span className={`status-pill ${row.tone}`}>{row.status}</span></div>
                  <dl><div><dt>最后成功</dt><dd>{row.last ? formatDateTime(row.last) : "未同步"}</dd></div><div><dt>下一次自动</dt><dd>{row.next}</dd></div></dl>
                  <p>{row.reason}</p>
                </article>
              ))}
            </div>
          </section>
          <section className="dashboard-diagnostic-section dashboard-diagnostic-split">
            <div>
              <div className="panel-heading dashboard-section-heading"><div><h3>通知配置</h3><p>{wecomHealthDetail}</p></div></div>
              <div className="notification-health-body">
                <div className="notification-health-icon"><BellRing size={20} /></div>
                <div><strong>企业微信主动提醒</strong><span>{enabledWecomRobots.length} 个机器人 · {enabledWecomSchedules.length} 个定时任务</span></div>
                <button className="ghost-button" type="button" onClick={onOpenWecom}>配通知<ArrowUpRight size={15} /></button>
              </div>
            </div>
            <div>
              <div className="panel-heading dashboard-section-heading"><div><h3>仓库连接</h3><p>{summary?.warehouses?.length || warehouses.length} 个仓库连接</p></div><button className="dashboard-panel-link" type="button" onClick={onOpenWarehouses}>管理仓库<ArrowUpRight size={14} /></button></div>
              <div className="warehouse-list dashboard-warehouse-list">
                {(summary?.warehouses?.length ? summary.warehouses : warehouses).map((warehouse) => (
                  <article key={"id" in warehouse ? warehouse.id : warehouse.name} className="warehouse-row">
                    <div><strong>{warehouse.name}</strong><span>{"providerName" in warehouse ? `${warehouse.providerName} · ${warehouse.country}` : `${warehouse.provider} · ${warehouse.baseUrl}`}</span></div>
                    <div className="warehouse-meta">
                      {"orderOk" in warehouse ? <span className={`status-pill ${warehouse.dataState?.complete ? "good" : warehouse.dataState?.completeness === "failed" ? "danger" : "warning"}`}>{warehouse.dataState?.completenessLabel || (warehouse.backgroundRunning ? "同步中" : "待同步")}</span> : <span className={`status-pill ${warehouse.status === "正常" ? "good" : "warning"}`}>{warehouse.status}</span>}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        </div>
      </details>

    </main>
  );
}

const dashboardMarketFallbacks: NonNullable<DashboardSummaryPayload["marketSnapshot"]>["items"] = [
  { country: "俄罗斯", countryCode: "RU", city: "莫斯科", currency: "RUB", timeZone: "Europe/Moscow", rateToCny: null, effectiveDate: "", source: "", updatedAt: "" },
  { country: "印度尼西亚", countryCode: "ID", city: "雅加达", currency: "IDR", timeZone: "Asia/Jakarta", rateToCny: null, effectiveDate: "", source: "", updatedAt: "" },
  { country: "越南", countryCode: "VN", city: "胡志明市", currency: "VND", timeZone: "Asia/Ho_Chi_Minh", rateToCny: null, effectiveDate: "", source: "", updatedAt: "" },
  { country: "马来西亚", countryCode: "MY", city: "吉隆坡", currency: "MYR", timeZone: "Asia/Kuala_Lumpur", rateToCny: null, effectiveDate: "", source: "", updatedAt: "" },
];

const marketFormats = new Map<string, { time: Intl.DateTimeFormat; date: Intl.DateTimeFormat }>();
function marketDateTime(timestamp: number, timeZone: string) {
  let formats = marketFormats.get(timeZone);
  if (!formats) {
    formats = {
      time: new Intl.DateTimeFormat("zh-CN", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }),
      date: new Intl.DateTimeFormat("zh-CN", { timeZone, month: "2-digit", day: "2-digit", weekday: "short" }),
    };
    marketFormats.set(timeZone, formats);
  }
  return { time: formats.time.format(timestamp), date: formats.date.format(timestamp) };
}

function marketRateText(currency: string, rateToCny: number | null) {
  if (!(Number(rateToCny) > 0)) return "等待同步";
  const unit = ["IDR", "VND"].includes(currency) ? 1000 : 1;
  const cny = Number(rateToCny) * unit;
  const digits = cny >= 10 ? 2 : cny >= 1 ? 3 : 4;
  return `${unit.toLocaleString("zh-CN")} ${currency} = ¥${cny.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: digits })}`;
}

function GlobalMarketClock({ snapshot }: { snapshot?: DashboardSummaryPayload["marketSnapshot"] }) {
  const [timestamp, setTimestamp] = React.useState(() => Date.now());
  const markets = snapshot?.items?.length ? snapshot.items : dashboardMarketFallbacks;

  React.useEffect(() => {
    const update = () => { if (!document.hidden) setTimestamp(Date.now()); };
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <section className="panel dashboard-market-panel" aria-labelledby="dashboard-market-title">
      <div className="panel-heading dashboard-section-heading dashboard-market-heading">
        <div>
          <h2 id="dashboard-market-title">全球市场时间与汇率</h2>
          <p>当地时间实时更新 · 外币兑人民币汇率按可读单位展示，每日同步</p>
        </div>
        <span className="dashboard-market-source">
          <Clock3 size={14} />
          {snapshot?.lastRateDate ? `汇率日期 ${snapshot.lastRateDate}` : "等待汇率同步"}
        </span>
      </div>
      <div className="dashboard-market-grid">
        {markets.map((market, index) => {
          const local = marketDateTime(timestamp, market.timeZone);
          return (
            <article className="dashboard-market-card" key={market.countryCode} style={{ "--market-delay": `${0.49 + index * 0.065}s` } as React.CSSProperties}>
              <div className="dashboard-market-identity">
                <span className={`flag-icon flag-${flagCodeForCountry(market.country)}`} role="img" aria-label={`${market.country}国旗`} />
                <span><strong>{market.country}</strong><small>{market.city} · {market.currency}</small></span>
              </div>
              <time dateTime={new Date(timestamp).toISOString()} title={market.timeZone === "Europe/Moscow" ? "俄罗斯莫斯科时间" : `${market.city}当地时间`}>{local.time}</time>
              <span className="dashboard-market-date">{local.date}</span>
              <div className={`dashboard-market-rate ${market.rateToCny ? "ready" : "waiting"}`}>
                <small>兑人民币</small>
                <strong>{marketRateText(market.currency, market.rateToCny)}</strong>
              </div>
            </article>
          );
        })}
      </div>
      <div className="dashboard-market-footnote">
        <span>汇率来源：{snapshot?.provider || "Frankfurter"}</span>
        <span>汇率仅作经营换算参考，以实际结算为准</span>
      </div>
    </section>
  );
}

function periodLabel(period: HeatmapPeriod) {
  return { day: "今日", week: "近 7 天", month: "近 30 天" }[period];
}

function heatLevel(value: number, max: number) {
  if (!max || value <= 0) return 0;
  return Math.min(5, Math.max(1, Math.ceil((value / max) * 5)));
}

function WarehouseMovementHeatmap({
  summary,
  period,
  onPeriodChange,
  onWarehouseClick,
}: {
  summary: DashboardSummaryPayload | null;
  period: HeatmapPeriod;
  onPeriodChange: (period: HeatmapPeriod) => void;
  onWarehouseClick: (warehouseId: string) => void;
}) {
  const warehouses = summary?.warehouses ?? [];
  const rows = warehouses.map(warehouse => {
    const bucket = warehouse.activity?.[period];
    const complete = Boolean(warehouse.dataState?.orders.complete && summary?.sync.orderSyncedAt);
    const known = bucket && (complete || bucket.lines > 0);
    return {
      ...warehouse,
      lines: known ? bucket.lines : null,
      units: known && !bucket.unknownUnits ? bucket.units : null,
    };
  });
  const maxOrders = Math.max(...rows.map(row => row.lines ?? 0), 1);
  const maxUnits = Math.max(...rows.map(row => row.units ?? 0), 1);
  const totalPeriodOrders = rows.reduce((sum, row) => sum + (row.lines ?? 0), 0);
  const covered = rows.filter(row => row.lines !== null).length;
  const days = period === "day" ? 1 : period === "week" ? 7 : 30;
  const allLines = summary?.activity?.daily.slice(-days).reduce((sum, day) => sum + day.lines, 0) ?? 0;
  const unlinked = Math.max(0, allLines - totalPeriodOrders);

  return (
    <div className="warehouse-heatmap" aria-label="仓库动销热力图">
      <div className="heatmap-toolbar">
        <div>
          <strong>仓库动销热力图</strong>
          <span>按业务日期统计已同步明细，缺失数据以 — 标记</span>
        </div>
        <div className="heatmap-tabs" role="group" aria-label="热力图周期">
          {(["day", "week", "month"] as const).map((item) => (
            <button key={item} aria-pressed={period === item} className={period === item ? "active" : ""} type="button" onClick={() => onPeriodChange(item)}>
              {periodLabel(item)}
            </button>
          ))}
        </div>
      </div>
      <div className="heatmap-summary">
        <span>{periodLabel(period)}出库明细 <strong>{covered || unlinked ? formatNumber(allLines) + " 行" : "—"}</strong></span>
        <span>覆盖仓库 <strong>{covered} / {rows.length}</strong></span>
        <span>最近订单同步 <strong>{summary?.sync.orderSyncedAt ? formatDateTime(summary.sync.orderSyncedAt) : "未同步"}</strong></span>
      </div>
      {unlinked > 0 && <p className="warehouse-gap" role="status">
        其中 {formatNumber(unlinked)} 行未关联到当前仓库列表，已计入趋势和总量。
      </p>}
      <div className="heatmap-grid">
        <span className="heatmap-head">仓库</span>
        <span className="heatmap-head">明细行数</span>
        <span className="heatmap-head">出库件数</span>
        <span className="heatmap-head">状态</span>
        {rows.length ? rows.map((row) => {
          const orderLevel = heatLevel(row.lines ?? 0, maxOrders);
          const unitLevel = heatLevel(row.units ?? 0, maxUnits);
          return (
            <React.Fragment key={row.id}>
              <button className="heatmap-name heatmap-link" type="button" onClick={() => onWarehouseClick(row.id)}>
                <strong>{row.name}</strong>
                <small>{row.providerName} · {row.country}</small>
              </button>
              <div className={`heat-cell level-${orderLevel}`}>
                <strong>{row.lines === null ? "—" : formatNumber(row.lines)}</strong>
                <small>明细行</small>
              </div>
              <div className={`heat-cell level-${unitLevel}`}>
                <strong>{row.units === null ? "—" : formatNumber(row.units)}</strong>
                <small>出库件</small>
              </div>
              <span className={`status-pill ${row.dataState?.orders.complete ? "good" : "warning"}`}>
                {row.dataState?.orders.label || "待同步"}
              </span>
            </React.Fragment>
          );
        }) : (
          <div className="heatmap-empty">暂无仓库动销数据，请先完成仓库和订单同步。</div>
        )}
      </div>
    </div>
  );
}

function movementStatusClass(status: string) {
  return {
    缺货: "danger",
    补货预警: "warning",
    慢销: "muted",
    滞销: "danger",
    无动销数据: "muted",
    健康: "good",
  }[status] || "muted";
}

function formatDaysCover(value: number | null) {
  if (value === null) return "∞";
  if (value > 999) return "999+";
  return value.toFixed(value < 10 ? 1 : 0);
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="sparkline" aria-label="近30天销量走势">
      {values.map((value, index) => (
        <span key={`${index}-${value}`} style={{ height: `${Math.max(3, (value / max) * 34)}px` }} />
      ))}
    </div>
  );
}

function InventoryBreakdown({ item }: { item: MovementPayload["items"][number] }) {
  const details = item.warehouseBreakdown || [];
  return (
    <span className={`movement-stock ${details.length ? "has-tooltip" : ""}`}>
      {formatNumber(item.availableQty)}
      {details.length ? (
        <span className="stock-tooltip movement-tooltip">
          <strong>仓库库存分布</strong>
          {details.map((detail) => (
            <small key={`${detail.warehouseId}-${detail.warehouseName}`}>
              {detail.warehouseName || detail.warehouseId}：可售 {formatNumber(detail.availableQty)}，锁定 {formatNumber(detail.lockedQty)}，在途 {formatNumber(detail.inTransitQty)}
            </small>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function SalesBreakdown({ item }: { item: MovementPayload["items"][number] }) {
  const details = item.salesWarehouseBreakdown || [];
  return (
    <span className={`movement-windows ${details.length ? "has-tooltip" : ""}`}>
      {formatNumber(item.sales3)} / {formatNumber(item.sales7)} / {formatNumber(item.sales15)} / {formatNumber(item.sales30)} / {formatNumber(item.sales60)} / {formatNumber(item.sales90)}
      {details.length ? (
        <span className="movement-tooltip">
          <strong>近 90 天销量分布</strong>
          {details.map((detail) => (
            <small key={`${detail.warehouseId}-${detail.warehouseName}`}>
              {detail.warehouseName || detail.warehouseId}：{formatNumber(detail.sales90)}
            </small>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function SalesWindowCell({ days, value }: { days: number; value: number }) {
  return <span className="movement-sales-window"><small>{days}天销量</small>{formatNumber(value)}</span>;
}

function DaysCoverInsight({ item }: { item: Pick<MovementPayload["items"][number], "availableQty" | "avgDaily7" | "avgDaily30" | "avgDaily90" | "daysCover" | "leadDays" | "targetCoverDays" | "inTransitQty" | "replenishQty"> }) {
  const dailyWeighted = item.avgDaily7 * 0.5 + item.avgDaily30 * 0.3 + item.avgDaily90 * 0.2;
  return (
    <span className="movement-insight has-tooltip">
      {formatDaysCover(item.daysCover)} 天
      <span className="movement-tooltip insight-tooltip">
        <strong>可售天数计算</strong>
        <small>公式：可售库存 ÷ 加权日均销量。</small>
        <small>
          加权日均 = 7日均 {formatDecimal(item.avgDaily7)} × 50% + 30日均 {formatDecimal(item.avgDaily30)} × 30% + 90日均 {formatDecimal(item.avgDaily90)} × 20% = {formatDecimal(dailyWeighted)}
        </small>
        <small>
          当前：可售 {formatNumber(item.availableQty)}，在途 {formatNumber(item.inTransitQty)}，可售天数 {formatDaysCover(item.daysCover)} 天。
        </small>
        <small>补货周期 {formatNumber(item.leadDays)} 天，目标覆盖 {formatNumber(item.targetCoverDays)} 天，建议备货 {formatNumber(item.replenishQty)}。</small>
      </span>
    </span>
  );
}

function MovementStatusInsight({ item }: { item: Pick<MovementPayload["items"][number], "status" | "availableQty" | "sales7" | "sales30" | "sales90" | "avgDaily7" | "avgDaily30" | "avgDaily90" | "daysCover" | "leadDays" | "suggestion"> }) {
  const dailyWeighted = item.avgDaily7 * 0.5 + item.avgDaily30 * 0.3 + item.avgDaily90 * 0.2;
  return (
    <span className="movement-status-wrap has-tooltip">
      <span className={`status-pill ${movementStatusClass(item.status)}`}>{item.status}</span>
      <span className="movement-tooltip insight-tooltip">
        <strong>状态判断规则</strong>
        <small>缺货：可售为 0，且近 7 / 30 / 90 天任一窗口有销量。</small>
        <small>补货预警：加权日均销量大于 0，且可售天数 ≤ 补货周期 + 10 天。</small>
        <small>滞销：可售大于 0，近 30 天无销量，或近 90 天销量 ≤ 2。</small>
        <small>慢销：加权日均销量大于 0，且可售天数 &gt; 90 天。</small>
        <small>
          当前命中：可售 {formatNumber(item.availableQty)}，7/30/90天销量 {formatNumber(item.sales7)} / {formatNumber(item.sales30)} / {formatNumber(item.sales90)}，加权日均 {formatDecimal(dailyWeighted)}，可售 {formatDaysCover(item.daysCover)} 天，补货周期 {formatNumber(item.leadDays)} 天。
        </small>
        <small>{item.suggestion}</small>
      </span>
    </span>
  );
}

function movementRiskOwner(item: RiskExportItem) {
  if (item.dataGap === "country_conflict") return "产品资料 / 仓库";
  if (item.source === "warehouse_only" || item.dataGap === "warehouse_only") return "产品资料 / 仓库";
  if (item.status === "缺货" || item.status === "补货预警") return "采购 / 运营";
  if (item.status === "慢销" || item.status === "滞销") return "运营 / 销售";
  if (item.status === "无动销数据") return "仓库 / WMS";
  return "运营";
}

function movementRiskReason(item: RiskExportItem) {
  if (item.dataGap === "country_conflict") return "同码订单与商品国家不一致";
  if (item.source === "warehouse_only" || item.dataGap === "warehouse_only") return "仓库有库存但产品库未建档";
  if (item.status === "缺货") return `可售 ${formatNumber(item.availableQty)}，近90天销量 ${formatNumber(item.sales90)}`;
  if (item.status === "补货预警") return `可售天数 ${formatDaysCover(item.daysCover)}，低于补货周期 ${formatNumber(item.leadDays)} + 10 天`;
  if (item.status === "慢销") return `可售天数 ${formatDaysCover(item.daysCover)}，库存覆盖偏高`;
  if (item.status === "滞销") return `近30天销量 ${formatNumber(item.sales30)}，近90天销量 ${formatNumber(item.sales90)}`;
  if (item.status === "无动销数据") return "库存和近90天订单未形成有效动销";
  return item.suggestion || "当前指标正常";
}

function movementRiskNextAction(item: RiskExportItem) {
  if (item.dataGap === "country_conflict") return "暂停备货，核对订单国家和 SKU 映射。";
  if (item.source === "warehouse_only" || item.dataGap === "warehouse_only") return "补齐产品档案、国家 SKU 或仓库 SKU 映射后重新同步仓库和订单。";
  if (item.status === "缺货") return "确认可调拨、在途和供应商交期，优先创建补货或委外计划。";
  if (item.status === "补货预警") return `按建议备货 ${formatNumber(item.replenishQty)} ${item.unit || ""} 评估采购/委外计划。`;
  if (item.status === "慢销") return "暂停补货，复核价格、渠道曝光和促销节奏。";
  if (item.status === "滞销") return "评估清仓、调价或下架，并确认是否存在 SKU 映射问题。";
  if (item.status === "无动销数据") return "先查看仓库动销诊断，确认订单同步、SKU 映射和统计窗口。";
  return item.suggestion || "保持观察。";
}

function movementRiskExecutionCsv(items: RiskExportItem[]) {
  const header = ["SKU", "产品", "国家", "状态", "建议负责人", "风险原因", "下一步动作", "可售", "在途", "3天销量", "7天销量", "30天销量", "90天销量", "可售天数", "建议备货"];
  const rows = items.map((item) => [
    item.sku,
    item.name,
    item.country,
    item.status,
    movementRiskOwner(item),
    movementRiskReason(item),
    movementRiskNextAction(item),
    item.availableQty,
    item.inTransitQty,
    item.sales3,
    item.sales7,
    item.sales30,
    item.sales90,
    formatDaysCover(item.daysCover),
    item.dataGap === "country_conflict" ? "待核对" : item.replenishQty,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function movementRiskExecutionText(items: RiskExportItem[]) {
  if (!items.length) return "当前筛选下暂无需要处理的动销风险 SKU。";
  return [
    `动销风险执行清单：${formatNumber(items.length)} 个 SKU`,
    "",
    ...items.map((item, index) => [
      `${index + 1}. ${item.sku}｜${item.name}｜${item.country}｜${item.status}`,
      `负责人：${movementRiskOwner(item)}`,
      `原因：${movementRiskReason(item)}`,
      `动作：${movementRiskNextAction(item)}`,
      `指标：可售 ${formatNumber(item.availableQty)}，在途 ${formatNumber(item.inTransitQty)}，7/30/90天销量 ${formatNumber(item.sales7)}/${formatNumber(item.sales30)}/${formatNumber(item.sales90)}，可售天数 ${formatDaysCover(item.daysCover)}`,
    ].join("\n")),
  ].join("\n");
}

function OutsourcingInsight({ item }: { item: StockupPayload["recommendations"][number] }) {
  const orders = item.outsourcingOrders || [];
  return (
    <span className="movement-insight outsourcing-insight has-tooltip">
      {formatNumber(item.outsourcingInProductionQty)} {item.unit}
      <span className="movement-tooltip insight-tooltip">
        <strong>委外加工单关联</strong>
        <small>按委外加工单的同舟 SKU 字段关联当前 SKU，代表已经在生产的数量。</small>
        <small>净建议备货 = 建议备货 {formatNumber(item.replenishQty)} - 委外在产 {formatNumber(item.outsourcingInProductionQty)} = {formatNumber(item.netReplenishQty)}。</small>
        {orders.length ? orders.slice(0, 8).map((order) => (
          <small key={order.id}>
            {order.orderNo || order.id}：计划 {formatNumber(order.plannedQty)}，已产 {formatNumber(order.producedQty)}，在产 {formatNumber(order.inProductionQty)}，状态 {order.status}
          </small>
        )) : <small>当前 SKU 暂无匹配委外加工单。</small>}
      </span>
    </span>
  );
}

function StockupFormulaInsight({ item }: { item: StockupPayload["recommendations"][number] }) {
  const dailyWeighted = item.avgDaily7 * 0.5 + item.avgDaily30 * 0.3 + item.avgDaily90 * 0.2;
  const grossFormulaQty = Math.max(0, Math.ceil(dailyWeighted * item.targetCoverDays - item.availableQty - item.inTransitQty));
  return (
    <span className="movement-insight stockup-formula-insight has-tooltip">
      计算口径
      <span className="movement-tooltip insight-tooltip">
        <strong>备货建议计算公式</strong>
        <small>销量窗口：7天 {formatNumber(item.sales7)} / 30天 {formatNumber(item.sales30)} / 90天 {formatNumber(item.sales90)}。</small>
        <small>
          加权日均 = 7日均 {formatDecimal(item.avgDaily7)} × 50% + 30日均 {formatDecimal(item.avgDaily30)} × 30% + 90日均 {formatDecimal(item.avgDaily90)} × 20% = {formatDecimal(dailyWeighted)}。
        </small>
        <small>
          可售天数 = 可售 {formatNumber(item.availableQty)} ÷ 加权日均 {formatDecimal(dailyWeighted)} = {formatDaysCover(item.daysCover)} 天。
        </small>
        <small>
          建议备货 = max(0, ceil(加权日均 × 目标覆盖 {formatNumber(item.targetCoverDays)} - 可售 {formatNumber(item.availableQty)} - 在途 {formatNumber(item.inTransitQty)})) = {formatNumber(item.replenishQty)} {item.unit}。
        </small>
        {grossFormulaQty !== item.replenishQty ? <small>当前建议量来自服务端口径 {formatNumber(item.replenishQty)}，本页公式复算值 {formatNumber(grossFormulaQty)}，请以服务端结果为准。</small> : null}
        <small>
          净建议备货 = max(0, 建议备货 {formatNumber(item.replenishQty)} - 委外在产 {formatNumber(item.outsourcingInProductionQty)}) = {formatNumber(item.netReplenishQty)} {item.unit}。
        </small>
      </span>
    </span>
  );
}

function stockupPlanStatusLabel(status: string) {
  const labels: Record<string, string> = {
    draft: "待下单",
    ordered: "已下单",
    in_production: "生产/在途",
    arrived: "已到仓",
    cancelled: "已取消",
  };
  return labels[status] || status || "待处理";
}

function stockupPlanTypeLabel(type: string) {
  return type === "outsourcing" ? "定制加工（待规划）" : "现货采购";
}

type StockupPlanItem = NonNullable<StockupPayload["plans"]>[number];

function stockupPlanExecutionRows(plans: StockupPlanItem[]) {
  return plans.map((plan) => [
    plan.sku,
    plan.name || "",
    plan.country || "",
    stockupPlanTypeLabel(plan.planType),
    stockupPlanStatusLabel(plan.status),
    plan.quantity,
    plan.unit || "",
    plan.owner || "",
    plan.expectedArrivalAt || "",
    plan.note || "",
    plan.createdAt ? formatDateTime(plan.createdAt) : "",
    plan.updatedAt ? formatDateTime(plan.updatedAt) : "",
  ]);
}

function stockupPlanExecutionCsv(plans: StockupPlanItem[]) {
  const header = ["SKU", "产品名称", "国家", "计划类型", "状态", "计划数量", "单位", "负责人", "预计到仓", "备注", "创建时间", "更新时间"];
  return [header, ...stockupPlanExecutionRows(plans)].map((row) => row.map(csvCell).join(",")).join("\n");
}

function stockupPlanExecutionText(plans: StockupPlanItem[]) {
  if (!plans.length) return "暂无未完成备货计划。";
  const totalQty = plans.reduce((sum, plan) => sum + (Number(plan.quantity) || 0), 0);
  return [
    `备货执行清单：${plans.length} 个未完成计划，合计数量 ${formatNumber(totalQty)}`,
    "",
    ...plans.map((plan, index) => [
      `${index + 1}. ${plan.sku}｜${plan.name || "-"}`,
      `类型：${stockupPlanTypeLabel(plan.planType)}；状态：${stockupPlanStatusLabel(plan.status)}`,
      `数量：${formatNumber(plan.quantity)} ${plan.unit || ""}；国家：${plan.country || "-"}`,
      `负责人：${plan.owner || "未指定"}；预计到仓：${plan.expectedArrivalAt || "未设置"}`,
      plan.note ? `备注：${plan.note}` : "",
    ].filter(Boolean).join("\n")),
  ].join("\n");
}

function dateKeyDiff(from: string, to: string) {
  const start = new Date(`${from.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(`${to.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function stockupPlanReviewStatus(plan: StockupPlanItem) {
  const arrivedAt = (plan.updatedAt || "").slice(0, 10);
  if (!plan.expectedArrivalAt) return "未设置预计到仓";
  if (!arrivedAt) return "待确认到仓时间";
  const diff = dateKeyDiff(plan.expectedArrivalAt, arrivedAt);
  if (diff === null) return "待复核到仓日期";
  if (diff <= 0) return diff < 0 ? `提前 ${Math.abs(diff)} 天` : "按期到仓";
  return `延期 ${diff} 天`;
}

function stockupPlanReviewCsv(plans: StockupPlanItem[]) {
  const header = ["SKU", "产品名称", "国家", "计划类型", "计划数量", "单位", "负责人", "预计到仓", "标记到仓时间", "复盘结论", "备注", "创建时间", "更新时间"];
  const rows = plans.map((plan) => [
    plan.sku,
    plan.name || "",
    plan.country || "",
    stockupPlanTypeLabel(plan.planType),
    plan.quantity,
    plan.unit || "",
    plan.owner || "",
    plan.expectedArrivalAt || "",
    (plan.updatedAt || "").slice(0, 10),
    stockupPlanReviewStatus(plan),
    plan.note || "",
    plan.createdAt ? formatDateTime(plan.createdAt) : "",
    plan.updatedAt ? formatDateTime(plan.updatedAt) : "",
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function stockupPlanReviewText(plans: StockupPlanItem[]) {
  if (!plans.length) return "暂无已到仓待复盘计划。";
  return [
    `已到仓待复盘：${formatNumber(plans.length)} 个计划`,
    "",
    ...plans.slice(0, 80).map((plan, index) => [
      `${index + 1}. ${plan.sku}｜${plan.name || "-"}`,
      `数量：${formatNumber(plan.quantity)} ${plan.unit || ""}；类型：${stockupPlanTypeLabel(plan.planType)}`,
      `负责人：${plan.owner || "未指定"}；预计到仓：${plan.expectedArrivalAt || "未设置"}；标记到仓：${plan.updatedAt ? formatDateTime(plan.updatedAt) : "未记录"}`,
      `复盘结论：${stockupPlanReviewStatus(plan)}`,
      plan.note ? `备注：${plan.note}` : "",
    ].filter(Boolean).join("\n")),
  ].join("\n");
}

function MovementThumb({ item }: { item: { imageUrl?: string; name?: string; sku?: string } }) {
  return (
    <div className="movement-thumb">
      {item.imageUrl ? <img src={item.imageUrl} alt={`${item.name || item.sku || "产品"}缩略图`} loading="lazy" decoding="async" /> : <ShoppingBag size={18} />}
    </div>
  );
}

function SortHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
}: {
  label: string;
  sortKey: MovementSortKey;
  activeKey: MovementSortKey;
  direction: SortDirection;
  onSort: (key: MovementSortKey) => void;
}) {
  const active = sortKey === activeKey;
  return (
    <button className={`sort-header ${active ? "active" : ""}`} type="button" onClick={() => onSort(sortKey)}>
      <span>{label}</span>
      <ChevronDown size={14} style={{ transform: active && direction === "asc" ? "rotate(180deg)" : undefined }} />
    </button>
  );
}

function diagnosticTone(item: MovementWarehouseDiagnostic) {
  if (item.severity === "good" || item.severity === "warning" || item.severity === "danger") return item.severity;
  if (item.reason === "ok" || item.reason === "ok_with_sku_fallback") return "good";
  if (item.reason === "running" || item.reason === "out_of_window" || item.reason === "no_orders") return "warning";
  if (item.reason === "missing_sku") return "danger";
  return "danger";
}

function movementDiagnosticSupportText(item: MovementWarehouseDiagnostic) {
  const unmatchedRows = movementUnmatchedSkuRows(item);
  const outOfWindowRows = movementOutOfWindowSkuRows(item);
  const missingSkuRows = movementMissingSkuOrderRows(item);
  return [
    `仓库：${item.warehouseName || item.warehouseId}`,
    `国家：${item.country || "-"}`,
    `WMS：${item.providerName || item.providerId || "-"}`,
    `诊断：${item.reasonLabel || item.reason}`,
    `授权：${item.hasCredentials ? "已授权" : "未授权"}`,
    `库存：${formatNumber(item.inventoryRows)} 行 / ${formatNumber(item.inventorySku)} SKU`,
    `订单：${formatNumber(item.orderRows)} 行；近90天 ${formatNumber(item.recentOrderRows)}；已匹配 ${formatNumber(item.matchedOrderRows)}`,
    `SKU兜底匹配：${formatNumber(item.skuFallbackMatchedRows)}；未匹配：${formatNumber(item.unmatchedOrderRows)}；窗口外：${formatNumber(item.outOfWindowOrderRows)}；缺SKU：${formatNumber(item.missingSkuOrderRows)}`,
    item.orderApiTotal || item.orderApiReadRows || item.orderApiReachedPageLimit ? `订单接口分页：total ${formatNumber(item.orderApiTotal || 0)}；已读包裹 ${formatNumber(item.orderApiReadRows || 0)}；SKU行 ${formatNumber(item.orderApiReadSkuRows || 0)}；页数 ${formatNumber(item.orderApiPagesRead || 0)}/${formatNumber(item.orderApiPageLimit || 0)}${item.orderApiReachedPageLimit ? "；已达到页数上限" : ""}` : "",
    item.latestOrderSyncJob ? `最近订单同步：${item.latestOrderSyncJob.status}；分片 ${formatNumber(item.latestOrderSyncJob.completedChunks)}/${formatNumber(item.latestOrderSyncJob.totalChunks)}；失败 ${formatNumber(item.latestOrderSyncJob.failedChunks)}；订单 ${formatNumber(item.latestOrderSyncJob.orderCount)}；${item.latestOrderSyncJob.lastMessage || ""}` : "",
    item.latestOrderSyncJob?.failedChunkSamples?.length ? `失败分片：${item.latestOrderSyncJob.failedChunkSamples.map((chunk) => `${chunk.from}~${chunk.to} ${chunk.message}`).join("；")}` : "",
    missingSkuRows.length ? `缺SKU订单：${missingSkuRows.map((row) => `${row.orderNo || row.orderId || "-"} / ${row.productName || row.goodsSkuId || "-"} / ${formatNumber(row.quantity)} / ${row.shippedAt || row.createdAt || "-"}`).join("；")}` : "",
    unmatchedRows.length ? `未匹配SKU：${unmatchedRows.map((row) => `${row.sku || "-"} / ${row.country || "-"} / ${formatNumber(row.orderRows)}单 / 最近${row.lastShippedAt || "-"}`).join("；")}` : "",
    outOfWindowRows.length ? `窗口外SKU：${outOfWindowRows.map((row) => `${row.sku || "-"} / ${row.country || "-"} / ${formatNumber(row.orderRows)}单 / 最近${row.lastShippedAt || "-"} / 距今${row.minAgeDays ?? "-"}天`).join("；")}` : "",
    item.actionTitle ? `处理建议：${item.actionTitle}` : "",
    item.actionItems?.length ? `下一步：${item.actionItems.join("；")}` : "",
    item.message ? `同步消息：${item.message}` : "",
  ].filter(Boolean).join("\n");
}

type MovementDiagnosticSkuWindowRow = {
  sku: string;
  country: string;
  orderRows: number;
  quantity: number;
  firstShippedAt: string;
  lastShippedAt: string;
  sampleShippedAt: string;
  minAgeDays?: number | null;
  maxAgeDays?: number | null;
};

function movementUnmatchedSkuRows(item: MovementWarehouseDiagnostic): MovementDiagnosticSkuWindowRow[] {
  if (item.unmatchedSkus?.length) {
    return item.unmatchedSkus.map((row) => ({
      sku: row.sku,
      country: row.country,
      orderRows: row.orderRows,
      quantity: row.quantity,
      firstShippedAt: row.firstShippedAt,
      lastShippedAt: row.lastShippedAt,
      sampleShippedAt: row.sampleShippedAt,
    }));
  }
  return (item.unmatchedSamples || []).map((sample) => ({
    sku: sample.sku,
    country: sample.country,
    orderRows: 1,
    quantity: 0,
    firstShippedAt: sample.shippedAt,
    lastShippedAt: sample.shippedAt,
    sampleShippedAt: sample.shippedAt,
  }));
}

function movementMissingSkuOrderRows(item: MovementWarehouseDiagnostic) {
  return item.missingSkuOrders || [];
}

function movementOutOfWindowSkuRows(item: MovementWarehouseDiagnostic): MovementDiagnosticSkuWindowRow[] {
  return (item.outOfWindowSkus || []).map((row) => ({
    sku: row.sku,
    country: row.country,
    orderRows: row.orderRows,
    quantity: row.quantity,
    firstShippedAt: row.firstShippedAt,
    lastShippedAt: row.lastShippedAt,
    sampleShippedAt: row.sampleShippedAt,
    minAgeDays: row.minAgeDays,
    maxAgeDays: row.maxAgeDays,
  }));
}

function movementMissingSkuOrderText(item: MovementWarehouseDiagnostic) {
  const rows = movementMissingSkuOrderRows(item);
  return [
    `仓库：${item.warehouseName || item.warehouseId}`,
    `诊断：${item.reasonLabel || item.reason}`,
    "这些订单行没有 SKU，无法进入动销匹配。请让 WMS/仓库侧补齐商品编码、货品 SKU 或订单明细字段后重新同步订单。",
    "",
    ["订单号", "货品ID", "商品名", "国家", "数量", "出库时间", "创建时间", "状态"].join("\t"),
    ...rows.map((row) => [
      row.orderNo || row.orderId || "-",
      row.goodsSkuId || "-",
      row.productName || "-",
      row.country || "-",
      row.quantity,
      row.shippedAt || "-",
      row.createdAt || "-",
      row.status || "-",
    ].join("\t")),
  ].join("\n");
}

function movementUnmatchedSkuGovernanceText(item: MovementWarehouseDiagnostic) {
  const rows = movementUnmatchedSkuRows(item);
  return [
    `仓库：${item.warehouseName || item.warehouseId}`,
    `诊断：${item.reasonLabel || item.reason}`,
    "请补齐产品档案、国家 SKU 或仓库 SKU 映射后重新同步订单。",
    "",
    ["SKU", "国家", "订单行", "数量", "首次出库", "最近出库"].join("\t"),
    ...rows.map((row) => [
      row.sku || "-",
      row.country || "-",
      row.orderRows,
      row.quantity,
      row.firstShippedAt || "-",
      row.lastShippedAt || row.sampleShippedAt || "-",
    ].join("\t")),
  ].join("\n");
}

function movementOutOfWindowSkuText(item: MovementWarehouseDiagnostic) {
  const rows = movementOutOfWindowSkuRows(item);
  return [
    `仓库：${item.warehouseName || item.warehouseId}`,
    `诊断：${item.reasonLabel || item.reason}`,
    "这些订单未计入当前近 90 天动销窗口。请确认是否需要调整统计窗口、重同步近期订单，或按历史停销处理。",
    "",
    ["SKU", "国家", "订单行", "数量", "首次出库", "最近出库", "最近距今天数", "最远距今天数"].join("\t"),
    ...rows.map((row) => [
      row.sku || "-",
      row.country || "-",
      row.orderRows,
      row.quantity,
      row.firstShippedAt || "-",
      row.lastShippedAt || row.sampleShippedAt || "-",
      row.minAgeDays ?? "-",
      row.maxAgeDays ?? "-",
    ].join("\t")),
  ].join("\n");
}

function MovementDiagnosticsPanel({
  diagnostics,
  onSelectWarehouse,
  onSyncWarehouseOrders,
  syncing,
}: {
  diagnostics: MovementWarehouseDiagnostic[];
  onSelectWarehouse: (warehouseId: string) => void;
  onSyncWarehouseOrders: (warehouseId: string) => void;
  syncing: boolean;
}) {
  const [copyMessage, setCopyMessage] = React.useState("");
  if (!diagnostics.length) return null;
  const problemCount = diagnostics.filter((item) => diagnosticTone(item) !== "good").length;
  const problemDiagnostics = diagnostics.filter((item) => diagnosticTone(item) !== "good");
  const diagnosticCsv = [
    ["仓库", "国家", "WMS", "诊断", "授权", "库存行", "库存SKU", "订单行", "近90天订单", "已匹配订单", "SKU兜底匹配", "未匹配订单", "窗口外订单", "缺SKU订单", "最近同步任务", "失败分片", "缺SKU订单清单", "未匹配SKU治理清单", "窗口外SKU清单", "消息"],
    ...diagnostics.map((item) => [
      item.warehouseName,
      item.country,
      item.providerName || item.providerId,
      item.reasonLabel,
      item.hasCredentials ? "已授权" : "未授权",
      item.inventoryRows,
      item.inventorySku,
      item.orderRows,
      item.recentOrderRows,
      item.matchedOrderRows,
      item.skuFallbackMatchedRows,
      item.unmatchedOrderRows,
      item.outOfWindowOrderRows,
      item.missingSkuOrderRows,
      item.latestOrderSyncJob ? `${item.latestOrderSyncJob.status}; ${item.latestOrderSyncJob.completedChunks}/${item.latestOrderSyncJob.totalChunks}; failed=${item.latestOrderSyncJob.failedChunks}; orders=${item.latestOrderSyncJob.orderCount}; ${item.latestOrderSyncJob.lastMessage}` : "",
      item.latestOrderSyncJob?.failedChunkSamples?.map((chunk) => `${chunk.from}~${chunk.to}: ${chunk.message}`).join("; ") || "",
      movementMissingSkuOrderRows(item).map((row) => `${row.orderNo || row.orderId || "-"}/${row.productName || row.goodsSkuId || "-"}/${row.quantity}/${row.shippedAt || row.createdAt || "-"}`).join("; "),
      movementUnmatchedSkuRows(item).map((row) => `${row.sku}/${row.country}/${row.orderRows}单/最近${row.lastShippedAt || row.sampleShippedAt}`).join("; "),
      movementOutOfWindowSkuRows(item).map((row) => `${row.sku}/${row.country}/${row.orderRows}单/最近${row.lastShippedAt || row.sampleShippedAt}/距今${row.minAgeDays ?? "-"}天`).join("; "),
      [item.actionTitle, ...(item.actionItems || []), item.message].filter(Boolean).join(" | "),
    ]),
  ].map((row) => row.map(csvCell).join(",")).join("\n");

  async function copyDiagnosticSummary() {
    const rows = problemDiagnostics.length ? problemDiagnostics : diagnostics;
    const text = rows.map((item) => [
      `${item.warehouseName}：${item.reasonLabel}`,
      `库存SKU ${formatNumber(item.inventorySku)}`,
      `近90天订单 ${formatNumber(item.recentOrderRows)}`,
      `已匹配 ${formatNumber(item.matchedOrderRows)}`,
      item.unmatchedOrderRows ? `未匹配 ${formatNumber(item.unmatchedOrderRows)}（${item.unmatchedSamples.map((sample) => sample.sku).join("、")}）` : "",
      item.outOfWindowOrderRows ? `窗口外 ${formatNumber(item.outOfWindowOrderRows)}` : "",
      item.actionTitle ? `处理建议：${item.actionTitle}` : "",
      item.actionItems?.length ? `下一步：${item.actionItems.join("；")}` : "",
      item.message || "",
    ].filter(Boolean).join("；")).join("\n");
    await navigator.clipboard.writeText(text);
    setCopyMessage(`已复制 ${formatNumber(rows.length)} 个仓库诊断摘要`);
    window.setTimeout(() => setCopyMessage(""), 2200);
  }

  async function copyWarehouseDiagnostic(item: MovementWarehouseDiagnostic) {
    await navigator.clipboard.writeText(movementDiagnosticSupportText(item));
    setCopyMessage(`已复制 ${item.warehouseName || item.warehouseId} 排障单`);
    window.setTimeout(() => setCopyMessage(""), 2200);
  }

  async function copyUnmatchedSkuGovernance(item: MovementWarehouseDiagnostic) {
    await navigator.clipboard.writeText(movementUnmatchedSkuGovernanceText(item));
    setCopyMessage(`已复制 ${item.warehouseName || item.warehouseId} 未匹配 SKU 治理清单`);
    window.setTimeout(() => setCopyMessage(""), 2200);
  }

  async function copyMissingSkuOrders(item: MovementWarehouseDiagnostic) {
    await copyText(movementMissingSkuOrderText(item));
    setCopyMessage(`已复制 ${item.warehouseName || item.warehouseId} 缺 SKU 订单清单`);
    window.setTimeout(() => setCopyMessage(""), 2200);
  }

  async function copyOutOfWindowSkus(item: MovementWarehouseDiagnostic) {
    await navigator.clipboard.writeText(movementOutOfWindowSkuText(item));
    setCopyMessage(`已复制 ${item.warehouseName || item.warehouseId} 超窗订单清单`);
    window.setTimeout(() => setCopyMessage(""), 2200);
  }

  function downloadUnmatchedSkuGovernance(item: MovementWarehouseDiagnostic) {
    const rows = [
      ["仓库", "仓库ID", "诊断", "SKU", "国家", "订单行", "数量", "首次出库", "最近出库", "建议动作"],
      ...movementUnmatchedSkuRows(item).map((row) => [
        item.warehouseName || item.warehouseId,
        item.warehouseId,
        item.reasonLabel || item.reason,
        row.sku,
        row.country,
        row.orderRows,
        row.quantity,
        row.firstShippedAt,
        row.lastShippedAt || row.sampleShippedAt,
        "补齐产品档案/国家SKU/仓库SKU映射后重新同步订单",
      ]),
    ];
    downloadTextFile(`tongzhou-unmatched-sku-${item.warehouseId}-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"), "text/csv;charset=utf-8");
  }

  function downloadMissingSkuOrders(item: MovementWarehouseDiagnostic) {
    const rows = [
      ["仓库", "仓库ID", "诊断", "订单号", "订单ID", "货品ID", "商品名", "国家", "数量", "出库时间", "创建时间", "状态", "建议动作"],
      ...movementMissingSkuOrderRows(item).map((row) => [
        item.warehouseName || item.warehouseId,
        item.warehouseId,
        item.reasonLabel || item.reason,
        row.orderNo,
        row.orderId,
        row.goodsSkuId,
        row.productName,
        row.country,
        row.quantity,
        row.shippedAt,
        row.createdAt,
        row.status,
        "让WMS/仓库侧补齐订单明细SKU后重新同步订单",
      ]),
    ];
    downloadTextFile(`tongzhou-missing-sku-orders-${item.warehouseId}-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"), "text/csv;charset=utf-8");
  }

  function downloadOutOfWindowSkus(item: MovementWarehouseDiagnostic) {
    const rows = [
      ["仓库", "仓库ID", "诊断", "SKU", "国家", "订单行", "数量", "首次出库", "最近出库", "最近距今天数", "最远距今天数", "建议动作"],
      ...movementOutOfWindowSkuRows(item).map((row) => [
        item.warehouseName || item.warehouseId,
        item.warehouseId,
        item.reasonLabel || item.reason,
        row.sku,
        row.country,
        row.orderRows,
        row.quantity,
        row.firstShippedAt,
        row.lastShippedAt || row.sampleShippedAt,
        row.minAgeDays ?? "",
        row.maxAgeDays ?? "",
        "确认是否调整动销统计窗口/重同步近期订单/按历史停销处理",
      ]),
    ];
    downloadTextFile(`tongzhou-out-of-window-orders-${item.warehouseId}-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"), "text/csv;charset=utf-8");
  }

  function downloadDiagnostics() {
    downloadTextFile(`tongzhou-movement-diagnostics-${new Date().toISOString().slice(0, 10)}.csv`, diagnosticCsv, "text/csv;charset=utf-8");
  }

  return (
    <section className="panel movement-diagnostics-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Warehouse Diagnosis</p>
          <h2>仓库动销诊断</h2>
        </div>
        <div className="diagnostic-actions">
          <span className={`status-pill ${problemCount ? "warning" : "good"}`}>{problemCount ? `${problemCount} 个需关注` : "全部正常"}</span>
          <button className="ghost-button compact-button" type="button" onClick={() => void copyDiagnosticSummary()}>复制摘要</button>
          <button className="ghost-button compact-button" type="button" onClick={downloadDiagnostics}>下载诊断</button>
        </div>
      </div>
      {copyMessage ? <div className="notice good compact-notice">{copyMessage}</div> : null}
      <div className="movement-diagnostics-grid">
        {diagnostics.map((item) => (
          <article
            key={item.warehouseId}
            className={`movement-diagnostic-card ${diagnosticTone(item)}`}
          >
            <div>
              <strong>{item.warehouseName}</strong>
              <span>{item.providerName || item.providerId || "WMS"} · {item.country || "未配置国家"}</span>
            </div>
            <span className={`status-pill ${diagnosticTone(item)}`}>{item.reasonLabel}</span>
            <dl>
              <div>
                <dt>库存 SKU</dt>
                <dd>{formatNumber(item.inventorySku)}</dd>
              </div>
              <div>
                <dt>近90天订单</dt>
                <dd>{formatNumber(item.recentOrderRows)}</dd>
              </div>
              <div>
                <dt>已匹配订单</dt>
                <dd>{formatNumber(item.matchedOrderRows)}</dd>
              </div>
              <div>
                <dt>超窗订单</dt>
                <dd>{formatNumber(item.outOfWindowOrderRows)}</dd>
              </div>
            </dl>
            {item.skuFallbackMatchedRows ? <small>其中 {formatNumber(item.skuFallbackMatchedRows)} 单使用 SKU 唯一兜底匹配。</small> : null}
            {item.latestOrderSyncJob ? (
              <div className="movement-diagnostic-action order-sync-diagnostic">
                <strong>最近订单同步：{item.latestOrderSyncJob.status}</strong>
                <small>
                  分片 {formatNumber(item.latestOrderSyncJob.completedChunks)} / {formatNumber(item.latestOrderSyncJob.totalChunks)}
                  {item.latestOrderSyncJob.failedChunks ? `；失败 ${formatNumber(item.latestOrderSyncJob.failedChunks)}` : ""}
                  {`；订单 ${formatNumber(item.latestOrderSyncJob.orderCount)}`}
                </small>
                {item.latestOrderSyncJob.currentChunkLabel ? <small>当前分片：{item.latestOrderSyncJob.currentChunkLabel}</small> : null}
                {item.latestOrderSyncJob.lastMessage ? <small>{item.latestOrderSyncJob.lastMessage}</small> : null}
                {item.latestOrderSyncJob.failedChunkSamples?.length ? (
                  <small>失败分片：{item.latestOrderSyncJob.failedChunkSamples.map((chunk) => `${chunk.from}~${chunk.to}`).join("、")}</small>
                ) : null}
              </div>
            ) : null}
            {item.unmatchedOrderRows ? (
              <small>
                未匹配 {formatNumber(item.unmatchedOrderRows)} 单：
                {movementUnmatchedSkuRows(item).slice(0, 5).map((row) => `${row.sku}(${formatNumber(row.orderRows)}单)`).join("、")}
                {movementUnmatchedSkuRows(item).length > 5 ? ` 等 ${formatNumber(movementUnmatchedSkuRows(item).length)} 个 SKU` : ""}
              </small>
            ) : null}
            {item.outOfWindowOrderRows && movementOutOfWindowSkuRows(item).length ? (
              <small>
                超窗 {formatNumber(item.outOfWindowOrderRows)} 单：
                {movementOutOfWindowSkuRows(item).slice(0, 4).map((row) => `${row.sku}(${row.lastShippedAt || "-"}，距今${row.minAgeDays ?? "-"}天)`).join("、")}
              </small>
            ) : null}
            {item.missingSkuOrderRows && movementMissingSkuOrderRows(item).length ? (
              <small>
                缺 SKU {formatNumber(item.missingSkuOrderRows)} 单：
                {movementMissingSkuOrderRows(item).slice(0, 4).map((row) => `${row.orderNo || row.orderId || "无订单号"}(${row.productName || row.goodsSkuId || "无商品名"})`).join("、")}
              </small>
            ) : null}
            {item.actionTitle ? (
              <div className="movement-diagnostic-action">
                <strong>{item.actionTitle}</strong>
                {(item.actionItems || []).map((action) => <small key={action}>{action}</small>)}
              </div>
            ) : null}
            {item.message ? <small>{item.message}</small> : null}
            <div className="movement-diagnostic-card-actions">
              <button className="ghost-button compact-button" type="button" onClick={() => void copyWarehouseDiagnostic(item)}>
                复制排障单
              </button>
              {movementUnmatchedSkuRows(item).length ? (
                <>
                  <button className="ghost-button compact-button" type="button" onClick={() => void copyUnmatchedSkuGovernance(item)}>
                    复制未匹配SKU
                  </button>
                  <button className="ghost-button compact-button" type="button" onClick={() => downloadUnmatchedSkuGovernance(item)}>
                    下载治理清单
                  </button>
                </>
              ) : null}
              {movementOutOfWindowSkuRows(item).length ? (
                <>
                  <button className="ghost-button compact-button" type="button" onClick={() => void copyOutOfWindowSkus(item)}>
                    复制超窗订单
                  </button>
                  <button className="ghost-button compact-button" type="button" onClick={() => downloadOutOfWindowSkus(item)}>
                    下载超窗清单
                  </button>
                </>
              ) : null}
              {movementMissingSkuOrderRows(item).length ? (
                <>
                  <button className="ghost-button compact-button" type="button" onClick={() => void copyMissingSkuOrders(item)}>
                    复制缺SKU订单
                  </button>
                  <button className="ghost-button compact-button" type="button" onClick={() => downloadMissingSkuOrders(item)}>
                    下载缺SKU清单
                  </button>
                </>
              ) : null}
              <button className="ghost-button compact-button" type="button" onClick={() => onSelectWarehouse(item.warehouseId)}>
                查看该仓 SKU
              </button>
              <button className="ghost-button compact-button" type="button" disabled={syncing || item.running || !item.hasCredentials} onClick={() => onSyncWarehouseOrders(item.warehouseId)}>
                {item.running ? "同步中" : "重同步订单"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function AnalysisJump({ target, children }: { target: string; children: React.ReactNode }) {
  return (
    <button className="analysis-jump" type="button" aria-controls={target} onClick={() => {
      const panel = document.getElementById(target);
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "start" });
    }}>{children} ↓</button>
  );
}

function MovementBoard({
  refresh,
  onJob,
  orderSyncJob,
  initialWarehouse,
  onSyncOrders,
  syncing,
  canSync,
  canExport, canDiagnose,
  canCreateStockupDraft,
  onCreateStockupDraft,
}: {
  refresh: number;
  onJob: (job: OrderSyncJob) => void;
  orderSyncJob: OrderSyncJob | null;
  initialWarehouse: string;
  onSyncOrders: (warehouseIds?: string[]) => void;
  syncing: boolean;
  canSync: boolean;
  canExport: boolean;
  canDiagnose: boolean;
  canCreateStockupDraft: boolean;
  onCreateStockupDraft: (item: MovementPayload["items"][number], snapshotAt: string) => void;
}) {
  const [country, setCountry] = React.useState("全部");
  const [warehouse, setWarehouse] = React.useState(initialWarehouse || "全部");
  const [status, setStatus] = React.useState("全部");
  const [keywordInput, setKeywordInput] = React.useState("");
  const [keyword, setKeyword] = React.useState("");
  const [filterPresets, setFilterPresets] = React.useState<MovementFilterPreset[]>(readMovementFilterPresets);
  const [presetName, setPresetName] = React.useState("");
  const [sortKey, setSortKey] = React.useState<MovementSortKey>("sales90");
  const [sortDirection, setSortDirection] = React.useState<SortDirection>("desc");
  const [riskCopyMessage, setRiskCopyMessage] = React.useState("");
  const [selectedRiskItem, setSelectedRiskItem] = React.useState<MovementPayload["items"][number] | null>(null);
  React.useEffect(() => {
    if (initialWarehouse) setWarehouse(initialWarehouse);
  }, [initialWarehouse]);

  const [page, setPage] = React.useState(1);
  const [compactColumns, setCompactColumns] = React.useState(false);
  const [riskOnly, setRiskOnly] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const list = useMovementPage({
    country, warehouse, keyword, status, sortKey, sortDirection, page: String(page), riskOnly: riskOnly ? "1" : "0",
  }, refresh, setPage, onJob);
  const movementPayload = list.data;
  const pagination = movementPayload?.pagination;
  const attribution = movementPayload?.attribution;
  const pageSize = pagination?.pageSize ?? 50;
  const countries = pagination?.countries ?? [];
  const warehouses = pagination?.warehouses ?? [];
  const total = pagination?.total ?? 0;
  const riskCount = pagination?.risks ?? 0;
  const pages = pagination?.pages ?? 1;
  const currentPage = pagination?.page ?? 1;
  const offset = (currentPage - 1) * pageSize;
  React.useEffect(() => {
    setSelectedRiskItem(null);
    setRiskCopyMessage("");
  }, [movementPayload?.snapshotId, warehouse]);
  React.useEffect(() => {
    setPage(1);
  }, [country, warehouse, status, keyword, sortKey, sortDirection, riskOnly]);
  React.useEffect(() => {
    if (!selectedRiskItem) return;
    const previous = document.activeElement;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedRiskItem(null);
    };
    document.querySelector<HTMLButtonElement>(".risk-detail-drawer header button")?.focus();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [selectedRiskItem]);
  const statuses = ["全部", "国家待核对", "缺货", "补货预警", "滞销", "慢销", "无动销数据", "健康", "待核实"];
  const backgroundWarehouses = movementPayload?.syncState?.backgroundRunningWarehouses
    || (movementPayload?.orderSyncResults || []).filter((result) => result.backgroundRunning).map((result) => ({ warehouseId: result.warehouseId, message: result.message, orderCount: result.orderCount }));
  const failedAuthorizedWarehouses = (movementPayload?.orderSyncResults || []).filter((result) => !result.ok && result.hasCredentials && !result.backgroundRunning);
  const retainedWarehouseResults = (movementPayload?.orderSyncResults || []).filter((result) => result.usingPreviousSuccessfulData);
  const activeJob = orderSyncJob || movementPayload?.orderSyncJob || null;
  const jobRunning = Boolean(activeJob && ["queued", "running"].includes(activeJob.status));
  const backgroundSyncRunning = Boolean(backgroundWarehouses.length || jobRunning);
  const hasUsableOrderData = Boolean(movementPayload?.orderSyncedAt)
    && (movementPayload?.orderDataAvailable ?? true);
  const inventoryMetricsReady = Boolean(movementPayload?.inventorySyncedAt && movementPayload.counts.stockout !== undefined);
  const riskMetricsReady = inventoryMetricsReady && hasUsableOrderData;
  const hasRiskCoverage = (item: MovementPayload["items"][number]) => item.riskOrderCoverage !== "partial" && item.riskOrderCoverage !== "missing";
  const riskDataPartial = Boolean(movementPayload && (
    movementPayload.orderDataComplete === false || Object.values(movementPayload.warehouseCoverage || {}).includes("missing")
  ));
  const orderAgeDays = daysSince(movementPayload?.orderSyncedAt);
  const orderDataStale = riskMetricsReady && orderAgeDays !== null && orderAgeDays >= 2;
  const orderStatusLabel = !movementPayload
    ? "正在读取订单数据"
    : !movementPayload.orderSyncedAt
      ? "订单待同步"
    : backgroundSyncRunning
      ? hasUsableOrderData ? "同步中 · 展示已留存数据" : "订单同步中"
    : !hasUsableOrderData
      ? "订单数据不可用"
      : orderDataStale
        ? `订单 ${orderAgeDays} 天未更新`
      : retainedWarehouseResults.length
        ? "部分仓库沿用历史数据"
        : "订单已同步";
  const orderStatusTone = !movementPayload?.orderSyncedAt || backgroundSyncRunning || orderDataStale || retainedWarehouseResults.length
    ? "warning"
    : hasUsableOrderData
      ? "good"
      : "danger";
  const updateSort = (nextKey: MovementSortKey) => {
    if (nextKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDirection(["sku", "country", "status"].includes(nextKey) ? "asc" : "desc");
  };
  function persistFilterPresets(next: MovementFilterPreset[]) {
    setFilterPresets(next);
    saveMovementFilterPresets(next);
  }

  function saveCurrentFilterPreset() {
    const name = presetName.trim() || `${country}/${warehouse}/${status}`;
    const nextPreset: MovementFilterPreset = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name,
      country,
      warehouse,
      status,
      keyword,
      createdAt: new Date().toISOString(),
    };
    persistFilterPresets([nextPreset, ...filterPresets.filter((item) => item.name !== name)].slice(0, 12));
    setPresetName("");
  }

  function applyFilterPreset(preset: MovementFilterPreset) {
    setCountry(preset.country || "全部");
    setWarehouse(preset.warehouse || "全部");
    setStatus(preset.status || "全部");
    setKeywordInput(preset.keyword || "");
    setKeyword(preset.keyword || "");
  }

  function removeFilterPreset(id: string) {
    persistFilterPresets(filterPresets.filter((item) => item.id !== id));
  }

  async function exportList(copy: boolean) {
    setExporting(true);
    setRiskCopyMessage("");
    try {
      const rows = await list.exportRisks();
      if (copy) {
        await copyText(movementRiskExecutionText(rows));
        setRiskCopyMessage(`已复制 ${formatNumber(rows.length)} 个风险 SKU 执行清单`);
      } else {
        downloadTextFile(`tongzhou-movement-risk-queue-${new Date().toISOString().slice(0, 10)}.csv`, movementRiskExecutionCsv(rows), "text/csv;charset=utf-8");
        setRiskCopyMessage(`已导出 ${formatNumber(rows.length)} 个风险 SKU`);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setRiskCopyMessage(error instanceof Error ? error.message : "导出失败，请重试。");
    } finally {
      setExporting(false);
    }
  }
  const disableExport = !riskCount || !riskMetricsReady || exporting || list.pending || Boolean(list.error);

  return (
    <main className="movement-page analysis-layout movement-review">
      <section className="library-hero movement-hero">
        <div>
          <div className="analysis-caption">
            <h2>库存风险工作台</h2>
            <AnalysisJump target="risk-list">风险清单</AnalysisJump>
          </div>
          <details className="analysis-help">
            <summary>操作说明</summary>
            <span>先定位需要处理的风险 SKU，再查看计算依据并直接创建备货草稿。技术同步诊断已收纳到下方详情中。</span>
          </details>
          <div className="source-row">
            <span className={`status-pill ${orderStatusTone}`}>
              {orderStatusLabel}
            </span>
            <span>{!movementPayload ? "正在加载库存与订单缓存" : movementPayload.orderSyncedAt ? new Date(movementPayload.orderSyncedAt).toLocaleString("zh-CN") : "先同步订单后可看到销量走势"}</span>
            {movementPayload?.syncState?.usingCachedOrders ? <span>当前使用最近一次成功缓存</span> : null}
          </div>
        </div>
        {canSync ? (
          <button className="sync-button" onClick={() => onSyncOrders()} disabled={syncing || jobRunning}>
            <RefreshCw size={16} className={syncing || jobRunning ? "spinning" : ""} />
            {syncing ? "同步中" : "同步近90天订单"}
          </button>
        ) : <span className="status-pill muted">只读动销</span>}
      </section>

      {activeJob ? (
        <section className={`order-sync-status ${jobRunning ? "running" : activeJob.status === "completed" ? "good" : "warning"}`}>
          <div>
            <strong>订单后台同步：{activeJob.status}</strong>
            <span>{activeJob.currentWarehouseName || "无当前仓库"} {activeJob.currentChunkLabel ? `· ${activeJob.currentChunkLabel}` : ""}</span>
          </div>
          <div className="order-sync-progress">
            <span>{formatNumber(activeJob.completedChunks || 0)} / {formatNumber(activeJob.totalChunks || 0)} 分片</span>
            <span>{formatNumber(activeJob.totalOrders || 0)} 条订单</span>
            <span>{activeJob.completedAt ? formatDateTime(activeJob.completedAt) : activeJob.startedAt ? formatDateTime(activeJob.startedAt) : "等待开始"}</span>
          </div>
        </section>
      ) : null}

      {riskDataPartial || movementPayload?.riskSnapshot?.cached || backgroundSyncRunning ? (
        <section className="notice warning" role="status">
          {backgroundSyncRunning || movementPayload?.riskSnapshot?.cached ? "数据在后台更新，页面会自动刷新。" : ""}
          {riskDataPartial ? "风险数量基于可用仓库。缺少订单依据的商品列为待核实。" : ""}
        </section>
      ) : null}
      {attribution && (attribution.unmatchedRows > 0 || attribution.invalidDates > 0) ? (
        <div className="notice warning" role="status">
          近 90 天有 {formatNumber(attribution.unmatchedRows)} 行（{formatNumber(attribution.unmatchedQty)} 件）未匹配，其中 {attribution.countryConflicts} 行国家冲突。另有 {attribution.invalidDates} 行日期无效。以上未计入销量，请核对同步诊断。
        </div>
      ) : null}
      {orderDataStale ? (
        <section className="notice warning" role="status">
          当前先展示最近一次成功订单快照计算出的库存风险；订单数据已 {orderAgeDays} 天未更新，后台会自动重新同步，完成后页面将使用新数据重算。
        </section>
      ) : null}

      {movementPayload?.warehouseFreshness?.length ? (
        <section className="warehouse-freshness-strip">
          {movementPayload.warehouseFreshness.map((item) => (
            <button key={item.warehouseId} type="button" className={`freshness-chip ${item.running ? "running" : item.usingPreviousSuccessfulData || item.failed ? "warning" : item.ok ? "good" : "muted"}`} onClick={() => setWarehouse(item.warehouseId)}>
              <strong>{item.warehouseName}</strong>
              <span>{item.running ? "同步中" : item.usingPreviousSuccessfulData ? "沿用上次" : item.failed ? "异常" : item.ok ? "已更新" : "无订单"}</span>
              <small>{formatNumber(item.orderCount)} 单 {item.lastCompletedAt ? formatDateTime(item.lastCompletedAt) : ""}</small>
            </button>
          ))}
        </section>
      ) : null}

      {movementPayload?.snapshotId && movementPayload.reviewCount !== undefined && (
        <MovementReview key={movementPayload.snapshotId} snapshotId={movementPayload.snapshotId}
          count={movementPayload.reviewCount} canExport={canExport} refresh={list.retry}
          download={downloadTextFile} disabled={Boolean(list.error)} />
      )}
      <section className="metric-strip movement-metrics">
        <Metric title="缺货 SKU" value={riskMetricsReady ? formatNumber(movementPayload?.counts.stockout ?? 0) : "—"} note={riskMetricsReady ? "有销量但可售为 0" : "等待可用订单数据"} icon={AlertTriangle} tone="red" />
        <Metric title="补货预警" value={riskMetricsReady ? formatNumber(movementPayload?.counts.replenish ?? 0) : "—"} note={riskMetricsReady ? "可售天数低于补货周期" : "等待可用订单数据"} icon={PackageCheck} tone="orange" />
        <Metric title="慢销 / 滞销" value={riskMetricsReady ? formatNumber((movementPayload?.counts.slow ?? 0) + (movementPayload?.counts.stagnant ?? 0)) : "—"} note={riskMetricsReady ? "库存覆盖过高或无销量" : "等待可用订单数据"} icon={BarChart3} tone="blue" />
        <Metric title="仓库未建档" value={inventoryMetricsReady ? formatNumber(movementPayload?.counts.warehouseOnly ?? 0) : "—"} note={inventoryMetricsReady ? "仓库有库存但产品库缺失" : "等待可用库存数据"} icon={Boxes} tone="green" />
      </section>

      <form
        className="movement-filter-panel"
        onSubmit={(event) => {
          event.preventDefault();
          setKeyword(keywordInput);
        }}
      >
        <label className="catalog-search large">
          <Search size={17} />
          <input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="搜索 SKU、产品名、品牌、分类" />
        </label>
        <select aria-label="筛选国家" value={country} onChange={(event) => setCountry(event.target.value)}>
          <option value="全部">全部国家</option>
          {countries.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select aria-label="筛选仓库" value={warehouse} onChange={(event) => setWarehouse(event.target.value)}>
          <option value="全部">全部仓库</option>
          {warehouses.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
        <select aria-label="筛选动销状态" value={status} onChange={(event) => setStatus(event.target.value)}>
          {statuses.map((item) => (
            <option key={item} value={item}>{item === "全部" ? "全部状态" : item}</option>
          ))}
        </select>
        <button className="sync-button" type="submit">
          <Search size={16} />
          搜索
        </button>
      </form>

      {(keyword || keywordInput || riskOnly || country !== "全部" || warehouse !== "全部" || status !== "全部") && (
        <div className="risk-selection">
          <span>{[keyword && `搜索：${keyword}`, country !== "全部" && country,
            warehouse !== "全部" && (warehouses.find(item => item.id === warehouse)?.name || warehouse),
            status !== "全部" && status, riskOnly && "仅风险", keywordInput !== keyword && "新关键词待搜索"
          ].filter(Boolean).join(" · ")}</span>
          <button type="button" onClick={() => {
            setCountry("全部");
            setWarehouse("全部");
            setStatus("全部");
            setRiskOnly(false);
            setKeywordInput("");
            setKeyword("");
          }}>清除筛选</button>
        </div>
      )}
      <details className="movement-saved">
        <summary>常用筛选 · {filterPresets.length} 个预设</summary>
        <section className="movement-filter-presets">
        <div className="preset-save-row">
          <label>
            <span>保存当前筛选</span>
            <input value={presetName} onChange={(event) => setPresetName(event.target.value)} placeholder={`${country}/${warehouse}/${status}`} />
          </label>
          <button className="ghost-button compact-button" type="button" onClick={saveCurrentFilterPreset}>保存预设</button>
        </div>
        {filterPresets.length ? (
          <div className="preset-chip-row" aria-label="已保存的动销筛选">
            {filterPresets.map((preset) => (
              <span className="preset-chip" key={preset.id}>
                <button type="button" onClick={() => applyFilterPreset(preset)}>
                  {preset.name}
                  <small>{[preset.country, preset.status, preset.keyword].filter((item) => item && item !== "全部").join(" / ") || "全部条件"}</small>
                </button>
                <button type="button" aria-label={`删除筛选预设：${preset.name}`} onClick={() => removeFilterPreset(preset.id)}>
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <span className="preset-empty">还没有保存的筛选。可把常看的仓库、状态或关键词保存为日常巡检入口。</span>
        )}
      </section>

      </details>
      {backgroundWarehouses.length && !hasUsableOrderData ? (
        <section className="notice warning">
          {backgroundWarehouses.length} 个仓库正在同步。可在技术诊断中查看进度。
        </section>
      ) : null}

      {failedAuthorizedWarehouses.length ? (
        <section className="notice warning">
          {failedAuthorizedWarehouses.length} 个仓库同步异常。已有成功快照继续展示，可展开技术诊断查看原因。
        </section>
      ) : null}

      <section className="panel movement-table-panel" id="risk-list" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">SKU Risk Queue</p>
            <h2>风险 SKU 清单</h2>
          </div>
          <div className="movement-risk-toolbar">
            <span className="status-pill muted">{formatNumber(pagination?.filtered ?? 0)} 个 SKU</span>
            <button className="ghost-button compact-button" type="button" aria-pressed={riskOnly} onClick={() => setRiskOnly(!riskOnly)}>仅风险 · {formatNumber(riskCount)}</button>
            <button className="ghost-button compact-button" type="button" aria-pressed={compactColumns} onClick={() => setCompactColumns(value => !value)}>{compactColumns ? "全部列" : "精简列"}</button>
            {canExport && <>
            <button className="ghost-button compact-button" type="button" onClick={() => void exportList(true)} disabled={disableExport}>
              <Copy size={14} />
              复制风险清单
            </button>
            <button className="ghost-button compact-button" type="button" onClick={() => void exportList(false)} disabled={disableExport}>
              <Download size={14} />
              导出全部筛选风险 CSV
            </button>
            </>}
          </div>
        </div>
        {riskCopyMessage && <div className="notice compact-notice" role="status">{riskCopyMessage}</div>}
        <div className="risk-mobile-sort">
          <label htmlFor="risk-sort">排序</label>
          <select id="risk-sort" value={sortKey} onChange={(event) => updateSort(event.target.value as MovementSortKey)}>
            <option value="sku">SKU</option>
            <option value="country">国家</option>
            <option value="availableQty">库存</option>
            <option value="daysCover">可售天数</option>
            <option value="status">状态</option>
            {[3, 7, 15, 30, 60, 90].map(days => <option key={days} value={`sales${days}`}>{days} 天销量</option>)}
            <option value="avgDaily7">7 天日均销量</option>
          </select>
          <button type="button" onClick={() => updateSort(sortKey)}>{sortDirection === "asc" ? "升序 ↑" : "降序 ↓"}</button>
        </div>
        {list.snapshotNotice && !list.pending && !list.error && <div className="notice compact-notice" role="status">
          数据已更新，已返回第一页。<button type="button" onClick={list.dismissNotice}>知道了</button>
        </div>}
        {exporting && <div role="status">正在准备全部筛选风险…</div>}
        {list.error && <div className="notice warning" role="alert">{list.error}<button type="button" onClick={list.retry}>重新读取</button></div>}
        {list.pending && !list.hasCurrentData ? <div className="risk-loading" role="status">{list.slow ? "本次加载较慢，仍在读取库存风险清单，请稍候…" : "正在读取风险清单…"}</div>
          : !list.hasCurrentData ? null : <>
          <nav className="risk-pages" aria-label="风险清单分页">
            <span aria-live="polite">{total ? `${offset + 1}–${Math.min(offset + pageSize, total)} / ${total} 条` : "没有符合条件的 SKU"}</span>
            <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>上一页</button>
            <select aria-label="跳转页码" value={currentPage} onChange={(event) => setPage(Number(event.target.value))}>
              {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} / {pages} 页</option>)}
            </select>
            <button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>下一页</button>
          </nav>
          <div className={compactColumns ? "movement-table risk-compact" : "movement-table risk-full"}>
          <div className="movement-row movement-head">
            <SortHeader label="SKU / 产品" sortKey="sku" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="国家" sortKey="country" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="库存" sortKey="availableQty" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            {!compactColumns && <>
            <SortHeader label="3天" sortKey="sales3" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="7天" sortKey="sales7" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="15天" sortKey="sales15" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="30天" sortKey="sales30" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="60天" sortKey="sales60" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="90天" sortKey="sales90" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="日均销量" sortKey="avgDaily7" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <span>趋势</span>
            </>}
            <SortHeader label="可售天数" sortKey="daysCover" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <SortHeader label="状态" sortKey="status" activeKey={sortKey} direction={sortDirection} onSort={updateSort} />
            <span>处理</span>
          </div>
          {movementPayload?.items.map((item) => (
            <article className="movement-row" key={`${item.country}-${item.sku}-${item.id}`}>
              <div className="movement-product">
                <MovementThumb item={item} />
                <div>
                  <strong>{item.sku}</strong>
                  {item.name && item.name !== item.sku && <span>{item.name}</span>}
                  {item.source === "warehouse_only" ? <small>仓库 SKU 未建档</small> : null}
                </div>
              </div>
              <span>{item.country}</span>
              <InventoryBreakdown item={item} />
              {!compactColumns && <>
              {hasRiskCoverage(item) ? <>
                <SalesWindowCell days={3} value={item.sales3} />
                <SalesWindowCell days={7} value={item.sales7} />
                <SalesWindowCell days={15} value={item.sales15} />
                <SalesWindowCell days={30} value={item.sales30} />
                <SalesWindowCell days={60} value={item.sales60} />
                <SalesWindowCell days={90} value={item.sales90} />
              </> : [3, 7, 15, 30, 60, 90].map(days => <span key={days}>—</span>)}
              <span className="movement-daily">
                <strong>{hasRiskCoverage(item) ? "7日 " + formatDecimal(item.avgDaily7) : "—"}</strong>
                {hasRiskCoverage(item) && <small>30日 {formatDecimal(item.avgDaily30)}</small>}
              </span>
              {hasRiskCoverage(item) ? <Sparkline values={item.trend30} /> : <span>—</span>}
              </>}
              {hasRiskCoverage(item) ? <DaysCoverInsight item={item} /> : <span>—</span>}
              {!hasRiskCoverage(item) ? <span className="status-pill warning">待核实</span>
                : item.dataGap === "country_conflict" ? <span className="status-pill warning">国家待核对</span>
                : <span><MovementStatusInsight item={item} />{item.riskOrderCoverage === "cached" && <small> 沿用上次</small>}</span>}
              <button className="ghost-button compact-button" type="button" disabled={!hasRiskCoverage(item)} onClick={() => setSelectedRiskItem(item)}>
                查看依据
              </button>
            </article>
          ))}
        </div></>}
      </section>

      {canDiagnose && <details className="panel movement-diagnostics-disclosure" onToggle={(event) => list.setDiagnosticsOpen(event.currentTarget.open)}>
        <summary>
          <span><strong>数据同步与技术诊断</strong><small>查看仓库连接、分页完整性、失败分片和重试入口</small></span>
          <ChevronDown size={18} />
        </summary>
        {list.diagnosticsOpen && (list.diagnosticError ? (
          <div role="alert">{list.diagnosticError}<button type="button" onClick={list.retry}>刷新清单</button></div>
        ) : !list.diagnostics ? <div role="status">正在读取诊断…</div> : <MovementDiagnosticsPanel
          diagnostics={list.diagnostics}
          onSelectWarehouse={setWarehouse}
          onSyncWarehouseOrders={(warehouseId) => onSyncOrders([warehouseId])}
          syncing={!canSync || syncing || jobRunning}
        />)}
      </details>}

      {selectedRiskItem ? (
        <div className="modal-layer risk-detail-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRiskItem(null); }}>
          <section className="risk-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="risk-detail-title">
            <header>
              <div>
                <p className="eyebrow">Risk evidence</p>
                <h2 id="risk-detail-title">{selectedRiskItem.sku} · {selectedRiskItem.name}</h2>
                <span>{selectedRiskItem.country} · {selectedRiskItem.identityScope || "SKU×国家"}</span>
              </div>
              <button className="icon-button" type="button" aria-label="关闭风险详情" onClick={() => setSelectedRiskItem(null)}><X size={18} /></button>
            </header>
            <div className="risk-detail-status-row">
              <span className={`status-pill ${alertClass(selectedRiskItem.status)}`}>{selectedRiskItem.status}</span>
              <span className={`status-pill ${selectedRiskItem.dataCompleteness === "complete" ? "good" : "warning"}`}>
                {selectedRiskItem.dataCompleteness === "complete" ? "数据完整" : selectedRiskItem.dataCompleteness === "partial" ? "数据不完整" : selectedRiskItem.source === "warehouse_only" ? "商品未建档" : "待核实"}
              </span>
              <small>快照 {movementPayload?.generatedAt ? formatDateTime(movementPayload.generatedAt) : "未提供"}</small>
            </div>
            <div className="risk-evidence-grid">
              <div><span>可售库存</span><strong>{formatNumber(selectedRiskItem.availableQty)} {selectedRiskItem.unit}</strong><small>在途 {formatNumber(selectedRiskItem.inTransitQty)}</small></div>
              <div><span>7 / 30 日销量</span><strong>{formatNumber(selectedRiskItem.sales7)} / {formatNumber(selectedRiskItem.sales30)}</strong><small>90日 {formatNumber(selectedRiskItem.sales90)}</small></div>
              <div>
                <span>昨日出库数量</span>
                <strong>{selectedRiskItem.yesterdayOutboundQty == null ? "待同步" : `${formatNumber(selectedRiskItem.yesterdayOutboundQty)} ${selectedRiskItem.unit}`}</strong>
                <small>{movementPayload?.evidence?.outboundAvailable ? `${movementPayload.evidence.date} 已出库订单明细` : "完成今日订单同步后显示"}</small>
              </div>
              <div>
                <span>昨日有效订单预占</span>
                <strong>{selectedRiskItem.yesterdayReservedQty == null ? "无昨日快照" : `${formatNumber(selectedRiskItem.yesterdayReservedQty)} ${selectedRiskItem.unit}`}</strong>
                <small>{movementPayload?.evidence?.reservedAvailable ? `${movementPayload.evidence.date} 库存快照锁定量` : "昨日库存快照尚未生成"}</small>
              </div>
              <div><span>加权日均</span><strong>{formatDecimal(selectedRiskItem.calculation?.dailySalesBasis ?? selectedRiskItem.dailyWeighted)}</strong><small>{selectedRiskItem.calculation?.window || "3/7/30/90天"}</small></div>
              <div><span>预计断货</span><strong>{selectedRiskItem.estimatedStockoutDate || "无法估算"}</strong><small>{selectedRiskItem.daysCover === null ? "当前窗口无有效销量" : `约 ${formatDecimal(selectedRiskItem.daysCover)} 天`}</small></div>
            </div>
            <section className="risk-calculation-card">
              <strong>计算依据</strong>
              <p>{selectedRiskItem.calculation?.formula || "使用近期多窗口销量估算日均消耗"}</p>
              <small>规则 {selectedRiskItem.calculation?.ruleVersion || "movement-v2"} · 在途库存不计入可售天数 · {selectedRiskItem.dataGap ? "待核对后备货" : `建议备货 ${formatNumber(selectedRiskItem.replenishQty)} ${selectedRiskItem.unit}`}</small>
            </section>
            <section className="risk-calculation-card">
              <strong>处理建议</strong>
              <p>{selectedRiskItem.dataGap === "country_conflict" ? "存在同码跨国订单，核对国家映射后再备货。" : selectedRiskItem.suggestion}</p>
            </section>
            <footer>
              <button className="ghost-button" type="button" onClick={() => setSelectedRiskItem(null)}>暂不处理</button>
              {canCreateStockupDraft ? <button className="sync-button" type="button" onClick={() => onCreateStockupDraft(selectedRiskItem, movementPayload?.generatedAt || "")} disabled={list.pending || Boolean(list.error) || !riskMetricsReady || !hasRiskCoverage(selectedRiskItem) || Boolean(selectedRiskItem.dataGap) || selectedRiskItem.source === "warehouse_only" || selectedRiskItem.replenishQty <= 0}>
                <PackageCheck size={16} />创建备货草稿
              </button> : null}
            </footer>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function StockupCenter({
  canViewCapital,
  pageMode = "workflow",
  stockupPayload,
  workflowPayload,
  onRefreshWorkflow,
  onSyncStockup,
  onDecision,
  onCreatePlan,
  onUpdatePlanStatus,
  onOpenExecution,
  onLoadMoreInbound,
  syncing,
  canManage = false,
  draftSeed = null,
  onDraftSeedConsumed,
}: {
  canViewCapital: boolean;
  pageMode?: "workflow" | "recommendations";
  stockupPayload: StockupPayload | null;
  workflowPayload: StockupWorkflowPayload | null;
  onRefreshWorkflow: () => Promise<StockupWorkflowPayload>;
  onSyncStockup: () => void;
  onDecision: (item: StockupPayload["recommendations"][number], action: "accept" | "abandon" | "restore") => Promise<boolean>;
  onCreatePlan: (item: StockupPayload["recommendations"][number], input: { quantity: number; planType: "purchase" | "outsourcing"; owner: string; expectedArrivalAt: string; note: string }) => Promise<void>;
  onUpdatePlanStatus: (id: string, status: "draft" | "ordered" | "in_production" | "arrived" | "cancelled") => Promise<void>;
  onOpenExecution: () => void;
  onLoadMoreInbound?: (limit: number) => Promise<void>;
  syncing: boolean;
  canManage?: boolean;
  draftSeed?: StockupDraftSeed | null;
  onDraftSeedConsumed?: () => void;
}) {
  const recommendations = stockupPayload?.recommendations ?? [];
  const abandonedRecommendations = stockupPayload?.abandonedRecommendations ?? [];
  const plans = stockupPayload?.plans ?? [];
  const inboundOrders = stockupPayload?.inboundOrders ?? [];
  const syncResults = stockupPayload?.syncResults ?? [];
  const acceptedRecommendations = recommendations.filter((item) => item.decisionStatus === "accepted" && !item.workflowDemandRecordId);
  const activePlans = plans.filter((plan) => !["arrived", "cancelled"].includes(plan.status));
  const arrivedPlans = plans
    .filter((plan) => plan.status === "arrived")
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  const [planDrafts, setPlanDrafts] = React.useState<Record<string, { open: boolean; quantity: number; planType: "purchase" | "outsourcing"; owner: string; expectedArrivalAt: string; note: string }>>({});
  const [planCopyMessage, setPlanCopyMessage] = React.useState("");
  const [reviewCopyMessage, setReviewCopyMessage] = React.useState("");
  const [workflowTab, setWorkflowTab] = React.useState<"overview" | "demands" | "execution" | "costs" | "ledger" | "coding">("overview");
  const [inboundLimit, setInboundLimit] = React.useState(100);
  const [inboundLoading, setInboundLoading] = React.useState(false);

  const isRecommendationPage = pageMode === "recommendations";
  const inboundTotal = stockupPayload?.pagination?.inbound?.total ?? inboundOrders.length;
  async function loadMoreInbound() {
    if (!onLoadMoreInbound || inboundLoading || inboundOrders.length >= inboundTotal) return;
    const nextLimit = Math.min(inboundTotal, Math.max(inboundOrders.length, inboundLimit) + 100);
    setInboundLoading(true);
    try {
      await onLoadMoreInbound(nextLimit);
      setInboundLimit(nextLimit);
    } finally {
      setInboundLoading(false);
    }
  }

  React.useEffect(() => {
    if (draftSeed && !isRecommendationPage && canManage) setWorkflowTab("demands");
  }, [draftSeed, isRecommendationPage, canManage]);

  React.useEffect(() => {
    if (!canManage && !["overview", "ledger"].includes(workflowTab)) setWorkflowTab("overview");
  }, [canManage, workflowTab]);

  const currentCounts = workflowPayload?.counts;
  const actionQueue = [
    { tab: "coding" as const, label: "给外采新品分配 SKU", count: currentCounts?.codingQueue ?? 0, hint: "编码完成后才能进入正式执行" },
    { tab: "demands" as const, label: "受理并检查备货需求", count: currentCounts?.pendingDemands ?? 0, hint: "核对产品、数量、目的仓和备货方式" },
    { tab: "execution" as const, label: "推进采购 / 生产", count: currentCounts?.pendingExecutionLines ?? 0, hint: "更新已下单、已完工和检验合格数量" },
    { tab: "execution" as const, label: "登记实际发货", count: currentCounts?.pendingShipmentLines ?? 0, hint: "录入实际发货数量、重量和体积" },
    { tab: "costs" as const, label: "登记运费并分摊", count: currentCounts?.pendingCostShipments ?? 0, hint: "选择重量、体积、数量或货值口径" },
    { tab: "costs" as const, label: "复核并锁定到仓成本", count: currentCounts?.pendingLockShipments ?? 0, hint: "确认 SKU 到仓单价后锁定版本" },
  ].filter((item) => item.count > 0);
  const nextAction = actionQueue[0];

  function planFor(item: StockupPayload["recommendations"][number]) {
    return plans.find((plan) => plan.recommendationKey === item.recommendationKey && !["arrived", "cancelled"].includes(plan.status));
  }

  function draftFor(item: StockupPayload["recommendations"][number]) {
    const key = item.recommendationKey || `${item.country}-${item.sku}`;
    return planDrafts[key] || {
      open: false,
      quantity: Math.max(0, item.netReplenishQty ?? item.replenishQty ?? 0),
      planType: item.outsourcingInProductionQty > 0 ? "purchase" : "purchase",
      owner: "",
      expectedArrivalAt: new Date(Date.now() + Math.max(1, Number(item.leadDays) || 30) * 86400000).toISOString().slice(0, 10),
      note: "",
    };
  }

  function updatePlanDraft(item: StockupPayload["recommendations"][number], patch: Partial<ReturnType<typeof draftFor>>) {
    const key = item.recommendationKey || `${item.country}-${item.sku}`;
    setPlanDrafts((current) => ({ ...current, [key]: { ...draftFor(item), ...patch } }));
  }

  async function submitPlan(item: StockupPayload["recommendations"][number]) {
    const draft = draftFor(item);
    await onCreatePlan(item, {
      quantity: Number(draft.quantity) || 0,
      planType: draft.planType,
      owner: draft.owner,
      expectedArrivalAt: draft.expectedArrivalAt,
      note: draft.note,
    });
    const key = item.recommendationKey || `${item.country}-${item.sku}`;
    setPlanDrafts((current) => ({ ...current, [key]: { ...draft, open: false } }));
  }

  async function copyPlanExecutionSummary(targetPlans = activePlans) {
    await copyText(stockupPlanExecutionText(targetPlans));
    setPlanCopyMessage(targetPlans.length === 1 ? "已复制该备货计划下单信息" : `已复制 ${formatNumber(targetPlans.length)} 个未完成备货计划`);
    window.setTimeout(() => setPlanCopyMessage(""), 1800);
  }

  function downloadPlanExecutionCsv() {
    downloadTextFile(`tongzhou-stockup-plans-${new Date().toISOString().slice(0, 10)}.csv`, stockupPlanExecutionCsv(activePlans), "text/csv;charset=utf-8");
    setPlanCopyMessage("已下载备货计划执行 CSV");
    window.setTimeout(() => setPlanCopyMessage(""), 1800);
  }

  async function copyArrivedPlanReviewSummary() {
    await copyText(stockupPlanReviewText(arrivedPlans));
    setReviewCopyMessage(`已复制 ${formatNumber(arrivedPlans.length)} 个到仓复盘计划`);
    window.setTimeout(() => setReviewCopyMessage(""), 1800);
  }

  async function copyArrivedPlanReviewItem(plan: StockupPlanItem) {
    await copyText(stockupPlanReviewText([plan]));
    setReviewCopyMessage(`已复制 ${plan.sku} 到仓复盘`);
    window.setTimeout(() => setReviewCopyMessage(""), 1800);
  }

  function downloadArrivedPlanReviewCsv() {
    downloadTextFile(`tongzhou-stockup-arrived-review-${new Date().toISOString().slice(0, 10)}.csv`, stockupPlanReviewCsv(arrivedPlans), "text/csv;charset=utf-8");
    setReviewCopyMessage("已下载到仓复盘 CSV");
    window.setTimeout(() => setReviewCopyMessage(""), 1800);
  }

  const workflowTabs = ([
    ["overview", "链路总览", workflowPayload?.counts.activeWorkItems ?? 0],
    ["demands", "备货需求", workflowPayload?.counts.pendingDemands ?? 0],
    ["costs", "发货与成本", (workflowPayload?.counts.pendingCostShipments ?? 0) + (workflowPayload?.counts.pendingLockShipments ?? 0)],
    ["ledger", "到仓成本台账", 0],
    ["coding", "新品编码", workflowPayload?.counts.codingQueue ?? 0],
  ] as const).filter(([key]) => canManage || ["overview", "ledger"].includes(String(key)));

  return (
    <main className={`movement-page stockup-page stockup-ops-page ${isRecommendationPage ? "stockup-recommendation-page" : ""}`}>
      {isRecommendationPage ? (
        <section className="stockup-command-bar">
          <div>
            <h2>备货建议</h2>
            <div className="supply-jumps">
              <AnalysisJump target="supply-checks">建议清单</AnalysisJump>
              {acceptedRecommendations.length > 0 && <AnalysisJump target="supply-accepted">待送入流程 {acceptedRecommendations.length}</AnalysisJump>}
              {activePlans.length > 0 && <AnalysisJump target="supply-active">计划跟踪 {activePlans.length}</AnalysisJump>}
              {arrivedPlans.length > 0 && <AnalysisJump target="supply-arrived">到仓复盘 {arrivedPlans.length}</AnalysisJump>}
              {abandonedRecommendations.length > 0 && <AnalysisJump target="supply-dismissed">已放弃 {abandonedRecommendations.length}</AnalysisJump>}
              <AnalysisJump target="supply-wms">WMS 明细 {inboundOrders.length}</AnalysisJump>
            </div>
          </div>
          <div className="stockup-command-actions">
            <span className="status-pill good">建议 SKU {formatNumber(stockupPayload?.counts.recommendations ?? 0)}</span>
            <span className="status-pill muted">净建议 {formatNumber(stockupPayload?.counts.netRecommendedQty ?? 0)}</span>
            {canManage ? <><button className="ghost-button compact-button" type="button" onClick={onSyncStockup} disabled={syncing}><RefreshCw size={15} className={syncing ? "spinning" : ""} />{syncing ? "同步中" : "同步 WMS"}</button></> : <span className="status-pill muted">只读查看</span>}
          </div>
        </section>
      ) : <>
      <section className="stockup-command-bar">
        <div>
          <p className="eyebrow">今日备货工作台</p>
          <h2>{nextAction ? nextAction.label : "当前测试链路没有待办"}</h2>
          <p>{nextAction ? nextAction.hint : "可以从“备货需求”新建一条测试需求，系统会引导你完成后续步骤。"}</p>
        </div>
        <div className="stockup-command-actions">
          <span className="status-pill good"><Check size={14} />仅显示中台新流程数据</span>
          {canManage ? (nextAction ? <button className="sync-button" type="button" onClick={() => nextAction.tab === "execution" ? onOpenExecution() : setWorkflowTab(nextAction.tab)}>处理 {nextAction.count} 项</button> : <button className="sync-button" type="button" onClick={() => setWorkflowTab("demands")}><Plus size={16} />新建测试需求</button>) : <span className="status-pill muted">只读查看</span>}
          <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onRefreshWorkflow()} title="重新读取简道云业务数据"><RefreshCw size={15} className={syncing ? "spinning" : ""} />刷新</button>
        </div>
      </section>

      <section className="stockup-task-strip" aria-label="备货待办">
        {[
          ["demands", "需求", currentCounts?.pendingDemands ?? 0, "录入 / 受理"],
          ["coding", "编码", currentCounts?.codingQueue ?? 0, "新品分配 SKU"],
          ["execution", "执行", currentCounts?.activeExecutionLines ?? 0, "采购生产与发货"],
          ["costs", "成本", (currentCounts?.pendingCostShipments ?? 0) + (currentCounts?.pendingLockShipments ?? 0), "运费分摊与锁定"],
        ].map(([tab, label, count, note]) => <button type="button" key={String(tab)} disabled={!canManage} onClick={() => tab === "execution" ? onOpenExecution() : setWorkflowTab(tab as typeof workflowTab)}><span>{label}</span><strong>{Number(count) > 0 ? formatNumber(Number(count)) : "—"}</strong><small>{note}</small></button>)}
      </section>

      <section className="stockup-workflow-shell">
        <div className="stockup-workflow-tabs" role="tablist" aria-label="备货业务链路">
          {workflowTabs.map(([key, label, count]) => (
            <button className={workflowTab === key ? "active" : ""} type="button" role="tab" aria-selected={workflowTab === key} onClick={() => setWorkflowTab(key)} key={key}>
              <span>{label}</span>
              <strong>{count > 0 ? formatNumber(count) : ""}</strong>
            </button>
          ))}
        </div>
        {workflowPayload?.historyHidden ? <div className="workflow-scope-note"><Check size={15} /><span>历史备货单已隐藏，本页只用于本轮中台链路测试；原数据仍安全保留在简道云。</span></div> : null}
        {workflowPayload?.warnings?.length ? (
          <div className="notice warning compact-notice">{workflowPayload.warnings.join("；")}</div>
        ) : null}
        {workflowTab === "overview" ? <StockupWorkflowOverview payload={workflowPayload} /> : null}
        {canManage && workflowTab === "demands" ? <StockupDemandWorkbench payload={workflowPayload} onRefresh={onRefreshWorkflow} seed={draftSeed} onSeedConsumed={onDraftSeedConsumed} /> : null}
        {canManage && workflowTab === "costs" ? <StockupCostWorkbench payload={workflowPayload} onRefresh={onRefreshWorkflow} onLocked={() => setWorkflowTab("ledger")} /> : null}
        {workflowTab === "ledger" ? <StockupCostLedger payload={workflowPayload} /> : null}
        {canManage && workflowTab === "coding" ? <ProductCodingWorkbench payload={workflowPayload} onRefresh={onRefreshWorkflow} /> : null}
      </section>
      </>}
      {isRecommendationPage && acceptedRecommendations.length ? (
        <section className="panel stockup-panel accepted-stockup-panel" id="supply-accepted" tabIndex={-1}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Accepted Tasks</p>
              <h2>待送入正式流程</h2>
            </div>
            <span className="status-pill good">{formatNumber(acceptedRecommendations.length)} 个 SKU</span>
          </div>
          <div className="accepted-task-grid">
            {acceptedRecommendations.slice(0, 8).map((item) => (
              <article key={item.recommendationKey || `${item.country}-${item.sku}`}>
                <div>
                  <strong>{item.sku}</strong>
                  <span>{item.name}</span>
                </div>
                <dl>
                  <div>
                    <dt>净建议</dt>
                    <dd>{formatNumber(item.netReplenishQty)} {item.unit}</dd>
                  </div>
                  <div>
                    <dt>可售天数</dt>
                    <dd>{formatDaysCover(item.daysCover)} 天</dd>
                  </div>
                  <div>
                    <dt>委外在产</dt>
                    <dd>{formatNumber(item.outsourcingInProductionQty)} {item.unit}</dd>
                  </div>
                </dl>
                <StockupFormulaInsight item={item} />
                <small>{item.decisionAt ? `采纳时间：${formatDateTime(item.decisionAt)}；尚未写入简道云正式需求。` : "已采纳，尚未写入简道云正式需求。"}</small>
                {planFor(item) ? (
                  <div className="accepted-plan-summary">
                    <span className="status-pill good">{stockupPlanStatusLabel(planFor(item)?.status || "")}</span>
                    <small>{stockupPlanTypeLabel(planFor(item)?.planType || "")} · {formatNumber(planFor(item)?.quantity || 0)} {planFor(item)?.unit || item.unit}</small>
                    <small>负责人：{planFor(item)?.owner || "未指定"} · 预计到仓：{planFor(item)?.expectedArrivalAt || "未设置"}</small>
                  </div>
                ) : null}
                {canManage && !planFor(item) && draftFor(item).open ? (
                  <div className="stockup-plan-form">
                    <label>
                      <span>计划数量</span>
                      <input type="number" min={0} value={draftFor(item).quantity} onChange={(event) => updatePlanDraft(item, { quantity: Number(event.target.value) })} />
                    </label>
                    <label>
                      <span>计划类型</span>
                      <select value={draftFor(item).planType} onChange={(event) => updatePlanDraft(item, { planType: event.target.value as "purchase" | "outsourcing" })}>
                        <option value="purchase">现货采购</option>
                        <option value="outsourcing">定制加工（待规划）</option>
                      </select>
                    </label>
                    <label>
                      <span>负责人</span>
                      <input value={draftFor(item).owner} onChange={(event) => updatePlanDraft(item, { owner: event.target.value })} placeholder="采购/跟单负责人" />
                    </label>
                    <label>
                      <span>预计到仓</span>
                      <input type="date" value={draftFor(item).expectedArrivalAt} onChange={(event) => updatePlanDraft(item, { expectedArrivalAt: event.target.value })} />
                    </label>
                    <label className="stockup-plan-note">
                      <span>备注</span>
                      <textarea value={draftFor(item).note} onChange={(event) => updatePlanDraft(item, { note: event.target.value })} placeholder="供应商、批次、审批或异常说明" />
                    </label>
                    <div className="stockup-plan-actions">
                      <button className="sync-button compact-button" type="button" disabled={syncing || !(draftFor(item).quantity > 0)} onClick={() => void submitPlan(item)}>创建计划</button>
                      <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => updatePlanDraft(item, { open: false })}>取消</button>
                    </div>
                  </div>
                ) : null}
                {canManage ? <div className="accepted-task-actions">
                  <button className="sync-button compact-button" type="button" disabled={syncing || !(item.netReplenishQty > 0)} onClick={() => onDecision(item, "accept")}>送入正式采购 / 生产流程</button>
                  {planFor(item) ? (
                    <div className="stockup-plan-actions">
                      <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(planFor(item)!.id, "ordered")}>已下单</button>
                      <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(planFor(item)!.id, "in_production")}>生产/在途</button>
                      <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(planFor(item)!.id, "arrived")}>已到仓</button>
                    </div>
                  ) : (
                    <button className="sync-button compact-button" type="button" disabled={syncing} onClick={() => updatePlanDraft(item, { open: true })}>创建计划</button>
                  )}
                  <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => onDecision(item, "restore")}>退回提醒</button>
                </div> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {isRecommendationPage && activePlans.length ? (
        <section className="panel stockup-panel stockup-plan-panel active-plan-panel" id="supply-active" tabIndex={-1}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Plan Tracking</p>
              <h2>备货计划跟踪</h2>
            </div>
            <div className="stockup-plan-toolbar">
              <span className="status-pill good">{formatNumber(activePlans.length)} 个未完成计划</span>
              <button className="ghost-button compact-button" type="button" onClick={() => void copyPlanExecutionSummary()}>
                <Copy size={14} />
                复制执行摘要
              </button>
              <button className="ghost-button compact-button" type="button" onClick={downloadPlanExecutionCsv}>
                <Download size={14} />
                下载执行CSV
              </button>
            </div>
          </div>
          {planCopyMessage ? <div className="notice good compact-notice">{planCopyMessage}</div> : null}
          <div className="stockup-plan-grid">
            {activePlans.slice(0, 12).map((plan) => (
              <article key={plan.id}>
                <div>
                  <strong>{plan.sku}</strong>
                  <span>{plan.name || plan.country}</span>
                </div>
                <dl>
                  <div>
                    <dt>计划数量</dt>
                    <dd>{formatNumber(plan.quantity)} {plan.unit}</dd>
                  </div>
                  <div>
                    <dt>类型</dt>
                    <dd>{stockupPlanTypeLabel(plan.planType)}</dd>
                  </div>
                  <div>
                    <dt>状态</dt>
                    <dd>{stockupPlanStatusLabel(plan.status)}</dd>
                  </div>
                </dl>
                <small>负责人：{plan.owner || "未指定"} · 预计到仓：{plan.expectedArrivalAt || "未设置"}</small>
                {plan.note ? <small>{plan.note}</small> : null}
                <div className="stockup-plan-actions">
                  <button className="ghost-button compact-button" type="button" onClick={() => void copyPlanExecutionSummary([plan])}>
                    复制下单信息
                  </button>
                  {canManage ? <>
                    <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(plan.id, "ordered")}>已下单</button>
                    <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(plan.id, "in_production")}>生产/在途</button>
                    <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(plan.id, "arrived")}>已到仓</button>
                    <button className="ghost-button compact-button danger-button" type="button" disabled={syncing} onClick={() => void onUpdatePlanStatus(plan.id, "cancelled")}>取消</button>
                  </> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {isRecommendationPage && arrivedPlans.length ? (
        <section className="panel stockup-panel stockup-plan-panel arrived-review-panel" id="supply-arrived" tabIndex={-1}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Arrival Review</p>
              <h2>已到仓待复盘</h2>
            </div>
            <div className="stockup-plan-toolbar">
              <span className="status-pill warning">{formatNumber(arrivedPlans.length)} 个到仓计划</span>
              <button className="ghost-button compact-button" type="button" onClick={() => void copyArrivedPlanReviewSummary()}>
                <Copy size={14} />
                复制复盘摘要
              </button>
              <button className="ghost-button compact-button" type="button" onClick={downloadArrivedPlanReviewCsv}>
                <Download size={14} />
                下载复盘CSV
              </button>
            </div>
          </div>
          {reviewCopyMessage ? <div className="notice good compact-notice">{reviewCopyMessage}</div> : null}
          <div className="stockup-plan-grid">
            {arrivedPlans.slice(0, 12).map((plan) => (
              <article key={plan.id}>
                <div>
                  <strong>{plan.sku}</strong>
                  <span>{plan.name || plan.country}</span>
                </div>
                <dl>
                  <div>
                    <dt>计划数量</dt>
                    <dd>{formatNumber(plan.quantity)} {plan.unit}</dd>
                  </div>
                  <div>
                    <dt>到仓复盘</dt>
                    <dd>{stockupPlanReviewStatus(plan)}</dd>
                  </div>
                  <div>
                    <dt>类型</dt>
                    <dd>{stockupPlanTypeLabel(plan.planType)}</dd>
                  </div>
                </dl>
                <small>负责人：{plan.owner || "未指定"} · 预计到仓：{plan.expectedArrivalAt || "未设置"} · 标记到仓：{plan.updatedAt ? formatDateTime(plan.updatedAt) : "未记录"}</small>
                {plan.note ? <small>{plan.note}</small> : null}
                <div className="stockup-plan-actions">
                  <button className="ghost-button compact-button" type="button" onClick={() => void copyArrivedPlanReviewItem(plan)}>
                    复制单条复盘
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {isRecommendationPage && abandonedRecommendations.length ? (
        <section className="panel stockup-panel dismissed-queue-panel" id="supply-dismissed" tabIndex={-1}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Dismissed Queue</p>
              <h2>已放弃的备货提醒</h2>
            </div>
            <span className="status-pill muted">{formatNumber(abandonedRecommendations.length)} 个 SKU</span>
          </div>
          <div className="stockup-sync-results">
            {abandonedRecommendations.slice(0, 12).map((item) => (
              <article key={item.recommendationKey || `${item.country}-${item.sku}`}>
                <strong>{item.sku} · {item.name}</strong>
                <span>{item.country}，净建议 {formatNumber(item.netReplenishQty)} {item.unit}。放弃后不会进入当前备货提醒。</span>
                {canManage ? <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => onDecision(item, "restore")}>恢复提醒</button> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {isRecommendationPage && <StockupChecksPanel canViewCapital={canViewCapital}
        rows={recommendations} canManage={canManage} busy={syncing}
        decide={onDecision}
        renderProduct={item => <MovementThumb item={item} />}
        renderDetails={item => <>
          <DaysCoverInsight item={item} />
          <OutsourcingInsight item={item} />
          <StockupFormulaInsight item={item} />
          <MovementStatusInsight item={item} />
        </>}
      />}

      {isRecommendationPage ? <section className="panel stockup-panel stockup-wms-panel" id="supply-wms" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">WMS Inbound Orders</p>
            <h2>WMS 备货单明细</h2>
          </div>
          <span className="status-pill muted">{formatNumber(inboundOrders.length)} 条明细</span>
        </div>
        {syncResults.length ? (
          <div className="stockup-sync-results">
            {syncResults.map((result) => (
              <article key={result.warehouseId}>
                <strong>{result.warehouseName || result.warehouseId}</strong>
                <span>{result.message || (result.ok ? "同步成功" : "待配置")}</span>
                {result.docUrl ? <a href={result.docUrl} target="_blank" rel="noreferrer">接口文档</a> : null}
              </article>
            ))}
          </div>
        ) : null}
        <div className="stockup-table">
          <div className="stockup-row stockup-head inbound-head">
            <span>单号</span>
            <span>仓库</span>
            <span>SKU / 产品</span>
            <span>数量</span>
            <span>状态</span>
            <span>预计到仓</span>
          </div>
          {inboundOrders.length ? inboundOrders.slice(0, inboundLimit).map((order) => (
            <article className="stockup-row inbound-row" key={order.id || `${order.warehouseId}-${order.orderNo}-${order.sku}`}>
              <strong>{order.orderNo}</strong>
              <span>{order.warehouseName || order.warehouseId}</span>
              <span>{order.sku} · {order.productName}</span>
              <span>{formatNumber(order.quantity)}</span>
              <span>{order.status}</span>
              <span>{order.expectedArrivalAt ? formatDate(order.expectedArrivalAt) : "未配置"}</span>
            </article>
          )) : (
            <div className="stockup-empty">暂无 WMS 备货单明细。当前已预留斗仓 / 神牛 SEA WMS 与俄罗斯 YunWMS 接口入口，补齐字段映射后即可同步。</div>
          )}
        </div>
        {inboundOrders.length < inboundTotal ? <button className="ghost-button" type="button" disabled={inboundLoading} onClick={() => void loadMoreInbound()}>{inboundLoading ? "正在读取" : `继续显示（剩余 ${formatNumber(inboundTotal - inboundOrders.length)} 条）`}</button> : null}
      </section> : null}
    </main>
  );
}

function isProductionExecution(value?: string) {
  return /委外生产|生产/.test(String(value || ""));
}

function isActiveStockupLine(item: StockupWorkflowPayload["stockupLines"][number]) {
  const targetQty = Math.max(0, item.plannedQty - (item.cancelledQty || 0));
  return !/已完成|已取消|已作废|关闭/.test(item.status) && targetQty > item.shippedQty;
}

type ProductionTimeline = NonNullable<StockupWorkflowPayload["productionTimelines"]>[number];
type ProductionTimelineEvent = ProductionTimeline["events"][number];

function validTime(value?: string) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function elapsedDaysFrom(value?: string) {
  const time = validTime(value);
  return time ? Math.max(0, Math.floor((Date.now() - time) / 86400000)) : null;
}

function elapsedProductionText(value?: string) {
  const days = elapsedDaysFrom(value);
  if (days === null) return "时长待补充";
  return days === 0 ? "今天开单" : `已进行 ${days} 天`;
}

function productionDeadline(expectedAt?: string, completedAt?: string) {
  if (completedAt) return { text: `已于 ${formatDate(completedAt)} 完成`, tone: "done" };
  const expectedTime = validTime(expectedAt);
  if (!expectedTime) return { text: "未配置预计完成", tone: "muted" };
  const diff = Math.ceil((expectedTime - Date.now()) / 86400000);
  if (diff < 0) return { text: `已逾期 ${Math.abs(diff)} 天`, tone: "overdue" };
  if (diff === 0) return { text: "预计今天完成", tone: "warning" };
  return { text: `距预计完成 ${diff} 天`, tone: diff <= 3 ? "warning" : "good" };
}

type OutsourcingOrder = StockupPayload["outsourcingQueue"][number]["orders"][number];

function materialSummaryForOrders(orders: OutsourcingOrder[]) {
  const progresses = orders.map((order) => order.materialProgress).filter(Boolean) as NonNullable<OutsourcingOrder["materialProgress"]>[];
  const total = progresses.reduce((sum, item) => sum + item.totalMaterials, 0);
  const ready = progresses.reduce((sum, item) => sum + item.readyMaterials, 0);
  if (!progresses.length || progresses.some((item) => item.status === "review")) {
    return { status: "review", label: "数据待核查", detail: total ? `${ready}/${total} 项 · 含待核查单` : "未识别包材" };
  }
  if (progresses.every((item) => item.status === "ready")) return { status: "ready", label: "物料到齐", detail: `${ready}/${total} 项` };
  if (progresses.some((item) => item.status === "partial" || item.status === "ready")) return { status: "partial", label: "部分到齐", detail: `${ready}/${total} 项` };
  return { status: "pending", label: "待到货", detail: `${ready}/${total} 项` };
}

function ProductionMaterialDetail({ orders }: { orders: OutsourcingOrder[] }) {
  return (
    <section className="production-material-panel" aria-label="物料采购与到货明细">
      <div className="production-material-panel-heading">
        <div><strong>物料采购与到货</strong><span>包材必须全部到齐；内料仅在供应商与加工方不同时纳入。</span></div>
        <small>供应商信息已脱敏</small>
      </div>
      <div className="production-material-orders">
        {orders.map((order) => {
          const progress = order.materialProgress;
          if (!progress) return <article className="production-material-order review" key={order.id}><div className="production-material-order-heading"><strong>{order.orderNo || "委外加工单"}</strong><span className="production-material-status review">等待同步</span></div><p>采购与入库明细尚未完成同步。</p></article>;
          return (
            <article className={`production-material-order ${progress.status}`} key={order.id}>
              <div className="production-material-order-heading">
                <div><strong>{order.orderNo || "委外加工单"}</strong><span>{progress.message}</span></div>
                <span className={`production-material-status ${progress.status}`}>{progress.statusLabel}</span>
              </div>
              <div className="production-material-progress" aria-label={`${progress.statusLabel}，完成 ${progress.progressPercent}%`}>
                <span style={{ width: `${Math.max(0, Math.min(100, progress.progressPercent))}%` }} />
              </div>
              <div className="production-material-metrics">
                <span>包材 <strong>{progress.packaging.ready}/{progress.packaging.total}</strong></span>
                <span>异厂内料 <strong>{progress.exceptionalInner.ready}/{progress.exceptionalInner.total}</strong></span>
                <span>采购单 <strong>{progress.purchaseOrderCount}</strong></span>
                <span>入库单 <strong>{progress.inboundDocumentCount}</strong></span>
              </div>
              {(progress.purchaseOrders || []).length ? <div className="production-purchase-orders" aria-label={`${order.orderNo || "委外加工单"}采购时间`}>
                {(progress.purchaseOrders || []).map((purchaseOrder) => (
                  <div className={`production-purchase-order ${purchaseOrder.status}`} key={purchaseOrder.orderNo}>
                    <div><strong>{purchaseOrder.orderNo}</strong><small>{purchaseOrder.supplierAliases.join("、") || "供应商待识别"} · {purchaseOrder.materialCount} 项物料</small></div>
                    <span><small>采购下单</small><strong>{purchaseOrder.orderedAt ? formatDate(purchaseOrder.orderedAt) : "待补充"}</strong></span>
                    <span><small>预计交货</small><strong>{purchaseOrder.expectedDeliveryAt ? formatDate(purchaseOrder.expectedDeliveryAt) : "待补充"}</strong></span>
                    <span><small>采购持续</small><strong>{purchaseOrder.orderedAt ? `${purchaseOrder.durationDays} 天` : "—"}</strong></span>
                    <em className={purchaseOrder.status}>{purchaseOrder.statusLabel}</em>
                  </div>
                ))}
              </div> : null}
              {progress.materials.length ? <div className="production-material-list">
                {progress.materials.map((material) => (
                  <div className="production-material-line" key={material.id}>
                    <div><strong>{material.name}</strong><small>{[material.sku, material.category, material.supplierAlias, material.purchaseOrderNo].filter(Boolean).join(" · ")}</small><small className="production-material-timing">下单 {material.purchaseOrderedAt ? formatDate(material.purchaseOrderedAt) : "待补"} · 预计 {material.expectedDeliveryAt ? formatDate(material.expectedDeliveryAt) : "待补"} · 已采购 {material.purchaseOrderedAt ? `${material.purchaseDurationDays ?? 0} 天` : "—"} · {material.leadTime ? material.leadTime.code === "premium_box" ? "标准 25 天" : `标准 ${material.leadTime.warningDays}–${material.leadTime.maxDays} 天` : "标准周期待同步"}</small></div>
                    <span>{formatNumber(material.arrivedQty)} / {formatNumber(material.requiredQty)} {material.unit}</span>
                    <div className="production-material-status-stack"><em className={material.status}>{material.statusLabel}</em>{material.leadTimeStatus ? <em className={`lead-time ${material.leadTimeStatus}`}>{material.leadTimeStatusLabel}</em> : null}</div>
                  </div>
                ))}
              </div> : <p>未识别到包材采购明细，请检查采购订单是否已关联当前生产单。</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function fallbackProductionTimeline(
  order: StockupWorkflowPayload["stockupOrders"][number],
  lines: StockupWorkflowPayload["stockupLines"],
  shipments: StockupWorkflowPayload["shipments"],
): ProductionTimeline {
  const orderLines = lines.filter((line) => line.orderRecordId === order.id);
  const openedAt = order.createdAt || orderLines.map((line) => line.createdAt || "").filter(Boolean).sort()[0] || order.stockupDate || "";
  const updatedAt = [order.updatedAt, ...orderLines.map((line) => line.updatedAt)].filter(Boolean).sort().at(-1) || openedAt;
  const events: ProductionTimelineEvent[] = [];
  if (openedAt) events.push({ id: `opened:${order.id}`, occurredAt: openedAt, type: "opened", title: "生产单已开立", description: `${order.orderNo || "生产单"} · 计划 ${formatNumber(order.plannedQty)}`, actorName: "", tone: "done" });
  if (updatedAt && updatedAt !== openedAt) events.push({ id: `snapshot:${order.id}`, occurredAt: updatedAt, type: "snapshot", title: "当前生产状态", description: `${order.status || "执行中"} · 完工 ${formatNumber(order.completedQty)} · 发货 ${formatNumber(order.shippedQty)}`, actorName: "", tone: "current" });
  shipments.filter((shipment) => shipment.stockupOrderRecordId === order.id && shipment.shippedAt).forEach((shipment) => events.push({ id: `shipment:${shipment.id}`, occurredAt: shipment.shippedAt, type: "shipment", title: "已登记发货", description: [shipment.shipmentNo, shipment.destinationWarehouseName].filter(Boolean).join(" · "), actorName: "", tone: "done" }));
  if (order.expectedCompletedAt) events.push({ id: `expected:${order.id}`, occurredAt: order.expectedCompletedAt, type: "expected", title: "预计完成", description: "计划节点，实际进度以最新跟进为准", actorName: "", tone: "planned" });
  events.sort((left, right) => validTime(left.occurredAt) - validTime(right.occurredAt));
  return { orderRecordId: order.id, openedAt, updatedAt, expectedCompletedAt: order.expectedCompletedAt || "", events };
}

function ProductionJourney({ timeline, completedAt, expanded, onToggle, label = "跟进记录" }: {
  timeline: ProductionTimeline;
  completedAt?: string;
  expanded: boolean;
  onToggle: () => void;
  label?: string;
}) {
  const deadline = productionDeadline(timeline.expectedCompletedAt, completedAt);
  return (
    <>
      <div className="production-time-summary">
        <div className="production-age-block">
          <span>开单至今</span>
          <strong>{elapsedProductionText(timeline.openedAt)}</strong>
          <small>{timeline.openedAt ? formatDate(timeline.openedAt) : "缺少开单时间"}</small>
        </div>
        <span className={`production-deadline-pill ${deadline.tone}`}>{deadline.text}</span>
        <button className="production-timeline-toggle" type="button" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? `收起${label}` : `展开${label}`}<em>{timeline.events.length}</em><ChevronDown size={16} />
        </button>
      </div>
      {expanded ? (
        <div className="production-timeline" aria-label={`${label}时间线`}>
          {timeline.events.length ? timeline.events.map((event) => (
            <div className={`production-timeline-event ${event.tone}`} key={event.id}>
              <span className="production-timeline-marker" />
              <time>{formatDateTime(event.occurredAt)}</time>
              <div><strong>{event.title}</strong>{event.description ? <span>{event.description}</span> : null}{event.actorName ? <small>操作人：{event.actorName}</small> : null}</div>
            </div>
          )) : <div className="production-timeline-empty">暂无历史跟进记录，后续更新生产进度后会自动沉淀。</div>}
        </div>
      ) : null}
    </>
  );
}

function StockupExecutionReadOnly({ payload }: { payload: StockupWorkflowPayload | null }) {
  const orders = payload?.stockupOrders ?? [];
  const lines = payload?.stockupLines ?? [];
  return (
    <section className="panel stockup-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">Execution Overview</p><h2>执行单进度</h2></div>
        <span className="status-pill muted">只读</span>
      </div>
      <div className="stockup-table">
        <div className="stockup-row stockup-head inbound-head"><span>执行单</span><span>目的仓</span><span>SKU / 产品</span><span>计划 / 合格 / 已发</span><span>状态</span><span>预计完成</span></div>
        {orders.length ? orders.slice(0, 100).map((order) => {
          const orderLines = lines.filter((line) => line.orderRecordId === order.id);
          return orderLines.length ? orderLines.map((line, index) => (
            <article className="stockup-row inbound-row" key={`${order.id}:${line.id}`}>
              <strong>{index === 0 ? order.orderNo : ""}</strong>
              <span>{index === 0 ? order.destinationWarehouseName || order.destinationCountry : ""}</span>
              <span>{line.sku} · {line.productName}</span>
              <span>{formatNumber(line.plannedQty)} / {formatNumber(line.qualifiedQty)} / {formatNumber(line.shippedQty)}</span>
              <span>{line.status || order.status}</span>
              <span>{order.expectedCompletedAt ? formatDate(order.expectedCompletedAt) : "未设置"}</span>
            </article>
          )) : (
            <article className="stockup-row inbound-row" key={order.id}>
              <strong>{order.orderNo}</strong><span>{order.destinationWarehouseName || order.destinationCountry}</span><span>暂无明细</span><span>{formatNumber(order.plannedQty)} / — / {formatNumber(order.shippedQty)}</span><span>{order.status}</span><span>{order.expectedCompletedAt ? formatDate(order.expectedCompletedAt) : "未设置"}</span>
            </article>
          );
        }) : <div className="stockup-empty">当前没有备货执行单。</div>}
      </div>
    </section>
  );
}

function StockupExecutionCenter({ workflowPayload, onRefreshWorkflow, syncing, canManage = false }: {
  workflowPayload: StockupWorkflowPayload | null;
  onRefreshWorkflow: () => Promise<StockupWorkflowPayload>;
  syncing: boolean;
  canManage?: boolean;
}) {
  const counts = workflowPayload?.counts;
  return (
    <main className="movement-page stockup-page stockup-ops-page stockup-execution-page">
      <section className="stockup-command-bar">
        <div>
          <p className="eyebrow">Stockup Execution</p>
          <h2>备货执行</h2>
          <p>从已确认的备货需求开始，完成采购或生产开单、进度跟进、发货登记与 WMS 确认。</p>
        </div>
        <div className="stockup-command-actions">
          <span className="status-pill good"><PackageCheck size={14} />{formatNumber(counts?.activeWorkItems ?? 0)} 项进行中</span>
          <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onRefreshWorkflow()}><RefreshCw size={15} className={syncing ? "spinning" : ""} />刷新</button>
        </div>
      </section>

      <section className="production-summary-strip stockup-execution-summary" aria-label="备货执行待办概览">
        <article><span>待转执行</span><strong>{counts?.pendingDemands ? formatNumber(counts.pendingDemands) : "—"}</strong><small>已受理备货需求</small></article>
        <article><span>执行中明细</span><strong>{counts?.activeExecutionLines ? formatNumber(counts.activeExecutionLines) : "—"}</strong><small>采购与生产进度</small></article>
        <article><span>待登记发货</span><strong>{counts?.pendingShipmentLines ? formatNumber(counts.pendingShipmentLines) : "—"}</strong><small>合格数量可发</small></article>
        <article><span>待处理成本</span><strong>{(counts?.pendingCostShipments ?? 0) + (counts?.pendingLockShipments ?? 0) > 0 ? formatNumber((counts?.pendingCostShipments ?? 0) + (counts?.pendingLockShipments ?? 0)) : "—"}</strong><small>费用分摊与锁定</small></article>
      </section>

      {workflowPayload?.warnings?.length ? <div className="notice warning compact-notice">{workflowPayload.warnings.join("；")}</div> : null}
      {canManage ? <StockupExecutionWorkbench payload={workflowPayload} onRefresh={onRefreshWorkflow} /> : <StockupExecutionReadOnly payload={workflowPayload} />}
    </main>
  );
}

function isProductionOverdue(order: OutsourcingOrder) {
  const deadline = validTime(order.factoryExpectedFinishedAt || order.expectedFinishedAt);
  return deadline > 0 && deadline < Date.now();
}

function needsProductionFollowUp(order: OutsourcingOrder) {
  const lastActivity = validTime(order.lastFollowedAt || order.updatedAt || order.createdAt);
  return lastActivity > 0 && Date.now() - lastActivity >= 7 * 86400000;
}

function ProductionCenter({ stockupPayload, onRefresh, syncing, canRefresh = false }: {
  stockupPayload: StockupPayload | null;
  onRefresh: () => Promise<void>;
  syncing: boolean;
  canRefresh?: boolean;
}) {
  const [activeTab, setActiveTab] = React.useState<"tongzhou" | "domestic">("tongzhou");
  const tongzhouItems = stockupPayload?.outsourcingQueue ?? [];
  const domesticItems = stockupPayload?.domesticCustomizationQueue ?? [];
  const items = activeTab === "tongzhou" ? tongzhouItems : domesticItems;
  const orders = items.flatMap((item) => item.orders);
  const inProductionQty = items.reduce((sum, item) => sum + item.inProductionQty, 0);
  const overdueOrders = orders.filter(isProductionOverdue).length;
  const followUpDue = orders.filter(needsProductionFollowUp).length;
  const materialReadyOrders = orders.filter((order) => order.materialProgress?.status === "ready").length;
  const materialAttentionOrders = orders.filter((order) => order.materialProgress && order.materialProgress.status !== "ready").length;
  const currentLabel = activeTab === "tongzhou" ? "同舟供应链生产单" : "国内定制";

  return (
    <main className="movement-page stockup-page stockup-ops-page production-center-page">
      <section className="stockup-command-bar">
        <div>
          <h2>生产中心</h2>
          <span>跟进在产加工单、物料和交期</span>
        </div>
        <div className="stockup-command-actions">
          <span className="status-pill good"><Factory size={14} />{formatNumber(orders.length)} 张在产单</span>
          {stockupPayload?.outsourcingRefreshing ? <span className="status-pill muted production-refreshing-pill"><RefreshCw size={14} className="spinning" />后台更新中</span> : null}
          {canRefresh ? <button className="ghost-button compact-button" type="button" disabled={syncing} onClick={() => void onRefresh()}><RefreshCw size={15} className={syncing ? "spinning" : ""} />刷新生产数据</button> : <span className="status-pill muted">只读查看</span>}
        </div>
      </section>

      {stockupPayload?.outsourcingRefreshing ? <div className="notice compact-notice production-cache-notice" role="status" aria-live="polite">已先显示 {stockupPayload.outsourcingSyncedAt ? formatDateTime(stockupPayload.outsourcingSyncedAt) : "上一次"} 的生产快照，最新数据正在后台更新，完成后会自动替换。</div> : null}

      <div className="production-source-tabs" role="tablist" aria-label="生产单分类">
        <button id="production-tab-tongzhou" type="button" role="tab" aria-selected={activeTab === "tongzhou"} aria-controls="production-panel" className={activeTab === "tongzhou" ? "active" : ""} onClick={() => setActiveTab("tongzhou")}>
          <span>同舟供应链生产单</span><strong>{formatNumber(tongzhouItems.length)}</strong><small>含同舟 SKU 的进行中加工单</small>
        </button>
        <button id="production-tab-domestic" type="button" role="tab" aria-selected={activeTab === "domestic"} aria-controls="production-panel" className={activeTab === "domestic" ? "active" : ""} onClick={() => setActiveTab("domestic")}>
          <span>国内定制</span><strong>{formatNumber(domesticItems.length)}</strong><small>国内 · 定制类进行中加工单</small>
        </button>
      </div>

      <section className="production-summary-strip" aria-label="生产中心待办概览">
        <article><span>在产 SKU</span><strong>{items.length ? formatNumber(items.length) : "—"}</strong><small>{currentLabel}</small></article>
        <article><span>加工单</span><strong>{orders.length ? formatNumber(orders.length) : "—"}</strong><small>仅统计进行中</small></article>
        <article><span>在产总量</span><strong>{inProductionQty ? formatNumber(inProductionQty) : "—"}</strong><small>按加工单单位汇总</small></article>
        <article><span>物料到齐</span><strong>{orders.length ? `${formatNumber(materialReadyOrders)} / ${formatNumber(orders.length)}` : "—"}</strong><small>{materialAttentionOrders ? `${formatNumber(materialAttentionOrders)} 张需跟进或核查` : "采购与入库进度"}</small></article>
        <article><span>交期风险</span><strong>{overdueOrders || followUpDue ? `${formatNumber(overdueOrders)} / ${formatNumber(followUpDue)}` : "—"}</strong><small>逾期 / 7 天未更新</small></article>
      </section>

      <div id="production-panel" role="tabpanel" aria-labelledby={activeTab === "tongzhou" ? "production-tab-tongzhou" : "production-tab-domestic"}>
        <OutsourcingProductionQueue key={activeTab} items={items} syncedAt={stockupPayload?.outsourcingSyncedAt} loading={!stockupPayload} title={currentLabel} scope={activeTab} />
      </div>
    </main>
  );
}

function OutsourcingProductionQueue({ items, syncedAt, loading, title, scope }: {
  items: StockupPayload["outsourcingQueue"];
  syncedAt?: string;
  loading: boolean;
  title: string;
  scope: "tongzhou" | "domestic";
}) {
  const [search, setSearch] = React.useState("");
  const [attention, setAttention] = React.useState("");
  const term = search.trim().toLowerCase();
  const visible = items.filter(item => {
    const matchProduct = !term || [item.sku, item.name].some(value => value?.toLowerCase().includes(term));
    if (matchProduct && !attention) return true;
    return item.orders.some(order => {
      if (!matchProduct && !order.orderNo?.toLowerCase().includes(term)) return false;
      if (attention === "late") return isProductionOverdue(order);
      if (attention === "follow") return needsProductionFollowUp(order);
      if (attention === "material") return order.materialProgress && order.materialProgress.status !== "ready";
      return true;
    });
  });

  const [expandedItems, setExpandedItems] = React.useState<Set<string>>(() => new Set());

  function toggleItem(id: string) {
    setExpandedItems((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function timelineFor(item: StockupPayload["outsourcingQueue"][number]): ProductionTimeline {
    const events: ProductionTimelineEvent[] = [];
    const orders = [...item.orders].sort((left, right) => validTime(left.createdAt) - validTime(right.createdAt));
    const openedAt = orders.map((order) => order.createdAt || "").filter(Boolean).sort()[0] || item.createdAt || "";
    orders.forEach((order) => {
      const orderLabel = order.orderNo || "委外加工单";
      if (order.createdAt) events.push({
        id: `outsourcing-opened:${order.id}`,
        occurredAt: order.createdAt,
        type: "opened",
        title: `${orderLabel} 已开单`,
        description: [order.supplier, `计划 ${formatNumber(order.plannedQty)} ${order.unit || item.unit}`].filter(Boolean).join(" · "),
        actorName: "",
        tone: "done",
      });
      const materialProgress = order.materialProgress;
      (materialProgress?.purchaseOrders || []).forEach((purchaseOrder) => {
        if (purchaseOrder.orderedAt) events.push({
          id: `purchase-ordered:${order.id}:${purchaseOrder.orderNo}`,
          occurredAt: purchaseOrder.orderedAt,
          type: "purchase_ordered",
          title: `${purchaseOrder.orderNo} 采购已下单`,
          description: [
            `${purchaseOrder.materialCount} 项物料`,
            purchaseOrder.supplierAliases.join("、"),
            `已持续 ${purchaseOrder.durationDays} 天`,
            purchaseOrder.leadTimeLabels.join(" / "),
          ].filter(Boolean).join(" · "),
          actorName: "来源：采购订单",
          tone: purchaseOrder.status === "ready" ? "done" : purchaseOrder.status === "overdue" ? "warning" : "current",
        });
        if (purchaseOrder.expectedDeliveryAt) events.push({
          id: `purchase-expected:${order.id}:${purchaseOrder.orderNo}`,
          occurredAt: purchaseOrder.expectedDeliveryAt,
          type: "purchase_expected",
          title: `${purchaseOrder.orderNo} 预计物料交货`,
          description: `${purchaseOrder.expectedDeliverySource === "planned" ? "人工计划到料时间" : "按物料标准周期推算"} · ${purchaseOrder.statusLabel}`,
          actorName: "",
          tone: purchaseOrder.status === "overdue" ? "warning" : purchaseOrder.status === "ready" ? "done" : "planned",
        });
      });
      if (order.actualMaterialReadyAt && materialProgress?.status !== "ready") events.push({
        id: `outsourcing-material-ready:${order.id}`,
        occurredAt: order.actualMaterialReadyAt,
        type: "material_ready",
        title: `${orderLabel} 包材实际到齐`,
        description: order.materialReady ? `物料状态：${order.materialReady}` : "已记录包材到齐日期",
        actorName: "来源：简道云委外加工单",
        tone: "done",
      });
      const materialEventAt = materialProgress?.readyAt || materialProgress?.lastInboundAt || materialProgress?.lastPurchaseAt || order.updatedAt || syncedAt || "";
      if (materialProgress && materialEventAt) events.push({
        id: `outsourcing-material-progress:${order.id}`,
        occurredAt: materialEventAt,
        type: "material_progress",
        title: `${orderLabel} ${materialProgress.statusLabel}`,
        description: [
          `包材 ${materialProgress.packaging.ready}/${materialProgress.packaging.total}`,
          materialProgress.exceptionalInner.total > 0 ? `异厂内料 ${materialProgress.exceptionalInner.ready}/${materialProgress.exceptionalInner.total}` : "",
          `${materialProgress.readyMaterials}/${materialProgress.totalMaterials} 项完成`,
        ].filter(Boolean).join(" · "),
        actorName: "来源：采购订单 / 采购入库单",
        tone: materialProgress.status === "ready" ? "done" : materialProgress.status === "partial" ? "current" : "warning",
      });
      const followedAt = order.lastFollowedAt || (order.updatedAt !== order.createdAt ? order.updatedAt : "");
      if (followedAt) {
        const checkpoints = [
          ["物料", order.materialReady],
          ["备案", order.filingPassed],
          ["检测", order.testingPassed],
          ["内包", order.innerPackTest],
          ["外包", order.outerPackTest],
          ["产前样", order.preProductionSampleConfirmed],
        ].filter(([, value]) => value).map(([label, value]) => `${label} ${value}`);
        events.push({
          id: `outsourcing-followed:${order.id}`,
          occurredAt: followedAt,
          type: "snapshot",
          title: `${orderLabel} 最新跟进`,
          description: [order.progressSummary, order.deliveryStatus, order.remark, checkpoints.join(" / ")].filter(Boolean).join(" · ") || order.status || "生产中",
          actorName: "简道云最新跟单快照",
          tone: "current",
        });
      }
      if (order.finishedShippedAt) events.push({
        id: `outsourcing-shipped:${order.id}`,
        occurredAt: order.finishedShippedAt,
        type: "shipment",
        title: `${orderLabel} 完工发货`,
        description: order.producedQty > 0 ? `发货 ${formatNumber(order.producedQty)} ${order.unit || item.unit}` : "已记录完工发货日期",
        actorName: "来源：简道云委外加工单",
        tone: "done",
      });
      if (order.inboundCompletedAt) events.push({
        id: `outsourcing-inbound:${order.id}`,
        occurredAt: order.inboundCompletedAt,
        type: "received",
        title: `${orderLabel} 入库完成`,
        description: "生产链路已完成入库",
        actorName: "来源：简道云委外加工单",
        tone: "done",
      });
      if (order.packagingExpectedAt && !order.actualMaterialReadyAt) events.push({
        id: `outsourcing-packaging-expected:${order.id}`,
        occurredAt: order.packagingExpectedAt,
        type: "expected_material",
        title: `${orderLabel} 预计包材到齐`,
        description: "计划节点，实际到齐时间以跟单更新为准",
        actorName: "",
        tone: "planned",
      });
      const expectedFinishedAt = order.factoryExpectedFinishedAt || order.expectedFinishedAt;
      if (expectedFinishedAt) events.push({
        id: `outsourcing-expected:${order.id}`,
        occurredAt: expectedFinishedAt,
        type: "expected",
        title: `${orderLabel} ${order.factoryExpectedFinishedAt ? "工厂回复交期" : "要求交付"}`,
        description: "计划节点，实际完成时间以最新跟进为准",
        actorName: "",
        tone: "planned",
      });
    });
    if (!events.some((event) => event.type === "snapshot") && syncedAt) events.push({
      id: `outsourcing-current:${item.id}`,
      occurredAt: syncedAt,
      type: "snapshot",
      title: "当前同步状态",
      description: [item.orders[0]?.status || "生产中", item.remark].filter(Boolean).join(" · "),
      actorName: "来源：委外加工单同步",
      tone: "current",
    });
    events.sort((left, right) => validTime(left.occurredAt) - validTime(right.occurredAt));
    const expectedCompletedAt = orders.map((order) => order.factoryExpectedFinishedAt || order.expectedFinishedAt || "").filter(Boolean).sort()[0] || "";
    const actualEvents = events.filter((event) => event.tone !== "planned");
    return { orderRecordId: item.id, openedAt, updatedAt: actualEvents.at(-1)?.occurredAt || openedAt, expectedCompletedAt, events };
  }

  return (
    <section className="panel stockup-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Outsourcing Production</p>
          <h2>{title}</h2>
          <small>{scope === "tongzhou" ? "按同舟 SKU 汇总简道云进行中的委外加工单。" : "按产品 SKU 汇总生产归属为国内、产品属性为定制的进行中加工单。"}</small>
        </div>
        <div className="production-panel-meta"><span className="status-pill muted">{formatNumber(items.length)} 个 SKU</span><small>{syncedAt ? `更新于 ${formatDateTime(syncedAt)}` : "等待首次同步"}</small></div>
      </div>
      <div className="supply-filters">
        <input type="search" aria-label="搜索在产单" placeholder="SKU、产品或加工单号" value={search} onChange={e => setSearch(e.target.value)} />
        <select aria-label="筛选生产待办" value={attention} onChange={e => setAttention(e.target.value)}>
          <option value="">全部在产</option>
          <option value="late">交期逾期</option>
          <option value="follow">7 天未更新</option>
          <option value="material">物料待跟进</option>
        </select>
        {(attention || search) && <>
          <span role="status">命中 {visible.length} 个 SKU · 数量保留该 SKU 全部在产单</span>
          <button type="button" onClick={() => { setSearch(""); setAttention(""); }}>清除筛选</button>
        </>}
      </div>
        <div className="stockup-table">
          <div className="stockup-row stockup-head outsourcing-queue-head">
          <span>SKU / 产品</span><span>在产数量</span><span>加工单</span><span>生产时长</span><span>物料进度</span><span>最近跟进</span><span>交期状态</span><span>跟进轨迹</span>
          </div>
        {visible.length ? visible.map((item) => {
          const timeline = timelineFor(item);
          const expanded = expandedItems.has(item.id);
          const deadline = productionDeadline(timeline.expectedCompletedAt);
          const latestFollowOrder = [...item.orders].sort((left, right) => validTime(right.lastFollowedAt || right.updatedAt) - validTime(left.lastFollowedAt || left.updatedAt))[0];
          const latestFollowedAt = latestFollowOrder?.lastFollowedAt || latestFollowOrder?.updatedAt || "";
          const latestFollowText = latestFollowOrder?.remark || latestFollowOrder?.progressSummary || latestFollowOrder?.deliveryStatus || "暂无跟单备注";
          const materialSummary = materialSummaryForOrders(item.orders);
          return (
            <article className={`stockup-row outsourcing-queue-row ${expanded ? "expanded" : ""}`} key={item.id}>
              <div className="movement-product"><MovementThumb item={item} /><div><strong>{item.sku}</strong><span>{item.name}</span></div></div>
              <strong>{formatNumber(item.inProductionQty)} {item.unit}</strong>
              <span>{formatNumber(item.orderCount)} 张</span>
              <div className="outsourcing-age-cell"><strong>{elapsedProductionText(timeline.openedAt)}</strong><small>{timeline.openedAt ? `${formatDate(timeline.openedAt)} 开单` : "未记录开单日期"}</small></div>
              <div className="production-material-cell"><span className={`production-material-status ${materialSummary.status}`}>{materialSummary.label}</span><small>{materialSummary.detail}</small></div>
              <div className="production-follow-cell"><strong>{latestFollowedAt ? formatDate(latestFollowedAt) : "待跟进"}</strong><span title={latestFollowText}>{latestFollowText}</span></div>
              <span className={`production-deadline-pill ${deadline.tone}`}>{deadline.text}</span>
              <button className="production-timeline-toggle compact" type="button" aria-expanded={expanded} onClick={() => toggleItem(item.id)}>{expanded ? "收起轨迹" : "查看轨迹"}<em>{timeline.events.length}</em><ChevronDown size={15} /></button>
              {expanded ? <div className="production-expanded-detail">
                <ProductionMaterialDetail orders={item.orders} />
                <div className="production-timeline outsourcing-production-timeline" aria-label={`${item.sku} 跟进记录时间线`}>
                  {timeline.events.map((event) => <div className={`production-timeline-event ${event.tone}`} key={event.id}><span className="production-timeline-marker" /><time>{formatDateTime(event.occurredAt)}</time><div><strong>{event.title}</strong>{event.description ? <span>{event.description}</span> : null}{event.actorName ? <small>{event.actorName}</small> : null}</div></div>)}
                </div>
              </div> : null}
            </article>
          );
        }) : <div className="stockup-empty">{loading ? "正在读取简道云生产数据…" : items.length ? "当前条件下没有匹配的在产单。" : scope === "tongzhou" ? "暂无带同舟 SKU 的进行中加工单。" : "暂无生产归属为国内、产品属性为定制的进行中加工单。"}</div>}
      </div>
    </section>
  );
}

function moneyCny(value: number) {
  return `¥${Number(value || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function StockupWorkflowOverview({ payload }: { payload: StockupWorkflowPayload | null }) {
  const counts = payload?.counts;
  const stages = [
    { label: "提出需求", value: counts?.pendingDemands ?? 0, note: "运营录产品、数量与目的仓" },
    { label: "采购 / 生产", value: counts?.pendingExecutionLines ?? 0, note: "供应链建执行单并跟进到合格" },
    { label: "登记发货", value: counts?.pendingShipmentLines ?? 0, note: "录实际数量、重量和体积" },
    { label: "分摊费用", value: counts?.pendingCostShipments ?? 0, note: "按重量 / 体积 / 数量 / 货值" },
    { label: "锁定成本", value: counts?.pendingLockShipments ?? 0, note: "复核 SKU 到仓单价后锁定" },
  ];
  return (
    <section className="panel workflow-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">Business Chain</p><h2>需求到到仓成本</h2></div>
        <span className={`status-pill ${payload?.source === "jiandaoyun" ? "good" : "warning"}`}>{payload ? "简道云已连接" : "正在读取"}</span>
      </div>
      <div className="workflow-stage-grid">
        {stages.map((stage, index) => (
          <article key={stage.label}>
            <small>0{index + 1}</small>
            <strong>{stage.label}</strong>
            <b>{stage.value > 0 ? formatNumber(stage.value) : "—"}</b>
            <span>{stage.note}</span>
            <em>{stage.value > 0 ? `当前待办 ${formatNumber(stage.value)}` : "已流转 / 无待办"}</em>
          </article>
        ))}
      </div>
      <div className="workflow-guidance">
        <Check size={18} />
        <span>业务单据与成本结果以简道云为准；中台负责录入、校验、计算和状态呈现。</span>
        <small>{payload?.syncedAt ? `本次读取 ${formatDateTime(payload.syncedAt)}` : "等待首次读取"}</small>
      </div>
    </section>
  );
}

type StockupDemandDraft = {
  productSourceType: "已有产品" | "外采新品";
  productRecordId: string;
  sku: string;
  productName: string;
  requestedQty: number;
  unit: string;
  project: string;
  platform: string;
  destinationCountry: string;
  destinationWarehouseName: string;
  stockupMethod: string;
  priority: string;
  expectedArrivalAt: string;
  reason: string;
};

function emptyStockupDemandDraft(): StockupDemandDraft {
  return { productSourceType: "已有产品", productRecordId: "", sku: "", productName: "", requestedQty: 0, unit: "件", project: "", platform: "SHOPEE", destinationCountry: "", destinationWarehouseName: "", stockupMethod: "外采成品", priority: "普通", expectedArrivalAt: "", reason: "" };
}

function normalizeDemandDraft(raw: unknown): StockupDemandDraft | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const draft = emptyStockupDemandDraft();
  for (const [key, value] of Object.entries(raw)) {
    if (Object.prototype.hasOwnProperty.call(draft, key) && typeof value === typeof draft[key as keyof StockupDemandDraft])
      Object.assign(draft, { [key]: value });
  }
  return draft;
}

function StockupDemandWorkbench({ payload, onRefresh, seed = null, onSeedConsumed }: { payload: StockupWorkflowPayload | null; onRefresh: () => Promise<StockupWorkflowPayload>; seed?: StockupDraftSeed | null; onSeedConsumed?: () => void }) {
  const codingDemandIds = new Set((payload?.productCodingQueue ?? []).map((item) => item.sourceDemandRecordId));
  const demands = (payload?.demands ?? []).filter((item) => (
    !/已完成|已取消|关闭/.test(item.businessStatus)
    && !codingDemandIds.has(item.id)
    && Math.max(0, item.requestedQty - item.plannedQty) > 0
  ));
  const productOptions = payload?.productOptions ?? [];
  const warehouseOptions = payload?.warehouseOptions ?? [];
  const account = useAccountDraft("demand", emptyStockupDemandDraft(), normalizeDemandDraft, STOCKUP_DEMAND_DRAFT_KEY);
  const { value: form, setValue: setForm } = account;
  const [productQuery, setProductQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState("");
  const confirm = useConfirm();
  const countryOptions = uniqueSorted(warehouseOptions.map((item) => item.country));
  const destinationWarehouseOptions = warehouseOptions.filter((item) => !form.destinationCountry || item.country === form.destinationCountry);
  const filteredProductOptions = productOptions.filter((item) => !productQuery.trim() || `${item.sku} ${item.productName}`.toLowerCase().includes(productQuery.trim().toLowerCase())).slice(0, 80);
  const today = new Date().toISOString().slice(0, 10);
  const validationIssues = [
    ...(form.productSourceType === "已有产品" && !form.productRecordId ? ["请选择可识别的正式 SKU"] : []),
    ...(!form.productName.trim() ? ["填写或选择产品"] : []),
    ...(!(form.requestedQty > 0) ? ["备货数量必须大于 0"] : []),
    ...(!form.destinationCountry ? ["选择目的国"] : []),
    ...(!form.destinationWarehouseName ? ["选择目的仓"] : []),
    ...(form.expectedArrivalAt && form.expectedArrivalAt < today ? ["期望到仓日期不能早于今天"] : []),
  ];

  React.useEffect(() => {
    if (!seed) return;
    const product = productOptions.find((item) => item.sku.toLowerCase() === seed.sku.toLowerCase());
    const matchedWarehouse = warehouseOptions.find((item) => item.warehouseName === seed.warehouseName && (!seed.country || item.country === seed.country));
    setForm((current) => ({
      ...current,
      productSourceType: "已有产品",
      productRecordId: product?.id || "",
      sku: seed.sku,
      productName: product?.productName || seed.productName,
      requestedQty: seed.requestedQty,
      unit: seed.unit || "件",
      destinationCountry: matchedWarehouse?.country || seed.country,
      destinationWarehouseName: matchedWarehouse?.warehouseName || seed.warehouseName,
      reason: seed.reason,
    }));
    setProductQuery(seed.sku);
    setOpen(true);
    setNotice(seed.snapshotAt ? `已带入库存风险快照：${formatDateTime(seed.snapshotAt)}。提交前请复核数量与目的仓。` : "已从库存风险带入草稿，请复核数量与目的仓。");
    onSeedConsumed?.();
  }, [onSeedConsumed, productOptions, seed, warehouseOptions]);

  function selectProduct(productId: string) {
    const product = productOptions.find((item) => item.id === productId);
    setForm((current) => ({ ...current, productRecordId: productId, sku: product?.sku || "", productName: product?.productName || "" }));
  }

  async function submitDemand() {
    if (validationIssues.length) {
      setNotice(`请先完成：${validationIssues.join("、")}。`);
      return;
    }
    const confirmed = await confirm({
      title: "确认提交备货需求",
      body: `${form.sku || form.productName} · ${formatNumber(form.requestedQty)} ${form.unit} · ${form.destinationCountry} / ${form.destinationWarehouseName}`,
      confirmText: "确认提交",
      details: [form.project ? `归属项目：${form.project}` : "归属项目：未填写", `备货方式：${form.stockupMethod}`, form.reason ? `原因：${form.reason}` : "原因：未填写"],
    });
    if (!confirmed) return;
    setBusy(true); setNotice("");
    try {
      const result = await createWorkflowDemand(form);
      await onRefresh();
      setNotice(result.warning || `需求 ${result.demandBatchNo} 已创建${result.temporaryProductNo ? `，临时产品号 ${result.temporaryProductNo}` : ""}。`);
      setOpen(false);
      account.clear(emptyStockupDemandDraft());
      setProductQuery("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "需求创建失败"); }
    finally { setBusy(false); }
  }
  return (
    <section className="panel workflow-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">Demand Intake</p><h2>运营备货需求</h2></div>
        <div className="workflow-heading-actions"><span className="status-pill muted">{formatNumber(demands.length)} 条</span><button className="sync-button compact-button" type="button" onClick={() => setOpen((value) => !value)}><Plus size={14} />新建需求</button></div>
      </div>
      {notice ? <div className="notice compact-notice">{notice}</div> : null}
      {open ? <div className="workflow-create-form demand-create-form" aria-label="新建备货需求">
        <div className="demand-draft-banner wide-field">
          <div><strong>备货需求草稿</strong><span>{account.status}</span>
            {account.choice && <><button type="button" onClick={() => account.resolve(true)}>使用账号版本</button><button type="button" onClick={() => account.resolve(false)}>保留本机版本</button></>}
            {account.hasLegacy && !account.choice && <button type="button" onClick={account.importLegacy} disabled={busy}>导入本机旧草稿</button>}
          </div>
          <span className="status-pill muted">{validationIssues.length ? `${validationIssues.length} 项待完成` : "可以提交"}</span>
        </div>
        <label><span>产品来源</span><select aria-label="产品来源" value={form.productSourceType} onChange={(event) => setForm({ ...form, productSourceType: event.target.value as typeof form.productSourceType, productRecordId: "", sku: "", productName: "" })}><option>已有产品</option><option>外采新品</option></select></label>
        {form.productSourceType === "已有产品" ? <>
          <label><span>搜索产品</span><input aria-label="搜索正式 SKU" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="输入 SKU 或商品名称" /></label>
          <label className="wide-field"><span>选择正式 SKU</span><select aria-label="选择正式 SKU" value={form.productRecordId} onChange={(event) => selectProduct(event.target.value)}><option value="">请选择匹配商品</option>{filteredProductOptions.map((item) => <option value={item.id} key={item.id}>{item.sku} · {item.productName}</option>)}</select><small>当前显示 {formatNumber(filteredProductOptions.length)} 条匹配结果</small></label>
        </> : <label className="wide-field"><span>新品名称</span><input value={form.productName} onChange={(event) => setForm({ ...form, productName: event.target.value })} placeholder="输入外采新品名称" /></label>}
        <label><span>备货数量</span><input type="number" min="1" value={form.requestedQty || ""} onChange={(event) => setForm({ ...form, requestedQty: Number(event.target.value) })} /></label>
        <label><span>单位</span><input value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} /></label>
        <label><span>归属项目</span><input list="stockup-project-options" value={form.project} onChange={(event) => setForm({ ...form, project: event.target.value })} placeholder="选择或输入项目" /><datalist id="stockup-project-options">{uniqueSorted((payload?.demands ?? []).map((item) => item.project)).map((item) => <option value={item} key={item} />)}</datalist></label>
        <label><span>平台</span><select value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })}><option>SHOPEE</option><option>TIKTOK</option><option>OZON</option><option>WILDBERRIES</option><option>其他</option></select></label>
        <label><span>目的国</span><select aria-label="目的国" value={form.destinationCountry} onChange={(event) => setForm({ ...form, destinationCountry: event.target.value, destinationWarehouseName: "" })}><option value="">请选择目的国</option>{countryOptions.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
        <label><span>目的仓</span><select aria-label="目的仓" value={form.destinationWarehouseName} onChange={(event) => setForm({ ...form, destinationWarehouseName: event.target.value })} disabled={!form.destinationCountry}><option value="">{form.destinationCountry ? "请选择目的仓" : "请先选择目的国"}</option>{destinationWarehouseOptions.map((item) => <option value={item.warehouseName} key={item.connectionId}>{item.warehouseName} · {item.providerName}</option>)}</select></label>
        <label><span>备货方式</span><select value={form.stockupMethod} onChange={(event) => setForm({ ...form, stockupMethod: event.target.value })}><option>外采成品</option><option>委外生产</option><option>自有成品</option><option>待判断</option></select></label>
        <label><span>优先级</span><select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}><option>普通</option><option>紧急</option><option>低</option></select></label>
        <label><span>期望到仓</span><input type="date" min={today} value={form.expectedArrivalAt} onChange={(event) => setForm({ ...form, expectedArrivalAt: event.target.value })} /></label>
        <label className="wide-field"><span>备货原因</span><input value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} placeholder="说明缺货、预警、活动或补仓依据" /></label>
        {validationIssues.length ? <div className="demand-validation wide-field" role="status"><strong>提交前请完成</strong><span>{validationIssues.join("；")}</span></div> : null}
        <div className="workflow-form-actions"><button className="ghost-button" type="button" onClick={() => setOpen(false)}>保存草稿并收起</button><button className="sync-button" type="button" disabled={busy || validationIssues.length > 0} onClick={() => void submitDemand()}>{busy ? "提交中" : "检查并提交"}</button></div>
      </div> : null}
      <div className="workflow-table demand-workflow-table">
        <div className="workflow-table-row workflow-table-head">
          <span>批次 / 行号</span><span>SKU / 产品</span><span>项目 / 目的地</span><span>数量进度</span><span>方式 / 优先级</span><span>状态</span>
        </div>
        {demands.length ? demands.slice(0, 100).map((item) => (
          <article className="workflow-table-row" key={item.id}>
            <span><strong>{item.demandBatchNo || "未编号"}</strong><small>{item.demandLineNo || item.id.slice(-8)}</small></span>
            <span><strong>{item.sku || item.temporaryProductNo || "待编码"}</strong><small>{item.productName || "未填写产品名"}</small></span>
            <span><strong>{item.project || item.platform || "未归属"}</strong><small>{item.destinationWarehouseName || item.destinationCountry || "未指定目的地"}</small></span>
            <span><strong>{formatNumber(item.requestedQty)}</strong><small>已计划 {formatNumber(item.plannedQty)} · 已发 {formatNumber(item.shippedQty)} · 到仓 {formatNumber(item.receivedQty)}</small></span>
            <span><strong>{item.stockupMethod || item.productSourceType || "待判断"}</strong><small>{item.priority || "普通"}</small></span>
            <span className={`status-pill ${/完成|到仓/.test(item.businessStatus) ? "good" : /取消|异常/.test(item.businessStatus) ? "warning" : "muted"}`}>{item.businessStatus || "待受理"}</span>
          </article>
        )) : <div className="stockup-empty"><strong>还没有待处理的备货需求</strong><span>创建首条需求，系统会在提交前校验商品、数量和目的仓。</span><button className="sync-button compact-button" type="button" onClick={() => setOpen(true)}><Plus size={14} />创建首条需求</button></div>}
      </div>
    </section>
  );
}

type ExecutionProgressDraft = { orderedQty: number; completedQty: number; qualifiedQty: number; actualBaseUnitCost: number };

const ExecutionProgressCard = React.memo(function ExecutionProgressCard({ item, busy, onSave, onRollback }: {
  item: StockupWorkflowPayload["stockupLines"][number];
  busy: boolean;
  onSave: (item: StockupWorkflowPayload["stockupLines"][number], draft: ExecutionProgressDraft) => Promise<void>;
  onRollback: (item: StockupWorkflowPayload["stockupLines"][number]) => Promise<void>;
}) {
  const initialDraft = React.useCallback((): ExecutionProgressDraft => ({
    orderedQty: item.orderedQty,
    completedQty: item.completedQty,
    qualifiedQty: item.qualifiedQty,
    actualBaseUnitCost: item.actualBaseUnitCost,
  }), [item.actualBaseUnitCost, item.completedQty, item.orderedQty, item.qualifiedQty]);
  const [draft, setDraft] = React.useState<ExecutionProgressDraft>(initialDraft);
  React.useEffect(() => setDraft(initialDraft()), [initialDraft]);
  const canRollback = item.qualifiedQty > item.shippedQty || item.completedQty > item.qualifiedQty || item.orderedQty > item.completedQty;
  return (
    <article>
      <div><strong>{item.sku || item.temporaryProductNo || "待编码"}</strong><span>{item.productName}</span></div>
      <span>{item.supplyMode || "待定方式"}</span>
      <dl><div><dt>计划</dt><dd>{formatNumber(item.plannedQty)}</dd></div><div><dt>可发</dt><dd>{formatNumber(item.qualifiedQty)}</dd></div><div><dt>已发</dt><dd>{formatNumber(item.shippedQty)}</dd></div><div><dt>成本</dt><dd>{moneyCny(item.actualBaseUnitCost)}</dd></div></dl>
      <div className="execution-progress-form">
        <label><span>已下单</span><input type="number" min="0" value={draft.orderedQty || ""} onChange={(event) => setDraft((current) => ({ ...current, orderedQty: Number(event.target.value) }))} /></label>
        <label><span>已完工</span><input type="number" min="0" value={draft.completedQty || ""} onChange={(event) => setDraft((current) => ({ ...current, completedQty: Number(event.target.value) }))} /></label>
        <label><span>检验合格</span><input type="number" min="0" value={draft.qualifiedQty || ""} onChange={(event) => setDraft((current) => ({ ...current, qualifiedQty: Number(event.target.value) }))} /></label>
        <label><span>基础成本/件</span><input type="number" min="0" step="0.01" value={draft.actualBaseUnitCost || ""} onChange={(event) => setDraft((current) => ({ ...current, actualBaseUnitCost: Number(event.target.value) }))} /></label>
        <div className="execution-progress-actions">
          <button className="ghost-button compact-button" type="button" disabled={busy || !canRollback} onClick={() => void onRollback(item)}>退回一步</button>
          <button className="sync-button compact-button" type="button" disabled={busy} onClick={() => void onSave(item, draft)}>保存进度</button>
        </div>
      </div>
    </article>
  );
});

type ShipmentEntryDraft = { shippedQty: number; totalWeightKg: number; totalVolumeM3: number };

const ShipmentEntryLine = React.memo(function ShipmentEntryLine({ item, onChange }: {
  item: StockupWorkflowPayload["stockupLines"][number];
  onChange: (id: string, draft: ShipmentEntryDraft) => void;
}) {
  const [draft, setDraft] = React.useState<ShipmentEntryDraft>({ shippedQty: 0, totalWeightKg: 0, totalVolumeM3: 0 });
  function update(patch: Partial<ShipmentEntryDraft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    onChange(item.id, next);
  }
  return (
    <article>
      <strong>{item.sku} · {item.productName}</strong>
      <small>可发 {formatNumber(Math.max(0, item.qualifiedQty - item.shippedQty))}</small>
      <input type="number" min="0" placeholder="发货数量" value={draft.shippedQty || ""} onChange={(event) => update({ shippedQty: Number(event.target.value) })} />
      <input type="number" min="0" step="0.001" placeholder="总重量kg" value={draft.totalWeightKg || ""} onChange={(event) => update({ totalWeightKg: Number(event.target.value) })} />
      <input type="number" min="0" step="0.000001" placeholder="总体积m³" value={draft.totalVolumeM3 || ""} onChange={(event) => update({ totalVolumeM3: Number(event.target.value) })} />
    </article>
  );
});

type ExecutionWorkbenchStep = "create" | "progress" | "shipment";
type ExecutionWorkbenchScope = "all" | "production";

function StockupExecutionWorkbench({ payload, onRefresh, scope = "all" }: { payload: StockupWorkflowPayload | null; onRefresh: () => Promise<StockupWorkflowPayload>; scope?: ExecutionWorkbenchScope }) {
  const confirm = useConfirm();
  const allOrders = payload?.stockupOrders ?? [];
  const sourceLines = payload?.stockupLines ?? [];
  const productionOrderIds = new Set(allOrders.filter((item) => isProductionExecution(item.executionMode)).map((item) => item.id));
  sourceLines.forEach((item) => {
    if (isProductionExecution(item.supplyMode)) productionOrderIds.add(item.orderRecordId);
  });
  const allLines = scope === "production"
    ? sourceLines.filter((item) => productionOrderIds.has(item.orderRecordId) || isProductionExecution(item.supplyMode))
    : sourceLines;
  const lineTargetQty = React.useCallback((item: StockupWorkflowPayload["stockupLines"][number]) => Math.max(0, item.plannedQty - (item.cancelledQty || 0)), []);
  const lineAvailableQty = React.useCallback((item: StockupWorkflowPayload["stockupLines"][number]) => Math.max(0, item.qualifiedQty - item.shippedQty), []);
  const activeLines = allLines.filter(isActiveStockupLine);
  const progressLines = activeLines.filter((item) => item.qualifiedQty < lineTargetQty(item));
  const executionOnlyLines = activeLines.filter((item) => lineAvailableQty(item) <= 0 && item.qualifiedQty < lineTargetQty(item));
  const shipmentReadyLines = activeLines.filter((item) => lineAvailableQty(item) > 0);
  const activeOrderIds = new Set(activeLines.map((item) => item.orderRecordId));
  const orders = allOrders.filter((item) => activeOrderIds.has(item.id));
  const warehouseOptions = payload?.warehouseOptions ?? [];
  const pendingWmsPushTasks = (payload?.wmsPushTasks ?? []).filter((item) => (
    item.status !== "pushed"
    && item.status !== "cancelled"
    && (scope !== "production" || productionOrderIds.has(item.stockupOrderRecordId))
  ));
  const candidateDemands = (payload?.demands ?? []).filter((item) => (
    item.sku
    && !/已完成|已取消/.test(item.businessStatus)
    && Math.max(0, item.requestedQty - item.plannedQty) > 0
    && (scope !== "production" || isProductionExecution(item.stockupMethod))
  ));
  const [activeStep, setActiveStep] = React.useState<ExecutionWorkbenchStep>("create");
  const autoSelectedStep = React.useRef(false);
  const [executionForm, setExecutionForm] = React.useState({ demandRecordId: "", plannedQty: 0, executionMode: scope === "production" ? "委外生产" : "外采成品", expectedCompletedAt: "", baseUnitCost: 0, baseCurrency: "CNY", baseExchangeRate: 1 });
  const [shipmentOrderId, setShipmentOrderId] = React.useState("");
  const shipmentLinesRef = React.useRef<Record<string, ShipmentEntryDraft>>({});
  const [hasShipmentQuantity, setHasShipmentQuantity] = React.useState(false);
  const [shipmentFormVersion, setShipmentFormVersion] = React.useState(0);
  const [shipmentMeta, setShipmentMeta] = React.useState({ carrier: "", trackingNo: "", transportMode: "海运", defaultAllocationMethod: "weight", destinationWarehouseConnectionId: "" });
  const [cancellationDraft, setCancellationDraft] = React.useState<{ orderId: string; orderNo: string; reason: string } | null>(null);
  const [expandedTimelineIds, setExpandedTimelineIds] = React.useState<Set<string>>(() => new Set());
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const selectedOrder = orders.find((item) => item.id === shipmentOrderId);
  const selectableLines = shipmentReadyLines.filter((item) => item.orderRecordId === selectedOrder?.id);
  const selectedOrderLines = activeLines.filter((item) => item.orderRecordId === selectedOrder?.id);
  const selectedOrderAvailableQty = selectedOrderLines.reduce((sum, item) => sum + lineAvailableQty(item), 0);
  const selectedWarehouse = warehouseOptions.find((item) => item.connectionId === shipmentMeta.destinationWarehouseConnectionId);
  const orderAvailableQty = React.useCallback((orderId: string) => activeLines.filter((item) => item.orderRecordId === orderId).reduce((sum, item) => sum + lineAvailableQty(item), 0), [activeLines, lineAvailableQty]);
  const timelineByOrderId = new Map((payload?.productionTimelines ?? []).map((timeline) => [timeline.orderRecordId, timeline]));

  function toggleTimeline(orderId: string) {
    setExpandedTimelineIds((current) => {
      const next = new Set(current);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  React.useEffect(() => {
    if (autoSelectedStep.current || !payload) return;
    autoSelectedStep.current = true;
    setActiveStep(shipmentReadyLines.length || pendingWmsPushTasks.length ? "shipment" : progressLines.length ? "progress" : "create");
  }, [payload, pendingWmsPushTasks.length, progressLines.length, shipmentReadyLines.length]);

  React.useEffect(() => {
    if (shipmentOrderId && !orders.some((item) => item.id === shipmentOrderId)) setShipmentOrderId("");
  }, [orders, shipmentOrderId]);

  const updateShipmentLine = React.useCallback((id: string, draft: ShipmentEntryDraft) => {
    shipmentLinesRef.current[id] = draft;
    const hasQuantity = Object.values(shipmentLinesRef.current).some((item) => item.shippedQty > 0);
    setHasShipmentQuantity((current) => current === hasQuantity ? current : hasQuantity);
  }, []);

  function selectStep(step: ExecutionWorkbenchStep) {
    setActiveStep(step);
    setMessage("");
  }

  function resetShipmentForm() {
    shipmentLinesRef.current = {};
    setHasShipmentQuantity(false);
    setShipmentFormVersion((current) => current + 1);
  }

  function selectShipmentOrder(orderId: string) {
    const order = orders.find((item) => item.id === orderId);
    const exactWarehouse = warehouseOptions.find((item) => item.warehouseName === order?.destinationWarehouseName || item.connectionName === order?.destinationWarehouseName);
    const countryWarehouse = warehouseOptions.find((item) => item.country === order?.destinationCountry);
    const matchedWarehouse = exactWarehouse || countryWarehouse;
    setShipmentOrderId(orderId);
    setShipmentMeta((current) => ({
      ...current,
      destinationWarehouseConnectionId: matchedWarehouse?.connectionId || current.destinationWarehouseConnectionId,
    }));
    resetShipmentForm();
  }

  async function createExecution() {
    setBusy(true); setMessage("");
    try {
      const result = await createWorkflowExecution(executionForm);
      await onRefresh();
      setShipmentOrderId(result.orderRecordId || "");
      setActiveStep("progress");
      setMessage(`备货执行单 ${result.orderNo} 已创建。现在请更新下单、完工和合格数量。`);
      setExecutionForm({ ...executionForm, demandRecordId: "", plannedQty: 0, baseUnitCost: 0 });
    } catch (error) { setMessage(error instanceof Error ? error.message : "执行单创建失败"); }
    finally { setBusy(false); }
  }

  async function saveShipment() {
    setBusy(true); setMessage("");
    try {
      const selected = Object.entries(shipmentLinesRef.current).filter(([, item]) => item.shippedQty > 0).map(([stockupLineRecordId, item]) => ({ stockupLineRecordId, ...item }));
      const result = await createWorkflowShipment({ stockupOrderRecordId: shipmentOrderId, ...shipmentMeta, lines: selected });
      await onRefresh();
      setMessage(result.wmsTaskWarning || `发货已登记，共 ${result.lineCount || 0} 条 SKU；已生成“${result.wmsPushTask?.createMode || "WMS 建单"}”待确认任务，尚未向 WMS 推送。`);
      resetShipmentForm();
    } catch (error) { setMessage(error instanceof Error ? error.message : "发货登记失败"); }
    finally { setBusy(false); }
  }

  async function confirmWmsPush(task: NonNullable<StockupWorkflowPayload["wmsPushTasks"]>[number]) {
    const confirmed = await confirm({
      title: `确认推送到 ${task.warehouseName}`,
      body: `本次只会在 ${task.providerName || "WMS"} 创建${task.createMode || "草稿单"}，不会自动审核或入库。`,
      confirmText: `确认创建${task.createMode || "草稿单"}`,
      details: [`发货单：${task.shipmentNo || task.shipmentRecordId}`, `外部参考号：${task.externalReferenceNo}`, `SKU 明细：${task.lineCount} 行`, "重复点击会由中台拦截"],
    });
    if (!confirmed) return;
    setBusy(true); setMessage("");
    try {
      const result = await confirmWorkflowWmsPush(task.id);
      await onRefresh();
      setMessage(`${task.warehouseName} 已创建${task.createMode || "WMS 草稿单"}：${result.task.wmsOrderNo}${result.writebackWarning ? `。${result.writebackWarning}` : ""}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "WMS 推送失败"); }
    finally { setBusy(false); }
  }

  const saveLineProgress = React.useCallback(async (item: StockupWorkflowPayload["stockupLines"][number], draft: ExecutionProgressDraft) => {
    setBusy(true); setMessage("");
    try {
      const result = await updateWorkflowExecutionLine({ stockupLineRecordId: item.id, ...draft });
      await onRefresh();
      if (draft.qualifiedQty > item.shippedQty) {
        setShipmentOrderId(item.orderRecordId);
        setActiveStep("shipment");
        setMessage(`${item.sku || item.productName} 已有 ${formatNumber(draft.qualifiedQty - item.shippedQty)} 件可发，已进入步骤 3。`);
      } else {
        setMessage(`${item.sku || item.productName} 进度已更新为“${result.status}”。`);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "进度更新失败"); }
    finally { setBusy(false); }
  }, [onRefresh]);

  const rollbackLine = React.useCallback(async (item: StockupWorkflowPayload["stockupLines"][number]) => {
    const confirmed = await confirm({
      title: `退回 ${item.sku || item.productName} 的进度`,
      body: "系统只退回最近一个已完成节点，且不会把数量退到已发货数量以下。",
      confirmText: "确认退回一步",
      details: [`已下单 ${formatNumber(item.orderedQty)}`, `已完工 ${formatNumber(item.completedQty)}`, `检验合格 ${formatNumber(item.qualifiedQty)}`, `已发货 ${formatNumber(item.shippedQty)}`],
    });
    if (!confirmed) return;
    setBusy(true); setMessage("");
    try {
      const result = await rollbackWorkflowExecutionLine({ stockupLineRecordId: item.id, reason: "中台用户确认退回上一步" });
      await onRefresh();
      setActiveStep("progress");
      setMessage(`${item.sku || item.productName} 已退回“${result.rollbackStage}”节点，当前状态为“${result.status}”。`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "进度退回失败"); }
    finally { setBusy(false); }
  }, [confirm, onRefresh]);

  async function submitCancellation() {
    if (!cancellationDraft?.reason.trim()) return;
    const confirmed = await confirm({
      title: `取消 ${cancellationDraft.orderNo} 的剩余数量`,
      body: "未发货剩余数量会退回需求池；已经发货的数量不会改变，原执行单和操作记录会保留。",
      confirmText: "确认取消剩余",
      tone: "danger",
      details: [`取消原因：${cancellationDraft.reason.trim()}`],
    });
    if (!confirmed) return;
    setBusy(true); setMessage("");
    try {
      const result = await cancelWorkflowExecution({ stockupOrderRecordId: cancellationDraft.orderId, reason: cancellationDraft.reason.trim() });
      await onRefresh();
      setCancellationDraft(null);
      setActiveStep("create");
      setMessage(`${cancellationDraft.orderNo} 已取消剩余 ${formatNumber(result.cancelledQty)}，相关需求已重新开放。`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "取消执行单失败"); }
    finally { setBusy(false); }
  }

  const stepItems: Array<{ id: ExecutionWorkbenchStep; number: string; title: string; hint: string; count: number }> = [
    { id: "create", number: "01", title: scope === "production" ? "创建生产单" : "创建执行单", hint: scope === "production" ? "选择委外生产需求" : "选择正式需求并确认执行方式", count: candidateDemands.length },
    { id: "progress", number: "02", title: scope === "production" ? "跟进生产进度" : "跟进供应进度", hint: "下单、完工、质检合格", count: executionOnlyLines.length },
    { id: "shipment", number: "03", title: "发货与 WMS 确认", hint: "登记发货后人工确认推送", count: shipmentReadyLines.length + pendingWmsPushTasks.length },
  ];

  return (
    <section className="execution-workbench">
      <nav className="execution-step-switcher" aria-label="供应执行步骤">
        {stepItems.map((step) => (
          <button className={activeStep === step.id ? "active" : ""} type="button" onClick={() => selectStep(step.id)} key={step.id}>
            <span>{step.number}</span>
            <strong>{step.title}</strong>
            <small>{step.hint}</small>
            <em>{step.count > 0 ? step.count : "—"}</em>
          </button>
        ))}
      </nav>
      {message ? <div className="notice compact-notice">{message}</div> : null}

      {activeStep === "create" ? (
        <div className="panel workflow-panel execution-current-panel">
          <div className="panel-heading"><div><p className="eyebrow">Current Task · 01</p><h2>{scope === "production" ? "创建委外生产执行单" : "创建采购 / 生产执行单"}</h2><small>{scope === "production" ? "只显示备货方式为委外生产且尚有未计划数量的正式 SKU 需求。" : "只显示尚有未计划数量的正式 SKU 需求；创建后自动进入跟单。"}</small></div><span className="status-pill warning">{candidateDemands.length || "—"} 个待处理</span></div>
          <div className="workflow-create-form">
            <label className="wide-field"><span>选择需求</span><select value={executionForm.demandRecordId} onChange={(event) => { const demand = candidateDemands.find((item) => item.id === event.target.value); setExecutionForm({ ...executionForm, demandRecordId: event.target.value, plannedQty: Math.max(0, (demand?.requestedQty || 0) - (demand?.plannedQty || 0)), executionMode: scope === "production" ? "委外生产" : demand?.stockupMethod || "外采成品" }); }}><option value="">请选择</option>{candidateDemands.map((item) => <option value={item.id} key={item.id}>{item.demandBatchNo} · {item.sku} · {item.productName}</option>)}</select></label>
            <label><span>计划数量</span><input type="number" min="0" value={executionForm.plannedQty || ""} onChange={(event) => setExecutionForm({ ...executionForm, plannedQty: Number(event.target.value) })} /></label>
            <label><span>执行方式</span><select value={executionForm.executionMode} disabled={scope === "production"} onChange={(event) => setExecutionForm({ ...executionForm, executionMode: event.target.value })}>{scope === "production" ? <option>委外生产</option> : <><option>外采成品</option><option>委外生产</option><option>自有成品</option></>}</select></label>
            <label><span>基础成本单价</span><input type="number" min="0" step="0.01" value={executionForm.baseUnitCost || ""} onChange={(event) => setExecutionForm({ ...executionForm, baseUnitCost: Number(event.target.value) })} /></label>
            <label><span>预计完成</span><input type="date" value={executionForm.expectedCompletedAt} onChange={(event) => setExecutionForm({ ...executionForm, expectedCompletedAt: event.target.value })} /></label>
            <div className="workflow-form-actions"><span className="form-action-hint">创建后同时写入备货主表与关联明细，不会直接进入发货。</span><button className="sync-button" type="button" disabled={busy || !executionForm.demandRecordId || !executionForm.plannedQty} onClick={() => void createExecution()}>创建并进入步骤 2</button></div>
          </div>
          {!candidateDemands.length ? <div className="stockup-empty">{scope === "production" ? "当前没有待转生产的委外需求。外采成品不会显示在生产中心。" : "当前没有待转执行的需求。已创建的单据请进入步骤 2 跟进。"}</div> : null}
        </div>
      ) : null}

      {activeStep === "progress" ? (
        <div className="execution-step-content">
          {cancellationDraft ? (
            <div className="workflow-action-editor">
              <div><p className="eyebrow">Cancel Remaining</p><strong>取消 {cancellationDraft.orderNo} 的未发货剩余数量</strong><small>填写原因后确认；相关数量会重新回到步骤 1 的需求池。</small></div>
              <input value={cancellationDraft.reason} onChange={(event) => setCancellationDraft({ ...cancellationDraft, reason: event.target.value })} placeholder="必填：供应商缺货、计划调整等" autoFocus />
              <button className="ghost-button" type="button" disabled={busy} onClick={() => setCancellationDraft(null)}>放弃操作</button>
              <button className="sync-button danger-button" type="button" disabled={busy || !cancellationDraft.reason.trim()} onClick={() => void submitCancellation()}>确认取消剩余</button>
            </div>
          ) : null}
          <div className="panel workflow-panel">
            <div className="panel-heading"><div><p className="eyebrow">Current Task · 02</p><h2>{scope === "production" ? "正在生产的执行单" : "我正在跟进的执行单"}</h2><small>{scope === "production" ? "仅包含委外生产的非终态单据；完工、质检和发货进度可在这里连续更新。" : "执行单创建后始终显示；不能发货时会明确显示缺少哪个前置条件。"}</small></div><span className="status-pill muted">{orders.length || "—"} 单</span></div>
            <div className="workflow-card-list execution-order-list">
              {orders.length ? orders.slice(0, 50).map((item) => {
                const availableQty = orderAvailableQty(item.id);
                const timeline = timelineByOrderId.get(item.id) || fallbackProductionTimeline(item, allLines, payload?.shipments ?? []);
                return (
                  <article className="execution-order-card" key={item.id}>
                    <div><strong>{item.orderNo || item.id.slice(-8)}</strong><span>{item.project || item.destinationCountry || "未归属项目"}</span></div>
                    <span className={`status-pill ${availableQty > 0 ? "good" : "warning"}`}>{availableQty > 0 ? `可发 ${formatNumber(availableQty)}` : item.status || "待执行"}</span>
                    <dl><div><dt>计划</dt><dd>{formatNumber(item.plannedQty)}</dd></div><div><dt>完工</dt><dd>{formatNumber(item.completedQty)}</dd></div><div><dt>发货</dt><dd>{formatNumber(item.shippedQty)}</dd></div><div><dt>到仓</dt><dd>{formatNumber(item.receivedQty)}</dd></div></dl>
                    {scope === "production" ? <ProductionJourney timeline={timeline} completedAt={item.actualCompletedAt} expanded={expandedTimelineIds.has(item.id)} onToggle={() => toggleTimeline(item.id)} /> : null}
                    <div className="execution-next-action"><span>下一步</span><strong>{availableQty > 0 ? "已有合格可发数量，可以进入步骤 3" : item.completedQty > 0 ? "录入检验合格数量后即可发货" : "先在下方录入已下单和完工数量"}</strong></div>
                    <div className="execution-order-actions">
                      <button className="ghost-button compact-button" type="button" onClick={() => setActiveStep("progress")}>更新进度</button>
                      <button className="ghost-button compact-button" type="button" disabled={availableQty <= 0} onClick={() => { selectShipmentOrder(item.id); setActiveStep("shipment"); }}>去发货</button>
                      <button className="ghost-button compact-button danger-button" type="button" disabled={busy} onClick={() => setCancellationDraft({ orderId: item.id, orderNo: item.orderNo || item.id.slice(-8), reason: "" })}>取消剩余</button>
                    </div>
                  </article>
                );
              }) : <div className="stockup-empty">{scope === "production" ? "暂无进行中的委外生产单。外采成品和已完成生产单不会显示。" : "暂无进行中的备货执行单。需要创建时返回步骤 1。"}</div>}
            </div>
          </div>
          <div className="panel workflow-panel">
            <div className="panel-heading"><div><p className="eyebrow">SKU Progress</p><h2>逐 SKU 更新供应进度</h2><small>录错时使用“退回一步”；系统不会把任何数量退到已发货数量以下。</small></div><span className="status-pill muted">{progressLines.length || "—"} 行</span></div>
            <div className="workflow-card-list compact">
              {progressLines.length ? progressLines.slice(0, 80).map((item) => <ExecutionProgressCard item={item} busy={busy} onSave={saveLineProgress} onRollback={rollbackLine} key={item.id} />) : <div className="stockup-empty">{scope === "production" ? "当前没有待更新的生产进度；有合格可发数量的生产单请进入步骤 3。" : "当前没有待更新的采购 / 生产进度；有合格可发数量的单据请进入步骤 3。"}</div>}
            </div>
          </div>
        </div>
      ) : null}

      {activeStep === "shipment" ? (
        <div className="panel workflow-panel execution-current-panel">
          <div className="panel-heading"><div><p className="eyebrow">Current Task · 03</p><h2>登记实际发货并确认 WMS</h2><small>先登记本次实际发货；系统只生成待确认任务，确认后才向目标仓创建草稿 / 未审核单。</small></div><span className="status-pill good">{shipmentReadyLines.length ? `${shipmentReadyLines.length} 行可发` : pendingWmsPushTasks.length ? `${pendingWmsPushTasks.length} 个待确认` : "—"}</span></div>
          <div className="workflow-create-form">
            <label className="wide-field"><span>备货执行单</span><select value={shipmentOrderId} onChange={(event) => selectShipmentOrder(event.target.value)}><option value="">请选择</option>{orders.map((item) => { const availableQty = orderAvailableQty(item.id); return <option value={item.id} key={item.id}>{item.orderNo} · {item.project || item.destinationCountry || "未指定项目"} · {availableQty > 0 ? `可发 ${formatNumber(availableQty)}` : "待检验合格"}</option>; })}</select></label>
            <label className="wide-field"><span>发往仓库（必选）</span><select value={shipmentMeta.destinationWarehouseConnectionId} onChange={(event) => setShipmentMeta({ ...shipmentMeta, destinationWarehouseConnectionId: event.target.value })}><option value="">请选择已建档仓库</option>{warehouseOptions.map((item) => <option value={item.connectionId} key={item.connectionId}>{item.warehouseName} · {item.country} · {item.providerName}{item.createConfigured ? "" : "（授权未完成）"}</option>)}</select></label>
            <label><span>承运商</span><input value={shipmentMeta.carrier} onChange={(event) => setShipmentMeta({ ...shipmentMeta, carrier: event.target.value })} /></label>
            <label><span>物流单号</span><input value={shipmentMeta.trackingNo} onChange={(event) => setShipmentMeta({ ...shipmentMeta, trackingNo: event.target.value })} /></label>
            <label><span>运输方式</span><select value={shipmentMeta.transportMode} onChange={(event) => setShipmentMeta({ ...shipmentMeta, transportMode: event.target.value })}><option>海运</option><option>空运</option><option>陆运</option><option>快递</option></select></label>
            <label><span>默认分摊</span><select value={shipmentMeta.defaultAllocationMethod} onChange={(event) => setShipmentMeta({ ...shipmentMeta, defaultAllocationMethod: event.target.value })}>{allocationMethods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          </div>
          {selectedWarehouse ? <div className={`shipment-readiness ${selectedWarehouse.createConfigured ? "ready" : "blocked"}`}><strong>{selectedWarehouse.warehouseName} · {selectedWarehouse.createMode}</strong><span>{selectedWarehouse.createMessage}{selectedWarehouse.receivingAddress ? ` 收货地址：${selectedWarehouse.receivingAddress}` : ""} 保存发货时只建立待确认任务，不会立即推送。</span></div> : null}
          {selectedOrder ? (
            <>
              <div className={`shipment-readiness ${selectedOrderAvailableQty > 0 ? "ready" : "blocked"}`}><strong>{selectedOrderAvailableQty > 0 ? `当前可发 ${formatNumber(selectedOrderAvailableQty)}` : "当前不能发货"}</strong><span>{selectedOrderAvailableQty > 0 ? "可只发本次实际数量，剩余合格数量保留到下次。" : "请回到步骤 2，先录入完工数量和检验合格数量。执行单不会消失。"}</span></div>
              <div className="shipment-entry-lines">{selectableLines.map((item) => <ShipmentEntryLine item={item} onChange={updateShipmentLine} key={`${shipmentOrderId}:${shipmentFormVersion}:${item.id}`} />)}{!selectableLines.length ? <div className="stockup-empty">该执行单暂无可发 SKU，但仍保留在列表中供你查看状态。</div> : null}</div>
            </>
          ) : <div className="stockup-empty">先选择一张执行单。列表同时显示“可发数量”或“待检验合格”。</div>}
          <div className="workflow-form-actions"><span className="form-action-hint">重量和体积都保留；保存后先进入待确认，不会自动向 WMS 建单。</span><button className="sync-button" type="button" disabled={busy || !shipmentOrderId || !hasShipmentQuantity || !shipmentMeta.destinationWarehouseConnectionId} onClick={() => void saveShipment()}>保存发货并生成待确认任务</button></div>
          {pendingWmsPushTasks.length ? (
            <div className="panel workflow-panel">
              <div className="panel-heading"><div><p className="eyebrow">WMS Confirmation</p><h2>待确认推送 WMS</h2><small>只有点击确认后才会在目标仓创建草稿 / 未审核单。</small></div><span className="status-pill warning">{pendingWmsPushTasks.length} 个待处理</span></div>
              <div className="workflow-card-list compact">
                {pendingWmsPushTasks.map((task) => (
                  <article key={task.id}>
                    <div><strong>{task.shipmentNo || task.externalReferenceNo}</strong><span>{task.warehouseName} · {task.providerName}</span></div>
                    <span className={`status-pill ${task.status === "failed" || task.status === "needs_manual_check" ? "warning" : "muted"}`}>{task.status === "pending_confirmation" ? "待确认" : task.status === "pushing" ? "推送中" : task.status === "failed" ? "可重试" : "需人工核实"}</span>
                    <dl><div><dt>创建方式</dt><dd>{task.createMode || "草稿"}</dd></div><div><dt>SKU</dt><dd>{task.lineCount}</dd></div><div><dt>尝试次数</dt><dd>{task.attempts}</dd></div><div><dt>参考号</dt><dd>{task.externalReferenceNo}</dd></div></dl>
                    {task.lastError ? <div className="execution-next-action"><span>上次结果</span><strong>{task.lastError}</strong></div> : null}
                    <div className="execution-order-actions"><button className="sync-button compact-button" type="button" disabled={busy || !task.canPush} onClick={() => void confirmWmsPush(task)}>{task.status === "failed" ? "确认重试" : `确认创建${task.createMode || "草稿单"}`}</button></div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const shipmentFeeTypes = ["国内运费", "头程运费", "提货费", "报关费", "清关费", "关税", "保险费", "上架费", "仓库操作费", "人工费", "标签费", "包装材料费", "检测/备案摊销", "其他"];
const allocationMethods = [
  ["weight", "按重量"], ["volume", "按体积"], ["quantity", "按数量"], ["value", "按货值"],
] as const;

function StockupCostWorkbench({ payload, onRefresh, onLocked }: { payload: StockupWorkflowPayload | null; onRefresh: () => Promise<StockupWorkflowPayload>; onLocked?: () => void }) {
  const confirm = useConfirm();
  const allCostBatches = payload?.costBatches ?? [];
  const shipments = (payload?.shipments ?? []).filter((shipment) => (
    !/已作废/.test(shipment.status) && !(shipment.lines.length > 0 && shipment.lines.every((line) => allCostBatches.some((batch) => (
      batch.isCurrent !== false
      && batch.shipmentRecordId === shipment.id
      && batch.shipmentLineId === line.id
      && /已锁定/.test(batch.status)
    ))))
  ));
  const [shipmentId, setShipmentId] = React.useState("");
  const [feeForm, setFeeForm] = React.useState({ feeStage: "实际" as "预估" | "实际" | "调整", feeType: "头程运费", originalAmount: 0, currency: "CNY", exchangeRate: 1, allocationMethod: "weight" as "weight" | "volume" | "quantity" | "value" | "manual", vendor: "", invoiceNo: "", description: "", includedInLandedCost: true });
  const [costType, setCostType] = React.useState<"预估" | "正式" | "调整">("预估");
  const [riskRate, setRiskRate] = React.useState(0);
  const [preview, setPreview] = React.useState<StockupCostPreview | null>(null);
  const [voidReason, setVoidReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const selectedShipment = shipments.find((item) => item.id === shipmentId) || shipments[0];
  const selectedFees = (payload?.fees ?? []).filter((item) => item.shipmentRecordId === selectedShipment?.id);
  const selectedBatches = (payload?.costBatches ?? []).filter((item) => item.shipmentRecordId === selectedShipment?.id);
  const selectedShipmentLocked = selectedBatches.some((item) => /已锁定/.test(item.status));
  const versions = [...new Set(selectedBatches.map((item) => item.version))].sort((a, b) => b - a);

  React.useEffect(() => {
    if (!shipmentId && shipments[0]) setShipmentId(shipments[0].id);
  }, [shipmentId, shipments]);

  async function runPreview(options: { includeDraftFee?: boolean } = {}) {
    if (!selectedShipment) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const fees = options.includeDraftFee && feeForm.originalAmount > 0 ? [...selectedFees, { ...feeForm }] : selectedFees;
      const result = await previewStockupCost({ shipment: selectedShipment, fees, costType, version: Math.max(...versions, 0) + 1, riskRate });
      setPreview(result);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "成本试算失败");
    } finally { setBusy(false); }
  }

  async function saveFee() {
    if (!selectedShipment) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await createShipmentFee({ shipmentRecordId: selectedShipment.id, ...feeForm });
      const refreshed = await onRefresh();
      const latestShipment = refreshed.shipments.find((item) => item.id === selectedShipment.id);
      const latestFees = refreshed.fees.filter((item) => item.shipmentRecordId === selectedShipment.id);
      if (latestShipment) setPreview(await previewStockupCost({ shipment: latestShipment, fees: latestFees, costType, riskRate }));
      setMessage("费用已写入简道云，并完成 SKU 分摊。");
      setFeeForm((current) => ({ ...current, originalAmount: 0, invoiceNo: "", description: "" }));
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : "费用保存失败"); }
    finally { setBusy(false); }
  }

  async function generateBatches() {
    if (!selectedShipment) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await createStockupCostBatches({ shipmentRecordId: selectedShipment.id, costType, riskRate, note: "中台费用工作台计算生成" });
      setPreview(result.preview);
      await onRefresh();
      setMessage(`已生成成本版本 V${result.version}，共 ${result.created?.length || 0} 条 SKU 成本记录。`);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : "成本批次生成失败"); }
    finally { setBusy(false); }
  }

  async function lockVersion(version: number) {
    if (!selectedShipment) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await lockStockupCostVersion({ shipmentRecordId: selectedShipment.id, version });
      await onRefresh();
      setMessage(`成本版本 V${version} 已锁定，共 ${result.lockedCount || 0} 条 SKU 生效。`);
      onLocked?.();
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : "成本锁定失败"); }
    finally { setBusy(false); }
  }

  async function voidSelectedShipment() {
    if (!selectedShipment || !voidReason.trim()) return;
    const confirmed = await confirm({
      title: `作废发货单 ${selectedShipment.shipmentNo || selectedShipment.id}`,
      body: "系统会按其他未作废发货单重新汇总已发数量，并同步反冲执行单和需求；原发货记录会保留为已作废。",
      confirmText: "确认作废并反冲",
      tone: "danger",
      details: [`作废原因：${voidReason.trim()}`, `SKU 行数：${selectedShipment.lines.length}`],
    });
    if (!confirmed) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await voidWorkflowShipment({ shipmentRecordId: selectedShipment.id, reason: voidReason.trim() });
      await onRefresh();
      setShipmentId("");
      setVoidReason("");
      setPreview(null);
      setMessage(`${result.shipmentNo || "发货单"} 已作废，并反冲 ${result.reversedLineCount} 条 SKU 数量。`);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : "发货单作废失败"); }
    finally { setBusy(false); }
  }

  return (
    <section className="cost-workbench-grid">
      <div className="panel workflow-panel shipment-picker-panel">
        <div className="panel-heading"><div><p className="eyebrow">Shipment</p><h2>选择发货批次</h2></div><span className="status-pill muted">{formatNumber(shipments.length)} 单</span></div>
        <select value={selectedShipment?.id || ""} onChange={(event) => { setShipmentId(event.target.value); setPreview(null); setMessage(""); setError(""); }}>
          {shipments.map((item) => <option value={item.id} key={item.id}>{item.shipmentNo || item.id} · {item.destinationWarehouseName || item.destinationCountry || "未指定仓"}</option>)}
        </select>
        {selectedShipment ? (
          <div className="shipment-facts">
            <div><span>SKU 行数</span><strong>{selectedShipment.lines.length}</strong></div>
            <div><span>总重量</span><strong>{formatDecimal(selectedShipment.actualWeightKg || selectedShipment.lines.reduce((sum, item) => sum + item.totalWeightKg, 0))} kg</strong></div>
            <div><span>总体积</span><strong>{formatDecimal(selectedShipment.actualVolumeM3 || selectedShipment.lines.reduce((sum, item) => sum + item.totalVolumeM3, 0))} m³</strong></div>
            <div><span>成本状态</span><strong>{selectedShipment.costingStatus || "待计算"}</strong></div>
          </div>
        ) : <div className="stockup-empty">简道云“同舟发货单”暂无数据。先登记实际发货和 SKU 明细，再录费用。</div>}
        {selectedShipment ? <div className="shipment-line-mini-list">{selectedShipment.lines.slice(0, 8).map((line) => <span key={line.id}><strong>{line.sku || line.temporaryProductNo || "待编码"}</strong><small>{formatNumber(line.shippedQty)} 件 · {formatDecimal(line.totalWeightKg)} kg · {formatDecimal(line.totalVolumeM3)} m³</small></span>)}</div> : null}
        {selectedShipment ? <div className="shipment-void-control"><input value={voidReason} onChange={(event) => setVoidReason(event.target.value)} placeholder={selectedShipmentLocked ? "成本已锁定，不能直接作废" : "作废原因（必填）"} disabled={selectedShipmentLocked || busy} /><button className="ghost-button compact-button danger-button" type="button" disabled={selectedShipmentLocked || busy || !voidReason.trim()} onClick={() => void voidSelectedShipment()}>作废并反冲</button></div> : null}
      </div>

      <div className="panel workflow-panel fee-entry-panel">
        <div className="panel-heading"><div><p className="eyebrow">Fee Entry</p><h2>登记并分摊费用</h2></div><span className="status-pill good">{selectedFees.length} 笔已登记</span></div>
        <div className="fee-entry-form">
          <label><span>费用阶段</span><select value={feeForm.feeStage} onChange={(event) => setFeeForm({ ...feeForm, feeStage: event.target.value as typeof feeForm.feeStage })}><option>预估</option><option>实际</option><option>调整</option></select></label>
          <label><span>费用类型</span><select value={feeForm.feeType} onChange={(event) => setFeeForm({ ...feeForm, feeType: event.target.value })}>{shipmentFeeTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>原币金额</span><input type="number" min="0" step="0.01" value={feeForm.originalAmount || ""} onChange={(event) => setFeeForm({ ...feeForm, originalAmount: Number(event.target.value) })} placeholder="0.00" /></label>
          <label><span>币种</span><select value={feeForm.currency} onChange={(event) => setFeeForm({ ...feeForm, currency: event.target.value })}>{["CNY", "USD", "IDR", "MYR", "VND", "RUB"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>汇率</span><input type="number" min="0" step="0.000001" value={feeForm.exchangeRate} onChange={(event) => setFeeForm({ ...feeForm, exchangeRate: Number(event.target.value) })} /></label>
          <label><span>分摊方式</span><select value={feeForm.allocationMethod} onChange={(event) => setFeeForm({ ...feeForm, allocationMethod: event.target.value as typeof feeForm.allocationMethod })}>{allocationMethods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label><span>费用供应商</span><input value={feeForm.vendor} onChange={(event) => setFeeForm({ ...feeForm, vendor: event.target.value })} placeholder="物流商 / 服务商" /></label>
          <label><span>账单号 / 发票号</span><input value={feeForm.invoiceNo} onChange={(event) => setFeeForm({ ...feeForm, invoiceNo: event.target.value })} placeholder="可选" /></label>
          <label className="fee-full-row"><span>费用说明</span><input value={feeForm.description} onChange={(event) => setFeeForm({ ...feeForm, description: event.target.value })} placeholder="费用口径或异常说明" /></label>
          <label className="fee-checkbox"><input type="checkbox" checked={feeForm.includedInLandedCost} onChange={(event) => setFeeForm({ ...feeForm, includedInLandedCost: event.target.checked })} /><span>计入到仓成本</span></label>
        </div>
        <div className="cost-action-bar">
          <button className="ghost-button" type="button" disabled={busy || !selectedShipment || !feeForm.originalAmount} onClick={() => void runPreview({ includeDraftFee: true })}><Calculator size={16} />预览本笔分摊</button>
          <button className="sync-button" type="button" disabled={busy || !selectedShipment || !feeForm.originalAmount} onClick={() => void saveFee()}><Plus size={16} />保存费用</button>
        </div>
      </div>

      <div className="panel workflow-panel cost-preview-panel">
        <div className="panel-heading"><div><p className="eyebrow">Landed Cost</p><h2>到仓成本试算</h2></div><span className={`status-pill ${preview?.ok ? "good" : "warning"}`}>{preview ? (preview.ok ? "校验通过" : "存在异常") : "待试算"}</span></div>
        <div className="cost-calculation-controls">
          <label><span>成本类型</span><select value={costType} onChange={(event) => setCostType(event.target.value as typeof costType)}><option>预估</option><option>正式</option><option>调整</option></select></label>
          <label><span>风险加成率</span><input type="number" min="0" step="0.01" value={riskRate} onChange={(event) => setRiskRate(Number(event.target.value))} /></label>
          <button className="ghost-button" type="button" disabled={busy || !selectedShipment} onClick={() => void runPreview()}><Calculator size={16} />全单试算</button>
          <button className="sync-button" type="button" disabled={busy || !selectedShipment || !selectedFees.length || (preview ? !preview.ok : false)} onClick={() => void generateBatches()}><DatabaseZap size={16} />生成成本批次</button>
        </div>
        {message ? <div className="notice good compact-notice">{message}</div> : null}
        {error ? <div className="notice warning compact-notice">{error}</div> : null}
        {preview ? (
          <>
            <div className="cost-total-strip"><span><small>基础货值</small><strong>{moneyCny(preview.totals.baseCostCny)}</strong></span><span><small>计入费用</small><strong>{moneyCny(preview.totals.includedFeesCny)}</strong></span><span><small>不计入费用</small><strong>{moneyCny(preview.totals.excludedFeesCny)}</strong></span><span><small>到仓成本合计</small><strong>{moneyCny(preview.totals.landedCostCny)}</strong></span></div>
            {preview.errors.length ? <div className="cost-error-list">{preview.errors.map((item) => <span key={item}><AlertTriangle size={14} />{item}</span>)}</div> : null}
            <div className="cost-result-table">
              <div className="cost-result-row head"><span>SKU / 产品</span><span>核算数量</span><span>基础成本</span><span>分摊费用</span><span>单件运费</span><span>到仓单价</span></div>
              {preview.costBatches.map((item) => <article className="cost-result-row" key={item.uniqueKey}><span><strong>{item.sku || item.temporaryProductNo || "待编码"}</strong><small>{item.productName}</small></span><span>{formatNumber(item.costingQty)}</span><span>{moneyCny(item.baseCostTotalCny)}</span><span>{moneyCny(item.includedFeeTotal)}</span><span>{moneyCny(item.unitLogisticsCostCny)}</span><strong>{moneyCny(item.landedUnitCostCny)}</strong></article>)}
            </div>
          </>
        ) : <div className="stockup-empty">选择发货批次后点击“全单试算”；也可以先录一笔费用并预览该笔的分摊结果。</div>}
      </div>

      <div className="panel workflow-panel cost-history-panel">
        <div className="panel-heading"><div><p className="eyebrow">Cost Versions</p><h2>成本版本</h2></div><span className="status-pill muted">{versions.length} 个版本</span></div>
        <div className="cost-version-list">
          {versions.length ? versions.map((version) => {
            const items = selectedBatches.filter((item) => item.version === version);
            const locked = items.some((item) => /已锁定/.test(item.status));
            return <article key={version}><div><strong>V{version} · {items[0]?.costType || "成本"}</strong><span>{items.length} 条 SKU · {moneyCny(items.reduce((sum, item) => sum + item.actualCostTotalCny, 0))}</span></div><span className={`status-pill ${locked ? "good" : "warning"}`}>{locked ? "已锁定" : items[0]?.status || "待确认"}</span>{!locked ? <button className="ghost-button compact-button" disabled={busy || items.some((item) => item.exceptionCode)} type="button" onClick={() => void lockVersion(version)}><Lock size={14} />确认并锁定</button> : null}</article>;
          }) : <div className="stockup-empty">尚未生成成本版本。</div>}
        </div>
      </div>
    </section>
  );
}

function stockupCostLedgerDateKey(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function stockupCostLedgerCsv(rows: StockupWorkflowPayload["costLedger"]) {
  const header = ["成本批次", "发货批次", "SKU", "产品名称", "项目", "国家", "目的仓", "成本类型", "版本", "核算数量", "基础单价(CNY)", "基础成本(CNY)", "国内运费(CNY)", "头程运费(CNY)", "提货费(CNY)", "报关清关关税(CNY)", "保险费(CNY)", "仓储费(CNY)", "人工包装费(CNY)", "检测费(CNY)", "其他费用(CNY)", "计入费用(CNY)", "不计入费用(CNY)", "单件物流成本(CNY)", "到仓单价(CNY)", "含风险到仓单价(CNY)", "到仓成本合计(CNY)", "锁定人", "锁定时间", "是否当前版本"];
  const body = rows.map((item) => [
    item.costBatchNo || item.id || "",
    item.shipmentNo,
    item.sku || item.temporaryProductNo,
    item.productName,
    item.project || "",
    item.destinationCountry || "",
    item.destinationWarehouseName || "",
    item.costType,
    item.version,
    item.costingQty,
    item.baseUnitCostCny || 0,
    item.baseCostTotalCny,
    item.domesticFreight || 0,
    item.firstMileFreight || 0,
    item.pickupFee || 0,
    item.customsTaxes || 0,
    item.insuranceFee || 0,
    item.warehouseFee || 0,
    item.laborPackagingFee || 0,
    item.inspectionFee || 0,
    item.otherFee || 0,
    item.includedFeeTotal,
    item.excludedFeeTotal,
    item.unitLogisticsCostCny,
    item.landedUnitCostCny,
    item.landedUnitCostWithRiskCny || item.landedUnitCostCny,
    item.actualCostTotalCny,
    item.lockedBy || "",
    item.lockedAt || "",
    item.isCurrent !== false ? "是" : "否",
  ]);
  return `\uFEFF${[header, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function stockupCostLedgerFeeSummary(item: StockupWorkflowPayload["costLedger"][number]) {
  const feeParts: Array<[string, number]> = [
    ["国内", Number(item.domesticFreight || 0)],
    ["头程", Number(item.firstMileFreight || 0)],
    ["提货", Number(item.pickupFee || 0)],
    ["报关税费", Number(item.customsTaxes || 0)],
    ["保险", Number(item.insuranceFee || 0)],
    ["仓储", Number(item.warehouseFee || 0)],
    ["人工包装", Number(item.laborPackagingFee || 0)],
    ["检测", Number(item.inspectionFee || 0)],
    ["其他", Number(item.otherFee || 0)],
  ];
  return feeParts.filter(([, amount]) => Math.abs(amount) > 0.000001).map(([label, amount]) => `${label} ${moneyCny(amount)}`).join(" · ");
}

function StockupCostLedger({ payload }: { payload: StockupWorkflowPayload | null }) {
  const rows = payload?.costLedger ?? [];
  const [keyword, setKeyword] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [warehouse, setWarehouse] = React.useState("");
  const [costType, setCostType] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [includePrevious, setIncludePrevious] = React.useState(false);

  const countries = React.useMemo(() => [...new Set(rows.map((item) => item.destinationCountry).filter(Boolean))].sort(), [rows]);
  const warehouses = React.useMemo(() => [...new Set(rows.map((item) => item.destinationWarehouseName).filter(Boolean))].sort(), [rows]);
  const costTypes = React.useMemo(() => [...new Set(rows.map((item) => item.costType).filter(Boolean))].sort(), [rows]);
  const filteredRows = React.useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return rows.filter((item) => {
      if (!includePrevious && item.isCurrent === false) return false;
      if (country && item.destinationCountry !== country) return false;
      if (warehouse && item.destinationWarehouseName !== warehouse) return false;
      if (costType && item.costType !== costType) return false;
      const lockedDate = stockupCostLedgerDateKey(item.lockedAt || item.updatedAt);
      if (dateFrom && lockedDate < dateFrom) return false;
      if (dateTo && lockedDate > dateTo) return false;
      if (normalizedKeyword && ![
        item.costBatchNo,
        item.shipmentNo,
        item.sku,
        item.temporaryProductNo,
        item.productName,
        item.project,
        item.destinationCountry,
        item.destinationWarehouseName,
        item.lockedBy,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedKeyword))) return false;
      return true;
    });
  }, [rows, includePrevious, country, warehouse, costType, dateFrom, dateTo, keyword]);

  const totals = React.useMemo(() => ({
    shipments: new Set(filteredRows.map((item) => item.shipmentRecordId || item.shipmentNo).filter(Boolean)).size,
    skus: new Set(filteredRows.map((item) => item.sku || item.temporaryProductNo).filter(Boolean)).size,
    quantity: filteredRows.reduce((sum, item) => sum + Number(item.costingQty || 0), 0),
    fees: filteredRows.reduce((sum, item) => sum + Number(item.includedFeeTotal || 0), 0),
    landed: filteredRows.reduce((sum, item) => sum + Number(item.actualCostTotalCny || 0), 0),
  }), [filteredRows]);

  function clearFilters() {
    setKeyword("");
    setCountry("");
    setWarehouse("");
    setCostType("");
    setDateFrom("");
    setDateTo("");
  }

  function exportRows() {
    downloadTextFile(`tongzhou-landed-cost-ledger-${stockupCostLedgerDateKey(new Date().toISOString())}.csv`, stockupCostLedgerCsv(filteredRows), "text/csv;charset=utf-8");
  }

  return (
    <section className="cost-ledger-shell">
      <header className="cost-ledger-hero">
        <div>
          <p className="eyebrow">Landed Cost Ledger</p>
          <h2>到仓成本台账</h2>
          <p>成本锁定后从操作待办移入这里。默认只展示当前有效版本，数据实时读取简道云“发货 SKU 成本批次”。</p>
        </div>
        <div className="cost-ledger-actions">
          <div className="cost-ledger-version-toggle" role="group" aria-label="成本版本范围">
            <button className={!includePrevious ? "active" : ""} type="button" onClick={() => setIncludePrevious(false)}>当前有效</button>
            <button className={includePrevious ? "active" : ""} type="button" onClick={() => setIncludePrevious(true)}>含旧版本</button>
          </div>
          <button className="ghost-button" type="button" disabled={!filteredRows.length} onClick={exportRows}><Download size={15} />导出当前结果</button>
        </div>
      </header>

      <div className="cost-ledger-metrics">
        <article><span>已锁定批次</span><strong>{formatNumber(totals.shipments)}</strong><small>{formatNumber(filteredRows.length)} 条 SKU 成本记录</small></article>
        <article><span>核算数量</span><strong>{formatNumber(totals.quantity)}</strong><small>{formatNumber(totals.skus)} 个 SKU</small></article>
        <article><span>计入费用</span><strong>{moneyCny(totals.fees)}</strong><small>已分摊并计入到仓成本</small></article>
        <article className="landed"><span>到仓成本合计</span><strong>{moneyCny(totals.landed)}</strong><small>加权单件 {moneyCny(totals.quantity > 0 ? totals.landed / totals.quantity : 0)}</small></article>
      </div>

      <div className="cost-ledger-filter-panel">
        <label className="cost-ledger-search"><span>搜索批次 / SKU / 产品</span><div><Search size={16} /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="输入发货批次、SKU、产品或项目" /></div></label>
        <label><span>国家</span><select value={country} onChange={(event) => setCountry(event.target.value)}><option value="">全部国家</option>{countries.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>目的仓</span><select value={warehouse} onChange={(event) => setWarehouse(event.target.value)}><option value="">全部仓库</option>{warehouses.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>成本类型</span><select value={costType} onChange={(event) => setCostType(event.target.value)}><option value="">全部类型</option>{costTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>锁定开始</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label><span>锁定结束</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
        <button className="ghost-button compact-button" type="button" onClick={clearFilters}>清空筛选</button>
      </div>

      <div className="cost-ledger-result-bar">
        <span><Lock size={14} />当前结果 {formatNumber(filteredRows.length)} 条；已锁定记录只读，调整请生成新成本版本。</span>
        <small>{payload?.syncedAt ? `数据读取于 ${formatDateTime(payload.syncedAt)}` : "等待读取简道云"}</small>
      </div>

      <div className="cost-ledger-table-wrap">
        <div className="cost-ledger-table">
          <div className="cost-ledger-row head"><span>SKU / 成本批次</span><span>发货批次 / 锁定</span><span>国家 / 目的仓</span><span>核算数量</span><span>基础成本</span><span>计入费用</span><span>到仓单价</span><span>版本状态</span></div>
          {filteredRows.map((item) => (
            <article className={`cost-ledger-row ${item.isCurrent === false ? "historical" : ""}`} key={item.id || item.uniqueKey}>
              <span className="cost-ledger-product"><strong>{item.sku || item.temporaryProductNo || "待编码"}</strong><small>{item.productName || "未填写产品名称"}</small><em>{item.costBatchNo || item.id || "无批次号"}</em></span>
              <span><strong>{item.shipmentNo || "未关联发货批次"}</strong><small>{item.lockedAt ? formatDateTime(item.lockedAt) : "锁定时间未记录"} · V{item.version || 1}</small></span>
              <span><strong>{item.destinationWarehouseName || "未指定目的仓"}</strong><small>{[item.destinationCountry, item.project].filter(Boolean).join(" · ") || "国家/项目未记录"}</small></span>
              <span className="cost-ledger-number"><strong>{formatNumber(item.costingQty)}</strong><small>发出 {formatNumber(item.shippedQty || 0)}</small></span>
              <span className="cost-ledger-number"><strong>{moneyCny(item.baseCostTotalCny)}</strong><small>单件 {moneyCny(item.baseUnitCostCny || 0)}</small></span>
              <span className="cost-ledger-number"><strong>{moneyCny(item.includedFeeTotal)}</strong><small title={stockupCostLedgerFeeSummary(item)}>单件 {moneyCny(item.unitLogisticsCostCny)} · {stockupCostLedgerFeeSummary(item) || "费用已汇总"}</small></span>
              <span className="cost-ledger-number landed-value"><strong>{moneyCny(item.landedUnitCostCny)}</strong><small>合计 {moneyCny(item.actualCostTotalCny)}</small></span>
              <span className="cost-ledger-status"><b className={`status-pill ${item.isCurrent === false ? "muted" : "good"}`}>{item.isCurrent === false ? "历史版本" : "当前有效"}</b><small>{item.costType || "成本"} · {item.lockedBy || "锁定人未记录"}</small></span>
            </article>
          ))}
          {!filteredRows.length ? <div className="cost-ledger-empty"><DatabaseZap size={28} /><strong>{rows.length ? "没有符合筛选条件的成本记录" : "暂时没有已锁定成本"}</strong><span>{rows.length ? "清空筛选后可查看全部当前有效版本。" : "完成费用分摊并锁定成本后，记录会自动出现在这里。"}</span></div> : null}
        </div>
      </div>
    </section>
  );
}

function ProductCodingWorkbench({ payload, onRefresh }: { payload: StockupWorkflowPayload | null; onRefresh: () => Promise<StockupWorkflowPayload> }) {
  const queue = payload?.productCodingQueue ?? [];
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  async function submit(item: StockupWorkflowPayload["productCodingQueue"][number]) {
    setBusy(true); setMessage("");
    try { const result = await completeWorkflowProductCoding({ productRecordId: item.id, sku: drafts[item.id] || "" }); await onRefresh(); setMessage(`正式 SKU ${result.sku} 已回写产品档案和来源需求。`); }
    catch (error) { setMessage(error instanceof Error ? error.message : "编码保存失败"); } finally { setBusy(false); }
  }
  return (
    <section className="panel workflow-panel">
      <div className="panel-heading"><div><p className="eyebrow">Product Coding</p><h2>外采新品编码队列</h2></div><span className={`status-pill ${queue.length ? "warning" : "good"}`}>{queue.length ? `${queue.length} 个待处理` : "无待办"}</span></div>
      {message ? <div className="notice compact-notice">{message}</div> : null}
      <div className="coding-queue-grid">
        {queue.length ? queue.map((item) => <article key={item.id}><div className="coding-sequence">{item.temporaryProductNo || "临时号待生成"}</div><strong>{item.productName || "未填写产品名称"}</strong><span>{item.sourceDemandBatchNo ? `来源需求 ${item.sourceDemandBatchNo}` : "来自运营新品需求"}</span><dl><div><dt>编码状态</dt><dd>{item.skuCodingStatus || "待编码"}</dd></div><div><dt>正式 SKU</dt><dd>{item.officialSku || "尚未分配"}</dd></div><div><dt>申请时间</dt><dd>{item.codingAppliedAt ? formatDate(item.codingAppliedAt) : "未记录"}</dd></div></dl><div className="coding-action"><input value={drafts[item.id] || ""} onChange={(event) => setDrafts({ ...drafts, [item.id]: event.target.value.toUpperCase() })} placeholder="输入正式 SKU" /><button className="sync-button compact-button" type="button" disabled={busy || !drafts[item.id]} onClick={() => void submit(item)}>完成编码</button></div><small>{item.id.startsWith("demand:") ? "提交后会自动建立正式产品档案，并把 SKU 回写到来源需求。" : "提交后同步回写产品档案与来源需求，历史临时号继续保留追溯。"}</small></article>) : <div className="stockup-empty">当前没有等待人工编码的新品。</div>}
      </div>
    </section>
  );
}

const defaultWecomScene: WecomSceneConfig = {
  enabled: false,
  robotIds: [],
  excludedWarehouseIds: [],
  linkUrl: "",
  extraText: "",
  triggerMode: "change",
  scheduleTime: "09:00",
  progressNodes: [],
};

const stockupProgressNodeOptions = [
  ["accepted", "需求已受理"],
  ["route_confirmed", "履约方案已确认"],
  ["execution_progress", "采购/生产进度变化"],
  ["warehouse_received", "国内仓验收入库"],
  ["shipment_created", "发运计划已创建"],
  ["shipment_handover", "已交接货代"],
  ["shipment_dispatched", "货物已发运"],
  ["overseas_received", "海外仓已收货"],
  ["cost_locked", "成本已锁定"],
  ["exception", "异常/退回"],
] as const;

const wecomNotificationTemplates = [
  {
    id: "daily-operating-summary",
    title: "今日经营摘要",
    description: "适合每天早会前推送给运营、采购和管理层，先看同步状态、动销风险和备货待办。",
    name: "今日经营摘要",
    time: "09:00",
    mode: "daily" as const,
    text: "### 今日经营摘要\n请查看经营总览里的同步健康度、需要处理队列、动销风险和备货建议，优先处理影响今日运营判断的异常。",
    linkText: "查看经营总览",
    linkUrl: "#dashboard",
  },
  {
    id: "daily-stockup",
    title: "每日备货提醒",
    description: "适合每天早会前提醒采购和运营查看缺货、慢销和已采纳建议。",
    name: "每日备货提醒",
    time: "09:30",
    mode: "daily" as const,
    text: "### 今日备货提醒\n请查看备货中心的缺货、低可售天数和已采纳待创建计划 SKU，优先处理净建议数量大、可售天数低的商品。",
    linkText: "查看备货中心",
    linkUrl: "#stockup",
    scene: "stockupRecommendation" as keyof WecomNotificationPayload["scenes"],
  },
  {
    id: "inventory-snapshot",
    title: "库存快照日报",
    description: "适合每天生成库存快照后推给仓储、运营和负责人复核。",
    name: "库存快照日报",
    time: "18:00",
    mode: "daily" as const,
    text: "### 库存快照已生成\n请关注仓库有库存但产品未建档、产品缺仓库数据、库存沉淀和动销异常的 SKU。",
    linkText: "查看库存快照",
    linkUrl: "#inventory-snapshots",
    scene: "inventorySnapshot" as keyof WecomNotificationPayload["scenes"],
  },
  {
    id: "sync-check",
    title: "同步异常检查",
    description: "适合数据同步失败、动销为空或仓库授权调整后人工提醒排查。",
    name: "同步异常检查",
    time: "10:00",
    mode: "daily" as const,
    text: "### 数据同步检查\n请确认产品、仓库库存、订单同步时间是否正常；如某个仓库动销为空，请先查看动销监控里的仓库诊断。",
    linkText: "查看动销监控",
    linkUrl: "#movement",
  },
  {
    id: "qualification-expiry",
    title: "资质过期提醒",
    description: "适合提醒运营补证、续期或下架存在合规风险的商品。",
    name: "资质过期提醒",
    time: "09:00",
    mode: "daily" as const,
    text: "### 资质过期提醒\n请检查已过期和 30 天内到期的资质，优先处理仍在售、分销公开或即将发货的商品。",
    linkText: "查看资质库",
    linkUrl: "#qualifications",
    scene: "qualificationExpiry" as keyof WecomNotificationPayload["scenes"],
  },
] satisfies Array<{
  id: string;
  title: string;
  description: string;
  name: string;
  time: string;
  mode: "daily";
  text: string;
  linkText: string;
  linkUrl: string;
  scene?: keyof WecomNotificationPayload["scenes"];
}>;

function RobotCheckboxes({
  robots,
  selected,
  onChange,
}: {
  robots: WecomRobot[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!robots.length) return <div className="notice warning compact-notice">请先新增至少一个企业微信机器人。</div>;
  const selectedSet = new Set(selected);
  return (
    <div className="wecom-robot-picker">
      {robots.map((robot) => (
        <label className="wecom-check" key={robot.id}>
          <input
            type="checkbox"
            checked={selectedSet.has(robot.id)}
            onChange={(event) => {
              if (event.target.checked) onChange([...selectedSet, robot.id]);
              else onChange(selected.filter((id) => id !== robot.id));
            }}
          />
          <span>{robot.name}</span>
        </label>
      ))}
    </div>
  );
}

function WecomNotificationCenter({ payload, warehousePayload, onRefresh }: { payload: WecomNotificationPayload | null; warehousePayload: WarehousePayload | null; onRefresh: () => Promise<void> }) {
  const confirm = useConfirm();
  const [localPayload, setLocalPayload] = React.useState<WecomNotificationPayload | null>(null);
  const data = localPayload || payload;
  const robots = data?.robots || [];
  const schedules = data?.schedules || [];
  const [projectTeams, setProjectTeams] = React.useState<WecomProjectTeam[]>([]);
  const scenes = data?.scenes || {
    stockupRequestSubmitted: defaultWecomScene,
    stockupRequestProgress: defaultWecomScene,
    stockupRecommendation: defaultWecomScene,
    inventorySnapshot: defaultWecomScene,
    qualificationExpiry: defaultWecomScene,
    afterSalesNew: { ...defaultWecomScene, warehouseRobotIds: {} },
    afterSalesProgress: defaultWecomScene,
    ozonFulfillmentFailure: defaultWecomScene,
  };
  const [robotForm, setRobotForm] = React.useState({ id: "", name: "", webhookUrl: "", enabled: true });
  const [scheduleForm, setScheduleForm] = React.useState({
    id: "",
    name: "",
    robotIds: [] as string[],
    enabled: true,
    mode: "daily" as "daily" | "interval",
    time: "09:00",
    intervalMinutes: 60,
    text: "",
    linkUrl: "",
    linkText: "查看详情",
  });
  const [sceneForm, setSceneForm] = React.useState(scenes);
  const [testForm, setTestForm] = React.useState({ robotIds: [] as string[], text: "这是一条来自同舟供应链数智化系统的测试消息。", linkUrl: "", linkText: "查看详情" });
  const [summaryForm, setSummaryForm] = React.useState({ robotIds: [] as string[], extraText: "", linkUrl: "#dashboard", linkText: "查看经营总览" });
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [activeSection, setActiveSection] = React.useState<"overview" | "robots" | "schedules" | "scenes" | "routing" | "test">("overview");
  const afterSalesWarehouseRouteCount = Object.values(sceneForm.afterSalesNew?.warehouseRobotIds || {}).reduce((sum, ids) => sum + ids.length, 0);
  const afterSalesNewHasRecipients = Boolean((sceneForm.afterSalesNew?.robotIds || []).length || afterSalesWarehouseRouteCount);
  const afterSalesProgressHasRecipients = Boolean((sceneForm.afterSalesProgress?.robotIds || []).length);
  const collaborationNotificationNeedsEnable = (afterSalesNewHasRecipients && !sceneForm.afterSalesNew?.enabled)
    || (afterSalesProgressHasRecipients && !sceneForm.afterSalesProgress?.enabled);
  const hasEnabledSceneWithoutRecipients = (Object.entries(sceneForm) as Array<[keyof WecomNotificationPayload["scenes"], WecomSceneConfig]>).some(([key, scene]) => {
    if (!scene?.enabled) return false;
    if (key !== "afterSalesNew") return !(scene.robotIds || []).length;
    return !afterSalesNewHasRecipients;
  });
  const hasEnabledStockupProgressWithoutNodes = Boolean(sceneForm.stockupRequestProgress?.enabled
    && !(sceneForm.stockupRequestProgress.progressNodes || []).length);

  function templateRobotIds(currentIds: string[]) {
    return currentIds;
  }

  function applyScheduleTemplate(template: (typeof wecomNotificationTemplates)[number]) {
    setScheduleForm((current) => ({
      ...current,
      name: current.name || template.name,
      enabled: true,
      mode: template.mode,
      time: template.time,
      intervalMinutes: 60,
      text: template.text,
      linkUrl: current.linkUrl || template.linkUrl,
      linkText: template.linkText,
      robotIds: templateRobotIds(current.robotIds),
    }));
    setActiveSection("schedules");
    setMessage(`已填入「${template.title}」定时推送模板，请明确选择接收群后保存。`);
  }

  function applyTestTemplate(template: (typeof wecomNotificationTemplates)[number]) {
    setTestForm((current) => ({
      ...current,
      text: template.text,
      linkUrl: current.linkUrl || template.linkUrl,
      linkText: template.linkText,
      robotIds: templateRobotIds(current.robotIds),
    }));
    setActiveSection("test");
    setMessage(`已填入「${template.title}」测试消息模板，请明确选择接收群后发送。`);
  }

  function applySceneTemplate(template: (typeof wecomNotificationTemplates)[number]) {
    if (!template.scene) return;
    updateScene(template.scene, {
      enabled: true,
      linkUrl: sceneForm[template.scene]?.linkUrl || template.linkUrl,
      extraText: template.text,
      robotIds: templateRobotIds(sceneForm[template.scene]?.robotIds || []),
    });
    setActiveSection("scenes");
    setMessage(`已应用「${template.title}」场景推送模板，请明确选择接收群并保存。`);
  }

  React.useEffect(() => {
    if (data?.scenes) setSceneForm(data.scenes);
    if (data?.projectTeams) setProjectTeams(data.projectTeams);
  }, [data?.updatedAt]);

  async function refresh(result?: WecomNotificationPayload) {
    if (result) setLocalPayload(result);
    else await onRefresh();
  }

  async function saveRobot(event: React.FormEvent) {
    event.preventDefault();
    setBusy("robot");
    setMessage("");
    try {
      const result = await upsertWecomRobot(robotForm);
      await refresh(result);
      setRobotForm({ id: "", name: "", webhookUrl: "", enabled: true });
      setMessage("机器人已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "机器人保存失败。");
    } finally {
      setBusy("");
    }
  }

  async function removeRobot(robot: WecomRobot) {
    const confirmed = await confirm({
      title: `删除机器人「${robot.name}」`,
      body: "删除后，依赖这个机器人的定时推送和场景通知将无法继续发送到对应群聊。",
      confirmText: "删除机器人",
      tone: "danger",
      details: ["不会删除已经发送到企业微信群里的历史消息。", "建议先确认没有定时推送仍在使用这个机器人。"],
    });
    if (!confirmed) return;
    setBusy(robot.id);
    setMessage("");
    try {
      const result = await deleteWecomRobot(robot.id);
      await refresh(result);
      setMessage("机器人已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "机器人删除失败。");
    } finally {
      setBusy("");
    }
  }

  function editRobot(robot: WecomRobot) {
    setRobotForm({ id: robot.id, name: robot.name, webhookUrl: "", enabled: robot.enabled });
  }

  async function saveSchedule(event: React.FormEvent) {
    event.preventDefault();
    if (!scheduleForm.robotIds.length) {
      setMessage("定时推送未选择接收群，已拒绝保存。请至少选择一个企业微信机器人。");
      return;
    }
    setBusy("schedule");
    setMessage("");
    try {
      const result = await upsertWecomSchedule(scheduleForm);
      await refresh(result);
      setScheduleForm({ id: "", name: "", robotIds: [], enabled: true, mode: "daily", time: "09:00", intervalMinutes: 60, text: "", linkUrl: "", linkText: "查看详情" });
      setMessage("定时推送已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "定时推送保存失败。");
    } finally {
      setBusy("");
    }
  }

  async function removeSchedule(schedule: WecomSchedule) {
    const confirmed = await confirm({
      title: `删除定时推送「${schedule.name}」`,
      body: "删除后，这条定时消息不会再自动发送。",
      confirmText: "删除推送",
      tone: "danger",
      details: [`推送模式：${schedule.mode === "daily" ? `每天 ${schedule.time}` : `每 ${schedule.intervalMinutes} 分钟`}`],
    });
    if (!confirmed) return;
    setBusy(schedule.id);
    setMessage("");
    try {
      const result = await deleteWecomSchedule(schedule.id);
      await refresh(result);
      setMessage("定时推送已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "定时推送删除失败。");
    } finally {
      setBusy("");
    }
  }

  function editSchedule(schedule: WecomSchedule) {
    setScheduleForm({
      id: schedule.id,
      name: schedule.name,
      robotIds: schedule.robotIds || [],
      enabled: schedule.enabled,
      mode: schedule.mode,
      time: schedule.time || "09:00",
      intervalMinutes: schedule.intervalMinutes || 60,
      text: schedule.text,
      linkUrl: schedule.linkUrl || "",
      linkText: schedule.linkText || "查看详情",
    });
  }

  async function saveScenes() {
    if (hasEnabledSceneWithoutRecipients) {
      setMessage("存在已启用但未选择接收群的场景，已拒绝保存。请先选择明确的企业微信机器人。");
      return;
    }
    if (hasEnabledStockupProgressWithoutNodes) {
      setMessage("备货需求进度通知已启用，但没有选择关键节点。默认不推送，请至少勾选一个节点后再保存。");
      return;
    }
    setBusy("scenes");
    setMessage("");
    try {
      const result = await updateWecomScenes(sceneForm);
      await refresh(result);
      setMessage("场景推送配置已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "场景推送保存失败。");
    } finally {
      setBusy("");
    }
  }

  async function sendTest() {
    if (!testForm.robotIds.length) {
      setMessage("测试推送未选择接收群，已拒绝发送。");
      return;
    }
    setBusy("test");
    setMessage("");
    try {
      const result = await testWecomNotification(testForm);
      await refresh(result);
      const failed = result.results?.filter((item) => !item.ok) || [];
      setMessage(failed.length ? `测试发送完成，${failed.length} 个机器人失败。` : "测试消息已发送。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "测试发送失败。");
    } finally {
      setBusy("");
    }
  }

  async function sendStockupWarningTest() {
    const scene = sceneForm.stockupRecommendation || defaultWecomScene;
    if (!scene.robotIds?.length) {
      setMessage("请先在备货预警长图场景中选择至少一个推送机器人。");
      return;
    }
    setBusy("stockup-test");
    setMessage("");
    try {
      const result = await testWecomStockupWarning({
        robotIds: scene.robotIds,
        linkUrl: scene.linkUrl,
        extraText: scene.extraText,
      });
      await refresh(result);
      const deliveries = result.deliveries || [];
      const failed = deliveries.filter((item) => !item.ok);
      if (!failed.length) {
        setMessage(`备货预警长图已测试发送到 ${deliveries.length} 个群，测试不会影响正式推送。`);
      } else {
        const failureDetails = failed.map((item) => `${item.robotName}：${item.message || "发送失败"}`).join("；");
        setMessage(`备货预警长图测试发送有 ${failed.length} 个群失败：${failureDetails}`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "备货预警长图测试发送失败。");
    } finally {
      setBusy("");
    }
  }

  async function sendOperatingSummary() {
    if (!summaryForm.robotIds.length) {
      setMessage("经营摘要未选择接收群，已拒绝发送。");
      return;
    }
    setBusy("operating-summary");
    setMessage("");
    try {
      const result = await sendWecomOperatingSummary(summaryForm);
      await refresh(result);
      const failed = result.results?.filter((item) => !item.ok) || [];
      setMessage(failed.length ? `今日经营摘要已发送，${failed.length} 个机器人失败。` : "今日经营摘要已发送。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "今日经营摘要发送失败。");
    } finally {
      setBusy("");
    }
  }

  function updateScene(key: keyof WecomNotificationPayload["scenes"], patch: Partial<WecomSceneConfig>) {
    setSceneForm((current) => ({
      ...current,
      [key]: { ...(current[key] || defaultWecomScene), ...patch },
    }));
  }

  function addProjectTeam() {
    setProjectTeams((current) => [...current, {
      id: `team-${Date.now().toString(36)}`,
      name: "",
      enabled: true,
      robotIds: [],
      mentionUserIds: [],
    }]);
  }

  function updateProjectTeam(id: string, patch: Partial<WecomProjectTeam>) {
    setProjectTeams((current) => current.map((team) => team.id === id ? { ...team, ...patch } : team));
  }

  async function saveProjectTeams() {
    setBusy("project-teams");
    setMessage("");
    try {
      const result = await updateWecomProjectTeams(projectTeams);
      await refresh(result);
      setMessage("项目团队通知路由已保存。新提报将按用户默认团队或本次选择冻结通知群。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目团队通知路由保存失败。");
    } finally {
      setBusy("");
    }
  }

  async function testProjectTeam(team: WecomProjectTeam) {
    setBusy(`project-team-${team.id}`);
    setMessage("");
    try {
      const result = await testWecomProjectTeam(team.id);
      await refresh(result);
      const failed = result.results?.filter((item) => !item.ok) || [];
      setMessage(failed.length ? `「${team.name}」测试完成，${failed.length} 个机器人失败。` : `「${team.name}」测试消息已发送。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目群测试发送失败。请先保存项目团队配置。");
    } finally {
      setBusy("");
    }
  }

  function updateAfterSalesNewScene(patch: Partial<WecomNotificationPayload["scenes"]["afterSalesNew"]>) {
    setSceneForm((current) => ({
      ...current,
      afterSalesNew: {
        ...defaultWecomScene,
        ...(current.afterSalesNew || {}),
        ...patch,
        warehouseRobotIds: patch.warehouseRobotIds || current.afterSalesNew?.warehouseRobotIds || {},
      },
    }));
  }

  function updateAfterSalesWarehouseRobots(warehouseId: string, robotIds: string[]) {
    const currentMap = sceneForm.afterSalesNew?.warehouseRobotIds || {};
    updateAfterSalesNewScene({
      warehouseRobotIds: { ...currentMap, [warehouseId]: robotIds },
      ...(robotIds.length ? { enabled: true } : {}),
    });
  }

  function enableCollaborationNotifications() {
    setSceneForm((current) => ({
      ...current,
      afterSalesNew: { ...current.afterSalesNew, enabled: afterSalesNewHasRecipients || current.afterSalesNew.enabled },
      afterSalesProgress: { ...current.afterSalesProgress, enabled: afterSalesProgressHasRecipients || current.afterSalesProgress.enabled },
    }));
    setMessage("已启用已配置接收群的海外仓协同通知，请点击“保存场景配置”生效。");
  }

  return (
    <main className="movement-page">
      <section className="library-hero movement-hero">
        <div>
          <p className="eyebrow">WeCom Robot Center</p>
          <h2>企业微信机器人通知</h2>
          <p>集中管理多个群机器人，支持定时推送、自定义链接，也支持备货、库存、资质与海外仓协同的场景化提醒。</p>
          <div className="source-row">
            <span className={`status-pill ${robots.length ? "good" : "warning"}`}>{robots.length ? "机器人已配置" : "等待配置机器人"}</span>
            <span>{data?.updatedAt ? formatDateTime(data.updatedAt) : "暂无配置"}</span>
          </div>
        </div>
        <button className="sync-button" type="button" onClick={onRefresh}>
          <RefreshCw size={16} />
          刷新配置
        </button>
      </section>

      <section className="metric-strip movement-metrics">
        <Metric title="机器人" value={formatNumber(robots.length)} note="可配置多个群机器人" icon={BellRing} tone="blue" />
        <Metric title="定时推送" value={formatNumber(schedules.length)} note="按每天时间或间隔发送" icon={CalendarDays} tone="green" />
        <Metric title="场景推送" value={formatNumber(Object.values(scenes).filter((scene) => scene.enabled).length)} note="备货、库存、资质、售后" icon={PackageCheck} tone="orange" />
        <Metric title="最近更新" value={data?.updatedAt ? formatDate(data.updatedAt) : "-"} note="本地通知配置" icon={Settings} tone="red" />
      </section>

      <nav className="wecom-section-nav" aria-label="企业微信通知配置">
        {([
          ["overview", "总览", "配置入口", LayoutDashboard],
          ["robots", "接收群", `${robots.filter((robot) => robot.enabled).length} 个启用`, BellRing],
          ["schedules", "定时任务", `${schedules.filter((schedule) => schedule.enabled).length} 个启用`, CalendarDays],
          ["scenes", "场景通知", `${Object.values(scenes).filter((scene) => scene.enabled).length} 个启用`, PackageCheck],
          ["routing", "项目路由", `${projectTeams.filter((team) => team.enabled).length} 个团队`, GitBranch],
          ["test", "发送测试", "必须选择接收群", ShieldCheck],
        ] as const).map(([key, label, detail, Icon]) => (
          <button key={key} type="button" className={activeSection === key ? "active" : ""} onClick={() => setActiveSection(key)}>
            <Icon size={17} />
            <span><strong>{label}</strong><small>{detail}</small></span>
          </button>
        ))}
      </nav>

      <div className="notice warning wecom-recipient-guardrail">
        <ShieldCheck size={18} />
        <span><strong>接收范围必须明确选择。</strong> 未选择任何机器人时，测试发送、定时任务和场景通知都会被系统拒绝，不再默认推送到全部企业微信群。</span>
      </div>

      {message ? <div className={`notice ${message.includes("失败") ? "warning" : ""}`}>{message}</div> : null}

      {activeSection === "overview" ? <section className="panel wecom-panel wecom-template-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Message Templates</p>
            <h2>常用通知模板</h2>
          </div>
          <span className="status-pill muted">{formatNumber(wecomNotificationTemplates.length)} 个模板</span>
        </div>
        <div className="wecom-template-grid">
          {wecomNotificationTemplates.map((template) => (
            <article className="wecom-template-card" key={template.id}>
              <div>
                <strong>{template.title}</strong>
                <span>{template.description}</span>
              </div>
              <small>{template.time} · {template.linkText}</small>
              <div className="wecom-template-actions">
                <button className="ghost-button compact-button" type="button" onClick={() => applyScheduleTemplate(template)}>填入定时</button>
                <button className="ghost-button compact-button" type="button" onClick={() => applyTestTemplate(template)}>填入测试</button>
                {template.scene ? <button className="ghost-button compact-button" type="button" onClick={() => applySceneTemplate(template)}>应用场景</button> : null}
              </div>
            </article>
          ))}
        </div>
      </section> : null}

      {activeSection === "robots" ? <section className="wecom-grid">
        <form className="panel wecom-panel" onSubmit={saveRobot}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Robot</p>
              <h2>{robotForm.id ? "编辑机器人" : "新增机器人"}</h2>
            </div>
          </div>
          <label>
            <span>机器人名称</span>
            <input value={robotForm.name} onChange={(event) => setRobotForm((current) => ({ ...current, name: event.target.value }))} placeholder="例如：备货通知群" />
          </label>
          <label>
            <span>Webhook 地址</span>
            <input value={robotForm.webhookUrl} onChange={(event) => setRobotForm((current) => ({ ...current, webhookUrl: event.target.value }))} placeholder={robotForm.id ? "留空则保留原 webhook" : "粘贴企业微信机器人 webhook"} />
          </label>
          <label className="wecom-inline-check">
            <input type="checkbox" checked={robotForm.enabled} onChange={(event) => setRobotForm((current) => ({ ...current, enabled: event.target.checked }))} />
            <span>启用这个机器人</span>
          </label>
          <div className="wecom-actions">
            <button className="sync-button" type="submit" disabled={busy === "robot"}>{busy === "robot" ? "保存中" : "保存机器人"}</button>
            {robotForm.id ? <button className="ghost-button" type="button" onClick={() => setRobotForm({ id: "", name: "", webhookUrl: "", enabled: true })}>取消编辑</button> : null}
          </div>
        </form>

        <section className="panel wecom-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Robots</p>
              <h2>机器人列表</h2>
            </div>
          </div>
          <div className="wecom-list">
            {robots.length ? robots.map((robot) => (
              <article className="wecom-list-item" key={robot.id}>
                <div>
                  <strong>{robot.name}</strong>
                  <span>{robot.webhookMasked || "Webhook 已保存"}</span>
                  {robot.lastError ? <small className="wecom-error">{robot.lastError}</small> : <small>最近发送：{robot.lastSentAt ? formatDateTime(robot.lastSentAt) : "暂无"}</small>}
                </div>
                <span className={`status-pill ${robot.enabled ? "good" : "muted"}`}>{robot.enabled ? "启用" : "停用"}</span>
                <OverflowMenu label={`${robot.name} 更多操作`}>
                  <button type="button" onClick={() => editRobot(robot)}>编辑机器人</button>
                  <button className="danger-button" type="button" disabled={busy === robot.id} onClick={() => removeRobot(robot)}>删除机器人</button>
                </OverflowMenu>
              </article>
            )) : <div className="stockup-empty">暂无机器人。先创建一个企业微信群机器人 webhook。</div>}
          </div>
        </section>
      </section> : null}

      {activeSection === "routing" ? <section className="panel wecom-panel wecom-project-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Project Routing</p>
            <h2>项目群通知路由</h2>
            <p>仓库处理进度按提报人所属项目发送；团队负责人和提报人可在群内被自动提醒。</p>
          </div>
          <div className="wecom-actions">
            <button className="ghost-button" type="button" onClick={addProjectTeam}><Plus size={15} />新增项目团队</button>
            <button className="sync-button" type="button" disabled={busy === "project-teams"} onClick={saveProjectTeams}>{busy === "project-teams" ? "保存中" : "保存项目路由"}</button>
          </div>
        </div>
        <div className="wecom-project-list">
          {projectTeams.length ? projectTeams.map((team) => (
            <article className="wecom-project-card" key={team.id}>
              <div className="wecom-project-card-heading">
                <label>
                  <span>项目团队名称</span>
                  <input value={team.name} onChange={(event) => updateProjectTeam(team.id, { name: event.target.value })} placeholder="例如：Naturekis 项目组" />
                </label>
                <label className="wecom-inline-check">
                  <input type="checkbox" checked={team.enabled} onChange={(event) => updateProjectTeam(team.id, { enabled: event.target.checked })} />
                  <span>{team.enabled ? "已启用" : "已停用"}</span>
                </label>
                <span className="status-pill muted">{team.id}</span>
              </div>
              <div>
                <span className="field-label">项目群机器人</span>
                <RobotCheckboxes robots={robots} selected={team.robotIds} onChange={(robotIds) => updateProjectTeam(team.id, { robotIds })} />
              </div>
              <label>
                <span>固定提醒负责人 UserID</span>
                <textarea
                  value={team.mentionUserIds.join("\n")}
                  onChange={(event) => updateProjectTeam(team.id, { mentionUserIds: Array.from(new Set(event.target.value.split(/[,，\s]+/).map((item) => item.trim()).filter(Boolean))) })}
                  placeholder="每行一个企业微信 UserID；每次进度更新都会 @这些负责人"
                />
              </label>
              <div className="wecom-actions">
                <button className="ghost-button compact-button" type="button" disabled={busy === `project-team-${team.id}`} onClick={() => void testProjectTeam(team)}>{busy === `project-team-${team.id}` ? "测试中" : "发送测试"}</button>
                <button className="ghost-button compact-button danger-button" type="button" onClick={() => setProjectTeams((current) => current.filter((item) => item.id !== team.id))}>移除</button>
              </div>
            </article>
          )) : <div className="stockup-empty">尚未配置项目团队。未配置时，仓库处理进度继续发送到场景中的全局运营群。</div>}
        </div>
        <div className="permission-guardrail">
          <ShieldCheck size={18} />
          <span>工单创建时会冻结项目团队，人员后续转组不会改变旧工单去向；机器人更换可直接在团队内调整。项目群失效或发送失败时自动回退到全局运营群。</span>
        </div>
      </section> : null}

      {activeSection === "schedules" ? <section className="panel wecom-panel wecom-schedule-workspace">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Scheduled Push</p>
            <h2>{scheduleForm.id ? "编辑定时推送" : "新增定时推送"}</h2>
          </div>
        </div>
        <form className="wecom-form-grid" onSubmit={saveSchedule}>
          <label>
            <span>推送名称</span>
            <input value={scheduleForm.name} onChange={(event) => setScheduleForm((current) => ({ ...current, name: event.target.value }))} placeholder="例如：每日备货提醒" />
          </label>
          <label>
            <span>模式</span>
            <select value={scheduleForm.mode} onChange={(event) => setScheduleForm((current) => ({ ...current, mode: event.target.value as "daily" | "interval" }))}>
              <option value="daily">每天固定时间</option>
              <option value="interval">按间隔循环</option>
            </select>
          </label>
          {scheduleForm.mode === "daily" ? (
            <label>
              <span>推送时间（北京时间）</span>
              <input type="time" value={scheduleForm.time} onChange={(event) => setScheduleForm((current) => ({ ...current, time: event.target.value }))} />
              <small>每天 {scheduleForm.time || "--:--"} 自动执行；修改已有任务后会按新时间生效。</small>
            </label>
          ) : (
            <label>
              <span>间隔分钟</span>
              <input type="number" min={5} max={1440} value={scheduleForm.intervalMinutes} onChange={(event) => setScheduleForm((current) => ({ ...current, intervalMinutes: Number(event.target.value) }))} />
            </label>
          )}
          <label>
            <span>链接文字</span>
            <input value={scheduleForm.linkText} onChange={(event) => setScheduleForm((current) => ({ ...current, linkText: event.target.value }))} />
          </label>
          <label className="wecom-span-2">
            <span>推送链接</span>
            <input value={scheduleForm.linkUrl} onChange={(event) => setScheduleForm((current) => ({ ...current, linkUrl: event.target.value }))} placeholder="可选，例如备货中心链接" />
          </label>
          <label className="wecom-span-2">
            <span>自定义文字</span>
            <textarea value={scheduleForm.text} onChange={(event) => setScheduleForm((current) => ({ ...current, text: event.target.value }))} placeholder="要定时推送到群里的内容" />
          </label>
          <div className="wecom-span-2">
            <span className="field-label">推送机器人</span>
            <RobotCheckboxes robots={robots} selected={scheduleForm.robotIds} onChange={(robotIds) => setScheduleForm((current) => ({ ...current, robotIds }))} />
            {!scheduleForm.robotIds.length ? <small className="wecom-recipient-error">尚未选择接收群，系统不会保存或发送这条任务。</small> : <small className="wecom-recipient-ok">将发送到 {scheduleForm.robotIds.length} 个明确选择的接收群。</small>}
          </div>
          <label className="wecom-inline-check">
            <input type="checkbox" checked={scheduleForm.enabled} onChange={(event) => setScheduleForm((current) => ({ ...current, enabled: event.target.checked }))} />
            <span>启用定时推送</span>
          </label>
          <div className="wecom-actions">
            <button className="sync-button" type="submit" disabled={busy === "schedule" || !scheduleForm.robotIds.length}>{busy === "schedule" ? "保存中" : "保存定时推送"}</button>
            {scheduleForm.id ? <button className="ghost-button" type="button" onClick={() => setScheduleForm({ id: "", name: "", robotIds: [], enabled: true, mode: "daily", time: "09:00", intervalMinutes: 60, text: "", linkUrl: "", linkText: "查看详情" })}>取消编辑</button> : null}
          </div>
        </form>

        <div className="wecom-list wecom-schedule-list">
          {schedules.length ? schedules.map((schedule) => (
            <article className="wecom-list-item" key={schedule.id}>
              <div>
                <strong>{schedule.name}</strong>
                <span>{schedule.mode === "daily" ? `每天 ${schedule.time}` : `每 ${schedule.intervalMinutes} 分钟`} · {schedule.robotIds.length} 个机器人</span>
                <small>{schedule.lastError ? `错误：${schedule.lastError}` : `最近发送：${schedule.lastSentAt ? formatDateTime(schedule.lastSentAt) : "暂无"}`}</small>
              </div>
              <span className={`status-pill ${schedule.enabled ? "good" : "muted"}`}>{schedule.enabled ? "启用" : "停用"}</span>
              <button className="ghost-button compact-button" type="button" onClick={() => editSchedule(schedule)}>编辑</button>
              <button className="ghost-button compact-button danger-button" type="button" disabled={busy === schedule.id} onClick={() => removeSchedule(schedule)}>删除</button>
            </article>
          )) : <div className="stockup-empty">暂无定时推送。</div>}
        </div>
      </section> : null}

      {activeSection === "scenes" ? <section className="panel wecom-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Scene Push</p>
            <h2>场景化推送</h2>
          </div>
          <button className="sync-button" type="button" onClick={saveScenes} disabled={busy === "scenes" || hasEnabledSceneWithoutRecipients || hasEnabledStockupProgressWithoutNodes}>{busy === "scenes" ? "保存中" : "保存场景配置"}</button>
        </div>
        {collaborationNotificationNeedsEnable ? <div className="notice warning wecom-scene-warning"><span><strong>海外仓协同接收群已经配置，但通知开关仍处于停用状态。</strong>停用时，运营提交、仓库接单、上传面单和工单回复都不会发送企业微信消息。</span><button type="button" className="ghost-button compact-button" onClick={enableCollaborationNotifications}>启用海外仓协同通知</button></div> : null}
        <div className="wecom-scene-grid">
          <article className="wecom-scene-card wecom-after-sales-routing">
            <div className="panel-heading">
              <div>
                <h3>新售后单 / 仓库工单通知对应仓库</h3>
                <p>运营提交后，按处理仓库精确发送到仓库群；消息附带可直接打开对应工单的快捷链接。</p>
              </div>
              <label className="wecom-switch">
                <input type="checkbox" checked={Boolean(sceneForm.afterSalesNew?.enabled)} onChange={(event) => updateAfterSalesNewScene({ enabled: event.target.checked })} />
                <span>{sceneForm.afterSalesNew?.enabled ? "启用" : "停用"}</span>
              </label>
            </div>
            <div className="wecom-form-grid">
              <label>
                <span>海外仓协同链接</span>
                <input value={sceneForm.afterSalesNew?.linkUrl || "#after-sales"} onChange={(event) => updateAfterSalesNewScene({ linkUrl: event.target.value })} placeholder="#after-sales" />
              </label>
              <label>
                <span>附加文字</span>
                <input value={sceneForm.afterSalesNew?.extraText || ""} onChange={(event) => updateAfterSalesNewScene({ extraText: event.target.value })} placeholder="例如：请及时核查并接单" />
              </label>
            </div>
            <div>
              <span className="field-label">默认仓库接收群</span>
              <RobotCheckboxes robots={robots} selected={sceneForm.afterSalesNew?.robotIds || []} onChange={(robotIds) => updateAfterSalesNewScene({ robotIds })} />
              <small>只有未给具体仓库指定群时才使用这里。</small>
            </div>
            <div className="wecom-warehouse-routes">
              {(warehousePayload?.warehouses || []).map((warehouse) => (
                <div key={warehouse.id}>
                  <span><strong>{warehouse.name}</strong><small>{warehouse.country}</small></span>
                  <RobotCheckboxes robots={robots} selected={sceneForm.afterSalesNew?.warehouseRobotIds?.[warehouse.id] || []} onChange={(robotIds) => updateAfterSalesWarehouseRobots(warehouse.id, robotIds)} />
                </div>
              ))}
              {!warehousePayload?.warehouses?.length ? <div className="stockup-empty">暂无仓库资料，请先在“仓库授权”中完成仓库配置。</div> : null}
            </div>
            <small>最近发送：{sceneForm.afterSalesNew?.lastSentAt ? formatDateTime(sceneForm.afterSalesNew.lastSentAt) : "暂无"}</small>
          </article>
          {([
            ["stockupRequestSubmitted", "新备货需求提交", "只发送给专门负责接单和履约的群；未启用或未选择接收群时绝不推送，也不会回退到运营群。"],
            ["stockupRequestProgress", "备货需求进度更新", "只发送给运营群；仅勾选的关键节点会推送，默认停用且默认不选择任何节点。"],
            ["stockupRecommendation", "备货预警长图", "可按新增预警触发，也可设定北京时间每天定时推送最新备货清单。"],
            ["inventorySnapshot", "库存快照产生时", "每日或手动生成库存快照后，推送库存沉淀结果。"],
            ["qualificationExpiry", "资质过期或即将到期", "资质同步后，推送已过期和 30 天内到期的资质摘要。"],
            ["afterSalesProgress", "海外仓协同处理进度更新时", "优先按提交人的项目群通知；未配置或发送失败时回退到全局运营群。"],
          ] as Array<[keyof WecomNotificationPayload["scenes"], string, string]>).map(([key, title, description]) => {
            const scene = sceneForm[key] || defaultWecomScene;
            return (
              <article className="wecom-scene-card" key={key}>
                <div className="panel-heading">
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                  <label className="wecom-switch">
                    <input type="checkbox" checked={scene.enabled} onChange={(event) => updateScene(key, { enabled: event.target.checked })} />
                    <span>{scene.enabled ? "启用" : "停用"}</span>
                  </label>
                </div>
                {key === "stockupRecommendation" ? (
                  <div className="wecom-stockup-schedule">
                    <label>
                      <span>触发方式</span>
                      <select value={scene.triggerMode || "change"} onChange={(event) => updateScene(key, { triggerMode: event.target.value as "change" | "daily" | "both" })}>
                        <option value="change">仅在产生新预警时</option>
                        <option value="daily">每天定时推送</option>
                        <option value="both">新预警 + 每天定时</option>
                      </select>
                    </label>
                    {["daily", "both"].includes(scene.triggerMode || "change") ? (
                      <label>
                        <span>定时推送时间（北京时间）</span>
                        <input type="time" value={scene.scheduleTime || "09:00"} onChange={(event) => updateScene(key, { scheduleTime: event.target.value })} />
                        <small>每天 {scene.scheduleTime || "09:00"} 重新读取最新备货预警后推送。</small>
                      </label>
                    ) : null}
                  </div>
                ) : null}
                {key === "stockupRecommendation" ? (
                  <div className="wecom-stockup-exclusions">
                    <div>
                      <span className="field-label">排除仓库</span>
                      <small>勾选后，该仓库不参与备货建议、库存风险和预警长图计算；不影响库存同步与其他业务页面。</small>
                    </div>
                    <div className="wecom-warehouse-exclusion-grid">
                      {(warehousePayload?.warehouses || []).map((warehouse) => {
                        const selected = new Set(scene.excludedWarehouseIds || []);
                        return (
                          <label className="wecom-check wecom-warehouse-exclusion" key={warehouse.id}>
                            <input
                              type="checkbox"
                              checked={selected.has(warehouse.id)}
                              onChange={(event) => updateScene(key, {
                                excludedWarehouseIds: event.target.checked
                                  ? [...selected, warehouse.id]
                                  : (scene.excludedWarehouseIds || []).filter((id) => id !== warehouse.id),
                              })}
                            />
                            <span><strong>{warehouse.name}</strong><small>{warehouse.country} · {warehouse.warehouseCode || warehouse.id}</small></span>
                          </label>
                        );
                      })}
                    </div>
                    {!warehousePayload?.warehouses?.length ? <small>暂无仓库资料，请先在“仓库授权”中完成配置。</small> : null}
                    {(scene.excludedWarehouseIds || []).length ? <small className="wecom-recipient-ok">当前已排除 {(scene.excludedWarehouseIds || []).length} 个仓库。</small> : <small>当前没有排除仓库。</small>}
                  </div>
                ) : null}
                {key === "stockupRequestProgress" ? (
                  <div>
                    <span className="field-label">关键推送节点</span>
                    <div className="wecom-robot-picker">
                      {stockupProgressNodeOptions.map(([nodeKey, nodeLabel]) => {
                        const selected = new Set(scene.progressNodes || []);
                        return (
                          <label className="wecom-check" key={nodeKey}>
                            <input
                              type="checkbox"
                              checked={selected.has(nodeKey)}
                              onChange={(event) => updateScene(key, {
                                progressNodes: event.target.checked
                                  ? [...selected, nodeKey]
                                  : (scene.progressNodes || []).filter((item) => item !== nodeKey),
                              })}
                            />
                            <span>{nodeLabel}</span>
                          </label>
                        );
                      })}
                    </div>
                    {!scene.progressNodes?.length ? <small>当前未选择节点，因此不会向运营群推送任何备货进度。</small> : null}
                    {scene.enabled && !scene.progressNodes?.length ? <small className="wecom-recipient-error">已启用但没有选择关键节点，系统将拒绝保存。</small> : null}
                  </div>
                ) : null}
                <label>
                  <span>提醒链接</span>
                  <input value={scene.linkUrl || ""} onChange={(event) => updateScene(key, { linkUrl: event.target.value })} placeholder="可选，例如备货中心/库存快照页面链接" />
                </label>
                <label>
                  <span>附加文字</span>
                  <textarea value={scene.extraText || ""} onChange={(event) => updateScene(key, { extraText: event.target.value })} placeholder="可选，追加到自动生成的消息后面" />
                </label>
                <span className="field-label">推送机器人</span>
                <RobotCheckboxes robots={robots} selected={scene.robotIds || []} onChange={(robotIds) => updateScene(key, { robotIds, ...(key === "afterSalesProgress" && robotIds.length ? { enabled: true } : {}) })} />
                {key === "stockupRecommendation" ? (
                  <div className="wecom-scene-actions">
                    <a className="ghost-button compact-button" href="/api/wecom-notifications/stockup-preview" target="_blank" rel="noreferrer">预览当前长图</a>
                    <button
                      className="sync-button compact-button"
                      type="button"
                      onClick={sendStockupWarningTest}
                      disabled={busy === "stockup-test" || !scene.robotIds?.length}
                      title={scene.robotIds?.length ? "发送真实长图和详情链接；不影响正式推送" : "请先选择推送机器人"}
                    >
                      <Image size={14} />
                      {busy === "stockup-test" ? "正在生成并发送" : "测试发送"}
                    </button>
                    <small>使用当前配置发送，不占用当天正式推送次数。</small>
                  </div>
                ) : null}
                {scene.enabled && !(scene.robotIds || []).length ? <small className="wecom-recipient-error">已启用但未选择接收群，系统将拒绝保存和发送。</small> : null}
                {scene.lastError ? <small className="wecom-error">最近错误：{scene.lastError}</small> : null}
                {key === "stockupRecommendation" && scene.lastScheduleMessage ? <small>调度状态：{scene.lastScheduleMessage}</small> : null}
                {key === "stockupRecommendation" && scene.lastScheduleAttemptAt ? <small>最近调度：{formatDateTime(scene.lastScheduleAttemptAt)}</small> : null}
                <small>最近发送：{scene.lastSentAt ? formatDateTime(scene.lastSentAt) : "暂无"}</small>
              </article>
            );
          })}
        </div>
      </section> : null}

      {activeSection === "test" ? <section className="panel wecom-panel wecom-summary-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Daily Brief</p>
            <h2>一键发送今日经营摘要</h2>
          </div>
          <button
            className="sync-button"
            type="button"
            onClick={sendOperatingSummary}
            disabled={busy === "operating-summary" || !summaryForm.robotIds.length}
          >
            {busy === "operating-summary" ? "发送中" : "发送摘要"}
          </button>
        </div>
        <div className="wecom-summary-body">
          <div>
            <strong>摘要会自动包含</strong>
            <span>核心经营指标、备货建议、同步状态、动销诊断异常和 SKU 治理待办。</span>
          </div>
          <div>
            <span className="field-label">推送机器人</span>
            <RobotCheckboxes robots={robots} selected={summaryForm.robotIds} onChange={(robotIds) => setSummaryForm((current) => ({ ...current, robotIds }))} />
            {!summaryForm.robotIds.length ? <small className="wecom-recipient-error">必须明确选择接收群；留空不会发送。</small> : <small className="wecom-recipient-ok">将发送到 {summaryForm.robotIds.length} 个接收群。</small>}
          </div>
          <div className="wecom-form-grid">
            <label>
              <span>摘要链接</span>
              <input value={summaryForm.linkUrl} onChange={(event) => setSummaryForm((current) => ({ ...current, linkUrl: event.target.value }))} placeholder="#dashboard" />
            </label>
            <label>
              <span>链接文字</span>
              <input value={summaryForm.linkText} onChange={(event) => setSummaryForm((current) => ({ ...current, linkText: event.target.value }))} />
            </label>
            <label className="wecom-span-2">
              <span>补充说明</span>
              <textarea value={summaryForm.extraText} onChange={(event) => setSummaryForm((current) => ({ ...current, extraText: event.target.value }))} placeholder="可选，例如：今天先处理俄罗斯仓动销异常和已采纳待建计划。" />
            </label>
          </div>
        </div>
      </section> : null}

      {activeSection === "test" ? <section className="panel wecom-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Test Push</p>
            <h2>测试发送</h2>
          </div>
        </div>
        <div className="wecom-form-grid">
          <label className="wecom-span-2">
            <span>测试文字</span>
            <textarea value={testForm.text} onChange={(event) => setTestForm((current) => ({ ...current, text: event.target.value }))} />
          </label>
          <label>
            <span>推送链接</span>
            <input value={testForm.linkUrl} onChange={(event) => setTestForm((current) => ({ ...current, linkUrl: event.target.value }))} placeholder="可选" />
          </label>
          <label>
            <span>链接文字</span>
            <input value={testForm.linkText} onChange={(event) => setTestForm((current) => ({ ...current, linkText: event.target.value }))} />
          </label>
          <div className="wecom-span-2">
            <span className="field-label">推送机器人</span>
            <RobotCheckboxes robots={robots} selected={testForm.robotIds} onChange={(robotIds) => setTestForm((current) => ({ ...current, robotIds }))} />
            {!testForm.robotIds.length ? <small className="wecom-recipient-error">未选择接收群，发送按钮保持禁用，后端也会拒绝请求。</small> : <small className="wecom-recipient-ok">仅发送到已选择的 {testForm.robotIds.length} 个接收群。</small>}
          </div>
          <div className="wecom-actions">
            <button className="sync-button" type="button" onClick={sendTest} disabled={busy === "test" || !testForm.robotIds.length}>{busy === "test" ? "发送中" : "发送测试消息"}</button>
          </div>
        </div>
      </section> : null}
    </main>
  );
}

function actionTargetLabel(type: string) {
  const labels: Record<string, string> = {
    user: "用户",
    warehouse: "仓库",
    wecom_robot: "企业微信机器人",
    wecom_schedule: "定时推送",
    wecom_scene: "场景推送",
    wecom_summary: "经营摘要",
    order_sync: "订单同步",
    distributor_application: "分销申请",
    quick_nav_category: "导航分类",
    quick_nav_link: "导航链接",
    stockup_recommendation: "备货建议",
    system: "系统",
  };
  return labels[type] || type || "对象";
}

function detailSummary(details?: Record<string, unknown>) {
  if (!details) return "";
  return Object.entries(details)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => {
      const text = Array.isArray(value) ? value.join(", ") : typeof value === "object" ? JSON.stringify(value) : String(value);
      return `${key}: ${text}`;
    })
    .join(" · ");
}

type ActionLogEntryItem = ActionLogPayload["entries"][number];

function actionLogSearchText(entry: ActionLogEntryItem) {
  return [
    entry.action,
    entry.targetType,
    actionTargetLabel(entry.targetType),
    entry.targetName,
    entry.actorName,
    entry.actorRole,
    entry.clientIp,
    entry.createdAt,
    detailSummary(entry.details),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function actionLogCsv(entries: ActionLogEntryItem[]) {
  const header = ["时间", "动作", "对象类型", "对象", "操作者", "角色", "来源 IP", "明细"];
  const rows = entries.map((entry) => [
    formatDateTime(entry.createdAt),
    entry.action,
    actionTargetLabel(entry.targetType),
    entry.targetName || "未命名对象",
    entry.actorName || "系统",
    entry.actorRole || "未知角色",
    entry.clientIp || "",
    detailSummary(entry.details),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function actionLogText(entries: ActionLogEntryItem[]) {
  if (!entries.length) return "当前筛选条件下暂无操作日志。";
  return entries.map((entry) => [
    `${formatDateTime(entry.createdAt)}｜${entry.action}`,
    `对象：${actionTargetLabel(entry.targetType)} · ${entry.targetName || "未命名对象"}`,
    `操作者：${entry.actorName || "系统"}（${entry.actorRole || "未知角色"}）`,
    entry.clientIp ? `来源 IP：${entry.clientIp}` : "",
    detailSummary(entry.details) ? `明细：${detailSummary(entry.details)}` : "",
  ].filter(Boolean).join("\n")).join("\n\n");
}

function AdminLogs({ payload, onRefresh, canViewLoginAudit, canBlock }: {
  canBlock: boolean;
  payload: ActionLogPayload | null;
  onRefresh: () => Promise<void>;
  canViewLoginAudit: boolean;
}) {
  const [tab, setTab] = React.useState<"operations" | "login" | "access" | "blocks">("operations");
  const [trace,setTrace]=React.useState<Trace>();
  const [address,setAddress]=React.useState("");
  const openTrace=(value?:Trace)=>{setTrace(value);setTab("access")};
  const openBlock=(ip:string)=>{setAddress(ip);setTab("blocks")};
  return (
    <>
      {canViewLoginAudit ? <nav className="action-log-toolbar login-audit-tabs" aria-label="日志类别">
        <button type="button" className="ghost-button" aria-pressed={tab === "operations"} onClick={() => setTab("operations")}>操作日志</button>
        <button type="button" className="ghost-button" aria-pressed={tab === "login"} onClick={() => setTab("login")}>登录日志</button>
        <button type="button" className="ghost-button" aria-pressed={tab === "access"} onClick={()=>openTrace()}>访问审计</button>
        <button type="button" className="ghost-button" aria-pressed={tab === "blocks"} onClick={()=>openBlock("")}>IP 黑名单</button>
      </nav> : null}
      {canViewLoginAudit && tab === "login" ? <LoginAuditPanel onTrace={entry=>openTrace({id:entry.id,at:entry.at,username:entry.username,ip:entry.clientIp})} onBlock={canBlock?openBlock:undefined}/> :
       canViewLoginAudit && tab === "access" ? <AccessAuditPanel key={trace?.id||trace?.ip||"all"} trace={trace} onBlock={openBlock} onTrace={openTrace}/> :
       canViewLoginAudit && tab === "blocks" ? <BlocklistPanel key={address} address={address} onInspect={ip=>openTrace({id:"",at:"",ip,username:""})}/> :
       <ActionLogPage payload={payload} onRefresh={onRefresh} />}
    </>
  );
}

function ActionLogPage({ payload, onRefresh }: { payload: ActionLogPayload | null; onRefresh: () => Promise<void> }) {
  const entries = payload?.entries || [];
  const [keyword, setKeyword] = React.useState("");
  const [targetType, setTargetType] = React.useState("all");
  const [actorRole, setActorRole] = React.useState("all");
  const [actionName, setActionName] = React.useState("all");
  const latest = entries[0];
  const actorCount = new Set(entries.map((entry) => entry.actorName).filter(Boolean)).size;
  const targetTypeOptions = React.useMemo(() => uniqueSorted(entries.map((entry) => entry.targetType)), [entries]);
  const actorRoleOptions = React.useMemo(() => uniqueSorted(entries.map((entry) => entry.actorRole || "未知角色")), [entries]);
  const actionOptions = React.useMemo(() => uniqueSorted(entries.map((entry) => entry.action)), [entries]);
  const filteredEntries = React.useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return entries.filter((entry) => {
      if (targetType !== "all" && entry.targetType !== targetType) return false;
      if (actorRole !== "all" && (entry.actorRole || "未知角色") !== actorRole) return false;
      if (actionName !== "all" && entry.action !== actionName) return false;
      if (normalizedKeyword && !actionLogSearchText(entry).includes(normalizedKeyword)) return false;
      return true;
    });
  }, [actionName, actorRole, entries, keyword, targetType]);
  const activeFilterCount = [keyword.trim(), targetType !== "all", actorRole !== "all", actionName !== "all"].filter(Boolean).length;

  function resetFilters() {
    setKeyword("");
    setTargetType("all");
    setActorRole("all");
    setActionName("all");
  }

  async function copyFilteredLog() {
    await copyText(actionLogText(filteredEntries));
  }

  function downloadFilteredLog() {
    downloadTextFile(`tongzhou-action-log-${new Date().toISOString().slice(0, 10)}.csv`, actionLogCsv(filteredEntries), "text/csv;charset=utf-8");
  }

  return (
    <main className="movement-page action-log-page">
      <section className="library-hero movement-hero">
        <div>
          <p className="eyebrow">Operation Trail</p>
          <h2>操作日志</h2>
          <p>记录用户、仓库、企业微信、快捷导航和备货建议等关键后台动作，方便排查配置变化和协作责任。</p>
          <div className="source-row">
            <span className={`status-pill ${entries.length ? "good" : "warning"}`}>{entries.length ? "已有记录" : "暂无记录"}</span>
            <span>{payload?.updatedAt ? formatDateTime(payload.updatedAt) : "等待操作产生"}</span>
          </div>
        </div>
        <button className="sync-button" type="button" onClick={onRefresh}>
          <RefreshCw size={16} />
          刷新日志
        </button>
      </section>

      <section className="metric-strip movement-metrics">
        <Metric title="最近记录" value={formatNumber(entries.length)} note="最多保留 5,000 条" icon={List} tone="blue" />
        <Metric title="操作者" value={formatNumber(actorCount)} note="按显示名去重" icon={Lock} tone="green" />
        <Metric title="筛选结果" value={formatNumber(filteredEntries.length)} note={activeFilterCount ? `已启用 ${activeFilterCount} 个条件` : "未启用筛选"} icon={Search} tone="orange" />
        <Metric title="最近动作" value={latest?.action || "-"} note={latest?.createdAt ? formatDateTime(latest.createdAt) : "暂无"} icon={FileText} tone="red" />
      </section>

      <section className="panel action-log-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Recent Actions</p>
            <h2>最近后台操作</h2>
          </div>
          <div className="action-log-toolbar">
            <span className="status-pill muted">{formatNumber(filteredEntries.length)} / {formatNumber(entries.length)} 条</span>
            <button className="ghost-button" type="button" onClick={copyFilteredLog} disabled={!filteredEntries.length}>
              <Copy size={14} />
              复制摘要
            </button>
            <button className="ghost-button" type="button" onClick={downloadFilteredLog} disabled={!filteredEntries.length}>
              <Download size={14} />
              导出 CSV
            </button>
          </div>
        </div>
        <div className="action-log-filters">
          <label>
            <span>关键词</span>
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜动作、对象、操作者、来源 IP、明细" />
          </label>
          <label>
            <span>对象类型</span>
            <select value={targetType} onChange={(event) => setTargetType(event.target.value)}>
              <option value="all">全部对象</option>
              {targetTypeOptions.map((value) => <option value={value} key={value}>{actionTargetLabel(value)}</option>)}
            </select>
          </label>
          <label>
            <span>操作者角色</span>
            <select value={actorRole} onChange={(event) => setActorRole(event.target.value)}>
              <option value="all">全部角色</option>
              {actorRoleOptions.map((value) => <option value={value} key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span>动作</span>
            <select value={actionName} onChange={(event) => setActionName(event.target.value)}>
              <option value="all">全部动作</option>
              {actionOptions.map((value) => <option value={value} key={value}>{value}</option>)}
            </select>
          </label>
          <button className="ghost-button" type="button" onClick={resetFilters} disabled={!activeFilterCount}>
            <X size={14} />
            清空
          </button>
        </div>
        <div className="action-log-list">
          {filteredEntries.length ? filteredEntries.map((entry) => (
            <article className="action-log-item" key={entry.id}>
              <div className="action-log-main">
                <strong>{entry.action}</strong>
                <span>{actionTargetLabel(entry.targetType)} · {entry.targetName || "未命名对象"}</span>
                {detailSummary(entry.details) ? <small>{detailSummary(entry.details)}</small> : null}
              </div>
              <div className="action-log-meta">
                <span>{entry.actorName || "系统"}</span>
                <small>{entry.actorRole || "未知角色"}</small>
                <small>来源 IP：{entry.clientIp || "—"}</small>
                <small>{formatDateTime(entry.createdAt)}</small>
              </div>
            </article>
          )) : (
            <div className="stockup-empty">{entries.length ? "当前筛选条件下暂无操作日志，可清空条件后查看全部记录。" : "暂无操作日志。创建用户、调整仓库授权、配置企业微信或处理备货建议后会自动记录。"}</div>
          )}
        </div>
      </section>
    </main>
  );
}

function McpKeySecretPanel({ apiKey, onClose, onKeyUpdated }: {
  apiKey: AgentApiKey;
  onClose: () => void;
  onKeyUpdated: (key: AgentApiKey) => void;
}) {
  const [password, setPassword] = React.useState("");
  const [existing, setExisting] = React.useState("");
  const [secret, setSecret] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  const [importing, setImporting] = React.useState(!apiKey.canReveal);

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await accessMcpKeySecret(apiKey.id, { reauthPassword: password, ...(importing ? { existingApiKey: existing.trim() } : {}) });
      setSecret(result.apiKey);
      onKeyUpdated(result.key);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "读取 MCP 密钥失败。");
    } finally {
      setPassword("");
      setExisting("");
      setBusy(false);
    }
  }

  async function copySecret() {
    setError("");
    try {
      await copyText(secret);
      setCopied(true);
    } catch {
      setError("复制失败，可选中密钥手动复制。");
    }
  }

  return (
    <section className="agent-secret-card agent-key-reveal" id={`mcp-secret-${apiKey.id}`} aria-label="MCP 密钥详情">
      {secret ? <>
        <strong>MCP 专用密钥</strong>
        <code>{secret}</code>
        <div className="agent-secret-actions">
          <button className="sync-button compact-button" type="button" onClick={() => void copySecret()}><Copy size={15} />复制 MCP 密钥</button>
          <button className="ghost-button compact-button" type="button" onClick={onClose}>隐藏密钥</button>
          {copied ? <span role="status">已复制</span> : null}
        </div>
      </> : (
        <form className="agent-key-form agent-key-reauth" onSubmit={verify}>
          {importing ? <p>此前创建的密钥只保存了哈希。请从已配置的客户端复制原密钥后收录。</p> : null}
          <label><span>当前管理员密码</span><input autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} maxLength={512} required disabled={busy} /></label>
          {importing ? <label><span>已有的 MCP 密钥</span><input autoComplete="off" type="password" autoCapitalize="none" spellCheck={false} value={existing} onChange={(event) => setExisting(event.target.value)} maxLength={80} required disabled={busy} /></label> : null}
          <div className="agent-secret-actions">
            <button className="sync-button compact-button" disabled={busy || !password || (importing && !existing.trim())} type="submit">{busy ? "验证中" : importing ? "验证并收录" : "验证并显示"}</button>
            <button className="ghost-button compact-button" onClick={onClose} type="button">关闭</button>
            {error && !importing ? <button className="ghost-button compact-button" type="button" onClick={() => { setImporting(true); setError(""); }}>收录原密钥</button> : null}
          </div>
        </form>
      )}
      {error ? <div className="notice danger" role="alert">{error}</div> : null}
    </section>
  );
}

function AgentApiAccessPage({ currentUser }: { currentUser: AuthUser }) {
  const [tab, setTab] = React.useState("AI 连接");
  const [resources, setResources] = React.useState<{ type: string; label: string }[]>();
  function changeTab(next: string) {
    if (next !== tab) {
      setNewKey(null);
      setOpenMcpKeyId("");
      setError("");
      setTab(next);
      setNotice("");
    }
  }
  const confirm = useConfirm();
  const [keys, setKeys] = React.useState<AgentApiKey[]>([]);
  const [loadingKeys, setLoadingKeys] = React.useState(true);
  const [creating, setCreating] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [name, setName] = React.useState("我的 Agent");
  const [expiresInDays, setExpiresInDays] = React.useState(90);
  const [allowStockupDrafts, setAllowStockupDrafts] = React.useState(false);
  const [allowPackingDrafts, setAllowPackingDrafts] = React.useState(false);
  const [keyType, setKeyType] = React.useState<"api" | "mcp">("api");
  const [openMcpKeyId, setOpenMcpKeyId] = React.useState("");
  const nameInput = React.useRef<HTMLInputElement>(null);
  const canUseMcp = currentUser.role === "admin";
  const creatingMcpKey = canUseMcp && keyType === "mcp";
  const canImportPacking = (["stockup_execution_update", "stockup_execution_manage", "stockup_workflow_manage", "stockup_shipment_update"] as const)
    .some((permission) => hasUserPermission(currentUser, permission));
  const [newKey, setNewKey] = React.useState<{ apiKey: string; key: AgentApiKey } | null>(null);
  const manifestUrl = new URL(resolveApiUrl("/api/agent/manifest"), window.location.href).toString();
  const openApiUrl = new URL(resolveApiUrl("/api/agent/openapi.json"), window.location.href).toString();
  const mcpUrl = new URL(resolveApiUrl("/api/agent/mcp"), window.location.href).toString();
  const mcpConfig = `[mcp_servers.tongzhou]\nurl = ${JSON.stringify(mcpUrl)}\nbearer_token_env_var = "TONGZHOU_MCP_TOKEN"`;
  const apiBaseUrl = manifestUrl.replace(/\/api\/agent\/manifest$/, "");
  const domesticInventoryCurlExample = `curl "${apiBaseUrl}/api/agent/search?q=<SKU>&types=domestic_inventory_balance,domestic_inventory_lot,domestic_inventory_movement" -H "Authorization: Bearer <YOUR_API_KEY>"`;
  const agentConfig = `TONGZHOU_AGENT_BASE_URL=${apiBaseUrl}\nTONGZHOU_AGENT_TOKEN=<YOUR_API_KEY>`;
  const curlExample = `curl "${apiBaseUrl}/api/agent/search?q=SKU&types=product_catalog" \\\n  -H "Authorization: Bearer <YOUR_API_KEY>"`;
  const comparisonCurlExample = `curl "${apiBaseUrl}/api/movement-history/compare?period=month&warehouseId=<WAREHOUSE_ID>&timezone=Asia%2FShanghai" \\\n  -H "Authorization: Bearer <YOUR_API_KEY>"`;

  const stockupDraftCurlExample = `curl -X POST "${apiBaseUrl}/api/agent/stockup-request-drafts" -H "Authorization: Bearer <YOUR_API_KEY>" -H "Idempotency-Key: <UNIQUE_KEY>" -H "Content-Type: application/json" -d '{"project":"Agent 草稿","destinationCountry":"印度尼西亚","destinationWarehouseId":"<WAREHOUSE_ID>","destinationWarehouseName":"<WAREHOUSE_NAME>","expectedArrivalAt":"2026-12-01","reason":"库存预警","lines":[{"sku":"SKU-001","productName":"商品","requestedQty":100,"unit":"件"}]}'`;

  const loadKeys = React.useCallback(async () => {
    setLoadingKeys(true);
    setError("");
    try {
      const payload = await fetchAgentApiKeys();
      setResources(payload.mcpResources);
      setKeys(payload.keys || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "读取 Agent API Key 失败。");
    } finally {
      setLoadingKeys(false);
    }
  }, []);

  React.useEffect(() => {
    if (currentUser.role === "guest") {
      setLoadingKeys(false);
      return;
    }
    void loadKeys();
  }, [currentUser.role, loadKeys]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const scopes = creatingMcpKey ? ["mcp:read"] : [
        "agent:read",
        ...(allowStockupDrafts ? ["stockup_request_draft_create"] : []),
        ...(canImportPacking && allowPackingDrafts ? ["stockup_packing_draft_write"] : []),
      ];
      const payload = await createAgentApiKey({ name, expiresInDays, scopes });
      setAllowStockupDrafts(false);
      setAllowPackingDrafts(false);
      setNewKey(payload);
      setNotice(payload.message);
      await loadKeys();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "创建 Agent API Key 失败。");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(key: AgentApiKey) {
    const confirmed = await confirm({
      title: "撤销 Agent API Key",
      body: `撤销“${key.name}”后，使用该 Key 的 Agent 会立即失去访问权限。`,
      confirmText: "确认撤销",
      tone: "danger",
      details: [`Key：${key.keyPrefix}`, `权限：${key.scope}`],
    });
    if (!confirmed) return;
    setError("");
    try {
      await revokeAgentApiKey(key.id);
      if (newKey?.key.id === key.id) setNewKey(null);
      if (openMcpKeyId === key.id) setOpenMcpKeyId("");
      setNotice(`已撤销“${key.name}”。`);
      await loadKeys();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "撤销 Agent API Key 失败。");
    }
  }

  async function handleCopy(value: string, message: string) {
    try {
      await copyText(value);
      setNotice(message);
    } catch {
      setNotice("");
      setError("无法访问剪贴板，请选中文本手动复制。");
    }
  }

  function startMcpKey() {
    changeTab("密钥管理");
    if (name === "我的 Agent") setName("我的 MCP");
    setKeyType("mcp");
    requestAnimationFrame(() => nameInput.current?.focus());
  }

  return (
    <main className="movement-page agent-api-page">
      <nav className="tz-tabs" aria-label="接入方式">
        {["AI 连接", "密钥管理", "API 文档"].map(item =>
          <button key={item} aria-pressed={tab === item} onClick={() => changeTab(item)}>{item}</button>
        )}
      </nav>
      {error ? <div className="notice danger">{error}</div> : null}
      {notice ? <div className="notice good" role="status">{notice}</div> : null}
      {tab === "AI 连接" && <AgentConnect keys={keys} loading={loadingKeys} resources={resources}
        owner={currentUser.displayName || currentUser.username || "当前账号"} url={apiBaseUrl + "/api/agent/mcp"}
        manage={() => { setKeyType("api"); changeTab("密钥管理"); }} copy={handleCopy} format={formatDateTime} />}
      {tab === "密钥管理" &&
        <div className="panel agent-api-key-panel">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Personal Credential</p>
              <h3>我的 Agent API Key</h3>
            </div>
            <span className="agent-scope-badge">默认只读 · 写入需单独授权</span>
          </div>

          <form className="agent-key-form" onSubmit={handleCreate}>
            <label>
              <span>Key 名称</span>
              <input ref={nameInput} value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="例如：采购助手" />
            </label>
            <label>
              <span>有效期</span>
              <select value={expiresInDays} onChange={(event) => setExpiresInDays(Number(event.target.value))}>
                <option value={30}>30 天</option>
                <option value={90}>90 天</option>
                <option value={180}>180 天</option>
                <option value={365}>365 天</option>
              </select>
            </label>
            {canUseMcp ? (
              <label>
                <span>密钥用途</span>
                <select value={keyType} onChange={(event) => setKeyType(event.target.value === "mcp" ? "mcp" : "api")}>
                  <option value="api">Agent API</option>
                  <option value="mcp">MCP 专用 · 只读</option>
                </select>
              </label>
            ) : null}
            {!creatingMcpKey && hasUserPermission(currentUser, "stockup_request_create") ? <label><span>可选写入权限</span><span><input type="checkbox" checked={allowStockupDrafts} onChange={(event) => setAllowStockupDrafts(event.target.checked)} /> 仅允许创建现货备货草稿</span></label> : null}
            {!creatingMcpKey && canImportPacking ? <label><span>最终发货装箱草稿</span><span><input type="checkbox" checked={allowPackingDrafts} onChange={(event) => setAllowPackingDrafts(event.target.checked)} /> 允许 Agent 保存已有备货单的装箱草稿</span></label> : null}
            <button className="sync-button" type="submit" disabled={creating || !name.trim()}>
              <KeyRound size={16} />
              {creating ? "创建中" : creatingMcpKey ? "创建 MCP 密钥" : "创建 API Key"}
            </button>
          </form>

          {newKey ? (
            <div className="agent-secret-card" role="status">
              <div>
                <strong>{newKey.key.canReveal ? "MCP 专用密钥" : "仅显示一次"}</strong>
                <span>不要截图、不要发到群聊，也不要提交到代码仓库。</span>
              </div>
              <code>{newKey.apiKey}</code>
              <div className="agent-secret-actions">
                <button className="sync-button" type="button" onClick={() => void handleCopy(newKey.apiKey, "完整 API Key 已复制。")}>
                  <Copy size={16} />
                  复制完整 Key
                </button>
                <button className="ghost-button" type="button" onClick={() => setNewKey(null)}>我已保存</button>
                {!newKey.key.scopes?.includes("mcp:read") && <button className="ghost-button" type="button" onClick={() => changeTab("AI 连接")}>已保存，去连接</button>}
              </div>
            </div>
          ) : null}

          <div className="agent-key-list">
            {loadingKeys ? <p className="empty-text">正在读取 API Key…</p> : null}
            {!loadingKeys && !keys.length ? <p className="empty-text">还没有 API Key。创建后即可连接内部 Agent。</p> : null}
            {keys.map((key) => (
              <article className="agent-key-item" key={key.id}>
                <div className="agent-key-main">
                  <div>
                    <strong>{key.name}</strong>
                    <code>{key.keyPrefix}</code>
                  </div>
                  <span className={`agent-key-status ${key.status}`}>
                    {key.status === "active" ? "有效" : key.status === "expired" ? "已过期" : "已撤销"}
                  </span>
                </div>
                <div className="agent-key-meta">
                  <span>{key.scopes?.includes("mcp:read") ? "MCP 专用 · 只读" : `Scope：${key.scopes?.join(" · ") || key.scope}`}</span>
                  <span>创建：{formatDateTime(key.createdAt)}</span>
                  <span>到期：{formatDateTime(key.expiresAt)}</span>
                  <span>最近使用：{key.lastUsedAt ? formatDateTime(key.lastUsedAt) : "尚未使用"}</span>
                </div>
                {key.status === "active" ? (
                  <div className="agent-secret-actions">
                    {canUseMcp && key.scopes?.includes("mcp:read") ? (
                      <button className="ghost-button compact-button" type="button" aria-expanded={openMcpKeyId === key.id}
                        aria-controls={openMcpKeyId === key.id ? `mcp-secret-${key.id}` : undefined}
                        onClick={() => { setNewKey(null); setOpenMcpKeyId(openMcpKeyId === key.id ? "" : key.id); }}>
                        {key.canReveal ? "查看 / 复制" : "收录已有密钥"}
                      </button>
                    ) : null}
                    <button className="ghost-button danger-button compact-button" type="button" onClick={() => void handleRevoke(key)}>
                      <Trash2 size={15} />撤销
                    </button>
                  </div>
                ) : null}
                {canUseMcp && key.status === "active" && key.scopes?.includes("mcp:read") && openMcpKeyId === key.id ? (
                  <McpKeySecretPanel apiKey={key} onClose={() => setOpenMcpKeyId("")}
                    onKeyUpdated={(next) => setKeys((current) => current.map((item) => item.id === next.id ? next : item))} />
                ) : null}
              </article>
            ))}
          </div>
        </div>

      }
      {tab === "API 文档" && <>
      <section className="panel agent-api-hero">
        <div>
          <p className="eyebrow">Agent Developer Access</p>
          <h2>让你的 Agent 安全读取同舟数据</h2>
          <p>API Key 默认只读，创建备货草稿需单独授权。访问范围继承当前账号“{currentUser.displayName || currentUser.username}”的角色和停用状态。</p>
        </div>
        <div className="agent-api-hero-actions">
          <a className="ghost-button" href={openApiUrl} target="_blank" rel="noreferrer">
            <FileText size={16} />
            打开 OpenAPI
          </a>
          <button className="sync-button" type="button" onClick={() => void handleCopy(agentConfig, "Agent 环境变量已复制。")}>
            <Copy size={16} />
            复制接入配置
          </button>
        </div>
      </section>

        <div className="agent-api-docs">
          {canUseMcp ? (
            <section className="panel">
              <div className="section-title-row">
                <h3>管理员专用 MCP 接入</h3>
                <span className="agent-scope-badge">仅管理员 · 只读</span>
              </div>
              <p className="agent-operation-note">仅适用于 mcp:read 专用密钥，保留商品、库存、备货和海外仓月报工具。普通 Agent API Key 请使用「AI 连接」中的只读搜索。管理员创建密钥数量不限，验证密码后可在列表中查看和复制。</p>
              <pre className="agent-code-block"><code>{mcpUrl}</code></pre>
              <div className="agent-secret-actions">
                <button className="sync-button compact-button" type="button" onClick={startMcpKey}><KeyRound size={15} />新建 MCP 密钥</button>
                <button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(mcpUrl, "MCP 地址已复制。")}><Copy size={15} />复制地址</button>
                <button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(mcpConfig, "Codex 配置已复制。请将密钥设为 TONGZHOU_MCP_TOKEN。")}><Copy size={15} />复制 Codex 配置</button>
              </div>
              <details>
                <summary>查看 Codex 配置</summary>
                <p className="agent-operation-note">将密钥保存到 Codex 运行环境的 TONGZHOU_MCP_TOKEN 变量，再使用以下配置。</p>
                <pre className="agent-code-block"><code>{mcpConfig}</code></pre>
              </details>
            </section>
          ) : null}
          <section className="panel">
            <p className="eyebrow">Quick Start</p>
            <h3>三步接入</h3>
            <ol className="agent-step-list">
              <li><span>1</span><div><strong>创建并复制 Key</strong><small>完整 Key 只显示一次。</small></div></li>
              <li><span>2</span><div><strong>导入 OpenAPI</strong><small>{openApiUrl}</small></div></li>
              <li><span>3</span><div><strong>设置 Bearer 认证</strong><small>Authorization: Bearer tzai_...</small></div></li>
            </ol>
          </section>

          <section className="panel">
            <div className="section-title-row">
              <div>
                <p className="eyebrow">Example</p>
                <h3>最小调用示例</h3>
              </div>
              <button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(curlExample, "curl 示例已复制。")}>
                <Copy size={15} />
                复制
              </button>
            </div>
            <pre className="agent-code-block"><code>{curlExample}</code></pre>
          </section>

          {currentUser.role === "admin" ? (
            <section className="panel">
              <div className="section-title-row">
                <div>
                  <p className="eyebrow">Inventory Reconciliation</p>
                  <h3>库存差异计算 API</h3>
                </div>
                <button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(comparisonCurlExample, "库存差异计算 curl 示例已复制。")}>
                  <Copy size={15} />
                  复制
                </button>
              </div>
              <p className="agent-operation-note">按周、月、季度、年或指定时间段返回 SKU 状态变化、理论期末库存、实际期末库存和差异；只允许管理员 Key 调用。</p>
              <pre className="agent-code-block"><code>{comparisonCurlExample}</code></pre>
            </section>
          ) : null}

          {hasUserPermission(currentUser, "domestic_inventory_view") ? (
            <section className="panel">
              <div className="section-title-row">
                <div><p className="eyebrow">Domestic Inventory</p><h3>国内仓库存与批次 API</h3></div>
                <button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(domesticInventoryCurlExample, "国内仓 Agent 查询示例已复制。")}> <Copy size={15} />复制</button>
              </div>
              <p className="agent-operation-note">Agent Key 可只读检索库存余额、批次箱规和库存流水；入库、出库、调整等写接口只接受登录会话并校验细分权限。</p>
              <pre className="agent-code-block"><code>{domesticInventoryCurlExample}</code></pre>
            </section>
          ) : null}

          {hasUserPermission(currentUser, "stockup_request_create") ? (
            <section className="panel">
              <div className="section-title-row"><div><p className="eyebrow">Draft-only Write</p><h3>创建现货备货草稿</h3></div><button className="ghost-button compact-button" type="button" onClick={() => void handleCopy(stockupDraftCurlExample, "备货草稿 curl 示例已复制。") }><Copy size={15} />复制</button></div>
              <p className="agent-operation-note">必须使用带 stockup_request_draft_create scope 的 Key 和唯一 Idempotency-Key。服务端强制 source=agent、status=draft，Agent 无法提交、采购、锁库、调用 WMS 或确认出库。</p>
              <pre className="agent-code-block"><code>{stockupDraftCurlExample}</code></pre>
            </section>
          ) : null}

          {canImportPacking ? (
            <section className="panel">
              <h3>导入最终发货表</h3>
              <p className="agent-operation-note">给 Agent 原备货单号和 Excel。用 GET 返回的版本预检 SKU、数量和箱规差异，再用唯一幂等键保存草稿。到备货单详情核对并推送 WMS。</p>
              <p className="agent-operation-note">授权范围 <code>stockup_packing_draft_write</code>。<a href={openApiUrl} target="_blank" rel="noreferrer">查看字段和请求示例</a></p>
              <pre className="agent-code-block"><code>GET /api/agent/stockup-packing-drafts/{"{requestNo}"}<br />POST /api/agent/stockup-packing-drafts/{"{requestNo}"}</code></pre>
            </section>
          ) : null}

          <section className="panel agent-endpoint-list">
            <p className="eyebrow">Endpoints</p>
            <h3>Agent 会用到的接口</h3>
            {[
              ["发现", "/.well-known/agent-index.json"],
              ["搜索", "/api/agent/search"],
              ["按 ID 获取", "/api/agent/resources/{type}/{id}"],
              ["增量更新", "/api/agent/updated_since"],
              ["删除同步", "/api/agent/deleted_since"],
              ...(hasUserPermission(currentUser, "domestic_inventory_view") ? [
                ["国内仓库存（Agent）", "/api/agent/resources/domestic_inventory_balance"],
                ["国内仓批次（Agent）", "/api/agent/resources/domestic_inventory_lot"],
                ["国内仓业务 API", "/api/domestic-inventory/*（登录会话）"],
              ] : []),
              ...(hasUserPermission(currentUser, "stockup_request_create") ? [["创建备货草稿", "/api/agent/stockup-request-drafts（独立 scope）"]] : []),
              ...(currentUser.role === "admin" ? [["库存差异计算", "/api/movement-history/compare"]] : []),
            ].map(([label, endpoint]) => (
              <div key={endpoint}>
                <span>{label}</span>
                <code>{endpoint}</code>
              </div>
            ))}
          </section>
        </div>
      </>}
    </main>
  );
}

function LegacyUserManagement({ userPayload, projectTeams, warehousePayload }: { userPayload: UserManagementPayload | null; projectTeams: WecomProjectTeam[]; warehousePayload: WarehousePayload | null }) {
  const confirm = useConfirm();
  const users = userPayload?.users ?? [];
  const [form, setForm] = React.useState({ username: "", password: "", displayName: "", role: "distributor" as "distributor" | "direct" | "warehouse" | "admin", warehouseIds: [] as string[], notificationTeamId: "", wecomUserId: "", mentionOnProgress: true });
  const [saving, setSaving] = React.useState(false);
  const [actionUserId, setActionUserId] = React.useState("");
  const [actionApplicationId, setActionApplicationId] = React.useState("");
  const [sourceApplicationId, setSourceApplicationId] = React.useState("");
  const [localPayload, setLocalPayload] = React.useState<UserManagementPayload | null>(null);
  const [applicationPayload, setApplicationPayload] = React.useState<DistributorApplicationPayload | null>(null);
  const [domesticWarehouseOptions, setDomesticWarehouseOptions] = React.useState<Array<{ id: string; name: string; country: string }>>([]);
  const [message, setMessage] = React.useState("");
  const [editingUserId, setEditingUserId] = React.useState("");
  const [permissionDraft, setPermissionDraft] = React.useState({
    enabled: [] as string[],
    countries: "",
    warehouseIds: [] as string[],
    skus: "",
    notificationTeamId: "",
    wecomUserId: "",
    mentionOnProgress: true,
  });
  const visiblePayload = localPayload || userPayload;
  const visibleUsers = visiblePayload?.users ?? users;
  const permissionCatalog = visiblePayload?.permissionCatalog ?? [];
  const applications = applicationPayload?.applications ?? [];
  const pendingApplications = applications.filter((item) => item.status === "pending");
  const warehouseOptions = React.useMemo(() => {
    const merged = new Map<string, { id: string; name: string; country: string }>();
    (warehousePayload?.warehouses || []).forEach((warehouse) => merged.set(warehouse.id, { id: warehouse.id, name: warehouse.name, country: warehouse.country }));
    domesticWarehouseOptions.forEach((warehouse) => merged.set(warehouse.id, warehouse));
    return [...merged.values()];
  }, [warehousePayload?.warehouses, domesticWarehouseOptions]);
  const editingUser = visibleUsers.find((user) => user.id === editingUserId) || null;
  const permissionPreviewUser = editingUser ? { ...editingUser, permissions: permissionDraft.enabled } : null;
  const permissionPreviewMenus = permissionPreviewUser ? visibleNavItems(permissionPreviewUser).map((item) => navigationDisplayLabel(item.label)) : [];

  function permissionTemplates(user: UserManagementPayload["users"][number]) {
    const defaults = visiblePayload?.roleDefaults?.[user.role] || [];
    const build = (label: string, extra: string[]) => ({ label, permissions: Array.from(new Set([...defaults, ...extra])) });
    if (user.role === "direct") {
      return [
        build("角色默认", []),
        build("直营运营", ["dashboard", "order_analysis", "performance_analysis", "performance_revenue", "movement", "movement_analysis", "movement_inventory", "movement_warehouse", "movement_export", "stockup_workflow_view", "stockup_recommendations_view", "stockup_recommendations_manage", "stockup_execution_view", "production_view"]),
        build("备货跟单", ["stockup_workflow_view", "stockup_workflow_manage", "stockup_recommendations_view", "stockup_recommendations_manage", "stockup_execution_view", "stockup_execution_manage", "production_view"]),
        build("生产跟单", ["stockup_execution_view", "stockup_execution_manage", "production_view", "production_sync"]),
      ];
    }
    return [build("角色默认", [])];
  }

  function applyPermissionTemplate(permissions: string[]) {
    setPermissionDraft((current) => ({ ...current, enabled: permissions }));
  }

  React.useEffect(() => {
    void loadApplications();
    void fetchDomesticWarehouses()
      .then((data) => setDomesticWarehouseOptions(data.warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, country: "中国 · 国内成品仓" }))))
      .catch(() => setDomesticWarehouseOptions([]));
  }, []);

  async function loadApplications() {
    try {
      const payload = await fetchDistributorApplications();
      setApplicationPayload(payload);
    } catch {
      setApplicationPayload(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.role === "warehouse" && !form.warehouseIds.length) {
      setMessage("创建仓库操作员前，请至少绑定一个负责仓库。");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const { warehouseIds, ...accountForm } = form;
      const result = await createUser({
        ...accountForm,
        dataScopes: { countries: [], warehouseIds: form.role === "warehouse" ? warehouseIds : [], skus: [] },
      });
      setLocalPayload(result);
      let nextMessage = result.warning || "用户已创建。";
      if (sourceApplicationId) {
        try {
          const applicationResult = await updateDistributorApplicationStatus(sourceApplicationId, "approved");
          setApplicationPayload(applicationResult);
          setSourceApplicationId("");
          nextMessage = `${nextMessage} 对应分销申请已标记为已通过。`;
        } catch (statusError) {
          setSourceApplicationId("");
          nextMessage = `${nextMessage} 但分销申请状态更新失败：${statusError instanceof Error ? statusError.message : "请稍后手动标记"}`;
        }
      }
      setForm({ username: "", password: "", displayName: "", role: "distributor", warehouseIds: [], notificationTeamId: "", wecomUserId: "", mentionOnProgress: true });
      setMessage(nextMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建用户失败。");
    } finally {
      setSaving(false);
    }
  }

  function usernameFromApplication(application: DistributorApplicationPayload["applications"][number]) {
    const raw = application.phone || application.wechat || application.email.split("@")[0] || application.contactName || application.companyName;
    const normalized = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 32);
    return normalized || `partner${Date.now().toString(36)}`;
  }

  function fillUserFromApplication(application: DistributorApplicationPayload["applications"][number]) {
    setForm({
      username: usernameFromApplication(application),
      password: "",
      displayName: application.companyName || application.contactName,
      role: "distributor",
      warehouseIds: [],
      notificationTeamId: "",
      wecomUserId: "",
      mentionOnProgress: true,
    });
    setSourceApplicationId(application.id);
    setMessage("已带入创建账号表单，请填写初始密码后创建。");
    window.setTimeout(() => document.getElementById("create-user-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  async function handleStatusChange(userId: string, status: "active" | "disabled") {
    setActionUserId(userId);
    setMessage("");
    try {
      const result = await updateUserStatus(userId, status);
      setLocalPayload(result);
      setMessage(result.warning || (status === "disabled" ? "用户已停用。" : "用户已启用。"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新用户状态失败。");
    } finally {
      setActionUserId("");
    }
  }

  function openPermissionEditor(user: UserManagementPayload["users"][number]) {
    if (editingUserId === user.id) {
      setEditingUserId("");
      return;
    }
    setEditingUserId(user.id);
    setPermissionDraft({
      enabled: [...(user.permissions || [])],
      countries: (user.dataScopes?.countries || []).join(", "),
      warehouseIds: [...(user.dataScopes?.warehouseIds || [])],
      skus: (user.dataScopes?.skus || []).join(", "),
      notificationTeamId: user.notificationTeamId || "",
      wecomUserId: user.wecomUserId || "",
      mentionOnProgress: user.mentionOnProgress !== false,
    });
    setMessage("");
  }

  function togglePermission(permission: string) {
    setPermissionDraft((current) => ({
      ...current,
      enabled: current.enabled.includes(permission)
        ? current.enabled.filter((item) => item !== permission)
        : [...current.enabled, permission],
    }));
  }

  function parseScopeInput(value: string) {
    return Array.from(new Set(value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean)));
  }

  function toggleCreateWarehouse(warehouseId: string) {
    setForm((current) => ({
      ...current,
      warehouseIds: current.warehouseIds.includes(warehouseId)
        ? current.warehouseIds.filter((item) => item !== warehouseId)
        : [...current.warehouseIds, warehouseId],
    }));
  }

  function togglePermissionWarehouse(warehouseId: string) {
    setPermissionDraft((current) => ({
      ...current,
      warehouseIds: current.warehouseIds.includes(warehouseId)
        ? current.warehouseIds.filter((item) => item !== warehouseId)
        : [...current.warehouseIds, warehouseId],
    }));
  }

  function warehouseScopeLabel(user: UserManagementPayload["users"][number]) {
    const warehouseIds = user.dataScopes?.warehouseIds || [];
    if (user.role === "warehouse" && !warehouseIds.length) return "未绑定仓库 · 当前不可查看工单";
    if (!warehouseIds.length) return "数据范围：全部";
    const names = warehouseIds.map((warehouseId) => warehouseOptions.find((warehouse) => warehouse.id === warehouseId)?.name || warehouseId);
    return `负责仓库：${names.join("、")}`;
  }

  async function savePermissionEditor(user: UserManagementPayload["users"][number]) {
    if (user.role === "warehouse" && !permissionDraft.warehouseIds.length) {
      setMessage("仓库操作员必须至少绑定一个仓库，未绑定时不能保存。");
      return;
    }
    const defaults = visiblePayload?.roleDefaults?.[user.role] || [];
    const required = user.role === "admin" ? (visiblePayload?.hardRules?.adminRequired || []) : [];
    const denied = user.role === "direct"
      ? (visiblePayload?.hardRules?.directDenied || [])
      : user.role === "warehouse"
        ? (visiblePayload?.hardRules?.warehouseDenied || [])
      : user.role === "distributor"
        ? (visiblePayload?.hardRules?.distributorDenied || [])
        : user.role === "guest"
          ? (visiblePayload?.hardRules?.guestDenied || [])
          : [];
    const configurablePermissions = new Set(permissionCatalog.map((permission) => permission.key));
    const enabled = permissionDraft.enabled.filter((permission) => configurablePermissions.has(permission) && !denied.includes(permission));
    for (const permission of required) {
      if (!enabled.includes(permission)) enabled.push(permission);
    }
    const permissionOverrides = {
      allow: enabled.filter((permission) => !defaults.includes(permission)),
      deny: defaults.filter((permission) => !enabled.includes(permission)),
    };
    setActionUserId(user.id);
    setMessage("");
    try {
      const permissionResult = await updateUserPermissions(user.id, {
        permissionOverrides,
        dataScopes: {
          countries: parseScopeInput(permissionDraft.countries),
          warehouseIds: permissionDraft.warehouseIds,
          skus: parseScopeInput(permissionDraft.skus),
        },
      });
      const result = user.role === "warehouse"
        ? permissionResult
        : await updateUserNotificationProfile(user.id, {
          notificationTeamId: permissionDraft.notificationTeamId,
          wecomUserId: permissionDraft.wecomUserId,
          mentionOnProgress: permissionDraft.mentionOnProgress,
        });
      setLocalPayload(result);
      setEditingUserId("");
      setMessage(`已保存 ${user.displayName || user.username} 的权限；新请求立即生效。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存用户权限失败。");
    } finally {
      setActionUserId("");
    }
  }

  async function handleDeleteUser(userId: string) {
    const user = visibleUsers.find((item) => item.id === userId);
    const confirmed = await confirm({
      title: `删除用户「${user?.displayName || user?.username || userId}」`,
      body: "删除后该账号将无法登录系统。",
      confirmText: "删除用户",
      tone: "danger",
      details: [`账号：${user?.username || userId}`, `角色：${user?.roleLabel || "未识别"}`],
    });
    if (!confirmed) return;
    setActionUserId(userId);
    setMessage("");
    try {
      const result = await deleteUser(userId);
      setLocalPayload(result);
      setMessage(result.warning || "用户已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除用户失败。");
    } finally {
      setActionUserId("");
    }
  }

  async function handleApplicationStatus(applicationId: string, status: "pending" | "contacted" | "approved" | "rejected") {
    setActionApplicationId(applicationId);
    setMessage("");
    try {
      const result = await updateDistributorApplicationStatus(applicationId, status);
      setApplicationPayload(result);
      setMessage("分销申请状态已更新。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "分销申请状态更新失败。");
    } finally {
      setActionApplicationId("");
    }
  }

  return (
    <main className="movement-page">
      <section className="library-hero movement-hero">
        <div>
          <p className="eyebrow">User Access</p>
          <h2>用户管理</h2>
          <p>
            用户账号和角色由管理员统一维护。这里用于查看当前可登录账号，不在系统里展示或修改密码。
          </p>
          <div className="source-row">
            <span className={`status-pill ${userPayload?.syncedAt ? "good" : "warning"}`}>
            {visiblePayload?.syncedAt ? "本地用户库已读取" : "等待读取本地用户库"}
            </span>
            <span>{visiblePayload?.syncedAt ? new Date(visiblePayload.syncedAt).toLocaleString("zh-CN") : "登录后自动读取"}</span>
          </div>
        </div>
      </section>

      <section className="metric-strip movement-metrics">
        <Metric title="用户总数" value={formatNumber(visiblePayload?.counts.users ?? 0)} note="本地库为准，创建后同步系统" icon={Lock} tone="blue" />
        <Metric title="管理员" value={formatNumber(visiblePayload?.counts.admin ?? 0)} note="可查看订单、动销、备货和用户管理" icon={ShieldCheck} tone="green" />
        <Metric title="直营运营" value={formatNumber(visiblePayload?.counts.direct ?? 0)} note="看产品、直营价、库存和素材资质" icon={ShoppingBag} tone="orange" />
        <Metric title="仓库操作员" value={formatNumber(visiblePayload?.counts.warehouse ?? 0)} note="处理售后、补发面单与仓库工单" icon={Truck} tone="blue" />
        <Metric title="分销商" value={formatNumber(visiblePayload?.counts.distributor ?? 0)} note="仅看产品、分销价、素材和资质" icon={ShoppingBag} tone="red" />
      </section>

      <section className="panel distributor-application-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Partner Requests</p>
            <h2>分销账号申请</h2>
          </div>
          <span className={`status-pill ${pendingApplications.length ? "warning" : "good"}`}>
            {pendingApplications.length ? `${formatNumber(pendingApplications.length)} 条待处理` : "暂无待处理"}
          </span>
        </div>
        <div className="distributor-application-list">
          {applications.length ? applications.map((application) => (
            <article className="distributor-application-item" key={application.id}>
              <div>
                <strong>{application.companyName}</strong>
                <span>{application.contactName} · {application.market || "未填写市场"}</span>
                <small>{[application.phone, application.wechat, application.email].filter(Boolean).join(" / ") || "未填写联系方式"}</small>
                {application.sourceSku ? <small>来源 SKU：{application.sourceSku}</small> : null}
                {application.note ? <small>{application.note}</small> : null}
              </div>
              <span className={`status-pill ${application.status === "pending" ? "warning" : application.status === "approved" ? "good" : application.status === "rejected" ? "danger" : "muted"}`}>
                {application.status === "pending" ? "待处理" : application.status === "contacted" ? "已联系" : application.status === "approved" ? "已通过" : application.status === "rejected" ? "已拒绝" : application.status}
              </span>
              <div className="distributor-application-actions">
                <button className="sync-button compact-button" type="button" disabled={actionApplicationId === application.id} onClick={() => fillUserFromApplication(application)}>
                  <Plus size={14} />
                  带入建账号
                </button>
                <button className="ghost-button compact-button" type="button" disabled={actionApplicationId === application.id} onClick={() => handleApplicationStatus(application.id, "contacted")}>已联系</button>
                <button className="ghost-button compact-button" type="button" disabled={actionApplicationId === application.id} onClick={() => handleApplicationStatus(application.id, "approved")}>通过</button>
                <button className="ghost-button compact-button danger-button" type="button" disabled={actionApplicationId === application.id} onClick={() => handleApplicationStatus(application.id, "rejected")}>拒绝</button>
              </div>
            </article>
          )) : (
            <div className="stockup-empty">暂无分销账号申请。游客可从产品库横幅或锁定价格处提交申请。</div>
          )}
        </div>
      </section>

      <section className="panel warehouse-auth-form" id="create-user-form">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Create Account</p>
            <h2>创建用户</h2>
          </div>
          {sourceApplicationId ? <span className="status-pill warning">来自分销申请</span> : null}
        </div>
        <form onSubmit={submit}>
          <label>
            <span>账号</span>
            <input value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))} placeholder="登录账号" />
          </label>
          <label>
            <span>姓名</span>
            <input value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} placeholder="显示名称" />
          </label>
          <label>
            <span>密码</span>
            <input value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} placeholder="初始密码" type="password" />
          </label>
          <label>
            <span>角色</span>
            <select value={form.role} onChange={(event) => {
              const role = event.target.value as "distributor" | "direct" | "warehouse" | "admin";
              setForm((current) => ({ ...current, role, warehouseIds: role === "warehouse" ? current.warehouseIds : [] }));
            }}>
              <option value="distributor">分销商</option>
              <option value="direct">直营运营</option>
              <option value="warehouse">仓库操作员</option>
              <option value="admin">管理员</option>
            </select>
          </label>
          {form.role === "warehouse" ? (
            <fieldset className="warehouse-account-scope warehouse-auth-wide">
              <legend>负责仓库 *</legend>
              <p>账号登录后，只能查看和处理所勾选仓库的售后单、面单与仓库工单。</p>
              <div className="warehouse-account-options">
                {warehouseOptions.map((warehouse) => (
                  <label className={form.warehouseIds.includes(warehouse.id) ? "selected" : ""} key={warehouse.id}>
                    <input type="checkbox" checked={form.warehouseIds.includes(warehouse.id)} onChange={() => toggleCreateWarehouse(warehouse.id)} />
                    <span><strong>{warehouse.name}</strong><small>{warehouse.country || "未配置国家"}</small></span>
                  </label>
                ))}
                {!warehouseOptions.length ? <div className="warehouse-account-empty">暂无可绑定仓库，请先到“仓库授权”新增仓库。</div> : null}
              </div>
            </fieldset>
          ) : (
            <>
              <label>
                <span>默认项目通知群</span>
                <select value={form.notificationTeamId} onChange={(event) => setForm((current) => ({ ...current, notificationTeamId: event.target.value }))}>
                  <option value="">全局运营群（兜底）</option>
                  {projectTeams.filter((team) => team.enabled).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </label>
              <label>
                <span>企业微信 UserID</span>
                <input value={form.wecomUserId} onChange={(event) => setForm((current) => ({ ...current, wecomUserId: event.target.value }))} placeholder="用于在项目群内 @本人" />
              </label>
              <label className="wecom-inline-check">
                <input type="checkbox" checked={form.mentionOnProgress} onChange={(event) => setForm((current) => ({ ...current, mentionOnProgress: event.target.checked }))} />
                <span>仓库更新处理进度时 @该用户</span>
              </label>
            </>
          )}
          <div className="warehouse-auth-actions">
            <button className="sync-button" type="submit" disabled={saving}>
              <Lock size={16} />
              {saving ? "创建中" : "创建并同步系统"}
            </button>
          </div>
        </form>
        {message ? <div className={`notice ${message.includes("失败") || message.includes("未同步") ? "warning" : ""}`}>{message}</div> : null}
      </section>

      <section className="panel stockup-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Accounts</p>
            <h2>账号列表</h2>
          </div>
          <span className="status-pill muted">{formatNumber(visibleUsers.length)} 个账号</span>
        </div>
        <div className="stockup-table">
          <div className="stockup-row stockup-head user-row">
            <span>账号</span>
            <span>姓名</span>
            <span>角色</span>
            <span>状态</span>
            <span>权限说明</span>
            <span>操作</span>
          </div>
          {visibleUsers.length ? visibleUsers.map((user) => (
            <React.Fragment key={user.id || user.username}>
              <article className={`stockup-row user-row ${editingUserId === user.id ? "editing" : ""}`}>
                <strong>{user.username}</strong>
                <span>{user.displayName || "-"}</span>
                <span className={`status-pill ${user.role === "admin" ? "good" : user.role === "direct" ? "warning" : "muted"}`}>{user.roleLabel}</span>
                <span className={`status-pill ${user.status === "disabled" ? "danger" : "good"}`}>{user.statusLabel || (user.status === "disabled" ? "停用" : "启用")}</span>
                <span className="user-permission-summary">
                  <strong>{user.permissions?.length || 0} 项有效权限</strong>
                  <small>{warehouseScopeLabel(user)}</small>
                  {user.role !== "warehouse" ? <small>通知群：{projectTeams.find((team) => team.id === user.notificationTeamId)?.name || "全局运营群"}{user.wecomUserId ? " · 可@本人" : " · 未配UserID"}</small> : null}
                </span>
                <span className="user-actions">
                  <button type="button" className="sync-button compact-button" disabled={actionUserId === user.id} onClick={() => openPermissionEditor(user)}>
                    <ShieldCheck size={14} />
                    {editingUserId === user.id ? "收起" : "配置权限"}
                  </button>
                  <button
                    type="button"
                    className="ghost-button"
                    disabled={actionUserId === user.id}
                    onClick={() => handleStatusChange(user.id, user.status === "disabled" ? "active" : "disabled")}
                  >
                    {user.status === "disabled" ? "启用" : "停用"}
                  </button>
                  <button
                    type="button"
                    className="ghost-button danger-button"
                    disabled={actionUserId === user.id}
                    onClick={() => handleDeleteUser(user.id)}
                  >
                    删除
                  </button>
                </span>
              </article>
              {editingUserId === user.id ? (
                <section className="permission-editor" aria-label={`配置 ${user.displayName || user.username} 的权限`}>
                  <div className="permission-editor-heading">
                    <div>
                      <p className="eyebrow">Access Control</p>
                      <h3>{user.displayName || user.username} · 权限控制台</h3>
                      <span>以“{user.roleLabel}”模板为基础，只保存该账号的差异项。</span>
                    </div>
                    <span className="status-pill warning">当前选择 {permissionDraft.enabled.length} 项</span>
                  </div>

                  <div className="stockup-plan-actions" aria-label="权限模板">
                    <span className="status-pill muted">快捷模板</span>
                    {permissionTemplates(user).map((template) => (
                      <button className="ghost-button compact-button" type="button" key={template.label} onClick={() => applyPermissionTemplate(template.permissions)}>{template.label}</button>
                    ))}
                  </div>

                  <div className="permission-groups">
                    {Array.from(new Set(permissionCatalog.map((item) => item.group))).map((group) => (
                      <fieldset className="permission-group" key={group}>
                        <legend>{group}</legend>
                        {permissionCatalog.filter((item) => item.group === group).map((permission) => {
                          const hardDenied = (
                            user.role === "direct" ? (visiblePayload?.hardRules?.directDenied || [])
                              : user.role === "warehouse" ? (visiblePayload?.hardRules?.warehouseDenied || [])
                              : user.role === "distributor" ? (visiblePayload?.hardRules?.distributorDenied || [])
                                : user.role === "guest" ? (visiblePayload?.hardRules?.guestDenied || [])
                                  : []
                          ).includes(permission.key);
                          const required = user.role === "admin" && (visiblePayload?.hardRules?.adminRequired || []).includes(permission.key);
                          const checked = required || (!hardDenied && permissionDraft.enabled.includes(permission.key));
                          const permissionKind = /(_manage|_sync|_run)$/.test(permission.key) || ["movement_export", "ozon_order_push"].includes(permission.key) ? "操作权限" : "查看权限";
                          return (
                            <label className={`permission-toggle ${hardDenied ? "locked" : ""}`} key={permission.key}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={hardDenied || required}
                                onChange={() => togglePermission(permission.key)}
                              />
                              <span>
                                <strong>{permission.label}</strong>
                                <small>{hardDenied
                                  ? permission.key === "direct_price" ? "分销商系统禁区" : permission.key === "users" ? "仅管理员可用" : "系统禁区"
                                  : required ? `管理员必需 · ${permissionKind}` : checked ? `已允许 · ${permissionKind}` : `未允许 · ${permissionKind}`}</small>
                              </span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ))}
                  </div>

                  <div className="permission-guardrail">
                    <ShieldCheck size={18} />
                    <span><strong>授权后可见菜单：</strong>{permissionPreviewMenus.length ? permissionPreviewMenus.join("、") : "无"}。查看权限只开放页面和数据，操作权限才允许提交、同步或修改。</span>
                  </div>

                  <div className="permission-scope-grid">
                    <label>
                      <span>国家范围</span>
                      <textarea value={permissionDraft.countries} onChange={(event) => setPermissionDraft((current) => ({ ...current, countries: event.target.value }))} placeholder="留空代表全部；多个用逗号分隔，如：印度尼西亚, 马来西亚" />
                    </label>
                    <label>
                      <span>SKU 范围</span>
                      <textarea value={permissionDraft.skus} onChange={(event) => setPermissionDraft((current) => ({ ...current, skus: event.target.value }))} placeholder="留空代表全部；多个 SKU 用逗号或换行分隔" />
                    </label>
                    <fieldset className="permission-warehouse-scope">
                      <legend>{user.role === "warehouse" ? "可处理仓库 *" : "仓库范围"}</legend>
                      <p>{user.role === "warehouse" ? "该账号只能查看、受理和更新所选仓库的售后单与仓库工单。" : "留空代表全部仓库；选择后仅允许访问指定仓库的数据。"}</p>
                      <div className="warehouse-account-options compact">
                        {warehouseOptions.map((warehouse) => (
                          <label className={permissionDraft.warehouseIds.includes(warehouse.id) ? "selected" : ""} key={warehouse.id}>
                            <input type="checkbox" checked={permissionDraft.warehouseIds.includes(warehouse.id)} onChange={() => togglePermissionWarehouse(warehouse.id)} />
                            <span><strong>{warehouse.name}</strong><small>{warehouse.country || "未配置国家"}</small></span>
                          </label>
                        ))}
                        {!warehouseOptions.length ? <div className="warehouse-account-empty">暂无可绑定仓库，请先到“仓库授权”新增仓库。</div> : null}
                      </div>
                      {permissionDraft.warehouseIds.some((warehouseId) => !warehouseOptions.some((warehouse) => warehouse.id === warehouseId)) ? (
                        <div className="warehouse-account-warning">账号含有已移除的仓库绑定，请重新选择并保存。</div>
                      ) : null}
                    </fieldset>
                  </div>

                  {user.role !== "warehouse" ? <div className="notification-profile-grid">
                    <div className="notification-profile-copy">
                      <p className="eyebrow">Project Notification</p>
                      <h4>项目群通知身份</h4>
                      <span>这里决定该用户新提交工单的默认通知群；提报时仍可为单次工单临时切换。</span>
                    </div>
                    <label>
                      <span>默认项目团队</span>
                      <select value={permissionDraft.notificationTeamId} onChange={(event) => setPermissionDraft((current) => ({ ...current, notificationTeamId: event.target.value }))}>
                        <option value="">全局运营群（兜底）</option>
                        {projectTeams.filter((team) => team.enabled).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                      </select>
                    </label>
                    <label>
                      <span>企业微信 UserID</span>
                      <input value={permissionDraft.wecomUserId} onChange={(event) => setPermissionDraft((current) => ({ ...current, wecomUserId: event.target.value }))} placeholder="例如：zhangsan_01" />
                    </label>
                    <label className="wecom-inline-check">
                      <input type="checkbox" checked={permissionDraft.mentionOnProgress} onChange={(event) => setPermissionDraft((current) => ({ ...current, mentionOnProgress: event.target.checked }))} />
                      <span>仓库更新工单时在项目群 @本人</span>
                    </label>
                  </div> : null}

                  <div className="permission-guardrail">
                    <ShieldCheck size={18} />
                    <span>{user.role === "warehouse" ? "仓库账号必须绑定至少一个仓库；系统会在列表、详情、附件和状态更新接口中同时校验仓库范围，避免不同仓库之间串单。" : "直营运营默认仅开放妙手订单别名匹配，AI 上架、自动运单和连接配置需逐项授权；分销商、游客及仓库账号不可获得妙手内部能力。关闭权限会同时隐藏入口并拒绝接口访问。"}</span>
                  </div>
                  <div className="permission-editor-actions">
                    <button className="ghost-button" type="button" onClick={() => setEditingUserId("")}>取消</button>
                    <button className="sync-button" type="button" disabled={actionUserId === user.id} onClick={() => savePermissionEditor(user)}>
                      <ShieldCheck size={15} />
                      {actionUserId === user.id ? "保存中" : "保存权限与通知设置"}
                    </button>
                  </div>
                </section>
              ) : null}
            </React.Fragment>
          )) : (
            <div className="stockup-empty">暂无可显示用户。请确认系统账号数据可读取。</div>
          )}
        </div>
      </section>
    </main>
  );
}

type AccessManagedUser = UserManagementPayload["users"][number];

function UserAccessPreview({ user, scope, onClose }: { user: AccessManagedUser; scope: string; onClose: () => void }) {
  const { t } = useI18n();
  const titleId = React.useId();
  const dialog = React.useRef<HTMLDialogElement>(null);
  const disabled = user.status === "disabled";
  const menus = disabled ? [] : visibleNavItems(user);
  const directPages = disabled ? [] : authorizedNavItems(user, true).filter((item) => item.hidden);

  React.useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return <dialog className="access-preview-dialog" ref={dialog} aria-labelledby={titleId} onClose={onClose}>
    <header>
      <div>
        <h2 id={titleId}>可见页面与菜单</h2>
        <p>{user.displayName} · @{user.username} · {user.roleLabel}</p>
      </div>
      <button className="icon-button" type="button" aria-label="关闭权限预览" onClick={() => dialog.current?.close()} autoFocus><X size={18} /></button>
    </header>
    <div className="access-preview-body">
      {disabled ? <p className="notice warning">账号已停用，当前无法登录。</p> : <>
        <div className="access-preview-summary">
          <strong>已保存权限 · {menus.length} 个侧栏入口</strong>
          <span>数据范围 {scope === "全部数据" ? "按模块权限" : scope}</span>
        </div>
        <div className="access-preview-groups">
          {navSections.map((section) => {
            const items = menus.filter((item) => item.section === section.id);
            if (!items.length) return null;
            return <section key={section.id}>
              <h3>{t(section.label)}</h3>
              <ul>{items.map((item) => <li key={item.hash} className={item.childOf ? "is-child" : ""} title={item.hash}>
                <item.icon size={15} aria-hidden="true" />
                <span>{t(navigationDisplayLabel(item.label))}</span>
              </li>)}</ul>
            </section>;
          })}
        </div>
        {!menus.length ? <p className="stockup-empty">该账号暂无侧栏入口。</p> : null}
        {directPages.length ? <details className="access-preview-direct">
          <summary>可通过链接访问的页面 ({directPages.length})</summary>
          <ul>{directPages.map((item) => <li key={item.hash} title={item.hash}>{t(navigationDisplayLabel(item.label))}</li>)}</ul>
        </details> : null}
      </>}
    </div>
  </dialog>;
}
type RoleDraft = {
  baseUpdatedAt?: string;
  id: string;
  name: string;
  description: string;
  type: "admin" | "direct" | "warehouse" | "distributor";
  permissions: string[];
  system: boolean;
};

function UserNotificationTeamPicker({ teams, value, onChange, label }: {
  teams: NonNullable<UserManagementPayload["notificationTeams"]>;
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const current = teams.find(team => team.id === value);
  return <label><span>{label}</span><select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">全局运营群</option>
    {teams.filter(team => team.enabled).map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
    {value && !current?.enabled && <option value={value} disabled>{current?.name || "原项目团队"}（不可用）</option>}
  </select></label>;
}

function UserManagement({ userPayload, currentUserId, warehousePayload, canManageShopAccess, isAdmin, watermarkEnabled, onWatermarkChange, onUserRenamed }: {
  userPayload: UserManagementPayload | null;
  currentUserId: string;
  warehousePayload: WarehousePayload | null;
  canManageShopAccess: boolean;
  isAdmin: boolean;
  watermarkEnabled: boolean;
  onWatermarkChange: (enabled: boolean) => void;
  onUserRenamed: (user: AuthUser) => void;
}) {
  const confirm = useConfirm();
  const [workspace, setWorkspace] = React.useState<"users" | "roles" | "applications" | "org" | "partners" | "directory" | "inspect" | "projects" | "risks">("users");
  function selectWorkspace(next: typeof workspace) {
    setWorkspace(next);
    window.location.hash = next==="users" ? "#users" : "#users?tab="+next;
  }
  useRouteTab("#users", ["users","roles","applications","inspect","org","partners","projects","risks","directory"],setWorkspace);
  const [focusPlan, focus] = React.useState("");
  const [riskRevision, refreshRisks] = React.useReducer((n:number)=>n+1,0);
  const [versionId, viewVersions] = React.useState("");
  const [localPayload, setLocalPayload] = React.useState<UserManagementPayload | null>(null);
  const [message, setMessage] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [actionUserId, setActionUserId] = React.useState("");
  const [actionRoleId, setActionRoleId] = React.useState("");
  const [userSearch, setUserSearch] = React.useState("");
  const [selectedAccountIds, setSelectedAccountIds] = React.useState(new Set<string>());
  const [batchRoleId, setBatchRoleId] = React.useState("");
  const [savingBatch, setSavingBatch] = React.useState(false);
  const [displayNameDraft, setDisplayNameDraft] = React.useState("");
  const [savingWatermark, setSavingWatermark] = React.useState(false);
  const [previewUserId, setPreviewUserId] = React.useState("");
  const [editingUserId, setEditingUserId] = React.useState("");
  const [editingRoleId, setEditingRoleId] = React.useState("");
  const [sourceApplicationId, setSourceApplicationId] = React.useState("");
  const [domesticWarehouseOptions, setDomesticWarehouseOptions] = React.useState<Array<{ id: string; name: string; country: string }>>([]);
  const [form, setForm] = React.useState({
    username: "",
    password: "",
    displayName: "",
    roleId: "",
    role: "distributor" as "distributor" | "direct" | "warehouse" | "admin",
    warehouseIds: [] as string[],
    notificationTeamId: "",
    wecomUserId: "",
    mentionOnProgress: true,
  });
  const [permissionDraft, setPermissionDraft] = React.useState({
    roleId: "",
    allow: [] as string[],
    deny: [] as string[],
    countries: "",
    warehouseIds: [] as string[],
    skus: "",
    notificationTeamId: "",
    wecomUserId: "",
    mentionOnProgress: true,
  });
  const [roleDraft, setRoleDraft] = React.useState<RoleDraft>({
    id: "",
    name: "",
    description: "",
    type: "direct",
    permissions: [],
    system: false,
  });

  const visiblePayload = localPayload || userPayload;
  const users = visiblePayload?.users || [];
  const roles = visiblePayload?.roles || [];
  const permissionCatalog = visiblePayload?.permissionCatalog || [];
  const searchTerms = userSearch.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filteredUsers = users.filter((user) => {
    const searchable = [user.username, user.displayName, user.roleLabel, user.roleTypeLabel].join(" ").normalize("NFKC").toLowerCase();
    return searchTerms.every((term) => searchable.includes(term));
  });
  const notificationTeams = visiblePayload?.notificationTeams || [];
  const selectedAccounts = users.filter(user => selectedAccountIds.has(user.id) && user.id !== currentUserId);
  const selectableFiltered = filteredUsers.filter(user => user.id !== currentUserId);
  const selectedFilteredCount = selectableFiltered.filter(user => selectedAccountIds.has(user.id)).length;
  const allFilteredSelected = selectableFiltered.length > 0 && selectedFilteredCount === selectableFiltered.length;
  const batchRole = roles.find(role => role.id === batchRoleId && role.status === "active");
  const previewUser = users.find((user) => user.id === previewUserId);
  const [profileId, openProfile] = React.useState("");
  const [orgRevision, refreshOrg] = React.useReducer((n: number) => n + 1, 0);
  const profile = users.find((user) => user.id === profileId);
  const editingUser = users.find((user) => user.id === editingUserId) || null;
  const selectedCreateRole = roles.find((role) => role.id === form.roleId) || null;
  const selectedEditRole = roles.find((role) => role.id === permissionDraft.roleId) || null;
  const warehouseOptions = React.useMemo(() => {
    const merged = new Map<string, { id: string; name: string; country: string }>();
    (warehousePayload?.warehouses || []).forEach((warehouse) => merged.set(warehouse.id, { id: warehouse.id, name: warehouse.name, country: warehouse.country }));
    domesticWarehouseOptions.forEach((warehouse) => merged.set(warehouse.id, warehouse));
    return [...merged.values()];
  }, [warehousePayload?.warehouses, domesticWarehouseOptions]);

  React.useEffect(() => {
    setLocalPayload(null);
  }, [userPayload]);

  React.useEffect(() => {
    void fetchDomesticWarehouses()
      .then((data) => setDomesticWarehouseOptions(data.warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, country: "中国 · 国内成品仓" }))))
      .catch(() => setDomesticWarehouseOptions([]));
  }, []);

  React.useEffect(() => {
    if (form.roleId || !roles.length) return;
    const defaultRole = roles.find((role) => role.id === "role-distributor" && role.status === "active") || roles.find((role) => role.status === "active" && !role.system);
    if (defaultRole) setForm((current) => ({ ...current, roleId: defaultRole.id, role: defaultRole.type }));
  }, [form.roleId, roles]);

  function hardDeniedForType(type: string) {
    if (type === "direct") return visiblePayload?.hardRules.directDenied || [];
    if (type === "warehouse") return visiblePayload?.hardRules.warehouseDenied || [];
    if (type === "distributor") return visiblePayload?.hardRules.distributorDenied || [];
    if (type === "guest") return visiblePayload?.hardRules.guestDenied || [];
    return [];
  }

  function roleTone(role: UserRoleDefinition) {
    if (role.system) return "good";
    if (role.type === "direct") return "warning";
    if (role.type === "warehouse") return "muted";
    return "danger";
  }

  function parseScopeInput(value: string) {
    return Array.from(new Set(value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean)));
  }

  function scopeSummary(user: AccessManagedUser) {
    const countries = user.dataScopes?.countries || [];
    const warehouseIds = user.dataScopes?.warehouseIds || [];
    const skus = user.dataScopes?.skus || [];
    if (!countries.length && !warehouseIds.length && !skus.length) return user.role === "warehouse" ? "未绑定仓库 · 当前无数据" : "全部数据";
    const parts = [];
    if (countries.length) parts.push(`${countries.length} 个国家`);
    if (warehouseIds.length) parts.push(`${warehouseIds.length} 个仓库`);
    if (skus.length) parts.push(`${skus.length} 个 SKU`);
    return parts.join(" × ");
  }

  function permissionsForPreview(role: UserRoleDefinition | null, allow: string[], deny: string[]) {
    const effective = new Set(role?.permissions || []);
    allow.forEach((permission) => effective.add(permission));
    const implications: Array<[string, string]> = [
      ["inventory_snapshot_manage", "inventory_snapshots"], ["inventory_value_manage", "inventory_value"],
      ["inventory_value_month_close", "inventory_value"],
      ["order_analysis_manage", "order_analysis"], ["performance_manage", "performance_analysis"],
      ["stockup_workflow_manage", "stockup_workflow_view"], ["stockup_recommendations_manage", "stockup_recommendations_view"],
      ["stockup_execution_manage", "stockup_execution_view"], ["container_loading_manage", "container_loading_view"],
      ["container_loading_confirm", "container_loading_view"], ["production_sync", "production_view"],
      ["domestic_inventory_receive", "domestic_inventory_view"], ["domestic_inventory_issue", "domestic_inventory_view"],
      ["domestic_inventory_transfer", "domestic_inventory_view"], ["domestic_inventory_adjust", "domestic_inventory_view"],
      ["domestic_inventory_manage", "domestic_inventory_view"], ["collaboration_task_publish", "collaboration_task_view"],
    ];
    implications.forEach(([operation, view]) => { if (effective.has(operation)) effective.add(view); });
    deny.forEach((permission) => effective.delete(permission));
    hardDeniedForType(role?.type || "guest").forEach((permission) => effective.delete(permission));
    if (role?.type === "admin") (visiblePayload?.hardRules.adminRequired || []).forEach((permission) => effective.add(permission));
    return permissionCatalog.map((permission) => permission.key).filter((permission) => effective.has(permission));
  }

  const userPreviewPermissions = permissionsForPreview(selectedEditRole, permissionDraft.allow, permissionDraft.deny);
  const userPreview = editingUser ? {
    ...editingUser,
    role: selectedEditRole?.type || editingUser.role,
    permissions: userPreviewPermissions,
    permissionOverrides: { allow: permissionDraft.allow, deny: permissionDraft.deny },
  } : null;
  const userPreviewMenus = userPreview ? visibleNavItems(userPreview).map((item) => navigationDisplayLabel(item.label)) : [];
  const rolePreviewMenus = visibleNavItems({ role: roleDraft.type, roleLabel: roleDraft.name, permissions: roleDraft.permissions }).map((item) => navigationDisplayLabel(item.label));

  function resetCreateForm() {
    const defaultRole = roles.find((role) => role.id === "role-distributor" && role.status === "active") || roles.find((role) => role.status === "active" && !role.system);
    setForm({
      username: "",
      password: "",
      displayName: "",
      roleId: defaultRole?.id || "",
      role: defaultRole?.type || "distributor",
      warehouseIds: [],
      notificationTeamId: "",
      wecomUserId: "",
      mentionOnProgress: true,
    });
  }

  async function submitUser(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedCreateRole) {
      setMessage("请先选择一个启用中的角色。");
      return;
    }
    if (selectedCreateRole.type === "warehouse" && !form.warehouseIds.length) {
      setMessage("仓库协作方账号必须至少绑定一个负责仓库。");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const source = sourceApplicationId
        ? (await fetchDistributorApplications()).applications.find((application) => application.id === sourceApplicationId)
        : undefined;
      if (sourceApplicationId && (!source || !["pending", "contacted"].includes(source.status))) {
        throw new Error("申请已处理，请从分销申请列表重新选择。");
      }
      const result = await createUser({
        username: form.username,
        password: form.password,
        displayName: form.displayName,
        roleId: selectedCreateRole.id,
        role: selectedCreateRole.type,
        dataScopes: { countries: [], warehouseIds: selectedCreateRole.type === "warehouse" ? form.warehouseIds : [], skus: [] },
        notificationTeamId: form.notificationTeamId,
        wecomUserId: form.wecomUserId,
        mentionOnProgress: form.mentionOnProgress,
      });
      setLocalPayload(result);
      let nextMessage = result.warning || `用户已创建并分配“${selectedCreateRole.name}”角色。`;
      if (source) {
        try {
          await updateDistributorApplicationStatus(source.id, "approved", { expectedStatus: source.status });
          nextMessage += " 对应分销申请已标记为通过。";
        } catch (error) {
          nextMessage += ` 但申请状态更新失败：${error instanceof Error ? error.message : "请手动处理"}`;
        }
      }
      setSourceApplicationId("");
      resetCreateForm();
      setMessage(nextMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建用户失败。");
    } finally {
      setSaving(false);
    }
  }

  function fillUserFromApplication(application: DistributorApplicationPayload["applications"][number]) {
    const distributorRole = roles.find((role) => role.type === "distributor" && role.status === "active");
    const raw = application.phone || application.wechat || application.email.split("@")[0] || application.contactName || application.companyName;
    const username = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 32) || `partner${Date.now().toString(36)}`;
    selectWorkspace("users");
    setForm({
      username,
      password: "",
      displayName: application.companyName || application.contactName,
      roleId: distributorRole?.id || "",
      role: distributorRole?.type || "distributor",
      warehouseIds: [],
      notificationTeamId: "",
      wecomUserId: "",
      mentionOnProgress: true,
    });
    setSourceApplicationId(application.id);
    setMessage("已带入申请资料，请设置初始密码后创建账号。");
    window.setTimeout(() => document.getElementById("create-user-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  const [roleSearch, setRoleSearch] = React.useState("");
  const [reviewError, setReviewError] = React.useState("");
  const [impact, setImpact] = React.useState<{ draft: RoleDraft; review: RoleReview }>();
  const [heldDraft, holdDraft] = React.useState<RoleDraft>();
  const roleOptions = permissionCatalog.filter(item =>
    [item.group, item.label, item.key].join(" ").toLowerCase().includes(roleSearch.trim().toLowerCase()));
  function openRoleEditor(role?: UserRoleDefinition, copy = false) {
    setRoleSearch("");
    setReviewError("");
    setImpact(undefined);
    if (!role) {
      setEditingRoleId("new");
      setRoleDraft({ id: "", name: "", description: "", type: "direct", permissions: [], system: false });
    } else {
      setEditingRoleId(copy ? "new" : role.id);
      setRoleDraft({
        id: copy ? "" : role.id,
        baseUpdatedAt: copy ? undefined : role.updatedAt,
        name: copy ? `${role.name} 副本` : role.name,
        description: role.description,
        type: role.type,
        permissions: [...role.permissions],
        system: copy ? false : role.system,
      });
    }
    setMessage("");
  }

  function toggleRolePermission(permission: string) {
    if (roleDraft.system || hardDeniedForType(roleDraft.type).includes(permission)) return;
    setRoleDraft((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  }

  async function previewRoleEditor() {
    setReviewError("");
    setActionRoleId(roleDraft.id || "new");
    try {
      const review = await reviewRole(roleDraft);
      setImpact({ draft: roleDraft, review });
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : "无法生成预览");
    } finally {
      setActionRoleId("");
    }
  }

  async function saveRoleEditor() {
    if (!impact || impact.draft !== roleDraft || actionRoleId) return;
    const input = { name: roleDraft.name, description: roleDraft.description, permissions: roleDraft.permissions,
      reviewToken: impact.review.reviewToken, baseUpdatedAt: roleDraft.baseUpdatedAt };
    setActionRoleId(roleDraft.id || "new");
    setMessage("");
    try {
      const result = roleDraft.id
        ? await updateRole(roleDraft.id, input)
        : await createRole({ ...input, type: roleDraft.type === "admin" ? "direct" : roleDraft.type });
      setLocalPayload(result);
      setEditingRoleId("");
      if (heldDraft === roleDraft) holdDraft(undefined);
      setMessage(`角色“${result.role.name}”已保存，所属用户的新请求立即按新模板生效。`);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "保存角色失败。");
    } finally {
      setImpact(undefined);
      setActionRoleId("");
    }
  }

  async function handleDeleteRole(role: UserRoleDefinition) {
    const confirmed = await confirm({
      title: `删除角色「${role.name}」`,
      body: "只有没有成员的非系统角色可以删除。删除后不能恢复。",
      confirmText: "删除角色",
      tone: "danger",
      details: [`安全类型：${role.typeLabel}`, `当前成员：${role.memberCount} 人`, `默认权限：${role.permissions.length} 项`],
    });
    if (!confirmed) return;
    setActionRoleId(role.id);
    setMessage("");
    try {
      const result = await deleteRole(role.id);
      setLocalPayload(result);
      if (editingRoleId === role.id) setEditingRoleId("");
      setMessage(`角色“${role.name}”已删除。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除角色失败。");
    } finally {
      setActionRoleId("");
    }
  }

  async function saveReportWatermark(enabled: boolean) {
    setSavingWatermark(true);
    setMessage("");
    try {
      const result = await updateReportWatermark(enabled);
      onWatermarkChange(result.enabled);
      setMessage(result.enabled ? "已开启关键报表水印。" : "已关闭关键报表水印。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存报表水印失败。");
    } finally {
      setSavingWatermark(false);
    }
  }

  async function saveDisplayName(event: React.FormEvent, user: AccessManagedUser) {
    event.preventDefault();
    const name = displayNameDraft.trim();
    if (!name || name === user.displayName) return;
    setActionUserId(user.id);
    setMessage("");
    try {
      const result = await updateUserDisplayName(user.id, name);
      setLocalPayload(result);
      setDisplayNameDraft(result.user.displayName || "");
      onUserRenamed(result.user);
      setMessage(`已保存 ${user.username} 的显示名称。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存显示名称失败。");
    } finally {
      setActionUserId("");
    }
  }

  function openPermissionEditor(user: AccessManagedUser) {
    setDisplayNameDraft(user.displayName || "");
    if (editingUserId === user.id) {
      setEditingUserId("");
      return;
    }
    setEditingUserId(user.id);
    setPermissionDraft({
      roleId: user.roleId || roles.find((role) => role.type === user.role)?.id || "",
      allow: [...(user.permissionOverrides?.allow || [])],
      deny: [...(user.permissionOverrides?.deny || [])],
      countries: (user.dataScopes?.countries || []).join(", "),
      warehouseIds: [...(user.dataScopes?.warehouseIds || [])],
      skus: (user.dataScopes?.skus || []).join(", "),
      notificationTeamId: user.notificationTeamId || "",
      wecomUserId: user.wecomUserId || "",
      mentionOnProgress: user.mentionOnProgress !== false,
    });
    setMessage("");
  }

  function toggleUserPermission(permission: string) {
    if (!selectedEditRole || hardDeniedForType(selectedEditRole.type).includes(permission)) return;
    if (permission === "shop_daily_view" && userPreview) {
      const enabled = canViewShopDaily(userPreview);
      setPermissionDraft((current) => ({
        ...current,
        allow: current.allow.filter((key) => key !== permission).concat(enabled ? [] : [permission]),
        deny: current.deny.filter((key) => key !== permission).concat(enabled ? [permission] : []),
      }));
      return;
    }
    const inherited = selectedEditRole.permissions.includes(permission);
    setPermissionDraft((current) => {
      if (inherited) {
        return {
          ...current,
          allow: current.allow.filter((item) => item !== permission),
          deny: current.deny.includes(permission) ? current.deny.filter((item) => item !== permission) : [...current.deny, permission],
        };
      }
      return {
        ...current,
        deny: current.deny.filter((item) => item !== permission),
        allow: current.allow.includes(permission) ? current.allow.filter((item) => item !== permission) : [...current.allow, permission],
      };
    });
  }

  function selectAccounts(ids: string[], checked: boolean) {
    const next = new Set(selectedAccountIds);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    if (next.size > 200) { setMessage("每批最多配置 200 个账号，请缩小搜索范围。"); return; }
    setSelectedAccountIds(next);
  }

  async function saveBatchRole() {
    if (!batchRole || !selectedAccounts.length || savingBatch) return;
    const roleId = batchRole.id;
    const members = selectedAccounts.map(user => ({ id: user.id, expectedRoleId: user.roleId || `role-${user.role}` }));
    const approved = await confirm({
      title: "批量调整用户角色",
      body: `为选中的 ${members.length} 个账号设置「${batchRole.name}」。保存后，角色权限立即生效，各账号继续使用自己的数据范围。`,
      details: selectedAccounts.slice(0, 8).map(user => `${user.displayName || user.username}（${user.username}）`)
        .concat(selectedAccounts.length > 8 ? [`另有 ${selectedAccounts.length - 8} 个所选账号`] : []),
      confirmText: "确认批量保存",
      tone: batchRole.type === "admin" ? "danger" : "warning",
    });
    if (!approved) return;
    setSavingBatch(true);
    setMessage("");
    try {
      const result = await updateUsersRole({ roleId, users: members });
      setLocalPayload(result);
      setSelectedAccountIds(new Set());
      setBatchRoleId("");
      setEditingUserId("");
      setMessage(`已更新 ${result.updatedCount} 个账号的角色。${result.unchangedCount ? `另有 ${result.unchangedCount} 个账号已使用该角色。` : ""}`);
    } catch (error) {
      setMessage(`批量配置失败。${error instanceof Error ? error.message : "请稍后重试。"}`);
    } finally { setSavingBatch(false); }
  }

  async function savePermissionEditor(user: AccessManagedUser) {
    if (!selectedEditRole) {
      setMessage("请选择一个启用中的角色。");
      return;
    }
    if (selectedEditRole.type === "warehouse" && !permissionDraft.warehouseIds.length) {
      setMessage("仓库协作方账号必须至少绑定一个仓库。");
      return;
    }
    const dataScopes = {
      countries: parseScopeInput(permissionDraft.countries),
      warehouseIds: permissionDraft.warehouseIds,
      skus: parseScopeInput(permissionDraft.skus),
    };
    const configurable = new Set(permissionCatalog.map((permission) => permission.key));
    const hardDenied = new Set(hardDeniedForType(selectedEditRole.type));
    const permissionOverrides = {
      allow: permissionDraft.allow.filter((permission) => configurable.has(permission) && !hardDenied.has(permission) && !selectedEditRole.permissions.includes(permission)),
      deny: permissionDraft.deny.filter((permission) => configurable.has(permission) && !hardDenied.has(permission)),
    };
    setActionUserId(user.id);
    setMessage("");
    try {
      let result: UserManagementPayload & { user: AuthUser };
      if (user.roleId !== selectedEditRole.id) {
        result = await updateUserRole(user.id, { roleId: selectedEditRole.id, dataScopes });
      } else {
        result = { ...(visiblePayload as UserManagementPayload), user };
      }
      result = await updateUserPermissions(user.id, { permissionOverrides, dataScopes });
      if (selectedEditRole.type !== "warehouse") {
        result = await updateUserNotificationProfile(user.id, {
          notificationTeamId: permissionDraft.notificationTeamId,
          wecomUserId: permissionDraft.wecomUserId,
          mentionOnProgress: permissionDraft.mentionOnProgress,
        });
      }
      setLocalPayload(result);
      setEditingUserId("");
      setMessage(`已保存 ${user.displayName || user.username} 的角色、特殊权限和数据范围；新请求立即生效。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存用户权限失败。");
    } finally {
      setActionUserId("");
    }
  }

  async function handleStatusChange(user: AccessManagedUser) {
    setActionUserId(user.id);
    setMessage("");
    try {
      const status = user.status === "disabled" ? "active" : "disabled";
      const result = await updateUserStatus(user.id, status);
      setLocalPayload(result);
      setMessage(status === "disabled" ? "用户已停用。" : "用户已启用。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新用户状态失败。");
    } finally {
      setActionUserId("");
    }
  }

  async function handleDeleteUser(user: AccessManagedUser) {
    const confirmed = await confirm({
      title: `删除用户「${user.displayName || user.username}」`,
      body: "删除后该账号将无法登录系统。",
      confirmText: "删除用户",
      tone: "danger",
      details: [`账号：${user.username}`, `主角色：${user.roleLabel}`],
    });
    if (!confirmed) return;
    setActionUserId(user.id);
    setMessage("");
    try {
      const result = await deleteUser(user.id);
      setLocalPayload(result);
      setMessage(result.warning || "用户已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除用户失败。");
    } finally {
      setActionUserId("");
    }
  }

  const restrictedUserCount = users.filter((user) => (user.dataScopes?.countries.length || user.dataScopes?.warehouseIds.length || user.dataScopes?.skus.length)).length;
  const activeRoleCount = roles.filter((role) => role.status === "active").length;

  return (
    <main className="movement-page access-admin-page">
      <section className="library-hero movement-hero access-admin-hero">
        <div>
          <p className="eyebrow">Identity & Access</p>
          <h2>用户与权限</h2>
          <p>角色定义岗位的通用能力，用户只保留少量特殊差异；数据范围独立控制实际可见记录。</p>
          <div className="source-row">
            <span className={`status-pill ${visiblePayload?.syncedAt ? "good" : "warning"}`}>{visiblePayload?.syncedAt ? "权限配置已读取" : "正在读取权限配置"}</span>
            <span>{visiblePayload?.syncedAt ? new Date(visiblePayload.syncedAt).toLocaleString("zh-CN") : "登录后自动读取"}</span>
          </div>
        </div>
        <div className="access-model-diagram" aria-label="权限计算顺序">
          <span>系统边界</span><i>→</i><span>主角色</span><i>→</i><span>个人加权</span><i>→</i><span>数据范围</span>
        </div>
      </section>

      <section className="metric-strip movement-metrics access-metrics">
        <Metric title="用户" value={formatNumber(users.length)} note={`${visiblePayload?.counts.active || 0} 个启用中`} icon={Lock} tone="blue" />
        <Metric title="角色模板" value={formatNumber(roles.length)} note={`${activeRoleCount} 个可分配`} icon={ShieldCheck} tone="green" />
        <Metric title="个人特权" value={formatNumber(users.filter((user) => user.permissionOverrides?.allow.length || user.permissionOverrides?.deny.length).length)} note="存在额外允许或单独禁止" icon={Settings} tone="orange" />
        <Metric title="受限数据范围" value={formatNumber(restrictedUserCount)} note="国家、仓库、SKU 至少一项受限" icon={Globe2} tone="red" />
      </section>

      {isAdmin ? <section className="panel report-watermark-settings">
        <div>
          <h2>关键报表水印</h2>
          <p>开启后，店铺日报、经营贡献及动销等报表会显示查看人的姓名、登录账号和北京时间。</p>
        </div>
        <label>
          <input type="checkbox" role="switch" aria-label="关键报表水印" checked={watermarkEnabled} disabled={savingWatermark} onChange={(event) => void saveReportWatermark(event.target.checked)} />
          <span>{savingWatermark ? "保存中…" : watermarkEnabled ? "已开启" : "已关闭"}</span>
        </label>
      </section> : null}

      <nav className="access-workspace-tabs" aria-label="用户权限管理工作区">
        <button type="button" className={workspace === "users" ? "active" : ""} onClick={() => selectWorkspace("users")}><Lock size={16} />用户账号<span>{users.length}</span></button>
        <button type="button" className={workspace === "roles" ? "active" : ""} onClick={() => selectWorkspace("roles")}><ShieldCheck size={16} />角色模板<span>{roles.length}</span></button>
        <button type="button" className={workspace === "inspect" ? "active" : ""} onClick={() => selectWorkspace("inspect")}><ShieldCheck size={16} />权限查询</button>
        <button type="button" className={workspace === "projects" ? "active" : ""} onClick={() => {focus("");selectWorkspace("projects")}}>项目权限</button>
        <RiskTab active={workspace==="risks"} revision={riskRevision} open={()=>selectWorkspace("risks")} />
        <button type="button" className={workspace === "org" ? "active" : ""} onClick={() => selectWorkspace("org")}><Network size={16} />组织架构</button>
        <button type="button" className={workspace === "partners" ? "active" : ""} onClick={()=>selectWorkspace("partners")}>外部组织</button>
        <button type="button" className={workspace === "directory" ? "active" : ""} onClick={() => selectWorkspace("directory")}>简道云成员</button>
        <button type="button" className={workspace === "applications" ? "active" : ""} onClick={() => selectWorkspace("applications")}><ClipboardList size={16} />分销申请</button>
      </nav>

      {previewUser ? <UserAccessPreview user={previewUser} scope={scopeSummary(previewUser)} onClose={() => setPreviewUserId("")} /> : null}
      {workspace !== "org" && message ? <div className={`notice access-global-notice ${/失败|不能|不存在|不能为空|必须/.test(message) ? "warning" : ""}`} role="status">{message}</div> : null}

      {profile && <UserProfile user={profile} catalog={permissionCatalog} warehouses={warehouseOptions}
        onClose={() => openProfile("")} onSaved={refreshOrg} />}
      {versionId && <RoleVersions id={versionId} catalog={permissionCatalog} close={() => viewVersions("")} save={result => {
        setLocalPayload(result);
        viewVersions("");
        if (editingRoleId === versionId) setEditingRoleId("");
        setMessage("角色已按历史模板保存为新版本，当前成员和个人例外保持不变。");
      }} />}
      {workspace === "risks" ? <RiskCenter revision={riskRevision} refresh={refreshRisks} plan={id=>{focus(id);setWorkspace("projects")}} profile={openProfile} org={()=>setWorkspace("org")} /> :
       workspace === "projects" ? <ProjectPermissions focusPlan={focusPlan} onChange={refreshRisks} /> : workspace === "inspect" ? (visiblePayload ? <AccessInspector payload={visiblePayload} openProfile={openProfile} /> : <p>正在读取账号…</p>) :
       workspace === "partners" ? <PartnersPanel catalog={permissionCatalog} onSaved={() => void fetchUsers().then(setLocalPayload).catch(() => setMessage("请刷新用户列表查看最新组织状态。"))} /> :
       workspace === "directory" ? <DirectoryPanel users={users} onProfile={openProfile} onSync={async () => setLocalPayload(await fetchUsers())} /> :
       workspace === "org" ? <OrganizationPanel revisionKey={orgRevision} onProfile={openProfile} userIds={users.map(u => u.id)} /> : workspace === "roles" ? (
        <>
          <section className="panel access-role-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">Role Library</p><h2>角色模板</h2><p>修改模板后，所有成员的新请求立即继承，无需逐个保存。</p></div>
              <button type="button" className="sync-button" onClick={() => openRoleEditor()}><Plus size={15} />新增角色</button>
            </div>
            {heldDraft && <div className="role-review-tools">
              <span>本页暂存 · {heldDraft.name || "未命名"}（刷新后清除）</span>
              <button type="button" className="ghost-button" onClick={() => {
                setRoleDraft(heldDraft); setEditingRoleId(heldDraft.id || "new"); setRoleSearch(""); setReviewError(""); setImpact(undefined);
              }}>恢复草稿</button>
              <button type="button" className="ghost-button" onClick={() => holdDraft(undefined)}>清除暂存</button>
            </div>}
            <div className="access-role-grid">
              {roles.map((role) => (
                <article className={`access-role-card ${editingRoleId === role.id ? "editing" : ""}`} key={role.id}>
                  <header><span className={`status-pill ${roleTone(role)}`}>{role.typeLabel}</span>{role.system ? <span className="access-system-mark">受保护</span> : null}</header>
                  <div><h3>{role.name}</h3><p>{role.description || "暂无角色说明"}</p></div>
                  <dl><div><dt>成员</dt><dd>{role.memberCount}</dd></div><div><dt>默认权限</dt><dd>{role.permissions.length}</dd></div><div><dt>状态</dt><dd>{role.status === "active" ? "启用" : "停用"}</dd></div></dl>
                  <footer>
                    <button type="button" className="ghost-button compact-button" onClick={() => openRoleEditor(role)}><Settings size={14} />编辑</button>
                    <button type="button" className="ghost-button compact-button" onClick={() => viewVersions(role.id)}>版本记录</button>
                    {!role.system ? <button type="button" className="ghost-button compact-button" onClick={() => openRoleEditor(role, true)}><Copy size={14} />复制</button> : null}
                    {!role.system ? <button type="button" className="ghost-button compact-button danger-button" disabled={actionRoleId === role.id || role.memberCount > 0} onClick={() => void handleDeleteRole(role)}><Trash2 size={14} />删除</button> : null}
                  </footer>
                </article>
              ))}
            </div>
          </section>

          {editingRoleId ? (
            <section className="permission-editor access-role-editor">
              <div className="permission-editor-heading">
                <div><p className="eyebrow">Role Builder</p><h3>{roleDraft.id ? `编辑 ${roleDraft.name}` : "创建角色模板"}</h3><span>角色只配置岗位共性权限；个别人员的差异请到用户账号中设置。</span></div>
                <span className="status-pill warning">{roleDraft.permissions.length} 项默认权限</span>
              </div>
              <div className="access-role-meta">
                <label><span>角色名称 *</span><input value={roleDraft.name} onChange={(event) => setRoleDraft((current) => ({ ...current, name: event.target.value }))} placeholder="例如：备货跟单" /></label>
                <label><span>安全类型</span><select value={roleDraft.type} disabled={Boolean(roleDraft.id)} onChange={(event) => setRoleDraft((current) => ({ ...current, type: event.target.value as RoleDraft["type"], permissions: [] }))}><option value="direct">内部员工</option><option value="warehouse">仓库协作方</option><option value="distributor">分销合作方</option>{roleDraft.system ? <option value="admin">系统管理员</option> : null}</select></label>
                <label className="wide-field"><span>角色说明</span><textarea value={roleDraft.description} onChange={(event) => setRoleDraft((current) => ({ ...current, description: event.target.value }))} placeholder="说明适用岗位和职责边界" /></label>
              </div>
              <div className="role-review-tools">
                <input type="search" aria-label="搜索角色权限" placeholder="搜索权限或模块" value={roleSearch} onChange={e=>setRoleSearch(e.target.value)} />
                <span>匹配 {roleOptions.length} 项 · 筛选不会清除已选项</span>
                <button className="ghost-button" type="button" onClick={()=>holdDraft(roleDraft)}>{heldDraft===roleDraft?"已暂存于本页":heldDraft?"覆盖本页暂存":"暂存草稿"}</button>
              </div>
              <div className="permission-groups">
                {Array.from(new Set(roleOptions.map((item) => item.group))).map((group) => (
                  <fieldset className="permission-group" key={group}>
                    <legend>{group}</legend>
                    {roleOptions.filter((item) => item.group === group).map((permission) => {
                      const locked = roleDraft.system || hardDeniedForType(roleDraft.type).includes(permission.key);
                      const checked = roleDraft.system || roleDraft.permissions.includes(permission.key);
                      return <label className={`permission-toggle ${locked && !checked ? "locked" : ""}`} key={permission.key}><input type="checkbox" checked={checked} disabled={locked} onChange={() => toggleRolePermission(permission.key)} /><span><strong>{permission.label}</strong><small>{roleDraft.system ? "系统管理员固有权限" : locked ? "该安全类型不可获得" : checked ? "角色默认授予" : "角色未授予"}</small></span></label>;
                    })}
                  </fieldset>
                ))}
              </div>
              <div className="permission-guardrail"><ShieldCheck size={18} /><span><strong>角色可见菜单：</strong>{rolePreviewMenus.length ? rolePreviewMenus.join("、") : "无"}。安全类型用于隔离内部、仓库与外部合作方，创建后不可修改。</span></div>
              {impact?.draft === roleDraft && <RoleImpact review={impact.review} catalog={permissionCatalog} busy={!!actionRoleId} onCancel={()=>setImpact(undefined)} onConfirm={()=>void saveRoleEditor()} />}
              {reviewError && <p role="alert" className="notice warning">{reviewError}</p>}
              <div className="permission-editor-actions"><button type="button" className="ghost-button" onClick={() => {setEditingRoleId("");setImpact(undefined)}}>取消</button><button type="button" className="sync-button" disabled={Boolean(actionRoleId)} onClick={() => void previewRoleEditor()}><ShieldCheck size={15} />{actionRoleId ? "处理中" : "预览变更"}</button></div>
            </section>
          ) : null}
        </>
      ) : workspace === "applications" ? <DistributorApplicationsAdmin onCreateAccount={fillUserFromApplication} /> : (
        <>
          <section className="panel stockup-panel access-user-panel">
            <div className="panel-heading"><div><p className="eyebrow">Accounts</p><h2>账号与权限来源</h2><p>角色变化统一继承，个人只保存额外允许和单独禁止。</p></div><button type="button" className="sync-button compact-button" onClick={() => document.getElementById("create-user-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}><Plus size={15} />创建用户</button></div>
            <div className="access-user-search">
              <label className="access-search-field"><Search size={16} aria-hidden="true" /><input type="search" aria-label="搜索用户" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="搜索账号、姓名或角色" /></label>
              <span role="status">显示 {filteredUsers.length} / {users.length} 个账号</span>
            </div>
            {isAdmin ? <div className="access-user-batch" aria-label="批量配置角色">
              <span aria-live="polite">已选 {selectedAccounts.length} 个账号</span>
              <label><span>目标角色</span><select aria-label="批量配置目标角色" value={batchRoleId} onChange={event => setBatchRoleId(event.target.value)} disabled={savingBatch}>
                <option value="">请选择角色</option>
                {roles.filter(role => role.status === "active").map(role => <option key={role.id} value={role.id}>{role.name} · {role.typeLabel}</option>)}
              </select></label>
              <button className="sync-button compact-button" type="button" disabled={savingBatch || !batchRole || !selectedAccounts.length} onClick={() => void saveBatchRole()}>{savingBatch ? "保存中…" : "批量配置角色"}</button>
              {selectedAccounts.length > 0 && <button className="ghost-button compact-button" type="button" disabled={savingBatch} onClick={() => setSelectedAccountIds(new Set())}>清空选择</button>}
            </div> : null}
            <div className="stockup-table">
              <div className={"stockup-row stockup-head user-row access-user-row" + (isAdmin ? " batch-selectable" : "")}>{isAdmin && <input type="checkbox" aria-label="全选当前搜索结果" checked={allFilteredSelected} disabled={savingBatch || !selectableFiltered.length} ref={node => { if (node) node.indeterminate = selectedFilteredCount > 0 && !allFilteredSelected; }} onChange={event => selectAccounts(selectableFiltered.map(user => user.id), event.target.checked)} />}<span>账号</span><span>姓名</span><span>主角色</span><span>状态</span><span>权限与数据范围</span><span>操作</span></div>
              {filteredUsers.map((user) => <React.Fragment key={user.id}>
                <article className={`stockup-row user-row access-user-row ${isAdmin ? "batch-selectable" : ""} ${editingUserId === user.id ? "editing" : ""}`}>{isAdmin && <input type="checkbox" aria-label={`选择 ${user.username}`} checked={selectedAccountIds.has(user.id)} title={user.id === currentUserId ? "当前登录账号" : undefined} disabled={savingBatch || user.id === currentUserId} onChange={event => selectAccounts([user.id], event.target.checked)} />}<span><button type="button" className="user-account-link" aria-expanded={editingUserId === user.id} onClick={() => openPermissionEditor(user)}>{user.username}</button><button className="profile-link" type="button" onClick={() => openProfile(user.id)}><Network size={14} />用户档案</button></span><span>{user.displayName || "-"}</span><span><span className={`status-pill ${user.role === "admin" ? "good" : user.role === "direct" ? "warning" : user.role === "distributor" ? "danger" : "muted"}`}>{user.roleLabel}</span><small className="access-role-type">{user.roleTypeLabel || user.role}</small></span><span className={`status-pill ${user.status === "disabled" ? "danger" : "good"}`}>{user.statusLabel || (user.status === "disabled" ? "停用" : "启用")}</span><span className="user-permission-summary"><strong>{user.permissions.length} 项{user.partnerStatus ? "个人配置权限" : "有效权限"}</strong>{user.partnerStatus && <small>{user.partnerStatus} · 另受组织权限和范围限制</small>}<small>角色 {user.permissionSources?.inherited.length || user.rolePermissions?.length || 0} · 加权 {user.permissionSources?.added.length || 0} · 禁止 {user.permissionSources?.denied.length || 0}</small><small>数据：{scopeSummary(user)}</small></span><span className="user-actions"><button type="button" className="sync-button compact-button" disabled={actionUserId === user.id} onClick={() => openPermissionEditor(user)}><ShieldCheck size={14} />{editingUserId === user.id ? "收起" : "配置"}</button><button type="button" className="ghost-button compact-button" onClick={() => setPreviewUserId(user.id)}>预览权限</button><button type="button" className="ghost-button compact-button" disabled={actionUserId === user.id} onClick={() => void handleStatusChange(user)}>{user.status === "disabled" ? "启用" : "停用"}</button><button type="button" className="ghost-button compact-button danger-button" disabled={actionUserId === user.id} onClick={() => void handleDeleteUser(user)}>删除</button></span></article>
                {editingUserId === user.id ? <section className="permission-editor access-user-editor" aria-label={`配置 ${user.displayName || user.username} 的权限`}>
                  <div className="permission-editor-heading"><div><p className="eyebrow">Effective Access</p><h3>{user.displayName || user.username} · 权限控制台</h3><span>先选择主角色，再配置这个账号独有的例外和数据范围。</span></div><span className="status-pill warning">最终 {userPreviewPermissions.length} 项</span></div>
                  {isAdmin ? <form className="user-display-name-editor" onSubmit={(event) => void saveDisplayName(event, user)}>
                    <label><span>显示名称</span><input value={displayNameDraft} required maxLength={80} onChange={(event) => setDisplayNameDraft(event.target.value)} /></label>
                    <button type="submit" className="ghost-button compact-button" disabled={Boolean(actionUserId) || !displayNameDraft.trim() || displayNameDraft.trim() === user.displayName}>保存名称</button>
                  </form> : null}
                  {canManageShopAccess && user.id ? <UserShopAccessEditor key={user.id} userId={user.id} userName={user.displayName || user.username || user.id} accessVersion={JSON.stringify([user.permissions, user.permissionOverrides, user.dataScopes, user.status])} confirm={confirm} /> : null}
                  <div className="access-user-role-picker"><label><span>主角色</span><select value={permissionDraft.roleId} onChange={(event) => setPermissionDraft((current) => ({ ...current, roleId: event.target.value }))}>{roles.filter((role) => role.status === "active" || role.id === user.roleId).map((role) => <option value={role.id} key={role.id}>{role.name} · {role.typeLabel}</option>)}</select></label><div><strong>{selectedEditRole?.permissions.length || 0}</strong><span>角色继承</span></div><div><strong>{permissionDraft.allow.filter((permission) => !selectedEditRole?.permissions.includes(permission)).length}</strong><span>额外允许</span></div><div><strong>{permissionDraft.deny.length}</strong><span>单独禁止</span></div></div>
                  <div className="permission-groups">{Array.from(new Set(permissionCatalog.map((item) => item.group))).map((group) => <fieldset className="permission-group" key={group}><legend>{group}</legend>{permissionCatalog.filter((item) => item.group === group).map((permission) => { const hardDenied = hardDeniedForType(selectedEditRole?.type || user.role).includes(permission.key); const inherited = Boolean(selectedEditRole?.permissions.includes(permission.key)); const denied = permissionDraft.deny.includes(permission.key); const added = permissionDraft.allow.includes(permission.key) && !inherited; const derivedDailyView = permission.key === "shop_daily_view" && Boolean(userPreview && canViewShopDaily(userPreview)); const checked = !hardDenied && !denied && (inherited || added || derivedDailyView); const source = hardDenied ? "系统边界" : denied ? "个人禁止" : added ? "个人加权" : inherited ? "角色继承" : derivedDailyView ? "现有权限已开通" : "未授予"; return <label className={`permission-toggle access-source-${hardDenied ? "locked" : denied ? "denied" : added ? "added" : inherited ? "inherited" : "none"} ${hardDenied ? "locked" : ""}`} key={permission.key}><input type="checkbox" checked={checked} disabled={hardDenied} onChange={() => toggleUserPermission(permission.key)} /><span><strong>{permission.label}</strong><small>{source} · {/_manage|_sync|_run|_edit/.test(permission.key) ? "操作" : "查看"}</small></span></label>; })}</fieldset>)}</div>
                  <div className="permission-guardrail"><ShieldCheck size={18} /><span><strong>当前编辑的菜单预览：</strong>{userPreviewMenus.length ? userPreviewMenus.join("、") : "无"}。绿色为角色继承，蓝色为个人加权，红色为个人禁止。</span></div>
                  <section className="access-data-scope"><header><div><p className="eyebrow">Data Boundary</p><h4>数据范围</h4></div><span>国家 ∩ 仓库 ∩ SKU</span></header><p>三类条件会同时生效。任何一个已填写条件不匹配，页面即使有权限也会显示无数据；全部留空表示查看全部。</p><div className="permission-scope-grid"><label><span>国家范围</span><textarea value={permissionDraft.countries} onChange={(event) => setPermissionDraft((current) => ({ ...current, countries: event.target.value }))} placeholder="留空=全部；多个国家用逗号分隔" /></label><label><span>SKU 范围</span><textarea value={permissionDraft.skus} onChange={(event) => setPermissionDraft((current) => ({ ...current, skus: event.target.value }))} placeholder="留空=全部；多个 SKU 用逗号或换行分隔" /></label><fieldset className="permission-warehouse-scope"><legend>{selectedEditRole?.type === "warehouse" ? "可处理仓库 *" : "仓库范围"}</legend><p>{selectedEditRole?.type === "warehouse" ? "仓库协作方至少选择一个仓库。" : "不选择表示全部仓库。"}</p><div className="warehouse-account-options compact">{warehouseOptions.map((warehouse) => <label className={permissionDraft.warehouseIds.includes(warehouse.id) ? "selected" : ""} key={warehouse.id}><input type="checkbox" checked={permissionDraft.warehouseIds.includes(warehouse.id)} onChange={() => setPermissionDraft((current) => ({ ...current, warehouseIds: current.warehouseIds.includes(warehouse.id) ? current.warehouseIds.filter((id) => id !== warehouse.id) : [...current.warehouseIds, warehouse.id] }))} /><span><strong>{warehouse.name}</strong><small>{warehouse.country || "未配置国家"}</small></span></label>)}</div>{permissionDraft.warehouseIds.some((id) => !warehouseOptions.some((warehouse) => warehouse.id === id)) ? <div className="warehouse-account-warning">包含已移除的仓库绑定，请重新选择。</div> : null}</fieldset></div></section>
                  {selectedEditRole?.type !== "warehouse" ? <div className="notification-profile-grid"><div className="notification-profile-copy"><p className="eyebrow">Project Notification</p><h4>项目群通知身份</h4><span>仅影响该用户提交工单后的默认通知路由。</span></div><UserNotificationTeamPicker teams={notificationTeams} value={permissionDraft.notificationTeamId} label="默认项目团队" onChange={notificationTeamId => setPermissionDraft(current => ({ ...current, notificationTeamId }))} /><label><span>企业微信 UserID</span><input value={permissionDraft.wecomUserId} onChange={(event) => setPermissionDraft((current) => ({ ...current, wecomUserId: event.target.value }))} placeholder="例如：zhangsan_01" /></label></div> : null}
                  <div className="permission-editor-actions"><button type="button" className="ghost-button" onClick={() => setEditingUserId("")}>取消</button><button type="button" className="sync-button" disabled={actionUserId === user.id || !selectedEditRole} onClick={() => void savePermissionEditor(user)}><ShieldCheck size={15} />{actionUserId === user.id ? "保存中" : "保存并立即生效"}</button></div>
                </section> : null}
              </React.Fragment>)}
              {!filteredUsers.length ? <div className="stockup-empty">{users.length ? "没有匹配的用户" : visiblePayload ? "暂无用户，请先创建账号。" : "正在读取用户…"}</div> : null}
            </div>
          </section>

          <section className="panel warehouse-auth-form access-create-user" id="create-user-form">
            <div className="panel-heading"><div><p className="eyebrow">Create Account</p><h2>创建用户</h2><p>先选择主角色，账号会自动继承该角色的默认权限。</p></div>{sourceApplicationId ? <span className="status-pill warning">来自分销申请</span> : null}</div>
            <form onSubmit={submitUser}>
              <label><span>账号</span><input value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))} placeholder="登录账号" /></label>
              <label><span>姓名</span><input value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} placeholder="显示名称" /></label>
              <label><span>初始密码</span><input type="password" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} placeholder="至少 4 位" /></label>
              <label><span>主角色</span><select value={form.roleId} onChange={(event) => { const role = roles.find((item) => item.id === event.target.value); if (role) setForm((current) => ({ ...current, roleId: role.id, role: role.type, warehouseIds: role.type === "warehouse" ? current.warehouseIds : [] })); }}><option value="">请选择角色</option>{roles.filter((role) => role.status === "active").map((role) => <option key={role.id} value={role.id}>{role.name} · {role.typeLabel}</option>)}</select></label>
              {selectedCreateRole?.type === "warehouse" ? <fieldset className="warehouse-account-scope warehouse-auth-wide"><legend>负责仓库 *</legend><p>仓库协作方必须绑定至少一个仓库，数据和操作都会按仓库隔离。</p><div className="warehouse-account-options">{warehouseOptions.map((warehouse) => <label className={form.warehouseIds.includes(warehouse.id) ? "selected" : ""} key={warehouse.id}><input type="checkbox" checked={form.warehouseIds.includes(warehouse.id)} onChange={() => setForm((current) => ({ ...current, warehouseIds: current.warehouseIds.includes(warehouse.id) ? current.warehouseIds.filter((id) => id !== warehouse.id) : [...current.warehouseIds, warehouse.id] }))} /><span><strong>{warehouse.name}</strong><small>{warehouse.country || "未配置国家"}</small></span></label>)}</div></fieldset> : <><UserNotificationTeamPicker teams={notificationTeams} value={form.notificationTeamId} label="默认项目通知群" onChange={notificationTeamId => setForm(current => ({ ...current, notificationTeamId }))} /><label><span>企业微信 UserID</span><input value={form.wecomUserId} onChange={(event) => setForm((current) => ({ ...current, wecomUserId: event.target.value }))} placeholder="用于群内 @本人" /></label></>}
              <div className="warehouse-auth-actions"><button type="submit" className="sync-button" disabled={saving || !selectedCreateRole}><Lock size={16} />{saving ? "创建中" : "创建用户"}</button></div>
            </form>
          </section>
        </>
      )}
    </main>
  );
}

function WarehouseBoard({
  mode = "authorization",
  warehousePayload,
  onSync,
  syncing,
  onCreate,
  onUpdate,
  onDelete,
  onExport,
  onImport,
  onTest,
  canConfigure,
  canSync,
}: {
  mode?: "authorization" | "inventory";
  warehousePayload: WarehousePayload | null;
  onSync: () => void;
  syncing: boolean;
  onCreate: (input: Parameters<typeof createWarehouseConnection>[0]) => Promise<void>;
  onUpdate: (id: string, input: Parameters<typeof updateWarehouseConnection>[1]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<void>;
  onTest: (input: Parameters<typeof testWarehouseConnection>[0]) => Promise<Awaited<ReturnType<typeof testWarehouseConnection>>>;
  canConfigure: boolean;
  canSync: boolean;
}) {
  const confirm = useConfirm();
  const authorizationMode = mode === "authorization";
  const providers = warehousePayload?.providers ?? [];
  const connections = warehousePayload?.warehouses ?? [];
  const warehouseOnlyItems = warehousePayload?.lastSync?.warehouseOnlyInventory ?? [];
  const warehouseOnlyCount = warehousePayload?.lastSync?.warehouseOnlyCount ?? warehouseOnlyItems.length;
  const productMissingWarehouseItems = warehousePayload?.lastSync?.productMissingWarehouseItems ?? [];
  const productMissingWarehouseCount = warehousePayload?.lastSync?.productMissingWarehouseCount ?? 0;
  const warehouseOnlyCsv = React.useMemo(() => {
    const header = ["仓库", "国家", "SKU", "国家SKU", "可售", "锁定", "在途", "合计"];
    const rows = warehouseOnlyItems.map((item) => [
      item.warehouseName,
      item.country,
      item.sku,
      item.countrySku,
      item.availableQty,
      item.lockedQty,
      item.inTransitQty,
      item.totalQty,
    ]);
    return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  }, [warehouseOnlyItems]);
  const productMissingWarehouseCsv = React.useMemo(() => {
    const header = ["SKU", "国家SKU", "产品名称", "国家", "渠道", "品类", "系统状态", "系统库存", "单位", "建议动作"];
    const rows = productMissingWarehouseItems.map((item) => [
      item.sku,
      item.countrySku,
      item.name,
      item.country,
      item.channel,
      item.category,
      item.status,
      item.stockQty,
      item.unit,
      "检查仓库库存同步、仓库SKU映射或是否应下架/补货",
    ]);
    return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  }, [productMissingWarehouseItems]);
  const warehouseOnlySummary = React.useMemo(() => {
    const values = new Map<string, { warehouseId: string; warehouseName: string; skuCount: number; totalQty: number }>();
    for (const item of warehouseOnlyItems) {
      const key = item.warehouseId || item.warehouseName || "unknown";
      const current = values.get(key) || { warehouseId: item.warehouseId, warehouseName: item.warehouseName || item.warehouseId || "未识别仓库", skuCount: 0, totalQty: 0 };
      current.skuCount += 1;
      current.totalQty += item.totalQty || item.availableQty || 0;
      values.set(key, current);
    }
    return Array.from(values.values()).sort((a, b) => b.skuCount - a.skuCount || b.totalQty - a.totalQty);
  }, [warehouseOnlyItems]);
  const [gapCopyMessage, setGapCopyMessage] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingWarehouse, setEditingWarehouse] = React.useState<WarehousePayload["warehouses"][number] | null>(null);
  const [deletingId, setDeletingId] = React.useState("");
  const [testingId, setTestingId] = React.useState("");
  const [importing, setImporting] = React.useState(false);
  const importInputRef = React.useRef<HTMLInputElement | null>(null);
  const authorizedCount = connections.filter((item) => item.status === "已授权").length;
  function openCreateForm() {
    setEditingWarehouse(null);
    setFormOpen((value) => !value);
  }

  function openEditForm(warehouse: WarehousePayload["warehouses"][number]) {
    setEditingWarehouse(warehouse);
    setFormOpen(true);
  }

  function closeForm() {
    setEditingWarehouse(null);
    setFormOpen(false);
  }

  async function deleteConnection(warehouse: WarehousePayload["warehouses"][number]) {
    const confirmed = await confirm({
      title: `删除仓库「${warehouse.name}」`,
      body: "删除后会移除该仓库授权，并清理该仓库的本地库存与订单缓存。",
      confirmText: "删除仓库",
      tone: "danger",
      details: [
        `国家/地区：${warehouse.country || "未配置"}`,
        `WMS：${warehouse.providerName || warehouse.providerId}`,
        "如只是授权失效，优先使用编辑或检测连接。",
      ],
    });
    if (!confirmed) return;
    setDeletingId(warehouse.id);
    try {
      await onDelete(warehouse.id);
    } finally {
      setDeletingId("");
    }
  }

  async function importConfig(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      await onImport(file);
    } finally {
      setImporting(false);
    }
  }

  async function testConnection(warehouse: WarehousePayload["warehouses"][number]) {
    setTestingId(warehouse.id);
    try {
      await onTest({ ...warehouse, id: warehouse.id });
    } finally {
      setTestingId("");
    }
  }

  async function copyWarehouseOnlySkus() {
    const text = uniqueSorted(warehouseOnlyItems.map((item) => item.sku).filter(Boolean)).join("\n");
    if (!text) return;
    await copyText(text);
    setGapCopyMessage(`已复制 ${formatNumber(text.split("\n").length)} 个待补档 SKU`);
    window.setTimeout(() => setGapCopyMessage(""), 2200);
  }

  async function copyProductMissingWarehouseSkus() {
    const text = uniqueSorted(productMissingWarehouseItems.map((item) => item.sku).filter(Boolean)).join("\n");
    if (!text) return;
    await copyText(text);
    setGapCopyMessage(`已复制 ${formatNumber(text.split("\n").length)} 个待查仓库库存 SKU`);
    window.setTimeout(() => setGapCopyMessage(""), 2200);
  }

  function downloadWarehouseOnlyCsv() {
    if (!warehouseOnlyItems.length) return;
    downloadTextFile(`tongzhou-warehouse-only-sku-${new Date().toISOString().slice(0, 10)}.csv`, warehouseOnlyCsv, "text/csv;charset=utf-8");
  }

  function downloadProductMissingWarehouseCsv() {
    if (!productMissingWarehouseItems.length) return;
    downloadTextFile(`tongzhou-product-missing-warehouse-sku-${new Date().toISOString().slice(0, 10)}.csv`, productMissingWarehouseCsv, "text/csv;charset=utf-8");
  }

  return (
    <main className="warehouse-page">
      <section className="library-hero warehouse-hero">
        <div>
          <p className="eyebrow">{authorizationMode ? "Warehouse Authorization" : "Inventory Synchronization"}</p>
          <h2>{authorizationMode ? "多仓库 WMS 授权管理" : "仓库库存同步与数据治理"}</h2>
          <p>{authorizationMode
            ? "按仓库维护 WMS 接口、授权凭据与仓库编码；授权信息仅在服务端保存。"
            : "查看各仓库存同步结果、识别未建档 SKU，并在需要时手动触发一次库存同步。"}</p>
          <div className="source-row">
            {authorizationMode ? <>
              <span className={`status-pill ${authorizedCount === connections.length && connections.length ? "good" : "warning"}`}>授权状态</span>
              <span>{authorizedCount} / {connections.length} 个仓库已授权</span>
            </> : <>
              <span className={`status-pill ${warehousePayload?.lastSync?.syncedAt ? "good" : "warning"}`}>{warehousePayload?.lastSync?.syncedAt ? "同步快照可用" : "等待首次同步"}</span>
              <span>{connections.length} 个仓库 · {warehousePayload?.lastSync?.syncedAt ? `更新于 ${formatDateTime(warehousePayload.lastSync.syncedAt)}` : "尚无同步时间"}</span>
            </>}
          </div>
        </div>
        {authorizationMode && canConfigure ? <button className="ghost-button" onClick={onExport}>
          <ExternalLink size={16} />
          导出配置
        </button> : null}
        {authorizationMode && canConfigure ? <button className="ghost-button" onClick={() => importInputRef.current?.click()} disabled={importing}>
          <DatabaseZap size={16} />
          {importing ? "导入中" : "导入配置"}
        </button> : null}
        <input ref={importInputRef} className="hidden-file-input" type="file" accept="application/json,.json" onChange={importConfig} />
        {authorizationMode && canConfigure ? <button className="ghost-button" onClick={openCreateForm}>
          <ShieldCheck size={16} />
          {formOpen && !editingWarehouse ? "收起表单" : "新增仓库"}
        </button> : null}
        {canSync ? <button className="sync-button" onClick={onSync} disabled={syncing}>
          <RefreshCw size={16} className={syncing ? "spinning" : ""} />
          {syncing ? "同步中" : "同步仓库"}
        </button> : null}
      </section>

      {!canConfigure && !canSync ? <div className="notice">当前账号为只读访问；仓库授权和同步操作需要额外的管理操作权限。</div> : null}

      {authorizationMode && canConfigure && <div className="notice">俄罗斯客户仓请前往 <a href="#ru-warehouse-monthly">俄罗斯仓月结</a> 单独授权，仅统计实发单量，不同步到自营库存。</div>}
      {authorizationMode && formOpen && canConfigure ? (
        <WarehouseAuthForm
          key={editingWarehouse?.id || "new-warehouse"}
          providers={providers}
          initialWarehouse={editingWarehouse}
          onCreate={onCreate}
          onUpdate={onUpdate}
          onTest={onTest}
          onClose={closeForm}
        />
      ) : null}

      <section className="metric-strip warehouse-metrics">
        <Metric title="仓库图片" value={formatNumber(warehousePayload?.lastSync?.imageCount ?? 0)} note="可作为产品图兜底" icon={ShoppingBag} tone="blue" />
        <Metric title="库存记录" value={formatNumber(warehousePayload?.lastSync?.inventoryCount ?? 0)} note="合并到产品中心" icon={Boxes} tone="green" />
        <Metric title="同步批次" value={warehousePayload?.lastSync?.syncedAt ? "1" : "0"} note={warehousePayload?.lastSync?.syncedAt ? new Date(warehousePayload.lastSync.syncedAt).toLocaleString("zh-CN") : "等待同步"} icon={DatabaseZap} tone="orange" />
        <Metric title="待授权仓库" value={String(connections.length - authorizedCount)} note="补齐凭据后启用" icon={ShieldCheck} tone="red" />
      </section>

      <section className="panel gap-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Data Gaps</p>
            <h2>SKU 治理入口</h2>
          </div>
          <div className="gap-toolbar">
            <button className="ghost-button" type="button" onClick={copyWarehouseOnlySkus} disabled={!warehouseOnlyItems.length}>复制待补档 SKU</button>
            <button className="ghost-button" type="button" onClick={downloadWarehouseOnlyCsv} disabled={!warehouseOnlyItems.length}>下载补档清单</button>
            <button className="ghost-button" type="button" onClick={copyProductMissingWarehouseSkus} disabled={!productMissingWarehouseItems.length}>复制待查库存 SKU</button>
            <button className="ghost-button" type="button" onClick={downloadProductMissingWarehouseCsv} disabled={!productMissingWarehouseItems.length}>下载缺库存清单</button>
          </div>
        </div>
        <div className="gap-summary">
          <span>仓库有库存但系统未建档：<strong>{formatNumber(warehouseOnlyCount)}</strong></span>
          <span>系统有产品但仓库无库存：<strong>{formatNumber(productMissingWarehouseCount)}</strong></span>
        </div>
        {gapCopyMessage ? <div className="notice good compact-notice">{gapCopyMessage}</div> : null}
        {warehouseOnlySummary.length ? (
          <div className="gap-governance-grid">
            {warehouseOnlySummary.slice(0, 4).map((item) => (
              <article key={item.warehouseId || item.warehouseName}>
                <strong>{item.warehouseName}</strong>
                <span>{formatNumber(item.skuCount)} 个 SKU · {formatNumber(item.totalQty)} 件库存</span>
                <small>优先确认产品档案、国家 SKU 映射和仓库编码。</small>
              </article>
            ))}
          </div>
        ) : null}
        <div className="gap-split-grid">
          <section>
            <div className="gap-list-heading">
              <strong>仓库有库存，产品库未建档</strong>
              <span>{formatNumber(warehouseOnlyItems.length)} 条样例</span>
            </div>
            {warehouseOnlyItems.length ? (
              <div className="gap-table">
                {warehouseOnlyItems.slice(0, 8).map((item) => (
                  <article key={`${item.warehouseId}-${item.countrySku}-${item.sku}`} className="gap-row">
                    <div>
                      <strong>{item.sku}</strong>
                      <span>{item.country} · {item.warehouseName}</span>
                    </div>
                    <span>可售 {formatNumber(item.availableQty)}</span>
                    <span>在途 {formatNumber(item.inTransitQty)}</span>
                    <div className="gap-actions">
                      <span className="status-pill warning">待补产品档案</span>
                      <small>处理后重新同步仓库，动销会自动并入口径。</small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="notice">当前没有仓库-only SKU。</div>
            )}
          </section>
          <section>
            <div className="gap-list-heading">
              <strong>产品库有 SKU，仓库无库存</strong>
              <span>{formatNumber(productMissingWarehouseItems.length)} 条样例</span>
            </div>
            {productMissingWarehouseItems.length ? (
              <div className="gap-table">
                {productMissingWarehouseItems.slice(0, 8).map((item) => (
                  <article key={`${item.id}-${item.countrySku}-${item.sku}`} className="gap-row">
                    <div>
                      <strong>{item.sku}</strong>
                      <span>{item.country} · {item.name}</span>
                    </div>
                    <span>{item.channel || "未分渠道"}</span>
                    <span>系统库存 {formatNumber(item.stockQty)}</span>
                    <div className="gap-actions">
                      <span className="status-pill muted">待查仓库库存</span>
                      <small>检查库存同步、仓库 SKU 映射，或确认该 SKU 是否应下架/补货。</small>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="notice">当前没有产品库缺仓库库存 SKU。</div>
            )}
          </section>
        </div>
      </section>

      {authorizationMode ? <section className="provider-grid">
        {providers.map((provider) => (
          <article className="panel provider-card" key={provider.id}>
            <div className="panel-heading">
              <div>
                <p className="eyebrow">{provider.region}</p>
                <h2>{provider.name}</h2>
              </div>
              <a className="icon-button" href={provider.docUrl} target="_blank" rel="noreferrer" aria-label="打开接口文档">
                <ExternalLink size={17} />
              </a>
            </div>
            <p>{provider.notes}</p>
            <div className="auth-fields">
              {provider.authFields.map((field) => (
                <span key={field}>{field}</span>
              ))}
            </div>
          </article>
        ))}
      </section> : null}

      {authorizationMode ? <section className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Connections</p>
            <h2>仓库连接清单</h2>
          </div>
          <button className="ghost-button">授权信息仅服务端保存</button>
        </div>
        <div className="warehouse-connection-table">
          {connections.map((warehouse) => (
            <article key={warehouse.id} className="warehouse-connection-row">
              <div>
                <strong>{warehouse.name}</strong>
                <span>{warehouse.country} · {warehouse.providerName}</span>
              </div>
              <span>{warehouse.baseUrl}</span>
              <span>{warehouse.warehouseId && warehouse.warehouseId !== warehouse.warehouseCode ? `${warehouse.warehouseCode} / ${warehouse.warehouseId}` : warehouse.warehouseCode}</span>
              <div className="scope-tags">
                {warehouse.syncScope.map((scope) => (
                  <small key={scope}>{scope}</small>
                ))}
              </div>
              <span className={`status-pill ${warehouse.status === "已授权" ? "good" : "warning"}`}>{warehouse.status}</span>
              <span className={`status-pill ${warehouse.lastTestStatus === "ok" ? "good" : warehouse.lastTestStatus ? "warning" : "muted"}`}>
                {warehouse.lastTestStatus === "ok" ? "检测正常" : warehouse.lastTestStatus ? "待排查" : "未检测"}
              </span>
              {canConfigure ? <div className="warehouse-row-actions">
                <button className="ghost-button compact-button" onClick={() => testConnection(warehouse)} disabled={testingId === warehouse.id}>
                  {testingId === warehouse.id ? "检测中" : "检测连接"}
                </button>
                <button className="ghost-button compact-button" onClick={() => openEditForm(warehouse)}>编辑</button>
                <button className="ghost-button compact-button danger-button" onClick={() => deleteConnection(warehouse)} disabled={deletingId === warehouse.id}>
                  {deletingId === warehouse.id ? "删除中" : "删除"}
                </button>
              </div> : <span className="status-pill muted">只读</span>}
            </article>
          ))}
        </div>
      </section> : null}
    </main>
  );
}

function InventorySnapshotPage({
  inventorySnapshotPayload,
  onLoadInventorySnapshots,
  onCaptureInventorySnapshot,
  canManageActions,
}: {
  inventorySnapshotPayload: InventorySnapshotPayload | null;
  onLoadInventorySnapshots: (date?: string, kind?: "opening" | "reference") => Promise<void>;
  onCaptureInventorySnapshot: () => Promise<InventorySnapshotPayload>;
  canManageActions: boolean;
}) {
  const [snapshotBusy, setSnapshotBusy] = React.useState(false);
  const [snapshotMessage, setSnapshotMessage] = React.useState("");
  const [warehouseId, setWarehouseId] = React.useState("全部");
  const [pageSize, setPageSize] = React.useState(50);
  const [page, setPage] = React.useState(1);
  const snapshot = inventorySnapshotPayload?.snapshot || null;
  const snapshotKind = snapshot?.reason === "daily_opening" ? "opening" : "reference";
  const snapshotDateTime = (value?: string) => value ? new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium", hourCycle: "h23",
  }).format(new Date(value)) : "—";
  const snapshotDates = inventorySnapshotPayload?.dates ?? [];
  const selectedSnapshotDate = inventorySnapshotPayload?.selectedDate || snapshotDates[0]?.date || "";
  const snapshotRows = snapshot?.rows ?? [];
  const warehouses = Array.from(new Map(snapshotRows.map((item) => [item.warehouseId, item])).values())
    .filter((item) => item.warehouseId)
    .sort((a, b) => a.warehouseName.localeCompare(b.warehouseName, "zh-CN"));
  const filteredRows = warehouseId === "全部" ? snapshotRows : snapshotRows.filter((item) => item.warehouseId === warehouseId);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const filteredTotals = filteredRows.reduce((sum, item) => ({
    availableQty: sum.availableQty + item.availableQty,
    lockedQty: sum.lockedQty + item.lockedQty,
    inTransitQty: sum.inTransitQty + item.inTransitQty,
    totalQty: sum.totalQty + item.totalQty,
  }), { availableQty: 0, lockedQty: 0, inTransitQty: 0, totalQty: 0 });

  React.useEffect(() => {
    setPage(1);
  }, [selectedSnapshotDate, warehouseId, pageSize]);

  async function changeSnapshotDate(date: string) {
    setSnapshotBusy(true);
    try {
      await onLoadInventorySnapshots(date);
      setWarehouseId("全部");
    } finally {
      setSnapshotBusy(false);
    }
  }

  async function captureSnapshot() {
    setSnapshotBusy(true);
    try {
      await onCaptureInventorySnapshot();
      setSnapshotMessage("已保存今日参考快照。");
      setWarehouseId("全部");
    } finally {
      setSnapshotBusy(false);
    }
  }

  async function exportSnapshotCsv() {
    if (!selectedSnapshotDate) return;
    setSnapshotBusy(true);
    setSnapshotMessage("");
    try {
      const selectedWarehouseId = warehouseId === "全部" ? "" : warehouseId;
      const blob = await downloadInventorySnapshotCsv(selectedSnapshotDate, selectedWarehouseId, snapshotKind);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `inventory-snapshot-${selectedSnapshotDate}${selectedWarehouseId ? `-${selectedWarehouseId}` : ""}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setSnapshotMessage("库存快照 CSV 已下载。");
    } catch (error) {
      setSnapshotMessage(error instanceof Error ? error.message : "库存快照导出失败");
    } finally {
      setSnapshotBusy(false);
    }
  }

  return (
    <main className="warehouse-page">
      <section className="library-hero warehouse-hero">
        <div>
          <p className="eyebrow">Inventory Snapshot</p>
          <h2>库存快照</h2>
          <p>北京时间每天 03:00 开始逐仓采集正式库存快照。历史期初取月初 1 日最早留存的快照，2026 年 12 月 2 日起使用正式快照。</p>
          <div className="source-row">
            <span className={`status-pill ${snapshotKind === "opening" ? "good" : "warning"}`}>{snapshotKind === "opening" ? "03:00 正式快照" : snapshot ? "参考快照" : "暂无快照"}</span>
            <span>{snapshot?.capturedAt ? "北京时间 " + snapshotDateTime(warehouseId === "全部" ? snapshot.capturedAt : snapshot.warehouseCaptures?.find((item) => item.warehouseId === warehouseId)?.capturedAt || snapshot.capturedAt) : "等待采集库存快照"}</span>
            {snapshotKind === "opening" ? <span>{snapshot?.warehouseCaptures?.length || 0} 个仓库已采集</span> : <span>可在月报的数据覆盖中核对期初实际使用的采集时间。</span>}
            {(inventorySnapshotPayload?.versions?.length || 0) > 1 ? <span>同日保留 {formatNumber(inventorySnapshotPayload?.versions?.length || 0)} 个审计版本</span> : null}
          </div>
        </div>
        {canManageActions ? <button className="sync-button" type="button" onClick={captureSnapshot} disabled={snapshotBusy}>
          <DatabaseZap size={16} />
          {snapshotBusy ? "处理中" : "保存参考快照"}
        </button> : <span className="status-pill muted">只读</span>}
      </section>

      {snapshotMessage ? <div className="notice warning compact-notice" role="status">{snapshotMessage}</div> : null}

      <section className="panel inventory-snapshot-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Snapshot Query</p>
            <h2>快照明细</h2>
            <span>当前显示 {formatNumber(visibleRows.length)} / {formatNumber(filteredRows.length)} 条记录。</span>
          </div>
          <div className="snapshot-actions">
            {inventorySnapshotPayload?.hasOpening && inventorySnapshotPayload?.hasReference ? <select aria-label="库存快照类型" value={snapshotKind}
              disabled={snapshotBusy} onChange={(event) => { setWarehouseId("全部"); void onLoadInventorySnapshots(selectedSnapshotDate, event.target.value as "opening" | "reference"); }}>
              <option value="opening">03:00 正式快照</option><option value="reference">参考快照</option>
            </select> : null}
            <select aria-label="选择库存快照日期" value={selectedSnapshotDate} onChange={(event) => changeSnapshotDate(event.target.value)} disabled={snapshotBusy || !snapshotDates.length}>
              {snapshotDates.length ? snapshotDates.map((item) => (
                <option key={item.date} value={item.date}>{item.date}</option>
              )) : <option value="">暂无快照</option>}
            </select>
            <select aria-label="筛选库存快照仓库" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} disabled={!snapshotRows.length}>
              <option value="全部">全部仓库</option>
              {warehouses.map((item) => (
                <option key={item.warehouseId} value={item.warehouseId}>{item.warehouseName}</option>
              ))}
            </select>
            <select aria-label="选择库存快照每页条数" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
              {[50, 200, 500].map((size) => (
                <option key={size} value={size}>每页 {size} 条</option>
              ))}
            </select>
            {canManageActions ? <button className="ghost-button" type="button" onClick={exportSnapshotCsv} disabled={!snapshot || snapshotBusy}>
              <Download size={16} />
              导出 CSV
            </button> : null}
          </div>
        </div>

        <div className="snapshot-summary">
          <span>快照日期 <strong>{snapshot?.date || "暂无"}</strong></span>
          <span>仓库 <strong>{formatNumber(warehouseId === "全部" ? snapshot?.warehouseCount || 0 : 1)}</strong></span>
          <span>SKU <strong>{formatNumber(new Set(filteredRows.map((item) => item.sku).filter(Boolean)).size)}</strong></span>
          <span>可售库存 <strong>{formatNumber(filteredTotals.availableQty)}</strong></span>
          <span>总库存 <strong>{formatNumber(filteredTotals.totalQty)}</strong></span>
        </div>

        <div className="snapshot-table">
          <div className="snapshot-row snapshot-head">
            <span>仓库</span>
            <span>SKU / 产品</span>
            <span>可售</span>
            <span>锁定</span>
            <span>在途</span>
            <span>总库存</span>
          </div>
          {visibleRows.length ? visibleRows.map((item) => (
            <article className="snapshot-row" key={`${snapshot?.date}-${item.warehouseId}-${item.countrySku}-${item.sku}`}>
              <span>{item.warehouseName}<small>{item.country}</small></span>
              <span><strong>{item.sku}</strong><small>{item.productName || item.countrySku}</small></span>
              <strong>{formatNumber(item.availableQty)}</strong>
              <span>{formatNumber(item.lockedQty)}</span>
              <span>{formatNumber(item.inTransitQty)}</span>
              <strong>{formatNumber(item.totalQty)}</strong>
            </article>
          )) : (
            <div className="stockup-empty">所选范围暂无快照。</div>
          )}
        </div>

        <div className="snapshot-pagination">
          <span>第 {formatNumber(safePage)} / {formatNumber(totalPages)} 页</span>
          <div>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage(1)} disabled={safePage <= 1}>首页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={safePage <= 1}>上一页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={safePage >= totalPages}>下一页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage(totalPages)} disabled={safePage >= totalPages}>末页</button>
          </div>
        </div>
      </section>
    </main>
  );
}

function formatCny(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return zhCny.format(value);
}

function formatOriginalAmount(amount?: number, currency = "") {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "—";
  const formatter = zhOriginal[currency === "IDR" || currency === "VND" ? 0 : 1];
  return `${currency || "—"} ${formatter.format(amount)}`;
}

function performanceRowHasOriginalRevenue(row?: PerformanceContributionRow | null) {
  return (row?.amountsByCurrency || []).some((item) => Number(item.amount || 0) > 0);
}

function performanceRowRevenueReady(row?: PerformanceContributionRow | null) {
  return Number(row?.revenueCoverageRate || 0) > 0;
}

function performanceRowRevenuePendingLabel(row?: PerformanceContributionRow | null) {
  return performanceRowHasOriginalRevenue(row) ? "待汇率" : "待核验";
}

// Use one profit basis for the whole table, even when a particular SKU lacks fees.
function profitBasis(row: PerformanceContributionRow | undefined, contribution: boolean) {
  const covered = contribution ? row?.contributionCoveredLines : row?.profitCoveredLines;
  const rate = contribution ? row?.contributionCoverageRate : row?.profitCoverageRate;
  const coverage = covered !== undefined && row?.orderLines ? covered / row.orderLines : rate;
  const ready = Number(coverage) > 0;
  const sales = contribution ? row?.contributionSalesCny : row?.profitSalesCny;
  return {
    coverage, covered, ready,
    value: ready ? (contribution ? row?.contributionProfitCny : row?.estimatedProfitCny) : undefined,
    margin: ready && Number(sales) > 0 ? (contribution ? row?.contributionMargin : row?.grossMargin) : undefined,
    cost: ready ? (contribution ? row?.contributionOperatingCostCny : row?.profitCogsCny) : undefined,
    sales: ready ? sales : undefined,
  };
}

function profitCoverageText(value?: number) {
  if (value && value < 0.0005) return "<0.1%";
  if (value && value > 0.9995 && value < 1) return ">99.9%";
  return formatPercentValue(value);
}

function formatPercentValue(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function performanceDefaultRange() {
  const localDateKey = (value: Date) => [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 89);
  return { dateFrom: localDateKey(from), dateTo: localDateKey(to) };
}

function PerformanceAnalysisPage({
  canViewDaily,
  canReadRevenue, canReadCost, canReconcile, canViewProducts,
  initialReason,
  payload,
  loading,
  orderSyncJob,
  onLoad,
  onSaveRates,
  onSavePackagingRules,
  onImportSupplementalCosts,
  onSyncRates,
  onSyncMiaoshou,
  onChangeRevenueSource,
  onSyncOrders,
  syncing,
  canSync,
}: {
  canViewDaily: boolean;
  canReadRevenue:boolean; canReadCost:boolean; canReconcile: boolean; canViewProducts: boolean;
  initialReason?: string;
  payload: PerformanceAnalyticsPayload | null;
  loading: boolean;
  orderSyncJob: OrderSyncJob | null;
  onLoad: (input?: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; brand?: string; keyword?: string }) => Promise<void>;
  onSaveRates: (rates: Array<{ currency: string; rateToCny: number; effectiveDate?: string }>) => Promise<void>;
  onSavePackagingRules: (rules: PerformancePackagingFeeRule[]) => Promise<void>;
  onImportSupplementalCosts: (rows: PerformanceSupplementalProductCost[], token: string) => Promise<{ importedCount: number }>;
  onSyncRates: () => Promise<{ message?: string; lastUpdatedCount?: number; lastRateDate?: string }>;
  onSyncMiaoshou: (input: { dateFrom?: string; dateTo?: string; days?: number }) => Promise<{ message?: string; status?: string; orderCount?: number; warningCount?: number }>;
  onChangeRevenueSource: (source: "wms" | "shadow" | "miaoshou") => Promise<void>;
  onSyncOrders: () => Promise<void>;
  syncing: boolean;
  canSync: boolean;
}) {
  const defaults = performanceDefaultRange();
  const [tab, setTab] = React.useState<"products" | "brands" | "quality" | "sources" | "costs" | "daily">(canViewDaily && isDailyRoute(window.location.hash) ? "daily" : initialReason ? "quality" : "products");

  function openTab(next: typeof tab) {
    setTab(next);
    const target="#performance?tab="+next;
    if (location.hash!==target) location.hash=target;
  }
  const [busy, setBusy] = React.useState(false);
  const [dateFrom, setDateFrom] = React.useState(payload?.filters.dateFrom || defaults.dateFrom);
  const [dateTo, setDateTo] = React.useState(payload?.filters.dateTo || defaults.dateTo);
  const [country, setCountry] = React.useState(payload?.filters.country || "");
  const [warehouseId, setWarehouseId] = React.useState(payload?.filters.warehouseId || "");
  const [platform, setPlatform] = React.useState(payload?.filters.platform || "");
  const [shopName, setShopName] = React.useState(payload?.filters.shopName || "");
  const [projectGroup, setProjectGroup] = React.useState(payload?.filters.projectGroup || "");
  const [brand, setBrand] = React.useState(payload?.filters.brand || "");
  const [keyword, setKeyword] = React.useState(payload?.filters.keyword || "");
  const [showDimensions, setShowDimensions] = React.useState(false);
  const dimensionValues = [country, warehouseId, platform, shopName, projectGroup, brand].filter(Boolean);
  const [before, setBefore] = React.useState<PerformanceAnalyticsPayload | null>(null);
  const [rateDate, setRateDate] = React.useState("");
  const [rateDrafts, setRateDrafts] = React.useState<Record<string, string>>({});
  const [rateMessage, setRateMessage] = React.useState("");
  const [packagingRuleDrafts, setPackagingRuleDrafts] = React.useState<PerformancePackagingFeeRule[]>(payload?.packagingFeeRules || []);
  const [packagingMessage, setPackagingMessage] = React.useState("");
  const [costPreview, setCostPreview] = React.useState<(Awaited<ReturnType<typeof previewSupplementalCosts>> & { rows: PerformanceSupplementalProductCost[] }) | null>(null);
  const [supplementalCostMessage, setSupplementalCostMessage] = React.useState("");
  const [supplementalCostSearch, setSupplementalCostSearch] = React.useState("");
  const [costPage, setCostPage] = React.useState(0);
  const costTableRef = React.useRef<HTMLDivElement>(null);
  const costSearch = React.useDeferredValue(supplementalCostSearch);
  const supplementalCostFileRef = React.useRef<HTMLInputElement | null>(null);
  const [transactionMessage, setTransactionMessage] = React.useState("");
  const totals = payload?.totals;
  const permissions = payload?.permissions || { revenue: canReadRevenue, cost: canReadCost, profit: false, manageRates: false, manageCosts: false, manageTransactionSource: false };
  useRouteTab<typeof tab>("#performance",["products","brands","quality",...(permissions.cost?["costs" as const]:[]),...(canViewDaily ? ["daily" as const] : []),...(canReadRevenue && permissions.revenue ? ["sources" as const] : [])],setTab);
  const orderJobRunning = Boolean(orderSyncJob && ["queued", "running"].includes(orderSyncJob.status));
  const latestRates = React.useMemo(() => {
    const values = new Map<string, number>();
    for (const row of payload?.exchangeRates || []) if (!values.has(row.currency)) values.set(row.currency, row.rateToCny);
    return values;
  }, [payload?.exchangeRates]);
  const relevantCurrencies = React.useMemo(() => Array.from(new Set([
    ...(payload?.currencySummary || []).map((item) => item.currency),
    ...(payload?.profitReview?.missingCurrencies || []),
    ...Array.from(latestRates.keys()),
  ])).filter((currencyCode) => currencyCode && !["CNY", "RMB"].includes(currencyCode)).sort(), [payload?.currencySummary, payload?.profitReview, latestRates]);
  const supplementalCosts = payload?.supplementalProductCosts || [];
  const filteredSupplementalCosts = React.useMemo(() => {
    const term = costSearch.trim().toLowerCase();
    if (!term) return supplementalCosts;
    return supplementalCosts.filter((row) => [row.sku, row.productName, row.countryName, row.countryKey, row.note]
      .some((value) => String(value || "").toLowerCase().includes(term)));
  }, [supplementalCosts, costSearch]);
  const costPageSize = 40;
  const costPages = Math.max(1, Math.ceil(filteredSupplementalCosts.length / costPageSize));
  const activeCostPage = Math.min(costPage, costPages - 1);
  const costOffset = activeCostPage * costPageSize;
  React.useEffect(() => { setCostPage(0); }, [costSearch]);
  React.useEffect(() => {
    if (costTableRef.current) costTableRef.current.scrollTop = 0;
  }, [activeCostPage, costSearch]);

  React.useEffect(() => {
    if (!payload) return;
    setDateFrom(payload.filters.dateFrom || defaults.dateFrom);
    setDateTo(payload.filters.dateTo || defaults.dateTo);
    setCountry(payload.filters.country || "");
    setWarehouseId(payload.filters.warehouseId || "");
    setPlatform(payload.filters.platform || "");
    setShopName(payload.filters.shopName || "");
    setProjectGroup(payload.filters.projectGroup || "");
    setBrand(payload.filters.brand || "");
    setKeyword(payload.filters.keyword || "");
    setPackagingRuleDrafts((payload.packagingFeeRules || []).map((rule) => ({ ...rule })));
  }, [payload?.generatedAt]);

  React.useEffect(() => {
    setRateDrafts({});
    setRateDate(payload?.filters.dateTo || "");
  }, [relevantCurrencies.join("|"), payload?.exchangeRates]);


  async function submitFilters(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true);
    try {
      await onLoad({ dateFrom, dateTo, country, warehouseId, platform, shopName, projectGroup, brand, keyword });
    } finally {
      setBusy(false);
    }
  }

  async function resetFilters() {
    const range = performanceDefaultRange();
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
    setCountry("");
    setWarehouseId("");
    setPlatform("");
    setShopName("");
    setProjectGroup("");
    setBrand("");
    setKeyword("");
    setBusy(true);
    try {
      await onLoad(range);
    } finally {
      setBusy(false);
    }
  }

  const rateChanges = Object.entries(rateDrafts).map(([currency, value]) => ({
    currency, rateToCny: Number(value), effectiveDate: rateDate,
    previous: payload?.exchangeRates.find(row => row.currency === currency && row.effectiveDate === rateDate)?.rateToCny,
  })).filter(row => row.previous !== row.rateToCny);
  const validRates = !!rateDate && rateChanges.length > 0 && rateChanges.every(row =>
    /^[A-Z]{3}$/.test(row.currency) && Number.isFinite(row.rateToCny) && row.rateToCny > 0);
  async function saveRates() {
    if (!validRates || busy) return;
    const rates = rateChanges.map(({ currency, rateToCny, effectiveDate }) => ({ currency, rateToCny, effectiveDate }));
    setBusy(true);
    setRateMessage("");
    try {
      await onSaveRates(rates);
      setBefore(payload);
      setRateDrafts({});
      setRateMessage(`已保存 ${rates.length} 个币种汇率，等待重算结果。`);
    } catch (requestError) {
      setRateMessage(requestError instanceof Error ? requestError.message : "汇率保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function syncRatesNow() {
    setBusy(true);
    setRateMessage("");
    try {
      const result = await onSyncRates();
      setRateMessage(`${result.message || "汇率同步成功。"}${result.lastRateDate ? ` 数据日期 ${result.lastRateDate}` : ""}${result.lastUpdatedCount ? `，更新 ${formatNumber(result.lastUpdatedCount)} 条日汇率` : ""}`);
    } catch (requestError) {
      setRateMessage(requestError instanceof Error ? requestError.message : "自动汇率同步失败，已保留上次有效值。");
    } finally {
      setBusy(false);
    }
  }

  async function syncMiaoshouNow() {
    setBusy(true);
    setTransactionMessage("");
    try {
      const result = await onSyncMiaoshou({ dateFrom, dateTo });
      setTransactionMessage(result.message || "妙手交易同步已启动，请稍后刷新查看对账结果。");
    } catch (requestError) {
      setTransactionMessage(requestError instanceof Error ? requestError.message : "妙手交易同步启动失败");
    } finally {
      setBusy(false);
    }
  }

  async function changeRevenueSource(source: "wms" | "shadow" | "miaoshou") {
    setBusy(true);
    setTransactionMessage("");
    try {
      await onChangeRevenueSource(source);
      setTransactionMessage(source === "miaoshou" ? "已通过质量门禁，妙手净销售额成为正式收入口径。" : source === "shadow" ? "已进入影子核对，正式收入仍使用 WMS。" : "已固定使用 WMS 收入口径。");
    } catch (requestError) {
      setTransactionMessage(requestError instanceof Error ? requestError.message : "收入来源切换失败");
    } finally {
      setBusy(false);
    }
  }

  function updatePackagingRule(countryKey: string, changes: Partial<PerformancePackagingFeeRule>) {
    setPackagingRuleDrafts((current) => current.map((rule) => rule.countryKey === countryKey ? { ...rule, ...changes } : rule));
  }

  async function savePackagingRules() {
    if (!packagingRuleDrafts.length) {
      setPackagingMessage("当前没有可保存的国家规则。");
      return;
    }
    setBusy(true);
    setPackagingMessage("");
    try {
      await onSavePackagingRules(packagingRuleDrafts);
      setPackagingMessage("打包费规则已保存，并已重新计算销售成本和预估毛利。");
    } catch (requestError) {
      setPackagingMessage(requestError instanceof Error ? requestError.message : "打包费规则保存失败");
    } finally {
      setBusy(false);
    }
  }

  function downloadSupplementalCostTemplate() {
    const header = ["SKU", "国家", "人民币单位成本", "生效日期", "启用", "产品名称", "备注"];
    downloadTextFile("tongzhou-product-cost-import-template.csv", `\uFEFF${header.map(csvCell).join(",")}\r\n`, "text/csv;charset=utf-8");
    setSupplementalCostMessage("模板已下载。国家可填写印度尼西亚/ID、马来西亚/MY、越南/VN、俄罗斯/RU。生效日期格式为 YYYY-MM-DD。");
  }

  function exportSupplementalCosts() {
    downloadTextFile(`tongzhou-supplemental-product-costs-${new Date().toISOString().slice(0, 10)}.csv`, supplementalCostCsv(supplementalCosts), "text/csv;charset=utf-8");
    setSupplementalCostMessage(`已导出 ${supplementalCosts.length} 条补录成本。导出的文件可以修改后重新导入。`);
  }

  async function importSupplementalCostFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setSupplementalCostMessage("");
    setBusy(true);
    try {
      const source = await file.text();
      const rows = parseSupplementalCostCsv(source);
      setCostPreview({ rows, ...await previewSupplementalCosts(rows) });
    } catch (error) {
      setSupplementalCostMessage(error instanceof Error ? error.message : "无法预览，未写入。");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCostFile() {
    if (!costPreview || busy) return;
    setBusy(true);
    try {
      const result = await onImportSupplementalCosts(costPreview.rows, costPreview.previewToken);
      setBefore(payload);
      setSupplementalCostMessage(`导入成功：${result.importedCount} 条成本已写入，经营贡献正在按新成本版本重算。`);
    } catch (requestError) {
      setSupplementalCostMessage(requestError instanceof Error ? requestError.message : "无法确认导入结果，请刷新台账核对。");
    } finally {
      setCostPreview(null);
      setBusy(false);
    }
  }


  const revenueCoverage = Number(payload?.quality.revenueCoverageRate || 0);
  const costCoverage = Number(payload?.quality.costCoverageRate || 0);
  const contributionActive = payload?.transactionSource?.effective === "miaoshou";
  const profit = profitBasis(totals, contributionActive);
  const profitCoverage = profit.coverage ?? 0;
  const profitLabel = contributionActive ? "贡献利润" : "预估毛利";
  const profitPending = contributionActive ? "待收入、成本及交易费用" : "待收入与成本";
  const invalidSalesAmountLines = Number(payload?.quality.invalidSalesAmountLines || 0);
  const revenueReady = revenueCoverage > 0;
  const revenuePendingLabel = invalidSalesAmountLines > 0 ? "销售金额待核验" : "待配置汇率";
  const revenueContributionPendingLabel = invalidSalesAmountLines > 0 ? "销售额贡献待核验" : "人民币贡献待配置汇率";
  const costReady = costCoverage > 0;
  const profitReady = profitCoverage > 0;
  const revenueComplete = totals?.revenueCoveredLines !== undefined ? totals.orderLines > 0 && totals.revenueCoveredLines === totals.orderLines : revenueCoverage === 1;
  const costComplete = totals?.costCoveredLines !== undefined ? totals.orderLines > 0 && totals.costCoveredLines === totals.orderLines : costCoverage === 1;
  const profitComplete = profitCoverage === 1;
  const pipelineReconciled = Boolean(payload?.reconciliation.rowCountMatched && payload?.reconciliation.syncedAtMatched);
  const officialData = pipelineReconciled && payload?.sourceQuality?.status === "official";
  const transactionSource = payload?.transactionSource;
  const transactionSyncing = transactionSource?.sync.running || transactionSource?.sync.status === "running";
  React.useEffect(() => {
    if (tab !== "sources" || !transactionSyncing || payload?.materializationStale) return undefined;
    const timer = window.setInterval(() => {
      void onLoad({ dateFrom, dateTo, country, warehouseId, platform, shopName, projectGroup, brand, keyword });
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [tab, transactionSyncing, payload?.materializationStale, dateFrom, dateTo, country, warehouseId, platform, shopName, projectGroup, brand, keyword]);
  const [refreshStage, setRefreshStage] = React.useState("");
  React.useEffect(() => {
    if (tab === "daily" || !payload?.materializationStale || loading) {
      setRefreshStage("");
      return;
    }
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const status = await getPerformanceRefreshStatus(controller.signal);
        if (controller.signal.aborted) return;
        if (!status.running) {
          void onLoad(payload?.filters || {});
          return;
        }
        setRefreshStage(status.stage);
        timer = window.setTimeout(poll, 1500);
      } catch {
        if (controller.signal.aborted) return;
        setRefreshStage("状态暂不可用，稍后重试");
        timer = window.setTimeout(() => void onLoad(payload?.filters || {}), 8000);
      }
    }
    timer = window.setTimeout(poll, 600);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [payload, loading, tab]);

  const useRevenueMetric = permissions.revenue && revenueReady;
  const trendRows = (payload?.daily || []).slice(-30);
  const trendMax = Math.max(1, ...trendRows.map((row) => useRevenueMetric ? (row.salesCny || 0) : row.quantity));
  const qualityRows = [
    ...(permissions.revenue ? [{ label: "销售金额待核验", value: payload?.quality.invalidSalesAmountLines || 0, note: "未进入正式销售额、排名和利润", tone: "danger" }] : []),
    ...(permissions.revenue ? [{ label: "订单金额分摊不平", value: payload?.quality.allocationMismatchLines || 0, note: "订单与明细误差超过 0.01 原币", tone: "danger" }] : []),
    { label: "SKU 未匹配产品", value: payload?.quality.unmatchedProductLines || 0, note: "无法归属产品、品牌和成本", tone: "danger" },
    { label: "品牌未建档", value: payload?.quality.missingBrandLines || 0, note: "归入未建档品牌", tone: "warning" },
    ...(permissions.revenue ? [{ label: "汇率缺失", value: payload?.quality.missingExchangeRateLines || 0, note: "暂不计入人民币销售额", tone: "warning" }] : []),
    ...(permissions.cost ? [{ label: "成本缺失", value: payload?.quality.missingCostLines || 0, note: "暂不计入预估毛利", tone: "danger" }] : []),
    ...(permissions.cost ? [{ label: "交易费用待核验", value: payload?.quality.missingTransactionFeeLines || 0, note: "佣金或运费缺失，未计入贡献利润", tone: "warning" }] : []),
    ...(permissions.cost ? [{ label: "打包费规则缺失", value: payload?.quality.missingPackagingRuleLines || 0, note: "未配置规则的明细不计入利润", tone: "warning" }] : []),
    { label: "历史金额已纠正", value: payload?.quality.legacyAllocatedLines || 0, note: "YunWMS 多 SKU 订单已重新分摊", tone: "good" },
  ];
  const qualityIssueTypeCount = [
    payload?.quality.invalidSalesAmountLines,
    payload?.quality.allocationMismatchLines,
    payload?.quality.unmatchedProductLines,
    payload?.quality.missingExchangeRateLines,
    payload?.quality.missingCostLines,
    payload?.quality.missingPackagingRuleLines,
  ].filter((value) => Number(value || 0) > 0).length;

  return (
    <main className="performance-page">
        <div className="performance-tabs">
          {canViewDaily ? <button className={tab === "daily" ? "active" : ""} type="button" onClick={() => openTab("daily")}><Store size={15} />店铺日报</button> : null}
          <button className={tab === "products" ? "active" : ""} type="button" onClick={() => openTab("products")}>产品贡献 <span>{payload ? formatNumber(payload?.resultCounts?.products ?? payload?.products.length ?? 0) : "—"}</span></button>
          <button className={tab === "brands" ? "active" : ""} type="button" onClick={() => openTab("brands")}>品牌贡献 <span>{payload ? formatNumber(payload?.resultCounts?.brands ?? payload?.brands.length ?? 0) : "—"}</span></button>
          <button className={tab === "quality" ? "active" : ""} type="button" onClick={() => openTab("quality")}>数据校对中心 <span>{payload ? formatNumber(qualityIssueTypeCount) : "—"} 项</span></button>
          {permissions.revenue ? <button className={tab === "sources" ? "active" : ""} type="button" onClick={() => openTab("sources")}><DatabaseZap size={15} />交易对账 <span>{payload ? formatPercentValue(transactionSource?.reconciliation.orderMatchRate) : "—"}</span></button> : null}
          {permissions.cost ? <button className={tab === "costs" ? "active" : ""} type="button" onClick={() => openTab("costs")}><Settings size={15} />成本维护 <span>{payload ? formatNumber((payload?.packagingFeeRules.length || 0) + (payload?.metadata.enabledSupplementalCostCount || 0)) : "—"}</span></button> : null}
        </div>

      {tab !== "daily" && <>
      <section className="performance-hero">
        <div>
          <div className="report-caption">
            <h2>货盘经营贡献</h2>
            <details className="report-note">
              <summary>统计口径与版本</summary>
              <p>默认查看近 90 天 WMS 已出库订单；外币按汇率折算人民币，销售成本包含对应国家直营成本和订单打包费。</p>
              {payload?.queryDurationMs !== undefined ? <span>筛选 {formatNumber(payload.queryDurationMs)} ms · 版本 {payload.dataVersion || "—"}</span> : null}
            </details>
          </div>
          <div className="source-row">
            <span className={`status-pill ${officialData && !loading && !payload?.materializationStale ? "good" : "warning"}`}>{loading ? "正在读取汇总" : payload?.materializationStale ? "更新中" : orderJobRunning ? "WMS 订单同步中" : officialData ? "正式数据" : payload?.syncedAt ? "暂估数据" : "等待订单同步"}</span>
            <span>{loading ? "正在读取订单事实与国家成本，请稍候" : orderJobRunning ? "同步完成后会自动刷新分析" : payload?.syncedAt ? `数据截至 ${formatDateTime(payload.syncedAt)}` : "同步订单后开始分析"}</span>
            <span>{formatNumber(payload?.metadata.rowCount || 0)} 条订单行</span>
            {permissions.revenue && transactionSource ? <span>收入：{transactionSource.effective === "miaoshou" ? "妙手净销售额" : transactionSource.effective === "mixed" ? `按店铺切换 · ${transactionSource.reconciliation.effectiveShopCount || 0} 家用妙手` : transactionSource.requested === "shadow" ? "WMS 正式 · 妙手影子" : "WMS"}</span> : null}
            {payload?.materializationStale ? <span className="status-pill warning" role="status">{refreshStage || "后台更新中"} · 当前展示上一版快照</span> : null}
          </div>
        </div>
        <div className="performance-hero-actions">
          <button className="ghost-button" type="button" onClick={() => submitFilters()} disabled={busy || loading}><RefreshCw size={16} className={busy || loading ? "spinning" : ""} />{loading ? "计算中" : "刷新分析"}</button>
          {canSync ? <button className="sync-button" type="button" onClick={() => onSyncOrders()} disabled={syncing || orderJobRunning}><DatabaseZap size={16} className={syncing || orderJobRunning ? "spinning" : ""} />{syncing || orderJobRunning ? "订单同步中" : "同步订单"}</button> : null}
        </div>
      </section>

      <form className="performance-filter" onSubmit={submitFilters}>
        <label><span>开始日期</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label><span>结束日期</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
        <label className="performance-search"><span>搜索</span><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="SKU、产品、品牌、订单" /></label>
        <button className="ghost-button report-toggle" type="button" aria-controls="performance-dimensions"
          aria-expanded={showDimensions} onClick={() => setShowDimensions(value => !value)}>
          {showDimensions ? "收起筛选" : "更多筛选"}{dimensionValues.length ? `（${dimensionValues.length}）` : ""}<ChevronDown size={14} />
        </button>
        <div className="performance-filter-actions"><button className="ghost-button" type="button" onClick={resetFilters} disabled={busy}>重置</button><button className="sync-button" type="submit" disabled={busy}>{busy ? "计算中" : "应用筛选"}</button></div>
        <div id="performance-dimensions" hidden={!showDimensions}>
        {showDimensions && <>
        <label><span>国家</span><select value={country} onChange={(event) => setCountry(event.target.value)}><option value="">全部国家</option>{payload?.options.countries.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label><span>仓库</span><select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}><option value="">全部仓库</option>{payload?.options.warehouses.map((item) => <option key={item.warehouseId} value={item.warehouseId}>{item.warehouseName}</option>)}</select></label>
        <label><span>平台</span><select value={platform} onChange={(event) => setPlatform(event.target.value)}><option value="">全部平台</option>{payload?.options.platforms.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label><span>店铺</span><select value={shopName} onChange={(event) => setShopName(event.target.value)}><option value="">全部店铺</option>{payload?.options.shops.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span>项目组</span><select value={projectGroup} onChange={(event) => setProjectGroup(event.target.value)}><option value="">全部项目组</option>{payload?.options.projectGroups.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label><span>品牌</span><select value={brand} onChange={(event) => setBrand(event.target.value)}><option value="">全部品牌</option>{payload?.options.brands.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        </>}
        </div>
        {!showDimensions && dimensionValues.length > 0 && <small className="report-selection">筛选条件 · {dimensionValues.join(" / ")}</small>}
      </form>

      <section className={`performance-health ${officialData && (!permissions.revenue || revenueComplete) && (!permissions.cost || costComplete) && (!permissions.profit || profitComplete) ? "good" : "warning"}`}>
        <div>
          <ShieldCheck size={18} />
          <span><strong>{officialData ? "WMS 完整性与分析事实对账通过" : pipelineReconciled ? "当前为暂估数据，存在未完成仓库快照" : "WMS 明细与分析事实待重新对账"}</strong><small>源明细 {formatNumber(payload?.reconciliation.sourceRowCount || 0)} 行 · 分析事实 {formatNumber(payload?.reconciliation.factRowCount || 0)} 行</small></span>
        </div>
        <div className="performance-health-rates">
          {permissions.revenue && <span className={revenueComplete ? "good" : "warning"}>销售额覆盖 {formatPercentValue(revenueCoverage)}</span>}
          {permissions.cost && <span className={costComplete ? "good" : "danger"}>成本覆盖 {formatPercentValue(costCoverage)}</span>}
          {permissions.profit && <span className={profitComplete ? "good" : "danger"}>{profitLabel}覆盖 {profitCoverageText(profitCoverage)}</span>}
        </div>
        {!officialData && payload?.sourceQuality?.incompleteWarehouses?.length ? <p>未完成仓库：{payload.sourceQuality.incompleteWarehouses.map((item) => item.warehouseId || "未识别仓库").join("、")}。系统已保留上一份完整快照，本批次不会覆盖正式数据。</p> : null}
        {permissions.profit && payload?.transactionSource?.effective === "mixed" && <p>当前包含多个交易来源，统一展示预估毛利，未扣除平台佣金和物流费用。</p>}
        {permissions.profit && !profitComplete && Boolean(totals?.orderLines) && <p>
          {profit.covered !== undefined && totals && `共 ${formatNumber(totals.orderLines)} 行，${formatNumber(profit.covered)} 行计入${profitLabel}，${formatNumber(totals.orderLines - profit.covered)} 行未计入。`}
          {contributionActive ? "仅统计收入、产品成本、打包费和交易费用均可核算的明细。" : "仅统计收入、产品成本和打包费均可核算的明细。"}
        </p>}
      </section>

      <section className="performance-kpis">
        <article className="performance-kpi primary">
          <span>{revenueComplete ? "人民币销售额" : "覆盖范围销售额"}</span>
          <strong>{permissions.revenue ? (revenueReady ? formatCny(totals?.salesCny) : revenuePendingLabel) : "未授权"}</strong>
          <small>{permissions.revenue ? (revenueReady ? `金额覆盖 ${formatPercentValue(payload?.quality.revenueCoverageRate)}` : invalidSalesAmountLines > 0 ? `${formatNumber(invalidSalesAmountLines)} 行缺少已核验订单实付金额，已排除` : "有效原币金额尚未配置人民币汇率") : "需要经营销售金额权限"}</small>
        </article>
        <article className="performance-kpi">
          <span>出库订单 / 件数</span>
          <strong>{formatNumber(totals?.orderCount || 0)} <i>单</i></strong>
          <small>{formatNumber(totals?.quantity || 0)} 件 · {formatNumber(totals?.skuCount || 0)} SKU</small>
        </article>
        <article className="performance-kpi">
          <span>{costComplete ? "销售成本" : "已识别成本（非同口径）"}</span>
          <strong>{permissions.cost ? (costReady ? formatCny(totals?.cogsCny) : "待匹配成本") : "未授权"}</strong>
          <small>{permissions.cost ? (costReady ? (profitReady ? `${profitLabel}同口径成本 ${formatCny(profit.cost)} · 已识别成本覆盖 ${formatPercentValue(payload?.quality.costCoverageRate)}` : `产品 ${formatCny(totals?.productCostCny)} · 打包 ${formatCny(totals?.packagingFeeCny)}`) : `数量覆盖 ${formatPercentValue(payload?.quality.costCoverageRate)}`) : "成本字段已由后端隔离"}</small>
        </article>
        <article className="performance-kpi profit">
          <span>{profitComplete ? profitLabel : "已覆盖明细 · " + profitLabel}</span>
          <strong>{permissions.profit ? (profitReady ? formatCny(profit.value) : profitPending) : "未授权"}</strong>
          <small>{!permissions.profit ? "需要成本与利润权限" : !profitReady ? "暂无可核算明细" :
            `同口径收入 ${formatCny(profit.sales)} · 成本 ${formatCny(profit.cost)} · 利润率 ${formatPercentValue(profit.margin)} · 覆盖 ${profitCoverageText(profitCoverage)}`}</small>
        </article>
      </section>

      {permissions.revenue && (payload?.currencySummary.length || 0) > 0 ? (
        <section className="performance-currency-strip">
          <span>原币销售额</span>
          {(payload?.currencySummary || []).map((item) => (
            <div key={item.currency} className={!item.rateToCny ? "missing-rate" : ""}>
              <strong>{formatOriginalAmount(item.amount, item.currency)}</strong>
              <small>{item.rateToCny ? `1 ${item.currency} = ${item.rateToCny} CNY` : "缺少人民币汇率"}</small>
            </div>
          ))}
        </section>
      ) : null}

      <details className="report-leaders">
        <summary>贡献最高的产品与品牌 · 最近 30 天趋势</summary>
      <section className="performance-leaders">
        <article>
          <p className="eyebrow">Top Product</p>
          <span>业绩贡献最高产品</span>
          <h3>{payload?.topProduct?.productName || "暂无可分析产品"}</h3>
          <div><strong>{useRevenueMetric ? formatCny(payload?.topProduct?.salesCny) : `${formatNumber(payload?.topProduct?.quantity || 0)} 件`}</strong><small>{payload?.topProduct?.sku || "SKU 未匹配"} · {useRevenueMetric ? `${formatPercentValue(payload?.topProduct?.contributionRate)} 贡献` : revenueContributionPendingLabel}</small></div>
        </article>
        <article>
          <p className="eyebrow">Top Brand</p>
          <span>业绩贡献最高品牌</span>
          <h3>{payload?.topBrand?.brand || "暂无品牌数据"}</h3>
          <div><strong>{useRevenueMetric ? formatCny(payload?.topBrand?.salesCny) : `${formatNumber(payload?.topBrand?.quantity || 0)} 件`}</strong><small>{formatNumber(payload?.topBrand?.skuCount || 0)} SKU · {useRevenueMetric ? `${formatPercentValue(payload?.topBrand?.contributionRate)} 贡献` : revenueContributionPendingLabel}</small></div>
        </article>
        <article className="performance-trend-card">
          <div><p className="eyebrow">30 Day Pulse</p><span>最近30天趋势</span></div>
          <div className="performance-bars" aria-label="最近30天业绩趋势">
            {trendRows.map((row) => {
              const value = useRevenueMetric ? (row.salesCny || 0) : row.quantity;
              return <i key={row.date} style={{ height: `${Math.max(5, (value / trendMax) * 100)}%` }} title={`${row.date} · ${useRevenueMetric ? formatCny(row.salesCny) : `${formatNumber(row.quantity)} 件`}`} />;
            })}
          </div>
        </article>
      </section>

      </details>
      </>}
      <section className="performance-workspace">
        {tab === "daily" && canViewDaily ? (
          <ShopDailyReport filters={{
            dateFrom: payload?.filters.dateFrom || defaults.dateFrom,
            dateTo: payload?.filters.dateTo || defaults.dateTo,
            shopKey: payload?.filters.shopName || "",
            projectGroup: payload?.filters.projectGroup || "",
            country: payload?.filters.country || "",
            platform: payload?.filters.platform || "",
          }} />
        ) : tab === "products" ? (
          <div className="performance-table-wrap">
            <div className="performance-contribution-row head">
              <span>产品 / 品牌</span><span>销量</span>{permissions.revenue ? <span>人民币销售额</span> : null}<span>贡献</span>{permissions.cost ? <span>{contributionActive ? "同口径经营成本" : "同口径销售成本"}</span> : null}{permissions.profit ? <><span>{contributionActive ? "贡献利润" : "预估毛利"}</span><span>利润率</span></> : null}<span>覆盖</span>
            </div>
            <ReportRows key={"products" + JSON.stringify(payload?.filters)} rows={(payload?.products || []).slice(0, 100)}>{(row, index) => {
              const basis = profitBasis(row, contributionActive);
              return (
              <article className="performance-contribution-row" key={row.key}>
                <span className="performance-name-cell"><b>{String(index + 1).padStart(2, "0")}</b>{row.imageUrl ? <img loading="lazy" decoding="async" src={row.imageUrl} alt={`${row.productName || row.sku || "产品"}缩略图`} /> : <span className="performance-product-placeholder"><Boxes size={17} /></span>}<span><strong>{row.productName}</strong><small>{row.sku} · {row.brand}</small></span></span>
                <strong>{formatNumber(row.quantity)}</strong>
                {permissions.revenue ? <strong>{performanceRowRevenueReady(row) ? formatCny(row.salesCny) : performanceRowRevenuePendingLabel(row)}<small>{(row.amountsByCurrency || []).map((item) => formatOriginalAmount(item.amount, item.currency)).join(" · ")}</small></strong> : null}
                <span>{performanceRowRevenueReady(row) ? formatPercentValue(row.contributionRate) : performanceRowRevenuePendingLabel(row)}</span>
                {permissions.cost ? <span>{basis.ready ? formatCny(basis.cost) : "待同口径"}<small>{Number(row.costCoverageRate || 0) > 0 ? `已识别 ${formatCny(contributionActive ? row.operatingCostCny : row.cogsCny)} · 覆盖 ${formatPercentValue(row.costCoverageRate)}` : `成本覆盖 ${formatPercentValue(row.costCoverageRate)}`}</small></span> : null}
                {permissions.profit ? <><strong className={!basis.ready ? "" : Number(basis.value) < 0 ? "negative" : "positive"}>{basis.ready ? formatCny(basis.value) : "待计算"}</strong><span>{basis.ready ? formatPercentValue(basis.margin) : "—"}</span></> : null}
                <span>{performanceRowRevenueReady(row) ? profitCoverageText(basis.coverage ?? row.revenueCoverageRate) : performanceRowRevenuePendingLabel(row)}</span>
              </article>
            ); }}</ReportRows>
          </div>
        ) : tab === "brands" ? (
          <div className="performance-table-wrap">
            <div className="performance-contribution-row brand-row-table head"><span>品牌</span><span>SKU</span><span>销量</span>{permissions.revenue ? <span>人民币销售额</span> : null}<span>贡献</span>{permissions.cost ? <span>{contributionActive ? "同口径经营成本" : "同口径销售成本"}</span> : null}{permissions.profit ? <><span>{contributionActive ? "贡献利润" : "预估毛利"}</span><span>利润率</span></> : null}</div>
            <ReportRows key={"brands" + JSON.stringify(payload?.filters)} rows={(payload?.brands || [])}>{(row, index) => {
              const basis = profitBasis(row, contributionActive);
              return (
              <article className="performance-contribution-row brand-row-table" key={row.key}>
                <span className="performance-brand-cell"><b>{String(index + 1).padStart(2, "0")}</b><span><strong>{row.brand}</strong><small>{formatNumber(row.orderCount)} 单 · {formatNumber(row.warehouseCount)} 仓</small></span></span>
                <strong>{formatNumber(row.skuCount)}</strong><strong>{formatNumber(row.quantity)}</strong>{permissions.revenue ? <strong>{performanceRowRevenueReady(row) ? formatCny(row.salesCny) : performanceRowRevenuePendingLabel(row)}</strong> : null}<span>{performanceRowRevenueReady(row) ? formatPercentValue(row.contributionRate) : performanceRowRevenuePendingLabel(row)}</span>{permissions.cost ? <span>{basis.ready ? formatCny(basis.cost) : "待同口径"}<small>{Number(row.costCoverageRate || 0) > 0 ? `已识别 ${formatCny(contributionActive ? row.operatingCostCny : row.cogsCny)} · 覆盖 ${formatPercentValue(row.costCoverageRate)}` : ""}</small></span> : null}{permissions.profit ? <><strong className={!basis.ready ? "" : Number(basis.value) < 0 ? "negative" : "positive"}>{basis.ready ? formatCny(basis.value) : "待计算"}</strong><span>{basis.ready ? formatPercentValue(basis.margin) : "—"}</span></> : null}
              </article>
            ); }}</ReportRows>
          </div>
        ) : tab === "quality" ? (
          <div className="performance-quality-layout">
            {before && payload && permissions.profit && <ReviewDelta before={before} after={payload} clear={() => setBefore(null)} />}
            {permissions.profit && payload?.profitReview && <ProfitReview key={JSON.stringify(payload.filters)} initialReason={initialReason}
              data={payload.profitReview} canManage={permissions.manageCosts} canRates={permissions.manageRates}
              canViewProducts={canViewProducts} busy={busy || loading || !!payload.materializationStale || !!costPreview}
              openCosts={sku => { setSupplementalCostSearch(sku); setTab("costs"); }}
              openSources={() => setTab("sources")}
              save={async (rows, token) => {
                setBusy(true);
                try {
                  const result = await onImportSupplementalCosts(rows, token);
                  setBefore(payload);
                  return result.importedCount;
                } finally { setBusy(false); }
              }} />}
            {canReconcile && payload && <InventoryReview key={"warehouse:" + JSON.stringify(payload.filters)} filters={payload.filters} />}
            <div className="performance-quality-grid">
              {qualityRows.map((item) => <article key={item.label} className={item.tone}><span>{item.label}</span><strong>{formatNumber(item.value)}</strong><small>{item.note}</small></article>)}
            </div>
            {permissions.manageRates ? (
              <section id="quality-rates" className="performance-rate-panel">
                <div><p className="eyebrow">Exchange Rates</p><h3>人民币汇率维护</h3><p>系统每天自动同步并保存历史日汇率；订单使用销售日期当天或之前最近一个工作日汇率。手工录入可覆盖同日自动值，CNY/RMB 固定为 1。</p></div>
                <div className={`performance-rate-sync-status ${payload?.exchangeRateSync?.lastError ? "warning" : "good"}`}>
                  <span className={`status-pill ${payload?.exchangeRateSync?.enabled ? "good" : "warning"}`}>{payload?.exchangeRateSync?.enabled ? "自动同步已开启" : "自动同步已关闭"}</span>
                  <strong>{payload?.exchangeRateSync?.lastSuccessAt ? `最近成功 ${formatDateTime(payload.exchangeRateSync.lastSuccessAt)}` : "等待首次自动同步"}</strong>
                  <small>{payload?.exchangeRateSync?.lastError ? `最近异常：${payload.exchangeRateSync.lastError}；旧汇率仍然有效。` : payload?.exchangeRateSync?.lastRateDate ? `已同步至 ${payload.exchangeRateSync.lastRateDate}，每 ${payload.exchangeRateSync.intervalHours} 小时检查一次。` : `首次同步会补齐近 ${payload?.exchangeRateSync?.backfillDays || 120} 天历史汇率。`}</small>
                  <a href={payload?.exchangeRateSync?.providerUrl || "https://frankfurter.dev/"} target="_blank" rel="noreferrer">来源：{payload?.exchangeRateSync?.provider || "Frankfurter"} <ExternalLink size={13} /></a>
                  <button className="ghost-button" type="button" onClick={syncRatesNow} disabled={busy}>{busy ? "同步中" : "立即同步"}</button>
                </div>
                <label>手工汇率生效日 <input type="date" disabled={busy} value={rateDate} onChange={event => { setRateDate(event.target.value); setRateMessage(""); }} /></label>
                <div className="performance-rate-grid">
                  {relevantCurrencies.length ? relevantCurrencies.map((currencyCode) => <label key={currencyCode}><span>{currencyCode} → CNY</span><input type="number" min="0" step="0.00000001" disabled={busy} value={rateDrafts[currencyCode] ?? ""} onChange={(event) => {
                    const next = { ...rateDrafts };
                    if (event.target.value) next[currencyCode] = event.target.value;
                    else delete next[currencyCode];
                    setRateDrafts(next);
                    setRateMessage("");
                  }} placeholder={latestRates.has(currencyCode) ? "最新 " + latestRates.get(currencyCode) : "请输入人民币汇率"} /></label>) : <div className="notice">当前筛选范围没有需要配置的外币。</div>}
                </div>
                <p>仅保存已填写且发生变化的币种，清空输入可取消该项。灰色提示为最新汇率。</p>
                {rateChanges.map(row => <p key={row.currency}>{rateDate} · {row.currency} 同日记录　{row.previous ?? "暂无"} → {row.rateToCny > 0 ? row.rateToCny : "请输入正数"}</p>)}
                <div className="performance-rate-actions"><span role="status">{rateMessage}</span><button className="sync-button" type="button" onClick={saveRates} disabled={busy || loading || !!payload?.materializationStale || !validRates}>确认保存 {rateChanges.length} 项并重算</button></div>
              </section>
            ) : null}
          </div>
        ) : tab === "sources" ? (
          <section className="performance-transaction-panel">
            <div className="performance-transaction-heading">
              <div>
                <p className="eyebrow">Transaction Reconciliation</p>
                <h3>妙手交易 × WMS 履约影子核对</h3>
                <p>妙手提供订单实付与售后，WMS 提供真实出库和仓库归属。拆包按平台订单去重；未达到质量门槛时，系统不会自动替换正式收入。</p>
              </div>
              <span className={`status-pill ${transactionSource?.activationEligible ? "good" : "warning"}`}>{transactionSource?.activationEligible ? "达到切换标准" : "影子核对中"}</span>
            </div>
            <div className="performance-source-flow">
              <article><span>交易 / 退款</span><strong>妙手 ERP</strong><small>{transactionSource?.sync.lastSuccessAt ? `最近完整同步 ${formatDateTime(transactionSource.sync.lastSuccessAt)}` : transactionSource?.sync.lastCompletedAt ? `最近部分同步 ${formatDateTime(transactionSource.sync.lastCompletedAt)}` : "等待首次同步"}</small></article>
              <article><span>出库 / 仓库</span><strong>WMS</strong><small>{payload?.syncedAt ? `数据截至 ${formatDateTime(payload.syncedAt)}` : "等待同步"}</small></article>
              <article><span>国家直营成本</span><strong>产品库 + 补录台账</strong><small>按 SKU、国家和订单日期匹配；产品库优先</small></article>
              <article><span>正式收入口径</span><strong>{transactionSource?.effective === "miaoshou" ? "妙手净销售额" : transactionSource?.effective === "mixed" ? "按店铺：妙手 + WMS" : "WMS 销售额"}</strong><small>请求模式：{transactionSource?.requested === "miaoshou" ? "妙手正式" : transactionSource?.requested === "per_shop" ? "按店铺切换" : transactionSource?.requested === "shadow" ? "影子核对" : "固定 WMS"}</small></article>
            </div>
            <div className="performance-reconciliation-grid">
              <article className={(transactionSource?.reconciliation.orderMatchRate || 0) >= 0.98 ? "good" : "warning"}><span>订单匹配率</span><strong>{formatPercentValue(transactionSource?.reconciliation.orderMatchRate)}</strong><small>{formatNumber(transactionSource?.reconciliation.matchedOrderCount || 0)} / {formatNumber(transactionSource?.reconciliation.eligibleOrderCount || 0)} 单</small></article>
              <article className={(transactionSource?.reconciliation.quantityVarianceRate || 0) <= 0.005 ? "good" : "warning"}><span>数量差异率</span><strong>{formatPercentValue(transactionSource?.reconciliation.quantityVarianceRate)}</strong><small>门槛 ≤ 0.5%</small></article>
              <article className={(transactionSource?.reconciliation.comparableAmountOrders || 0) > 0 && (transactionSource?.reconciliation.amountVarianceRate || 0) <= 0.01 ? "good" : "warning"}><span>金额差异率</span><strong>{(transactionSource?.reconciliation.comparableAmountOrders || 0) > 0 ? formatPercentValue(transactionSource?.reconciliation.amountVarianceRate) : "暂无可比"}</strong><small>{formatNumber(transactionSource?.reconciliation.comparableAmountOrders || 0)} 单可比 · 门槛 ≤ 1%</small></article>
              <article className={(transactionSource?.reconciliation.refundCount || 0) === 0 || (transactionSource?.reconciliation.refundFinalizationRate || 0) >= 0.99 ? "good" : "warning"}><span>退款终态识别</span><strong>{(transactionSource?.reconciliation.refundCount || 0) > 0 ? formatPercentValue(transactionSource?.reconciliation.refundFinalizationRate) : "暂无退款"}</strong><small>{formatNumber(transactionSource?.reconciliation.finalizedRefundCount || 0)} / {formatNumber(transactionSource?.reconciliation.refundCount || 0)} 笔</small></article>
            </div>
            {transactionSource?.reconciliation.blockers.length ? <div className="performance-source-blockers"><strong>当前不能切换妙手正式口径</strong>{transactionSource.reconciliation.blockers.map((item) => <span key={item}>{item}</span>)}</div> : <div className="notice success">双源对账已达到门槛，管理员可将妙手净销售额切为正式收入口径。</div>}
            {transactionSource?.sync.lastError ? <div className="notice danger">最近同步失败：{transactionSource.sync.lastError}</div> : null}
            {(transactionSource?.sync.warnings || []).length ? <div className="notice warning">售后同步警告：{transactionSource!.sync.warnings!.slice(0, 3).join("；")}</div> : null}
            <div className="performance-transaction-actions">
              <span>{transactionMessage || (!transactionSource?.sync.enabled ? "请先在“妙手 ERP”完成 AppKey 授权并同步店铺，再开始交易对账。" : transactionSyncing ? "妙手交易正在后台同步，本页会自动刷新对账结果。" : `首次同步 ${transactionSource?.sync.initialBackfillDays || 90} 天；之后每 ${transactionSource?.sync.intervalMinutes || 5} 分钟按修改时间增量同步订单，售后每 30 分钟同步一次，并每日复扫 90 天售后状态。`)}</span>
              {permissions.manageTransactionSource ? <>
                <button className="ghost-button" type="button" onClick={syncMiaoshouNow} disabled={busy || transactionSyncing || !transactionSource?.sync.enabled}><RefreshCw size={15} className={transactionSyncing ? "spinning" : ""} />{transactionSyncing ? "后台同步中" : "同步当前日期范围"}</button>
                <button className="ghost-button" type="button" onClick={() => changeRevenueSource("shadow")} disabled={busy || transactionSource?.requested === "shadow"}>保持影子核对</button>
                <button className="sync-button" type="button" onClick={() => changeRevenueSource("miaoshou")} disabled={busy || !transactionSource?.activationEligible || transactionSource?.effective === "miaoshou"}>启用妙手正式口径</button>
              </> : null}
            </div>
            <MiaoshouReconciliationDetails source={transactionSource} shopDirectory={payload?.shopDirectory} partitionStats={payload?.partitionStats} summaryStore={payload?.summaryStore} canManage={Boolean(permissions.manageTransactionSource)} onChanged={() => onLoad(payload?.filters || {})} />
          </section>
        ) : tab === "costs" ? (
          <div className="performance-cost-workspace">
          <section className="performance-supplemental-cost-panel">
            <div className="performance-supplemental-cost-heading">
              <div><p className="eyebrow">Supplemental Cost Ledger</p><h3>缺失产品成本补录</h3><p>用于补齐产品库没有对应国家直营成本的 SKU。产品库成本始终优先；补录成本按订单日期匹配最近已生效版本，不会反向覆盖产品库。</p></div>
              <div className="performance-supplemental-cost-metrics">
                <span><strong>{formatNumber(supplementalCosts.filter((row) => row.enabled).length)}</strong>启用版本</span>
                <span><strong>{formatNumber(new Set(supplementalCosts.map((row) => row.sku)).size)}</strong>补录 SKU</span>
              </div>
            </div>
            <div className="performance-supplemental-cost-toolbar">
              <label><Search size={15} /><input value={supplementalCostSearch} onChange={(event) => setSupplementalCostSearch(event.target.value)} placeholder="搜索 SKU、产品、国家或备注" /></label>
              <div>
                <button className="ghost-button" type="button" onClick={downloadSupplementalCostTemplate}><FileText size={15} />下载导入模板</button>
                <button className="ghost-button" type="button" onClick={exportSupplementalCosts} disabled={!supplementalCosts.length}><Download size={15} />导出现有成本</button>
                {permissions.manageCosts ? <>
                  <input ref={supplementalCostFileRef} className="visually-hidden" type="file" accept=".csv,text/csv" onChange={importSupplementalCostFile} />
                  <button className="sync-button" type="button" onClick={() => supplementalCostFileRef.current?.click()} disabled={busy || !!costPreview}><Upload size={15} />{busy ? "处理中" : "导入 CSV"}</button>
                </> : null}
              </div>
            </div>
            <div className={`performance-supplemental-cost-message ${/失败|错误|缺少|为空|必须|重复|无法/.test(supplementalCostMessage) ? "danger" : ""}`}>
              <ShieldCheck size={15} />
              <span>{supplementalCostMessage || (permissions.manageCosts ? "选择 CSV 后先预览差异，确认后整批写入。任意一行有误，整份文件都不会写入。" : "当前账号仅可查看；导入维护需要经营分析维护及经营成本权限。")}</span>
            </div>
            {permissions.manageCosts && costPreview && <CostPreview data={costPreview} busy={busy} cancel={() => setCostPreview(null)} confirm={confirmCostFile} />}
            {costPages > 1 && <nav className="cost-ledger-pages" aria-label="成本台账分页">
              <span>第 {costOffset + 1}–{Math.min(costOffset + costPageSize, filteredSupplementalCosts.length)} 条，共 {formatNumber(filteredSupplementalCosts.length)} 条</span>
              <button className="ghost-button" disabled={!activeCostPage} onClick={() => setCostPage(activeCostPage - 1)}>上一页</button>
              <select aria-label="跳转至成本台账页" value={activeCostPage} onChange={e => setCostPage(Number(e.target.value))}>
                {Array.from({ length: costPages }, (_, i) => <option key={i} value={i}>第 {i + 1} 页</option>)}
              </select>
              <button className="ghost-button" disabled={activeCostPage >= costPages - 1} onClick={() => setCostPage(activeCostPage + 1)}>下一页</button>
            </nav>}
            <div ref={costTableRef} className="performance-supplemental-cost-table-wrap">
              <div className="performance-supplemental-cost-table">
                <div className="performance-supplemental-cost-row head"><span>SKU / 产品</span><span>国家</span><span>人民币单位成本</span><span>生效日期</span><span>状态</span><span>更新记录</span></div>
                {filteredSupplementalCosts.slice(costOffset, costOffset + costPageSize).map((row) => (
                  <article className={`performance-supplemental-cost-row ${row.enabled ? "" : "disabled"}`} key={`${row.sku}|${row.countryKey}|${row.effectiveDate}`}>
                    <span><strong>{row.sku}</strong><small>{row.productName || "产品库未建档 / 未填写名称"}</small></span>
                    <span><strong>{row.countryName || row.countryKey}</strong><small>{row.countryKey}</small></span>
                    <strong>{formatCny(row.unitCostCny)}</strong>
                    <span><strong>{row.effectiveDate}</strong><small>按订单日期取最近版本</small></span>
                    <span><i className={`status-pill ${row.enabled ? "good" : "muted"}`}>{row.enabled ? "已启用" : "已停用"}</i><small>{row.note || "无备注"}</small></span>
                    <span><strong>{row.updatedBy || "管理员"}</strong><small>{row.updatedAt ? formatDateTime(row.updatedAt) : "时间未记录"}</small></span>
                  </article>
                ))}
                {!filteredSupplementalCosts.length ? <div className="performance-supplemental-cost-empty"><DatabaseZap size={25} /><strong>{supplementalCosts.length ? "没有符合搜索条件的成本" : "尚未补录产品成本"}</strong><span>{supplementalCosts.length ? "清空搜索后查看全部记录。" : "先下载模板，填写后导入；系统只会用于产品库成本缺失的订单行。"}</span></div> : null}
              </div>
            </div>
          </section>
          <section className="performance-cost-rule-panel">
            <div className="performance-cost-rule-heading">
              <div><p className="eyebrow">Packaging Cost</p><h3>国家打包费规则</h3><p>打包费先按整张订单总件数计算，再按各 SKU 件数比例分摊。所有金额均为人民币，并计入销售成本和预估毛利。</p></div>
              <span className={`status-pill ${permissions.manageCosts ? "good" : "warning"}`}>{permissions.manageCosts ? "可编辑" : "仅查看"}</span>
            </div>
            <div className="performance-cost-rule-grid">
              {packagingRuleDrafts.map((rule) => (
                <article key={rule.countryKey} className={!rule.enabled ? "disabled" : ""}>
                  <header>
                    <span><strong>{rule.countryName}</strong><small>{rule.countryKey}</small></span>
                    <label className="performance-rule-switch"><input type="checkbox" checked={rule.enabled} onChange={(event) => updatePackagingRule(rule.countryKey, { enabled: event.target.checked })} disabled={!permissions.manageCosts} /><span>{rule.enabled ? "已启用" : "已停用"}</span></label>
                  </header>
                  <div className="performance-cost-rule-fields">
                    <label><span>计费方式</span><select value={rule.mode} onChange={(event) => updatePackagingRule(rule.countryKey, { mode: event.target.value as "tiered" | "flat" })} disabled={!permissions.manageCosts}><option value="tiered">按件数阶梯</option><option value="flat">每单固定</option></select></label>
                    <label><span>{rule.mode === "flat" ? "每单费用（元）" : "基础费用（元）"}</span><input type="number" min="0" step="0.01" value={rule.baseFeeCny} onChange={(event) => updatePackagingRule(rule.countryKey, { baseFeeCny: Number(event.target.value) })} disabled={!permissions.manageCosts} /></label>
                    {rule.mode === "tiered" ? <>
                      <label><span>基础费包含件数</span><input type="number" min="0" step="1" value={rule.includedQuantity} onChange={(event) => updatePackagingRule(rule.countryKey, { includedQuantity: Math.max(0, Math.floor(Number(event.target.value))) })} disabled={!permissions.manageCosts} /></label>
                      <label><span>超出每件加收（元）</span><input type="number" min="0" step="0.01" value={rule.additionalFeePerItemCny} onChange={(event) => updatePackagingRule(rule.countryKey, { additionalFeePerItemCny: Number(event.target.value) })} disabled={!permissions.manageCosts} /></label>
                    </> : null}
                  </div>
                  <p>{rule.enabled ? (rule.mode === "flat" ? `每张订单固定 ${formatCny(rule.baseFeeCny)}` : `1–${formatNumber(rule.includedQuantity)} 件 ${formatCny(rule.baseFeeCny)}，超出后每件 +${formatCny(rule.additionalFeePerItemCny)}`) : "该国家暂不计入打包费"}</p>
                </article>
              ))}
            </div>
            <div className="performance-rate-actions"><span>{packagingMessage || (permissions.manageCosts ? "修改后保存，将立即清除分析缓存并重算。" : "需要经营分析维护及经营成本权限才可修改。")}</span>{permissions.manageCosts ? <button className="sync-button" type="button" onClick={savePackagingRules} disabled={busy || !packagingRuleDrafts.length}>{busy ? "保存中" : "保存规则并重算"}</button> : null}</div>
          </section>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function browserDateInput(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function recentBrowserDateRange(days: number) {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - Math.max(0, days - 1));
  return { dateFrom: browserDateInput(from), dateTo: browserDateInput(to) };
}

function OrderAnalysisPage({
  payload,
  onLoadOrderAnalysis,
  onUpdateShopAlias,
  onSyncOrders,
  syncing,
  canSync,
  canManageSettings,
}: {
  payload: OrderAnalysisPayload | null;
  onLoadOrderAnalysis: (input?: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; keyword?: string; scope?: "russia" | "shenniu" | "all" }) => Promise<void>;
  onUpdateShopAlias: (shopName: string, alias: string) => Promise<void>;
  onSyncOrders: () => Promise<void>;
  syncing: boolean;
  canSync: boolean;
  canManageSettings: boolean;
}) {
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [scope, setScope] = React.useState<"russia" | "shenniu" | "all">("shenniu");
  const [country, setCountry] = React.useState("");
  const [warehouseId, setWarehouseId] = React.useState("");
  const [platform, setPlatform] = React.useState("");
  const [shopName, setShopName] = React.useState("");
  const [projectGroup, setProjectGroup] = React.useState("");
  const [keywordDraft, setKeywordDraft] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [previewImage, setPreviewImage] = React.useState<{ url: string; title: string } | null>(null);
  const [aliasEditor, setAliasEditor] = React.useState<{ rawShopName: string; currentLabel: string; value: string } | null>(null);
  const [aliasMessage, setAliasMessage] = React.useState("");
  const [moreFilters, setMoreFilters] = React.useState(false);
  const dimensions = [
    country && (payload?.options.countries.find(item => item.value === country)?.label || country),
    warehouseId && (payload?.options.warehouses.find(item => item.warehouseId === warehouseId)?.warehouseName || warehouseId),
    platform && (payload?.options.platforms.find(item => item.value === platform)?.label || platform),
    projectGroup && (payload?.options.projectGroups.find(item => item.value === projectGroup)?.label || projectGroup),
    shopName && (payload?.options.shops.find(item => item.value === shopName)?.label || shopName),
  ].filter(Boolean);
  const filters = payload?.filters;
  const counts = payload?.counts;
  const maxDaily = Math.max(...(payload?.daily || []).map((item) => item.orderCount), 1);
  const dailyTrend = payload?.daily || [];
  const dailyPoints = dailyTrend.map((item, index) => {
    const x = dailyTrend.length <= 1 ? 50 : (index / (dailyTrend.length - 1)) * 100;
    const y = 88 - (item.orderCount / maxDaily) * 72;
    return { ...item, x, y };
  });
  const dailyLinePath = dailyPoints.map((item, index) => `${index === 0 ? "M" : "L"} ${item.x.toFixed(2)} ${item.y.toFixed(2)}`).join(" ");
  const dailyAreaPath = dailyPoints.length ? `${dailyLinePath} L ${dailyPoints[dailyPoints.length - 1].x.toFixed(2)} 96 L ${dailyPoints[0].x.toFixed(2)} 96 Z` : "";
  const orderAnalysisReady = Boolean(payload && filters && (payload.syncState?.complete ?? true));

  React.useEffect(() => {
    if (!filters) return;
    setDateFrom((current) => current || filters.dateFrom || "");
    setDateTo((current) => current || filters.dateTo || "");
    setCountry((current) => current || filters.country || "");
    setWarehouseId((current) => current || filters.warehouseId || "");
    setPlatform((current) => current || filters.platform || "");
    setShopName((current) => current || filters.shopName || "");
    setProjectGroup((current) => current || filters.projectGroup || "");
    setKeywordDraft((current) => current || filters.keyword || "");
    setScope(payload?.scope === "all" ? "all" : payload?.scope === "russia" ? "russia" : "shenniu");
  }, [filters?.dateFrom, filters?.dateTo, payload?.scope]);

  React.useEffect(() => {
    if (!aliasEditor) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) setAliasEditor(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [aliasEditor, loading]);

  async function submitFilters(event?: React.FormEvent) {
    event?.preventDefault();
    setLoading(true);
    try {
      await onLoadOrderAnalysis({ dateFrom, dateTo, country, warehouseId, platform, shopName, projectGroup, keyword: keywordDraft, scope });
    } finally {
      setLoading(false);
    }
  }

  async function resetFilters() {
    const range = recentBrowserDateRange(90);
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
    setCountry("");
    setWarehouseId("");
    setPlatform("");
    setShopName("");
    setProjectGroup("");
    setKeywordDraft("");
    setLoading(true);
    try {
      await onLoadOrderAnalysis({ ...range, scope });
    } finally {
      setLoading(false);
    }
  }

  async function applyRecentRange(days: number) {
    const range = recentBrowserDateRange(days);
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
    setLoading(true);
    try {
      await onLoadOrderAnalysis({ ...range, country, warehouseId, platform, shopName, projectGroup, keyword: keywordDraft, scope });
    } finally {
      setLoading(false);
    }
  }

  function editShopAlias(rawShopName: string, currentLabel: string) {
    if (!rawShopName || rawShopName === "未识别店铺") return;
    setAliasMessage("");
    setAliasEditor({ rawShopName, currentLabel, value: currentLabel === rawShopName ? "" : currentLabel });
  }

  async function saveShopAlias() {
    if (!aliasEditor) return;
    setLoading(true);
    try {
      await onUpdateShopAlias(aliasEditor.rawShopName, aliasEditor.value.trim());
      setAliasMessage(aliasEditor.value.trim() ? "店铺别称已保存。" : "已恢复店铺原名称。");
      setAliasEditor(null);
    } catch (error) {
      setAliasMessage(error instanceof Error ? error.message : "店铺别称保存失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="movement-page analysis-layout order-analysis-page">
      <section className="library-hero movement-hero">
        <div>
          <div className="analysis-caption">
            <h2>订单分析中心</h2>
            <AnalysisJump target="order-reconcile">出库对账</AnalysisJump>
            <AnalysisJump target="order-ranks">趋势与排行</AnalysisJump>
            <AnalysisJump target="order-products">产品排行</AnalysisJump>
          </div>
          <details className="analysis-help">
            <summary>统计说明</summary>
            <span>按同一口径核对订单数、SKU 行和出库件数；默认聚焦马来、越南、印尼三个目标仓，也可切换俄罗斯或全部仓库。</span>
          </details>
          <div className="source-row">
            <span className={`status-pill ${payload?.syncState?.complete ? "good" : "warning"}`}>{payload?.syncState?.running ? "订单同步中（临时数据）" : payload?.syncState?.complete ? "订单覆盖完整" : payload?.syncedAt ? "订单覆盖不足" : "等待订单同步"}</span>
            <span>{payload?.syncedAt ? new Date(payload.syncedAt).toLocaleString("zh-CN") : "先同步订单后可查看分析"}</span>
          </div>
        </div>
        {canSync ? (
          <button className="sync-button" type="button" onClick={() => onSyncOrders()} disabled={syncing}>
            <RefreshCw size={16} className={syncing ? "spinning" : ""} />
            {syncing ? "同步中" : "重同步近90天订单"}
          </button>
        ) : <span className="status-pill muted">只读分析</span>}
      </section>

      <form className="order-analysis-filter panel" onSubmit={submitFilters}>
        <div className="order-analysis-date-presets" role="group" aria-label="快捷时间范围">
          <span>快捷范围</span>
          {[7, 30, 90].map((days) => (
            <button className="ghost-button compact-button" type="button" key={days} onClick={() => void applyRecentRange(days)} disabled={loading}>
              近 {days} 天
            </button>
          ))}
        </div>
        <label>
          <span>对账范围</span>
          <select value={scope} onChange={(event) => { setScope(event.target.value as "russia" | "shenniu" | "all"); setCountry(""); setWarehouseId(""); }}>
            <option value="shenniu">东南亚三国仓</option>
            <option value="russia">俄罗斯仓</option>
            <option value="all">全部仓库</option>
          </select>
        </label>
        <label>
          <span>开始日期</span>
          <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </label>
        <label>
          <span>结束日期</span>
          <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </label>
        <label className="order-analysis-keyword">
          <span>搜索</span>
          <input value={keywordDraft} onChange={(event) => setKeywordDraft(event.target.value)} placeholder="订单号、SKU、商品名" />
        </label>
        <div className="order-analysis-actions">
          <button className="ghost-button" type="button" aria-expanded={moreFilters} aria-controls="order-dimensions"
            onClick={() => setMoreFilters(value => !value)}>
            {moreFilters ? "收起筛选" : "更多筛选"}{dimensions.length ? `（${dimensions.length}）` : ""}
          </button>
          <button className="ghost-button" type="button" onClick={resetFilters} disabled={loading}>清空</button>
          <button className="sync-button" type="submit" disabled={loading}>{loading ? "查询中" : "查询"}</button>
        </div>
        <div id="order-dimensions" hidden={!moreFilters}>
        {moreFilters && <>
          <label>
            <span>国家</span>
            <select value={country} onChange={(event) => setCountry(event.target.value)}>
              <option value="">全部国家</option>
              {payload?.options.countries.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>
            <span>仓库</span>
            <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
              <option value="">全部仓库</option>
              {payload?.options.warehouses.map((item) => <option key={item.warehouseId} value={item.warehouseId}>{item.warehouseName}</option>)}
            </select>
          </label>
          <label>
            <span>平台</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="">全部平台</option>
              {payload?.options.platforms.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>
            <span>项目组</span>
            <select value={projectGroup} onChange={(event) => setProjectGroup(event.target.value)}>
              <option value="">全部项目组</option>
              {payload?.options.projectGroups.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>
            <span>店铺</span>
            <select value={shopName} onChange={(event) => setShopName(event.target.value)}>
              <option value="">全部店铺</option>
              {payload?.options.shops.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </>}
        </div>
        {!moreFilters && dimensions.length > 0 && <small className="order-selection">筛选条件 · {dimensions.join(" / ")}</small>}
      </form>

      <section className="metric-strip movement-metrics">
        <Metric title="订单数" value={orderAnalysisReady ? formatNumber(counts?.orderCount || 0) : "—"} note={orderAnalysisReady ? "按订单号去重" : "正在读取近90天订单"} icon={FileText} tone="blue" />
        <Metric title="出库件数" value={orderAnalysisReady ? formatNumber(counts?.quantity || 0) : "—"} note={orderAnalysisReady ? `${formatNumber(counts?.orderLines || 0)} 条 SKU 行` : "等待订单数据"} icon={PackageCheck} tone="green" />
        <Metric title="项目组" value={orderAnalysisReady ? formatNumber(counts?.projectGroupCount || 0) : "—"} note={orderAnalysisReady ? `${formatNumber(counts?.shopCount || 0)} 个店铺` : "等待订单数据"} icon={ShoppingBag} tone="orange" />
        <Metric title="SKU 数" value={orderAnalysisReady ? formatNumber(counts?.skuCount || 0) : "—"} note={orderAnalysisReady ? `${formatNumber(counts?.platformCount || 0)} 个平台` : "等待订单数据"} icon={Boxes} tone="red" />
      </section>

      {orderAnalysisReady && counts && (counts.amountsByCurrency?.length || counts.excludedLines) ? (
        <section className="order-currencies" aria-label="订单原币金额">
          <div><strong>订单原币金额</strong><small>按币种分别汇总 · 当前筛选范围</small></div>
          {counts.amountsByCurrency?.map(item => <span key={item.currency}>{formatOriginalAmount(item.amount, item.currency)}</span>)}
          {Boolean(counts.excludedLines) && <small role="status">{formatNumber(counts.excludedLines ?? 0)} 行金额或币种待核验，未计入汇总</small>}
        </section>
      ) : null}
      {(counts?.unrecognizedShopRows || 0) > 0 ? (
        <div className="notice warning">
          当前仍有 {formatNumber(counts?.unrecognizedShopRows || 0)} 条俄罗斯订单未识别店铺。新版本已接入 YunWMS 的 platform_shop 字段，重同步俄罗斯订单后会补齐。
        </div>
      ) : null}



      <section className="panel order-analysis-panel" id="order-reconcile" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Outbound Reconciliation</p>
            <h2>仓库出库对账</h2>
            <small>订单数按订单号去重；SKU 行和出库件数分别展示，避免把“单”与“件”混为一谈。</small>
          </div>
          <span className="status-pill muted">取消 {formatNumber(counts?.cancelledOrderCount || 0)} · 退货/退款 {formatNumber(counts?.returnedOrderCount || 0)} · 异常/拦截 {formatNumber(counts?.exceptionOrderCount || 0)}</span>
        </div>
        <div className="order-rank-list">
          {(payload?.byWarehouse || []).map((item) => (
            <div key={item.key}>
              <strong>{item.key}</strong>
              <span>{orderAnalysisReady ? "" : "临时值 · "}{formatNumber(item.orderCount)} 单 · {formatNumber(item.orderLines)} SKU 行 · {formatNumber(item.quantity)} 件 · {formatNumber(item.skuCount)} SKU{orderAnalysisReady ? "" : " · 待完整同步后发布"}</span>
            </div>
          ))}
          {!payload?.byWarehouse?.length ? <div className="stockup-empty">当前范围暂无可对账的出库订单。</div> : null}
        </div>
      </section>

      {payload?.syncState && !payload.syncState.complete ? (
        <div className="notice warning" role="status">
          当前对账结果尚未发布为正式口径；{payload.syncState.running ? "订单后台同步仍在运行" : "存在未完成或分页不完整的仓库"}。
          {payload.syncState.incompleteWarehouses.length ? ` 待核验：${payload.syncState.incompleteWarehouses.map((item) => `${item.warehouseName}${item.reason === "zero_orders" ? "（近90天为0单）" : ""}`).join("、")}。` : ""}
        </div>
      ) : null}

      <section className="order-analysis-grid" id="order-ranks" tabIndex={-1}>
        <article className="panel order-analysis-panel order-trend-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Daily Trend</p>
              <h2>每日订单量</h2>
            </div>
          </div>
          <div className="order-line-chart">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="每日订单量趋势折线图">
              {dailyAreaPath ? <path className="order-line-area" d={dailyAreaPath} /> : null}
              {dailyLinePath ? <path className="order-line-path" d={dailyLinePath} /> : null}
              {dailyPoints.map((item) => (
                <circle key={item.key} className="order-line-point" cx={item.x} cy={item.y} r="1.8">
                  <title>{`${item.key}：${formatNumber(item.orderCount)} 单 / ${formatNumber(item.quantity)} 件`}</title>
                </circle>
              ))}
            </svg>
            <div className="order-line-axis">
              {dailyPoints.map((item) => (
                <span key={item.key}>{item.key.slice(5)}</span>
              ))}
            </div>
          </div>
        </article>
        <article className="panel order-analysis-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Project Ranking</p>
              <h2>项目组排行</h2>
            </div>
          </div>
          <div className="order-rank-list">
            {(payload?.byProjectGroup || []).slice(0, 12).map((item) => (
              <div key={item.key}>
                <strong>{item.key}</strong>
                <span>{formatNumber(item.orderCount)} 单 · {formatNumber(item.quantity)} 件 · {formatNumber(item.skuCount)} SKU</span>
              </div>
            ))}
          </div>
        </article>
        <article className="panel order-analysis-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Shop Ranking</p>
              <h2>店铺排行</h2>
            </div>
          </div>
          <div className="order-rank-list shop-rank-list">
            {(payload?.byShop || []).slice(0, 12).map((item) => {
              const shop = payload?.options.shops.find((row) => row.label === item.key || row.value === item.key);
              return (
              <div key={item.key}>
                <button
                  className="shop-alias-button"
                  type="button"
                  onClick={() => canManageSettings && editShopAlias(shop?.rawName || shop?.value || item.key, item.key)}
                  title={canManageSettings ? "设置店铺别称" : "当前账号仅可查看"}
                  disabled={!canManageSettings}
                >
                  <strong>{item.key}</strong>
                  {shop?.alias ? <small>{shop.rawName}</small> : null}
                </button>
                <span>{formatNumber(item.orderCount)} 单 · {formatNumber(item.quantity)} 件 · {formatNumber(item.skuCount)} SKU</span>
              </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="panel order-analysis-panel" id="order-products" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Product Ranking</p>
            <h2>产品排行</h2>
          </div>
          <span className="status-pill muted">{formatNumber(payload?.byProduct.length || 0)} 个产品</span>
        </div>
        <div className="order-analysis-table">
          <div className="order-analysis-row order-analysis-head">
            <span>产品</span>
            <span>SKU</span>
            <span>订单数</span>
            <span>出库件数</span>
            <span>SKU 行</span>
            <span>店铺数</span>
            <span>平台数</span>
          </div>
          <ReportRows key={"byProduct" + JSON.stringify(payload?.filters)} rows={(payload?.byProduct || [])}>{(item, index) => (
            <article className="order-analysis-row" key={item.key}>
              <span className="order-product-cell">
                <button
                  className="order-product-thumb"
                  type="button"
                  onClick={() => item.imageUrl && setPreviewImage({ url: item.imageUrl, title: item.productName })}
                  disabled={!item.imageUrl}
                  title={item.imageUrl ? "点击查看大图" : "暂无图片"}
                >
                  {item.imageUrl ? <img loading="lazy" decoding="async" src={item.imageUrl} alt={`${item.productName || item.sku || "产品"}缩略图`} /> : <PackageCheck size={18} />}
                </button>
                <span><strong>{index + 1}. {item.productName}</strong><small>{item.sku}</small></span>
              </span>
              <span>{item.sku}</span>
              <strong>{formatNumber(item.orderCount)}</strong>
              <strong>{formatNumber(item.quantity)}</strong>
              <span>{formatNumber(item.orderLines)}</span>
              <span>{formatNumber(item.shopCount)}</span>
              <span>{formatNumber(item.platformCount)}</span>
            </article>
          )}</ReportRows>
        </div>
      </section>
      {aliasMessage ? <div className="notice good compact-notice" role="status">{aliasMessage}</div> : null}
      {aliasEditor ? (
        <div className="shop-alias-modal" role="dialog" aria-modal="true" aria-labelledby="shop-alias-title">
          <button className="modal-backdrop" type="button" onClick={() => setAliasEditor(null)} aria-label="关闭店铺别称编辑" />
          <form className="shop-alias-dialog" onSubmit={(event) => { event.preventDefault(); void saveShopAlias(); }}>
            <div>
              <p className="eyebrow">Shop Alias</p>
              <h3 id="shop-alias-title">设置店铺别称</h3>
              <span>原名称：{aliasEditor.rawShopName}</span>
            </div>
            <label>
              <span>店铺别称</span>
              <input autoFocus value={aliasEditor.value} onChange={(event) => setAliasEditor((current) => current ? { ...current, value: event.target.value } : current)} placeholder="留空则恢复原名称" />
            </label>
            <div className="shop-alias-actions">
              <button className="ghost-button" type="button" onClick={() => setAliasEditor(null)} disabled={loading}>取消</button>
              <button className="sync-button" type="submit" disabled={loading}>{loading ? "保存中" : "保存"}</button>
            </div>
          </form>
        </div>
      ) : null}
      {previewImage ? (
        <div className="order-image-lightbox" role="dialog" aria-modal="true" aria-label="产品图片预览">
          <button className="modal-backdrop" type="button" onClick={() => setPreviewImage(null)} aria-label="关闭图片预览" />
          <figure>
            <button className="icon-button" type="button" onClick={() => setPreviewImage(null)} aria-label="关闭图片预览"><X size={18} /></button>
            <img src={previewImage.url} alt={previewImage.title} />
            <figcaption>{previewImage.title}</figcaption>
          </figure>
        </div>
      ) : null}
    </main>
  );
}

function movementComparisonStatusTone(status: string) {
  if (status === "健康" || status === "正常") return "good";
  if (status === "缺货" || status === "滞销") return "danger";
  if (status === "无记录" || status === "无动销数据") return "muted";
  return "warning";
}

function movementComparisonChangeTone(changeType: string) {
  if (changeType === "improved") return "good";
  if (changeType === "worsened") return "danger";
  if (changeType === "unchanged") return "muted";
  return "warning";
}

function formatComparisonQty(value: number | null) {
  return value === null ? "—" : formatNumber(value);
}

function formatSignedComparisonQty(value: number | null) {
  if (value === null) return "—";
  if (value > 0) return `+${formatNumber(value)}`;
  return formatNumber(value);
}

function MovementAnalysisPage({
  initialFilters,
  movementHistoryPayload,
  onLoadMovementHistory,
  onCaptureMovementHistory,
  canCapture,
  canExport,
  canCompare,
}: {
  initialFilters: NonNullable<Parameters<typeof fetchMovementHistory>[0]>;
  movementHistoryPayload: MovementHistoryPayload | null;
  onLoadMovementHistory: (input?: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string }) => Promise<void>;
  onCaptureMovementHistory: (input?: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string }) => Promise<MovementHistoryPayload>;
  canCapture: boolean;
  canExport: boolean;
  canCompare: boolean;
}) {
  const [busy, setBusy] = React.useState(false);
  const [date, setDate] = React.useState(initialFilters.date || "");
  const [from, setFrom] = React.useState(initialFilters.from || "");
  const [to, setTo] = React.useState(initialFilters.to || "");
  const [warehouseId, setWarehouseId] = React.useState(initialFilters.warehouseId || "");
  const [sku, setSku] = React.useState(initialFilters.sku || "");
  const [timezone, setTimezone] = React.useState(initialFilters.timezone || "Asia/Shanghai");
  const [pageSize, setPageSize] = React.useState(50);
  const [page, setPage] = React.useState(1);
  const [comparisonBusy, setComparisonBusy] = React.useState(false);
  const [comparisonPeriod, setComparisonPeriod] = React.useState<MovementComparisonPeriod>("month");
  const [comparisonAnchorDate, setComparisonAnchorDate] = React.useState("");
  const [comparisonFrom, setComparisonFrom] = React.useState("");
  const [comparisonTo, setComparisonTo] = React.useState("");
  const [comparisonWarehouseId, setComparisonWarehouseId] = React.useState("");
  const [comparisonSku, setComparisonSku] = React.useState("");
  const [comparisonView, setComparisonView] = React.useState("all");
  const [comparisonPayload, setComparisonPayload] = React.useState<MovementComparisonPayload | null>(null);
  const [comparisonMessage, setComparisonMessage] = React.useState("");
  const [historyExportMessage, setHistoryExportMessage] = React.useState("");
  const [comparisonPage, setComparisonPage] = React.useState(1);
  const comparisonAutoLoaded = React.useRef(false);
  const comparisonRequest = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => comparisonRequest.current?.abort(), []);
  const snapshot = movementHistoryPayload?.snapshot || null;
  const rows = snapshot?.rows || [];
  const totals = snapshot?.totals;
  const dates = movementHistoryPayload?.dates || [];
  const timezones = movementHistoryPayload?.timezones?.length ? movementHistoryPayload.timezones : ["Asia/Shanghai"];
  const warehouses = movementHistoryPayload?.warehouseOptions || [];
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const trend = movementHistoryPayload?.trend || [];
  const maxTrendValue = Math.max(1, ...trend.map((item) => Math.max(item.sales30, item.sales90, item.availableQty)));
  const comparisonRows = React.useMemo(() => {
    const source = comparisonPayload?.rows || [];
    if (comparisonView === "changed") return source.filter((item) => item.changeType !== "unchanged");
    if (comparisonView === "worsened") return source.filter((item) => item.changeType === "worsened");
    if (comparisonView === "inventory_anomaly") return source.filter((item) => item.inventoryAnomaly);
    if (comparisonView === "slow") return source.filter((item) => item.currentMovementClass === "慢销");
    if (comparisonView === "stagnant") return source.filter((item) => item.currentMovementClass === "滞销");
    if (comparisonView === "normal") return source.filter((item) => item.currentMovementClass === "正常");
    return source;
  }, [comparisonPayload, comparisonView]);
  const comparisonPageSize = 50;
  const comparisonTotalPages = Math.max(1, Math.ceil(comparisonRows.length / comparisonPageSize));
  const safeComparisonPage = Math.min(comparisonPage, comparisonTotalPages);
  const visibleComparisonRows = comparisonRows.slice((safeComparisonPage - 1) * comparisonPageSize, safeComparisonPage * comparisonPageSize);

  React.useEffect(() => {
    if (!movementHistoryPayload) return;
    setTimezone((current) => current || movementHistoryPayload.timezone || "Asia/Shanghai");
    setDate((current) => current || movementHistoryPayload.selectedDate || "");
  }, [movementHistoryPayload?.selectedDate, movementHistoryPayload?.timezone]);

  React.useEffect(() => {
    setPage(1);
  }, [date, from, to, warehouseId, sku, timezone, pageSize]);

  React.useEffect(() => {
    setComparisonPage(1);
  }, [comparisonView, comparisonPayload]);

  const currentFilters = React.useMemo(() => ({
    date,
    from,
    to,
    warehouseId,
    sku,
    timezone,
  }), [date, from, to, warehouseId, sku, timezone]);

  async function loadComparison(overrides: Partial<{
    period: MovementComparisonPeriod;
    anchorDate: string;
    from: string;
    to: string;
    warehouseId: string;
    sku: string;
    timezone: string;
  }> = {}) {
    const selectedPeriod = overrides.period || comparisonPeriod;
    const selectedAnchorDate = overrides.anchorDate || comparisonAnchorDate || movementHistoryPayload?.selectedDate || new Date().toISOString().slice(0, 10);
    const selectedFrom = overrides.from ?? comparisonFrom;
    const selectedTo = overrides.to ?? comparisonTo;
    if (selectedPeriod === "custom" && (!selectedFrom || !selectedTo)) {
      setComparisonMessage("自定义周期需要选择开始日期和结束日期。");
      return;
    }
    comparisonAutoLoaded.current = true;
    comparisonRequest.current?.abort();
    const controller = new AbortController();
    comparisonRequest.current = controller;
    setComparisonBusy(true);
    setComparisonMessage("");
    try {
      const result = await fetchMovementComparison({
        period: selectedPeriod,
        anchorDate: selectedPeriod === "custom" ? undefined : selectedAnchorDate,
        from: selectedPeriod === "custom" ? selectedFrom : undefined,
        to: selectedPeriod === "custom" ? selectedTo : undefined,
        warehouseId: overrides.warehouseId ?? comparisonWarehouseId,
        sku: overrides.sku ?? comparisonSku,
        timezone: overrides.timezone || timezone,
      }, controller.signal);
      if (controller.signal.aborted) return;
      setComparisonPayload(result);
      setComparisonPage(1);
      setComparisonMessage(result.baselineAvailable
        ? `已对比 ${result.ranges.current.label} 与 ${result.ranges.previous.label}`
        : "当前区间有快照，但没有找到上期基准快照。");
    } catch (error) {
      if (controller.signal.aborted) return;
      setComparisonMessage(error instanceof Error ? error.message : "动销与库存对比加载失败");
    } finally {
      if (!controller.signal.aborted) setComparisonBusy(false);
    }
  }

  React.useEffect(() => {
    const anchorDate = movementHistoryPayload?.selectedDate || "";
    if (!canCompare || !anchorDate || comparisonAutoLoaded.current) return;
    setComparisonAnchorDate(anchorDate);
    return afterSummary(() => {
      if (!comparisonAutoLoaded.current) void loadComparison({ anchorDate, period: "month", timezone: movementHistoryPayload?.timezone || timezone });
    });
  }, [canCompare, movementHistoryPayload?.selectedDate]);

  async function applyFilters(next = currentFilters) {
    setBusy(true);
    try {
      await onLoadMovementHistory(next);
    } finally {
      setBusy(false);
    }
  }

  async function captureSnapshot() {
    setBusy(true);
    try {
      const result = await onCaptureMovementHistory({ ...currentFilters, date: date || undefined, timezone });
      setDate(result.selectedDate || result.snapshot?.date || date);
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    setBusy(true);
    setHistoryExportMessage("");
    try {
      const blob = await downloadMovementHistoryCsv(currentFilters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const range = date || [from, to].filter(Boolean).join("_") || "all";
      link.href = url;
      link.download = `movement-history-${range}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setHistoryExportMessage("动销历史 CSV 已下载。");
    } catch (error) {
      setHistoryExportMessage(error instanceof Error ? error.message : "动销历史导出失败");
    } finally {
      setBusy(false);
    }
  }

  function exportComparisonCsv() {
    if (!comparisonPayload || !comparisonRows.length) return;
    const header = ["本期", "基期", "仓库", "SKU", "产品", "基期状态", "本期状态", "状态变化", "期初在库", "期间出库", "理论期末", "实际期末", "库存差异", "差异率", "订单覆盖完整", "排查提示"];
    const data = comparisonRows.map((item) => [
      comparisonPayload.currentSnapshot?.date || comparisonPayload.ranges.current.label,
      comparisonPayload.previousSnapshot?.date || comparisonPayload.ranges.previous.label,
      item.warehouseName,
      item.sku,
      item.productName,
      item.previousStatus,
      item.currentStatus,
      item.changeLabel,
      item.openingOnHandQty,
      item.outboundQty,
      item.expectedClosingQty,
      item.closingOnHandQty,
      item.inventoryVarianceQty,
      item.inventoryVarianceRate === null ? "" : `${(item.inventoryVarianceRate * 100).toFixed(1)}%`,
      item.orderCoverage.complete ? "是" : "否",
      item.inventoryExplanation,
    ]);
    downloadTextFile(
      `tongzhou-movement-inventory-comparison-${comparisonPayload.ranges.current.from}-${comparisonPayload.ranges.current.to}.csv`,
      [header, ...data].map((row) => row.map(csvCell).join(",")).join("\n"),
      "text/csv;charset=utf-8",
    );
    setComparisonMessage(`已导出 ${formatNumber(comparisonRows.length)} 条动销与库存对比记录。`);
  }

  return (
    <main className="movement-page analysis-layout movement-analysis-page">
      <section className="library-hero movement-hero">
        <div>
          <div className="analysis-caption">
            <h2>动销分析</h2>
            {canCompare && <AnalysisJump target="movement-compare">库存对比</AnalysisJump>}
            <AnalysisJump target="movement-trend">趋势图</AnalysisJump>
            <AnalysisJump target="movement-rows">历史明细</AnalysisJump>
          </div>
          <details className="analysis-help">
            <summary>统计说明</summary>
            <span>按日保存 SKU 与仓库维度的动销快照，支持历史查看、趋势对比、时区口径筛选和 CSV 导出。</span>
          </details>
          <div className="source-row">
            <span className={`status-pill ${snapshot ? "good" : "warning"}`}>{snapshot ? "历史快照已生成" : "暂无动销快照"}</span>
            <span>{snapshot?.capturedAt ? new Date(snapshot.capturedAt).toLocaleString("zh-CN") : "可先生成今日动销快照"}</span>
            {(movementHistoryPayload?.versions?.length || 0) > 1 ? <span>同日保留 {formatNumber(movementHistoryPayload?.versions?.length || 0)} 个审计版本</span> : null}
          </div>
        </div>
        {canCapture ? (
          <button className="sync-button" type="button" onClick={captureSnapshot} disabled={busy}>
            <DatabaseZap size={16} />
            {busy ? "处理中" : "生成今日快照"}
          </button>
        ) : <span className="status-pill muted">只读分析</span>}
      </section>

      {historyExportMessage ? <div className="notice warning compact-notice" role="status">{historyExportMessage}</div> : null}

      <section className="panel movement-history-toolbar">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">History Query</p>
            <h2>历史筛选</h2>
            <span>日期筛选按所选时区生成日界线；导出会沿用当前筛选条件。</span>
          </div>
          <div className="movement-history-actions">
            <button className="ghost-button" type="button" onClick={() => applyFilters()} disabled={busy}>
              <Search size={16} />
              查询
            </button>
            {canExport ? (
              <button className="ghost-button" type="button" onClick={exportCsv} disabled={!snapshot || busy}>
                <Download size={16} />
                导出 CSV
              </button>
            ) : null}
          </div>
        </div>
        <div className="movement-history-filters">
          <label>
            <span>快照日期</span>
            <select value={date} onChange={(event) => setDate(event.target.value)} disabled={busy || !dates.length}>
              {dates.length ? dates.map((item) => (
                <option key={`${item.timezone}-${item.date}`} value={item.date}>{item.date} · {formatNumber(item.rowCount)} 行</option>
              )) : <option value="">暂无快照</option>}
            </select>
          </label>
          <label>
            <span>开始日期</span>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            <span>结束日期</span>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          <label>
            <span>时区</span>
            <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              {timezones.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span>仓库</span>
            <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} disabled={!warehouses.length}>
              <option value="">全部仓库</option>
              {warehouses.map((item) => <option key={item.warehouseId} value={item.warehouseId}>{item.warehouseName}</option>)}
            </select>
          </label>
          <label>
            <span>SKU / 产品</span>
            <input value={sku} onChange={(event) => setSku(event.target.value)} placeholder="搜索 SKU、产品名、品牌" />
          </label>
          <label>
            <span>分页</span>
            <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
              {[50, 200, 500].map((size) => <option key={size} value={size}>每页 {size} 条</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="metric-strip movement-metrics">
        <Metric title="快照行" value={formatNumber(totals?.rowCount || 0)} note={`SKU ${formatNumber(totals?.skuCount || 0)} / 仓库 ${formatNumber(totals?.warehouseCount || 0)}`} icon={List} tone="blue" />
        <Metric title="30天销量" value={formatNumber(totals?.sales30 || 0)} note={`7天 ${formatNumber(totals?.sales7 || 0)} / 90天 ${formatNumber(totals?.sales90 || 0)}`} icon={BarChart3} tone="orange" />
        <Metric title="库存" value={formatNumber(totals?.availableQty || 0)} note={`总库存 ${formatNumber(totals?.totalQty || 0)}`} icon={Boxes} tone="green" />
        <Metric title="风险SKU" value={formatNumber((totals?.stockout || 0) + (totals?.replenish || 0) + (totals?.slow || 0) + (totals?.stagnant || 0))} note={`缺货 ${formatNumber(totals?.stockout || 0)} / 滞销 ${formatNumber(totals?.stagnant || 0)}`} icon={AlertTriangle} tone="red" />
      </section>

      {canCompare ? <section className="panel movement-comparison-panel" id="movement-compare" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Period Comparison</p>
            <h2>动销与库存对比</h2>
            <span>按期末快照比较 SKU 状态，并用“期初在库－期间出库”推算理论期末库存，定位仓库库存差异。</span>
          </div>
          <div className="movement-history-actions">
            <button className="ghost-button" type="button" onClick={() => loadComparison()} disabled={comparisonBusy}>
              <RefreshCw size={16} />
              {comparisonBusy ? "计算中" : "生成对比"}
            </button>
            <button className="ghost-button" type="button" onClick={exportComparisonCsv} disabled={!comparisonRows.length || comparisonBusy}>
              <Download size={16} />
              导出对账 CSV
            </button>
          </div>
        </div>

        <div className="movement-comparison-filters">
          <label>
            <span>对比周期</span>
            <select value={comparisonPeriod} onChange={(event) => setComparisonPeriod(event.target.value as MovementComparisonPeriod)}>
              <option value="week">按周</option>
              <option value="month">按月</option>
              <option value="quarter">按季度</option>
              <option value="year">按年</option>
              <option value="custom">指定时间段</option>
            </select>
          </label>
          {comparisonPeriod === "custom" ? (
            <>
              <label>
                <span>本期开始</span>
                <input type="date" value={comparisonFrom} onChange={(event) => setComparisonFrom(event.target.value)} />
              </label>
              <label>
                <span>本期结束</span>
                <input type="date" value={comparisonTo} onChange={(event) => setComparisonTo(event.target.value)} />
              </label>
            </>
          ) : (
            <label>
              <span>所属日期</span>
              <input type="date" value={comparisonAnchorDate} onChange={(event) => setComparisonAnchorDate(event.target.value)} />
            </label>
          )}
          <label>
            <span>仓库</span>
            <select value={comparisonWarehouseId} onChange={(event) => setComparisonWarehouseId(event.target.value)} disabled={!warehouses.length}>
              <option value="">全部仓库</option>
              {warehouses.map((item) => <option key={item.warehouseId} value={item.warehouseId}>{item.warehouseName}</option>)}
            </select>
          </label>
          <label className="comparison-keyword-field">
            <span>SKU / 产品</span>
            <input value={comparisonSku} onChange={(event) => setComparisonSku(event.target.value)} placeholder="按 SKU、产品名或品牌筛选" />
          </label>
          <label>
            <span>结果筛选</span>
            <select value={comparisonView} onChange={(event) => setComparisonView(event.target.value)}>
              <option value="all">全部 SKU</option>
              <option value="changed">状态有变化</option>
              <option value="worsened">动销恶化</option>
              <option value="inventory_anomaly">库存有差异</option>
              <option value="slow">本期慢销</option>
              <option value="stagnant">本期滞销</option>
              <option value="normal">本期正常</option>
            </select>
          </label>
        </div>

        {comparisonMessage ? <div className={`comparison-message ${comparisonPayload?.baselineAvailable ? "good" : "warning"}`}>{comparisonMessage}</div> : null}

        {comparisonPayload ? (
          <>
            <div className="comparison-range-strip">
              <span><small>基期</small><strong>{comparisonPayload.ranges.previous.label}</strong><em>{comparisonPayload.previousSnapshot?.date || "无快照"}</em></span>
              <ArrowUpRight size={18} />
              <span><small>本期</small><strong>{comparisonPayload.ranges.current.label}</strong><em>{comparisonPayload.currentSnapshot?.date || "无快照"}</em></span>
              <span className={`status-pill ${comparisonPayload.inventorySummary.orderCoverageComplete ? "good" : "warning"}`}>
                {comparisonPayload.inventorySummary.orderSyncInProgress ? "订单同步中" : comparisonPayload.inventorySummary.orderCoverageComplete ? "订单覆盖完整" : "订单覆盖不足"}
              </span>
            </div>

            <div className="comparison-kpi-grid">
              <article><span>正常 SKU</span><strong>{formatNumber(comparisonPayload.summary.normal)}</strong><small>本期期末状态正常</small></article>
              <article><span>慢销 / 滞销</span><strong>{formatNumber(comparisonPayload.summary.slow + comparisonPayload.summary.stagnant)}</strong><small>慢销 {formatNumber(comparisonPayload.summary.slow)} / 滞销 {formatNumber(comparisonPayload.summary.stagnant)}</small></article>
              <article><span>状态变化</span><strong>{formatNumber(comparisonPayload.summary.changed)}</strong><small>改善 {formatNumber(comparisonPayload.summary.improved)} / 恶化 {formatNumber(comparisonPayload.summary.worsened)}</small></article>
              <article><span>库存异常 SKU</span><strong>{formatNumber(comparisonPayload.summary.inventoryAnomaly)}</strong><small>阈值：差异至少 {formatNumber(comparisonPayload.thresholds.quantity)} 件且达到 {(comparisonPayload.thresholds.rate * 100).toFixed(0)}%</small></article>
            </div>

            <div className={`inventory-reconciliation-card ${comparisonPayload.inventorySummary.orderCoverageComplete ? "" : "uncertain"}`}>
              <div>
                <p className="eyebrow">Inventory Reconciliation</p>
                <h3>库存消耗对账</h3>
                <small>在库口径为“可售 + 锁定”，不包含在途；仅对比前后两期均存在的仓库 SKU，新接入仓库单独列示。</small>
              </div>
              <div className="inventory-equation">
                <span><small>期初在库</small><strong>{formatNumber(comparisonPayload.inventorySummary.openingOnHandQty)}</strong></span>
                <b>－</b>
                <span><small>期间出库</small><strong>{formatNumber(comparisonPayload.inventorySummary.outboundQty)}</strong></span>
                <b>＝</b>
                <span><small>理论期末</small><strong>{formatNumber(comparisonPayload.inventorySummary.expectedClosingQty)}</strong></span>
                <b>对比</b>
                <span><small>可比口径实际期末</small><strong>{formatNumber(comparisonPayload.inventorySummary.closingOnHandQty)}</strong></span>
                <span className={`inventory-variance-total ${comparisonPayload.inventorySummary.varianceQty === 0 ? "balanced" : "warning"}`}>
                  <small>总差异</small><strong>{formatSignedComparisonQty(comparisonPayload.inventorySummary.varianceQty)}</strong>
                </span>
              </div>
              <div className="comparison-data-quality">
                <span>全量本期期末 {formatNumber(comparisonPayload.inventorySummary.currentOnHandQty)}</span>
                <span>新接入/不可比 {formatNumber(comparisonPayload.inventorySummary.excludedCurrentOnHandQty)} 件 · {formatNumber(comparisonPayload.summary.excludedCurrentRows)} 行</span>
                <span>匹配订单行 {formatNumber(comparisonPayload.inventorySummary.matchedOrderRows)}</span>
                <span>未匹配订单行 {formatNumber(comparisonPayload.inventorySummary.unmatchedOrderRows)}</span>
                <span>未匹配出库 {formatNumber(comparisonPayload.inventorySummary.unmatchedOutboundQty)}</span>
                <span>订单同步 {comparisonPayload.inventorySummary.ordersSyncedAt ? new Date(comparisonPayload.inventorySummary.ordersSyncedAt).toLocaleString("zh-CN") : "暂无"}</span>
              </div>
            </div>

            <div className="movement-comparison-table">
              <div className="movement-comparison-row movement-comparison-head">
                <span>SKU / 产品</span><span>仓库</span><span>上期 → 本期</span><span>是否有变</span><span>库存对账</span><span>库存差异</span><span>排查提示</span>
              </div>
              {visibleComparisonRows.length ? visibleComparisonRows.map((item) => (
                <article className={`movement-comparison-row ${item.inventoryAnomaly ? "has-anomaly" : ""}`} key={item.id}>
                  <span><strong>{item.sku}</strong><small>{item.productName || item.countrySku}</small></span>
                  <span><strong>{item.warehouseName}</strong><small>{item.country}</small></span>
                  <span className="comparison-status-pair">
                    <i className={`status-pill ${movementComparisonStatusTone(item.previousStatus)}`}>{item.previousStatus}</i>
                    <ArrowUpRight size={14} />
                    <i className={`status-pill ${movementComparisonStatusTone(item.currentStatus)}`}>{item.currentStatus}</i>
                  </span>
                  <span className={`status-pill ${movementComparisonChangeTone(item.changeType)}`}>{item.changeLabel}</span>
                  <span className="comparison-inventory-flow">
                    <small>期初 {formatComparisonQty(item.openingOnHandQty)} － 出库 {formatNumber(item.outboundQty)} ＝ 理论 {formatComparisonQty(item.expectedClosingQty)}</small>
                    <strong>实际期末 {formatComparisonQty(item.closingOnHandQty)}</strong>
                  </span>
                  <span className={`inventory-variance ${item.inventorySeverity}`}>
                    <strong>{formatSignedComparisonQty(item.inventoryVarianceQty)}</strong>
                    <small>{item.inventoryVarianceRate === null ? "—" : `${(item.inventoryVarianceRate * 100).toFixed(1)}%`}</small>
                  </span>
                  <small>{item.inventoryExplanation}</small>
                </article>
              )) : <div className="stockup-empty">当前筛选下没有动销或库存对比记录。</div>}
            </div>

            <div className="snapshot-pagination">
              <span>当前显示 {formatNumber(visibleComparisonRows.length)} / {formatNumber(comparisonRows.length)} 条，第 {formatNumber(safeComparisonPage)} / {formatNumber(comparisonTotalPages)} 页</span>
              <div>
                <button className="ghost-button compact-button" type="button" onClick={() => setComparisonPage((current) => Math.max(1, current - 1))} disabled={safeComparisonPage <= 1}>上一页</button>
                <button className="ghost-button compact-button" type="button" onClick={() => setComparisonPage((current) => Math.min(comparisonTotalPages, current + 1))} disabled={safeComparisonPage >= comparisonTotalPages}>下一页</button>
              </div>
            </div>
          </>
        ) : <div className="stockup-empty">选择周期和仓库后生成对比；系统会默认尝试加载最近月份。</div>}
      </section> : (
        <section className="panel movement-comparison-panel permission-readonly-card">
          <div>
            <p className="eyebrow">Period Comparison</p>
            <h2>动销与库存对比未开放</h2>
            <span>当前账号可查看销量趋势，但无库存数据权限，因此不会返回库存余额或库存差异。</span>
          </div>
        </section>
      )}

      <section className="panel movement-trend-panel" id="movement-trend" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Trend</p>
            <h2>趋势图</h2>
            <span>{trend.length ? `当前区间 ${formatNumber(trend.length)} 个快照点` : "暂无趋势数据"}</span>
          </div>
        </div>
        <div className="movement-trend-chart">
          {trend.length ? trend.map((item) => (
            <div className="movement-trend-day" key={item.date}>
              <div className="movement-trend-bars" title={`${item.date}：30天销量 ${item.sales30}，90天销量 ${item.sales90}，可售 ${item.availableQty}`}>
                <span className="bar sales30" style={{ height: `${Math.max(4, (item.sales30 / maxTrendValue) * 100)}%` }} />
                <span className="bar sales90" style={{ height: `${Math.max(4, (item.sales90 / maxTrendValue) * 100)}%` }} />
                <span className="bar stock" style={{ height: `${Math.max(4, (item.availableQty / maxTrendValue) * 100)}%` }} />
              </div>
              <small>{item.date.slice(5)}</small>
            </div>
          )) : <div className="stockup-empty">生成至少一个动销快照后，这里会显示趋势。</div>}
        </div>
        <div className="movement-trend-legend">
          <span><i className="sales30" />30天销量</span>
          <span><i className="sales90" />90天销量</span>
          <span><i className="stock" />可售库存</span>
        </div>
      </section>

      <section className="panel movement-table-panel" id="movement-rows" tabIndex={-1}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Daily Snapshot Rows</p>
            <h2>历史动销明细</h2>
            <span>当前显示 {formatNumber(visibleRows.length)} / {formatNumber(rows.length)} 条。</span>
          </div>
        </div>
        <div className="movement-history-table">
          <div className="movement-history-row movement-history-head">
            <span>SKU / 产品</span>
            <span>仓库</span>
            <span>库存</span>
            <span>7天</span>
            <span>30天</span>
            <span>90天</span>
            <span>日均</span>
            <span>可售天数</span>
            <span>状态</span>
            <span>建议</span>
          </div>
          {visibleRows.length ? visibleRows.map((item) => (
            <article className="movement-history-row" key={`${snapshot?.date}-${item.warehouseId}-${item.countrySku}-${item.sku}`}>
              <span><strong>{item.sku}</strong><small>{item.productName || item.countrySku}</small></span>
              <span>{item.warehouseName}<small>{item.country}</small></span>
              <strong>{formatNumber(item.availableQty)}</strong>
              <span>{formatNumber(item.sales7)}</span>
              <span>{formatNumber(item.sales30)}</span>
              <span>{formatNumber(item.sales90)}</span>
              <span>{formatDecimal(item.avgDaily30)}</span>
              <span>{item.daysCover === null ? "999+ 天" : `${formatDecimal(item.daysCover)} 天`}</span>
              <span className={`status-pill ${item.status === "健康" ? "good" : item.status === "缺货" ? "danger" : "warning"}`}>{item.status}</span>
              <small>{item.suggestion}</small>
            </article>
          )) : (
            <div className="stockup-empty">暂无历史动销。请先生成今日动销快照，或调整筛选条件。</div>
          )}
        </div>
        <div className="snapshot-pagination">
          <span>第 {formatNumber(safePage)} / {formatNumber(totalPages)} 页</span>
          <div>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage(1)} disabled={safePage <= 1}>首页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={safePage <= 1}>上一页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={safePage >= totalPages}>下一页</button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPage(totalPages)} disabled={safePage >= totalPages}>末页</button>
          </div>
        </div>
      </section>
    </main>
  );
}

function miaoshouTaskLabel(status: string, attempts = 0) {
  if (status === "pending") return "待申请";
  if (status === "running") return "申请中";
  if (status === "succeeded") return attempts === 0 ? "已有运单" : "申请成功";
  if (status === "retry_wait") return "等待重试";
  if (status === "manual_check") return "需要核实";
  return status || "未知";
}

function miaoshouTaskTone(status: string) {
  if (status === "succeeded") return "good";
  if (status === "manual_check") return "danger";
  return "warning";
}

type MiaoshouAliasImportRow = {
  rowNumber: number;
  cells: string[];
  orderNumber: string;
};

type MiaoshouAliasDataset = {
  sourceName: string;
  headers: string[];
  rows: MiaoshouAliasImportRow[];
};

const MIAOSHOU_ALIAS_MAX_FILE_BYTES = 50 * 1024 * 1024;

const MIAOSHOU_ALIAS_ORDER_HEADERS = new Set([
  "订单号",
  "订单编号",
  "平台订单号",
  "平台单号",
  "platformordersn",
  "platformorderno",
  "orderno",
  "ordersn",
]);

function normalizedAliasHeader(value: string) {
  return String(value || "").normalize("NFKC").replace(/[\s()（）_\-]/g, "").toLowerCase();
}

function normalizedAliasOrderNumber(value: string) {
  const normalized = String(value || "")
    .normalize("NFKC")
    .replace(/[\uFEFF\u200B-\u200D\u2060]/g, "")
    .trim();
  return normalized.startsWith("'") ? normalized.slice(1).trim() : normalized;
}

function orderAliasGrid(source: string) {
  const clean = source.replace(/^\uFEFF/, "");
  if (clean.includes("\t") && !clean.includes(",")) {
    return clean.split(/\r?\n/).map((line) => line.split("\t").map((cell) => cell.trim())).filter((row) => row.some(Boolean));
  }
  if (clean.includes(",") || clean.includes('"')) return parseCsvGrid(clean);
  return clean.split(/\r?\n/).map((line) => [line.trim()]).filter((row) => row[0]);
}

function parseMiaoshouAliasInput(source: string, sourceName = "手动粘贴") {
  if (source.includes("�")) throw new Error("文件编码无法识别，请将文件另存为 UTF-8 CSV 后重试。");
  const grid = orderAliasGrid(source);
  if (!grid.length) throw new Error("请上传 CSV/TXT，或粘贴平台后台订单号。");
  const firstRowHeaders = grid[0].map(normalizedAliasHeader);
  let orderNumberIndex = firstRowHeaders.findIndex((header) => MIAOSHOU_ALIAS_ORDER_HEADERS.has(header));
  let dataStart = 1;
  let headers = grid[0].map((header, index) => header || `未命名列${index + 1}`);
  if (orderNumberIndex < 0 && grid[0].length === 1) {
    orderNumberIndex = 0;
    dataStart = 0;
    headers = ["平台订单号"];
  }
  if (orderNumberIndex < 0) throw new Error("没有识别到订单号列，请将表头命名为“平台订单号”或“订单号”。");
  const rows = grid.slice(dataStart).map((cells, index) => ({
    rowNumber: index + dataStart + 1,
    cells: headers.map((_, cellIndex) => String(cells[cellIndex] || "").trim()),
    orderNumber: normalizedAliasOrderNumber(String(cells[orderNumberIndex] || "")),
  })).filter((row) => row.cells.some(Boolean));
  if (!rows.length) throw new Error("文件中没有可匹配的数据行。");
  return { sourceName, headers, rows } satisfies MiaoshouAliasDataset;
}

function miaoshouAliasStatusLabel(status: string) {
  if (status === "matched") return "已匹配";
  if (status === "unmatched") return "未匹配";
  if (status === "query_failed") return "查询失败";
  if (status === "ambiguous") return "存在冲突";
  if (status === "alias_missing") return "缺少别名";
  if (status === "shop_missing") return "店铺未同步";
  if (status === "invalid") return "格式无效";
  return status === "pending" ? "等待匹配" : status || "等待匹配";
}

function miaoshouAliasStatusTone(status: string) {
  if (status === "matched") return "good";
  if (["query_failed", "ambiguous", "invalid"].includes(status)) return "danger";
  return "warning";
}

function miaoshouAliasJobStatusLabel(status: string) {
  if (status === "queued") return "排队中";
  if (status === "running") return "匹配中";
  if (status === "verifying") return "二次复查";
  if (status === "completed") return "已完成";
  if (status === "completed_with_warnings") return "完成，需复核";
  if (status === "failed") return "任务失败";
  return status || "未知";
}

function miaoshouAliasJobTone(status: string) {
  if (status === "completed") return "good";
  if (status === "failed") return "danger";
  return "warning";
}

function miaoshouAliasJobRunning(status: string) {
  return ["queued", "running", "verifying"].includes(status);
}

function MiaoshouOrderAliasPanel({
  hasCredentials,
  onJobCreated,
}: {
  hasCredentials?: boolean;
  onJobCreated: (jobId: string) => void;
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [sourceText, setSourceText] = React.useState("");
  const [sourceName, setSourceName] = React.useState("手动粘贴");
  const [dataset, setDataset] = React.useState<MiaoshouAliasDataset | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");

  function resetResults() {
    setDataset(null);
    setMessage("");
    setError("");
  }

  async function importFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MIAOSHOU_ALIAS_MAX_FILE_BYTES) {
      setError("文件超过 50MB，暂时无法在浏览器中安全读取。");
      return;
    }
    try {
      const content = await file.text();
      const parsed = parseMiaoshouAliasInput(content, file.name);
      const uniqueOrderCount = new Set(parsed.rows.map((row) => row.orderNumber).filter(Boolean)).size;
      setSourceText(content);
      setSourceName(file.name);
      setDataset(parsed);
      setMessage(`已读取 ${parsed.rows.length} 行、${uniqueOrderCount} 个唯一订单号。提交后由服务器自动拆批处理，无需拆分文件。`);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "文件读取失败");
    }
  }

  async function startMatch() {
    let parsed: MiaoshouAliasDataset;
    try {
      parsed = parseMiaoshouAliasInput(sourceText, sourceName);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "订单号解析失败");
      return;
    }
    setDataset(parsed);
    setSubmitting(true);
    setMessage("");
    setError("");
    try {
      const response = await createMiaoshouOrderAliasJob(parsed);
      setMessage("后台任务已创建。现在可以关闭页面，服务器会继续处理。");
      onJobCreated(response.job.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "后台任务创建失败");
    } finally {
      setSubmitting(false);
    }
  }
  const uniqueOrderCount = dataset ? new Set(dataset.rows.map((row) => row.orderNumber).filter(Boolean)).size : 0;

  return (
    <section className="panel miaoshou-alias-panel">
      <div className="miaoshou-alias-heading">
        <div>
          <p className="eyebrow">Order Alias Resolver</p>
          <h2>平台订单号 → 店铺别名</h2>
          <span>只按平台后台订单号精确匹配。先查中台缓存，未命中时再向妙手实时补查。</span>
        </div>
        <div className="miaoshou-alias-seal"><ShieldCheck size={20} /><span><strong>唯一证据链</strong><small>订单号 · 店铺 ID · 店铺别名</small></span></div>
      </div>

      {hasCredentials === false ? <div className="notice warning">妙手授权尚未配置：已有缓存仍可匹配，缓存外订单会标记为“查询失败”，不会误标为未匹配。</div> : null}
      {error ? <div className="notice danger">{error}</div> : null}
      {message ? <div className="notice success">{message}</div> : null}

      <div className="miaoshou-alias-workspace">
        <div className="miaoshou-alias-input-card">
          <div className="miaoshou-alias-step"><b>01</b><span><strong>导入订单</strong><small>CSV、TXT 或直接粘贴</small></span></div>
          <textarea
            className="miaoshou-alias-input"
            value={sourceText}
            onChange={(event) => {
              setSourceText(event.target.value);
              setSourceName("手动粘贴");
              resetResults();
            }}
            placeholder={'平台订单号\n576231234567890123\n576239876543210987'}
            aria-label="平台后台订单号或 CSV 内容"
            spellCheck={false}
          />
          <div className="miaoshou-alias-input-actions">
            <input ref={fileInputRef} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(event) => void importFile(event)} />
            <button className="ghost-button" type="button" disabled={submitting} onClick={() => fileInputRef.current?.click()}><Upload size={15} />上传 CSV / TXT</button>
            <button className="ghost-button" type="button" disabled={submitting} onClick={() => downloadTextFile("妙手店铺别名匹配模板.csv", `\uFEFF${csvCell("平台订单号")}\r\n`, "text/csv;charset=utf-8")}><Download size={15} />下载模板</button>
            <span>{dataset ? `${dataset.sourceName} · ${dataset.rows.length} 行` : "自动识别“平台订单号”或“订单号”列"}</span>
          </div>
        </div>

        <div className="miaoshou-alias-run-card">
          <div className="miaoshou-alias-step"><b>02</b><span><strong>提交后台任务</strong><small>关闭页面后继续运行</small></span></div>
          <div className="miaoshou-alias-rules">
            <span><Check size={15} />每个订单号单独向妙手精确查询</span>
            <span><Check size={15} />查完所有店铺范围才确认“未匹配”</span>
            <span><Check size={15} />未命中与接口异常会自动二次复查</span>
          </div>
          <button className="sync-button miaoshou-alias-run" type="button" disabled={submitting || !sourceText.trim()} onClick={() => void startMatch()}>
            <RefreshCw size={16} className={submitting ? "spinning" : ""} />{submitting ? "正在提交" : "创建后台匹配任务"}
          </button>
          <div className="miaoshou-alias-progress" aria-label="后台任务准备进度"><i style={{ width: dataset ? "100%" : "0%" }} /></div>
          <small>{dataset ? `已准备 ${dataset.rows.length} 行、${uniqueOrderCount} 个唯一订单号。` : "一次导入即可；任务完成后在任务中心下载完整 CSV。"}</small>
        </div>
      </div>
    </section>
  );
}

function MiaoshouOrderAliasTaskCenter({ focusJobId }: { focusJobId?: string }) {
  const [jobs, setJobs] = React.useState<MiaoshouOrderAliasJob[]>([]);
  const [selectedJobId, setSelectedJobId] = React.useState(focusJobId || "");
  const [detail, setDetail] = React.useState<MiaoshouOrderAliasJobDetail | null>(null);
  const [filter, setFilter] = React.useState<"all" | "matched" | "review">("all");
  const [loading, setLoading] = React.useState(true);
  const [downloading, setDownloading] = React.useState("");
  const [error, setError] = React.useState("");
  const hasRunningJobs = jobs.some((entry) => miaoshouAliasJobRunning(entry.status));

  React.useEffect(() => {
    let disposed = false;
    async function refresh(silent = false) {
      if (!silent) setLoading(true);
      try {
        const payload = await fetchMiaoshouOrderAliasJobs();
        if (disposed) return;
        setJobs(payload.jobs);
        const nextId = (selectedJobId && payload.jobs.some((job) => job.id === selectedJobId) ? selectedJobId : "")
          || (focusJobId && payload.jobs.some((job) => job.id === focusJobId) ? focusJobId : "")
          || payload.jobs[0]?.id
          || "";
        if (nextId !== selectedJobId) setSelectedJobId(nextId);
        if (nextId) {
          const nextDetail = await fetchMiaoshouOrderAliasJob(nextId);
          if (!disposed) setDetail(nextDetail);
        } else {
          setDetail(null);
        }
        setError("");
      } catch (requestError) {
        if (!disposed) setError(requestError instanceof Error ? requestError.message : "任务中心读取失败");
      } finally {
        if (!disposed && !silent) setLoading(false);
      }
    }
    void refresh(false);
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh(true);
    }, hasRunningJobs ? 10000 : 60000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [focusJobId, selectedJobId, hasRunningJobs]);

  async function downloadJob(job: MiaoshouOrderAliasJob) {
    setDownloading(job.id);
    setError("");
    try {
      const blob = await downloadMiaoshouOrderAliasJob(job.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `妙手店铺别名匹配-${job.createdAt.slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "匹配结果下载失败");
    } finally {
      setDownloading("");
    }
  }

  const job = detail?.job || jobs.find((entry) => entry.id === selectedJobId) || null;
  const visibleRows = (detail?.previewRows || []).filter((row) => (
    filter === "all"
      || (filter === "matched" ? row.result.status === "matched" : row.result.status !== "matched")
  ));

  return (
    <section className="panel miaoshou-alias-panel miaoshou-alias-task-center">
      <div className="miaoshou-alias-heading">
        <div><p className="eyebrow">Background Task Center</p><h2>订单别名任务中心</h2><span>任务由服务器持续执行；关闭浏览器、退出页面都不会中断。</span></div>
        <span className="status-pill warning">{formatNumber(jobs.filter((entry) => miaoshouAliasJobRunning(entry.status)).length)} 个处理中</span>
      </div>
      {error ? <div className="notice danger">{error}</div> : null}
      <div className="miaoshou-alias-task-layout">
        <aside className="miaoshou-alias-job-list" aria-label="后台匹配任务">
          {jobs.length ? jobs.map((entry) => (
            <button className={entry.id === selectedJobId ? "active" : ""} type="button" key={entry.id} onClick={() => setSelectedJobId(entry.id)}>
              <span><strong>{entry.sourceName}</strong><i className={`status-pill ${miaoshouAliasJobTone(entry.status)}`}>{miaoshouAliasJobStatusLabel(entry.status)}</i></span>
              <small>{formatNumber(entry.rowCount)} 行 · {formatNumber(entry.total)} 个唯一订单</small>
              <div className="miaoshou-alias-progress"><i style={{ width: `${entry.progressPercent || 0}%` }} /></div>
              <small>{entry.progressPercent || 0}% · {formatDateTime(entry.updatedAt)}</small>
            </button>
          )) : <div className="stockup-empty">{loading ? "正在读取后台任务…" : "暂无任务，请先导入订单号并提交。"}</div>}
        </aside>

        <div className="miaoshou-alias-job-detail">
          {job ? <>
            <div className="miaoshou-alias-result-head">
              <div><strong>{job.sourceName}</strong><span>{job.message}</span></div>
              <button className="sync-button" type="button" disabled={!job.downloadReady || downloading === job.id} onClick={() => void downloadJob(job)}><Download size={15} />{downloading === job.id ? "下载中" : job.downloadReady ? "下载完整 CSV" : "完成后可下载"}</button>
            </div>
            {job.directoryWarning ? <div className="notice warning">{job.directoryWarning}</div> : null}
            <div className="miaoshou-alias-summary">
              <article><small>原始行数</small><strong>{formatNumber(job.rowCount)}</strong><span>保留顺序与重复行</span></article>
              <article className="matched"><small>已匹配</small><strong>{formatNumber(job.rowCounts.matched)}</strong><span>订单号与店铺 ID 唯一</span></article>
              <article className="unmatched"><small>未匹配 / 待复核</small><strong>{formatNumber(job.rowCounts.needsReview)}</strong><span>技术异常不会误标未匹配</span></article>
              <article><small>任务进度</small><strong>{job.progressPercent || 0}%</strong><span>{formatNumber(job.processed)}/{formatNumber(job.total)} 个唯一订单</span></article>
            </div>
            <div className="miaoshou-alias-result-head">
              <div className="miaoshou-alias-filters" aria-label="匹配结果筛选">
                <button className={filter === "all" ? "active" : ""} type="button" onClick={() => setFilter("all")}>预览全部</button>
                <button className={filter === "matched" ? "active" : ""} type="button" onClick={() => setFilter("matched")}>已匹配</button>
                <button className={filter === "review" ? "active" : ""} type="button" onClick={() => setFilter("review")}>未匹配 / 待复核</button>
              </div>
              <span className={`status-pill ${miaoshouAliasJobTone(job.status)}`}>{miaoshouAliasJobStatusLabel(job.status)}</span>
            </div>
            <div className="miaoshou-alias-table-wrap">
              <div className="miaoshou-alias-table">
                <div className="miaoshou-alias-row head"><span>原始行</span><span>平台订单号</span><span>店铺别名</span><span>平台 / 站点</span><span>匹配状态</span><span>依据 / 备注</span></div>
                {visibleRows.map((row) => (
                  <article className="miaoshou-alias-row" key={`${row.rowNumber}-${row.orderNumber}`}>
                    <span>{row.rowNumber}</span>
                    <strong title={row.orderNumber}>{row.orderNumber || "—"}</strong>
                    <span><strong>{row.result.shopAlias || "未匹配"}</strong><small>{row.result.platformShopName || row.result.shopId || "—"}</small></span>
                    <span>{row.result.platform || "—"}<small>{row.result.site || "—"}</small></span>
                    <span><i className={`status-pill ${miaoshouAliasStatusTone(row.result.status)}`}>{miaoshouAliasStatusLabel(row.result.status)}</i></span>
                    <span><strong>{row.result.source === "local_cache" ? "中台缓存" : row.result.source === "miaoshou_live" ? "妙手实时查询" : "—"}</strong><small>{row.result.note}</small></span>
                  </article>
                ))}
              </div>
            </div>
            {job.rowCount > (detail?.previewLimit || 300) ? <div className="miaoshou-alias-limit-note">页面预览前 {detail?.previewLimit || 300} 行；下载 CSV 包含全部 {formatNumber(job.rowCount)} 行。</div> : null}
          </> : <div className="stockup-empty">{loading ? "正在读取任务详情…" : "选择一个任务查看进度和结果。"}</div>}
        </div>
      </div>
    </section>
  );
}

function MiaoshouPage({ currentUser }: { currentUser: AuthUser }) {
  const confirm = useConfirm();
  const canMatchAliases = hasMiaoshouCapability(currentUser, "miaoshou_alias");
  const canManageAutomation = hasMiaoshouCapability(currentUser, "miaoshou_automation");
  const canManageConnection = hasMiaoshouCapability(currentUser, "miaoshou_config");
  const canOpenAutomationWorkspace = canManageAutomation || canManageConnection;
  const [activeWorkspace, setActiveWorkspace] = React.useState<"aliases" | "alias_tasks" | "automation">(() => canMatchAliases ? "aliases" : "automation");
  const [focusedAliasJobId, setFocusedAliasJobId] = React.useState("");
  const [payload, setPayload] = React.useState<MiaoshouPayload | null>(null);
  const [busy, setBusy] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [shopKeyword, setShopKeyword] = React.useState("");
  const [selectedShopIds, setSelectedShopIds] = React.useState<Set<string>>(() => new Set());
  const visibleSelectionRef = React.useRef<HTMLInputElement>(null);
  const [form, setForm] = React.useState({
    appKey: "",
    appSecret: "",
    automationEnabled: false,
    autoFetchWaybillDefault: true,
    pollIntervalMinutes: 3,
    maxPackagesPerRun: 50,
    scopes: [{ platform: "shopee", site: "ID" }] as MiaoshouScope[],
  });

  React.useEffect(() => {
    if (canOpenAutomationWorkspace) void load();
  }, [canOpenAutomationWorkspace]);

  React.useEffect(() => {
    if ((activeWorkspace === "aliases" || activeWorkspace === "alias_tasks") && !canMatchAliases && canOpenAutomationWorkspace) {
      setActiveWorkspace("automation");
    } else if (activeWorkspace === "automation" && !canOpenAutomationWorkspace && canMatchAliases) {
      setActiveWorkspace("aliases");
    }
  }, [activeWorkspace, canMatchAliases, canOpenAutomationWorkspace]);

  React.useEffect(() => {
    if (!payload) return;
    setForm((current) => ({
      ...current,
      automationEnabled: payload.config.automationEnabled,
      autoFetchWaybillDefault: payload.config.autoFetchWaybillDefault,
      pollIntervalMinutes: payload.config.pollIntervalMinutes,
      maxPackagesPerRun: payload.config.maxPackagesPerRun,
      scopes: payload.config.scopes.length ? payload.config.scopes : [{ platform: "shopee", site: "ID" }],
      appKey: "",
      appSecret: "",
    }));
  }, [payload?.config.updatedAt, payload?.config.lastConnectionTestAt]);

  React.useEffect(() => {
    if (!payload) return;
    const selectableShopIds = new Set(payload.shops
      .filter((shop) => shop.connectionStatus !== "invalid")
      .map((shop) => shop.shopId));
    setSelectedShopIds((current) => {
      const next = new Set(Array.from(current).filter((shopId) => selectableShopIds.has(shopId)));
      return next.size === current.size ? current : next;
    });
  }, [payload?.shops]);

  async function load(silent = false) {
    if (!canOpenAutomationWorkspace) return;
    if (!silent) setBusy("load");
    if (!silent) setError("");
    try {
      setPayload(await fetchMiaoshou());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "妙手配置读取失败");
    } finally {
      if (!silent) setBusy("");
    }
  }

  async function perform(key: string, action: () => Promise<MiaoshouPayload>, success: string) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const next = await action();
      setPayload(next);
      setMessage(success);
      return next;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "操作失败");
      return null;
    } finally {
      setBusy("");
    }
  }

  function updateScope(index: number, field: keyof MiaoshouScope, value: string) {
    setForm((current) => ({
      ...current,
      scopes: current.scopes.map((scope, scopeIndex) => {
        if (scopeIndex !== index) return scope;
        if (field === "platform") {
          return {
            ...scope,
            platform: value,
            site: payload?.siteOptions?.[value]?.[0]?.value || "",
          };
        }
        return { ...scope, site: value.toUpperCase() };
      }),
    }));
  }

  async function saveConnectionConfig() {
    await perform("save:connection", () => updateMiaoshouConfig({
      appKey: form.appKey,
      appSecret: form.appSecret,
      scopes: form.scopes,
    }), "妙手连接配置已保存；新凭据只保存在服务端。");
  }

  async function saveAutomationConfig() {
    if (form.automationEnabled && !payload?.config.automationEnabled) {
      const accepted = await confirm({
        title: "开启自动申请运单号？",
        body: "开启后，中台将按所选店铺定时读取待打单包裹，并向妙手申请运单号。",
        confirmText: "确认开启",
        details: ["只处理已单独开启的店铺", "不会调用妙手“包裹发货”接口", "超时或结果不明确时会停止并要求人工核实"],
      });
      if (!accepted) return;
    }
    await perform("save:automation", () => updateMiaoshouConfig({
      automationEnabled: form.automationEnabled,
      autoFetchWaybillDefault: form.autoFetchWaybillDefault,
      pollIntervalMinutes: form.pollIntervalMinutes,
      maxPackagesPerRun: form.maxPackagesPerRun,
    }), "自动运单参数已保存。");
  }

  async function toggleShop(shop: MiaoshouPayload["shops"][number]) {
    const nextEnabled = !shop.autoApplyTrackingNo;
    if (nextEnabled) {
      const accepted = await confirm({
        title: `为“${shop.shopNick || shop.platformShopName || shop.shopId}”开启自动申请？`,
        body: "该店铺的待打单包裹将进入中台自动申请队列。",
        confirmText: "开启该店铺",
        details: [`平台/站点：${shop.platform} / ${shop.site}`, "包裹需已在妙手配置线上物流", "本功能不会自动发货"],
      });
      if (!accepted) return;
    }
    await perform(`shop:${shop.shopId}`, () => updateMiaoshouShop(shop.shopId, { autoApplyTrackingNo: nextEnabled, autoFetchWaybill: shop.autoFetchWaybill }), nextEnabled ? "该店铺已加入自动申请队列。" : "该店铺已停止自动申请，不影响已经成功的运单。");
  }

  function toggleShopSelection(shopId: string, checked: boolean) {
    setSelectedShopIds((current) => {
      const next = new Set(current);
      if (checked) next.add(shopId);
      else next.delete(shopId);
      return next;
    });
  }

  async function batchUpdateShops(autoApplyTrackingNo: boolean) {
    const selectedShops = (payload?.shops || []).filter((shop) => (
      selectedShopIds.has(shop.shopId) && shop.connectionStatus !== "invalid"
    ));
    const targetShops = selectedShops.filter((shop) => shop.autoApplyTrackingNo !== autoApplyTrackingNo);
    const unchangedCount = selectedShops.length - targetShops.length;
    if (!targetShops.length) {
      setError("");
      setMessage(autoApplyTrackingNo ? "所选店铺均已开启自动申请。" : "所选店铺均已关闭自动申请。");
      return;
    }
    const actionLabel = autoApplyTrackingNo ? "开启" : "关闭";
    const accepted = await confirm({
      title: `批量${actionLabel} ${targetShops.length} 家店铺？`,
      body: autoApplyTrackingNo
        ? "这些店铺的待打单包裹将进入中台自动申请队列。"
        : "这些店铺将停止处理新的自动申请任务。",
      confirmText: `确认批量${actionLabel}`,
      details: autoApplyTrackingNo
        ? ["只处理本次勾选且尚未开启的店铺", "包裹需已在妙手配置线上物流", "本功能不会自动发货"]
        : ["不会删除已经生成的任务记录", "不会影响已经申请成功的运单和面单", "需要时可以再次批量开启"],
    });
    if (!accepted) return;
    const next = await perform(
      autoApplyTrackingNo ? "batch:enable" : "batch:disable",
      () => batchUpdateMiaoshouShops(targetShops.map((shop) => shop.shopId), { autoApplyTrackingNo }),
      "",
    );
    if (!next) return;
    const updatedCount = next.batchSummary?.updatedCount ?? targetShops.length;
    const racedUnchangedCount = next.batchSummary?.unchangedCount || 0;
    setSelectedShopIds(new Set());
    setMessage(
      `已批量${actionLabel} ${updatedCount} 家店铺`
      + (unchangedCount + racedUnchangedCount ? `，另有 ${unchangedCount + racedUnchangedCount} 家无需修改` : "")
      + "。",
    );
  }

  async function runNow() {
    const accepted = await confirm({
      title: "立即检查已启用店铺？",
      body: "系统会读取待打单包裹，并立即为符合条件且没有运单号的包裹申请运单号。",
      confirmText: "立即检查",
      details: ["不会重复处理已成功包裹", "不会自动发货", "失败结果会进入任务日志"],
    });
    if (!accepted) return;
    const next = await perform("run", () => runMiaoshouAutomation(), "检查完成。");
    if (next?.runSummary) {
      const summary = next.runSummary;
      setMessage(summary.skipped ? summary.message || "本次未执行。" : `检查完成：已有运单 ${summary.existingTracking || 0} 个，新申请 ${summary.attempted || 0} 个，成功 ${summary.succeeded || 0} 个，需处理 ${summary.failed || 0} 个${summary.invalidShops?.length ? `，失效店铺 ${summary.invalidShops.length} 家已自动忽略` : ""}。`);
    }
  }

  async function retryTask(task: MiaoshouPayload["tasks"][number]) {
    const accepted = await confirm({
      title: "确认重新申请运单号？",
      body: `包裹 ${task.appPackageNo || task.opOrderPackageId} 将再次调用妙手申请接口。`,
      confirmText: "确认重试",
      details: ["请先在妙手后台确认该包裹目前仍无运单号", task.errorMessage || "上次失败原因未返回"],
    });
    if (!accepted) return;
    await perform(`retry:${task.id}`, () => retryMiaoshouTask(task.id), "重试完成，请查看最新状态。");
  }

  async function getWaybill(task: MiaoshouPayload["tasks"][number]) {
    if (task.waybillUrl) {
      window.open(task.waybillUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const next = await perform(`waybill:${task.id}`, () => fetchMiaoshouWaybill(task.id), "面单链接已获取。");
    const updatedTask = next?.tasks.find((item) => item.id === task.id);
    if (updatedTask?.waybillUrl) window.open(updatedTask.waybillUrl, "_blank", "noopener,noreferrer");
  }

  const config = payload?.config;
  const visibleShops = (payload?.shops || []).filter((shop) => {
    const keyword = shopKeyword.trim().toLowerCase();
    return !keyword || [shop.shopId, shop.platformShopName, shop.shopNick, shop.platform, shop.site, shop.connectionError].some((value) => value.toLowerCase().includes(keyword));
  });
  const validVisibleShopIds = visibleShops
    .filter((shop) => shop.connectionStatus !== "invalid")
    .map((shop) => shop.shopId);
  const selectedShops = (payload?.shops || []).filter((shop) => selectedShopIds.has(shop.shopId));
  const selectedEnableCount = selectedShops.filter((shop) => !shop.autoApplyTrackingNo).length;
  const selectedDisableCount = selectedShops.filter((shop) => shop.autoApplyTrackingNo).length;
  const allVisibleSelected = Boolean(validVisibleShopIds.length)
    && validVisibleShopIds.every((shopId) => selectedShopIds.has(shopId));
  const someVisibleSelected = validVisibleShopIds.some((shopId) => selectedShopIds.has(shopId));

  React.useEffect(() => {
    if (visibleSelectionRef.current) {
      visibleSelectionRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [allVisibleSelected, someVisibleSelected]);

  function toggleVisibleSelection(checked: boolean) {
    setSelectedShopIds((current) => {
      const next = new Set(current);
      validVisibleShopIds.forEach((shopId) => {
        if (checked) next.add(shopId);
        else next.delete(shopId);
      });
      return next;
    });
  }
  const platformOptions = payload?.platformOptions || [];
  const siteOptions = payload?.siteOptions || {};

  return (
    <main className="miaoshou-page">
      <section className="panel miaoshou-hero">
        <div>
          <p className="eyebrow">Miaoshou Operations</p>
          <h2>{activeWorkspace === "aliases" ? "订单店铺别名匹配" : activeWorkspace === "alias_tasks" ? "订单别名任务中心" : canManageAutomation ? "店铺自动申请运单号" : "妙手连接配置"}</h2>
          <p>{activeWorkspace === "aliases" ? "导入三方仓的平台后台订单号，逐单精确核验妙手店铺别名。" : activeWorkspace === "alias_tasks" ? "查看服务器后台任务进度；页面关闭后任务继续，完成后可随时下载。" : canManageAutomation ? "逐店开启自动申请。系统只申请运单号并获取面单，不会自动提交平台发货。" : "维护妙手开放平台授权与店铺同步范围，不开放运单执行操作。"}</p>
        </div>
        <div className="miaoshou-hero-actions">
          {activeWorkspace === "aliases" ? <span className="status-pill good">平台订单号精确匹配</span> : activeWorkspace === "alias_tasks" ? <span className="status-pill warning">服务器后台运行</span> : canManageAutomation ? <span className={`status-pill ${config?.automationEnabled ? "good" : "warning"}`}>{config?.automationEnabled ? "自动任务已开启" : "自动任务未开启"}</span> : <span className="status-pill good">连接配置权限</span>}
          {activeWorkspace === "automation" ? <button className="ghost-button" type="button" onClick={() => void load()} disabled={Boolean(busy)}><RefreshCw size={15} className={busy === "load" ? "spinning" : ""} />刷新</button> : null}
          {activeWorkspace === "automation" && canManageAutomation ? <button className="sync-button" type="button" onClick={() => void runNow()} disabled={Boolean(busy) || !payload?.counts.enabledShops}><RefreshCw size={15} className={busy === "run" ? "spinning" : ""} />立即检查</button> : null}
        </div>
      </section>

      <nav className="miaoshou-workspace-tabs" aria-label="妙手 ERP 功能">
        {canMatchAliases ? <button className={activeWorkspace === "aliases" ? "active" : ""} type="button" aria-current={activeWorkspace === "aliases" ? "page" : undefined} onClick={() => setActiveWorkspace("aliases")}><DatabaseZap size={17} /><span><strong>店铺别名匹配</strong><small>导入订单号并创建任务</small></span></button> : null}
        {canMatchAliases ? <button className={activeWorkspace === "alias_tasks" ? "active" : ""} type="button" aria-current={activeWorkspace === "alias_tasks" ? "page" : undefined} onClick={() => setActiveWorkspace("alias_tasks")}><ClipboardList size={17} /><span><strong>任务中心</strong><small>后台进度与结果下载</small></span></button> : null}
        {canOpenAutomationWorkspace ? <button className={activeWorkspace === "automation" ? "active" : ""} type="button" aria-current={activeWorkspace === "automation" ? "page" : undefined} onClick={() => setActiveWorkspace("automation")}><Truck size={17} /><span><strong>{canManageAutomation ? "自动申请运单" : "连接配置"}</strong><small>{canManageAutomation ? "店铺开关与任务记录" : "授权与店铺同步范围"}</small></span></button> : null}
      </nav>

      {error ? <div className="notice danger">{error}</div> : null}
      {message ? <div className="notice success">{message}</div> : null}
      {activeWorkspace === "aliases" && canMatchAliases ? <MiaoshouOrderAliasPanel hasCredentials={config?.hasCredentials} onJobCreated={(jobId) => {
        setFocusedAliasJobId(jobId);
        setActiveWorkspace("alias_tasks");
      }} /> : activeWorkspace === "alias_tasks" && canMatchAliases ? <MiaoshouOrderAliasTaskCenter focusJobId={focusedAliasJobId} /> : <>
      {canManageAutomation && payload?.counts.invalidShops ? <div className="notice warning">检测到 {formatNumber(payload.counts.invalidShops)} 家店铺已解绑或不存在，系统已关闭这些店铺的自动申请并继续处理其他店铺。请在下方店铺列表查看具体店铺和原因。</div> : null}
      <section className="miaoshou-metrics">
        <article><small>授权状态</small><strong>{config?.hasCredentials ? "已配置" : "待配置"}</strong><span>{config?.appKeyMasked || "填写 AppKey / AppSecret"}</span></article>
        {canManageAutomation ? <article><small>已同步店铺</small><strong>{formatNumber(payload?.counts.shops || 0)}</strong><span>自动申请 {formatNumber(payload?.counts.enabledShops || 0)} 家 · 失效 {formatNumber(payload?.counts.invalidShops || 0)} 家</span></article> : null}
        {canManageAutomation ? <article><small>已取得运单</small><strong>{formatNumber(payload?.counts.succeeded || 0)}</strong><span>待申请 {formatNumber((payload?.counts.pending || 0) + (payload?.counts.running || 0))}</span></article> : null}
        {canManageAutomation ? <article><small>需要处理</small><strong>{formatNumber((payload?.counts.retryWait || 0) + (payload?.counts.manualCheck || 0))}</strong><span>人工核实 {formatNumber(payload?.counts.manualCheck || 0)}</span></article> : null}
      </section>

      {canManageAutomation ? <section className="miaoshou-flow">
        <article className={config?.hasCredentials ? "done" : "active"}><b>01</b><div><strong>配置授权</strong><span>保存并检测 AppKey</span></div></article>
        <article className={payload?.counts.shops ? "done" : config?.hasCredentials ? "active" : ""}><b>02</b><div><strong>同步并选择店铺</strong><span>逐店开启自动申请</span></div></article>
        <article className={config?.automationEnabled ? "active" : ""}><b>03</b><div><strong>定时申请</strong><span>失败停留，绝不自动发货</span></div></article>
      </section> : null}

      {canManageConnection ? <section className="panel miaoshou-config-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Connection</p><h2>妙手连接配置</h2><span>{config?.lastConnectionTestMessage || "保存授权后检测连接，并同步店铺目录。"}</span></div>
          <span className={`status-pill ${config?.lastConnectionTestStatus === "success" ? "good" : "warning"}`}>{config?.lastConnectionTestStatus === "success" ? "连接正常" : "尚未验证"}</span>
        </div>
        <div className="miaoshou-config-grid">
          <label><span>AppKey</span><input value={form.appKey} onChange={(event) => setForm((current) => ({ ...current, appKey: event.target.value }))} placeholder={config?.appKeyMasked || "妙手开放平台 AppKey"} autoComplete="off" /></label>
          <label><span>AppSecret</span><input type="password" value={form.appSecret} onChange={(event) => setForm((current) => ({ ...current, appSecret: event.target.value }))} placeholder={config?.hasCredentials ? "已保存；留空表示不修改" : "妙手开放平台 AppSecret"} autoComplete="new-password" /></label>
        </div>
        <div className="miaoshou-scope-head"><div><strong>店铺同步范围</strong><span>妙手店铺接口要求同时指定平台和站点，可添加多个范围。</span></div><button className="ghost-button compact-button" type="button" onClick={() => setForm((current) => ({ ...current, scopes: [...current.scopes, { platform: "shopee", site: "ID" }] }))}><Plus size={14} />添加范围</button></div>
        <div className="miaoshou-scopes">
          {form.scopes.map((scope, index) => {
            const scopeSiteOptions = siteOptions[scope.platform] || [];
            const hasCurrentSite = scopeSiteOptions.some((option) => option.value === scope.site);
            return (
              <div className="miaoshou-scope-row" key={`${index}-${scope.platform}-${scope.site}`}>
                <label><span>平台</span><select value={scope.platform} onChange={(event) => updateScope(index, "platform", event.target.value)}>{platformOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                <label><span>站点</span><select value={scope.site} onChange={(event) => updateScope(index, "site", event.target.value)}>{!hasCurrentSite && scope.site ? <option value={scope.site}>{scope.site}（旧配置，请重新选择）</option> : null}{scopeSiteOptions.map((option) => <option key={option.value} value={option.value}>{option.label}（{option.value}）</option>)}</select></label>
                <button className="icon-button" type="button" aria-label="删除同步范围" disabled={form.scopes.length <= 1} onClick={() => setForm((current) => ({ ...current, scopes: current.scopes.filter((_, scopeIndex) => scopeIndex !== index) }))}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
        <div className="miaoshou-config-actions">
          <span>AppSecret 不回传浏览器；若服务器环境变量已配置，页面只显示掩码。</span>
          <button className="ghost-button" type="button" disabled={Boolean(busy) || !config?.hasCredentials} onClick={() => void perform("test", testMiaoshouConnection, "妙手授权检测通过。")}>{busy === "test" ? "检测中" : "检测连接"}</button>
          <button className="ghost-button" type="button" disabled={Boolean(busy) || !config?.hasCredentials} onClick={() => void perform("sync", syncMiaoshouShops, "店铺同步完成。")}>{busy === "sync" ? "同步中" : "同步店铺"}</button>
          <button className="sync-button" type="button" disabled={Boolean(busy)} onClick={() => void saveConnectionConfig()}>{busy === "save:connection" ? "保存中" : "保存连接配置"}</button>
        </div>
      </section> : null}

      {canManageAutomation ? <section className="panel miaoshou-config-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Automation Scheduler</p><h2>自动运单参数</h2><span>只控制中台自动申请节奏，不允许修改 AppKey 或店铺同步范围。</span></div>
          <span className={`status-pill ${config?.automationEnabled ? "good" : "warning"}`}>{config?.automationEnabled ? "任务已开启" : "任务未开启"}</span>
        </div>
        <div className="miaoshou-config-grid">
          <label><span>轮询间隔（分钟）</span><input type="number" min="1" max="60" value={form.pollIntervalMinutes} onChange={(event) => setForm((current) => ({ ...current, pollIntervalMinutes: Number(event.target.value) }))} /></label>
          <label><span>单次最多处理</span><input type="number" min="1" max="200" value={form.maxPackagesPerRun} onChange={(event) => setForm((current) => ({ ...current, maxPackagesPerRun: Number(event.target.value) }))} /></label>
        </div>
        <div className="miaoshou-settings-row">
          <label className="toggle-line"><input type="checkbox" checked={form.automationEnabled} onChange={(event) => setForm((current) => ({ ...current, automationEnabled: event.target.checked }))} /><span><strong>自动任务总开关</strong><small>仅处理下方已启用店铺</small></span></label>
          <label className="toggle-line"><input type="checkbox" checked={form.autoFetchWaybillDefault} onChange={(event) => setForm((current) => ({ ...current, autoFetchWaybillDefault: event.target.checked }))} /><span><strong>成功后获取面单</strong><small>作为新同步店铺的默认设置</small></span></label>
        </div>
        <div className="miaoshou-config-actions">
          <span>修改只影响自动运单，不会变更妙手授权信息。</span>
          <button className="sync-button" type="button" disabled={Boolean(busy)} onClick={() => void saveAutomationConfig()}>{busy === "save:automation" ? "保存中" : "保存自动运单参数"}</button>
        </div>
      </section> : null}

      {canManageAutomation ? <section className="panel miaoshou-shop-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Shop Automation</p><h2>选择自动申请店铺</h2><span>包裹必须已在妙手配置线上物流；每家店可以单独控制是否自动获取面单。</span></div>
          <label className="compact-search"><Search size={15} /><input value={shopKeyword} onChange={(event) => setShopKeyword(event.target.value)} placeholder="搜索店铺、平台、站点" /></label>
        </div>
        <div className="miaoshou-batch-toolbar" aria-label="店铺批量操作">
          <div className="miaoshou-batch-selection">
            <label>
              <input
                ref={visibleSelectionRef}
                type="checkbox"
                checked={allVisibleSelected}
                aria-checked={someVisibleSelected && !allVisibleSelected ? "mixed" : allVisibleSelected}
                disabled={Boolean(busy) || !validVisibleShopIds.length}
                onChange={(event) => toggleVisibleSelection(event.target.checked)}
              />
              <span><strong>选择当前结果</strong><small>当前可选 {formatNumber(validVisibleShopIds.length)} 家 · 已选 {formatNumber(selectedShopIds.size)} 家</small></span>
            </label>
          </div>
          <div className="miaoshou-batch-actions">
            <button className="ghost-button compact-button" type="button" disabled={Boolean(busy) || !selectedShopIds.size} onClick={() => setSelectedShopIds(new Set())}><X size={14} />清空选择</button>
            <button className="ghost-button compact-button" type="button" disabled={Boolean(busy) || !selectedDisableCount} onClick={() => void batchUpdateShops(false)}><Minus size={14} />{busy === "batch:disable" ? "关闭中" : `批量关闭${selectedDisableCount ? ` ${selectedDisableCount}` : ""}`}</button>
            <button className="sync-button compact-button" type="button" disabled={Boolean(busy) || !selectedEnableCount} onClick={() => void batchUpdateShops(true)}><Check size={14} />{busy === "batch:enable" ? "开启中" : `批量开启${selectedEnableCount ? ` ${selectedEnableCount}` : ""}`}</button>
          </div>
        </div>
        {visibleShops.length ? <div className="miaoshou-shop-list">
          {visibleShops.map((shop) => {
            const invalid = shop.connectionStatus === "invalid";
            const selected = selectedShopIds.has(shop.shopId);
            return (
              <article className={`${invalid ? "invalid" : shop.autoApplyTrackingNo ? "enabled" : ""}${selected ? " selected" : ""}`} key={shop.shopId}>
                <div className="miaoshou-shop-main"><input className="miaoshou-shop-select" type="checkbox" checked={selected} disabled={Boolean(busy) || invalid} aria-label={`选择店铺 ${shop.shopNick || shop.platformShopName || shop.shopId}`} onChange={(event) => toggleShopSelection(shop.shopId, event.target.checked)} /><span className="miaoshou-shop-icon"><Store size={18} /></span><div><strong>{shop.shopNick || shop.platformShopName || shop.shopId}</strong><span>{shop.shopNick && shop.platformShopName ? `${shop.platformShopName} · ` : ""}{shop.platform} · {shop.siteName || shop.site} · ID {shop.shopId}</span></div></div>
                <div className="miaoshou-shop-auth">{invalid ? <span className="status-pill danger">已解绑 / 不存在</span> : <span>授权状态：{shop.status || "未返回"}</span>}<small className={invalid ? "miaoshou-shop-error" : ""} title={invalid ? shop.connectionError : undefined}>{invalid ? shop.connectionError || "妙手已不再返回该店铺" : shop.gmtExpire ? `到期 ${formatDateTime(shop.gmtExpire)}` : `最近同步 ${formatDateTime(shop.lastSeenAt)}`}</small></div>
                <label className="toggle-line compact"><input type="checkbox" checked={shop.autoFetchWaybill} disabled={Boolean(busy) || invalid} onChange={(event) => void perform(`label:${shop.shopId}`, () => updateMiaoshouShop(shop.shopId, { autoFetchWaybill: event.target.checked }), event.target.checked ? "该店铺会自动获取面单。" : "该店铺仅申请运单号。")}/><span><strong>获取面单</strong><small>{invalid ? "失效店铺已忽略" : "成功后自动保存链接"}</small></span></label>
                <button className={shop.autoApplyTrackingNo ? "ghost-button" : "sync-button"} type="button" disabled={Boolean(busy) || invalid} onClick={() => void toggleShop(shop)}>{invalid ? "已忽略，等待重新绑定" : busy === `shop:${shop.shopId}` ? "处理中" : shop.autoApplyTrackingNo ? "停止自动申请" : "开启自动申请"}</button>
              </article>
            );
          })}
        </div> : <div className="stockup-empty">{payload?.counts.shops ? "当前搜索条件下没有店铺。" : canManageConnection ? "尚未同步店铺。先保存授权和平台站点范围，再点击“同步店铺”。" : "尚未同步店铺，请联系具有“妙手连接配置”权限的管理员完成授权和店铺同步。"}</div>}
      </section> : null}

      {canManageAutomation ? <section className="panel miaoshou-task-panel">
        <div className="panel-heading"><div><p className="eyebrow">Tracking Tasks</p><h2>运单申请记录</h2><span>{config?.lastRunMessage || "开启店铺后，待打单包裹会出现在这里。"}</span></div><span className="status-pill warning">{formatNumber(payload?.counts.total || 0)} 条</span></div>
        {payload?.tasks.length ? <div className="miaoshou-task-list">
          <div className="miaoshou-task-row head"><span>包裹 / 店铺</span><span>状态</span><span>运单号</span><span>最近处理</span><span>操作</span></div>
          {payload.tasks.map((task) => (
            <article className="miaoshou-task-row" key={task.id}>
              <span><strong>{task.appPackageNo || task.opOrderPackageId}</strong><small>{task.shopName || task.shopId} · {task.platform}/{task.site}</small></span>
              <span><i className={`status-pill ${miaoshouTaskTone(task.status)}`}>{miaoshouTaskLabel(task.status, task.attempts)}</i>{task.errorMessage ? <small className="miaoshou-task-error">{task.errorMessage}</small> : null}</span>
              <span><strong>{task.trackingNo || task.headTrackingNo || "—"}</strong><small>{task.logisticsType || `尝试 ${task.attempts} 次`}</small></span>
              <span>{formatDateTime(task.updatedAt)}<small>{task.errorCode || task.platformOrderSn || ""}</small></span>
              <span className="miaoshou-task-actions">{task.status === "succeeded" ? <button className="ghost-button compact-button" type="button" disabled={Boolean(busy)} onClick={() => void getWaybill(task)}>{busy === `waybill:${task.id}` ? "获取中" : task.waybillUrl ? "打开面单" : "获取面单"}</button> : null}{["manual_check", "retry_wait"].includes(task.status) ? <button className="ghost-button compact-button" type="button" disabled={Boolean(busy)} onClick={() => void retryTask(task)}>{busy === `retry:${task.id}` ? "重试中" : "核实后重试"}</button> : null}</span>
            </article>
          ))}
        </div> : <div className="stockup-empty">暂无运单任务。本页不会展示妙手历史包裹，只记录启用本功能后由中台发现的待处理包裹。</div>}
      </section> : null}
      </>}
    </main>
  );
}

function WarehouseAuthForm({
  providers,
  initialWarehouse,
  onCreate,
  onUpdate,
  onTest,
  onClose,
}: {
  providers: WarehousePayload["providers"];
  initialWarehouse?: WarehousePayload["warehouses"][number] | null;
  onCreate: (input: Parameters<typeof createWarehouseConnection>[0]) => Promise<void>;
  onUpdate: (id: string, input: Parameters<typeof updateWarehouseConnection>[1]) => Promise<void>;
  onTest: (input: Parameters<typeof testWarehouseConnection>[0]) => Promise<Awaited<ReturnType<typeof testWarehouseConnection>>>;
  onClose: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<Awaited<ReturnType<typeof testWarehouseConnection>> | null>(null);
  const [form, setForm] = React.useState({
    name: initialWarehouse?.name || "",
    country: initialWarehouse?.country || "",
    providerId: initialWarehouse?.providerId || providers[0]?.id || "sea_wms",
    baseUrl: initialWarehouse?.baseUrl || "",
    warehouseCode: initialWarehouse?.warehouseCode || (initialWarehouse?.providerId === "yunwms_ru" ? initialWarehouse?.warehouseId || initialWarehouse?.resolvedWarehouseId || "" : ""),
    warehouseId: initialWarehouse?.providerId === "yunwms_ru"
      ? initialWarehouse?.warehouseCode || initialWarehouse?.warehouseId || initialWarehouse?.resolvedWarehouseId || ""
      : initialWarehouse?.warehouseId || "",
    appKey: "",
    appSecret: "",
    clientId: "",
    clientSecret: "",
    token: "",
  });
  const editing = Boolean(initialWarehouse);

  const selectedProvider = providers.find((provider) => provider.id === form.providerId);
  const isSeaWms = form.providerId === "sea_wms";
  const guide = isSeaWms
    ? {
        title: "斗仓 / 神牛 SEA WMS 示例",
        lines: [
          "baseUrl: https://对应国家的 WMS 域名",
          "clientId/AppKey: 由 WMS 后台提供",
          "clientSecret/AppSecret: 由 WMS 后台提供",
          "warehouseCode + warehouseId: 不同国家可能不同，优先找仓库资料页确认",
        ],
        template: {
          providerId: "sea_wms",
          baseUrl: "https://sea-wms.example.com",
          clientId: "your-app-key",
          clientSecret: "your-app-secret",
          warehouseCode: "ID-JKT",
          warehouseId: "12345",
        },
      }
    : {
        title: "俄罗斯 YunWMS 示例",
        lines: [
          "baseUrl: https://fsdd.yunwms.com",
          "系统会自动补齐 /default/svc/web-service",
          "appKey + appToken: YunWMS 接口授权",
          "warehouseCode: 俄罗斯仓库代码，俄罗斯 2 仓订单量大时会按日期分片同步",
        ],
        template: {
          providerId: "yunwms_ru",
          baseUrl: "https://fsdd.yunwms.com",
          appKey: "your-app-key",
          appToken: "your-app-token",
          warehouseCode: "RU-02",
        },
      };

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function requestPayload() {
    if (form.providerId !== "yunwms_ru") return form;
    return { ...form, warehouseId: form.warehouseCode };
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      if (initialWarehouse) {
        await onUpdate(initialWarehouse.id, requestPayload());
      } else {
        await onCreate(requestPayload());
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function runTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const payload = requestPayload();
      const result = await onTest(initialWarehouse ? { ...payload, id: initialWarehouse.id } : payload);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  }

  async function copyTemplate() {
    await navigator.clipboard?.writeText(JSON.stringify(guide.template, null, 2));
  }

  return (
    <section className="panel warehouse-auth-form">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">WMS Credential</p>
          <h2>{editing ? "编辑仓库授权" : "新增仓库授权"}</h2>
        </div>
        <button className="icon-button" onClick={onClose} aria-label="关闭表单">
          <X size={17} />
        </button>
      </div>
      <div className="warehouse-provider-guide">
        <div>
          <strong>{guide.title}</strong>
          {guide.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
        <button className="ghost-button compact-button" type="button" onClick={copyTemplate}>
          <Copy size={14} />
          复制模板
        </button>
      </div>
      <form onSubmit={submit}>
        <label>
          <span>仓库名称</span>
          <input required value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="例如：印尼神牛雅加达仓" />
        </label>
        <label>
          <span>国家</span>
          <input required value={form.country} onChange={(event) => updateField("country", event.target.value)} placeholder="例如：印尼" />
        </label>
        <label>
          <span>WMS 类型</span>
          <select value={form.providerId} onChange={(event) => updateField("providerId", event.target.value)}>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>接口地址 baseUrl</span>
          <input required value={form.baseUrl} onChange={(event) => updateField("baseUrl", event.target.value)} placeholder="https://..." />
        </label>
        <label>
          <span>仓库编码</span>
          <input required={!isSeaWms || !form.warehouseId} value={form.warehouseCode} onChange={(event) => updateField("warehouseCode", event.target.value)} placeholder={isSeaWms ? "warehouseCode" : "例如 DD001"} />
          {editing ? <small>修改后库存、订单、动销和新建入库单都会使用该编码。</small> : null}
        </label>
        {isSeaWms ? <label>
          <span>库存 warehouseId（可选）</span>
          <input value={form.warehouseId} onChange={(event) => updateField("warehouseId", event.target.value)} placeholder="不确定时可先留空" />
        </label> : null}
        <label>
          <span>{isSeaWms ? "AppKey / ClientId" : "AppKey"}</span>
          <input value={isSeaWms ? form.clientId || form.appKey : form.appKey} onChange={(event) => {
            updateField("appKey", event.target.value);
            updateField("clientId", event.target.value);
          }} placeholder={editing && initialWarehouse?.hasCredentials ? "留空则复用已保存的 AppKey" : "只保存在服务端"} />
        </label>
        <label>
          <span>{isSeaWms ? "AppSecret / ClientSecret" : "AppToken"}</span>
          <input type="password" value={isSeaWms ? form.clientSecret || form.appSecret : form.token || form.appSecret} onChange={(event) => {
            if (isSeaWms) {
              updateField("appSecret", event.target.value);
              updateField("clientSecret", event.target.value);
            } else {
              updateField("token", event.target.value);
            }
          }} placeholder={editing && initialWarehouse?.hasCredentials ? `留空则复用已保存的 ${isSeaWms ? "AppSecret" : "AppToken"}` : "只保存在服务端"} />
        </label>
        {isSeaWms ? (
          <label>
            <span>Token（可选）</span>
            <input type="password" value={form.token} onChange={(event) => updateField("token", event.target.value)} placeholder="如接口需要 token" />
          </label>
        ) : null}
        <div className="warehouse-auth-note">
          <strong>{selectedProvider?.name || "WMS"}</strong>
          <span>{editing && initialWarehouse?.hasCredentials
            ? "现有授权会继续复用；只有填写新的密钥内容时才会替换。"
            : selectedProvider?.notes || "授权信息保存后可用于库存、出库日报和商品图片同步。"}</span>
        </div>
        {testResult ? (
          <div className={`warehouse-test-result ${testResult.ok ? "good" : "warning"}`}>
            <strong>{testResult.ok ? "检测通过" : `检测未通过：${testResult.stage}`}</strong>
            <span>{testResult.message}</span>
            <small>库存样本 {formatNumber(testResult.inventorySampleCount || 0)}，订单样本 {formatNumber(testResult.orderSampleCount || 0)}，解析仓库 {testResult.resolvedWarehouseId || "未解析"}</small>
            {testResult.suggestions?.map((suggestion) => (
              <small key={suggestion}>{suggestion}</small>
            ))}
          </div>
        ) : null}
        <div className="warehouse-auth-actions">
          <button type="button" className="ghost-button" onClick={onClose}>
            取消
          </button>
          <button type="button" className="ghost-button" onClick={runTest} disabled={testing || saving}>
            {testing ? "检测中" : "检测连接"}
          </button>
          <button className="sync-button" disabled={saving}>
            {saving ? "保存中" : editing ? "更新仓库" : "保存仓库"}
          </button>
        </div>
      </form>
    </section>
  );
}

function Metric({
  title,
  value,
  note,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  note: string;
  icon: typeof Boxes;
  tone: string;
}) {
  return (
    <article className={`metric-card ${tone}`}>
      <div className="metric-icon">
        <Icon size={20} />
      </div>
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function productKeySet(product?: CatalogProduct | ProductBase | null) {
  return new Set(
    [product?.sku, product?.skuNo, "countrySku" in (product || {}) ? (product as CatalogProduct).countrySku : ""]
      .filter(Boolean)
      .map((item) => String(item).trim().toLowerCase()),
  );
}

function findProductBase(product: CatalogProduct, productBase: ProductBase[]) {
  const keys = productKeySet(product);
  return productBase.find((item) => {
    const itemKeys = productKeySet(item);
    return Array.from(itemKeys).some((key) => keys.has(key));
  });
}

function getRelatedQualifications(product: CatalogProduct | undefined, qualificationPayload: QualificationPayload | null) {
  const keys = productKeySet(product);
  return (qualificationPayload?.qualifications || []).filter((item) => keys.has(item.sku.trim().toLowerCase()));
}

function getRelatedAssets(product: CatalogProduct | undefined, base: ProductBase | undefined, assetPayload: AssetPayload | null) {
  const keys = new Set([
    ...Array.from(productKeySet(product)),
    ...Array.from(productKeySet(base)),
    product?.id,
    base?.id,
    product?.name,
    base?.name,
    product?.nameEn,
    base?.nameEn,
  ].filter(Boolean).map((item) => String(item).trim().toLowerCase()));

  return (assetPayload?.assets || []).filter((item) => {
    const assetKeys = [
      item.productRecordId,
      item.sku,
      item.productName,
      item.productNameEn,
      item.assetName,
    ].filter(Boolean).map((value) => String(value).trim().toLowerCase());
    return assetKeys.some((key) => keys.has(key));
  });
}

function textOrDash(value?: string | number) {
  const text = String(value ?? "").trim();
  return text || "未配置";
}

function positiveMeasurement(...values: Array<string | number | undefined>) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
  }
  return 0;
}

function measurementText(value: number, unit: string, maximumFractionDigits = 3) {
  if (!(value > 0)) return "未配置";
  return `${value.toLocaleString("zh-CN", { maximumFractionDigits })} ${unit}`;
}

function productGrossWeightText(product: CatalogProduct, base?: ProductBase) {
  const grossWeightKg = positiveMeasurement(base?.grossWeightKg, product.grossWeightKg, base?.weight, product.weight);
  const grossWeightG = positiveMeasurement(base?.grossWeightG, product.grossWeightG, grossWeightKg > 0 ? grossWeightKg * 1_000 : 0);
  if (!(grossWeightKg > 0) && !(grossWeightG > 0)) return "未配置";
  return `${measurementText(grossWeightKg, "kg", 4)}（${measurementText(grossWeightG, "g", 2)}）`;
}

function productCartonSpecText(product: CatalogProduct, base?: ProductBase) {
  const cartonSpec = String(base?.cartonSpec || product.cartonSpec || "").trim();
  if (!cartonSpec) return "未配置";
  if (/^\d+(?:\.\d+)?$/.test(cartonSpec)) return `${cartonSpec} ${base?.unit || product.unit || "件"}/箱`;
  return cartonSpec;
}

function QualificationCards({
  qualifications,
  emptyTitle = "当前产品暂无关联资质",
  emptyDescription = "请确认资质库 SKU 字段与产品库 SKU、SKU 编号或国家 SKU 一致。",
}: {
  qualifications: QualificationRecord[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (!qualifications.length) {
    return (
      <div className="qualification-empty">
        <PackageCheck size={22} />
        <strong>{emptyTitle}</strong>
        <span>{emptyDescription}</span>
      </div>
    );
  }

  return (
    <div className="qualification-list">
      {qualifications.map((qualification) => {
        const expiry = getQualificationExpiryInfo(qualification.expiryDate);
        return (
          <article className={`qualification-card qualification-card-${expiry.status}`} key={qualification.id}>
            <div className="qualification-card-head">
              <div className="qualification-card-title">
                <FileText size={18} />
                <div>
                  <strong>{qualification.qualificationName}</strong>
                  <span>
                    {qualification.qualificationCategory} · {qualification.market}
                  </span>
                </div>
              </div>
              <div className={`qualification-expiry-badge ${expiry.status}`} title={expiry.actionLabel}>
                <CalendarDays size={15} />
                <span>{expiry.label}</span>
              </div>
            </div>
            <dl>
              <div>
                <dt>证书编号</dt>
                <dd>{qualification.certificateNumber || qualification.issuer || "未配置"}</dd>
              </div>
              <div>
                <dt>有效期</dt>
                <dd>
                  {formatDate(qualification.effectiveDate)} - {formatDate(qualification.expiryDate)}
                </dd>
              </div>
              <div>
                <dt>续证状态</dt>
                <dd className={`qualification-renewal-text ${expiry.status}`}>{expiry.actionLabel}</dd>
              </div>
              <div>
                <dt>备注</dt>
                <dd>{qualification.remark || "无"}</dd>
              </div>
            </dl>
            <div className="qualification-files">
              {qualification.files.length ? (
                qualification.files.map((file) => {
                  const href = file.url || (file.fileId ? qualificationFileDownloadUrl(file.fileId, file.name) : "");
                  return href ? (
                    <a href={href} target="_blank" rel="noreferrer" data-audit-sku={qualification.sku} download key={file.id}>
                      <Download size={15} />
                      {file.name}
                    </a>
                  ) : null;
                })
              ) : (
                <span>暂无附件</span>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function AssetCards({ assets }: { assets: AssetRecord[] }) {
  if (!assets.length) {
    return (
      <div className="asset-empty">
        <strong>当前产品暂无关联素材</strong>
        <span>请确认素材库产品字段与产品基础信息记录 ID、SKU、中文名或外文名一致。</span>
      </div>
    );
  }

  return (
    <div className="asset-list">
      {assets.map((asset) => (
        <article className="asset-card" key={asset.id}>
          <div className="asset-card-head">
            <Boxes size={18} />
            <div>
              <strong>{asset.assetName}</strong>
              <span>
                {asset.assetType} · {asset.category}
              </span>
            </div>
          </div>
          <dl>
            <div>
              <dt>产品</dt>
              <dd>{asset.productName || asset.sku || "未配置"}</dd>
            </div>
            <div>
              <dt>备注</dt>
              <dd>{asset.remark || "无"}</dd>
            </div>
          </dl>
          <div className="qualification-files">
            {asset.files.length ? (
              asset.files.map((file) => {
                const href = file.url || (file.fileId ? qualificationFileDownloadUrl(file.fileId, file.name) : "");
                return href ? (
                  <a href={href} target="_blank" rel="noreferrer" data-audit-sku={asset.sku} download key={file.id}>
                    <Download size={15} />
                    {file.name}
                  </a>
                ) : null;
              })
            ) : (
              <span>暂无附件</span>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

type ProductDetailTab = "base" | "qualifications" | "assets" | "listing";

function productDetailRoute() {
  const [route, query = ""] = window.location.hash.split("?", 2);
  const params = new URLSearchParams(query);
  const requestedTab = params.get("tab");
  const tab: ProductDetailTab = ["base", "qualifications", "assets", "listing"].includes(String(requestedTab)) ? requestedTab as ProductDetailTab : "base";
  return { route, sku: String(params.get("sku") || "").trim(), variant: params.get("variant"), tab };
}

function variantKey(product: CatalogProduct) {
  return JSON.stringify([product.id, product.country, product.channel, product.countrySku || ""]);
}

function productDetailHash(product: CatalogProduct, tab: ProductDetailTab) {
  const params = new URLSearchParams({ sku: product.sku || product.countrySku || product.id, tab, variant: variantKey(product) });
  return `#products?${params.toString()}`;
}

function ProductDetailModal({
  product,
  variants,
  onVariant,
  productBase,
  qualifications,
  assets,
  detailsLoading,
  currentUser,
  onAddToBundle,
  onSyncAttributes,
  onClose,
  activeTab,
  onTabChange,
}: {
  product: CatalogProduct;
  variants: CatalogProduct[];
  onVariant: (item: CatalogProduct) => void;
  productBase: ProductBase[];
  qualifications: QualificationRecord[];
  assets: AssetRecord[];
  detailsLoading: boolean;
  currentUser: AuthUser;
  onAddToBundle: (product: CatalogProduct) => void;
  onSyncAttributes?: (sku: string) => void;
  onClose: () => void;
  activeTab: ProductDetailTab;
  onTabChange: (tab: ProductDetailTab) => void;
}) {
  const [copiedSku, setCopiedSku] = React.useState(false);
  const [copiedAttachments, setCopiedAttachments] = React.useState(false);
  const dialogRef = React.useRef<HTMLElement | null>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const dialogId = React.useId();
  const base = findProductBase(product, productBase);
  const canManageListings = hasMiaoshouCapability(currentUser, "miaoshou_listing")
    && hasUserPermission(currentUser, "tongzhou_ai");
  const packageLengthCm = positiveMeasurement(base?.packageLengthCm, product.packageLengthCm, base?.length, product.length);
  const packageWidthCm = positiveMeasurement(base?.packageWidthCm, product.packageWidthCm, base?.width, product.width);
  const packageHeightCm = positiveMeasurement(base?.packageHeightCm, product.packageHeightCm, base?.height, product.height);
  const volumeM3 = positiveMeasurement(
    base?.volumeM3,
    product.volumeM3,
    packageLengthCm && packageWidthCm && packageHeightCm
      ? (packageLengthCm * packageWidthCm * packageHeightCm) / 1_000_000
      : 0,
  );
  const [missingOnly, setMissingOnly] = React.useState(false);
  const detailRows = [
    ["产品流水号", base?.skuNo || product.skuNo],
    ["SKU", product.sku],
    ["产品分类", base?.category || product.category],
    ["功效分类", base?.functionCategory || product.functionCategory],
    ["中文名称", base?.name || product.name],
    ["外文名称", base?.nameEn || product.nameEn],
    ["产品类型", base?.productType || product.productType],
    ["SKU属性", base?.skuAttribute || product.skuAttribute],
    ["品牌", base?.brand || product.brand],
    ["单位", base?.unit || product.unit],
    ["产品条码", base?.barcode || product.barcode],
    ["规格型号", base?.specification || product.specification],
    ["归属项目", base?.project || product.project],
    ["包装长", measurementText(packageLengthCm, "cm", 2)],
    ["包装宽", measurementText(packageWidthCm, "cm", 2)],
    ["包装高", measurementText(packageHeightCm, "cm", 2)],
    ["包装体积", measurementText(volumeM3, "m³", 6)],
    ["毛重", productGrossWeightText(product, base)],
    ["箱规", productCartonSpecText(product, base)],
  ];
  const missingRows = detailRows.filter(([, value]) => textOrDash(value) === "未配置");
  const productImageUrl = base?.imageUrl || product.imageUrl;
  const qualificationImageUrl = base?.qualificationImageUrl || product.qualificationImageUrl;
  React.useEffect(() => {
    reportActivity("product", "产品详情", product.name, product.sku);
  }, [product.sku]);
  const attachmentLinks = [
    ...qualifications.flatMap((qualification) => qualification.files.map((file) => ({
      type: "资质",
      group: qualification.qualificationName,
      name: file.name,
      href: file.url || (file.fileId ? qualificationFileDownloadUrl(file.fileId, file.name) : ""),
    }))),
    ...assets.flatMap((asset) => asset.files.map((file) => ({
      type: "素材",
      group: asset.assetName,
      name: file.name,
      href: file.url || (file.fileId ? qualificationFileDownloadUrl(file.fileId, file.name) : ""),
    }))),
  ].filter((item) => item.href);

  React.useEffect(() => {
    const restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    return () => restoreFocus?.focus();
  }, []);

  function handleDialogKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ) || []).filter((element) => element.getAttribute("aria-hidden") !== "true");
    if (!focusable.length) {
      event.preventDefault();
      dialogRef.current?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function copySku() {
    await copyText(product.sku);
    setCopiedSku(true);
    window.setTimeout(() => setCopiedSku(false), 1200);
  }

  async function copyAttachmentLinks() {
    const text = attachmentLinks.map((item) => `${item.type}｜${item.group}｜${item.name}\n${item.href}`).join("\n\n");
    await copyText(text);
    reportActivity("click","产品详情","复制附件链接",product.sku);
    setCopiedAttachments(true);
    window.setTimeout(() => setCopiedAttachments(false), 1400);
  }

  function downloadAttachmentList() {
    const rows = [
      ["SKU", "产品", "类型", "分组", "文件名", "链接"],
      ...attachmentLinks.map((item) => [product.sku, product.name, item.type, item.group, item.name, item.href]),
    ];
    downloadTextFile(`tongzhou-${product.sku}-attachments-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((row) => row.map(csvCell).join(",")).join("\n"), "text/csv;charset=utf-8");
  }

  return (
    <div className="modal-layer product-detail-layer" role="presentation">
      <button className="modal-backdrop" type="button" onClick={onClose} aria-label="关闭弹窗" />
      <section ref={dialogRef} className="product-detail-modal" role="dialog" aria-modal="true" aria-busy={detailsLoading} aria-labelledby={`${dialogId}-title`} tabIndex={-1} onKeyDown={handleDialogKeyDown}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">商品资料</p>
            <h2 id={`${dialogId}-title`}>{product.name}</h2>
            <span>{[product.sku, product.country, product.countrySku].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="catalog-heading-actions">
            {variants.length > 1 && activeTab !== "listing" && <label className="variant-picker">切换版本
              <select aria-label="切换商品版本" value={variantKey(product)} onChange={event => {
                const next = variants.find(item => variantKey(item) === event.target.value);
                if (next) onVariant(next);
              }}>
                {variants.map(item => <option key={variantKey(item)} value={variantKey(item)}>
                  {[item.country, item.channel, item.countrySku || item.skuNo].filter(Boolean).join(" · ")}
                </option>)}
              </select>
            </label>}
            {onSyncAttributes && product.sku ? <button type="button" className="ghost-button compact-button catalog-attribute-sync-button"
              onClick={() => onSyncAttributes(product.sku)}>同步商品资料到 WMS</button> : null}
          <button ref={closeButtonRef} className="icon-button" type="button" onClick={onClose} aria-label="关闭弹窗">
            <X size={18} />
          </button>
          </div>
        </div>
        <div className="modal-tabs" role="tablist" aria-label="产品关联资料">
          <button
            type="button"
            role="tab"
            id={`${dialogId}-base-tab`}
            aria-controls={`${dialogId}-base-panel`}
            aria-selected={activeTab === "base"}
            tabIndex={activeTab === "base" ? 0 : -1}
            className={activeTab === "base" ? "active" : ""}
            onClick={() => onTabChange("base")}
          >
            <FileText size={16} />
            产品基础信息
          </button>
          <button
            type="button"
            role="tab"
            id={`${dialogId}-qualifications-tab`}
            aria-controls={`${dialogId}-qualifications-panel`}
            aria-selected={activeTab === "qualifications"}
            tabIndex={activeTab === "qualifications" ? 0 : -1}
            className={activeTab === "qualifications" ? "active" : ""}
            onClick={() => onTabChange("qualifications")}
          >
            <PackageCheck size={16} />
            资质库
            <span>{qualifications.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            id={`${dialogId}-assets-tab`}
            aria-controls={`${dialogId}-assets-panel`}
            aria-selected={activeTab === "assets"}
            tabIndex={activeTab === "assets" ? 0 : -1}
            className={activeTab === "assets" ? "active" : ""}
            onClick={() => onTabChange("assets")}
          >
            <Boxes size={16} />
            素材库
            <span>{assets.length}</span>
          </button>
          {canManageListings ? (
            <button
              type="button"
              role="tab"
              id={`${dialogId}-listing-tab`}
              aria-controls={`${dialogId}-listing-panel`}
              aria-selected={activeTab === "listing"}
              tabIndex={activeTab === "listing" ? 0 : -1}
              className={activeTab === "listing" ? "active" : ""}
              onClick={() => onTabChange("listing")}
            >
              <Bot size={16} />
              AI 上架
            </button>
          ) : null}
        </div>
        <div className="modal-content">
          {activeTab === "base" ? (
          <section className="detail-section" role="tabpanel" id={`${dialogId}-base-panel`} aria-labelledby={`${dialogId}-base-tab`}>
            <div className="detail-section-head">
              <FileText size={18} />
              <h3>产品基础信息</h3>
            </div>
            {detailsLoading ? (
              <div className="product-detail-loading" role="status" aria-live="polite">
                <RefreshCw size={16} className="spinning" />
                <span>正在后台补全产品详细资料，现有内容可以先查看。</span>
              </div>
            ) : null}
            <div className="product-detail-action-row">
              <button className="sync-button compact-button" type="button" onClick={() => onAddToBundle(product)}>
                <Plus size={15} />
                加入选品清单
              </button>
              <OverflowMenu label={`${product.sku} 更多操作`}>
                <button type="button" onClick={copySku}>
                  {copiedSku ? <Check size={15} /> : <Copy size={15} />}
                  {copiedSku ? "已复制" : "复制 SKU"}
                </button>
                <button type="button" onClick={copyAttachmentLinks} disabled={!attachmentLinks.length}>
                  {copiedAttachments ? <Check size={15} /> : <Copy size={15} />}
                  {copiedAttachments ? "已复制附件" : "复制附件链接"}
                </button>
                <button type="button" onClick={downloadAttachmentList} disabled={!attachmentLinks.length}>
                  <Download size={15} />
                  下载附件清单
                </button>
              </OverflowMenu>
            </div>
            <div className="catalog-field-tools">
              <strong>基础字段 {detailRows.length - missingRows.length} / {detailRows.length}</strong>
              <button type="button" aria-pressed={missingOnly} onClick={() => setMissingOnly(!missingOnly)}>
                {missingOnly ? "显示全部" : `只看未配置（${missingRows.length}）`}
              </button>
            </div>
            {missingOnly && !missingRows.length && <p role="status">当前基础字段均已配置</p>}
            <dl className="product-info-grid">
              {(missingOnly ? missingRows : detailRows).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{textOrDash(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="copy-block">
              <strong>产品文案</strong>
              <p>{textOrDash(base?.publicDescription || product.publicDescription)}</p>
            </div>
            <div className="copy-block">
              <strong>产品卖点</strong>
              <p>{textOrDash(base?.sellingPoints || product.sellingPoints)}</p>
            </div>
            <div className="copy-block">
              <strong>产品卖点（英文）</strong>
              <p>{textOrDash(base?.sellingPointsEn || product.sellingPointsEn)}</p>
            </div>
            <div className="base-image-grid">
              <div>
                <strong>产品图片</strong>
                {productImageUrl ? <img src={productImageUrl} alt={`${product.name} 产品图片`} /> : <span>未配置</span>}
              </div>
              <div>
                <strong>资质图片</strong>
                {qualificationImageUrl ? <img src={qualificationImageUrl} alt={`${product.name} 资质图片`} /> : <span>未配置</span>}
              </div>
            </div>
          </section>
          ) : null}
          {activeTab === "qualifications" ? (
          <section className="detail-section" role="tabpanel" id={`${dialogId}-qualifications-panel`} aria-labelledby={`${dialogId}-qualifications-tab`}>
            <div className="detail-section-head">
              <PackageCheck size={18} />
              <h3>资质库</h3>
            </div>
            <QualificationCards qualifications={qualifications} />
          </section>
          ) : null}
          {activeTab === "assets" ? (
          <section className="detail-section" role="tabpanel" id={`${dialogId}-assets-panel`} aria-labelledby={`${dialogId}-assets-tab`}>
            <div className="detail-section-head">
              <Boxes size={18} />
              <h3>素材库</h3>
            </div>
            <AssetCards assets={assets} />
          </section>
          ) : null}
          {activeTab === "listing" && canManageListings ? (
          <section className="detail-section listing-detail-section" role="tabpanel" id={`${dialogId}-listing-panel`} aria-labelledby={`${dialogId}-listing-tab`}>
            <ModuleBoundary label="妙手上架">
              <MiaoshouListingWorkspace product={product} productBase={base} qualifications={qualifications} assets={assets} />
            </ModuleBoundary>
          </section>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function recordMatchesKeyword(values: Array<string | undefined>, keyword: string) {
  const normalized = keyword.trim().toLowerCase();
  if (!normalized) return true;
  return values.join(" ").toLowerCase().includes(normalized);
}

type QualificationExpiryFilter = "all" | "renewal" | QualificationExpiryStatus;

function qualificationMatchesExpiryFilter(record: QualificationRecord, expiryFilter: QualificationExpiryFilter) {
  if (expiryFilter === "all") return true;
  const { status } = getQualificationExpiryInfo(record.expiryDate);
  if (expiryFilter === "renewal") return status === "expired" || status === "urgent" || status === "warning";
  return status === expiryFilter;
}

function filterQualificationRecords(records: QualificationRecord[], keyword: string, category: string, market: string, expiryFilter: QualificationExpiryFilter) {
  return records.filter((item) => {
    const keywordMatched = recordMatchesKeyword([
      item.sku,
      item.productName,
      item.qualificationName,
      item.qualificationCategory,
      item.market,
      item.certificateNumber || "",
      item.factory || "",
      item.issuer,
      item.remark,
      ...item.files.map((file) => file.name),
    ], keyword);
    const categoryMatched = category === "全部" || item.qualificationCategory === category;
    const marketMatched = market === "全部" || item.market === market;
    return keywordMatched && categoryMatched && marketMatched && qualificationMatchesExpiryFilter(item, expiryFilter);
  }).sort((left, right) => {
    const rankDifference = qualificationExpiryRank(left.expiryDate) - qualificationExpiryRank(right.expiryDate);
    if (rankDifference) return rankDifference;
    const leftDays = getQualificationExpiryInfo(left.expiryDate).daysLeft ?? Number.MAX_SAFE_INTEGER;
    const rightDays = getQualificationExpiryInfo(right.expiryDate).daysLeft ?? Number.MAX_SAFE_INTEGER;
    return leftDays - rightDays;
  });
}

function filterAssetRecords(records: AssetRecord[], keyword: string, assetType: string, category: string) {
  return records.filter((item) => {
    const keywordMatched = recordMatchesKeyword([
      item.sku,
      item.productName,
      item.productNameEn,
      item.assetName,
      item.assetType,
      item.category,
      item.remark,
      ...item.files.map((file) => file.name),
    ], keyword);
    const typeMatched = assetType === "全部" || item.assetType === assetType;
    const categoryMatched = category === "全部" || item.category === category;
    return keywordMatched && typeMatched && categoryMatched;
  });
}

type CatalogProductFamily = {
  key: string;
  variants: CatalogProduct[];
};

function catalogProductFamilyKey(product: CatalogProduct) {
  return String(product.sku || product.skuNo || product.id).trim().toLocaleUpperCase();
}

function catalogCountryRank(country: string) {
  if (/印度尼西亚|印尼/.test(country)) return 0;
  if (/马来西亚|马来/.test(country)) return 1;
  if (/越南/.test(country)) return 2;
  if (/俄罗斯/.test(country)) return 3;
  if (/中国/.test(country)) return 4;
  return 20;
}

function groupCatalogProductFamilies(products: CatalogProduct[]) {
  const groups = new Map<string, CatalogProduct[]>();
  for (const product of products) {
    const key = catalogProductFamilyKey(product);
    const variants = groups.get(key) || [];
    variants.push(product);
    groups.set(key, variants);
  }
  return Array.from(groups, ([key, variants]) => ({
    key,
    skuCreatedAt: variants.map((variant) => variant.skuCreatedAt || "").filter(Boolean).sort()[0] || "",
    variants: variants.sort((left, right) => catalogCountryRank(left.country) - catalogCountryRank(right.country) || left.country.localeCompare(right.country, "zh-CN")),
  })).sort((left, right) => right.skuCreatedAt.localeCompare(left.skuCreatedAt) || left.key.localeCompare(right.key, "en"));
}

type CatalogPriceMode = "distribution" | "direct" | "sales";

const catalogPriceModes: Array<{ key: CatalogPriceMode; label: string; shortLabel: string }> = [
  { key: "distribution", label: "分销成本价", shortLabel: "分销价" },
  { key: "direct", label: "直营成本价", shortLabel: "直营价" },
  { key: "sales", label: "销售价", shortLabel: "销售价" },
];

function catalogProductPrice(product: CatalogProduct, mode: CatalogPriceMode) {
  if (mode === "distribution") {
    return {
      key: mode,
      label: "分销成本价",
      currency: product.distributionCostCurrency || product.distributionCurrency || "CNY",
      price: product.distributionCostPrice ?? product.distributionCost ?? product.distributionPrice ?? 0,
    };
  }
  if (mode === "direct") {
    return {
      key: mode,
      label: "直营成本价",
      currency: product.directCostCurrency || product.directCurrency || product.distributionCurrency || "CNY",
      price: product.directCostPrice ?? product.directPrice ?? 0,
    };
  }
  const sales = salesPriceFor(product);
  return { key: mode, label: sales.label, currency: sales.currency || "CNY", price: sales.price };
}

function catalogAvailablePriceModes({
  channel,
  showDistributionPrice,
  showDirectPrice,
  showSalesPrice,
}: {
  channel: "全部" | "直营" | "分销";
  showDistributionPrice: boolean;
  showDirectPrice: boolean;
  showSalesPrice: boolean;
}) {
  return catalogPriceModes.filter((mode) => {
    if (mode.key === "distribution") return showDistributionPrice && channel !== "直营";
    if (mode.key === "direct") return showDirectPrice && channel !== "分销";
    return showSalesPrice;
  });
}

function catalogCountryCode(country: string) {
  if (/印度尼西亚|印尼/.test(country)) return "ID";
  if (/马来西亚|马来/.test(country)) return "MY";
  if (/越南/.test(country)) return "VN";
  if (/俄罗斯/.test(country)) return "RU";
  if (/中国/.test(country)) return "CN";
  return country.slice(0, 2).toLocaleUpperCase();
}

function catalogStockSummary(product: CatalogProduct) {
  const stock = Number(product.stockQty || 0);
  if (product.dataGap === "warehouse_missing") return { label: "仓库待配置", tone: "muted" };
  if (product.alert === "断货" || stock <= 0) return { label: "缺货", tone: "danger" };
  if (product.alert === "补货") return { label: `仅剩 ${formatNumber(stock)}`, tone: "warning" };
  return { label: `库存 ${formatNumber(stock)}`, tone: "good" };
}

function catalogFamilyVisibleVariants(family: CatalogProductFamily, selectedCountry: string) {
  return selectedCountry === "全部"
    ? family.variants
    : family.variants.filter((variant) => variant.country === selectedCountry);
}

function ProductFamilyCard({
  family,
  selectedCountry,
  priceMode,
  showInventory,
  bundleItems,
  onAddToBundle,
  onOpenComparison,
  onOpenDetails,
  onApplyForAccess,
  selection,
  index,
}: {
  family: CatalogProductFamily;
  selectedCountry: string;
  priceMode: CatalogPriceMode | null;
  showInventory: boolean;
  bundleItems: BundleSkuItem[];
  onAddToBundle: (product: CatalogProduct) => void;
  onOpenComparison: (family: CatalogProductFamily) => void;
  onOpenDetails: (product: CatalogProduct) => void;
  onApplyForAccess: (sku: string) => void;
  selection?: React.ReactNode;
  index: number;
}) {
  const visibleVariants = catalogFamilyVisibleVariants(family, selectedCountry);
  const previewVariants = visibleVariants.slice(0, 3);
  const preferred = previewVariants[0] || family.variants[0];
  if (!preferred) return null;
  const remainingCount = Math.max(0, visibleVariants.length - previewVariants.length);
  const inBundle = bundleItems.some((item) => item.product.id === preferred.id);
  const imageUrl = preferred.imageUrl || family.variants.find((variant) => variant.imageUrl)?.imageUrl;

  return (
    <article
      className="product-card product-family-card"
      style={{ "--family-delay": `${Math.min(index, 12) * 0.04}s` } as React.CSSProperties}
    >
      {imageUrl ? (
        <button className="catalog-family-media product-family-photo" type="button" onClick={() => onOpenComparison(family)} aria-label={`查看 ${preferred.name} 全部国家价格`}>
          <img src={imageUrl} alt={preferred.name} loading="lazy" decoding="async" />
          <span>{family.variants.length} 国在售</span>
        </button>
      ) : (
        <button className={`catalog-family-media product-visual ${preferred.visualTone}`} type="button" onClick={() => onOpenComparison(family)} aria-label={`查看 ${preferred.name} 全部国家价格`}>
          <span>{preferred.category}</span>
          <strong>{preferred.name.slice(0, 2)}</strong>
          <em>{family.variants.length} 国在售</em>
        </button>
      )}
      <div className="product-body">
        <div className="catalog-family-heading">
          <small>{preferred.brand || "未配置品牌"} <i>·</i> {preferred.category || "未配置分类"} <i>·</i> {preferred.unit || "件"}</small>
          <h3><button type="button" onClick={() => onOpenDetails(preferred)} aria-label={`打开 ${preferred.name} 商品详情`}>{preferred.name}</button></h3>
          <CopyableSku sku={preferred.sku || preferred.skuNo} />
          {selection}
        </div>

        <div className="catalog-family-prices">
          {priceMode ? (
            <button className="catalog-country-price-list" type="button" onClick={() => onOpenComparison(family)} aria-label={`查看 ${preferred.name} 全部国家价格`}>
              {previewVariants.map((variant) => {
                const price = catalogProductPrice(variant, priceMode);
                const stock = catalogStockSummary(variant);
                return (
                  <span className="catalog-country-price-row" key={variant.id}>
                    <span className="catalog-country-identity">
                      <span className={`flag-icon flag-${flagCodeForCountry(variant.country)}`} role="img" aria-label={`${variant.country}国旗`} />
                      <strong>{catalogCountryCode(variant.country)}</strong>
                      <small>{variant.country}</small>
                    </span>
                    <span className="catalog-country-price-value">
                      <strong>{price.price > 0 ? <><small>{price.currency}</small>{formatMoney(price.price)}</> : "待维护"}</strong>
                      {showInventory ? <small className={stock.tone}>{stock.label}</small> : null}
                    </span>
                  </span>
                );
              })}
              {remainingCount ? <span className="catalog-country-more">另有 {remainingCount} 个国家 · 点击查看全部</span> : null}
            </button>
          ) : (
            <div className="locked-price product-family-locked">
              <small>价格与库存</small>
              <strong>登录后可见</strong>
              <button type="button" onClick={() => onApplyForAccess(preferred.sku)}>申请分销账号后查看</button>
            </div>
          )}
        </div>

        <div className="catalog-family-actions">
          <button className={inBundle ? "active" : ""} type="button" onClick={() => onAddToBundle(preferred)}>
            <Plus size={15} />
            {inBundle ? "继续添加" : "加入计算器"}
          </button>
          <button type="button" onClick={() => onOpenDetails(preferred)}>
            <FileText size={14} />
            资料
          </button>
        </div>
      </div>
    </article>
  );
}

function CatalogFamilyPriceDialog({
  family,
  showDistributionPrice,
  showDirectPrice,
  showSalesPrice,
  showInventory,
  onAddToBundle,
  onOpenDetails,
  onClose,
}: {
  family: CatalogProductFamily;
  showDistributionPrice: boolean;
  showDirectPrice: boolean;
  showSalesPrice: boolean;
  showInventory: boolean;
  onAddToBundle: (product: CatalogProduct) => void;
  onOpenDetails: (product: CatalogProduct) => void;
  onClose: () => void;
}) {
  const representative = family.variants[0];
  const closeButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const visibleModes = catalogPriceModes.filter((mode) => (
    mode.key === "distribution" ? showDistributionPrice : mode.key === "direct" ? showDirectPrice : showSalesPrice
  ));

  React.useEffect(() => {
    const restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    return () => restoreFocus?.focus();
  }, []);

  if (!representative) return null;
  const imageUrl = representative.imageUrl || family.variants.find((variant) => variant.imageUrl)?.imageUrl;

  return (
    <div className="modal-layer catalog-family-modal-layer" role="presentation">
      <button className="modal-backdrop" type="button" onClick={onClose} aria-label="关闭国家价格对比" />
      <section
        className="catalog-family-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-family-dialog-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <header className="catalog-family-dialog-head">
          <div className="catalog-family-dialog-product">
            {imageUrl ? <img src={imageUrl} alt={representative.name} /> : <span className={`product-visual ${representative.visualTone}`}>{representative.name.slice(0, 2)}</span>}
            <div>
              <p>{representative.brand || "未配置品牌"} · {representative.category || "未配置分类"} · {representative.unit || "件"}</p>
              <h2 id="catalog-family-dialog-title">{representative.name}</h2>
              <CopyableSku sku={representative.sku || representative.skuNo} />
            </div>
          </div>
          <button ref={closeButtonRef} className="icon-button" type="button" onClick={onClose} aria-label="关闭国家价格对比">
            <X size={18} />
          </button>
        </header>

        <div className="catalog-family-dialog-summary">
          <div><strong>{family.variants.length}</strong><span>个国家版本</span></div>
          <p>同一基础 SKU 的国家价格、库存与国家 SKU 集中对比。金额按各记录原币种展示。</p>
        </div>

        <div className="catalog-family-dialog-table-wrap">
          <table className="catalog-family-dialog-table">
            <thead>
              <tr>
                <th>国家</th>
                <th>国家 SKU</th>
                {visibleModes.map((mode) => <th key={mode.key}>{mode.label}</th>)}
                {showInventory ? <th>库存</th> : null}
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {family.variants.map((variant) => {
                const stock = catalogStockSummary(variant);
                return (
                  <tr key={variant.id}>
                    <th scope="row">
                      <span className={`flag-icon flag-${flagCodeForCountry(variant.country)}`} role="img" aria-label={`${variant.country}国旗`} />
                      <span><strong>{catalogCountryCode(variant.country)}</strong><small>{variant.country}</small></span>
                    </th>
                    <td><code>{variant.countrySku || variant.skuNo || "—"}</code></td>
                    {visibleModes.map((mode) => {
                      const price = catalogProductPrice(variant, mode.key);
                      return <td key={mode.key}>{price.price > 0 ? <><small>{price.currency}</small><strong>{formatMoney(price.price)}</strong></> : <span>待维护</span>}</td>;
                    })}
                    {showInventory ? <td><span className={`catalog-stock-pill ${stock.tone}`}>{stock.label}</span></td> : null}
                    <td>
                      <button type="button" onClick={() => onAddToBundle(variant)} aria-label={`将 ${variant.country} 版本加入组合计算器`}><Plus size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <footer className="catalog-family-dialog-actions">
          <span>价格权限沿用当前账号角色配置</span>
          <button className="ghost-button" type="button" onClick={() => onOpenDetails(representative)}>
            <FileText size={15} />
            查看完整资料
          </button>
        </footer>
      </section>
    </div>
  );
}

function CatalogPriceMatrix({
  families,
  countries,
  selectedCountry,
  priceMode,
  showInventory,
  onAddToBundle,
  onOpenComparison,
  onOpenDetails,
  renderSelection,
}: {
  families: CatalogProductFamily[];
  countries: string[];
  selectedCountry: string;
  priceMode: CatalogPriceMode | null;
  showInventory: boolean;
  onAddToBundle: (product: CatalogProduct) => void;
  onOpenComparison: (family: CatalogProductFamily) => void;
  onOpenDetails: (product: CatalogProduct) => void;
  renderSelection?: (sku: string) => React.ReactNode;
}) {
  const visibleCountries = selectedCountry === "全部" ? countries : countries.filter((country) => country === selectedCountry);
  return (
    <section className="catalog-price-matrix-panel" aria-label="SKU 与国家价格矩阵">
      <div className="catalog-price-matrix-scroll">
        <table>
          <caption>SKU 与国家价格矩阵</caption>
          <thead>
            <tr>
              <th>商品</th>
              {visibleCountries.map((country) => (
                <th key={country}>
                  <span className={`flag-icon flag-${flagCodeForCountry(country)}`} />
                  <span><strong>{catalogCountryCode(country)}</strong><small>{country}</small></span>
                </th>
              ))}
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {families.map((family) => {
              const representative = family.variants[0];
              return (
                <tr key={family.key}>
                  <th scope="row">
                    <button type="button" onClick={() => onOpenComparison(family)}>{representative.name}</button>
                    <CopyableSku sku={representative.sku || representative.skuNo} />
                    {renderSelection?.(representative.sku)}
                  </th>
                  {visibleCountries.map((country) => {
                    const variant = family.variants.find((item) => item.country === country);
                    if (!variant) return <td className="empty" key={country}>—</td>;
                    const price = priceMode ? catalogProductPrice(variant, priceMode) : null;
                    const stock = catalogStockSummary(variant);
                    return (
                      <td key={country}>
                        <button type="button" onClick={() => onOpenComparison(family)}>
                          {price?.price ? <strong><small>{price.currency}</small>{formatMoney(price.price)}</strong> : <strong>登录后可见</strong>}
                          {showInventory ? <span className={stock.tone}>{stock.label}</span> : null}
                        </button>
                      </td>
                    );
                  })}
                  <td>
                    <button type="button" onClick={() => onAddToBundle(catalogFamilyVisibleVariants(family, selectedCountry)[0] || representative)} aria-label={`将 ${representative.name} 加入组合计算器`}><Plus size={15} /></button>
                    <button type="button" onClick={() => onOpenDetails(representative)} aria-label={`查看 ${representative.name} 资料`}><FileText size={15} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function QualificationLibrary({
  canQuality,
  products,
  qualificationPayload,
  onSyncQualifications,
  syncing,
  canSync = false,
}: {
  canQuality: boolean;
  products: CatalogProduct[];
  qualificationPayload: QualificationPayload | null;
  onSyncQualifications: () => Promise<void>;
  syncing: boolean;
  canSync?: boolean;
}) {
  const [selectedSku, setSelectedSku] = React.useState(ALL_RECORDS);
  const [keyword, setKeyword] = React.useState("");
  const [category, setCategory] = React.useState("全部");
  const [market, setMarket] = React.useState("全部");
  const [expiryFilter, setExpiryFilter] = React.useState<QualificationExpiryFilter>("all");
  const [visibleLimit, setVisibleLimit] = React.useState(60);
  const selectedProduct = products.find((product) => product.sku === selectedSku);
  const sourceQualifications = selectedProduct ? getRelatedQualifications(selectedProduct, qualificationPayload) : qualificationPayload?.qualifications || [];
  const categories = uniqueSorted(sourceQualifications.map((item) => item.qualificationCategory));
  const markets = uniqueSorted(sourceQualifications.map((item) => item.market));
  const expiryCounts = sourceQualifications.reduce<Record<QualificationExpiryStatus, number>>((counts, item) => {
    counts[getQualificationExpiryInfo(item.expiryDate).status] += 1;
    return counts;
  }, { expired: 0, urgent: 0, warning: 0, valid: 0, missing: 0 });
  const renewalCount = expiryCounts.expired + expiryCounts.urgent + expiryCounts.warning;
  const filteredQualifications = filterQualificationRecords(sourceQualifications, keyword, category, market, expiryFilter);
  const expirySummary: Array<{ filter: QualificationExpiryFilter; label: string; description: string; value: number; tone: string }> = [
    { filter: "renewal", label: "待续证", description: "已过期或 90 天内到期", value: renewalCount, tone: "renewal" },
    { filter: "expired", label: "已过期", description: "需要立即处理", value: expiryCounts.expired, tone: "expired" },
    { filter: "urgent", label: "30 天内到期", description: "进入紧急续证期", value: expiryCounts.urgent, tone: "urgent" },
    { filter: "warning", label: "31–90 天到期", description: "建议提前准备资料", value: expiryCounts.warning, tone: "warning" },
    { filter: "missing", label: "未维护到期日", description: "无法判断续证时间", value: expiryCounts.missing, tone: "missing" },
  ];

  React.useEffect(() => setVisibleLimit(60), [selectedSku, keyword, category, market, expiryFilter]);

  React.useEffect(() => {
    if (selectedSku !== ALL_RECORDS && !products.some((product) => product.sku === selectedSku)) {
      setSelectedSku(ALL_RECORDS);
    }
  }, [products, selectedSku]);

  return (
    <main className="library-page">
      <section className="qualification-panel">
        <div className="qualification-head">
          <div>
            <p className="eyebrow">Qualification Library</p>
            <h3>资质库</h3>
            <span>
              选择产品后查看对应 SKU 的资质、有效期和附件。已同步 {formatNumber(qualificationPayload?.counts.qualifications || 0)} 条资质。
            </span>
          </div>
          <div className="oq-actions">
          {canQuality && <OzonQuality records={filteredQualifications} />}
          {canSync ? <button className="sync-button" type="button" onClick={onSyncQualifications} disabled={syncing}>
            <RefreshCw size={16} className={syncing ? "spinning" : ""} />
            同步资质库
          </button> : null}
          </div>
        </div>
        <section className="qualification-expiry-overview" aria-label="资质到期预警">
          <div className="qualification-expiry-overview-head">
            <div>
              <p className="eyebrow">Renewal Alert</p>
              <h4>续证预警</h4>
            </div>
            <span>按证件到期日提前 90 天预警，紧急资质已自动排在前面</span>
          </div>
          <div className="qualification-expiry-stats">
            {expirySummary.map((item) => (
              <button
                className={`qualification-expiry-stat ${item.tone} ${expiryFilter === item.filter ? "active" : ""}`}
                type="button"
                key={item.filter}
                aria-pressed={expiryFilter === item.filter}
                onClick={() => setExpiryFilter(item.filter)}
              >
                <span>{item.label}</span>
                <strong>{formatNumber(item.value)}</strong>
                <small>{item.description}</small>
              </button>
            ))}
          </div>
        </section>
        <div className="qualification-layout">
          <div className="qualification-filter-stack">
            <label className="qualification-picker">
              <span>产品</span>
              <select value={selectedSku} onChange={(event) => setSelectedSku(event.target.value)}>
                <option value={ALL_RECORDS}>全部产品</option>
                {products.map((product) => (
                  <option key={product.id} value={product.sku}>
                    {product.sku} · {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="qualification-picker">
              <span>搜索</span>
              <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索 SKU、产品、资质名称、附件" />
            </label>
            <label className="qualification-picker">
              <span>资质类型</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="全部">全部类型</option>
                {categories.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="qualification-picker">
              <span>市场</span>
              <select value={market} onChange={(event) => setMarket(event.target.value)}>
                <option value="全部">全部市场</option>
                {markets.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="qualification-picker">
              <span>续证状态</span>
              <select value={expiryFilter} onChange={(event) => setExpiryFilter(event.target.value as QualificationExpiryFilter)}>
                <option value="all">全部状态</option>
                <option value="renewal">仅看待续证</option>
                <option value="expired">已过期</option>
                <option value="urgent">30 天内到期</option>
                <option value="warning">31–90 天到期</option>
                <option value="valid">90 天以上</option>
                <option value="missing">未维护到期日</option>
              </select>
            </label>
            {expiryFilter !== "all" ? (
              <button className="ghost-button qualification-filter-clear" type="button" onClick={() => setExpiryFilter("all")}>查看全部资质</button>
            ) : null}
            <span className="filter-result">当前显示 <strong>{formatNumber(filteredQualifications.length)}</strong> 条</span>
          </div>
          <QualificationCards
            qualifications={filteredQualifications.slice(0, visibleLimit)}
            emptyTitle="当前条件下没有需要处理的资质"
            emptyDescription="可切换续证状态、产品或市场继续查看。"
          />
          {filteredQualifications.length > visibleLimit ? <button className="ghost-button" type="button" onClick={() => setVisibleLimit((value) => value + 60)}>继续显示（剩余 {formatNumber(filteredQualifications.length - visibleLimit)} 条）</button> : null}
        </div>
      </section>
    </main>
  );
}

function AssetLibrary({
  products,
  productBase,
  assetPayload,
  onSyncAssets,
  syncing,
  canSync = false,
}: {
  products: CatalogProduct[];
  productBase: ProductBase[];
  assetPayload: AssetPayload | null;
  onSyncAssets: () => Promise<void>;
  syncing: boolean;
  canSync?: boolean;
}) {
  const [selectedSku, setSelectedSku] = React.useState(ALL_RECORDS);
  const [keyword, setKeyword] = React.useState("");
  const [assetType, setAssetType] = React.useState("全部");
  const [category, setCategory] = React.useState("全部");
  const [visibleLimit, setVisibleLimit] = React.useState(60);
  const selectedProduct = products.find((product) => product.sku === selectedSku);
  const selectedBase = selectedProduct ? findProductBase(selectedProduct, productBase) : undefined;
  const sourceAssets = selectedProduct ? getRelatedAssets(selectedProduct, selectedBase, assetPayload) : assetPayload?.assets || [];
  const assetTypes = uniqueSorted(sourceAssets.map((item) => item.assetType));
  const categories = uniqueSorted(sourceAssets.map((item) => item.category));
  const filteredAssets = filterAssetRecords(sourceAssets, keyword, assetType, category);

  React.useEffect(() => setVisibleLimit(60), [selectedSku, keyword, assetType, category]);

  React.useEffect(() => {
    if (selectedSku !== ALL_RECORDS && !products.some((product) => product.sku === selectedSku)) {
      setSelectedSku(ALL_RECORDS);
    }
  }, [products, selectedSku]);

  return (
    <main className="library-page">
      <section className="qualification-panel">
        <div className="qualification-head">
          <div>
            <p className="eyebrow">Asset Library</p>
            <h3>素材库</h3>
            <span>
              选择产品后查看对应的图片、源文件和素材附件。已同步 {formatNumber(assetPayload?.counts.assets || 0)} 条素材。
            </span>
          </div>
          {canSync ? <button className="sync-button" type="button" onClick={onSyncAssets} disabled={syncing}>
            <RefreshCw size={16} className={syncing ? "spinning" : ""} />
            同步素材库
          </button> : null}
        </div>
        <div className="qualification-layout">
          <div className="qualification-filter-stack">
            <label className="qualification-picker">
              <span>产品</span>
              <select value={selectedSku} onChange={(event) => setSelectedSku(event.target.value)}>
                <option value={ALL_RECORDS}>全部产品</option>
                {products.map((product) => (
                  <option key={product.id} value={product.sku}>
                    {product.sku} · {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="qualification-picker">
              <span>搜索</span>
              <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索 SKU、产品、素材名称、附件" />
            </label>
            <label className="qualification-picker">
              <span>素材类型</span>
              <select value={assetType} onChange={(event) => setAssetType(event.target.value)}>
                <option value="全部">全部类型</option>
                {assetTypes.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="qualification-picker">
              <span>分类</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="全部">全部分类</option>
                {categories.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <span className="filter-result">当前显示 <strong>{formatNumber(filteredAssets.length)}</strong> 条</span>
          </div>
          <AssetCards assets={filteredAssets.slice(0, visibleLimit)} />
          {filteredAssets.length > visibleLimit ? <button className="ghost-button" type="button" onClick={() => setVisibleLimit((value) => value + 60)}>继续显示（剩余 {formatNumber(filteredAssets.length - visibleLimit)} 条）</button> : null}
        </div>
      </section>
    </main>
  );
}

function ProductDetailNotFound({ sku, onClose }: { sku: string; onClose: () => void }) {
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const dialogRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => { closeRef.current?.focus(); }, []);
  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || []);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  return <div className="modal-layer product-detail-layer" role="presentation">
    <button className="modal-backdrop" type="button" onClick={onClose} aria-label="关闭商品详情" />
    <aside ref={dialogRef} className="product-detail-modal product-detail-not-found" role="dialog" aria-modal="true" aria-labelledby="product-not-found-title" onKeyDown={handleDialogKeyDown}>
      <div className="modal-head"><div><h2 id="product-not-found-title">无法打开商品详情</h2><span>{sku || "未提供 SKU"}</span></div><button ref={closeRef} className="icon-button" type="button" onClick={onClose} aria-label="关闭商品详情"><X size={18} /></button></div>
      <div className="product-detail-route-error"><AlertTriangle size={28} /><strong>商品不存在或当前账号无权查看</strong><p>链接仍保留在地址栏中，便于核对 SKU。关闭后可以继续使用当前商品列表和筛选条件。</p><button className="ghost-button" type="button" onClick={onClose}>返回商品列表</button></div>
    </aside>
  </div>;
}

function ProductLibrary({
  products,
  syncAction,
  internal,
  currentUser,
  loading,
  detailsLoading,
  payload,
  qualificationPayload,
  assetPayload,
  productBase,
  externalKeyword,
  onNeedDetails,
  resourceState,
}: {
  products: CatalogProduct[];
  internal: boolean;
  currentUser: AuthUser;
  loading: boolean;
  detailsLoading: boolean;
  payload: ProductPayload | null;
  qualificationPayload: QualificationPayload | null;
  assetPayload: AssetPayload | null;
  productBase: ProductBase[];
  externalKeyword: string;
  onNeedDetails: () => Promise<void>;
  syncAction: React.ReactNode;
  resourceState: CoreResourceState;
}) {
  const defaultChannel = internal ? "全部" : "分销";
  const [channel, setChannel] = React.useState<"全部" | "直营" | "分销">(defaultChannel);
  const [country, setCountry] = React.useState("全部");
  const [brand, setBrand] = React.useState("全部");
  const [keywordInput, setKeywordInput] = React.useState("");
  const [keyword, setKeyword] = React.useState("");
  const [detailProduct, setDetailProduct] = React.useState<CatalogProduct | null>(null);
  const [catalogShareOpen, setCatalogShareOpen] = React.useState(false);
  const [detailTab, setDetailTab] = React.useState<ProductDetailTab>("base");
  const [detailLookupError, setDetailLookupError] = React.useState("");
  const detailOpenedFromListRef = React.useRef(false);
  const onNeedDetailsRef = React.useRef(onNeedDetails);
  const [comparisonFamily, setComparisonFamily] = React.useState<CatalogProductFamily | null>(null);
  const [showBackTop, setShowBackTop] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"cards" | "matrix">("cards");
  const [priceMode, setPriceMode] = React.useState<CatalogPriceMode | null>("distribution");
  const [bundleItems, setBundleItems] = React.useState<BundleSkuItem[]>([]);
  const [bundleOpen, setBundleOpen] = React.useState(false);
  const [partnerCtaVisible, setPartnerCtaVisible] = React.useState(true);
  const [partnerApplicationSku, setPartnerApplicationSku] = React.useState("");
  const [visibleProductCount, setVisibleProductCount] = React.useState(24);
  const [priceSyncOpen, setPriceSyncOpen] = React.useState(false);
  const [attributeSkus, setAttributeSkus] = React.useState<string[] | null>(null);
  const [checkedAttributeSkus, setCheckedAttributeSkus] = React.useState<string[]>([]);
  const canSyncAttributes = internal && hasUserPermission(currentUser, "product_sync");
  const renderAttributeSelection = (value: string) => {
    if (!canSyncAttributes || !value) return null;
    const sku = value.trim().toUpperCase();
    const checked = checkedAttributeSkus.includes(sku);
    return <label className="catalog-wms-selection"><input type="checkbox" aria-label={`选中 ${sku} 同步 WMS`}
      checked={checked} disabled={!checked && checkedAttributeSkus.length >= 100}
      onChange={(event) => setCheckedAttributeSkus((items) => event.target.checked ? [...items, sku] : items.filter((item) => item !== sku))} />
      同步选中
    </label>;
  };
  const visibleChannels = internal ? (["全部", "直营", "分销"] as const) : (["分销"] as const);
  const showDistributionPrice = hasUserPermission(currentUser, "distribution_price");
  const showDirectPrice = hasUserPermission(currentUser, "direct_price");
  const showSalesPrice = hasUserPermission(currentUser, "sales_price");
  const showPrices = showDistributionPrice || showDirectPrice || showSalesPrice;
  const showInventory = canViewInventory(currentUser);
  const availablePriceModes = React.useMemo(() => catalogAvailablePriceModes({
    channel,
    showDistributionPrice,
    showDirectPrice,
    showSalesPrice,
  }), [channel, showDirectPrice, showDistributionPrice, showSalesPrice]);
  const countries = React.useMemo(() => uniqueSorted(products.map((product) => product.country))
    .sort((left, right) => catalogCountryRank(left) - catalogCountryRank(right) || left.localeCompare(right, "zh-CN")), [products]);
  const brands = React.useMemo(() => {
    const labels = new Map<string, string>();
    for (const product of products) {
      const label = String(product.brand || "").trim();
      if (!label || /^[-—]+$/.test(label)) continue;
      const key = label.toLocaleLowerCase();
      if (!labels.has(key)) labels.set(key, label);
    }
    return Array.from(labels.values()).sort((left, right) => left.localeCompare(right, "zh-CN"));
  }, [products]);
  const productFamilies = React.useMemo(() => groupCatalogProductFamilies(products), [products]);
  const eligibleFamilies = React.useMemo(() => productFamilies.flatMap((family) => {
    const eligibleVariants = family.variants.filter((product) => {
      const channelMatched = channel === "全部" || channel === "直营" || product.channel === channel;
      const brandMatched = brand === "全部" || String(product.brand || "").trim().toLocaleLowerCase() === brand.toLocaleLowerCase();
      return channelMatched && brandMatched;
    });
    if (!eligibleVariants.length || !eligibleVariants.some((product) => includesFuzzy(product, keyword))) return [];
    return [{ ...family, variants: eligibleVariants }];
  }), [brand, channel, keyword, productFamilies]);
  const filteredFamilies = React.useMemo(() => (
    country === "全部" ? eligibleFamilies : eligibleFamilies.filter((family) => family.variants.some((product) => product.country === country))
  ), [country, eligibleFamilies]);
  const countryCounts = React.useMemo(() => new Map(countries.map((item) => [
    item,
    eligibleFamilies.filter((family) => family.variants.some((variant) => variant.country === item)).length,
  ])), [countries, eligibleFamilies]);
  const exactMatches = React.useMemo(() => {
    const term = keyword.trim().toLowerCase();
    if (!term) return [];
    return filteredFamilies.flatMap(family => family.variants.filter(item =>
      (country === "全部" || item.country === country) &&
      [item.sku, item.skuNo, item.countrySku, item.barcode].some(value => String(value || "").trim().toLowerCase() === term)
    ));
  }, [keyword, country, filteredFamilies]);
  const visibleFamilies = filteredFamilies.slice(0, visibleProductCount);
  const visibleVariantCount = filteredFamilies.reduce((sum, family) => (
    sum + (country === "全部" ? family.variants.length : family.variants.filter((variant) => variant.country === country).length)
  ), 0);
  const activeFilterCount = Number(country !== "全部") + Number(brand !== "全部") + Number(channel !== defaultChannel) + Number(keyword.trim().length > 0);
  React.useEffect(() => {
    if (!internal) setChannel("分销");
  }, [internal]);

  React.useEffect(() => {
    if (!availablePriceModes.length) {
      if (priceMode !== null) setPriceMode(null);
      return;
    }
    if (!priceMode || !availablePriceModes.some((mode) => mode.key === priceMode)) setPriceMode(availablePriceModes[0].key);
  }, [availablePriceModes, priceMode]);

  React.useEffect(() => {
    if (!externalKeyword) return;
    setKeywordInput(externalKeyword);
    setKeyword(externalKeyword);
  }, [externalKeyword]);

  React.useEffect(() => {
    setVisibleProductCount(24);
  }, [brand, channel, country, keyword]);

  React.useEffect(() => {
    onNeedDetailsRef.current = onNeedDetails;
  }, [onNeedDetails]);

  React.useEffect(() => {
    const syncFromHash = () => {
      const requested = productDetailRoute();
      if (requested.route !== "#products" || !requested.sku) {
        setDetailProduct(null);
        setDetailLookupError("");
        return;
      }
      setDetailTab(requested.tab);
      const normalizedSku = requested.sku.toLocaleLowerCase();
      const match = products.find((product) =>
        (!requested.variant || variantKey(product) === requested.variant) &&
        [product.sku, product.countrySku, product.id].some(value => String(value || "").trim().toLowerCase() === normalizedSku)
      );
      if (match) {
        setDetailProduct(match);
        setDetailLookupError("");
        void onNeedDetailsRef.current();
      } else if (payload && resourceState.phase !== "loading") {
        setDetailProduct(null);
        setDetailLookupError(requested.sku);
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [products, payload, resourceState.phase]);

  function openProductDetails(product: CatalogProduct) {
    setComparisonFamily(null);
    setDetailProduct(product);
    setDetailLookupError("");
    setDetailTab("base");
    detailOpenedFromListRef.current = true;
    window.location.hash = productDetailHash(product, "base");
  }

  function changeProductDetailTab(tab: ProductDetailTab) {
    if (!detailProduct) return;
    setDetailTab(tab);
    window.history.replaceState({}, "", productDetailHash(detailProduct, tab));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function closeProductDetails() {
    setDetailProduct(null);
    setDetailLookupError("");
    if (detailOpenedFromListRef.current && window.history.length > 1) {
      detailOpenedFromListRef.current = false;
      window.history.back();
      return;
    }
    window.history.replaceState({}, "", "#products");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function addToBundle(product: CatalogProduct) {
    setBundleItems((items) => {
      const index = items.findIndex((item) => item.product.id === product.id);
      if (index >= 0) {
        return items.map((item, itemIndex) => (itemIndex === index ? { ...item, quantity: Math.min(999, item.quantity + 1) } : item));
      }
      return [...items, { product, quantity: 1 }];
    });
    setBundleOpen(true);
  }

  function updateBundleQuantity(productId: string, quantity: number) {
    setBundleItems((items) => items.map((item) => (item.product.id === productId ? { ...item, quantity: Math.max(1, Math.min(999, quantity || 1)) } : item)));
  }

  function removeBundleItem(productId: string) {
    setBundleItems((items) => items.filter((item) => item.product.id !== productId));
  }

  React.useEffect(() => {
    function handleScroll() {
      setShowBackTop(window.scrollY > 520);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <main className="library-page">
      {payload?.dataContext ? (
        <DataContextBar context={payload.dataContext} refreshing={resourceState.phase === "refreshing"} error={resourceState.error} />
      ) : null}
      <section className="catalog-page-heading">
        <div>
          <h1>产品库</h1>
          <span className={`catalog-sync-state ${payload?.source === "jiandaoyun" ? "ready" : "waiting"}`}>
            {payload?.source === "jiandaoyun" ? "已同步" : "样例数据"}
            <i>·</i>
            {payload?.syncedAt ? new Date(payload.syncedAt).toLocaleString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "等待同步"}
          </span>
        </div>
        <div className="catalog-heading-actions">
          {syncAction}
          {currentUser.role === "admin" && <button className="ghost-button compact-button" type="button" onClick={() => setCatalogShareOpen(true)}>临时分享</button>}
          {catalogShareOpen && currentUser.role === "admin" && <CatalogShareDialog products={products} onClose={() => setCatalogShareOpen(false)} />}
          {internal && hasUserPermission(currentUser, "product_sync") ? (
            <button className="ghost-button compact-button catalog-price-sync-button" type="button" onClick={() => setPriceSyncOpen(true)}>
              <Coins size={16} />
              同步价格到 WMS
            </button>
          ) : null}
          {canSyncAttributes ? <button className="ghost-button compact-button catalog-attribute-sync-button" type="button"
            disabled={!checkedAttributeSkus.length} onClick={() => setAttributeSkus(checkedAttributeSkus)}>
            同步商品资料到 WMS{checkedAttributeSkus.length ? `（${checkedAttributeSkus.length}）` : ""}
          </button> : null}
          <div className="catalog-heading-count">
            <strong>{payload ? formatNumber(filteredFamilies.length) : "—"}</strong>
            <span>个基础 SKU</span>
          </div>
        </div>
      </section>

      <section className="catalog-control-shelf" aria-label="产品筛选和显示方式">
        <form className="catalog-control-primary" onSubmit={(event) => { event.preventDefault(); setKeyword(keywordInput); }}>
          <label className="catalog-reference-search">
            <Search size={17} />
            <input
              value={keywordInput}
              onChange={(event) => {
                setKeywordInput(event.target.value);
                setKeyword(event.target.value);
              }}
              aria-label="搜索商品" placeholder="名称、SKU 或条码"
            />
          </label>
          <label className="catalog-reference-select">
            <span>品牌</span>
            <select value={brand} onChange={(event) => setBrand(event.target.value)}>
              <option value="全部">全部品牌</option>
              {brands.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>
          {internal ? (
            <label className="catalog-reference-select channel-select">
              <span>渠道</span>
              <select value={channel} onChange={(event) => setChannel(event.target.value as "全部" | "直营" | "分销")}>
                {visibleChannels.map((item) => <option value={item} key={item}>{item === "全部" ? "全部渠道" : item}</option>)}
              </select>
            </label>
          ) : null}
          <div className="catalog-segment-group" role="group" aria-label="价格口径">
            {availablePriceModes.length ? availablePriceModes.map((mode) => (
              <button key={mode.key} className={priceMode === mode.key ? "active" : ""} type="button" aria-pressed={priceMode === mode.key} onClick={() => setPriceMode(mode.key)}>
                {mode.shortLabel}
              </button>
            )) : <span><Lock size={13} />价格需登录</span>}
          </div>
          <div className="catalog-segment-group view-mode-group" role="group" aria-label="视图">
            <button className={viewMode === "cards" ? "active" : ""} type="button" aria-pressed={viewMode === "cards"} onClick={() => setViewMode("cards")} title="卡片视图">
              <Grid2X2 size={14} /><span>卡片</span>
            </button>
            <button className={viewMode === "matrix" ? "active" : ""} type="button" aria-pressed={viewMode === "matrix"} onClick={() => setViewMode("matrix")} title="价格矩阵">
              <List size={14} /><span>价格矩阵</span>
            </button>
          </div>
        </form>

        <div className="catalog-control-secondary">
          <div className="catalog-country-filters" role="group" aria-label="按国家筛选">
            <button type="button" className={country === "全部" ? "active" : ""} aria-pressed={country === "全部"} onClick={() => setCountry("全部")}>
              <span className="flag-icon flag-global" />
              <span>全部国家</span>
              <small>{eligibleFamilies.length}</small>
            </button>
            {countries.map((item) => (
              <button key={item} type="button" className={country === item ? "active" : ""} aria-pressed={country === item} onClick={() => setCountry(item)}>
                <span className={`flag-icon flag-${flagCodeForCountry(item)}`} />
                <strong>{catalogCountryCode(item)}</strong>
                <span>{item}</span>
                <small>{countryCounts.get(item) || 0}</small>
              </button>
            ))}
          </div>
          <div className="catalog-result-count">
            <strong>{formatNumber(filteredFamilies.length)}</strong>
            <span>个 SKU</span>
            <small>{formatNumber(visibleVariantCount)} 个国家版本</small>
          </div>
          {activeFilterCount ? (
            <button className="catalog-clear-filters" type="button" onClick={() => { setCountry("全部"); setBrand("全部"); setChannel(defaultChannel); setKeyword(""); setKeywordInput(""); }}>
              清除筛选
            </button>
          ) : null}
        </div>
      </section>

      {exactMatches.length > 0 && <div className="catalog-matches" aria-label="精确匹配的商品版本">
        <strong>精确匹配 {exactMatches.length}</strong>
        {exactMatches.map(item => <button type="button" key={variantKey(item)} onClick={() => openProductDetails(item)}>
          {[item.country, item.channel, item.countrySku || item.sku].filter(Boolean).join(" · ")} · 查看资料
        </button>)}
      </div>}
      {!loading && payload && !filteredFamilies.length && activeFilterCount > 0 &&
        <p role="status" className="catalog-no-results">未找到匹配商品，请检查 SKU、品牌或国家，或点击「清除筛选」。</p>}
      {!showPrices && partnerCtaVisible ? (
        <section className="partner-access-banner">
          <div>
            <strong>需要查看分销价、库存和素材？</strong>
            <span>当前为外部浏览模式。请联系同舟运营开通分销账号，登录后可查看价格、库存、资质和素材文件。</span>
          </div>
          <div>
            <button className="sync-button compact-button" type="button" onClick={() => setPartnerApplicationSku("catalog")}>
              <ShoppingBag size={14} />
              申请分销账号
            </button>
            <button className="sync-button compact-button" type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
              <Lock size={14} />
              去登录
            </button>
            <button className="ghost-button compact-button" type="button" onClick={() => setPartnerCtaVisible(false)}>
              暂不显示
            </button>
          </div>
        </section>
      ) : null}

      {loading && payload ? <div className="notice">正在更新产品库，当前继续显示上一次成功数据。</div> : null}

      {loading && !payload ? <ResourceBoundary loading hasData={false}><span /></ResourceBoundary> : null}

      {!loading || payload ? (viewMode === "cards" ? (
        <section className="catalog-grid catalog-family-grid">
          {visibleFamilies.map((family, index) => (
            <ProductFamilyCard
              key={family.key}
              family={family}
              selectedCountry={country}
              priceMode={priceMode}
              showInventory={showInventory}
              bundleItems={bundleItems}
              onAddToBundle={addToBundle}
              onOpenComparison={setComparisonFamily}
              onOpenDetails={openProductDetails}
              onApplyForAccess={setPartnerApplicationSku}
              selection={renderAttributeSelection(family.variants[0].sku)}
              index={index}
            />
          ))}
        </section>
      ) : (
        <CatalogPriceMatrix
          families={visibleFamilies}
          countries={countries}
          selectedCountry={country}
          priceMode={priceMode}
          showInventory={showInventory}
          onAddToBundle={addToBundle}
          onOpenComparison={setComparisonFamily}
          onOpenDetails={openProductDetails}
          renderSelection={renderAttributeSelection}
        />
      )) : null}
      <section className="catalog-load-more" aria-live="polite">
        <span>已显示 <strong>{formatNumber(visibleFamilies.length)}</strong> / {formatNumber(filteredFamilies.length)} 个基础 SKU，共 {formatNumber(visibleVariantCount)} 个国家版本</span>
        {visibleFamilies.length < filteredFamilies.length ? (
          <button className="ghost-button" type="button" onClick={() => setVisibleProductCount((count) => Math.min(filteredFamilies.length, count + 24))}>
            再加载 24 个
          </button>
        ) : null}
      </section>
      {comparisonFamily ? (
        <CatalogFamilyPriceDialog
          family={comparisonFamily}
          showDistributionPrice={showDistributionPrice}
          showDirectPrice={showDirectPrice}
          showSalesPrice={showSalesPrice}
          showInventory={showInventory}
          onAddToBundle={(product) => {
            setComparisonFamily(null);
            addToBundle(product);
          }}
          onOpenDetails={openProductDetails}
          onClose={() => setComparisonFamily(null)}
        />
      ) : null}
      {detailProduct ? (
        <ProductDetailModal
          key={variantKey(detailProduct)}
          product={detailProduct}
          variants={productFamilies.find(family => family.key === catalogProductFamilyKey(detailProduct))?.variants || []}
          onVariant={item => {
            window.history.replaceState({}, "", productDetailHash(item, detailTab));
            window.dispatchEvent(new HashChangeEvent("hashchange"));
          }}
          productBase={productBase}
          qualifications={getRelatedQualifications(detailProduct, qualificationPayload)}
          assets={getRelatedAssets(detailProduct, findProductBase(detailProduct, productBase), assetPayload)}
          detailsLoading={detailsLoading}
          currentUser={currentUser}
          onAddToBundle={addToBundle}
          onSyncAttributes={canSyncAttributes ? (sku) => setAttributeSkus([sku]) : undefined}
          activeTab={detailTab}
          onTabChange={changeProductDetailTab}
          onClose={closeProductDetails}
        />
      ) : null}
      {detailLookupError && !detailProduct ? <ProductDetailNotFound sku={detailLookupError} onClose={closeProductDetails} /> : null}
      {partnerApplicationSku ? (
        <DistributorApplicationModal
          sourceSku={partnerApplicationSku === "catalog" ? "" : partnerApplicationSku}
          onClose={() => setPartnerApplicationSku("")}
        />
      ) : null}
      <BundleSkuCalculator
        items={bundleItems}
        open={bundleOpen}
        channel={channel}
        internal={internal}
        showDistributionPrice={showDistributionPrice}
        showDirectPrice={showDirectPrice}
        showSalesPrice={showSalesPrice}
        onOpen={() => setBundleOpen(true)}
        onClose={() => setBundleOpen(false)}
        onQuantityChange={updateBundleQuantity}
        onRemove={removeBundleItem}
        onClear={() => setBundleItems([])}
      />
      <WmsProductPriceSyncDialog open={priceSyncOpen} onClose={() => setPriceSyncOpen(false)} />
      <WmsProductAttributeSyncDialog skus={canSyncAttributes ? attributeSkus : null} onClose={() => setAttributeSkus(null)} />
      <button
        className={`back-to-top-button ${showBackTop ? "visible" : ""}`}
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="回到顶部"
        title="回到顶部"
      >
        <ArrowUp size={18} />
        <span>顶部</span>
      </button>
    </main>
  );
}

function DistributorApplicationModal({ sourceSku, onClose }: { sourceSku?: string; onClose: () => void }) {
  const [form, setForm] = React.useState({
    companyName: "",
    contactName: "",
    phone: "",
    wechat: "",
    email: "",
    market: "",
    note: sourceSku ? `关注 SKU：${sourceSku}` : "",
  });
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await submitDistributorApplication({ ...form, sourceSku });
      setSubmitted(true);
      setMessage(`申请已提交，编号：${result.application.id}。运营同事会根据联系方式回访。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "申请提交失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="confirm-layer" role="dialog" aria-modal="true" aria-label="申请分销账号">
      <button className="confirm-backdrop" type="button" aria-label="关闭申请表单" onClick={onClose} />
      <form className="distributor-application-modal" onSubmit={submit}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Partner Access</p>
            <h2>申请分销账号</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        <p>提交后会进入同舟运营待处理列表。账号开通后可查看分销价、库存、资质和素材文件。</p>
        <div className="distributor-application-grid">
          <label>
            <span>公司 / 店铺名称</span>
            <input value={form.companyName} onChange={(event) => setForm((current) => ({ ...current, companyName: event.target.value }))} disabled={submitted} />
          </label>
          <label>
            <span>联系人</span>
            <input value={form.contactName} onChange={(event) => setForm((current) => ({ ...current, contactName: event.target.value }))} disabled={submitted} />
          </label>
          <label>
            <span>手机号</span>
            <input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} disabled={submitted} />
          </label>
          <label>
            <span>微信</span>
            <input value={form.wechat} onChange={(event) => setForm((current) => ({ ...current, wechat: event.target.value }))} disabled={submitted} />
          </label>
          <label>
            <span>邮箱</span>
            <input value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} disabled={submitted} />
          </label>
          <label>
            <span>主要市场</span>
            <input value={form.market} onChange={(event) => setForm((current) => ({ ...current, market: event.target.value }))} placeholder="例如：俄罗斯 / 印尼 / TikTok Shop" disabled={submitted} />
          </label>
          <label className="distributor-application-span">
            <span>需求说明</span>
            <textarea value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} disabled={submitted} />
          </label>
        </div>
        {message ? <div className={`notice compact-notice ${submitted ? "good" : "warning"}`}>{message}</div> : null}
        <div className="confirm-actions">
          <button className="ghost-button" type="button" onClick={onClose}>{submitted ? "关闭" : "取消"}</button>
          {!submitted ? <button className="sync-button" type="submit" disabled={busy}>{busy ? "提交中" : "提交申请"}</button> : null}
        </div>
      </form>
    </div>
  );
}

function BundleSkuCalculator({
  items,
  open,
  channel,
  internal,
  showDistributionPrice,
  showDirectPrice,
  showSalesPrice,
  onOpen,
  onClose,
  onQuantityChange,
  onRemove,
  onClear,
}: {
  items: BundleSkuItem[];
  open: boolean;
  channel: "全部" | "直营" | "分销";
  internal: boolean;
  showDistributionPrice: boolean;
  showDirectPrice: boolean;
  showSalesPrice: boolean;
  onOpen: () => void;
  onClose: () => void;
  onQuantityChange: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
}) {
  const [copied, setCopied] = React.useState("");
  const code = bundleSkuCode(items);
  const totals = bundleTotals(items, channel, internal);
  const showCostTotal = items.length > 0 && items.every((item) => canShowCostPrice(item.product, channel, showDistributionPrice, showDirectPrice));
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const quoteText = [
    `组合SKU：${code || "未选择产品"}`,
    `组合成本：${showCostTotal ? `${totals.costCurrency} ${formatMoney(totals.cost)}` : "无查看权限"}`,
    `组合售价：${showSalesPrice ? `${totals.salesCurrency} ${formatMoney(totals.sales)}` : "无查看权限"}`,
    ...items.map((item) => `${bundleSkuProductCode(item.product)} * ${item.quantity} - ${item.product.name}`),
  ].join("\n");

  async function copyValue(value: string, type: string) {
    if (!value) return;
    await copyText(value);
    setCopied(type);
    window.setTimeout(() => setCopied(""), 1200);
  }

  function downloadQuote() {
    if (!items.length) return;
    const fileName = `tongzhou-quote-${new Date().toISOString().slice(0, 10)}.csv`;
    downloadTextFile(fileName, bundleQuoteCsv(items, channel, internal, { showDistributionPrice, showDirectPrice, showSalesPrice }), "text/csv;charset=utf-8");
    setCopied("download");
    window.setTimeout(() => setCopied(""), 1200);
  }

  return (
    <>
      {items.length || open ? (
        <button className={`bundle-fab ${items.length ? "has-items" : ""}`} type="button" onClick={onOpen} aria-label="打开组合 SKU 计算器">
          <Calculator size={20} />
          <span>组合SKU</span>
          {items.length ? <strong>{items.length}</strong> : null}
        </button>
      ) : null}
      {open ? (
        <div className="modal-backdrop bundle-modal-backdrop" role="presentation" onMouseDown={onClose}>
          <section className="bundle-calculator-modal" role="dialog" aria-modal="true" aria-label="组合 SKU 计算器" onMouseDown={(event) => event.stopPropagation()}>
            <header className="bundle-modal-header">
              <div>
                <p className="eyebrow">Bundle SKU Calculator</p>
                <h2>组合 SKU 计算器</h2>
              </div>
              <button className="icon-button" type="button" onClick={onClose} aria-label="关闭组合 SKU 计算器">
                <X size={18} />
              </button>
            </header>

            {items.length ? (
              <>
                <div className="bundle-code-box">
                  <small>组合编码</small>
                  <strong>{code}</strong>
                  <button className="ghost-button compact-button" type="button" onClick={() => copyValue(code, "sku")}>
                    <Copy size={15} />
                    {copied === "sku" ? "已复制" : "复制SKU"}
                  </button>
                </div>

                <div className="bundle-items">
                  {items.map((item) => {
                    const cost = priceFor(item.product, channel, internal);
                    const salesPrice = salesPriceFor(item.product);
                    const showCost = canShowCostPrice(item.product, channel, showDistributionPrice, showDirectPrice);
                    return (
                      <article className="bundle-item" key={item.product.id}>
                        <div>
                          <strong>{item.product.name}</strong>
                          <span>{bundleSkuProductCode(item.product)}</span>
                        </div>
                        <div className="bundle-qty-control">
                          <button type="button" onClick={() => onQuantityChange(item.product.id, item.quantity - 1)} aria-label="减少数量">
                            <Minus size={14} />
                          </button>
                          <input
                            value={item.quantity}
                            inputMode="numeric"
                            onChange={(event) => onQuantityChange(item.product.id, Number(event.target.value))}
                            aria-label={`${item.product.name} 数量`}
                          />
                          <button type="button" onClick={() => onQuantityChange(item.product.id, item.quantity + 1)} aria-label="增加数量">
                            <Plus size={14} />
                          </button>
                        </div>
                        <div className="bundle-line-price">
                          <span>{showCost ? `${cost.currency} ${formatMoney(cost.price * item.quantity)}` : "成本不可见"}</span>
                          <small>{showSalesPrice ? `${salesPrice.currency} ${formatMoney(salesPrice.price * item.quantity)}` : "售价不可见"}</small>
                        </div>
                        <button className="icon-button danger-button" type="button" onClick={() => onRemove(item.product.id)} aria-label="移除单品">
                          <Trash2 size={15} />
                        </button>
                      </article>
                    );
                  })}
                </div>

                <div className="bundle-summary">
                  <div>
                    <small>单品数量</small>
                    <strong>{formatNumber(totalQty)}</strong>
                  </div>
                  <div>
                    <small>组合成本</small>
                    <strong>{showCostTotal ? `${totals.costCurrency} ${formatMoney(totals.cost)}` : "无查看权限"}</strong>
                  </div>
                  <div>
                    <small>组合售价</small>
                    <strong>{showSalesPrice ? `${totals.salesCurrency} ${formatMoney(totals.sales)}` : "无查看权限"}</strong>
                  </div>
                </div>

                <footer className="bundle-modal-actions">
                  <button className="ghost-button" type="button" onClick={onClear}>清空</button>
                  <button className="ghost-button" type="button" onClick={downloadQuote}>
                    <Download size={16} />
                    {copied === "download" ? "已下载" : "下载报价单"}
                  </button>
                  <button className="sync-button" type="button" onClick={() => copyValue(quoteText, "quote")}>
                    <Copy size={16} />
                    {copied === "quote" ? "已复制报价" : "复制报价"}
                  </button>
                </footer>
              </>
            ) : (
              <div className="bundle-empty">
                <Calculator size={34} />
                <strong>先从产品卡片点击 + 加入单品</strong>
                <span>适合 2-3 个产品组合上架，系统会自动生成编码并汇总成本和售价。</span>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}

function QuickNavPage({
  quickNavPayload,
  currentUser,
  onRefresh,
}: {
  quickNavPayload: QuickNavPayload | null;
  currentUser: AuthUser;
  onRefresh: () => Promise<void>;
}) {
  const confirm = useConfirm();
  const [localPayload, setLocalPayload] = React.useState<QuickNavPayload | null>(null);
  const visiblePayload = localPayload || quickNavPayload;
  const categories = visiblePayload?.categories ?? [];
  const admin = canManage(currentUser);
  const [categoryForm, setCategoryForm] = React.useState({ name: "", description: "", sortOrder: 0 });
  const [linkForm, setLinkForm] = React.useState({ categoryId: "", title: "", url: "", description: "", sortOrder: 0 });
  const [saving, setSaving] = React.useState(false);
  const [actionId, setActionId] = React.useState("");
  const [message, setMessage] = React.useState("");

  React.useEffect(() => {
    setLocalPayload(null);
  }, [quickNavPayload?.updatedAt]);

  React.useEffect(() => {
    if (!linkForm.categoryId && categories[0]?.id) {
      setLinkForm((current) => ({ ...current, categoryId: categories[0].id }));
    }
  }, [categories, linkForm.categoryId]);

  async function refreshAfterAction(payload: QuickNavPayload) {
    setLocalPayload(payload);
    await onRefresh().catch(() => null);
  }

  async function handleCreateCategory(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const result = await createQuickNavCategory(categoryForm);
      await refreshAfterAction(result);
      const nextCategory = result.categories.find((category) => category.name === categoryForm.name) || result.categories[0];
      setCategoryForm({ name: "", description: "", sortOrder: 0 });
      setLinkForm((current) => ({ ...current, categoryId: nextCategory?.id || current.categoryId }));
      setMessage("分类已创建。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建分类失败。");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateLink(event: React.FormEvent) {
    event.preventDefault();
    if (!linkForm.categoryId) {
      setMessage("请先创建或选择一个分类。");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const result = await createQuickNavLink(linkForm.categoryId, {
        title: linkForm.title,
        url: linkForm.url,
        description: linkForm.description,
        sortOrder: linkForm.sortOrder,
      });
      await refreshAfterAction(result);
      setLinkForm((current) => ({ ...current, title: "", url: "", description: "", sortOrder: 0 }));
      setMessage("快捷方式已添加。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "添加快捷方式失败。");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCategory(categoryId: string) {
    const category = categories.find((item) => item.id === categoryId);
    const confirmed = await confirm({
      title: `删除分类「${category?.name || categoryId}」`,
      body: "删除分类会同时删除分类下的所有快捷方式。",
      confirmText: "删除分类",
      tone: "danger",
      details: [`快捷方式数量：${formatNumber(category?.links?.length || 0)}`],
    });
    if (!confirmed) return;
    setActionId(categoryId);
    setMessage("");
    try {
      const result = await deleteQuickNavCategory(categoryId);
      await refreshAfterAction(result);
      setMessage("分类已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除分类失败。");
    } finally {
      setActionId("");
    }
  }

  async function handleDeleteLink(categoryId: string, linkId: string) {
    const category = categories.find((item) => item.id === categoryId);
    const link = category?.links.find((item) => item.id === linkId);
    const confirmed = await confirm({
      title: `删除快捷方式「${link?.title || linkId}」`,
      body: "删除后，这个入口将不再出现在快捷导航里。",
      confirmText: "删除快捷方式",
      tone: "danger",
      details: [`所属分类：${category?.name || "未识别"}`, link?.url ? `链接：${link.url}` : ""].filter(Boolean),
    });
    if (!confirmed) return;
    setActionId(linkId);
    setMessage("");
    try {
      const result = await deleteQuickNavLink(categoryId, linkId);
      await refreshAfterAction(result);
      setMessage("快捷方式已删除。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除快捷方式失败。");
    } finally {
      setActionId("");
    }
  }

  return (
    <main className="library-page quick-nav-page">
      <section className="qualification-panel quick-nav-panel">
        <div className="qualification-head">
          <div>
            <p className="eyebrow">Quick Links</p>
            <h3>快捷导航</h3>
            <span>
              已收录 {formatNumber(visiblePayload?.counts.links || 0)} 个网页工具，按 {formatNumber(visiblePayload?.counts.categories || 0)} 个分类归档。
            </span>
          </div>
          <button className="ghost-button" type="button" onClick={onRefresh}>
            <RefreshCw size={16} />
            刷新
          </button>
        </div>

        {admin ? (
          <div className="quick-nav-admin-grid">
            <form className="quick-nav-form" onSubmit={handleCreateCategory}>
              <div>
                <p className="eyebrow">Category</p>
                <h3>创建分类</h3>
              </div>
              <label>
                <span>分类名称</span>
                <input value={categoryForm.name} onChange={(event) => setCategoryForm((current) => ({ ...current, name: event.target.value }))} placeholder="例如：平台后台" />
              </label>
              <label>
                <span>分类说明</span>
                <input value={categoryForm.description} onChange={(event) => setCategoryForm((current) => ({ ...current, description: event.target.value }))} placeholder="可选" />
              </label>
              <label>
                <span>排序</span>
                <input type="number" value={categoryForm.sortOrder} onChange={(event) => setCategoryForm((current) => ({ ...current, sortOrder: Number(event.target.value) }))} />
              </label>
              <button className="sync-button" type="submit" disabled={saving}>
                <Settings size={16} />
                创建分类
              </button>
            </form>

            <form className="quick-nav-form" onSubmit={handleCreateLink}>
              <div>
                <p className="eyebrow">Shortcut</p>
                <h3>新增快捷方式</h3>
              </div>
              <label>
                <span>所属分类</span>
                <select value={linkForm.categoryId} onChange={(event) => setLinkForm((current) => ({ ...current, categoryId: event.target.value }))}>
                  {categories.length ? categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  )) : (
                    <option value="">请先创建分类</option>
                  )}
                </select>
              </label>
              <label>
                <span>工具名称</span>
                <input value={linkForm.title} onChange={(event) => setLinkForm((current) => ({ ...current, title: event.target.value }))} placeholder="例如：店铺后台" />
              </label>
              <label>
                <span>网址</span>
                <input value={linkForm.url} onChange={(event) => setLinkForm((current) => ({ ...current, url: event.target.value }))} placeholder="https://..." />
              </label>
              <label>
                <span>说明</span>
                <input value={linkForm.description} onChange={(event) => setLinkForm((current) => ({ ...current, description: event.target.value }))} placeholder="可选" />
              </label>
              <button className="sync-button" type="submit" disabled={saving || !categories.length}>
                <ExternalLink size={16} />
                添加快捷方式
              </button>
            </form>
          </div>
        ) : null}

        {message ? <div className={`notice ${message.includes("失败") ? "warning" : ""}`}>{message}</div> : null}

        <div className="quick-nav-grid">
          {categories.length ? categories.map((category) => (
            <section className="quick-nav-category" key={category.id}>
              <div className="quick-nav-category-head">
                <div>
                  <h3>{category.name}</h3>
                  {category.description ? <span>{category.description}</span> : null}
                </div>
                {admin ? (
                  <button className="ghost-button danger-button" type="button" disabled={actionId === category.id} onClick={() => handleDeleteCategory(category.id)}>
                    删除分类
                  </button>
                ) : null}
              </div>
              <div className="quick-nav-link-list">
                {category.links.length ? category.links.map((link) => (
                  <article className="quick-nav-link-card" key={link.id}>
                    <a href={link.url} target="_blank" rel="noreferrer">
                      <span>
                        <strong>{link.title}</strong>
                        {link.description ? <small>{link.description}</small> : <small>{link.url}</small>}
                      </span>
                      <ExternalLink size={17} />
                    </a>
                    {admin ? (
                      <button className="icon-button danger-button" type="button" title="删除快捷方式" disabled={actionId === link.id} onClick={() => handleDeleteLink(category.id, link.id)}>
                        <X size={15} />
                      </button>
                    ) : null}
                  </article>
                )) : (
                  <div className="stockup-empty">这个分类下还没有快捷方式。</div>
                )}
              </div>
            </section>
          )) : (
            <div className="stockup-empty">暂无快捷导航。管理员可以先创建分类，再添加常用网页工具。</div>
          )}
        </div>
      </section>
    </main>
  );
}

function renderInlineMarkdown(text: string, keyPrefix: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={key}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      return (
        <a key={key} href={link[2]} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function renderMarkdown(content: string) {
  const lines = String(content || "").split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];
  let codeLines: string[] = [];
  let inCode = false;

  const flushList = () => {
    if (!listItems.length) return;
    const items = listItems;
    listItems = [];
    nodes.push(
      <ul key={`list-${nodes.length}`}>
        {items.map((item, index) => <li key={index}>{renderInlineMarkdown(item, `li-${nodes.length}-${index}`)}</li>)}
      </ul>,
    );
  };

  const flushCode = () => {
    if (!codeLines.length) return;
    const code = codeLines.join("\n");
    codeLines = [];
    nodes.push(<pre key={`code-${nodes.length}`}><code>{code}</code></pre>);
  };

  lines.forEach((line) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        inCode = false;
        flushCode();
      } else {
        flushList();
        inCode = true;
      }
      return;
    }
    if (inCode) {
      codeLines.push(line);
      return;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushList();
      nodes.push(<h4 className={`level-${heading[1].length}`} key={`heading-${nodes.length}`}>{renderInlineMarkdown(heading[2], `h-${nodes.length}`)}</h4>);
      return;
    }
    const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)$/);
    if (bullet) {
      listItems.push(bullet[1]);
      return;
    }
    flushList();
    if (!line.trim()) {
      nodes.push(<br key={`br-${nodes.length}`} />);
      return;
    }
    nodes.push(<p key={`p-${nodes.length}`}>{renderInlineMarkdown(line, `p-${nodes.length}`)}</p>);
  });
  flushList();
  flushCode();
  return nodes.length ? nodes : null;
}

function TongzhouAiPanel({
  aiConfig,
  currentUser,
  onRefreshConfig,
}: {
  aiConfig: AiConfigPayload | null;
  currentUser: AuthUser;
  onRefreshConfig: () => Promise<void>;
}) {
  const admin = canManage(currentUser);
  const [activeTab, setActiveTab] = React.useState<"text" | "image" | "video">("text");
  const [configForm, setConfigForm] = React.useState({
    apiKey: "",
    baseUrl: aiConfig?.baseUrl || "https://apihub.agnes-ai.com/v1",
    textModel: aiConfig?.models.text || "agnes-2.0-flash",
    imageModel: aiConfig?.models.image || "agnes-image-2.1-flash",
    videoModel: aiConfig?.models.video || "agnes-video-v2.0",
  });
  const [textPrompt, setTextPrompt] = React.useState("");
  const [chatMessages, setChatMessages] = React.useState<AiChatMessage[]>([]);
  const [textAttachments, setTextAttachments] = React.useState<AiChatAttachment[]>([]);
  const [textParams, setTextParams] = React.useState({ temperature: 0.7, topP: 1, maxTokens: 1200 });
  const [showTextAdvanced, setShowTextAdvanced] = React.useState(false);
  const [imagePrompt, setImagePrompt] = React.useState("");
  const [imageParams, setImageParams] = React.useState({ size: "1024x1024", n: 1, quality: "standard", style: "natural", seed: "", negativePrompt: "" });
  const [imageReferenceUploads, setImageReferenceUploads] = React.useState<Array<{ name: string; url: string }>>([]);
  const [images, setImages] = React.useState<string[]>([]);
  const [previewImage, setPreviewImage] = React.useState("");
  const [videoPrompt, setVideoPrompt] = React.useState("");
  const [videoParams, setVideoParams] = React.useState({
    duration: 5,
    aspectRatio: "16:9",
    resolution: "720p",
    seed: "",
    negativePrompt: "",
    cameraControl: "",
    motionStrength: 0.5,
  });
  const [videoReferenceUploads, setVideoReferenceUploads] = React.useState<Array<{ name: string; url: string }>>([]);
  const [videoFrameUploads, setVideoFrameUploads] = React.useState<{ image?: { name: string; url: string }; first?: { name: string; url: string }; last?: { name: string; url: string } }>({});
  const [videoTask, setVideoTask] = React.useState("");
  const [videoStatus, setVideoStatus] = React.useState("");
  const [videoUrl, setVideoUrl] = React.useState("");
  const [videoDownloadWarning, setVideoDownloadWarning] = React.useState("");
  const [busy, setBusy] = React.useState<"config" | "text" | "image" | "video" | "poll" | "upload" | "">("");
  const [message, setMessage] = React.useState("");
  const chatWindowRef = React.useRef<HTMLDivElement | null>(null);
  const textImageInputRef = React.useRef<HTMLInputElement | null>(null);
  const aiLocked = currentUser.role === "guest" || !hasUserPermission(currentUser, "tongzhou_ai");

  React.useEffect(() => {
    if (!aiConfig) return;
    setConfigForm((current) => ({
      ...current,
      baseUrl: aiConfig.baseUrl || current.baseUrl,
      textModel: aiConfig.models.text || current.textModel,
      imageModel: aiConfig.models.image || current.imageModel,
      videoModel: aiConfig.models.video || current.videoModel,
    }));
  }, [aiConfig?.updatedAt]);

  React.useEffect(() => {
    if (!videoTask || videoUrl) return;
    void pollVideo(true);
    const timer = window.setInterval(() => {
      void pollVideo(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [videoTask, videoUrl]);

  React.useEffect(() => {
    chatWindowRef.current?.scrollTo({
      top: chatWindowRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [chatMessages]);

  React.useEffect(() => {
    if (!previewImage) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewImage("");
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [previewImage]);

  async function saveConfig(event: React.FormEvent) {
    event.preventDefault();
    setBusy("config");
    setMessage("");
    try {
      await updateAiConfig({
        apiKey: configForm.apiKey || undefined,
        baseUrl: configForm.baseUrl,
        models: {
          text: configForm.textModel,
          image: configForm.imageModel,
          video: configForm.videoModel,
        },
      });
      setConfigForm((current) => ({ ...current, apiKey: "" }));
      await onRefreshConfig();
      setMessage("同舟AI 配置已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存同舟AI配置失败。");
    } finally {
      setBusy("");
    }
  }

  async function submitText(event: React.FormEvent) {
    event.preventDefault();
    if (aiLocked) {
      setMessage("请先登录或注册账号后再使用同舟AI。");
      return;
    }
    if (!textPrompt.trim() && !textAttachments.length) {
      setMessage("请先输入要对话的内容。");
      return;
    }
    setBusy("text");
    setMessage("");
    const userMessage: AiChatMessage = {
      role: "user",
      content: textPrompt.trim() || "请分析我上传的图片。",
      attachments: textAttachments.length ? textAttachments : undefined,
    };
    const nextMessages = [...chatMessages, userMessage];
    let answer = "";
    const assistantIndex = nextMessages.length;
    setChatMessages([...nextMessages, { role: "assistant", content: "" }]);
    setTextPrompt("");
    setTextAttachments([]);
    try {
      await streamAiText({
        messages: nextMessages,
        model: aiConfig?.models.text,
        temperature: textParams.temperature,
        topP: textParams.topP,
        maxTokens: textParams.maxTokens,
      }, (delta) => {
        answer += delta;
        setChatMessages((current) => current.map((item, index) => index === assistantIndex ? { ...item, content: answer } : item));
      });
      if (!answer) {
        setChatMessages((current) => current.map((item, index) => index === assistantIndex ? { ...item, content: "模型没有返回文本内容。" } : item));
      }
    } catch (error) {
      try {
        const result = await runAiText({
          messages: nextMessages,
          model: aiConfig?.models.text,
          temperature: textParams.temperature,
          topP: textParams.topP,
          maxTokens: textParams.maxTokens,
        });
        setChatMessages((current) => current.map((item, index) => index === assistantIndex ? { ...item, content: result.answer || "模型没有返回文本内容。" } : item));
        setMessage("流式连接不可用，已切换为普通对话模式。");
      } catch (fallbackError) {
        setMessage(fallbackError instanceof Error ? fallbackError.message : error instanceof Error ? error.message : "文本生成失败。");
        setChatMessages((current) => current.filter((item) => item.content));
      }
    } finally {
      setBusy("");
    }
  }

  function handleTextKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function uploadTextAttachments(files: File[]) {
    if (aiLocked) {
      setMessage("请先登录或注册账号后再上传图片。");
      return;
    }
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;
    setBusy("upload");
    setMessage("");
    try {
      const uploaded: AiChatAttachment[] = [];
      for (const file of images) {
        const dataUrl = await fileToDataUrl(file);
        const result = await uploadAiImage({ fileName: file.name || `paste-${Date.now()}.png`, dataUrl });
        uploaded.push({ name: file.name || "粘贴图片", url: result.upload.url });
      }
      setTextAttachments((current) => [...current, ...uploaded]);
      setMessage(uploaded.some((item) => isPrivateUploadUrl(item.url)) ? "图片已添加到本轮对话。当前是本地/内网地址，部署到公网后模型才能稳定读取图片。" : "图片已添加到本轮对话。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "图片上传失败。");
    } finally {
      setBusy("");
      if (textImageInputRef.current) textImageInputRef.current.value = "";
    }
  }

  function handleTextPaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files || []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    event.preventDefault();
    void uploadTextAttachments(files);
  }

  async function submitImage(event: React.FormEvent) {
    event.preventDefault();
    if (aiLocked) {
      setMessage("请先登录或注册账号后再使用图片生成模型。");
      return;
    }
    if (!imagePrompt.trim()) {
      setMessage("请先输入图片提示词。");
      return;
    }
    setBusy("image");
    setMessage("");
    setImages([]);
    try {
      const result = await runAiImage({
        prompt: imagePrompt,
        model: aiConfig?.models.image,
        size: imageParams.size,
        n: imageParams.n,
        quality: imageParams.quality,
        style: imageParams.style,
        seed: imageParams.seed ? Number(imageParams.seed) : undefined,
        negativePrompt: imageParams.negativePrompt,
        referenceImages: imageReferenceUploads.map((item) => item.url),
      });
      setImages(result.images || []);
      if (result.referenceCount) {
        const warningText = result.warnings?.length ? `；编辑接口回退：${result.warnings[0]}` : "";
        setMessage(`已按参考图模式生成，参考图 ${result.referenceCount} 张${warningText}`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "图片生成失败。");
    } finally {
      setBusy("");
    }
  }

  async function submitVideo(event: React.FormEvent) {
    event.preventDefault();
    if (aiLocked) {
      setMessage("请先登录或注册账号后再使用视频生成模型。");
      return;
    }
    if (!videoPrompt.trim()) {
      setMessage("请先输入视频提示词。");
      return;
    }
    setBusy("video");
    setMessage("");
    setVideoTask("");
    setVideoStatus("");
    setVideoUrl("");
    setVideoDownloadWarning("");
    try {
      const result = await runAiVideo({
        prompt: videoPrompt,
        model: aiConfig?.models.video,
        duration: videoParams.duration,
        aspectRatio: videoParams.aspectRatio,
        resolution: videoParams.resolution,
        seed: videoParams.seed ? Number(videoParams.seed) : undefined,
        imageUrl: videoFrameUploads.image?.url,
        referenceImages: videoReferenceUploads.map((item) => item.url),
        firstFrameUrl: videoFrameUploads.first?.url,
        lastFrameUrl: videoFrameUploads.last?.url,
        negativePrompt: videoParams.negativePrompt,
        cameraControl: videoParams.cameraControl,
        motionStrength: videoParams.motionStrength,
      });
      setVideoTask(result.taskId || "");
      setVideoStatus(result.status || "submitted");
      setVideoUrl(resolveApiUrl(result.videoUrl || ""));
      setVideoDownloadWarning(result.downloadWarning || "");
      if (!result.videoUrl && result.taskId) setMessage("视频任务已提交，系统会自动查询生成结果。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "视频生成失败。");
    } finally {
      setBusy("");
    }
  }

  function fileToDataUrl(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("图片读取失败。"));
      reader.readAsDataURL(file);
    });
  }

  function isPrivateUploadUrl(url: string) {
    return /^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url);
  }

  async function uploadFiles(files: FileList | null, target: "imageRefs" | "videoRefs" | "videoImage" | "videoFirst" | "videoLast") {
    if (aiLocked) {
      setMessage("请先登录或注册账号后再上传参考图片。");
      return;
    }
    if (!files?.length) return;
    setBusy("upload");
    setMessage("");
    try {
      const uploaded = [] as Array<{ name: string; url: string }>;
      for (const file of Array.from(files)) {
        const dataUrl = await fileToDataUrl(file);
        const result = await uploadAiImage({ fileName: file.name, dataUrl });
        uploaded.push({ name: file.name, url: result.upload.url });
      }
      if (target === "imageRefs") {
        setImageReferenceUploads((current) => [...current, ...uploaded]);
      } else if (target === "videoRefs") {
        setVideoReferenceUploads((current) => [...current, ...uploaded]);
      } else {
        const key = target === "videoImage" ? "image" : target === "videoFirst" ? "first" : "last";
        setVideoFrameUploads((current) => ({ ...current, [key]: uploaded[uploaded.length - 1] }));
      }
      setMessage(uploaded.some((item) => isPrivateUploadUrl(item.url)) ? "图片已上传；当前是本地/内网地址，部署到公网后模型才能稳定读取参考图。" : "图片已上传，可直接用于模型参考。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "图片上传失败。");
    } finally {
      setBusy("");
    }
  }

  async function pollVideo(silent = false) {
    if (!videoTask) return;
    if (!silent) {
      setBusy("poll");
      setMessage("");
    }
    try {
      const result = await fetchAiVideoStatus(videoTask);
      setVideoStatus(result.status || videoStatus || "处理中");
      setVideoUrl(resolveApiUrl(result.videoUrl || ""));
      setVideoDownloadWarning(result.downloadWarning || "");
      if (result.videoUrl) setMessage("视频已生成。");
    } catch (error) {
      if (!silent) setMessage(error instanceof Error ? error.message : "查询视频状态失败。");
    } finally {
      if (!silent) setBusy("");
    }
  }

function imageSrc(value: string) {
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  return `data:image/png;base64,${value}`;
}

  const imageSizeOptions = [
    { value: "1024x1024", label: "1:1 方图", ratio: "1 / 1" },
    { value: "1024x1792", label: "9:16 竖图", ratio: "9 / 16" },
    { value: "1792x1024", label: "16:9 横图", ratio: "16 / 9" },
  ];

  const tabs = [
    { id: "text" as const, label: "文字模型", model: "TZ-Text Pro", icon: Bot },
    { id: "image" as const, label: "图片生成模型", model: "TZ-Image Studio", icon: Image },
    { id: "video" as const, label: "视频生成模型", model: "TZ-Video Motion", icon: Video },
  ];

  return (
    <main className="movement-page ai-page">
      <section className="library-hero ai-hero">
        <div>
          <p className="eyebrow">Tongzhou AI</p>
          <h2>同舟AI</h2>
          <p>把文本、图片、视频生成能力集中在一个工作台里，由管理员统一配置 API Key 和模型。</p>
          <div className="source-row">
            <span className={`status-pill ${aiConfig?.configured ? "good" : "warning"}`}>
              {aiConfig?.configured ? "API Key 已配置" : "等待管理员配置 API Key"}
            </span>
            <span>{aiConfig?.apiKeyMasked || "未配置"}</span>
          </div>
        </div>
        <div className="ai-model-stack">
          <span><Bot size={15} /> TZ-Text Pro</span>
          <span><Image size={15} /> TZ-Image Studio</span>
          <span><Video size={15} /> TZ-Video Motion</span>
        </div>
      </section>

      {aiLocked ? (
        <div className="notice warning ai-login-notice">
          同舟AI 可预览，但需要登录或注册账号后才能发送消息、上传图片和生成内容。
        </div>
      ) : null}

      {message ? <div className={`notice ${message.includes("失败") || message.includes("尚未配置") ? "warning" : ""}`}>{message}</div> : null}

      <section className="panel ai-workbench">
        <div className="ai-tabs" role="tablist" aria-label="同舟AI模型切换">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} type="button" className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}>
                <Icon size={17} />
                <span>{tab.label}</span>
                <small>{tab.model}</small>
              </button>
            );
          })}
        </div>

        {activeTab === "text" ? (
        <form className="ai-tool-card ai-tool-tab" onSubmit={submitText}>
          <div className="ai-tool-head">
            <Bot size={20} />
            <div>
              <p className="eyebrow">Text Model</p>
              <h3>文字模型 <span>TZ-Text Pro</span></h3>
            </div>
          </div>
          <div className="ai-chat-window" ref={chatWindowRef}>
            {chatMessages.length ? chatMessages.map((item, index) => (
              <article key={`${item.role}-${index}`} className={`ai-chat-message ${item.role}`}>
                <strong>{item.role === "user" ? "你" : "同舟AI"}</strong>
                <div className="ai-markdown">{renderMarkdown(item.content)}</div>
                {item.attachments?.length ? (
                  <div className="ai-message-attachments">
                    {item.attachments.map((attachment) => (
                      <a key={attachment.url} href={attachment.url} target="_blank" rel="noreferrer">
                        <img src={attachment.url} alt={attachment.name} />
                        <span>{attachment.name}</span>
                      </a>
                    ))}
                  </div>
                ) : null}
              </article>
            )) : (
              <div className="stockup-empty">可以询问产品信息、仓库信息，或让同舟AI基于产品资料撰写卖点文案。系统不会向模型提供价格、成本和库存敏感字段。</div>
            )}
          </div>
          <textarea
            className="ai-chat-input"
            value={textPrompt}
            onChange={(event) => setTextPrompt(event.target.value)}
            onKeyDown={handleTextKeyDown}
            onPaste={handleTextPaste}
            placeholder="输入问题、改写需求、翻译内容或分析任务。按 Enter 发送，Shift + Enter 换行；可 Ctrl + V 粘贴图片。"
          />
          {textAttachments.length ? (
            <div className="ai-upload-list ai-text-attachments">
              {textAttachments.map((item) => (
                <span key={item.url}>
                  <img src={item.url} alt={item.name} />
                  <em>{item.name}</em>
                  <button type="button" onClick={() => setTextAttachments((current) => current.filter((attachment) => attachment.url !== item.url))}>移除</button>
                </span>
              ))}
            </div>
          ) : null}
          {showTextAdvanced ? (
          <div className="ai-parameter-grid">
            <label>
              <span>Temperature</span>
              <input type="number" min="0" max="2" step="0.1" value={textParams.temperature} onChange={(event) => setTextParams((current) => ({ ...current, temperature: Number(event.target.value) }))} />
            </label>
            <label>
              <span>Top P</span>
              <input type="number" min="0" max="1" step="0.05" value={textParams.topP} onChange={(event) => setTextParams((current) => ({ ...current, topP: Number(event.target.value) }))} />
            </label>
            <label>
              <span>最大输出</span>
              <input type="number" min="128" max="8000" step="128" value={textParams.maxTokens} onChange={(event) => setTextParams((current) => ({ ...current, maxTokens: Number(event.target.value) }))} />
            </label>
          </div>
          ) : null}
          <div className="ai-action-row">
            <input
              ref={textImageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="ai-hidden-file"
              onChange={(event) => void uploadTextAttachments(Array.from(event.currentTarget.files || []))}
            />
            <button className="ghost-button" type="button" onClick={() => textImageInputRef.current?.click()} disabled={aiLocked || busy === "upload" || busy === "text"}>
              <Image size={15} />
              {busy === "upload" ? "上传中" : "上传图片"}
            </button>
            <button className="ghost-button" type="button" onClick={() => setChatMessages([])}>清空对话</button>
            <button className="ghost-button" type="button" onClick={() => setShowTextAdvanced((value) => !value)}>
              {showTextAdvanced ? "隐藏参数" : "高级参数"}
            </button>
          <button className="sync-button" type="submit" disabled={aiLocked || busy === "text"}>
            {busy === "text" ? "发送中" : "发送"}
          </button>
          </div>
        </form>
        ) : null}

        {activeTab === "image" ? (
        <form className="ai-tool-card ai-tool-tab" onSubmit={submitImage}>
          <div className="ai-tool-head">
            <Image size={20} />
            <div>
              <p className="eyebrow">Image Model</p>
              <h3>图片生成模型 <span>TZ-Image Studio</span></h3>
            </div>
          </div>
          <textarea value={imagePrompt} onChange={(event) => setImagePrompt(event.target.value)} placeholder="描述要生成的图片，例如产品场景图、素材图、社媒配图" />
          <div className="ai-parameter-grid">
            <label>
              <span>尺寸</span>
              <div className="ai-ratio-options" role="radiogroup" aria-label="图片比例">
                {imageSizeOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={imageParams.size === option.value ? "active" : ""}
                    onClick={() => setImageParams((current) => ({ ...current, size: option.value }))}
                  >
                    <i style={{ aspectRatio: option.ratio }} />
                    <b>{option.label}</b>
                  </button>
                ))}
              </div>
            </label>
            <label>
              <span>数量</span>
              <input type="number" min="1" max="4" value={imageParams.n} onChange={(event) => setImageParams((current) => ({ ...current, n: Number(event.target.value) }))} />
            </label>
            <label>
              <span>质量</span>
              <select value={imageParams.quality} onChange={(event) => setImageParams((current) => ({ ...current, quality: event.target.value }))}>
                <option value="standard">Standard</option>
                <option value="hd">HD</option>
              </select>
            </label>
            <label>
              <span>风格</span>
              <select value={imageParams.style} onChange={(event) => setImageParams((current) => ({ ...current, style: event.target.value }))}>
                <option value="natural">Natural</option>
                <option value="vivid">Vivid</option>
              </select>
            </label>
            <label>
              <span>Seed</span>
              <input value={imageParams.seed} onChange={(event) => setImageParams((current) => ({ ...current, seed: event.target.value }))} placeholder="可选" />
            </label>
          </div>
          <label className="ai-wide-field">
            <span>负向提示词</span>
            <input value={imageParams.negativePrompt} onChange={(event) => setImageParams((current) => ({ ...current, negativePrompt: event.target.value }))} placeholder="不希望出现在图片里的内容" />
          </label>
          <label className="ai-wide-field">
            <span>参考图片</span>
            <input type="file" accept="image/*" multiple onChange={(event) => uploadFiles(event.currentTarget.files, "imageRefs")} />
            {imageReferenceUploads.length ? (
              <div className="ai-upload-list">
                {imageReferenceUploads.map((item) => (
                  <span key={item.url}>
                    <img src={item.url} alt={item.name} />
                    {item.name}
                    <button type="button" onClick={() => setImageReferenceUploads((current) => current.filter((upload) => upload.url !== item.url))}>移除</button>
                  </span>
                ))}
              </div>
            ) : null}
          </label>
          <button className="sync-button" type="submit" disabled={aiLocked || busy === "image"}>
            {busy === "image" ? "生成中" : "生成图片"}
          </button>
          {images.length ? (
            <div className="ai-image-results">
              {images.map((item, index) => {
                const src = imageSrc(item);
                return (
                  <figure className="ai-image-card" key={`${item}-${index}`}>
                    <button className="ai-image-preview-trigger" type="button" onClick={() => setPreviewImage(src)}>
                      <img src={src} alt={`AI 生成图片 ${index + 1}`} />
                    </button>
                    <figcaption>
                      <span>图片 {index + 1}</span>
                      <a className="ghost-button compact-button" href={src} download={`tongzhou-ai-image-${index + 1}.png`}>
                        <Download size={14} />
                        下载
                      </a>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ) : null}
        </form>
        ) : null}

        {activeTab === "video" ? (
        <form className="ai-tool-card ai-tool-tab" onSubmit={submitVideo}>
          <div className="ai-tool-head">
            <Video size={20} />
            <div>
              <p className="eyebrow">Video Model</p>
              <h3>视频生成模型 <span>TZ-Video Motion</span></h3>
            </div>
          </div>
          <textarea value={videoPrompt} onChange={(event) => setVideoPrompt(event.target.value)} placeholder="描述要生成的视频，例如产品展示短片、仓库流程动画、广告分镜" />
          <div className="ai-parameter-grid">
            <label>
              <span>时长</span>
              <input type="number" min="2" max="10" value={videoParams.duration} onChange={(event) => setVideoParams((current) => ({ ...current, duration: Number(event.target.value) }))} />
            </label>
            <label>
              <span>比例</span>
              <select value={videoParams.aspectRatio} onChange={(event) => setVideoParams((current) => ({ ...current, aspectRatio: event.target.value }))}>
                <option value="16:9">16:9 横屏</option>
                <option value="9:16">9:16 竖屏</option>
                <option value="1:1">1:1 方屏</option>
              </select>
            </label>
            <label>
              <span>清晰度</span>
              <select value={videoParams.resolution} onChange={(event) => setVideoParams((current) => ({ ...current, resolution: event.target.value }))}>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
            </label>
            <label>
              <span>运动强度</span>
              <input type="number" min="0" max="1" step="0.1" value={videoParams.motionStrength} onChange={(event) => setVideoParams((current) => ({ ...current, motionStrength: Number(event.target.value) }))} />
            </label>
            <label>
              <span>Seed</span>
              <input value={videoParams.seed} onChange={(event) => setVideoParams((current) => ({ ...current, seed: event.target.value }))} placeholder="可选" />
            </label>
          </div>
          <div className="ai-frame-grid">
            <label>
              <span>图片参考</span>
              <input type="file" accept="image/*" onChange={(event) => uploadFiles(event.currentTarget.files, "videoImage")} />
              {videoFrameUploads.image ? <small>{videoFrameUploads.image.name}</small> : null}
            </label>
            <label>
              <span>首帧图片</span>
              <input type="file" accept="image/*" onChange={(event) => uploadFiles(event.currentTarget.files, "videoFirst")} />
              {videoFrameUploads.first ? <small>{videoFrameUploads.first.name}</small> : null}
            </label>
            <label>
              <span>尾帧图片</span>
              <input type="file" accept="image/*" onChange={(event) => uploadFiles(event.currentTarget.files, "videoLast")} />
              {videoFrameUploads.last ? <small>{videoFrameUploads.last.name}</small> : null}
            </label>
          </div>
          <label className="ai-wide-field">
            <span>多张参考图</span>
            <input type="file" accept="image/*" multiple onChange={(event) => uploadFiles(event.currentTarget.files, "videoRefs")} />
            {videoReferenceUploads.length ? (
              <div className="ai-upload-list">
                {videoReferenceUploads.map((item) => (
                  <span key={item.url}>
                    <img src={item.url} alt={item.name} />
                    {item.name}
                    <button type="button" onClick={() => setVideoReferenceUploads((current) => current.filter((upload) => upload.url !== item.url))}>移除</button>
                  </span>
                ))}
              </div>
            ) : null}
          </label>
          <div className="ai-frame-grid">
            <label>
              <span>镜头控制</span>
              <input value={videoParams.cameraControl} onChange={(event) => setVideoParams((current) => ({ ...current, cameraControl: event.target.value }))} placeholder="例如 push in / pan left" />
            </label>
            <label>
              <span>负向提示词</span>
              <input value={videoParams.negativePrompt} onChange={(event) => setVideoParams((current) => ({ ...current, negativePrompt: event.target.value }))} placeholder="避免出现的内容" />
            </label>
          </div>
          <button className="sync-button" type="submit" disabled={aiLocked || busy === "video"}>
            {busy === "video" ? "提交中" : "生成视频"}
          </button>
          {videoTask ? (
            <div className="ai-video-status">
              <span>任务：{videoTask}</span>
              <span>状态：{videoStatus || "处理中"}</span>
              {!videoUrl ? (
                <button className="ghost-button" type="button" onClick={() => pollVideo()} disabled={aiLocked || busy === "poll"}>
                  {busy === "poll" ? "查询中" : "查询结果"}
                </button>
              ) : null}
            </div>
          ) : null}
          {videoUrl ? (
            <>
              <video className="ai-video-result" src={videoUrl} controls playsInline />
              <a className="ghost-button compact-button" href={videoUrl} download={`tongzhou-ai-video-${videoTask || Date.now()}.mp4`}>
                <Download size={14} />
                下载视频
              </a>
              {videoDownloadWarning ? <small className="muted-text">视频已生成，但自动下载到本地失败：{videoDownloadWarning}</small> : null}
            </>
          ) : null}
        </form>
        ) : null}
      </section>

      {previewImage ? (
        <div className="ai-image-lightbox" role="dialog" aria-modal="true" onClick={() => setPreviewImage("")}>
          <button className="icon-button" type="button" aria-label="关闭预览" onClick={() => setPreviewImage("")}>
            <X size={20} />
          </button>
          <img src={previewImage} alt="AI 生成图片预览" onClick={(event) => event.stopPropagation()} />
        </div>
      ) : null}

      {admin ? (
        <section className="panel ai-config-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Admin Config</p>
              <h2>AI 配置</h2>
            </div>
            <span className={`status-pill ${aiConfig?.configured ? "good" : "warning"}`}>
              {aiConfig?.configured ? `已配置 ${aiConfig.apiKeyMasked}` : "未配置"}
            </span>
          </div>
          <form className="ai-config-form" onSubmit={saveConfig}>
            <label>
              <span>API Key</span>
              <input value={configForm.apiKey} onChange={(event) => setConfigForm((current) => ({ ...current, apiKey: event.target.value }))} placeholder={aiConfig?.configured ? "留空则不修改现有 Key" : "请输入 Agnes AI API Key"} type="password" />
            </label>
            <label>
              <span>Base URL</span>
              <input value={configForm.baseUrl} onChange={(event) => setConfigForm((current) => ({ ...current, baseUrl: event.target.value }))} />
            </label>
            <label>
              <span>文本模型</span>
              <input value={configForm.textModel} onChange={(event) => setConfigForm((current) => ({ ...current, textModel: event.target.value }))} />
            </label>
            <label>
              <span>图片模型</span>
              <input value={configForm.imageModel} onChange={(event) => setConfigForm((current) => ({ ...current, imageModel: event.target.value }))} />
            </label>
            <label>
              <span>视频模型</span>
              <input value={configForm.videoModel} onChange={(event) => setConfigForm((current) => ({ ...current, videoModel: event.target.value }))} />
            </label>
            <button className="sync-button" type="submit" disabled={busy === "config"}>
              <KeyRound size={16} />
              {busy === "config" ? "保存中" : "保存配置"}
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}

function WarehouseInfoLibrary({
  warehouseInfoPayload,
  onSyncWarehouseInfo,
  syncing,
  canSync = false,
}: {
  warehouseInfoPayload: WarehouseInfoPayload | null;
  onSyncWarehouseInfo: () => Promise<void>;
  syncing: boolean;
  canSync?: boolean;
}) {
  const records = warehouseInfoPayload?.warehouseInfo ?? [];
  const [selectedId, setSelectedId] = React.useState(records[0]?.id || "");
  const [keyword, setKeyword] = React.useState("");
  const [copiedAddressKey, setCopiedAddressKey] = React.useState("");
  const filteredRecords = records.filter((item) => {
    const text = [item.tongzhouSerialNo, item.warehouseName, item.countryRegion, item.warehouseCode, item.shopShippingAddress, item.shopReturnAddress, item.firstMileReceivingAddress, item.timezone, item.remark]
      .join(" ")
      .toLowerCase();
    return text.includes(keyword.trim().toLowerCase());
  });
  const selectedRecord = filteredRecords.find((item) => item.id === selectedId) || filteredRecords[0] || records[0];

  React.useEffect(() => {
    if (!selectedId && records[0]?.id) {
      setSelectedId(records[0].id);
      return;
    }
    if (selectedId && !records.some((item) => item.id === selectedId) && records[0]?.id) {
      setSelectedId(records[0].id);
    }
  }, [records, selectedId]);

  async function handleCopyAddress(key: string, value: string) {
    await copyText(value);
    setCopiedAddressKey(key);
    window.setTimeout(() => {
      setCopiedAddressKey((currentKey) => currentKey === key ? "" : currentKey);
    }, 1400);
  }

  return (
    <main className="library-page">
      <section className="qualification-panel warehouse-info-panel">
        <div className="qualification-head">
          <div>
            <p className="eyebrow">Warehouse Info</p>
            <h3>仓库信息</h3>
            <span>
              来自同舟供应链数智化系统，已同步 {formatNumber(warehouseInfoPayload?.counts.records || 0)} 条记录，覆盖 {formatNumber(warehouseInfoPayload?.counts.warehouses || 0)} 个仓库。
            </span>
          </div>
          {canSync ? <button className="sync-button" type="button" onClick={onSyncWarehouseInfo} disabled={syncing}>
            <RefreshCw size={16} className={syncing ? "spinning" : ""} />
            同步仓库信息
          </button> : null}
        </div>

        <div className="warehouse-info-toolbar">
          <label className="catalog-search large">
            <Search size={17} />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索仓库名称、国家/地区、仓库代码、地址" />
          </label>
          <span className={`status-pill ${warehouseInfoPayload?.source === "jiandaoyun" ? "good" : "warning"}`}>
            {warehouseInfoPayload?.source === "jiandaoyun" ? "系统已同步" : "等待同步"}
          </span>
        </div>

        <div className="warehouse-info-layout">
          <div className="warehouse-info-list">
            {filteredRecords.length ? filteredRecords.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`warehouse-info-item ${selectedRecord?.id === item.id ? "active" : ""}`}
                onClick={() => setSelectedId(item.id)}
              >
                <strong>{item.warehouseName || "未配置仓库"}</strong>
                <span>{item.countryRegion || "未配置国家/地区"}</span>
                <small>{item.warehouseCode || item.tongzhouSerialNo || "未配置仓库代码"}</small>
              </button>
            )) : (
              <div className="stockup-empty">暂无仓库信息。请先同步同舟供应链数智化系统。</div>
            )}
          </div>

          <div className="warehouse-info-detail">
            {selectedRecord ? (
              <>
                <section className="warehouse-info-card">
                  <div className="detail-section-head">
                    <Truck size={18} />
                    <div>
                      <h3>{selectedRecord.warehouseName}</h3>
                      <span>{selectedRecord.countryRegion || selectedRecord.warehouseCode || selectedRecord.tongzhouSerialNo}</span>
                    </div>
                  </div>
                  <dl className="warehouse-info-grid">
                    {selectedRecord.details.map((item) => {
                      const isCopyableAddress = isWarehouseAddressValue(selectedRecord, item.value);
                      const copied = copiedAddressKey === item.label;
                      return (
                        <div key={item.label} className={isCopyableAddress ? "copyable-address-field" : ""}>
                          <dt>
                            {item.label}
                            {isCopyableAddress ? (
                              <button
                                className={`copy-field-button ${copied ? "copied" : ""}`}
                                type="button"
                                onClick={() => handleCopyAddress(item.label, item.value)}
                                aria-label={`复制${item.label}`}
                              >
                                {copied ? <Check size={13} /> : <Copy size={13} />}
                                <span>{copied ? "已复制" : "复制"}</span>
                              </button>
                            ) : null}
                          </dt>
                          <dd>{item.value}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </section>

                <WarehouseWorkScene record={selectedRecord} />
              </>
            ) : (
              <div className="stockup-empty">请选择一条仓库信息。</div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function WarehouseWorkScene({ record }: { record: WarehouseInfoRecord }) {
  const working = isWarehouseWorking(record);
  const localMinutes = minutesInWarehouseTimezone(record.timezone);
  const localTime = `${String(Math.floor(localMinutes / 60)).padStart(2, "0")}:${String(localMinutes % 60).padStart(2, "0")}`;
  const videoSrc = working ? "/warehouse-videos/warehouse-working.mp4" : "/warehouse-videos/warehouse-resting.mp4";

  return (
    <aside className={`warehouse-animation-placeholder warehouse-work-scene ${working ? "working" : "resting"}`} aria-label="仓库工作状态动画">
      <div className="warehouse-scene-status">
        <span className={`status-pill ${working ? "good" : "muted"}`}>{working ? "仓库工作中" : "仓库休息中"}</span>
        <small>{record.timezone || "本地时区"} · 当前 {localTime}</small>
      </div>

      <div className="warehouse-video-frame">
        <video
          key={videoSrc}
          className="warehouse-status-video"
          src={videoSrc}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={working ? "仓库上班状态视频" : "仓库休息状态视频"}
        />
      </div>

      <strong>{working ? "仓库工作中" : "仓库休息中"}</strong>
      <small>
        上班时间 {record.workStartTime || "未配置"} - {record.workEndTime || "未配置"}。
      </small>
    </aside>
  );
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("应用根节点不存在");
const browserRuntime = globalThis as typeof globalThis & { __tongzhouSupplyChainRoot?: ReturnType<typeof createRoot> };
const appRoot = browserRuntime.__tongzhouSupplyChainRoot || createRoot(rootElement);
browserRuntime.__tongzhouSupplyChainRoot = appRoot;

const sharedCatalogRoute = /^\/catalog-share\/([a-f0-9-]{36})\/?$/.exec(window.location.pathname);
appRoot.render(
  <React.StrictMode>
    {sharedCatalogRoute ? <SharedCatalogPage shareId={sharedCatalogRoute[1]} /> : <App />}
  </React.StrictMode>,
);
