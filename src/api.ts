import type { MovementQuery, RiskExportItem } from "../shared/movement-page.js";
import type { StockupDispatchDocument, StockupForwarder, StockupMonthlyCostPeriod, StockupMonthlyCostRow, StockupProductRef, StockupPurchaseOrder, StockupReceipt, StockupRequest, StockupRequestListPayload, StockupRoutePreview, StockupShipment, StockupWarehouseDashboard, StockupWarehouseOption, StockupWarehouseWorkOrder } from "./stockup/types";
import type { ContainerLoadingBootstrap, ContainerLoadingItem, ContainerLoadingPlan, ContainerLoadingPlanSummary, ContainerLoadingStrategy, ContainerLoadingVersion, ContainerPlacement, ContainerType } from "./container-loading/types";
import type { DataContext } from "../collaboration/shared/data-context-types";

export type { DataContext } from "../collaboration/shared/data-context-types";

export type DataContextPayload = { dataContext?: DataContext };

export type WarehouseQualificationCoverageStatus = "valid" | "warning" | "urgent" | "expired" | "undated" | "missing" | "unavailable";
export type WarehouseQualificationCoverageRecord = { id: string; qualificationName: string; effectiveDate: string; expiryDate: string };
export type WarehouseQualificationCoverageCell = {
  category: string;
  status: Exclude<WarehouseQualificationCoverageStatus, "unavailable">;
  activeRecords: number;
  nearestExpiryDate: string;
  nearestDaysLeft: number | null;
  records: WarehouseQualificationCoverageRecord[];
};
export type WarehouseQualificationCoverageProduct = {
  id: string;
  sku: string;
  productName: string;
  imageUrl: string;
  category: string;
  brand: string;
  availableQty: number;
  lockedQty: number;
  inTransitQty: number;
  totalQty: number;
  status: WarehouseQualificationCoverageStatus;
  covered: boolean;
  coveredCategoryCount: number;
  registeredCategoryCount: number;
  cells: WarehouseQualificationCoverageCell[];
};
export type WarehouseQualificationCoveragePayload = DataContextPayload & {
  ok: boolean;
  warehouses: Array<{ id: string; name: string; country: string; productCount: number; totalQty: number; syncedAt: string; synchronized: boolean }>;
  warehouse: { id: string; name: string; country: string; productCount: number; totalQty: number; syncedAt: string } | null;
  categories: Array<{ name: string; coveredProducts: number; registeredProducts: number; missingProducts: number; expiringProducts: number; expiredProducts: number; coverageRate: number }>;
  products: WarehouseQualificationCoverageProduct[];
  completedProducts: number;
  qualificationAvailable: boolean;
  summary: { products: number; covered: number; risk: number; urgent: number; warning: number; expired: number; undated: number; missing: number; unavailable: number; coverageRate: number };
};

export type CatalogProduct = {
  id: string;
  skuCreatedAt?: string;
  skuNo: string;
  sku: string;
  name: string;
  nameEn: string;
  country: string;
  channel: "直营" | "分销" | string;
  category: string;
  unit: string;
  brand: string;
  distributionPrice?: number;
  distributionCurrency?: string;
  directPrice?: number;
  directCurrency?: string;
  directCostPrice?: number;
  directCostCurrency?: string;
  distributionCost?: number;
  distributionCostPrice?: number;
  distributionCostCurrency?: string;
  salesPrice?: number;
  salesCurrency?: string;
  stockQty?: number;
  lockedQty?: number;
  inTransitQty?: number;
  warehouseTotalQty?: number;
  warehouseBreakdown?: Array<{
    warehouseId: string;
    warehouseName: string;
    country?: string;
    availableQty: number;
    lockedQty: number;
    inTransitQty: number;
    totalQty: number;
  }>;
  dataGap?: string;
  warehouseSyncedAt?: string;
  status: string;
  alert: "补货" | "断货" | "健康" | "滞销";
  visualTone: "food" | "care" | "home" | "baby";
  countrySku?: string;
  imageUrl?: string;
  imageSource?: string;
  productRefId?: string;
  defaultSupplyMode?: "外采成品" | "委外生产" | "自有成品库存" | "待判断" | string;
  functionCategory?: string;
  productType?: string;
  skuAttribute?: string;
  barcode?: string;
  specification?: string;
  weight?: string;
  length?: string;
  width?: string;
  height?: string;
  packageLengthCm?: number;
  packageWidthCm?: number;
  packageHeightCm?: number;
  volumeM3?: number;
  grossWeightG?: number;
  grossWeightKg?: number;
  cartonSpec?: string;
  project?: string;
  publicDescription?: string;
  sellingPoints?: string;
  sellingPointsEn?: string;
  qualificationImageUrl?: string;
};

export type ProductBase = {
  id: string;
  skuNo: string;
  sku: string;
  name: string;
  nameEn: string;
  unit: string;
  category: string;
  brand: string;
  functionCategory?: string;
  productType?: string;
  skuAttribute?: string;
  barcode?: string;
  supplier?: string;
  launchDate?: string;
  imageUrl?: string;
  imageSource?: string;
  qualificationImageUrl?: string;
  specification?: string;
  weight?: string;
  length?: string;
  width?: string;
  height?: string;
  packageLengthCm?: number;
  packageWidthCm?: number;
  packageHeightCm?: number;
  volumeM3?: number;
  grossWeightG?: number;
  grossWeightKg?: number;
  cartonSpec?: string;
  project?: string;
  publicDescription?: string;
  sellingPoints?: string;
  sellingPointsEn?: string;
  latestCostBatchId?: string;
  latestLandedUnitCostCny?: number;
  latestCostEffectiveAt?: string;
};

export type ProductPayload = {
  ok: boolean;
  dataContext?: {
    generatedAt: string;
    effectiveAt: string;
    timezone: string;
    source: "live" | "snapshot" | "cache" | "derived";
    scopeKey: string;
    scopeLabel: string;
    filters: Record<string, string>;
    completeness: "complete" | "partial" | "unavailable";
    coverage?: { completed: number; total: number; unit: "warehouse" | "sku" | "order" };
    isEstimate: boolean;
    usingPreviousSuccess: boolean;
  };
  internal: boolean;
  mode?: "list" | "detail";
  user?: AuthUser;
  source: "sample" | "jiandaoyun";
  syncedAt: string;
  warning?: string;
  counts: {
    productBase: number;
    catalog: number;
    directCatalog?: number;
    distributionCatalog: number;
    visibleCatalog: number;
    warehouseOnlyInventory?: number;
    productMissingWarehouse?: number;
  };
  productBase: ProductBase[];
  catalog: CatalogProduct[];
  warehouseOnlyInventory?: WarehouseOnlyInventoryItem[];
};

export type WarehouseOnlyInventoryItem = {
  warehouseId: string;
  warehouseName: string;
  country: string;
  sku: string;
  countrySku?: string;
  goodsSkuId?: string;
  availableQty: number;
  lockedQty: number;
  waitInQty?: number;
  inTransitQty: number;
  totalQty: number;
  syncedAt?: string;
};

export type OutboundBucket = { lines: number; units: number; unknownUnits: number };
export type DashboardSummaryPayload = {
  activity?: { timezone: string; todayKey: string; invalidDates: number; daily: Array<OutboundBucket & { date: string }> };
  ok: boolean;
  dataContext?: {
    generatedAt: string;
    effectiveAt: string;
    timezone: string;
    source: "live" | "snapshot" | "cache" | "derived";
    scopeKey: string;
    scopeLabel: string;
    filters: Record<string, string>;
    completeness: "complete" | "partial" | "unavailable";
    coverage?: { completed: number; total: number; unit: "warehouse" | "sku" | "order" };
    isEstimate: boolean;
    usingPreviousSuccess: boolean;
  };
  generatedAt: string;
  internal: boolean;
  user?: AuthUser;
  counts: {
    visibleCatalog: number;
    totalInventory: number;
    todayOrders: number;
    orderCount90: number;
    salesAmount90: number | null;
    salesAmount90Display?: {
      amountsByCurrency: Array<{ currency: string; amount: number }>;
      currencyCount: number;
      excludedLines: number;
      displayMode: "single" | "multiple" | "unavailable";
      displayCurrency: string;
      displayValue: number | null;
    };
    riskSku: number;
    movementSku?: number;
    warehouseOnlySku?: number;
    stockout: number;
    replenish: number;
    slow: number;
    stagnant: number;
  };
  sync: {
    productsSyncedAt: string;
    inventorySyncedAt: string;
    orderSyncedAt: string;
    lastAutoSyncAt: string;
    autoSyncIntervalMs: number;
    scheduler?: {
      enabled: boolean;
      heartbeatMs: number;
      generatedAt: string;
      counts: { tasks: number; running: number; failed: number };
      tasks: Array<{
        id: string;
        label: string;
        enabled: boolean;
        lane: string;
        intervalMs: number;
        status: "idle" | "running" | "failed" | string;
        running: boolean;
        lastStartedAt: string;
        lastCompletedAt: string;
        lastSuccessAt: string;
        lastSkippedAt: string;
        lastDurationMs: number;
        lastError: string;
        failureCount: number;
        nextRunAt: string;
      }>;
    };
    backgroundRunningWarehouses: Array<{ warehouseId: string; message: string; orderCount: number }>;
    failedWarehouses: Array<{ warehouseId: string; message: string; orderCount: number }>;
    dataHealth?: {
      code: "failed" | "partial" | "syncing" | "waiting" | "complete";
      label: string;
      complete: boolean;
      warehouseCount: number;
      completeCount: number;
      incompleteCount: number;
      failedCount: number;
      partialCount: number;
      syncingCount: number;
    };
  };
  marketSnapshot?: {
    baseCurrency: "CNY" | string;
    provider: string;
    providerUrl: string;
    lastSuccessAt: string;
    lastRateDate: string;
    items: Array<{
      country: string;
      countryCode: string;
      city: string;
      currency: string;
      timeZone: string;
      rateToCny: number | null;
      effectiveDate: string;
      source: string;
      updatedAt: string;
    }>;
  };
  movementDiagnostics?: MovementWarehouseDiagnostic[];
  warehouses: Array<{
    activity?: Record<"day" | "week" | "month", OutboundBucket>;
    id: string;
    name: string;
    providerId: string;
    providerName: string;
    country: string;
    hasCredentials: boolean;
    inventoryOk: boolean;
    orderOk: boolean;
    backgroundRunning: boolean;
    message: string;
    inventoryCount: number;
    orderCount: number;
    dataState?: {
      connection: "connected" | "unconfigured";
      task: "running" | "completed" | "failed" | "waiting";
      completeness: "unconfigured" | "failed" | "partial" | "syncing" | "complete" | "waiting";
      completenessLabel: string;
      complete: boolean;
      truncated: boolean;
      inventory: { code: string; label: string; complete: boolean };
      orders: { code: string; label: string; complete: boolean };
    };
  }>;
};

export type UserRole = "guest" | "distributor" | "direct" | "warehouse" | "admin";
export type UserStatus = "active" | "disabled";
export type UiLocale = "zh-CN" | "en" | "id";

export type PermissionOverrides = {
  allow: string[];
  deny: string[];
};

export type UserDataScopes = {
  countries: string[];
  warehouseIds: string[];
  skus: string[];
};

export type PermissionDefinition = {
  key: string;
  label: string;
  group: string;
};

export type AuthUser = {
  leaderGroups?: string[];
  partnerStatus?: string;
  externalOrg?: {name:string; leader:boolean; end:string};
  id?: string;
  username?: string;
  displayName?: string;
  role: UserRole;
  roleId?: string;
  roleLabel: string;
  roleTypeLabel?: string;
  permissions: string[];
  rolePermissions?: string[];
  permissionOverrides?: PermissionOverrides;
  permissionSources?: {
    inherited: string[];
    added: string[];
    denied: string[];
  };
  dataScopes?: UserDataScopes;
  status?: UserStatus;
  statusLabel?: string;
  notificationTeamId?: string;
  wecomUserId?: string;
  mentionOnProgress?: boolean;
  locale?: UiLocale;
};

export type UserRoleDefinition = {
  id: string;
  name: string;
  description: string;
  type: "admin" | "direct" | "warehouse" | "distributor";
  typeLabel: string;
  permissions: string[];
  status: UserStatus;
  system: boolean;
  builtin: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type BusinessChainFreshness = {
  updatedAt: string;
  oldestAt: string;
  complete: boolean;
  indexedForms: number;
  expectedForms: number;
  failedForms: Array<{ formKey: string; label: string; message: string }>;
};

export type BusinessChainStage = {
  key: string;
  label: string;
  status: "complete" | "active" | "pending" | string;
  count: number;
  lastAt: string;
};

export type BusinessChainDocumentLine = {
  id: string;
  lineUuid: string;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  amount: number;
  referenceNo: string;
  contractNo: string;
  contractLineNo: string;
};

export type BusinessChainDocument = {
  id: string;
  sourceDataId: string;
  documentType: string;
  documentTypeLabel: string;
  chainId: string;
  documentNo: string;
  contractNo: string;
  contractLineNo: string;
  status: string;
  customerId: string;
  customerName: string;
  supplierId: string;
  supplierName: string;
  currency: string;
  quantity: number;
  amount: number;
  payableAmount: number;
  paidAmount: number;
  occurredAt: string;
  effectiveAt: string;
  updatedAt: string;
  isInternal: boolean;
  internalInferred: boolean;
  lines?: BusinessChainDocumentLine[];
};

export type BusinessChainContract = BusinessChainDocument & {
  ageDays: number | null;
  stages: BusinessChainStage[];
  inboundQty: number;
  shippedQty: number;
  linkedDocumentCount: number;
  tongzhouSkus: string[];
  accruedPayable?: number;
  paidAmount?: number;
  unpaidAmount?: number;
};

export type BusinessChainSummaryPayload = {
  ok: boolean;
  freshness: BusinessChainFreshness;
  sync: { running: boolean; currentForm: string; startedAt: string; completedAt: string; results: Array<{ formKey: string; label: string; ok: boolean; count?: number; message?: string }> };
  counts: { contracts: number; activeContracts: number; internalContracts: number; inboundQty: number; shippedQty: number; pendingLinks: number };
  finance?: { accruedPayable: number; paidAmount: number; unpaidAmount: number };
};

export type BusinessChainContractsPayload = {
  ok: boolean;
  freshness: BusinessChainFreshness;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  contracts: BusinessChainContract[];
};

export type BusinessChainContractDetailPayload = {
  ok: boolean;
  contract: BusinessChainDocument & { tongzhouSkus: string[] };
  stages: BusinessChainStage[];
  documents: BusinessChainDocument[];
  metrics: { inboundQty: number; shippedQty: number; accruedPayable?: number; paidAmount?: number; unpaidAmount?: number };
};

export type BusinessChainPayablesPayload = {
  ok: boolean;
  freshness: BusinessChainFreshness;
  suppliers: Array<{ supplierId: string; supplierName: string; accruedPayable: number; paidAmount: number; unpaidAmount: number; inboundDocumentCount: number; paymentDocumentCount: number; lastOccurredAt: string; reconciliationStatus: string }>;
  totals: { accruedPayable: number; paidAmount: number; unpaidAmount: number };
};

export type AgentApiKey = {
  id: string;
  name: string;
  keyPrefix: string;
  scope: string;
  scopes: string[];
  status: "active" | "expired" | "revoked";
  canReveal?: boolean;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string;
  revokedAt: string;
};

export type AgentApiKeyPayload = {
  mcpResources?: {type:string; label:string}[];
  ok: boolean;
  scope: string;
  availableScopes?: string[];
  maxActiveKeys: number | null;
  keys: AgentApiKey[];
};

export type UserManagementPayload = {
  ok: boolean;
  source: "local";
  syncedAt: string;
  warning?: string;
  counts: {
    users: number;
    admin: number;
    direct: number;
    warehouse: number;
    distributor: number;
    active?: number;
    disabled?: number;
  };
  users: Array<AuthUser & {
    id: string;
    username: string;
    displayName: string;
    jdySyncedAt?: string;
    jdySyncError?: string;
  }>;
  roles: UserRoleDefinition[];
  notificationTeams?: Array<{ id: string; name: string; enabled: boolean }>;
  permissionCatalog: PermissionDefinition[];
  roleDefaults: Record<UserRole, string[]>;
  hardRules: {
    directDenied: string[];
    warehouseDenied: string[];
    distributorDenied: string[];
    guestDenied: string[];
    adminRequired: string[];
    adminOnly?: string[];
  };
};

export type SetupStatusPayload = {
  ok: boolean;
  setupRequired: boolean;
  counts: UserManagementPayload["counts"];
};

export type DistributorApplication = {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  wechat: string;
  email: string;
  market: string;
  note: string;
  sourceSku: string;
  status: "pending" | "contacted" | "approved" | "rejected" | string;
  createdAt: string;
  updatedAt: string;
};

export type DistributorApplicationPayload = {
  ok: boolean;
  source: "local";
  updatedAt: string;
  counts: {
    applications: number;
    pending: number;
    archived?: number;
  };
  applications: DistributorApplication[];
};

export type QualificationFile = {
  id: string;
  name: string;
  url?: string;
  fileId?: string;
};

export type QualificationRecord = {
  certificateNumber?: string;
  factory?: string;
  id: string;
  productRecordId: string;
  sku: string;
  productName: string;
  qualificationCategory: string;
  market: string;
  qualificationName: string;
  issuer: string;
  effectiveDate: string;
  expiryDate: string;
  files: QualificationFile[];
  remark: string;
};

export type QualificationPayload = {
  ok: boolean;
  source: "empty" | "sample" | "jiandaoyun";
  syncedAt: string;
  warning?: string;
  counts: {
    qualifications: number;
    withFiles: number;
    expired: number;
  };
  qualifications: QualificationRecord[];
};

export type AssetFile = {
  id: string;
  name: string;
  url?: string;
  fileId?: string;
};

export type AssetRecord = {
  id: string;
  productRecordId: string;
  sku: string;
  productName: string;
  productNameEn: string;
  category: string;
  assetType: string;
  assetName: string;
  imageFiles: AssetFile[];
  sourceFiles: AssetFile[];
  files: AssetFile[];
  remark: string;
};

export type AssetPayload = {
  ok: boolean;
  source: "empty" | "sample" | "jiandaoyun";
  syncedAt: string;
  warning?: string;
  counts: {
    assets: number;
    withFiles: number;
  };
  assets: AssetRecord[];
};

export type WarehouseInfoRecord = {
  id: string;
  tongzhouSerialNo: string;
  warehouseName: string;
  countryRegion: string;
  warehouseCode: string;
  shopShippingAddress: string;
  shopReturnAddress: string;
  firstMileReceivingAddress: string;
  timezone: string;
  workStartTime: string;
  workEndTime: string;
  remark: string;
  creator: string;
  createTime: string;
  updateTime: string;
  details: Array<{
    label: string;
    value: string;
  }>;
};

export type WarehouseInfoPayload = {
  ok: boolean;
  source: "empty" | "sample" | "jiandaoyun";
  syncedAt: string;
  warning?: string;
  counts: {
    records: number;
    warehouses: number;
    countries?: number;
  };
  warehouseInfo: WarehouseInfoRecord[];
};

export type QuickNavLink = {
  id: string;
  categoryId: string;
  title: string;
  url: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type QuickNavCategory = {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  links: QuickNavLink[];
};

export type QuickNavPayload = {
  ok: boolean;
  source: "local";
  updatedAt: string;
  counts: {
    categories: number;
    links: number;
  };
  categories: QuickNavCategory[];
};

export type WecomRobot = {
  id: string;
  name: string;
  webhookMasked: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastSentAt?: string;
  lastError?: string;
};

export type WecomSchedule = {
  id: string;
  name: string;
  robotIds: string[];
  enabled: boolean;
  mode: "daily" | "interval";
  time: string;
  intervalMinutes: number;
  text: string;
  linkUrl: string;
  linkText: string;
  createdAt: string;
  updatedAt: string;
  lastSentAt?: string;
  lastRunKey?: string;
  lastError?: string;
};

export type WecomSceneConfig = {
  enabled: boolean;
  robotIds: string[];
  excludedWarehouseIds?: string[];
  linkUrl: string;
  extraText: string;
  triggerMode?: "change" | "daily" | "both";
  scheduleTime?: string;
  progressNodes?: string[];
  lastSignature?: string;
  lastReportDate?: string;
  lastSentAt?: string;
  lastScheduleRunKey?: string;
  lastScheduleAttemptAt?: string;
  lastScheduleMessage?: string;
  lastError?: string;
};

export type WecomStockupTestDelivery = {
  robotId: string;
  robotName: string;
  ok: boolean;
  imageOk: boolean;
  linkOk: boolean;
  fallbackSent: boolean;
  message: string;
};

export type WecomProjectTeam = {
  id: string;
  name: string;
  enabled: boolean;
  robotIds: string[];
  mentionUserIds: string[];
};

export type WecomAfterSalesNewSceneConfig = WecomSceneConfig & {
  warehouseRobotIds: Record<string, string[]>;
};

export type WecomNotificationPayload = {
  ok: boolean;
  source: "local";
  updatedAt: string;
  robots: WecomRobot[];
  schedules: WecomSchedule[];
  projectTeams: WecomProjectTeam[];
  scenes: {
    stockupRequestSubmitted: WecomSceneConfig;
    stockupRequestProgress: WecomSceneConfig;
    stockupRecommendation: WecomSceneConfig;
    inventorySnapshot: WecomSceneConfig;
    qualificationExpiry: WecomSceneConfig;
    afterSalesNew: WecomAfterSalesNewSceneConfig;
    afterSalesProgress: WecomSceneConfig;
    ozonFulfillmentFailure: WecomSceneConfig;
  };
};

export type ActionLogEntry = {
  id: string;
  createdAt: string;
  action: string;
  targetType: string;
  targetName: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  clientIp?: string;
  details?: Record<string, unknown>;
};

export type ActionLogPayload = {
  ok: boolean;
  source: "local";
  updatedAt: string;
  entries: ActionLogEntry[];
};

export type ReviewCenterCount = {
  label: string;
  count: number;
  share?: number;
  previousCount: number;
  previous: number;
  change: number;
  changeRate: number | null;
  direction: "up" | "down" | "flat" | "new";
};

export type ReviewCenterComparison = {
  previous: number;
  change: number;
  changeRate: number | null;
  direction: "up" | "down" | "flat" | "new";
};

export type ReviewCenterProductShopRow = {
  id: string;
  shopCode: string;
  shopName: string;
  shopAlias: string;
  rawShopName: string;
  platform: string;
  currentQty: number;
  previousQty: number;
  changeQty: number;
  changeRate: number | null;
  direction: ReviewCenterComparison["direction"];
  currentOrders: number;
  previousOrders: number;
  currentShare: number;
  previousShare: number;
  changeContribution: number | null;
};

export type ReviewCenterProductWarehouseRow = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  currentQty: number;
  previousQty: number;
  changeQty: number;
  changeRate: number | null;
  direction: ReviewCenterComparison["direction"];
  currentOrders: number;
  previousOrders: number;
  currentShare: number;
  previousShare: number;
  changeContribution: number | null;
  shops: ReviewCenterProductShopRow[];
};

export type ReviewCenterProductRow = {
  rank: number;
  sku: string;
  productName: string;
  imageUrl: string;
  currentQty: number;
  previousQty: number;
  changeQty: number;
  changeRate: number | null;
  direction: ReviewCenterComparison["direction"];
  currentOrders: number;
  previousOrders: number;
  share: number;
  trend: "new" | "growing" | "stable" | "declining" | "dormant";
  warehouses: ReviewCenterProductWarehouseRow[];
};

export type ReviewCenterTicket = {
  id: string;
  type: "after_sales" | "warehouse_ticket";
  typeLabel: string;
  createdAt: string;
  updatedAt: string;
  warehouseId: string;
  warehouseName: string;
  status: string;
  priority: string;
  subject: string;
  reason: string;
  responsibility: string;
  createdBy: string;
  responseHours: number | null;
  closeHours: number | null;
  open: boolean;
  overdue: boolean;
  reminderCount: number;
  rejectionCount: number;
  liabilityCny: number;
};

export type ReviewCenterPayload = {
  ok: boolean;
  generatedAt: string;
  range: { from: string; to: string; days: number; timeZone: string };
  comparison: {
    previousRange: { from: string; to: string; days: number };
    overview: Record<string, ReviewCenterComparison>;
  };
  thresholds: { responseSlaHours: number; closeSlaHours: number };
  coverage: {
    actionLogStored: number;
    actionLogFrom: string;
    actionLogTo: string;
    actionLogAtCapacity: boolean;
  };
  overview: {
    activeUsers: number;
    operations: number;
    operationsPerUser: number;
    collaborationTasks: number;
    openTasks: number;
    completionRate: number;
    responseSlaRate: number;
    medianResponseHours: number;
    medianCloseHours: number;
    overdueTasks: number;
    afterSalesTickets: number;
    warehouseTickets: number;
    closeSlaRate: number;
  };
  usage: {
    daily: Array<{ date: string; operations: number; users: number; collaboration: number; afterSales: number; previousDate: string; previousOperations: number; previousUsers: number; previousCollaboration: number; previousAfterSales: number }>;
    actors: Array<{ id: string; name: string; role: string; count: number; previousCount: number; previous: number; change: number; changeRate: number | null; direction: ReviewCenterComparison["direction"]; loginCount: number; collaborationCount: number; activeDays: number; lastAt: string }>;
    actions: ReviewCenterCount[];
    modules: ReviewCenterCount[];
    heatmap: Array<{ weekday: number; hours: number[] }>;
    entries: Array<{
      id: string;
      createdAt: string;
      actorId: string;
      actorName: string;
      actorRole: string;
      action: string;
      targetType: string;
      targetName: string;
      module: string;
    }>;
  };
  collaboration: {
    statuses: Array<ReviewCenterCount & { status: string; tone: string }>;
    warehouses: Array<{
      id: string;
      name: string;
      total: number;
      previousTotal: number;
      previous: number;
      change: number;
      changeRate: number | null;
      direction: ReviewCenterComparison["direction"];
      open: number;
      completed: number;
      overdue: number;
      completionRate: number;
      previousCompletionRate: number;
      responseSlaRate: number;
      previousResponseSlaRate: number;
      avgResponseHours: number;
      avgCloseHours: number;
    }>;
    responseBands: ReviewCenterCount[];
    tickets: ReviewCenterTicket[];
  };
  afterSales: {
    total: number;
    reasons: ReviewCenterCount[];
    secondaryReasons: ReviewCenterCount[];
    responsibility: ReviewCenterCount[];
    rejectionCount: number;
    reminderCount: number;
    liabilityCny: number;
  };
  products: {
    source: string;
    summary: {
      outboundQty: number;
      outboundComparison: ReviewCenterComparison;
      activeSku: number;
      activeSkuComparison: ReviewCenterComparison;
      orderCount: number;
      orderCountComparison: ReviewCenterComparison;
      headShare: number;
      headShareComparison: ReviewCenterComparison;
      newSkuCount: number;
      dormantSkuCount: number;
    };
    head: ReviewCenterProductRow[];
    growth: ReviewCenterProductRow[];
    decline: ReviewCenterProductRow[];
    tail: ReviewCenterProductRow[];
  };
};

export type AiConfigPayload = {
  ok: boolean;
  provider: "tongzhou_canvas";
  baseUrl: string;
  updatedAt: string;
  configured: boolean;
  apiKeyMasked: string;
  models: {
    text: string;
    image: string;
    video: string;
  };
  workflows: {
    image: string;
    video: string;
  };
  catalog: {
    models: AiModelCatalogItem[];
    balance: {
      balance: number;
      creditUnitPrice: number;
      currency: string;
    } | null;
    workflows: AiWorkflowCatalogItem[];
    checkedAt: string;
  };
  recentJobs: AiJob[];
};

export type AiModelCatalogItem = {
  id: string;
  name: string;
  category: "chat" | "image" | "video";
  estimatedCredits: number;
};

export type AiWorkflowCatalogItem = {
  id: string;
  name: string;
  revision: number;
  contract: Record<string, unknown>;
};

export type AiJob = {
  id: string;
  kind: "model" | "workflow";
  category: "chat" | "image" | "video" | "workflow";
  model: string;
  workflowId: string;
  workflowName: string;
  status: "submitting" | "queued" | "running" | "succeeded" | "failed" | "canceled" | string;
  progress: number;
  estimatedCredits: number;
  chargedCredits: number | null;
  output: ({ type?: string; text?: string; url?: string; urls?: string[] } & Record<string, unknown>) | null;
  error: { code?: string; message?: string } | null;
  requestId: string;
  createdAt: string;
  updatedAt: string;
};

export type AiTextResult = {
  ok: boolean;
  model: string;
  answer: string;
  raw?: unknown;
};

export type AiChatAttachment = {
  name: string;
  url: string;
};

export type AiChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
  attachments?: AiChatAttachment[];
};

export type AiImageResult = {
  ok: boolean;
  model: string;
  images: string[];
  imageMode?: "generation" | "reference-edit";
  referenceCount?: number;
  droppedParams?: string[];
  warnings?: string[];
  raw?: unknown;
};

export type AiVideoResult = {
  ok: boolean;
  model?: string;
  taskId: string;
  status: string;
  videoUrl: string;
  remoteVideoUrl?: string;
  downloadWarning?: string;
  droppedParams?: string[];
  statusPath?: string;
  statusWarnings?: string[];
  raw?: unknown;
};

export type AiUploadResult = {
  ok: boolean;
  upload: {
    id: string;
    url: string;
    mimeType: string;
    size: number;
  };
};

export type WmsProvider = {
  id: string;
  name: string;
  docUrl: string;
  region: string;
  authFields: string[];
  notes: string;
};

export type WarehouseConnection = {
  id: string;
  name: string;
  country: string;
  providerId: string;
  providerName: string;
  baseUrl: string;
  warehouseCode: string;
  warehouseId?: string;
  status: string;
  lastSyncedAt: string;
  lastTestAt?: string;
  lastTestStatus?: string;
  lastTestMessage?: string;
  resolvedWarehouseId?: string;
  orderSyncStrategy?: string;
  skuMatched: number;
  syncScope: string[];
  hasCredentials?: boolean;
};

export type WarehouseTestResult = {
  ok: boolean;
  stage: string;
  providerId?: string;
  resolvedWarehouseId?: string;
  inventorySampleCount?: number;
  orderSampleCount?: number;
  message: string;
  suggestions?: string[];
  warehouses?: WarehouseConnection[];
};

export type WarehousePayload = {
  ok: boolean;
  providers: WmsProvider[];
  warehouses: WarehouseConnection[];
  lastSync?: {
    syncedAt: string;
    imageCount: number;
    inventoryCount: number;
    warehouseOnlyCount?: number;
    productMissingWarehouseCount?: number;
    warehouseOnlyInventory?: Array<{
      warehouseId: string;
      warehouseName: string;
      country: string;
      sku: string;
      countrySku: string;
      availableQty: number;
      lockedQty: number;
      inTransitQty: number;
      totalQty: number;
    }>;
    productMissingWarehouseItems?: Array<{
      id: string;
      sku: string;
      countrySku: string;
      name: string;
      country: string;
      channel: string;
      category: string;
      status: string;
      stockQty: number;
      unit: string;
    }>;
    results: Array<{
      warehouseId: string;
      ok: boolean;
      skipped: boolean;
      message: string;
      productCount: number;
      inventoryCount: number;
    }>;
  };
  nextRequiredSecrets: string[];
};

export type MiaoshouScope = {
  platform: string;
  site: string;
};

export type MiaoshouShop = {
  shopId: string;
  platform: string;
  site: string;
  siteName: string;
  platformShopName: string;
  shopNick: string;
  parentShopId: string;
  status: string;
  gmtExpire: string;
  gmtLastAuth: string;
  autoApplyTrackingNo: boolean;
  autoFetchWaybill: boolean;
  enabledAt: string;
  enabledBy: string;
  connectionStatus: "active" | "invalid" | string;
  connectionError: string;
  invalidAt: string;
  lastSeenAt: string;
  updatedAt: string;
};

export type MiaoshouTask = {
  id: string;
  opOrderPackageId: string;
  shopId: string;
  shopName: string;
  platform: string;
  site: string;
  appPackageNo: string;
  platformOrderSn: string;
  status: "pending" | "running" | "succeeded" | "retry_wait" | "manual_check" | string;
  trackingNo: string;
  headTrackingNo: string;
  logisticsType: string;
  waybillUrl: string;
  errorCode: string;
  errorMessage: string;
  attempts: number;
  firstSeenAt: string;
  lastAttemptAt: string;
  completedAt: string;
  updatedAt: string;
};

export type MiaoshouPayload = {
  ok: boolean;
  provider: "miaoshou";
  batchSummary?: {
    requestedCount: number;
    updatedCount: number;
    unchangedCount: number;
    shopIds: string[];
    autoApplyTrackingNo: boolean;
  };
  config: {
    hasCredentials: boolean;
    credentialsSource: "environment" | "server" | string;
    appKeyMasked: string;
    automationEnabled: boolean;
    autoFetchWaybillDefault: boolean;
    pollIntervalMinutes: number;
    maxPackagesPerRun: number;
    scopes: MiaoshouScope[];
    updatedAt: string;
    updatedBy: string;
    lastConnectionTestAt: string;
    lastConnectionTestStatus: string;
    lastConnectionTestMessage: string;
    lastRunAt: string;
    lastRunStatus: string;
    lastRunMessage: string;
  };
  platformOptions: Array<{ value: string; label: string }>;
  siteOptions: Record<string, Array<{ value: string; label: string }>>;
  shopsSyncedAt: string;
  counts: {
    shops: number;
    enabledShops: number;
    invalidShops: number;
    total: number;
    pending: number;
    running: number;
    succeeded: number;
    retryWait: number;
    manualCheck: number;
  };
  shops: MiaoshouShop[];
  tasks: MiaoshouTask[];
  events: Array<{
    id: string;
    taskId: string;
    type: string;
    status: string;
    message: string;
    code: string;
    createdAt: string;
  }>;
  schedulerRunning: boolean;
  syncedCount?: number;
  runSummary?: {
    skipped?: boolean;
    message?: string;
    discovered?: number;
    existingTracking?: number;
    attempted?: number;
    succeeded?: number;
    failed?: number;
    invalidShops?: Array<{
      shopId: string;
      shopName: string;
      reason: string;
    }>;
  };
};

export type InventorySnapshotRow = {
  warehouseId: string;
  warehouseName: string;
  country: string;
  sku: string;
  countrySku: string;
  productName: string;
  availableQty: number;
  lockedQty: number;
  waitInQty: number;
  inTransitQty: number;
  faultyQty: number;
  temporaryQty: number;
  totalQty: number;
  sourceSyncedAt: string;
};

export type InventorySnapshot = {
  captureId?: string;
  version?: number;
  status?: string;
  date: string;
  capturedAt: string;
  sourceSyncedAt: string;
  reason: string;
  scheduledAt?: string;
  warehouseCaptures?: Array<{ warehouseId: string; capturedAt: string }>;
  rowCount: number;
  warehouseCount: number;
  skuCount: number;
  totals: {
    availableQty: number;
    lockedQty: number;
    waitInQty: number;
    inTransitQty: number;
    totalQty: number;
  };
  rows: InventorySnapshotRow[];
};

export type InventorySnapshotPayload = {
  ok: boolean;
  idempotentReplay?: boolean;
  updatedAt: string;
  lastSnapshotAt: string;
  selectedDate: string;
  hasOpening?: boolean;
  hasReference?: boolean;
  dates: Array<{
    date: string;
    capturedAt: string;
    reason?: string;
    rowCount: number;
    warehouseCount: number;
    skuCount: number;
    totals: InventorySnapshot["totals"];
  }>;
  snapshot: InventorySnapshot | null;
  versions?: Array<Omit<InventorySnapshot, "rows">>;
};

export type WmsProductPriceSyncCapability = {
  supported: boolean;
  configured: boolean;
  priceField: string;
  priceLabel: string;
  message: string;
};

export type WmsProductPriceSyncWarehouse = {
  id: string;
  name: string;
  country: string;
  providerId: string;
  status: string;
  capability: WmsProductPriceSyncCapability;
};

export type WmsProductPriceSyncRow = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  country: string;
  providerId: string;
  sku: string;
  productName: string;
  goodsSkuId: string;
  sourcePrice: number;
  sourceCurrency: string;
  currentPrice: number;
  currentCurrency: string;
  status: "pending" | "unchanged" | "missing_price" | "unmatched" | "conflict" | "succeeded" | "failed";
  reason: string;
};

export type WmsProductPriceSyncSummary = {
  total: number;
  pending: number;
  unchanged: number;
  missing_price: number;
  unmatched: number;
  conflict: number;
  succeeded: number;
  failed: number;
};

export type WmsProductPriceSyncOptions = {
  ok: boolean;
  mapping: { sourceField: string; targetField: string; protectedFields: string[] };
  warehouses: WmsProductPriceSyncWarehouse[];
};

export type WmsProductPriceSyncPreview = {
  ok: boolean;
  previewToken: string;
  createdAt: string;
  expiresAt: string;
  warehouseIds: string[];
  warehouseSummaries: Array<{
    warehouseId: string;
    warehouseName: string;
    country: string;
    providerId: string;
    status: string;
    message: string;
    counts: WmsProductPriceSyncSummary;
  }>;
  rows: WmsProductPriceSyncRow[];
  summary: WmsProductPriceSyncSummary;
};

export type WmsProductPriceSyncExecution = {
  ok: boolean;
  executionId: string;
  previewToken: string;
  createdAt: string;
  rows: WmsProductPriceSyncRow[];
  summary: WmsProductPriceSyncSummary;
  idempotentReplay: boolean;
};

export type AiAgentMetric = {
  label: string;
  value: string | number;
  tone: "neutral" | "muted" | "warning" | "success" | "critical" | string;
};

export type AiAgentInsight = {
  severity: "critical" | "warning" | "info" | "success" | string;
  title: string;
  detail: string;
  href: string;
};

export type AiAgentContextPayload = {
  ok: boolean;
  configured: boolean;
  generatedAt: string;
  page: { id: string; route: string; title: string; description: string };
  metrics: AiAgentMetric[];
  insights: AiAgentInsight[];
  sources: Array<{ type: string; label: string; count: number; updatedAt: string; complete: boolean; warning: string }>;
  prompts: string[];
  actions: Array<{ label: string; href: string }>;
  capabilities: string[];
  safety: { readOnly: boolean; noBackgroundSync: boolean; dataScopeApplied: boolean; conversationPersisted: boolean };
};

export type AiAgentChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AiAgentChatResult = {
  ok: boolean;
  answer: string;
  model: string;
  jobId: string;
  generatedAt: string;
  page: AiAgentContextPayload["page"];
  actions: Array<{ label: string; href: string }>;
};

export type InventoryValuePeriod = "day" | "week" | "month";

export type InventoryValueRow = {
  key: string;
  sku: string;
  country: string;
  countryKey: string;
  productName: string;
  imageUrl?: string;
  warehouseNames: string[];
  onHandQty: number;
  waitInQty: number;
  inTransitQty: number;
  faultyQty: number;
  temporaryQty: number;
  totalQty: number;
  unitCostCny: number | null;
  costSource: "direct_price" | "warehouse_weighted_price" | "manual_supplement" | "missing";
  costSourceLabel: string;
  costBasis: "current_direct_price" | "effective_dated_warehouse_cost" | "effective_dated_manual_cost" | "missing" | string;
  costEffectiveDate: string;
  rateEffectiveDate: string;
  onHandValueCny: number;
  inTransitValueCny: number;
  totalValueCny: number;
  previousOnHandQty: number;
  previousValueCny: number;
  quantityChange: number;
  valueChangeCny: number;
  valueChangeRate: number | null;
};

export type InventoryValueMissingCost = {
  key: string;
  sku: string;
  country: string;
  countryKey: string;
  productName: string;
  onHandQty: number;
  warehouseNames: string[];
};

export type InventoryValuePayload = {
  ok: boolean;
  generatedAt: string;
  basis: "current_direct_price" | string;
  period: InventoryValuePeriod;
  filters: { warehouseId: string; country: string; keyword: string };
  permissions: { manageCosts: boolean };
  options: {
    warehouses: Array<{ value: string; label: string }>;
    countries: Array<{ value: string; label: string }>;
  };
  currentPeriod: { key: string; label: string; snapshotDate: string } | null;
  previousPeriod: { key: string; label: string; snapshotDate: string } | null;
  summary: {
    date: string;
    onHandQty: number;
    waitInQty: number;
    unvaluedOnHandQty: number;
    inTransitQty: number;
    faultyQty: number;
    temporaryQty: number;
    totalQty: number;
    coveredOnHandQty: number;
    onHandValueCny: number;
    inTransitValueCny: number;
    totalValueCny: number;
    missingCostSkuCount: number;
    costCoverageRate: number;
    previousOnHandValueCny: number;
    periodChangeCny: number;
    periodChangeRate: number | null;
  };
  timeline: Array<{
    key: string;
    label: string;
    snapshotDate: string;
    onHandValueCny: number;
    inTransitValueCny: number;
    onHandQty: number;
    costCoverageRate: number;
    missingCostSkuCount: number;
  }>;
  rows: InventoryValueRow[];
  missingCosts: InventoryValueMissingCost[];
  missingCostTotal?: number;
  supplementalCostCount: number;
};

export type InventoryDailyLedgerRow = {
  bizDate: string;
  timezone: string;
  warehouseId: string;
  warehouseName: string;
  sku: string;
  productName: string;
  openingQty: number;
  inboundQty: number;
  returnRestockQty: number;
  transferInQty: number;
  transferOutQty: number;
  orderOutboundQty: number;
  otherOutboundQty: number;
  adjustQty: number;
  closingQty: number;
  faultyQty: number;
  temporaryQty: number;
  inTransitQty: number;
  varianceQty: number;
  unitCostCny: number | null;
  inventoryValueCny: number;
  costBasis: string;
  costEffectiveDate: string;
  rateEffectiveDate: string;
  dataFlags: string[];
  updatedAt: string;
};

export type InventoryDailyLedgerPayload = {
  ok: boolean;
  generatedAt: string;
  filters: { from: string; to: string; warehouseId: string; sku: string };
  summary: {
    rowCount: number;
    openingQty: number;
    inboundQty: number;
    returnRestockQty: number;
    transferInQty: number;
    transferOutQty: number;
    orderOutboundQty: number;
    otherOutboundQty: number;
    adjustQty: number;
    closingQty: number;
    faultyQty: number;
    temporaryQty: number;
    inTransitQty: number;
    varianceQty: number;
    inventoryValueCny: number;
  };
  rows: InventoryDailyLedgerRow[];
};

export type WarehouseExportPayload = {
  ok: boolean;
  version: number;
  exportedAt: string;
  warehouses: Array<WarehouseConnection & {
    credentials?: {
      appKey?: string;
      appSecret?: string;
      clientId?: string;
      clientSecret?: string;
      token?: string;
    };
  }>;
};

export type MovementItem = {
  id: string;
  sku: string;
  countrySku?: string;
  name: string;
  brand: string;
  category: string;
  country: string;
  unit: string;
  imageUrl?: string;
  availableQty: number;
  lockedQty: number;
  inTransitQty: number;
  totalQty: number;
  warehouseBreakdown: Array<{
    warehouseId: string;
    warehouseName: string;
    availableQty: number;
    lockedQty: number;
    inTransitQty: number;
    totalQty: number;
  }>;
  salesWarehouseBreakdown: Array<{
    warehouseId: string;
    warehouseName: string;
    sales3?: number;
    sales7?: number;
    sales15?: number;
    sales30?: number;
    sales60?: number;
    sales90: number;
    avgDaily3?: number;
    avgDaily7?: number;
    avgDaily30?: number;
    avgDaily90?: number;
    dailyWeighted?: number;
    trend30?: number[];
  }>;
  sales3: number;
  sales7: number;
  sales15: number;
  sales30: number;
  sales60: number;
  sales90: number;
  avgDaily3: number;
  avgDaily7: number;
  avgDaily30: number;
  avgDaily90: number;
  dailyWeighted: number;
  daysCover: number | null;
  leadDays: number;
  targetCoverDays: number;
  replenishQty: number;
  yesterdayOutboundQty?: number | null;
  yesterdayReservedQty?: number | null;
  yesterdayWarehouseBreakdown?: Array<{
    warehouseId: string;
    warehouseName: string;
    yesterdayOutboundQty: number | null;
    yesterdayReservedQty: number | null;
  }>;
  status: "缺货" | "补货预警" | "慢销" | "滞销" | "无动销数据" | "健康" | string;
  suggestion: string;
  identityScope?: string;
  riskOrderCoverage?: MovementRiskCoverage;
  dataCompleteness?: "complete" | "partial" | "waiting" | "incomplete" | string;
  estimatedStockoutDate?: string;
  calculation?: {
    ruleVersion: string;
    window: string;
    dailySalesBasis: number;
    formula: string;
    includesInTransit: boolean;
  };
  trend30: number[];
  source: "product" | "warehouse_only" | string;
  dataGap?: string;
};

export type MovementWarehouseDiagnostic = {
  warehouseId: string;
  warehouseName: string;
  country: string;
  providerId: string;
  providerName?: string;
  hasCredentials: boolean;
  inventoryRows: number;
  inventorySku: number;
  orderRows: number;
  recentOrderRows: number;
  matchedOrderRows: number;
  skuFallbackMatchedRows: number;
  unmatchedOrderRows: number;
  outOfWindowOrderRows: number;
  missingSkuOrderRows: number;
  orderSku: number;
  unmatchedSamples: Array<{ sku: string; country: string; shippedAt: string }>;
  missingSkuOrders?: Array<{
    orderId: string;
    orderNo: string;
    country: string;
    productName: string;
    goodsSkuId: string;
    quantity: number;
    shippedAt: string;
    createdAt: string;
    status: string;
  }>;
  unmatchedSkus?: Array<{
    sku: string;
    country: string;
    orderRows: number;
    quantity: number;
    firstShippedAt: string;
    lastShippedAt: string;
    sampleShippedAt: string;
  }>;
  outOfWindowSkus?: Array<{
    sku: string;
    country: string;
    orderRows: number;
    quantity: number;
    firstShippedAt: string;
    lastShippedAt: string;
    sampleShippedAt: string;
    minAgeDays: number | null;
    maxAgeDays: number | null;
  }>;
  ok: boolean;
  running: boolean;
  failed: boolean;
  skipped: boolean;
  message: string;
  orderApiTotal?: number;
  orderApiReadRows?: number;
  orderApiReadSkuRows?: number;
  orderApiPagesRead?: number;
  orderApiPageLimit?: number;
  orderApiReachedPageLimit?: boolean;
  reason: string;
  reasonLabel: string;
  severity?: "good" | "warning" | "danger" | string;
  actionTitle?: string;
  actionItems?: string[];
  latestOrderSyncJob?: {
    jobId: string;
    status: string;
    days: number;
    running: boolean;
    current: boolean;
    currentChunkLabel: string;
    totalChunks: number;
    completedChunks: number;
    failedChunks: number;
    orderCount: number;
    createdAt: string;
    startedAt: string;
    completedAt: string;
    lastMessage: string;
    failedChunkSamples: Array<{ from: string; to: string; message: string }>;
  } | null;
};

export type MovementRiskCoverage = "ready" | "cached" | "partial" | "missing";

export type ReviewKind = "conflict" | "missing" | "unmatched" | "date" | "catalog";
type Reviewer = { id: string; name: string };
type ReviewChange = {
  owner: Reviewer | null; by: Reviewer; at: string; note: string;
  status: "pending" | "working" | "done";
  evidence: { quantity: number; lines: number; latest: string; sample: string; markets: string[] };
};
export type ReviewRow = {
  key: string;
  task: Partial<Omit<ReviewChange, "status">> & {
    version: number; status: ReviewChange["status"] | "changed"; history: ReviewChange[];
  };
  kind: ReviewKind; sku: string; country: string; warehouse: string; warehouseId: string;
  lines: number; quantity: number; latest: string; sample: string; markets: string[];
};
export type ReviewPage = {
  team: { admin: boolean; me: string; members: Reviewer[] };
  progress: Record<ReviewRow["task"]["status"] | "mine" | "all", number>;
  snapshotId: string; rows: ReviewRow[]; total: number; page: number; pages: number;
  counts: Record<ReviewKind | "all", number>;
};
export type MovementPayload = {
  reviewCount?: number;
  snapshotId?: string;
  pagination?: {
    page: number; pages: number; pageSize: number; total: number; filtered: number; risks: number;
    countries: string[]; warehouses: Array<{ id: string; name: string }>;
  };
  attribution?: { unmatchedRows: number; unmatchedQty: number; countryConflicts: number; invalidDates: number };
  ok: boolean;
  generatedAt: string;
  orderSyncedAt: string;
  evidence?: {
    date: string;
    outboundAvailable: boolean;
    reservedAvailable: boolean;
    reservedSnapshotAt: string;
  };
  orderDataAvailable?: boolean;
  orderDataComplete?: boolean;
  warehouseCoverage?: Record<string, MovementRiskCoverage>;
  riskSnapshot?: { cached: boolean; refreshing: boolean };
  inventorySyncedAt: string;
  windows: number[];
  counts: {
    sku: number;
    stockout: number;
    replenish: number;
    slow: number;
    stagnant: number;
    noSalesData: number;
    warehouseOnly: number;
  };
  items: MovementItem[];
  orderSyncResults: Array<{
    warehouseId: string;
    ok: boolean;
    skipped: boolean;
    message: string;
    orderCount: number;
    hasCredentials?: boolean;
    backgroundRunning?: boolean;
    published?: boolean;
    usingPreviousSuccessfulData?: boolean;
    liveOrderCount?: number;
    lastSuccessfulAt?: string;
    orderApiTotal?: number;
    orderApiReadRows?: number;
    orderApiReadSkuRows?: number;
    orderApiPagesRead?: number;
    orderApiPageLimit?: number;
    orderApiReachedPageLimit?: boolean;
  }>;
  orderSyncJob?: OrderSyncJob | null;
  warehouseFreshness?: Array<{
    warehouseId: string;
    warehouseName: string;
    providerId: string;
    providerName: string;
    lastCompletedAt: string;
    orderCount: number;
    ok: boolean;
    running: boolean;
    failed: boolean;
    usingPreviousSuccessfulData?: boolean;
    message: string;
  }>;
  warehouseDiagnostics?: MovementWarehouseDiagnostic[];
  syncState?: {
    usingCachedOrders: boolean;
    lastCompletedAt: string;
    publishReady?: boolean;
    backgroundRunningWarehouses: Array<{ warehouseId: string; message: string; orderCount: number }>;
    failedWarehouses: Array<{ warehouseId: string; message: string; orderCount: number }>;
  };
};

export type MovementHistoryRow = {
  sku: string;
  countrySku?: string;
  productName: string;
  brand: string;
  category: string;
  country: string;
  warehouseId: string;
  warehouseName: string;
  availableQty: number;
  lockedQty: number;
  inTransitQty: number;
  totalQty: number;
  sales3: number;
  sales7: number;
  sales15: number;
  sales30: number;
  sales60: number;
  sales90: number;
  avgDaily3: number;
  avgDaily7: number;
  avgDaily30: number;
  avgDaily90: number;
  dailyWeighted: number;
  daysCover: number | null;
  leadDays: number;
  targetCoverDays: number;
  replenishQty: number;
  status: string;
  suggestion: string;
  source: string;
  dataGap?: string;
};

export type MovementHistorySnapshot = {
  captureId?: string;
  version?: number;
  status?: string;
  date: string;
  timezone: string;
  capturedAt: string;
  orderSyncedAt: string;
  inventorySyncedAt: string;
  reason: string;
  totals: {
    rowCount: number;
    warehouseCount: number;
    skuCount: number;
    availableQty: number;
    totalQty: number;
    sales3: number;
    sales7: number;
    sales30: number;
    sales90: number;
    stockout: number;
    replenish: number;
    slow: number;
    stagnant: number;
    noSalesData: number;
  };
  rows: MovementHistoryRow[];
};

export type MovementHistoryPayload = {
  ok: boolean;
  idempotentReplay?: boolean;
  capture?: MovementHistorySnapshot | null;
  updatedAt: string;
  lastSnapshotAt: string;
  databasePath?: string;
  timezone: string;
  timezones: string[];
  selectedDate: string;
  dates: Array<{
    date: string;
    timezone: string;
    capturedAt: string;
    rowCount: number;
    warehouseCount: number;
    skuCount: number;
    sales30: number;
    sales90: number;
  }>;
  snapshot: MovementHistorySnapshot | null;
  versions?: Array<{
    versionId: string;
    date: string;
    timezone: string;
    capturedAt: string;
    reason: string;
    orderSyncedAt: string;
    inventorySyncedAt: string;
    totals: MovementHistorySnapshot["totals"];
  }>;
  trend: Array<{
    date: string;
    capturedAt: string;
    sales7: number;
    sales30: number;
    sales90: number;
    availableQty: number;
    totalQty: number;
    riskSku: number;
    rowCount: number;
  }>;
  warehouseOptions: Array<{ warehouseId: string; warehouseName: string; country: string }>;
};

export type MovementComparisonPeriod = "week" | "month" | "quarter" | "year" | "custom";

export type MovementComparisonRow = {
  id: string;
  sku: string;
  countrySku: string;
  productName: string;
  brand: string;
  category: string;
  country: string;
  warehouseId: string;
  warehouseName: string;
  previousStatus: string;
  currentStatus: string;
  previousMovementClass: string;
  currentMovementClass: string;
  previousAvailableQty: number | null;
  currentAvailableQty: number | null;
  previousSales30: number | null;
  currentSales30: number | null;
  previousDaysCover: number | null;
  currentDaysCover: number | null;
  previousSnapshotDate: string;
  currentSnapshotDate: string;
  statusChanged: boolean;
  changeType: "worsened" | "improved" | "changed" | "unchanged" | "added" | "removed" | "unavailable" | string;
  changeLabel: string;
  openingOnHandQty: number | null;
  closingOnHandQty: number | null;
  outboundQty: number;
  expectedClosingQty: number | null;
  inventoryVarianceQty: number | null;
  inventoryVarianceRate: number | null;
  inventoryAnomaly: boolean;
  inventorySeverity: "danger" | "warning" | "uncertain" | "normal" | "unavailable" | string;
  inventoryReliable: boolean;
  inventoryExplanation: string;
  orderCoverage: {
    complete: boolean;
    coverageDays: number;
    coverageFrom: string;
    coverageTo: string;
    requestedFrom: string;
    requestedTo: string;
  };
};

export type MovementComparisonPayload = {
  ok: boolean;
  timezone: string;
  ranges: {
    period: MovementComparisonPeriod;
    anchorDate: string;
    current: { from: string; to: string; label: string };
    previous: { from: string; to: string; label: string };
  };
  filters: { warehouseId: string; sku: string };
  thresholds: { quantity: number; rate: number };
  currentSnapshot: { date: string; timezone: string; capturedAt: string; orderSyncedAt: string; inventorySyncedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
  previousSnapshot: { date: string; timezone: string; capturedAt: string; orderSyncedAt: string; inventorySyncedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
  dataCompleteness: {
    status: "ready" | "partial" | "missing";
    currentSnapshot: "ready" | "partial" | "missing";
    previousSnapshot: "ready" | "partial" | "missing";
  };
  comparisonAvailable: boolean;
  baselineAvailable: boolean;
  summary: {
    currentSku: number;
    previousSku: number;
    normal: number;
    slow: number;
    stagnant: number;
    supplyRisk: number;
    noData: number;
    changed: number;
    unchanged: number;
    improved: number;
    worsened: number;
    added: number;
    removed: number;
    inventoryAnomaly: number;
    inventoryUncertain: number;
    comparableRows: number;
    excludedCurrentRows: number;
  };
  inventorySummary: {
    openingOnHandQty: number;
    closingOnHandQty: number;
    currentOnHandQty: number;
    excludedCurrentOnHandQty: number;
    outboundQty: number;
    expectedClosingQty: number;
    varianceQty: number;
    matchedOrderRows: number;
    unmatchedOrderRows: number;
    unmatchedOutboundQty: number;
    orderCoverageComplete: boolean;
    orderSyncInProgress: boolean;
    ordersSyncedAt: string;
  };
  rows: MovementComparisonRow[];
};

export type OverseasReconciliationMetricDelta = {
  current: number;
  previous: number;
  change: number;
  rate: number | null;
};

export type OverseasReconciliationReturnFact = {
  id: string;
  source: "wms" | string;
  providerId: string;
  providerName: string;
  warehouseId: string;
  warehouseName: string;
  country: string;
  returnOrderNumber: string;
  originalOrderNumber: string;
  trackingNumber: string;
  multiPackage: boolean;
  sku: string;
  productName: string;
  shopName: string;
  status: string;
  statusLabel: string;
  returnQty: number;
  expectedQty: number;
  receivedQty: number;
  restockedQty: number;
  scrappedQty: number;
  pendingQty: number;
  badQty: number;
  handlingMethod: string;
  activityAt: string;
  activityDate: string;
  dispositionAt: string;
  dispositionDate: string;
  afterSalesTicketId: string;
  claimStatus: "matched" | "claimed" | "unclaimed" | "conflict" | string;
  claim: { ownerId: string; ownerName: string; claimedAt: string } | null;
};

export type OverseasReconciliationSkuRow = {
  warehouseId: string;
  warehouseName: string;
  country: string;
  sku: string;
  productName: string;
  openingInventoryQty: number;
  actualInventoryQty: number;
  theoreticalInventoryQty: number;
  varianceQty: number;
  varianceRate: number;
  differenceTone: "critical" | "warning" | "balanced" | string;
  inboundQty: number;
  outboundQty: number;
  transferInQty: number;
  transferOutQty: number;
  adjustmentQty: number;
  returnReceivedQty: number;
  restockedQty: number;
  scrappedQty: number;
  badQty: number;
  pendingReturnQty: number;
  returnQty: number;
  draftReturnQty: number;
  unreceivedReturnQty: number;
  damageRate: number;
  shopCount: number;
  returnFactCount: number;
  returnFactIds: string[];
  snapshotComparable: boolean;
};

export type OverseasReconciliationWarehouse = {
  warehouseId: string;
  warehouseName: string;
  country: string;
  providerId: string;
  openingInventoryQty: number;
  actualInventoryQty: number;
  theoreticalInventoryQty: number;
  varianceQty: number;
  varianceRate: number;
  differenceTone: "critical" | "warning" | "balanced" | string;
  inboundQty: number;
  outboundQty: number;
  transferInQty: number;
  transferOutQty: number;
  adjustmentQty: number;
  returnQty: number;
  returnReceivedQty: number;
  restockedQty: number;
  scrappedQty: number;
  badQty: number;
  pendingReturnQty: number;
  inTransitReturnQty: number;
  draftReturnQty: number;
  unreceivedReturnQty: number;
  damageRate: number;
  inboundInTransitQty: number;
  unclaimedReturnCount: number;
  unclaimedReturnQty: number;
  skuCount: number;
  anomalySkuCount: number;
  returnFactCount: number;
  skuRows: OverseasReconciliationSkuRow[];
  coverage: Record<string, "ready" | "partial" | "missing" | string>;
  comparison: Record<"actualInventoryQty" | "varianceQty" | "returnQty" | "restockedQty" | "scrappedQty", OverseasReconciliationMetricDelta>;
};

export type OverseasReconciliationSummary = {
  openingInventoryQty: number;
  actualInventoryQty: number;
  theoreticalInventoryQty: number;
  varianceQty: number;
  inboundQty: number;
  outboundQty: number;
  transferInQty: number;
  transferOutQty: number;
  adjustmentQty: number;
  returnQty: number;
  returnReceivedQty: number;
  inTransitReturnQty: number;
  draftReturnQty: number;
  unreceivedReturnQty: number;
  pendingReturnQty: number;
  restockedQty: number;
  scrappedQty: number;
  badQty: number;
  damageRate: number;
  inboundInTransitQty: number;
  unclaimedReturnCount: number;
  unclaimedReturnQty: number;
  matchedReturnQty: number;
  afterSalesCoverageRate: number | null;
  recordedWithoutWmsCount: number;
  recordedWithoutWmsQty: number;
  warehouseCount: number;
  anomalyWarehouseCount: number;
  anomalySkuCount: number;
};

export type OverseasReconciliationRanking = {
  sku?: string;
  productName?: string;
  shopName?: string;
  warehouseId?: string;
  warehouseName?: string;
  returnQty: number;
  receivedQty: number;
  restockedQty: number;
  scrappedQty: number;
  badQty: number;
  pendingQty: number;
  inTransitQty: number;
  draftQty: number;
  unreceivedQty: number;
  damageRate: number;
  factCount: number;
  warehouseCount: number;
  shopCount: number;
  skuCount: number;
  previousReturnQty: number;
  changeQty: number;
  changeRate: number | null;
};

export type OverseasInventoryReconciliationPayload = {
  ok: boolean;
  scope: "overseas";
  generatedAt: string;
  timezone: string;
  dateBasis: {
    timezone: string;
    businessDate: string;
    activityDate: string;
    dispositionDate: string;
  };
  dataWindow: {
    requested: { from: string; to: string; label?: string };
    actual: { from: string; to: string };
    status: "complete" | "partial" | string;
    complete: boolean;
    lastSyncedAt: string;
    missingSources: Array<{ source: string; status: string }>;
  };
  ranges: {
    period: MovementComparisonPeriod;
    anchorDate: string;
    current: { from: string; to: string; label: string };
    previous: { from: string; to: string; label: string };
  };
  filters: { period: MovementComparisonPeriod; anchorDate: string; from: string; to: string };
  summary: OverseasReconciliationSummary;
  comparison: {
    summary: Record<keyof OverseasReconciliationSummary, OverseasReconciliationMetricDelta>;
    previousSummary: OverseasReconciliationSummary;
  };
  snapshots: {
    opening: { date: string; capturedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
    closing: { date: string; capturedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
    previousOpening: { date: string; capturedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
    previousClosing: { date: string; capturedAt: string; requestedDate: string; boundaryMatch: boolean; gapDays: number | null } | null;
  };
  warehouses: OverseasReconciliationWarehouse[];
  returnFacts: OverseasReconciliationReturnFact[];
  ticketOnlyReturns: Array<{
    id: string;
    source: string;
    ticketId: string;
    warehouseId: string;
    warehouseName: string;
    originalOrderNumber: string;
    shopName: string;
    status: string;
    statusLabel: string;
    expectedQty: number;
    activityAt: string;
    activityDate: string;
  }>;
  rankings: {
    skus: OverseasReconciliationRanking[];
    shops: OverseasReconciliationRanking[];
    warehouses: OverseasReconciliationRanking[];
  };
  outboundOrderReconciliation: {
    coverage: "complete" | "scoped_to_wms" | "unavailable" | string;
    summary: {
      platformOrderCount: number;
      wmsOrderCount: number;
      expectedQty: number;
      shippedQty: number;
      matchedOrderCount: number;
      missingWmsOrderCount: number;
      missingWmsQty: number;
      wmsOnlyOrderCount: number;
      wmsOnlyQty: number;
      quantityMismatchOrderCount: number;
      quantityMismatchQty: number;
    };
    rows: Array<{
      orderNumber: string;
      status: "matched" | "missing_wms" | "wms_only" | "quantity_mismatch" | string;
      expectedQty: number;
      shippedQty: number;
      varianceQty: number;
      platform: string;
      shopId: string;
      shopName: string;
      warehouseId: string;
      warehouseName: string;
      orderAmount: number;
      skus: string[];
      wmsDocuments: string[];
    }>;
  };
  sources: Record<string, {
    status: "ready" | "partial" | "missing" | string;
    syncedAt: string;
    snapshotDate?: string;
    requestedSnapshotDate?: string;
    gapDays?: number | null;
    stale?: boolean;
    ageHours?: number | null;
    coverageFrom?: string;
    coverageTo?: string;
    message?: string;
    errors?: Array<{ warehouseId?: string; warehouseName?: string; message?: string }>;
  }>;
};

export type OrderSyncJob = {
  id: string;
  status: "queued" | "running" | "completed" | "partial" | "failed" | string;
  days: number;
  warehouseIds: string[];
  chunkDays: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  currentWarehouseId?: string;
  currentWarehouseName?: string;
  currentChunkLabel?: string;
  totalChunks: number;
  completedChunks: number;
  totalOrders: number;
  failedChunks: number;
  progressPercent?: number;
  message?: string;
  results?: Array<{
    warehouseId: string;
    warehouseName: string;
    ok: boolean;
    skipped: boolean;
    message: string;
    orderCount: number;
    failedChunks: number;
    completedAt: string;
    orderApiTotal?: number;
    orderApiReadRows?: number;
    orderApiReadSkuRows?: number;
    orderApiPagesRead?: number;
    orderApiPageLimit?: number;
    orderApiReachedPageLimit?: boolean;
  }>;
  chunks?: Array<{
    warehouseId: string;
    warehouseName: string;
    from: string;
    to: string;
    status: string;
    orderCount: number;
    message: string;
    startedAt?: string;
    completedAt?: string;
    orderApiTotal?: number;
    orderApiReadRows?: number;
    orderApiReadSkuRows?: number;
    orderApiPagesRead?: number;
    orderApiPageLimit?: number;
    orderApiReachedPageLimit?: boolean;
  }>;
};

type OrderAmounts = {
  salesAmount: number | null;
  currency?: string;
  amountsByCurrency?: Array<{ currency: string; amount: number }>;
  excludedLines?: number;
};

export type OrderAnalysisPayload = {
  ok: boolean;
  generatedAt: string;
  syncedAt: string;
  scope: "russia" | "shenniu" | "all" | string;
  syncState?: {
    running: boolean;
    complete: boolean;
    lastCompletedAt: string;
    incompleteWarehouses: Array<{ warehouseId: string; warehouseName: string; reason?: "zero_orders" | "incomplete_sync" }>;
  };
  filters: {
    dateFrom: string;
    dateTo: string;
    country: string;
    warehouseId: string;
    platform: string;
    shopName: string;
    projectGroup: string;
    providerId: string;
    keyword: string;
  };
  counts: OrderAmounts & {
    orderCount: number;
    orderLines: number;
    quantity: number;
    skuCount: number;
    shopCount: number;
    projectGroupCount: number;
    platformCount: number;
    unrecognizedShopRows: number;
    cancelledOrderCount: number;
    returnedOrderCount: number;
    exceptionOrderCount: number;
  };
  options: {
    countries: Array<{ value: string; label: string }>;
    warehouses: Array<{ warehouseId: string; warehouseName: string; country: string }>;
    platforms: Array<{ value: string; label: string }>;
    shops: Array<{ value: string; label: string; alias?: string; rawName?: string }>;
    projectGroups: Array<{ value: string; label: string }>;
  };
  daily: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  byShop: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  byProduct: Array<OrderAmounts & { key: string; sku: string; productName: string; imageUrl: string; orderCount: number; orderLines: number; quantity: number; shopCount: number; platformCount: number }>;
  byProjectGroup: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  byPlatform: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  byWarehouse: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  byCountry: Array<OrderAmounts & { key: string; orderCount: number; orderLines: number; quantity: number; skuCount: number }>;
  recentOrders?: Array<{
    orderId: string;
    orderNo: string;
    externalOrderNo: string;
    date: string;
    shippedAt: string;
    createdAt: string;
    country: string;
    warehouseId: string;
    warehouseName: string;
    platform: string;
    shopName: string;
    rawShopName: string;
    shopAlias: string;
    projectGroup: string;
    sku: string;
    productName: string;
    productDisplayName: string;
    imageUrl: string;
    quantity: number;
    salesAmount: number | null;
    currency: string;
    status: string;
  }>;
};

export type PerformanceAmount = {
  currency: string;
  amount: number;
  rateToCny?: number;
  rateEffectiveDate?: string;
};

export type PerformanceContributionRow = {
  revenueCoveredLines?: number;
  costCoveredLines?: number;
  profitCoveredLines?: number;
  contributionCoveredLines?: number;
  key: string;
  sku?: string;
  productName?: string;
  brand?: string;
  category?: string;
  imageUrl?: string;
  orderCount: number;
  orderLines: number;
  quantity: number;
  amountsByCurrency?: PerformanceAmount[];
  salesCny?: number;
  profitSalesCny?: number;
  profitProductCostCny?: number;
  profitPackagingFeeCny?: number;
  profitCogsCny?: number;
  productCostCny?: number;
  packagingFeeCny?: number;
  cogsCny?: number;
  commissionFeeCny?: number;
  logisticsFeeCny?: number;
  operatingCostCny?: number;
  estimatedProfitCny?: number;
  contributionSalesCny?: number;
  contributionOperatingCostCny?: number;
  contributionProfitCny?: number;
  grossMargin?: number;
  contributionMargin?: number;
  contributionRate?: number;
  revenueCoverageRate?: number;
  costCoverageRate?: number;
  productCostCoverageRate?: number;
  packagingCoverageRate?: number;
  profitCoverageRate?: number;
  contributionCoverageRate?: number;
  shopCount: number;
  platformCount: number;
  warehouseCount: number;
  skuCount: number;
  unitCostCny?: number;
  unitCostOriginal?: number;
  costCurrency?: string;
  costRateToCny?: number;
  costRateEffectiveDate?: string;
  costSource?: string;
  costCountry?: string;
  costEffectiveAt?: string;
  futureCostFallback?: boolean;
  date?: string;
};

export type ObservationGrade = "A"|"B"|"C"|"D";
export type ShopObservation = {
  mode:"observe"; version:string; at:number;
  daily:{date:string; samples:number; resolved:number; conflicts:number}[];
  items:{title:string; key:string; source:string; grade:ObservationGrade; risk:number; count:number;
    first?:number; last?:number; reasons:string[]; evidence:{name:string;points:number}[]}[];
};
export const readShopObservation=(signal:AbortSignal)=>requestJson<ShopObservation>("/api/shop-observation",{signal});

export type RepairAction = "confirm" | "undo" | "restore";
export type RepairTarget = { id:string; kind:"erp"|"purple"|"rename"|"history"; subject:string; target:string; key:string };
export type RepairList = {
  proposals: (RepairTarget & { scope:string; level:"高"|"中"|"线索"; reasons:string[] })[];
  history: (RepairTarget & { batch:string; action:RepairAction; next?:"undo"|"restore"; actor:string; at:string })[];
};
export const applyRepairs = (action:RepairAction, ids:string[]) =>
  requestJson<{count:number}>("/api/shop-repairs",{method:"POST",body:JSON.stringify({action,ids})});

export type ShopIssue = {
  env?: string;
  id: string; version: string; type: "missing" | "duplicate" | "stale" | "migration";
  title: string; reason: string; details: string[]; keys: string[];
  review?: {done: boolean; actor: string; at: string; note: string};
};
export type ShopReview = {action: "review" | "reopen"; note: string; items: {id: string; version: string}[]};
export type ShopTask={id:string;title:string;key:string;issues:ShopIssue[];suggestions:RepairList["proposals"]};
export function shopGovernance(offset: number, q: string, signal?: AbortSignal, command?: ShopReview,workspace="tasks") {
  return requestJson<{tasks?:ShopTask[]; reversible?:RepairList["history"]; events: {id: string; at: string; actor: string; action: string;
    subject: string; before: string; after: string; note: string}[]; total: number}>(
    "/api/shop-governance?" + new URLSearchParams({offset: String(offset), q, workspace}),
    {signal, ...(command && {method: "POST", body: JSON.stringify(command)})});
}

export type ShopIdentity = {
  id: string; code: string; key: string; name: string; names: string[]; sources: string[];
  project: string; owner: string; country: string; platform: string;
  status: "history" | "restricted" | "manual" | "auto" | "pending" | "excluded" | "stale";
  erpId?: string; erpName?: string; manualId?: string;
  collector?: {count: number; verifiedAt: string; platformId: boolean};
};

export function fetchShopIdentities(signal: AbortSignal) {
  return requestJson<{rows: ShopIdentity[]; showHistory: boolean; external: boolean}>("/api/shop-identities", {signal});
}

export type ShopDirectoryProfile = {
  key: string;
  rawName: string;
  displayName: string;
  alias: string;
  aliasSource: "manual" | "miaoshou" | "wms" | string;
  platform: string;
  country: string;
  warehouseIds: string[];
  orderLines: number;
  latestOrderAt: string;
  projectGroup: string;
  projectGroupSource: "manual" | "inferred" | "unassigned" | string;
  ownerId: string;
  ownerName: string;
  viewerIds: string[];
  viewerNames: string[];
  shopUrl: string;
  miaoshouShopId: string;
  miaoshouShopName: string;
  miaoshouAlias: string;
  miaoshouMatched: boolean;
  miaoshouMatchSource?: "manual" | "manual_none" | "auto" | "none" | string;
  miaoshouBindingStale?: boolean;
  miaoshouSuggestedShopId?: string;
};

export type MiaoshouDirectoryShopOption = { shopId: string; platform: string; site: string; name: string; platformShopName: string };

export type ShopDirectoryPayload = {
  shops: ShopDirectoryProfile[];
  projectGroups: string[];
  projectGroupTeams: Array<{ name: string; leaderIds: string[]; memberIds: string[]; inheritUnassignedShops: boolean; updatedAt: string; updatedBy: string }>;
  miaoshouShopCount: number;
  matchedShopCount: number;
  unmatchedShopCount: number;
  ownerCount: number;
  unassignedOwnerCount: number;
  miaoshouSyncedAt: string;
  canManage: boolean;
  canManageOwnGroup: boolean;
  managedGroups: string[];
  scope?: {
    mode: "all" | "scoped" | string;
    visibleShopCount: number;
    ownedShopCount: number;
    sharedShopCount: number;
    teams: string[];
    leaderGroups: string[];
  };
  miaoshouShops?: MiaoshouDirectoryShopOption[];
};

export type PerformancePackagingFeeRule = {
  countryKey: string;
  countryName: string;
  mode: "tiered" | "flat";
  baseFeeCny: number;
  includedQuantity: number;
  additionalFeePerItemCny: number;
  enabled: boolean;
};

export type MiaoshouListingValidation = {
  blocking: string[];
  warnings: string[];
};

export type MiaoshouListingImageBrief = {
  id: string;
  slot: string;
  title: string;
  purpose: string;
  prompt: string;
  negativePrompt: string;
  imageUrl: string;
};

export type MiaoshouShopOption = {
  shopId: string;
  platform: string;
  site: string;
  name: string;
};

export type MiaoshouCategoryOption = {
  cid: string;
  aid: string;
  fid: string;
  name: string;
  nameChinese: string;
  path: string;
  pathChinese: string;
  disabled: boolean;
  leaf: boolean;
};

export type MiaoshouPlatformAttributeValue = {
  id: string;
  name: string;
};

export type MiaoshouPlatformAttribute = {
  attrId: string;
  name: string;
  alias: string;
  type: string;
  mandatory: boolean;
  multiple: boolean;
  customized: boolean;
  values: MiaoshouPlatformAttributeValue[];
};

export type MiaoshouSelectedAttribute = {
  attrId: string;
  name: string;
  valueId: string;
  valueName: string;
  customValue: string;
};

export type MiaoshouCategoryMetadata = {
  productAttributes: MiaoshouPlatformAttribute[];
  saleAttributes: MiaoshouPlatformAttribute[];
  certifications: Array<{ id: string; name: string; required: boolean }>;
  requirements: {
    packageDimensions: boolean;
    sizeChart: boolean;
    epr: boolean;
    responsiblePerson: boolean;
    manufacturer: boolean;
  };
};

export type MiaoshouOrderAliasResult = {
  orderNumber: string;
  shopAlias: string;
  platformShopName: string;
  platform: string;
  site: string;
  shopId: string;
  status: "matched" | "unmatched" | "ambiguous" | "alias_missing" | "shop_missing" | "query_failed" | "invalid" | string;
  source: "local_cache" | "miaoshou_live" | string;
  note: string;
};

export type MiaoshouOrderAliasMatchPayload = {
  ok: boolean;
  queryComplete: boolean;
  message: string;
  counts: {
    total: number;
    matched: number;
    unmatched: number;
    needsReview: number;
    cacheHits: number;
    liveHits: number;
  };
  results: MiaoshouOrderAliasResult[];
};

export type MiaoshouOrderAliasJob = {
  id: string;
  type: "miaoshou_order_alias";
  sourceName: string;
  status: "queued" | "running" | "verifying" | "completed" | "completed_with_warnings" | "failed" | string;
  stage: string;
  message: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string;
  completedAt: string;
  total: number;
  rowCount: number;
  processed: number;
  progressPercent: number;
  verificationTotal: number;
  verificationCompleted: number;
  directoryWarning: string;
  downloadReady: boolean;
  counts: {
    total: number;
    processed: number;
    matched: number;
    unmatched: number;
    needsReview: number;
    cacheHits: number;
    liveHits: number;
  };
  rowCounts: {
    total: number;
    matched: number;
    needsReview: number;
  };
};

export type MiaoshouOrderAliasJobDetail = {
  ok: boolean;
  job: MiaoshouOrderAliasJob;
  previewRows: Array<{
    rowNumber: number;
    orderNumber: string;
    result: MiaoshouOrderAliasResult;
  }>;
  previewLimit: number;
};

export type AfterSalesAttachment = {
  id: string;
  kind: "evidence" | "label";
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
  uploadedAt: string;
  uploadedBy: string;
};

export type WarehouseTicketAttachment = Omit<AfterSalesAttachment, "kind">;

export type NotificationDeliveryOutcome = {
  status: "sent" | "failed" | "skipped" | string;
  robotCount: number;
  failedCount: number;
  message: string;
  routeLabel?: string;
  teamId?: string;
  fallback?: boolean;
  mentionedCount?: number;
};

export type NotificationRouteSnapshot = {
  teamId: string;
  teamName: string;
  submitterUserId: string;
  submitterName: string;
  submitterWecomUserId: string;
  mentionSubmitter: boolean;
  resolvedAt: string;
};

export type WarehouseNotificationTeamsPayload = {
  ok: boolean;
  teams: Array<{ id: string; name: string }>;
  defaultTeamId: string;
  fallbackLabel: string;
};

export type WarehouseTicket = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  country: string;
  category: string;
  priority: "normal" | "urgent";
  relatedOrderNumber: string;
  title: string;
  description: string;
  attachments: WarehouseTicketAttachment[];
  status: "pending_warehouse" | "processing" | "resolved" | "cancelled" | string;
  warehouseRemark: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  createdById: string;
  acceptedAt: string;
  resolvedAt: string;
  notificationRoute?: NotificationRouteSnapshot | null;
  timeline: Array<{ id: string; type: string; label: string; note: string; actor: string; createdAt: string }>;
  notifications?: Array<{ id: string; eventType: string; target: string; status: string; robotCount: number; failedCount: number; message: string; routeLabel?: string; teamId?: string; fallback?: boolean; mentionedCount?: number; createdAt: string }>;
};

export type WarehouseTicketPayload = {
  ok: boolean;
  updatedAt: string;
  summary: { total: number; open: number; pendingWarehouse: number; processing: number; resolved: number; urgent: number };
  tickets: WarehouseTicket[];
  warehouseOptions: Array<{ id: string; name: string; country: string }>;
};

export type WarehouseReturnQueryType = "platform_order" | "return_order" | "tracking";

export type WarehouseReturnItem = {
  id: string;
  sku: string;
  productName: string;
  imageUrl: string;
  expectedQty: number;
  receivedQty: number;
  restockedQty: number;
  scrappedQty: number;
  goodQty: number;
  badQty: number;
  pendingQty: number;
  handlingMethod: string;
};

export type WarehouseReturnOrder = {
  id: string;
  providerId: string;
  providerName: string;
  warehouseId: string;
  warehouseName: string;
  country: string;
  returnOrderNumber: string;
  originalOrderNumber: string;
  trackingNumber: string;
  logisticsCompany: string;
  status: "in_transit" | "received_pending" | "processing" | "restocked" | "scrapped" | "mixed" | "exception" | "cancelled" | string;
  statusLabel: string;
  providerStatus: string;
  createdAt: string;
  submittedAt: string;
  signedAt: string;
  completedAt: string;
  updatedAt: string;
  items: WarehouseReturnItem[];
};

export type WarehouseReturnQueryPayload = {
  ok: boolean;
  needsInput: boolean;
  complete: boolean;
  requiredFields: Array<"warehouseId" | "dateRange" | string>;
  message: string;
  queriedAt: string;
  query: {
    value: string;
    type: WarehouseReturnQueryType;
    warehouseId: string;
    dateFrom: string;
    dateTo: string;
    dateRangeMode?: "automatic" | "manual" | "none" | string;
  };
  warehouseOptions: Array<{ id: string; name: string; country: string; providerId: string; providerName: string }>;
  source: { id: string; name: string; country: string; providerId: string; providerName: string } | null;
  method?: "targeted" | "bounded_scan" | string;
  pagesRead?: number;
  orders: WarehouseReturnOrder[];
};

export type AfterSalesCustomer = {
  name: string;
  phone: string;
  country: string;
  province: string;
  city: string;
  district: string;
  address: string;
  postalCode: string;
  recipientInfo: string;
};

export type AfterSalesItem = {
  sku: string;
  productName: string;
  imageUrl: string;
  orderedQty: number;
  affectedQty: number;
  unitCostCny: number;
  costSource: string;
  costMissing: boolean;
};

export type AfterSalesReissueItem = {
  sku: string;
  productName: string;
  imageUrl: string;
  quantity: number;
  unitCostCny: number;
  costSource: string;
  costMissing: boolean;
};

export type AfterSalesProductOption = Omit<AfterSalesReissueItem, "quantity"> & {
  brand: string;
  category: string;
  country: string;
};

export type AfterSalesOperationFee = {
  status: "pending" | "confirmed";
  reason?: string;
  amountCny: number | null;
  referenceNo?: string;
  orderNo?: string;
  warehouseId?: string;
  source?: string;
};

export type AfterSalesTicket = {
  operationFee?: AfterSalesOperationFee;
  silentBackfill?: boolean;
  wrongItems?: Array<{ sku: string; productName: string; unitCostCny: number; affectedQty: number }>;
  id: string;
  originalOrderNumber: string;
  orderIdentity: string;
  platform: string;
  site: string;
  shopId: string;
  shopAlias: string;
  platformShopName: string;
  warehouseId: string;
  warehouseName: string;
  orderStartedAt: string;
  orderSyncedAt: string;
  customer?: AfterSalesCustomer;
  customerSummary?: { configured: boolean; country: string };
  originalItems: AfterSalesItem[];
  reissueItems: AfterSalesReissueItem[];
  primaryReason: string;
  primaryReasonCode?: string;
  secondaryReason: string;
  secondaryReasonCode?: string;
  responsibility: {
    party: "warehouse" | "supplier_quality" | "logistics" | "operations" | "pending_review" | string;
    label: string;
    ruleCode: string;
    overridden: boolean;
    overrideReason: string;
  };
  needsReissue: boolean;
  evidence: AfterSalesAttachment[];
  labelUploads: AfterSalesAttachment[];
  operatorRemark: string;
  warehouseRemark: string;
  rejectionReason?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionHistory?: Array<{ reason: string; rejectedAt: string; rejectedBy: string }>;
  adjustmentReason: string;
  packagingFeeCny: number;
  money: {
    productCostCny: number;
    packagingFeeWaiverCny: number;
    additionalLiabilityCny: number;
    customerRecoveryCny: number;
    totalWarehouseLiabilityCny: number;
    currency: "CNY";
    missingCostSkus: string[];
  };
  status: "pending_warehouse" | "processing" | "awaiting_reshipment" | "rejected" | "shipped" | "completed" | "cancelled" | string;
  createdAt: string;
  createdBy: string;
  createdById: string;
  updatedAt: string;
  completedAt: string;
  cancelledFromStatus?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  activatedAt?: string;
  activatedBy?: string;
  notificationRoute?: NotificationRouteSnapshot | null;
  notifications?: Array<{
    id: string;
    eventType: string;
    target: "warehouse" | "operations" | string;
    status: "sent" | "failed" | "skipped" | string;
    robotCount: number;
    failedCount: number;
    message: string;
    routeLabel?: string;
    teamId?: string;
    fallback?: boolean;
    mentionedCount?: number;
    createdAt: string;
  }>;
  timeline: Array<{
    id: string;
    type: string;
    label: string;
    note: string;
    actor: string;
    createdAt: string;
  }>;
};

export type AfterSalesPayload = {
  ok: boolean;
  updatedAt: string;
  summary: {
    total: number;
    open: number;
    pendingWarehouse: number;
    processing: number;
    awaitingReshipment: number;
    rejected: number;
    warehouseLiabilityCny: number;
    pendingWriteoffCny: number;
    writtenOffCny: number;
    writtenOffThisMonthCny: number;
    disputedCny: number;
  };
  tickets: AfterSalesTicket[];
};

export type WarehouseLiabilitySettlementStatus = "pending_writeoff" | "partially_written_off" | "written_off" | "disputed" | "source_voided" | string;

export type WarehouseLiabilityItem = {
  id: string;
  sourceType: "after_sales" | string;
  sourceId: string;
  sourceNo: string;
  sourceStatus: string;
  warehouseId: string;
  warehouseName: string;
  occurredAt: string;
  originalOrderNumber: string;
  reason: string;
  skuSummary: string;
  currency: "CNY" | string;
  originalAmountCny: number;
  writtenOffCny: number;
  outstandingCny: number;
  settlementStatus: WarehouseLiabilitySettlementStatus;
  createdBy: string;
};

export type WarehouseLiabilitySettlementBatch = {
  id: string;
  status: "draft" | "posted" | "reversed" | string;
  warehouseId: string;
  warehouseName: string;
  currency: "CNY" | string;
  totalAmountCny: number;
  settlementDate: string;
  method: string;
  methodLabel: string;
  voucherNo: string;
  voucherAttachmentIds: string[];
  voucherAttachments: AfterSalesAttachment[];
  note: string;
  createdAt: string;
  createdBy: string;
  postedAt: string;
  postedBy: string;
  reversal?: { id: string; reason: string; amountCny: number; reversedAt: string; reversedBy: string } | null;
  lines: Array<{
    id: string;
    sourceType: string;
    sourceId: string;
    sourceNo: string;
    originalOrderNumber: string;
    warehouseId: string;
    warehouseName: string;
    occurredAt: string;
    reason: string;
    skuSummary: string;
    originalAmountCny: number;
    previouslyWrittenOffCny: number;
    outstandingBeforeCny: number;
    amountCny: number;
  }>;
};

export type WarehouseLiabilityPayload = {
  ok: boolean;
  updatedAt: string;
  summary: {
    totalOriginalCny: number;
    pendingWriteoffCny: number;
    writtenOffCny: number;
    writtenOffThisMonthCny: number;
    disputedCny: number;
    overdueCny: number;
    pendingCount: number;
    writtenOffCount: number;
  };
  items: WarehouseLiabilityItem[];
  batches: WarehouseLiabilitySettlementBatch[];
  warehouses: Array<{ id: string; name: string }>;
  settlementMethods: Array<{ value: string; label: string }>;
};

export type AfterSalesOrderSyncPayload = {
  ok: boolean;
  source: "miaoshou_live" | "local_cache" | string;
  warning: string;
  order: {
    orderNumber: string;
    orderIdentity: string;
    platform: string;
    site: string;
    shopId: string;
    shopAlias: string;
    platformShopName: string;
    orderStartedAt: string;
    customer: AfterSalesCustomer;
    items: AfterSalesItem[];
    packagingFeeCny: number | null;
    operationFee?: AfterSalesOperationFee;
    warehouseId?: string;
    warehouseName?: string;
    warehouseOptions: Array<{ id: string; name: string; country: string }>;
    existingTickets: AfterSalesTicket[];
  };
};

export type AfterSalesDraft = {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdById: string;
  createdBy: string;
  orderNumber: string;
  order: AfterSalesOrderSyncPayload["order"] | null;
  customer: AfterSalesCustomer;
  warehouseId: string;
  warehouseName: string;
  notificationTeamId: string;
  originalItems: AfterSalesItem[];
  reissueItems: AfterSalesReissueItem[];
  primaryReason: string;
  secondaryReason: string;
  needsReissue: boolean;
  evidence: AfterSalesAttachment[];
  operatorRemark: string;
  additionalLiabilityCny: number;
  customerRecoveryCny: number;
  adjustmentReason: string;
};

export type MiaoshouPlatformReadiness = {
  blocking: string[];
  warnings: string[];
  ready: boolean;
  completed: number;
  total: number;
};

export type OzonStoreAccess = "admin" | "owner" | "collaborator" | "none";

export type OzonStore = {
  id: string;
  name: string;
  clientId: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  enabled: boolean;
  ownerId: string;
  ownerName: string;
  collaboratorIds: string[];
  accessRole: OzonStoreAccess;
  canManageCredentials: boolean;
  companyName: string;
  connectedAt: string;
  lastTestedAt: string;
  lastSyncedAt: string;
  lastError: string;
  ozonWarehouses: Array<{ id: string; name: string; status: string; isRfbs: boolean }>;
};

export type OzonWarehouseRoute = {
  storeId: string;
  ozonWarehouseId: string;
  ozonWarehouseName: string;
  warehouseConnectionId: string;
  platformShop: string;
  wmsWarehouseCode: string;
  shippingMethod: string;
  recipient?: {
    countryCode: string;
    province: string;
    city: string;
    district: string;
    address1: string;
    address2: string;
    zipcode: string;
    name: string;
    phone: string;
    email: string;
  };
  updatedAt: string;
  updatedBy: string;
};

export type OzonSkuMapping = {
  storeId: string;
  warehouseConnectionId: string;
  offerId: string;
  ozonSku: string;
  productName: string;
  wmsSku: string;
  updatedAt: string;
  updatedBy: string;
};

export type OzonScheduleRule = {
  id: string;
  storeId: string;
  ozonWarehouseId: string;
  name: string;
  timezone: "Asia/Shanghai";
  weekdays: number[];
  cutoffTimes: string[];
  enabled: boolean;
  lastGeneratedAt: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
};

export type OzonScheduleBatch = {
  id: string;
  ruleId: string;
  storeId: string;
  ozonWarehouseId: string;
  scheduledFor: string;
  status: "draft" | "confirmed" | string;
  orderNumbers: string[];
  confirmedOrderNumbers: string[];
  exclusions: Array<{ postingNumber: string; reasons: string[] }>;
  createdAt: string;
  createdBy: string;
  confirmedAt: string;
  confirmedBy: string;
  updatedAt: string;
};

export type OzonTaskEvent = {
  id: string;
  storeId: string;
  postingNumber: string;
  stage: string;
  level: "info" | "warning" | "error" | "success";
  code: string;
  message: string;
  actor: string;
  at: string;
  updatedAt: string;
};

export type OzonOrder = {
  id: string;
  storeId: string;
  storeName: string;
  postingNumber: string;
  orderId: string;
  orderNumber: string;
  status: string;
  substatus: string;
  deliverySchema: string;
  ozonWarehouseId: string;
  ozonWarehouseName: string;
  shipmentAt: string;
  createdAt: string;
  syncedAt: string;
  trackingNumber: string;
  destinationPlaceName: string;
  currency: string;
  saleAmount: number;
  targetWarehouseId: string;
  targetWarehouseName: string;
  platformShop: string;
  wmsWarehouseCode: string;
  shippingMethod: string;
  workflowStage: "review" | "reconcile" | "history";
  workflowMessage: string;
  ready: boolean;
  reconcileReady: boolean;
  linked: boolean;
  inventoryChecked: boolean;
  issues: string[];
  products: Array<{
    offerId: string;
    ozonSku: string;
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    wmsSku: string;
    wmsSkuExists: boolean;
    availableQty: number;
    mapped: boolean;
  }>;
  schedule: null | { status: string; batchId: string; markedAt: string; markedBy: string };
  fulfillment: null | {
    stage: string;
    attempts: number;
    nextRetryAt: string;
    lastError: string;
    errorCode: string;
    failedStage: string;
    updatedAt: string;
    ozonRequestedAt: string;
    completedAt: string;
  };
  review: null | { status: string; note: string; reviewedAt: string; reviewedBy: string };
  push: null | { status: string; wmsOrderNo: string; duplicate: boolean; pushedAt: string; linkedAt: string; checkedAt: string; pushedBy: string; lastError: string; wmsStatus: string; platform: string; platformShop: string; warehouseCode: string; shippingMethod: string };
  timeline: Array<{ at: string; action: string; actor: string; note: string }>;
};

export type OzonPayload = {
  ok: boolean;
  updatedAt: string;
  automation: { autoShipEnabled: boolean; timezone: "Asia/Shanghai"; maxConcurrency: number };
  stores: OzonStore[];
  routes: OzonWarehouseRoute[];
  skuMappings: OzonSkuMapping[];
  scheduleRules: OzonScheduleRule[];
  scheduleBatches: OzonScheduleBatch[];
  taskEvents: OzonTaskEvent[];
  warehouses: Array<{ id: string; name: string; warehouseCode: string; status: string }>;
  products: Array<{ key: string; storeId: string; storeName: string; offerId: string; ozonSku: string; productName: string; orderCount: number }>;
  orders: OzonOrder[];
  summary: { stores: number; pending: number; ready: number; approved: number; pushed: number; blocked: number; draftBatches: number; processing: number; completed: number; exceptions: number };
};

export type MiaoshouListingDraft = {
  id: string;
  sku: string;
  sourceProductName: string;
  platform: string;
  site: string;
  language: string;
  title: string;
  description: string;
  keywords: string[];
  sellingPoints: string[];
  categoryHint: string;
  shopId: string;
  categoryId: string;
  categoryName: string;
  categoryPath: string;
  platformAttributes: MiaoshouSelectedAttribute[];
  categoryMetadataCheckedAt: string;
  warnings: string[];
  price: number | null;
  stock: number;
  weight: number | null;
  packageLength: number | null;
  packageWidth: number | null;
  packageHeight: number | null;
  barcode: string;
  imageUrls: string[];
  imageBriefs: MiaoshouListingImageBrief[];
  unavailableMediaCount: number;
  status: "draft" | "review_ready" | "pushing" | "pushed" | "failed" | "manual_check";
  commonCollectBoxDetailId: string;
  lastError: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  pushedAt: string;
  pushedBy: string;
  validation: MiaoshouListingValidation;
};

export type MiaoshouListingPayload = {
  ok: boolean;
  provider: "miaoshou";
  updatedAt: string;
  aiConfigured: boolean;
  aiModels: AiModelCatalogItem[];
  aiImageModels: AiModelCatalogItem[];
  selectedAiModel: string;
  selectedAiImageModel: string;
  defaults: { platform: string; site: string; language: string; priceCurrency: "CNY" };
  shops: MiaoshouShopOption[];
  drafts: MiaoshouListingDraft[];
};

export type MiaoshouListingDraftInput = {
  sku: string;
  model?: string;
  platform?: string;
  site?: string;
  language?: string;
  title?: string;
  description?: string;
  keywords?: string[];
  sellingPoints?: string[];
  categoryHint?: string;
  shopId?: string;
  categoryId?: string;
  categoryName?: string;
  categoryPath?: string;
  platformAttributes?: MiaoshouSelectedAttribute[];
  categoryMetadataCheckedAt?: string;
  price?: number | null;
  stock?: number | null;
  weight?: number | null;
  packageLength?: number | null;
  packageWidth?: number | null;
  packageHeight?: number | null;
  barcode?: string;
  imageUrls?: string[];
  imageBriefs?: MiaoshouListingImageBrief[];
};

export type PerformanceSupplementalProductCost = {
  sku: string;
  countryKey: string;
  countryName: string;
  productName?: string;
  unitCostCny: number;
  effectiveDate: string;
  enabled: boolean;
  note?: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type ProfitReviewData = {
  missingCurrencies?: string[];
  unmatched?: ProfitReviewData["reasons"][number];
  affected: number;
  reasons: Array<{
    reason: string; lines: number; count: number;
    items: Array<{ sku: string; country: string; currency?: string; lines: number; quantity: number; first: string; last: string; loss: number }>;
  }>;
};

export type PerformanceAnalyticsPayload = {
  profitReview?: ProfitReviewData;
  ok: boolean;
  generatedAt: string;
  syncedAt: string;
  dataVersion?: string;
  targetDataVersion?: string;
  materializedAt?: string;
  materializationDurationMs?: number;
  materializationStale?: boolean;
  materializationRefreshStartedAt?: string;
  queryDurationMs?: number;
  workerQueryDurationMs?: number;
  scannedFactCount?: number;
  basis: "wms_outbound" | string;
  permissions: {
    revenue: boolean;
    cost: boolean;
    profit: boolean;
    manageRates: boolean;
    manageCosts: boolean;
    manageTransactionSource: boolean;
  };
  metadata: {
    sourceSyncedAt: string;
    rebuiltAt: string;
    rowCount: number;
    miaoshouOrderCount?: number;
    miaoshouItemCount?: number;
    miaoshouReturnCount?: number;
    supplementalCostCount?: number;
    enabledSupplementalCostCount?: number;
  };
  reconciliation: {
    sourceRowCount: number;
    factRowCount: number;
    sourceSyncedAt: string;
    factSourceSyncedAt: string;
    rowCountMatched: boolean;
    syncedAtMatched: boolean;
  };
  sourceQuality?: {
    status: "official" | "provisional" | string;
    warehouseCount: number;
    completeWarehouseCount: number;
    incompleteWarehouses: Array<{ warehouseId: string; message: string; apiTotal: number; readRows: number }>;
  };
  transactionSource: {
    requested: "wms" | "shadow" | "miaoshou" | string;
    effective: "wms" | "miaoshou" | string;
    activationEligible: boolean;
    roles: {
      revenue: string;
      refunds: string;
      fulfillment: string;
      productCost: string;
      packaging: string;
    };
    sync: {
      enabled: boolean;
      running: boolean;
      status?: "running" | "success" | "partial" | "failed" | string;
      intervalMinutes: number;
      initialBackfillDays: number;
      incrementalLookbackDays: number;
      lastAttemptAt?: string;
      lastSuccessAt?: string;
      lastCompletedAt?: string;
      lastError?: string;
      dateFrom?: string;
      dateTo?: string;
      orderCount?: number;
      itemCount?: number;
      returnCount?: number;
      cancellationCount?: number;
      warningCount?: number;
      warnings?: string[];
      afterSalesStatus?: "success" | "partial" | string;
      afterSalesGaps?: MiaoshouAfterSalesGap[];
      lastAfterSalesAt?: string;
      afterSalesSkipped?: boolean;
      modifiedCursor?: string;
      incrementalMode?: "cursor" | "window" | string;
      packageFrom?: string;
      packageTo?: string;
      windowSplits?: number;
    };
    reconciliation: {
      requestedSource: string;
      effectiveSource: string;
      activationEligible: boolean;
      blockers: string[];
      thresholds: {
        orderMatchRate: number;
        quantityVarianceRate: number;
        amountVarianceRate: number;
        refundFinalizationRate: number;
      };
      eligibleOrderCount: number;
      matchedOrderCount: number;
      unmatchedOrderCount: number;
      matchedLineCount: number;
      orderMatchRate: number;
      wmsQuantity: number;
      miaoshouQuantity: number;
      quantityVarianceRate: number;
      comparableAmountOrders: number;
      amountVarianceRate: number;
      refundCount: number;
      finalizedRefundCount: number;
      refundFinalizationRate: number;
      cancelledOutboundOrders: number;
      revenueBasis?: MiaoshouRevenueBasis;
      basisComparison?: Array<{ basis: MiaoshouRevenueBasis; comparableOrders: number; amountVarianceRate: number }>;
      pendingRefundCount?: number;
      pendingCancellationCount?: number;
      afterSalesGapCount?: number;
      statusDictionary?: Array<{ kind: "return" | "cancellation"; status: string; statusClass: "finalized" | "pending" | "rejected" | "unknown" | string; count: number }>;
      minimumShopMatchedOrders?: number;
      miaoshouOnlyOrderCount?: number;
      addedMiaoshouFactCount?: number;
      effectiveShopCount?: number;
      eligibleShopCount?: number;
      shops?: MiaoshouShopReconciliation[];
    };
  } | null;
  partitionStats?: { partitionCount: number; rebuiltPartitionCount: number; reusedPartitionCount: number; removedPartitionCount: number; rebuiltFactCount: number; totalFactCount: number; durationMs: number } | null;
  summaryStore?: { backend: "postgres" | "memory" | string; configured: boolean; lastSyncAt: string; lastSyncDurationMs: number; lastSyncedPartitions: number; lastError: string; partitionCount: number };
  shopDirectory: ShopDirectoryPayload;
  filters: {
    dateFrom: string;
    dateTo: string;
    country: string;
    warehouseId: string;
    platform: string;
    shopName: string;
    projectGroup: string;
    brand: string;
    keyword: string;
  };
  totals: PerformanceContributionRow;
  quality: {
    totalLines: number;
    missingSkuLines: number;
    unmatchedProductLines: number;
    missingBrandLines: number;
    missingCurrencyLines?: number;
    missingExchangeRateLines?: number;
    zeroSalesAmountLines?: number;
    missingCostLines?: number;
    missingPackagingRuleLines?: number;
    missingTransactionFeeLines?: number;
    invalidSalesAmountLines?: number;
    allocationMismatchLines?: number;
    futureCostFallbackLines?: number;
    legacyAllocatedLines: number;
    revenueCoverageRate?: number;
    costCoverageRate?: number;
    productCostCoverageRate?: number;
    packagingCoverageRate?: number;
    profitCoverageRate?: number;
    contributionCoverageRate?: number;
  };
  packagingFeeRules: PerformancePackagingFeeRule[];
  supplementalProductCosts: PerformanceSupplementalProductCost[];
  currencySummary: PerformanceAmount[];
  exchangeRates: Array<{
    currency: string;
    effectiveDate: string;
    rateToCny: number;
    source: string;
    updatedAt: string;
  }>;
  exchangeRateSync: {
    enabled: boolean;
    running: boolean;
    provider: string;
    providerUrl: string;
    intervalHours: number;
    backfillDays: number;
    lastAttemptAt: string;
    lastSuccessAt: string;
    lastRateDate: string;
    lastError: string;
    lastReason: string;
    lastUpdatedCount: number;
    currencies: string[];
    missingCurrencies: string[];
    nextSyncAt: string;
  } | null;
  resultCounts?: {
    products: number;
    brands: number;
  };
  topProduct: PerformanceContributionRow | null;
  topBrand: PerformanceContributionRow | null;
  products: PerformanceContributionRow[];
  brands: PerformanceContributionRow[];
  daily: PerformanceContributionRow[];
  recentFacts: Array<{
    id: string;
    orderDate: string;
    orderNo: string;
    shopKey?: string;
    shopName?: string;
    projectGroup?: string;
    sku: string;
    productName: string;
    brand: string;
    quantity: number;
    salesAmount?: number;
    currency?: string;
    salesCny?: number;
    unitCostCny?: number;
    productCostCny?: number;
    packagingFeeCny?: number;
    cogsCny?: number;
    commissionFeeCny?: number;
    logisticsFeeCny?: number;
    operatingCostCny?: number;
    estimatedProfitCny?: number;
    contributionProfitCny?: number;
    revenueCovered?: boolean;
    costCovered?: boolean;
    productCostCovered?: boolean;
    packagingCostCovered?: boolean;
    profitCovered?: boolean;
    contributionCovered?: boolean;
  }>;
  options: {
    countries: string[];
    warehouses: Array<{ warehouseId: string; warehouseName: string; country: string }>;
    platforms: string[];
    shops: Array<{
      value: string;
      label: string;
      rawName: string;
      alias: string;
      projectGroup: string;
      miaoshouMatched: boolean;
    }>;
    projectGroups: string[];
    brands: string[];
  };
};

export type OutsourcingProductionOrder = {
  id: string;
  tongzhouSku: string;
  productSku?: string;
  orderNo: string;
  productName: string;
  supplier: string;
  supplierAlias?: string;
  status: string;
  isInProduction?: boolean;
  productionRegion?: string;
  productionType?: string;
  isDomesticCustomization?: boolean;
  deliveryStatus?: string;
  progressSummary?: string;
  unit?: string;
  plannedQty: number;
  producedQty: number;
  inProductionQty: number;
  createdAt?: string;
  updatedAt?: string;
  expectedFinishedAt?: string;
  packagingExpectedAt?: string;
  factoryExpectedFinishedAt?: string;
  actualMaterialReadyAt?: string;
  finishedShippedAt?: string;
  inboundCompletedAt?: string;
  lastFollowedAt?: string;
  materialReady?: string;
  filingPassed?: string;
  testingPassed?: string;
  innerPackTest?: string;
  outerPackTest?: string;
  preProductionSampleConfirmed?: string;
  remark?: string;
  materialProgress?: {
    orderNo: string;
    status: "review" | "pending" | "partial" | "ready";
    statusLabel: string;
    materialReady: boolean;
    totalMaterials: number;
    readyMaterials: number;
    pendingMaterials: number;
    progressPercent: number;
    packaging: { total: number; ready: number; pending: number };
    exceptionalInner: { total: number; ready: number; pending: number };
    purchaseOrderCount: number;
    purchaseOrders?: Array<{
      orderNo: string;
      orderedAt: string;
      expectedDeliveryAt: string;
      expectedDeliverySource: "planned" | "standard" | "missing";
      durationDays: number;
      readyAt: string;
      status: "ready" | "normal" | "warning" | "overdue" | "review";
      statusLabel: string;
      materialCount: number;
      readyMaterials: number;
      supplierAliases: string[];
      leadTimeLabels: string[];
    }>;
    inboundDocumentCount: number;
    lastPurchaseAt: string;
    lastInboundAt: string;
    readyAt: string;
    message: string;
    source: string;
    materials: Array<{
      id: string;
      purchaseOrderNo?: string;
      purchaseOrderedAt?: string;
      sku: string;
      name: string;
      category: string;
      kind: "packaging" | "inner";
      unit: string;
      requiredQty: number;
      arrivedQty: number;
      latestInboundAt: string;
      supplierAlias: string;
      leadTime?: {
        code: "standard" | "single_box" | "premium_box";
        label: string;
        warningDays: number;
        maxDays: number;
      };
      expectedDeliveryAt?: string;
      expectedDeliverySource?: "planned" | "standard" | "missing";
      purchaseDurationDays?: number;
      leadTimeStatus?: "ready" | "normal" | "warning" | "overdue" | "review";
      leadTimeStatusLabel?: string;
      status: "pending" | "partial" | "ready";
      statusLabel: string;
    }>;
  };
};

export type StockupRecommendation = {
  id: string;
  recommendationKey?: string;
  sku: string;
  countrySku?: string;
  name: string;
  country: string;
  unit: string;
  imageUrl?: string;
  status: string;
  availableQty: number;
  inTransitQty: number;
  sales7: number;
  sales30: number;
  sales90: number;
  avgDaily7: number;
  avgDaily30: number;
  avgDaily90: number;
  daysCover: number | null;
  leadDays: number;
  targetCoverDays: number;
  replenishQty: number;
  outsourcingInProductionQty: number;
  netReplenishQty: number;
  decisionStatus?: "pending" | "accepted" | "abandoned";
  decisionAt?: string;
  decisionNote?: string;
  workflowDemandRecordId?: string;
  outsourcingOrders: OutsourcingProductionOrder[];
  suggestion: string;
  warehouseBreakdown: MovementItem["warehouseBreakdown"];
};

export type StockupInboundOrder = {
  id: string;
  orderNo: string;
  warehouseId: string;
  warehouseName: string;
  providerId: string;
  sku: string;
  productName: string;
  quantity: number;
  status: string;
  expectedArrivalAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type StockupPlan = {
  id: string;
  recommendationKey: string;
  sku: string;
  country: string;
  name: string;
  unit: string;
  quantity: number;
  planType: "purchase" | "outsourcing";
  owner: string;
  expectedArrivalAt: string;
  status: "draft" | "ordered" | "in_production" | "arrived" | "cancelled";
  note: string;
  source: string;
  createdAt: string;
  updatedAt: string;
};

export type StockupProductionQueueItem = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  imageUrl?: string;
  createdAt?: string;
  remark?: string;
  remarks?: string[];
  inProductionQty: number;
  orderCount: number;
  inRecommendation: boolean;
  note: string;
  orders: OutsourcingProductionOrder[];
};

export type StockupPayload = {
  ok: boolean;
  generatedAt: string;
  movementGeneratedAt: string;
  stockupSyncedAt: string;
  outsourcingSyncedAt: string;
  outsourcingRefreshing?: boolean;
  outsourcingCacheStale?: boolean;
  outsourcingRefreshStartedAt?: string;
  outsourcingRefreshError?: string;
  warning?: string;
  view?: string;
  pagination?: {
    inbound?: {
      total: number;
      returned: number;
      limit: number;
      hasMore: boolean;
    };
  };
  counts: {
    recommendations: number;
    recommendedQty: number;
    outsourcingOrders: number;
    outsourcingInProductionQty: number;
    outsourcingInRecommendationQty: number;
    outsourcingOutsideRecommendationQty: number;
    outsourcingActiveSku: number;
    domesticCustomizationOrders?: number;
    domesticCustomizationInProductionQty?: number;
    domesticCustomizationActiveSku?: number;
    netRecommendedQty: number;
    acceptedRecommendations?: number;
    abandonedRecommendations?: number;
    stockupPlans?: number;
    openStockupPlans?: number;
    plannedQty?: number;
    inboundOrders: number;
    pendingInboundQty: number;
  };
  recommendations: StockupRecommendation[];
  abandonedRecommendations?: StockupRecommendation[];
  plans?: StockupPlan[];
  outsourcingQueue: StockupProductionQueueItem[];
  domesticCustomizationQueue?: StockupProductionQueueItem[];
  inboundOrders: StockupInboundOrder[];
  syncResults: Array<{
    warehouseId: string;
    warehouseName: string;
    providerId: string;
    ok: boolean;
    skipped: boolean;
    message: string;
    docUrl: string;
    orderCount: number;
    hasCredentials?: boolean;
  }>;
};

export type StockupWorkflowShipmentLine = {
  id: string;
  stockupLineRecordId: string;
  demandRecordId: string;
  productRecordId: string;
  temporaryProductNo: string;
  sku: string;
  productName: string;
  shippedQty: number;
  receivedQty: number;
  damagedQty: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  baseUnitCostCny: number;
  baseCostTotalCny: number;
  receiptWriteoffStatus: string;
};

export type StockupWorkflowShipment = {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  shipmentNo: string;
  stockupOrderRecordId: string;
  demandRecordIds: string[];
  project: string;
  carrier: string;
  trackingNo: string;
  transportMode: string;
  destinationCountry: string;
  destinationWarehouseRecordId: string;
  destinationWarehouseName: string;
  status: string;
  actualWeightKg: number;
  chargeableWeightKg: number;
  actualVolumeM3: number;
  defaultAllocationMethod: "weight" | "volume" | "quantity" | "value" | "manual";
  feeConfirmationStatus: string;
  costingStatus: string;
  currentCostVersion: number;
  wmsInboundNo: string;
  shippedAt: string;
  lines: StockupWorkflowShipmentLine[];
};

export type ShipmentFeeAllocation = {
  shipmentLineId: string;
  costBatchRecordId?: string;
  productRecordId: string;
  sku: string;
  productName: string;
  basis: number;
  totalBasis: number;
  ratio: number;
  theoreticalAmount: number;
  roundingAdjustment: number;
  finalAmount: number;
  costingQty: number;
  unitAllocationAmount: number;
  exceptionReason: string;
};

export type StockupWorkflowFee = {
  id: string;
  feeNo: string;
  shipmentRecordId: string;
  shipmentNo: string;
  feeStage: string;
  feeType: string;
  feeName: string;
  vendor: string;
  invoiceNo: string;
  occurredAt: string;
  originalAmount: number;
  currency: string;
  exchangeRate: number;
  amountCny: number;
  includedInLandedCost: boolean;
  allocationMethod: "weight" | "volume" | "quantity" | "value" | "manual";
  allocationStatus: string;
  costVersion: number;
  dataSource: string;
  description: string;
  allocations: ShipmentFeeAllocation[];
};

export type ShipmentCostBatch = {
  id?: string;
  createdAt?: string;
  updatedAt?: string;
  costBatchNo?: string;
  uniqueKey: string;
  costType: string;
  version: number;
  formulaVersion: string;
  shipmentRecordId: string;
  shipmentNo: string;
  shipmentLineId: string;
  stockupOrderRecordId?: string;
  stockupLineRecordId?: string;
  demandRecordId?: string;
  productRecordId: string;
  temporaryProductNo: string;
  sku: string;
  productName: string;
  project?: string;
  platform?: string;
  destinationCountry?: string;
  destinationWarehouseRecordId?: string;
  destinationWarehouseName?: string;
  shippedQty: number;
  receivedQty: number;
  damagedQty?: number;
  cancelledQty?: number;
  costingQty: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  goodsValueCny?: number;
  baseCostSource?: string;
  baseCurrency?: string;
  baseExchangeRate?: number;
  baseOriginalUnitCost?: number;
  baseUnitCostCny?: number;
  baseCostTotalCny: number;
  domesticFreight?: number;
  firstMileFreight?: number;
  pickupFee?: number;
  customsTaxes?: number;
  insuranceFee?: number;
  warehouseFee?: number;
  laborPackagingFee?: number;
  inspectionFee?: number;
  otherFee?: number;
  includedFeeTotal: number;
  excludedFeeTotal: number;
  actualCostTotalCny: number;
  unitLogisticsCostCny: number;
  landedUnitCostCny: number;
  riskRate?: number;
  landedUnitCostWithRiskCny?: number;
  status: string;
  isCurrent?: boolean;
  allocationDifferenceCny?: number;
  quantityDifference?: number;
  exceptionCode: number;
  exceptionReason: string;
  calculatedAt?: string;
  calculatedBy?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  lockedAt?: string;
  lockedBy?: string;
  note?: string;
};

export type StockupCostPreview = {
  ok: boolean;
  formulaVersion: string;
  shipment: StockupWorkflowShipment;
  costType: string;
  version: number;
  riskRate: number;
  totals: {
    baseCostCny: number;
    includedFeesCny: number;
    excludedFeesCny: number;
    landedCostCny: number;
    allocationDifferenceCny: number;
  };
  errors: string[];
  feeResults: Array<StockupWorkflowFee & { allocationMethodLabel: string; bucket: string; allocationDifferenceCny: number }>;
  costBatches: ShipmentCostBatch[];
};

export type StockupWmsWarehouseOption = {
  connectionId: string;
  warehouseRecordId: string;
  warehouseName: string;
  connectionName: string;
  warehouseCode: string;
  warehouseId: string;
  country: string;
  providerId: string;
  providerName: string;
  receivingAddress: string;
  createSupported: boolean;
  createConfigured: boolean;
  createMode: string;
  createMessage: string;
};

export type StockupWmsPushTask = {
  id: string;
  shipmentRecordId: string;
  shipmentNo: string;
  stockupOrderRecordId: string;
  warehouseConnectionId: string;
  warehouseName: string;
  warehouseCode: string;
  country: string;
  providerId: string;
  providerName: string;
  externalReferenceNo: string;
  status: "pending_confirmation" | "pushing" | "pushed" | "failed" | "needs_manual_check" | "cancelled";
  attempts: number;
  lastError: string;
  wmsOrderNo: string;
  createdAt: string;
  confirmedAt: string;
  pushedAt: string;
  lineCount: number;
  canPush: boolean;
  createMode: string;
  createMessage: string;
};

export type StockupWorkflowPayload = {
  ok: boolean;
  source: string;
  scope?: string;
  historyHidden?: boolean;
  syncedAt: string;
  warnings: string[];
  cacheState?: { cached: boolean; refreshing: boolean; syncedAt: string };
  counts: {
    demands: number;
    pendingDemands: number;
    pendingExecutionLines: number;
    pendingShipmentLines: number;
    pendingCostShipments: number;
    pendingLockShipments: number;
    activeExecutionLines: number;
    activeWorkItems: number;
    stockupOrders: number;
    stockupLines: number;
    shipments: number;
    shipmentLines: number;
    fees: number;
    feeAmountCny: number;
    costBatches: number;
    lockedCostBatches: number;
    codingQueue: number;
  };
  demands: Array<{
    id: string;
    demandBatchNo: string;
    demandLineNo: string;
    productSourceType: string;
    productRecordId: string;
    temporaryProductNo: string;
    skuCodingStatus: string;
    sku: string;
    productName: string;
    project: string;
    platform: string;
    destinationCountry: string;
    destinationWarehouseName: string;
    stockupMethod: string;
    priority: string;
    businessStatus: string;
    supplyOwner: string;
    requestedQty: number;
    plannedQty: number;
    shippedQty: number;
    receivedQty: number;
    submittedAt: string;
    expectedArrivalAt: string;
    reason: string;
  }>;
  stockupOrders: Array<{
    id: string;
    createdAt?: string;
    updatedAt?: string;
    orderNo: string;
    demandBatchNo: string;
    executionMode: string;
    destinationCountry: string;
    destinationWarehouseName: string;
    project: string;
    status: string;
    plannedQty: number;
    orderedQty: number;
    completedQty: number;
    shippedQty: number;
    receivedQty: number;
    stockupDate?: string;
    expectedCompletedAt: string;
    actualCompletedAt?: string;
    dataVersion?: number;
  }>;
  stockupLines: Array<{
    id: string;
    createdAt?: string;
    updatedAt?: string;
    legacyOrderNo?: string;
    orderRecordId: string;
    demandRecordId: string;
    productRecordId: string;
    temporaryProductNo: string;
    sku: string;
    productName: string;
    supplyMode: string;
    plannedQty: number;
    orderedQty: number;
    completedQty: number;
    qualifiedQty: number;
    shippedQty: number;
    receivedQty: number;
    cancelledQty?: number;
    baseCurrency: string;
    baseExchangeRate: number;
    actualBaseUnitCost: number;
    expectedReadyAt?: string;
    actualReadyAt?: string;
    status: string;
    exceptionReason?: string;
  }>;
  productionTimelines?: Array<{
    orderRecordId: string;
    openedAt: string;
    updatedAt: string;
    expectedCompletedAt: string;
    events: Array<{
      id: string;
      occurredAt: string;
      type: string;
      title: string;
      description: string;
      actorName: string;
      tone: "done" | "current" | "warning" | "planned" | string;
    }>;
  }>;
  shipments: StockupWorkflowShipment[];
  fees: StockupWorkflowFee[];
  costBatches: ShipmentCostBatch[];
  costLedger: ShipmentCostBatch[];
  productCodingQueue: Array<{
    id: string;
    temporaryProductNo: string;
    officialSku: string;
    skuCodingStatus: string;
    archiveStatus: string;
    productName: string;
    sourceDemandRecordId: string;
    sourceDemandBatchNo: string;
    codingAppliedAt: string;
    codingCompletedAt: string;
  }>;
  productOptions?: Array<{ id: string; sku: string; productName: string }>;
  warehouseOptions?: StockupWmsWarehouseOption[];
  wmsPushTasks?: StockupWmsPushTask[];
};

const API_BASE = import.meta.env.VITE_API_BASE || "";

const AUTH_TOKEN_KEY = "tongzhou_auth_token";
const AUTH_USER_KEY = "tongzhou_auth_user";

type TimedApiCache<T> = {
  key: string;
  expiresAt: number;
  value?: T;
  promise?: Promise<T>;
};

type CurrentUserPayload = { ok: boolean; user: AuthUser; reportWatermarkEnabled?: boolean };
let currentUserCache: TimedApiCache<CurrentUserPayload> | null = null;
const productCaches = new Map<string, TimedApiCache<ProductPayload>>();

function authCacheKey() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || "guest";
}

export function watchReportSession(refresh: () => void) {
  function changed(event: StorageEvent) {
    if (event.key !== null && event.key !== AUTH_TOKEN_KEY) return;
    resetSessionCaches();
    refresh();
  }
  window.addEventListener("storage", changed);
  return () => window.removeEventListener("storage", changed);
}

function resetSessionCaches() {
  clearReportViews();
  currentUserCache = null;
  productCaches.clear();
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Private tab memory only. Never return a cached object without a fresh 304.
type ViewEntry = { tag: string; value: unknown; size: number };
const views = new Map<string, ViewEntry>();
let viewSession = "";
let viewEpoch = 0;
export function clearReportViews() {
  views.clear();
  viewSession = "";
  viewEpoch++;
}

function rememberView(path: string, entry: ViewEntry) {
  views.delete(path);
  views.set(path, entry);
  let size = Array.from(views.values()).reduce((sum, item) => sum + item.size, 0);
  for (const [key, item] of views) {
    if (views.size <= 10 && size <= 8 * 1024 * 1024) break;
    views.delete(key);
    size -= item.size;
  }
}

export async function requestJson<T>(path: string, init?: RequestInit, view = false): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...authHeaders(),
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };

  const session = headers.Authorization || "";
  if (session !== viewSession) {
    clearReportViews();
    viewSession = session;
  }
  const epoch = viewEpoch;
  const cached = view && session ? views.get(path) : undefined;
  if (cached) headers["If-None-Match"] = cached.tag;
  function checkSession() {
    init?.signal?.throwIfAborted();
    if (path === "/api/me" && session !== (authHeaders().Authorization || "")) {
      throw new DOMException("会话已切换", "AbortError");
    }
    if (view && (epoch !== viewEpoch || session !== (authHeaders().Authorization || ""))) {
      throw new DOMException("会话已切换", "AbortError");
    }
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      ...(view ? { cache: "no-store" as const } : {}),
      headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("暂时无法连接数据服务，请检查网络后重试。页面会保留上一次成功数据。");
  }
  checkSession();
  if (cached && response.status === 304 && response.headers.get("ETag") === cached.tag) {
    rememberView(path, cached);
    return cached.value as T;
  }
  if (response.status === 401 || response.status === 403) views.clear();
  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    if (response.status === 504) throw new Error("数据服务响应超时，系统会继续使用上一次成功数据，请稍后重试。");
    if ([502, 503].includes(response.status)) throw new Error("数据服务暂时繁忙，系统会保留上一次成功数据，请稍后重试。");
    throw new Error(`数据服务返回了无法识别的内容（HTTP ${response.status || "未知"}），请稍后重试。`);
  }
  if (!response.ok) {
    if (response.status === 401 && payload.code === "authentication_required" && headers.Authorization && headers.Authorization === authHeaders().Authorization) {
      window.dispatchEvent(new Event("tongzhou-session-expired"));
    }
    throw Object.assign(new Error(payload.message || "请求失败"), { code: payload.code, status: response.status });
  }
  checkSession();
  const tag = response.headers.get("ETag");
  if (view && session && tag) rememberView(path, { tag, value: payload, size: text.length * 2 });
  return payload as T;
}

export async function downloadOzonOriginal(id: string, version: number, sha: string) {
  const response = await fetch(API_BASE+"/api/ozon/quality/records/"+encodeURIComponent(id)+"/original?version="+version+"&sha="+encodeURIComponent(sha), { headers:authHeaders() });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/octet-stream")) throw new Error("原件不可用，请检查权限或资料版本。");
  return response.blob();
}

export async function downloadFeedbackFile(id: string, index: number) {
  const response = await fetch(`${API_BASE}/api/feedback/${encodeURIComponent(id)}/files/${index}`, { headers: authHeaders() });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/octet-stream")) {
    throw new Error("无法读取附件，请刷新后重试。");
  }
  return response.blob();
}

export function resolveApiUrl(value: string) {
  if (!value || /^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  if (value.startsWith("/api/")) return `${API_BASE}${value}`;
  return value;
}

export type SystemBackupJob = {
  id: string;
  type: "export" | "import";
  status: string;
  phase: string;
  progress: number;
  message: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  currentPath?: string;
  downloadName?: string;
  packageBytes?: number;
  fileName?: string;
  fileSize?: number;
  uploadedBytes?: number;
  envMode?: "migration" | "full";
  rollbackAvailable?: boolean;
  artifactRemoved?: boolean;
  manifest?: {
    gitSha: string;
    createdAt: string;
    fileCount: number;
    totalBytes: number;
    collaborationIncluded: boolean;
  };
  preview?: {
    gitSha: string;
    createdAt: string;
    fileCount: number;
    totalBytes: number;
    envMode: "migration" | "full";
    importedEnvKeyCount: number;
    preservedEnvKeys: string[];
    omittedHostKeys: string[];
    collaborationIncluded: boolean;
    warnings: string[];
  };
};

export type SkuCodingRule = {
  id: string; name: string; prefix: string; digits: number; kind: string; brand: string; country: string;
  description: string; enabled: boolean; observedMax: number; issuedMax: number; currentMax: number;
  currentSku: string; nextSequence: number; nextSku: string; updatedAt: string; updatedBy: string;
};

export type SkuCodingWarehouseResult = {
  connectionId: string; warehouseName: string; providerId: string; status: string; externalId: string; message: string; updatedAt: string;
};

export type SkuCodingReservation = {
  id: string; ruleId: string; productRecordId: string; productName: string; sequence: number; sku: string; status: string;
  requestedById: string; requestedByName: string; createdAt: string; updatedAt: string; cancelledAt?: string; cancelReason?: string;
  jdyRecordId?: string; jdyStatus?: string; message?: string; warehouseResults?: SkuCodingWarehouseResult[]; targetConnectionIds?: string[];
};

export type SkuCodingCenterPayload = {
  ok: boolean; version: number; rules: SkuCodingRule[]; reservations: SkuCodingReservation[];
  queue: StockupWorkflowPayload["productCodingQueue"]; warehouseOptions: StockupWmsWarehouseOption[];
  updatedAt: string; catalogSkuCount?: number; catalogSyncedAt?: string; catalogSource?: string;
};

export type SystemBackupAuditEntry = {
  id?: string;
  createdAt: string;
  action: string;
  actorId: string;
  actorName: string;
  details?: Record<string, unknown>;
};

export type SystemBackupStatus = {
  ok: boolean;
  gitSha: string;
  data: { bytes: number; files: number; envPresent: boolean };
  scope: { included: string[]; excluded: string[] };
  importEnabled: boolean;
  maxUploadBytes: number;
  maintenance: { active: boolean; reason: string; startedAt: string; activeMutations: number };
  restoreAgent: { healthy: boolean; updatedAt?: string; ageMs?: number | null; message: string };
  jobs: SystemBackupJob[];
  audit: SystemBackupAuditEntry[];
};

export function fetchSystemBackupStatus() {
  return requestJson<SystemBackupStatus>("/api/system-backup/status");
}

export function fetchSystemBackupJob(id: string) {
  return requestJson<{ ok: boolean; job: SystemBackupJob }>(`/api/system-backup/jobs/${encodeURIComponent(id)}`);
}

export function createSystemBackupExport(input: { reauthPassword: string; packagePassword: string }) {
  return requestJson<{ ok: boolean; job: SystemBackupJob }>("/api/system-backup/export", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createSystemBackupImport(input: {
  reauthPassword: string;
  packagePassword: string;
  fileName: string;
  fileSize: number;
  envMode: "migration" | "full";
}) {
  return requestJson<{ ok: boolean; job: SystemBackupJob; uploadToken: string }>("/api/system-backup/import", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function uploadSystemBackupFile(
  jobId: string,
  uploadToken: string,
  file: File,
  onProgress?: (progress: number) => void,
) {
  return new Promise<SystemBackupJob>((resolveUpload, rejectUpload) => {
    const request = new XMLHttpRequest();
    request.open("PUT", `${API_BASE}/api/system-backup/import/${encodeURIComponent(jobId)}/file`);
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.setRequestHeader("X-Backup-Upload-Token", uploadToken);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => rejectUpload(new Error("备份文件上传失败，请检查网络后重试。"));
    request.onload = () => {
      let payload: { message?: string; job?: SystemBackupJob } = {};
      try { payload = request.responseText ? JSON.parse(request.responseText) : {}; } catch { /* handled below */ }
      if (request.status < 200 || request.status >= 300 || !payload.job) {
        rejectUpload(new Error(payload.message || `备份文件上传失败（HTTP ${request.status}）。`));
        return;
      }
      resolveUpload(payload.job);
    };
    request.send(file);
  });
}

export function applySystemBackupImport(id: string, input: { reauthPassword: string; confirmation: string }) {
  return requestJson<{ ok: boolean; job: SystemBackupJob }>(`/api/system-backup/import/${encodeURIComponent(id)}/apply`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function downloadSystemBackup(id: string) {
  const ticket = await requestJson<{ ok: boolean; token: string; expiresAt: string }>(`/api/system-backup/jobs/${encodeURIComponent(id)}/download-ticket`, { method: "POST" });
  const response = await fetch(`${API_BASE}/api/system-backup/download`, {
    headers: { ...authHeaders(), "X-Backup-Download-Ticket": ticket.token },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "备份包下载失败。");
  }
  return response.blob();
}

export type DashboardProfitRisk = { state: "updating" | "unavailable" } | {
  state: "ready"; materializedAt: string; filters: { dateFrom: string; dateTo: string };
  topLosses?: { sku: string; country: string; metric: string; lines: number; loss: number }[];
  total: number; missing: number; missingCost: number; negative: number; grossLoss: number; contributionLoss: number;
};

export function fetchDashboardProfitRisk(signal: AbortSignal) {
  return requestJson<DashboardProfitRisk>("/api/dashboard-summary/profit-risk", { signal });
}

export async function fetchDashboardSummary(signal?: AbortSignal) {
  const session = authHeaders().Authorization;
  function checkOwner() {
    signal?.throwIfAborted();
    if (authHeaders().Authorization !== session) throw new DOMException("会话已切换", "AbortError");
  }
  // An overlapping sync can invalidate a dashboard rollup while it is being computed.
  // Retry only this read. Every attempt goes through authentication and fresh scope checks.
  const delays = [850, 2400];
  for (let attempt = 0; ; attempt++) {
    checkOwner();
    try {
      const data = await requestJson<DashboardSummaryPayload>("/api/dashboard-summary?view=overview", { signal });
      checkOwner();
      return data;
    } catch (error) {
      checkOwner();
      if ((error as { status?: number })?.status !== 409 || attempt >= delays.length) throw error;
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          signal?.removeEventListener("abort", cancel);
          resolve();
        }, delays[attempt]);
        function cancel() {
          window.clearTimeout(timer);
          reject(new DOMException("读取已取消", "AbortError"));
        }
        signal?.addEventListener("abort", cancel, { once: true });
      });
    }
  }
}

export function fetchBusinessChainSummary() {
  return requestJson<BusinessChainSummaryPayload>("/api/business-chain/summary");
}

export function fetchBusinessChainContracts(input: { keyword?: string; status?: string; internal?: "yes" | "no" | ""; page?: number; pageSize?: number } = {}) {
  const query = new URLSearchParams();
  if (input.keyword) query.set("keyword", input.keyword);
  if (input.status) query.set("status", input.status);
  if (input.internal) query.set("internal", input.internal);
  if (input.page) query.set("page", String(input.page));
  if (input.pageSize) query.set("pageSize", String(input.pageSize));
  return requestJson<BusinessChainContractsPayload>(`/api/business-chain/contracts?${query.toString()}`);
}

export function fetchBusinessChainContract(id: string) {
  return requestJson<BusinessChainContractDetailPayload>(`/api/business-chain/contracts/${encodeURIComponent(id)}`);
}

export function fetchBusinessChainPayables(keyword = "") {
  const query = new URLSearchParams();
  if (keyword) query.set("keyword", keyword);
  return requestJson<BusinessChainPayablesPayload>(`/api/business-chain/payables?${query.toString()}`);
}

export function syncBusinessChain() {
  return requestJson<{ ok: boolean; accepted: boolean; reason?: string }>("/api/business-chain/sync", { method: "POST" });
}

export function fetchProducts(mode: "list" | "detail" = "list") {
  const key = `${authCacheKey()}:${mode}`;
  const cached = productCaches.get(key);
  if (cached?.value && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  if (cached?.promise) return cached.promise;
  let promise: Promise<ProductPayload>;
  promise = requestJson<ProductPayload>(`/api/products?mode=${mode}`).then((value) => {
    productCaches.set(key, { key, value, expiresAt: Date.now() + 15_000 });
    return value;
  }).finally(() => {
    const current = productCaches.get(key);
    if (current?.promise === promise) productCaches.delete(key);
  });
  productCaches.set(key, { key, promise, expiresAt: 0 });
  return promise;
}

export async function syncProducts() {
  const payload = await requestJson<ProductPayload>("/api/products/sync", { method: "POST" });
  productCaches.clear();
  return payload;
}

export function fetchQualifications() {
  return requestJson<QualificationPayload>("/api/qualifications");
}

export function syncQualifications() {
  return requestJson<QualificationPayload>("/api/qualifications/sync", { method: "POST" });
}

export function fetchAssets() {
  return requestJson<AssetPayload>("/api/assets");
}

export function fetchWarehouseInfo() {
  return requestJson<WarehouseInfoPayload>("/api/warehouse-info");
}

export function fetchQuickNav() {
  return requestJson<QuickNavPayload>("/api/quick-nav");
}

export function createQuickNavCategory(input: { name: string; description?: string; sortOrder?: number }) {
  return requestJson<QuickNavPayload>("/api/quick-nav/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteQuickNavCategory(id: string) {
  return requestJson<QuickNavPayload>(`/api/quick-nav/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function createQuickNavLink(categoryId: string, input: { title: string; url: string; description?: string; sortOrder?: number }) {
  return requestJson<QuickNavPayload>(`/api/quick-nav/categories/${encodeURIComponent(categoryId)}/links`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteQuickNavLink(categoryId: string, linkId: string) {
  return requestJson<QuickNavPayload>(`/api/quick-nav/categories/${encodeURIComponent(categoryId)}/links/${encodeURIComponent(linkId)}`, {
    method: "DELETE",
  });
}

export function fetchWecomNotifications() {
  return requestJson<WecomNotificationPayload>("/api/wecom-notifications");
}

export type LoginAuditFilters = { q: string; outcome: string; channel: string; from: string; to: string; page: number };

export type LoginAuditEntry = {
  id: string; at: string; channel: "web" | "mobile_admin" | "setup" | "collector";
  username: string; userId: string; displayName: string; role: string;
  method: "account_password" | "legacy_access_code" | "setup" | "node_pair";
  outcome: "success" | "failure" | "denied"; reason: string; httpStatus: number;
  clientIp: string; peerIp: string; userAgent: string; origin: string; durationMs: number | null;
  nodeId?: string; nodeName?: string; nodeHostname?: string;
};

export type LoginAuditPayload = {
  entries: LoginAuditEntry[]; total: number; page: number; pageSize: number; retentionQuarters: number;
};

export function fetchLoginAudit(filters: LoginAuditFilters, signal?: AbortSignal) {
  const query = new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]));
  return requestJson<LoginAuditPayload>("/api/login-audit?" + query, { signal });
}

export function fetchActionLog() {
  return requestJson<ActionLogPayload>("/api/action-log");
}

export function fetchReviewCenter(filters: { from?: string; to?: string } = {}) {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  const queryString = query.toString();
  return requestJson<ReviewCenterPayload>(`/api/review-center${queryString ? `?${queryString}` : ""}`);
}

export function upsertWecomRobot(input: { id?: string; name: string; webhookUrl?: string; enabled: boolean }) {
  return requestJson<WecomNotificationPayload>("/api/wecom-notifications/robots", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteWecomRobot(id: string) {
  return requestJson<WecomNotificationPayload>(`/api/wecom-notifications/robots/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function upsertWecomSchedule(input: {
  id?: string;
  name: string;
  robotIds: string[];
  enabled: boolean;
  mode: "daily" | "interval";
  time?: string;
  intervalMinutes?: number;
  text: string;
  linkUrl?: string;
  linkText?: string;
}) {
  return requestJson<WecomNotificationPayload>("/api/wecom-notifications/schedules", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteWecomSchedule(id: string) {
  return requestJson<WecomNotificationPayload>(`/api/wecom-notifications/schedules/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function updateWecomScenes(scenes: Partial<WecomNotificationPayload["scenes"]>) {
  return requestJson<WecomNotificationPayload>("/api/wecom-notifications/scenes", {
    method: "POST",
    body: JSON.stringify({ scenes }),
  });
}

export function updateWecomProjectTeams(projectTeams: WecomProjectTeam[]) {
  return requestJson<WecomNotificationPayload>("/api/wecom-notifications/project-teams", {
    method: "POST",
    body: JSON.stringify({ projectTeams }),
  });
}

export function testWecomProjectTeam(id: string) {
  return requestJson<WecomNotificationPayload & { results: Array<{ robotId: string; ok: boolean; message?: string }> }>(`/api/wecom-notifications/project-teams/${encodeURIComponent(id)}/test`, {
    method: "POST",
  });
}

export function testWecomNotification(input: { robotIds: string[]; text: string; linkUrl?: string; linkText?: string }) {
  return requestJson<WecomNotificationPayload & { results: Array<{ robotId: string; ok: boolean; message?: string }> }>("/api/wecom-notifications/test", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function testWecomStockupWarning(input: { robotIds: string[]; linkUrl?: string; extraText?: string }) {
  return requestJson<WecomNotificationPayload & {
    results: Array<{ robotId: string; ok: boolean; message?: string }>;
    deliveries: WecomStockupTestDelivery[];
    report: { recommendationCount: number; imageBytes: number; renderError: string };
  }>("/api/wecom-notifications/stockup-test", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function sendWecomOperatingSummary(input: { robotIds: string[]; extraText?: string; linkUrl?: string; linkText?: string }) {
  return requestJson<WecomNotificationPayload & { results: Array<{ robotId: string; ok: boolean; message?: string }> }>("/api/wecom-notifications/operating-summary", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchAiConfig() {
  return requestJson<AiConfigPayload>("/api/ai/config");
}

export function fetchAiAgentContext(route: string, signal?: AbortSignal) {
  return requestJson<AiAgentContextPayload>(`/api/ai/agent/context?route=${encodeURIComponent(route)}`, { signal });
}

export function runAiAgentChat(input: { route: string; messages: AiAgentChatMessage[]; model?: string }) {
  return requestJson<AiAgentChatResult>("/api/ai/agent/chat", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAiConfig(input: {
  apiKey?: string;
  baseUrl?: string;
  clearKey?: boolean;
  models?: Partial<AiConfigPayload["models"]>;
  workflows?: Partial<AiConfigPayload["workflows"]>;
}) {
  return requestJson<AiConfigPayload>("/api/ai/config", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function runAiText(input: { prompt?: string; messages?: AiChatMessage[]; model?: string; temperature?: number; maxTokens?: number; topP?: number }) {
  return requestJson<AiTextResult>("/api/ai/text", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function streamAiText(
  input: { messages: AiChatMessage[]; model?: string; temperature?: number; maxTokens?: number; topP?: number },
  onDelta: (delta: string) => void,
) {
  const response = await fetch(`${API_BASE}/api/ai/text/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(input),
  });

  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => ({ message: "同舟AI 流式对话失败。" }));
    throw new Error(payload.message || "同舟AI 流式对话失败。");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split(/\n\n/);
    buffer = events.pop() || "";
    for (const event of events) {
      const eventName = event.match(/^event:\s*(.+)$/m)?.[1]?.trim();
      const dataText = event.match(/^data:\s*(.+)$/m)?.[1];
      if (!dataText) continue;
      const payload = JSON.parse(dataText);
      if (eventName === "error") throw new Error(payload.message || "同舟AI 流式对话失败。");
      if (eventName === "delta" && payload.delta) onDelta(payload.delta);
    }
  }
}

export function uploadAiImage(input: { fileName: string; dataUrl: string }) {
  return requestJson<AiUploadResult>("/api/ai/uploads", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function runAiImage(input: { prompt: string; model?: string; size?: string; n?: number; quality?: string; style?: string; seed?: number; referenceImages?: string[]; negativePrompt?: string }) {
  return requestJson<AiImageResult>("/api/ai/image", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function runAiVideo(input: { prompt: string; model?: string; duration?: number; aspectRatio?: string; resolution?: string; seed?: number; imageUrl?: string; referenceImages?: string[]; firstFrameUrl?: string; lastFrameUrl?: string; negativePrompt?: string; cameraControl?: string; motionStrength?: number }) {
  return requestJson<AiVideoResult>("/api/ai/video", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchAiVideoStatus(taskId: string) {
  return requestJson<AiVideoResult>(`/api/ai/video/${encodeURIComponent(taskId)}`);
}

export function fetchUsers() {
  return requestJson<UserManagementPayload>("/api/users");
}

export function fetchAgentApiKeys() {
  return requestJson<AgentApiKeyPayload>("/api/agent-keys");
}

export function createAgentApiKey(input: { name: string; expiresInDays: number; scopes?: string[] }) {
  return requestJson<{ ok: boolean; apiKey: string; key: AgentApiKey; message: string }>("/api/agent-keys", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function revokeAgentApiKey(id: string) {
  return requestJson<{ ok: boolean; key: AgentApiKey }>(`/api/agent-keys/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function accessMcpKeySecret(id: string, input: { reauthPassword: string; existingApiKey?: string }) {
  return requestJson<{ ok: boolean; apiKey: string; key: AgentApiKey }>(`/api/agent-keys/${encodeURIComponent(id)}/secret`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchSetupStatus() {
  return requestJson<SetupStatusPayload>("/api/setup");
}

export async function initializeAdmin(input: { username: string; password: string; displayName?: string }) {
  const payload = await requestJson<{ ok: boolean; token: string; user: AuthUser; setup: SetupStatusPayload }>("/api/setup/admin", {
    method: "POST",
    body: JSON.stringify(input),
  });
  localStorage.setItem(AUTH_TOKEN_KEY, payload.token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(payload.user));
  return payload;
}

export function submitDistributorApplication(input: {
  companyName: string;
  contactName: string;
  phone?: string;
  wechat?: string;
  email?: string;
  market?: string;
  note?: string;
  sourceSku?: string;
}) {
  return requestJson<{ ok: boolean; application: DistributorApplication }>("/api/distributor-applications", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type DistributorApplicationView = "active" | "archived";

export function fetchDistributorApplications(view: DistributorApplicationView = "active", signal?: AbortSignal) {
  return requestJson<DistributorApplicationPayload>(`/api/distributor-applications?view=${view}`, { signal, cache: "no-store" });
}

export function updateDistributorApplicationStatus(
  id: string,
  status: DistributorApplication["status"],
  options: { view?: DistributorApplicationView; expectedStatus?: string } = {},
) {
  const view = options.view || "active";
  return requestJson<DistributorApplicationPayload & { application: DistributorApplication }>(`/api/distributor-applications/${encodeURIComponent(id)}/status?view=${view}`, {
    method: "PATCH",
    body: JSON.stringify({ status, expectedStatus: options.expectedStatus }),
  });
}

export function createUser(input: { username: string; password: string; displayName: string; role: UserRole; roleId?: string; permissionOverrides?: PermissionOverrides; dataScopes?: UserDataScopes; notificationTeamId?: string; wecomUserId?: string; mentionOnProgress?: boolean }) {
  return requestJson<UserManagementPayload & { user: AuthUser }>("/api/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createRole(input: { name: string; description?: string; type: "direct" | "warehouse" | "distributor"; permissions: string[] }) {
  return requestJson<UserManagementPayload & { role: UserRoleDefinition }>("/api/roles", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateRole(id: string, input: { name?: string; description?: string; permissions?: string[]; status?: UserStatus; reviewToken?: string; baseUpdatedAt?: string; restoreVersion?: number }) {
  return requestJson<UserManagementPayload & { role: UserRoleDefinition }>(`/api/roles/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteRole(id: string) {
  return requestJson<UserManagementPayload & { deletedRoleId: string }>(`/api/roles/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function updateUserDisplayName(id: string, displayName: string) {
  return requestJson<UserManagementPayload & { user: AuthUser }>(`/api/users/${encodeURIComponent(id)}/display-name`, {
    method: "PATCH", body: JSON.stringify({ displayName }),
  });
}

export async function updateReportWatermark(enabled: boolean) {
  const result = await requestJson<{ ok: boolean; enabled: boolean }>("/api/settings/report-watermark", {
    method: "PATCH", body: JSON.stringify({ enabled }),
  });
  currentUserCache = null;
  return result;
}

export function updateUserRole(id: string, input: { roleId: string; dataScopes?: UserDataScopes }) {
  return requestJson<UserManagementPayload & { user: AuthUser }>(`/api/users/${encodeURIComponent(id)}/role`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateUsersRole(input: { roleId: string; users: { id: string; expectedRoleId: string }[] }) {
  return requestJson<UserManagementPayload & { updatedCount: number; unchangedCount: number }>("/api/users/batch-role", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateUserPermissions(id: string, input: { permissionOverrides: PermissionOverrides; dataScopes: UserDataScopes }) {
  return requestJson<UserManagementPayload & { user: AuthUser }>(`/api/users/${encodeURIComponent(id)}/permissions`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export type UserShopRole = "none" | "viewer" | "owner";
export type UserShopGroupRole = "none" | "member" | "leader";

export type UserShopAccess = {
  version: string;
  canAssign: boolean;
  canJoin: boolean;
  allShops: boolean;
  dailyAccess: { view: boolean; edit: boolean; enabled: boolean; allShops: boolean; grantedShopCount: number; scopedShopCount: number | null };
  groups: Array<{ name: string; role: UserShopGroupRole; inheritUnassignedShops: boolean; legacyConflict: boolean }>;
  shops: Array<{
    key: string;
    name: string;
    rawName: string;
    platform: string;
    country: string;
    projectGroup: string;
    ownerRef: string;
    ownerName: string;
    owned: boolean;
    shared: boolean;
    inherited: boolean;
    ownerConflict: boolean;
    viewerConflict: boolean;
  }>;
};

type UserShopAccessChange =
  | { section: "groups"; changes: Array<{ name: string; role: UserShopGroupRole }> }
  | { section: "shops"; changes: Array<{ key: string; role: UserShopRole; expectedOwnerRef?: string }> };

export function fetchUserShopAccess(id: string, signal?: AbortSignal) {
  return requestJson<UserShopAccess>(`/api/users/${encodeURIComponent(id)}/shop-access`, { signal });
}

export function updateUserShopAccess(id: string, version: string, change: UserShopAccessChange) {
  return requestJson<UserShopAccess>(`/api/users/${encodeURIComponent(id)}/shop-access`, {
    method: "PATCH",
    body: JSON.stringify({ version, ...change }),
  });
}

export function updateUserStatus(id: string, status: UserStatus) {
  return requestJson<UserManagementPayload & { user: AuthUser }>(`/api/users/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function deleteUser(id: string) {
  return requestJson<UserManagementPayload & { deletedId: string }>(`/api/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function syncAssets() {
  return requestJson<AssetPayload>("/api/assets/sync", { method: "POST" });
}

export function syncWarehouseInfo() {
  return requestJson<WarehouseInfoPayload>("/api/warehouse-info/sync", { method: "POST" });
}

export function qualificationFileDownloadUrl(fileId: string, fileName?: string) {
  const params = fileName ? `?name=${encodeURIComponent(fileName)}` : "";
  return `${API_BASE}/api/qualifications/files/${encodeURIComponent(fileId)}${params}`;
}

export function fetchWarehouses() {
  return requestJson<WarehousePayload>("/api/warehouses");
}

export type WmsProductAttributeField = "length" | "width" | "height" | "weight" | "image";
export type WmsProductAttributeTarget = {
  id: string; providerId: string; supported: boolean; warehouseNames: string[];
  fields: WmsProductAttributeField[]; reason: string;
};
export type WmsProductAttributeResult = {
  ok: boolean; id: string; skus: string[]; expiresAt: string;
  status?: "queued" | "running" | "finished" | "interrupted";
  rows: Array<{
    sku: string; productName: string; targetId: string; warehouseNames: string[];
    fields: Array<{ field: WmsProductAttributeField; status: string; reason: string; oldValue: string | number; newValue: string | number }>;
  }>;
};
const productAttributePath = "/api/wms/product-attributes";
export function fetchWmsProductAttributeTargets() {
  return requestJson<{ ok: boolean; targets: WmsProductAttributeTarget[] }>(productAttributePath + "/options");
}
export function previewWmsProductAttributeSync(input: { targetIds: string[]; skus: string[] }) {
  return requestJson<WmsProductAttributeResult>(productAttributePath + "/preview", { method: "POST", body: JSON.stringify(input) });
}
export function executeWmsProductAttributeSync(previewId: string, key: string) {
  return requestJson<WmsProductAttributeResult>(productAttributePath + "/sync", {
    method: "POST", body: JSON.stringify({ previewId }), headers: { "Idempotency-Key": key },
  });
}
export function fetchWmsProductAttributeJob(id: string) {
  return requestJson<WmsProductAttributeResult>(productAttributePath + "/jobs/" + encodeURIComponent(id));
}

export function fetchWmsProductPriceSyncOptions() {
  return requestJson<WmsProductPriceSyncOptions>("/api/wms/product-prices/options");
}

export function previewWmsProductPriceSync(warehouseIds: string[]) {
  return requestJson<WmsProductPriceSyncPreview>("/api/wms/product-prices/preview", {
    method: "POST",
    body: JSON.stringify({ warehouseIds }),
  });
}

export function executeWmsProductPriceSync(previewToken: string, idempotencyKey: string) {
  return requestJson<WmsProductPriceSyncExecution>("/api/wms/product-prices/sync", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ previewToken }),
  });
}

export function syncWarehouses() {
  return requestJson<WarehousePayload["lastSync"] & { ok: boolean }>("/api/warehouses/sync", { method: "POST" });
}

export type OverseasMonthlyMode = "shipment" | "warehouse";
export type OverseasMonthlyMetric = "shipped" | "otherOutbound" | "received" | "restocked" | "scrapped" | "awaitingReceipt" | "awaitingDisposition";
export type OverseasMonthlyKind = "shipments" | "returns" | "exceptions" | "inbounds";
type MonthlyQuantities = Record<Exclude<OverseasMonthlyMetric, "scrapped">, number> & { scrapped: number | null; requested?: number };
type MonthlyWarehouseBalance = {
  openingQty: number | null; closingQty: number | null; inboundQty: number | null;
  theoreticalQty: number | null; variance: number | null; wmsClosingQty: number | null; wmsVariance: number | null;
};
export type OverseasMonthlyIdentity = { warehouseId: string; warehouseName: string; sku: string; productName: string };
export type OverseasMonthlyRow = OverseasMonthlyIdentity & MonthlyQuantities & Partial<MonthlyWarehouseBalance> & {
  openingQty: number | null; openingCapturedAt: string; closingCapturedAt?: string; balanceNote?: string;
};
export type OverseasMonthlyReport = {
  snapshot: string;
  period: { month: string; from: string; to: string };
  mode: OverseasMonthlyMode;
  generatedAt: string;
  openingBasis: "earliest_retained" | "formal";
  openingComplete: boolean;
  openingTotal: number;
  summary: MonthlyQuantities;
  rows: OverseasMonthlyRow[];
  balance?: MonthlyWarehouseBalance;
  metricComplete?: Partial<Record<OverseasMonthlyMetric, boolean>>;
  metricCoverage?: Record<string, Partial<Record<OverseasMonthlyMetric, "verified" | "partial">>>;
  yearReview?: { month: string; warehouseId: string; warehouseName: string; checkedThrough: string;
    openingQty: number | null; closingQty: number | null; wmsOpeningQty: number | null; wmsClosingQty: number | null; wmsVariance: number | null;
    outboundDocs: number | null; outboundQty: number | null; inboundQty: number | null; pendingQty: number; scrapQty: number;
    notes: string }[];
  warehouseBalances?: (MonthlyWarehouseBalance & MonthlyQuantities & {
    warehouseId: string; warehouseName: string; openingCapturedAt: string; closingCapturedAt: string; verifiedAt: string; coverageNote: string;
  })[];
  warehouses: { id: string; name: string }[];
  coverage: { warehouseId: string; warehouseName: string; timezone: string; orderSync: string; returnSync: string; openingCapturedAt: string; closingCapturedAt?: string; notes: string }[];
  completeness: { shipments: boolean; returns: boolean; monthEnd: boolean };
  detailCounts: Record<OverseasMonthlyKind, number>;
};
type OverseasMonthlyDetail = OverseasMonthlyIdentity & Partial<MonthlyQuantities> & {
  orderNo?: string; wmsOrderNo?: string; returnNo?: string; trackingNumber?: string; date?: string; quantity?: number; kind?: string;
  expected?: number | null; initiatedAt?: string; receivedAt?: string; restockedAt?: string; scrappedAt?: string;
  shippingWarehouse?: string; receivingWarehouse?: string; shippingDate?: string; source?: string; reason?: string; notes?: string;
};
export type OverseasMonthlyDetailPage = { rows: OverseasMonthlyDetail[]; total: number; page: number; pageSize: number };
const monthlyReportPath = "/api/overseas-inventory-reconciliation/monthly";

export function fetchOverseasMonthlyReport(input: { month: string; mode: OverseasMonthlyMode; warehouseId: string; sku: string }, signal?: AbortSignal) {
  return requestJson<OverseasMonthlyReport>(monthlyReportPath + "?" + new URLSearchParams(input), { signal });
}

export function fetchOverseasMonthlyDetails(input: { snapshot: string; kind: OverseasMonthlyKind; warehouseId: string; sku: string; metric: string; page: string }, signal?: AbortSignal) {
  return requestJson<OverseasMonthlyDetailPage>(monthlyReportPath + "/details?" + new URLSearchParams(input), { signal });
}

type OverseasMonthlyExportPart = { part: number; totalParts: number; byteLength: number; data: string };

export async function downloadOverseasMonthlyReport(snapshot: string) {
  const fetchPart = (part: number) => requestJson<OverseasMonthlyExportPart>(
    monthlyReportPath + "/export?" + new URLSearchParams({ snapshot, part: String(part) }),
    { signal: AbortSignal.timeout(30_000) },
  );
  const first = await fetchPart(0);
  const parts: BlobPart[] = [];
  let bytesRead = 0;
  function appendPart(part: OverseasMonthlyExportPart) {
    if (part.part !== parts.length || part.totalParts !== first.totalParts || part.byteLength !== first.byteLength) {
      throw new Error("Excel 文件分段不完整，请重新导出。");
    }
    const decoded = atob(part.data);
    const bytes = Uint8Array.from(decoded, (value) => value.charCodeAt(0));
    bytesRead += bytes.byteLength;
    parts.push(bytes);
  }
  appendPart(first);
  for (let start = 1; start < first.totalParts; start += 4) {
    const indexes = Array.from({ length: Math.min(4, first.totalParts - start) }, (_, offset) => start + offset);
    (await Promise.all(indexes.map(fetchPart))).forEach(appendPart);
  }
  if (bytesRead !== first.byteLength) throw new Error("Excel 文件长度校验失败，请重新导出。");
  return new Blob(parts, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function fetchInventorySnapshots(date?: string, kind?: "opening" | "reference") {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (kind) params.set("kind", kind);
  const query = params.size ? `?${params}` : "";
  return requestJson<InventorySnapshotPayload>(`/api/inventory-snapshots${query}`);
}

export function captureInventorySnapshot(idempotencyKey: string) {
  return requestJson<InventorySnapshotPayload>("/api/inventory-snapshots/capture", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export async function downloadInventorySnapshotCsv(date?: string, warehouseId?: string, kind?: "opening" | "reference") {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (warehouseId) params.set("warehouseId", warehouseId);
  if (kind) params.set("kind", kind);
  const query = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${API_BASE}/api/inventory-snapshots/export${query}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    let message = "库存快照导出失败";
    try {
      const payload = await response.json();
      message = payload.message || message;
    } catch {
      // CSV endpoints return text on success; keep the default message on failure.
    }
    throw new Error(message);
  }
  return response.blob();
}

export function saveReviewTasks(snapshotId: string, rows: ReviewRow[], ownerId: string, status: string, note: string) {
  const items = rows.map(row => ({ key: row.key, version: row.task.version }));
  return requestJson<{ updated: number }>("/api/movement/review-tasks", {
    method: "POST", body: JSON.stringify({ snapshotId, items, ownerId, status, note }),
  });
}

export async function fetchReview(snapshotId: string, input: MovementQuery, signal: AbortSignal, all = false) {
  const query = new URLSearchParams({ ...input, snapshotId, mode: all ? "review-export" : "review" });
  const data = await requestJson<ReviewPage>(`/api/movement?${query}`, { signal });
  if (data.snapshotId !== snapshotId || !Array.isArray(data.rows)) throw new Error("校对数据已变化，请刷新清单。");
  return data;
}

export function fetchMovement(input: MovementQuery, signal: AbortSignal) {
  return requestJson<MovementPayload>(`/api/movement?${new URLSearchParams({ ...input, mode: "page" })}`, { signal }, true);
}

export function fetchRiskExport(input: MovementQuery, snapshotId: string, signal: AbortSignal) {
  const query = new URLSearchParams({ ...input, mode: "risks", snapshotId });
  return requestJson<{ snapshotId: string; risks: RiskExportItem[] }>(`/api/movement?${query}`, { signal });
}

export function fetchMovementDiagnostics(snapshotId: string, signal: AbortSignal) {
  const query = new URLSearchParams({ mode: "diagnostics", snapshotId });
  return requestJson<{ warehouseDiagnostics: MovementWarehouseDiagnostic[] }>(`/api/movement?${query}`, { signal });
}

export function fetchMovementHistory(input: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.date) params.set("date", input.date);
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.sku) params.set("sku", input.sku);
  if (input.timezone) params.set("timezone", input.timezone);
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<MovementHistoryPayload>(`/api/movement-history${query}`, { signal }, true);
}

export function fetchMovementComparison(input: {
  period?: MovementComparisonPeriod;
  anchorDate?: string;
  from?: string;
  to?: string;
  compareFrom?: string;
  compareTo?: string;
  warehouseId?: string;
  sku?: string;
  timezone?: string;
} = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.period) params.set("period", input.period);
  if (input.anchorDate) params.set("anchorDate", input.anchorDate);
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.compareFrom) params.set("compareFrom", input.compareFrom);
  if (input.compareTo) params.set("compareTo", input.compareTo);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.sku) params.set("sku", input.sku);
  if (input.timezone) params.set("timezone", input.timezone);
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<MovementComparisonPayload>(`/api/movement-history/compare${query}`, { signal }, true);
}

export function fetchInventoryDailyLedger(input: { from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.sku) params.set("sku", input.sku);
  if (input.timezone) params.set("timezone", input.timezone);
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<InventoryDailyLedgerPayload>(`/api/inventory-ledger${query}`, { signal });
}

export function fetchOverseasInventoryReconciliation(input: {
  period?: MovementComparisonPeriod;
  anchorDate?: string;
  from?: string;
  to?: string;
  warehouseId?: string;
  sku?: string;
  timezone?: string;
} = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.period) params.set("period", input.period);
  if (input.anchorDate) params.set("anchorDate", input.anchorDate);
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.sku) params.set("sku", input.sku);
  if (input.timezone) params.set("timezone", input.timezone);
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<OverseasInventoryReconciliationPayload>(`/api/overseas-inventory-reconciliation${query}`, { signal });
}

export function refreshOverseasInventoryReconciliation(input: {
  period?: MovementComparisonPeriod;
  anchorDate?: string;
  from?: string;
  to?: string;
  warehouseId?: string;
  sku?: string;
  timezone?: string;
} = {}) {
  return requestJson<OverseasInventoryReconciliationPayload>("/api/overseas-inventory-reconciliation/refresh", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function claimOverseasReconciliationReturn(factId: string) {
  return requestJson<{ ok: boolean; claim: { ownerId: string; ownerName: string; claimedAt: string } }>(
    `/api/overseas-inventory-reconciliation/returns/${encodeURIComponent(factId)}/claim`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function captureMovementHistory(input: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}, idempotencyKey: string) {
  return requestJson<MovementHistoryPayload>("/api/movement-history/capture", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export async function downloadMovementHistoryCsv(input: { date?: string; from?: string; to?: string; warehouseId?: string; sku?: string; timezone?: string } = {}) {
  const params = new URLSearchParams();
  if (input.date) params.set("date", input.date);
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.sku) params.set("sku", input.sku);
  if (input.timezone) params.set("timezone", input.timezone);
  const query = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${API_BASE}/api/movement-history/export${query}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    let message = "动销历史导出失败";
    try {
      const payload = await response.json();
      message = payload.message || message;
    } catch {
      // CSV endpoints return text on success; keep the default message on failure.
    }
    throw new Error(message);
  }
  return response.blob();
}

export function syncOrders(days = 90) {
  return requestJson<{ ok: boolean; jobId: string; job: OrderSyncJob; reused?: boolean }>(
    `/api/orders/sync?days=${days}`,
    { method: "POST" },
  );
}

export function startOrderSyncJob(input: { days?: number; warehouseIds?: string[] } = {}) {
  return requestJson<{ ok: boolean; jobId: string; job: OrderSyncJob; reused?: boolean }>("/api/orders/sync-jobs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchLatestOrderSyncJob() {
  return requestJson<{ ok: boolean; job: OrderSyncJob | null }>("/api/orders/sync-jobs/latest");
}

export function fetchOrderAnalysis(input: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; keyword?: string; scope?: "russia" | "shenniu" | "all" } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.dateFrom) params.set("dateFrom", input.dateFrom);
  if (input.dateTo) params.set("dateTo", input.dateTo);
  if (input.country) params.set("country", input.country);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.platform) params.set("platform", input.platform);
  if (input.shopName) params.set("shopName", input.shopName);
  if (input.projectGroup) params.set("projectGroup", input.projectGroup);
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.scope) params.set("scope", input.scope);
  params.set("view", "analysis");
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<OrderAnalysisPayload>(`/api/order-analysis${query}`, { signal }, true);
}

export function fetchPerformanceAnalytics(input: { dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopName?: string; projectGroup?: string; brand?: string; keyword?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  Object.entries(input).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<PerformanceAnalyticsPayload>(`/api/performance-analytics${query}`, { signal }, true);
}

export function updatePerformanceExchangeRates(rates: Array<{ currency: string; rateToCny: number; effectiveDate?: string }>) {
  return requestJson<{ ok: boolean; exchangeRates: PerformanceAnalyticsPayload["exchangeRates"]; updatedAt: string }>("/api/performance-analytics/exchange-rates", {
    method: "PATCH",
    body: JSON.stringify({ rates }),
  });
}

export function updatePerformancePackagingFeeRules(rules: PerformancePackagingFeeRule[]) {
  return requestJson<{ ok: boolean; packagingFeeRules: PerformancePackagingFeeRule[]; updatedAt: string }>("/api/performance-analytics/packaging-fees", {
    method: "PATCH",
    body: JSON.stringify({ rules }),
  });
}

export type MonthlyValueFilters = {
  month?: string; warehouseId?: string; country?: string; keyword?: string; versionId?: string; previousVersionId?: string; page?: number;
};
export type MonthlyValueVersion = {
  id: string; version: number; month: string; status: "draft" | "confirmed"; reason: string;
  generatedAt: string; confirmedAt: string; confirmedBy: string;
};
export type MonthlyValueStock = {
  onHandQty: number | null; missingCostCount: number; estimatedCostCount: number; complete: boolean;
  valueCents: number | null; confirmedCents: number | null; estimatedCents: number | null; transitValueCents: number | null;
  inTransitQty: number | null; waitInQty: number | null; faultyQty: number | null; temporaryQty: number | null;
};
type MonthlyValueWarehouse = MonthlyValueStock & {
  warehouseId: string; warehouseName: string; country: string; known: boolean; capturedAt: string; source: string; knownQty: number;
};
type MonthlyValueChange = { changeCents: number | null; quantityCents: number | null; priceCents: number | null };
type MonthlyValueSku = {
  unitCostCny: number | null; valueCents: number | null; transitValueCents: number | null;
  availableQty: number; lockedQty: number; inTransitQty: number | null; waitInQty: number | null;
  faultyQty: number | null; temporaryQty: number | null; capturedAt: string; source: string;
  costBasis: string; costEvidence: string; costRevision: string; costEffectiveDate: string; rateEffectiveDate: string;
  currency: string; foreignUnitCost: number | null; rateToCny: number | null; reliability: "confirmed" | "estimated" | "missing";
};
export type MonthlyValueRow = MonthlyValueChange & {
  warehouseId: string; warehouseName: string; country: string; sku: string; productName: string;
  current: MonthlyValueSku | null; previous: MonthlyValueSku | null; startQty: number | null; endQty: number | null;
  startValue: number | null; endValue: number | null;
};
export type MonthlyValueSummary = MonthlyValueChange & {
  ok: boolean; month: string; previousMonth: string; inProgress: boolean; firstMonth: string; nowMonth: string; total: number;
  boundary: { date: string; costDate: string; basis: "formal" | "earliest_retained" };
  version: MonthlyValueVersion | null; previousVersion: MonthlyValueVersion | null; versions: MonthlyValueVersion[];
  coverage: (MonthlyValueChange & { current: MonthlyValueWarehouse; previous: MonthlyValueWarehouse })[];
  currentTotal: MonthlyValueStock & { warehousesKnown: number; warehousesExpected: number };
  previousTotal: MonthlyValueStock; canConfirm: boolean; permissions: { manage: boolean };
  options: { value: string; label: string; country: string }[];
  trend: { month: string; valueCents: number | null; confirmedCents: number | null; status: "draft" | "confirmed" | "missing" | "in_progress" }[];
};
export type InventoryValuePageResult = { ok: boolean; page: number; pageSize: number; total: number };

function inventoryValueQuery(input: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) if (value !== undefined) params.set(key, String(value));
  return params.size ? "?" + params : "";
}

export function fetchInventoryValueDetails(input: {
  period: InventoryValuePeriod; warehouseId?: string; country?: string; keyword?: string; page: number; onlyMissing: boolean; sort: "change" | "value";
}, signal?: AbortSignal) {
  return requestJson<InventoryValuePageResult & { rows: InventoryValuePayload["rows"] }>(
    "/api/inventory-value" + inventoryValueQuery({ ...input, view: "details" }), { signal });
}

export function fetchInventoryValueMissingCosts(input: { period: InventoryValuePeriod; warehouseId?: string; country?: string; keyword?: string }) {
  return requestJson<{ ok: boolean; missingCosts: InventoryValuePayload["missingCosts"] }>(
    "/api/inventory-value" + inventoryValueQuery({ ...input, view: "missing" }));
}

export function fetchMonthlyInventoryValue(filters: MonthlyValueFilters, signal?: AbortSignal) {
  return requestJson<MonthlyValueSummary>("/api/inventory-value/monthly" + inventoryValueQuery(filters), { signal });
}

export function fetchMonthlyInventoryValueDetails(filters: MonthlyValueFilters, signal?: AbortSignal) {
  return requestJson<InventoryValuePageResult & { rows: MonthlyValueRow[] }>("/api/inventory-value/monthly/details" + inventoryValueQuery(filters), { signal });
}

export function updateMonthlyInventoryValue(action: "confirm" | "rebuild", input: { month: string; versionId?: string; reason?: string }) {
  return requestJson<{ ok: boolean; versionId: string; changed?: boolean }>("/api/inventory-value/monthly/" + action,
    { method: "POST", body: JSON.stringify(input) });
}

export async function downloadMonthlyInventoryValue(filters: MonthlyValueFilters) {
  const response = await fetch(`${API_BASE}/api/inventory-value/monthly/export${inventoryValueQuery(filters)}`, { headers: authHeaders() });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || "货值导出失败，请重试。");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `海外仓货值_${filters.month}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function fetchInventoryValue(input: { period?: InventoryValuePeriod; warehouseId?: string; country?: string; keyword?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams({ view: "summary" });
  if (input.period) params.set("period", input.period);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.country) params.set("country", input.country);
  if (input.keyword) params.set("keyword", input.keyword);
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<InventoryValuePayload>(`/api/inventory-value${query}`, { signal });
}


export type SlowRiskLevel = "clearance" | "watch" | "verify" | "moving" | "normal" | "supplies";
export type SlowRiskFilters = { warehouseId?: string; country?: string; keyword?: string; level?: SlowRiskLevel | ""; rentMonth?: string; page?: number };
export type SlowRiskCoverage = {
  stockSkus: number; movingSkus: number; zeroSalesSkus: number; unknownSalesSkus: number;
  batchSkus: number; recentInboundSkus: number; periodRentSkus: number; activeRentSkus: number; valuedSkus: number;
  shipmentWindow: { from: string; to: string }; disputedMonths: string[]; warehouseOnlyRent: boolean;
};
export type SlowRiskWarehouse = {
  coverage?: SlowRiskCoverage;
  id: string; name: string; country: string; timezone: string; window: { from: string; to: string };
  stockAt: string; orderAt: string; rentAt: string; rentSource: string; stockKnown: boolean; salesComplete: boolean; rentCovered: boolean;
  periodRent: number | null; pendingRent: number | null; hasRestrictedTotals: boolean; needsReview: boolean;
  clearanceCount: number; clearanceQty: number; clearanceValue: number; clearancePeriodRent: number | null;
};
export type SlowRiskRow = {
  warehouseId: string; warehouseName: string; country: string; sku: string; name: string;
  available: number | null; locked: number | null; onHand: number | null; maxAge: number | null; agedAvailable: number | null;
  value: number | null; unitCost: number | null; costSource: string; costEffectiveOn: string;
  sales30: number | null; salesComplete: boolean; lastSale: string;
  salesEvidence?: "activity" | "zero" | "unknown"; soldToday?: boolean; recentFirstInbound?: boolean;
  periodRentStatus?: "confirmed" | "warehouse_only" | "fx_missing" | "missing";
  periodRent: number | null; activeRent: number | null; ratio: number | null; through: string; highRent: boolean;
  level: SlowRiskLevel; recommendation: string; clearanceQty: number; clearanceLotIds: string[]; reasons: string[];
};
export type SlowRiskRentAmount = {
  billNo: string; currency: string; amount: number; amountCny: number | null; rate: number | null; rateDate: string; source: string;
};
export type SlowRiskBill = SlowRiskRentAmount & { chargeOn: string; confirmed: boolean };
export type SlowRiskLine = SlowRiskRentAmount & { sku: string; lineId: string; lotId: string; from: string; to: string; billedQty: number | null };
export type SlowRiskLot = {
  id: string; sku: string; age: number; shelvedOn: string; observedOn: string; availableQty: number; qty: number; rent: number | null;
};
export type SlowRiskRowDetail = SlowRiskRow & { rentLines: SlowRiskLine[]; lots: SlowRiskLot[] };
export type SlowRiskReport = {
  generatedAt: string; options: Array<Pick<SlowRiskWarehouse, "id" | "name" | "country">>; warehouses: SlowRiskWarehouse[];
  rows: SlowRiskRow[]; total: number; page: number; pageSize: number; canImport: boolean;
};
export type SlowRiskImportPreview = {
  token: string; billCount: number; lineCount: number; lotCount: number;
  groups: Array<{ billNo: string; chargeOn: string; currency: string; amount: number; lineAmount: number; existing: boolean }>;
  errors: Array<{ row?: number; sku?: string; message: string }>;
  samples: SlowRiskLine[]; lotSamples: SlowRiskLot[];
};
const slowRiskPath = "/api/inventory/slow-moving-risk";

function slowRiskQuery(input: SlowRiskFilters & { sku?: string }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) if (value) params.set(key, String(value));
  return "?" + params.toString();
}

export function fetchSlowMovingRisk(input: SlowRiskFilters, signal?: AbortSignal) {
  return requestJson<SlowRiskReport>(slowRiskPath + slowRiskQuery(input), { signal });
}
export function fetchSlowMovingRiskDetail(warehouseId: string, sku: string, rentMonth?: string, signal?: AbortSignal) {
  return requestJson<{ row: SlowRiskRowDetail }>(slowRiskPath + "/detail" + slowRiskQuery({ warehouseId, sku, rentMonth }), { signal });
}
export function fetchSlowMovingRiskBills(warehouseId: string, rentMonth?: string, signal?: AbortSignal) {
  return requestJson<{ bills: SlowRiskBill[] }>(slowRiskPath + "/bills" + slowRiskQuery({ warehouseId, rentMonth }), { signal });
}
export function previewSlowMovingRentImport(warehouseId: string, file: File) {
  return requestJson<SlowRiskImportPreview>(slowRiskPath + "/import/preview" + slowRiskQuery({ warehouseId }), {
    method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" },
  });
}
export function confirmSlowMovingRentImport(warehouseId: string, token: string) {
  return requestJson<{ ok: boolean }>(slowRiskPath + "/import/confirm" + slowRiskQuery({ warehouseId }), {
    method: "POST", body: JSON.stringify({ token }),
  });
}
export async function downloadSlowMovingWorkbook(input: SlowRiskFilters, template = false) {
  const path = template ? "/import/template" : "/export";
  const response = await fetch(API_BASE + slowRiskPath + path + slowRiskQuery(input), { headers: authHeaders() });
  if (!response.ok || !response.headers.get("Content-Type")?.includes("spreadsheetml")) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || "Excel 下载失败，请刷新后重试。");
  }
  return response.blob();
}

export function importInventoryValueCosts(rows: Array<Pick<PerformanceSupplementalProductCost, "sku" | "countryKey" | "countryName" | "productName" | "unitCostCny" | "effectiveDate" | "enabled" | "note">>) {
  return requestJson<{ ok: boolean; importedCount: number; updatedAt: string; errors?: Array<{ row: number; sku?: string; message: string }> }>("/api/inventory-value/supplemental-costs", {
    method: "PATCH",
    body: JSON.stringify({ rows }),
  });
}

export function updateUserNotificationProfile(id: string, input: { notificationTeamId: string; wecomUserId: string; mentionOnProgress: boolean }) {
  return requestJson<UserManagementPayload & { user: AuthUser }>(`/api/users/${encodeURIComponent(id)}/notification-profile`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function refreshAiConfig() {
  return requestJson<AiConfigPayload>("/api/ai/config/refresh", { method: "POST" });
}

export function submitAiJob(input: {
  kind?: "model";
  category: "chat" | "image" | "video";
  model?: string;
  prompt?: string;
  messages?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  images?: string[];
  params?: Record<string, string | number>;
} | {
  kind: "workflow";
  workflowId: string;
  inputs: Record<string, unknown>;
  clientReferenceId?: string;
}) {
  return requestJson<{ ok: boolean; job: AiJob }>("/api/ai/jobs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchAiJob(jobId: string) {
  return requestJson<{ ok: boolean; job: AiJob }>(`/api/ai/jobs/${encodeURIComponent(jobId)}`);
}

export type CostPreviewData = {
  previous: (PerformanceSupplementalProductCost | null)[];
  actions: string[];
  previewToken: string;
};

export function getPerformanceRefreshStatus(signal: AbortSignal) {
  return requestJson<{ running: boolean; stage: string }>("/api/performance-analytics/refresh-status", { signal });
}

export function previewSupplementalCosts(rows: PerformanceSupplementalProductCost[]) {
  return requestJson<CostPreviewData>("/api/performance-analytics/supplemental-costs/preview", {
    method: "POST", body: JSON.stringify({ rows }),
  });
}

export function importPerformanceSupplementalProductCosts(rows: PerformanceSupplementalProductCost[], previewToken: string) {
  return requestJson<{ importedCount: number }>("/api/performance-analytics/supplemental-costs/confirm", {
    method: "POST", body: JSON.stringify({ rows, previewToken }),
  });
}

export function syncPerformanceExchangeRates() {
  return requestJson<{
    ok: boolean;
    sync: NonNullable<PerformanceAnalyticsPayload["exchangeRateSync"]> & { skipped?: boolean; message?: string };
    exchangeRates: PerformanceAnalyticsPayload["exchangeRates"];
  }>("/api/performance-analytics/exchange-rates/sync", { method: "POST" });
}

export function syncMiaoshouPerformance(input: { dateFrom?: string; dateTo?: string; days?: number } = {}) {
  return requestJson<{
    ok: boolean;
    sync: NonNullable<PerformanceAnalyticsPayload["transactionSource"]>["sync"] & { skipped?: boolean; message?: string };
  }>("/api/performance-analytics/miaoshou/sync", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type MiaoshouRevenueBasis = "payAmount" | "orderAmount" | "productAmount" | "escrowAmount";

export type MiaoshouShopReconciliation = {
  shopKey: string;
  shopName: string;
  platform: string;
  country: string;
  projectGroup: string;
  miaoshouShopId: string;
  miaoshouMatchSource: string;
  enabled: boolean;
  effective: boolean;
  activationEligible: boolean;
  blockers: string[];
  eligibleOrderCount: number;
  matchedOrderCount: number;
  orderMatchRate: number;
  quantityVarianceRate: number;
  amountVarianceRate: number;
  comparableAmountOrders: number;
  refundFinalizationRate: number;
  cancelledOutboundOrders: number;
  miaoshouOnlyOrderCount: number;
};

export function updateMiaoshouShopActivation(shopKeys: string[], enabled: boolean) {
  return requestJson<{ ok: boolean; revenueSource: string; enabledShopKeys: string[] }>("/api/performance-analytics/miaoshou-shops", {
    method: "PATCH",
    body: JSON.stringify({ shopKeys, enabled }),
  });
}

export function updateShopMiaoshouBinding(shopKey: string, miaoshouShopId: string | null) {
  return requestJson<{ ok: boolean; shopKey: string; miaoshouShopId: string }>("/api/shop-directory/miaoshou-binding", {
    method: "PATCH",
    body: JSON.stringify({ shopKey, miaoshouShopId }),
  });
}

export type PerformanceSummaryGroup = "total" | "day" | "shop" | "warehouse" | "country" | "platform" | "projectGroup" | "source" | "shopDay" | "sku" | "brand";

export function fetchPerformanceSummary(input: { groupBy?: PerformanceSummaryGroup; dateFrom?: string; dateTo?: string; country?: string; warehouseId?: string; platform?: string; shopKey?: string; projectGroup?: string; brand?: string; revenueSource?: string; limit?: number } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return requestJson<{ ok: boolean; groupBy: string; backend: string; table: string; rows: Array<Record<string, string | number>>; queryDurationMs: number; store: NonNullable<PerformanceAnalyticsPayload["summaryStore"]> }>(`/api/performance-analytics/summary?${params.toString()}`, { signal });
}

export type MiaoshouAfterSalesGap = { kind: "return" | "cancellation"; platform: string; dateFrom: string; dateTo: string; error: string; failedAt: string };

export function updatePerformanceRevenueBasis(revenueBasis: MiaoshouRevenueBasis) {
  return requestJson<{ ok: boolean; revenueBasis: MiaoshouRevenueBasis; updatedAt: string }>("/api/performance-analytics/revenue-basis", {
    method: "PATCH",
    body: JSON.stringify({ revenueBasis }),
  });
}

export function updatePerformanceRevenueSource(revenueSource: "wms" | "shadow" | "miaoshou") {
  return requestJson<{ ok: boolean; revenueSource: string; updatedAt: string }>("/api/performance-analytics/revenue-source", {
    method: "PATCH",
    body: JSON.stringify({ revenueSource }),
  });
}

export function updateShopProjectGroup(input: { shopKeys: string[]; projectGroup?: string; ownerId?: string; ownerName?: string; viewerIds?: string[]; shopUrl?: string }) {
  return requestJson<{
    ok: boolean;
    updatedCount: number;
    projectGroup?: string;
    ownerId?: string;
    ownerName?: string;
    viewerIds?: string[];
    viewerNames?: string[];
    shopUrl?: string;
    shopDirectory: ShopDirectoryPayload;
  }>("/api/shop-directory/project-group", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateOrderShopAlias(input: { shopName: string; alias: string }) {
  return requestJson<{ ok: boolean; shopName: string; alias: string }>("/api/order-analysis/shop-alias", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchStockup(view = "full", options: { inboundLimit?: number } = {}) {
  const query = new URLSearchParams({ view });
  if (options.inboundLimit) query.set("inboundLimit", String(options.inboundLimit));
  return requestJson<StockupPayload>(`/api/stockup?${query.toString()}`);
}

export function fetchStockupWorkflow() {
  return requestJson<StockupWorkflowPayload>("/api/stockup/workflow");
}

export function createWorkflowDemand(input: {
  productSourceType: "已有产品" | "外采新品";
  productRecordId?: string;
  sku?: string;
  productName: string;
  requestedQty: number;
  unit?: string;
  specification?: string;
  project?: string;
  platform?: string;
  destinationCountry?: string;
  destinationWarehouseRecordId?: string;
  destinationWarehouseName?: string;
  stockupMethod?: string;
  priority?: string;
  expectedArrivalAt?: string;
  reason?: string;
  dryRun?: boolean;
}) {
  return requestJson<{ ok: boolean; dryRun: boolean; demandRecordId?: string; productRecordId?: string; demandBatchNo: string; temporaryProductNo: string; warning?: string }>("/api/stockup/workflow/demands", { method: "POST", body: JSON.stringify(input) });
}

export function createWorkflowExecution(input: { demandRecordId: string; plannedQty: number; executionMode: string; supplyMode?: string; expectedCompletedAt?: string; baseCurrency?: string; baseExchangeRate?: number; baseUnitCost?: number; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; orderNo: string; orderRecordId?: string; lineRecordId?: string; detailLinked?: boolean }>("/api/stockup/workflow/executions", { method: "POST", body: JSON.stringify(input) });
}

export function cancelWorkflowExecution(input: { stockupOrderRecordId: string; reason?: string; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; stockupOrderRecordId: string; orderNo?: string; orderStatus: string; cancelledQty: number; reopenedDemandCount: number; reason: string }>("/api/stockup/workflow/executions/cancel", { method: "POST", body: JSON.stringify(input) });
}

export function updateWorkflowExecutionLine(input: { stockupLineRecordId: string; orderedQty: number; completedQty: number; qualifiedQty: number; actualBaseUnitCost: number; status?: string; exceptionReason?: string; actualReadyAt?: string; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; stockupLineRecordId?: string; stockupOrderRecordId?: string; status: string; orderStatus: string; totals: { orderedQty: number; completedQty: number; shippedQty: number; receivedQty: number; allReady: boolean } }>("/api/stockup/workflow/execution-lines", { method: "PATCH", body: JSON.stringify(input) });
}

export function rollbackWorkflowExecutionLine(input: { stockupLineRecordId: string; reason?: string; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; stockupLineRecordId?: string; stockupOrderRecordId?: string; rollbackStage: string; status: string; orderStatus: string; reason: string }>("/api/stockup/workflow/execution-lines/rollback", { method: "POST", body: JSON.stringify(input) });
}

export function createWorkflowShipment(input: { stockupOrderRecordId: string; carrier?: string; trackingNo?: string; transportMode?: string; destinationWarehouseConnectionId: string; destinationWarehouseRecordId?: string; destinationWarehouseName?: string; destinationCountry?: string; shippedAt?: string; defaultAllocationMethod?: string; lines: Array<{ stockupLineRecordId: string; shippedQty: number; totalWeightKg: number; totalVolumeM3: number; baseUnitCostCny?: number }>; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; shipmentRecordId?: string; shipmentNo?: string; lineCount?: number; wmsPushTask?: StockupWmsPushTask | null; wmsTaskWarning?: string }>("/api/stockup/workflow/shipments", { method: "POST", body: JSON.stringify(input) });
}

export function confirmWorkflowWmsPush(taskId: string) {
  return requestJson<{ ok: boolean; alreadyPushed: boolean; writebackWarning?: string; task: StockupWmsPushTask }>("/api/stockup/workflow/wms-pushes/confirm", {
    method: "POST",
    body: JSON.stringify({ taskId }),
  });
}

export function voidWorkflowShipment(input: { shipmentRecordId: string; reason?: string; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; shipmentRecordId: string; shipmentNo?: string; status: string; reversedLineCount: number; reason: string }>("/api/stockup/workflow/shipments/void", { method: "POST", body: JSON.stringify(input) });
}

export function fetchSkuCodingCenter() {
  return requestJson<SkuCodingCenterPayload>("/api/stockup/workflow/product-coding");
}

export function updateSkuCodingRule(input: Partial<SkuCodingRule> & { name: string; prefix: string; digits: number }) {
  return requestJson<{ ok: boolean; rule: SkuCodingRule; codingCenter: SkuCodingCenterPayload }>("/api/stockup/workflow/product-coding/rules", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function reserveWorkflowSku(input: { productRecordId: string; ruleId: string; mode?: "direct"; productName?: string; product?: Record<string, unknown> }) {
  return requestJson<{ ok: boolean; reservation: SkuCodingReservation }>("/api/stockup/workflow/product-coding/reservations", { method: "POST", body: JSON.stringify(input) });
}

export function cancelWorkflowSkuReservation(reservationId: string, reason = "") {
  return requestJson<{ ok: boolean; reservation: SkuCodingReservation }>(`/api/stockup/workflow/product-coding/reservations/${encodeURIComponent(reservationId)}`, {
    method: "DELETE",
    body: JSON.stringify({ reason }),
  });
}

export function completeWorkflowProductCoding(input: { productRecordId: string; sku?: string; reservationId?: string; mode?: "direct" | "queue"; productName?: string; product?: Record<string, unknown>; warehouseConnectionIds?: string[]; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun?: boolean; productRecordId?: string; sourceProductRecordId?: string; demandRecordId?: string; sku?: string; status?: string; reservationId?: string; message?: string; warehouseResults?: SkuCodingWarehouseResult[] }>("/api/stockup/workflow/product-coding", { method: "POST", body: JSON.stringify(input) });
}

export function retryWorkflowWmsProduct(reservationId: string, warehouseConnectionIds?: string[]) {
  return requestJson<SkuCodingReservation & { ok: boolean }>(`/api/stockup/workflow/product-coding/reservations/${encodeURIComponent(reservationId)}/retry`, {
    method: "POST",
    body: JSON.stringify({ warehouseConnectionIds }),
  });
}

export function previewStockupCost(input: {
  shipmentRecordId?: string;
  shipment?: StockupWorkflowShipment;
  fees?: Array<Partial<StockupWorkflowFee>>;
  costType?: "预估" | "正式" | "调整";
  version?: number;
  riskRate?: number;
}) {
  return requestJson<StockupCostPreview>("/api/stockup/workflow/cost-preview", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createShipmentFee(input: {
  shipmentRecordId: string;
  feeStage: "预估" | "实际" | "调整";
  feeType: string;
  feeName?: string;
  vendor?: string;
  invoiceNo?: string;
  occurredAt?: string;
  originalAmount: number;
  currency: string;
  exchangeRate: number;
  includedInLandedCost: boolean;
  allocationMethod: "weight" | "volume" | "quantity" | "value" | "manual";
  description?: string;
  dryRun?: boolean;
}) {
  return requestJson<{ ok: boolean; dryRun: boolean; dataId?: string; preview: StockupCostPreview }>("/api/stockup/workflow/fees", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createStockupCostBatches(input: {
  shipmentRecordId: string;
  costType: "预估" | "正式" | "调整";
  riskRate?: number;
  note?: string;
  dryRun?: boolean;
}) {
  return requestJson<{ ok: boolean; dryRun: boolean; version: number; created?: Array<{ shipmentLineId: string; dataId: string }>; preview: StockupCostPreview }>("/api/stockup/workflow/cost-batches", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function lockStockupCostVersion(input: { shipmentRecordId: string; version: number; dryRun?: boolean }) {
  return requestJson<{ ok: boolean; dryRun: boolean; shipmentRecordId: string; version: number; lockedCount?: number }>("/api/stockup/workflow/cost-batches/lock", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function syncStockupOrders() {
  return requestJson<StockupPayload>("/api/stockup/sync", { method: "POST" });
}

export type StockupCapital = {
  date: string; orderSyncedAt: string; inventorySyncedAt: string; complete: boolean;
  knownValue: number; slowValue: number; missing: number; evaluated: number; uncertain: number;
  quotes: Array<{ sku: string; country: string; unit: string; unitCost: number | null; source: string }>;
  slow: Array<{ sku: string; country: string; status: string; unit: string; availableQty: number;
    sales30: number; sales90: number; daysCover: number | null; value: number | null }>;
};

export type CapitalOverview = Omit<StockupCapital, "quotes"> & {
  slowCount: number; slowMissing: number; urgentCount: number;
  urgent: Pick<StockupCapital["slow"][number], "sku" | "country" | "status" | "daysCover" | "sales30" | "unit">[];
};

export function fetchCapitalOverview(signal: AbortSignal) {
  return requestJson<CapitalOverview>("/api/stockup/capital?view=overview", { signal });
}

export function fetchStockupCapital(signal: AbortSignal) {
  return requestJson<StockupCapital>("/api/stockup/capital", { signal });
}

type StockupProfitBucket = { lines: number; amount: number; margin: number | null } | null;
export type StockupChecks = {
  purchases: Array<{ orders: number; quantities: { unit: string; quantity: number }[] } | null> | null;
  profit: null | { state: "updating" | "unavailable" } | {
    state: "ready"; materializedAt: string; filters: { dateFrom: string; dateTo: string };
    items: { total: number; missing: number; negative: number; gross: StockupProfitBucket; contribution: StockupProfitBucket }[];
  };
};

export function checkStockupRecommendations(items: { sku: string; country: string }[], signal: AbortSignal) {
  return requestJson<StockupChecks>("/api/stockup/recommendations/check", {
    method: "POST", body: JSON.stringify({ items }), signal,
  });
}

export function acceptStockupRecommendation(input: { recommendationKey?: string; recommendation: StockupRecommendation; note?: string }) {
  return requestJson<StockupPayload>("/api/stockup/recommendations/accept", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function abandonStockupRecommendation(input: { recommendationKey?: string; recommendation: StockupRecommendation; note?: string }) {
  return requestJson<StockupPayload>("/api/stockup/recommendations/abandon", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function restoreStockupRecommendation(input: { recommendationKey?: string; recommendation: StockupRecommendation; note?: string }) {
  return requestJson<StockupPayload>("/api/stockup/recommendations/restore", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createStockupPlan(input: {
  recommendationKey?: string;
  recommendation: StockupRecommendation;
  quantity?: number;
  planType?: "purchase" | "outsourcing";
  owner?: string;
  expectedArrivalAt?: string;
  note?: string;
}) {
  return requestJson<StockupPayload>("/api/stockup/plans", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateStockupPlanStatus(id: string, status: StockupPlan["status"]) {
  return requestJson<StockupPayload>(`/api/stockup/plans/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function syncOutsourcingOrders() {
  return requestJson<{ ok: boolean; syncedAt: string; counts: { orders: number } }>("/api/outsourcing-orders/sync", { method: "POST" });
}

export function fetchOutsourcingOrders() {
  return requestJson<{
    ok: boolean;
    syncedAt: string;
    orders: OutsourcingProductionOrder[];
    counts?: { orders?: number };
  }>("/api/outsourcing-orders");
}

export type CreateWarehouseInput = {
  name: string;
  country: string;
  providerId: string;
  baseUrl: string;
  warehouseCode: string;
  warehouseId?: string;
  appKey?: string;
  appSecret?: string;
  clientId?: string;
  clientSecret?: string;
  token?: string;
};

export function createWarehouseConnection(input: CreateWarehouseInput) {
  return requestJson<{ ok: boolean; warehouses: WarehouseConnection[] }>("/api/warehouses", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWarehouseConnection(id: string, input: CreateWarehouseInput) {
  return requestJson<{ ok: boolean; warehouses: WarehouseConnection[] }>(`/api/warehouses/${encodeURIComponent(id)}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteWarehouseConnection(id: string) {
  return requestJson<{ ok: boolean; deletedId: string; warehouses: WarehouseConnection[] }>(`/api/warehouses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function exportWarehouseConnections() {
  return requestJson<WarehouseExportPayload>("/api/warehouses/export");
}

export function importWarehouseConnections(payload: unknown) {
  return requestJson<{ ok: boolean; importedCount: number; warehouses: WarehouseConnection[] }>("/api/warehouses/import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function testWarehouseConnection(input: CreateWarehouseInput & { id?: string }) {
  return requestJson<WarehouseTestResult>("/api/warehouses/test", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchMiaoshou() {
  return requestJson<MiaoshouPayload>("/api/miaoshou");
}

export function fetchStockupCollaborationRequests(filters: { page?: number; pageSize?: number; status?: string; keyword?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value) !== "") query.set(key, String(value));
  });
  return requestJson<StockupRequestListPayload>(`/api/stockup/collaboration/requests?${query.toString()}`);
}

export function fetchStockupCollaborationWarehouses() {
  return requestJson<{
    ok: boolean;
    warehouses: StockupWarehouseOption[];
    projectTeams: Array<{ id: string; name: string }>;
    defaultTeamId: string;
  }>("/api/stockup/collaboration/warehouses");
}

export function fetchStockupCollaborationProducts(keyword = "") {
  const query = new URLSearchParams({ limit: "10000" });
  if (keyword.trim()) query.set("keyword", keyword.trim());
  return requestJson<{ ok: boolean; total: number; products: CatalogProduct[] }>(`/api/stockup/collaboration/products?${query.toString()}`);
}

export function fetchStockupDomesticWarehouses() {
  return requestJson<{ ok: boolean; warehouses: DomesticWarehouse[] }>("/api/stockup/collaboration/domestic-warehouses");
}

export function fetchStockupDomesticAvailability(warehouseId: string, skus: string[]) {
  const params = new URLSearchParams({ warehouseId, skus: skus.join(",") });
  return requestJson<{ ok: boolean; warehouse: DomesticWarehouse; queriedAt: string; items: Array<{ warehouseId: string; warehouseName: string; sku: string; productId: string; productName: string; imageUrl: string; unit: string; onHandQty: number; reservedQty: number; availableQty: number; knownLotQty: number; untrackedQty: number; lotCount: number; cartonProfiles: Array<{ unitsPerCarton: number; cartonLengthCm: number; cartonWidthCm: number; cartonHeightCm: number; cartonWeightKg: number; availableQty: number; fullCartons: number; looseUnits: number }>; lots: DomesticInventoryLot[] }> }>(`/api/stockup/collaboration/domestic-availability?${params}`);
}

export function fetchStockupCollaborationRequest(requestId: string, signal?: AbortSignal) {
  return requestJson<{ ok: boolean; request: StockupRequest }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}`, { signal });
}

export function previewStockupFulfillmentRoute(requestId: string, payload: Record<string, unknown> = {}, signal?: AbortSignal) {
  return requestJson<StockupRoutePreview>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/route-preview`, {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function updateProjectGroupTeams(teams: ShopDirectoryPayload["projectGroupTeams"]) {
  return requestJson<{ ok: boolean; shopDirectory: ShopDirectoryPayload }>("/api/shop-directory/project-group-teams", {
    method: "POST",
    body: JSON.stringify({ teams }),
  });
}

export async function exportShopDirectory() {
  const response = await fetch(`${API_BASE}/api/shop-directory/export`, { headers: authHeaders() });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "店铺归属导出失败。");
  }
  return response.blob();
}

export async function importShopDirectory(file: File) {
  const response = await fetch(`${API_BASE}/api/shop-directory/import`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "店铺归属导入失败。");
  return payload as { ok: boolean; importedCount: number; shopDirectory: ShopDirectoryPayload };
}

export function fetchShopDirectoryUserOptions() {
  return requestJson<{ ok: boolean; users: Array<{ id: string; username: string; displayName: string; role: string; roleLabel: string }> }>("/api/shop-directory/user-options");
}

export function fetchStockupRouteReconciliation(requestId: string) {
  return requestJson<{
    ok: boolean;
    requestId: string;
    requestNo: string;
    routePlanVersion: number;
    summary: { requestedQty: number; currentPlannedQty: number; allocationCount: number; purchaseLineCount: number; warehouseLineCount: number; shipmentLineCount: number; reservationCount: number };
    warnings: Array<{ code: string; level: "warning" | "danger"; message: string }>;
    requiresAdminReview: boolean;
    canCreateFreshPlan: boolean;
    generatedAt: string;
  }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/route-reconciliation`);
}

export function confirmStockupFulfillmentRoute(requestId: string, payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; request: StockupRequest; planVersion: number; idempotentReplay: boolean }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/route-confirm`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function addStockupCollaborationRequestProducts(requestId: string, payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; request: StockupRequest; idempotentReplay: boolean }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/lines`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function replanStockupFulfillmentRoute(requestId: string, payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; request: StockupRequest; planVersion: number; idempotentReplay: boolean }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/route-replan`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function linkStockupOutsourcingAllocation(allocationId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; request: StockupRequest }>(`/api/stockup/collaboration/fulfillment-allocations/${encodeURIComponent(allocationId)}/link-outsourcing`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function recoverStockupFulfillmentReservation(allocationId: string) {
  return requestJson<{ ok: boolean; request: StockupRequest }>(`/api/stockup/collaboration/fulfillment-allocations/${encodeURIComponent(allocationId)}/recover-reservation`, {
    method: "POST",
    body: "{}",
  });
}

export function confirmStockupTransferAllocation(allocationId: string, payload: Record<string, unknown> = {}, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; request: StockupRequest; transfer?: DomesticInventoryTransfer }>(`/api/stockup/collaboration/fulfillment-allocations/${encodeURIComponent(allocationId)}/confirm-transfer`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function syncStockupTransferAllocation(allocationId: string) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; request: StockupRequest; transfer?: DomesticInventoryTransfer }>(`/api/stockup/collaboration/fulfillment-allocations/${encodeURIComponent(allocationId)}/sync-transfer`, {
    method: "POST",
    body: "{}",
  });
}

export function updateStockupProductSupplyMode(productRefId: string, defaultSupplyMode: string) {
  return requestJson<{ ok: boolean; productRefId: string; defaultSupplyMode: string; updatedAt: string }>(`/api/stockup/collaboration/product-refs/${encodeURIComponent(productRefId)}/supply-mode`, {
    method: "PATCH",
    body: JSON.stringify({ defaultSupplyMode }),
  });
}

export function createStockupIdempotencyKey() {
  const browserCrypto = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (browserCrypto && typeof browserCrypto.randomUUID === "function") return browserCrypto.randomUUID();
  return `stockup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function createStockupCollaborationRequest(payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; requestId: string; requestNo: string; status: string; notification?: { status: "sent" | "partial" | "failed" | "skipped"; message: string; teamName?: string; delivered?: number; failed?: number } }>("/api/stockup/collaboration/requests", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function updateStockupCollaborationRequest(requestId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; request: StockupRequest }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function changeStockupCollaborationRequest(requestId: string, action: "submit" | "accept" | "request-changes" | "reject" | "cancel" | "restore" | "rollback", payload: Record<string, unknown> = {}) {
  return requestJson<{ ok: boolean; request: StockupRequest }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/${action}`, { method: "POST", body: JSON.stringify(payload) });
}

export function createStockupCollaborationTask(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; task: Record<string, unknown> }>("/api/stockup/collaboration/tasks", { method: "POST", body: JSON.stringify(payload) });
}

export function updateStockupCollaborationTask(taskId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; task: Record<string, unknown> }>(`/api/stockup/collaboration/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function fetchStockupCollaborationShipments(status = "") {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return requestJson<{ ok: boolean; shipments: StockupShipment[] }>(`/api/stockup/collaboration/shipments${query}`);
}

export function createStockupCollaborationShipment(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>("/api/stockup/collaboration/shipments", { method: "POST", body: JSON.stringify(payload) });
}

export type StockupDomesticAvailabilitySummaryItem = {
  sku: string;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  warehouses: Array<{ warehouseId: string; warehouseName: string; onHandQty: number; reservedQty: number; availableQty: number }>;
};

export function fetchStockupDomesticAvailabilitySummary(skus: string[]) {
  const params = new URLSearchParams({ skus: skus.join(",") });
  return requestJson<{ ok: boolean; queriedAt: string; items: StockupDomesticAvailabilitySummaryItem[] }>(`/api/stockup/collaboration/domestic-availability-summary?${params}`);
}

export function createStockupReservedShipment(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>("/api/stockup/collaboration/shipments/reserve", { method: "POST", body: JSON.stringify(payload) });
}

export function createStockupRouteShipment(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>("/api/stockup/collaboration/shipments/from-route", { method: "POST", body: JSON.stringify(payload) });
}

export function updateStockupCollaborationShipment(shipmentId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export type StockupPackingDraft = {
  requestId: string;
  requestNo: string;
  requestVersion: number;
  version: number;
  status: "draft" | "pushing" | "pushed" | "needs_manual_check";
  referenceNo: string;
  wmsOrderNo: string;
  updatedAt: string;
  destinationWarehouseName: string;
  transportMode: string;
  carrier: string;
  trackingNo: string;
  source: { file: string; sheet: string; range: string };
  stats: { skuCount: number; cartonCount: number; quantity: number };
  lines: Array<{ sku: string; productName: string; unit: string; quantity: number; requestQty: number; change: "added" | "changed" | "same"; packagingGroups: Array<{ kind: string; cartonCount: number; unitsPerCarton: number; cartonLengthCm: number | null; cartonWidthCm: number | null; cartonHeightCm: number | null; cartonWeightKg: number | null }> }>;
  omitted: Array<{ sku: string; productName: string; requestQty: number }>;
};

export function fetchStockupPackingDraft(requestId: string) {
  return requestJson<{ ok: boolean; requestVersion: number; draft: StockupPackingDraft | null }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/packing-draft`);
}

export function refreshStockupPackingWms(requestId: string, expectedDraftVersion?: number) {
  const action = expectedDraftVersion === undefined ? "refresh-wms" : "reconcile-wms";
  return requestJson<{ ok: boolean; draft: StockupPackingDraft }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/packing-draft/${action}`, {
    method: "POST",
    body: JSON.stringify(expectedDraftVersion === undefined ? {} : { expectedDraftVersion }),
  });
}

export function pushStockupPackingDraft(requestId: string, expectedDraftVersion: number) {
  return requestJson<{ ok: boolean; draft: StockupPackingDraft }>(`/api/stockup/collaboration/requests/${encodeURIComponent(requestId)}/packing-draft/wms-order`, {
    method: "POST",
    body: JSON.stringify({ confirmed: true, expectedDraftVersion }),
  });
}

export type StockupWarehouseOrderPreview = {
  ok: boolean;
  shipmentId: string;
  shipmentNo: string;
  shipmentVersion: number;
  warehouseName: string;
  warehouseCode: string;
  providerId: string;
  documentLabel: string;
  createMode: string;
  canVerify: boolean;
  referenceNo: string;
  eta: string;
  carrier: string;
  trackingNo: string;
  totalBoxes: number;
  totalQuantity: number;
  itemCount: number;
  lines: Array<{ sku: string; productName: string; imageUrl: string; quantity: number; cartonCount: number; unitsPerCarton: number }>;
};

export function previewStockupCollaborationWarehouseOrder(shipmentId: string) {
  return requestJson<StockupWarehouseOrderPreview>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/wms-order-preview`);
}

export function createStockupCollaborationWarehouseOrder(shipmentId: string, expectedVersion: number, verify = false) {
  return requestJson<{ ok: boolean; alreadyCreated: boolean; documentLabel: string; verified?: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/wms-order`, { method: "POST", body: JSON.stringify({ verify, expectedVersion }) });
}

export function cancelStockupCollaborationWarehouseOrder(shipmentId: string) {
  return requestJson<{ ok: boolean; alreadyCancelled: boolean; documentLabel: string; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/wms-order`, { method: "DELETE" });
}

export function dispatchStockupCollaborationShipment(shipmentId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/dispatch`, { method: "POST", body: JSON.stringify(payload) });
}

export function generateStockupDispatchDocuments(shipmentId: string) {
  return requestJson<{ ok: boolean; shipmentId: string; version: number; documents: StockupDispatchDocument[] }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/documents`, { method: "POST" });
}

export function fetchStockupDispatchDocuments(shipmentId: string) {
  return requestJson<{ ok: boolean; shipmentId: string; currentVersion: number; documents: StockupDispatchDocument[] }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/documents`);
}

export async function downloadStockupDocument(
  source: "requests" | "warehouse-work-orders",
  id: string,
  format: "request.pdf" | "inspection-template.xlsx",
  documentNo: string,
) {
  const response = await fetch(`${API_BASE}/api/stockup/collaboration/${source}/${encodeURIComponent(id)}/${format}`, { headers: authHeaders() });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "备货文件下载失败。");
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${documentNo}-${format === "request.pdf" ? "备货单.pdf" : "国内仓验收录入表.xlsx"}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadStockupDispatchDocument(document: StockupDispatchDocument) {
  const response = await fetch(`${API_BASE}/api/stockup/collaboration/dispatch-documents/${encodeURIComponent(document.id)}/download`, { headers: authHeaders() });
  if (!response.ok) throw new Error("发运文件下载失败。");
  const url = URL.createObjectURL(await response.blob());
  const anchor = globalThis.document.createElement("a");
  anchor.href = url;
  anchor.download = document.fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function issueStockupDispatchInstruction(shipmentId: string, payload: Record<string, unknown> = {}) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/issue-instruction`, { method: "POST", body: JSON.stringify(payload) });
}

export function handoverStockupShipment(shipmentId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/handover`, { method: "POST", body: JSON.stringify(payload) });
}

export function cancelStockupReservedShipment(shipmentId: string, reason: string) {
  return requestJson<{ ok: boolean; shipment: StockupShipment }>(`/api/stockup/collaboration/shipments/${encodeURIComponent(shipmentId)}/cancel-reservation`, { method: "POST", body: JSON.stringify({ reason }) });
}

export function fetchStockupCollaborationReceipts(filters: { status?: string; lifecycle?: "active" | "archived" | "deleted" | "all" } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<{ ok: boolean; receipts: StockupReceipt[] }>(`/api/stockup/collaboration/receipts?${query.toString()}`);
}

export function confirmStockupCollaborationReceipt(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; receipt: StockupReceipt; hasDifference: boolean }>("/api/stockup/collaboration/receipts", { method: "POST", body: JSON.stringify(payload) });
}

export function addStockupCollaborationCostItem(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; costItem: Record<string, unknown> }>("/api/stockup/collaboration/cost-items", { method: "POST", body: JSON.stringify(payload) });
}

export function updateStockupCollaborationCostItem(costItemId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; costItem: Record<string, unknown> }>(`/api/stockup/collaboration/cost-items/${encodeURIComponent(costItemId)}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function voidStockupCollaborationCostItem(costItemId: string) {
  return requestJson<{ ok: boolean; costItem: Record<string, unknown> }>(`/api/stockup/collaboration/cost-items/${encodeURIComponent(costItemId)}`, { method: "DELETE" });
}

export function previewStockupCollaborationCost(receiptId: string) {
  return requestJson<Record<string, any>>(`/api/stockup/collaboration/costs/${encodeURIComponent(receiptId)}/preview`);
}

export function saveStockupCollaborationCostVersion(receiptId: string, action: "submit-review" | "lock" | "adjust", payload: Record<string, unknown> = {}) {
  return requestJson<Record<string, any>>(`/api/stockup/collaboration/costs/${encodeURIComponent(receiptId)}/${action}`, { method: "POST", body: JSON.stringify(payload) });
}

export function changeStockupReceiptLifecycle(receiptId: string, action: "archive" | "activate" | "delete" | "restore") {
  return requestJson<{ ok: boolean; receipt: StockupReceipt }>(`/api/stockup/collaboration/receipts/${encodeURIComponent(receiptId)}/${action}`, { method: "POST" });
}

export function fetchStockupMonthlyCostReport(filters: { month?: string; country?: string; warehouseId?: string; keyword?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<{ ok: boolean; month: string; period: StockupMonthlyCostPeriod; generatedAt: string; items: StockupMonthlyCostRow[]; totals: { skuCount: number; receivedQty: number; totalCostCny: number } }>(`/api/stockup/collaboration/reports/monthly-cost?${query.toString()}`);
}

export function fetchStockupMonthlyCostPeriods(lifecycle: "active" | "archived" | "deleted" | "all" = "active") {
  return requestJson<{ ok: boolean; periods: StockupMonthlyCostPeriod[] }>(`/api/stockup/collaboration/reports/monthly-cost-periods?lifecycle=${encodeURIComponent(lifecycle)}`);
}

export function changeStockupMonthlyCostPeriod(month: string, action: "archive" | "activate" | "delete" | "restore") {
  return requestJson<{ ok: boolean; period: StockupMonthlyCostPeriod }>(`/api/stockup/collaboration/reports/monthly-cost-periods/${encodeURIComponent(month)}/${action}`, { method: "POST" });
}

export function fetchStockupWarehouseDashboard(filters: { status?: string; warehouseId?: string; keyword?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<StockupWarehouseDashboard>(`/api/stockup/collaboration/warehouse-work-orders/dashboard${query.size ? `?${query}` : ""}`);
}

export function fetchStockupWarehouseWorkOrders(filters: { status?: string; warehouseId?: string; requestId?: string; keyword?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<{ ok: boolean; total: number; workOrders: StockupWarehouseWorkOrder[] }>(`/api/stockup/collaboration/warehouse-work-orders${query.size ? `?${query}` : ""}`);
}

export function fetchStockupWarehouseWorkOrder(workOrderId: string) {
  return requestJson<{ ok: boolean; workOrder: StockupWarehouseWorkOrder }>(`/api/stockup/collaboration/warehouse-work-orders/${encodeURIComponent(workOrderId)}`);
}

export function createStockupWarehouseWorkOrder(payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; idempotentReplay: boolean; workOrder: StockupWarehouseWorkOrder }>("/api/stockup/collaboration/warehouse-work-orders", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ workflowVersion: 2, ...payload }),
  });
}

export function fetchStockupProductRefs(filters: { codingStatus?: string; keyword?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<{ ok: boolean; productRefs: StockupProductRef[] }>(`/api/stockup/collaboration/product-refs${query.size ? `?${query}` : ""}`);
}

export function bindStockupFormalSku(productRefId: string, payload: { formalSku: string; productId?: string; productName?: string }) {
  return requestJson<{ ok: boolean; idempotentReplay: boolean; productRef: StockupProductRef }>(`/api/stockup/collaboration/product-refs/${encodeURIComponent(productRefId)}/bind-sku`, { method: "POST", body: JSON.stringify(payload) });
}

export function fetchStockupPurchaseOrders(filters: { status?: string; requestId?: string } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  return requestJson<{ ok: boolean; purchaseOrders: StockupPurchaseOrder[] }>(`/api/stockup/collaboration/purchase-orders${query.size ? `?${query}` : ""}`);
}

export function createStockupPurchaseOrder(payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; idempotentReplay: boolean; purchaseOrder: StockupPurchaseOrder }>("/api/stockup/collaboration/purchase-orders", { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(payload) });
}

export function updateStockupPurchaseOrder(purchaseOrderId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; purchaseOrder: StockupPurchaseOrder }>(`/api/stockup/collaboration/purchase-orders/${encodeURIComponent(purchaseOrderId)}`, { method: "PATCH", body: JSON.stringify(payload) });
}

export function updateStockupRequestLineProcurement(requestLineId: string, payload: { action: "close" | "reopen"; reason?: string; requestVersion?: number }) {
  return requestJson<{ ok: boolean; idempotentReplay: boolean; request: StockupRequest }>(`/api/stockup/collaboration/request-lines/${encodeURIComponent(requestLineId)}/procurement`, { method: "POST", body: JSON.stringify(payload) });
}

export function recordStockupPurchaseEvent(purchaseOrderId: string, payload: { lineId: string; action: "receive" | "cancel" | "refund" | "reship"; quantity?: number; amountCny?: number; note?: string }) {
  return requestJson<{ ok: boolean; purchaseOrder: StockupPurchaseOrder }>(`/api/stockup/collaboration/purchase-orders/${encodeURIComponent(purchaseOrderId)}/events`, { method: "POST", body: JSON.stringify(payload) });
}

export function fetchStockupForwarders() {
  return requestJson<{ ok: boolean; forwarders: StockupForwarder[] }>("/api/stockup/collaboration/forwarders");
}

export function createStockupForwarder(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; forwarderId: string }>("/api/stockup/collaboration/forwarders", { method: "POST", body: JSON.stringify(payload) });
}

export function createStockupCustomProcessingHandoff(payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; handoffId: string; status: string }>("/api/stockup/collaboration/custom-processing-handoffs", { method: "POST", body: JSON.stringify(payload) });
}

export function publishStockupWarehouseWorkOrder(workOrderId: string, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; workOrder: StockupWarehouseWorkOrder; collaboration: Record<string, unknown> }>(`/api/stockup/collaboration/warehouse-work-orders/${encodeURIComponent(workOrderId)}/publish`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export function updateStockupWarehouseWorkOrder(workOrderId: string, payload: Record<string, unknown>, idempotencyKey = createStockupIdempotencyKey()) {
  return requestJson<{ ok: boolean; idempotentReplay: boolean; workOrder: StockupWarehouseWorkOrder }>(`/api/stockup/collaboration/warehouse-work-orders/${encodeURIComponent(workOrderId)}/actions`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function submitStockupWarehouseInspection(workOrderId: string, payload: Record<string, unknown>) {
  return requestJson<{ ok: boolean; workOrderId: string; status: string; exceptionCount: number }>(`/api/stockup/collaboration/warehouse-work-orders/${encodeURIComponent(workOrderId)}/inspection`, { method: "POST", body: JSON.stringify(payload) });
}

export function reviewStockupWarehouseInspection(workOrderId: string, action: "approve" | "reject", note = "") {
  return requestJson<{ ok: boolean; workOrderId: string; status: string; inventoryMovementId?: string }>(`/api/stockup/collaboration/warehouse-work-orders/${encodeURIComponent(workOrderId)}/inspection-review`, { method: "POST", body: JSON.stringify({ action, note }) });
}

export function fetchContainerLoadingBootstrap() {
  return requestJson<ContainerLoadingBootstrap>("/api/container-loading/bootstrap");
}

export function fetchContainerLoadingPlans(filters: { status?: string; shipmentId?: string } = {}) {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.shipmentId) query.set("shipmentId", filters.shipmentId);
  return requestJson<{ ok: boolean; plans: ContainerLoadingPlanSummary[] }>(`/api/container-loading/plans${query.size ? `?${query}` : ""}`);
}

export function fetchContainerLoadingPlan(planId: string) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>(`/api/container-loading/plans/${encodeURIComponent(planId)}`);
}

export function createContainerLoadingPlan(payload: {
  name?: string;
  sourceShipmentId?: string;
  containerType: string;
  container?: ContainerType;
  selectedStrategy?: ContainerLoadingStrategy;
  items?: ContainerLoadingItem[];
  savePackagingProfiles?: boolean;
}) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>("/api/container-loading/plans", { method: "POST", body: JSON.stringify(payload) });
}

export function saveContainerLoadingVersion(planId: string, payload: { expectedVersion: number; strategy: ContainerLoadingStrategy; placements: ContainerPlacement[]; versionType?: "selection" | "manual_adjustment" }) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>(`/api/container-loading/plans/${encodeURIComponent(planId)}/versions`, { method: "POST", body: JSON.stringify(payload) });
}

export function recalculateContainerLoadingPlan(planId: string, payload: { expectedVersion: number; selectedStrategy: ContainerLoadingStrategy; container?: ContainerType; items?: ContainerLoadingItem[]; savePackagingProfiles?: boolean }) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>(`/api/container-loading/plans/${encodeURIComponent(planId)}/recalculate`, { method: "POST", body: JSON.stringify(payload) });
}

export function confirmContainerLoadingPlan(planId: string, payload: { expectedVersion: number; strategy: ContainerLoadingStrategy }) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>(`/api/container-loading/plans/${encodeURIComponent(planId)}/confirm`, { method: "POST", body: JSON.stringify(payload) });
}

export function voidContainerLoadingPlan(planId: string, payload: { expectedVersion: number; reason?: string }) {
  return requestJson<{ ok: boolean; plan: ContainerLoadingPlan; versions: ContainerLoadingVersion[] }>(`/api/container-loading/plans/${encodeURIComponent(planId)}/void`, { method: "POST", body: JSON.stringify(payload) });
}

export function fetchStockupCollaborationNotifications() {
  return requestJson<{ ok: boolean; unread: number; items: Array<{ id: string; requestId: string; title: string; message: string; createdAt: string; readAt: string }> }>("/api/stockup/collaboration/notifications");
}

export function matchMiaoshouOrderAliases(orderNumbers: string[]) {
  return requestJson<MiaoshouOrderAliasMatchPayload>("/api/miaoshou/order-aliases/match", {
    method: "POST",
    body: JSON.stringify({ orderNumbers }),
  });
}

export function createMiaoshouOrderAliasJob(input: {
  sourceName: string;
  headers: string[];
  rows: Array<{ rowNumber: number; cells: string[]; orderNumber: string }>;
}) {
  return requestJson<{ ok: boolean; job: MiaoshouOrderAliasJob }>("/api/miaoshou/order-aliases/jobs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchMiaoshouOrderAliasJobs() {
  return requestJson<{ ok: boolean; updatedAt: string; jobs: MiaoshouOrderAliasJob[] }>("/api/miaoshou/order-aliases/jobs");
}

export function fetchMiaoshouOrderAliasJob(jobId: string) {
  return requestJson<MiaoshouOrderAliasJobDetail>(`/api/miaoshou/order-aliases/jobs/${encodeURIComponent(jobId)}`);
}

export async function downloadMiaoshouOrderAliasJob(jobId: string) {
  const response = await fetch(`${API_BASE}/api/miaoshou/order-aliases/jobs/${encodeURIComponent(jobId)}/download`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    let message = "店铺别名匹配结果下载失败";
    try {
      const payload = await response.json();
      message = payload.message || message;
    } catch {
      // Keep the default message when the error response is not JSON.
    }
    throw new Error(message);
  }
  return response.blob();
}

export function fetchWarehouseLiabilities(input: { keyword?: string; warehouseId?: string; status?: string; dateFrom?: string; dateTo?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.status) params.set("status", input.status);
  if (input.dateFrom) params.set("dateFrom", input.dateFrom);
  if (input.dateTo) params.set("dateTo", input.dateTo);
  return requestJson<WarehouseLiabilityPayload>(`/api/warehouse-liabilities${params.size ? `?${params}` : ""}`, { signal });
}

export function createWarehouseLiabilitySettlementBatch(input: {
  lines: Array<{ sourceId: string; amountCny: number }>;
  settlementDate: string;
  method: string;
  voucherNo?: string;
  voucherAttachmentIds?: string[];
  note?: string;
  idempotencyKey?: string;
}) {
  const idempotencyKey = input.idempotencyKey || `warehouse-settlement-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; batch: WarehouseLiabilitySettlementBatch; summary: WarehouseLiabilityPayload["summary"] }>("/api/warehouse-liabilities/batches", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ ...input, idempotencyKey }),
  });
}

export function postWarehouseLiabilitySettlementBatch(id: string, input: { settlementDate?: string; method?: string; voucherNo?: string; voucherAttachmentIds?: string[]; note?: string }) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; batch: WarehouseLiabilitySettlementBatch; summary: WarehouseLiabilityPayload["summary"] }>(`/api/warehouse-liabilities/batches/${encodeURIComponent(id)}/post`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function reverseWarehouseLiabilitySettlementBatch(id: string, reason: string) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; batch: WarehouseLiabilitySettlementBatch; summary: WarehouseLiabilityPayload["summary"] }>(`/api/warehouse-liabilities/batches/${encodeURIComponent(id)}/reverse`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function uploadWarehouseLiabilityVoucher(file: File) {
  const params = new URLSearchParams({ fileName: file.name });
  const response = await fetch(`${API_BASE}/api/warehouse-liabilities/uploads/file?${params.toString()}`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "上传核销凭证失败。");
  return payload as { ok: boolean; upload: AfterSalesAttachment };
}

export async function downloadWarehouseLiabilitySettlementBatch(id: string) {
  const response = await fetch(`${API_BASE}/api/warehouse-liabilities/batches/${encodeURIComponent(id)}/export`, { headers: authHeaders() });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "导出核销明细失败。");
  }
  return response.blob();
}

export async function downloadWarehouseLiabilityReview(input: {
  keyword?: string;
  warehouseId?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sourceIds?: string[];
}) {
  const response = await fetch(`${API_BASE}/api/warehouse-liabilities/export`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "导出仓库责任费用核对表失败。");
  }
  return response.blob();
}

export function fetchWarehouseQualificationCoverage(input: { warehouseId?: string; keyword?: string; status?: string } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.warehouseId) params.set("warehouseId", input.warehouseId);
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.status && input.status !== "all") params.set("status", input.status);
  const query = params.size ? `?${params.toString()}` : "";
  return requestJson<WarehouseQualificationCoveragePayload>(`/api/warehouse-collaboration/qualification-coverage${query}`, { signal });
}

export function fetchAfterSalesSummary(mine: boolean, signal?: AbortSignal) {
  const path = "/api/after-sales?mode=workbench-counts" + (mine ? "&mine=1" : "");
  return requestJson<Pick<AfterSalesPayload, "summary">>(path, { signal, cache: "no-store" });
}

export function fetchAfterSales(input: { status?: string; keyword?: string; mine?: boolean } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.status) params.set("status", input.status);
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.mine) params.set("mine", "1");
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<AfterSalesPayload>(`/api/after-sales${query}`, { signal, cache: "no-store" });
}

export function queryWarehouseReturns(input: {
  query: string;
  queryType: WarehouseReturnQueryType;
  warehouseId?: string;
  dateFrom?: string;
  dateTo?: string;
}, signal?: AbortSignal) {
  return requestJson<WarehouseReturnQueryPayload>("/api/warehouse-returns/query", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
}

export function syncAfterSalesOrder(orderNumber: string, signal?: AbortSignal) {
  return requestJson<AfterSalesOrderSyncPayload>("/api/after-sales/order-sync", {
    method: "POST",
    signal,
    body: JSON.stringify({ orderNumber }),
  });
}

export function searchAfterSalesProducts(input: { keyword?: string; country?: string; effectiveDate?: string; limit?: number } = {}) {
  const params = new URLSearchParams();
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.country) params.set("country", input.country);
  if (input.effectiveDate) params.set("effectiveDate", input.effectiveDate);
  if (input.limit) params.set("limit", String(input.limit));
  return requestJson<{ ok: boolean; country: string; products: AfterSalesProductOption[] }>(`/api/after-sales/products?${params.toString()}`);
}

export function uploadAfterSalesAttachment(input: { fileName: string; dataUrl: string; kind: "evidence" | "label" }) {
  return requestJson<{ ok: boolean; upload: AfterSalesAttachment }>("/api/after-sales/uploads", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadAfterSalesFile(file: File, kind: "evidence" | "label") {
  const params = new URLSearchParams({ kind, fileName: file.name });
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/after-sales/uploads/file?${params.toString()}`, {
      method: "POST",
      headers: {
        ...authHeaders(),
        "Content-Type": file.type || "application/octet-stream",
      },
      body: file,
    });
  } catch {
    throw new Error("附件上传连接失败，请检查网络后重试。");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "上传售后附件失败。");
  return payload as { ok: boolean; upload: AfterSalesAttachment };
}

export function createAfterSalesTicket(input: {
  batchImport?: boolean;
  draftId?: string;
  order: AfterSalesOrderSyncPayload["order"];
  customer: AfterSalesCustomer;
  originalItems: AfterSalesItem[];
  reissueItems: AfterSalesReissueItem[];
  primaryReason: string;
  primaryReasonCode?: string;
  secondaryReason: string;
  secondaryReasonCode?: string;
  needsReissue: boolean;
  evidenceIds: string[];
  operatorRemark: string;
  additionalLiabilityCny: number;
  customerRecoveryCny: number;
  adjustmentReason: string;
  warehouseId: string;
  warehouseName: string;
  notificationTeamId?: string;
  responsibilityOverride?: { party: string; label?: string; reason: string } | null;
}) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket; summary: AfterSalesPayload["summary"]; notification: NotificationDeliveryOutcome }>("/api/after-sales", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchAfterSalesDrafts() {
  return requestJson<{ ok: boolean; drafts: AfterSalesDraft[] }>("/api/after-sales/drafts");
}

export function saveAfterSalesDraft(input: {
  batchImport?: boolean;
  id?: string;
  orderNumber?: string;
  order: AfterSalesOrderSyncPayload["order"] | null;
  customer: AfterSalesCustomer;
  originalItems: AfterSalesItem[];
  reissueItems: AfterSalesReissueItem[];
  primaryReason: string;
  primaryReasonCode?: string;
  secondaryReason: string;
  secondaryReasonCode?: string;
  needsReissue: boolean;
  evidenceIds: string[];
  operatorRemark: string;
  additionalLiabilityCny: number;
  customerRecoveryCny: number;
  adjustmentReason: string;
  warehouseId: string;
  warehouseName: string;
  notificationTeamId?: string;
}) {
  return requestJson<{ ok: boolean; draft: AfterSalesDraft }>("/api/after-sales/drafts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteAfterSalesDraft(id: string) {
  return requestJson<{ ok: boolean; draftId: string }>(`/api/after-sales/drafts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function fetchAfterSalesTicket(id: string) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket }>(`/api/after-sales/${encodeURIComponent(id)}`);
}

export function updateAfterSalesWarehouse(id: string, input: {
  action: "accept" | "await_reshipment" | "shipped" | "complete" | "reject" | "cancel" | "reopen" | "activate";
  labelUploadIds?: string[];
  warehouseRemark?: string;
  rejectionReason?: string;
  note?: string;
}) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket; summary: AfterSalesPayload["summary"]; notification: NotificationDeliveryOutcome }>(`/api/after-sales/${encodeURIComponent(id)}/warehouse`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function attachAfterSalesLabels(id: string, input: { labelUploadIds: string[]; note?: string }) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket; summary: AfterSalesPayload["summary"]; notification: NotificationDeliveryOutcome }>(`/api/after-sales/${encodeURIComponent(id)}/labels`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function resubmitAfterSalesTicket(id: string, input: {
  evidenceIds?: string[];
  primaryReason: string;
  primaryReasonCode?: string;
  secondaryReason: string;
  secondaryReasonCode?: string;
  correctionNote: string;
  operatorRemark?: string;
  originalItems?: AfterSalesItem[];
  reissueItems?: AfterSalesReissueItem[];
  needsReissue?: boolean;
  customer?: AfterSalesCustomer;
}) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket; summary: AfterSalesPayload["summary"]; notification: NotificationDeliveryOutcome }>(`/api/after-sales/${encodeURIComponent(id)}/operator`, {
    method: "PATCH",
    body: JSON.stringify({ action: "resubmit", ...input }),
  });
}

export function remindAfterSalesTicket(id: string) {
  return requestJson<{ ok: boolean; ticket: AfterSalesTicket; summary: AfterSalesPayload["summary"]; notification: NotificationDeliveryOutcome; nextReminderAt: string }>(`/api/after-sales/${encodeURIComponent(id)}/remind`, {
    method: "POST",
  });
}

export function fetchWarehouseTickets(input: { status?: string; keyword?: string; mine?: boolean } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (input.status) params.set("status", input.status);
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.mine) params.set("mine", "1");
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<WarehouseTicketPayload>(`/api/warehouse-tickets${query}`, { signal });
}

export function fetchWarehouseNotificationTeams() {
  return requestJson<WarehouseNotificationTeamsPayload>("/api/warehouse-collaboration/notification-teams");
}

export function uploadWarehouseTicketAttachment(input: { fileName: string; dataUrl: string }) {
  return requestJson<{ ok: boolean; upload: WarehouseTicketAttachment }>("/api/warehouse-tickets/uploads", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createWarehouseTicket(input: {
  warehouseId: string;
  category: string;
  priority: "normal" | "urgent";
  relatedOrderNumber?: string;
  title: string;
  description: string;
  attachmentIds: string[];
  notificationTeamId?: string;
}) {
  return requestJson<{ ok: boolean; ticket: WarehouseTicket; summary: WarehouseTicketPayload["summary"]; notification: NotificationDeliveryOutcome }>("/api/warehouse-tickets", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchWarehouseTicket(id: string) {
  return requestJson<{ ok: boolean; ticket: WarehouseTicket }>(`/api/warehouse-tickets/${encodeURIComponent(id)}`);
}

export function updateWarehouseTicket(id: string, input: { action: "accept" | "reply" | "resolve" | "cancel" | "reopen"; note?: string; warehouseRemark?: string }) {
  return requestJson<{ ok: boolean; ticket: WarehouseTicket; summary: WarehouseTicketPayload["summary"]; notification: NotificationDeliveryOutcome }>(`/api/warehouse-tickets/${encodeURIComponent(id)}/warehouse`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function remindWarehouseTicket(id: string) {
  return requestJson<{ ok: boolean; ticket: WarehouseTicket; summary: WarehouseTicketPayload["summary"]; notification: NotificationDeliveryOutcome; nextReminderAt: string }>(`/api/warehouse-tickets/${encodeURIComponent(id)}/remind`, {
    method: "POST",
  });
}

export async function downloadWarehouseTicketAttachment(attachment: WarehouseTicketAttachment) {
  const response = await fetch(resolveApiUrl(new URL(attachment.url, window.location.origin).pathname), { headers: authHeaders() });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "下载仓库工单附件失败。");
  }
  return response.blob();
}

export async function downloadAfterSalesAttachment(attachment: AfterSalesAttachment) {
  const response = await fetch(resolveApiUrl(new URL(attachment.url, window.location.origin).pathname), { headers: authHeaders() });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "下载售后附件失败。");
  }
  return response.blob();
}

export function updateMiaoshouConfig(input: {
  appKey?: string;
  appSecret?: string;
  automationEnabled?: boolean;
  autoFetchWaybillDefault?: boolean;
  pollIntervalMinutes?: number;
  maxPackagesPerRun?: number;
  scopes?: MiaoshouScope[];
}) {
  return requestJson<MiaoshouPayload>("/api/miaoshou/config", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function testMiaoshouConnection() {
  return requestJson<MiaoshouPayload>("/api/miaoshou/test", { method: "POST" });
}

export function syncMiaoshouShops() {
  return requestJson<MiaoshouPayload>("/api/miaoshou/shops/sync", { method: "POST" });
}

export function updateMiaoshouShop(shopId: string, input: { autoApplyTrackingNo?: boolean; autoFetchWaybill?: boolean }) {
  return requestJson<MiaoshouPayload>(`/api/miaoshou/shops/${encodeURIComponent(shopId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function batchUpdateMiaoshouShops(shopIds: string[], input: { autoApplyTrackingNo: boolean; autoFetchWaybill?: boolean }) {
  return requestJson<MiaoshouPayload>("/api/miaoshou/shops/batch", {
    method: "PATCH",
    body: JSON.stringify({ shopIds, ...input }),
  });
}

export function runMiaoshouAutomation(shopIds: string[] = []) {
  return requestJson<MiaoshouPayload>("/api/miaoshou/run", {
    method: "POST",
    body: JSON.stringify({ shopIds }),
  });
}

export function retryMiaoshouTask(taskId: string) {
  return requestJson<MiaoshouPayload>(`/api/miaoshou/tasks/${encodeURIComponent(taskId)}/retry`, { method: "POST" });
}

export function fetchMiaoshouWaybill(taskId: string) {
  return requestJson<MiaoshouPayload>(`/api/miaoshou/tasks/${encodeURIComponent(taskId)}/waybill`, { method: "POST" });
}

export function fetchMiaoshouListings(sku: string) {
  return requestJson<MiaoshouListingPayload>(`/api/miaoshou/listings?sku=${encodeURIComponent(sku)}`);
}

export function generateMiaoshouListing(input: MiaoshouListingDraftInput) {
  return requestJson<{ ok: boolean; draft: MiaoshouListingDraft }>("/api/miaoshou/listings/generate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateMiaoshouListing(id: string, input: Partial<MiaoshouListingDraftInput>) {
  return requestJson<{ ok: boolean; draft: MiaoshouListingDraft }>(`/api/miaoshou/listings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function pushMiaoshouListing(id: string) {
  return requestJson<{ ok: boolean; draft: MiaoshouListingDraft }>(`/api/miaoshou/listings/${encodeURIComponent(id)}/push`, {
    method: "POST",
    body: JSON.stringify({ confirmed: true }),
  });
}

export function fetchMiaoshouTikTokCategories(site: string, query: string) {
  return requestJson<{ ok: boolean; site: string; query: string; categories: MiaoshouCategoryOption[] }>(
    `/api/miaoshou/tiktok/categories?site=${encodeURIComponent(site)}&query=${encodeURIComponent(query)}`,
  );
}

export function fetchMiaoshouTikTokCategoryMetadata(input: { cid: string; site: string; shopId?: string; draftId?: string }) {
  const params = new URLSearchParams({ site: input.site });
  if (input.shopId) params.set("shopId", input.shopId);
  if (input.draftId) params.set("draftId", input.draftId);
  return requestJson<{ ok: boolean; metadata: MiaoshouCategoryMetadata; readiness: MiaoshouPlatformReadiness | null; checkedAt: string }>(
    `/api/miaoshou/tiktok/categories/${encodeURIComponent(input.cid)}/metadata?${params.toString()}`,
  );
}

export function suggestMiaoshouTikTokCategory(id: string, model?: string) {
  return requestJson<{
    ok: boolean;
    reason: string;
    category: MiaoshouCategoryOption;
    metadata: MiaoshouCategoryMetadata;
    readiness: MiaoshouPlatformReadiness;
    draft: MiaoshouListingDraft;
    attributeFill: {
      filled: number;
      skipped: string[];
      rejected: Array<{ attrId: string; name?: string; reason: string }>;
      error: string;
    };
    checkedAt: string;
  }>(`/api/miaoshou/listings/${encodeURIComponent(id)}/suggest-category`, {
    method: "POST",
    body: JSON.stringify({ model }),
  });
}

export function fillMiaoshouTikTokAttributes(id: string, model?: string) {
  return requestJson<{
    ok: boolean;
    metadata: MiaoshouCategoryMetadata;
    filled: number;
    skipped: string[];
    rejected: Array<{ attrId: string; name?: string; reason: string }>;
    readiness: MiaoshouPlatformReadiness;
    draft: MiaoshouListingDraft;
    checkedAt: string;
  }>(`/api/miaoshou/listings/${encodeURIComponent(id)}/fill-attributes`, {
    method: "POST",
    body: JSON.stringify({ model }),
  });
}

export function planMiaoshouListingImages(id: string, input: { model?: string; count?: number }) {
  return requestJson<{ ok: boolean; imageBriefs: MiaoshouListingImageBrief[]; draft: MiaoshouListingDraft }>(
    `/api/miaoshou/listings/${encodeURIComponent(id)}/image-plan`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function fetchOzonIntegration() {
  return requestJson<OzonPayload>("/api/ozon");
}

export function fetchOzonOperators() {
  return requestJson<{ ok: boolean; operators: Array<{ id: string; username: string; displayName: string; roleLabel: string }> }>("/api/ozon/operators");
}

export function saveOzonStore(input: { id?: string; name: string; clientId: string; apiKey?: string; enabled?: boolean }) {
  return requestJson<{ ok: boolean; store: OzonStore; payload: OzonPayload }>("/api/ozon/stores", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteOzonStore(storeId: string) {
  return requestJson<OzonPayload>(`/api/ozon/stores/${encodeURIComponent(storeId)}`, { method: "DELETE" });
}

export function saveOzonStoreCollaborators(storeId: string, input: { collaboratorIds: string[]; ownerId?: string }) {
  return requestJson<{ ok: boolean; store: OzonStore; payload: OzonPayload }>(`/api/ozon/stores/${encodeURIComponent(storeId)}/collaborators`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function testOzonStore(storeId: string) {
  return requestJson<{ ok: boolean; result: OzonStore; payload: OzonPayload }>(`/api/ozon/stores/${encodeURIComponent(storeId)}/test`, { method: "POST" });
}

export function syncOzonStore(storeId: string) {
  return requestJson<{ ok: boolean; result: { store: OzonStore; count: number }; payload: OzonPayload }>(`/api/ozon/stores/${encodeURIComponent(storeId)}/sync`, { method: "POST" });
}

export function saveOzonWarehouseRoute(input: Omit<OzonWarehouseRoute, "updatedAt" | "updatedBy">) {
  return requestJson<OzonPayload>("/api/ozon/routes", { method: "PUT", body: JSON.stringify(input) });
}

export function saveOzonSkuMapping(input: Omit<OzonSkuMapping, "updatedAt" | "updatedBy">) {
  return requestJson<OzonPayload>("/api/ozon/sku-mappings", { method: "PUT", body: JSON.stringify(input) });
}

export function autoMapOzonSkus(input: { storeId: string; warehouseConnectionId: string }) {
  return requestJson<{ ok: boolean; mapped: number; payload: OzonPayload }>("/api/ozon/sku-mappings/auto", { method: "POST", body: JSON.stringify(input) });
}

export function saveOzonScheduleRule(input: Pick<OzonScheduleRule, "storeId" | "ozonWarehouseId" | "name" | "weekdays" | "cutoffTimes" | "enabled"> & { id?: string }) {
  return requestJson<{ ok: boolean; rule: OzonScheduleRule; payload: OzonPayload }>("/api/ozon/schedule-rules", {
    method: input.id ? "PUT" : "POST",
    body: JSON.stringify(input),
  });
}

export function deleteOzonScheduleRule(ruleId: string) {
  return requestJson<OzonPayload>(`/api/ozon/schedule-rules/${encodeURIComponent(ruleId)}`, { method: "DELETE" });
}

export function generateOzonScheduleBatch(ruleId: string) {
  return requestJson<OzonPayload>(`/api/ozon/schedule-rules/${encodeURIComponent(ruleId)}/generate`, { method: "POST" });
}

export function confirmOzonScheduleBatch(batchId: string, orderNumbers: string[]) {
  return requestJson<{ ok: boolean; batch: OzonScheduleBatch; payload: OzonPayload }>(`/api/ozon/schedule-batches/${encodeURIComponent(batchId)}/confirm`, {
    method: "POST",
    body: JSON.stringify({ orderNumbers }),
  });
}

export function retryOzonOrder(postingNumber: string, recoverExternal = false) {
  return requestJson<{ ok: boolean; order: OzonOrder; payload: OzonPayload }>(`/api/ozon/orders/${encodeURIComponent(postingNumber)}/retry`, { method: "POST", body: JSON.stringify({ recoverExternal }) });
}

export function reviewOzonOrder(postingNumber: string, note = "") {
  return requestJson<{ ok: boolean; order: OzonOrder; payload: OzonPayload }>(`/api/ozon/orders/${encodeURIComponent(postingNumber)}/review`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export function pushOzonOrder(postingNumber: string) {
  return requestJson<{ ok: boolean; order: OzonOrder; payload: OzonPayload }>(`/api/ozon/orders/${encodeURIComponent(postingNumber)}/push`, { method: "POST" });
}

export function verifyOzonOrderInWms(postingNumber: string) {
  return requestJson<{ ok: boolean; order: OzonOrder; payload: OzonPayload }>(`/api/ozon/orders/${encodeURIComponent(postingNumber)}/verify-wms`, { method: "POST" });
}

export async function fetchCurrentUser() {
  const key = authCacheKey();
  if (currentUserCache?.key === key && currentUserCache.value && currentUserCache.expiresAt > Date.now()) return currentUserCache.value;
  if (currentUserCache?.key === key && currentUserCache.promise) return currentUserCache.promise;
  let promise: Promise<CurrentUserPayload>;
  promise = requestJson<CurrentUserPayload>("/api/me").catch((error) => {
    if (currentUserCache?.key === key && currentUserCache.promise === promise) currentUserCache = null;
    throw error;
  });
  currentUserCache = { key, promise, expiresAt: 0 };
  const payload = await promise;
  if (authCacheKey() !== key) return payload;
  currentUserCache = { key, value: payload, expiresAt: Date.now() + 10_000 };
  try {
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(payload.user));
  } catch {
    // Keep the live session usable when browser storage is unavailable.
  }
  return payload;
}

export async function updateCurrentUserPreferences(input: { locale: UiLocale }) {
  const payload = await requestJson<{ ok: boolean; user: AuthUser }>("/api/me/preferences", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(payload.user));
  currentUserCache = null;
  return payload;
}

export async function loginInternal(input: { username: string; password: string }) {
  const payload = await requestJson<CurrentUserPayload & { token: string }>("/api/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  localStorage.setItem(AUTH_TOKEN_KEY, payload.token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(payload.user));
  resetSessionCaches();
  currentUserCache = {
    key: payload.token,
    value: { ok: payload.ok, user: payload.user, reportWatermarkEnabled: payload.reportWatermarkEnabled },
    expiresAt: Date.now() + 10_000,
  };
  return payload;
}

export function logoutInternal() {
  void fetch(`${API_BASE}/api/catalog-images/logout`, { method: "POST", credentials: "same-origin", keepalive: true }).catch(() => {});
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  resetSessionCaches();
}

export function hasInternalToken() {
  return Boolean(localStorage.getItem(AUTH_TOKEN_KEY));
}

export function getStoredUser(): AuthUser {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw && hasInternalToken() ? JSON.parse(raw) : { role: "guest", roleLabel: "游客", permissions: [], locale: "zh-CN" };
  } catch {
    return { role: "guest", roleLabel: "游客", permissions: ["product_view"], locale: "zh-CN" };
  }
}

export type DomesticWarehouse = {
  id: string;
  code: string;
  name: string;
  country: string;
  province: string;
  city: string;
  address: string;
  contactName: string;
  contactPhone: string;
  status: "active" | "inactive";
  note: string;
  createdAt: string;
  updatedAt: string;
  skuCount: number;
  onHandQty: number;
  lowStockSkuCount: number;
};

export type DomesticInventoryProductOption = {
  id: string;
  skuNo: string;
  sku: string;
  name: string;
  nameEn: string;
  imageUrl: string;
  specification: string;
  unit: string;
  barcode: string;
  brand: string;
  category: string;
  directCostPrice?: number;
  directPrice?: number;
};

export type DomesticInventoryBalance = {
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  productName: string;
  imageUrl: string;
  specification: string;
  unit: string;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  safetyStockQty: number | null;
  safetyStockConfigured: boolean;
  lowStock: boolean;
  updatedAt: string;
};

export type DomesticInventoryMovementLine = {
  id: string;
  sku: string;
  productName: string;
  imageUrl: string;
  unit: string;
  quantity: number;
  signedQty: number;
  beforeQty: number;
  afterQty: number;
  unitCostCny: number;
  lot?: DomesticInventoryLot | null;
  lots?: DomesticInventoryLot[];
  allocations?: Array<{ id: string; lotId: string; lotNo: string; barcode: string; quantity: number; type: string }>;
};

export type DomesticInventoryLot = {
  id: string;
  warehouseId: string;
  warehouseName: string;
  movementLineId: string;
  movementId: string;
  movementNo: string;
  productId: string;
  sku: string;
  productName: string;
  lotNo: string;
  barcode: string;
  productionDate: string;
  expiryDate: string;
  packagingMode: "piece" | "carton";
  cartonCount: number;
  unitsPerCarton: number;
  looseQuantity: number;
  cartonLengthCm: number;
  cartonWidthCm: number;
  cartonHeightCm: number;
  cartonWeightKg: number;
  receivedQty: number;
  remainingQty: number;
  unitCostCny: number;
  sourceType: string;
  receivedAt: string;
  createdAt: string;
  updatedAt: string;
  missingFields: string[];
  needsSupplement: boolean;
};

export type DomesticInventoryMovement = {
  id: string;
  movementNo: string;
  warehouseId: string;
  warehouseName: string;
  type: "opening" | "inbound" | "outbound" | "adjustment" | "transfer_out" | "transfer_in" | "transfer_cancel";
  referenceNo: string;
  occurredAt: string;
  note: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  lines: DomesticInventoryMovementLine[];
};

export type DomesticInventoryTransferAllocation = {
  id: string;
  lotId: string;
  lotNo: string;
  barcode: string;
  productionDate: string;
  expiryDate: string;
  packagingMode: "piece" | "carton";
  unitsPerCarton: number;
  cartonLengthCm: number;
  cartonWidthCm: number;
  cartonHeightCm: number;
  cartonWeightKg: number;
  unitCostCny: number;
  quantity: number;
  type: string;
};

export type DomesticInventoryTransferLine = {
  id: string;
  sourceMovementLineId: string;
  productId: string;
  sku: string;
  productName: string;
  imageUrl: string;
  specification: string;
  unit: string;
  quantity: number;
  unitCostCny: number;
  allocations: DomesticInventoryTransferAllocation[];
};

export type DomesticInventoryTransfer = {
  id: string;
  transferNo: string;
  sourceWarehouseId: string;
  sourceWarehouseName: string;
  targetWarehouseId: string;
  targetWarehouseName: string;
  status: "in_transit" | "received" | "cancelled";
  note: string;
  outboundMovementId: string;
  inboundMovementId: string;
  cancelMovementId: string;
  shippedAt: string;
  receivedAt: string;
  cancelledAt: string;
  createdById: string;
  createdByName: string;
  receivedById: string;
  receivedByName: string;
  cancelledById: string;
  cancelledByName: string;
  createdAt: string;
  updatedAt: string;
  totalQuantity: number;
  skuCount: number;
  lines: DomesticInventoryTransferLine[];
};

export type DomesticInventoryPayload = {
  ok: boolean;
  updatedAt: string;
  summary: { warehouses: number; skuCount: number; onHandQty: number; availableQty: number; lowStockSkuCount: number };
  warehouses: DomesticWarehouse[];
  balances: DomesticInventoryBalance[];
};

export function fetchDomesticInventory(filters: { warehouseId?: string; keyword?: string; lowStock?: boolean } = {}) {
  const params = new URLSearchParams();
  if (filters.warehouseId) params.set("warehouseId", filters.warehouseId);
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.lowStock) params.set("lowStock", "1");
  return requestJson<DomesticInventoryPayload>(`/api/domestic-inventory${params.size ? `?${params}` : ""}`);
}

export function fetchDomesticInventoryProducts(filters: { keyword?: string; limit?: number; offset?: number } = {}) {
  const params = new URLSearchParams();
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.offset) params.set("offset", String(filters.offset));
  return requestJson<{ ok: boolean; total: number; limit: number; offset: number; products: DomesticInventoryProductOption[] }>(`/api/domestic-inventory/products${params.size ? `?${params}` : ""}`);
}

export function fetchDomesticWarehouses() {
  return requestJson<{ ok: boolean; warehouses: DomesticWarehouse[] }>("/api/domestic-inventory/warehouses");
}

export function fetchDomesticInventoryMovements(filters: { warehouseId?: string; keyword?: string; type?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.warehouseId) params.set("warehouseId", filters.warehouseId);
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.type) params.set("type", filters.type);
  return requestJson<{ ok: boolean; movements: DomesticInventoryMovement[] }>(`/api/domestic-inventory/movements${params.size ? `?${params}` : ""}`);
}

export function fetchDomesticInventoryMovement(id: string) {
  return requestJson<{ ok: boolean; movement: DomesticInventoryMovement }>(`/api/domestic-inventory/movements/${encodeURIComponent(id)}`);
}

export function fetchDomesticInventoryTransfers(filters: { warehouseId?: string; keyword?: string; status?: string } = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
  return requestJson<{ ok: boolean; summary: { inTransit: number; received: number; cancelled: number }; transfers: DomesticInventoryTransfer[] }>(`/api/domestic-inventory/transfers${params.size ? `?${params}` : ""}`);
}

export function fetchDomesticInventoryTransfer(id: string) {
  return requestJson<{ ok: boolean; transfer: DomesticInventoryTransfer }>(`/api/domestic-inventory/transfers/${encodeURIComponent(id)}`);
}

export function fetchDomesticInventoryTransferTargets(sourceWarehouseId: string) {
  return requestJson<{ ok: boolean; sourceWarehouseId: string; warehouses: DomesticWarehouse[] }>(`/api/domestic-inventory/transfer-targets?sourceWarehouseId=${encodeURIComponent(sourceWarehouseId)}`);
}

export function createDomesticInventoryTransfer(input: { sourceWarehouseId: string; targetWarehouseId: string; note?: string; lines: Array<{ sku: string; quantity: number; unitCostCny?: number }> }, idempotencyKey: string) {
  return requestJson<{ ok: boolean; transferId: string; transferNo: string; status: string; sourceWarehouseId: string; targetWarehouseId: string; transfer: DomesticInventoryTransfer }>("/api/domestic-inventory/transfers", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function receiveDomesticInventoryTransfer(id: string) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; movementId?: string; movementNo?: string; transfer: DomesticInventoryTransfer }>(`/api/domestic-inventory/transfers/${encodeURIComponent(id)}/receive`, { method: "POST", body: "{}" });
}

export function cancelDomesticInventoryTransfer(id: string) {
  return requestJson<{ ok: boolean; idempotentReplay?: boolean; movementId?: string; movementNo?: string; transfer: DomesticInventoryTransfer }>(`/api/domestic-inventory/transfers/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" });
}

export function fetchDomesticInventoryLots(filters: { warehouseId?: string; sku?: string; barcode?: string; lotNo?: string; keyword?: string; availableOnly?: boolean; incompleteOnly?: boolean; limit?: number; offset?: number } = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === "" || value === false) return;
    params.set(key, value === true ? "1" : String(value));
  });
  return requestJson<{ ok: boolean; total: number; limit: number; offset: number; lots: DomesticInventoryLot[] }>(`/api/domestic-inventory/lots?${params}`);
}

export type DomesticInventoryLotSupplementInput = {
  lotNo?: string;
  barcode?: string;
  productionDate?: string;
  expiryDate?: string;
  packagingMode?: "piece" | "carton";
  cartonCount?: number;
  unitsPerCarton?: number;
  looseQuantity?: number;
  cartonLengthCm?: number;
  cartonWidthCm?: number;
  cartonHeightCm?: number;
  cartonWeightKg?: number;
};

export function updateDomesticInventoryLot(id: string, input: DomesticInventoryLotSupplementInput) {
  return requestJson<{ ok: boolean; lot: DomesticInventoryLot }>(`/api/domestic-inventory/lots/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function splitDomesticInventoryLot(id: string, splits: Array<DomesticInventoryLotSupplementInput & { quantity: number }>) {
  return requestJson<{ ok: boolean; originalLotId: string; warehouseId: string; sku: string; lots: DomesticInventoryLot[] }>(`/api/domestic-inventory/lots/${encodeURIComponent(id)}/split`, { method: "POST", body: JSON.stringify({ splits }) });
}

export function fetchDomesticStockupAvailability(warehouseId: string, skus: string[]) {
  const params = new URLSearchParams({ warehouseId, skus: skus.join(",") });
  return requestJson<{ ok: boolean; warehouse: DomesticWarehouse; queriedAt: string; items: Array<{ warehouseId: string; warehouseName: string; sku: string; productId: string; productName: string; imageUrl: string; unit: string; onHandQty: number; reservedQty: number; availableQty: number; knownLotQty: number; untrackedQty: number; lotCount: number; cartonProfiles: Array<{ unitsPerCarton: number; cartonLengthCm: number; cartonWidthCm: number; cartonHeightCm: number; cartonWeightKg: number; availableQty: number; fullCartons: number; looseUnits: number }>; lots: DomesticInventoryLot[] }> }>(`/api/domestic-inventory/stockup-availability?${params}`);
}

export function createDomesticWarehouse(input: Pick<DomesticWarehouse, "code" | "name"> & Partial<DomesticWarehouse>) {
  return requestJson<{ ok: boolean; warehouse: DomesticWarehouse }>("/api/domestic-inventory/warehouses", { method: "POST", body: JSON.stringify(input) });
}

export type DomesticWarehouseDisableImpact = {
  warehouseId: string;
  skuCount: number;
  onHandQty: number;
  reservedQty: number;
  inTransitTransferCount: number;
  activeReservationCount: number;
};

export function fetchDomesticWarehouseDisableImpact(id: string) {
  return requestJson<{ ok: boolean; impact: DomesticWarehouseDisableImpact }>(`/api/domestic-inventory/warehouses/${encodeURIComponent(id)}/disable-impact`);
}

export function updateDomesticWarehouse(id: string, input: Partial<DomesticWarehouse> & { confirmDisable?: boolean }) {
  return requestJson<{ ok: boolean; warehouse: DomesticWarehouse }>(`/api/domestic-inventory/warehouses/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function createDomesticInventoryMovement(input: {
  warehouseId: string;
  type: "inbound" | "outbound" | "adjustment";
  referenceNo?: string;
  occurredAt?: string;
  note?: string;
  lines: Array<{
    productId?: string;
    sku: string;
    productName: string;
    imageUrl?: string;
    specification?: string;
    unit?: string;
    quantity?: number;
    deltaQty?: number;
    unitCostCny?: number;
    packagingMode?: "piece" | "carton";
    cartonCount?: number;
    unitsPerCarton?: number;
    looseQuantity?: number;
    cartonLengthCm?: number;
    cartonWidthCm?: number;
    cartonHeightCm?: number;
    cartonWeightKg?: number;
    lotNo?: string;
    barcode?: string;
    productionDate?: string;
    expiryDate?: string;
  }>;
}, idempotencyKey: string) {
  return requestJson<{ ok: boolean; movementId: string; movementNo: string; type: string; warehouseId: string }>("/api/domestic-inventory/movements", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function importDomesticOpeningInventory(input: {
  warehouseId: string;
  referenceNo?: string;
  occurredAt?: string;
  note?: string;
  lines: Array<{
    productId?: string;
    sku: string;
    productName: string;
    imageUrl?: string;
    specification?: string;
    unit?: string;
    quantity: number;
    safetyStockQty?: number;
    unitCostCny?: number;
  }>;
}, idempotencyKey: string) {
  return requestJson<{ ok: boolean; movementId: string; movementNo: string; type: string; warehouseId: string }>("/api/domestic-inventory/opening-import", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function updateDomesticInventorySafetyStock(warehouseId: string, sku: string, safetyStockQty: number | null) {
  return requestJson<{ ok: boolean; warehouseId: string; sku: string; safetyStockQty: number | null; safetyStockConfigured: boolean }>(
    `/api/domestic-inventory/balances/${encodeURIComponent(warehouseId)}/${encodeURIComponent(sku)}`,
    { method: "PATCH", body: JSON.stringify({ safetyStockQty }) },
  );
}

// ---------- 开品需求 (product launch requests) ----------

export type ProductLaunchStageKey = "submitted" | "approved" | "factory_validation" | "product_definition" | "packaging" | "filing" | "pilot_production" | "completed" | "on_hold" | "rejected" | "cancelled";
export type ProductLaunchPriority = "urgent" | "high" | "normal" | "low";
export type ProductLaunchChecklistStatus = "pending" | "in_progress" | "completed" | "blocked" | "not_required";
export type ProductLaunchFilingStatus = "pending" | "preparing" | "submitted" | "approved" | "blocked" | "not_required";
export type ProductLaunchOwner = { id: string; name: string };

export type ProductLaunchTimelineEvent = {
  id: string;
  type: "created" | "edited" | "stage" | "updated" | "comment" | "checklist" | "filing" | "pilot" | "factory_assignment" | "factory_sync";
  label: string;
  note?: string;
  actor: string;
  actorId?: string;
  createdAt: string;
  fromStage?: ProductLaunchStageKey;
  toStage?: ProductLaunchStageKey;
  fields?: string[];
  itemKey?: string;
  countryKey?: string;
  status?: string;
  details?: Record<string, unknown>;
};

export type ProductLaunchChecklistItem = {
  key: string;
  label: string;
  group: "factory" | "product" | "packaging" | "production" | string;
  groupLabel: string;
  required: boolean;
  status: ProductLaunchChecklistStatus;
  owner: ProductLaunchOwner | null;
  dueDate: string;
  completedAt: string;
  note: string;
};

export type ProductLaunchCountryFiling = {
  country: string;
  countryKey: string;
  authority: string;
  requirement: string;
  required: boolean;
  status: ProductLaunchFilingStatus;
  filingNo: string;
  owner: ProductLaunchOwner | null;
  dueDate: string;
  submittedAt: string;
  approvedAt: string;
  expiresAt: string;
  note: string;
};

export type ProductLaunchPilotProduction = {
  sampleConfirmed: boolean;
  sampleConfirmedAt: string;
  approvedQty: number | null;
  approvedAt: string;
  producedQty: number | null;
  completedAt: string;
  note: string;
};

export type ProductLaunchFactoryAssignmentStatus = "assigned" | "accepted" | "in_progress" | "sample_submitted" | "sample_approved" | "quote_submitted" | "completed" | "blocked" | "rejected" | "cancelled";

export type ProductLaunchFactoryAssignment = {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationType: string;
  checklistKeys: string[];
  workItemId: string;
  documentNo: string;
  status: ProductLaunchFactoryAssignmentStatus;
  remoteStatus: string;
  dueDate: string;
  sampleCategory: "inner_material" | "packaging";
  sampleSubject: "formula" | "raw_material" | "packaging_box" | "packaging_bottle";
  quoteRequired: boolean;
  requirements: string;
  sample: {
    roundCount: number;
    pendingReviewCount: number;
    approvedArtifactId: string;
    approvedVersion: number | null;
    approvedVariantCode: string;
    approvedSupplierMaterialCode: string;
    latestTitle: string;
    latestStatus: string;
  };
  quote: {
    count: number;
    awardedQuoteId: string;
    latestQuoteId: string;
    status: string;
    currency: string;
    amount: number | null;
    minimumOrderQuantity: number | null;
    leadTimeDays: number | null;
    terms: string;
    sampleVariantCode: string;
  };
  createdAt: string;
  createdBy: string;
  createdById: string;
  lastSyncedAt: string;
};

export type ProductLaunchRequest = {
  id: string;
  title: string;
  category: string;
  country: string;
  targetCountries: string[];
  platform: string;
  source: string;
  reason: string;
  sellingPoints: string;
  competitorLinks: string[];
  targetPrice: number | null;
  currency: string;
  targetCost: number | null;
  expectedMonthlySales: number | null;
  firstOrderQty: number | null;
  priority: ProductLaunchPriority;
  expectedLaunchDate: string;
  stage: ProductLaunchStageKey;
  stageLabel: string;
  stageEnteredAt: string;
  stageHistory?: Partial<Record<ProductLaunchStageKey, string>>;
  owner: ProductLaunchOwner | null;
  nextAction: string;
  nextDueDate: string;
  linkedSku: string;
  completedAt: string;
  rejectReason?: string;
  createdBy: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  overdue: boolean;
  closed: boolean;
  checklist: ProductLaunchChecklistItem[];
  factoryAssignments: ProductLaunchFactoryAssignment[];
  countryFilings: ProductLaunchCountryFiling[];
  pilotProduction: ProductLaunchPilotProduction;
  checklistProgress: { completed: number; total: number; percent: number };
  filingProgress: { approved: number; total: number; percent: number };
  timeline: ProductLaunchTimelineEvent[];
};

export type ProductLaunchPermissions = { view: boolean; submit: boolean; manage: boolean };

export type ProductLaunchSummary = {
  total: number;
  pendingReview: number;
  inProgress: number;
  completedThisMonth: number;
  launchedThisMonth: number;
  overdue: number;
  mine: number;
  onHold: number;
  byStage: Record<string, number>;
};

export type ProductLaunchPayload = {
  ok: boolean;
  updatedAt: string;
  summary: ProductLaunchSummary;
  requests: ProductLaunchRequest[];
  permissions: ProductLaunchPermissions;
};

export type ProductLaunchMeta = {
  ok: boolean;
  stages: Array<{ key: ProductLaunchStageKey; label: string; main: boolean }>;
  sources: string[];
  priorities: Array<{ key: ProductLaunchPriority; label: string }>;
  platforms: string[];
  currencies: string[];
  checklistDefinitions: Array<{ key: string; label: string; group: string; groupLabel: string; required: boolean }>;
  checklistStatuses: Array<{ key: ProductLaunchChecklistStatus; label: string }>;
  filingStatuses: Array<{ key: ProductLaunchFilingStatus; label: string }>;
  filingRules: Record<string, { authority: string; requirement: string }>;
  countries: string[];
  owners: Array<{ id: string; name: string }>;
  factoryCollaboration: {
    enabled: boolean;
    message: string;
    factories: Array<{
      code: string;
      name: string;
      organizationType: string;
      ready: boolean;
      missingPermissions: string[];
      error?: string;
    }>;
  };
  permissions: ProductLaunchPermissions;
};

export type ProductLaunchInput = {
  title: string;
  category?: string;
  country?: string;
  targetCountries: string[];
  platform?: string;
  source: string;
  reason: string;
  sellingPoints?: string;
  competitorLinks?: string[] | string;
  targetPrice?: number | string | null;
  currency?: string;
  targetCost?: number | string | null;
  expectedMonthlySales?: number | string | null;
  firstOrderQty?: number | string | null;
  priority?: ProductLaunchPriority;
  expectedLaunchDate?: string;
};

export type ProductLaunchProgressInput = {
  stage?: ProductLaunchStageKey;
  note?: string;
  owner?: { id: string; name?: string } | null;
  nextAction?: string;
  nextDueDate?: string;
  linkedSku?: string;
};

export function fetchProductLaunchMeta(signal?: AbortSignal) {
  return requestJson<ProductLaunchMeta>("/api/product-launch/meta?workflowVersion=2", { signal });
}

export function fetchProductLaunchRequests(input: { keyword?: string; stage?: string; country?: string; priority?: string; mine?: boolean } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  params.set("workflowVersion", "2");
  if (input.keyword) params.set("keyword", input.keyword);
  if (input.stage) params.set("stage", input.stage);
  if (input.country) params.set("country", input.country);
  if (input.priority) params.set("priority", input.priority);
  if (input.mine) params.set("mine", "1");
  return requestJson<ProductLaunchPayload>(`/api/product-launch/requests?${params.toString()}`, { signal });
}

export function createProductLaunchRequest(input: ProductLaunchInput) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>("/api/product-launch/requests?workflowVersion=2", { method: "POST", body: JSON.stringify(input) });
}

export function updateProductLaunchRequest(id: string, input: Partial<ProductLaunchInput>) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(`/api/product-launch/requests/${encodeURIComponent(id)}?workflowVersion=2`, { method: "PATCH", body: JSON.stringify(input) });
}

export function progressProductLaunchRequest(id: string, input: ProductLaunchProgressInput) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(`/api/product-launch/requests/${encodeURIComponent(id)}/stage?workflowVersion=2`, { method: "POST", body: JSON.stringify(input) });
}

export function commentProductLaunchRequest(id: string, note: string) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(`/api/product-launch/requests/${encodeURIComponent(id)}/comments?workflowVersion=2`, { method: "POST", body: JSON.stringify({ note }) });
}

export function updateProductLaunchChecklist(id: string, itemKey: string, input: Partial<Pick<ProductLaunchChecklistItem, "status" | "owner" | "dueDate" | "note">>) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(
    `/api/product-launch/requests/${encodeURIComponent(id)}/checklist/${encodeURIComponent(itemKey)}?workflowVersion=2`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function assignProductLaunchFactory(id: string, input: {
  organizationCode: string;
  checklistKeys: string[];
  dueDate?: string;
  sampleSubject?: "formula" | "raw_material" | "packaging_box" | "packaging_bottle";
  requirements?: string;
  sampleGoal?: string;
  evaluationCriteria?: string;
}) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(
    `/api/product-launch/requests/${encodeURIComponent(id)}/factory-assignments?workflowVersion=2`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function syncProductLaunchFactoryAssignment(id: string, assignmentId: string) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(
    `/api/product-launch/requests/${encodeURIComponent(id)}/factory-assignments/${encodeURIComponent(assignmentId)}/sync?workflowVersion=2`,
    { method: "POST", body: "{}" },
  );
}

export function updateProductLaunchFiling(id: string, countryKey: string, input: Partial<Pick<ProductLaunchCountryFiling, "status" | "authority" | "requirement" | "filingNo" | "owner" | "dueDate" | "submittedAt" | "approvedAt" | "expiresAt" | "note">>) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(
    `/api/product-launch/requests/${encodeURIComponent(id)}/filings/${encodeURIComponent(countryKey)}?workflowVersion=2`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function updateProductLaunchPilot(id: string, input: { sampleConfirmed?: boolean; approvedQty?: number | string | null; producedQty?: number | string | null; note?: string }) {
  return requestJson<{ ok: boolean; request: ProductLaunchRequest }>(
    `/api/product-launch/requests/${encodeURIComponent(id)}/pilot?workflowVersion=2`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

// ---------------------------------------------------------------------------
// 店铺日报
// ---------------------------------------------------------------------------

export type ShopDailySourceTag = "import" | "ziniao" | "system" | "registry" | "none" | string;

export type ShopDailyMetrics = {
  tkVerified?: boolean;
  tkDays?: number;
  ttOrders?: number | null;
  tokoOrders?: number | null;
  ttTrafficOrders?: number | null;
  ttSalesCny?: number | null;
  tokoSalesCny?: number | null;
  adAccountUsd?: number | null;
  autoTrialCount?: number;
  payCny?: number;
  payLocal?: number | null;
  impressions: number;
  visitors: number;
  orderCount: number;
  addToCart: number;
  reviewAmountCny?: number;
  reviewReceivedCny?: number;
  reviewLossCny?: number;
  reviewCount: number;
  reviewCostCny?: number;
  realSalesCny?: number;
  realSalesLocal?: number | null;
  realOrders: number | null;
  productClicks?: number | null;
  cancelledOrderCount?: number | null;
  cancellationRate?: number | null;
  adOnsiteCny?: number;
  adOffsiteCny?: number;
  adTotalCny?: number;
  adOnsiteLocal?: number | null;
  adRebateLocal?: number | null;
  adRebateCny?: number | null;
  adNetLocal?: number | null;
  adRebateEligibleDays?: number;
  adRebateKnownDays?: number;
  adOffsiteLocal?: number | null;
  productCostCny?: number;
  operationFeeCny?: number;
  platformFeeCny?: number;
  profitCny?: number;
  profitMargin?: number | null;
  systemOrderCount: number;
  systemSalesCny?: number;
  roi?: number | null;
  costPerVisitorCny?: number | null;
  visitRate: number | null;
  addToCartRate: number | null;
  conversionRate: number | null;
  aovCny?: number | null;
  aovLocal?: number | null;
  buyerCount?: number | null;
  sellerGmvCny?: number | null;
  affiliateGmvCny?: number | null;
  productCardGmvCny?: number | null;
  videoGmvCny?: number | null;
  liveGmvCny?: number | null;
  unattributedGmvCny?: number | null;
  adsCostCny?: number | null;
  adsGrossRevenueCny?: number | null;
  refundAmountCny?: number | null;
  cancelAmountCny?: number | null;
  stockOnHand?: number | null;
  days?: number;
};

export type ShopDailyRow = ShopDailyMetrics & {
  date: string;
  shopKey: string;
  shopName: string;
  country: string;
  platform: string;
  salesChannel?: string;
  salesChannels?: string[];
  purchaseChannel?: string;
  timezone?: string;
  definitionVersion?: string;
  sourceDataStatus?: "COMPLETE" | "PARTIAL" | string;
  missingModules?: string[];
  projectGroup: string;
  currency: string;
  localPerCny?: number;
  rateSource?: "fixed" | "market";
  ruleId?: string;
  ruleMode?: "standard" | "stacked";
  reviewAmountLocal?: number;
  reviewReceivedLocal?: number;
  sources: { revenue: ShopDailySourceTag; traffic: ShopDailySourceTag; ad: ShopDailySourceTag; review: ShopDailySourceTag; productCost: ShopDailySourceTag; operationFee: ShopDailySourceTag };
  flags: string[];
  dataStatus: "complete" | "incomplete";
  incompleteReasons: string[];
  standaloneShop: boolean;
  updatedAt: string;
  updatedBy: string;
};

export type ShopDailyShopSummary = ShopDailyMetrics & {
  shopKey: string;
  shopName: string;
  country: string;
  platform: string;
  projectGroup: string;
  currency: string;
  ruleId: string;
  ruleMode: "standard" | "stacked";
  standaloneShop: boolean;
  flagCounts: Record<string, number>;
  dataStatus: "complete" | "incomplete";
  completeDays?: number;
  incompleteDays?: number;
  days: number;
};

export type ShopFeeRule = {
  id?: string;
  scope: "default" | "country" | "platform" | "shop";
  countryKey?: string;
  platform?: string;
  shopKey?: string;
  label?: string;
  mode: "standard" | "stacked";
  commissionRate: number;
  perOrderFee: number;
  perOrderFeeCurrency: "LOCAL" | "CNY";
  adTaxRate: number;
  reviewUnitCostCny: number;
  fixedLocalPerCny: number;
  stackedNetRate: number;
  stackedFactor1: number;
  stackedFactor2: number;
  stackedExtraRate: number;
  useSystemProductCost: boolean;
  useSystemOperationFee: boolean;
  updatedAt?: string;
  updatedBy?: string;
};

export type ShopReviewOrder = {
  id: string;
  shopKey: string;
  shopName: string;
  date: string;
  orderNo: string;
  amount: number | null;
  receivedAmount: number | null;
  quantity: number;
  note: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
};

export type ShopDailyShopOption = { value: string; label: string; country: string; platform: string; projectGroup: string; standalone?: boolean };

export type ShopDailyGapCause = { code: string; label: string; action: string };
export type ShopDailyGap = ShopDailyGapCause & {
  date: string;
  missing: boolean;
  missingFields: string[];
  failedAt?: string;
  canRecollect?: boolean;
  recollectBlocked?: "update" | "mapping";
  recollectStatus?: "queued" | "running";
  canFillReviewReceipt?: boolean;
};
export type ShopDailyCoverageShop = {
  shopKey: string;
  shopName: string;
  country: string;
  platform: string;
  projectGroup: string;
  days: number;
  completeDays: number;
  incompleteDays: number;
  missingDays: number;
  collection: string;
  nodes: { name: string; online: boolean; disabled: boolean }[];
  causes: (ShopDailyGapCause & { count: number })[];
  gaps?: ShopDailyGap[];
};
export type ShopDailyCoverage = {
  totals: {
    completeDays: number;
    incompleteDays: number;
    missingDays: number;
    completeShops: number;
    partialShops: number;
    noCompleteShops: number;
    causes: Record<string, number>;
  };
  shops: ShopDailyCoverageShop[];
  labels: Record<string, string>;
};

export type ShopDailyReportPayload = {
  verifiedRowCount?: number;
  verifiedShops?: ShopDailyShopSummary[];
  coverage?: ShopDailyCoverage | null;
  scopeVersion: string;
  reportVersion?: string;
  ok: boolean;
  generatedAt: string;
  dataVersion: string;
  materializationStale: boolean;
  permissions: { view: boolean; edit: boolean; revenue: boolean; cost: boolean; profit: boolean; manageRules: boolean; allShops: boolean; collectorManage: boolean };
  filters: { dateFrom: string; dateTo: string; shopKey: string; projectGroup: string; country: string; platform: string; salesChannel?: string };
  totals: ShopDailyMetrics & { days: number };
  incompleteTotals: ShopDailyMetrics & { days: number };
  shops: ShopDailyShopSummary[];
  incompleteShops: ShopDailyShopSummary[];
  rows: ShopDailyRow[];
  /** 逐日明细总行数（rows=0 时 rows 为空，但这里仍是真实行数）。 */
  rowCount?: number;
  completeRowCount?: number;
  incompleteRowCount?: number;
  rowsIncluded?: boolean;
  currencies: string[];
  incompleteCurrencies: string[];
  quality: {
    rowsWithoutTraffic: number;
    rowsWithoutAd: number;
    rowsUsingSystemRevenue: number;
    rowsWithoutRate: number;
    reviewOrdersWithoutAmount: number;
    reviewOrdersWithoutReceived: number;
    standaloneShopCount: number;
    completeRows: number;
    incompleteRows: number;
    incompleteByReason: Record<string, number>;
  };
  tiktok?: {
    coverage?: { days: number; ttOrders: number | null; tokoOrders: number | null; tokoDays: number; idDays: number; adDays?: number; trials: number | null };
    available: boolean;
    channels: string[];
    dataStatus: "COMPLETE" | "PARTIAL" | string;
    missingModules: string[];
    business: {
      gmvCny?: number | null;
      orders: number | null;
      buyers: number | null;
      refundCny?: number | null;
      cancelCny?: number | null;
      stockOnHand: number | null;
    };
    source: { sellerGmvCny?: number | null; affiliateGmvCny?: number | null };
    content: {
      productCardGmvCny?: number | null;
      videoGmvCny?: number | null;
      liveGmvCny?: number | null;
      unattributedGmvCny?: number | null;
    };
    ads: { costCny?: number | null; grossRevenueCny?: number | null; roas?: number | null };
  };
  rules: ShopFeeRule[];
  reviewOrders: ShopReviewOrder[];
  options: { shops: ShopDailyShopOption[]; projectGroups: string[]; countries: string[]; platforms: string[]; salesChannels?: string[] };
  store: { metricCount: number; reviewOrderCount: number; latestMetricDate: string; lastImport: ShopDailyImportLog | null } | null;
  importLog: ShopDailyImportLog[];
  ingestConfigured: boolean;
};

export type ShopDailyOrderItem = {
  sku: string;
  productName: string;
  imageUrl: string;
  quantity: number;
  salesCny: number;
  productCostCny?: number;
};

export type ShopDailyOrder = {
  orderKey: string;
  orderNo: string;
  sourceOrderId: string;
  orderDate: string;
  createdAt: string;
  shippedAt: string;
  shopKey: string;
  shopName: string;
  shopUrl: string;
  platform: string;
  country: string;
  projectGroup: string;
  status: string;
  sourceSystem: string;
  currency: string;
  quantity: number;
  salesAmount: number;
  salesCny: number;
  productCostCny?: number;
  packagingFeeCny?: number;
  items: ShopDailyOrderItem[];
};

export type ShopDailyOrderDrilldownPayload = {
  scopeVersion: string;
  ok: boolean;
  generatedAt: string;
  dataVersion: string;
  materializationStale: boolean;
  permissions: ShopDailyReportPayload["permissions"];
  filters: { dateFrom: string; dateTo: string; shopKey: string; platform: string; search: string };
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  totals: { quantity: number; salesCny: number; productCostCny?: number; packagingFeeCny?: number };
  orders: ShopDailyOrder[];
};

export type ShopDailyImportLog = { id: string; source: string; rowCount: number; dateFrom: string; dateTo: string; createdAt: string; createdBy: string };

export type ShopDailyImportResult = {
  ok: boolean;
  dryRun: boolean;
  columns: string[];
  skipped: number;
  rowCount: number;
  shopCount: number;
  dateFrom: string;
  dateTo: string;
  errors: Array<{ line: number; message: string }>;
  errorCount: number;
  warnings: Array<{ shopKey: string; message: string }>;
  sample: Array<Record<string, string | number>>;
  written?: number;
};

export function fetchShopDailyReport(input: { dateFrom?: string; dateTo?: string; shopKey?: string; projectGroup?: string; country?: string; platform?: string; salesChannel?: string } = {}, signal?: AbortSignal, options: { rows?: boolean; coverageDetails?: boolean } = {}) {
  const params = new URLSearchParams();
  Object.entries(input).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  // 默认不带逐日明细（几十倍体积），需要时由页面单独取。
  if (options.rows === false) params.set("rows", "0");
  if (options.coverageDetails) params.set("coverageDetails", "1");
  const query = params.toString() ? `?${params.toString()}` : "";
  return requestJson<ShopDailyReportPayload>(`/api/shop-daily-report${query}`, { signal, cache: "no-store" }, options.rows === false);
}

export function recollectShopDailyGap(shopKey: string, date: string) {
  return requestJson<{ ok: boolean; status: "queued" | "running" }>("/api/shop-daily-report/recollect", {
    method: "POST",
    body: JSON.stringify({ shopKey, date }),
  });
}

export function fetchDailyRows(filters: Parameters<typeof fetchShopDailyReport>[0],
  options: { page?: number; pageSize?: number; status?: string; detailShop?: string }, signal: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...options })) {
    if (value) params.set(key, String(value));
  }
  return requestJson<{ rows: ShopDailyRow[]; reportVersion?: string; total?: number }>(
    "/api/shop-daily-report?" + params, { signal });
}

export function fetchShopDailyOrders(input: { dateFrom: string; dateTo: string; shopKey: string; platform?: string; search?: string; page?: number; pageSize?: number }, signal?: AbortSignal) {
  const params = new URLSearchParams();
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  });
  return requestJson<ShopDailyOrderDrilldownPayload>(`/api/shop-daily-report/orders?${params.toString()}`, { signal, cache: "no-store" });
}

export function importShopDailyReport(input: { content: string; dryRun: boolean; defaultYear?: number; defaultCountry?: string; defaultPlatform?: string }) {
  return requestJson<ShopDailyImportResult>("/api/shop-daily-report/import", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteShopDailyMetric(shopKey: string, date: string) {
  const params = new URLSearchParams({ shopKey, date });
  return requestJson<{ ok: boolean; removed: number }>(`/api/shop-daily-report/metrics?${params.toString()}`, { method: "DELETE" });
}

export function saveShopReviewOrders(rows: Array<Partial<ShopReviewOrder> & { shopKey: string; date: string }>) {
  return requestJson<{ ok: boolean; reviewOrders: ShopReviewOrder[] }>("/api/shop-daily-report/review-orders", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });
}

export function fillShopReviewReceipt(id: string, receivedAmount: number) {
  return requestJson<{ ok: boolean; reviewOrder: ShopReviewOrder }>(`/api/shop-daily-report/review-orders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ receivedAmount }),
  });
}

export function deleteShopReviewOrder(id: string) {
  return requestJson<{ ok: boolean; removed: number }>(`/api/shop-daily-report/review-orders/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function updateShopFeeRules(rules: ShopFeeRule[]) {
  return requestJson<{ ok: boolean; rules: ShopFeeRule[] }>("/api/shop-daily-report/fee-rules", {
    method: "PATCH",
    body: JSON.stringify({ rules }),
  });
}

// ---------------------------------------------------------------------------
// 采集中心（同舟智数采集节点）
// ---------------------------------------------------------------------------

export type CollectorSchedule = { enabled: boolean; times: string[]; lookbackDays: number };

export type CollectorRunUpload = { ok: boolean; dryRun: boolean; rowCount: number; written: number; shopCount: number; message: string } | null;

export type CollectorResourcePoint = {at:number;cpu:number;memory:number;state:"normal"|"slow"|"paused"};
export type CollectorWindowPolicy = {enabled:boolean;limit:1|2};
export type CollectorHealth = {
  ziniaoCli: boolean; ziniaoMessage: string; zhongtai: boolean; bridge?: string; checkedAt?: string;
  recovery?: string; uploadPendingSince?: string; scheduledAt?: string; windowProtocol?:number;
  resources?:CollectorResourcePoint & {pausedSince:number;alert:number;recoveredAt:number;highSince:number;
    inspectedAt:number;ownCpu:number|null;processes:{name:string;count:number;cpu:number}[]};
  windows?:{total:number|null;recovered:number;pending:string[];checkedAt:number;
    items:{id:string;state:"active"|"operator"|"waiting"|"protected"|"residue";reason:string;since:number;expiresAt:number|null}[];
    events:{id:string;result:"closed"|"unconfirmed";at:number}[]};
};
export type CollectorNodeSummary = {
  alias?: string;
  id: string;
  name: string;
  hostname: string;
  platforms: string[];
  version: string;
  disabled: boolean;
  pairedBy: string;
  pairedAt: string;
  lastSeenAt: string;
  online: boolean;
  schedule: CollectorSchedule;
  running: boolean;
  currentRun: { id: string; startedAt: string; progress: string; phase?: string; storeId?: string; progressedAt?: string; waitUntil?: string; completed?: number; total?: number } | null;
  health: CollectorHealth | null;
  windowPolicy?:CollectorWindowPolicy;
  autoClosePendingWindow?:boolean;
  resourceHistory?:CollectorResourcePoint[];
  storeCount: number;
  enabledStoreCount: number;
  unmatchedStoreCount: number;
  nextRunAt: string;
  lastRun: { id: string; status: string; trigger: string; startedAt: string; finishedAt: string; rowCount: number; failedStores: number; storeCount: number; upload: CollectorRunUpload } | null;
  pendingCommands: number;
};

export type TikTokWindow = {storeId:string; label:string; ownerName:string; block:string; allowed:boolean; preview:boolean; verified:boolean};
export type TikTokHandoverBoard = {
  canManage:boolean;
  devices:{id:string;name:string;role:string;online:boolean;running:boolean;schedule:string;synced:boolean;upgraded:boolean;storeListAt:string}[];
  rows:{storeId:string;storeName:string;site:string;shopName:string;ownerName:string;ownerId:string;state:string;hint:string;verified:boolean;
    copies:(TikTokWindow & {name:string;nodeId:string})[];targets:{id:string;name:string;token:string;reasons:string[]}[]}[];
  history:{at:string;by:string;fromName:string;toName:string;shopName:string;storeId:string}[];
};
export function fetchTikTokHandover(signal:AbortSignal) {
  return requestJson<TikTokHandoverBoard>("/api/collector/tiktok-handover",{signal});
}
export function transferTikTokShop(token:string) {
  return requestJson<{ok:boolean}>("/api/collector/tiktok-handover",{method:"POST",body:JSON.stringify({confirmed:true,token})});
}
export type CollectorNodeStore = { tikTok?:TikTokWindow; storeId: string; storeName: string; platform: string; site: string; enabled: boolean; shopName: string; shopKey: string; matched: boolean; lastStatus: string; lastMessage: string };

export type CollectorCommand = { id: string; type: string; storeIds: string[] | null; dates: string[] | null; mode: string; fromRunId: string; createdBy: string; createdAt: string; status: string; message?: string; runId?: string; finishedAt?: string; source?: string; note?: string };

export type CollectorNodeDetail = CollectorNodeSummary & { stores: CollectorNodeStore[]; commands: CollectorCommand[] };

export type CollectorRun = {
  id: string;
  trigger: string;
  mode: string;
  status: string;
  startedAt: string;
  finishedAt: string;
  dates: string[];
  rowCount: number;
  commandId: string;
  stores: { storeId: string; storeName: string; status: string; message: string; rowCount: number }[];
  issues: { level: string; storeName: string; shopName: string; date: string; message: string }[];
  upload: CollectorRunUpload;
};

export type CollectorLogLine = { seq: number; at: string; level: string; message: string };

export type CollectorMonitoring = {
  nodeId: string; checkedAt: string; notify: boolean; pending: number; alerts: string[];
  coverage: { date: string; expected: number; complete: number; pending: number; missing: number; history: number;
    unknownHistory: number; attention: string[]; blockers: string[]; handover: string[]; stale: boolean };
  events: { key: string; kind: string; at: string; muted?: boolean; ok: boolean; message: string }[];
};

export function fetchCollectorNodes(signal?: AbortSignal) {
  return requestJson<{ ok: boolean; nodes: CollectorNodeSummary[]; monitoring?: CollectorMonitoring | null; onlineWindowSeconds: number; serverTime: string }>("/api/collector/nodes", { signal });
}

export function fetchCollectorNode(nodeId: string, signal?: AbortSignal) {
  return requestJson<{ ok: boolean; node: CollectorNodeDetail }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}`, { signal });
}

export function updateCollectorNode(nodeId: string, patch: { name?: string; alias?: string; disabled?: boolean; schedule?: Partial<CollectorSchedule>;autoClosePendingWindow?:boolean;windowPolicy?:CollectorWindowPolicy }) {
  return requestJson<{ ok: boolean; node: CollectorNodeDetail }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function deleteCollectorNode(nodeId: string) {
  return requestJson<{ ok: boolean }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}`, { method: "DELETE" });
}

export function fetchCollectorRuns(nodeId: string, signal?: AbortSignal) {
  return requestJson<{ ok: boolean; runs: CollectorRun[] }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}/runs?limit=50`, { signal });
}

export function fetchCollectorLogs(nodeId: string, after = 0, signal?: AbortSignal) {
  return requestJson<{ ok: boolean; lines: CollectorLogLine[]; lastSeq: number }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}/logs?after=${after}&limit=500`, { signal });
}

export type HandoverNode = {
  id: string; name: string; online: boolean; running: boolean; disabled: boolean;
  synced: boolean; upgraded: boolean; storeListAt: string;
};
export type HandoverShop = {
  fromId: string; fromName: string; storeId: string; storeName: string; site: string;
  shopName: string; platformShopName: string; shopeeShopId: string; miaoshouShopId: string;
  targetStoreName: string; reasons: string[]; token: string;
};
export type HandoverBoard = {
  canManage: boolean;
  duplicates: Array<{fromName: string; fromId: string; storeId: string; shopName: string; aligned: boolean; suppressed: boolean}>;
  primary: HandoverNode | null; sources: HandoverNode[]; configured: boolean;
  candidates: HandoverShop[]; shared: number; overlap: number; suppressed: number;
  history: Array<{at: string; by: string; fromName: string; shopName: string; storeId: string; sourceSynced: boolean; targetSynced: boolean}>;
};
export function fetchHandoverBoard(signal?: AbortSignal) {
  return requestJson<HandoverBoard>("/api/collector/handover", {signal});
}
export function transferCollectorShop(token: string) {
  return requestJson<{ok: boolean}>("/api/collector/handover", {method:"POST", body: JSON.stringify({token, confirmed:true})});
}

export function sendCollectorCommand(nodeId: string, input: { type: "collect" | "refresh-stores" | "cleanup-windows"; storeIds?: string[]; dates?: string[]; mode?: "upload" | "preview" }) {
  return requestJson<{ ok: boolean; command: CollectorCommand }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}/commands`, { method: "POST", body: JSON.stringify(input) });
}

export function retryCollectorRun(nodeId: string, runId: string, storeIds?: string[]) {
  return requestJson<{ ok: boolean; command: CollectorCommand }>(`/api/collector/nodes/${encodeURIComponent(nodeId)}/runs/${encodeURIComponent(runId)}/retry`, { method: "POST", body: JSON.stringify({ storeIds }) });
}

// ---- 采集中心 · 数据质量 ----
export type QualityStatus = "missing" | "error" | "incomplete" | "pending" | "refresh" | "warning" | "ok" | "verified";
export type QualityField = "payAmount" | "orderCount" | "visitors" | "impressions" | "addToCart" | "adOnsite" | "productClicks" | "confirmedOrderCount" | "cancelledOrderCount";
export type QualityIssue = { code: string; level: string; message: string };
export type QualityCell = {
  status: QualityStatus;
  issues: QualityIssue[];
  verified: boolean;
  values: Partial<Record<QualityField, number | null>> | null;
  hasEvidence: boolean;
  hasScreenshot: boolean;
  collectedAt: string;
  attempts: number;
};
export type QualityOwner = { nodeId: string; nodeName: string; storeId: string; storeName: string; online: boolean; running: boolean; lastStatus: string; lastMessage: string };
export type QualityRow = { shopKey: string; shopName: string; site: string; owners: QualityOwner[]; dates: string[]; cells: Record<string, QualityCell> };
export type QualityManualItem = { code: string; title: string; action: string; message?: string; shopKey?: string; shopName?: string; nodeName?: string; storeName?: string; dates: string[] };
export type QualityAction = { at: string; type: string; nodeName?: string; storeIds?: string[]; dates?: string[]; note?: string; cells?: number };
export type QualitySettings = { autoBackfill: boolean; pageCheck: boolean; screenshot: boolean; windowDays: number; maxAttemptsPerDay: number; retryGapMinutes: number };
export type CollectorQualityPayload = {
  ok: boolean;
  settings: QualitySettings;
  evaluatedAt: string;
  stats: { shops: number; cells: number; byStatus: Partial<Record<QualityStatus, number>>; yesterday: Partial<Record<QualityStatus, number>>; legacyCells: number } | null;
  rows: QualityRow[];
  manual: QualityManualItem[];
  actions: QualityAction[];
  lastCycle: { at: string; reason: string; actions: number; manual: number; comparison?: "ok" | "unavailable" } | null;
  cycle?: { running: boolean; startedAt: string; error: string };
  created?: { nodeName: string; storeIds: string[]; dates: string[]; note: string }[];
};
export type QualityPageCheckField = { page: number | null; pageText: string; collected: number | null; match: boolean };
export type CollectorEvidence = {
  ok: boolean;
  summary: {
    shopKey: string; shopName: string; date: string; nodeId: string; storeId: string; storeName: string; site: string;
    templateVersion?: number; collectedAt: string; values?: Partial<Record<QualityField, number>>; missing?: string[]; notReady?: string[]; kind?: "failure";
    pageCheck: { at: string; date: string; status: "match" | "mismatch" | "unchecked"; message: string; orderType: string; fields: Partial<Record<QualityField, QualityPageCheckField>>; carried?: boolean } | null;
    hasScreenshot: boolean;
  };
  endpoints: Record<string, { label: string; status: number; error: string; ms: number; data: unknown }>;
  notes: string[];
};

export function fetchCollectorQuality(refresh = false, signal?: AbortSignal) {
  return requestJson<CollectorQualityPayload>(`/api/collector/quality${refresh ? "?refresh=1" : ""}`, { signal });
}

export function runCollectorQuality() {
  return requestJson<CollectorQualityPayload>("/api/collector/quality/run?async=1", { method: "POST", body: "{}" });
}

export function updateCollectorQualitySettings(patch: Partial<QualitySettings>) {
  return requestJson<{ ok: boolean; settings: QualitySettings }>("/api/collector/quality/settings", { method: "PATCH", body: JSON.stringify(patch) });
}

export function fetchCollectorEvidence(shopKey: string, date: string) {
  return requestJson<CollectorEvidence>(`/api/collector/quality/evidence?shopKey=${encodeURIComponent(shopKey)}&date=${encodeURIComponent(date)}`);
}

export function recollectShopData(shopKey: string, dates: string[]) {
  return requestJson<{ ok: boolean; command: CollectorCommand; nodeName: string; storeName: string }>("/api/collector/quality/recollect", { method: "POST", body: JSON.stringify({ shopKey, dates }) });
}

/** 采集截图（需要登录令牌，不能直接用 <img src>）：返回 object URL，用完调用 URL.revokeObjectURL。 */
export async function fetchCollectorScreenshot(shopKey: string, date: string) {
  const response = await fetch(`${API_BASE}/api/collector/quality/screenshot?shopKey=${encodeURIComponent(shopKey)}&date=${encodeURIComponent(date)}`, { headers: authHeaders() });
  if (!response.ok) throw new Error("没有截图");
  return URL.createObjectURL(await response.blob());
}

// ---- 采集中心 · 妙手排单定时 ----
export type MiaoshouRuleOverride = { state: "on" | "off"; until: string; by?: string; at?: string } | null;
export type MiaoshouRule = {
  ruleId: string;
  name: string;
  managed: boolean;
  onTime: string;
  offTime: string;
  override: MiaoshouRuleOverride;
  exists: boolean;
  isEnabled: boolean | null;
  shopCount: number;
  detail: string;
  desiredOn: boolean | null;
  desiredSource: "" | "schedule" | "override";
  nextChangeAt: string;
  inSync: boolean | null;
};
export type MiaoshouRuleEvent = { id: string; at: string; ruleId: string; name: string; action: "on" | "off"; ok: boolean; trigger: "schedule" | "override"; message: string };
export type MiaoshouRuleIssue = { code: string; title: string; action: string; message?: string; ruleId?: string; nodeName?: string };
export type MiaoshouRulePayload = {
  ok: boolean;
  scheduleEnabled: boolean;
  nodeId: string;
  node: { id: string; name: string; online: boolean; version: string } | null;
  session: { loggedIn: boolean; message: string; checkedAt: string } | null;
  reportAt: string;
  reportFresh: boolean;
  rulesAt: string;
  rules: MiaoshouRule[];
  events: MiaoshouRuleEvent[];
  issues: MiaoshouRuleIssue[];
  checkSeconds: number;
  timezone: string;
  serverTime: string;
  nodes?: { id: string; name: string; online: boolean; disabled: boolean; version: string }[];
};

export function fetchMiaoshouRules(signal?: AbortSignal) {
  return requestJson<MiaoshouRulePayload>("/api/collector/miaoshou-rules", { signal });
}

export function saveMiaoshouRules(input: { scheduleEnabled?: boolean; nodeId?: string; rules?: { ruleId: string; name?: string; managed?: boolean; onTime?: string; offTime?: string }[] }) {
  return requestJson<MiaoshouRulePayload>("/api/collector/miaoshou-rules", { method: "PATCH", body: JSON.stringify(input) });
}

export function overrideMiaoshouRule(ruleId: string, state: "on" | "off" | "auto") {
  return requestJson<MiaoshouRulePayload>(`/api/collector/miaoshou-rules/${encodeURIComponent(ruleId)}/override`, { method: "POST", body: JSON.stringify({ state }) });
}

// ---- 采集中心 · 同舟智数版本更新 ----
export type CollectorRelease = { version: string; electron: string; sha256: string; size: number; notes: string; createdAt: string; uploadedAt: string; uploadedBy: string };
export type CollectorRolloutMode = "paused" | "canary" | "all";
export type CollectorRollout = { version: string; mode: CollectorRolloutMode; label: string; canaryNodeIds: string[]; autoPromoteMinutes: number; canaryOkSince: string; updatedAt: string; updatedBy: string };
export type CollectorReleaseNode = { id: string; name: string; online: boolean; disabled: boolean; current: string; shell: string; targeted: boolean; canary: boolean; status: "current" | "waiting" | "updating" | "confirming" | "held" | "failed" | "manual"; message: string };
export type CollectorReleaseIssue = { code: string; nodeId: string; nodeName: string; title: string; action: string; message?: string };
export type CollectorReleasePayload = { ok: boolean; publicKeyConfigured: boolean; uploadTokenConfigured: boolean; releases: CollectorRelease[]; rollout: CollectorRollout; nodes: CollectorReleaseNode[]; issues: CollectorReleaseIssue[]; serverTime: string };

export function fetchCollectorReleases(signal?: AbortSignal) {
  return requestJson<CollectorReleasePayload>("/api/collector/releases", { signal });
}

export function updateCollectorRollout(patch: { version?: string; mode?: CollectorRolloutMode; canaryNodeIds?: string[]; autoPromoteMinutes?: number }) {
  return requestJson<CollectorReleasePayload>("/api/collector/releases/rollout", { method: "PATCH", body: JSON.stringify(patch) });
}

export function fetchInventoryReview(from: string, to: string, warehouseId: string, signal: AbortSignal) {
  const query = new URLSearchParams({ from, to, warehouseId, period: "custom", view: "quality" });
  return requestJson<{
    from: string; to: string; complete: boolean; count: number; warehouses: number;
    items: Pick<OverseasReconciliationSkuRow, "warehouseName" | "sku" | "actualInventoryQty" | "theoreticalInventoryQty" | "varianceQty">[];
  }>("/api/overseas-inventory-reconciliation?" + query, { signal });
}

type PerformanceScheduler = NonNullable<DashboardSummaryPayload["sync"]["scheduler"]>;
export type SystemPerformanceSnapshot = {
  scheduler?: Omit<PerformanceScheduler,"tasks"> & {
    tasks: Array<PerformanceScheduler["tasks"][number] & { waiting: boolean; rerunQueued: boolean }>;
  };
  reportEncoding?: { hits: number; joined: number; encoded: number; bytes: number; entries: number; pending: number };
  dailyReads?: { hits: number; joined: number; builds: number; pending: number };
  diskFreeGb: number | null;
  cpuSeconds: number;
  uptimeSeconds: number;
  memoryMb: { rss: number };
  eventLoop: { p99Ms: number } | null;
  routes: Array<{ route: string; count: number; p95Ms: number; errors: number }>;
  slowThresholdMs: number;
};

export function fetchSystemPerformance(signal: AbortSignal) {
  return requestJson<SystemPerformanceSnapshot>("/api/system/performance?limit=8", { signal });
}

export type OrgNode = {
  id: string;
  kind: "department" | "project";
  name: string;
  parentId: string;
  status: "active" | "draft" | "archived" | "vacant";
  leaderId: string;
  leaderName?: string;
  deputyIds: string[];
  memberIds: string[];
  sourceKeys: string[];
  updatedAt?: string;
};
export type OrgRoot = { id: string; name: string; updatedAt?: string };
export type OrgSnapshot = {
  version: string;
  savedId?: string;
  roots: OrgRoot[];
  nodes: OrgNode[];
  people: Array<{id:string;username:string;displayName:string}>;
  sources: Array<{key:string;name:string;type:"shop"|"wecom";enabled?:boolean;shops:number;leaders:string[];members:string[]}>;
  history: Array<{nodeId:string;subject?:string;action:string;at:string;actor:string;reason:string;previous:Pick<OrgNode,"name"|"leaderName">|null;current:Pick<OrgNode,"name"|"leaderName">}>;
};
export function fetchOrganization(signal?: AbortSignal) {
  return requestJson<OrgSnapshot>("/api/organization",{signal});
}
export function saveOrganization(node:OrgNode,version:string,reason:string) {
  return requestJson<OrgSnapshot>("/api/organization",{method:"POST",body:JSON.stringify({...node,version,reason})});
}

export function saveOrganizationRoot(root: OrgRoot, version: string) {
  return requestJson<OrgSnapshot>("/api/organization", {
    method: "POST", body: JSON.stringify({ operation: "saveRoot", id: root.id, name: root.name, version }),
  });
}

export type AssignmentChange = {
  version: string;
  userId: string;
  operation: "transfer" | "offboard";
  addIds: string[];
  removeIds: string[];
  successors: Record<string, string>;
  reason: string;
};

export function changeAssignments(change: AssignmentChange) {
  return requestJson<OrgSnapshot>("/api/organization", { method: "POST", body: JSON.stringify(change) });
}

type MemberState = "unknown" | "listed" | "active" | "left";
export type DirectorySnapshot = {
  revision:string; syncedAt:string; configured:boolean; auto:boolean; staff:boolean; fresh:boolean; error:string;
  members:Array<{id:string;name:string;department:string;state:MemberState}>;
  bindings:Array<{userId:string;memberId:string;status:MemberState;locked:boolean;auto:boolean;candidate:boolean;changed:boolean}>;
  events:Array<{at:string;actor:string;action:string;userId:string;memberId:string}>;
};
export function jdyDirectory(command?:Record<string,unknown>){
  return requestJson<DirectorySnapshot>("/api/jdy-directory",command?{method:"POST",body:JSON.stringify(command)}:{});
}

type PermissionDelta = { added: string[]; removed: string[] };
export type RoleReview = PermissionDelta & {
  restoreVersion?: number;
  reviewToken: string;
  previousName: string;
  previousDescription: string;
  name: string;
  description: string;
  members: Array<PermissionDelta & { id: string; displayName: string; username: string; status: UserStatus }>;
};
export function reviewRole(input: { id: string; name: string; permissions: string[]; baseUpdatedAt?: string }) {
  return requestJson<RoleReview>("/api/access-review/role", { method: "POST", body: JSON.stringify(input) });
}
export type AccessReview = {
  user: UserManagementPayload["users"][number];
  daily: { view: boolean; edit: boolean; cost: boolean; profit: boolean; manageRules: boolean };
  shops: Array<{ key: string; projectGroup: string; matches: boolean; reason: string }>;
};
export function inspectUserAccess(userId: string, signal: AbortSignal) {
  return requestJson<AccessReview>("/api/access-review/user", {method:"POST", body:JSON.stringify({ userId }), signal});
}

export type RoleVersion = Pick<UserRoleDefinition,"id"|"name"|"description"|"type"|"status"|"updatedAt"|"permissions"> & {
  number: number; actor: string; source?: number;
};
export function fetchRoleVersions(id: string) {
  return requestJson<{versions:RoleVersion[]}>(`/api/role-versions?id=${encodeURIComponent(id)}`);
}
export type ProjectAction="view"|"edit"|"cost"|"profit";
export type ProjectRow={key:string;existing:ProjectAction[];planned:ProjectAction[];blocked:ProjectAction[]};
export type ProjectDraft={projectId:string;userId:string;roleId:string;keys:string[];actions:ProjectAction[];reason:string;expiresAt:string};
export function projectCapability(){
  return requestJson<{leads:boolean}>("/api/project-permissions?capability=1");
}
export type ProjectSnapshot={
  manager:boolean;
  revision:string;
  projects:Array<{id:string;name:string;parent:string;members:Array<{id:string;label:string}>;shops:string[]}>;
  roles:Array<{id:string;name:string;number:number}>;
  plans:Array<ProjectDraft & {id:string;at:string;projectName:string;member:string;roleName:string;number:number;actor:string;status:string;rows:ProjectRow[];
    canReview:boolean;canRevoke:boolean;decision?:"pending"|"approved"|"rejected";reviewedBy?:string;reviewedAt?:string;reviewReason?:string;
    revokedAt?:string;revokedBy?:string;revocationReason?:string}>;
};
export type PlanPreview={token:string;rows:ProjectRow[]};
export function projectSnapshot(command?:Record<string,unknown>){
  return requestJson<ProjectSnapshot>("/api/project-permissions",command?{method:"POST",body:JSON.stringify(command)}:{});
}
export function previewPlan(draft:ProjectDraft,revision:string){
  return requestJson<PlanPreview>("/api/project-permissions",{method:"POST",body:JSON.stringify({...draft,revision,action:"preview"})});
}

export type RiskItem = {
  key?:string; version?:string; status?:string; canHandle?:boolean; checks?:string[]; last?:{actor:string;at:string;note:string};
  kind: string; title: string; detail: string; project?: string; member?: string;
  planId?: string; userId?: string; expiresAt?: string; keys: string[];
};
export type RiskReport = { items: RiskItem[]; reminders: number; at: string; shops: number };
export function permissionRisks(signal: AbortSignal) {
  return requestJson<RiskReport>("/api/permission-risks", { signal });
}
export function permissionInbox(signal: AbortSignal) {
  return requestJson<{reminders:number}>("/api/permission-risks?brief=1", { signal });
}

export type GovernanceEntry = { at?:string; actor:string; source:string; action:string; target:string; detail:string; keys?:string[] };
export type GovernanceReport = { entries:GovernanceEntry[]; people?:number; shops?:number; compared?:number; same?:number; at?:string };
export function governanceReport(view:"audit"|"assessment",signal:AbortSignal){
  return requestJson<GovernanceReport>("/api/permission-risks?view="+view,{signal});
}
export function handleRisk(item:RiskItem,status:string,note:string,checked:string[]){
  return requestJson<{ok:boolean}>("/api/permission-governance",{method:"POST",body:JSON.stringify({key:item.key,version:item.version,status,note,checked})});
}

export type PartnerDraft = {
 name:string; kind:string; role:"warehouse"|"distributor"; owner:string; leader:string; contact:string; note:string;
 projectGroups:string[]; shopKeys:string[];
 start:string; end:string; members:string[]; warehouseIds:string[]; countries:string[]; skus:string[]; denied:string[];
};
export type Partner = Omit<PartnerDraft,"countries"|"warehouseIds"|"skus"> & {
 id:string; scopes:{warehouseIds:string[];countries:string[];skus:string[]}; frozen:string[]; state:string;days:number|null;
 pending:{actor:string;end:string;reason:string}|null;
};
export type Partners = {
 admin:boolean; actor:string; today:string; revision:number;orgs:Partner[];
 projectGroups:string[];
 shops:{key:string;displayName:string;country:string;platform:string;projectGroup:string}[];
 warehouses:{id:string;name:string}[];
 people:{id:string;label:string;username:string;role:string;disabled:boolean;blocked:boolean;orgId:string;lastLogin?:string}[];
 events:{orgId:string;by:string;at:string;action:string;reason:string;member:string;before:Partner|null;after:Partner}[];
};
export function partnerRequest(body?:Record<string,unknown>){
 return requestJson<Partners>("/api/external-organizations", body?{method:"POST",body:JSON.stringify(body)}:{});
}

export function fetchPartnerReminders(){
 return requestJson<{soon:number;pending:number}>("/api/external-organizations/reminders");
}

export const homeCounts = {
  shipments: () => requestJson<{ total: number }>("/api/stockup/collaboration/shipments?status=shipped&mode=workbench-counts"),
  requests: () => requestJson<{ counts: { exceptions: number; pendingAcceptance: number } }>("/api/stockup/collaboration/requests?mode=workbench-counts"),
  afterSales: () => requestJson<{ summary: { pendingWarehouse: number } }>("/api/after-sales?mode=workbench-counts"),
};

export type SimulationPolicy={site:string;group:string;scenario:string;percent:number;limit:number;allow:string;exclude:string};
export type ShopSimulation={
 mode:"simulation";revision:number;canManage:boolean;paused:boolean;policy:SimulationPolicy;
 baseline:number;total:number;used:number;observed:number;blocked:number;pending:number;invalid:number;
 stops:{level:string;target:string;reason:string}[];
 rows:{id:string;title:string;key:string;storeId:string;site:string;group:string;scenario:string;last:number;count:number;version:string;bucket:number;reason:string;ready:boolean;eligible:boolean}[];
 runs:{ref:string;at:number;title?:string;failed?:boolean;rolled:boolean;before?:{store:string;node:string};after?:{key:string};version?:string}[];
 audit:{rev:number;at:number;actor:string;message:string}[];
};
export const shopSimulation=(command?:Record<string,unknown>,signal?:AbortSignal)=>requestJson<ShopSimulation>("/api/shop-simulation",command?{method:"POST",body:JSON.stringify(command),signal}:{signal});
