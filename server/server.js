import { contentDigest } from "./snapshot-version.js";
import { observeApi, monitorLoop } from "./api-latency.js";
import { sanitizeActionLogDetails } from "./action-events.js";
import { governance, permissionChanges } from "./permission-governance.js";
import { projectPermissions } from "./project-permissions.js";
import { roleVersions, versionInput, saveVersion } from "./role-versions.js";
import {previewRole, checkReviewedRole, inspectAccess} from "./access-review.js";
import { externalAccount, externalOrganizations } from "./external-organizations.js";
import { createDirectory } from "./jdy-directory.js";
import { organization } from "./organization.js";
import http from "node:http";
import { AsyncLocalStorage } from "node:async_hooks";
import { normalizeIpAddress } from "./client-ip.js";
import { Worker } from "node:worker_threads";
import { createReadStream, mkdirSync, readFileSync, existsSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { basename, extname, relative, resolve } from "node:path";
import { fetch as undiciFetch } from "undici";
import { createFeedbackHandler } from "./feedback.js";
import { readReleaseNotes } from "./release-notes.js";
import { createJdyData, deleteJdyData, fetchAllJdyAssets, fetchAllJdyOutsourcingOrders, fetchAllJdyProductionMaterials, fetchAllJdyProducts, fetchAllJdyQualifications, fetchAllJdyWarehouseInfo, fetchJdyDataList, fetchJdyOutsourcingOrdersByFactoryId, hasJdyCredentials, updateJdyData } from "./jiandaoyun-client.js";
import { buildProductPayload } from "./normalize-products.js";
import { withCatalogSkuDates } from "./catalog-sku-order.js";
import { createProductAttributeJobStore, createWmsProductAttributeSync } from "./wms-product-attribute-sync.js";
import { createWmsProductImages } from "./wms-product-images.js";
import { catalogMediaKey, catalogPrivateHeaders, createCatalogShareApi, createCatalogShareStore, createRequestThrottle, namedCookie, protectedCookie } from "./catalog-share.js";
import { readWarehouseProductAttributes, warehouseProductAttributeAccount, writeWarehouseProductAttributes } from "./wms-adapters.js";
import { buildQualificationPayload, projectQualificationSnapshot } from "./normalize-qualifications.js";
import { buildAssetPayload } from "./normalize-assets.js";
import { buildWarehouseInfoPayload } from "./normalize-warehouse-info.js";
import { attachProductionMaterialProgress, buildOutsourcingOrderPayload, redactOutsourcingSupplierMentions } from "./normalize-outsourcing-orders.js";
import { buildProductionMaterialProgress, emptyProductionMaterialPayload } from "./production-materials.js";
import {
  createSingleFlight,
  outsourcingCacheState,
} from "./outsourcing-cache-policy.js";
import { buildSupplierRedactionEntries } from "./supplier-privacy.js";
import { buildProductionTimelines } from "./production-timeline.js";
import { startSources } from "./jdy-store.js";
import { sampleCatalogRecords, sampleProductBaseRecords } from "./sample-data.js";
import { JIANYUN_FORMS } from "./field-mapping.js";
import { WAREHOUSE_CONNECTIONS, WMS_PROVIDERS } from "./warehouse-config.js";
import { canReview, createReviewStore, reviewTeam } from "./review-tasks.js";
import { attachReview, reviewPage, reviewIndex } from "./movement-review.js";
import { movementPage, movementExport } from "../shared/movement-page.js";
import { runMovementQuery, runComparisonQuery } from "./movement-query.js";
import { buildMovementDiagnostics, buildMovementPayload } from "./movement-analytics.js";
import { buildMovementSnapshotRows, movementSnapshotTotals } from "./movement-snapshot.js";
import { excludeMovementWarehouses, isExcludedWarehouseRecord, projectMovementPayload, resolveExcludedWarehouseIdentifiers, scopeMovementSources } from "./movement-access.js";
import { initMovementHistoryStore } from "./movement-history-db.js";
import { initInventoryLedgerStore } from "./inventory-ledger-db.js";
import { buildInventoryDailyLedger, inventoryMovementsFromDailyLedger } from "./inventory-daily-ledger.js";
import { buildMovementComparison, resolveMovementComparisonRanges } from "./movement-comparison.js";
import { addBusinessDays, dateKeyInTimezone as formatDateKeyInTimezone } from "./date-time.js";
import { configuredCorsOrigin, corsHeaders, createViewEncoder, encodeJsonResponseAsync } from "./http-response.js";
import { createMovementRiskCache } from "./movement-risk-cache.js";
import { createRequestTiming } from "./request-timing.js";
import { initLoginAuditStore } from "./login-audit-db.js";
import { openAccessAudit } from "./access-audit-store.js";
import { browserActivity, observeAccess, recordResponseMeta } from "./access-audit.js";
import { drainStores, storageStatus, storageUrl } from "./storage-projection.js";
import { flushAllPersistSchedulers, persistSchedulerStatus, setPersistBlockReporter } from "./sqljs-persist-scheduler.js";
import { buildStockupPayload } from "./stockup-center.js";
import { buildStockupWarningLinkMarkdown, buildWecomImageBody, summarizeStockupWarningDeliveries } from "./stockup-warning-report.js";
import { renderStockupWarningReport } from "./stockup-warning-renderer.js";
import { shouldRunStockupDailySchedule } from "./wecom-stockup-schedule.js";
import { canPreviewStockupShipmentWmsOrder } from "./stockup-v2-domain.js";
import { buildStockupWorkflowPayload, calculateShipmentCosts, cancelStockupExecution, completeProductCoding, createShipmentFee, createStockupDemand, createStockupExecution, createWorkflowShipment, loadStockupWorkflow, lockShipmentCostVersion, persistShipmentCostBatches, rollbackStockupExecutionLine, updateStockupExecutionLine, voidWorkflowShipment } from "./stockup-workflow.js";
import { cancelWarehouseStockupOrder, checkSeaPackingStockup, checkYunPackingStockup, createWarehouseProduct, createWarehouseStockupOrder, findWarehouseOutboundOrder, lookupSeaPackingStockupProgress, lookupYunPackingStockupProgress, mergeWarehouseDataIntoProducts, previewWarehouseStockupOrder, syncWarehouseConnection, syncWarehouseOrders, syncWarehouseOrdersRange, syncWarehouseStockupOrders, updateAndVerifyWarehouseOutboundOrder, updateWarehouseProductPurchasePrice, warehouseProductPriceSyncCapability, warehouseStockupCreateCapability } from "./wms-adapters.js";
import { createWmsProductPriceSyncService } from "./wms-product-price-sync.js";
import { createSkuCodingRegistry } from "./sku-coding-registry.js";
import { createSkuCodingService } from "./sku-coding-service.js";
import { normalizeWarehouseConnectionBindings, resolveWarehouseBinding, warehouseBindingChanged } from "./warehouse-binding.js";
import { createRuMonthly } from "./ru-warehouse-monthly.js";
import { publishOrderSnapshot } from "./order-snapshot-file.js";
import { allowedWarehouse, retiredId, selfIds, validateBusinessBinding, withoutWarehouseRows, businessJobs, scopeEvidence } from "./ru-warehouse-scope.js";
import { collectWarehouseInventorySync, mergeScopedInventorySync } from "./warehouse-inventory-sync.js";
import { addOpeningWarehouse, openingCaptureDate, openingSnapshotTimezone, resolveDailyOpening } from "./opening-inventory-snapshot.js";
import { exportMonthlyConsumption, monthlyConsumptionExportPart } from "./monthly-consumption-export.js";
import { buildMonthlyConsumption, mergeMonthlyCoverage, monthlyPeriod, readMonthlyReturnWindow, recordMonthlyReturns, returnOrderKey } from "./overseas-monthly-consumption.js";
import { buildWmsPushTask, buildWmsWarehouseOptions, normalizeWmsPushStore, publicWmsPushTasks, recoverInterruptedWmsPushes, upsertWmsPushTask } from "./wms-stockup-push.js";
import { authenticateLocalUser, createLocalUser, createSessionToken, jdyUserRecordData, jdyUserStatusData, normalizeRole, normalizeStoredUser, normalizeUiLocale, publicUser, userPermissionConfiguration, verifySessionToken } from "./user-auth.js";
import { hasPermission, isWithinDataScope, normalizeDataScopes, projectCatalogProduct, projectProductBase, sanitizePermissionUpdate } from "./access-control.js";
import { BUILTIN_ROLE_IDS, createUserRole, deleteUserRole, normalizeUserRoles, projectUserRoles, resolveUserRole, updateUserRole } from "./user-roles.js";
import { handleMcp, mcpResources } from "./agent-mcp.js";
import { createAgentIndexLayer } from "./agent-index.js";
import { AGENT_API_KEY_SCOPES, createAgentApiKeyStore, MAX_ACTIVE_KEYS_PER_USER, MCP_READ_SCOPE, WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE } from "./agent-api-keys.js";
import { createOpenCenterMcp, MCP_PATH } from "./open-center-mcp.js";
import { createStockupPackingDraftApi } from "./stockup-packing-drafts.js";
import { updatePackingWmsProgress } from "./stockup-packing-progress.js";
import { initMiaoshouAutomation } from "./miaoshou-automation.js";
import { directHttpsUrls, initMiaoshouListingService, localizeListingWarning, parseListingAiOutput, parseListingImagePlan, validateListingDraft } from "./miaoshou-listing.js";
import { initTongzhouCanvasAi, TongzhouCanvasApiError } from "./tongzhou-canvas-ai.js";
import { createMiaoshouCategoryService, normalizeAiPlatformAttributes, validateTikTokReadiness } from "./miaoshou-listing-platform.js";
import { createMiaoshouPerformanceSyncService } from "./miaoshou-performance-sync.js";
import { createMiaoshouOrderAliasMatcher } from "./miaoshou-order-alias.js";
import { createMiaoshouOrderAliasJobService } from "./miaoshou-order-alias-jobs.js";
import { createAfterSalesBot, loadAfterSalesConfig } from "./after-sales-openbot.js";
import { OpenBotError } from "./openbot-webhook.js";
import { createAfterSalesService } from "./after-sales.js";
import { actualOperationFee } from "./after-sales-operation-fee.js";
import { lookupAfterSalesWmsOrder } from "./after-sales-wms-lookup.js";
import { createWarehouseTicketService } from "./warehouse-tickets.js";
import { buildReviewCenterPayload, canAccessReviewCenter } from "./review-center.js";
import {
  normalizeWecomProjectTeams,
  normalizeWecomUserId,
  resolveNotificationRouteSnapshot,
  resolveProgressNotificationRoute,
  withWecomMentions,
} from "./wecom-project-routing.js";
import {
  afterSalesWarehouseOptions,
  buildAfterSalesActivatedMarkdown,
  buildAfterSalesCreatedMarkdown,
  buildAfterSalesProgressMarkdown,
  buildAfterSalesReminderMarkdown,
  buildWarehouseTicketCreatedMarkdown,
  buildWarehouseTicketProgressMarkdown,
  buildWarehouseTicketReminderMarkdown,
  notificationRobotIds,
} from "./after-sales-notifications.js";
import {
  buildStockupRequestProgressMarkdown,
  buildStockupRequestSubmittedMarkdown,
  normalizeStockupProgressNodes,
  resolveStockupSceneDelivery,
} from "./stockup-notifications.js";
import { initPerformanceAnalyticsStore } from "./performance-analytics-db.js";
import { buildPerformanceAnalyticsPayload, normalizePackagingFeeRules, normalizedCountryKey } from "./performance-analytics.js";
import { createPerformanceAnalyticsQueryService } from "./performance-query-service.js";
import { miaoshouBusinessDate, normalizeMiaoshouRevenueBasis, MIAOSHOU_REVENUE_BASES } from "./miaoshou-performance.js";
import { formatDailyRow, buildShopDailyReport, normalizeShopFeeRule, parseShopDailyImport, prepareShopDailyMetrics, validateShopFeeRule, METRIC_FIELDS as SHOP_DAILY_METRIC_FIELDS } from "./shop-daily-report.js";
import { buildShopDailyCoverage, dateTime as shopDailyDateTime, selectShopDailyRecollect } from "./shop-daily-coverage.js";
import { createReviewStore as createTikTokReviewStore, prepareReview, reportShopAccess, serveReviews, validDate as validTikTokDate } from "./tiktok-link-reviews.js";
import { currentTikTok,joinTikTok,readTrialLines } from "./tiktok-daily-join.js";
import { sendTikTokReviewPage } from "./tiktok-review-page.js";
import { verifyTikTokOrders, validateTikTokUpload } from "./tiktok-order-proof.js";
import { loadShopeeBindings } from "./shopee-bindings.js";
import { createTikTokRouting } from "./tiktok-routing.js";
import { createCollectorHandover } from "./collector-handover.js";
import { createWalletStore, walletPermissions, walletPlan, walletRequest, validateSample } from "./shopee-wallet.js";
import { createShopLinks, matchesUploadScope } from "./shop-links.js";
import { shopInbox } from "./shop-inbox.js";
import { createShopSafety } from "./shop-safety.js";
import { createShopObserver } from "./shop-observation.js";
import { repairPlan } from "./shop-repair.js";
import { createShopGovernance } from "./shop-governance.js";
import { createShopRegistry } from "./shop-identity.js";
import { initShopDailyReportStore } from "./shop-daily-report-db.js";
import { projectShopDailyRow, projectShopDailyTikTok, projectShopReviewOrder, shopDailyPermissions } from "./shop-daily-access.js";
import { createShopDailyIngestIdempotency } from "./shop-daily-ingest-idempotency.js";
import { createCollectorCenter } from "./collector-center.js";
import { createCollectorDiagnostics } from "./collector-diagnostics.js";
import { createCollectorQuality, addDays as qualityAddDays } from "./collector-quality.js";
import { COVERAGE_DAYS, coverageIndex, createCoverageReader, productGaps, productHints } from "./collector-coverage.js";
import { createMiaoshouRuleSchedule } from "./miaoshou-rule-schedule.js";
import { createMiaoshouReviewSync } from "./miaoshou-review-sync.js";
import { createCollectorReleases } from "./collector-releases.js";
import { createAnalyticsSummaryStore, SUMMARY_GROUPS } from "./analytics-summary-store.js";
import { createExchangeRateSyncService } from "./exchange-rate-sync.js";
import { createDongdaMonitor, applyDongda } from "./dongda-monitor.js";
import { openDongdaChecks } from "./wms-adapters.js";
import { buildCenter, changeCenter, ownerAt, recordTransfers } from "./shop-management.js";
import { applyShopDirectoryProfile, buildShopDirectory, normalizeShopDirectorySettings, normalizeShopUrl, resolveShopScope, summarizeShopOrders, hasPartnerShopLimit, shopDirectoryKey } from "./shop-directory.js";
import { changeUserShopAccess, describeUserShopAccess } from "./user-shop-access.js";
import { containsQuestionMarkEncodingDamage, decodeShopDirectoryCsv, parseShopDirectoryCsv } from "./shop-directory-file.js";
import { buildDashboardMarketSnapshot, buildWarehouseDataState, summarizeDataHealth, createDashboardRollup, compactDashboard } from "./dashboard-summary.js";
import { replaceWarehouseOrderRows, selectWarehouseOrderSnapshot } from "./order-cache-policy.js";
import { recoverInterruptedOrderSyncJobs, scopeOrderSyncJob } from "./order-sync-job-state.js";
import { withTransientRetry } from "./transient-retry.js";
import { planRussianOrders, reviewProgress, retryRussianOrderRead } from "./ru-order-window.js";
import { createSyncScheduler } from "./sync-scheduler.js";
import { automaticPlatformReturnDateRange, listWarehouseReturns, normalizeReturnIdentifier, queryWarehouseReturns, WarehouseReturnQueryError } from "./warehouse-return-query.js";
import { buildOverseasInventoryReconciliation, resolveOverseasReconciliationRanges, summarizeReturnSource } from "./overseas-inventory-reconciliation.js";
import { extendMonthlyWarehouseReport, monthlyWarehouseEvidence } from "./monthly-warehouse-close.js";
import { applyAnnualWarehouseReview, useReviewedOutbound } from "./annual-warehouse-review.js";
import { buildOutboundOrderReconciliation } from "./outbound-order-reconciliation.js";
import { buildActiveInventoryWarehouseOptions, buildStockupCapital, buildInventoryValuePayload, createInventoryValuationResolver, latestSnapshotsByPeriod, normalizeInventoryValueEffectiveDate } from "./inventory-value.js";
import { buildMonthlyValuation, firstValuationMonth, initMonthlyValuationStore, shiftValuationMonth, valuationMonthBoundary } from "./monthly-inventory-value.js";
import { createMonthlyValuationReport, exportMonthlyValuation } from "./monthly-inventory-value-report.js";
import { createSlowMovingRiskApi } from "./slow-moving-risk-api.js";
import { createWarehouseRentStore } from "./warehouse-rent-store.js";
import { createWarehouseRentSync } from "./warehouse-rent-sync.js";
import { selectSeaThreeWarehouseIds } from "./order-analysis.js";
import { createOzonIntegrationService } from "./ozon-integration.js";
import { initOzonIntegrationStore } from "./ozon-integration-db.js";
import { openQualityStore, QualityError } from "./ozon-quality-store.js";
import { qualityService } from "./ozon-quality.js";
import { qualityPermit } from "./ozon-quality-permit.js";
import { initStockupCollaborationStore } from "./stockup-collaboration-db.js";
import { createStockupCollaborationService } from "./stockup-collaboration-service.js";
import { createStockupCollaborationApi } from "./stockup-collaboration-api.js";
import { createStockupDispatchDocumentService } from "./stockup-dispatch-documents.js";
import { createContainerLoadingService } from "./container-loading-service.js";
import { createContainerLoadingApi } from "./container-loading-api.js";
import { initDomesticInventoryStore } from "./domestic-inventory-db.js";
import { createDomesticInventoryService } from "./domestic-inventory-service.js";
import { createDomesticInventoryApi, domesticInventoryContextForAuth, domesticInventoryProductOptions } from "./domestic-inventory-api.js";
import { createJiandaoyunDomesticInventoryApi } from "./jiandaoyun-domestic-inventory-api.js";
import { createJiandaoyunDomesticInventoryOutboundApi } from "./jiandaoyun-domestic-inventory-outbound-api.js";
import { initBusinessChainStore } from "./business-chain-db.js";
import { createBusinessChainSyncService } from "./business-chain-sync.js";
import { createBusinessChainService } from "./business-chain-service.js";
import { createBusinessChainApi } from "./business-chain-api.js";
import { createProductLaunchService } from "./product-launch.js";
import { createProductLaunchApi } from "./product-launch-api.js";
import { BUSINESS_CHAIN_SYNC_INTERVAL_MS } from "./business-chain-config.js";
import { initCollaborationBridgeStore } from "./collaboration-bridge-db.js";
import { createCollaborationBridge } from "./collaboration-bridge.js";
import { createCollaborationBridgeApi } from "./collaboration-bridge-api.js";
import { createMobileAdminApi } from "./mobile-admin-api.js";
import { createMobileAdminBusinessProviders } from "./mobile-admin-business.js";
import { createSystemMaintenanceGate } from "./system-maintenance-gate.js";
import { createSystemBackupService } from "./system-backup-service.js";
import { initHermesIntegrationStore } from "./hermes-integration-db.js";
import { createHermesClient } from "./hermes-client.js";
import { createHermesToolGateway } from "./hermes-tool-gateway.js";
import { createHermesApi, normalizeHermesApprovalTimeoutMs, normalizeHermesRunTimeoutMs } from "./hermes-api.js";
import { createHermesModelGateway } from "./hermes-model-gateway.js";
import { createHermesPartnerDraftApi } from "./hermes-partner-draft-api.js";
import { createHermesPartnerConfigApi } from "./hermes-partner-config-api.js";
import { createAgentExceptionPatrol } from "./agent-exception-patrol.js";
import { isInternalApiPath, isInternalApiSourceAllowed, parseInternalApiAllowedCidrs } from "./internal-network.js";
import { loadEnvFile } from "./env-file.js";

if (!globalThis.fetch) {
  globalThis.fetch = undiciFetch;
}

loadEnvFile();

const port = Number(process.env.API_PORT || 8787);
const backgroundJobsEnabled = process.env.BACKGROUND_JOBS_ENABLED !== "false";
const cacheDir = resolve(process.env.CACHE_DIR || resolve(process.cwd(), ".cache"));
const shopeeBindings = loadShopeeBindings(cacheDir);
const warehouseRentStore = createWarehouseRentStore(resolve(cacheDir, "warehouse-rent"));
const warehouseRentSyncIds = new Set(String(process.env.WMS_RENT_SYNC_WAREHOUSE_IDS || "").split(",").map((id) => id.trim()).filter(Boolean));
const warehouseRentCodes = new Map(String(process.env.WMS_RENT_WAREHOUSE_CODES || "").split(",")
  .map((binding) => binding.split("=").map((part) => part.trim()))
  .filter(([id, code, extra]) => id && /^[A-Za-z0-9_-]+$/.test(code || "") && extra === undefined));
const reviewStore = createReviewStore(resolve(cacheDir, "movement-review"));
const reviewProof = new WeakMap();
function currentReviewTeam(req, auth, payload, writing = false) {
  const current = getAuth(req);
  const accessChanged = movementAccessKey(current) !== movementAccessKey(auth);
  if (!canReview(current.user) || current.user.id !== auth.user.id || accessChanged ||
      (writing && (payload.riskSnapshot?.cached || reviewProof.get(payload) !== derivedResponseKey("movement-review", current)))) {
    throw Object.assign(new Error("数据或权限已变化，请刷新清单。"), { statusCode: 409 });
  }
  return reviewTeam(current.user, current.role === "admin" ? cachedUsers.users.map(publicAccessUser) : []);
}

const distDir = resolve(process.cwd(), "dist");

const warehouseCachePath = resolve(cacheDir, "warehouse-sync.json");
const inventorySnapshotCachePath = resolve(cacheDir, "inventory-snapshots.json");
const legacyOpeningCachePath = resolve(cacheDir, "legacy-opening-snapshots.json");
const monthlyWarehouseEvidencePath = resolve(cacheDir, "monthly-warehouse-evidence.json");
const annualWarehouseReviewPath = resolve(cacheDir, "annual-warehouse-review.json");
const movementHistoryCachePath = resolve(cacheDir, "movement-history.json");
const movementHistoryDbPath = resolve(process.env.MOVEMENT_HISTORY_DB_PATH || resolve(cacheDir, "movement-history.sqlite"));
const inventoryLedgerDbPath = resolve(process.env.INVENTORY_LEDGER_DB_PATH || resolve(cacheDir, "inventory-ledger.sqlite"));
const performanceAnalyticsDbPath = resolve(process.env.PERFORMANCE_ANALYTICS_DB_PATH || resolve(cacheDir, "performance-analytics.sqlite"));
const shopDailyReportDbPath = resolve(process.env.SHOP_DAILY_REPORT_DB_PATH || resolve(cacheDir, "shop-daily-report.sqlite"));
const shopDailyIngestIdempotencyPath = resolve(cacheDir, "shop-daily-ingest-idempotency.json");
const shopMetricsIngestTokenPath = resolve(cacheDir, "shop-metrics-ingest-token.json");
// 采集令牌：优先用环境变量；没有配置时自动生成并保存在 .cache 里，
// 桌面采集端（同舟智数）用中台账号登录后通过 /ingest/pair 领取，不需要手工配置服务器。
function resolveShopMetricsIngestToken() {
  const fromEnv = String(process.env.SHOP_METRICS_INGEST_TOKEN || "").trim();
  if (fromEnv.length >= 24) return fromEnv;
  try {
    const saved = JSON.parse(readFileSync(shopMetricsIngestTokenPath, "utf8"));
    if (String(saved?.token || "").length >= 24) return String(saved.token);
  } catch {
    // 尚未生成
  }
  const token = `tzzs_${randomBytes(24).toString("hex")}`;
  try {
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(shopMetricsIngestTokenPath, JSON.stringify({ token, createdAt: new Date().toISOString() }), { mode: 0o600 });
  } catch (error) {
    console.error("[shop-daily] failed to persist ingest token", error);
  }
  return token;
}
const shopMetricsIngestToken = resolveShopMetricsIngestToken();
// 采集中心：同舟智数采集节点的配对、心跳、计划、命令、运行记录与日志。
const collectorCenter = createCollectorCenter({ filePath: resolve(cacheDir, "collector-center.json") });
const shopDailyIngestIdempotency = createShopDailyIngestIdempotency({ filePath: shopDailyIngestIdempotencyPath });
const collectorWatch = loadJsonCache(resolve(cacheDir, "collector-watch.json")) || {};
const collectorHandover = createCollectorHandover({
  center: collectorCenter, bindings: shopeeBindings, primaryNodeId: collectorWatch.primaryNodeId,
  master: () => miaoshouAutomation.shopDirectoryContext().shops || [],
});
const collectorQuality = createCollectorQuality({ dir: resolve(cacheDir, "collector-quality"), primaryNodeId: collectorWatch.primaryNodeId });
const miaoshouRuleSchedule = createMiaoshouRuleSchedule({ filePath: resolve(cacheDir, "miaoshou-rule-schedule.json") });

// 同舟智数自动更新：更新包由发版脚本签名后上传（COLLECTOR_RELEASE_TOKEN），服务器只保存和分发。
const collectorReleases = createCollectorReleases({
  dir: resolve(cacheDir, "collector-releases"),
  publicKeyFile: resolve(process.env.COLLECTOR_UPDATE_PUBLIC_KEY_FILE || resolve(process.cwd(), "desktop", "tongzhou-zhishu", "core", "update-key.json")),
  releaseToken: process.env.COLLECTOR_RELEASE_TOKEN || "",
});

/** 自动更新的人工待办（更新失败已回退、需要手动安装、长时间没更新）。 */
function collectorReleaseIssues() {
  return collectorReleases.issues(collectorCenter.listNodes()).map((issue) => ({ ...issue, storeKey: `collector-update-${issue.nodeId}`, shopName: issue.nodeName || "同舟智数", dates: [] }));
}

/** 妙手排单定时的人工待办（节点离线、妙手掉登录、规则状态长时间不一致）。 */
function miaoshouRuleIssues() {
  const view = miaoshouRuleSchedule.view({ nodes: collectorCenter.listNodes() });
  return view.issues.map((issue) => ({ ...issue, shopKey: `miaoshou-rule-${issue.ruleId || issue.code}`, shopName: "妙手排单", dates: [] }));
}
const performanceFxAutoSyncEnabled = process.env.PERFORMANCE_FX_AUTO_SYNC !== "false";
const performanceFxSyncIntervalMs = Math.max(60 * 60 * 1000, Number(process.env.PERFORMANCE_FX_SYNC_INTERVAL_MS || 24 * 60 * 60 * 1000));
const performanceFxBackfillDays = Math.max(7, Number(process.env.PERFORMANCE_FX_BACKFILL_DAYS || 120));
const performanceFxEndpoint = String(process.env.PERFORMANCE_FX_ENDPOINT || "").trim() || undefined;
const performanceFxConfiguredCurrencies = String(process.env.PERFORMANCE_FX_CURRENCIES || "").split(",").map((value) => value.trim()).filter(Boolean);
const performanceMiaoshouAutoSyncEnabled = process.env.MIAOSHOU_PERFORMANCE_AUTO_SYNC !== "false";
const performanceMiaoshouSyncIntervalMs = Math.max(5 * 60 * 1000, Number(process.env.MIAOSHOU_PERFORMANCE_SYNC_INTERVAL_MS || 5 * 60 * 1000));
// 售后接口按创建时间查询，成本较高，默认 30 分钟一次；订单走 5 分钟游标增量快车道。
const performanceMiaoshouAfterSalesIntervalMs = Math.max(10 * 60 * 1000, Number(process.env.MIAOSHOU_AFTER_SALES_SYNC_INTERVAL_MS || 30 * 60 * 1000));
const performanceMiaoshouBackfillDays = Math.max(7, Math.min(365, Number(process.env.MIAOSHOU_PERFORMANCE_BACKFILL_DAYS || 90)));
const performanceMiaoshouLookbackDays = Math.max(1, Math.min(14, Number(process.env.MIAOSHOU_PERFORMANCE_LOOKBACK_DAYS || 3)));
const performanceMiaoshouTimezone = String(process.env.MIAOSHOU_PERFORMANCE_TIMEZONE || "Asia/Shanghai").trim() || "Asia/Shanghai";
const orderCachePath = resolve(cacheDir, "orders-sync.json");
const orderSyncJobsCachePath = resolve(cacheDir, "order-sync-jobs.json");
const orderAnalysisSettingsPath = resolve(cacheDir, "order-analysis-settings.json");
const warehouseConnectionsPath = resolve(cacheDir, "warehouse-connections.json");
const wmsProductPriceSyncPath = resolve(cacheDir, "wms-product-price-sync.json");



const quickNavCachePath = resolve(cacheDir, "quick-nav.json");
const aiConfigCachePath = resolve(cacheDir, "ai-config.json");
const wecomNotificationCachePath = resolve(cacheDir, "wecom-notifications.json");
const actionLogCachePath = resolve(cacheDir, "action-log.json");
const distributorApplicationsPath = resolve(cacheDir, "distributor-applications.json");
const aiUploadDir = resolve(cacheDir, "ai-uploads");
const afterSalesCachePath = resolve(cacheDir, "after-sales.json");
const afterSalesUploadDir = resolve(cacheDir, "after-sales-uploads");
const warehouseTicketCachePath = resolve(cacheDir, "warehouse-tickets.json");
const warehouseTicketUploadDir = resolve(cacheDir, "warehouse-ticket-uploads");
const productLaunchCachePath = resolve(cacheDir, "product-launch-requests.json");
const overseasInventoryReconciliationCachePath = resolve(cacheDir, "overseas-inventory-reconciliation.json");
const ozonIntegrationCachePath = resolve(cacheDir, "ozon-integration.json");
const ozonIntegrationDbPath = resolve(process.env.OZON_INTEGRATION_DB_PATH || resolve(cacheDir, "ozon-integration.sqlite"));
const aiVideoPublicDir = resolve(process.cwd(), "public", "ai-videos");
const stockupCachePath = resolve(cacheDir, "stockup-sync.json");
const stockupDecisionCachePath = resolve(cacheDir, "stockup-decisions.json");
const stockupPlanCachePath = resolve(cacheDir, "stockup-plans.json");

const skuCodingRegistryPath = resolve(cacheDir, "sku-coding.json");
const stockupCollaborationDbPath = resolve(process.env.STOCKUP_COLLABORATION_DB_PATH || resolve(cacheDir, "stockup-collaboration.sqlite"));
const hermesIntegrationDbPath = resolve(process.env.HERMES_INTEGRATION_DB_PATH || resolve(cacheDir, "hermes-integration.sqlite"));
const hermesAgentEnabled = process.env.HERMES_AGENT_ENABLED === "true";
const hermesPatrolEnabled = process.env.HERMES_PATROL_ENABLED === "true";
const hermesBaseUrl = String(process.env.HERMES_BASE_URL || "http://hermes:8642").trim();
const hermesApiKey = String(process.env.HERMES_API_KEY || "").trim();
const hermesPartnerBaseUrl = String(process.env.HERMES_PARTNER_BASE_URL || `${hermesBaseUrl.replace(/\/+$/, "")}/p/tongzhou-partner-progress`).trim();
const hermesPartnerApiKey = String(process.env.HERMES_PARTNER_API_KEY || "").trim();
const hermesBridgeSecret = String(process.env.HERMES_BRIDGE_SECRET || "").trim();
const hermesPartnerBridgeSecret = String(process.env.HERMES_PARTNER_BRIDGE_SECRET || hermesBridgeSecret).trim();
const hermesModelProxyKey = String(process.env.HERMES_MODEL_PROXY_KEY || "").trim();
const hermesPartnerModelProxyKey = String(process.env.HERMES_PARTNER_MODEL_PROXY_KEY || "").trim();
const hermesModelProvider = String(process.env.HERMES_MODEL_PROVIDER || "custom:tongzhou").trim();
const hermesModel = String(process.env.HERMES_MODEL || "deepseek-v4-pro").trim();
const hermesPartnerModel = String(process.env.HERMES_PARTNER_MODEL || "deepseek-v4-flash").trim();
const hermesMaxToolCalls = process.env.HERMES_MAX_TOOL_CALLS || 32;
const hermesRunTimeoutMs = normalizeHermesRunTimeoutMs(process.env.HERMES_RUN_TIMEOUT_MS);
const hermesApprovalTimeoutMs = normalizeHermesApprovalTimeoutMs(process.env.HERMES_APPROVAL_TIMEOUT_MS);
const hermesDigestTeamId = String(process.env.HERMES_DIGEST_TEAM_ID || "").trim().toLowerCase();
const domesticInventoryDbPath = resolve(process.env.DOMESTIC_INVENTORY_DB_PATH || resolve(cacheDir, "domestic-inventory.sqlite"));
const businessChainDbPath = resolve(process.env.BUSINESS_CHAIN_DB_PATH || resolve(cacheDir, "business-chain.sqlite"));
const collaborationBridgeDbPath = resolve(process.env.COLLABORATION_BRIDGE_DB_PATH || resolve(cacheDir, "collaboration-bridge.sqlite"));
const wmsStockupPushCachePath = resolve(cacheDir, "wms-stockup-pushes.json");


const usersCachePath = resolve(cacheDir, "users.json");
const miaoshouTaskDbPath = resolve(process.env.MIAOSHOU_TASK_DB_PATH || resolve(cacheDir, "miaoshou-tasks.sqlite"));
const performanceMaterializationCachePath = resolve(cacheDir, "performance-analytics-materialized.json.gz");
const performancePartitionDir = resolve(process.env.PERFORMANCE_PARTITION_DIR || resolve(cacheDir, "performance-partitions"));
// 配置 ANALYTICS_DATABASE_URL 后，经营日汇总写入 PostgreSQL；未配置时保存在内存。
const analyticsSummaryStore = createAnalyticsSummaryStore({
  databaseUrl: String(process.env.ANALYTICS_DATABASE_URL || "").trim(),
  partitionDir: performancePartitionDir,
});
const performanceMaterializationMetadataPath = resolve(cacheDir, "performance-analytics-materialized.meta.json");
const syncSchedulerCachePath = resolve(cacheDir, "sync-scheduler.json");
const syncSchedulerHeartbeatMs = Math.max(5_000, Number(process.env.SYNC_SCHEDULER_HEARTBEAT_MS || 15_000));
const warehouseReturnQueryTimeoutMs = Math.max(10_000, Number(process.env.WAREHOUSE_RETURN_QUERY_TIMEOUT_MS || 45_000));
const warehouseReturnQueryMaxPages = Math.max(1, Math.min(30, Number(process.env.WAREHOUSE_RETURN_QUERY_MAX_PAGES || 15)));
const warehouseReturnFactSyncIntervalMs = Math.max(30 * 60_000, Number(process.env.WAREHOUSE_RETURN_FACT_SYNC_INTERVAL_MS || 6 * 60 * 60 * 1000));
const warehouseReturnFactStaleAfterMs = Math.max(60 * 60_000, Number(process.env.WAREHOUSE_RETURN_FACT_STALE_AFTER_MS || 26 * 60 * 60 * 1000));
const productionSyncIntervalMs = Math.max(60_000, Number(process.env.PRODUCTION_SYNC_INTERVAL_MS || 5 * 60 * 1000));
const warehouseInventorySyncIntervalMs = Math.max(5 * 60_000, Number(process.env.WAREHOUSE_INVENTORY_SYNC_INTERVAL_MS || 15 * 60 * 1000));
const warehouseOrderSyncIntervalMs = Math.max(5 * 60_000, Number(process.env.WAREHOUSE_ORDER_SYNC_INTERVAL_MS || 15 * 60 * 1000));
const warehouseOrderIncrementalDays = Math.max(1, Math.min(30, Number(process.env.WAREHOUSE_ORDER_INCREMENTAL_DAYS || 7)));
const warehouseStockupSyncIntervalMs = Math.max(5 * 60_000, Number(process.env.WAREHOUSE_STOCKUP_SYNC_INTERVAL_MS || 15 * 60 * 1000));
const ozonOrderSyncIntervalMs = Math.max(60_000, Number(process.env.OZON_ORDER_SYNC_INTERVAL_MS || 3 * 60 * 1000));
const productSyncIntervalMs = Math.max(15 * 60_000, Number(process.env.PRODUCT_SYNC_INTERVAL_MS || 60 * 60 * 1000));
const assetSyncIntervalMs = Math.max(15 * 60_000, Number(process.env.ASSET_SYNC_INTERVAL_MS || 60 * 60 * 1000));
const warehouseInfoSyncIntervalMs = Math.max(30 * 60_000, Number(process.env.WAREHOUSE_INFO_SYNC_INTERVAL_MS || 2 * 60 * 60 * 1000));
const qualificationSyncIntervalMs = Math.max(60 * 60_000, Number(process.env.QUALIFICATION_SYNC_INTERVAL_MS || 24 * 60 * 60 * 1000));
const performanceMaterializationIntervalMs = Math.max(15 * 60_000, Number(process.env.PERFORMANCE_MATERIALIZATION_INTERVAL_MS || 30 * 60 * 1000));
const autoSyncIntervalMs = warehouseOrderSyncIntervalMs;
const outsourcingCacheTtlMs = Math.max(30_000, Number(process.env.OUTSOURCING_CACHE_TTL_MS || 5 * 60 * 1000));
const orderSyncTimeoutMs = Number(process.env.ORDER_SYNC_TIMEOUT_MS || 45 * 1000);
const orderSyncChunkDays = Math.max(1, Math.min(30, Number(process.env.ORDER_SYNC_CHUNK_DAYS || 7)));
const inventorySnapshotTimezone = process.env.INVENTORY_SNAPSHOT_TIMEZONE || "Asia/Shanghai";
const movementHistoryTimezone = process.env.MOVEMENT_HISTORY_TIMEZONE || inventorySnapshotTimezone;
const corsAllowedOrigin = configuredCorsOrigin();
const jdy = await startSources(cacheDir);
let cachedProducts = jdy.get("products") || buildProductPayload(sampleProductBaseRecords, sampleCatalogRecords, "sample");
let cachedWarehouseSync = loadJsonCache(warehouseCachePath) || { syncedAt: "", products: [], inventory: [], results: [] };
let cachedInventorySnapshots = loadJsonCache(inventorySnapshotCachePath) || { updatedAt: "", lastSnapshotAt: "", snapshots: [] };
const legacyOpeningByDate = loadJsonCache(legacyOpeningCachePath)?.byDate || {};
const warehouseEvidenceStore = loadJsonCache(monthlyWarehouseEvidencePath);
const annualWarehouseReview = loadJsonCache(annualWarehouseReviewPath);
let cachedMovementHistory = loadJsonCache(movementHistoryCachePath) || { updatedAt: "", lastSnapshotAt: "", snapshots: [] };
const inventorySnapshotCapturesInFlight = new Set();
const movementSnapshotCapturesInFlight = new Set();
let movementOrderFileRevision = 0;
let cachedOrdersSync = loadJsonCache(orderCachePath) || { syncedAt: "", orders: [], results: [] };
const arrayContentVersionCache = new WeakMap();
let lastSavedOrderContentVersion = "";
let cachedOrderSyncJobs = loadJsonCache(orderSyncJobsCachePath) || { updatedAt: "", jobs: [] };
let shopSettingsSnapshot = loadJsonCache(orderAnalysisSettingsPath);
let shopRepairs = shopSettingsSnapshot?.shopRepairs || {};
let cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(shopSettingsSnapshot);
const shopRegister = loadJsonCache(resolve(cacheDir,"shop-register.json"));
let committedShopSettings = cachedOrderAnalysisSettings;
let cachedOverseasInventoryReconciliation = loadJsonCache(overseasInventoryReconciliationCachePath) || { updatedAt: "", orders: [], warehouseStates: {}, claims: {} };
let cachedStockupSync = loadJsonCache(stockupCachePath) || { syncedAt: "", orders: [], results: [] };
let cachedStockupDecisions = loadJsonCache(stockupDecisionCachePath) || { updatedAt: "", decisions: {} };
let cachedStockupPlans = normalizeStockupPlans(loadJsonCache(stockupPlanCachePath));
let cachedStockupWorkflow = jdy.get("stockup-workflow") || {
  ...buildStockupWorkflowPayload({}, "warming"),
  syncedAt: "",
  warnings: ["后台正在准备备货执行数据，稍后会自动显示。"],
};
let stockupWorkflowRefreshError = "";
let cachedWmsStockupPushes = recoverInterruptedWmsPushes(loadJsonCache(wmsStockupPushCachePath));
const savedConnections = loadJsonCache(warehouseConnectionsPath) || WAREHOUSE_CONNECTIONS;
const scopedRussianWarehouses = savedConnections.some(w => selfIds.includes(w.id) || w.id === retiredId) || Boolean(process.env.SUPPLY_STORAGE_CONFIG);
const outsideBusiness = w => w.id===retiredId || w.businessScope==="customer" || (scopedRussianWarehouses && !allowedWarehouse({...w,status:""}));
const excludedConnections = savedConnections.filter(outsideBusiness);
const excludedWarehouses = new Set([retiredId,...excludedConnections.map(w=>w.id)]);
const warehouseConnectionBindingMigration = normalizeWarehouseConnectionBindings(savedConnections.filter(w=>!outsideBusiness(w)));
let warehouseConnections = warehouseConnectionBindingMigration.connections;
const dongdaMonitor=createDongdaMonitor({cacheDir,connect:()=>openDongdaChecks(warehouseConnections.find(w=>w.id===selfIds[1]))});
function pollDongda(manual=false) {
  if(!warehouseConnections.some(w=>w.id===selfIds[1]&&w.status!=="disabled"&&hasWarehouseCredentials(w)))return false;
  void Promise.resolve(manual?dongdaMonitor.start():dongdaMonitor.tick()).catch(()=>console.warn("[shop-center] 东达检测快照写入异常"));
  return true;
}
cachedWarehouseSync = withoutWarehouseRows(cachedWarehouseSync, excludedWarehouses, ["inventory","products","results"]);
cachedOrdersSync = withoutWarehouseRows(cachedOrdersSync, excludedWarehouses, ["orders","results"]);
cachedStockupSync = withoutWarehouseRows(cachedStockupSync, excludedWarehouses, ["orders","results","monthlyReceipts"]);
cachedOrderSyncJobs = businessJobs(cachedOrderSyncJobs, excludedWarehouses);
scopeEvidence(warehouseEvidenceStore, excludedWarehouses);
scopeEvidence(annualWarehouseReview, excludedWarehouses);
const skuCodingRegistry = createSkuCodingRegistry({ filePath: skuCodingRegistryPath });
const skuCodingService = createSkuCodingService({
  registry: skuCodingRegistry,
  completeProductCodingFn: completeProductCoding,
  createWarehouseProductFn: createWarehouseProduct,
  resolveConnection: (connectionId) => {
    const connection = warehouseConnections.find((item) => String(item.id) === String(connectionId));
    return connection ? effectiveWarehouseCreateConnection(connection) : null;
  },
});
const wmsProductPriceSyncService = createWmsProductPriceSyncService({
  cachePath: wmsProductPriceSyncPath,
  loadJsonCache,
  saveJsonCache,
  listConnections: () => warehouseConnections,
  listProducts: () => cachedProducts.catalog || [],
  capabilityFor: (connection) => warehouseProductPriceSyncCapability(effectiveWarehousePriceConnection(connection)),
  fetchWarehouseCatalog: (connection) => syncWarehouseConnection(effectiveWarehousePriceConnection(connection)),
  updatePurchasePrice: (connection, input) => updateWarehouseProductPurchasePrice(effectiveWarehousePriceConnection(connection), input),
});
let cachedQualifications = projectQualificationSnapshot(jdy.get("qualifications") || buildQualificationPayload([], "empty"));
let cachedAssets = jdy.get("assets") || buildAssetPayload([], "empty");
let cachedWarehouseInfo = jdy.get("warehouse-info") || buildWarehouseInfoPayload([], "empty");
let cachedQuickNav = loadJsonCache(quickNavCachePath) || buildQuickNavPayload([]);
let cachedAiConfig = loadJsonCache(aiConfigCachePath) || buildAiConfig({});
let cachedWecomNotifications = loadJsonCache(wecomNotificationCachePath) || buildWecomNotificationPayload({});
let cachedActionLog = normalizeActionLog(storageUrl("audit", resolve(cacheDir, "audit.sqlite")) ? {} : loadJsonCache(actionLogCachePath));
let cachedDistributorApplications = normalizeDistributorApplications(loadJsonCache(distributorApplicationsPath));
let cachedProductionMaterials = jdy.get("production-materials") || emptyProductionMaterialPayload("empty");
let cachedOutsourcingOrders = attachProductionMaterialProgress(
  jdy.get("outsourcing-orders") || buildOutsourcingOrderPayload([], "empty"),
  cachedProductionMaterials,
);
const movementHistoryStore = await initMovementHistoryStore(movementHistoryDbPath, cachedMovementHistory);
const inventoryLedgerStore = await initInventoryLedgerStore(inventoryLedgerDbPath, cachedOrdersSync);
const monthlyValuationStore = await initMonthlyValuationStore(resolve(cacheDir, "monthly-inventory-value.sqlite"));
const monthlyValuationReport = createMonthlyValuationReport(monthlyValuationStore);
const performanceAnalyticsStore = await initPerformanceAnalyticsStore(performanceAnalyticsDbPath);
const shopLinks = createShopLinks(resolve(cacheDir, "shop-collector-links.json"));
const shopGovernance = createShopGovernance(resolve(cacheDir, "shop-governance.json"));
const shopSafety = createShopSafety(resolve(cacheDir, "shop-simulation.sqlite"));
const shopObserver = createShopObserver(resolve(cacheDir, "shop-observation.json"));
const shopRegistry = createShopRegistry(resolve(cacheDir, "shop-identities.json"));
const shopDailyReportStore = await initShopDailyReportStore(shopDailyReportDbPath);
const tikTokReviews = createTikTokReviewStore(storageUrl("daily", shopDailyReportDbPath));
const tikTokRouting = createTikTokRouting({
  center:collectorCenter, daily:shopDailyReportStore, reviews:tikTokReviews,
  policy:loadJsonCache(resolve(cacheDir,"tiktok-collector-policy.json")),
  master:()=>miaoshouAutomation.shopDirectoryContext().shops || [],
});
const shopWallets = createWalletStore(storageUrl("daily", shopDailyReportDbPath));
const miaoshouReviewSync = createMiaoshouReviewSync({
  env: process.env,
  getShops: () => buildShopDirectory({
    orders: cachedOrdersSync.orders || [],
    miaoshouShops: miaoshouAutomation.performanceContext().shops,
    settings: cachedOrderAnalysisSettings,
  }).shops,
  getWarehouseOrders: () => cachedOrdersSync.orders || [],
  performanceStore: performanceAnalyticsStore,
  reviewStore: shopDailyReportStore,
});
const stockupCollaborationStore = await initStockupCollaborationStore(stockupCollaborationDbPath);
const hermesIntegrationStore = await initHermesIntegrationStore(hermesIntegrationDbPath);
const hermesClient = createHermesClient({ baseUrl: hermesBaseUrl, apiKey: hermesApiKey });
const hermesPartnerClient = createHermesClient({ baseUrl: hermesPartnerBaseUrl, apiKey: hermesPartnerApiKey, requestTimeoutMs: 30_000 });
const domesticInventoryStore = await initDomesticInventoryStore(domesticInventoryDbPath);
const domesticInventoryService = createDomesticInventoryService(domesticInventoryStore);
const stockupInventoryContext = (context = {}) => ({ ...domesticInventoryContextForAuth(context.auth), warehouseIds: [], countries: [] });
const stockupDomesticAvailabilitySummary = (skuValues, context = {}) => {
  const skus = [...new Set((Array.isArray(skuValues) ? skuValues : String(skuValues || "").split(","))
    .map((value) => String(value || "").replace(/\s+/g, "").toUpperCase()).filter(Boolean))];
  if (!skus.length) return { ok: true, queriedAt: new Date().toISOString(), items: [] };
  if (skus.length > 100) throw Object.assign(new Error("单次最多查询 100 个 SKU。"), { statusCode: 400, code: "too_many_skus" });
  const inventoryContext = stockupInventoryContext(context);
  const warehouses = domesticInventoryService.listWarehouses(inventoryContext).warehouses.filter((warehouse) => warehouse.status === "active");
  const summary = new Map(skus.map((sku) => [sku, { sku, onHandQty: 0, reservedQty: 0, availableQty: 0, warehouses: [] }]));
  for (const warehouse of warehouses) {
    const result = domesticInventoryService.stockupAvailability({ warehouseId: warehouse.id, skus: skus.join(",") }, inventoryContext);
    for (const item of result.items) {
      const current = summary.get(item.sku);
      if (!current) continue;
      current.onHandQty += Number(item.onHandQty || 0);
      current.reservedQty += Number(item.reservedQty || 0);
      current.availableQty += Number(item.availableQty || 0);
      if (Number(item.onHandQty || 0) > 0 || Number(item.reservedQty || 0) > 0) current.warehouses.push({
        warehouseId: item.warehouseId,
        warehouseName: item.warehouseName,
        onHandQty: Number(item.onHandQty || 0),
        reservedQty: Number(item.reservedQty || 0),
        availableQty: Number(item.availableQty || 0),
      });
    }
  }
  return { ok: true, queriedAt: new Date().toISOString(), items: [...summary.values()] };
};
const stockupCollaborationService = createStockupCollaborationService(stockupCollaborationStore, {
  fulfillmentV3Enabled: ["1", "true", "yes"].includes(String(process.env.STOCKUP_FULFILLMENT_V3_ENABLED || "").trim().toLowerCase()),
  fulfillmentV3PilotRequestRefs: String(process.env.STOCKUP_FULFILLMENT_V3_PILOT_REQUESTS || "").split(",").map((value) => value.trim()).filter(Boolean),
  fulfillmentV3AdminOnly: ["1", "true", "yes"].includes(String(process.env.STOCKUP_FULFILLMENT_V3_ADMIN_ONLY || "").trim().toLowerCase()),
  inventoryGateway: {
    getAvailabilitySummary: (skus, context) => stockupDomesticAvailabilitySummary(skus, context),
    createInspectionInbound: (input, context) => domesticInventoryService.createMovement({ ...input, type: "inbound", allowDuplicateSkus: true }, stockupInventoryContext(context), `stockup-inspection:${input.referenceNo}`),
    reserveStock: (input, context) => domesticInventoryService.reserveStock(input, stockupInventoryContext(context), `stockup-reservation:${input.referenceNo}`),
    getReservation: (reservationId, context) => domesticInventoryService.getReservation(reservationId, stockupInventoryContext(context)),
    releaseReservation: (reservationId, context) => domesticInventoryService.releaseReservation(reservationId, stockupInventoryContext(context)),
    createTransfer: (input, context, idempotencyKey) => domesticInventoryService.createTransfer(input, stockupInventoryContext(context), idempotencyKey),
    getTransfer: (transferId, context) => domesticInventoryService.getTransfer(transferId, stockupInventoryContext(context)),
    cancelTransfer: (transferId, context) => domesticInventoryService.cancelTransfer(transferId, stockupInventoryContext(context)),
    commitReservation: (reservationId, input, context) => domesticInventoryService.commitReservation(reservationId, input, stockupInventoryContext(context)),
    recodeSku: (input, context) => domesticInventoryService.recodeSku(input, stockupInventoryContext(context)),
  },
});
const stockupDispatchDocumentService = createStockupDispatchDocumentService({ outputDir: resolve(cacheDir, "stockup-dispatch-documents") });
function stockupShipmentWithProductImages(shipment) {
  const imageBySku = new Map();
  for (const product of [...(cachedProducts.productBase || []), ...(cachedProducts.catalog || [])]) {
    const sku = String(product?.sku || "").trim().toUpperCase();
    const imageUrl = String(product?.imageUrl || product?.qualificationImageUrl || "").trim();
    if (sku && imageUrl) imageBySku.set(sku, imageUrl);
  }
  return {
    ...shipment,
    lines: (shipment.lines || []).map((line) => ({ ...line, imageUrl: line.imageUrl || imageBySku.get(String(line.sku || "").trim().toUpperCase()) || "" })),
  };
}
const containerLoadingService = createContainerLoadingService({ store: stockupCollaborationStore, stockupService: stockupCollaborationService });
const collaborationBridgeStore = await initCollaborationBridgeStore(collaborationBridgeDbPath);
const businessChainStore = await initBusinessChainStore(businessChainDbPath);
const businessChainSyncService = createBusinessChainSyncService({ store: businessChainStore, fetchDataList: fetchJdyDataList });
const businessChainService = createBusinessChainService(businessChainStore, businessChainSyncService);
try {
  const environmentRates = JSON.parse(process.env.PERFORMANCE_FX_RATES || "[]");
  if (Array.isArray(environmentRates) && environmentRates.length) performanceAnalyticsStore.upsertExchangeRates(environmentRates, "environment");
} catch {
  console.warn("[performance-analytics] PERFORMANCE_FX_RATES 不是有效的 JSON，已忽略环境汇率。");
}
const performanceExchangeRateSync = createExchangeRateSyncService({
  store: performanceAnalyticsStore,
  enabled: performanceFxAutoSyncEnabled,
  endpoint: performanceFxEndpoint,
  intervalMs: performanceFxSyncIntervalMs,
  backfillDays: performanceFxBackfillDays,
  configuredCurrencies: [...performanceFxConfiguredCurrencies, "USD"],
});
const miaoshouAutomation = await initMiaoshouAutomation({ cacheDir, dbPath: miaoshouTaskDbPath });
const miaoshouOrderAliasMatcher = createMiaoshouOrderAliasMatcher({
  store: performanceAnalyticsStore,
  connector: miaoshouAutomation,
});
const miaoshouOrderAliasJobs = createMiaoshouOrderAliasJobService({
  cacheDir,
  matcher: miaoshouOrderAliasMatcher,
  connector: miaoshouAutomation,
});
const miaoshouListing = initMiaoshouListingService({ cacheDir, connector: miaoshouAutomation });
const miaoshouCategories = createMiaoshouCategoryService({ connector: miaoshouAutomation });
const performanceMiaoshouSync = createMiaoshouPerformanceSyncService({
  rememberTikTokLinks: tikTokReviews.rememberLinks,
  connector: miaoshouAutomation,
  store: performanceAnalyticsStore,
  intervalMs: performanceMiaoshouSyncIntervalMs,
  incrementalLookbackDays: performanceMiaoshouLookbackDays,
  initialBackfillDays: performanceMiaoshouBackfillDays,
  afterSalesIntervalMs: performanceMiaoshouAfterSalesIntervalMs,
  timeZone: performanceMiaoshouTimezone,
});
const afterSalesService = createAfterSalesService({
  cachePath: afterSalesCachePath,
  uploadDir: afterSalesUploadDir,
  performanceStore: performanceAnalyticsStore,
  connector: miaoshouAutomation,
  getProducts: () => cachedProducts,
  lookupWarehouseOrder: ({ orderNumber, dataScopes }) => lookupAfterSalesWmsOrder({
    orderNumber,
    dataScopes,
    connections: warehouseConnections,
    cachedOrders: cachedOrdersSync.orders || [],
    findOutboundOrder: findWarehouseOutboundOrder,
    prepareConnection: effectiveWarehouseReturnConnection,
  }),
});
const warehouseTicketService = createWarehouseTicketService({
  cachePath: warehouseTicketCachePath,
  uploadDir: warehouseTicketUploadDir,
});
for (const ticket of afterSalesService.list().tickets) {
  if (ticket.warehouseId) continue;
  const options = afterSalesWarehouseOptions(ticket, warehouseConnections);
  if (options.length === 1) afterSalesService.assignWarehouse(ticket.id, options[0]);
}
const isProductionRuntime = process.env.NODE_ENV === "production";
const sessionSecret = process.env.AUTH_SESSION_SECRET || (isProductionRuntime ? "" : "tongzhou-local-session");
const wmsProductImages = createWmsProductImages({
  directory: resolve(cacheDir, "wms-product-attribute-images"),
  publicOrigin: process.env.WMS_PRODUCT_IMAGE_ORIGIN || "https://gyl.tongzhoukuajing.com",
  secret: sessionSecret,
});
const catalogImagePrefix = "/api/catalog-images/";
const catalogImageCookie = isProductionRuntime ? "__Secure-tz_catalog_media" : "tz_catalog_media";
const mediaSessionSecret = createHash("sha256").update("private-media-session:" + sessionSecret).digest("hex");
const mediaSessionSeconds = 300;
const catalogOrigin = process.env.CATALOG_SHARE_ORIGIN || "https://gyl.tongzhoukuajing.com";
const privateCatalogImages = createWmsProductImages({
  directory: resolve(cacheDir, "catalog-images-private"),
  publicOrigin: catalogOrigin,
  secret: createHash("sha256").update("catalog-image-cache:" + sessionSecret).digest("hex"),
});

function productAttributeActor(auth) {
  if (!auth?.user?.id || !hasPermission(auth, "product_sync")) return null;
  return { id: auth.user.id, name: auth.user.displayName || auth.user.username, scopes: warehouseCollaborationDataScopes(auth) };
}

const wmsProductAttributes = createWmsProductAttributeSync({
  listConnections: () => warehouseConnections,
  accountFor: warehouseProductAttributeAccount,
  listProducts: () => cachedProducts.source === "sample" ? [] : cachedProducts.productBase || [],
  canSeeSku: (actor, sku) => (cachedProducts.catalog || []).some((item) =>
    String(item.sku || "").trim().toUpperCase() === sku && isWithinDataScope(item, actor.scopes)),
  canUseWarehouse: (actor, connection) => {
    const { warehouseIds, countries } = actor.scopes;
    return (!warehouseIds.length || warehouseIds.includes(connection.id)) &&
      (!countries.length || countries.some((country) => normalizedCountryKey(country) === normalizedCountryKey(connection.country)));
  },
  resolveActor: (id) => {
    if ([directAuth.user.id, "legacy-internal"].includes(id)) return productAttributeActor({ ...directAuth, user: { ...directAuth.user, id } });
    const user = (cachedUsers.users || []).find((item) => item.id === id && item.status !== "disabled");
    return user ? productAttributeActor({ role: user.role, user: publicAccessUser(user) }) : null;
  },
  readCatalog: readWarehouseProductAttributes,
  writeProduct: writeWarehouseProductAttributes,
  images: wmsProductImages,
  ...createProductAttributeJobStore(resolve(cacheDir, "wms-product-attribute-jobs")),
  audit: (job) => {
    const fields = job.rows.flatMap((row) => row.fields);
    appendActionLog({ user: { id: job.actorId, displayName: job.actorName } }, "同步商品资料到 WMS", "wms_product_attribute_sync", job.id, {
      targetIds: job.targetIds, skus: job.skus,
      verified: fields.filter((field) => field.status === "verified").length,
      failed: fields.filter((field) => ["failed", "unverified", "stale"].includes(field.status)).length,
    });
  },
});
const internalApiAllowedCidrs = parseInternalApiAllowedCidrs(
  process.env.INTERNAL_API_ALLOWED_CIDRS || (isProductionRuntime ? "" : "127.0.0.1/32,::1/128,172.16.0.0/12"),
);
const mobileAdminSessionSecret = createHash("sha256").update(`tongzhou-mobile-admin:${sessionSecret}`).digest("hex");
const configuredAiCredentialSecret = String(process.env.AI_CREDENTIAL_ENCRYPTION_KEY || "").trim();
const canvasCredentialSecret = configuredAiCredentialSecret
  || (isProductionRuntime ? "" : createHash("sha256").update(`tongzhou-canvas-local:${sessionSecret}`).digest("hex"));
const integrationCredentialSecret = String(process.env.INTEGRATION_CREDENTIAL_ENCRYPTION_KEY || "").trim()
  || (isProductionRuntime ? "" : createHash("sha256").update(`tongzhou-integration-local:${sessionSecret}`).digest("hex"));
assertSecureRuntimeConfig();
const afterSalesBot = createAfterSalesBot({
  service: afterSalesService,
  config: loadAfterSalesConfig(resolve(cacheDir, "after-sales-openbot.bin"), integrationCredentialSecret),
  warehouses: () => warehouseConnections,
  onChange(ticket, action, receipt, user) {
    appendActionLog({ user }, "微信确认售后处理", "after_sales_ticket", ticket.id, {
      action: action || "review", status: ticket.status, receipt,
    });
    if (action) void deliverAfterSalesNotification(ticket, action, process.env.PUBLIC_APP_ORIGIN || "https://gyl.tongzhoukuajing.com")
      .catch(() => console.warn("[after-sales] 微信进度通知失败"));
  },
});
const ruMonthly = createRuMonthly(storageUrl("ledger", inventoryLedgerDbPath), {
  syncSelf:true,
  secret: integrationCredentialSecret,
  getSelf: () => warehouseConnections,
});
const loginAudit = await initLoginAuditStore(resolve(cacheDir, "login-audit.sqlite"), {
  legacyEntries: cachedActionLog.entries,
  retentionQuarters: Number(process.env.LOGIN_AUDIT_RETENTION_QUARTERS || 1),
  trustedProxies: process.env.LOGIN_AUDIT_TRUSTED_PROXIES,
});
const accessAudit = await openAccessAudit(cacheDir, {
  trustedProxies: process.env.LOGIN_AUDIT_TRUSTED_PROXIES,
  retentionQuarters: Number(process.env.LOGIN_AUDIT_RETENTION_QUARTERS || 1),
});
const catalogShareStore = await createCatalogShareStore({ path: resolve(cacheDir, "catalog-shares.sqlite"), origin: catalogOrigin, secret: sessionSecret });
const loginSourceThrottle = createRequestThrottle({ limit: 40, windowMs: 60_000 });
const loginAccountThrottle = createRequestThrottle({ limit: 8, windowMs: 10 * 60_000 });
const applicationThrottle = createRequestThrottle({ limit: 6, windowMs: 15 * 60_000 });
const actionLogRequest = new AsyncLocalStorage();
const safeClientIp = req => {
  const { clientIp, peerIp } = loginAudit.requestIp(req);
  return clientIp || peerIp || "unknown";
};
const catalogShareApi = createCatalogShareApi({
  store: catalogShareStore, getAuth, listProducts: () => cachedProducts.catalog || [],
  parseBody: parseRequestBody, sendJson, logAction: appendActionLog, clientIp: safeClientIp,
  secure: isProductionRuntime,
  serveImage: (req, res, url, authorize) => privateCatalogImages.servePrivate(req, res, url, authorize, { thumbnail: true }),
});
if (loginAudit.actions) cachedActionLog = loginAudit.actions.list();
if (loginAudit.importedIds.length) {
  const imported = new Set(loginAudit.importedIds);
  cachedActionLog.entries = cachedActionLog.entries.filter(entry => !imported.has(entry.id));
  saveActionLogCache();
}
setInterval(() => {
  try { loginAudit.cleanQuarter(); }
  catch { console.error("[login-audit] quarterly cleanup failed"); }
}, 60 * 60_000).unref();
const tongzhouCanvasAi = initTongzhouCanvasAi({
  cacheDir,
  encryptionSecret: canvasCredentialSecret,
});
const hermesModelGateway = createHermesModelGateway({
  cacheDir,
  encryptionSecret: canvasCredentialSecret,
  proxySecret: hermesModelProxyKey,
  partnerProxySecret: hermesPartnerModelProxyKey,
  defaultModel: hermesModel,
  partnerModel: hermesPartnerModel,
  fetchImpl: globalThis.fetch,
  getAuth,
  parseRequestBody,
  sendJson,
  appendActionLog,
  canUpdate: () => hermesIntegrationStore.countActiveRuns() === 0,
});
const runCollectorDiagnostic = createCollectorDiagnostics({
  requestModel: (input) => hermesModelGateway.diagnoseCollector(input),
  isEnabled: (nodeId) => {
    const rollout = collectorReleases.rollout();
    if (rollout.mode !== "canary" || !rollout.canaryNodeIds.includes(nodeId)) return false;
    const node = collectorCenter.getNode(nodeId);
    return node.version === rollout.version && node.commandProtocol === 1;
  },
  append: (nodeId, line) => collectorCenter.appendLogs(nodeId, [line]),
});
const directAuth = {
  role: "admin",
  user: {
    id: "system",
    username: "system",
    displayName: "系统",
    role: "admin",
    roleId: BUILTIN_ROLE_IDS.admin,
    roleLabel: "管理员",
  },
};
let cachedUsers = loadUsersCache();
const partners = externalOrganizations(cacheDir);
const directory = createDirectory({
  cacheDir,
  users: () => cachedUsers.users,
  commitUsers(ids, locked) {
    const time = Date.now();
    const updates = cachedUsers.users.filter(u => ids.includes(u.id)).map(user => ({
      user, fields: { status: locked ? "disabled" : "active", jdyLocked: locked,
        jdyRevokedAt: time, updatedAt: new Date(time).toISOString() },
    }));
    const temp = usersCachePath + "." + randomBytes(12).toString("hex");
    const fields = new Map(updates.map(x => [x.user, x.fields]));
    writeFileSync(temp, JSON.stringify({ ...cachedUsers, users: cachedUsers.users.map(u =>
      fields.has(u) ? { ...u, ...fields.get(u) } : u) }), { flag: "wx", mode: 0o600 });
    renameSync(temp, usersCachePath);
    for (const update of updates) Object.assign(update.user, update.fields);
  },
});
directAuth.user.locale = normalizeUiLocale(cachedUsers.systemPreferences?.locale);
const ozonIntegrationStore = await initOzonIntegrationStore({
  dbPath: ozonIntegrationDbPath,
  legacyPath: ozonIntegrationCachePath,
  encryptionSecret: integrationCredentialSecret,
});
const ozonIntegrationService = createOzonIntegrationService({
  initialState: ozonIntegrationStore.loadState(),
  save: (state) => ozonIntegrationStore.saveState(state),
  fetchImpl: globalThis.fetch,
  warehouseConnections: () => warehouseConnections,
  inventory: () => cachedWarehouseSync.inventory || [],
  warehouseProducts: () => cachedWarehouseSync.products || [],
  lookupWmsOrder: findWarehouseOutboundOrder,
  verifyWmsOrder: updateAndVerifyWarehouseOutboundOrder,
  notifyFailure: notifyOzonFulfillmentFailure,
  autoShipEnabled: process.env.OZON_AUTO_SHIP_ENABLED === "true",
});

function publicAccessUser(user) {
  return publicUser(user, cachedUsers.roles || []);
}

let ozonQuality;
try {
  ozonQuality = qualityService({
    db: await openQualityStore(resolve(cacheDir, "ozon-quality")),
    ozon: ozonIntegrationService,
    actorFor: id => {
      const user = cachedUsers.users.find(u => u.id === id && u.status !== "disabled");
      return user && publicAccessUser(user);
    },
    allowed: (user, key) => hasPermission({ user, role: user.role }, key),
    recordsFor: user => scopedPartnerPayload(cachedQualifications, "qualifications", { user }).qualifications,
    mayWrite: qualityPermit,
  });
} catch { console.error("Ozon 证书库不可用，证书操作已停用"); }

// Use the same verified shop assignments as the reporting APIs. This is a
// navigation hint only. Every dataset still checks its own permission and scope.
function workbenchUser(user) {
  const account = publicAccessUser(user);
  if (!account?.id || !["admin", "direct"].includes(account.role)) return account;
  const { leaderGroups } = resolveShopScope({
    user: account, directory: { shops: [], projectGroupTeams: cachedOrderAnalysisSettings.projectGroupTeams },
    accounts: cachedUsers.users || [],
  });
  return { ...account, leaderGroups };
}
const stockupPackingDraftApi = createStockupPackingDraftApi({
  store: stockupCollaborationStore,
  getRequest: (id, context) => stockupCollaborationService.getRequest(id, context),
  listProducts: (context) => domesticInventoryProductOptions(cachedProducts, { skus: context.skus }, { limit: 10000 }).products,
  getWmsConnection: (request) => collaborationShipmentWmsConnection(request).effectiveConnection,
  checkWmsOrder: (connection, draft) => (connection.providerId === "yunwms_ru" ? checkYunPackingStockup : checkSeaPackingStockup)(connection, draft),
  lookupWmsProgress: (connection, draft) => (connection.providerId === "yunwms_ru" ? lookupYunPackingStockupProgress : lookupSeaPackingStockupProgress)(connection, draft),
  createWmsOrder: createWarehouseStockupOrder,
  getAuth,
  getAgentAuth,
  readBody: parseRequestBody,
  sendJson,
  appendActionLog,
});

const stockupCollaborationApi = createStockupCollaborationApi({
  service: stockupCollaborationService,
  getAuth,
  appendActionLog,
  notifyRequestSubmitted: ({ request, payload, auth, req }) => notifyStockupRequestSubmitted(request, payload, auth, requestOrigin(req)),
  notifyRequestProgress: ({ request, event, auth, req }) => notifyStockupRequestProgress(request, event, auth, requestOrigin(req)),
  publishWarehouseTask: (...args) => collaborationBridge.publishWarehouseTask(...args),
  publishStockupTransferTask: (...args) => collaborationBridge.publishStockupTransferTask(...args),
  generateDispatchDocuments: (shipment) => stockupDispatchDocumentService.generate(stockupShipmentWithProductImages(shipment)),
  enrichInspectionExportLines: (lines) => {
    const products = new Map();
    for (const product of [...(cachedProducts.productBase || []), ...(cachedProducts.catalog || [])]) {
      const sku = String(product.sku || "").trim().toUpperCase();
      const existing = products.get(sku);
      const imageUrls = [...(existing?.imageUrls || []), product.imageUrl, product.qualificationImageUrl].filter(Boolean);
      products.set(sku, { imageUrls, specification: existing?.specification || product.specification });
    }
    return lines.map((line) => {
      const product = products.get(String(line.sku || "").trim().toUpperCase());
      const imageCandidates = [...new Set([line.imageUrl, ...(product?.imageUrls || [])].filter(Boolean))];
      return { ...line, imageCandidates, specification: line.specification || product?.specification || "" };
    });
  },
  listWarehouses: () => {
    const optionByConnectionId = new Map(currentWmsWarehouseOptions().map((option) => [String(option.connectionId || ""), option]));
    return warehouseConnections
    .filter((warehouse) => !/(停用|禁用|disabled)/i.test(String(warehouse.status || "")))
    .map((warehouse) => {
      const option = optionByConnectionId.get(String(warehouse.id || ""));
      const receiving = parseFirstMileContact(option?.receivingAddress);
      return {
      id: String(warehouse.id || warehouse.warehouseId || warehouse.resolvedWarehouseId || ""),
      name: String(option?.warehouseName || warehouse.name || warehouse.warehouseName || ""),
      country: String(option?.country || warehouse.country || ""),
      status: String(warehouse.status || ""),
      address: receiving.address,
      contactName: receiving.contactName,
      contactPhone: receiving.contactPhone,
      providerId: String(option?.providerId || warehouse.providerId || ""),
      wmsDocumentType: String(option?.documentType || ""),
      wmsDocumentLabel: String(option?.documentLabel || "仓库单据"),
      wmsCreateSupported: Boolean(option?.createSupported),
      wmsCreateConfigured: Boolean(option?.createConfigured),
      wmsCreateMode: String(option?.createMode || ""),
      wmsCreateMessage: String(option?.createMessage || ""),
      };
    })
    .filter((warehouse) => warehouse.id && warehouse.name);
  },
  listProjectTeams: () => normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams),
  listProducts: (context, filters, auth) => domesticInventoryProductOptions(cachedProducts, {
    ...context,
    includeCosts: hasPermission(auth, "direct_price"),
  }, { ...filters, limit: filters.limit || 10000 }),
  listDomesticWarehouses: (_context, auth) => domesticInventoryService.listWarehouses({ ...domesticInventoryContextForAuth(auth), warehouseIds: [], countries: [] }),
  getDomesticAvailability: (filters, _context, auth) => domesticInventoryService.stockupAvailability(filters, { ...domesticInventoryContextForAuth(auth), warehouseIds: [], countries: [] }),
  getDomesticAvailabilitySummary: (filters, context) => stockupDomesticAvailabilitySummary(filters.skus, context),
  createDomesticOutbound: (shipment, auth) => {
    const bySku = new Map();
    for (const line of shipment.lines || []) {
      const key = String(line.sku || "").replace(/\s+/g, "").toUpperCase();
      const current = bySku.get(key) || { ...line, shippedQty: 0 };
      current.shippedQty += Number(line.shippedQty || 0);
      bySku.set(key, current);
    }
    const scoped = domesticInventoryContextForAuth(auth);
    return domesticInventoryService.createMovement({
      warehouseId: shipment.originWarehouseId,
      type: "outbound",
      referenceNo: shipment.shipmentNo,
      note: `备货协同发运：${shipment.shipmentNo}`,
      lines: [...bySku.values()].map((line) => ({
        productId: "",
        sku: line.sku,
        productName: line.productName,
        quantity: line.shippedQty,
        unit: line.unit,
        unitCostCny: line.baseUnitCostCny,
      })),
    }, { ...scoped, warehouseIds: [], countries: [] }, `stockup-shipment:${shipment.id}`);
  },
  previewWarehouseDocument: previewCollaborationShipmentWmsOrder,
  createWarehouseDocument: createCollaborationShipmentWmsOrder,
  cancelWarehouseDocument: cancelCollaborationShipmentWmsOrder,
});
const domesticInventoryApi = createDomesticInventoryApi({
  service: domesticInventoryService,
  getAuth,
  getProducts: () => cachedProducts,
  appendActionLog,
  onTransferReceived: (transfer, { actorName } = {}) => collaborationBridge.reconcileWarehouseTask({
    coreRefType: "domestic_transfer",
    coreRefId: transfer.id,
    itemType: "warehouse_transfer",
    status: "completed",
    body: `调拨单 ${transfer.transferNo} 已在国内库存主账确认收货。`,
  }, { actorName: actorName || "供应链中台" }),
});
const jiandaoyunDomesticInventoryApi = createJiandaoyunDomesticInventoryApi({
  service: domesticInventoryService,
  token: process.env.JIANYUN_DOMESTIC_INVENTORY_PLUGIN_TOKEN,
  appendActionLog,
});
const jiandaoyunDomesticInventoryOutboundApi = createJiandaoyunDomesticInventoryOutboundApi({
  service: domesticInventoryService,
  token: process.env.JIANYUN_DOMESTIC_INVENTORY_OUTBOUND_PLUGIN_TOKEN,
  appendActionLog,
});
const businessChainApi = createBusinessChainApi({
  service: businessChainService,
  syncService: businessChainSyncService,
  getAuth,
  appendActionLog,
});
const productLaunchService = createProductLaunchService({ cachePath: productLaunchCachePath });
const collaborationBridge = createCollaborationBridge({
  store: collaborationBridgeStore,
  domesticInventoryService,
  stockupCollaborationService,
  listActiveOutsourcingOrders: fetchAllJdyOutsourcingOrders,
  listOutsourcingFactoryOrders: fetchJdyOutsourcingOrdersByFactoryId,
  listProducts: () => domesticInventoryProductOptions(cachedProducts, { includeCosts: false }, { limit: 10000 }).products,
  onAudit: (action, command, result) => appendActionLog(
    directAuth,
    action,
    "collaboration_command",
    command.id,
    { organizationCode: command.organizationCode, coreRefId: command.coreRefId, commandType: command.commandType, result },
  ),
});
const productLaunchApi = createProductLaunchApi({
  service: productLaunchService,
  collaborationBridge,
  getAuth,
  appendActionLog,
  // 可指派的开品负责人：启用中、拥有“开品评审与进度推进”权限的账号。
  listOwners: () => (cachedUsers.users || [])
    .filter((user) => user.status !== "disabled")
    .map((user) => publicAccessUser(user))
    .filter((user) => hasPermission({ user }, "product_launch_manage"))
    .map((user) => ({ id: String(user.id || ""), name: String(user.displayName || user.username || user.id || "") }))
    .filter((owner) => owner.id),
  listCountries: () => Array.from(new Set([...(cachedProducts.catalog || []), ...(cachedProducts.productBase || [])]
    .map((product) => String(product.country || "").trim())
    .filter(Boolean))).sort((left, right) => left.localeCompare(right, "zh-CN")),
});
const collaborationBridgeApi = createCollaborationBridgeApi({
  bridge: collaborationBridge,
  getAuth,
  canManage: (auth) => hasPermission(auth, "operations") && hasPermission(auth, "domestic_inventory_manage"),
  canViewTasks: (auth) => hasPermission(auth, "collaboration_task_view") || (hasPermission(auth, "operations") && hasPermission(auth, "domestic_inventory_manage")),
  canPublishTasks: (auth) => hasPermission(auth, "collaboration_task_publish") || (hasPermission(auth, "operations") && hasPermission(auth, "domestic_inventory_manage")),
  appendActionLog,
});
const agentApiKeyStore = createAgentApiKeyStore({
  cacheDir,
  mcpEncryptionSecret: process.env.MCP_CREDENTIAL_ENCRYPTION_KEY || sessionSecret,
});
let outsourcingRefreshStartedAt = "";
let outsourcingRefreshError = "";
let lastAutoSyncAt = "";
let lastScheduledInventorySnapshotDate = "";
let scheduledInventorySnapshotRunning = false;
let scheduledOpeningSnapshotRunning = false;
let wecomScheduleRunning = false;
const activeWarehouseReturnQueries = new Map();
const bulkSyncTasks = new Set(["warehouse-orders", "miaoshou-performance", "performance-materialization"]);
const syncScheduler = createSyncScheduler({
  deferAutomatic: id => bulkSyncTasks.has(id) && performanceAnalyticsQueryService.stats().pending > 0,
  heartbeatMs: syncSchedulerHeartbeatMs,
  laneLimits: { light: 4, jdy: 1, wms: 1, openingSnapshot: 1, miaoshou: 1, compute: 1, publicApi: 1 },
  restoredState: loadJsonCache(syncSchedulerCachePath) || {},
  persist: (payload) => saveJsonCache(syncSchedulerCachePath, payload, 0),
});
const containerLoadingApi = createContainerLoadingApi({
  service: containerLoadingService,
  getAuth,
  appendActionLog,
});
const hermesPartnerConfigApi = createHermesPartnerConfigApi({
  bridge: collaborationBridge,
  getAuth,
  parseRequestBody,
  sendJson,
  appendActionLog,
});

const mobileAdminBusiness = createMobileAdminBusinessProviders({
  domesticInventoryService,
  domesticInventoryContextForAuth,
  getProducts: () => cachedProducts,
  productResponsePayload,
  getQualifications: () => cachedQualifications,
  scopedPartnerPayload,
  getStockupPayload: () => stockupPayloadForView(buildCurrentStockupPayload({ notify: false, reason: "mobile_admin" }), "stockup-recommendations", { inboundLimit: 20 }),
  containerLoadingService,
  hasPermission,
});

const mobileAdminApi = createMobileAdminApi({
  bridge: collaborationBridge,
  business: mobileAdminBusiness,
  authenticateCredentials: (username, password) => partners.access(authenticateLocalUser(cachedUsers.users || [], username, password, cachedUsers.roles)),
  recordLogin: (req, data) => recordLoginEvent(req, "mobile_admin", data),
  requestClientIp: safeClientIp,
  generateDispatchDocuments: (shipment) => stockupDispatchDocumentService.generate(stockupShipmentWithProductImages(shipment)),
  issueToken: (user) => createSessionToken(user, mobileAdminSessionSecret, 12 * 60 * 60 * 1000, cachedUsers.roles, { audience: "mobile-admin" }),
  resolveAuth: (req) => {
    const sessionUser = verifySessionToken(bearerToken(req), mobileAdminSessionSecret, { audience: "mobile-admin" });
    if (!sessionUser?.id) return { role: "guest", user: null };
    const currentUser = partners.access((cachedUsers.users || []).find((item) => item.id === sessionUser.id && item.status !== "disabled" && !sessionRevoked(item, sessionUser)), sessionUser.issuedAt);
    if (!currentUser) return { role: "guest", user: null };
    return { role: currentUser.role, user: publicAccessUser(currentUser) };
  },
  appendActionLog,
});
const systemMaintenanceGate = createSystemMaintenanceGate();
const systemBackupService = createSystemBackupService({
  projectRoot: process.cwd(),
  cacheDir,
  envPath: resolve(process.env.SYSTEM_BACKUP_ENV_PATH || resolve(process.cwd(), ".env")),
  scheduler: syncScheduler,
  collaborationBridge,
  maintenanceGate: systemMaintenanceGate,
  resumeBackgroundJobs: backgroundJobsEnabled,
  waitForApplicationIdle: waitForSystemBackupApplicationIdle,
});
const performanceAnalyticsResponseCache = new Map();
const performanceAnalyticsResponseCacheTtlMs = 5 * 60 * 1000;
const performanceAnalyticsResponseCacheLimit = 24;
const orderAnalysisResponseCache = new Map();
const orderAnalysisResponseCacheTtlMs = 5 * 60 * 1000;
const orderAnalysisResponseCacheLimit = 24;
const derivedResponseCache = new Map();
const derivedResponseCacheTtlMs = 60 * 1000;
const derivedResponseCacheLimit = 48;
let derivedDataRevision = 0;
let performanceAnalyticsMaterializedCache = null;
let performanceAnalyticsMaterializedCacheLoaded = false;
let performanceAnalyticsMaterializationJob = null;
let performanceAnalyticsRefreshQueued = false;
const performanceAnalyticsQueryService = createPerformanceAnalyticsQueryService();

function clearPerformanceAnalyticsResponseCache() {
  performanceAnalyticsResponseCache.clear();
  orderAnalysisResponseCache.clear();
}

function invalidateDerivedResponses() {
  derivedDataRevision += 1;
  derivedResponseCache.clear();
  // Rebuild each derived response only when its endpoint is requested. Eagerly
  // rebuilding movement, dashboard and stockup payloads after every sync used
  // to monopolize the Node.js event loop for tens of seconds on large datasets.
}

function derivedResponseKey(kind, auth = directAuth) {
  const user = auth?.user || directAuth.user;
  const accessUser = publicAccessUser(user);
  return JSON.stringify({
    kind,
    revision: derivedDataRevision,
    partnerShops: hasPartnerShopLimit(user)
      ? [user.id, user.externalOrg.shopKeys, user.externalOrg.projectGroups, cachedOrderAnalysisSettings.updatedAt] : undefined,
    businessDay: kind === "dashboard" ? dateKeyInTimezone(new Date(), inventorySnapshotTimezone) : kind.startsWith("movement") ? dateKeyInTimezone(new Date(), movementHistoryTimezone) : undefined,
    role: accessUser.role || auth.role || "anonymous",
    permissions: [...(accessUser.permissions || [])].sort(),
    scopes: normalizeDataScopes(accessUser.dataScopes),
  });
}

function cachedDerivedResponse(key) {
  const entry = derivedResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > derivedResponseCacheTtlMs) {
    derivedResponseCache.delete(key);
    return null;
  }
  return entry.payload;
}

function cacheDerivedResponse(key, payload) {
  derivedResponseCache.set(key, { createdAt: Date.now(), payload });
  while (derivedResponseCache.size > derivedResponseCacheLimit) {
    derivedResponseCache.delete(derivedResponseCache.keys().next().value);
  }
  return payload;
}

function cachedOrderAnalysisResponse(key) {
  const entry = orderAnalysisResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > orderAnalysisResponseCacheTtlMs) {
    orderAnalysisResponseCache.delete(key);
    return null;
  }
  orderAnalysisResponseCache.delete(key);
  orderAnalysisResponseCache.set(key, entry);
  return entry.payload;
}

function cacheOrderAnalysisResponse(key, payload) {
  orderAnalysisResponseCache.set(key, { createdAt: Date.now(), payload });
  while (orderAnalysisResponseCache.size > orderAnalysisResponseCacheLimit) {
    orderAnalysisResponseCache.delete(orderAnalysisResponseCache.keys().next().value);
  }
  return payload;
}

function cachedPerformanceAnalyticsResponse(key) {
  const entry = performanceAnalyticsResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > performanceAnalyticsResponseCacheTtlMs) {
    performanceAnalyticsResponseCache.delete(key);
    return null;
  }
  performanceAnalyticsResponseCache.delete(key);
  performanceAnalyticsResponseCache.set(key, entry);
  return entry.payload;
}

function cachePerformanceAnalyticsResponse(key, payload) {
  performanceAnalyticsResponseCache.set(key, { createdAt: Date.now(), payload });
  while (performanceAnalyticsResponseCache.size > performanceAnalyticsResponseCacheLimit) {
    performanceAnalyticsResponseCache.delete(performanceAnalyticsResponseCache.keys().next().value);
  }
  return payload;
}

function loadJsonCache(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function loadPerformanceMaterializationSnapshot(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
  } catch {
    return null;
  }
}

function saveJsonCache(path, payload, spacing = 2) {
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path, JSON.stringify(payload, null, spacing), "utf8");
}

function loadPerformanceMaterializationMetadata(path, cachePath) {
  const metadata = loadJsonCache(path);
  if (!metadata) return null;
  // 分区模式下没有整份快照，以分区索引是否存在为准。
  const snapshotAvailable = metadata.partitioned
    ? existsSync(resolve(metadata.partitionDir || performancePartitionDir, "index.json"))
    : existsSync(cachePath);
  return snapshotAvailable ? { ...metadata, facts: null } : null;
}

function ensurePerformanceMaterializationCacheLoaded() {
  if (!performanceAnalyticsMaterializedCacheLoaded) {
    // Keep the 100MB+ fact snapshot out of the HTTP process. The query worker
    // reads the compressed snapshot directly, so lightweight endpoints remain
    // responsive while analytics are warm.
    performanceAnalyticsMaterializedCache = loadPerformanceMaterializationMetadata(
      performanceMaterializationMetadataPath,
      performanceMaterializationCachePath,
    );
    if (performanceAnalyticsMaterializedCache && JSON.stringify(performanceAnalyticsMaterializedCache).includes(retiredId)) {
      performanceAnalyticsMaterializedCache = null;
    }
    performanceAnalyticsMaterializedCacheLoaded = true;
  }
  return performanceAnalyticsMaterializedCache;
}

function saveWarehouseCache(payload) {
  saveJsonCache(warehouseCachePath, payload);
  invalidateDerivedResponses();
}

function saveInventorySnapshotCache(payload) {
  const temporaryPath = inventorySnapshotCachePath + ".tmp";
  saveJsonCache(temporaryPath, payload, 0);
  renameSync(temporaryPath, inventorySnapshotCachePath);
  invalidateDerivedResponses();
}

function saveMovementHistoryCache(payload) {
  saveJsonCache(movementHistoryCachePath, payload);
  invalidateDerivedResponses();
}

function writeOrderSnapshot(payload) {
  // The order snapshot is the source of truth for the background analytics
  // worker. Keeping this compact cuts synchronous serialization and disk I/O;
  // rebuilding the 60k+ row sql.js table in the API process used to freeze all
  // endpoints for close to a minute after each order sync.
  mkdirSync(cacheDir, { recursive: true });
  const temporaryOrderPath = orderCachePath + ".tmp";
  writeFileSync(temporaryOrderPath, JSON.stringify(payload), { encoding: "utf8", mode: 0o600 });
  renameSync(temporaryOrderPath, orderCachePath);
  movementOrderFileRevision += 1;
}

function saveOrderCache(payload) {
  writeOrderSnapshot(payload);
  // 订单内容没有变化时（定时同步大多如此），保留经营分析缓存和物化结果，避免无谓的全量重算。
  // 每次保存都重新计算，防止数组被原地修改后沿用旧版本号。
  if (Array.isArray(payload?.orders)) arrayContentVersionCache.delete(payload.orders);
  const contentVersion = arrayContentVersion(payload?.orders);
  if (contentVersion !== lastSavedOrderContentVersion) {
    inventoryLedgerStore.replaceAllOrders(payload?.orders || [], {
      syncedAt: payload?.syncedAt || "",
      dataRevisionAt: payload?.dataRevisionAt || "",
      results: payload?.results || [],
    });
    lastSavedOrderContentVersion = contentVersion;
    clearPerformanceAnalyticsResponseCache();
    setImmediate(() => {
      if (backgroundJobsEnabled) void warmPerformanceAnalyticsMaterialization();
    });
  }
  invalidateDerivedResponses();
}

// 按内容计算快照版本：忽略同步时间等易变字段，并对行排序，接口返回顺序变化也不会误判。
function arrayContentVersion(rows) {
  if (!Array.isArray(rows)) return "";
  const cached = arrayContentVersionCache.get(rows);
  if (cached) return cached;
  const version = contentDigest(rows);
  arrayContentVersionCache.set(rows, version);
  return version;
}

async function saveScheduledOrders(payload) {
  if (!inventoryLedgerStore.syncOrderFile) return saveOrderCache(payload);
  const started = performance.now();
  const previous = movementOrderFileRevision;
  if (!await publishOrderSnapshot(orderCachePath,payload,
    () => previous === movementOrderFileRevision && cachedOrdersSync === payload)) return;
  movementOrderFileRevision++;
  const revision = movementOrderFileRevision;
  const current = () => revision === movementOrderFileRevision && cachedOrdersSync === payload;
  const written = performance.now();
  invalidateDerivedResponses();
  const delta = await inventoryLedgerStore.syncOrderFile(orderCachePath, {
    syncedAt: payload.syncedAt || "", dataRevisionAt: payload.dataRevisionAt || "", results: payload.results || [],
  }, current);
  if (!delta || !current()) return;
  arrayContentVersionCache.set(payload.orders, delta.version);
  invalidateDerivedResponses();
  if (delta.version !== lastSavedOrderContentVersion) {
    lastSavedOrderContentVersion = delta.version;
    clearPerformanceAnalyticsResponseCache();
    setImmediate(() => { if (backgroundJobsEnabled) void warmPerformanceAnalyticsMaterialization(); });
  }
  console.info("[order-delta]", JSON.stringify({ at:new Date().toISOString(), rows:payload.orders.length,
    upserted:delta.upserted, removed:delta.removed, writeMs:Math.round(written-started),
    comparisonAndCommitMs:Math.round(performance.now()-written) }));
}

function saveOrderSyncJobsCache() {
  cachedOrderSyncJobs.updatedAt = new Date().toISOString();
  cachedOrderSyncJobs.jobs = (cachedOrderSyncJobs.jobs || []).slice(0, 20);
  saveJsonCache(orderSyncJobsCachePath, cachedOrderSyncJobs);
}

function saveStockupCache(payload) {
  saveJsonCache(stockupCachePath, payload);
  invalidateDerivedResponses();
}

function saveStockupDecisionCache() {
  cachedStockupDecisions.updatedAt = new Date().toISOString();
  saveJsonCache(stockupDecisionCachePath, cachedStockupDecisions);
  invalidateDerivedResponses();
}

function saveStockupPlanCache() {
  cachedStockupPlans = normalizeStockupPlans(cachedStockupPlans);
  saveJsonCache(stockupPlanCachePath, cachedStockupPlans);
  invalidateDerivedResponses();
}

function saveWmsStockupPushCache() {
  cachedWmsStockupPushes = normalizeWmsPushStore(cachedWmsStockupPushes);
  cachedWmsStockupPushes.updatedAt = new Date().toISOString();
  saveJsonCache(wmsStockupPushCachePath, cachedWmsStockupPushes);
}

function saveWarehouseConnections() {
  saveJsonCache(warehouseConnectionsPath, [...warehouseConnections, ...excludedConnections]);
  invalidateDerivedResponses();
}

function saveQuickNavCache() {
  cachedQuickNav = buildQuickNavPayload(cachedQuickNav.categories || []);
  saveJsonCache(quickNavCachePath, cachedQuickNav);
}

function saveWecomNotificationCache() {
  cachedWecomNotifications = buildWecomNotificationPayload(cachedWecomNotifications);
  saveJsonCache(wecomNotificationCachePath, cachedWecomNotifications);
}

function saveActionLogCache() {
  cachedActionLog = normalizeActionLog(cachedActionLog);
  saveJsonCache(actionLogCachePath, cachedActionLog);
}

function saveDistributorApplicationsCache(input) {
  const next = normalizeDistributorApplications(input);
  const temporaryPath = `${distributorApplicationsPath}.tmp`;
  saveJsonCache(temporaryPath, next);
  renameSync(temporaryPath, distributorApplicationsPath);
  cachedDistributorApplications = next;
}

function normalizeOrderAnalysisSettings(input = {}) {
  return normalizeShopDirectorySettings(input);
}

// Keep the private journal out of business API responses. Publish one complete snapshot per batch.
function persistShopSettings(settings, repairs, changes = null) {
  let snapshot = settings;
  if (changes) {
    const raw = loadJsonCache(orderAnalysisSettingsPath);
    if ((existsSync(orderAnalysisSettingsPath) && !raw) || JSON.stringify(raw) !== JSON.stringify(shopSettingsSnapshot)) {
      throw Object.assign(new Error("店铺设置文件已变化，本批未保存。请重新核对。"), { statusCode: 409 });
    }
    const bindings = { ...raw?.shopMiaoshouBindings };
    for (const change of changes) {
      if (change.kind !== "erp") continue;
      if (change.action === "undo") delete bindings[change.key];
      else bindings[change.key] = change.value;
    }
    snapshot = { ...raw, updatedAt: settings.updatedAt, shopMiaoshouBindings: bindings };
  }
  const payload = { ...snapshot, ...(Object.keys(repairs).length && { shopRepairs: repairs }) };
  const temp = orderAnalysisSettingsPath + "." + randomBytes(8).toString("hex") + ".tmp";
  mkdirSync(cacheDir, { recursive: true });
  try {
    writeFileSync(temp, JSON.stringify(payload, null, 2), { mode: 0o600, flag: "wx" });
    renameSync(temp, orderAnalysisSettingsPath);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
  shopSettingsSnapshot = JSON.parse(JSON.stringify(payload));
  committedShopSettings = cachedOrderAnalysisSettings = settings;
  shopRepairs = repairs;
}
function saveOrderAnalysisSettings(settings = cachedOrderAnalysisSettings, actor = "") {
  const next = normalizeOrderAnalysisSettings({ ...settings, updatedAt: new Date(Math.max(Date.now(),(Date.parse(committedShopSettings.updatedAt)||0)+1)).toISOString() });
  let original;
  recordTransfers(committedShopSettings, next, next.updatedAt, key=>{
    original ||= shopDirectoryForOrders(cachedOrdersSync.orders || []).byKey;
    return original.get(key)?.inferredProjectGroup;
  }, actor);
  try {
    persistShopSettings(next, shopRepairs);
  } catch (error) {
    cachedOrderAnalysisSettings = committedShopSettings;
    throw error;
  }
  clearPerformanceAnalyticsResponseCache();
}

function quickNavId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function wecomId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function stockupPlanId(prefix = "plan") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function actionLogId(prefix = "log") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function distributorApplicationId(prefix = "dist-app") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeDistributorApplications(input = {}) {
  const records = Array.isArray(input?.applications) ? input.applications : [];
  const applications = records.filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: String(item.id || distributorApplicationId()).trim(),
      companyName: String(item.companyName || "").trim(),
      contactName: String(item.contactName || "").trim(),
      phone: String(item.phone || "").trim(),
      wechat: String(item.wechat || "").trim(),
      email: String(item.email || "").trim(),
      market: String(item.market || "").trim(),
      note: String(item.note || "").trim(),
      sourceSku: String(item.sourceSku || "").trim(),
      status: ["pending", "contacted", "approved", "rejected"].includes(item.status) ? item.status : "pending",
      createdAt: String(item.createdAt || new Date().toISOString()),
      updatedAt: String(item.updatedAt || item.createdAt || new Date().toISOString()),
    }))
    .filter((item) => item.id && item.companyName && item.contactName);
  return {
    ok: true,
    source: "local",
    updatedAt: input?.updatedAt || "",
    counts: {
      applications: applications.length,
      pending: applications.filter((item) => item.status === "pending").length,
      archived: applications.filter((item) => item.status === "rejected").length,
    },
    applications,
  };
}

function normalizeActionLog(input = {}) {
  const entries = Array.isArray(input?.entries) ? input.entries : [];
  return {
    ok: true,
    source: "local",
    updatedAt: input?.updatedAt || "",
    entries: entries
      .map((entry) => ({
        id: String(entry.id || actionLogId()),
        createdAt: entry.createdAt || new Date().toISOString(),
        action: String(entry.action || "update").trim(),
        targetType: String(entry.targetType || "system").trim(),
        targetName: String(entry.targetName || "").trim(),
        actorId: String(entry.actorId || "").trim(),
        actorName: String(entry.actorName || "").trim(),
        actorRole: String(entry.actorRole || "").trim(),
        clientIp: normalizeIpAddress(entry.clientIp),
        details: sanitizeActionLogDetails(entry.details || {}),
      }))
      .filter((entry) => entry.action)
      .slice(0, 5000),
  };
}

function appendActionLog(auth, action, targetType, targetName, details = {}) {
  const actor = auth?.user || {};
  const now = new Date().toISOString();
  const entry = {
    id: actionLogId(),
    createdAt: now,
    action: String(action || "update").trim(),
    targetType: String(targetType || "system").trim(),
    targetName: String(targetName || "").trim(),
    actorId: String(actor.id || "").trim(),
    actorName: String(actor.displayName || actor.username || auth?.role || "system").trim(),
    actorRole: String(actor.roleLabel || auth?.role || actor.role || "").trim(),
    clientIp: actionLogRequest.getStore()?.clientIp || "",
    details: sanitizeActionLogDetails(details),
  };
  if (loginAudit.actions) {
    loginAudit.actions.append(entry);
    cachedActionLog.entries.unshift(entry);
    if (cachedActionLog.entries.length > 5000) cachedActionLog.entries.length = 5000;
    cachedActionLog.updatedAt = now;
    cachedActionLog.total++;
    return entry;
  }
  cachedActionLog = normalizeActionLog({
    updatedAt: now,
    entries: [entry, ...(cachedActionLog.entries || [])],
  });
  saveActionLogCache();
  return entry;
}

function publicActionLog() {
  return normalizeActionLog(cachedActionLog);
}

function recordLoginEvent(req, channel, event) {
  const { username, outcome } = event;
  let { user, reason } = event;
  if (!user && username && reason === "invalid_credentials") {
    const account = (cachedUsers.users || []).find(item => String(item.username || "").toLowerCase() === username.toLowerCase());
    if (account) {
      user = publicAccessUser(account);
      if (account.status === "disabled") reason = "account_disabled";
    } else reason = "unknown_account";
  }
  try {
    return loginAudit.record(req, { ...event, channel, user, reason });
  } catch {
    console.error("[login-audit] failed to record event", channel, outcome);
  }
}

function publicDistributorApplications(view = "active") {
  const { applications, ...payload } = cachedDistributorApplications;
  const filtered = view === "all" ? applications : applications.filter((item) => (item.status === "rejected") === (view === "archived"));
  return { ...payload, applications: view === "archived" ? filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : filtered };
}

function createDistributorApplication(payload = {}) {
  const now = new Date().toISOString();
  const application = {
    id: distributorApplicationId(),
    companyName: String(payload.companyName || "").trim(),
    contactName: String(payload.contactName || "").trim(),
    phone: String(payload.phone || "").trim(),
    wechat: String(payload.wechat || "").trim(),
    email: String(payload.email || "").trim(),
    market: String(payload.market || "").trim(),
    note: String(payload.note || "").trim(),
    sourceSku: String(payload.sourceSku || "").trim(),
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };
  if (!application.companyName) throw new Error("请填写公司或店铺名称。");
  if (!application.contactName) throw new Error("请填写联系人。");
  if (!application.phone && !application.wechat && !application.email) throw new Error("请至少填写手机号、微信或邮箱中的一种联系方式。");
  saveDistributorApplicationsCache({
    updatedAt: now,
    applications: [application, ...cachedDistributorApplications.applications],
  });
  appendActionLog({ role: "guest", user: { id: "guest", username: "guest", displayName: application.contactName, role: "guest", roleLabel: "外部分销申请" } }, "提交分销账号申请", "distributor_application", application.companyName, {
    applicationId: application.id,
    market: application.market,
    sourceSku: application.sourceSku,
    hasPhone: Boolean(application.phone),
    hasWechat: Boolean(application.wechat),
    hasEmail: Boolean(application.email),
  });
  return application;
}

function updateDistributorApplicationStatus(applicationId, status, expectedStatus) {
  if (!["pending", "contacted", "approved", "rejected"].includes(status)) {
    throw Object.assign(new Error("无效的申请状态。"), { statusCode: 400 });
  }
  const applications = cachedDistributorApplications.applications;
  const current = applications.find((item) => item.id === applicationId);
  if (!current) throw Object.assign(new Error("分销账号申请不存在。"), { statusCode: 404 });
  if (status === current.status) return { application: current, changed: false };
  if (current.status === "rejected" && status !== "pending") {
    throw Object.assign(new Error("此申请已归档，请先恢复为待处理。"), { statusCode: 409 });
  }
  if (expectedStatus && current.status !== expectedStatus) {
    throw Object.assign(new Error("申请状态已更新，请刷新后重试。"), { statusCode: 409 });
  }
  const application = { ...current, status, updatedAt: new Date().toISOString() };
  saveDistributorApplicationsCache({
    updatedAt: application.updatedAt,
    applications: applications.map((item) => item.id === applicationId ? application : item),
  });
  return { application, changed: true, previousStatus: current.status };
}

function assertSecureRuntimeConfig() {
  if (isProductionRuntime && !sessionSecret.trim()) {
    throw new Error("Refusing to start in production: set AUTH_SESSION_SECRET.");
  }
  if (isProductionRuntime && process.env.INTERNAL_ACCESS_CODE && sessionSecret === process.env.INTERNAL_ACCESS_CODE.trim()) {
    throw new Error("Refusing to start in production: rotate the session secret before retiring a shared access code that reused it.");
  }
  if (isProductionRuntime && String(process.env.INTEGRATION_CREDENTIAL_ENCRYPTION_KEY || "").trim().length < 16) {
    throw new Error("Refusing to start in production: set INTEGRATION_CREDENTIAL_ENCRYPTION_KEY to at least 16 characters.");
  }
  if (isProductionRuntime && configuredAiCredentialSecret.length < 32) {
    throw new Error("Refusing to start in production: set a dedicated AI_CREDENTIAL_ENCRYPTION_KEY with at least 32 characters.");
  }
  if (isProductionRuntime && [sessionSecret, integrationCredentialSecret].includes(configuredAiCredentialSecret)) {
    throw new Error("Refusing to start in production: AI_CREDENTIAL_ENCRYPTION_KEY must be independent from session and integration credential secrets.");
  }
  if (isProductionRuntime && !internalApiAllowedCidrs.length) {
    throw new Error("Refusing to start in production: set INTERNAL_API_ALLOWED_CIDRS to the private Hermes/collaboration network ranges.");
  }
  if (hermesAgentEnabled && hermesApiKey.length < 16) {
    throw new Error("Refusing to enable Hermes: HERMES_API_KEY must contain at least 16 characters.");
  }
  if (hermesPartnerApiKey && (hermesPartnerApiKey.length < 16 || hermesPartnerApiKey === hermesApiKey)) {
    throw new Error("Refusing to configure the Hermes partner profile: HERMES_PARTNER_API_KEY must be at least 16 characters and different from HERMES_API_KEY.");
  }
  if (hermesAgentEnabled && hermesBridgeSecret.length < 32) {
    throw new Error("Refusing to enable Hermes: HERMES_BRIDGE_SECRET must contain at least 32 characters.");
  }
  if (hermesAgentEnabled && hermesModelProxyKey.length < 32) {
    throw new Error("Refusing to enable Hermes: HERMES_MODEL_PROXY_KEY must contain at least 32 characters.");
  }
  if (hermesPartnerApiKey && (hermesPartnerModelProxyKey.length < 32 || hermesPartnerModelProxyKey === hermesModelProxyKey)) {
    throw new Error("Refusing to configure the Hermes partner profile: HERMES_PARTNER_MODEL_PROXY_KEY must be at least 32 characters and different from HERMES_MODEL_PROXY_KEY.");
  }
}

const stockupTransfers = new Set();

function stockupRecommendationKey(item) {
  return [item.country, item.sku || item.countrySku || item.id].map((value) => String(value || "").trim()).filter(Boolean).join("::").toLowerCase();
}

function stockupDecisionFor(item) {
  const key = stockupRecommendationKey(item);
  return key ? cachedStockupDecisions.decisions?.[key] : null;
}

function normalizeStockupPlans(input = {}) {
  const now = new Date().toISOString();
  const plans = Array.isArray(input?.plans) ? input.plans : [];
  return {
    ok: true,
    source: "local",
    updatedAt: input?.updatedAt || "",
    plans: plans
      .map((plan) => ({
        id: String(plan.id || stockupPlanId()).trim(),
        recommendationKey: String(plan.recommendationKey || "").trim(),
        sku: String(plan.sku || "").trim(),
        country: String(plan.country || "").trim(),
        name: String(plan.name || "").trim(),
        unit: String(plan.unit || "").trim(),
        quantity: numberOrZero(plan.quantity),
        planType: plan.planType === "outsourcing" ? "outsourcing" : "purchase",
        owner: String(plan.owner || "").trim(),
        expectedArrivalAt: String(plan.expectedArrivalAt || "").trim(),
        status: ["draft", "ordered", "in_production", "arrived", "cancelled"].includes(plan.status) ? plan.status : "draft",
        note: String(plan.note || "").trim(),
        source: String(plan.source || "stockup").trim(),
        createdAt: plan.createdAt || now,
        updatedAt: plan.updatedAt || plan.createdAt || now,
      }))
      .filter((plan) => plan.id && plan.recommendationKey && plan.sku)
      .slice(0, 500),
  };
}

function stockupPlanCounts(plans = []) {
  const active = plans.filter((plan) => !["arrived", "cancelled"].includes(plan.status));
  return {
    stockupPlans: plans.length,
    openStockupPlans: active.length,
    plannedQty: active.reduce((sum, plan) => sum + numberOrZero(plan.quantity), 0),
  };
}

function recalculateStockupCounts(payload) {
  const recommendations = payload.recommendations || [];
  const plans = cachedStockupPlans.plans || [];
  payload.counts = {
    ...payload.counts,
    recommendations: recommendations.length,
    recommendedQty: recommendations.reduce((sum, item) => sum + numberOrZero(item.replenishQty), 0),
    outsourcingInRecommendationQty: recommendations.reduce((sum, item) => sum + numberOrZero(item.outsourcingInProductionQty), 0),
    netRecommendedQty: recommendations.reduce((sum, item) => sum + numberOrZero(item.netReplenishQty), 0),
    acceptedRecommendations: recommendations.filter((item) => item.decisionStatus === "accepted").length,
    abandonedRecommendations: Object.values(cachedStockupDecisions.decisions || {}).filter((item) => item?.status === "abandoned").length,
    ...stockupPlanCounts(plans),
  };
  payload.plans = plans;
  return payload;
}

function applyStockupDecisions(payload) {
  const decorated = (payload.recommendations || [])
    .map((item) => {
      const decision = stockupDecisionFor(item);
      return {
        ...item,
        recommendationKey: stockupRecommendationKey(item),
        decisionStatus: decision?.status || "pending",
        decisionAt: decision?.updatedAt || "",
        decisionNote: decision?.note || "",
        workflowDemandRecordId: decision?.workflowDemandRecordId || "",
      };
    });
  return recalculateStockupCounts({
    ...payload,
    recommendations: decorated.filter((item) => item.decisionStatus !== "abandoned"),
    abandonedRecommendations: decorated.filter((item) => item.decisionStatus === "abandoned"),
  });
}

function normalizeWecomWebhook(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  const parsed = new URL(url);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("企业微信机器人地址必须是 http 或 https。");
  return parsed.toString();
}

function maskWebhook(url) {
  const text = String(url || "");
  if (!text) return "";
  return text.replace(/key=([^&]{4})[^&]+/i, "key=$1****");
}

function normalizeWarehouseRobotIds(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .map(([warehouseId, robotIds]) => [
      String(warehouseId || "").trim(),
      [...new Set((Array.isArray(robotIds) ? robotIds : []).map(String).map((id) => id.trim()).filter(Boolean))],
    ])
    .filter(([warehouseId, robotIds]) => warehouseId && robotIds.length));
}

function normalizeWecomRobotIds(value) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map((id) => String(id || "").trim())
    .filter(Boolean))];
}

function normalizeWecomDailyTime(value, fallback = "09:00") {
  const candidate = String(value || "").trim();
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(candidate) ? candidate : fallback;
}

function normalizeStockupTriggerMode(value) {
  return ["change", "daily", "both"].includes(value) ? value : "change";
}

function enabledWecomRobotIds() {
  return new Set((cachedWecomNotifications.robots || []).filter((robot) => robot.enabled).map((robot) => robot.id));
}

function validateExplicitWecomRecipients(value, label = "推送") {
  const robotIds = normalizeWecomRobotIds(value);
  if (!robotIds.length) return { ok: false, robotIds, message: `${label}必须明确选择至少一个接收群，未选择时不会发送。` };
  const enabledIds = enabledWecomRobotIds();
  const unavailable = robotIds.filter((id) => !enabledIds.has(id));
  if (unavailable.length) return { ok: false, robotIds, message: `${label}包含已停用或不存在的机器人，请重新选择接收群。` };
  return { ok: true, robotIds, message: "" };
}

function buildWecomNotificationPayload(input = {}) {
  const now = new Date().toISOString();
  const robots = (input.robots || [])
    .map((robot) => ({
      id: String(robot.id || wecomId("robot")),
      name: String(robot.name || "").trim(),
      webhookUrl: String(robot.webhookUrl || "").trim(),
      enabled: robot.enabled !== false,
      createdAt: robot.createdAt || now,
      updatedAt: robot.updatedAt || robot.createdAt || now,
      lastSentAt: robot.lastSentAt || "",
      lastError: robot.lastError || "",
    }))
    .filter((robot) => robot.name && robot.webhookUrl);
  const schedules = (input.schedules || [])
    .map((schedule) => ({
      id: String(schedule.id || wecomId("schedule")),
      name: String(schedule.name || "").trim(),
      robotIds: normalizeWecomRobotIds(schedule.robotIds),
      enabled: schedule.enabled !== false,
      mode: schedule.mode === "interval" ? "interval" : "daily",
      time: String(schedule.time || "09:00").trim(),
      intervalMinutes: Math.max(5, Math.min(1440, Number(schedule.intervalMinutes) || 60)),
      text: String(schedule.text || "").trim(),
      linkUrl: String(schedule.linkUrl || "").trim(),
      linkText: String(schedule.linkText || "查看详情").trim(),
      createdAt: schedule.createdAt || now,
      updatedAt: schedule.updatedAt || schedule.createdAt || now,
      lastSentAt: schedule.lastSentAt || "",
      lastRunKey: schedule.lastRunKey || "",
      lastError: schedule.lastError || "",
    }))
    .filter((schedule) => schedule.name && schedule.robotIds.length && schedule.text);
  const scenes = {
    stockupRequestSubmitted: {
      enabled: Boolean(input.scenes?.stockupRequestSubmitted?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.stockupRequestSubmitted?.robotIds),
      linkUrl: String(input.scenes?.stockupRequestSubmitted?.linkUrl || "#stockup-execution").trim(),
      extraText: String(input.scenes?.stockupRequestSubmitted?.extraText || "").trim(),
      lastSentAt: input.scenes?.stockupRequestSubmitted?.lastSentAt || "",
      lastError: input.scenes?.stockupRequestSubmitted?.lastError || "",
    },
    stockupRequestProgress: {
      enabled: Boolean(input.scenes?.stockupRequestProgress?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.stockupRequestProgress?.robotIds),
      linkUrl: String(input.scenes?.stockupRequestProgress?.linkUrl || "#stockup-execution").trim(),
      extraText: String(input.scenes?.stockupRequestProgress?.extraText || "").trim(),
      progressNodes: normalizeStockupProgressNodes(input.scenes?.stockupRequestProgress?.progressNodes),
      recentSignatures: Array.isArray(input.scenes?.stockupRequestProgress?.recentSignatures)
        ? input.scenes.stockupRequestProgress.recentSignatures.map(String).filter(Boolean).slice(-200)
        : [],
      lastSentAt: input.scenes?.stockupRequestProgress?.lastSentAt || "",
      lastError: input.scenes?.stockupRequestProgress?.lastError || "",
    },
    stockupRecommendation: {
      enabled: Boolean(input.scenes?.stockupRecommendation?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.stockupRecommendation?.robotIds),
      excludedWarehouseIds: normalizeWecomRobotIds(input.scenes?.stockupRecommendation?.excludedWarehouseIds),
      linkUrl: String(input.scenes?.stockupRecommendation?.linkUrl || "").trim(),
      extraText: String(input.scenes?.stockupRecommendation?.extraText || "").trim(),
      triggerMode: normalizeStockupTriggerMode(input.scenes?.stockupRecommendation?.triggerMode),
      scheduleTime: normalizeWecomDailyTime(input.scenes?.stockupRecommendation?.scheduleTime, "09:00"),
      lastSignature: input.scenes?.stockupRecommendation?.lastSignature || "",
      lastReportDate: input.scenes?.stockupRecommendation?.lastReportDate || "",
      lastItemKeys: Array.isArray(input.scenes?.stockupRecommendation?.lastItemKeys) ? input.scenes.stockupRecommendation.lastItemKeys.map(String).filter(Boolean) : [],
      lastSentAt: input.scenes?.stockupRecommendation?.lastSentAt || "",
      lastScheduleRunKey: input.scenes?.stockupRecommendation?.lastScheduleRunKey || "",
      lastScheduleAttemptAt: input.scenes?.stockupRecommendation?.lastScheduleAttemptAt || "",
      lastScheduleMessage: input.scenes?.stockupRecommendation?.lastScheduleMessage || "",
      lastError: input.scenes?.stockupRecommendation?.lastError || "",
    },
    inventorySnapshot: {
      enabled: Boolean(input.scenes?.inventorySnapshot?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.inventorySnapshot?.robotIds),
      linkUrl: String(input.scenes?.inventorySnapshot?.linkUrl || "").trim(),
      extraText: String(input.scenes?.inventorySnapshot?.extraText || "").trim(),
      lastSignature: input.scenes?.inventorySnapshot?.lastSignature || "",
      lastSentAt: input.scenes?.inventorySnapshot?.lastSentAt || "",
    },
    qualificationExpiry: {
      enabled: Boolean(input.scenes?.qualificationExpiry?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.qualificationExpiry?.robotIds),
      linkUrl: String(input.scenes?.qualificationExpiry?.linkUrl || "").trim(),
      extraText: String(input.scenes?.qualificationExpiry?.extraText || "").trim(),
      lastSignature: input.scenes?.qualificationExpiry?.lastSignature || "",
      lastSentAt: input.scenes?.qualificationExpiry?.lastSentAt || "",
    },
    afterSalesNew: {
      enabled: Boolean(input.scenes?.afterSalesNew?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.afterSalesNew?.robotIds),
      warehouseRobotIds: normalizeWarehouseRobotIds(input.scenes?.afterSalesNew?.warehouseRobotIds),
      linkUrl: String(input.scenes?.afterSalesNew?.linkUrl || "#after-sales").trim(),
      extraText: String(input.scenes?.afterSalesNew?.extraText || "").trim(),
      lastSentAt: input.scenes?.afterSalesNew?.lastSentAt || "",
    },
    afterSalesProgress: {
      enabled: Boolean(input.scenes?.afterSalesProgress?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.afterSalesProgress?.robotIds),
      linkUrl: String(input.scenes?.afterSalesProgress?.linkUrl || "#after-sales").trim(),
      extraText: String(input.scenes?.afterSalesProgress?.extraText || "").trim(),
      lastSentAt: input.scenes?.afterSalesProgress?.lastSentAt || "",
    },
    ozonFulfillmentFailure: {
      enabled: Boolean(input.scenes?.ozonFulfillmentFailure?.enabled),
      robotIds: normalizeWecomRobotIds(input.scenes?.ozonFulfillmentFailure?.robotIds),
      linkUrl: String(input.scenes?.ozonFulfillmentFailure?.linkUrl || "#ozon-orders").trim(),
      extraText: String(input.scenes?.ozonFulfillmentFailure?.extraText || "").trim(),
      lastSentAt: input.scenes?.ozonFulfillmentFailure?.lastSentAt || "",
    },
  };
  const projectTeams = normalizeWecomProjectTeams(input.projectTeams);
  return { ok: true, source: "local", updatedAt: input.updatedAt || now, robots, schedules, projectTeams, scenes };
}

function publicWecomNotificationPayload() {
  const payload = buildWecomNotificationPayload(cachedWecomNotifications);
  const { recentSignatures: _recentSignatures, ...stockupRequestProgress } = payload.scenes.stockupRequestProgress;
  return {
    ...payload,
    robots: payload.robots.map(({ webhookUrl, ...robot }) => ({ ...robot, webhookMasked: maskWebhook(webhookUrl) })),
    scenes: { ...payload.scenes, stockupRequestProgress },
  };
}

function absoluteNotificationLink(linkUrl, fallbackHash = "") {
  const raw = String(linkUrl || fallbackHash || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const origin = String(process.env.PUBLIC_APP_ORIGIN || "https://gyl.tongzhoukuajing.com").trim().replace(/\/+$/, "");
  if (raw.startsWith("#")) return `${origin}/${raw}`;
  return `${origin}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function notificationLinkLine(linkUrl, linkText = "查看详情") {
  const url = absoluteNotificationLink(linkUrl);
  if (!url) return "";
  return `\n[${String(linkText || "查看详情").trim()}](${url})`;
}

async function sendWecomRobotBody(robot, body) {
  if (!robot?.enabled) return { robotId: robot?.id, ok: false, skipped: true, message: "机器人已停用" };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  let response;
  try {
    response = await fetch(robot.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!response.ok || Number(data.errcode || 0) !== 0) {
    throw new Error(data.errmsg || data.message || text || `企业微信机器人推送失败 ${response.status}`);
  }
  return { robotId: robot.id, ok: true };
}

async function sendWecomRobot(robot, content, mentionUserIds = []) {
  return sendWecomRobotBody(robot, {
    msgtype: "markdown",
    markdown: { content: withWecomMentions(content, mentionUserIds) },
  });
}

async function sendWecomImageRobot(robot, buffer) {
  return sendWecomRobotBody(robot, buildWecomImageBody(buffer));
}

async function sendWecomNotification(robotIds, content, mentionUserIds = []) {
  const ids = new Set((robotIds || []).map(String).filter(Boolean));
  const robots = (cachedWecomNotifications.robots || []).filter((robot) => ids.has(robot.id) && robot.enabled);
  const results = await Promise.all(robots.map(async (robot) => {
    try {
      const result = await sendWecomRobot(robot, content, mentionUserIds);
      robot.lastSentAt = new Date().toISOString();
      robot.lastError = "";
      return result;
    } catch (error) {
      robot.lastError = error.message || "推送失败";
      return { robotId: robot.id, ok: false, message: robot.lastError };
    }
  }));
  cachedWecomNotifications.updatedAt = new Date().toISOString();
  saveWecomNotificationCache();
  return results;
}

async function sendWecomImageNotification(robotIds, buffer) {
  const ids = new Set((robotIds || []).map(String).filter(Boolean));
  const robots = (cachedWecomNotifications.robots || []).filter((robot) => ids.has(robot.id) && robot.enabled);
  const results = await Promise.all(robots.map(async (robot) => {
    try {
      const result = await sendWecomImageRobot(robot, buffer);
      robot.lastSentAt = new Date().toISOString();
      robot.lastError = "";
      return result;
    } catch (error) {
      robot.lastError = error.message || "图片推送失败";
      return { robotId: robot.id, ok: false, message: robot.lastError };
    }
  }));
  cachedWecomNotifications.updatedAt = new Date().toISOString();
  saveWecomNotificationCache();
  return results;
}

async function notifyStockupRequestSubmitted(request, payload = {}, auth = {}, origin = "") {
  void payload;
  void auth;
  const scene = cachedWecomNotifications.scenes?.stockupRequestSubmitted;
  const delivery = resolveStockupSceneDelivery(scene);
  if (!delivery.shouldSend) {
    return {
      status: "skipped",
      message: delivery.reason === "recipients_missing"
        ? "新备货需求提交通知未配置明确接收群，本次未发送。"
        : "新备货需求提交通知未启用，本次未发送。",
    };
  }
  const recipientCheck = validateExplicitWecomRecipients(delivery.robotIds, "新备货需求提交");
  if (!recipientCheck.ok) return { status: "skipped", message: recipientCheck.message };
  const content = buildStockupRequestSubmittedMarkdown(request, {
    requestOrigin: origin,
    linkUrl: scene.linkUrl,
    extraText: scene.extraText,
  });
  const results = await sendWecomNotification(recipientCheck.robotIds, content);
  const delivered = results.filter((item) => item.ok).length;
  const failed = Math.max(0, recipientCheck.robotIds.length - delivered);
  scene.lastSentAt = delivered ? new Date().toISOString() : scene.lastSentAt;
  scene.lastError = failed ? `有 ${failed} 个接收群发送失败。` : "";
  saveWecomNotificationCache();
  if (!delivered) return { status: "failed", delivered, failed, message: "新备货需求接收群不可用或推送失败，请检查独立场景配置。" };
  return {
    status: failed ? "partial" : "sent",
    delivered,
    failed,
    message: failed ? `已发送到 ${delivered} 个接收群，另有 ${failed} 个失败。` : "已通知备货需求接单群。",
  };
}

async function notifyStockupRequestProgress(request, event = {}, auth = {}, origin = "") {
  const scene = cachedWecomNotifications.scenes?.stockupRequestProgress;
  const delivery = resolveStockupSceneDelivery(scene, event.node);
  if (!delivery.shouldSend) {
    const messages = {
      disabled: "备货需求进度通知未启用，本次未发送。",
      recipients_missing: "备货需求进度通知未配置明确接收群，本次未发送。",
      node_disabled: "当前进度节点未配置推送，本次未发送。",
    };
    return { status: "skipped", message: messages[delivery.reason] || "当前进度不需要推送。" };
  }
  const recipientCheck = validateExplicitWecomRecipients(delivery.robotIds, "备货需求进度");
  if (!recipientCheck.ok) return { status: "skipped", message: recipientCheck.message };
  const signature = [request?.id, event.node, event.reference || request?.updatedAt || ""].map(String).join(":");
  const recentSignatures = new Set(scene.recentSignatures || []);
  if (recentSignatures.has(signature)) return { status: "deduplicated", message: "相同进度已通知，本次不重复发送。" };
  const content = buildStockupRequestProgressMarkdown(request, {
    ...event,
    actorName: event.actorName || auth?.user?.displayName || auth?.user?.username || "",
  }, {
    requestOrigin: origin,
    linkUrl: scene.linkUrl,
    extraText: scene.extraText,
  });
  const results = await sendWecomNotification(recipientCheck.robotIds, content);
  const delivered = results.filter((item) => item.ok).length;
  const failed = Math.max(0, recipientCheck.robotIds.length - delivered);
  if (delivered) scene.recentSignatures = [...recentSignatures, signature].slice(-200);
  scene.lastSentAt = delivered ? new Date().toISOString() : scene.lastSentAt;
  scene.lastError = failed ? `有 ${failed} 个接收群发送失败。` : "";
  saveWecomNotificationCache();
  if (!delivered) return { status: "failed", delivered, failed, message: "备货需求进度接收群不可用或推送失败。" };
  return {
    status: failed ? "partial" : "sent",
    delivered,
    failed,
    message: failed ? `已发送到 ${delivered} 个接收群，另有 ${failed} 个失败。` : "备货需求进度已通知运营群。",
  };
}

const ozonFailureNotificationDedupe = new Map();

async function notifyOzonFulfillmentFailure({ store = {}, order = {}, stage = "", error = "", code = "" } = {}) {
  const scene = cachedWecomNotifications.scenes?.ozonFulfillmentFailure;
  if (!scene?.enabled) return { status: "skipped", message: "Ozon 自动履约异常通知未启用" };
  const recipientCheck = validateExplicitWecomRecipients(scene.robotIds, "Ozon 自动履约异常通知");
  if (!recipientCheck.ok) return { status: "skipped", message: recipientCheck.message };

  const key = [store.id, order.postingNumber, stage || "unknown"].map((value) => String(value || "").trim()).join("::");
  const now = Date.now();
  const lastSentAt = ozonFailureNotificationDedupe.get(key) || 0;
  if (lastSentAt && now - lastSentAt < 24 * 60 * 60 * 1000) return { status: "deduplicated" };
  ozonFailureNotificationDedupe.set(key, now);
  for (const [dedupeKey, sentAt] of ozonFailureNotificationDedupe) {
    if (now - sentAt > 24 * 60 * 60 * 1000) ozonFailureNotificationDedupe.delete(dedupeKey);
  }

  const content = [
    "### Ozon 自动履约异常",
    `> 店铺：${String(store.name || store.id || "未知店铺")}`,
    `> 订单：${String(order.postingNumber || "未知")}`,
    `> 阶段：${String(stage || "unknown")}`,
    `> 错误：${String(error || "自动履约失败")}`,
    code ? `> 错误码：${String(code)}` : "",
    order.fulfillment?.nextRetryAt ? `> 下次重试：${String(order.fulfillment.nextRetryAt)}` : "> 处理方式：请在中台异常队列检查后手动重试",
    scene.extraText ? String(scene.extraText) : "",
    notificationLinkLine(scene.linkUrl || "#ozon-orders", "查看 Ozon 异常订单"),
  ].filter(Boolean).join("\n");
  const results = await sendWecomNotification(recipientCheck.robotIds, content);
  return notificationOutcome(results, true);
}

const afterSalesStatusLabels = Object.freeze({
  pending_warehouse: "待仓库接单",
  processing: "仓库已受理",
  awaiting_reshipment: "待补发",
  rejected: "仓库已驳回，待运营修改",
  shipped: "补发已发出",
  completed: "已完结",
  cancelled: "已作废",
});

function notificationOutcome(results = [], configured = true) {
  if (!configured || !results.length) return { status: "skipped", robotCount: 0, failedCount: 0, message: "场景通知未启用，或接收群机器人已停用/未配置" };
  const failed = results.filter((result) => !result.ok);
  return {
    status: results.some((result) => result.ok) ? "sent" : "failed",
    robotCount: results.length,
    failedCount: failed.length,
    message: failed.map((result) => result.message).filter(Boolean).join("；"),
  };
}

async function notifyAfterSalesCreated(ticket, requestOrigin, eventType = "created") {
  const scene = cachedWecomNotifications.scenes?.afterSalesNew;
  const robotIds = scene?.enabled ? notificationRobotIds(scene, ticket.warehouseId) : [];
  const configured = Boolean(scene?.enabled && robotIds.length);
  const markdown = eventType === "remind"
    ? buildAfterSalesReminderMarkdown(ticket, {
      statusLabel: afterSalesStatusLabels[ticket.status] || ticket.status,
      linkUrl: scene?.linkUrl,
      extraText: scene?.extraText,
      requestOrigin,
    })
    : eventType === "activate"
    ? buildAfterSalesActivatedMarkdown(ticket, {
      statusLabel: afterSalesStatusLabels[ticket.status] || ticket.status,
      linkUrl: scene?.linkUrl,
      extraText: scene?.extraText,
      requestOrigin,
    })
    : buildAfterSalesCreatedMarkdown(ticket, {
      linkUrl: scene?.linkUrl,
      extraText: scene?.extraText,
      requestOrigin,
    });
  const results = configured
    ? await sendWecomNotification(robotIds, markdown)
    : [];
  if (results.some((result) => result.ok)) {
    scene.lastSentAt = new Date().toISOString();
    saveWecomNotificationCache();
  }
  return notificationOutcome(results, configured);
}

async function notifyAfterSalesProgress(ticket, requestOrigin) {
  const scene = cachedWecomNotifications.scenes?.afterSalesProgress;
  const route = resolveProgressNotificationRoute({
    ticket,
    projectTeams: cachedWecomNotifications.projectTeams,
    globalRobotIds: scene?.enabled ? scene.robotIds : [],
  });
  const configured = Boolean(scene?.enabled && route.robotIds.length);
  const markdown = buildAfterSalesProgressMarkdown(ticket, {
      statusLabel: afterSalesStatusLabels[ticket.status] || ticket.status,
      linkUrl: scene?.linkUrl,
      extraText: scene?.extraText,
      requestOrigin,
    });
  let results = configured ? await sendWecomNotification(route.robotIds, markdown, route.mentionUserIds) : [];
  let fallback = route.fallback;
  let routeLabel = route.routeLabel;
  if (scene?.enabled && !route.fallback && !results.some((result) => result.ok)) {
    const fallbackRobotIds = (scene.robotIds || []).filter((id) => !route.robotIds.includes(id));
    if (fallbackRobotIds.length) {
      results = [...results, ...await sendWecomNotification(fallbackRobotIds, markdown, route.mentionUserIds)];
      fallback = true;
      routeLabel = `${route.routeLabel}发送失败，已回退全局运营群`;
    }
  }
  if (results.some((result) => result.ok)) {
    scene.lastSentAt = new Date().toISOString();
    saveWecomNotificationCache();
  }
  return {
    ...notificationOutcome(results, configured || results.length > 0),
    routeLabel,
    teamId: route.teamId,
    fallback,
    mentionedCount: route.mentionUserIds.length,
  };
}

async function deliverAfterSalesNotification(ticket, eventType, requestOrigin) {
  const warehouseTarget = ["created", "resubmit", "remind"].includes(eventType)
    || (eventType === "activate" && ticket.status !== "rejected");
  const send = warehouseTarget ? notifyAfterSalesCreated : notifyAfterSalesProgress;
  try {
    const outcome = await send(ticket, requestOrigin, eventType);
    afterSalesService.recordNotification(ticket.id, {
      eventType,
      target: warehouseTarget ? "warehouse" : "operations",
      ...outcome,
    });
    return outcome;
  } catch (error) {
    const outcome = {
      status: "failed",
      robotCount: 0,
      failedCount: 1,
      message: error?.message || "企业微信通知发送失败",
    };
    afterSalesService.recordNotification(ticket.id, {
      eventType,
      target: warehouseTarget ? "warehouse" : "operations",
      ...outcome,
    });
    return outcome;
  }
}

const warehouseTicketStatusLabels = Object.freeze({
  pending_warehouse: "待仓库受理",
  processing: "仓库处理中",
  resolved: "已解决",
  cancelled: "已取消",
});

async function notifyWarehouseTicket(ticket, eventType, origin) {
  const created = eventType === "created";
  const reminder = eventType === "remind";
  const warehouseTarget = created || reminder;
  const scene = cachedWecomNotifications.scenes?.[warehouseTarget ? "afterSalesNew" : "afterSalesProgress"];
  const markdown = reminder
    ? buildWarehouseTicketReminderMarkdown(ticket, { statusLabel: warehouseTicketStatusLabels[ticket.status] || ticket.status, linkUrl: scene?.linkUrl, extraText: scene?.extraText, requestOrigin: origin })
    : created
    ? buildWarehouseTicketCreatedMarkdown(ticket, { linkUrl: scene?.linkUrl, extraText: scene?.extraText, requestOrigin: origin })
    : buildWarehouseTicketProgressMarkdown(ticket, { statusLabel: warehouseTicketStatusLabels[ticket.status] || ticket.status, linkUrl: scene?.linkUrl, extraText: scene?.extraText, requestOrigin: origin });
  if (warehouseTarget) {
    const robotIds = scene?.enabled ? notificationRobotIds(scene, ticket.warehouseId) : [];
    const configured = Boolean(scene?.enabled && robotIds.length);
    const results = configured ? await sendWecomNotification(robotIds, markdown) : [];
    if (results.some((result) => result.ok)) {
      scene.lastSentAt = new Date().toISOString();
      saveWecomNotificationCache();
    }
    return { ...notificationOutcome(results, configured), routeLabel: "处理仓库群", teamId: "", fallback: false, mentionedCount: 0 };
  }
  const route = resolveProgressNotificationRoute({
    ticket,
    projectTeams: cachedWecomNotifications.projectTeams,
    globalRobotIds: scene?.enabled ? scene.robotIds : [],
  });
  const configured = Boolean(scene?.enabled && route.robotIds.length);
  let results = configured ? await sendWecomNotification(route.robotIds, markdown, route.mentionUserIds) : [];
  let fallback = route.fallback;
  let routeLabel = route.routeLabel;
  if (scene?.enabled && !route.fallback && !results.some((result) => result.ok)) {
    const fallbackRobotIds = (scene.robotIds || []).filter((id) => !route.robotIds.includes(id));
    if (fallbackRobotIds.length) {
      results = [...results, ...await sendWecomNotification(fallbackRobotIds, markdown, route.mentionUserIds)];
      fallback = true;
      routeLabel = `${route.routeLabel}发送失败，已回退全局运营群`;
    }
  }
  if (results.some((result) => result.ok)) {
    scene.lastSentAt = new Date().toISOString();
    saveWecomNotificationCache();
  }
  return {
    ...notificationOutcome(results, configured || results.length > 0),
    routeLabel,
    teamId: route.teamId,
    fallback,
    mentionedCount: route.mentionUserIds.length,
  };
}

async function deliverWarehouseTicketNotification(ticket, eventType, origin) {
  const target = ["created", "remind"].includes(eventType) ? "warehouse" : "operations";
  try {
    const outcome = await notifyWarehouseTicket(ticket, eventType, origin);
    warehouseTicketService.recordNotification(ticket.id, { eventType, target, ...outcome });
    return outcome;
  } catch (error) {
    const outcome = { status: "failed", robotCount: 0, failedCount: 1, message: error?.message || "企业微信通知发送失败" };
    warehouseTicketService.recordNotification(ticket.id, { eventType, target, ...outcome });
    return outcome;
  }
}

function stockupSignature(payload) {
  const items = (payload.recommendations || []).map((item) => `${item.sku}:${item.replenishQty}:${item.netReplenishQty}`).sort();
  return items.join("|");
}

async function notifyStockupRecommendationLegacy(payload, reason = "refresh") {
  const scene = cachedWecomNotifications.scenes?.stockupRecommendation;
  if (!scene?.enabled || !scene.robotIds?.length) return;
  const signature = stockupSignature(payload);
  if (!signature || scene.lastSignature === signature) return;
  scene.lastSignature = signature;
  scene.lastSentAt = new Date().toISOString();
  const topItems = (payload.recommendations || []).slice(0, 8).map((item, index) => `${index + 1}. ${item.sku} ${item.name || ""}：建议 ${item.replenishQty}${item.unit || ""}，净建议 ${item.netReplenishQty}${item.unit || ""}`).join("\n");
  const content = [
    "### 备货建议提醒",
    `发现 ${payload.counts?.recommendations || 0} 个 SKU 需要关注备货，净建议备货 ${payload.counts?.netRecommendedQty || 0} 件。`,
    scene.extraText,
    topItems,
    notificationLinkLine(scene.linkUrl, "查看备货中心"),
  ].filter(Boolean).join("\n\n");
  await sendWecomNotification(scene.robotIds, content);
}

function stockupMarkdownItem(item, index) {
  const daysCover = item.daysCover === null || item.daysCover === undefined ? "∞" : `${numberOrZero(item.daysCover).toFixed(1)} 天`;
  return [
    `**${index + 1}. ${item.sku || item.countrySku || item.id}｜${item.name || "未命名产品"}**`,
    `> 国家：${item.country || "-"}｜状态：${item.status || "-"}`,
    `> 动销：7天 ${numberOrZero(item.sales7)} / 30天 ${numberOrZero(item.sales30)} / 90天 ${numberOrZero(item.sales90)}，30天日均 ${numberOrZero(item.avgDaily30).toFixed(2)}`,
    `> 库存：可售 ${numberOrZero(item.availableQty)}，在途 ${numberOrZero(item.inTransitQty)}，预估可售 ${daysCover}`,
    `> 建议备货：${numberOrZero(item.replenishQty)}${item.unit || ""}，净建议 ${numberOrZero(item.netReplenishQty)}${item.unit || ""}`,
  ].join("\n");
}

async function notifyStockupRecommendation(payload, reason = "refresh", options = {}) {
  const scene = cachedWecomNotifications.scenes?.stockupRecommendation;
  const force = options.force === true;
  if (!scene?.enabled) return [];
  if (!force && scene.triggerMode === "daily") return [];
  const robotIds = normalizeWecomRobotIds(scene.robotIds);
  if (!robotIds.length) return [];
  const signature = stockupSignature(payload);
  const reportDate = dateKeyInTimezone(new Date(), inventorySnapshotTimezone);
  if (!signature || (!force && scene.lastSignature === signature)) return [];
  const currentKeys = (payload.recommendations || []).map((item) => item.recommendationKey || stockupRecommendationKey(item)).filter(Boolean);
  const previousKeys = new Set(scene.lastItemKeys || []);
  const newItems = (payload.recommendations || []).filter((item) => !previousKeys.has(item.recommendationKey || stockupRecommendationKey(item)));
  if (!force && !newItems.length && previousKeys.size) {
    scene.lastSignature = signature;
    scene.lastItemKeys = currentKeys;
    saveWecomNotificationCache();
    return [];
  }
  const visibleItems = (force ? payload.recommendations || [] : (newItems.length ? newItems : payload.recommendations || [])).slice(0, 8);
  const fallbackContent = [
    force ? "### 定时备货预警" : "### 备货建议提醒",
    force
      ? `当前 ${payload.counts?.recommendations || 0} 个 SKU 需要关注备货，净建议备货 ${payload.counts?.netRecommendedQty || 0} 件。`
      : `新增 ${newItems.length || visibleItems.length} 个 SKU 需要关注备货，当前净建议备货 ${payload.counts?.netRecommendedQty || 0} 件。`,
    scene.extraText,
    visibleItems.map(stockupMarkdownItem).join("\n\n"),
    notificationLinkLine(scene.linkUrl, "查看备货中心"),
  ].filter(Boolean).join("\n\n");
  const linkUrl = absoluteNotificationLink(scene.linkUrl, "#stockup-recommendations");
  let results = [];
  try {
    const report = await renderStockupWarningReport(payload);
    if (report.thumbnailFallbackReason) console.warn(`[wecom] stockup warning thumbnails omitted: ${report.thumbnailFallbackReason}`);
    const imageResults = await sendWecomImageNotification(robotIds, report.buffer);
    const linkContent = buildStockupWarningLinkMarkdown(report.model, {
      linkUrl,
      extraText: scene.extraText,
    });
    const imageSuccessRobotIds = imageResults.filter((item) => item.ok).map((item) => item.robotId);
    const imageFailedRobotIds = imageResults.filter((item) => !item.ok).map((item) => item.robotId);
    const linkResults = imageSuccessRobotIds.length ? await sendWecomNotification(imageSuccessRobotIds, linkContent) : [];
    const fallbackResults = imageFailedRobotIds.length ? await sendWecomNotification(imageFailedRobotIds, fallbackContent) : [];
    results = [...imageResults, ...linkResults, ...fallbackResults];
  } catch (error) {
    console.error("[wecom] stockup warning image fallback", error);
    results = await sendWecomNotification(robotIds, fallbackContent);
  }
  if (results.some((item) => item.ok)) {
    const currentScene = cachedWecomNotifications.scenes?.stockupRecommendation || scene;
    if (!force) {
      currentScene.lastSignature = signature;
      currentScene.lastItemKeys = currentKeys;
    }
    currentScene.lastReportDate = reportDate;
    currentScene.lastSentAt = new Date().toISOString();
  }
  saveWecomNotificationCache();
  return results;
}

async function notifyInventorySnapshot(snapshot) {
  const scene = cachedWecomNotifications.scenes?.inventorySnapshot;
  if (!scene?.enabled || !scene.robotIds?.length || !snapshot) return;
  const signature = `${snapshot.date}:${snapshot.capturedAt}:${snapshot.rowCount}`;
  if (scene.lastSignature === signature) return;
  scene.lastSignature = signature;
  scene.lastSentAt = new Date().toISOString();
  const content = [
    "### 库存快照提醒",
    `库存快照已生成：${snapshot.date}`,
    `仓库 ${snapshot.warehouseCount || 0} 个，SKU ${snapshot.skuCount || 0} 个，可售库存 ${snapshot.totals?.availableQty || 0}，总库存 ${snapshot.totals?.totalQty || 0}。`,
    scene.extraText,
    notificationLinkLine(scene.linkUrl, "查看库存快照"),
  ].filter(Boolean).join("\n\n");
  await sendWecomNotification(scene.robotIds, content);
}

function qualificationExpiryRows(payload, thresholdDays = 30) {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  return (payload?.qualifications || [])
    .map((item) => {
      const time = item.expiryDate ? new Date(item.expiryDate).getTime() : NaN;
      if (!Number.isFinite(time)) return null;
      const daysLeft = Math.ceil((time - now) / dayMs);
      if (daysLeft > thresholdDays) return null;
      return {
        ...item,
        daysLeft,
        urgency: daysLeft < 0 ? "expired" : "expiring",
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

function qualificationExpirySignature(rows) {
  return rows.map((item) => `${item.id}:${item.expiryDate}:${item.daysLeft < 0 ? "expired" : "expiring"}`).join("|");
}

function qualificationExpiryMarkdownItem(item, index) {
  const status = item.daysLeft < 0 ? `已过期 ${Math.abs(item.daysLeft)} 天` : `${item.daysLeft} 天后到期`;
  return [
    `**${index + 1}. ${item.sku || "-"}｜${item.qualificationName || item.productName || "未命名资质"}**`,
    `> 市场：${item.market || "-"}｜类别：${item.qualificationCategory || "-"}`,
    `> 到期日：${item.expiryDate ? item.expiryDate.slice(0, 10) : "-"}｜状态：${status}`,
  ].join("\n");
}

async function notifyQualificationExpiry(payload, reason = "refresh") {
  const scene = cachedWecomNotifications.scenes?.qualificationExpiry;
  if (!scene?.enabled) return;
  const robotIds = normalizeWecomRobotIds(scene.robotIds);
  if (!robotIds.length) return;
  const rows = qualificationExpiryRows(payload, 30);
  if (!rows.length) return;
  const signature = qualificationExpirySignature(rows);
  if (!signature || scene.lastSignature === signature) return;
  scene.lastSignature = signature;
  scene.lastSentAt = new Date().toISOString();
  const expiredCount = rows.filter((item) => item.daysLeft < 0).length;
  const expiringCount = rows.length - expiredCount;
  const content = [
    "### 资质过期提醒",
    `发现 ${expiredCount} 条已过期资质、${expiringCount} 条 30 天内到期资质。`,
    scene.extraText,
    rows.slice(0, 10).map(qualificationExpiryMarkdownItem).join("\n\n"),
    notificationLinkLine(scene.linkUrl, "查看资质库"),
  ].filter(Boolean).join("\n\n");
  await sendWecomNotification(robotIds, content);
}

function wecomNumber(value) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(numberOrZero(value));
}

function wecomDateTime(value) {
  if (!value) return "未同步";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: inventorySnapshotTimezone,
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function buildOperatingSummaryMarkdown(options = {}) {
  const summary = buildDashboardSummary(directAuth);
  const stockup = buildCurrentStockupPayload({ notify: false, reason: "operating_summary" });
  const counts = summary.counts || {};
  const sales = counts.salesAmount90Display;
  const salesText = sales?.amountsByCurrency?.map(({ currency, amount }) =>
    `${currency} ${amount.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`).join(" / ") || "待核对";
  const stockupCounts = stockup.counts || {};
  const failedWarehouses = summary.sync?.failedWarehouses || [];
  const diagnosticIssues = (summary.movementDiagnostics || []).filter((item) => !item.ok || item.failed || item.running);
  const acceptedWithoutPlan = Math.max(0, numberOrZero(stockupCounts.acceptedRecommendations) - numberOrZero(stockupCounts.openStockupPlans));
  const actionLines = [
    failedWarehouses.length ? `- 订单同步失败：${wecomNumber(failedWarehouses.length)} 个仓库，请先查看动销监控的同步任务。` : "",
    diagnosticIssues.length ? `- 动销诊断异常：${wecomNumber(diagnosticIssues.length)} 个仓库需要核对订单、库存或 SKU 匹配。` : "",
    numberOrZero(stockupCounts.recommendations) ? `- 备货建议：${wecomNumber(stockupCounts.recommendations)} 个 SKU，净建议 ${wecomNumber(stockupCounts.netRecommendedQty)}。` : "",
    acceptedWithoutPlan ? `- 已采纳待建计划：${wecomNumber(acceptedWithoutPlan)} 条，需要补齐采购/委外计划。` : "",
    numberOrZero(counts.warehouseOnlySku) ? `- 仓库未建档 SKU：${wecomNumber(counts.warehouseOnlySku)} 个，请在 SKU 治理入口补档。` : "",
  ].filter(Boolean);
  return [
    "### 同舟今日经营摘要",
    `生成时间：${wecomDateTime(new Date().toISOString())}`,
    String(options.extraText || "").trim(),
    [
      "**核心指标**",
      `- 可售库存：${wecomNumber(counts.totalInventory)}`,
      `- 今日出库明细：${wecomNumber(counts.todayOrders)} 行`,
      `- 90 天出库明细：${wecomNumber(counts.orderCount90)}，销售金额 ${salesText}${sales?.excludedLines ? `（${sales.excludedLines} 行未纳入）` : ""}`,
      `- 动销风险 SKU：${wecomNumber(counts.riskSku)}（缺货 ${wecomNumber(counts.stockout)} / 补货 ${wecomNumber(counts.replenish)} / 慢销 ${wecomNumber(counts.slow)} / 滞销 ${wecomNumber(counts.stagnant)}）`,
    ].join("\n"),
    [
      "**备货与库存**",
      `- 当前备货建议：${wecomNumber(stockupCounts.recommendations)} 个 SKU，净建议 ${wecomNumber(stockupCounts.netRecommendedQty)}`,
      `- 未完成备货计划：${wecomNumber(stockupCounts.openStockupPlans)} 个，计划数量 ${wecomNumber(stockupCounts.plannedQty)}`,
      `- WMS 待入库：${wecomNumber(stockupCounts.inboundOrders)} 单，待入库数量 ${wecomNumber(stockupCounts.pendingInboundQty)}`,
      `- 仓库有库存但产品未建档：${wecomNumber(counts.warehouseOnlySku)} 个 SKU`,
    ].join("\n"),
    [
      "**同步状态**",
      `- 产品目录：${wecomDateTime(summary.sync?.productsSyncedAt)}`,
      `- 仓库库存：${wecomDateTime(summary.sync?.inventorySyncedAt)}`,
      `- 出库订单：${wecomDateTime(summary.sync?.orderSyncedAt)}`,
    ].join("\n"),
    ["**需要处理**", ...(actionLines.length ? actionLines : ["- 暂无阻断项，建议继续巡检备货建议和同步健康度。"])].join("\n"),
    notificationLinkLine(options.linkUrl || "#dashboard", options.linkText || "查看经营总览"),
  ].filter(Boolean).join("\n\n");
}

function scheduleRunKey(schedule, now = new Date()) {
  const date = dateKeyInTimezone(now);
  const minute = minutesInTimezone(now);
  if (schedule.mode === "interval") {
    return `${date}-${Math.floor(minute / Math.max(5, Number(schedule.intervalMinutes) || 60))}`;
  }
  return `${date}-${schedule.time || "09:00"}`;
}

function shouldRunSchedule(schedule, now = new Date()) {
  if (!schedule.enabled) return false;
  const minute = minutesInTimezone(now);
  if (schedule.mode === "interval") return schedule.lastRunKey !== scheduleRunKey(schedule, now);
  const [hourText, minuteText] = String(schedule.time || "09:00").split(":");
  const target = (Number(hourText) || 0) * 60 + (Number(minuteText) || 0);
  return minute >= target && minute < target + 2 && schedule.lastRunKey !== scheduleRunKey(schedule, now);
}

function stockupSceneScheduleRunKey(scene, now = new Date()) {
  return `${dateKeyInTimezone(now)}-${normalizeWecomDailyTime(scene?.scheduleTime, "09:00")}`;
}

function shouldRunStockupSceneSchedule(scene, now = new Date()) {
  const minute = minutesInTimezone(now);
  const [hourText, minuteText] = normalizeWecomDailyTime(scene?.scheduleTime, "09:00").split(":");
  const target = Number(hourText) * 60 + Number(minuteText);
  return shouldRunStockupDailySchedule({
    enabled: scene?.enabled,
    triggerMode: scene?.triggerMode,
    recipientCount: normalizeWecomRobotIds(scene?.robotIds).length,
    currentMinute: minute,
    targetMinute: target,
    currentRunKey: stockupSceneScheduleRunKey(scene, now),
    lastRunKey: scene?.lastScheduleRunKey,
    lastAttemptAt: scene?.lastScheduleAttemptAt,
    nowMs: now.getTime(),
  });
}

async function runScheduledStockupScene(now = new Date()) {
  const scene = cachedWecomNotifications.scenes?.stockupRecommendation;
  if (!shouldRunStockupSceneSchedule(scene, now)) return;
  const runKey = stockupSceneScheduleRunKey(scene, now);
  scene.lastScheduleAttemptAt = now.toISOString();
  scene.lastScheduleMessage = "正在生成并推送备货预警长图。";
  scene.lastError = "";
  const recipientCheck = validateExplicitWecomRecipients(scene.robotIds, "备货预警定时推送");
  if (!recipientCheck.ok) {
    scene.lastError = recipientCheck.message;
    scene.lastScheduleMessage = "接收群配置不可用，本次未发送。";
    return;
  }
  const payload = buildCurrentStockupPayload({ notify: false, reason: "wecom_scheduled_stockup" });
  if (!(payload.recommendations || []).length) {
    scene.lastScheduleRunKey = runKey;
    scene.lastScheduleMessage = "本次已检查，当前没有需要推送的备货预警。";
    return;
  }
  try {
    const results = await notifyStockupRecommendation(payload, "scheduled", { force: true });
    const succeeded = (results || []).filter((item) => item.ok);
    const failed = (results || []).filter((item) => !item.ok);
    const currentScene = cachedWecomNotifications.scenes?.stockupRecommendation || scene;
    if (succeeded.length) {
      currentScene.lastScheduleRunKey = runKey;
      currentScene.lastScheduleMessage = `已完成当天定时推送，共 ${succeeded.length} 个发送步骤成功。`;
      currentScene.lastError = failed.length ? failed.map((item) => item.message).filter(Boolean).join("；") : "";
      return;
    }
    currentScene.lastError = failed.map((item) => item.message).filter(Boolean).join("；") || "企业微信未返回成功结果。";
    currentScene.lastScheduleMessage = "本次推送失败，系统将在 10 分钟后自动重试。";
  } catch (error) {
    const currentScene = cachedWecomNotifications.scenes?.stockupRecommendation || scene;
    currentScene.lastError = error?.message || "备货预警长图定时推送失败。";
    currentScene.lastScheduleMessage = "本次推送失败，系统将在 10 分钟后自动重试。";
  }
}

async function runWecomSchedules() {
  if (wecomScheduleRunning) return;
  wecomScheduleRunning = true;
  try {
    const schedules = cachedWecomNotifications.schedules || [];
    for (const schedule of schedules) {
      if (!shouldRunSchedule(schedule)) continue;
      schedule.lastRunKey = scheduleRunKey(schedule);
      schedule.lastSentAt = new Date().toISOString();
      const content = [
        `### ${schedule.name}`,
        schedule.text,
        notificationLinkLine(schedule.linkUrl, schedule.linkText),
      ].filter(Boolean).join("\n\n");
      const results = await sendWecomNotification(schedule.robotIds, content);
      const failed = results.filter((item) => !item.ok);
      schedule.lastError = failed.length ? failed.map((item) => item.message).filter(Boolean).join("; ") : "";
    }
    await runScheduledStockupScene();
    cachedWecomNotifications.updatedAt = new Date().toISOString();
    saveWecomNotificationCache();
  } finally {
    wecomScheduleRunning = false;
  }
}

function buildQuickNavPayload(categories) {
  const normalizedCategories = (categories || [])
    .map((category) => ({
      id: String(category.id || quickNavId("cat")),
      name: String(category.name || "").trim(),
      description: String(category.description || "").trim(),
      sortOrder: numberOrZero(category.sortOrder),
      createdAt: category.createdAt || new Date().toISOString(),
      updatedAt: category.updatedAt || category.createdAt || new Date().toISOString(),
      links: (category.links || [])
        .map((link) => ({
          id: String(link.id || quickNavId("link")),
          categoryId: String(link.categoryId || category.id || ""),
          title: String(link.title || "").trim(),
          url: String(link.url || "").trim(),
          description: String(link.description || "").trim(),
          sortOrder: numberOrZero(link.sortOrder),
          createdAt: link.createdAt || new Date().toISOString(),
          updatedAt: link.updatedAt || link.createdAt || new Date().toISOString(),
        }))
        .filter((link) => link.title && link.url)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.title.localeCompare(right.title, "zh-CN")),
    }))
    .filter((category) => category.name)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, "zh-CN"));

  return {
    ok: true,
    source: "local",
    updatedAt: new Date().toISOString(),
    counts: {
      categories: normalizedCategories.length,
      links: normalizedCategories.reduce((sum, category) => sum + category.links.length, 0),
    },
    categories: normalizedCategories,
  };
}

function normalizeQuickNavUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const parsed = new URL(withProtocol);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("快捷方式仅支持 http 或 https 链接。");
  return parsed.toString();
}

function buildAiConfig(input) {
  return {
    ok: true,
    source: "local",
    updatedAt: input.updatedAt || "",
    provider: "agnes",
    baseUrl: String(input.baseUrl || process.env.AGNES_AI_BASE_URL || "https://apihub.agnes-ai.com/v1").replace(/\/$/, ""),
    apiKey: String(input.apiKey || process.env.AGNES_AI_API_KEY || ""),
    models: {
      text: String(input.models?.text || process.env.AGNES_TEXT_MODEL || "agnes-2.0-flash"),
      image: String(input.models?.image || process.env.AGNES_IMAGE_MODEL || "agnes-image-2.1-flash"),
      video: String(input.models?.video || process.env.AGNES_VIDEO_MODEL || "agnes-video-v2.0"),
    },
  };
}

function saveAiConfigCache() {
  cachedAiConfig = buildAiConfig({ ...cachedAiConfig, updatedAt: new Date().toISOString() });
  saveJsonCache(aiConfigCachePath, cachedAiConfig);
}

function maskedSecret(value) {
  const secret = String(value || "");
  if (!secret) return "";
  if (secret.length <= 8) return `${secret.slice(0, 2)}****`;
  return `${secret.slice(0, 4)}****${secret.slice(-4)}`;
}

function publicAiConfigPayload() {
  return {
    ok: true,
    provider: cachedAiConfig.provider,
    baseUrl: cachedAiConfig.baseUrl,
    updatedAt: cachedAiConfig.updatedAt || "",
    configured: Boolean(cachedAiConfig.apiKey),
    apiKeyMasked: maskedSecret(cachedAiConfig.apiKey),
    models: cachedAiConfig.models,
  };
}

async function requestAgnes(path, payload, options = {}) {
  if (!cachedAiConfig.apiKey) {
    throw new Error("同舟AI 尚未配置 API Key。");
  }

  const response = await fetch(`${cachedAiConfig.baseUrl}${path}`, {
    method: options.method || "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cachedAiConfig.apiKey}`,
    },
    body: options.method === "GET" ? undefined : JSON.stringify(payload || {}),
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : { text: await response.text() };
  if (!response.ok) {
    const message = data?.error?.message || data?.message || data?.text || "同舟AI 请求失败。";
    throw new Error(message);
  }
  return data;
}

async function requestAgnesStream(path, payload) {
  if (!cachedAiConfig.apiKey) {
    throw new Error("同舟AI 尚未配置 API Key。");
  }

  const response = await fetch(`${cachedAiConfig.baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cachedAiConfig.apiKey}`,
    },
    body: JSON.stringify(payload || {}),
  });
  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await response.json() : { text: await response.text() };
    const message = data?.error?.message || data?.message || data?.text || "同舟AI 请求失败。";
    throw new Error(message);
  }
  return response;
}

function extractStreamDelta(data) {
  return data?.choices?.[0]?.delta?.content
    || data?.choices?.[0]?.message?.content
    || data?.choices?.[0]?.text
    || data?.delta
    || data?.content
    || "";
}

function sendSse(res, event, payload) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function extractTextAnswer(data) {
  return data?.choices?.[0]?.message?.content
    || data?.choices?.[0]?.text
    || data?.data?.choices?.[0]?.message?.content
    || data?.output_text
    || data?.text
    || "";
}

function extractImageUrls(data) {
  const results = [];
  const visit = (value, key = "") => {
    if (!value) return;
    if (typeof value === "string") {
      const text = value.trim();
      if (/^https?:\/\//i.test(text) || text.startsWith("data:image/") || key === "b64_json" || /^[A-Za-z0-9+/=]{200,}$/.test(text)) {
        results.push(text);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, key));
      return;
    }
    if (typeof value !== "object") return;
    for (const [itemKey, itemValue] of Object.entries(value)) {
      if (["url", "image_url", "b64_json"].includes(itemKey)) {
        visit(itemValue, itemKey);
      } else if (["data", "images", "output", "result", "content"].includes(itemKey)) {
        visit(itemValue, itemKey);
      }
    }
  };
  visit(data);
  return [...new Set(results)];
}

function extractVideoTask(data) {
  return data?.task_id || data?.id || data?.data?.task_id || data?.data?.id || "";
}

function extractVideoUrl(data) {
  const candidates = [];
  const strongKeys = new Set([
    "video_url",
    "videoUrl",
    "video",
    "download_url",
    "downloadUrl",
    "file_url",
    "fileUrl",
    "output_url",
    "outputUrl",
    "result_url",
    "resultUrl",
    "media_url",
    "mediaUrl",
    "source_url",
    "sourceUrl",
  ]);
  const containerKeys = new Set(["data", "output", "outputs", "result", "results", "content", "video", "file", "media", "asset"]);
  const isVideoLikeUrl = (text, key) => {
    if (!/^https?:\/\//i.test(text) && !text.startsWith("/")) return false;
    if (/\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(text)) return false;
    return strongKeys.has(key) || /video|download|file|media|result|output/i.test(key) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(text);
  };
  const visit = (value, key = "") => {
    if (!value) return;
    if (typeof value === "string") {
      const text = value.trim();
      if (isVideoLikeUrl(text, key)) candidates.push(text);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, key));
      return;
    }
    if (typeof value !== "object") return;
    for (const [itemKey, itemValue] of Object.entries(value)) {
      if (strongKeys.has(itemKey) || containerKeys.has(itemKey) || /video|download|file|media|result|output/i.test(itemKey)) {
        visit(itemValue, itemKey);
      }
    }
  };
  visit(data);
  return candidates[0] || "";
}

function extractVideoStatus(data) {
  return data?.status
    || data?.data?.status
    || data?.result?.status
    || data?.output?.status
    || data?.state
    || data?.data?.state
    || "";
}

function aiUploadDataUrlFromUrl(value) {
  const text = String(value || "").trim();
  const match = text.match(/\/api\/ai\/uploads\/([^/?#]+)/);
  if (!match) return text;
  const fileName = decodeURIComponent(match[1]);
  if (!/^[a-z0-9-]+\.(png|jpg|jpeg|webp|gif)$/i.test(fileName)) return text;
  const filePath = resolve(aiUploadDir, fileName);
  if (!existsSync(filePath)) return text;
  const mimeType = mimeFromExtension(fileName);
  return `data:${mimeType};base64,${readFileSync(filePath).toString("base64")}`;
}

function normalizeAiReferenceImages(values) {
  return (Array.isArray(values) ? values : [values])
    .map((value) => aiUploadDataUrlFromUrl(value))
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function aiImageReferencePayload(referenceImages) {
  const refs = normalizeAiReferenceImages(referenceImages);
  if (!refs.length) return {};
  return {
    image_url: refs[0],
    image_urls: refs,
    image: refs[0],
    images: refs,
    reference_image: refs[0],
    reference_images: refs,
    input_image: refs[0],
    input_images: refs,
  };
}

function aiReferencedProductPrompt(prompt, referenceCount = 0) {
  if (!referenceCount) return prompt;
  return [
    prompt,
    "",
    "Use the uploaded reference image as the exact product source image.",
    "The generated image must keep the reference product's package shape, label layout, colors, logo/text placement, and visible product identity as close as possible.",
    "Do not replace it with a generic bottle, box, or different package. Only change the surrounding scene, person, pose, lighting, and background needed by the prompt.",
  ].join("\n");
}

function aiImageEditPayload(payload, model, prompt, referenceImages) {
  return {
    model,
    prompt,
    size: payload.size || "1024x1024",
    n: 1,
    quality: payload.quality,
    seed: Number.isFinite(Number(payload.seed)) ? Number(payload.seed) : undefined,
    negative_prompt: payload.negativePrompt,
    ...aiImageReferencePayload(referenceImages),
  };
}

function videoMimeFromExtension(fileName) {
  const ext = extname(fileName).toLowerCase();
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".m4v") return "video/x-m4v";
  return "video/mp4";
}

function videoExtensionFromUrl(value) {
  try {
    const ext = extname(new URL(value).pathname).toLowerCase();
    if ([".mp4", ".webm", ".mov", ".m4v"].includes(ext)) return ext;
  } catch {
    // Fall back to mp4 for signed URLs or provider URLs without an extension.
  }
  return ".mp4";
}

async function cacheAiVideoUrl(remoteUrl) {
  const videoUrl = String(remoteUrl || "").trim();
  if (!/^https?:\/\//i.test(videoUrl)) return videoUrl;
  const id = createHash("sha256").update(videoUrl).digest("hex").slice(0, 24);
  const fileName = `${id}${videoExtensionFromUrl(videoUrl)}`;
  const filePath = resolve(aiVideoPublicDir, fileName);
  if (!existsSync(filePath)) {
    const response = await fetch(videoUrl, {
      headers: cachedAiConfig.apiKey ? { Authorization: `Bearer ${cachedAiConfig.apiKey}` } : {},
    });
    if (!response.ok) throw new Error(`AI video download failed: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length) throw new Error("AI video download was empty.");
    mkdirSync(aiVideoPublicDir, { recursive: true });
    writeFileSync(filePath, bytes);
  }
  return `/api/ai/videos/${encodeURIComponent(fileName)}`;
}

function compactPayload(payload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => {
      if (value === undefined || value === null || value === "") return false;
      if (Array.isArray(value)) return value.filter(Boolean).length > 0;
      return true;
    }),
  );
}

async function requestAgnesWithUnsupportedParamRetry(path, payload) {
  let nextPayload = compactPayload(payload);
  const dropped = [];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const data = await requestAgnes(path, nextPayload);
      return { data, dropped };
    } catch (error) {
      const message = error.message || "";
      const match = message.match(/Setting [`'"]([^`'"]+)[`'"] is not supported/i)
        || message.match(/[`'"]([^`'"]+)[`'"].*not supported/i);
      const param = match?.[1];
      if (!param || !(param in nextPayload)) throw error;
      dropped.push(param);
      const { [param]: _ignored, ...rest } = nextPayload;
      nextPayload = rest;
    }
  }
  const data = await requestAgnes(path, nextPayload);
  return { data, dropped };
}

async function requestAgnesVideoStatus(taskId) {
  const encodedTaskId = encodeURIComponent(taskId);
  const paths = [
    `/videos/${encodedTaskId}`,
    `/videos/${encodedTaskId}/result`,
    `/videos/${encodedTaskId}/results`,
    `/videos/${encodedTaskId}/download`,
    `/tasks/${encodedTaskId}`,
  ];
  let lastData = null;
  const errors = [];
  for (const path of paths) {
    try {
      const data = await requestAgnes(path, null, { method: "GET" });
      lastData = data;
      if (extractVideoUrl(data)) return { data, path, errors };
      const status = String(extractVideoStatus(data)).toLowerCase();
      if (status && !["completed", "complete", "succeeded", "success", "done"].includes(status)) {
        return { data, path, errors };
      }
    } catch (error) {
      errors.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (lastData) return { data: lastData, path: paths[paths.length - 1], errors };
  throw new Error(errors[0] || "视频状态查询失败。");
}

function truncateText(value, maxLength = 180) {
  const text = String(value || "").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function aiUserQueryFromPayload(payload) {
  const prompt = String(payload.prompt || "").trim();
  const payloadMessages = Array.isArray(payload.messages) ? payload.messages : [];
  const lastUser = [...payloadMessages].reverse().find((message) => message?.role === "user")?.content || "";
  return String(lastUser || prompt || "").trim();
}

function aiMessageContentFromPayloadMessage(message) {
  const text = String(message?.content || "").trim();
  const attachments = Array.isArray(message?.attachments) ? message.attachments : [];
  const images = attachments
    .map((attachment) => String(attachment?.url || "").trim())
    .filter(Boolean);
  if (!images.length) return text;
  return [
    { type: "text", text: text || "请分析这张图片。" },
    ...images.map((url) => ({ type: "image_url", image_url: { url } })),
  ];
}

function aiContentToText(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (part?.type === "text" ? String(part.text || "").trim() : ""))
    .filter(Boolean)
    .join("\n");
}

function scoreContextItem(query, values) {
  const normalizedQuery = String(query || "").toLowerCase();
  if (!normalizedQuery) return 1;
  let score = 0;
  for (const value of values) {
    const text = String(value || "").toLowerCase();
    if (!text) continue;
    if (normalizedQuery.includes(text) || text.includes(normalizedQuery)) score += 6;
    for (const token of normalizedQuery.split(/[\s,，。；;:：/\\|]+/).filter(Boolean)) {
      if (token.length >= 2 && text.includes(token)) score += 2;
    }
  }
  return score;
}

function aiProductContext(auth, payload) {
  if (!canViewPartnerAssets(auth)) return "";
  const query = aiUserQueryFromPayload(payload);
  const visibleProducts = productResponsePayload(cachedProducts, auth, "detail");
  const visibleWarehouseInfo = scopedPartnerPayload(cachedWarehouseInfo, "warehouseInfo", auth);
  const catalogBySku = new Map();
  for (const item of visibleProducts.catalog || []) {
    const key = String(item.sku || item.skuNo || "").toLowerCase();
    if (!key) continue;
    if (!catalogBySku.has(key)) catalogBySku.set(key, []);
    catalogBySku.get(key).push(item);
  }

  const baseProducts = (visibleProducts.productBase || [])
    .map((product) => {
      const catalogItems = catalogBySku.get(String(product.sku || product.skuNo || "").toLowerCase()) || [];
      const countries = [...new Set(catalogItems.map((item) => item.country).filter(Boolean))].slice(0, 8);
      return {
        product,
        countries,
        score: scoreContextItem(query, [product.sku, product.skuNo, product.name, product.nameEn, product.category, product.brand, product.sellingPoints, product.publicDescription, ...countries]),
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, /产品|sku|有哪些|列举|清单|全部|越南|马来|印尼|俄罗斯/i.test(query) ? 60 : 20)
    .map(({ product, countries }, index) => {
      const size = [product.length, product.width, product.height].filter(Boolean).join(" x ");
      return `${index + 1}. SKU:${product.sku || product.skuNo || "未配置"}；中文名:${product.name || "未配置"}；英文名:${product.nameEn || "未配置"}；国家/地区:${countries.join("/") || "未配置"}；品牌:${product.brand || "未配置"}；分类:${product.category || "未分类"}；规格:${product.specification || "未配置"}；重量:${product.weight || "未配置"}；尺寸:${size || "未配置"}；公开文案:${truncateText(product.publicDescription, 160) || "未配置"}；卖点:${truncateText(product.sellingPoints, 180) || "未配置"}`;
    });

  const warehouseInfo = (visibleWarehouseInfo.warehouseInfo || [])
    .map((warehouse) => ({
      warehouse,
      score: scoreContextItem(query, [warehouse.warehouseName, warehouse.countryRegion, warehouse.warehouseCode, warehouse.shopShippingAddress, warehouse.firstMileReceivingAddress, warehouse.remark]),
    }))
    .sort((left, right) => right.score - left.score)
    .slice(0, /仓库|地址|时区|上班|下班|发货|退货|头程|营业/i.test(query) ? 30 : 10)
    .map(({ warehouse }, index) => `${index + 1}. 仓库:${warehouse.warehouseName || "未配置"}；国家/地区:${warehouse.countryRegion || "未配置"}；代码:${warehouse.warehouseCode || "未配置"}；发货地址:${truncateText(warehouse.shopShippingAddress, 140) || "未配置"}；退货地址:${truncateText(warehouse.shopReturnAddress, 140) || "未配置"}；头程收货地址:${truncateText(warehouse.firstMileReceivingAddress, 140) || "未配置"}；时区:${warehouse.timezone || "未配置"}；营业时间:${[warehouse.workStartTime, warehouse.workEndTime].filter(Boolean).join(" - ") || "未配置"}；备注:${truncateText(warehouse.remark, 120) || "无"}`);

  return [
    "【同舟供应链可引用上下文】",
    "可用范围：产品基础信息、产品公开文案/卖点、规格重量尺寸、品牌分类、仓库地址/时区/营业时间。",
    "严格禁止：不要输出、推断或引用任何直营价、分销价、销售价、成本、利润、库存数量、供应商底价等价格/成本/库存敏感信息；如果用户询问这些内容，说明当前权限不支持提供。",
    `产品基础信息：\n${baseProducts.join("\n") || "暂无可引用产品基础信息。"}`,
    `仓库信息：\n${warehouseInfo.join("\n") || "暂无可引用仓库信息。"}`,
  ].join("\n");
}

function aiSystemPrompt(auth, payload) {
  const context = aiProductContext(auth, payload);
  return [
    "你是同舟供应链数智化系统中的AI助手，默认使用中文回答，回答要准确、简洁、可执行。",
    "你可以根据系统上下文回答产品信息、仓库信息，也可以基于产品资料撰写产品卖点、标题、详情页文案、短视频脚本和平台上架文案。",
    "如果用户要求列举、查询或总结产品/仓库，请直接使用下方上下文作答；不要先反问用户，除非上下文中确实没有相关信息。",
    context,
  ].filter(Boolean).join("\n\n");
}

function aiShouldDirectLookupAnswer(query) {
  const text = String(query || "").toLowerCase();
  if (!text) return false;
  if (/写|撰写|生成|改写|翻译|分析|总结|卖点|文案|标题|脚本|广告|详情页|营销|邮件|社媒|小红书|tiktok|shopee|lazada/i.test(text)) {
    return false;
  }
  return /产品|sku|仓库|地址|时区|上班|下班|营业|发货|退货|头程|有哪些|列举|查询|信息|资料|名单|清单/i.test(text);
}

function aiNumberLimitFromQuery(query, fallback = 8) {
  const text = String(query || "");
  const match = text.match(/(\d+)\s*(个|条|款|项)?/);
  if (!match) return fallback;
  return Math.max(1, Math.min(50, Number(match[1]) || fallback));
}

function aiProductRowsForQuery(query, limit, auth) {
  const visibleProducts = productResponsePayload(cachedProducts, auth, "detail");
  const catalogBySku = new Map();
  for (const item of visibleProducts.catalog || []) {
    const key = String(item.sku || item.skuNo || "").toLowerCase();
    if (!key) continue;
    if (!catalogBySku.has(key)) catalogBySku.set(key, []);
    catalogBySku.get(key).push(item);
  }
  return (visibleProducts.productBase || [])
    .map((product) => {
      const catalogItems = catalogBySku.get(String(product.sku || product.skuNo || "").toLowerCase()) || [];
      const countries = [...new Set(catalogItems.map((item) => item.country).filter(Boolean))].slice(0, 6);
      return {
        product,
        countries,
        score: scoreContextItem(query, [product.sku, product.skuNo, product.name, product.nameEn, product.category, product.brand, product.sellingPoints, product.publicDescription, ...countries]),
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}

function aiDirectSafeContextAnswer(payload, auth = { role: "guest" }) {
  if (!canViewPartnerAssets(auth)) return "";
  const payloadMessages = Array.isArray(payload.messages) ? payload.messages : [];
  const lastUser = [...payloadMessages].reverse().find((message) => message?.role === "user");
  if (Array.isArray(lastUser?.attachments) && lastUser.attachments.length) return "";
  const query = aiUserQueryFromPayload(payload);
  if (!aiShouldDirectLookupAnswer(query)) return "";
  const limit = aiNumberLimitFromQuery(query, 8);
  const wantsWarehouse = /仓库|地址|时区|上班|下班|营业|发货|退货|头程/i.test(query);
  const wantsProduct = /产品|sku|商品|品名|名称|名单|清单/i.test(query) || !wantsWarehouse;

  const sections = [];
  if (wantsProduct) {
    const rows = aiProductRowsForQuery(query, limit, auth);
    if (rows.length) {
      sections.push([
        `根据产品库安全上下文，找到 ${rows.length} 个相关产品：`,
        ...rows.map(({ product, countries }, index) => {
          const details = [
            `SKU：${product.sku || product.skuNo || "未配置"}`,
            `中文名称：${product.name || "未配置"}`,
            product.nameEn ? `英文名称：${product.nameEn}` : "",
            product.brand ? `品牌：${product.brand}` : "",
            product.category ? `分类：${product.category}` : "",
            product.specification ? `规格：${product.specification}` : "",
            countries.length ? `国家/地区：${countries.join("、")}` : "",
          ].filter(Boolean).join("；");
          return `${index + 1}. ${details}`;
        }),
      ].join("\n"));
    }
  }

  if (wantsWarehouse) {
    const rows = (scopedPartnerPayload(cachedWarehouseInfo, "warehouseInfo", auth).warehouseInfo || [])
      .map((warehouse) => ({
        warehouse,
        score: scoreContextItem(query, [warehouse.warehouseName, warehouse.countryRegion, warehouse.warehouseCode, warehouse.shopShippingAddress, warehouse.shopReturnAddress, warehouse.firstMileReceivingAddress, warehouse.timezone, warehouse.remark]),
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, limit);
    if (rows.length) {
      sections.push([
        `根据仓库信息，找到 ${rows.length} 个相关仓库：`,
        ...rows.map(({ warehouse }, index) => {
          const details = [
            `仓库：${warehouse.warehouseName || "未配置"}`,
            `国家/地区：${warehouse.countryRegion || "未配置"}`,
            warehouse.warehouseCode ? `代码：${warehouse.warehouseCode}` : "",
            warehouse.timezone ? `时区：${warehouse.timezone}` : "",
            warehouse.workStartTime || warehouse.workEndTime ? `营业时间：${[warehouse.workStartTime, warehouse.workEndTime].filter(Boolean).join(" - ")}` : "",
            warehouse.shopShippingAddress ? `发货地址：${truncateText(warehouse.shopShippingAddress, 160)}` : "",
          ].filter(Boolean).join("；");
          return `${index + 1}. ${details}`;
        }),
      ].join("\n"));
    }
  }

  if (!sections.length) return "";
  return `${sections.join("\n\n")}\n\n注：以上回答已自动排除价格、成本和库存数量等敏感字段。`;
}

function aiMessagesFromPayload(payload, auth = { role: "guest" }) {
  const prompt = String(payload.prompt || "").trim();
  const payloadMessages = Array.isArray(payload.messages) ? payload.messages : [];
  const systemPrompt = aiSystemPrompt(auth, payload);
  const inlineContext = aiProductContext(auth, payload);
  const contextInstruction = inlineContext
    ? `\n\n【系统已检索到的安全上下文】\n${inlineContext}\n\n【回答要求】请直接基于上面的检索结果回答本轮问题；如果用户要求列举产品或仓库，请直接列举名称/SKU/关键信息；如果用户要求写文案，请直接开始写；不要反问用户需要什么帮助；不要输出任何价格、成本、库存数量。`
    : "\n\n【回答要求】请直接回答本轮问题；不要输出任何价格、成本、库存数量。";
  const messages = payloadMessages
    .map((message) => {
      const role = ["system", "assistant", "user"].includes(message?.role) ? message.role : "user";
      const content = role === "user" ? aiMessageContentFromPayloadMessage(message) : String(message?.content || "").trim();
      return { role, content };
    })
    .filter((message) => aiContentToText(message.content) || Array.isArray(message.content));
  if (messages.length) {
    const lastUserIndex = messages.map((message) => message.role).lastIndexOf("user");
    const strengthenedMessages = messages.map((message, index) => (
      index === lastUserIndex
        ? {
            ...message,
            content: Array.isArray(message.content)
              ? [
                  { type: "text", text: `${aiContentToText(message.content)}${contextInstruction}` },
                  ...message.content.filter((part) => part?.type !== "text"),
                ]
              : `${message.content}${contextInstruction}`,
          }
        : message
    ));
    return messages.some((message) => message.role === "system")
      ? strengthenedMessages.map((message) => message.role === "system" ? { ...message, content: `${systemPrompt}\n\n${message.content}` } : message)
      : [{ role: "system", content: systemPrompt }, ...strengthenedMessages];
  }
  if (!prompt) return [];
  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: `${prompt}${contextInstruction}` },
  ];
}

function aiChatPayload(payload, model, auth = { role: "guest" }) {
  return compactPayload({
    model,
    messages: aiMessagesFromPayload(payload, auth),
    temperature: Number.isFinite(Number(payload.temperature)) ? Number(payload.temperature) : 0.7,
    max_tokens: Number.isFinite(Number(payload.maxTokens)) ? Number(payload.maxTokens) : undefined,
    top_p: Number.isFinite(Number(payload.topP)) ? Number(payload.topP) : undefined,
    stream: Boolean(payload.stream),
  });
}

function mimeFromExtension(fileName) {
  const ext = extname(fileName).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/png";
}

function saveAiUpload(payload, req) {
  const dataUrl = String(payload.dataUrl || "");
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
  if (!match) throw new Error("请上传 PNG、JPG、WEBP 或 GIF 图片。");
  const mimeType = match[1].replace("image/jpg", "image/jpeg");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length) throw new Error("图片内容为空。");
  if (bytes.length > 8 * 1024 * 1024) throw new Error("单张图片不能超过 8MB。");

  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];
  const id = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  mkdirSync(aiUploadDir, { recursive: true });
  writeFileSync(resolve(aiUploadDir, id), bytes);
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return {
    id,
    url: `${protocol}://${host}/api/ai/uploads/${encodeURIComponent(id)}`,
    mimeType,
    size: bytes.length,
  };
}

function loadUsersCache() {
  const payload = loadJsonCache(usersCachePath);
  if (payload && Array.isArray(payload.users)) {
    const migrated = migrateLegacyAdminUser(payload);
    const roles = normalizeUserRoles(migrated.roles, migrated.users || []);
    return {
      ...migrated,
      systemPreferences: normalizeSystemPreferences(migrated.systemPreferences),
      roles,
      users: (migrated.users || []).map((user) => normalizeStoredUser(user, roles)).filter(Boolean),
    };
  }
  return {
    ok: true,
    source: "local",
    syncedAt: "",
    systemPreferences: normalizeSystemPreferences(),
    roles: normalizeUserRoles(undefined, []),
    users: [],
  };
}

function migrateLegacyAdminUser(payload) {
  const users = Array.isArray(payload?.users) ? payload.users : [];
  const hasActiveAdmin = users.some((user) => user.role === "admin" && user.status !== "disabled");
  if (hasActiveAdmin) return payload;

  const activeUsers = users.filter((user) => user.status !== "disabled");
  const legacyAdmin = activeUsers.find((user) => String(user.username || "").trim().toLowerCase() === "admin") ||
    activeUsers.find((user) => /管理员|admin|管理/.test([user.roleLabel, user.displayName, user.username].filter(Boolean).join(" "))) ||
    activeUsers.find((user) => user.role === "direct");
  if (!legacyAdmin) return payload;

  legacyAdmin.role = "admin";
  legacyAdmin.roleId = BUILTIN_ROLE_IDS.admin;
  legacyAdmin.roleLabel = "管理员";
  legacyAdmin.updatedAt = new Date().toISOString();
  payload.syncedAt = legacyAdmin.updatedAt;
  saveJsonCache(usersCachePath, {
    ok: true,
    source: "local",
    syncedAt: payload.syncedAt,
    systemPreferences: normalizeSystemPreferences(payload.systemPreferences),
    roleHistory: payload.roleHistory,
    users,
    migration: {
      name: "legacy-direct-admin-to-admin",
      migratedAt: payload.syncedAt,
      userId: legacyAdmin.id,
      username: legacyAdmin.username,
    },
  });
  return payload;
}

function normalizeSystemPreferences(preferences) {
  return {
    locale: normalizeUiLocale(preferences?.locale),
    reportWatermarkEnabled: preferences?.reportWatermarkEnabled === true,
  };
}

function saveUsersCache({ systemPreferences = cachedUsers.systemPreferences, users = cachedUsers.users, syncedAt = new Date().toISOString() } = {}) {
  const temporaryPath = `${usersCachePath}.${process.pid}.tmp`;
  saveJsonCache(temporaryPath, {
    ok: true,
    source: "local",
    syncedAt,
    systemPreferences: normalizeSystemPreferences(systemPreferences),
    roleHistory: cachedUsers.roleHistory,
    roles: cachedUsers.roles,
    users,
  });
  renameSync(temporaryPath, usersCachePath);
}

function userCounts(users) {
  return {
    users: users.length,
    admin: users.filter((user) => user.role === "admin").length,
    direct: users.filter((user) => user.role === "direct").length,
    warehouse: users.filter((user) => user.role === "warehouse").length,
    distributor: users.filter((user) => user.role === "distributor").length,
    active: users.filter((user) => user.status !== "disabled").length,
    disabled: users.filter((user) => user.status === "disabled").length,
  };
}

function userNotificationTeams() {
  return normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams).map(({ id, name, enabled }) => ({ id, name, enabled }));
}

function userWithAssignedRole(user, role, dataScopes, updatedAt) {
  return {
    ...user, roleId: role.id, role: role.type, roleLabel: role.name, updatedAt, dataScopes,
    permissionOverrides: sanitizePermissionUpdate(role.type, user.permissionOverrides),
  };
}

function publicUsersPayload() {
  const users = (cachedUsers.users || []).map((user) => ({
    ...publicAccessUser(user), partnerStatus: partners.summary(user),
  }));
  return {
    ok: true,
    source: "local",
    syncedAt: cachedUsers.syncedAt || "",
    counts: userCounts(users),
    users,
    roles: projectUserRoles(cachedUsers.roles || [], cachedUsers.users || []),
    notificationTeams: userNotificationTeams(),
    ...userPermissionConfiguration(),
  };
}

async function syncUserToJdy(user) {
  if (!hasJdyCredentials()) {
    throw new Error("未配置系统同步 API Key，用户已保存在本地，但未同步到同舟供应链数智化系统。");
  }
  const payload = await createJdyData(JIANYUN_FORMS.userAccounts, jdyUserRecordData(user));
  return payload?.data?._id || payload?.data_id || payload?._id || payload?.id || "";
}

async function syncUserStatusToJdy(user) {
  if (!hasJdyCredentials()) {
    throw new Error("未配置系统同步 API Key，用户状态已保存到本地，但未同步到同舟供应链数智化系统。");
  }
  if (!JIANYUN_FORMS.userAccounts.fields.status) {
    throw new Error("未配置用户状态同步字段，用户状态已保存到本地，但未同步到同舟供应链数智化系统。");
  }
  await updateJdyData(JIANYUN_FORMS.userAccounts, user.jdyDataId, jdyUserStatusData(user));
}

async function deleteUserFromJdy(user) {
  if (!hasJdyCredentials()) {
    throw new Error("未配置系统同步 API Key，用户已从本地删除，但未同步到同舟供应链数智化系统。");
  }
  await deleteJdyData(JIANYUN_FORMS.userAccounts, user.jdyDataId);
}

function activeAdminCount(users) {
  return users.filter((user) => user.role === "admin" && user.status !== "disabled").length;
}

function setupStatusPayload() {
  const users = cachedUsers.users || [];
  return {
    ok: true,
    setupRequired: activeAdminCount(users) === 0,
    counts: userCounts(users),
  };
}

function createInitialAdmin(payload = {}) {
  if (!setupStatusPayload().setupRequired) throw new Error("系统已存在管理员，初始化入口已关闭。");
  const password = String(payload.password || "");
  if (password.length < 8) throw new Error("首次管理员密码至少需要 8 位。");
  const user = createLocalUser({
    username: payload.username,
    password,
    displayName: payload.displayName || payload.username,
    role: "admin",
    roleId: BUILTIN_ROLE_IDS.admin,
    roles: cachedUsers.roles,
  });
  cachedUsers.users = [user, ...(cachedUsers.users || [])];
  cachedUsers.syncedAt = new Date().toISOString();
  saveUsersCache();
  appendActionLog({ role: "system", user: { id: "setup", username: "setup", displayName: "首次初始化", role: "admin", roleLabel: "系统初始化" } }, "首次初始化管理员", "user", user.displayName || user.username, {
    userId: user.id,
    username: user.username,
  });
  return user;
}

function sanitizeWarehouse(connection) {
  const hasCredentials = Boolean(
    connection.credentials?.appKey ||
      connection.credentials?.appSecret ||
      connection.credentials?.clientId ||
      connection.credentials?.clientSecret ||
      connection.credentials?.token,
  );
  // Omit credential fields even if an imported connection stored them at the top level.
  const { credentials, apiKey, apiSecret, appKey, appSecret, clientId, clientSecret, token, accessToken, refreshToken, password, ...safeConnection } = connection;
  return {
    ...safeConnection,
    status: normalizeWarehouseConnectionStatus(safeConnection.status, hasCredentials),
    hasCredentials,
  };
}

function warehouseExportMetadata(connection) {
  const safe = sanitizeWarehouse(connection);
  return {
    id: safe.id || "",
    name: safe.name || "",
    country: safe.country || "",
    providerId: safe.providerId || "",
    providerName: safe.providerName || "",
    baseUrl: safe.baseUrl || "",
    warehouseCode: safe.warehouseCode || "",
    warehouseId: safe.warehouseId || "",
    resolvedWarehouseId: safe.resolvedWarehouseId || "",
    status: safe.status,
    hasCredentials: safe.hasCredentials,
    orderSyncStrategy: safe.orderSyncStrategy || "",
    syncScope: Array.isArray(safe.syncScope) ? safe.syncScope : [],
    lastSyncedAt: safe.lastSyncedAt || "",
    lastTestAt: safe.lastTestAt || "",
    lastTestStatus: safe.lastTestStatus || "",
  };
}

const WAREHOUSE_CONNECTION_STATUSES = new Set(["未配置", "检测中", "已授权", "异常", "已停用"]);

function normalizeWarehouseConnectionStatus(status, hasCredentials = false) {
  const value = String(status || "").trim();
  if (WAREHOUSE_CONNECTION_STATUSES.has(value)) return value;
  if (["inactive", "disabled"].includes(value.toLowerCase())) return "已停用";
  if (["testing", "pending"].includes(value.toLowerCase())) return "检测中";
  if (["error", "failed"].includes(value.toLowerCase())) return "异常";
  return hasCredentials ? "已授权" : "未配置";
}

function hasWarehouseCredentials(connection) {
  return Boolean(
    connection.credentials?.appKey ||
      connection.credentials?.appSecret ||
      connection.credentials?.clientId ||
      connection.credentials?.clientSecret ||
      connection.credentials?.token,
  );
}

function normalizedConnectionBaseUrl(connection) {
  return String(connection.baseUrl || "").replace(/\/$/, "").toLowerCase();
}

function effectiveWarehouseCreateConnection(connection) {
  return connection;
}

function effectiveWarehousePriceConnection(connection) {
  return connection;
}

function parseFirstMileContact(value) {
  const source = String(value || "").trim();
  const contactName = source.match(/(?:联系人|收件人|contact(?:\s+person)?|consignee)\s*[:：]?\s*([^,，;；|\n\r]+)/i)?.[1]?.trim() || "";
  const contactPhone = source.match(/(?:电话|手机|tel(?:ephone)?|phone)\s*[:：]?\s*([+()\d][+()\d\s-]{5,}\d)/i)?.[1]?.trim()
    || source.match(/(?:\+?\d[\d\s()\-]{7,}\d)/)?.[0]?.trim()
    || "";
  return { address: source, contactName, contactPhone };
}

function effectiveWarehouseReturnConnection(connection) {
  return connection;
}

async function readAfterSalesFee(order, options) {
  const allowed = new Set(options.map((warehouse) => warehouse.id));
  const connections = warehouseConnections.filter((c) => allowed.has(c.id));
  return actualOperationFee(order, connections, findWarehouseOutboundOrder);
}

function currentWmsWarehouseOptions() {
  return buildWmsWarehouseOptions(
    warehouseConnections,
    cachedWarehouseInfo.warehouseInfo || [],
    (connection) => warehouseStockupCreateCapability(effectiveWarehouseCreateConnection(connection)),
  );
}

function collaborationShipmentWmsConnection(shipment) {
  const connection = warehouseConnections.find((item) => [item.id, item.warehouseId, item.resolvedWarehouseId].map(String).includes(String(shipment.destinationWarehouseId || "")));
  if (!connection) throw Object.assign(new Error("目的仓没有对应的 WMS 连接，请先在仓库信息中完成配置。"), { statusCode: 409, code: "wms_connection_missing" });
  const effectiveConnection = effectiveWarehouseCreateConnection(connection);
  const capability = warehouseStockupCreateCapability(effectiveConnection);
  if (!capability.supported || !capability.configured) throw Object.assign(new Error(capability.message || "该仓库尚未配置建单接口。"), { statusCode: 409, code: "wms_not_configured" });
  return { effectiveConnection, capability };
}

function collaborationShipmentWmsInput(shipment, options = {}) {
  return {
    referenceNo: shipment.shipmentNo,
    carrier: shipment.carrier,
    transportMode: shipment.transportMode,
    trackingNo: shipment.trackingNo,
    eta: shipment.eta,
    verify: Boolean(options.verify),
    customerNote: `同舟中台发运单 ${shipment.shipmentNo}`.slice(0, 200),
    lines: (shipment.lines || []).map((line, index) => ({
      sku: line.sku,
      productName: line.productName,
      imageUrl: line.imageUrl,
      quantity: line.shippedQty,
      purchasePrice: line.baseUnitCostCny,
      purchasePriceCurrency: "CNY",
      boxSequence: index + 1,
      cartonCount: line.cartonCount,
      unitsPerCarton: line.unitsPerCarton,
      packagingGroups: line.packagingGroups,
    })),
  };
}

async function previewCollaborationShipmentWmsOrder(shipmentId, context) {
  const shipment = stockupCollaborationService.getShipment(shipmentId, context);
  if (!canPreviewStockupShipmentWmsOrder(shipment)) {
    const message = Number(shipment.workflowVersion) === 2
      ? "只有已锁定国内库存的出运计划才能预览海外仓单。"
      : "只有已发出的批次才能预览仓库单据。";
    throw Object.assign(new Error(message), { statusCode: 409, code: "wms_preview_state_invalid" });
  }
  const { effectiveConnection } = collaborationShipmentWmsConnection(shipment);
  const preview = await previewWarehouseStockupOrder(effectiveConnection, collaborationShipmentWmsInput(shipment));
  return { ...preview, shipmentId: shipment.id, shipmentNo: shipment.shipmentNo, shipmentVersion: shipment.version, warehouseName: shipment.destinationWarehouseName };
}

async function createCollaborationShipmentWmsOrder(shipmentId, options, context) {
  const shipment = stockupCollaborationService.getShipment(shipmentId, context);
  if (!Number.isInteger(Number(options?.expectedVersion)) || Number(options.expectedVersion) !== shipment.version) {
    throw Object.assign(new Error("发运或装箱数据在预览后发生变化，请重新打开预览再提交。"), { statusCode: 409, code: "wms_preview_stale" });
  }
  const { effectiveConnection, capability } = collaborationShipmentWmsConnection(shipment);

  const prepared = stockupCollaborationService.beginShipmentWmsPush(shipment.id, {
    providerId: effectiveConnection.providerId,
    documentType: capability.documentType,
  }, context);
  if (prepared.alreadyCreated) return { ok: true, alreadyCreated: true, documentLabel: capability.documentLabel, shipment: prepared.shipment };

  let created;
  try {
    created = await createWarehouseStockupOrder(effectiveConnection, collaborationShipmentWmsInput(prepared.shipment, options));
  } catch (error) {
    const ambiguous = /避免重复建单|核实后再重试|结果不明确|fetch failed|abort|timeout|timed out|socket|network|ECONN|UND_ERR/i.test(String(error?.message || ""));
    stockupCollaborationService.failShipmentWmsPush(shipment.id, { message: error?.message || "仓库建单失败", ambiguous }, context);
    throw error;
  }

  const completed = stockupCollaborationService.completeShipmentWmsPush(shipment.id, { orderNo: created.orderNo, documentLabel: capability.documentLabel }, context);
  return { ...completed, documentLabel: capability.documentLabel, verified: created.createMode === "verified" };
}

async function cancelCollaborationShipmentWmsOrder(shipmentId, context) {
  const shipment = stockupCollaborationService.getShipment(shipmentId, context);
  if (!shipment.wmsOrderNo) throw Object.assign(new Error("当前发运批次没有可撤回的仓库单据。"), { statusCode: 409 });
  const { effectiveConnection, capability } = collaborationShipmentWmsConnection(shipment);
  const cancelled = await cancelWarehouseStockupOrder(effectiveConnection, { receivingCode: shipment.wmsOrderNo, referenceNo: shipment.shipmentNo });
  const result = stockupCollaborationService.voidShipmentWmsOrder(shipment.id, { ...cancelled, documentLabel: capability.documentLabel }, context);
  return { ...result, documentLabel: capability.documentLabel };
}

function workflowWithWmsState(workflow) {
  const warehouseOptions = currentWmsWarehouseOptions();
  const wmsPushTasks = publicWmsPushTasks(cachedWmsStockupPushes, warehouseOptions);
  return {
    ...workflow,
    warehouseOptions,
    wmsPushTasks,
    productionTimelines: buildProductionTimelines(workflow, cachedActionLog, wmsPushTasks),
  };
}

function listingNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function listingWeightKg(value) {
  const raw = String(value || "").trim().toLowerCase();
  const matched = raw.match(/([0-9]+(?:\.[0-9]+)?)\s*(kg|千克|公斤|g|克)/i);
  if (!matched) return null;
  const amount = Number(matched[1]);
  return matched[2].toLowerCase() === "g" || matched[2] === "克" ? amount / 1000 : amount;
}

function listingDimensionCm(value) {
  const raw = String(value || "").trim().toLowerCase();
  const matched = raw.match(/([0-9]+(?:\.[0-9]+)?)\s*(cm|厘米|mm|毫米|m|米)?/i);
  if (!matched || !matched[0].trim()) return null;
  const amount = Number(matched[1]);
  const unit = matched[2]?.toLowerCase() || "cm";
  if (unit === "mm" || unit === "毫米") return amount / 10;
  if (unit === "m" || unit === "米") return amount * 100;
  return amount;
}

function miaoshouListingSource(sku) {
  const normalizedSku = String(sku || "").trim().toLowerCase();
  const catalog = (cachedProducts.catalog || []).find((item) => String(item.sku || "").trim().toLowerCase() === normalizedSku);
  const base = (cachedProducts.productBase || []).find((item) => String(item.sku || "").trim().toLowerCase() === normalizedSku);
  const product = catalog || base;
  if (!product) throw new Error("未找到对应产品，请先刷新产品库。");
  const matchesProduct = (record) => (
    String(record?.sku || "").trim().toLowerCase() === normalizedSku
    || (base?.id && String(record?.productRecordId || "") === String(base.id))
  );
  const assetRecords = (cachedAssets.assets || []).filter(matchesProduct);
  const qualificationRecords = (cachedQualifications.qualifications || []).filter(matchesProduct);
  const mediaCandidates = [
    product.imageUrl,
    base?.imageUrl,
    ...assetRecords.flatMap((record) => (record.imageFiles || []).map((file) => file.url)),
  ].filter(Boolean);
  const fileCandidates = [
    ...assetRecords.flatMap((record) => record.files || []),
    ...qualificationRecords.flatMap((record) => record.files || []),
  ];
  const imageUrls = directHttpsUrls(mediaCandidates).slice(0, 12);
  const unavailableMediaCount = fileCandidates.filter((file) => file.fileId && !directHttpsUrls([file.url]).length).length
    + mediaCandidates.filter((value) => !directHttpsUrls([value]).length).length;
  return {
    product,
    base,
    imageUrls,
    unavailableMediaCount,
    aiSource: {
      sku: product.sku,
      name: base?.name || product.name,
      nameEn: base?.nameEn || product.nameEn,
      brand: base?.brand || product.brand,
      category: base?.category || product.category,
      functionCategory: base?.functionCategory || product.functionCategory,
      productType: base?.productType || product.productType,
      skuAttribute: base?.skuAttribute || product.skuAttribute,
      specification: base?.specification || product.specification,
      publicDescription: String(base?.publicDescription || product.publicDescription || "").slice(0, 4000),
      sellingPoints: String(base?.sellingPoints || product.sellingPoints || "").slice(0, 2500),
      sellingPointsEn: String(base?.sellingPointsEn || product.sellingPointsEn || "").slice(0, 2500),
    },
  };
}

function listingLanguageLabel(language, site) {
  const labels = { id: "印度尼西亚语", en: "英语", ms: "马来语", vi: "越南语", th: "泰语", zh: "简体中文" };
  return labels[String(language || "").toLowerCase()] || (String(site || "").toUpperCase() === "ID" ? "印度尼西亚语" : "英语");
}

function preferredCnySourcePrice(product, base) {
  const direct = [
    [product?.directCostPrice, product?.directCostCurrency],
    [product?.directPrice, product?.directCurrency],
  ];
  const distribution = [
    [product?.distributionCostPrice, product?.distributionCostCurrency],
    [product?.distributionCost, product?.distributionCostCurrency],
  ];
  const channelFirst = String(product?.channel || "").includes("分销") ? [...distribution, ...direct] : [...direct, ...distribution];
  const candidates = [
    ...channelFirst,
    [base?.latestLandedUnitCostCny, "CNY"],
  ];
  for (const [value, currency] of candidates) {
    const number = listingNumber(value);
    if (number !== null && number > 0 && (!String(currency || "").trim() || String(currency).toUpperCase() === "CNY")) return number;
  }
  return null;
}

async function generateMiaoshouListingDraft(input, actorName, userId) {
  const source = miaoshouListingSource(input.sku);
  const platform = String(input.platform || "tiktok").trim().toLowerCase();
  const site = String(input.site || "ID").trim().toUpperCase();
  const language = String(input.language || "id").trim().toLowerCase();
  const requestedImages = directHttpsUrls(input.imageUrls);
  const allowedImageSet = new Set(source.imageUrls);
  const selectedImages = (requestedImages.length ? requestedImages : source.imageUrls)
    .filter((url) => allowedImageSet.has(url))
    .slice(0, 9);
  const prompt = [
    `请为 ${platform.toUpperCase()} ${site} 站生成商品上架草稿，输出语言为${listingLanguageLabel(language, site)}。`,
    "只能依据给定产品资料，不得虚构重量、尺寸、认证、功效、成分、适用人群或医疗效果。",
    "标题应自然、可搜索且避免夸大；详情应便于移动端阅读；如存在潜在功效宣称或资料不足，必须写入 warnings。",
    "warnings 必须全部使用简体中文；标题、详情、关键词和卖点仍使用目标站点语言。",
    "categoryHint 必须使用简体中文，并填写一个简短、明确、便于搜索妙手类目树的商品类目词。",
    "只返回 JSON，不要 Markdown。结构必须为：",
    '{"title":"","description":"","keywords":[],"sellingPoints":[],"categoryHint":"","warnings":[]}',
    `产品资料：${JSON.stringify(source.aiSource)}`,
  ].join("\n");
  const job = await tongzhouCanvasAi.submitModelTask(userId, {
    category: "chat",
    model: input.model,
    params: { temperature: 0.25, max_tokens: 2400 },
    messages: [
      { role: "system", content: "你是跨境电商商品资料编辑。严格忠于来源，输出可人工审核的结构化草稿，不做自动发布决定。" },
      { role: "user", content: prompt },
    ],
  });
  const completedJob = await tongzhouCanvasAi.waitForJob(userId, job.id);
  const generated = parseListingAiOutput(completedJob.output?.text);
  const product = source.product;
  const base = source.base;
  return miaoshouListing.createDraft({
    ...generated,
    sku: product.sku,
    sourceProductName: base?.name || product.name,
    platform,
    site,
    language,
    price: listingNumber(input.price) ?? preferredCnySourcePrice(product, base),
    stock: listingNumber(input.stock) ?? listingNumber(product.stockQty) ?? 0,
    weight: listingNumber(input.weight) ?? listingWeightKg(base?.weight || product.weight),
    packageLength: listingNumber(input.packageLength) ?? listingDimensionCm(base?.length || product.length),
    packageWidth: listingNumber(input.packageWidth) ?? listingDimensionCm(base?.width || product.width),
    packageHeight: listingNumber(input.packageHeight) ?? listingDimensionCm(base?.height || product.height),
    barcode: base?.barcode || product.barcode || "",
    shopId: input.shopId,
    categoryId: input.categoryId,
    categoryName: input.categoryName,
    categoryPath: input.categoryPath,
    platformAttributes: input.platformAttributes,
    imageUrls: selectedImages,
    unavailableMediaCount: source.unavailableMediaCount,
  }, actorName);
}

function parseAiJson(rawAnswer, errorMessage) {
  const raw = String(rawAnswer || "").trim();
  const withoutFence = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = withoutFence.indexOf("{");
  const end = withoutFence.lastIndexOf("}");
  try {
    return JSON.parse(start >= 0 && end > start ? withoutFence.slice(start, end + 1) : withoutFence);
  } catch {
    throw new Error(errorMessage);
  }
}

function compactAttributesForAi(metadata, sourceText) {
  const attributes = [...(metadata?.productAttributes || []), ...(metadata?.saleAttributes || [])]
    .sort((left, right) => Number(right.mandatory) - Number(left.mandatory))
    .slice(0, 24);
  const compact = [];
  let remaining = 6500;
  const searchableSource = String(sourceText || "").toLowerCase();
  for (const attribute of attributes) {
    const values = [...(attribute.values || [])]
      .sort((left, right) => Number(searchableSource.includes(String(right.name || "").toLowerCase())) - Number(searchableSource.includes(String(left.name || "").toLowerCase())))
      .slice(0, 40)
      .map((item) => ({ id: item.id, name: String(item.name || "").slice(0, 120) }));
    let entry = {
      attrId: attribute.attrId,
      name: attribute.name || attribute.alias || attribute.attrId,
      mandatory: Boolean(attribute.mandatory),
      customized: Boolean(attribute.customized),
      values,
    };
    let size = JSON.stringify(entry).length;
    while (size > remaining && entry.values.length > 4) {
      entry = { ...entry, values: entry.values.slice(0, Math.max(4, Math.floor(entry.values.length / 2))) };
      size = JSON.stringify(entry).length;
    }
    if (size > remaining && !attribute.mandatory) continue;
    compact.push(entry);
    remaining -= Math.min(size, remaining);
    if (remaining <= 300) break;
  }
  return compact;
}

async function fillMiaoshouPlatformAttributes(draft, metadata, actorName, userId, model = "") {
  const source = miaoshouListingSource(draft.sku);
  const safeSource = {
    name: source.aiSource.name,
    nameEn: source.aiSource.nameEn,
    brand: source.aiSource.brand,
    category: source.aiSource.category,
    functionCategory: source.aiSource.functionCategory,
    productType: source.aiSource.productType,
    skuAttribute: source.aiSource.skuAttribute,
    specification: source.aiSource.specification,
    publicDescription: String(source.aiSource.publicDescription || "").slice(0, 1400),
    sellingPoints: String(source.aiSource.sellingPoints || "").slice(0, 1200),
  };
  const attributes = compactAttributesForAi(metadata, JSON.stringify(safeSource));
  if (!attributes.length) {
    return { draft, filled: 0, skipped: [], warnings: ["该类目没有返回可由 AI 填写的平台属性。"] };
  }
  const prompt = [
    "请根据真实产品资料填写 TikTok 平台属性。",
    "只能填写来源中有明确依据的值；不得编造 BPOM/PIRT、认证编号、成分、容量、香型、材质或其他事实。",
    "有候选值的属性只能从 values 中选择，并原样返回 attrId 与 valueId；无法确定时不要返回该属性。",
    "允许自定义的属性只有在产品资料明确给出时才能填写 customValue。",
    "warningsChinese 必须使用简体中文，说明仍需人工补充的法定或关键必填资料。",
    "只返回 JSON：{\"attributes\":[{\"attrId\":\"\",\"valueId\":\"\",\"valueName\":\"\",\"customValue\":\"\"}],\"warningsChinese\":[]}",
    `产品资料：${JSON.stringify(safeSource)}`,
    `当前商品草稿：${JSON.stringify({ title: draft.title, description: draft.description, categoryPath: draft.categoryPath, sellingPoints: draft.sellingPoints })}`,
    `妙手允许的平台属性：${JSON.stringify(attributes)}`,
  ].join("\n");
  const job = await tongzhouCanvasAi.submitModelTask(userId, {
    category: "chat",
    model,
    params: { temperature: 0, max_tokens: 1800 },
    messages: [
      { role: "system", content: "你是跨境电商平台属性审核员。只选择平台提供的真实属性和值，不得猜测或编造合规信息。" },
      { role: "user", content: prompt },
    ],
  });
  const completed = await tongzhouCanvasAi.waitForJob(userId, job.id);
  const parsed = parseAiJson(completed.output?.text, "AI 平台属性返回格式异常，请重新补全。");
  const normalized = normalizeAiPlatformAttributes(parsed?.attributes, metadata);
  const existing = new Map((draft.platformAttributes || []).map((item) => [String(item.attrId), item]));
  for (const item of normalized.selected) {
    const current = existing.get(item.attrId);
    if (!current || !(current.valueId || current.valueName || current.customValue)) existing.set(item.attrId, item);
  }
  const warnings = Array.from(new Set([
    ...(draft.warnings || []),
    ...(Array.isArray(parsed?.warningsChinese) ? parsed.warningsChinese.map(localizeListingWarning) : []),
  ].filter(Boolean)));
  const updated = miaoshouListing.updateAiDraft(draft.id, {
    platformAttributes: Array.from(existing.values()),
    categoryMetadataCheckedAt: new Date().toISOString(),
    warnings,
  }, actorName, { eventType: "ai_attributes", eventMessage: `AI 已补全 ${normalized.selected.length} 项平台属性` });
  const selectedIds = new Set(updated.platformAttributes.map((item) => item.attrId));
  const skipped = [...(metadata?.productAttributes || []), ...(metadata?.saleAttributes || [])]
    .filter((item) => item.mandatory && !selectedIds.has(item.attrId))
    .map((item) => item.name || item.alias || item.attrId);
  return { draft: updated, filled: normalized.selected.length, skipped, warnings, rejected: normalized.rejected };
}

async function generateMiaoshouImagePlan(draft, actorName, userId, { model = "", count = 6 } = {}) {
  const source = miaoshouListingSource(draft.sku);
  const safeCount = Math.max(1, Math.min(9, Number(count) || 6));
  const roles = [
    "白底主图",
    "核心卖点图",
    "使用场景图",
    "成分或材质说明图",
    "使用方法图",
    "规格与包装图",
    "细节特写图",
    "目标人群场景图",
    "品牌氛围图",
  ].slice(0, safeCount);
  const prompt = [
    `请为该商品规划 ${safeCount} 张 1:1 跨境电商商品图，每张承担不同信息任务。`,
    "只依据给定资料，不得虚构成分、功效、认证、尺寸、颜色、配件或包装文字。",
    "后续生图会附带原产品参考图；描述必须要求保持产品外观、包装结构、品牌和现有标签一致，不新增无法保证正确的文字、商标或认证标识。",
    "每张 prompt 使用中文，包含主体、构图、背景、光线、镜头、信息层级和安全边界；negativePrompt 写明需要避免的内容。",
    "只返回 JSON：{\"images\":[{\"slot\":\"\",\"title\":\"\",\"purpose\":\"\",\"prompt\":\"\",\"negativePrompt\":\"\"}]}",
    `固定图片角色：${JSON.stringify(roles)}`,
    `产品资料：${JSON.stringify({
      ...source.aiSource,
      publicDescription: String(source.aiSource.publicDescription || "").slice(0, 1800),
      sellingPoints: String(source.aiSource.sellingPoints || "").slice(0, 1400),
      sellingPointsEn: String(source.aiSource.sellingPointsEn || "").slice(0, 900),
    })}`,
    `上架草稿：${JSON.stringify({ title: draft.title, description: draft.description, sellingPoints: draft.sellingPoints, categoryPath: draft.categoryPath })}`,
  ].join("\n");
  const job = await tongzhouCanvasAi.submitModelTask(userId, {
    category: "chat",
    model,
    params: { temperature: 0.35, max_tokens: 3200 },
    messages: [
      { role: "system", content: "你是电商视觉策划师。先规划真实、可执行的商品图描述，再交给图片模型生成。" },
      { role: "user", content: prompt },
    ],
  });
  const completed = await tongzhouCanvasAi.waitForJob(userId, job.id);
  const briefs = parseListingImagePlan(completed.output?.text).slice(0, safeCount);
  const updated = miaoshouListing.updateAiDraft(draft.id, {
    imageBriefs: briefs,
  }, actorName, { eventType: "ai_image_plan", eventMessage: `AI 已生成 ${briefs.length} 张商品图描述` });
  return { draft: updated, imageBriefs: updated.imageBriefs };
}

async function suggestMiaoshouTikTokCategory(draft, actorName, userId, model = "") {
  const searchText = [draft.categoryHint, draft.sourceProductName, draft.title, ...(draft.keywords || [])].filter(Boolean).join(" ");
  const candidates = await miaoshouCategories.search(draft.site, searchText, 120);
  if (!candidates.length) throw new Error("暂未找到可用的类目候选，请输入更明确的中文类目关键词后搜索。批次不会自动猜测类目。");
  const prompt = [
    "请从候选列表中为商品选择最匹配的 TikTok 末级类目。只能选择列表内的 cid；资料不足时也要选择最接近项，并在 reason 说明需要人工复核。",
    "只返回 JSON：{\"cid\":\"\",\"reason\":\"\"}",
    `商品：${JSON.stringify({ name: draft.sourceProductName, title: draft.title, categoryHint: draft.categoryHint, keywords: draft.keywords })}`,
    `候选：${JSON.stringify(candidates.map((item) => ({ cid: item.cid, path: item.path, pathChinese: item.pathChinese })))}`,
  ].join("\n");
  const job = await tongzhouCanvasAi.submitModelTask(userId, {
    category: "chat",
    model,
    params: { temperature: 0, max_tokens: 800 },
    messages: [
      { role: "system", content: "你是跨境电商类目审核员。必须从给定候选中选择，不能编造类目 ID。" },
      { role: "user", content: prompt },
    ],
  });
  const completedJob = await tongzhouCanvasAi.waitForJob(userId, job.id);
  const raw = String(completedJob.output?.text || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("AI 类目建议返回格式异常，请改用人工搜索。草稿未被修改。");
  }
  const selected = candidates.find((item) => item.cid === String(parsed?.cid || "").trim());
  if (!selected) throw new Error("AI 返回了候选范围外的类目，已拒绝写入，请改用人工搜索。草稿未被修改。");
  const updated = miaoshouListing.updateAiDraft(draft.id, {
    categoryId: selected.cid,
    categoryName: selected.nameChinese || selected.name,
    categoryPath: selected.pathChinese || selected.path,
    platformAttributes: [],
    categoryMetadataCheckedAt: "",
  }, actorName, { eventType: "ai_category", eventMessage: "AI 已匹配妙手末级类目" });
  return { draft: updated, category: selected, reason: String(parsed?.reason || "").trim() };
}

function selectedShipmentWarehouse(payload) {
  const connectionId = String(payload?.destinationWarehouseConnectionId || "").trim();
  if (!connectionId) throw new Error("请选择发往仓库；保存后系统会建立一条待确认的 WMS 推送任务。");
  const option = currentWmsWarehouseOptions().find((item) => item.connectionId === connectionId);
  if (!option) throw new Error("所选仓库连接已不存在，请刷新页面后重新选择。");
  if (!option.createSupported) throw new Error(option.createMessage || "该仓库尚未接入 WMS 创建接口。");
  return option;
}

function createPendingWmsPushTask({ payload, result, workflow, warehouseOption, auth }) {
  const lineById = new Map((workflow.stockupLines || []).map((line) => [line.id, line]));
  const lines = (Array.isArray(payload.lines) ? payload.lines : []).filter((line) => Number(line.shippedQty) > 0).map((line, index) => {
    const source = lineById.get(line.stockupLineRecordId);
    return {
      sku: source?.sku || source?.temporaryProductNo || "",
      productName: source?.productName || "",
      quantity: Number(line.shippedQty || 0),
      purchasePrice: Number(line.baseUnitCostCny ?? (Number(source?.actualBaseUnitCost || 0) * Number(source?.baseExchangeRate || 1))),
      purchasePriceCurrency: "CNY",
      boxSequence: index + 1,
    };
  });
  const task = buildWmsPushTask({
    shipmentRecordId: result.shipmentRecordId,
    shipmentNo: result.shipmentNo,
    stockupOrderRecordId: payload.stockupOrderRecordId,
    warehouseOption,
    carrier: payload.carrier,
    trackingNo: payload.trackingNo,
    lines,
    createdBy: auth?.user?.displayName || auth?.user?.username || "",
  });
  const upserted = upsertWmsPushTask(cachedWmsStockupPushes, task);
  cachedWmsStockupPushes = upserted.store;
  if (upserted.created) saveWmsStockupPushCache();
  return publicWmsPushTasks({ tasks: [upserted.task] }, currentWmsWarehouseOptions())[0];
}

async function confirmWmsStockupPush(taskId, auth) {
  const task = (cachedWmsStockupPushes.tasks || []).find((item) => item.id === String(taskId || ""));
  if (!task) throw new Error("未找到 WMS 待推送任务，请刷新页面后重试。");
  if (task.status === "pushed") {
    return { ok: true, alreadyPushed: true, task: publicWmsPushTasks({ tasks: [task] }, currentWmsWarehouseOptions())[0] };
  }
  if (task.status === "pushing") throw new Error("该任务正在推送，请勿重复点击。");
  if (task.status === "needs_manual_check") throw new Error("WMS 返回结果不明确，请先到 WMS 按外部参考号核实，不能自动重试。");
  const connection = warehouseConnections.find((item) => item.id === task.warehouseConnectionId);
  if (!connection) throw new Error("任务对应的 WMS 仓库连接已不存在。");
  const effectiveConnection = effectiveWarehouseCreateConnection(connection);
  const capability = warehouseStockupCreateCapability(effectiveConnection);
  if (!capability.configured) throw new Error(capability.message);

  task.status = "pushing";
  task.attempts = Number(task.attempts || 0) + 1;
  task.confirmedAt = new Date().toISOString();
  task.confirmedBy = auth?.user?.displayName || auth?.user?.username || "";
  task.lastError = "";
  saveWmsStockupPushCache();
  let created;
  try {
    created = await createWarehouseStockupOrder(effectiveConnection, task.payloadSnapshot);
  } catch (error) {
    task.status = /避免重复建单|核实后再重试|fetch failed|abort|timeout|timed out|socket|network|ECONN|UND_ERR/i.test(error.message || "") ? "needs_manual_check" : "failed";
    task.lastError = error.message || "WMS 推送失败";
    saveWmsStockupPushCache();
    throw error;
  }

  task.status = "pushed";
  task.wmsOrderNo = created.orderNo;
  task.pushedAt = new Date().toISOString();
  task.lastError = "";
  saveWmsStockupPushCache();

  let writebackWarning = "";
  try {
    await updateJdyData(JIANYUN_FORMS.shipments, task.shipmentRecordId, {
      [JIANYUN_FORMS.shipments.fields.wmsInboundNo]: { value: created.orderNo },
      [JIANYUN_FORMS.shipments.fields.lastSyncedAt]: { value: new Date().toISOString() },
    });
  } catch (error) {
    writebackWarning = `WMS 已建单，但简道云回写失败：${error.message || "未知错误"}`;
    task.writebackWarning = writebackWarning;
    saveWmsStockupPushCache();
  }
  try {
    appendActionLog(auth, "确认推送 WMS 备货单", "wms_stockup_push", created.orderNo, {
      shipmentRecordId: task.shipmentRecordId,
      warehouseName: task.warehouseName,
      providerId: task.providerId,
      createMode: capability.createMode,
    });
  } catch (error) {
    writebackWarning = writebackWarning || `WMS 已建单，但操作日志写入失败：${error.message || "未知错误"}`;
  }
  return {
    ok: true,
    alreadyPushed: false,
    writebackWarning,
    task: publicWmsPushTasks({ tasks: [task] }, currentWmsWarehouseOptions())[0],
  };
}

const warehouseSyncFlights = new Map();

async function syncWarehouseSingleFlight(connection, taskName, syncer) {
  const key = `${String(connection?.id || connection?.warehouseId || "unknown")}:${String(taskName || "sync")}`;
  const active = warehouseSyncFlights.get(key);
  if (active) return active;
  const promise = Promise.resolve()
    .then(() => syncer(connection))
    .finally(() => {
      if (warehouseSyncFlights.get(key) === promise) warehouseSyncFlights.delete(key);
    });
  warehouseSyncFlights.set(key, promise);
  return promise;
}

function withTimeout(promise, timeoutMs, message) {
  const ms = Number(timeoutMs);
  if (!Number.isFinite(ms) || ms < 1000) return promise;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message || "请求超时");
      error.code = "SYNC_TIMEOUT";
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function updateResolvedWarehouseId(connection, result) {
  if (!result?.resolvedWarehouseId) return false;
  connection.resolvedWarehouseId = result.resolvedWarehouseId;
  if (connection.warehouseId === result.resolvedWarehouseId) return false;
  connection.warehouseId = result.resolvedWarehouseId;
  return true;
}

function providerName(providerId) {
  return WMS_PROVIDERS.find((provider) => provider.id === providerId)?.name || providerId;
}

function slugifyWarehouseId(name) {
  const base = String(name || "warehouse")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "warehouse"}-${Date.now().toString(36)}`;
}

function visibleWarehouseConnections(auth, connections = warehouseConnections) {
  return scopeMovementSources({ connections }, auth.user).connections;
}

function warehouseWriteAllowed(auth, previous, next) {
  const targets = [previous, next].filter(Boolean);
  if (visibleWarehouseConnections(auth, targets).length !== targets.length) return false;
  const { warehouseIds } = normalizeDataScopes(auth.user?.dataScopes);
  // An alias supplied in a create request cannot establish its own authorization.
  return Boolean(previous) || !warehouseIds.length || warehouseIds.includes(next.id);
}

function denyWarehouseWrite(res) {
  sendJson(res, 403, { ok: false, message: "仓库超出当前账号的数据范围，未写入配置。" });
}

function buildWarehouseConnection(payload, existingConnection = null) {
  const providerId = payload.providerId || existingConnection?.providerId || "sea_wms";
  const credentials = payload.credentials || {};
  const warehouseBinding = resolveWarehouseBinding({ ...payload, providerId }, existingConnection);
  const mergedCredentials = {
    appKey: payload.appKey || credentials.appKey || existingConnection?.credentials?.appKey || "",
    appSecret: payload.appSecret || credentials.appSecret || existingConnection?.credentials?.appSecret || "",
    clientId: payload.clientId || credentials.clientId || existingConnection?.credentials?.clientId || "",
    clientSecret: payload.clientSecret || credentials.clientSecret || existingConnection?.credentials?.clientSecret || "",
    token: payload.token || payload.appToken || credentials.token || credentials.appToken || existingConnection?.credentials?.token || "",
  };
  const credentialsConfigured = Object.values(mergedCredentials).some(Boolean);
  const requestedStatus = payload.status === undefined ? "" : String(payload.status || "").trim();
  const currentStatus = normalizeWarehouseConnectionStatus(existingConnection?.status, hasWarehouseCredentials(existingConnection || {}));
  const status = existingConnection && currentStatus === "已停用" && !requestedStatus
    ? "已停用"
    : normalizeWarehouseConnectionStatus(requestedStatus || (existingConnection ? currentStatus : ""), credentialsConfigured);
  return {
    ...(existingConnection || {}),
    id: existingConnection?.id || payload.id || slugifyWarehouseId(payload.name),
    name: payload.name || existingConnection?.name || "未命名仓库",
    country: payload.country || existingConnection?.country || "未配置国家",
    providerId,
    providerName: providerName(providerId),
    baseUrl: payload.baseUrl || existingConnection?.baseUrl || "待配置",
    warehouseCode: warehouseBinding.warehouseCode,
    warehouseId: warehouseBinding.warehouseId,
    status,
    lastSyncedAt: existingConnection?.lastSyncedAt || "",
    lastTestAt: existingConnection?.lastTestAt || "",
    lastTestStatus: existingConnection?.lastTestStatus || "",
    lastTestMessage: existingConnection?.lastTestMessage || "",
    resolvedWarehouseId: warehouseBinding.resolvedWarehouseId,
    orderSyncStrategy: payload.orderSyncStrategy || existingConnection?.orderSyncStrategy || (providerId === "yunwms_ru" ? "date_chunk" : "cursor"),
    skuMatched: existingConnection?.skuMatched || 0,
    syncScope: payload.syncScope?.length ? payload.syncScope : existingConnection?.syncScope || ["库存同步", "订单出库日报", "动销监控"],
    credentials: mergedCredentials,
  };
}

function pruneWarehouseCaches(warehouseIds) {
  const ids = new Set(warehouseIds.filter(Boolean));
  if (!ids.size) return;
  cachedWarehouseSync = {
    ...cachedWarehouseSync,
    products: (cachedWarehouseSync.products || []).filter((item) => !ids.has(item.warehouseId)),
    inventory: (cachedWarehouseSync.inventory || []).filter((item) => !ids.has(item.warehouseId)),
    results: (cachedWarehouseSync.results || []).filter((item) => !ids.has(item.warehouseId)),
  };
  cachedOrdersSync = {
    ...cachedOrdersSync,
    dataRevisionAt: new Date().toISOString(),
    orders: (cachedOrdersSync.orders || []).filter((item) => !ids.has(item.warehouseId)),
    results: (cachedOrdersSync.results || []).filter((item) => !ids.has(item.warehouseId)),
  };
  saveWarehouseCache(cachedWarehouseSync);
  saveOrderCache(cachedOrdersSync);
}

function parseRequestBody(req, maxBytes = Number.POSITIVE_INFINITY) {
  return new Promise((resolveBody, rejectBody) => {
    let body = "";
    let bytes = 0;
    let overflow = false;
    req.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        overflow = true;
        body = "";
        return;
      }
      if (!overflow) body += chunk;
    });
    req.on("end", () => {
      if (overflow) {
        rejectBody(Object.assign(new Error("请求内容超过允许大小。"), { statusCode: 413 }));
        return;
      }
      try {
        resolveBody(body ? JSON.parse(body) : {});
      } catch (error) {
        rejectBody(error);
      }
    });
    req.on("error", rejectBody);
  });
}

// 接口耗时记录（Server-Timing、慢接口、事件循环卡顿）；整库写盘的耗时也记为「主线程阻塞」。
const requestTiming = createRequestTiming({ slowMs: Number(process.env.SLOW_REQUEST_MS || 1000) });
setPersistBlockReporter((name, ms) => requestTiming.recordBlock(name, ms));

// Validators only identify the exact authorized snapshot, after all route checks.
// Rebuilding even an identical snapshot deliberately causes a cache miss.
const viewIds = new WeakMap();
const viewEncoder = createViewEncoder();
function sendView(req, res, payload, project = value => value) {
  const snapshot = payload;
  if (!snapshot || typeof snapshot !== "object") return sendJson(res, 200, payload);
  if (!viewIds.has(snapshot)) viewIds.set(snapshot, randomBytes(16).toString("hex"));
  const key = [viewIds.get(snapshot), req.url, req.headers.authorization, payload.scopeVersion, payload.reportVersion];
  const tag = 'W/"' + createHash("sha256").update(JSON.stringify(key)).digest("hex") + '"';
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("ETag", tag);
  if (req.headers["if-none-match"] !== tag) return sendJson(res, 200, project(payload), tag);
  res.writeHead(304, corsHeaders(corsAllowedOrigin));
  res.end();
}

function sendJson(res, status, payload, viewTag) {
  // 大响应在线程池里压缩，压缩期间其他请求照常处理；同一个响应只发一次。
  if (res.sendJsonPending || res.headersSent) {
    console.warn(`[sendJson] 重复响应已忽略：${status}`);
    return;
  }
  res.sendJsonPending = true;
  try { recordResponseMeta(res, status, payload); } catch { console.error("[access-audit] summary unavailable"); }
  let syncError = null;
  const encode = viewTag ? viewEncoder.encode.bind(null, viewTag) : encodeJsonResponseAsync;
  encode(payload, res.requestAcceptEncoding || "", (error, encoded) => {
    if (error) {
      // JSON 序列化失败是同步报告的，交给调用方原有的错误处理。
      res.sendJsonPending = false;
      syncError = error;
      return;
    }
    if (res.writableEnded || res.destroyed) return;
    res.timing?.setRawBytes(encoded.rawBytes);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(corsAllowedOrigin),
      ...(encoded.encoding ? { "Content-Encoding": encoded.encoding } : {}),
      "Content-Length": encoded.body.length,
    });
    res.end(encoded.body);
  });
  if (syncError) throw syncError;
}

const staticMimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

function isPathInside(root, target) {
  const path = relative(root, target);
  return path === "" || (!path.startsWith("..") && !/^[a-zA-Z]:/.test(path) && !path.startsWith("\\\\"));
}

function serveFile(req, res, filePath) {
  const stats = statSync(filePath);
  if (!stats.isFile()) return false;
  res.writeHead(200, {
    "Content-Type": staticMimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
    "Content-Length": stats.size,
    "Cache-Control": filePath.includes(`${resolve(distDir, "assets")}`) ? "public, max-age=31536000, immutable" : "no-cache",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
  });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(filePath).pipe(res);
  return true;
}

function serveDistFallback(req, res, url) {
  if (!["GET", "HEAD"].includes(req.method || "")) return false;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ai-videos/")) return false;
  const indexPath = resolve(distDir, "index.html");
  if (!existsSync(indexPath)) return false;

  let pathname = "/";
  try {
    pathname = decodeURIComponent(url.pathname || "/");
  } catch {
    sendJson(res, 400, { ok: false, message: "Bad URL encoding" });
    return true;
  }

  const requestedPath = pathname === "/" ? indexPath : resolve(distDir, `.${pathname}`);
  if (isPathInside(distDir, requestedPath) && existsSync(requestedPath)) {
    return serveFile(req, res, requestedPath);
  }

  const acceptsHtml = String(req.headers.accept || "").includes("text/html");
  const looksLikePageRoute = !extname(pathname);
  if (pathname === "/" || acceptsHtml || looksLikePageRoute) {
    return serveFile(req, res, indexPath);
  }
  return false;
}

function bearerToken(req) {
  return req.headers.authorization?.replace(/^Bearer\s+/i, "") || "";
}

function sessionRevoked(user, session) {
  return user.jdyRevokedAt >= session.issuedAt || user.sessionRevokedAt >= session.issuedAt;
}

function getAuth(req) {
  return authenticateSession(bearerToken(req), sessionSecret, req);
}

function authenticateSession(token, secret = sessionSecret, request) {
  const sessionUser = verifySessionToken(token, secret, { includeLoginEventId: true });
  if (sessionUser) {
    const currentUser = partners.access((cachedUsers.users || []).find((user) => user.id === sessionUser.id), sessionUser.issuedAt);
    if (!currentUser || currentUser.status === "disabled" || sessionRevoked(currentUser, sessionUser)) return { role: "guest", user: null };
    if (request) request.accessIdentity = { username: currentUser.username, displayName: currentUser.displayName,
      userId: currentUser.id, loginId: sessionUser.loginEventId || "" };
    return { role: currentUser.role, user: publicAccessUser(currentUser) };
  }
  return { role: "guest", user: null };
}

function writeCatalogImageCookie(res, user) {
  const token = user ? createSessionToken(user, mediaSessionSecret, mediaSessionSeconds * 1000) : "";
  res.setHeader("Set-Cookie", protectedCookie(catalogImageCookie, token, "/api/", token ? mediaSessionSeconds : 0, isProductionRuntime));
}

function catalogImageAuth(req) {
  const token = bearerToken(req);
  return token ? authenticateSession(token) : authenticateSession(namedCookie(req, catalogImageCookie), mediaSessionSecret);
}

function catalogImagePath(product, field) {
  return product[field] && privateCatalogImages.previewUrl(product[field]) ? catalogImagePrefix + catalogMediaKey(product, field) : "";
}

function catalogProductImages(product, auth) {
  const source = auth.user && privateCatalogImages.previewUrl(product.imageUrl);
  const imageUrl = source && hasFreshProviderImageUrl(source) ? source : catalogImagePath(product, "imageUrl");
  return { ...product, imageUrl, qualificationImageUrl: catalogImagePath(product, "qualificationImageUrl") };
}

function hasFreshProviderImageUrl(source) {
  const url = new URL(source);
  const expiry = Number(url.searchParams.get("e")) * 1000;
  return expiry > Date.now() + 120_000 && Boolean(url.searchParams.get("token"));
}

const catalogImageScopes = new WeakMap();
function findCatalogImage(auth, key) {
  if (!auth.user || !hasPermission(auth, "product_view")) return "";
  let byKey = catalogImageScopes.get(cachedProducts);
  if (!byKey) {
    byKey = new Map();
    for (const [kind, products] of [["catalog", cachedProducts.catalog || []], ["base", cachedProducts.productBase || []]]) {
      for (const product of products) {
        for (const field of ["imageUrl", "qualificationImageUrl"]) {
          if (product[field]) byKey.set(catalogMediaKey(product, field), { product, field, kind });
        }
      }
    }
    catalogImageScopes.set(cachedProducts, byKey);
  }
  const row = byKey.get(key);
  if (!row || (row.field === "qualificationImageUrl" && !hasPermission(auth, "qualifications"))) return "";
  const scopes = normalizeDataScopes(auth.user.dataScopes);
  if (row.kind === "base") {
    if (!canViewPartnerAssets(auth)) return "";
    if ((scopes.countries.length || scopes.skus.length) && !(cachedProducts.catalog || []).some(product =>
      (auth.role !== "distributor" || product.channel === "分销") && isWithinDataScope(product, scopes) &&
      [product.sku, product.skuNo].filter(Boolean).some(sku => [row.product.sku, row.product.skuNo].filter(Boolean).includes(sku)))) return "";
  } else if ((auth.role === "distributor" && row.product.channel !== "分销") || !isWithinDataScope(row.product, scopes)) return "";
  return row.product[row.field];
}

const anonymousApi = new Set(["GET /api/health", "GET /api/me", "GET /api/setup", "POST /api/setup/admin", "POST /api/login", "POST /api/distributor-applications"]);
function hasSeparateApiCredential(req, path) {
  if (path.startsWith("/api/collector/agent/")) return Boolean(collectorNodeFromRequest(req));
  if (path === "/api/collector/releases" && req.method === "POST") return collectorReleases.tokenValid(req.headers["x-release-token"]);
  if (path === "/api/shop-daily-report/ingest" || path === "/api/shop-daily-report/ingest/shops") return collectorIngestAuthorized(req);
  if (path === "/api/movement-history/compare") return getAgentAuth(req).credentialType === "agent_api_key";
  if (req.method === "GET" && (path.startsWith("/api/ai/uploads/") || path.startsWith("/api/ai/videos/"))) return canUseTongzhouAi(catalogImageAuth(req));
  return ["GET", "HEAD"].includes(req.method) && /^\/api\/wms\/product-attribute-images\/[a-f0-9]{64}\.(jpg|png|webp|gif)$/.test(path);
}

function getAuthForUserId(userId) {
  const id = String(userId || "").trim();
  if (!id) return { role: "guest", user: null };
  if (id === directAuth.user.id) return { role: directAuth.role, user: publicAccessUser(directAuth.user) };
  const currentUser = partners.access((cachedUsers.users || []).find((user) => user.id === id && user.status !== "disabled"));
  if (!currentUser || currentUser.role === "guest") return { role: "guest", user: null };
  return { role: currentUser.role, user: publicAccessUser(currentUser) };
}

function systemBackupAdmin(req, res) {
  const auth = getAuth(req);
  if (auth.role === "guest" || !auth.user?.id) {
    sendJson(res, 401, { ok: false, message: "请先登录管理员账号。" });
    return null;
  }
  if (auth.role !== "admin" || !hasPermission(auth, "system_backup") || ["system", "legacy-internal"].includes(auth.user.id)) {
    sendJson(res, 403, { ok: false, message: "系统备份仅允许使用账号密码登录的管理员操作。" });
    return null;
  }
  return auth;
}

const passwordReauthFailures = new Map();

function reauthenticateAccountPassword(auth, password) {
  const key = String(auth?.user?.id || "");
  const now = Date.now();
  const previous = passwordReauthFailures.get(key);
  if (previous?.blockedUntil > now) {
    throw Object.assign(new Error("管理员密码连续校验失败，请 15 分钟后重试。"), { statusCode: 429 });
  }
  if (String(password || "").length > 512) {
    throw Object.assign(new Error("管理员密码校验失败。"), { statusCode: 401 });
  }
  const user = (cachedUsers.users || []).find((item) => item.id === auth?.user?.id && item.status !== "disabled");
  if (!user || !authenticateLocalUser([user], user.username, String(password || ""), cachedUsers.roles)) {
    const recent = previous && now - previous.startedAt < 15 * 60_000 ? previous : { count: 0, startedAt: now, blockedUntil: 0 };
    recent.count += 1;
    if (recent.count >= 5) recent.blockedUntil = now + 15 * 60_000;
    passwordReauthFailures.set(key, recent);
    throw Object.assign(new Error("管理员密码校验失败。"), { statusCode: 401 });
  }
  passwordReauthFailures.delete(key);
  return user;
}

function reauthenticateHermesAction(auth, password) {
  if (!auth?.user?.id || ["system", "legacy-internal"].includes(auth.user.id)) return false;
  reauthenticateAccountPassword(auth, password);
  return true;
}

async function waitForSystemBackupApplicationIdle() {
  if (activeOrderSyncJobPromise) await Promise.resolve(activeOrderSyncJobPromise).catch(() => {});
  if (performanceAnalyticsMaterializationJob?.promise) await Promise.resolve(performanceAnalyticsMaterializationJob.promise).catch(() => {});
  while (scheduledInventorySnapshotRunning || scheduledOpeningSnapshotRunning || activeWarehouseReturnQueries.size) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
  }
  // 合并写盘的库：备份前把内存里未写的改动写完，备份文件才是最新的。
  flushAllPersistSchedulers();
  await drainStores();
}

function getAgentAuth(req) {
  const sessionAuth = getAuth(req);
  if (sessionAuth.role !== "guest") return sessionAuth;

  const apiKey = agentApiKeyStore.authenticate(bearerToken(req));
  const agentScopes = Array.isArray(apiKey?.scopes) ? apiKey.scopes : String(apiKey?.scope || "").split(/[ ,]+/).filter(Boolean);
  if (!apiKey || !agentScopes.includes("agent:read")) return sessionAuth;
  if ([directAuth.user.id, "legacy-internal"].includes(apiKey.userId)) {
    return {
      role: directAuth.role,
      user: publicAccessUser(directAuth.user),
      credentialType: "agent_api_key",
      apiKeyId: apiKey.id,
      agentScopes,
    };
  }

  const currentUser = partners.access((cachedUsers.users || []).find((user) => user.id === apiKey.userId), Date.parse(apiKey.createdAt) || 0);
  if (!currentUser || currentUser.status === "disabled" || currentUser.role === "guest") return sessionAuth;
  return {
    role: currentUser.role,
    user: publicAccessUser(currentUser),
    credentialType: "agent_api_key",
    apiKeyId: apiKey.id,
    agentScopes,
  };
}

function canViewPartnerAssets(auth) {
  return hasPermission(auth, "assets") || hasPermission(auth, "qualifications") || hasPermission(auth, "warehouse_info");
}

function canManage(auth) {
  return hasPermission(auth, "operations");
}

function canManageModule(auth, permission) {
  return canManage(auth) && hasPermission(auth, permission);
}

function hasAnyPermission(auth, permissions = []) {
  return permissions.some((permission) => hasPermission(auth, permission));
}

const stockupViewPermissions = [
  "stockup_workflow_view",
  "stockup_recommendations_view",
  "stockup_execution_view",
  "production_view",
];

function skuCodingActor(auth) {
  return { id: String(auth?.user?.id || "system"), name: String(auth?.user?.name || auth?.user?.username || "系统") };
}

function stockupPermissionForView(view) {
  if (view === "stockup-recommendations" || view === "dashboard") return "stockup_recommendations_view";
  if (view === "stockup-execution") return "stockup_execution_view";
  if (view === "production") return "production_view";
  return "stockup_workflow_view";
}

function canUseMiaoshouAlias(auth) {
  return hasPermission(auth, "miaoshou_alias");
}

function canUseMiaoshouListing(auth) {
  return hasPermission(auth, "miaoshou_listing");
}

function canUseMiaoshouAutomation(auth) {
  return hasPermission(auth, "miaoshou_automation");
}

function canConfigureMiaoshou(auth) {
  return hasPermission(auth, "miaoshou_config");
}

function canViewMiaoshouWorkspace(auth) {
  return canUseMiaoshouAutomation(auth) || canConfigureMiaoshou(auth);
}

function canAccessAfterSales(auth) {
  return hasPermission(auth, "after_sales_report") || hasPermission(auth, "after_sales_warehouse");
}

function canAccessWarehouseLiabilitySettlements(auth) {
  return hasPermission(auth, "warehouse_liability_settlement");
}

function canQueryWarehouseReturns(auth) {
  return hasPermission(auth, "warehouse_return_query") && ["admin", "direct"].includes(auth.user?.role || auth.role);
}

function warehouseReturnOptions(auth) {
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const warehouseIds = new Set(scopes.warehouseIds);
  const countries = new Set(scopes.countries.map(normalizedCountryKey).filter(Boolean));
  return warehouseConnections
    .filter((connection) => !warehouseIds.size || warehouseIds.has(String(connection.id || "").trim()))
    .filter((connection) => !countries.size || countries.has(normalizedCountryKey(connection.country)))
    .filter((connection) => ["sea_wms", "yunwms_ru"].includes(connection.providerId))
    .map((connection) => ({
      id: String(connection.id || "").trim(),
      name: String(connection.name || connection.id || "").trim(),
      country: String(connection.country || "").trim(),
      providerId: String(connection.providerId || "").trim(),
      providerName: String(connection.providerName || "").trim(),
      timezone: String(connection.timezone || "").trim(),
    }))
    .filter((connection) => connection.id && connection.name);
}

function warehouseReturnOrderMatches(value, candidate) {
  const normalized = normalizeReturnIdentifier(value);
  return Boolean(normalized) && normalized === normalizeReturnIdentifier(candidate);
}

function warehouseReturnLookupContext(input, auth) {
  const options = warehouseReturnOptions(auth);
  const selectedWarehouseId = String(input.warehouseId || "").trim();
  if (selectedWarehouseId && !options.some((option) => option.id === selectedWarehouseId)) {
    throw new WarehouseReturnQueryError("forbidden", "所选仓库不存在或不在当前账号的数据范围内。");
  }

  const orderMatches = input.queryType === "platform_order"
    ? (cachedOrdersSync.orders || []).filter((order) => [order.orderNo, order.orderId, order.externalOrderNo]
      .some((candidate) => warehouseReturnOrderMatches(input.query, candidate)))
    : [];
  const afterSalesMatches = input.queryType === "platform_order"
    ? (afterSalesService.list().tickets || []).filter((ticket) => warehouseReturnOrderMatches(input.query, ticket.originalOrderNumber))
    : [];
  const candidateWarehouseIds = [...new Set([
    ...orderMatches.map((order) => String(order.warehouseId || "").trim()),
    ...afterSalesMatches.map((ticket) => String(ticket.warehouseId || "").trim()),
  ].filter((warehouseId) => options.some((option) => option.id === warehouseId)))];
  const inferredWarehouseId = candidateWarehouseIds.length === 1 ? candidateWarehouseIds[0] : "";
  const lookupAliases = [...new Set([
    input.query,
    ...orderMatches.flatMap((order) => [order.orderNo, order.orderId, order.externalOrderNo]),
    ...afterSalesMatches.flatMap((ticket) => [ticket.originalOrderNumber, ticket.orderIdentity]),
  ].map((value) => String(value || "").trim()).filter(Boolean))];
  return {
    options,
    warehouseId: selectedWarehouseId || inferredWarehouseId || (options.length === 1 ? options[0].id : ""),
    inferred: !selectedWarehouseId && Boolean(inferredWarehouseId || options.length === 1),
    lookupAliases,
    lookupDates: [
      ...orderMatches.flatMap((order) => [order.shippedAt, order.createdAt, order.updatedAt]),
      ...afterSalesMatches.flatMap((ticket) => [ticket.createdAt, ticket.updatedAt]),
    ].filter(Boolean),
  };
}

function validateWarehouseReturnDateRange(input) {
  const dateFrom = String(input.dateFrom || "").trim();
  const dateTo = String(input.dateTo || "").trim();
  if (!dateFrom && !dateTo) return { dateFrom: "", dateTo: "" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
    throw new WarehouseReturnQueryError("invalid_input", "请选择完整的退货查询开始和结束日期。");
  }
  const fromTime = Date.parse(`${dateFrom}T00:00:00Z`);
  const toTime = Date.parse(`${dateTo}T23:59:59Z`);
  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime > toTime) {
    throw new WarehouseReturnQueryError("invalid_input", "退货查询时间范围无效。");
  }
  if (toTime - fromTime > 90 * 24 * 60 * 60 * 1000) {
    throw new WarehouseReturnQueryError("invalid_input", "单次最多查询90天，请缩小时间范围后重试。");
  }
  return { dateFrom, dateTo };
}

function warehouseReturnProductIndex() {
  const index = new Map();
  for (const product of [...(cachedProducts.catalog || []), ...(cachedProducts.productBase || [])]) {
    const identifiers = new Set([product.sku, product.skuNo, product.countrySku].map(normalizeReturnIdentifier).filter(Boolean));
    for (const identifier of identifiers) {
      const candidates = index.get(identifier) || [];
      candidates.push(product);
      index.set(identifier, candidates);
    }
  }
  return index;
}

function warehouseReturnProduct(item, country, productIndex) {
  const sku = normalizeReturnIdentifier(item.sku);
  if (!sku) return null;
  const candidates = productIndex.get(sku) || [];
  return candidates.find((product) => normalizedCountryKey(product.country) === normalizedCountryKey(country)) || candidates[0] || null;
}

function enrichWarehouseReturnOrders(orders, auth) {
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const productIndex = warehouseReturnProductIndex();
  return (orders || []).map((order) => {
    const items = (order.items || [])
      .filter((item) => !scopes.skus.length || scopes.skus.includes(normalizeReturnIdentifier(item.sku)))
      .map((item) => {
        const product = warehouseReturnProduct(item, order.country, productIndex);
        return {
          ...item,
          productName: item.productName || product?.name || product?.nameEn || item.sku,
          imageUrl: item.imageUrl || product?.imageUrl || product?.qualificationImageUrl || "",
        };
      });
    return { ...order, items };
  }).filter((order) => !scopes.skus.length || order.items.length > 0);
}

function overseasReconciliationWarehouses(auth) {
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const warehouseIds = new Set(scopes.warehouseIds);
  const countries = new Set(scopes.countries.map(normalizedCountryKey).filter(Boolean));
  return warehouseConnections
    .filter((connection) => normalizedCountryKey(connection.country) !== normalizedCountryKey("中国"))
    .filter((connection) => !warehouseIds.size || warehouseIds.has(String(connection.id || "").trim()))
    .filter((connection) => !countries.size || countries.has(normalizedCountryKey(connection.country)))
    .map((connection) => ({
      id: String(connection.id || "").trim(),
      name: String(connection.name || connection.id || "").trim(),
      country: String(connection.country || "").trim(),
      providerId: String(connection.providerId || "").trim(),
      providerName: String(connection.providerName || "").trim(),
      timezone: String(connection.timezone || "").trim(),
    }))
    .filter((connection) => connection.id && connection.name);
}

function reconciliationDateKey(value) {
  return String(value || "").match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || "";
}

function splitReconciliationDateRange(from, to, maxDays = 90) {
  const output = [];
  let cursor = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  if (!Number.isFinite(cursor) || !Number.isFinite(end) || cursor > end) return output;
  while (cursor <= end) {
    const chunkEnd = Math.min(end, cursor + (maxDays - 1) * 24 * 60 * 60 * 1000);
    output.push({
      dateFrom: new Date(cursor).toISOString().slice(0, 10),
      dateTo: new Date(chunkEnd).toISOString().slice(0, 10),
    });
    cursor = chunkEnd + 24 * 60 * 60 * 1000;
  }
  return output;
}

function reconciliationSkuAllowed(item, scopes) {
  if (!scopes.skus.length) return true;
  return scopes.skus.includes(normalizeReturnIdentifier(item?.sku || item?.countrySku));
}

function reconciliationWarehouseAllowed(item, allowedWarehouseIds) {
  return allowedWarehouseIds.has(String(item?.warehouseId || item?.destinationWarehouseId || "").trim());
}

async function overseasReconciliationPayload(auth, input = {}) {
  const cacheKey = derivedResponseKey(`overseas-reconciliation:${JSON.stringify(input)}`, auth);
  const cached = cachedDerivedResponse(cacheKey);
  if (cached) return cached;
  const timingStartedAt = performance.now();
  let timingMarkAt = timingStartedAt;
  const timings = {};
  const markTiming = (name) => {
    const now = performance.now();
    timings[name] = Math.round(now - timingMarkAt);
    timingMarkAt = now;
  };
  const period = ["week", "month", "quarter", "year", "custom"].includes(String(input.period)) ? String(input.period) : "month";
  const ranges = resolveOverseasReconciliationRanges({
    period,
    anchorDate: String(input.anchorDate || dateKeyInTimezone(new Date(), inventorySnapshotTimezone)),
    from: String(input.from || ""),
    to: String(input.to || ""),
  });
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const warehouses = overseasReconciliationWarehouses(auth);
  const allowedWarehouseIds = new Set(warehouses.map((item) => item.id));
  const timezone = safeTimezone(input.timezone || movementHistoryTimezone, movementHistoryTimezone);
  const stockupFacts = stockupCollaborationService.reconciliationFacts({ from: ranges.previous.from, to: ranges.current.to }, {
    auth,
    viewAll: true,
    viewCost: false,
    revealSupplier: false,
    countries: scopes.countries,
    warehouseIds: warehouses.length ? warehouses.map((item) => item.id) : ["__no_overseas_warehouse__"],
    skus: scopes.skus,
  });
  markTiming("stockupFacts");
  const snapshotBoundaryDates = [
    addBusinessDays(ranges.previous.from, -1),
    ranges.previous.to,
    addBusinessDays(ranges.current.from, -1),
    ranges.current.to,
  ];
  const exactInventorySnapshot = (date) => {
    if (timezone !== openingSnapshotTimezone) return null;
    const next = addBusinessDays(date, 1);
    const batches = resolveDailyOpening(next, allowedWarehouseIds, cachedInventorySnapshots, legacyOpeningByDate[next] || []);
    if (batches.size === allowedWarehouseIds.size && batches.size) {
      return { date, timezone, capturedAt: [...batches.values()].map((item) => item.capturedAt).sort().at(-1),
        rows: [...batches.values()].flatMap((item) => item.rows) };
    }
    return (cachedInventorySnapshots.snapshots || []).find((item) => item.date === date
      && [...allowedWarehouseIds].every((id) => (item.rows || []).some((row) => row.warehouseId === id))) || null;
  };
  const snapshots = [...new Map(snapshotBoundaryDates
    .map((to) => exactInventorySnapshot(to) || movementHistoryStore.getLatestSnapshot({ to, timezone }, { includeRows: true }))
    .filter(Boolean)
    .map((snapshot) => [`${snapshot.date}:${snapshot.timezone}:${snapshot.capturedAt || ""}`, snapshot])).values()].map((snapshot) => ({
    ...snapshot,
    rows: (snapshot.rows || []).filter((row) => reconciliationWarehouseAllowed(row, allowedWarehouseIds) && reconciliationSkuAllowed(row, scopes)),
  }));
  markTiming("snapshots");
  const dailyLedgerCoverage = inventoryLedgerStore.getDailyLedgerCoverage({
    warehouseIds: [...allowedWarehouseIds],
    skus: scopes.skus,
    timezone,
  });
  const dailyLedgerCoversComparison = allowedWarehouseIds.size > 0
    && dailyLedgerCoverage.from
    && dailyLedgerCoverage.from <= ranges.previous.from
    && dailyLedgerCoverage.to >= ranges.current.to;
  const month = ranges.current.from.slice(0, 7);
  const completeCalendarMonth = ranges.current.from === month + "-01" && monthlyPeriod(month).to === ranges.current.to;
  const auditedMonth = completeCalendarMonth && timezone === openingSnapshotTimezone
    ? useReviewedOutbound(monthlyWarehouseEvidence(warehouseEvidenceStore, month), annualWarehouseReview, month) : null;
  const auditedIds = new Set(Object.keys(auditedMonth?.warehouses || {}).filter((id) => allowedWarehouseIds.has(id)));
  const dailyLedgerRows = !auditedIds.size && dailyLedgerCoversComparison ? (await inventoryLedgerStore.readDailyLedger({
    warehouseIds: [...allowedWarehouseIds],
    from: ranges.previous.from,
    to: ranges.current.to,
    timezone,
  })).filter((row) => reconciliationWarehouseAllowed(row, allowedWarehouseIds) && reconciliationSkuAllowed(row, scopes)) : [];
  markTiming("dailyLedger");
  // The synchronized order snapshot is already decoded and kept in memory for
  // analytics. Reusing it here avoids asking sql.js to materialize and JSON.parse
  // more than 100k payload rows again for every reconciliation cache miss.
  const outboundOrders = (cachedOrdersSync.orders || []).filter((order) => {
    if (!reconciliationWarehouseAllowed(order, allowedWarehouseIds) || !reconciliationSkuAllowed(order, scopes)) return false;
    const date = reconciliationDateKey(order.shippedAt || order.createdAt);
    return date >= ranges.previous.from && date <= ranges.current.to
      && (!auditedIds.has(order.warehouseId) || date < ranges.current.from);
  });
  const auditedAllowed = (row) => auditedIds.has(row.warehouseId) && reconciliationSkuAllowed(row, scopes);
  for (const row of auditedMonth?.shipments || []) {
    if (!auditedAllowed(row)) continue;
    outboundOrders.push({ ...row, orderId: row.wmsOrderNo, orderNo: row.wmsOrderNo, externalOrderNo: row.orderNo });
  }
  const inboundReceipts = (stockupFacts.inboundReceipts || []).filter((row) => !auditedIds.has(row.warehouseId)
    || reconciliationDateKey(row.arrivedAt || row.receivedAt || row.createdAt) < ranges.current.from);
  for (const row of auditedMonth?.inbounds || []) {
    if (auditedAllowed(row)) inboundReceipts.push({ ...row, arrivedAt: row.receivedAt, shelvedQty: row.quantity });
  }
  markTiming("outboundOrders");
  const currentOutboundOrders = outboundOrders.filter((order) => {
    const date = reconciliationDateKey(order.shippedAt || order.createdAt);
    return date >= ranges.current.from && date <= ranges.current.to;
  });
  const platformBundleWindow = performanceAnalyticsStore.listMiaoshouOrderBundles({
    from: addBusinessDays(ranges.current.from, -1),
    to: addBusinessDays(ranges.current.to, 1),
  });
  markTiming("platformBundles");
  const platformBundleOrderIds = new Set(platformBundleWindow.orders
    .filter((order) => {
      const date = miaoshouBusinessDate(order.paidAt || order.orderStartedAt, order.site);
      return date >= ranges.current.from && date <= ranges.current.to;
    })
    .map((order) => String(order.identity || "")));
  const platformBundles = {
    orders: platformBundleWindow.orders.filter((order) => platformBundleOrderIds.has(String(order.identity || ""))),
    items: platformBundleWindow.items.filter((item) => platformBundleOrderIds.has(String(item.orderIdentity || ""))),
  };
  const platformCoverageComplete = canManage(auth);
  const visiblePlatformNumbers = new Set(currentOutboundOrders.flatMap((order) => [
    order.externalOrderNo,
    order.platformOrderSn,
    order.referenceNo,
    order.refrenceNo,
    order.orderNo,
  ]).map(normalizeReturnIdentifier).filter(Boolean));
  const platformOrders = platformCoverageComplete
    ? platformBundles.orders
    : platformBundles.orders.filter((order) => visiblePlatformNumbers.has(normalizeReturnIdentifier(order.platformOrderSn)));
  const platformOrderIds = new Set(platformOrders.map((order) => String(order.identity || "")));
  const outboundOrderReconciliation = buildOutboundOrderReconciliation({
    wmsOrders: currentOutboundOrders,
    platformOrders,
    platformItems: platformBundles.items.filter((item) => platformOrderIds.has(String(item.orderIdentity || ""))),
    platformCoverage: platformCoverageComplete ? "imported_platform_only" : "scoped_to_wms",
  });
  markTiming("outboundReconciliation");
  const returnOrders = enrichWarehouseReturnOrders((cachedOverseasInventoryReconciliation.orders || [])
    .filter((order) => allowedWarehouseIds.has(String(order.warehouseId || "").trim())), auth);
  markTiming("returnEnrichment");
  const afterSalesTickets = afterSalesService.list({ dataScopes: warehouseCollaborationDataScopes(auth) }).tickets;
  markTiming("afterSales");
  const returnOptions = warehouseReturnOptions(auth);
  const relevantStates = returnOptions.map((warehouse) => cachedOverseasInventoryReconciliation.warehouseStates?.[warehouse.id] || {
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    country: warehouse.country,
    complete: false,
    error: "尚未同步",
  });
  const returnSource = summarizeReturnSource({
    states: relevantStates,
    requiredRange: { from: ranges.previous.from, to: ranges.current.to },
    staleAfterMs: warehouseReturnFactStaleAfterMs,
  });
  const orderComplete = (auditedIds.size > 0 && auditedIds.size === allowedWarehouseIds.size) || !(cachedOrdersSync.results || []).some((result) => allowedWarehouseIds.has(String(result.warehouseId || "")) && (result.ok === false || result.orderApiComplete === false || result.orderApiReachedPageLimit));
  const inboundSyncedAt = [...(stockupFacts.inboundReceipts || []), ...(stockupFacts.inboundShipments || [])]
    .map((item) => String(item.arrivedAt || item.actualShippedAt || ""))
    .sort()
    .at(-1) || "";
  const transferSyncedAt = (dailyLedgerRows || [])
    .map((item) => String(item.updatedAt || item.bizDate || ""))
    .filter(Boolean)
    .sort()
    .at(-1) || "";
  const payload = buildOverseasInventoryReconciliation({
    ranges,
    period,
    anchorDate: String(input.anchorDate || ""),
    from: String(input.from || ""),
    to: String(input.to || ""),
    timezone,
    snapshots,
    dailyLedgerRows,
    warehouses,
    outboundOrders,
    outboundOrderReconciliation,
    inboundReceipts,
    inboundShipments: stockupFacts.inboundShipments || [],
    inventoryMovements: inventoryMovementsFromDailyLedger(dailyLedgerRows),
    wmsReturnOrders: returnOrders,
    afterSalesTickets,
    claimMap: cachedOverseasInventoryReconciliation.claims || {},
    sources: {
      inventorySyncedAt: cachedWarehouseSync.syncedAt || movementHistoryStore.getMetadata().lastSnapshotAt || "",
      ordersSyncedAt: cachedOrdersSync.syncedAt || "",
      orderComplete,
      inboundSyncedAt,
      transferSyncedAt,
      returnSource,
    },
  });
  markTiming("payloadBuild");
  const totalMs = Math.round(performance.now() - timingStartedAt);
  if (totalMs >= 1_000) console.log(`[overseas-reconciliation] ${JSON.stringify({
    totalMs,
    timings,
    snapshots: snapshots.length,
    dailyLedgerRows: dailyLedgerRows.length,
    outboundOrders: outboundOrders.length,
    platformOrders: platformBundles.orders.length,
    platformItems: platformBundles.items.length,
    returnOrders: returnOrders.length,
    afterSalesTickets: afterSalesTickets.length,
  })}`);
  return cacheDerivedResponse(cacheKey, payload);
}

const monthlyConsumptionSnapshots = new Map();
const monthlyConsumptionSnapshotTtl = 10 * 60_000;

function monthlyConsumptionAccess(auth) {
  return JSON.stringify([auth.user?.id || auth.user?.username, auth.role,
    auth.user?.permissions, normalizeDataScopes(auth.user?.dataScopes)]);
}

function monthlyConsumptionPayload(auth, input) {
  const now = new Date();
  const today = dateKeyInTimezone(now, openingSnapshotTimezone);
  const month = String(input.month || addBusinessDays(today.slice(0, 7) + "-01", -1).slice(0, 7));
  const range = monthlyPeriod(month);
  if (month > today.slice(0, 7)) throw new Error("请选择本月或更早的月份。");
  const mode = String(input.mode || "shipment");
  const filters = { month, mode, warehouseId: String(input.warehouseId || "").trim(), sku: String(input.sku || "").trim().slice(0, 150) };
  const access = monthlyConsumptionAccess(auth);
  const cacheKey = derivedResponseKey("monthly-consumption:" + access + JSON.stringify(filters), auth);
  for (const [id, entry] of monthlyConsumptionSnapshots) {
    if (now.getTime() - entry.createdAt > monthlyConsumptionSnapshotTtl) monthlyConsumptionSnapshots.delete(id);
    else if (entry.cacheKey === cacheKey) return entry;
  }
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const warehouses = overseasReconciliationWarehouses(auth);
  const allowed = new Set(warehouses.map((warehouse) => warehouse.id));
  const opening = resolveDailyOpening(range.from, allowed, cachedInventorySnapshots, legacyOpeningByDate[range.from] || []);
  const openingRows = [...opening.values()].flatMap(({ rows }) => rows).filter((item) => reconciliationSkuAllowed(item, scopes));
  const sources = Object.fromEntries(warehouses.map((warehouse) => {
    const orders = (cachedOrdersSync.results || []).find((item) => item.warehouseId === warehouse.id);
    const returns = cachedOverseasInventoryReconciliation.warehouseStates?.[warehouse.id];
    return [warehouse.id, {
      shipments: { windows: monthlyShipmentWindows(warehouse.id), syncedAt: orders?.lastSuccessfulAt || orders?.backgroundCompletedAt || "",
        error: orders?.reportCoverageDisputes?.[month]?.reason ||
          (orders?.ok === false || orders?.orderApiComplete === false || orders?.orderApiReachedPageLimit ? "最近一次出库同步未完整完成" : "") },
      returns: { windows: returns?.windows, syncedAt: returns?.syncedAt || "",
        error: returns?.error ? "最近一次退货同步未完整完成" : returns?.olderOpenIncomplete ? "部分较早的未结退货未更新" : "" },
      openingCapturedAt: opening.get(warehouse.id)?.capturedAt || "",
      openingSource: opening.get(warehouse.id)?.source || "",
    }];
  }));
  let data = buildMonthlyConsumption({
    ...filters, now, warehouses, sources, openingRows, allowedSkus: scopes.skus,
    orders: (cachedOrdersSync.orders || []).filter((item) => reconciliationWarehouseAllowed(item, allowed) && reconciliationSkuAllowed(item, scopes)),
    returnOrders: (cachedOverseasInventoryReconciliation.orders || []).filter((item) => allowed.has(item.warehouseId)),
    returnHistory: cachedOverseasInventoryReconciliation.monthlyHistory || {},
    tickets: afterSalesService.list({ dataScopes: warehouseCollaborationDataScopes(auth) }).tickets,
  });
  if (mode === "warehouse") {
    const closing = resolveDailyOpening(range.until, allowed, cachedInventorySnapshots, legacyOpeningByDate[range.until] || []);
    data = extendMonthlyWarehouseReport(data, { opening, closing, allowedSkus: scopes.skus,
      receipts: cachedStockupSync.monthlyReceipts || [], receiptSources: cachedStockupSync.results || [],
      evidence: useReviewedOutbound(monthlyWarehouseEvidence(warehouseEvidenceStore, month), annualWarehouseReview, month),
    });
    data = applyAnnualWarehouseReview(data, annualWarehouseReview, scopes.skus);
  }
  const snapshot = randomBytes(18).toString("hex");
  const entry = { data, snapshot, access, cacheKey, createdAt: now.getTime(), warehouses: warehouses.map(({ id, name }) => ({ id, name })) };
  monthlyConsumptionSnapshots.set(snapshot, entry);
  while (monthlyConsumptionSnapshots.size > 8) monthlyConsumptionSnapshots.delete(monthlyConsumptionSnapshots.keys().next().value);
  return entry;
}

function monthlyShipmentWindows(warehouseId) {
  const persisted = (cachedOrdersSync.results || []).find((row) => row.warehouseId === warehouseId)?.coverageWindows;
  if (Array.isArray(persisted)) return persisted;
  let windows = [];
  for (const job of cachedOrderSyncJobs.jobs || []) {
    if (!job.results?.some((row) => row.warehouseId === warehouseId && row.published && row.ok !== false)) continue;
    for (const chunk of job.chunks || []) {
      if (chunk.warehouseId === warehouseId && chunk.status === "completed" && chunk.from && chunk.to) {
        windows = mergeMonthlyCoverage(windows, chunk);
      }
    }
  }
  return windows;
}

async function refreshOverseasReconciliationReturns(auth, input = {}, { buildPayload = true } = {}) {
  const period = ["week", "month", "quarter", "year", "custom"].includes(String(input.period)) ? String(input.period) : "month";
  const ranges = resolveOverseasReconciliationRanges({
    period,
    anchorDate: String(input.anchorDate || dateKeyInTimezone(new Date(), inventorySnapshotTimezone)),
    from: String(input.from || ""),
    to: String(input.to || ""),
  });
  const dateFrom = ranges.previous.from;
  const today = dateKeyInTimezone();
  const dateTo = ranges.current.to > today ? today : ranges.current.to;
  if (dateFrom > dateTo) throw new WarehouseReturnQueryError("invalid_input", "退货同步范围超出已发生日期。");
  const requestedId = String(input.warehouseId || "").trim();
  const options = warehouseReturnOptions(auth);
  const optionIds = new Set(options.map((item) => item.id));
  if (requestedId && !optionIds.has(requestedId)) throw new WarehouseReturnQueryError("forbidden", "当前账号无权同步该仓库退货。");
  const targetConnections = warehouseConnections.filter((connection) => optionIds.has(String(connection.id || "")) &&
    (!requestedId || connection.id === requestedId));
  const updates = new Map();
  let succeeded = 0;
  let failed = 0;
  let retryableFailed = 0;
  for (const connection of targetConnections) {
    const startedAt = new Date().toISOString();
    try {
      const orders = [];
      let windows = [];
      let pagesRead = 0;
      let readError = "";
      const isSea = connection.providerId === "sea_wms";
      const read = (dateFrom, dateTo) => listWarehouseReturns(effectiveWarehouseReturnConnection(connection), {
        warehouseId: connection.id, dateFrom, dateTo,
      }, { timeoutMs: Math.min(25_000, warehouseReturnQueryTimeoutMs), maxPages: warehouseReturnQueryMaxPages });
      for (const chunk of splitReconciliationDateRange(dateFrom, dateTo, isSea ? 7 : 90)) {
        try {
          const result = await readMonthlyReturnWindow(chunk.dateFrom, chunk.dateTo, read, isSea);
          orders.push(...result.orders);
          for (const window of result.windows) windows = mergeMonthlyCoverage(windows, window);
          pagesRead += result.pagesRead;
        } catch (error) {
          readError = String(error?.message || error);
          if (error?.code === "unconfigured") break;
        }
      }
      const complete = windows.some((window) => window.from <= dateFrom && window.to >= dateTo);
      let olderOpenIncomplete = false;
      if (complete && connection.providerId === "sea_wms") {
        const older = (cachedOverseasInventoryReconciliation.orders || []).filter((order) =>
          order.warehouseId === connection.id && !["draft", "cancelled"].includes(order.status) &&
          reconciliationDateKey(order.createdAt || order.submittedAt) < dateFrom &&
          ([order.signedAt, order.completedAt].some((value) => {
            const date = reconciliationDateKey(value);
            return date && date >= dateFrom && date <= dateTo;
          }) || (order.items || []).some((item) => item.expectedQty > item.receivedQty ||
            item.receivedQty > item.restockedQty + item.scrappedQty)));
        const idByNumber = new Map(older.map((order) => [order.warehouseReturnId || order.id?.split(":").at(-1), order]));
        const ids = [...idByNumber.keys()].filter((id) => /^\d+$/.test(id || ""));
        olderOpenIncomplete = ids.length !== idByNumber.size || ids.length > 200;
        for (let index = 0; index < Math.min(200, ids.length); index += 50) {
          const requested = ids.slice(index, index + 50);
          try {
            const targeted = await listWarehouseReturns(effectiveWarehouseReturnConnection(connection), {
              warehouseId: connection.id, warehouseReturnIds: requested,
            }, { timeoutMs: Math.min(25_000, warehouseReturnQueryTimeoutMs), maxPages: warehouseReturnQueryMaxPages });
            const returned = new Set(targeted.orders.map((order) => order.warehouseReturnId));
            if (!targeted.complete || requested.some((id) => !returned.has(id))) olderOpenIncomplete = true;
            if (targeted.complete) orders.push(...targeted.orders);
            pagesRead += targeted.pagesRead;
          } catch {
            olderOpenIncomplete = true;
          }
        }
      }
      const uniqueOrders = [...new Map(orders.map((order) => [returnOrderKey(order), order]).filter(([key]) => key)).values()];
      updates.set(connection.id, { orders: uniqueOrders, windows, state: {
        warehouseId: connection.id,
        warehouseName: connection.name,
        country: connection.country,
        attemptedAt: startedAt,
        syncedAt: new Date().toISOString(),
        from: dateFrom,
        to: dateTo,
        count: uniqueOrders.length,
        pagesRead,
        complete,
        olderOpenIncomplete,
        error: complete ? "" : (readError || "部分日期未完整读取，保留之前核对通过的数据"),
      } });
      if (complete) succeeded += 1;
      else {
        failed += 1;
        if (!/requires an explicit warehouse_code/i.test(readError)) retryableFailed += 1;
      }
    } catch (error) {
      const errorMessage = error?.message || "WMS 退货事实同步失败。";
      updates.set(connection.id, { orders: [], state: {
        warehouseId: connection.id,
        warehouseName: connection.name,
        country: connection.country,
        attemptedAt: startedAt,
        attemptedFrom: dateFrom,
        attemptedTo: dateTo,
        complete: false,
        error: errorMessage,
      } });
      failed += 1;
      if (!/requires an explicit warehouse_code/i.test(errorMessage)) retryableFailed += 1;
    }
  }
  const previous = cachedOverseasInventoryReconciliation;
  const nextStates = { ...previous.warehouseStates };
  const byId = new Map((previous.orders || []).map((order) => [returnOrderKey(order), order]).filter(([key]) => key));
  let monthlyHistory = previous.monthlyHistory || {};
  for (const [id, { orders, windows, state }] of updates) {
    const last = nextStates[id];
    if (last?.attemptedAt > state.attemptedAt) continue;
    if (state.complete || orders.length || windows?.length) {
      const observedAt = state.syncedAt;
      if (!last?.windows) {
        monthlyHistory = recordMonthlyReturns(monthlyHistory,
          (previous.orders || []).filter((order) => order.warehouseId === id && order.items?.some((item) => item.monthly)),
          last?.syncedAt || observedAt);
      }
      for (const order of orders) {
        const key = returnOrderKey(order);
        const saved = byId.get(key);
        if (!saved?.updatedAt || !order.updatedAt || order.updatedAt >= saved.updatedAt) byId.set(key, order);
      }
      monthlyHistory = recordMonthlyReturns(monthlyHistory, orders.map((order) => byId.get(returnOrderKey(order))), observedAt);
      nextStates[id] = { ...state, windows: windows.reduce(mergeMonthlyCoverage, last?.windows || []) };
    } else {
      const { syncedAt, from, to, ...failure } = state;
      nextStates[id] = { ...last, ...failure, attemptedFrom: dateFrom, attemptedTo: dateTo };
    }
  }
  const nextOrders = [...byId.values()];
  cachedOverseasInventoryReconciliation = {
    ...previous, updatedAt: new Date().toISOString(), orders: nextOrders, warehouseStates: nextStates, monthlyHistory,
  };
  saveJsonCache(overseasInventoryReconciliationCachePath, cachedOverseasInventoryReconciliation, 0);
  invalidateDerivedResponses();
  const refresh = {
    targets: targetConnections.length,
    ...(requestedId ? { warehouseId: requestedId } : {}),
    succeeded,
    failed,
    retryableFailed,
    from: dateFrom,
    to: dateTo,
    orders: nextOrders.length,
    attemptedAt: cachedOverseasInventoryReconciliation.updatedAt,
  };
  if (!buildPayload) return refresh;
  return { ...(await overseasReconciliationPayload(auth, input)), refresh };
}

function reconciliationReturnFactExists(factId) {
  for (const order of cachedOverseasInventoryReconciliation.orders || []) {
    const items = Array.isArray(order.items) && order.items.length ? order.items : [{ id: "unknown", sku: "" }];
    for (const item of items) {
      const sku = normalizeReturnIdentifier(item.sku || item.skuNo || item.id);
      const candidate = `${String(order.id || order.returnOrderNumber || "")}::${sku || String(item.id || "unknown")}`;
      if (candidate === factId) return order;
    }
  }
  return null;
}

function warehouseReturnQueryErrorStatus(error) {
  if (error?.code === "forbidden") return 403;
  if (error?.code === "timeout") return 504;
  if (error?.code === "provider_error" || error?.code === "invalid_response") return 502;
  if (error?.code === "cancelled") return 409;
  return 400;
}

function canAccessWarehouseTickets(auth) {
  return hasPermission(auth, "warehouse_ticket_report") || hasPermission(auth, "warehouse_ticket_warehouse");
}

function warehouseCollaborationDataScopes(auth) {
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  if (auth.user?.role !== "warehouse" || scopes.warehouseIds.length) return scopes;
  // 历史仓库账号若尚未绑定仓库，默认看不到任何仓库数据，避免空范围被解释为“全部”。
  return { ...scopes, warehouseIds: ["__warehouse_unassigned__"] };
}

function warehouseAccountScopeError(role, dataScopes) {
  if (role !== "warehouse") return "";
  const scopes = normalizeDataScopes(dataScopes);
  if (!scopes.warehouseIds.length) return "仓库操作员必须至少绑定一个仓库；未绑定仓库的账号默认看不到任何售后单或工单。";
  const knownWarehouseIds = new Set(warehouseConnections.map((warehouse) => String(warehouse.id || "").trim()).filter(Boolean));
  const unknownWarehouseIds = scopes.warehouseIds.filter((warehouseId) => !knownWarehouseIds.has(warehouseId));
  return unknownWarehouseIds.length ? `仓库不存在或已停用：${unknownWarehouseIds.join("、")}` : "";
}

function warehouseTicketCreatedByFilter(auth, requestedMine = false) {
  const reportOnly = hasPermission(auth, "warehouse_ticket_report")
    && !hasPermission(auth, "warehouse_ticket_warehouse")
    && !canManage(auth);
  return requestedMine || reportOnly ? String(auth.user?.id || "").trim() : "";
}

function afterSalesCreatedByFilter(auth, requestedMine = false) {
  const reportOnly = hasPermission(auth, "after_sales_report")
    && !hasPermission(auth, "after_sales_warehouse")
    && !canManage(auth);
  return requestedMine || reportOnly ? String(auth.user?.id || "").trim() : "";
}

function requestOrigin(req) {
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${protocol}://${host}`;
}

function canViewInternalCatalog(auth) {
  return hasPermission(auth, "direct_price");
}

function canUseTongzhouAi(auth) {
  return auth.role !== "guest" && hasPermission(auth, "tongzhou_ai");
}

function canvasAiErrorStatus(error) {
  if (error instanceof TongzhouCanvasApiError && [400, 401, 402, 403, 409, 422, 429, 503].includes(error.status)) return error.status;
  return 400;
}

function canvasAiErrorPayload(error, fallback) {
  return {
    ok: false,
    message: error?.message || fallback,
    ...(error instanceof TongzhouCanvasApiError && error.code ? { code: error.code } : {}),
    ...(error instanceof TongzhouCanvasApiError && error.requestId ? { requestId: error.requestId } : {}),
  };
}

function dateKeyInTimezone(date = new Date(), timeZone = inventorySnapshotTimezone) {
  return formatDateKeyInTimezone(date, timeZone);
}

function minutesInTimezone(date = new Date(), timeZone = inventorySnapshotTimezone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

function safeTimezone(value, fallback = movementHistoryTimezone) {
  const candidate = String(value || fallback || "Asia/Shanghai").trim();
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return fallback || "Asia/Shanghai";
  }
}

function productNameBySku() {
  const names = new Map();
  for (const product of cachedProducts.catalog || []) {
    if (product.sku) names.set(String(product.sku).toLowerCase(), product.name || product.nameEn || product.sku);
  }
  for (const product of cachedProducts.productBase || []) {
    if (product.sku && !names.has(String(product.sku).toLowerCase())) {
      names.set(String(product.sku).toLowerCase(), product.name || product.nameEn || product.sku);
    }
  }
  return names;
}

function buildInventorySnapshotRows(inventory = cachedWarehouseSync.inventory, syncedAt = cachedWarehouseSync.syncedAt) {
  const names = productNameBySku();
  return (inventory || []).map((item) => ({
    warehouseId: item.warehouseId || "",
    warehouseName: item.warehouseName || warehouseConnections.find((warehouse) => warehouse.id === item.warehouseId)?.name || item.warehouseId || "",
    providerWarehouseCode: item.providerWarehouseCode || warehouseConnections.find((warehouse) => warehouse.id === item.warehouseId)?.resolvedWarehouseId || "",
    country: item.country || "",
    sku: item.sku || "",
    countrySku: item.countrySku || "",
    productName: item.name || names.get(String(item.sku || "").toLowerCase()) || item.sku || "",
    availableQty: Number(item.availableQty || 0),
    lockedQty: Number(item.lockedQty || 0),
    waitInQty: Number(item.waitInQty || 0),
    inTransitQty: Number(item.inTransitQty || 0),
    faultyQty: Number(item.faultyQty || 0),
    temporaryQty: Number(item.temporaryQty || 0),
    totalQty: Number(item.totalQty || 0),
    sourceSyncedAt: item.syncedAt || syncedAt || "",
  }));
}

function inventorySnapshotTotals(rows) {
  return rows.reduce((sum, item) => ({
    availableQty: sum.availableQty + numberOrZero(item.availableQty),
    lockedQty: sum.lockedQty + numberOrZero(item.lockedQty),
    waitInQty: sum.waitInQty + numberOrZero(item.waitInQty),
    inTransitQty: sum.inTransitQty + numberOrZero(item.inTransitQty),
    faultyQty: sum.faultyQty + numberOrZero(item.faultyQty),
    temporaryQty: sum.temporaryQty + numberOrZero(item.temporaryQty),
    totalQty: sum.totalQty + numberOrZero(item.totalQty),
  }), { availableQty: 0, lockedQty: 0, waitInQty: 0, inTransitQty: 0, faultyQty: 0, temporaryQty: 0, totalQty: 0 });
}

function normalizedReturnLedgerFacts(orders, timezone) {
  return (Array.isArray(orders) ? orders : []).flatMap((order) => {
    if (String(order?.status || "").toLowerCase() === "cancelled") return [];
    const dispositionAt = order?.completedAt || order?.signedAt || "";
    const dispositionDate = dispositionAt ? dateKeyInTimezone(new Date(dispositionAt), timezone) : "";
    return (Array.isArray(order?.items) ? order.items : []).map((item) => ({
      warehouseId: order.warehouseId || "",
      warehouseName: order.warehouseName || "",
      sku: item.sku || item.skuNo || "",
      productName: item.productName || "",
      restockedQty: Number(item.restockedQty || 0),
      dispositionDate,
    }));
  });
}

function materializeInventoryLedgerDate(bizDate, timezone = inventorySnapshotTimezone) {
  const openingDate = addBusinessDays(bizDate, -1);
  // An immutable opening snapshot can still include a warehouse retired today.
  const activeIds = new Set(warehouseConnections
    .filter((w) => w.status !== "已停用" && !excludedWarehouses.has(w.id))
    .map((w) => w.id));
  const sourceSnapshots = scopedInventorySnapshots(directAuth, activeIds,
    (cachedInventorySnapshots.snapshots || []).filter((snapshot) => [openingDate, bizDate].includes(String(snapshot.date || ""))));
  const closingSnapshot = sourceSnapshots.find((snapshot) => snapshot.date === bizDate) || null;
  const valuationPayload = closingSnapshot ? buildInventoryValuePayload({
    snapshots: [closingSnapshot],
    products: cachedProducts,
    supplementalCosts: performanceAnalyticsStore.listSupplementalProductCosts(),
    exchangeRates: performanceAnalyticsStore.listExchangeRates(),
    filters: { period: "day" },
  }) : { rows: [] };
  let stockupFacts = { inboundReceipts: [], inventoryMovements: [] };
  try {
    stockupFacts = stockupCollaborationService.reconciliationFacts({ from: bizDate, to: bizDate }, {
      auth: directAuth,
      viewAll: true,
      viewCost: false,
      revealSupplier: false,
      countries: [],
      warehouseIds: [],
      skus: [],
    });
  } catch {
    stockupFacts = { inboundReceipts: [], inventoryMovements: [] };
  }
  const warehouseIds = [...new Set((closingSnapshot?.rows || []).map((row) => String(row.warehouseId || "")).filter(Boolean))];
  const ordersComplete = !(cachedOrdersSync.results || []).some((result) => warehouseIds.includes(String(result.warehouseId || "")) && (result.ok === false || result.orderApiComplete === false || result.orderApiReachedPageLimit));
  const ledger = buildInventoryDailyLedger({
    bizDate,
    timezone,
    allowedWarehouseIds: activeIds,
    snapshots: sourceSnapshots,
    outboundOrders: inventoryLedgerStore.listOrders({ warehouseIds, from: bizDate, to: bizDate }),
    inboundReceipts: stockupFacts.inboundReceipts || [],
    inventoryMovements: stockupFacts.inventoryMovements || [],
    returnFacts: normalizedReturnLedgerFacts(cachedOverseasInventoryReconciliation.orders || [], timezone),
    valuations: valuationPayload.rows || [],
    ordersComplete,
    movementsComplete: Array.isArray(stockupFacts.inventoryMovements) && stockupFacts.inventoryMovements.length > 0,
  });
  inventoryLedgerStore.upsertDailyLedger(ledger.rows);
  return ledger;
}

function snapshotIdempotencyHash(value) {
  const raw = String(value || "").trim();
  return raw ? createHash("sha256").update(raw).digest("hex") : "";
}

function snapshotCaptureId(prefix, date, idempotencyKeyHash = "") {
  const seed = idempotencyKeyHash || `${date}|${new Date().toISOString()}|${randomBytes(8).toString("hex")}`;
  return `${prefix}-${createHash("sha256").update(seed).digest("hex").slice(0, 20)}`;
}

function findInventorySnapshotReplay(date, idempotencyKeyHash) {
  if (!idempotencyKeyHash) return null;
  return [
    ...(cachedInventorySnapshots.snapshots || []),
    ...(cachedInventorySnapshots.versions || []),
  ].find((item) => item.date === date && item.idempotencyKeyHash === idempotencyKeyHash) || null;
}

function upsertInventorySnapshot(date = dateKeyInTimezone(), reason = "manual", options = {}) {
  const rows = buildInventorySnapshotRows();
  const totals = inventorySnapshotTotals(rows);
  const sameDayVersions = [
    ...(cachedInventorySnapshots.snapshots || []),
    ...(cachedInventorySnapshots.versions || []),
  ].filter((item) => item.date === date);
  const version = Math.max(0, ...sameDayVersions.map((item) => Number(item.version || 0))) + 1;
  const idempotencyKeyHash = String(options.idempotencyKeyHash || "");
  const snapshot = {
    captureId: snapshotCaptureId("inventory", date, idempotencyKeyHash),
    version,
    status: "completed",
    idempotencyKeyHash,
    date,
    capturedAt: new Date().toISOString(),
    sourceSyncedAt: cachedWarehouseSync.syncedAt || "",
    reason,
    rowCount: rows.length,
    warehouseCount: new Set(rows.map((item) => item.warehouseId).filter(Boolean)).size,
    skuCount: new Set(rows.map((item) => item.sku).filter(Boolean)).size,
    totals,
    rows,
  };

  const previousSameDay = (cachedInventorySnapshots.snapshots || []).find((item) => item.date === date) || null;
  const snapshots = (cachedInventorySnapshots.snapshots || []).filter((item) => item.date !== date);
  snapshots.unshift(snapshot);
  snapshots.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const versions = [
    ...(previousSameDay ? [previousSameDay] : []),
    ...(cachedInventorySnapshots.versions || []),
  ].filter((item, index, values) => values.findIndex((candidate) => candidate.capturedAt === item.capturedAt) === index)
    .sort((a, b) => String(b.capturedAt || "").localeCompare(String(a.capturedAt || "")))
    .slice(0, 120);
  cachedInventorySnapshots = {
    ...cachedInventorySnapshots,
    updatedAt: new Date().toISOString(),
    lastSnapshotAt: snapshot.capturedAt,
    snapshots: snapshots.slice(0, 370),
    versions,
  };
  saveInventorySnapshotCache(cachedInventorySnapshots);
  try {
    materializeInventoryLedgerDate(date, inventorySnapshotTimezone);
  } catch (error) {
    // The immutable inventory snapshot is the primary record. A derived-ledger
    // failure must remain visible without discarding a successful WMS capture.
    console.error(`[inventory-ledger] ${date} materialization failed: ${error?.message || error}`);
  }
  void notifyInventorySnapshot(snapshot);
  return snapshot;
}

function inventorySnapshotPayload(date, auth = directAuth, kind = "") {
  const reference = scopedInventorySnapshots(auth);
  const opening = scopedInventorySnapshots(auth, new Set(warehouseConnections.map((item) => item.id)), cachedInventorySnapshots.openingSnapshots || [])
    .filter((item) => item.warehouseCaptures?.length);
  const snapshots = [...new Map([...reference, ...opening].map((item) => [item.date, item])).values()]
    .sort((a, b) => b.date.localeCompare(a.date));
  const snapshotVersions = scopedInventorySnapshots(
    auth,
    null,
    cachedInventorySnapshots.versions || [],
  );
  const selectedDate = date || snapshots[0]?.date || "";
  const source = kind === "reference" ? reference : kind === "opening" ? opening : snapshots;
  const selectedSnapshot = source.find((item) => item.date === selectedDate) || null;

  return {
    ok: true,
    updatedAt: cachedInventorySnapshots.updatedAt || "",
    lastSnapshotAt: selectedSnapshot?.capturedAt || "",
    hasOpening: opening.some((item) => item.date === selectedDate),
    hasReference: reference.some((item) => item.date === selectedDate),
    dates: snapshots.map((item) => ({
      date: item.date,
      capturedAt: item.capturedAt,
      reason: item.reason,
      rowCount: item.rowCount || 0,
      warehouseCount: item.warehouseCount || 0,
      skuCount: item.skuCount || 0,
      totals: item.totals || {},
    })),
    selectedDate,
    snapshot: selectedSnapshot,
    versions: [selectedSnapshot, ...snapshotVersions.filter((item) => item.date === selectedDate && selectedSnapshot?.reason !== "daily_opening")]
      .filter(Boolean)
      .map((item) => ({
        date: item.date,
        capturedAt: item.capturedAt,
        sourceSyncedAt: item.sourceSyncedAt,
        reason: item.reason,
        rowCount: item.rowCount || 0,
        warehouseCount: item.warehouseCount || 0,
        skuCount: item.skuCount || 0,
        totals: item.totals || {},
      })),
  };
}

function activeInventoryValueWarehouseOptions(auth = directAuth) {
  const user = auth?.user || directAuth.user;
  return buildActiveInventoryWarehouseOptions({
    connections: warehouseConnections,
    scopes: normalizeDataScopes(user.dataScopes),
  });
}

function monthlyValuationWarehouses(auth = directAuth, includeHistorical = false) {
  const options = activeInventoryValueWarehouseOptions(auth).filter((option) => !["CN", "中国"].includes(normalizedCountryKey(option.country)));
  if (!includeHistorical) return options;
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const countries = new Set(scopes.countries.map(normalizedCountryKey));
  const byId = new Map(options.map((row) => [row.value, row]));
  for (const historical of monthlyValuationStore.warehouses()) {
    if (byId.has(historical.warehouseId) || (countries.size && !countries.has(normalizedCountryKey(historical.country))) ||
      (scopes.warehouseIds.length && !scopes.warehouseIds.includes(historical.warehouseId))) continue;
    byId.set(historical.warehouseId, { value: historical.warehouseId, label: historical.warehouseName, country: historical.country });
  }
  return [...byId.values()];
}

function monthlyValuationDue(month, now) {
  return Date.parse(valuationMonthBoundary(month).date + "T03:15:00+08:00") <= now.getTime();
}

function buildMonthlyValuationDraft(month, now, reason = "") {
  const versions = monthlyValuationStore.versions(month);
  const latest = versions[0];
  const original = versions.find((row) => row.status === "confirmed");
  const warehouses = original ? original.warehouses.map((row) => ({
    id: row.warehouseId, label: row.warehouseName, country: row.country, warehouseCode: row.warehouseCode,
  })) : monthlyValuationWarehouses().map((option) => {
    const connection = warehouseConnections.find((item) => item.id === option.value);
    return { id: option.value, label: option.label, country: option.country,
      warehouseCode: connection?.warehouseCode || connection?.resolvedWarehouseId || "" };
  });
  if (!warehouses.length) return null;
  const boundary = valuationMonthBoundary(month);
  const captures = resolveDailyOpening(boundary.date, warehouses.map((row) => row.id),
    cachedInventorySnapshots, legacyOpeningByDate[boundary.date] || []);
  const previousRows = monthlyValuationStore.listRows(latest?.id);
  for (const warehouse of latest?.warehouses || []) {
    if (!warehouse.known || captures.has(warehouse.warehouseId)) continue;
    // Repricing can outlive the source snapshot retention window.
    captures.set(warehouse.warehouseId, { capturedAt: warehouse.capturedAt, source: warehouse.source,
      rows: previousRows.filter((row) => row.warehouseId === warehouse.warehouseId) });
  }
  const ledgerRows = inventoryLedgerStore.listDailyLedger({ dates: [boundary.costDate], timezone: inventorySnapshotTimezone,
    warehouseIds: warehouses.map((row) => row.id) });
  const resolver = createInventoryValuationResolver(cachedProducts,
    performanceAnalyticsStore.listSupplementalProductCosts(), performanceAnalyticsStore.listExchangeRates());
  const costFor = (row, date) => resolver.costFor(row, date, { preferDatedCost: true });
  const snapshot = buildMonthlyValuation({
    month, warehouses, captures, ledgerRows, previousRows, costFor, now, refreshEstimate: Boolean(reason),
  });
  return monthlyValuationStore.save(snapshot, {
    previousId: monthlyValuationStore.preferred(shiftValuationMonth(month, -1))?.id || null, reason,
    generatedAt: now.toISOString(),
  });
}

let lastMonthlyValuationRun = "";
async function runScheduledMonthlyValuation() {
  const now = new Date();
  const today = dateKeyInTimezone(now);
  const currentMonth = today.slice(0, 7);
  const dueMonth = shiftValuationMonth(currentMonth, -1);
  if (!monthlyValuationDue(dueMonth, now) || lastMonthlyValuationRun === today || !monthlyValuationWarehouses().length) return;
  let succeeded = true;
  for (let month = firstValuationMonth; month < currentMonth; month = shiftValuationMonth(month, 1)) {
    // Once published, a new version can only be requested explicitly.
    if (monthlyValuationStore.versions(month).some((row) => row.status === "confirmed")) continue;
    await new Promise((resolveTurn) => setImmediate(resolveTurn));
    try {
      buildMonthlyValuationDraft(month, now);
    } catch (error) {
      succeeded = false;
      console.error("[inventory-value-month-close]", month, error.message);
    }
  }
  if (succeeded) lastMonthlyValuationRun = today;
}

async function handleMonthlyValuation(req, res, url) {
  const auth = getAuth(req);
  if (!hasPermission(auth, "inventory_value")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有仓库货值查看权限。" });
    return;
  }
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const manage = hasPermission(auth, "inventory_value_month_close") &&
    !scopes.skus.length && !scopes.countries.length && !scopes.warehouseIds.length;
  const now = new Date();
  const nowMonth = dateKeyInTimezone(now).slice(0, 7);
  const action = url.pathname.slice("/api/inventory-value/monthly".length);
  if (req.method === "POST" && ["/confirm", "/rebuild"].includes(action)) {
    if (!manage) {
      sendJson(res, 403, { ok: false, message: "需要仓库货值月结确认权限及完整仓库数据范围。" });
      return;
    }
    const input = await parseRequestBody(req, 4096);
    const month = String(input.month || "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < firstValuationMonth || !monthlyValuationDue(month, now)) {
      sendJson(res, 400, { ok: false, message: "请选择已结月份，次月 1 日北京时间 03:15 后可生成。" });
      return;
    }
    const latest = monthlyValuationStore.versions(month)[0];
    const actor = auth.user?.displayName || auth.user?.username || auth.user?.id || "";
    const revisionReason = String(input.reason || "").trim().slice(0, 300);
    if ((latest?.id || "") !== String(input.versionId || "")) {
      sendJson(res, 409, { ok: false, message: "月结已产生新版本，请刷新后核对。" });
      return;
    }
    if (action === "/rebuild" && latest && !revisionReason) {
      sendJson(res, 400, { ok: false, message: "请填写重新核算的原因。" });
      return;
    }
    if (action === "/confirm") {
      if (latest?.status === "confirmed") {
        sendJson(res, 200, { ok: true, versionId: latest.id });
        return;
      }
      const published = monthlyValuationStore.confirm(latest?.id || "", actor, now.toISOString(), auth.user?.id || "");
      if (!published) {
        sendJson(res, 409, { ok: false, message: "确认失败。请核对仓库快照和历史成本覆盖，并选择最新草稿。" });
        return;
      }
      appendActionLog(auth, "锁定仓库货值月结", "inventory_value_month_close", month, { versionId: published.id, previousVersionId: published.previousId });
      sendJson(res, 200, { ok: true, versionId: published.id });
      return;
    }
    const built = buildMonthlyValuationDraft(month, now, revisionReason);
    if (!built) {
      sendJson(res, 409, { ok: false, message: "当前没有已配置的海外库存仓库。" });
      return;
    }
    if (built.id !== latest?.id) appendActionLog(auth, "重算仓库货值月结", "inventory_value_month_close", month, { versionId: built.id, reason: revisionReason });
    sendJson(res, 200, { ok: true, versionId: built.id, changed: built.id !== latest?.id });
    return;
  }
  if (req.method !== "GET" || !["", "/details", "/export"].includes(action)) {
    sendJson(res, 405, { ok: false, message: "请求方式不支持。" });
    return;
  }
  const get = (name) => String(url.searchParams.get(name) || "").trim();
  const options = monthlyValuationWarehouses(auth, true);
  const filters = {
    month: get("month") || shiftValuationMonth(nowMonth, -1), nowMonth, options, skus: scopes.skus,
    warehouseId: get("warehouseId"), country: get("country"), keyword: get("keyword").toLowerCase().slice(0, 120),
    versionId: get("versionId"), previousVersionId: url.searchParams.has("previousVersionId") ? get("previousVersionId") : undefined,
  };
  const report = monthlyValuationReport.read(filters);
  if (!report) {
    sendJson(res, 400, { ok: false, message: "月份或快照版本无效，请刷新后重试。" });
    return;
  }
  const { rows, coverage, ...summary } = report;
  if (action === "/details") {
    const page = Math.min(Math.max(1, Number.parseInt(get("page"), 10) || 1), Math.max(1, Math.ceil(rows.length / 50)));
    sendJson(res, 200, { ok: true, rows: rows.slice((page - 1) * 50, page * 50), page, pageSize: 50, total: rows.length });
  } else if (action === "/export") {
    const bytes = await exportMonthlyValuation(report);
    res.writeHead(200, {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": bytes.byteLength,
      "Cache-Control": "private, no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent("海外仓货值_" + report.month + ".xlsx"),
      "Access-Control-Allow-Origin": corsAllowedOrigin,
    });
    res.end(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  } else {
    sendJson(res, 200, { ok: true, ...summary, coverage, firstMonth: firstValuationMonth, nowMonth, total: rows.length,
      permissions: { manage }, options, trend: monthlyValuationReport.trend(filters) });
  }
}

function rentAccountWarehouseCode(connection) {
  return connection.providerId === "yunwms_ru" && !connection.warehouseCode
    && warehouseRentSyncIds.has(connection.id) ? warehouseRentCodes.get(connection.id) : "";
}

function slowMovingRiskContext(auth) {
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const available = new Set(activeInventoryValueWarehouseOptions(auth).map((row) => row.value));
  const inventoryResults = new Map((cachedWarehouseSync.results || []).map((row) => [row.warehouseId, row]));
  const orderResults = new Map((cachedOrdersSync.results || []).map((row) => [row.warehouseId, row]));
  const accountFacts = new Map();
  const warehouses = overseasReconciliationWarehouses(auth)
    .filter((warehouse) => available.has(warehouse.id) && ["yunwms_ru", "sea_wms"].includes(warehouse.providerId))
    .map((warehouse) => {
      const connection = warehouseConnections.find((row) => row.id === warehouse.id);
      const accountCode = rentAccountWarehouseCode(connection);
      const account = accountCode ? warehouseRentStore.get(warehouse.id) : null;
      if (account) accountFacts.set(warehouse.id, account);
      const stock = inventoryResults.get(warehouse.id);
      const orders = orderResults.get(warehouse.id);
      return {
        ...warehouse,
        names: [warehouse.name, warehouse.id, connection.warehouseCode, connection.warehouseId, connection.resolvedWarehouseId],
        inventoryAt: account ? account.accountStock?.at || "" : stock?.ok && !stock.stale && !stock.skipped ? cachedWarehouseSync.syncedAt : "",
        orderAt: account ? account.accountShipments?.at || "" : orders?.lastSuccessfulAt || orders?.backgroundCompletedAt || "",
        shipmentWindows: account ? [account.accountShipments?.window].filter(Boolean) : monthlyShipmentWindows(warehouse.id),
        disputedShipmentMonths: Object.keys(orders?.reportCoverageDisputes || {}).filter((month) => orders.reportCoverageDisputes[month]?.reason),
        skuAllowed: (sku) => reconciliationSkuAllowed({ sku }, scopes),
        rentNote: warehouse.providerId === "sea_wms" ? "TopWMS 商家库存接口仅提供 SKU 汇总，待接入批次及仓租明细"
          : !(connection.warehouseCode || accountCode) ? "待核对 WMS 仓库代码" : warehouseRentSyncIds.has(warehouse.id) ? "等待 WMS 仓租同步" : "等待启用仓租同步，可导入仓库账单",
      };
    });
  return {
    warehouses,
    cacheKey: JSON.stringify([scopes, warehouses.map(({ id }) => id)]),
    revisions: JSON.stringify([cachedWarehouseSync.syncedAt, cachedOrdersSync.dataRevisionAt, cachedOrdersSync.syncedAt,
      warehouses.map(({ id }) => warehouseRentStore.get(id).revision)]),
    allowWarehouseTotals: !scopes.skus.length,
    getData: (warehouseIds = warehouses.map((row) => row.id)) => {
      const ids = new Set(warehouseIds);
      const today = dateKeyInTimezone();
      const independentAccounts = [...accountFacts].filter(([id]) => ids.has(id)).map(([, facts]) => facts);
      const stock = (cachedWarehouseSync.inventory || []).filter((row) => ids.has(row.warehouseId) && !accountFacts.has(row.warehouseId));
      const orders = (cachedOrdersSync.orders || []).filter((row) => ids.has(row.warehouseId) && !accountFacts.has(row.warehouseId));
      const inventory = stock.concat(independentAccounts.flatMap((account) => account.accountStock?.rows || []));
      return {
        inventory: buildInventorySnapshotRows(inventory).map((row, index) => ({
          ...row, firstInboundNotBefore: inventory[index].firstInboundNotBefore,
        })),
        orders: orders.concat(independentAccounts.flatMap((account) => account.accountShipments?.rows || [])),
        reviewOrders: new Set(shopDailyReportStore.listReviewOrders({ dateFrom: addBusinessDays(today, -120) })
          .map((row) => normalizeReturnIdentifier(row.orderNo)).filter(Boolean)),
        ...createInventoryValuationResolver(cachedProducts, performanceAnalyticsStore.listSupplementalProductCosts(), performanceAnalyticsStore.listExchangeRates()),
      };
    },
  };
}

const slowMovingRiskApi = createSlowMovingRiskApi({
  getContext: slowMovingRiskContext, rentStore: warehouseRentStore, getAuth, hasPermission, sendJson,
  readJson: (req) => parseRequestBody(req, 2048), appendActionLog, corsOrigin: corsAllowedOrigin,
});
const warehouseRentSync = createWarehouseRentSync({
  getConnections: () => warehouseConnections.map((connection) => {
    const code = rentAccountWarehouseCode(connection);
    if (!code) return connection;
    // Some sellers keep separate WMS accounts at the same physical warehouse.
    return { ...connection, warehouseCode: code, rentAccountScope: true };
  }),
  getInventory: () => cachedWarehouseSync.inventory || [],
  rentStore: warehouseRentStore, enabledIds: warehouseRentSyncIds, historyFrom: process.env.WMS_RENT_HISTORY_FROM,
});

function parseRequestBytes(req, maxBytes = 50 * 1024 * 1024) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    let overflow = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        overflow = true;
        chunks.length = 0;
        return;
      }
      if (!overflow) chunks.push(chunk);
    });
    req.on("end", () => {
      if (overflow) {
        rejectBody(new Error("单个视频不能超过 50MB。"));
        return;
      }
      resolveBody(Buffer.concat(chunks, size));
    });
    req.on("error", rejectBody);
  });
}

function scopedInventorySnapshots(auth = directAuth, activeWarehouseIds = null, sourceSnapshots = null) {
  const snapshots = Array.isArray(sourceSnapshots)
    ? sourceSnapshots
    : cachedInventorySnapshots.snapshots || [];
  const user = auth?.user || directAuth.user;
  const scopes = normalizeDataScopes(user.dataScopes);
  const activeIds = activeWarehouseIds instanceof Set
    ? activeWarehouseIds
    : new Set(activeInventoryValueWarehouseOptions(auth).map((item) => item.value));
  const projectSnapshot = (snapshot) => {
    if (!snapshot) return null;
    const rows = (snapshot.rows || []).filter((row) => {
      if (!activeIds.has(String(row.warehouseId || ""))) return false;
      if (scopes.warehouseIds.length && !scopes.warehouseIds.includes(String(row.warehouseId || ""))) return false;
      return isWithinDataScope(row, scopes);
    });
    return {
      ...snapshot,
      rows,
      warehouseCaptures: snapshot.warehouseCaptures?.filter(({ warehouseId }) => activeIds.has(warehouseId) && (!scopes.warehouseIds.length || scopes.warehouseIds.includes(warehouseId)) &&
        (!scopes.countries.length || scopes.countries.map(normalizedCountryKey).includes(normalizedCountryKey(warehouseConnections.find((item) => item.id === warehouseId)?.country)))),
      rowCount: rows.length,
      warehouseCount: new Set(rows.map((item) => item.warehouseId).filter(Boolean)).size,
      skuCount: new Set(rows.map((item) => item.sku).filter(Boolean)).size,
      totals: inventorySnapshotTotals(rows),
    };
  };
  return snapshots.map(projectSnapshot);
}

function inventoryValuePayload(filters, auth = directAuth, useDatabase = false) {
  const cacheKey = derivedResponseKey(`inventory-value:${JSON.stringify(filters || {})}`, auth);
  const cached = cachedDerivedResponse(cacheKey);
  if (cached) return cached;
  const warehouseOptions = activeInventoryValueWarehouseOptions(auth);
  const activeWarehouseIds = new Set(warehouseOptions.map((item) => item.value));
  const scopes = normalizeDataScopes(auth.user?.dataScopes);
  const countryByWarehouseId = new Map(warehouseOptions.map((item) => [item.value, item.country || ""]));
  const period = ["day", "week", "month"].includes(String(filters?.period)) ? String(filters.period) : "day";
  const ledgerLookbackDays = period === "month" ? 740 : period === "week" ? 200 : 60;
  const ledgerFrom = addBusinessDays(dateKeyInTimezone(new Date(), inventorySnapshotTimezone), -ledgerLookbackDays);
  const requestedCountry = normalizedCountryKey(filters.country);
  const selectedIds = warehouseOptions.filter((option) => (!filters.warehouseId || option.value === filters.warehouseId)
    && (!requestedCountry || requestedCountry === normalizedCountryKey(option.country))).map((option) => option.value);
  const archived = new Map((cachedInventorySnapshots.snapshots || []).map((snapshot) => [snapshot.date, snapshot]));
  const ledgerDates = inventoryLedgerStore.listDailyLedgerDates({ from: ledgerFrom, timezone: inventorySnapshotTimezone, warehouseIds: selectedIds });
  const dates = latestSnapshotsByPeriod([...new Set([...archived.keys(), ...ledgerDates])].map((date) => ({ date })), period)
    .slice(-24).map(({ snapshot }) => snapshot.date);
  const query = { dates, warehouseIds: selectedIds, timezone: inventorySnapshotTimezone };
  if (!dates.length || !selectedIds.length) return build([]);
  // The synchronous agent index still uses the local projection.
  return useDatabase ? inventoryLedgerStore.readDailyLedger(query).then(build) : build(inventoryLedgerStore.listDailyLedger(query));

  function build(sourceRows) {
    const ledgerRows = sourceRows
      .map((row) => ({ ...row, country: countryByWarehouseId.get(row.warehouseId) || "" }))
      .filter((row) => activeWarehouseIds.has(String(row.warehouseId || "")) && isWithinDataScope(row, scopes));
    const ledgerSnapshotsByDate = new Map();
    for (const row of ledgerRows) {
      const snapshot = ledgerSnapshotsByDate.get(row.bizDate) || { date: row.bizDate, capturedAt: row.updatedAt || "", rows: [] };
      snapshot.rows.push({
        warehouseId: row.warehouseId,
        warehouseName: row.warehouseName,
        country: row.country,
        sku: row.sku,
        productName: row.productName,
        availableQty: row.closingQty,
        lockedQty: 0,
        waitInQty: 0,
        inTransitQty: row.inTransitQty,
        faultyQty: row.faultyQty,
        temporaryQty: row.temporaryQty,
        totalQty: row.closingQty,
        materializedValuation: true,
        unitCostCny: row.unitCostCny,
        costBasis: row.costBasis,
        costEffectiveDate: row.costEffectiveDate,
        rateEffectiveDate: row.rateEffectiveDate,
        dataFlags: row.dataFlags,
      });
      if (String(row.updatedAt || "") > snapshot.capturedAt) snapshot.capturedAt = row.updatedAt;
      ledgerSnapshotsByDate.set(row.bizDate, snapshot);
    }
    const rawSnapshots = dates.map((date) => archived.get(date) || { date, rows: [] });
    const valueSnapshotsByDate = new Map(scopedInventorySnapshots(auth, new Set(selectedIds), rawSnapshots)
      .map((snapshot) => [String(snapshot.date || ""), snapshot]));
    for (const [date, snapshot] of ledgerSnapshotsByDate) valueSnapshotsByDate.set(date, snapshot);
    const valueSnapshots = [...valueSnapshotsByDate.values()].sort((left, right) => String(left.date || "").localeCompare(String(right.date || "")));
    return cacheDerivedResponse(cacheKey, buildInventoryValuePayload({
      snapshots: valueSnapshots,
      products: cachedProducts,
      supplementalCosts: performanceAnalyticsStore.listSupplementalProductCosts(),
      exchangeRates: performanceAnalyticsStore.listExchangeRates(),
      warehouseOptions,
      filters,
      manageCosts: hasPermission(auth, "inventory_value_manage"),
    }));
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function inventorySnapshotCsv(snapshot) {
  const headers = ["日期", "仓库", "国家/地区", "SKU", "国家SKU", "产品名称", "可售", "锁定", "待入库", "在途", "不良", "暂存", "总库存", "库存同步时间", "快照时间", "快照类型"];
  const lines = [headers.map(csvCell).join(",")];
  for (const row of snapshot?.rows || []) {
    lines.push([
      snapshot.date,
      row.warehouseName,
      row.country,
      row.sku,
      row.countrySku,
      row.productName,
      row.availableQty,
      row.lockedQty,
      row.waitInQty,
      row.inTransitQty,
      row.faultyQty,
      row.temporaryQty,
      row.totalQty,
      row.sourceSyncedAt,
      snapshot.warehouseCaptures?.find((item) => item.warehouseId === row.warehouseId)?.capturedAt || snapshot.capturedAt,
      snapshot.reason === "daily_opening" ? "03:00 正式快照" : "参考快照",
    ].map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function upsertMovementSnapshot(date = dateKeyInTimezone(new Date(), movementHistoryTimezone), reason = "manual", timeZone = movementHistoryTimezone, options = {}) {
  const resolvedTimezone = safeTimezone(timeZone, movementHistoryTimezone);
  // Snapshots are the audit source of truth. Always persist every warehouse and
  // apply the stockup display exclusion only while reading/calculating views.
  const movementPayload = movementResponsePayload(directAuth, { applyStockupExclusions: false });
  if (reason !== "manual" && movementPayload?.syncState?.publishReady === false) {
    return {
      skipped: true,
      date,
      timezone: resolvedTimezone,
      reason: "order_data_incomplete",
    };
  }
  const rows = buildMovementSnapshotRows(movementPayload, warehouseConnections);
  const idempotencyKeyHash = String(options.idempotencyKeyHash || "");
  const previousVersions = movementHistoryStore.listVersions({ date, timezone: resolvedTimezone });
  const version = Math.max(0, ...previousVersions.map((item) => Number(item.version || 0))) + 1;
  const snapshot = {
    captureId: snapshotCaptureId("movement", `${date}|${resolvedTimezone}`, idempotencyKeyHash),
    version,
    status: "completed",
    idempotencyKeyHash,
    date,
    timezone: resolvedTimezone,
    capturedAt: new Date().toISOString(),
    orderSyncedAt: movementPayload.orderSyncedAt || "",
    inventorySyncedAt: movementPayload.inventorySyncedAt || "",
    reason,
    totals: movementSnapshotTotals(rows),
    rows,
  };
  movementHistoryStore.upsertSnapshot(snapshot);
  invalidateDerivedResponses();
  return snapshot;
}

function movementHistoryDateOptions(timezone = movementHistoryTimezone) {
  return movementHistoryStore.listDates(timezone);
}

function stockupExcludedWarehouseIds() {
  return normalizeWecomRobotIds(cachedWecomNotifications.scenes?.stockupRecommendation?.excludedWarehouseIds);
}

function stockupExcludedWarehouseIdentifiers() {
  return resolveExcludedWarehouseIdentifiers(warehouseConnections, stockupExcludedWarehouseIds());
}

function filterMovementHistoryRows(rows, { warehouseId = "", sku = "" } = {}, user = directAuth.user, options = {}) {
  const skuKeyword = String(sku || "").trim().toLowerCase();
  const scopes = normalizeDataScopes(user?.dataScopes);
  const excludedWarehouseIdentifiers = options.applyStockupExclusions === false
    ? new Set()
    : stockupExcludedWarehouseIdentifiers();
  return (rows || []).filter((row) => {
    if (excludedWarehouses.has(row.warehouseId)) return false;
    if (isExcludedWarehouseRecord(row, excludedWarehouseIdentifiers)) return false;
    if (warehouseId && row.warehouseId !== warehouseId) return false;
    if (scopes.warehouseIds.length && !scopes.warehouseIds.includes(String(row.warehouseId || ""))) return false;
    if (!isWithinDataScope(row, scopes)) return false;
    if (skuKeyword) {
      const text = [row.sku, row.countrySku, row.productName, row.brand, row.category].join(" ").toLowerCase();
      if (!text.includes(skuKeyword)) return false;
    }
    return true;
  });
}

function movementHistorySnapshotsInRange({ date = "", from = "", to = "", timezone = movementHistoryTimezone } = {}) {
  const resolvedTimezone = safeTimezone(timezone, movementHistoryTimezone);
  return movementHistoryStore.getSnapshots({ date, from, to, timezone: resolvedTimezone });
}

function movementHistorySummaryFilters(params = {}, user = directAuth.user) {
  const scopes = normalizeDataScopes(user?.dataScopes);
  return {
    warehouseId: String(params.warehouseId || "").trim(),
    sku: String(params.sku || "").trim(),
    warehouseIds: scopes.warehouseIds,
    countries: scopes.countries,
    skus: scopes.skus,
  };
}

function movementHistoryTrendPoint(summary, inventoryVisible) {
  return {
    date: summary.date,
    capturedAt: summary.capturedAt || "",
    sales7: summary.sales7 || 0,
    sales30: summary.sales30 || 0,
    sales90: summary.sales90 || 0,
    availableQty: inventoryVisible ? summary.availableQty || 0 : 0,
    totalQty: inventoryVisible ? summary.totalQty || 0 : 0,
    riskSku: inventoryVisible
      ? (summary.stockout || 0) + (summary.replenish || 0) + (summary.slow || 0) + (summary.stagnant || 0)
      : 0,
    rowCount: summary.rowCount || 0,
  };
}

function movementHistoryPayload(params = {}, auth = directAuth) {
  const user = auth?.user || directAuth.user;
  const timezone = safeTimezone(params.timezone, movementHistoryTimezone);
  const cacheKey = JSON.stringify([derivedResponseKey("movement-history", auth), params, canManage(auth)]);
  const cached = cachedDerivedResponse(cacheKey);
  if (cached) return cached;
  const baseDates = movementHistoryDateOptions(timezone);
  const scopedDateSummaries = movementHistoryStore.summarizeSnapshots(
    { timezone },
    movementHistorySummaryFilters({}, user),
  );
  const scopedDateSummaryByDate = new Map(scopedDateSummaries.map((item) => [item.date, item]));
  const dates = baseDates.map((item) => ({
    ...item,
    rowCount: scopedDateSummaryByDate.get(item.date)?.rowCount || 0,
  }));
  const selectedDate = params.date || dates[0]?.date || "";
  const selectedSnapshot = selectedDate
    ? movementHistoryStore.getLatestSnapshot({ date: selectedDate, timezone })
    : null;
  const scopedRows = selectedSnapshot ? filterMovementHistoryRows(selectedSnapshot.rows || [], params, user) : [];
  const rows = projectMovementPayload({ items: scopedRows }, user).items;
  const filteredSnapshot = selectedSnapshot ? { ...selectedSnapshot, totals: movementSnapshotTotals(rows), rows } : null;
  const trendFrom = params.from || dates[dates.length - 1]?.date || "";
  const trendTo = params.to || dates[0]?.date || "";
  // The unfiltered trend already has the authorized per-day summaries.
  const trendSummaries = !params.sku && !params.warehouseId
    ? scopedDateSummaries
    : movementHistoryStore.summarizeSnapshots(
        { from: trendFrom, to: trendTo, timezone },
        movementHistorySummaryFilters(params, user),
      );
  const trendSummaryByDate = new Map(trendSummaries.map((item) => [item.date, item]));
  const inventoryVisible = hasPermission(user, "movement_inventory");
  const trend = baseDates
    .filter((item) => (!trendFrom || item.date >= trendFrom) && (!trendTo || item.date <= trendTo))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((item) => movementHistoryTrendPoint(
      trendSummaryByDate.get(item.date) || { date: item.date, capturedAt: item.capturedAt || "" },
      inventoryVisible,
    ));
  const warehouseOptions = Array.from(new Map(
    filterMovementHistoryRows(selectedSnapshot?.rows || [], {}, user)
      .filter((row) => row.warehouseId)
      .map((row) => [row.warehouseId, { warehouseId: row.warehouseId, warehouseName: row.warehouseName, country: row.country }]),
  ).values()).sort((a, b) => a.warehouseName.localeCompare(b.warehouseName, "zh-CN"));
  const history = {
    ok: true,
    updatedAt: movementHistoryStore.getMetadata().updatedAt || "",
    lastSnapshotAt: movementHistoryStore.getMetadata().lastSnapshotAt || "",
    ...(canManage(auth) ? { databasePath: movementHistoryStore.dbPath } : {}),
    timezone,
    timezones: Array.from(new Set([movementHistoryTimezone, inventorySnapshotTimezone, "Asia/Shanghai", "Europe/Moscow", "Asia/Jakarta", "Asia/Kuala_Lumpur", "Asia/Ho_Chi_Minh"])).filter(Boolean),
    dates,
    selectedDate,
    snapshot: filteredSnapshot,
    versions: selectedDate
      ? movementHistoryStore.listVersions({ date: selectedDate, timezone }).map(({ totals: _totals, ...version }) => version)
      : [],
    trend,
    warehouseOptions,
  };
  return rows.length > 5000 ? history : cacheDerivedResponse(cacheKey, history);
}

function movementOrderCoverageDaysByWarehouse() {
  const coverage = {};
  for (const job of cachedOrderSyncJobs.jobs || []) {
    if (!["completed", "partial"].includes(job.status)) continue;
    for (const warehouseId of job.warehouseIds || []) {
      if (!coverage[warehouseId]) coverage[warehouseId] = Math.max(1, numberOrZero(job.days) || 90);
    }
  }
  return coverage;
}

const comparisonPending = new Map();
const comparisonReads = { hits: 0, builds: 0, joined: 0 };
let comparisonQueue = Promise.resolve();

function movementComparisonPayload(params = {}, auth = directAuth) {
  const user = auth?.user || directAuth.user;
  const timezone = safeTimezone(params.timezone, movementHistoryTimezone);
  const anchorDate = params.anchorDate || dateKeyInTimezone(new Date(), timezone);
  const ranges = resolveMovementComparisonRanges({
    period: params.period || "month",
    anchorDate,
    from: params.from || "",
    to: params.to || "",
    compareFrom: params.compareFrom || "",
    compareTo: params.compareTo || "",
  });
  const warehouseId = params.warehouseId || "";
  const sku = params.sku || "";
  const revision = derivedResponseKey("movement-comparison", auth);
  const syncVersion = cachedOrderSyncJobs.updatedAt;
  const key = JSON.stringify([revision, syncVersion, timezone, ranges, warehouseId, sku]);
  const cached = cachedDerivedResponse(key);
  if (cached) {
    comparisonReads.hits++;
    return cached;
  }
  if (comparisonPending.has(key)) {
    comparisonReads.joined++;
    return comparisonPending.get(key);
  }
  // Keep at most one cold comparison worker active. Recheck the input revision
  // during streaming so a sync cannot mix two ledger versions.
  const check = () => {
    if (revision !== derivedResponseKey("movement-comparison", auth)) throw new Error("数据已更新，请重新读取动销对比。");
  };
  const task = comparisonQueue.then(async () => {
    check();
    comparisonReads.builds++;
    const snapshots = [ranges.previous, ranges.current]
      .map(range => movementHistoryStore.getLatestSnapshot({ from: range.from, to: range.to, timezone }))
      .filter(Boolean)
      .map(snapshot => ({ ...snapshot, rows: filterMovementHistoryRows(snapshot.rows || [], {}, user) }));
    const scopes = normalizeDataScopes(user.dataScopes);
    const latestJob = latestOrderSyncJob();
    const input = {
      snapshots, ranges, warehouseId, sku, timezone,
      ordersSyncedAt: cachedOrdersSync.syncedAt || "",
      orderCoverageDaysByWarehouse: movementOrderCoverageDaysByWarehouse(),
      orderSyncInProgress: Boolean(latestJob && ["queued", "running"].includes(latestJob.status)),
    };
    function* batches() {
      for (const batch of inventoryLedgerStore.comparisonBatches({
        warehouseIds: scopes.warehouseIds, from: ranges.previous.from, to: ranges.current.to,
      })) {
        yield batch;
        check();
      }
    }
    const result = snapshots.length === 2
      ? await runComparisonQuery({ input, scopes }, batches())
      : buildMovementComparison(input);
    check();
    const response = { timezone, ...result };
    if (result.rows.length > 5000 || syncVersion !== cachedOrderSyncJobs.updatedAt) return response;
    return cacheDerivedResponse(key, response);
  }).finally(() => comparisonPending.delete(key));
  comparisonPending.set(key, task);
  comparisonQueue = task.then(() => {}, () => {});
  return task;
}

function movementHistoryCsv(snapshots, params = {}) {
  const headers = ["日期", "时区", "仓库", "国家/地区", "SKU", "国家SKU", "产品名称", "品牌", "分类", "可售", "锁定", "在途", "总库存", "3天销量", "7天销量", "15天销量", "30天销量", "60天销量", "90天销量", "30天日均", "加权日均", "可售天数", "状态", "建议补货", "建议", "订单同步时间", "库存同步时间", "快照时间"];
  const lines = [headers.map(csvCell).join(",")];
  for (const snapshot of snapshots || []) {
    for (const row of filterMovementHistoryRows(snapshot.rows || [], params)) {
      lines.push([
        snapshot.date,
        snapshot.timezone,
        row.warehouseName,
        row.country,
        row.sku,
        row.countrySku,
        row.productName,
        row.brand,
        row.category,
        row.availableQty,
        row.lockedQty,
        row.inTransitQty,
        row.totalQty,
        row.sales3,
        row.sales7,
        row.sales15,
        row.sales30,
        row.sales60,
        row.sales90,
        Number(row.avgDaily30 || 0).toFixed(2),
        Number(row.dailyWeighted || 0).toFixed(2),
        row.daysCover ?? "",
        row.status,
        row.replenishQty,
        row.suggestion,
        snapshot.orderSyncedAt,
        snapshot.inventorySyncedAt,
        snapshot.capturedAt,
      ].map(csvCell).join(","));
    }
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function filterProductPayload(payload, auth) {
  const user = auth.user || { role: auth.role || "guest" };
  const dataScopes = normalizeDataScopes(user.dataScopes);
  const scopedSources = scopeMovementSources({
    products: payload,
    warehouse: cachedWarehouseSync,
    orders: { orders: [], results: [] },
    connections: warehouseConnections,
  }, user);
  if (user.externalOrg && dataScopes.warehouseIds.length) {
    scopedSources.products.catalog = scopedSources.products.catalog.map(product => ({
      ...product, stockQty: 0, lockedQty: 0, inTransitQty: 0, warehouseTotalQty: 0,
      warehouseBreakdown: [], warehouseSyncedAt: "",
    }));
  }
  const mergedPayload = mergeWarehouseDataIntoProducts(scopedSources.products, scopedSources.warehouse);
  const partnerCatalogOnly = auth.role === "guest" || auth.role === "distributor";
  const catalog = withCatalogSkuDates(payload.productBase || [], mergedPayload.catalog || [], payload.catalog || [])
    .filter((product) => !partnerCatalogOnly || product.channel === "分销")
    .filter((product) => isWithinDataScope(product, dataScopes))
    .map((product) => projectCatalogProduct(product, user));
  const visibleSkuSet = new Set(catalog.flatMap((product) => [product.sku, product.skuNo]).filter(Boolean).map((value) => String(value).toUpperCase()));
  const restrictBaseToVisibleCatalog = dataScopes.countries.length > 0 || dataScopes.skus.length > 0;
  const productBase = canViewPartnerAssets(auth)
    ? (scopedSources.products.productBase || [])
      .filter((product) => !restrictBaseToVisibleCatalog || [product.sku, product.skuNo].some((value) => visibleSkuSet.has(String(value || "").toUpperCase())))
      .map((product) => projectProductBase(product, user))
    : [];
  const {
    directCatalog,
    distributionCatalog,
    warehouseImages,
    stockSynced,
    warehouseOnlyInventory,
    productMissingWarehouse,
    warehouseCosts,
    ...publicCounts
  } = mergedPayload.counts || {};
  const {
    warehouseOnlyInventory: warehouseOnlyItems,
    warehouseCosts: _warehouseCosts,
    warehouseCostScopes: _warehouseCostScopes,
    ...safeMergedPayload
  } = mergedPayload;

  return {
    ...safeMergedPayload,
    internal: canViewInternalCatalog(auth),
    user: publicAccessUser(auth.user),
    counts: {
      ...publicCounts,
      ...(hasPermission(auth, "direct_price") ? { directCatalog } : {}),
      ...(hasPermission(auth, "distribution_price") ? { distributionCatalog } : {}),
      ...(hasPermission(auth, "inventory") ? { warehouseImages, stockSynced, warehouseOnlyInventory, productMissingWarehouse } : {}),
      visibleCatalog: catalog.length,
    },
    productBase,
    catalog,
    ...(hasPermission(auth, "inventory") ? {
      warehouseOnlyInventory: (Array.isArray(warehouseOnlyItems) ? warehouseOnlyItems : []).map((item) => ({
        warehouseId: item.warehouseId,
        warehouseName: item.warehouseName,
        country: item.country,
        sku: item.sku,
        countrySku: item.countrySku,
        goodsSkuId: item.goodsSkuId,
        availableQty: numberOrZero(item.availableQty),
        lockedQty: numberOrZero(item.lockedQty),
        waitInQty: numberOrZero(item.waitInQty),
        inTransitQty: numberOrZero(item.inTransitQty),
        totalQty: numberOrZero(item.totalQty),
        syncedAt: item.syncedAt || "",
      })),
    } : {}),
  };
}

function scopedPartnerPayload(payload, recordKey, auth) {
  const user = auth?.user || { role: auth?.role || "guest" };
  const scopes = normalizeDataScopes(user.dataScopes);
  const records = (payload?.[recordKey] || [])
    .filter((record) => {
      if (recordKey === "warehouseInfo") {
        if (scopes.countries.length && !scopes.countries.includes(String(record.countryRegion || record.country || ""))) return false;
        if (scopes.warehouseIds.length) {
          const values = [record.id, record.warehouseCode, record.warehouseName].map((value) => String(value || ""));
          if (!values.some((value) => scopes.warehouseIds.includes(value))) return false;
        }
        return true;
      }
      return isWithinDataScope({ ...record, country: record.country || record.market || "" }, { ...scopes, warehouseIds: [] });
    })
    .map(({ raw, ...record }) => record);
  const counts = recordKey === "qualifications"
    ? {
      qualifications: records.length,
      withFiles: records.filter((item) => item.files?.length > 0).length,
      expired: records.filter((item) => item.expiryDate && new Date(item.expiryDate).getTime() < Date.now()).length,
    }
    : recordKey === "assets"
      ? { assets: records.length, withFiles: records.filter((item) => item.files?.length > 0).length }
      : {
        records: records.length,
        warehouses: new Set(records.map((item) => item.warehouseName).filter(Boolean)).size,
        countries: new Set(records.map((item) => item.countryRegion).filter(Boolean)).size,
      };
  return { ...payload, counts, [recordKey]: records };
}

function compactCatalogProduct(product) {
  const {
    publicDescription,
    sellingPoints,
    sellingPointsEn,
    qualificationImageUrl,
    raw,
    ...compact
  } = product;
  return compact;
}

function compactProductBase(product) {
  const {
    publicDescription,
    sellingPoints,
    sellingPointsEn,
    raw,
    ...compact
  } = product;
  return compact;
}

function productResponsePayload(payload, auth, mode = "list") {
  const result = filterProductPayload(payload, auth);
  const filtered = { ...result, catalog: result.catalog.map(product => catalogProductImages(product, auth)),
    productBase: result.productBase.map(product => catalogProductImages(product, auth)) };
  if (mode === "detail") return filtered;
  const { warehouseOnlyInventory: _warehouseOnlyInventory, ...compactFiltered } = filtered;
  return {
    ...compactFiltered,
    mode: "list",
    productBase: [],
    catalog: (filtered.catalog || []).map(compactCatalogProduct),
  };
}

const readMovementRiskCache = createMovementRiskCache();
function movementAccessKey(auth) {
  const { revision, ...access } = JSON.parse(derivedResponseKey("movement-review", auth));
  return JSON.stringify(access);
}

async function movementRiskResponse(auth, diagnostics = false, reviewRequested = false) {
  const user = auth?.user || directAuth.user;
  const includeReview = !diagnostics && reviewRequested && canReview(user);
  const reviewInventory = includeReview && hasPermission(user, "movement_inventory");
  const proof = derivedResponseKey("movement-review", auth);
  const dataScopes = normalizeDataScopes(user.dataScopes);
  const excludedWarehouseIds = stockupExcludedWarehouseIds();
  const todayKey = dateKeyInTimezone(new Date(), movementHistoryTimezone);
  const evidenceDate = addBusinessDays(todayKey, -1);
  const connections = warehouseConnections.map((connection) => ({
    id: connection.id, name: connection.name, country: connection.country, providerId: connection.providerId,
    warehouseId: connection.warehouseId, resolvedWarehouseId: connection.resolvedWarehouseId,
    hasCredentials: hasWarehouseCredentials(connection),
  }));
  const { excludedIdentifiers, connections: activeConnections } = excludeMovementWarehouses({ connections }, excludedWarehouseIds);
  const scoped = scopeMovementSources({ connections: activeConnections }, user);
  const latestJob = scopeOrderSyncJob(latestOrderSyncJob(), scoped);
  const snapshotFilters = { date: evidenceDate, timezone: movementHistoryTimezone };
  const capturedAt = diagnostics ? "" : movementHistoryStore.getLatestSnapshot(snapshotFilters, { includeRows: false })?.capturedAt || "";
  const products = cachedProducts;
  const warehouse = cachedWarehouseSync;
  const revision = [movementOrderFileRevision, products, warehouse, todayKey, capturedAt];
  const key = JSON.stringify([diagnostics, includeReview, reviewInventory, dataScopes, connections, [...excludedIdentifiers].sort()]);
  const response = await readMovementRiskCache(key, revision, () => {
    const snapshot = capturedAt ? movementHistoryStore.getLatestSnapshot(snapshotFilters) : null;
    return {
      orderCachePath, products, warehouse, connections, dataScopes, excludedWarehouseIds, diagnostics,
      options: {
        todayKey, evidenceDate, timezone: movementHistoryTimezone, includeReview, reviewInventory,
        yesterdaySnapshot: snapshot ? {
          ...snapshot,
          rows: filterMovementHistoryRows(snapshot.rows || [], {}, user, { applyStockupExclusions: true }),
        } : null,
      },
    };
  });
  if (diagnostics) return { ok: true, warehouseDiagnostics: response.payload.map((item) => ({
    ...item, providerName: providerName(item.providerId), latestOrderSyncJob: orderSyncJobWarehouseDigest(latestJob, item.warehouseId),
  })) };
  const { reviewGroups, ...body } = response.payload;
  const snapshotId = createHash("sha256").update(movementInstance)
    .update(key).update(movementAccessKey(auth)).update(body.generatedAt).digest("hex");
  const payload = {
    ...body,
    snapshotId,
    filters: { excludedWarehouseIds },
    riskSnapshot: { cached: response.cached, refreshing: response.refreshing },
  };
  const decorated = movementSyncStatus(payload, { ...scoped, orders: { results: payload.orderSyncResults } }, latestJob, []);
  const projected = attachReview(projectMovementPayload(decorated, user), reviewGroups);
  reviewProof.set(projected, proof);
  return projected;
}

// Coalesce identical reads, and serialize distinct cold scopes to bound memory.
const movementInstance = randomBytes(16).toString("hex");
const movementReads = new Map();
let movementQueue = Promise.resolve();
// Reuse the directory while the inputs are unchanged, never cache per-user decisions here.
const partnerDirectoryCache = new WeakMap();
function partnerDirectory() {
  const orders = cachedOrdersSync.orders || [];
  const cached = partnerDirectoryCache.get(orders);
  if (cached?.settings === cachedOrderAnalysisSettings) return cached.directory;
  const directory = shopDirectoryForOrders(orders);
  partnerDirectoryCache.set(orders, { settings: cachedOrderAnalysisSettings, directory });
  return directory;
}

function partnerOrders(user) {
  if (!hasPartnerShopLimit(user)) return cachedOrdersSync;
  const orders = cachedOrdersSync.orders || [];
  const directory = partnerDirectory();
  const { visibleShopKeys } = resolveAccountShopScope({ user, directory, canManageAll: false });
  return { ...cachedOrdersSync, orders: orders.filter(order => visibleShopKeys.has(shopDirectoryKey(order))), results: [] };
}

function readDashboardMovement(auth) {
  const key = derivedResponseKey("movement", auth);
  const cached = cachedDerivedResponse(key);
  if (cached) return cached;
  if (movementReads.has(key)) return movementReads.get(key);
  const task = movementQueue.then(() => movementResponsePayload(auth, { background: true }))
    .finally(() => movementReads.delete(key));
  movementReads.set(key, task);
  movementQueue = task.catch(() => {});
  return task;
}

function movementResponsePayload(auth = directAuth, options = {}) {
  const applyStockupExclusions = options.applyStockupExclusions !== false;
  const cacheKey = derivedResponseKey(applyStockupExclusions ? "movement" : "movement_unfiltered", auth);
  const cached = cachedDerivedResponse(cacheKey);
  if (cached) return cached;
  const user = auth?.user || directAuth.user;
  const filteredSources = excludeMovementWarehouses({
    products: cachedProducts,
    warehouse: cachedWarehouseSync,
    orders: partnerOrders(user),
    connections: warehouseConnections,
  }, applyStockupExclusions ? stockupExcludedWarehouseIds() : []);
  // Filter warehouse rows before summing them into the catalog. A warehouse-scoped
  // account must never inherit a country-wide fallback from the product cache.
  const scoped = scopeMovementSources(filteredSources, user);
  if (scoped.scopes.warehouseIds.length) {
    scoped.products.catalog = scoped.products.catalog.map(product => ({
      ...product, stockQty: 0, lockedQty: 0, inTransitQty: 0, warehouseTotalQty: 0,
      warehouseBreakdown: [], warehouseSyncedAt: "",
    }));
  }
  scoped.products = mergeWarehouseDataIntoProducts(scoped.products, scoped.warehouse);
  const todayKey = dateKeyInTimezone(new Date(), movementHistoryTimezone);
  const evidenceDate = dateKeyInTimezone(new Date(Date.now() - 24 * 60 * 60 * 1000), movementHistoryTimezone);
  const yesterdaySnapshot = movementHistoryStore.getLatestSnapshot({ date: evidenceDate, timezone: movementHistoryTimezone });
  const orderSyncedAt = new Date(scoped.orders.syncedAt || "");
  const calculationOptions = {
    reviewGroups: hasPermission(user, "movement_sync") && hasPermission(user, "movement_warehouse") ? new Map() : undefined,
    reviewInventory: hasPermission(user, "movement_inventory"),
    todayKey,
    timezone: movementHistoryTimezone,
    evidenceDate,
    orderSyncDateKey: Number.isNaN(orderSyncedAt.getTime()) ? "" : dateKeyInTimezone(orderSyncedAt, movementHistoryTimezone),
    yesterdaySnapshot: yesterdaySnapshot ? {
      ...yesterdaySnapshot,
      rows: filterMovementHistoryRows(yesterdaySnapshot.rows || [], {}, user, { applyStockupExclusions }),
    } : null,
  };
  const connections = scoped.connections.map((connection) => ({
    id: connection.id,
    name: connection.name,
    country: connection.country,
    providerId: connection.providerId,
    hasCredentials: hasWarehouseCredentials(connection),
  }));
  const context = { scoped, user, applyStockupExclusions, cacheKey };
  if (options.background && ((scoped.orders.orders?.length || 0) >= 10000 || (scoped.products.catalog?.length || 0) >= 1000)) {
    return runMovementQuery({ products: scoped.products, warehouse: scoped.warehouse, orders: scoped.orders, connections, options: calculationOptions })
      .then(({ payload, diagnostics, reviewGroups }) => {
        if (cacheKey !== derivedResponseKey(applyStockupExclusions ? "movement" : "movement_unfiltered", auth)) {
          throw Object.assign(new Error("数据已更新，请重新读取库存风险。"), { code:"movement_superseded",statusCode:409 });
        }
        return finishMovementResponse(context, payload, diagnostics, reviewGroups);
      });
  }
  const payload = buildMovementPayload(scoped.products, scoped.warehouse, scoped.orders, calculationOptions);
  const diagnostics = buildMovementDiagnostics(scoped.products, scoped.warehouse, scoped.orders, connections, calculationOptions);
  return finishMovementResponse(context, payload, diagnostics, calculationOptions.reviewGroups);
}

function finishMovementResponse({ scoped, user, applyStockupExclusions, cacheKey }, payload, diagnostics, reviewGroups) {
  payload.filters = {
    ...(payload.filters || {}),
    excludedWarehouseIds: applyStockupExclusions ? stockupExcludedWarehouseIds() : [],
  };
  const latestJob = scopeOrderSyncJob(latestOrderSyncJob(), scoped);
  const warehouseDiagnostics = diagnostics.map((item) => ({
    ...item,
    providerName: providerName(item.providerId),
    latestOrderSyncJob: orderSyncJobWarehouseDigest(latestJob, item.warehouseId),
  }));
  return cacheDerivedResponse(cacheKey, projectMovementPayload(movementSyncStatus(payload, scoped, latestJob, warehouseDiagnostics), user));
}

function movementSyncStatus(payload, scoped, latestJob, warehouseDiagnostics) {
  const results = scoped.orders.results || [];
  const backgroundRunningWarehouses = results
    .filter((result) => result.backgroundRunning)
    .map((result) => ({
      warehouseId: result.warehouseId,
      message: result.message || "",
      orderCount: result.orderCount || 0,
    }));
  if (latestJob && ["queued", "running"].includes(latestJob.status)) {
    for (const warehouseId of latestJob.warehouseIds || []) {
      if (backgroundRunningWarehouses.some((item) => item.warehouseId === warehouseId)) continue;
      backgroundRunningWarehouses.push({
        warehouseId,
        message: latestJob.currentWarehouseId === warehouseId
          ? `Background sync running: ${latestJob.currentChunkLabel || latestJob.message || ""}`
          : "Queued in background order sync",
        orderCount: 0,
      });
    }
  }
  const failedWarehouses = results
    .filter((result) => !result.ok && !result.skipped && !result.backgroundRunning)
    .map((result) => ({
      warehouseId: result.warehouseId,
      message: result.message || "",
      orderCount: result.orderCount || 0,
    }));
  const warehouseFreshness = scoped.connections.map((connection) => {
    const result = results.find((item) => item.warehouseId === connection.id);
    const running = latestJob && ["queued", "running"].includes(latestJob.status) && (latestJob.warehouseIds || []).includes(connection.id);
    const usingPreviousSuccessfulData = Boolean(result?.usingPreviousSuccessfulData);
    return {
      warehouseId: connection.id,
      warehouseName: connection.name,
      providerId: connection.providerId,
      providerName: providerName(connection.providerId),
      lastCompletedAt: usingPreviousSuccessfulData
        ? result?.lastSuccessfulAt || cachedOrdersSync.syncedAt || ""
        : result?.backgroundCompletedAt || cachedOrdersSync.syncedAt || "",
      orderCount: result?.orderCount || 0,
      ok: result?.ok ?? false,
      running: Boolean(running),
      failed: Boolean(result && !result.ok && !result.skipped),
      usingPreviousSuccessfulData,
      message: running ? (latestJob.currentWarehouseId === connection.id ? latestJob.currentChunkLabel : "Queued") : (result?.message || ""),
    };
  });
  return {
    ...payload,
    orderSyncJob: publicOrderSyncJob(latestJob),
    warehouseFreshness,
    warehouseDiagnostics,
    syncState: {
      usingCachedOrders: results.some((result) => result.usingPreviousSuccessfulData),
      lastCompletedAt: cachedOrdersSync.syncedAt || "",
      backgroundRunningWarehouses,
      failedWarehouses,
      publishReady: Boolean(payload.orderDataComplete)
        && backgroundRunningWarehouses.length === 0
        && failedWarehouses.length === 0
        && !(latestJob && ["queued", "running"].includes(latestJob.status)),
    },
  };
}

function dashboardSources(auth) {
  return scopeMovementSources({
    products: cachedProducts, warehouse: cachedWarehouseSync, orders: partnerOrders(auth.user), connections: warehouseConnections,
  }, auth.user || directAuth.user);
}

const dashboardReads = new Map();
async function readDashboard(auth) {
  const key = derivedResponseKey("dashboard", auth);
  const cached = cachedDerivedResponse(key);
  if (cached) return cached;
  if (dashboardReads.has(key)) return dashboardReads.get(key);
  const computeActivity = async () => {
    const scoped = dashboardSources(auth);
    const rollup = createDashboardRollup(dateKeyInTimezone(new Date(), inventorySnapshotTimezone), inventorySnapshotTimezone);
    const orders = scoped.orders.orders;
    for (let i = 0; i < orders.length; i++) {
      if (i && i % 2000 === 0) await new Promise(resolve => setImmediate(resolve));
      rollup.add(orders[i]);
    }
    return { scoped, totals: rollup.finish() };
  };
  const task = (async () => {
    const [movement, activity] = await Promise.all([
      hasPermission(auth, "movement") ? readDashboardMovement(auth) : null,
      computeActivity(),
    ]);
    if (key !== derivedResponseKey("dashboard", auth)) {
      throw Object.assign(new Error("经营数据已更新，请重新读取。"), { statusCode: 409 });
    }
    return buildDashboardSummary(auth, { ...activity, movement });
  })().finally(() => dashboardReads.delete(key));
  dashboardReads.set(key, task);
  return task;
}

function buildDashboardSummary(auth, prepared) {
  const cacheKey = derivedResponseKey("dashboard", auth);
  const cached = cachedDerivedResponse(cacheKey);
  if (cached) return cached;
  const products = productResponsePayload(cachedProducts, auth, "list");
  const canViewOperations = hasPermission(auth, "dashboard");
  const canViewSync = hasPermission(auth, "movement_sync") || hasPermission(auth, "order_sync_run");
  const canViewInventory = hasPermission(auth, "inventory");
  const movementPayload = prepared ? prepared.movement : hasPermission(auth, "movement") ? movementResponsePayload(auth) : null;
  const scoped = prepared?.scoped || dashboardSources(auth);
  const orderResults = scoped.orders.results || [];
  const warehouseResults = scoped.warehouse.results || [];
  const visibleCatalog = products.catalog || [];
  let totals = prepared?.totals;
  if (!totals) {
    const rollup = createDashboardRollup(dateKeyInTimezone(new Date(), inventorySnapshotTimezone), inventorySnapshotTimezone);
    if (canViewOperations) for (const row of scoped.orders.orders) rollup.add(row);
    totals = rollup.finish();
  }
  const { activity, amounts: salesSummary, lines90: orderCount90 } = totals;
  const warehouseDataStates = scoped.connections.map((connection) => {
    const inventoryResult = warehouseResults.find((item) => item.warehouseId === connection.id);
    const orderResult = canViewOperations ? orderResults.find((item) => item.warehouseId === connection.id) : null;
    return buildWarehouseDataState({
      connection,
      inventoryResult,
      orderResult,
      hasCredentials: canViewSync ? hasWarehouseCredentials(connection) : Boolean(inventoryResult || orderResult),
    });
  });
  const dataHealth = summarizeDataHealth(warehouseDataStates);
  const generatedAt = new Date().toISOString();
  const available = Boolean(cachedOrdersSync.syncedAt || cachedWarehouseSync.syncedAt || cachedProducts.syncedAt);
  const previous = orderResults.some(row => row.usingPreviousSuccessfulData);
  const linkedLines = scoped.connections.reduce((sum, connection) => sum + totals.warehouse(connection.id).month.lines, 0);
  const complete = linkedLines === activity.daily.reduce((sum, day) => sum + day.lines, 0) &&
    dataHealth.complete && cachedOrdersSync.syncedAt && cachedWarehouseSync.syncedAt &&
    !previous && !activity.invalidDates;
  return cacheDerivedResponse(cacheKey, {
    ok: true,
    generatedAt, activity,
    dataContext: {
      generatedAt, effectiveAt: cachedOrdersSync.syncedAt || cachedWarehouseSync.syncedAt || cachedProducts.syncedAt || generatedAt,
      timezone: inventorySnapshotTimezone, source: "derived", scopeKey: "dashboard",
      scopeLabel: "授权范围 · " + inventorySnapshotTimezone, filters: {},
      completeness: !available ? "unavailable" : complete ? "complete" : "partial",
      coverage: { completed: dataHealth.completeCount, total: dataHealth.warehouseCount, unit: "warehouse" },
      isEstimate: false, usingPreviousSuccess: previous,
    },
    internal: canViewInternalCatalog(auth),
    marketSnapshot: buildDashboardMarketSnapshot(
      performanceAnalyticsStore.listExchangeRates(),
      performanceExchangeRateSync.status(),
    ),
    counts: {
      visibleCatalog: visibleCatalog.length,
      totalInventory: canViewInventory ? visibleCatalog.reduce((sum, product) => sum + numberOrZero(product.stockQty), 0) : 0,
      todayOrders: activity.daily.at(-1).lines,
      orderCount90,
      salesAmount90: salesSummary.excludedLines ? null : salesSummary.displayValue,
      salesAmount90Display: salesSummary,
      riskSku: movementPayload
        ? numberOrZero(movementPayload.counts.stockout) + numberOrZero(movementPayload.counts.replenish) + numberOrZero(movementPayload.counts.slow) + numberOrZero(movementPayload.counts.stagnant)
        : visibleCatalog.filter((product) => product.alert !== "健康").length,
      movementSku: movementPayload?.counts.sku || 0,
      warehouseOnlySku: movementPayload?.counts.warehouseOnly || 0,
      stockout: movementPayload?.counts.stockout || 0,
      replenish: movementPayload?.counts.replenish || 0,
      slow: movementPayload?.counts.slow || 0,
      stagnant: movementPayload?.counts.stagnant || 0,
    },
    sync: {
      productsSyncedAt: cachedProducts.syncedAt || "",
      inventorySyncedAt: cachedWarehouseSync.syncedAt || "",
      orderSyncedAt: cachedOrdersSync.syncedAt || "",
      lastAutoSyncAt,
      autoSyncIntervalMs,
      scheduler: syncScheduler.status(),
      backgroundRunningWarehouses: movementPayload?.syncState?.backgroundRunningWarehouses || [],
      failedWarehouses: movementPayload?.syncState?.failedWarehouses || [],
      dataHealth,
    },
    movementDiagnostics: canViewSync ? (movementPayload?.warehouseDiagnostics || []) : [],
    warehouses: scoped.connections.map((connection) => {
      const result = warehouseResults.find((item) => item.warehouseId === connection.id);
      const orderResult = canViewOperations ? orderResults.find((item) => item.warehouseId === connection.id) : null;
      const dataState = warehouseDataStates.find((item) => item.warehouseId === connection.id);
      return {
        id: connection.id,
        name: connection.name,
        providerId: connection.providerId,
        providerName: providerName(connection.providerId),
        country: connection.country,
        hasCredentials: canViewSync ? hasWarehouseCredentials(connection) : false,
        inventoryOk: canViewInventory ? (result?.ok ?? false) : false,
        orderOk: canViewOperations ? (orderResult?.ok ?? false) : false,
        backgroundRunning: canViewOperations ? Boolean(orderResult?.backgroundRunning) : false,
        message: canViewOperations ? (orderResult?.message || (canViewInventory ? result?.message : "") || "") : (canViewInventory ? result?.message || "" : ""),
        inventoryCount: canViewInventory ? (result?.inventoryCount || 0) : 0,
        orderCount: canViewOperations ? (orderResult?.orderCount || 0) : 0,
        dataState,
        activity: totals.warehouse(connection.id),
      };
    }),
  });
}

function orderDateKey(order) {
  return String(order.shippedAt || order.createdAt || "").slice(0, 10);
}

function orderIdentity(order) {
  return [
    order.providerId,
    order.warehouseId,
    order.orderId || order.orderNo,
  ].map((value) => String(value || "").trim()).filter(Boolean).join("::");
}

function orderOptionRows(values) {
  return Array.from(values)
    .filter(Boolean)
    .sort((a, b) => String(a).localeCompare(String(b), "zh-CN"))
    .map((value) => ({ value, label: value }));
}

function inferOrderProjectGroup(order) {
  const candidates = [
    order.shopName,
    order.shopCode,
    order.sourceAccount,
    order.orderNo,
    order.externalOrderNo,
  ].map((value) => String(value || "").trim().toUpperCase()).filter(Boolean);
  return candidates.some((value) => value.startsWith("TZ")) ? "同舟跨境项目" : "深六项目";
}

function orderSkuLookupKeys(value) {
  const text = String(value || "").trim();
  if (!text) return [];
  const keys = new Set([text.toLowerCase()]);
  const tzkjMatch = text.match(/(TZKJ-[A-Z0-9-]+)$/i);
  if (tzkjMatch) keys.add(tzkjMatch[1].toLowerCase());
  return Array.from(keys);
}

function buildOrderProductLookup() {
  const lookup = new Map();
  const addProduct = (product) => {
    const displayName = String(product?.name || product?.nameEn || product?.productName || "").trim();
    const imageUrl = String(product?.imageUrl || "").trim();
    if (!displayName && !imageUrl) return;
    const row = { name: displayName, imageUrl };
    for (const value of [product?.sku, product?.skuNo, product?.countrySku]) {
      for (const key of orderSkuLookupKeys(value)) {
        if (!lookup.has(key)) lookup.set(key, row);
      }
    }
  };
  for (const product of cachedProducts.productBase || []) addProduct(product);
  for (const product of cachedProducts.catalog || []) addProduct(product);
  for (const product of cachedWarehouseSync.products || []) addProduct(product);
  return lookup;
}

const liveShopOrderProfiles = new WeakMap();

function shopDirectoryForOrders(orders = []) {
  // Order sync replaces the array. Permission and alias edits can reuse the order profiles.
  let orderProfiles;
  if (Array.isArray(orders) && orders === cachedOrdersSync.orders) {
    orderProfiles = liveShopOrderProfiles.get(orders);
    if (!orderProfiles) {
      orderProfiles = summarizeShopOrders(orders);
      liveShopOrderProfiles.set(orders, orderProfiles);
    }
  }
  const original = miaoshouAutomation.shopDirectoryContext();
  const observed = miaoshouAutomation.monitorContext();
  const shopsSyncedAt=observed.shopsSyncedAt;
  // Automated status polling must not silently change canonical links used by sales reports.
  const known = new Set(original.shops.map(s=>s.shopId));
  const explicit = new Set(Object.values(cachedOrderAnalysisSettings.shopMiaoshouBindings).map(b=>b.miaoshouShopId));
  const shops=original.shops.concat(observed.shops.filter(s=>!known.has(s.shopId)&&explicit.has(s.shopId)));
  return {
    ...buildShopDirectory({
      orders,
      orderProfiles,
      miaoshouShops: shops,
      settings: cachedOrderAnalysisSettings,
    }),
    miaoshouSyncedAt: shopsSyncedAt || "",
  };
}

function resolveAccountShopScope({ user, directory, canManageAll }) {
  // The facts may still use a previous materialization while a refresh is running.
  const settings = cachedOrderAnalysisSettings;
  const shops = (directory?.shops || []).map((shop) => {
    const assignment = settings.shopAssignments[shop.key];
    return {
      key: shop.key,
      country: shop.country,
      warehouseIds: shop.warehouseIds,
      projectGroup: assignment?.projectGroup || (shop.inferredProjectGroup ?? (shop.projectGroupSource === "manual" ? "" : shop.projectGroup)),
      ownerId: assignment?.ownerId || "",
      ownerName: assignment?.ownerName || "",
      viewerIds: assignment?.viewerIds || [],
      viewerNames: assignment?.viewerNames || [],
    };
  });
  return resolveShopScope({
    user,
    directory: { shops, projectGroupTeams: settings.projectGroupTeams },
    canManageAll,
    accounts: cachedUsers.users || [],
  });
}

// A team lead must manage both ends of every transfer, including CSV imports.
function rejectShopTransfers(res, directory, scope, changes) {
  const managed = new Set(scope.leaderGroups);
  const current = new Map(directory.shops.map((shop) => [shop.key, shop.projectGroup]));
  const denied = changes.filter(({ key, projectGroup }) =>
    (scope.visibleShopKeys && !scope.visibleShopKeys.has(key)) || !managed.has(current.get(key)) || (projectGroup !== undefined && !managed.has(projectGroup)));
  if (!denied.length) return false;
  sendJson(res, 403, { ok: false, message: `有 ${denied.length} 个店铺的原项目组或目标项目组不在您的管理范围内，未写入任何数据。` });
  return true;
}

// Directory statistics span all SKUs and warehouses, including rows outside a partner's contract.
function projectPartnerShop(shop, user) {
  if (!user?.externalOrg) return shop;
  const { key, rawName, displayName, alias, platform, country, projectGroup } = shop;
  return { key, rawName, displayName, alias, platform, country, projectGroup,
    warehouseIds: [], ownerId: "", ownerName: "", viewerIds: [], viewerNames: [] };
}

function publicShopDirectory(directory, auth = directAuth) {
  const user = auth?.user || directAuth.user;
  const canManageAll = hasPermission(auth, "performance_manage");
  const shopScope = resolveAccountShopScope({ user, directory, canManageAll });
  const visibleShops = shopScope.visibleShopKeys === null
    ? directory.shops || []
    : (directory.shops || []).filter((shop) => shopScope.visibleShopKeys.has(shop.key));
  const visibleGroups = new Set(visibleShops.map((shop) => shop.projectGroup).filter(Boolean));
  return {
    shops: visibleShops.map(shop => projectPartnerShop(shop, user)),
    projectGroups: canManageAll
      ? directory.projectGroups || []
      : (directory.projectGroups || []).filter((group) => visibleGroups.has(group)),
    projectGroupTeams: user.externalOrg ? [] : (directory.projectGroupTeams || []).filter((team) => canManageAll || visibleGroups.has(team.name)).map((team) => ({
      name: team.name,
      leaderIds: team.leaderIds || [],
      memberIds: team.memberIds || [],
      inheritUnassignedShops: team.inheritUnassignedShops || false,
      updatedAt: team.updatedAt || "",
      updatedBy: team.updatedBy || "",
    })),
    miaoshouShopCount: user.externalOrg ? 0 : directory.miaoshouShopCount || 0,
    matchedShopCount: visibleShops.filter((shop) => shop.miaoshouMatched).length,
    unmatchedShopCount: visibleShops.filter((shop) => !shop.miaoshouMatched).length,
    ownerCount: new Set(visibleShops.map((shop) => shop.ownerId).filter(Boolean)).size,
    unassignedOwnerCount: visibleShops.filter((shop) => !shop.ownerId).length,
    miaoshouSyncedAt: directory.miaoshouSyncedAt || "",
    canManage: canManageAll,
    canManageOwnGroup: shopScope.leaderGroups.length > 0,
    managedGroups: shopScope.leaderGroups,
    scope: {
      mode: shopScope.mode,
      visibleShopCount: visibleShops.length,
      ownedShopCount: shopScope.ownedShopCount || 0,
      sharedShopCount: shopScope.sharedShopCount || 0,
      teams: shopScope.teams || [],
      leaderGroups: shopScope.leaderGroups || [],
    },
    miaoshouShops: canManageAll ? directory.miaoshouShops || [] : [],
  };
}

function performanceDateRange(params = {}) {
  const today = dateKeyInTimezone(new Date(), performanceMiaoshouTimezone);
  const defaultFrom = new Date(`${today}T00:00:00.000Z`);
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 89);
  return {
    dateFrom: String(params.dateFrom || defaultFrom.toISOString().slice(0, 10)).slice(0, 10),
    dateTo: String(params.dateTo || today).slice(0, 10),
  };
}

function miaoshouEnabledShopKeys(settings = {}) {
  return [...new Set((Array.isArray(settings.miaoshouEnabledShops) ? settings.miaoshouEnabledShops : []).map((value) => String(value || "").trim()).filter(Boolean))].sort();
}

function requestedPerformanceRevenueSource(settings = {}) {
  const configured = String(settings.revenueSource || process.env.PERFORMANCE_REVENUE_SOURCE || "shadow").trim().toLowerCase();
  return ["wms", "shadow", "miaoshou", "per_shop"].includes(configured) ? configured : "shadow";
}

function sourceContentVersion(value) {
  return createHash("sha1").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);
}

function performanceMaterializationContext(exchangeRates, packagingFeeRules, miaoshouShopState, settings = {}, supplementalProductCosts = []) {
  const metadata = performanceAnalyticsStore.getMetadata();
  const miaoshouSyncState = performanceAnalyticsStore.getMiaoshouPerformanceSyncState();
  const sourceSignature = JSON.stringify({
    feeBasis: "explicit-fees-v1",
    // 只看内容，不看同步时间：WMS 每 10 分钟同步一次，大多数时候数据没变，不应触发全量重算。
    orders: arrayContentVersion(cachedOrdersSync.orders || []),
    orderRows: (cachedOrdersSync.orders || []).length,
    products: sourceContentVersion({
      source: cachedProducts.source || "",
      productBase: arrayContentVersion(cachedProducts.productBase || []),
      catalog: arrayContentVersion(cachedProducts.catalog || []),
    }),
    shopSettings: cachedOrderAnalysisSettings.updatedAt || "",
    miaoshouShops: sourceContentVersion((miaoshouShopState.shops || []).map((shop) => [
      shop.shopId,
      shop.platform,
      shop.site,
      shop.shopNick,
      shop.platformShopName,
    ])),
    miaoshouPerformance: metadata.miaoshouDataVersion || [
      metadata.miaoshouOrderCount,
      metadata.miaoshouItemCount,
      metadata.miaoshouReturnCount,
    ],
    revenueSource: requestedPerformanceRevenueSource(settings),
    revenueBasis: normalizeMiaoshouRevenueBasis(settings.miaoshouRevenueBasis),
    miaoshouEnabledShops: miaoshouEnabledShopKeys(settings),
    exchangeRates: exchangeRates.map((rate) => [rate.currency, rate.effectiveDate, rate.rateToCny, rate.source]),
    packagingFeeRules,
    supplementalProductCosts: supplementalProductCosts.map((row) => [
      row.sku, row.countryKey, row.countryName, row.effectiveDate, row.unitCostCny, row.enabled,
    ]),
  });
  const dataVersion = createHash("sha1").update(sourceSignature).digest("hex").slice(0, 16);
  return { dataVersion, miaoshouSyncState };
}

async function runPerformanceMaterializationWorker(workerData, onStage) {
  await performanceAnalyticsStore.flush();
  return new Promise((resolveWorker, rejectWorker) => {
    const worker = new Worker(new URL("./performance-materialization-worker.js", import.meta.url), { workerData });
    let settled = false;
    const resolveOnce = (value) => {
      if (settled) return;
      settled = true;
      resolveWorker(value);
    };
    const rejectOnce = (error) => {
      if (settled) return;
      settled = true;
      rejectWorker(error);
    };
    worker.on("message", (result) => {
      if (result?.stage) return onStage(result.stage);
      if (!result?.ok) {
        rejectOnce(new Error(result?.message || "经营分析后台物化失败"));
        return;
      }
      resolveOnce(result);
    });
    worker.once("error", rejectOnce);
    worker.once("exit", (code) => {
      if (code !== 0) rejectOnce(new Error(`经营分析后台线程异常退出：${code}`));
    });
  });
}

function startPerformanceMaterialization(context, exchangeRates, packagingFeeRules, miaoshouShopState, settings = {}, supplementalProductCosts = []) {
  if (performanceAnalyticsMaterializationJob?.dataVersion === context.dataVersion) return performanceAnalyticsMaterializationJob;
  if (performanceAnalyticsMaterializationJob) return null;

  const startedAt = Date.now();
  const shopDirectory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
  const job = {
    dataVersion: context.dataVersion,
    startedAt: new Date().toISOString(),
    promise: null,
  };
  job.stage = "读取订单";
  job.promise = runPerformanceMaterializationWorker({
    reportProgress: true,
    dbPath: performanceAnalyticsDbPath,
    orderCachePath,
    sourceSyncedAt: cachedOrdersSync.syncedAt || "",
    shopDirectory,
    products: cachedProducts,
    exchangeRates,
    packagingFeeRules,
    supplementalProductCosts,
    cachePath: performanceMaterializationCachePath,
    metadataPath: performanceMaterializationMetadataPath,
    partitionDir: performancePartitionDir,
    returnFacts: false,
    dataVersion: context.dataVersion,
    requestedSource: requestedPerformanceRevenueSource(settings),
    revenueBasis: normalizeMiaoshouRevenueBasis(settings.miaoshouRevenueBasis),
    enabledShopKeys: miaoshouEnabledShopKeys(settings),
    syncState: context.miaoshouSyncState,
    transactionSync: performanceMiaoshouSync.status(),
  }, stage => { job.stage = stage; }).then((result) => {
    performanceAnalyticsMaterializedCache = {
      dataVersion: context.dataVersion,
      materializedAt: result.materializedAt || new Date().toISOString(),
      materializationDurationMs: result.durationMs || Date.now() - startedAt,
      sourceSyncedAt: result.sourceSyncedAt || cachedOrdersSync.syncedAt || "",
      shopDirectory,
      facts: null,
      factCount: numberOrZero(result.factCount),
      transactionReconciliation: result.reconciliation,
      transactionSync: performanceMiaoshouSync.status(),
      partitionStats: result.partitionStats || null,
      partitioned: Boolean(result.partitioned),
      partitionDir: result.partitionDir || "",
      stale: false,
      targetDataVersion: context.dataVersion,
    };
    performanceAnalyticsMaterializedCacheLoaded = true;
    clearPerformanceAnalyticsResponseCache();
    // 只同步本次重算或删除的分区到汇总表。
    void analyticsSummaryStore.sync();
    return performanceAnalyticsMaterializedCache;
  }).finally(() => {
    if (performanceAnalyticsMaterializationJob === job) performanceAnalyticsMaterializationJob = null;
  });
  performanceAnalyticsMaterializationJob = job;
  return job;
}

async function performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, settings = {}, { waitForFresh = false } = {}) {
  ensurePerformanceMaterializationCacheLoaded();
  const supplementalProductCosts = performanceAnalyticsStore.listSupplementalProductCosts();
  const context = performanceMaterializationContext(exchangeRates, packagingFeeRules, miaoshouShopState, settings, supplementalProductCosts);
  if (performanceAnalyticsMaterializedCache?.dataVersion === context.dataVersion) return performanceAnalyticsMaterializedCache;
  let job = startPerformanceMaterialization(context, exchangeRates, packagingFeeRules, miaoshouShopState, settings, supplementalProductCosts);
  if (!job) {
    if (performanceAnalyticsMaterializedCache && !waitForFresh) {
      if (!performanceAnalyticsRefreshQueued) {
        performanceAnalyticsRefreshQueued = true;
        performanceAnalyticsMaterializationJob.promise.finally(() => {
          performanceAnalyticsRefreshQueued = false;
          setImmediate(() => { void warmPerformanceAnalyticsMaterialization(); });
        }).catch(() => {});
      }
      return {
        ...performanceAnalyticsMaterializedCache,
        stale: true,
        targetDataVersion: context.dataVersion,
        refreshStartedAt: performanceAnalyticsMaterializationJob.startedAt,
      };
    }
    await performanceAnalyticsMaterializationJob.promise;
    return performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, settings, { waitForFresh });
  }
  if (performanceAnalyticsMaterializedCache && !waitForFresh) {
    void job.promise.catch((error) => console.error("[performance] background materialization failed", error));
    return {
      ...performanceAnalyticsMaterializedCache,
      stale: true,
      targetDataVersion: context.dataVersion,
      refreshStartedAt: job.startedAt,
    };
  }
  return job.promise;
}

async function warmPerformanceAnalyticsMaterialization({ throwOnError = false } = {}) {
  try {
    const exchangeRates = performanceAnalyticsStore.listExchangeRates();
    const settings = performanceAnalyticsStore.getPerformanceSettings();
    const packagingFeeRules = normalizePackagingFeeRules(settings.packagingFeeRules);
    const miaoshouShopState = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 });
    const materialization = await performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, settings, { waitForFresh: true });
    console.log(`[performance] materialized ${numberOrZero(materialization.factCount)} rows in ${materialization.materializationDurationMs}ms (${materialization.dataVersion})`);
    // Materialize facts only. Do not enqueue an admin report on the foreground worker.
  } catch (error) {
    console.error("[performance] materialization failed", error);
    if (throwOnError) throw error;
  }
}

let performanceAnalyticsRefreshQueue = Promise.resolve();
function queuePerformanceAnalyticsRefresh(reason = "data-change") {
  performanceAnalyticsRefreshQueue = performanceAnalyticsRefreshQueue
    .catch(() => {})
    .then(async () => {
      await performanceAnalyticsQueryService.invalidate();
      clearPerformanceAnalyticsResponseCache();
      await warmPerformanceAnalyticsMaterialization({ throwOnError: true });
    })
    .catch((error) => console.error(`[performance] queued refresh failed (${reason})`, error));
  return performanceAnalyticsRefreshQueue;
}

function refreshPerformanceAnalyticsShopDirectoryCache(updatedDirectory) {
  if (!performanceAnalyticsMaterializedCache) return;
  performanceAnalyticsMaterializedCache = {
    ...performanceAnalyticsMaterializedCache,
    shopDirectory: updatedDirectory,
    ...(Array.isArray(performanceAnalyticsMaterializedCache.facts)
      ? { facts: performanceAnalyticsMaterializedCache.facts.map((fact) => applyShopDirectoryProfile(fact, updatedDirectory)) }
      : {}),
  };
  clearPerformanceAnalyticsResponseCache();
}

function omitPerformanceFields(row, { revenue, cost, profit }) {
  if (!row || typeof row !== "object") return row;
  const projected = { ...row };
  if (!revenue) {
    for (const field of ["revenueCoveredLines", "amountsByCurrency", "salesCny", "contributionRate", "revenueCoverageRate", "rateToCny", "rateEffectiveDate", "salesAmount", "currency"]) delete projected[field];
  }
  if (!cost) {
    for (const field of ["costCoveredLines", "unitCostCny", "unitCostOriginal", "costCurrency", "costRateToCny", "costRateEffectiveDate", "costSource", "costCountry", "costBatchId", "costEffectiveAt", "futureCostFallback", "productCostCny", "packagingFeeOrderCny", "packagingFeeCny", "cogsCny", "profitProductCostCny", "profitPackagingFeeCny", "profitCogsCny", "packagingRuleConfigured", "packagingRuleApplied", "commissionFeeCny", "logisticsFeeCny", "operatingCostCny", "contributionOperatingCostCny", "costCoverageRate", "productCostCoverageRate", "packagingCoverageRate", "costCovered", "productCostCovered", "packagingCostCovered", "transactionCostCovered"]) delete projected[field];
  }
  if (!profit) {
    for (const field of ["profitCoveredLines", "contributionCoveredLines", "profitSalesCny", "estimatedProfitCny", "contributionSalesCny", "contributionProfitCny", "grossMargin", "contributionMargin", "profitCoverageRate", "contributionCoverageRate", "profitCovered", "contributionCovered"]) delete projected[field];
  }
  return projected;
}

function projectPerformanceAnalyticsPayload(payload, auth, exchangeRates = []) {
  const revenue = hasPermission(auth, "performance_revenue");
  const cost = hasPermission(auth, "performance_cost");
  const profit = revenue && cost && hasPermission(auth, "performance_profit");
  const projection = { revenue, cost, profit };
  let products = (payload.products || []).map((row) => omitPerformanceFields(row, projection));
  let brands = (payload.brands || []).map((row) => omitPerformanceFields(row, projection));
  if (!revenue) {
    products = products.sort((a, b) => numberOrZero(b.quantity) - numberOrZero(a.quantity));
    brands = brands.sort((a, b) => numberOrZero(b.quantity) - numberOrZero(a.quantity));
  }
  const quality = { ...payload.quality };
  if (!revenue) {
    delete quality.missingCurrencyLines;
    delete quality.missingExchangeRateLines;
    delete quality.zeroSalesAmountLines;
    delete quality.invalidSalesAmountLines;
    delete quality.allocationMismatchLines;
    delete quality.revenueCoverageRate;
  }
  if (!cost) {
    delete quality.missingCostLines;
    delete quality.futureCostFallbackLines;
    delete quality.missingPackagingRuleLines;
    delete quality.missingTransactionFeeLines;
    delete quality.costCoverageRate;
    delete quality.productCostCoverageRate;
    delete quality.packagingCoverageRate;
  }
  if (!profit) {
    delete quality.profitCoverageRate;
    delete quality.contributionCoverageRate;
  }
  const { dbPath: _privateDbPath, ...safeMetadata } = performanceAnalyticsStore.getMetadata();
  if (!cost) {
    delete safeMetadata.supplementalCostCount;
    delete safeMetadata.enabledSupplementalCostCount;
  }
  return {
    ...payload,
    profitReview: profit ? payload.profitReview : undefined,
    permissions: { revenue, cost, profit, manageRates: hasPermission(auth, "performance_manage") && revenue, manageCosts: hasPermission(auth, "performance_manage") && cost, manageTransactionSource: hasPermission(auth, "performance_manage") && revenue },
    metadata: safeMetadata,
    totals: omitPerformanceFields(payload.totals, projection),
    quality,
    packagingFeeRules: cost ? payload.packagingFeeRules : [],
    supplementalProductCosts: cost ? payload.supplementalProductCosts || [] : [],
    currencySummary: revenue ? payload.currencySummary : [],
    exchangeRates: revenue ? exchangeRates : [],
    exchangeRateSync: revenue ? performanceExchangeRateSync.status() : null,
    transactionSource: revenue ? payload.transactionSource : null,
    topProduct: products[0] || null,
    topBrand: brands[0] || null,
    products,
    brands,
    daily: (payload.daily || []).map((row) => omitPerformanceFields(row, projection)),
    recentFacts: (payload.recentFacts || []).map((row) => omitPerformanceFields(row, projection)),
  };
}


// ---------------------------------------------------------------------------
// 店铺日报
// ---------------------------------------------------------------------------

function shopDailyActor(auth) {
  return auth?.user?.displayName || auth?.user?.username || auth?.user?.id || "";
}

async function prepareDailyScope(auth, waitForFresh = false) {
  const user = auth?.user || directAuth.user;
  const scopes = normalizeDataScopes(user.dataScopes);
  const exchangeRates = performanceAnalyticsStore.listExchangeRates();
  const performanceSettings = performanceAnalyticsStore.getPerformanceSettings();
  const packagingFeeRules = normalizePackagingFeeRules(performanceSettings.packagingFeeRules);
  const miaoshouShopState = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 });
  const materialization = await performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, performanceSettings, { waitForFresh });
  const canManageAll = hasPermission(auth, "performance_manage");
  const shopScope = resolveAccountShopScope({ user, directory: materialization.shopDirectory, canManageAll });
  const scopesWithShops = {
    ...scopes,
    shopScopeApplied: shopScope.visibleShopKeys !== null,
    shopKeys: shopScope.visibleShopKeys === null ? [] : [...shopScope.visibleShopKeys],
  };
  return { scopes, shopScope, scopesWithShops, materialization, exchangeRates, packagingFeeRules };
}

// Correlate CSV pages with the same identity, field grants, shop scope and facts.
function dailyScopeVersion(auth, permissions, prepared) {
  return createHash("sha256").update(JSON.stringify([
    dailyEpoch, auth.user.id, permissions, prepared.scopesWithShops, prepared.materialization.dataVersion,
  ])).digest("hex");
}

// Use the same shop directory and fact restrictions as import. Resolve stored
// review ownership after all awaits so the check and write run synchronously.
async function dailyWriteAllowed(auth, rows) {
  const prepared = await prepareDailyScope(auth);
  const scope = prepared.scopesWithShops;
  const context = scope.countries.length || scope.warehouseIds.length || scope.skus.length
    ? await shopDailyContext(auth, {}, prepared)
    : { visibleShopKeys: scope.shopScopeApplied ? new Set(scope.shopKeys) : null };
  if (context.visibleShopKeys === null) return true;
  return rows.every(row => {
    if (row.shopKey && !dailyRecordVisible(context, row)) return false;
    // Existing reviews may be matched by shop and order number even without an ID.
    const previous = row.id ? shopDailyReportStore.reviewScope(row.id) : shopDailyReportStore.findReviewOrder(row);
    return previous ? dailyRecordVisible(context, previous) : !row.id;
  });
}

function dailyRecordVisible(context, row) {
  return Boolean(row?.shopKey && (context.visibleShopKeys === null || context.visibleShopKeys.has(row.shopKey)) &&
    (!context.wholeDays || context.wholeDays.has(JSON.stringify([row.shopKey, row.date]))));
}

async function shopDailyContext(auth, { dateFrom = "", dateTo = "", reviewOrders = [], scopeOnly = false } = {}, prepared) {
  const { scopes, shopScope, scopesWithShops, materialization, exchangeRates, packagingFeeRules } = prepared || await prepareDailyScope(auth);
  const orderNos = [...new Set(reviewOrders
    .filter((row) => row.amount === null && row.orderNo && (shopScope.visibleShopKeys === null || shopScope.visibleShopKeys.has(row.shopKey)))
    .map((row) => row.orderNo))].slice(0, 5000);
  let queryResult;
  try {
    if (scopeOnly && !scopes.countries.length && !scopes.warehouseIds.length && !scopes.skus.length) {
      queryResult = { dataVersion: materialization.dataVersion, visibleShopKeys: shopScope.visibleShopKeys, wholeDays: null };
    } else {
      queryResult = await performanceAnalyticsQueryService.query({
        dataVersion: materialization.dataVersion,
        materializedFacts: Array.isArray(materialization.facts) ? materialization.facts : undefined,
        cachePath: Array.isArray(materialization.facts) ? "" : performanceMaterializationCachePath,
        partitionDir: !Array.isArray(materialization.facts) && materialization.partitioned ? (materialization.partitionDir || performancePartitionDir) : "",
        exchangeRates,
        packagingFeeRules,
        filters: { dateFrom, dateTo },
        scopes: scopesWithShops,
        queryType: "shop-daily",
        // Restricted users need complete shop-day coverage, including during import previews.
        params: { orderNos, aliases: shopeeBindings.aliases },
      });
    }
  } catch (error) {
    console.error("[shop-daily] query worker failed", error);
    throw new Error("店铺日报后台计算暂时不可用，请稍后重试。");
  }
  if (queryResult.dataVersion !== materialization.dataVersion) throw new Error("订单版本已更新，请刷新日报。");
  const visibleShopKeys = queryResult.visibleShopKeys === null ? null : new Set(queryResult.visibleShopKeys || []);
  const allShops = shopeeBindings.profiles(materialization.shopDirectory?.shops || [],
    miaoshouAutomation.shopDirectoryContext().shops || []);
  const directoryShopKeys = new Set(allShops.map((shop) => shop.key));
  const shops = allShops.filter((shop) => {
    if (visibleShopKeys !== null && !visibleShopKeys.has(shop.key)) return false;
    const target = shopeeBindings.byKey.get(shop.key)?.shopKey;
    return !target || target === shop.key || !directoryShopKeys.has(target) ||
      (visibleShopKeys !== null && !visibleShopKeys.has(target));
  });
  return {
    directoryShopKeys,
    wholeDays: queryResult.wholeDays == null ? null : new Set(queryResult.wholeDays || []),
    exchangeRates,
    shops,
    visibleShopKeys,
    systemDaily: queryResult.payload?.rows || [],
    orderLookup: queryResult.payload?.orderLookup || {},
    materialization,
  };
}

/** 计时工具：有 res.timing 时记录阶段耗时（Server-Timing / 慢接口日志），没有时直接执行。 */
function phaseTimer(timing) {
  return timing || { time: (_name, fn) => fn(), timeAsync: (_name, fn) => fn(), mark() {} };
}

// Keep a bounded set of authorized snapshots. Paging, export and expansion reuse
// the same calculations. Read permissions and resolve the shop scope on every request.
const dailyReads = { hits: 0, joined: 0, builds: 0 };
const dailySnapshots = new Map();
let tkProductRevision=0;
const dailyPending = new Map();
const dailyEpoch = randomBytes(12).toString("hex");
const dailySnapshotRowLimit = 30000;
const dailySnapshotLimit = 6;
const dailySnapshotTtlMs = 60000;

async function buildShopDailyReportResponse(params = {}, auth = directAuth, timing = null) {
  const t = phaseTimer(timing);
  const permissions = shopDailyPermissions(auth);
  const range = performanceDateRange(params);
  const prepared = await prepareDailyScope(auth);
  const { materialization, scopesWithShops } = prepared;
  const revision = shopDailyReportStore.revision;
  // Same authorized shop-day calculation, distinct actor-bound export tokens.
  const inputs = [
    dailyEpoch, revision, tkProductRevision, materialization.dataVersion, materialization.targetDataVersion, !!materialization.stale,
    permissions, scopesWithShops, range, params.shopKey, params.projectGroup,
    params.country, params.platform, params.salesChannel,
  ];
  const snapshotKey = createHash("sha256").update(JSON.stringify(inputs)).digest("hex");
  const reportVersion = createHash("sha256").update(JSON.stringify([auth.user?.id, inputs])).digest("hex");
  const now = Date.now();
  for (const [key, entry] of dailySnapshots) {
    if (now - entry.at > dailySnapshotTtlMs) dailySnapshots.delete(key);
  }
  const cached = dailySnapshots.get(snapshotKey);
  let snapshot = cached?.value;
  if (snapshot) {
    dailyReads.hits++;
    dailySnapshots.delete(snapshotKey);
    dailySnapshots.set(snapshotKey, cached);
  } else {
    let pending = dailyPending.get(snapshotKey);
    if (pending) dailyReads.joined++;
    if (!pending) {
      dailyReads.builds++;
      pending = calculateDailySnapshot(params, auth, t, permissions, range, prepared)
        .finally(() => dailyPending.delete(snapshotKey));
      dailyPending.set(snapshotKey, pending);
    }
    snapshot = await pending;
    if (revision !== shopDailyReportStore.revision) throw new Error("日报数据已更新，请刷新后重试。");
    if (snapshot.rows.length <= dailySnapshotRowLimit) {
      dailySnapshots.set(snapshotKey, { at: Date.now(), value: snapshot });
      let size = 0;
      for (const entry of dailySnapshots.values()) size += entry.value.rows.length;
      while (dailySnapshots.size > dailySnapshotLimit || size > dailySnapshotRowLimit) {
        const key = dailySnapshots.keys().next().value;
        size -= dailySnapshots.get(key).value.rows.length;
        dailySnapshots.delete(key);
      }
    }
  }
  const { rows, summary, shopRoster } = snapshot;
  if (params.page || params.detailShop) {
    const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
    const pageSize = Math.min(200, Math.max(1, Math.trunc(Number(params.pageSize)) || 50));
    const start = (page - 1) * pageSize;
    // Keep indexes local to the authorized snapshot. Never cache formatted fields.
    let matching = rows;
    if (params.status==="verified") {
      matching=rows.filter(row=>row.tkVerified&&(!params.detailShop||row.shopKey===params.detailShop));
    } else if (params.detailShop) {
      snapshot.byShop ??= indexDailyRows(rows, "shopKey");
      matching = snapshot.byShop.get(params.detailShop) || [];
      if (params.status) matching = matching.filter(row => row.dataStatus === params.status);
    } else if (params.status) {
      snapshot.byStatus ??= indexDailyRows(rows, "dataStatus");
      matching = snapshot.byStatus.get(params.status) || [];
    }
    const total = matching.length;
    const selected = (params.detailShop ? matching : matching.slice(start, start + pageSize))
      .map(row => projectShopDailyRow(formatDailyRow(row), permissions));
    return { ok: true, reportVersion, total, page, pageSize, rows: selected };
  }
  const rowsIncluded = String(params.rows ?? "1") !== "0";
  const coverage = t.time("coverage", () => buildShopDailyCoverage({
    report: { rows, filters: summary.filters, shopRoster },
    directory: materialization.shopDirectory?.shops || [], storeIndex: collectorCenter.storeIndex(),
    runsForNode: (id) => collectorCenter.getRuns(id, { limit: 200 }),
    evidenceFor: collectorQuality.reportEvidence, failureFor: collectorQuality.reportFailure,
    mappedShopKey: collectorQuality.mappedShopKey,
    activeCommands: (id) => collectorCenter.activeCommands(id),
    showNodeDetails: permissions.collectorView, includeDetails: params.coverageDetails === "1",
    allowRecollect: permissions.view, allowReviewReceipt: permissions.edit && permissions.revenue,
  }));
  const result = { ...summary, coverage, scopeVersion: dailyScopeVersion(auth, permissions, prepared), reportVersion, rowsIncluded, rows: rowsIncluded ? rows.map(row => projectShopDailyRow(formatDailyRow(row), permissions)) : [] };
  if (!rowsIncluded) {
    if (!viewIds.has(summary)) viewIds.set(summary, randomBytes(16).toString("hex"));
    // Collection coverage may change before the sales snapshot is rebuilt.
    viewIds.set(result, createHash("sha256").update(viewIds.get(summary)).update(JSON.stringify(coverage)).digest("hex"));
  }
  return result;
}

function indexDailyRows(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[field];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

const execFileAsync = promisify(execFile);

async function availableDiskGb(path) {
  try {
    if (typeof fsPromises.statfs === "function") {
      const { bavail, bsize } = await fsPromises.statfs(path);
      return Math.round(bavail * bsize / 1073741824 * 10) / 10;
    }
    if (process.platform === "linux") {
      const { stdout } = await execFileAsync("df", ["-Pk", "--", path], {
        env: { ...process.env, LC_ALL: "C" }, timeout: 3000, maxBuffer: 4096,
      });
      const availableKb = Number(stdout.trim().split(/\r?\n/).at(-1).trim().split(/\s+/)[3]);
      return Number.isFinite(availableKb) ? Math.round(availableKb / 1048576 * 10) / 10 : null;
    }
  } catch {
    // A disk read failure must not hide the other diagnostics.
  }
  return null;
}

async function calculateDailySnapshot(params, auth, t, permissions, range, prepared) {
  const reviewOrders = shopDailyReportStore.listReviewOrders(range);
  const context = await t.timeAsync("context", () => shopDailyContext(auth, { ...range, reviewOrders }, prepared));
  // 店铺授权由后端统一强制执行；独立导入但未分配的店铺也不能绕过授权范围。
  const visible = (row) => dailyRecordVisible(context, row);
  let metrics = shopDailyReportStore.listMetrics(range).filter(visible);
  let trials=[];
  if(!params.platform||/^(tiktok( shop)?|tt|tk|tokopedia)$/i.test(params.platform)){
    const keys=[...new Set(metrics.filter(m=>currentTikTok(m)&&(!params.shopKey||m.shopKey===params.shopKey)).map(m=>m.shopKey))];
    if(keys.length){
      try{
        const facts=await t.timeAsync("tikTokDays",()=>tikTokReviews.dailyFacts(keys,range));
        const warehouse=await readTrialLines(inventoryLedgerStore);
        const joined=joinTikTok({metrics,shops:context.shops,facts:facts.filter(visible),warehouse,
          lookup:ids=>performanceAnalyticsStore.findMiaoshouOrdersByPlatformOrderSns(ids),
          registered:shopDailyReportStore.listReviewOrders({}).filter(r=>r.shopKey.includes("|tiktok|")),channel:params.salesChannel});
        metrics=joined.metrics;
        trials=joined.trials.filter(visible);
      } catch(error) {
        // Keep all formal shop data available and withhold profit on join failure.
        console.warn("[tiktok-daily] 同步明细暂不可用",error.code||error.name);
        metrics=metrics.map(m=>currentTikTok(m)?{...m,joinUnavailable:true}:m);
      }
    }
  }
  const scopedReviews = reviewOrders.filter(visible);
  const report = t.time("build", () => buildShopDailyReport({
    deferDetails: true,
    shops: context.shops,
    systemDaily: context.systemDaily,
    metrics,
    reviewOrders: [...scopedReviews,...trials],
    reviewOrderLookup: context.orderLookup,
    rules: shopDailyReportStore.getFeeRules(),
    exchangeRates: context.exchangeRates,
    filters: {
      ...range,
      shopKey: String(params.shopKey || ""),
      projectGroup: String(params.projectGroup || ""),
      country: String(params.country || ""),
      platform: String(params.platform || ""),
      salesChannel: String(params.salesChannel || ""),
    },
  }));
  const shopOptions = new Map();
  for (const shop of context.shops) shopOptions.set(shop.key, { value: shop.key, label: shop.displayName || shop.rawName, country: shop.country, platform: shop.platform, projectGroup: shop.projectGroup || "" });
  for (const row of [...report.rows, ...metrics]) if (!shopOptions.has(row.shopKey)) shopOptions.set(row.shopKey, { value: row.shopKey, label: row.shopName || row.shopKey, country: row.country || "", platform: row.platform || "", projectGroup: row.projectGroup || "", standalone: true });
  const shopOrder = (left, right) => left.shopName.localeCompare(right.shopName, "zh-CN") || left.shopKey.localeCompare(right.shopKey);
  const rules = permissions.cost ? report.rules.filter((rule) => {
    if (permissions.allShops || rule.scope === "default") return true;
    return context.shops.some((shop) => (rule.scope === "shop" && rule.shopKey === shop.key)
      || (rule.scope === "platform" && rule.platform === shop.platform)
      || (rule.scope === "country" && normalizedCountryKey(rule.country) === normalizedCountryKey(shop.country)));
  }) : [];
  const summary = {
    ok: true,
    generatedAt: new Date().toISOString(),
    dataVersion: context.materialization.dataVersion,
    materializationStale: Boolean(context.materialization.stale),
    permissions,
    filters: report.filters,
    totals: projectShopDailyRow(report.totals, permissions),
    incompleteTotals: projectShopDailyRow(report.incompleteTotals, permissions),
    shops: (permissions.revenue ? report.shops : [...report.shops].sort(shopOrder)).map((row) => projectShopDailyRow(row, permissions)),
    verifiedShops: (permissions.revenue?report.verifiedShops:[...report.verifiedShops].sort(shopOrder)).map(row=>projectShopDailyRow(row,permissions)),
    verifiedRowCount: report.verifiedRowCount,
    incompleteShops: report.incompleteShops.map((row) => projectShopDailyRow(row, permissions)),
    rowCount: report.rows.length,
    completeRowCount: report.quality.completeRows,
    incompleteRowCount: report.quality.incompleteRows,
    currencies: report.currencies,
    incompleteCurrencies: report.incompleteCurrencies,
    quality: report.quality,
    tiktok: projectShopDailyTikTok(report.tiktok, permissions),
    rules,
    reviewOrders: permissions.edit ? scopedReviews.map((row) => projectShopReviewOrder(row, permissions)) : [],
    options: {
      shops: [...shopOptions.values()].sort((left, right) => left.label.localeCompare(right.label, "zh-CN")),
      projectGroups: [...new Set(context.shops.map((shop) => shop.projectGroup).filter(Boolean))].sort((left, right) => left.localeCompare(right, "zh-CN")),
      countries: [...new Set(context.shops.map((shop) => shop.country).filter(Boolean))].sort(),
      platforms: [...new Set(context.shops.map((shop) => shop.platform).filter(Boolean))].sort(),
      salesChannels: [...new Set(metrics.map((row) => String(row.salesChannel || "").trim()).filter(Boolean))].sort(),
    },
    store: permissions.allShops && context.visibleShopKeys === null ? shopDailyReportStore.metadata() : {
      metricCount: metrics.length, reviewOrderCount: scopedReviews.length,
      latestMetricDate: metrics.reduce((latest, row) => row.date > latest ? row.date : latest, ""), lastImport: null,
    },
    importLog: permissions.allShops && context.visibleShopKeys === null && permissions.edit ? shopDailyReportStore.listImportLog(10) : [],
    ingestConfigured: permissions.collectorManage && Boolean(shopMetricsIngestToken),
  };
  return { summary, rows: report.rows, shopRoster: report.shopRoster };
}


async function importShopDailyMetrics({ rows = [], source = "import", dryRun = false, auth = directAuth, errors: parseErrors = [], skipped = 0, columns = [], preserveAdRebate = false, pinIdentities, collectorInput } = {}) {
  const collectorNode = collectorInput?.node;
  const collectorProofs = collectorNode && collectorInput.raw.some(r => r?.shopProbe) ? collectorInput.raw : null;
  const context = await shopDailyContext(auth, { scopeOnly: true }, collectorProofs ? await prepareDailyScope(auth, true) : undefined);
  if (pinIdentities) {
    const directory = new Map(context.shops.map(shop => [shop.key, shop]));
    for (const row of rows) {
      const binding = shopeeBindings.byKey.get(row.shopKey);
      if (binding && directory.get(row.shopKey)?.miaoshouShopId !== binding.miaoshouShopId) {
        throw Object.assign(Error("中台妙手店铺绑定已变更，整批未写入。"), { code: "STORE_MAPPING_REQUIRED" });
      }
    }
  }
  const hasTikTokInput = collectorInput && rows.some(row => /tiktok|tokopedia/i.test(row.platform + "|" + row.shopKey) ||
    collectorInput.raw[row.line - 1]?.evidence?.tiktokProof);
  if (hasTikTokInput) await tikTokRouting.ready();
  const tikTokProofs = hasTikTokInput ? validateTikTokUpload({
      ...collectorInput, rows, directory: context.shops, master: miaoshouAutomation.shopDirectoryContext().shops || [],
      pins: shopDailyReportStore.tikTokPins(), secret: sessionSecret, countryKey: normalizedCountryKey,
    }) : [];
  for (const proof of tikTokProofs) tikTokRouting.guard(collectorInput.node.id,proof,dryRun);
  const prepared = prepareShopDailyMetrics(rows, context.shops);
  const visibleRows = context.visibleShopKeys === null
    ? prepared.rows
    : prepared.rows.filter((row) => dailyRecordVisible(context, row));
  const scopeRejected = prepared.rows.length - visibleRows.length;
  if (collectorInput?.node && visibleRows.some(row => /tiktok/i.test(row.platform) &&
      row.lines.some(line => !collectorInput.raw[line - 1]?.evidence?.tiktokProof))) {
    throw Object.assign(Error("TikTok 店铺缺少订单核验凭据，整批未写入。"), { code: "STORE_MAPPING_REQUIRED" });
  }
  if (tikTokProofs.length && (scopeRejected || prepared.errors.length || visibleRows.length !== rows.length ||
      visibleRows.some(row => row.shopKey !== collectorInput.raw[row.lines[0] - 1]?.shopKey))) {
    throw Object.assign(Error("TikTok 店铺归属或日期有冲突，整批未写入。"), { code: "STORE_MAPPING_REQUIRED" });
  }
  const errors = [...parseErrors, ...prepared.errors];
  if (scopeRejected) errors.push({ line: 0, message: `${scopeRejected} 行属于当前账号无权查看的店铺，已忽略。` });
  const preview = {
    ok: true,
    dryRun,
    columns,
    skipped,
    rowCount: visibleRows.length,
    shopCount: new Set(visibleRows.map((row) => row.shopKey)).size,
    dateFrom: visibleRows.reduce((value, row) => (!value || row.date < value ? row.date : value), ""),
    dateTo: visibleRows.reduce((value, row) => (!value || row.date > value ? row.date : value), ""),
    errors: errors.slice(0, 200),
    errorCount: errors.length,
    warnings: prepared.warnings.slice(0, 50),
    sample: visibleRows.slice(0, 30).map((row) => ({ date: row.date, shopKey: row.shopKey, shopName: row.shopName, country: row.country, platform: row.platform, ...row.values })),
  };
  if (dryRun || !visibleRows.length || (source === "import" && context.visibleShopKeys !== null && (scopeRejected || prepared.errors.length))) {
    return preview;
  }
  if (collectorInput && !shopeeBindings.protects(collectorInput.node?.id) &&
      visibleRows.some(row => shopeeBindings.byKey.has(row.shopKey))) {
    throw Object.assign(Error("该店已交由主电脑采集，整批未写入。"), { code: "STORE_MAPPING_REQUIRED" });
  }
  const links = new Map(), uploads = new Map();
  if (collectorProofs) {
    const erp = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 }).shops || [];
    const seen = new Map();
    const answers = new Map();
    for (const row of visibleRows) {
      for (const line of row.lines || []) {
        const input = collectorProofs[line - 1];
        const probe = input?.shopProbe;
        if (!probe) continue;
        const signature = JSON.stringify(probe);
        if (!answers.has(signature)) answers.set(signature, shopLinks.resolve(probe, context.shops, erp, shopRepairs));
        const { link, provisional } = answers.get(signature);
        if (!link || !matchesUploadScope(link, input) || link.key !== row.shopKey || input.shopKey !== row.shopKey ||
            probe.storeId !== input.evidence?.storeId || probe.site !== input.evidence?.site) {
          throw Object.assign(new Error("采集店铺身份已变化，已停止写入，请重新核对店铺。"), { statusCode: 409, code: "STORE_MAPPING_REQUIRED" });
        }
        for (const [kind, id, value] of [["store", link.storeId, link.key], ["page", link.pageId, link.key],
          ["key", link.key, link.pageId], ["erp", link.erpId, link.key]]) {
          if (!id) continue;
          const token = JSON.stringify([link.scope, kind, id]);
          if (seen.has(token) && seen.get(token) !== value) throw Object.assign(new Error("同批采集身份冲突，已停止写入。"), { statusCode: 409, code: "STORE_MAPPING_REQUIRED" });
          seen.set(token, value);
        }
        uploads.set(signature, link);
        if (!provisional) links.set(signature, link);
      }
    }
  }
  pinIdentities?.();
  const result = shopDailyReportStore.upsertMetrics(visibleRows, { source, updatedBy: shopDailyActor(auth) || source, preserveAdRebate, tikTokProofs });
  if (result.written && uploads.size) {
    try {
      if (links.size) shopLinks.remember([...links.values()]);
      if (collectorNode) shopGovernance.upload(collectorNode, [...uploads.values()]);
    }
    catch { console.error("[shop-links] 日报已写入，采集身份对照保存失败"); }
  }
  // resolved：每行最终写入的店铺（采集证据按它归档）；调用方用完后不返回给客户端。
  return { ...preview, written: result.written, resolved: visibleRows.map((row) => ({ shopKey: row.shopKey, shopName: row.shopName, date: row.date, lines: row.lines || [] })) };
}

/** 采集写入后归档证据（接口原始返回摘要、页面核对结果），供数据质量判定与查看。 */
function recordCollectorEvidence(node, inputRows, resolved = []) {
  const items = [];
  for (const row of resolved) {
    const line = [...(row.lines || [])].reverse().find((item) => inputRows[item - 1]?.evidence);
    const evidence = line ? inputRows[line - 1].evidence : null;
    if (evidence) items.push({ shopKey: row.shopKey, shopName: row.shopName, date: row.date, evidence });
  }
  if (!items.length) return 0;
  return collectorQuality.recordEvidence(node.id, items).saved;
}

let qualityCycleRunning = null;
let qualityCycleTimer = null;
let qualityCycleDue = 0;
let qualityCycleError = "";
let qualityLastStartedAt = 0;
let qualityComparisonRetryAt = 0;
let qualityComparisonCache = null;
let productGapSnapshot = null;
const readCollectorCoverage = createCoverageReader({ performance:performanceAnalyticsStore, reviews:tikTokReviews });
const collectorCoverageIndex = () => coverageIndex({center:collectorCenter, routing:tikTokRouting,
  shopee:shopeeBindings, daily:shopDailyReportStore});
const qualityViewIntervalMs = 20 * 60_000;

function queueCollectorQualityCycle({ act = true, reason = "scheduled" } = {}) {
  if (qualityCycleRunning) {
    if (act) qualityCycleRunning.act = true;
    if (reason === "manual") qualityCycleRunning.reason = reason;
    return qualityCycleRunning;
  }

  qualityLastStartedAt = Date.now();
  qualityCycleError = "";
  const job = { act, reason, startedAt: new Date(qualityLastStartedAt).toISOString() };
  qualityCycleRunning = job;
  // Let the status response leave before starting synchronous reads or planning.
  job.promise = new Promise((resolve) => setImmediate(resolve)).then(async () => {
    const settings = collectorQuality.settings();
    const today = new Date().toISOString().slice(0, 10);
    let systemDaily = qualityComparisonCache?.date === today ? qualityComparisonCache.rows : [];
    let comparison = systemDaily.length ? "ok" : "unavailable";
    if (Date.now() >= qualityComparisonRetryAt && (qualityComparisonCache?.date !== today ||
        Date.now() >= qualityComparisonCache.until || job.reason === "manual")) {
      try {
        const context = await withTimeout(
          shopDailyContext(directAuth, { dateFrom: qualityAddDays(today, -(settings.windowDays + 2)), dateTo: today }),
          8_000, "妙手对账读取超时",
        );
        systemDaily = context.systemDaily || [];
        qualityComparisonCache = {date:today,rows:systemDaily,until:Date.now()+20*60_000};
        comparison = "ok";
      } catch (error) {
        qualityComparisonRetryAt = Date.now() + 5 * 60_000;
        console.warn("[collector-quality] comparison unavailable:", error?.message || error);
      }
    }

    // Refresh ownership and metrics after asynchronous reads. Never dispatch
    // against the pre-query snapshot if a report arrived or a node became busy.
    const coverage = await readCollectorCoverage(collectorCoverageIndex());
    const storeIndex = collectorCoverageIndex();
    const metrics = shopDailyReportStore.listMetrics({ dateFrom: qualityAddDays(today, -Math.max(COVERAGE_DAYS+2,settings.legacyRefreshDays+16)), dateTo: today });
    const evaluation = collectorQuality.evaluate({ metrics, systemDaily, storeIndex, activity:coverage.days, coverageDays:COVERAGE_DAYS });
    productGapSnapshot = {at:Date.now(),rows:productGaps(evaluation,coverage,Date.now())};
    const planned = collectorQuality.plan(evaluation, { activeCommands: (nodeId) => collectorCenter.activeCommands(nodeId) });
    const created = [];
    if (job.act && collectorQuality.settings().autoBackfill) {
      for (const action of planned.actions) {
        try {
          const stores = storeIndex.filter(s => s.nodeId === action.nodeId && action.storeIds.includes(s.storeId));
          const repairKeys = action.keys.map(item => ({ ...item, storeId: stores.find(s =>
            (s.shopKey || collectorQuality.mappedShopKey(s.nodeId, s.storeId)) === item.key.slice(0, -11))?.storeId || "" }));
          if (stores.length !== action.storeIds.length || repairKeys.some(k=>!k.storeId)) continue;
          const command = collectorCenter.createCommand(action.nodeId, { repairKeys, type: "collect", storeIds: action.storeIds, dates: action.dates, mode: "upload", refresh: action.refresh === true, createdBy: "数据质量（自动）", source: "quality", note: action.note });
          collectorQuality.logAction({ type: "backfill", nodeId: action.nodeId, nodeName: action.nodeName, storeIds: action.storeIds, dates: action.dates, note: action.note, commandId: command.id, cells: action.keys.length });
          created.push({ ...action, commandId: command.id });
        } catch (error) {
          collectorQuality.logAction({ type: "backfill_failed", nodeId: action.nodeId, nodeName: action.nodeName, note: error.message });
        }
      }
    }
    collectorQuality.setLastCycle({ reason: job.reason, actions: created.length, manual: planned.manual.length, comparison,
      coverageDays:COVERAGE_DAYS, productPeriods:coverage.periods?.length ?? null,
      productGaps:productGapSnapshot.rows.reduce((n,r)=>n+r.missing.length,0),
      photoGapStores:productGapSnapshot.rows.filter(r=>r.pictures.length).length });
    if (job.reason === "scheduled") collectorQuality.prune();
    return { evaluation, manual: planned.manual, actions: created };
  }).catch((error) => {
    qualityCycleError = "本轮巡检未完成，请稍后重试。";
    throw error;
  }).finally(() => {
    qualityCycleRunning = null;
  });
  return job;
}

function runCollectorQualityCycle(options) {
  return queueCollectorQualityCycle(options).promise;
}

/** 采集写入后稍等再巡检一次（节点一轮采集写完、失败店铺尽快补采）。 */
function scheduleCollectorQualityCycle(delayMs = 3 * 60 * 1000) {
  if (!backgroundJobsEnabled) return;
  if (qualityCycleTimer) {
    if (qualityCycleDue <= Date.now()+delayMs) return;
    clearTimeout(qualityCycleTimer);
  }
  qualityCycleDue = Date.now()+delayMs;
  qualityCycleTimer = setTimeout(() => {
    qualityCycleTimer = null;
    runCollectorQualityCycle({ reason: "after_ingest" }).catch((error) => console.error("[collector-quality] cycle failed", error));
  }, delayMs);
  qualityCycleTimer.unref?.();
}

function qualityPayload(result) {
  const evaluation = result?.evaluation || collectorQuality.lastEvaluation();
  return {
    ok: true,
    settings: collectorQuality.settings(),
    evaluatedAt: evaluation?.evaluatedAt || "",
    stats: evaluation?.stats || null,
    rows: evaluation?.rows || [],
    manual: result?.manual || evaluation?.manual || [],
    actions: collectorQuality.actions(40),
    lastCycle: collectorQuality.lastCycle(),
    cycle: {
      running: Boolean(qualityCycleRunning),
      startedAt: qualityCycleRunning?.startedAt || "",
      error: qualityCycleError,
    },
  };
}

/** 采集节点令牌（同舟智数节点配对后拿到），返回节点或 null。 */
function collectorNodeFromRequest(req) {
  const header = String(req.headers["x-node-token"] || req.headers["x-ingest-token"] || "").trim() || bearerToken(req);
  return collectorCenter.authenticate(header);
}

/** 写入店铺日报：接受全局采集令牌或有效的采集节点令牌。 */
function collectorIngestAuthorized(req) {
  return shopMetricsIngestAuthorized(req) || Boolean(collectorNodeFromRequest(req));
}

function shopMetricsIngestAuthorized(req) {
  if (shopMetricsIngestToken.length < 24) return false;
  const header = String(req.headers["x-ingest-token"] || "").trim() || bearerToken(req);
  const expected = Buffer.from(shopMetricsIngestToken);
  const actual = Buffer.from(String(header || ""));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function normalizeShopReviewInput(row = {}) {
  return {
    id: String(row.id || "").trim(),
    shopKey: String(row.shopKey || "").trim(),
    shopName: String(row.shopName || "").trim(),
    date: String(row.date || "").trim().slice(0, 10),
    orderNo: String(row.orderNo || "").trim().slice(0, 120),
    amount: row.amount === "" || row.amount === null || row.amount === undefined ? null : Number(row.amount),
    receivedAmount: row.receivedAmount === "" || row.receivedAmount === null || row.receivedAmount === undefined ? null : Number(row.receivedAmount),
    quantity: Number(row.quantity || 1),
    note: String(row.note || "").trim().slice(0, 300),
  };
}

// Read the last completed snapshot without starting a reconciliation on dashboard load.
async function scopedProfitSnapshot(auth, items = null) {
  const snapshot = ensurePerformanceMaterializationCacheLoaded();
  if (performanceAnalyticsMaterializationJob) return { state: "updating" };
  if (!snapshot?.dataVersion) return { state: "unavailable" };
  const user = auth.user || directAuth.user;
  const shopScope = resolveShopScope({ user, directory: snapshot.shopDirectory, canManageAll: hasPermission(auth, "performance_manage") });
  const scopes = {
    ...normalizeDataScopes(user.dataScopes),
    shopScopeApplied: shopScope.visibleShopKeys !== null,
    shopKeys: [...(shopScope.visibleShopKeys || [])],
  };
  const filters = performanceDateRange({});
  const key = JSON.stringify(["profit-risk", snapshot.dataVersion, filters, scopes, items]);
  const cached = cachedDerivedResponse(key);
  if (cached) return cached;
  const result = await performanceAnalyticsQueryService.query({
    queryType: items ? "stockup-profit" : "profit-risk", params: { items }, filters, scopes,
    dataVersion: snapshot.dataVersion,
    materializedFacts: snapshot.facts || undefined,
    cachePath: snapshot.facts ? "" : performanceMaterializationCachePath,
    partitionDir: snapshot.partitioned ? snapshot.partitionDir || performancePartitionDir : "",
    exchangeRates: performanceAnalyticsStore.listExchangeRates(),
    packagingFeeRules: normalizePackagingFeeRules(performanceAnalyticsStore.getPerformanceSettings().packagingFeeRules),
  });
  if (performanceAnalyticsMaterializationJob || snapshot !== performanceAnalyticsMaterializedCache ||
      result.dataVersion !== snapshot.dataVersion) return { state: "updating" };
  return cacheDerivedResponse(key, {
    state: "ready", filters, materializedAt: snapshot.materializedAt, ...result.payload,
  });
}

async function buildPerformanceAnalyticsResponse(params = {}, auth = directAuth) {
  const queryStartedAt = Date.now();
  const range = performanceDateRange(params);
  const filters = {
    ...range,
    country: String(params.country || ""),
    warehouseId: String(params.warehouseId || ""),
    platform: String(params.platform || ""),
    shopName: String(params.shopName || ""),
    projectGroup: String(params.projectGroup || ""),
    brand: String(params.brand || ""),
    keyword: String(params.keyword || ""),
  };
  const user = auth?.user || directAuth.user;
  const scopes = normalizeDataScopes(user.dataScopes);
  const exchangeRates = performanceAnalyticsStore.listExchangeRates();
  const performanceSettings = performanceAnalyticsStore.getPerformanceSettings();
  const packagingFeeRules = normalizePackagingFeeRules(performanceSettings.packagingFeeRules);
  const supplementalProductCosts = performanceAnalyticsStore.listSupplementalProductCosts();
  const miaoshouShopState = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 });
  const materialization = await performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, performanceSettings);
  const canManageAll = hasPermission(auth, "performance_manage");
  const shopScope = resolveAccountShopScope({ user, directory: materialization.shopDirectory, canManageAll });
  const scopesWithShops = {
    ...scopes,
    shopScopeApplied: shopScope.visibleShopKeys !== null,
    shopKeys: shopScope.visibleShopKeys === null ? [] : [...shopScope.visibleShopKeys],
  };
  const cacheKey = JSON.stringify({
    dataVersion: materialization.dataVersion,
    targetDataVersion: materialization.targetDataVersion,
    ledgerUpdatedAt: supplementalProductCosts.reduce((latest, row) => row.updatedAt > latest ? row.updatedAt : latest, ""),
    filters,
    user: user.id || user.username || auth.role || "anonymous",
    role: auth.role || user.role || "",
    permissions: ["performance_revenue", "performance_cost", "performance_profit", "performance_manage"]
      .map((permission) => [permission, hasPermission(auth, permission)]),
    scopes: scopesWithShops,
  });
  const cachedResponse = cachedPerformanceAnalyticsResponse(cacheKey);
  if (cachedResponse) return cachedResponse;
  const costKey = row => JSON.stringify([row.sku, row.countryKey]);
  const restrictCosts = shopScope.visibleShopKeys !== null || scopes.skus.length || scopes.warehouseIds.length || scopes.countries.length;
  let queryResult;
  try {
    queryResult = await performanceAnalyticsQueryService.query({
      dataVersion: materialization.dataVersion,
      materializedFacts: Array.isArray(materialization.facts) ? materialization.facts : undefined,
      cachePath: Array.isArray(materialization.facts) ? "" : performanceMaterializationCachePath,
      partitionDir: !Array.isArray(materialization.facts) && materialization.partitioned ? (materialization.partitionDir || performancePartitionDir) : "",
      exchangeRates,
      packagingFeeRules,
      filters,
      scopes: scopesWithShops,
      params: restrictCosts && hasPermission(auth, "performance_cost")
        ? { costKeys: supplementalProductCosts.map(costKey) } : {},
      limits: { products: 100, recentFacts: 50 },
    });
  } catch (error) {
    console.error("[performance] query worker failed", error);
    throw new Error("经营分析后台计算暂时不可用，请稍后重试。页面中的其他功能不受影响。");
  }
  const allowedCosts = new Set(queryResult.allowedCosts || []);
  const payload = queryResult.payload;
  const visibleShopKeys = queryResult.visibleShopKeys === null
    ? null
    : new Set(queryResult.visibleShopKeys || []);
  const visibleDirectoryShops = visibleShopKeys === null
    ? (materialization.shopDirectory.shops || [])
    : (materialization.shopDirectory.shops || [])
      .filter((shop) => visibleShopKeys.has(shop.key));
  // Global reconciliation includes all shops. Only project whole-shop rows
  // when there are no additional order-level restrictions.
  const globalReconciliation = materialization.transactionReconciliation;
  const orderRestricted = scopes.skus.length || scopes.countries.length || scopes.warehouseIds.length;
  const localShops = visibleShopKeys === null || orderRestricted ? [] :
    (globalReconciliation.shops || []).filter(row => visibleShopKeys.has(row.shopKey));
  const reconciliation = visibleShopKeys === null ? globalReconciliation : {
    shops: localShops,
    effectiveShopCount: localShops.filter(row => row.effective).length,
    eligibleShopCount: localShops.filter(row => row.activationEligible).length,
    blockers: ["当前账号按数据范围查看，不提供全局对账结果。"],
    revenueBasis: globalReconciliation.revenueBasis,
  };
  const scopedShopDirectory = {
    ...materialization.shopDirectory,
    shops: visibleDirectoryShops,
    projectGroups: [...new Set(visibleDirectoryShops.map((shop) => shop.projectGroup).filter(Boolean))].sort(),
    matchedShopCount: visibleDirectoryShops.filter((shop) => shop.miaoshouMatched).length,
    unmatchedShopCount: visibleDirectoryShops.filter((shop) => !shop.miaoshouMatched).length,
  };
  const metadata = performanceAnalyticsStore.getMetadata();
  const sourceResults = cachedOrdersSync.results || [];
  const incompleteWarehouses = sourceResults
    .filter((result) => result.orderApiReachedPageLimit || result.orderApiComplete === false || result.ok === false)
    .map((result) => ({
      warehouseId: result.warehouseId || "",
      message: result.message || "WMS order snapshot is incomplete",
      apiTotal: numberOrZero(result.orderApiTotal),
      readRows: numberOrZero(result.orderApiReadRows),
    }));
  return cachePerformanceAnalyticsResponse(cacheKey, projectPerformanceAnalyticsPayload({
    ...payload,
    syncedAt: cachedOrdersSync.syncedAt || "",
    dataVersion: materialization.dataVersion,
    targetDataVersion: materialization.targetDataVersion || materialization.dataVersion,
    materializedAt: materialization.materializedAt,
    materializationDurationMs: materialization.materializationDurationMs,
    materializationStale: Boolean(materialization.stale),
    materializationRefreshStartedAt: materialization.refreshStartedAt || "",
    queryDurationMs: Date.now() - queryStartedAt,
    workerQueryDurationMs: queryResult.workerQueryDurationMs,
    scannedFactCount: queryResult.scannedFactCount,
    sourceQuality: {
      status: sourceResults.length && !incompleteWarehouses.length ? "official" : "provisional",
      warehouseCount: sourceResults.length,
      completeWarehouseCount: Math.max(0, sourceResults.length - incompleteWarehouses.length),
      incompleteWarehouses,
    },
    supplementalProductCosts: restrictCosts
      ? supplementalProductCosts.filter(row => allowedCosts.has(costKey(row)))
      : supplementalProductCosts,
    transactionSource: {
      requested: materialization.transactionReconciliation.requestedSource,
      effective: materialization.transactionReconciliation.effectiveSource,
      activationEligible: materialization.transactionReconciliation.activationEligible,
      roles: {
        revenue: ["miaoshou", "mixed"].includes(materialization.transactionReconciliation.effectiveSource) ? materialization.transactionReconciliation.effectiveSource : "wms",
        refunds: "miaoshou",
        fulfillment: "wms",
        productCost: "product_catalog_country_direct_then_supplemental",
        packaging: "central_rules",
      },
      sync: visibleShopKeys === null ? materialization.transactionSync : {
        status: materialization.transactionSync?.status,
        lastSuccessAt: materialization.transactionSync?.lastSuccessAt,
        enabled: materialization.transactionSync?.enabled,
      },
      reconciliation,
    },
    shopDirectory: publicShopDirectory(scopedShopDirectory, auth),
    shopScope: {
      mode: shopScope.mode,
      teams: shopScope.teams,
      leaderGroups: shopScope.leaderGroups,
      ownedShopCount: shopScope.ownedShopCount,
      visibleShopCount: scopedShopDirectory.shops.length,
    },
    partitionStats: materialization.partitionStats || null,
    summaryStore: analyticsSummaryStore.status(),
    reconciliation: {
      sourceRowCount: (cachedOrdersSync.orders || []).length,
      factRowCount: numberOrZero(materialization.factCount) || numberOrZero(materialization.facts?.length),
      // 已切换到妙手的店铺会补入 WMS 中还没有的妙手订单，这部分不参与 WMS 行数核对。
      miaoshouOnlyFactCount: numberOrZero(materialization.transactionReconciliation?.addedMiaoshouFactCount),
      sourceSyncedAt: cachedOrdersSync.syncedAt || "",
      factSourceSyncedAt: materialization.sourceSyncedAt || metadata.sourceSyncedAt || "",
      rowCountMatched: (cachedOrdersSync.orders || []).length === (numberOrZero(materialization.factCount) || numberOrZero(materialization.facts?.length)) - numberOrZero(materialization.transactionReconciliation?.addedMiaoshouFactCount),
      syncedAtMatched: Boolean(cachedOrdersSync.syncedAt) && cachedOrdersSync.syncedAt === (materialization.sourceSyncedAt || metadata.sourceSyncedAt),
    },
  }, auth, exchangeRates));
}

function buildOrderAnalysisPayload(params = {}, auth = directAuth) {
  const today = dateKeyInTimezone(new Date(), performanceMiaoshouTimezone);
  const dateTo = String(params.dateTo || today).slice(0, 10);
  const dateFrom = String(params.dateFrom || addDateDays(dateTo, -89)).slice(0, 10);
  const country = String(params.country || "");
  const warehouseId = String(params.warehouseId || "");
  const platform = String(params.platform || "");
  const shopName = String(params.shopName || "");
  const projectGroup = String(params.projectGroup || "");
  const providerId = String(params.providerId || "");
  const keyword = String(params.keyword || "").trim().toLowerCase();
  const onlyRussia = params.onlyRussia !== false;
  const productLookup = buildOrderProductLookup();
  const user = auth?.user || directAuth.user;
  const scopes = normalizeDataScopes(user.dataScopes);
  const scopedOrders = (cachedOrdersSync.orders || []).filter((order) => {
    if (scopes.warehouseIds.length && !scopes.warehouseIds.includes(String(order.warehouseId || ""))) return false;
    return isWithinDataScope(order, scopes);
  });
  const shopDirectory = shopDirectoryForOrders(scopedOrders);
  const allOrders = scopedOrders.map((order) => ({
    ...order,
    date: orderDateKey(order),
    platform: String(order.platform || "").trim(),
    rawShopName: String(order.shopName || order.shopCode || "").trim(),
    projectGroup: String(order.projectGroup || "").trim() || inferOrderProjectGroup(order),
  })).map((order) => {
    const product = orderSkuLookupKeys(order.sku).map((key) => productLookup.get(key)).find(Boolean);
    return applyShopDirectoryProfile({
      ...order,
      productDisplayName: product?.name || order.productName || order.sku || "",
      imageUrl: product?.imageUrl || "",
    }, shopDirectory);
  });
  const selectableOrders = onlyRussia ? allOrders.filter((order) => order.providerId === "yunwms_ru" || order.country === "俄罗斯") : allOrders;
  const options = {
    countries: orderOptionRows(new Set(selectableOrders.map((order) => order.country))),
    warehouses: Array.from(new Map(selectableOrders.map((order) => [order.warehouseId, {
      warehouseId: order.warehouseId,
      warehouseName: order.warehouseName || order.warehouseId,
      country: order.country || "",
    }])).values()).sort((a, b) => a.warehouseName.localeCompare(b.warehouseName, "zh-CN")),
    platforms: orderOptionRows(new Set(selectableOrders.map((order) => order.platform || "未识别平台"))),
    shops: Array.from(new Map(selectableOrders.map((order) => [order.rawShopName || "未识别店铺", {
      value: order.rawShopName || "未识别店铺",
      label: order.shopName || order.rawShopName || "未识别店铺",
      alias: order.shopAlias || "",
      rawName: order.rawShopName || "",
    }])).values()).sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    projectGroups: orderOptionRows(new Set([...shopDirectory.projectGroups, ...selectableOrders.map((order) => order.projectGroup)])),
  };
  const filtered = selectableOrders.filter((order) => {
    const date = order.date;
    if (!date || date < dateFrom || date > dateTo) return false;
    if (country && order.country !== country) return false;
    if (warehouseId && order.warehouseId !== warehouseId) return false;
    if (platform && (order.platform || "未识别平台") !== platform) return false;
    if (shopName && (order.rawShopName || "未识别店铺") !== shopName) return false;
    if (projectGroup && order.projectGroup !== projectGroup) return false;
    if (providerId && order.providerId !== providerId) return false;
    if (keyword) {
      const haystack = [
        order.orderNo,
        order.externalOrderNo,
        order.sku,
        order.productName,
        order.productDisplayName,
        order.shopName,
        order.projectGroup,
        order.platform,
        order.warehouseName,
      ].join(" ").toLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    return true;
  });

  const orderIds = new Set(filtered.map(orderIdentity).filter(Boolean));
  const skuSet = new Set(filtered.map((order) => order.sku).filter(Boolean));
  const quantity = filtered.reduce((sum, order) => sum + numberOrZero(order.quantity), 0);
  const salesAmount = filtered.reduce((sum, order) => sum + numberOrZero(order.salesAmount), 0);
  const aggregate = (keyFn) => {
    const rows = new Map();
    for (const order of filtered) {
      const key = keyFn(order);
      const current = rows.get(key) || { key, orderIds: new Set(), orderLines: 0, quantity: 0, salesAmount: 0, skuSet: new Set() };
      current.orderIds.add(orderIdentity(order));
      current.orderLines += 1;
      current.quantity += numberOrZero(order.quantity);
      current.salesAmount += numberOrZero(order.salesAmount);
      if (order.sku) current.skuSet.add(order.sku);
      rows.set(key, current);
    }
    return Array.from(rows.values())
      .map((row) => ({
        key: row.key,
        orderCount: row.orderIds.size,
        orderLines: row.orderLines,
        quantity: row.quantity,
        salesAmount: row.salesAmount,
        skuCount: row.skuSet.size,
      }))
      .sort((a, b) => b.orderCount - a.orderCount || b.quantity - a.quantity);
  };
  const daily = aggregate((order) => order.date).sort((a, b) => a.key.localeCompare(b.key));
  const byShop = aggregate((order) => order.shopName || "未识别店铺");
  const byProjectGroup = aggregate((order) => order.projectGroup || "未识别项目组");
  const byPlatform = aggregate((order) => order.platform || "未识别平台");
  const byWarehouse = aggregate((order) => order.warehouseName || order.warehouseId || "未识别仓库");
  const byCountry = aggregate((order) => order.country || "未识别国家");
  const byProductMap = new Map();
  for (const order of filtered) {
    const key = order.sku || order.productDisplayName || order.productName || "未识别产品";
    const current = byProductMap.get(key) || {
      key,
      sku: order.sku || "",
      productName: order.productDisplayName || order.productName || order.sku || "未识别产品",
      imageUrl: order.imageUrl || "",
      orderIds: new Set(),
      orderLines: 0,
      quantity: 0,
      salesAmount: 0,
      shops: new Set(),
      platforms: new Set(),
    };
    current.orderIds.add(orderIdentity(order));
    current.orderLines += 1;
    current.quantity += numberOrZero(order.quantity);
    current.salesAmount += numberOrZero(order.salesAmount);
    if (order.shopName) current.shops.add(order.shopName);
    if (order.platform) current.platforms.add(order.platform);
    if (!current.imageUrl && order.imageUrl) current.imageUrl = order.imageUrl;
    byProductMap.set(key, current);
  }
  const byProduct = Array.from(byProductMap.values())
    .map((row) => ({
      key: row.key,
      sku: row.sku,
      productName: row.productName,
      imageUrl: row.imageUrl,
      orderCount: row.orderIds.size,
      orderLines: row.orderLines,
      quantity: row.quantity,
      salesAmount: row.salesAmount,
      shopCount: row.shops.size,
      platformCount: row.platforms.size,
    }))
    .sort((a, b) => b.quantity - a.quantity || b.orderCount - a.orderCount);
  const recentOrders = filtered
    .slice()
    .sort((a, b) => String(b.shippedAt || b.createdAt || "").localeCompare(String(a.shippedAt || a.createdAt || "")))
    .slice(0, 200)
    .map((order) => ({
      orderId: order.orderId || "",
      orderNo: order.orderNo || "",
      externalOrderNo: order.externalOrderNo || "",
      date: order.date,
      shippedAt: order.shippedAt || "",
      createdAt: order.createdAt || "",
      country: order.country || "",
      warehouseId: order.warehouseId || "",
      warehouseName: order.warehouseName || "",
      platform: order.platform || "未识别平台",
      shopName: order.shopName || "未识别店铺",
      rawShopName: order.rawShopName || "",
      shopAlias: order.shopAlias || "",
      projectGroup: order.projectGroup || "未识别项目组",
      sku: order.sku || "",
      productName: order.productName || "",
      productDisplayName: order.productDisplayName || order.productName || order.sku || "",
      imageUrl: order.imageUrl || "",
      quantity: numberOrZero(order.quantity),
      salesAmount: numberOrZero(order.salesAmount),
      currency: order.currency || "",
      status: order.status || "",
    }));
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    syncedAt: cachedOrdersSync.syncedAt || "",
    scope: onlyRussia ? "russia" : "all",
    filters: { dateFrom, dateTo, country, warehouseId, platform, shopName, projectGroup, providerId, keyword },
    counts: {
      orderCount: orderIds.size,
      orderLines: filtered.length,
      quantity,
      skuCount: skuSet.size,
      salesAmount,
      shopCount: new Set(filtered.map((order) => order.shopName).filter(Boolean)).size,
      projectGroupCount: new Set(filtered.map((order) => order.projectGroup).filter(Boolean)).size,
      platformCount: new Set(filtered.map((order) => order.platform).filter(Boolean)).size,
      unrecognizedShopRows: filtered.filter((order) => !order.shopName).length,
    },
    options,
    daily,
    byShop,
    byProduct,
    byProjectGroup,
    byPlatform,
    byWarehouse,
    byCountry,
    shopDirectory: publicShopDirectory(shopDirectory, auth),
    recentOrders,
  };
}

// Manual jobs retain only the actor ID and original scope, never a bearer token.
// Background scheduler calls have their own lifecycle and do not inherit a user.
function manualSyncGuard(auth, permission) {
  const actorId = auth.user.id;
  const startedAt = Date.now();
  const initialScopes = JSON.stringify(normalizeDataScopes(auth.user.dataScopes));
  const internal = actorId === "legacy-internal" && auth.role === "admin";
  let interrupted = false;
  return (connection) => {
    const current = internal ? auth : getAuthForUserId(actorId);
    const stored = internal ? null : cachedUsers.users.find((item) => item.id === actorId);
    if (interrupted || !current.user || !hasPermission(current, permission)
        || (stored && sessionRevoked(stored, { issuedAt: startedAt }))
        || initialScopes !== JSON.stringify(normalizeDataScopes(current.user.dataScopes))
        || (connection && (!warehouseConnections.includes(connection)
          || !visibleWarehouseConnections(current, [connection]).length))) {
      interrupted = true;
      throw Object.assign(new Error("同步权限、账号或仓库范围已变更，任务已停止。"), { code: "sync_access_changed", statusCode: 403 });
    }
  };
}

async function handleWarehouseSync(req, res) {
  const auth = getAuth(req);
  if (!hasPermission(auth, "inventory_sync_run")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行库存同步权限。" });
    return;
  }

  const { connections, scopes } = scopeMovementSources({ connections: warehouseConnections }, auth.user);
  const check = manualSyncGuard(auth, "inventory_sync_run");
  const partial = scopes.countries.length || scopes.warehouseIds.length || scopes.skus.length;
  if (partial && !connections.length) return denyWarehouseWrite(res);
  const { results, products, inventory } = await collectWarehouseInventorySync({
    connections,
    previousProducts: cachedWarehouseSync.products,
    previousInventory: cachedWarehouseSync.inventory,
    syncConnection: async (connection) => {
      check(connection);
      const result = await syncWarehouseSingleFlight(connection, "inventory", (target) => syncWarehouseConnection(target));
      check(connection);
      const connectionChanged = updateResolvedWarehouseId(connection, result);
      if (connectionChanged) saveWarehouseConnections();
      return result;
    },
  });

  try {
    check();
    for (const connection of connections) check(connection);
  } catch (error) {
    sendJson(res, 403, { ok: false, message: error.message });
    return;
  }
  if (partial) {
    const { cache, visibleResults } = mergeScopedInventorySync(cachedWarehouseSync, { results, products, inventory }, connections, scopes);
    cachedWarehouseSync = cache;
    saveWarehouseCache(cache);
    sendJson(res, 200, { ok: true, partial: true, syncedAt: new Date().toISOString(), results: visibleResults });
    return;
  }
  cachedWarehouseSync = {
    syncedAt: new Date().toISOString(),
    products,
    inventory,
    results,
  };
  saveWarehouseCache(cachedWarehouseSync);
  upsertMovementSnapshot(dateKeyInTimezone(new Date(), movementHistoryTimezone), "warehouse_sync", movementHistoryTimezone);
  queueHermesPatrol("manual-warehouse-inventory");
  sendJson(res, 200, { ok: true, ...cachedWarehouseSync, products: undefined, inventory: undefined });
}

async function refreshWarehouseInventoryForSnapshot(snapshotReason = "daily_eod", snapshotDate = "") {
  const { results, products, inventory } = await collectWarehouseInventorySync({
    connections: warehouseConnections,
    previousProducts: cachedWarehouseSync.products,
    previousInventory: cachedWarehouseSync.inventory,
    syncConnection: async (connection) => {
      const result = await syncWarehouseSingleFlight(connection, "inventory", (target) => syncWarehouseConnection(target));
      const connectionChanged = updateResolvedWarehouseId(connection, result);
      if (connectionChanged) saveWarehouseConnections();
      return result;
    },
  });

  cachedWarehouseSync = {
    syncedAt: new Date().toISOString(),
    products,
    inventory,
    results,
  };
  saveWarehouseCache(cachedWarehouseSync);
  return upsertInventorySnapshot(snapshotDate || dateKeyInTimezone(), snapshotReason);
}

function dateOnlyDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - Math.max(1, Number(days) || 90));
  return date.toISOString().slice(0, 10);
}

function addDateDays(dateText, days) {
  const date = new Date(`${dateText}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function compareDateText(left, right) {
  return String(left).localeCompare(String(right));
}

function orderSyncChunksFor(connection, days) {
  const end = new Date().toISOString().slice(0, 10);
  const start = dateOnlyDaysAgo(days);
  if (!["yunwms_ru", "sea_wms"].includes(connection.providerId)) {
    return [{ from: start, to: end, label: `${start} ~ ${end}` }];
  }
  const chunks = [];
  let cursor = start;
  while (compareDateText(cursor, end) <= 0) {
    const chunkEnd = addDateDays(cursor, orderSyncChunkDays - 1);
    const to = compareDateText(chunkEnd, end) > 0 ? end : chunkEnd;
    chunks.push({ from: cursor, to, label: `${cursor} ~ ${to}` });
    cursor = addDateDays(to, 1);
  }
  return chunks;
}

function latestOrderSyncJob() {
  return (cachedOrderSyncJobs.jobs || [])[0] || null;
}

function findOrderSyncJob(jobId) {
  return (cachedOrderSyncJobs.jobs || []).find((job) => job.id === jobId) || null;
}

function publicOrderSyncJob(job) {
  if (!job) return null;
  return {
    ...job,
    progressPercent: job.totalChunks ? Math.round((Number(job.completedChunks || 0) / Number(job.totalChunks || 1)) * 100) : 0,
  };
}

function orderSyncJobWarehouseDigest(job, warehouseId) {
  if (!job || !warehouseId) return null;
  const chunks = (job.chunks || []).filter((chunk) => chunk.warehouseId === warehouseId);
  const result = (job.results || []).find((item) => item.warehouseId === warehouseId);
  const included = (job.warehouseIds || []).includes(warehouseId) || chunks.length || result;
  if (!included) return null;
  const failedChunks = chunks.filter((chunk) => chunk.status === "failed");
  const completedChunks = chunks.filter((chunk) => ["completed", "failed"].includes(chunk.status));
  const running = ["queued", "running"].includes(job.status) && (job.warehouseIds || []).includes(warehouseId);
  const current = running && job.currentWarehouseId === warehouseId;
  const lastChunk = [...chunks].reverse().find((chunk) => chunk.message) || chunks[chunks.length - 1];
  return {
    jobId: job.id,
    status: job.status,
    days: result?.windowDays ?? job.days,
    running: Boolean(running),
    current: Boolean(current),
    currentChunkLabel: current ? job.currentChunkLabel || "" : "",
    totalChunks: chunks.length,
    completedChunks: completedChunks.length || (result ? 1 : 0),
    failedChunks: failedChunks.length || numberOrZero(result?.failedChunks),
    orderCount: numberOrZero(result?.orderCount) || chunks.reduce((sum, chunk) => sum + numberOrZero(chunk.orderCount), 0),
    createdAt: job.createdAt || "",
    startedAt: job.startedAt || "",
    completedAt: result?.completedAt || job.completedAt || "",
    lastMessage: result?.message || lastChunk?.message || job.message || "",
    failedChunkSamples: failedChunks.slice(0, 3).map((chunk) => ({
      from: chunk.from,
      to: chunk.to,
      message: chunk.message || "同步分片失败",
    })),
  };
}

function selectedOrderSyncWarehouses(warehouseIds = [], { includeAllWhenEmpty = true } = {}) {
  const ids = new Set((Array.isArray(warehouseIds) ? warehouseIds : []).map((id) => String(id || "").trim()).filter(Boolean));
  const selected = ids.size
    ? warehouseConnections.filter((connection) => ids.has(connection.id))
    : (includeAllWhenEmpty ? warehouseConnections : []);
  return selected.filter(w=>w.status!=="已停用" && !excludedWarehouses.has(w.id));
}

function unknownOrderSyncWarehouseIds(warehouseIds = []) {
  const ids = (Array.isArray(warehouseIds) ? warehouseIds : []).map((id) => String(id || "").trim()).filter(Boolean);
  if (!ids.length) return [];
  const known = new Set(warehouseConnections.map((connection) => connection.id));
  return ids.filter((id) => !known.has(id));
}

// Pin the per-warehouse plan across queueing and midnight without exposing
// another warehouse's windows in the public job payload.
const scheduledOrderPlans = new WeakMap();

function createOrderSyncJob({ days = 90, warehouseIds = [], incremental = false, reason = "manual" } = {}) {
  const normalizedDays = Math.max(1, Math.min(180, Number(days) || 90));
  const selected = selectedOrderSyncWarehouses(warehouseIds);
  if (!selected.length) {
    throw new Error("没有匹配到可同步的仓库。");
  }
  const createdAt = new Date().toISOString();
  const plans = new Map();
  let totalChunks = 0;
  for (const connection of selected) {
    const previous = cachedOrdersSync.results?.find(row => row.warehouseId === connection.id);
    const plan = planRussianOrders(connection, { createdAt, reason, incremental }, previous?.orderReview);
    if (plan) plans.set(connection.id, plan);
    totalChunks += (plan?.chunks || orderSyncChunksFor(connection, normalizedDays)).length;
  }
  const job = {
    id: `order-sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    status: "queued",
    days: normalizedDays,
    incremental: Boolean(incremental),
    reason: String(reason || "manual"),
    warehouseIds: selected.map((connection) => connection.id),
    chunkDays: orderSyncChunkDays,
    createdAt,
    startedAt: "",
    completedAt: "",
    currentWarehouseId: "",
    currentWarehouseName: "",
    currentChunkLabel: "",
    totalChunks,
    completedChunks: 0,
    totalOrders: 0,
    failedChunks: 0,
    results: [],
    chunks: [],
    message: "Queued",
  };
  scheduledOrderPlans.set(job, plans);
  cachedOrderSyncJobs.jobs = [job, ...(cachedOrderSyncJobs.jobs || [])].slice(0, 20);
  saveOrderSyncJobsCache();
  return job;
}

function upsertOrderSyncChunk(job, chunk) {
  const index = (job.chunks || []).findIndex((item) => (
    item.warehouseId === chunk.warehouseId &&
    item.from === chunk.from &&
    item.to === chunk.to
  ));
  if (index >= 0) {
    job.chunks[index] = { ...job.chunks[index], ...chunk };
  } else {
    job.chunks = [...(job.chunks || []), chunk];
  }
}

function dedupeOrders(orders) {
  const seen = new Set();
  const deduped = [];
  for (const order of orders || []) {
    const key = [
      order.providerId || order.rawProvider,
      order.warehouseId,
      order.orderId || order.orderNo,
      order.lineId || order.goodsSkuId || `${order.sku}|${order.shippedAt || order.createdAt}|${order.quantity}`,
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(order);
  }
  return deduped;
}

function orderSyncMetaFromResult(result = {}) {
  const orderApiTotal = numberOrZero(result.orderApiTotal);
  const orderApiReadRows = numberOrZero(result.orderApiReadRows);
  const orderApiReachedPageLimit = Boolean(result.orderApiReachedPageLimit);
  return {
    orderApiTotal,
    orderApiReadRows,
    orderApiReadSkuRows: numberOrZero(result.orderApiReadSkuRows),
    orderApiPagesRead: numberOrZero(result.orderApiPagesRead),
    orderApiPageLimit: numberOrZero(result.orderApiPageLimit),
    orderApiReachedPageLimit,
    orderApiComplete: typeof result.orderApiComplete === "boolean"
      ? result.orderApiComplete
      : Boolean(result.ok) && !orderApiReachedPageLimit && (orderApiTotal <= 0 || orderApiReadRows >= orderApiTotal),
  };
}

async function syncCompleteOrderRange(connection, from, to, check) {
  const runRange = (rangeFrom, rangeTo) => syncWarehouseSingleFlight(
    connection,
    `orders:${rangeFrom}:${rangeTo}`,
    (target) => syncWarehouseOrdersRange(target, rangeFrom, rangeTo),
  );
  const initial = await runRange(from, to);
  const initialMeta = orderSyncMetaFromResult(initial);
  if (initialMeta.orderApiComplete || connection.providerId !== "sea_wms" || from >= to) return initial;

  // A broad SEA range can hit the provider's cursor/page ceiling. Retry as
  // single-day partitions and only expose the combined result when every day is
  // complete. This prevents operators from having to tune page limits manually.
  const dailyResults = [];
  for (let cursor = from; cursor <= to; cursor = addDateDays(cursor, 1)) {
    check(connection);
    dailyResults.push(await runRange(cursor, cursor));
  }
  const dailyMeta = dailyResults.map(orderSyncMetaFromResult);
  const complete = dailyResults.every((result, index) => Boolean(result.ok) && !result.skipped && dailyMeta[index].orderApiComplete);
  return {
    ...initial,
    ok: complete,
    skipped: dailyResults.some((result) => result.skipped),
    message: complete
      ? `Broad range reached the WMS page limit and was recovered with ${dailyResults.length} complete daily partitions.`
      : "WMS range remained incomplete after automatic daily partition retries.",
    resolvedWarehouseId: dailyResults.find((result) => result.resolvedWarehouseId)?.resolvedWarehouseId || initial.resolvedWarehouseId,
    orderApiTotal: dailyMeta.reduce((sum, meta) => sum + meta.orderApiTotal, 0),
    orderApiReadRows: dailyMeta.reduce((sum, meta) => sum + meta.orderApiReadRows, 0),
    orderApiReadSkuRows: dailyMeta.reduce((sum, meta) => sum + meta.orderApiReadSkuRows, 0),
    orderApiPagesRead: dailyMeta.reduce((sum, meta) => sum + meta.orderApiPagesRead, 0),
    orderApiPageLimit: Math.max(0, ...dailyMeta.map((meta) => meta.orderApiPageLimit)),
    orderApiReachedPageLimit: dailyMeta.some((meta) => meta.orderApiReachedPageLimit),
    orderApiComplete: complete,
    orders: complete ? dailyResults.flatMap((result) => result.orders || []) : [],
  };
}

function mergeWarehouseOrderCache(connection, result, days, replaceOrders = true, mergeWindow = null, persist = true, coverageWindow = null, plan = null) {
  const warehouseId = result.warehouseId || connection.id;
  const orderMeta = orderSyncMetaFromResult(result);
  const previousResult = (cachedOrdersSync.results || []).find((item) => item.warehouseId === warehouseId || item.warehouseId === connection.id);
  const warehouseIds = [warehouseId, connection.id, result.resolvedWarehouseId].filter(Boolean);
  const cachedWarehouseOrders = (cachedOrdersSync.orders || []).filter((item) => warehouseIds.includes(item.warehouseId));
  const snapshot = selectWarehouseOrderSnapshot({
    result,
    cachedWarehouseOrders,
    publishable: Boolean(replaceOrders),
    mergeWindow: replaceOrders ? mergeWindow : null,
    // SEA selects by last modification time, so an incremental result cannot replace
    // all of the known shipments in the same shipped-date window.
    additive: Boolean(mergeWindow) && connection.providerId === "sea_wms",
  });
  const completedAt = new Date().toISOString();
  const nextResults = (cachedOrdersSync.results || []).filter((item) => item.warehouseId !== warehouseId && item.warehouseId !== connection.id);
  nextResults.push({
    warehouseId,
    ok: Boolean(result.ok),
    skipped: Boolean(result.skipped),
    message: result.message || "",
    orderCount: snapshot.orderCount,
    liveOrderCount: snapshot.liveOrderCount,
    published: snapshot.published,
    usingPreviousSuccessfulData: snapshot.usingPreviousSuccessfulData,
    hasCredentials: hasWarehouseCredentials(connection),
    backgroundRunning: false,
    backgroundCompletedAt: completedAt,
    lastSuccessfulAt: snapshot.published
      ? completedAt
      : previousResult?.lastSuccessfulAt || previousResult?.backgroundCompletedAt || cachedOrdersSync.syncedAt || "",
    orderReview: reviewProgress(previousResult?.orderReview, plan, snapshot.published),
    reportCoverageDisputes: previousResult?.reportCoverageDisputes,
    coverageWindows: snapshot.published && coverageWindow
      ? mergeMonthlyCoverage(mergeWindow ? monthlyShipmentWindows(warehouseId) : [], coverageWindow)
      : monthlyShipmentWindows(warehouseId),
    ...orderMeta,
  });

  cachedOrdersSync = {
    ...cachedOrdersSync,
    syncedAt: snapshot.published ? completedAt : cachedOrdersSync.syncedAt,
    days: mergeWindow ? Math.max(numberOrZero(cachedOrdersSync.days), numberOrZero(days)) : days,
    orders: replaceWarehouseOrderRows(cachedOrdersSync.orders || [], warehouseIds, snapshot.orders),
    results: nextResults,
  };
  if (persist) saveOrderCache(cachedOrdersSync);
  return snapshot;
}

async function buildOrderAnalysisResponse(params = {}, auth = directAuth) {
  const range = performanceDateRange(params);
  const filters = {
    ...range,
    country: String(params.country || ""),
    warehouseId: String(params.warehouseId || ""),
    platform: String(params.platform || ""),
    shopName: String(params.shopName || ""),
    projectGroup: String(params.projectGroup || ""),
    providerId: String(params.providerId || ""),
    keyword: String(params.keyword || ""),
  };
  const scope = ["russia", "shenniu", "all"].includes(params.scope) ? params.scope : params.onlyRussia === false ? "all" : "russia";
  const onlyRussia = scope === "russia";
  const user = auth?.user || directAuth.user;
  const accessUser = publicAccessUser(user);
  const scopes = normalizeDataScopes(accessUser.dataScopes);
  const exchangeRates = performanceAnalyticsStore.listExchangeRates();
  const settings = performanceAnalyticsStore.getPerformanceSettings();
  const packagingFeeRules = normalizePackagingFeeRules(settings.packagingFeeRules);
  const miaoshouShopState = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 });
  const materialization = await performanceMaterialization(exchangeRates, packagingFeeRules, miaoshouShopState, settings);
  const canManageAll = hasPermission(auth, "performance_manage");
  const shopScope = resolveAccountShopScope({ user, directory: materialization.shopDirectory, canManageAll });
  const scopesWithShops = {
    ...scopes,
    shopScopeApplied: shopScope.visibleShopKeys !== null,
    shopKeys: shopScope.visibleShopKeys === null ? [] : [...shopScope.visibleShopKeys],
  };
  const cacheKey = JSON.stringify({
    dataVersion: materialization.dataVersion,
    targetDataVersion: materialization.targetDataVersion,
    stale: !!materialization.stale,
    syncedAt: cachedOrdersSync.syncedAt,
    jobUpdatedAt: cachedOrderSyncJobs.updatedAt,
    filters,
    onlyRussia,
    scope,
    role: accessUser.role || auth.role || "anonymous",
    actor: user.id,
    permissions: [...(accessUser.permissions || [])].sort(),
    scopes: scopesWithShops,
  });
  const cached = cachedOrderAnalysisResponse(cacheKey);
  if (cached) return cached;
  let queryResult;
  try {
    queryResult = await performanceAnalyticsQueryService.query({
      queryType: "order-analysis",
      dataVersion: materialization.dataVersion,
      materializedFacts: Array.isArray(materialization.facts) ? materialization.facts : undefined,
      cachePath: Array.isArray(materialization.facts) ? "" : performanceMaterializationCachePath,
      partitionDir: !Array.isArray(materialization.facts) && materialization.partitioned ? (materialization.partitionDir || performancePartitionDir) : "",
      exchangeRates,
      packagingFeeRules,
      filters,
      scopes: scopesWithShops,
      onlyRussia,
      scope,
      limits: { recentOrders: 200 },
    });
  } catch (error) {
    console.error("[order-analysis] query worker failed", error);
    throw new Error("订单分析后台计算暂时不可用，请稍后重试。页面中的其他功能不受影响。");
  }
  const visibleShopKeys = queryResult.visibleShopKeys === null
    ? null
    : new Set(queryResult.visibleShopKeys || []);
  const directoryShops = visibleShopKeys === null
    ? (materialization.shopDirectory.shops || [])
    : (materialization.shopDirectory.shops || []).filter((shop) => visibleShopKeys.has(shop.key));
  const directory = {
    ...materialization.shopDirectory,
    shops: directoryShops,
    projectGroups: [...new Set(directoryShops.map((shop) => shop.projectGroup).filter(Boolean))].sort(),
    matchedShopCount: directoryShops.filter((shop) => shop.miaoshouMatched).length,
    unmatchedShopCount: directoryShops.filter((shop) => !shop.miaoshouMatched).length,
  };
  const projectGroups = orderOptionRows(new Set([
    ...(directory.projectGroups || []),
    ...(queryResult.payload?.options?.projectGroups || []).map((option) => option.value),
  ]));
  const seaThreeWarehouseIds = scope === "shenniu" ? selectSeaThreeWarehouseIds(warehouseConnections) : new Set();
  const relevantConnections = scopeMovementSources({connections: warehouseConnections}, user).connections.filter((connection) => {
    if (scope === "russia") return connection.providerId === "yunwms_ru";
    if (scope === "shenniu") return seaThreeWarehouseIds.has(connection.id);
    return true;
  }).filter((connection) => {
    if (filters.country && connection.country !== filters.country) return false;
    if (filters.warehouseId && connection.id !== filters.warehouseId) return false;
    return true;
  });
  const relevantIds = new Set(relevantConnections.map((connection) => connection.id));
  const latestJob = latestOrderSyncJob();
  const jobRunning = Boolean(latestJob
    && ["queued", "running"].includes(latestJob.status)
    && (latestJob.warehouseIds || []).some((warehouseId) => relevantIds.has(warehouseId)));
  const relevantResults = (cachedOrdersSync.results || []).filter((result) => relevantIds.has(result.warehouseId));
  const analysisWindowDays = Math.max(1, Math.round(
    (Date.parse(`${range.dateTo}T00:00:00Z`) - Date.parse(`${range.dateFrom}T00:00:00Z`)) / 86400000,
  ) + 1);
  const analyzedOrdersByWarehouse = new Map(
    (queryResult.payload?.byWarehouse || []).map((item) => [item.key, numberOrZero(item.orderCount)]),
  );
  const incompleteWarehouses = relevantConnections.filter((connection) => {
    const result = relevantResults.find((item) => item.warehouseId === connection.id);
    return !result
      || result.backgroundRunning
      || !result.ok
      || result.orderApiReachedPageLimit
      || (analysisWindowDays >= 30 && numberOrZero(analyzedOrdersByWarehouse.get(connection.name)) <= 0)
      || (numberOrZero(result.orderApiTotal) > 0
        && numberOrZero(result.orderApiReadRows || result.orderApiReadSkuRows) < numberOrZero(result.orderApiTotal));
  });
  const warehouseOptions = [...new Map([
    ...((queryResult.payload?.options?.warehouses || []).map((item) => [item.warehouseId, item])),
    ...relevantConnections.map((connection) => [connection.id, {
      warehouseId: connection.id,
      warehouseName: connection.name,
      country: connection.country,
    }]),
  ]).values()].sort((left, right) => left.warehouseName.localeCompare(right.warehouseName, "zh-CN"));
  const byWarehouse = [...(queryResult.payload?.byWarehouse || [])];
  for (const connection of relevantConnections) {
    if (byWarehouse.some((item) => item.key === connection.name)) continue;
    byWarehouse.push({
      key: connection.name,
      warehouseId: connection.id,
      orderCount: 0,
      orderLines: 0,
      quantity: 0,
      salesAmount: 0,
      skuCount: 0,
    });
  }
  return cacheOrderAnalysisResponse(cacheKey, {
    ...queryResult.payload,
    byWarehouse,
    options: {
      ...(queryResult.payload?.options || {}),
      warehouses: warehouseOptions,
      projectGroups,
    },
    syncedAt: cachedOrdersSync.syncedAt || "",
    dataVersion: materialization.dataVersion,
    materializationStale: Boolean(materialization.stale),
    workerQueryDurationMs: queryResult.workerQueryDurationMs,
    scannedFactCount: queryResult.scannedFactCount,
    syncState: {
      running: jobRunning,
      complete: !jobRunning && incompleteWarehouses.length === 0 && !materialization.stale,
      lastCompletedAt: cachedOrdersSync.syncedAt || "",
      incompleteWarehouses: incompleteWarehouses.map((connection) => {
        const result = relevantResults.find((item) => item.warehouseId === connection.id);
        return {
          warehouseId: connection.id,
          warehouseName: connection.name,
          reason: result
            && result.ok
            && analysisWindowDays >= 30
            && numberOrZero(analyzedOrdersByWarehouse.get(connection.name)) <= 0
            ? "zero_orders"
            : "incomplete_sync",
        };
      }),
    },
    shopDirectory: publicShopDirectory(directory, auth),
  });
}

let activeOrderSyncJobPromise = null;

function recoverOrphanedOrderSyncJobs(message) {
  if (activeOrderSyncJobPromise) return { recoveredCount: 0, recoveredJobIds: [] };
  const recovery = recoverInterruptedOrderSyncJobs(cachedOrderSyncJobs, { message });
  if (recovery.recoveredCount) {
    saveOrderSyncJobsCache();
    console.warn(`[orders-sync-job] recovered ${recovery.recoveredCount} interrupted job(s): ${recovery.recoveredJobIds.join(", ")}`);
  }
  return recovery;
}

function startOrderSyncJob(job, check) {
  if (activeOrderSyncJobPromise) return;
  activeOrderSyncJobPromise = runOrderSyncJob(job.id, check)
    .catch((error) => {
      const runningJob = findOrderSyncJob(job.id);
      if (runningJob) {
        if (error.code === "sync_access_changed") {
          if (runningJob.results.length) {
            saveOrderCache(cachedOrdersSync);
            clearPerformanceAnalyticsResponseCache();
          }
          runningJob.currentWarehouseId = "";
          runningJob.currentWarehouseName = "";
          runningJob.currentChunkLabel = "";
          for (const chunk of runningJob.chunks.filter((row) => row.status === "running")) {
            chunk.status = "failed";
            chunk.message = error.message;
            chunk.completedAt = new Date().toISOString();
            runningJob.completedChunks++;
            runningJob.failedChunks++;
          }
        }
        runningJob.status = "failed";
        runningJob.completedAt = new Date().toISOString();
        runningJob.message = error.message || "Order sync job failed";
        saveOrderSyncJobsCache();
      }
      console.error("[orders-sync-job] failed", error);
    })
    .finally(() => {
      activeOrderSyncJobPromise = null;
    });
}

async function runOrderSyncJob(jobId, check) {
  const job = findOrderSyncJob(jobId);
  if (!job) return;
  check();
  job.status = "running";
  job.startedAt = job.startedAt || new Date().toISOString();
  job.message = "Running";
  saveOrderSyncJobsCache();

  const selected = selectedOrderSyncWarehouses(job.warehouseIds, { includeAllWhenEmpty: false });
  if (!selected.length) {
    job.status = "failed";
    job.completedAt = new Date().toISOString();
    job.message = "Order sync job has no target warehouses";
    saveOrderSyncJobsCache();
    return;
  }
  let hadFailure = false;

  for (const connection of selected) {
    const plan = scheduledOrderPlans.get(job)?.get(connection.id);
    const chunks = plan?.chunks || orderSyncChunksFor(connection, job.days);
    const warehouseOrders = [];
    let warehouseFailedChunks = 0;
    let warehouseSkipped = false;
    let warehouseMessage = "";
    let resolvedWarehouseId = "";
    const warehouseOrderMeta = {
      orderApiTotal: 0,
      orderApiReadRows: 0,
      orderApiReadSkuRows: 0,
      orderApiPagesRead: 0,
      orderApiPageLimit: 0,
      orderApiReachedPageLimit: false,
      orderApiComplete: true,
    };

    for (const chunk of chunks) {
      job.currentWarehouseId = connection.id;
      job.currentWarehouseName = connection.name;
      job.currentChunkLabel = chunk.label;
      upsertOrderSyncChunk(job, {
        warehouseId: connection.id,
        warehouseName: connection.name,
        from: chunk.from,
        to: chunk.to,
        status: "running",
        orderCount: 0,
        message: "",
        startedAt: new Date().toISOString(),
      });
      saveOrderSyncJobsCache();

      try {
        const result = await withTransientRetry(
          () => {
            check(connection);
            return syncCompleteOrderRange(connection, chunk.from, chunk.to, check);
          },
          { attempts: 3, delayMs: 1500, shouldRetry: plan ? retryRussianOrderRead : undefined },
        );
        check(connection);
        const chunkOrders = result.orders || [];
        warehouseSkipped = warehouseSkipped || Boolean(result.skipped);
        warehouseMessage = result.message || warehouseMessage;
        resolvedWarehouseId = result.resolvedWarehouseId || resolvedWarehouseId;
        const chunkMeta = orderSyncMetaFromResult(result);
        warehouseOrderMeta.orderApiTotal += chunkMeta.orderApiTotal;
        warehouseOrderMeta.orderApiReadRows += chunkMeta.orderApiReadRows;
        warehouseOrderMeta.orderApiReadSkuRows += chunkMeta.orderApiReadSkuRows;
        warehouseOrderMeta.orderApiPagesRead += chunkMeta.orderApiPagesRead;
        warehouseOrderMeta.orderApiPageLimit = Math.max(warehouseOrderMeta.orderApiPageLimit, chunkMeta.orderApiPageLimit);
        warehouseOrderMeta.orderApiReachedPageLimit = warehouseOrderMeta.orderApiReachedPageLimit || chunkMeta.orderApiReachedPageLimit;
        warehouseOrderMeta.orderApiComplete = warehouseOrderMeta.orderApiComplete && chunkMeta.orderApiComplete;
        const chunkAccepted = Boolean(result.ok) && !result.skipped && chunkMeta.orderApiComplete;
        if (chunkAccepted) {
          warehouseOrders.push(...chunkOrders);
          job.totalOrders += chunkOrders.length;
        }
        job.completedChunks += 1;
        upsertOrderSyncChunk(job, {
          warehouseId: connection.id,
          warehouseName: connection.name,
          from: chunk.from,
          to: chunk.to,
          status: result.skipped ? "skipped" : chunkAccepted ? "completed" : "failed",
          orderCount: chunkAccepted ? chunkOrders.length : 0,
          message: chunkAccepted
            ? (result.message || "")
            : `${result.message || "Order sync chunk failed"}; incomplete data was not published`,
          completedAt: new Date().toISOString(),
          ...chunkMeta,
        });
        if (!chunkAccepted && !result.skipped) {
          hadFailure = true;
          warehouseFailedChunks += 1;
          job.failedChunks += 1;
        }
        if (updateResolvedWarehouseId(connection, result)) saveWarehouseConnections();
      } catch (error) {
        if (error.code === "sync_access_changed") throw error;
        check(connection);
        hadFailure = true;
        warehouseFailedChunks += 1;
        job.failedChunks += 1;
        job.completedChunks += 1;
        warehouseMessage = error.message || "Order sync chunk failed";
        upsertOrderSyncChunk(job, {
          warehouseId: connection.id,
          warehouseName: connection.name,
          from: chunk.from,
          to: chunk.to,
          status: "failed",
          orderCount: 0,
          message: warehouseMessage,
          completedAt: new Date().toISOString(),
        });
      }
      saveOrderSyncJobsCache();
    }

    const dedupedOrders = dedupeOrders(warehouseOrders);
    const ok = warehouseFailedChunks === 0 && !warehouseSkipped && warehouseOrderMeta.orderApiComplete;
    if (!ok) hadFailure = true;
    const result = {
      warehouseId: connection.id,
      resolvedWarehouseId,
      ok,
      skipped: warehouseSkipped,
      message: ok
        ? (warehouseMessage || "Order sync completed")
        : `${warehouseFailedChunks} chunk(s) failed; using completed chunks and cached data where available`,
      ...warehouseOrderMeta,
      orders: dedupedOrders,
    };
    // Publish atomically per warehouse. A partial date range must never replace
    // the previous complete snapshot, even when some chunks succeeded.
    const replaceOrders = ok;
    const mergeWindow = job.incremental && chunks.length
      ? { dateFrom: chunks[0].from, dateTo: chunks[chunks.length - 1].to }
      : null;
    // A complete order snapshot is tens of megabytes. Persist once after all
    // warehouses finish instead of serializing the same snapshot per warehouse;
    // repeated full writes used to pause every HTTP endpoint for long periods.
    check(connection);
    const coverageWindow = chunks.length ? { from: chunks[0].from, to: chunks.at(-1).to } : null;
    const publishedSnapshot = mergeWarehouseOrderCache(connection, result, job.days, replaceOrders, mergeWindow, false, coverageWindow, plan);
    job.results = [
      ...(job.results || []).filter((item) => item.warehouseId !== connection.id && item.warehouseId !== result.warehouseId),
      {
        warehouseId: result.warehouseId || connection.id,
        warehouseName: connection.name,
        ok,
        skipped: warehouseSkipped,
        message: result.message,
        ...(plan ? { windowDays: chunks.length, reviewThrough: plan.reviewThrough } : {}),
        orderCount: publishedSnapshot.orderCount,
        fetchedOrderCount: dedupedOrders.length,
        published: replaceOrders,
        failedChunks: warehouseFailedChunks,
        completedAt: new Date().toISOString(),
        ...warehouseOrderMeta,
      },
    ];
    saveOrderSyncJobsCache();
  }

  await saveScheduledOrders(cachedOrdersSync);
  job.status = hadFailure ? "partial" : "completed";
  job.completedAt = new Date().toISOString();
  job.currentWarehouseId = "";
  job.currentWarehouseName = "";
  job.currentChunkLabel = "";
  job.message = hadFailure ? "Completed with partial failures" : "Completed";
  saveOrderSyncJobsCache();
  clearPerformanceAnalyticsResponseCache();
  try {
    await prepareScheduledMovement(false);
    upsertMovementSnapshot(dateKeyInTimezone(new Date(), movementHistoryTimezone), "order_sync_job", movementHistoryTimezone);
  } catch (error) {
    console.error("[movement-history] capture after order sync failed", error);
  }
  queueHermesPatrol(`order-sync:${job.reason || "manual"}`);
}

async function buildShopDailyOrdersResponse(params = {}, auth = directAuth) {
  const permissions = shopDailyPermissions(auth);
  const range = performanceDateRange(params);
  const prepared = await prepareDailyScope(auth);
  const { scopesWithShops, materialization, exchangeRates, packagingFeeRules } = prepared;
  let queryResult;
  try {
    queryResult = await performanceAnalyticsQueryService.query({
      dataVersion: materialization.dataVersion,
      materializedFacts: Array.isArray(materialization.facts) ? materialization.facts : undefined,
      cachePath: Array.isArray(materialization.facts) ? "" : performanceMaterializationCachePath,
      partitionDir: !Array.isArray(materialization.facts) && materialization.partitioned ? (materialization.partitionDir || performancePartitionDir) : "",
      exchangeRates,
      packagingFeeRules,
      filters: range,
      scopes: scopesWithShops,
      queryType: "shop-daily-orders",
      params: {
        aliases: shopeeBindings.aliases,
        shopKey: String(params.shopKey || ""),
        platform: String(params.platform || ""),
        search: String(params.search || "").slice(0, 120),
        page: Number(params.page) || 1,
        pageSize: Number(params.pageSize) || 50,
      },
    });
  } catch (error) {
    console.error("[shop-daily-orders] query worker failed", error);
    throw new Error("订单明细暂时不可用，请稍后重试。");
  }
  if (queryResult.dataVersion !== materialization.dataVersion) throw new Error("订单版本已更新，请刷新日报。");
  const payload = queryResult.payload || { total: 0, page: 1, pageSize: 50, pageCount: 1, totals: {}, orders: [] };
  const orders = (payload.orders || []).map((row) => {
    const next = { ...row, items: (row.items || []).map((item) => ({ ...item })) };
    if (!permissions.cost) {
      delete next.productCostCny;
      delete next.packagingFeeCny;
      for (const item of next.items) delete item.productCostCny;
    }
    return next;
  });
  const totals = { ...(payload.totals || {}) };
  if (!permissions.cost) {
    delete totals.productCostCny;
    delete totals.packagingFeeCny;
  }
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    dataVersion: materialization.dataVersion,
    materializationStale: Boolean(materialization.stale),
    scopeVersion: dailyScopeVersion(auth, permissions, prepared),
    permissions,
    filters: { ...range, shopKey: String(params.shopKey || ""), platform: String(params.platform || ""), search: String(params.search || "") },
    total: payload.total || 0,
    page: payload.page || 1,
    pageSize: payload.pageSize || 50,
    pageCount: payload.pageCount || 1,
    totals,
    orders,
  };
}

function warehouseTestMissingFields(connection) {
  const missing = [];
  const credentials = connection.credentials || {};
  if (!connection.baseUrl || /pending|待配置/i.test(String(connection.baseUrl))) missing.push("baseUrl");
  if (connection.providerId === "yunwms_ru") {
    if (!credentials.appKey && !credentials.clientId) missing.push("appKey");
    if (!credentials.token && !credentials.appSecret && !credentials.clientSecret) missing.push("appToken");
    if (!connection.warehouseCode && !connection.warehouseId) missing.push("warehouseCode");
  } else if (connection.providerId === "sea_wms") {
    if (!credentials.clientId && !credentials.appKey) missing.push("clientId/AppKey");
    if (!credentials.clientSecret && !credentials.appSecret) missing.push("clientSecret/AppSecret");
    if (!connection.warehouseCode && !connection.warehouseId) missing.push("warehouseCode/warehouseId");
  }
  return missing;
}

function classifyWarehouseTestError(error, stage) {
  const message = error.message || "Warehouse connection test failed";
  if (/token|key|secret|Signature|auth|credential|AppKey|appToken|鉴权|授权/i.test(message)) {
    return { stage: "auth", message, suggestions: ["检查 AppKey/AppToken 或 ClientSecret 是否复制完整。", "确认该账号有库存和订单接口权限。"] };
  }
  if (/warehouse|仓库|code|id/i.test(message)) {
    return { stage: "warehouse", message, suggestions: ["检查 warehouseCode 和 warehouseId 是否属于当前 baseUrl。", "俄罗斯 YunWMS 优先填仓库代码，SEA WMS 常需要 warehouseId。"] };
  }
  if (/timeout|超时|timed out/i.test(message)) {
    return { stage: `${stage}_timeout`, message, suggestions: ["接口能连通但响应较慢，建议使用后台订单同步。", "俄罗斯大仓可调小 ORDER_SYNC_CHUNK_DAYS。"] };
  }
  return { stage, message, suggestions: ["确认 baseUrl 是否能从服务器访问。", "如果是东南亚仓，请确认不同国家是否使用不同 baseUrl。"] };
}

async function testWarehouseConnectionPayload(payload) {
  const existing = payload.id ? warehouseConnections.find((connection) => connection.id === payload.id) : null;
  const connection = buildWarehouseConnection(payload, existing || null);
  const missing = warehouseTestMissingFields(connection);
  if (missing.length) {
    return {
      ok: false,
      stage: "validation",
      providerId: connection.providerId,
      message: `Missing required fields: ${missing.join(", ")}`,
      suggestions: ["按当前供应商示例补齐必填字段后再检测。"],
    };
  }

  const testTimeoutMs = Math.max(5000, Number(process.env.WAREHOUSE_TEST_TIMEOUT_MS || 20000));
  let inventoryResult;
  try {
    inventoryResult = await withTimeout(
      syncWarehouseSingleFlight(connection, "connection-test:inventory", (target) => syncWarehouseConnection(target)),
      testTimeoutMs,
      `${connection.name || connection.id} inventory test timeout`,
    );
  } catch (error) {
    return {
      ok: false,
      providerId: connection.providerId,
      resolvedWarehouseId: connection.resolvedWarehouseId || "",
      inventorySampleCount: 0,
      orderSampleCount: 0,
      ...classifyWarehouseTestError(error, "inventory"),
    };
  }

  let orderResult;
  try {
    orderResult = await withTimeout(
      syncWarehouseSingleFlight(connection, "connection-test:orders", (target) => syncWarehouseOrders(target, 1)),
      testTimeoutMs,
      `${connection.name || connection.id} order test timeout`,
    );
  } catch (error) {
    const classified = classifyWarehouseTestError(error, "orders");
    return {
      ok: false,
      providerId: connection.providerId,
      resolvedWarehouseId: inventoryResult.resolvedWarehouseId || connection.resolvedWarehouseId || "",
      inventorySampleCount: inventoryResult.inventory?.length || 0,
      orderSampleCount: 0,
      ...classified,
    };
  }

  return {
    ok: Boolean(inventoryResult.ok && orderResult.ok),
    stage: inventoryResult.ok && orderResult.ok ? "completed" : "orders",
    providerId: connection.providerId,
    resolvedWarehouseId: orderResult.resolvedWarehouseId || inventoryResult.resolvedWarehouseId || connection.resolvedWarehouseId || "",
    inventorySampleCount: inventoryResult.inventory?.length || 0,
    orderSampleCount: orderResult.orders?.length || 0,
    message: orderResult.message || inventoryResult.message || "Connection test completed",
    suggestions: inventoryResult.ok && orderResult.ok ? [] : ["接口有返回但未完全通过，请检查仓库编码和接口权限。"],
  };
}

async function handleWarehouseTest(req, res) {
  const auth = getAuth(req);
  if (!canManageModule(auth, "warehouses")) {
    sendJson(res, 401, { ok: false, message: "Testing warehouse connections requires admin login." });
    return;
  }
  const payload = await parseRequestBody(req);
  const existingIndex = payload.id ? warehouseConnections.findIndex((connection) => connection.id === payload.id) : -1;
  if (scopedRussianWarehouses) {
    const current = warehouseConnections[existingIndex];
    validateBusinessBinding(buildWarehouseConnection(payload,current),current);
  }
  const previous = warehouseConnections[existingIndex];
  if (!warehouseWriteAllowed(auth, previous, buildWarehouseConnection(payload, previous))) return denyWarehouseWrite(res);
  const wasDisabled = existingIndex >= 0 && normalizeWarehouseConnectionStatus(
    warehouseConnections[existingIndex].status,
    hasWarehouseCredentials(warehouseConnections[existingIndex]),
  ) === "已停用";
  if (existingIndex >= 0 && !wasDisabled) {
    warehouseConnections[existingIndex] = { ...warehouseConnections[existingIndex], status: "检测中" };
    saveWarehouseConnections();
  }
  const tested = warehouseConnections[existingIndex];
  const result = await testWarehouseConnectionPayload(payload);
  if (existingIndex >= 0 && warehouseConnections[existingIndex] === tested) {
    warehouseConnections[existingIndex] = {
      ...warehouseConnections[existingIndex],
      status: wasDisabled ? "已停用" : result.ok ? "已授权" : "异常",
      lastTestAt: new Date().toISOString(),
      lastTestStatus: result.ok ? "ok" : result.stage || "failed",
      lastTestMessage: result.message || "",
      resolvedWarehouseId: result.resolvedWarehouseId || warehouseConnections[existingIndex].resolvedWarehouseId || "",
    };
    saveWarehouseConnections();
  }
  sendJson(res, 200, {
    ...result,
    warehouses: visibleWarehouseConnections(auth).map(sanitizeWarehouse),
  });
}

async function handleOrderSync(req, res, withPayload = false) {
  if (withPayload && !hasPermission(getAuth(req), "order_sync_run")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行订单同步权限。" });
    return;
  }
  const payload = withPayload ? await parseRequestBody(req) : { days: new URL(req.url, "http://localhost").searchParams.get("days") };
  const auth = getAuth(req);
  if (!hasPermission(auth, "order_sync_run")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行订单同步权限。" });
    return;
  }
  const scoped = scopeMovementSources({ connections: warehouseConnections }, auth.user);
  const allowedWarehouseIds = new Set(scoped.connections.map((connection) => connection.id));
  const requestedWarehouseIds = Array.isArray(payload.warehouseIds) ? payload.warehouseIds.map((id) => String(id || "").trim()).filter(Boolean) : [];
  const forbiddenWarehouseIds = requestedWarehouseIds.filter((id) => !allowedWarehouseIds.has(id));
  if (forbiddenWarehouseIds.length) {
    sendJson(res, 403, { ok: false, message: `当前账号无权同步仓库：${forbiddenWarehouseIds.join(", ")}` });
    return;
  }
  const warehouseIds = requestedWarehouseIds.length ? requestedWarehouseIds : Array.from(allowedWarehouseIds);
  if (!warehouseIds.length) {
    sendJson(res, 403, { ok: false, message: "当前账号的数据范围内没有可同步仓库。" });
    return;
  }
  const unknownWarehouseIds = unknownOrderSyncWarehouseIds(warehouseIds);
  if (unknownWarehouseIds.length) {
    sendJson(res, 400, { ok: false, message: `未找到仓库：${unknownWarehouseIds.join(", ")}` });
    return;
  }
  recoverOrphanedOrderSyncJobs("上次订单同步已中断。");
  const running = latestOrderSyncJob();
  if (running && ["queued", "running"].includes(running.status)) {
    const visible = scopeOrderSyncJob(running, scoped);
    if (!visible || warehouseIds.some((id) => !visible.warehouseIds.includes(id))) {
      sendJson(res, 409, { ok: false, message: "已有其他同步任务，请稍后重试。" });
      return;
    }
    sendJson(res, 202, { ok: true, jobId: visible.id, job: publicOrderSyncJob(visible), reused: true });
    return;
  }
  const job = createOrderSyncJob({
    days: payload.days || 90,
    warehouseIds,
  });
  startOrderSyncJob(job, manualSyncGuard(auth, "order_sync_run"));
  const selectedNames = job.warehouseIds
    .map((id) => warehouseConnections.find((warehouse) => warehouse.id === id)?.name || id)
    .filter(Boolean);
  appendActionLog(auth, selectedNames.length === 1 ? "重同步单仓订单" : "重同步订单", "order_sync", selectedNames.length === 1 ? selectedNames[0] : "订单同步任务", {
    days: job.days,
    warehouseCount: selectedNames.length,
    warehouses: selectedNames,
  });
  sendJson(res, 202, { ok: true, jobId: job.id, job: publicOrderSyncJob(scopeOrderSyncJob(job, scoped)) });
}

async function refreshOrderCache(days = 90) {
  const normalizedDays = Math.max(1, Math.min(180, Number(days) || 90));
  const results = [];
  const orders = [];

  const syncResults = await Promise.all(warehouseConnections.map(async (connection) => {
    let result;
    const syncPromise = syncWarehouseSingleFlight(connection, `orders:${normalizedDays}`, (target) => syncWarehouseOrders(target, normalizedDays));
    try {
      result = await withTimeout(
        syncPromise,
        orderSyncTimeoutMs,
        `${connection.name || connection.id} 订单同步超过 ${Math.round(orderSyncTimeoutMs / 1000)} 秒，已转入后台继续同步。`,
      );
    } catch (error) {
      if (error.code === "SYNC_TIMEOUT") {
        syncPromise
          .then((lateResult) => mergeLateOrderSyncResult(connection, lateResult, normalizedDays))
          .catch((lateError) => console.error(`[orders-sync] background failed ${connection.name || connection.id}`, lateError));
      }
      result = {
        warehouseId: connection.id,
        ok: false,
        skipped: false,
        message: error.message || "订单同步失败",
        backgroundRunning: error.code === "SYNC_TIMEOUT",
        orders: [],
      };
    }
    return { connection, result };
  }));

  for (const { connection, result } of syncResults) {
    const orderMeta = orderSyncMetaFromResult(result);
    const warehouseId = result.warehouseId || connection.id;
    const warehouseIds = [warehouseId, connection.id, result.resolvedWarehouseId].filter(Boolean);
    const previousResult = (cachedOrdersSync.results || []).find((item) => item.warehouseId === warehouseId || item.warehouseId === connection.id);
    const cachedWarehouseOrders = (cachedOrdersSync.orders || []).filter((item) => warehouseIds.includes(item.warehouseId));
    const snapshot = selectWarehouseOrderSnapshot({
      result,
      cachedWarehouseOrders,
      publishable: Boolean(result.ok) && !result.skipped && !result.backgroundRunning && orderMeta.orderApiComplete,
    });
    const completedAt = new Date().toISOString();
    results.push({
      warehouseId,
      ok: result.ok,
      skipped: result.skipped,
      message: result.message || "",
      orderCount: snapshot.orderCount,
      liveOrderCount: snapshot.liveOrderCount,
      published: snapshot.published,
      usingPreviousSuccessfulData: snapshot.usingPreviousSuccessfulData,
      hasCredentials: hasWarehouseCredentials(connection),
      backgroundRunning: Boolean(result.backgroundRunning),
      backgroundCompletedAt: completedAt,
      orderReview: previousResult?.orderReview,
      reportCoverageDisputes: previousResult?.reportCoverageDisputes,
      lastSuccessfulAt: snapshot.published
        ? completedAt
        : previousResult?.lastSuccessfulAt || previousResult?.backgroundCompletedAt || cachedOrdersSync.syncedAt || "",
      ...orderMeta,
    });
    orders.push(...snapshot.orders);
    if (updateResolvedWarehouseId(connection, result)) saveWarehouseConnections();
  }

  cachedOrdersSync = {
    syncedAt: new Date().toISOString(),
    days: normalizedDays,
    orders,
    results,
  };
  saveOrderCache(cachedOrdersSync);
  return cachedOrdersSync;
}

function mergeLateOrderSyncResult(connection, result, days) {
  const warehouseId = result.warehouseId || connection.id;
  const orderMeta = orderSyncMetaFromResult(result);
  const warehouseIds = [warehouseId, connection.id, result.resolvedWarehouseId].filter(Boolean);
  const previousResult = (cachedOrdersSync.results || []).find((item) => item.warehouseId === warehouseId || item.warehouseId === connection.id);
  const cachedWarehouseOrders = (cachedOrdersSync.orders || []).filter((item) => warehouseIds.includes(item.warehouseId));
  const snapshot = selectWarehouseOrderSnapshot({
    result,
    cachedWarehouseOrders,
    publishable: Boolean(result.ok) && !result.skipped && orderMeta.orderApiComplete,
  });
  const completedAt = new Date().toISOString();
  const nextResults = (cachedOrdersSync.results || []).filter((item) => item.warehouseId !== warehouseId && item.warehouseId !== connection.id);
  nextResults.push({
    warehouseId,
    ok: result.ok,
    skipped: result.skipped,
    message: result.message || "后台同步完成。",
    orderReview: previousResult?.orderReview,
    reportCoverageDisputes: previousResult?.reportCoverageDisputes,
    orderCount: snapshot.orderCount,
    liveOrderCount: snapshot.liveOrderCount,
    published: snapshot.published,
    usingPreviousSuccessfulData: snapshot.usingPreviousSuccessfulData,
    hasCredentials: hasWarehouseCredentials(connection),
    backgroundRunning: false,
    backgroundCompletedAt: completedAt,
    lastSuccessfulAt: snapshot.published
      ? completedAt
      : previousResult?.lastSuccessfulAt || previousResult?.backgroundCompletedAt || cachedOrdersSync.syncedAt || "",
    ...orderMeta,
  });

  cachedOrdersSync = {
    ...cachedOrdersSync,
    syncedAt: snapshot.published ? completedAt : cachedOrdersSync.syncedAt,
    days,
    orders: replaceWarehouseOrderRows(cachedOrdersSync.orders || [], warehouseIds, snapshot.orders),
    results: nextResults,
  };
  saveOrderCache(cachedOrdersSync);
  if (updateResolvedWarehouseId(connection, result)) saveWarehouseConnections();
  console.log(`[orders-sync] background completed ${connection.name || connection.id}: ${snapshot.orderCount} visible orders${snapshot.usingPreviousSuccessfulData ? " (retained previous snapshot)" : ""}`);
}

const stockupWorkflowRefresh = createSingleFlight(() => jdy.run(["stockup-workflow"], async () => {
  const workflow = await loadStockupWorkflow();
  const readFailures = (workflow.warnings || []).filter((warning) => /读取失败/.test(String(warning)));
  if (readFailures.length) {
    stockupWorkflowRefreshError = `简道云暂时未能完成备货数据同步（${readFailures.length} 个数据表），系统将自动重试`;
    throw new Error(stockupWorkflowRefreshError);
  }
  await jdy.publish({"stockup-workflow":workflow});
  cachedStockupWorkflow = workflow;
  stockupWorkflowRefreshError = "";
  return cachedStockupWorkflow;
}));

function refreshStockupWorkflowCache() {
  return stockupWorkflowRefresh.run();
}

function currentStockupWorkflowPayload() {
  const safeWarnings = (cachedStockupWorkflow.warnings || []).filter((warning) => !/读取失败|fetch failed|ECONN|timeout|socket/i.test(String(warning)));
  return {
    ...workflowWithWmsState(cachedStockupWorkflow),
    warnings: stockupWorkflowRefreshError
      ? [...safeWarnings, `${stockupWorkflowRefreshError}；当前继续展示最近一次成功数据。`]
      : safeWarnings,
    cacheState: {
      cached: Boolean(cachedStockupWorkflow.syncedAt),
      refreshing: stockupWorkflowRefresh.active(),
      syncedAt: cachedStockupWorkflow.syncedAt || "",
    },
  };
}

function queueStockupWorkflowRefresh(reason = "mutation") {
  void syncScheduler.trigger("stockup-workflow")
    .catch((error) => console.error(`[stockup-workflow] ${reason} refresh could not be queued`, error));
}

async function handleStockupSync(req, res) {
  if (!hasPermission(getAuth(req), "stockup_recommendations_manage")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
    return;
  }

  const payload = await refreshWarehouseStockupCache();
  sendJson(res, 200, payload);
}

async function refreshWarehouseStockupCache() {
  const monthlyReceipts = [];
  const results = [];
  const orders = [];
  for (const connection of warehouseConnections) {
    let result;
    try {
      result = await syncWarehouseStockupOrders(connection);
      if (result.packingProgress?.length) {
        const warehouseIds = [connection.id, connection.warehouseId, connection.resolvedWarehouseId, result.resolvedWarehouseId].filter(Boolean).map(String);
        updatePackingWmsProgress(stockupCollaborationStore, warehouseIds, result.packingProgress);
      }
    } catch (error) {
      result = {
        warehouseId: connection.id,
        warehouseName: connection.name,
        providerId: connection.providerId,
        ok: false,
        skipped: false,
        message: error.message || "备货单明细同步失败",
        docUrl: "",
        orders: [],
      };
    }
    results.push({
      warehouseId: result.warehouseId || connection.id,
      warehouseName: result.warehouseName || connection.name,
      providerId: result.providerId || connection.providerId,
      ok: result.ok,
      skipped: result.skipped,
      message: result.message || "",
      docUrl: result.docUrl || "",
      orderCount: result.orders?.length || 0,
      monthlyReceiptsComplete: result.monthlyReceiptsComplete === true,
      hasCredentials: hasWarehouseCredentials(connection),
    });
    orders.push(...(result.orders || []));
    monthlyReceipts.push(...(result.monthlyReceipts || (cachedStockupSync.monthlyReceipts || []).filter((row) => row.warehouseId === connection.id)));
  }

  cachedStockupSync = {
    syncedAt: new Date().toISOString(),
    orders,
    results,
    monthlyReceipts,
  };
  saveStockupCache(cachedStockupSync);

  await prepareScheduledMovement(true);
  return buildCurrentStockupPayload({ notify: true, reason: "wms_sync" });
}

function buildCurrentStockupPayload({ notify = false, reason = "refresh" } = {}) {
  const cacheKey = `stockup:${derivedDataRevision}`;
  let payload = cachedDerivedResponse(cacheKey);
  if (!payload) {
    const movementPayload = movementResponsePayload(directAuth);
    payload = cacheDerivedResponse(cacheKey, applyStockupDecisions(buildStockupPayload(movementPayload, cachedStockupSync, cachedOutsourcingOrders, cachedProducts)));
  }
  if (notify) void notifyStockupRecommendation(payload, reason);
  return payload;
}

function stockupPayloadForView(payload, view = "full", { inboundLimit = 100 } = {}) {
  const normalizedView = String(view || "full").trim().toLowerCase();
  const normalizedInboundLimit = Math.max(1, Math.min(1000, Number(inboundLimit) || 100));
  const inboundTotal = (payload.inboundOrders || []).length;
  const inboundPagination = (returned) => ({
    inbound: {
      total: inboundTotal,
      returned,
      limit: normalizedInboundLimit,
      hasMore: returned < inboundTotal,
    },
  });
  const empty = {
    recommendations: [],
    abandonedRecommendations: [],
    plans: [],
    outsourcingQueue: [],
    domesticCustomizationQueue: [],
    inboundOrders: [],
    syncResults: [],
  };
  if (normalizedView === "dashboard") return { ...payload, ...empty, pagination: inboundPagination(0), view: normalizedView };
  if (normalizedView === "production") {
    return {
      ...payload,
      ...empty,
      outsourcingQueue: payload.outsourcingQueue || [],
      domesticCustomizationQueue: payload.domesticCustomizationQueue || [],
      pagination: inboundPagination(0),
      view: normalizedView,
    };
  }
  if (["stockup", "stockup-execution"].includes(normalizedView)) return { ...payload, ...empty, pagination: inboundPagination(0), view: normalizedView };
  if (normalizedView === "stockup-recommendations") {
    const inboundOrders = (payload.inboundOrders || []).slice(0, normalizedInboundLimit);
    return {
      ...payload,
      outsourcingQueue: [],
      domesticCustomizationQueue: [],
      inboundOrders,
      pagination: inboundPagination(inboundOrders.length),
      view: normalizedView,
    };
  }
  return { ...payload, view: "full" };
}

function updateStockupDecision(payload, status) {
  const item = payload?.recommendation || payload || {};
  const key = String(payload?.recommendationKey || stockupRecommendationKey(item)).trim();
  if (!key) throw new Error("缺少备货建议标识。");
  cachedStockupDecisions.decisions = cachedStockupDecisions.decisions || {};
  if (status !== "accepted" && stockupTransfers.has(key)) {
    throw Object.assign(new Error("该建议正在转入正式流程，请稍后再试。"), { statusCode: 409 });
  }
  if (status === "pending") {
    delete cachedStockupDecisions.decisions[key];
    saveStockupDecisionCache();
    return buildCurrentStockupPayload({ notify: false, reason: "decision_restore" });
  }
  const previous = cachedStockupDecisions.decisions[key] || {};
  cachedStockupDecisions.decisions[key] = {
    ...previous,
    status,
    recommendationKey: key,
    sku: String(item.sku || "").trim(),
    country: String(item.country || "").trim(),
    name: String(item.name || "").trim(),
    replenishQty: numberOrZero(item.replenishQty),
    netReplenishQty: numberOrZero(item.netReplenishQty),
    note: String(payload?.note || "").trim(),
    updatedAt: new Date().toISOString(),
  };
  saveStockupDecisionCache();
  return buildCurrentStockupPayload({ notify: false, reason: `decision_${status}` });
}

async function ensureRecommendationWorkflowDemand(payload = {}) {
  const item = payload.recommendation || payload || {};
  const recommendationKey = String(payload.recommendationKey || stockupRecommendationKey(item)).trim();
  if (!recommendationKey) throw new Error("缺少备货建议标识。");
  cachedStockupDecisions.decisions ||= {};
  const decision = cachedStockupDecisions.decisions[recommendationKey] || {};
  const workflow = await loadStockupWorkflow();
  const marker = `中台动销建议:${recommendationKey}`;
  const linkedDemand = workflow.demands.find((demand) => (
    (decision.workflowDemandRecordId && demand.id === decision.workflowDemandRecordId)
    || String(demand.reason || "").split("｜").some(part => part.trim() === marker)
  ));
  if (linkedDemand) {
    cachedStockupDecisions.decisions[recommendationKey] = {
      ...decision,
      workflowDemandRecordId: linkedDemand.id,
      workflowTransferredAt: decision.workflowTransferredAt || new Date().toISOString(),
    };
    saveStockupDecisionCache();
    return { demandRecordId: linkedDemand.id, created: false };
  }

  const sku = String(item.sku || item.countrySku || "").trim();
  const product = (workflow.productOptions || []).find((candidate) => (
    String(candidate.sku || "").trim().toLowerCase() === sku.toLowerCase()
  ));
  if (!product) throw new Error(`SKU ${sku || "未填写"} 尚未在产品库找到正式档案，请先核对产品库后重试。`);
  const requestedQty = Math.max(0, numberOrZero(item.netReplenishQty ?? item.replenishQty));
  const result = await createStockupDemand({
    productSourceType: "已有产品",
    productRecordId: product.id,
    sku: product.sku,
    productName: String(item.name || product.productName || product.sku).trim(),
    requestedQty,
    unit: String(item.unit || "件").trim(),
    project: "备货中心自动转入",
    platform: "中台动销建议",
    destinationCountry: String(item.country || "").trim(),
    destinationWarehouseName: "",
    stockupMethod: "外采成品",
    priority: item.daysCover != null && numberOrZero(item.daysCover) <= 7 ? "紧急" : "普通",
    expectedArrivalAt: "",
    demandSource: "中台动销建议",
    reason: `${marker}｜采纳后自动转入正式供应链路`,
  });
  cachedStockupDecisions.decisions[recommendationKey] = {
    ...decision,
    workflowDemandRecordId: result.demandRecordId,
    workflowTransferredAt: new Date().toISOString(),
  };
  saveStockupDecisionCache();
  return { demandRecordId: result.demandRecordId, created: true };
}

function createStockupPlan(payload = {}) {
  const item = payload.recommendation || payload || {};
  const recommendationKey = String(payload.recommendationKey || stockupRecommendationKey(item)).trim();
  if (!recommendationKey) throw new Error("缺少备货建议标识。");
  const now = new Date().toISOString();
  const existing = (cachedStockupPlans.plans || []).find((plan) => plan.recommendationKey === recommendationKey && !["arrived", "cancelled"].includes(plan.status));
  if (existing) throw new Error("该备货建议已有未完成计划。");
  const plan = {
    id: stockupPlanId(),
    recommendationKey,
    sku: String(item.sku || payload.sku || "").trim(),
    country: String(item.country || payload.country || "").trim(),
    name: String(item.name || payload.name || "").trim(),
    unit: String(item.unit || payload.unit || "").trim(),
    quantity: Math.max(0, numberOrZero(payload.quantity ?? item.netReplenishQty ?? item.replenishQty)),
    planType: payload.planType === "outsourcing" ? "outsourcing" : "purchase",
    owner: String(payload.owner || "").trim(),
    expectedArrivalAt: String(payload.expectedArrivalAt || "").trim(),
    status: "draft",
    note: String(payload.note || "").trim(),
    source: "stockup",
    createdAt: now,
    updatedAt: now,
  };
  if (!plan.sku || !plan.quantity) throw new Error("创建备货计划需要 SKU 和计划数量。");
  cachedStockupPlans = normalizeStockupPlans({
    updatedAt: now,
    plans: [plan, ...(cachedStockupPlans.plans || [])],
  });
  saveStockupPlanCache();
  return plan;
}

function updateStockupPlanStatus(planId, status) {
  const allowed = new Set(["draft", "ordered", "in_production", "arrived", "cancelled"]);
  const nextStatus = allowed.has(status) ? status : "";
  if (!nextStatus) throw new Error("计划状态不正确。");
  const plan = (cachedStockupPlans.plans || []).find((item) => item.id === planId);
  if (!plan) throw new Error("备货计划不存在。");
  plan.status = nextStatus;
  plan.updatedAt = new Date().toISOString();
  saveStockupPlanCache();
  return plan;
}

async function handleSync(req, res) {
  const auth = getAuth(req);
  if (!hasPermission(auth, "product_sync")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行产品同步权限。" });
    return;
  }

  await refreshProductCache();
  catalogPrivateHeaders(res);
  sendJson(res, 200, { ok: true, ...productResponsePayload(cachedProducts, auth, "detail") });
}

const productRefresh = createSingleFlight(() => jdy.run(["products"], async () => {
  const { baseRecords, catalogRecords, russiaSecondWarehouseCostRecords } = await fetchAllJdyProducts();
  const next = buildProductPayload(baseRecords, catalogRecords, "jiandaoyun", russiaSecondWarehouseCostRecords);
  await jdy.publish({products:next});
  cachedProducts = next;
  clearPerformanceAnalyticsResponseCache();
  invalidateDerivedResponses();
  return filterProductPayload(cachedProducts, directAuth);
}));
function refreshProductCache() { return productRefresh.run(); }

async function handleQualificationSync(req, res) {
  if (!hasPermission(getAuth(req), "qualification_sync")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行资质同步权限。" });
    return;
  }

  const result = await refreshQualificationCache();
  sendJson(res, 200, result);
}

const refreshOzonQualifications = createSingleFlight(() => jdy.run(["qualifications"], async () => {
  const next = buildQualificationPayload(await fetchAllJdyQualifications(), "jiandaoyun");
  await jdy.publish({"qualifications":next});
  cachedQualifications = next;
  return next;
}));
const refreshQualification = createSingleFlight(async () => {
  const next = await refreshOzonQualifications.run();
  void notifyQualificationExpiry(next,"qualification_sync");
  return next;
});
function refreshQualificationCache() { return refreshQualification.run(); }

async function handleAssetSync(req, res) {
  if (!hasPermission(getAuth(req), "asset_sync")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行素材同步权限。" });
    return;
  }

  const result = await refreshAssetCache();
  sendJson(res, 200, result);
}

const refreshAsset = createSingleFlight(() => jdy.run(["assets"], async () => {
  const next = buildAssetPayload(await fetchAllJdyAssets(), "jiandaoyun");
  await jdy.publish({"assets":next});
  cachedAssets = next;
  invalidateDerivedResponses();
  return next;
}));
function refreshAssetCache() { return refreshAsset.run(); }

async function handleWarehouseInfoSync(req, res) {
  if (!hasPermission(getAuth(req), "warehouse_info_sync")) {
    sendJson(res, 403, { ok: false, message: "当前账号没有执行仓库信息同步权限。" });
    return;
  }

  const result = await refreshWarehouseInfoCache();
  sendJson(res, 200, result);
}

const refreshWarehouseInfo = createSingleFlight(() => jdy.run(["warehouse-info"], async () => {
  const next = buildWarehouseInfoPayload(await fetchAllJdyWarehouseInfo(), "jiandaoyun");
  await jdy.publish({"warehouse-info":next});
  cachedWarehouseInfo = next;
  invalidateDerivedResponses();
  return next;
}));
function refreshWarehouseInfoCache() { return refreshWarehouseInfo.run(); }

async function performOutsourcingOrderRefresh() {
  const records = await fetchAllJdyOutsourcingOrders();
  const basePayload = buildOutsourcingOrderPayload(records, "jiandaoyun");
  const activeOrderNos = new Set(
    [...(basePayload.orders || []), ...(basePayload.domesticCustomizationOrders || [])]
      .filter((order) => order.isInProduction && order.orderNo)
      .map((order) => order.orderNo),
  );
  const orderNoField = JIANYUN_FORMS.outsourcingOrders.fields.orderNo;
  const activeRecords = records.filter((record) => {
    const field = record?.[orderNoField];
    const orderNo = String(field && typeof field === "object" && "value" in field ? field.value : field || "").trim();
    return activeOrderNos.has(orderNo);
  });
  const outsourcingFields = JIANYUN_FORMS.outsourcingOrders.fields;
  const outsourcingDetailFields = JIANYUN_FORMS.outsourcingOrders.detailFields;
  const supplierTextSamples = [...(basePayload.orders || []), ...(basePayload.domesticCustomizationOrders || [])]
    .flatMap((order) => [order.remark, order.progressSummary, order.deliveryStatus])
    .filter(Boolean);
  const supplierRedactionSources = activeRecords.flatMap((record) => {
    const detailsField = record?.[outsourcingFields.details];
    const detailsValue = detailsField && typeof detailsField === "object" && "value" in detailsField ? detailsField.value : detailsField;
    const details = Array.isArray(detailsValue) ? detailsValue : [];
    return [
      {
        id: record?.[outsourcingFields.factoryId]?.value ?? record?.[outsourcingFields.factoryId],
        name: record?.[outsourcingFields.factoryFullName]?.value ?? record?.[outsourcingFields.factoryFullName],
      },
      {
        id: record?.[outsourcingFields.factoryId]?.value ?? record?.[outsourcingFields.factoryId],
        name: record?.[outsourcingFields.supplier]?.value ?? record?.[outsourcingFields.supplier],
      },
      ...details.map((detail) => ({
        id: detail?.[outsourcingDetailFields.supplierId]?.value ?? detail?.[outsourcingDetailFields.supplierId],
        name: detail?.[outsourcingDetailFields.supplier]?.value ?? detail?.[outsourcingDetailFields.supplier],
      })),
    ];
  });
  let supplierRedactionEntries = buildSupplierRedactionEntries(supplierRedactionSources, supplierTextSamples);
  const { purchaseRecords, inboundRecords } = await fetchAllJdyProductionMaterials([...activeOrderNos]);
  const purchaseFields = JIANYUN_FORMS.purchaseOrders.fields;
  supplierRedactionEntries = buildSupplierRedactionEntries([
    ...supplierRedactionSources,
    ...purchaseRecords.map((record) => ({
      id: record?.[purchaseFields.supplierId]?.value ?? record?.[purchaseFields.supplierId],
      name: record?.[purchaseFields.supplier]?.value ?? record?.[purchaseFields.supplier],
    })),
  ], supplierTextSamples);
  const materials = buildProductionMaterialProgress(activeRecords, purchaseRecords, inboundRecords, "jiandaoyun");
  const safeBasePayload = redactOutsourcingSupplierMentions(basePayload, supplierRedactionEntries);
  const orders = attachProductionMaterialProgress(safeBasePayload, materials);
  await jdy.publish({"production-materials":materials, "outsourcing-orders":orders});
  cachedProductionMaterials = materials;
  cachedOutsourcingOrders = orders;
  invalidateDerivedResponses();
  return orders;
}

const outsourcingRefresh = createSingleFlight(async () => {
  outsourcingRefreshStartedAt = new Date().toISOString();
  outsourcingRefreshError = "";
  try {
    return await jdy.run(["outsourcing-orders","production-materials"], performOutsourcingOrderRefresh);
  } catch (error) {
    outsourcingRefreshError = error.message || "委外加工单同步失败";
    throw error;
  } finally {
    outsourcingRefreshStartedAt = "";
  }
});

function refreshOutsourcingOrderCache() {
  return outsourcingRefresh.run();
}

function currentOutsourcingCacheState(now = new Date()) {
  return {
    ...outsourcingCacheState(cachedOutsourcingOrders, {
      now,
      ttlMs: outsourcingCacheTtlMs,
      refreshing: outsourcingRefresh.active(),
      refreshStartedAt: outsourcingRefreshStartedAt,
    }),
    outsourcingRefreshError,
  };
}

async function handleQualificationFile(req, res, url) {
  const fileId = decodeURIComponent(url.pathname.replace("/api/qualifications/files/", ""));
  const template = process.env.JIANYUN_FILE_DOWNLOAD_TEMPLATE || "";
  if (!fileId) {
    sendJson(res, 400, { ok: false, message: "缺少资质附件文件 ID。" });
    return;
  }
  if (!template) {
    sendJson(res, 501, {
      ok: false,
      message: "当前系统附件只返回了文件 ID。请在 .env 配置文件下载地址模板后再直接下载，例如包含 {fileId} 的文件下载地址模板。",
    });
    return;
  }

  const apiKey = process.env.JIANYUN_API_KEY || "";
  const fileUrl = template.replace("{fileId}", encodeURIComponent(fileId));
  const response = await fetch(fileUrl, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
  });
  if (!response.ok) {
    sendJson(res, response.status, { ok: false, message: `资质附件下载失败：${response.status}` });
    return;
  }

  const fileName = url.searchParams.get("name") || `${fileId}`;
  const contentType = response.headers.get("content-type") || "application/octet-stream";
  const buffer = Buffer.from(await response.arrayBuffer());
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    "Access-Control-Allow-Origin": corsAllowedOrigin,
  });
  res.end(buffer);
}

async function runScheduledProductSync() {
  const result = await refreshProductCache();
  lastAutoSyncAt = new Date().toISOString();
  console.log(`[sync-scheduler] products refreshed at ${lastAutoSyncAt}`);
  return result;
}

async function prepareScheduledMovement(applyStockupExclusions) {
  const started = performance.now();
  for (let attempt=0; attempt<3; attempt++) {
    try {
      await movementResponsePayload(directAuth, { applyStockupExclusions, background:true });
      console.info("[movement-ready]", JSON.stringify({ at:new Date().toISOString(), applyStockupExclusions,
        elapsedMs:Math.round(performance.now()-started), attempts:attempt+1 }));
      return;
    } catch(e) {
      if (e.code!=="movement_superseded" || attempt===2) throw e;
    }
  }
}

async function runScheduledInventorySync() {
  const result = await refreshWarehouseInventoryForSnapshot("scheduled_inventory_sync");
  await prepareScheduledMovement(false);
  upsertMovementSnapshot(dateKeyInTimezone(new Date(), movementHistoryTimezone), "scheduled_inventory_sync", movementHistoryTimezone);
  console.log(`[sync-scheduler] warehouse inventory refreshed at ${new Date().toISOString()}`);
  return result;
}

async function runScheduledOrderSync() {
  recoverOrphanedOrderSyncJobs("检测到没有实际运行进程的历史同步任务，已结束旧任务并自动重新同步。");
  const runningJob = latestOrderSyncJob();
  if (activeOrderSyncJobPromise || (runningJob && ["queued", "running"].includes(runningJob.status))) {
    return { skipped: true, message: "Order sync job is already running" };
  }
  const job = createOrderSyncJob({
    days: warehouseOrderIncrementalDays,
    incremental: true,
    reason: "scheduled_incremental",
  });
  startOrderSyncJob(job, () => {});
  if (activeOrderSyncJobPromise) await activeOrderSyncJobPromise;
  const completed = findOrderSyncJob(job.id);
  if (completed?.status === "failed") throw new Error(completed.message || "Scheduled order sync failed");
  await prepareScheduledMovement(true);
  buildCurrentStockupPayload({ notify: true, reason: "scheduled_order_sync" });
  lastAutoSyncAt = new Date().toISOString();
  console.log(`[sync-scheduler] warehouse order windows ${completed?.status} at ${lastAutoSyncAt}`);
  return { jobId: job.id, status: completed?.status || "completed" };
}

async function runScheduledWarehouseReturnFactSync() {
  const auth = {
    role: "admin",
    user: {
      id: "warehouse-return-scheduler",
      username: "warehouse-return-scheduler",
      displayName: "WMS 退货事实定时任务",
      role: "admin",
      permissions: [],
      dataScopes: { warehouseIds: [], countries: [], skus: [] },
    },
  };
  const anchorDate = dateKeyInTimezone(new Date(), inventorySnapshotTimezone);
  const result = await refreshOverseasReconciliationReturns(auth, { period: "month", anchorDate }, { buildPayload: false });
  if (!result.targets) return { ...result, skipped: true, message: "No return-capable WMS warehouses" };
  if (!result.succeeded && result.failed) throw new Error(`WMS return fact sync failed for all ${result.targets} warehouses`);
  if (result.retryableFailed) throw new Error(`WMS return fact sync has ${result.retryableFailed} retryable warehouse failures`);
  if (result.failed) console.warn(`[sync-scheduler] WMS return facts partially refreshed: ${result.succeeded}/${result.targets} warehouses succeeded`);
  console.log(`[sync-scheduler] WMS return facts refreshed for ${result.targets} warehouses at ${result.attemptedAt}`);
  return { ...result, partial: result.failed > 0 };
}

async function runScheduledMiaoshouPerformanceSync() {
  if (!performanceMiaoshouAutoSyncEnabled || !miaoshouAutomation.performanceContext().hasCredentials) {
    return { skipped: true, message: "Miaoshou performance sync is not configured" };
  }
  const versionBefore = performanceAnalyticsStore.getMetadata().miaoshouDataVersion;
  const result = await performanceMiaoshouSync.run({ reason: "scheduled" });
  // 只有妙手数据真的变化时才提前在后台重算，用户打开页面时直接读到新结果。
  if (!result?.skipped && performanceAnalyticsStore.getMetadata().miaoshouDataVersion !== versionBefore) {
    setImmediate(() => { void warmPerformanceAnalyticsMaterialization(); });
  }
  return result;
}

async function runScheduledOzonOrderSync() {
  const schedulerActor = { role: "admin", id: "ozon-scheduler", displayName: "Ozon 定时任务", dataScopes: { warehouseIds: [] } };
  const stores = ozonIntegrationService.payload({ role: "admin", dataScopes: { warehouseIds: [] } }).stores
    .filter((store) => store.enabled && store.hasApiKey);
  if (!stores.length) return { skipped: true, message: "No enabled Ozon stores" };
  const results = [];
  for (const store of stores) {
    try {
      const result = await ozonIntegrationService.syncStore(store.id, schedulerActor);
      results.push({ storeId: store.id, ok: true, count: result.count });
    } catch (error) {
      results.push({ storeId: store.id, ok: false, message: error instanceof Error ? error.message : "Ozon sync failed" });
    }
  }
  if (results.every((result) => !result.ok)) throw new Error(results.map((result) => result.message).filter(Boolean).join("；") || "All Ozon stores failed to sync");
  return { stores: results.length, orders: results.reduce((sum, result) => sum + Number(result.count || 0), 0), results };
}

async function runOzonFulfillmentAutomation() {
  const schedulerActor = { role: "admin", id: "ozon-worker", displayName: "Ozon 自动履约", dataScopes: { warehouseIds: [] } };
  const scheduling = ozonIntegrationService.evaluateScheduleRules({}, schedulerActor);
  const fulfillment = await ozonIntegrationService.processFulfillmentQueue({ limit: 3 }, schedulerActor);
  return { scheduling, fulfillment };
}

async function runThenQueueHermesPatrol(run, reason) {
  const result = await run();
  queueHermesPatrol(reason);
  return result;
}

function queueHermesPatrol(reason) {
  if (hermesPatrolEnabled) void syncScheduler.trigger("hermes-exception-patrol").catch((error) => console.error(`[hermes-patrol] ${reason} trigger failed`, error));
}

function registerBackgroundSyncTasks() {
  const minute = 60_000;
  const orderSnapshotTime = Date.parse(String(cachedOrdersSync.syncedAt || ""));
  const orderSnapshotStale = !Number.isFinite(orderSnapshotTime) || Date.now() - orderSnapshotTime >= warehouseOrderSyncIntervalMs;
  const returnSnapshotTimes = warehouseConnections
    .filter((connection) => ["sea_wms", "yunwms_ru"].includes(connection.providerId))
    .map((connection) => Date.parse(String(cachedOverseasInventoryReconciliation.warehouseStates?.[connection.id]?.syncedAt || "")));
  const returnSnapshotStale = !returnSnapshotTimes.length || returnSnapshotTimes.some((syncedAt) => (
    !Number.isFinite(syncedAt) || Date.now() - syncedAt >= warehouseReturnFactStaleAfterMs
  ));
  const external = (lane, definition) => syncScheduler.register({ lane, jitterMs: 20_000, ...definition });
  syncScheduler.register({
    id: "wecom-notifications",
    label: "企业微信定时通知",
    lane: "light",
    priority: 100,
    intervalMs: minute,
    initialDelayMs: 5_000,
    jitterMs: 5_000,
    run: runWecomSchedules,
  });
  syncScheduler.register({
    id: "collector-data-quality",
    label: "店铺日报数据质量巡检（自动补采）",
    lane: "light",
    priority: 103,
    intervalMs: 5 * minute,
    initialDelayMs: minute,
    jitterMs: 20_000,
    run: () => runCollectorQualityCycle({ reason: "scheduled" }),
  });
  syncScheduler.register({
    id: "shopee-review-sku",
    label: "Shopee 测评 SKU 对账",
    lane: "light",
    priority: 104,
    intervalMs: 15 * minute,
    initialDelayMs: 30_000,
    run: () => {
      const result = miaoshouReviewSync.syncShopeeSku();
      if (result.candidates) console.log("[shopee-review-sku]", JSON.stringify(result));
      return result;
    },
  });
  syncScheduler.register({
    id: "hermes-exception-patrol",
    label: "Hermes 确定性异常巡检",
    enabled: hermesPatrolEnabled,
    lane: "light",
    priority: 102,
    intervalMs: 60 * minute,
    initialDelayMs: 30_000,
    jitterMs: 10_000,
    run: () => hermesPatrol.run({ reason: "scheduled" }),
  });
  syncScheduler.register({
    id: "hermes-daily-digest",
    label: "Hermes 异常日报",
    enabled: hermesPatrolEnabled,
    lane: "light",
    priority: 101,
    intervalMs: minute,
    initialDelayMs: 45_000,
    jitterMs: 5_000,
    run: () => hermesPatrol.sendDailyDigestIfDue(),
  });
  syncScheduler.register({
    id: "hermes-retention",
    label: "Hermes 数据保留清理",
    lane: "light",
    priority: 20,
    intervalMs: 24 * 60 * minute,
    initialDelayMs: 5 * minute,
    jitterMs: minute,
    run: () => hermesIntegrationStore.prune({ messageDays: 90, auditDays: 365 }),
  });
  external("miaoshou", {
    id: "miaoshou-waybills",
    label: "妙手自动申请运单",
    priority: 110,
    intervalMs: minute,
    initialDelayMs: 20_000,
    jitterMs: 5_000,
    run: () => miaoshouAutomation.runScheduled(),
  });
  external("ozon", {
    id: "ozon-orders",
    label: "Ozon 待处理订单",
    priority: 108,
    intervalMs: ozonOrderSyncIntervalMs,
    initialDelayMs: 90_000,
    jitterMs: 10_000,
    run: runScheduledOzonOrderSync,
  });
  external("ozon", {
    id: "ozon-fulfillment",
    label: "Ozon 排单与自动履约",
    priority: 109,
    intervalMs: minute,
    initialDelayMs: 25_000,
    jitterMs: 2_000,
    run: runOzonFulfillmentAutomation,
  });
  external("jdy", {
    id: "stockup-workflow",
    label: "备货执行业务链",
    priority: 105,
    intervalMs: productionSyncIntervalMs,
    initialDelayMs: 10_000,
    run: () => runThenQueueHermesPatrol(refreshStockupWorkflowCache, "stockup-workflow"),
  });
  external("jdy", {
    id: "production-materials",
    label: "生产单与物料进度",
    priority: 100,
    intervalMs: productionSyncIntervalMs,
    initialDelayMs: 35_000,
    run: () => runThenQueueHermesPatrol(() => refreshOutsourcingOrderCache(), "production-materials"),
  });
  external("jdy", {
    id: "business-chain",
    label: "合同履约与财务链路索引",
    priority: 96,
    intervalMs: BUSINESS_CHAIN_SYNC_INTERVAL_MS,
    initialDelayMs: 2 * minute,
    run: () => businessChainSyncService.sync({ reason: "scheduled" }),
  });
  syncScheduler.register({
    id: "monthly-inventory-value",
    label: "海外仓货值月结",
    lane: "light",
    priority: 83,
    intervalMs: minute,
    initialDelayMs: 20_000,
    jitterMs: 0,
    run: runScheduledMonthlyValuation,
  });
  syncScheduler.register({
    id: "ru-customer-monthly", label: "客户仓月结队列", lane: "ruMonthly", priority: 70,
    intervalMs: minute, initialDelayMs: 30_000, jitterMs: 0, run: () => ruMonthly.sync(),
  });
  external("openingSnapshot", {
    id: "opening-inventory-snapshot",
    label: "北京时间 03:00 正式库存快照",
    priority: 110,
    intervalMs: 30_000,
    initialDelayMs: 5_000,
    jitterMs: 0,
    run: runScheduledOpeningSnapshot,
  });
  external("wms", {
    id: "daily-inventory-snapshot",
    label: "日结台账参考库存检查",
    priority: 95,
    intervalMs: minute,
    initialDelayMs: 40_000,
    jitterMs: 5_000,
    run: runScheduledInventorySnapshot,
  });
  external("wms", {
    id: "warehouse-inventory",
    label: "三方仓库存",
    priority: 90,
    intervalMs: warehouseInventorySyncIntervalMs,
    initialDelayMs: 2 * minute,
    run: () => runThenQueueHermesPatrol(runScheduledInventorySync, "warehouse-inventory"),
  });
  external("wms", {
    id: "warehouse-rent-and-lots",
    label: "海外仓仓租明细及在库批次",
    enabled: warehouseRentSyncIds.size > 0,
    priority: 61,
    intervalMs: 8 * minute,
    initialDelayMs: 20_000,
    run: warehouseRentSync.run,
  });
  external("wms", {
    id: "warehouse-stockup-orders",
    label: "三方仓备货单",
    priority: 85,
    intervalMs: warehouseStockupSyncIntervalMs,
    initialDelayMs: 3 * minute,
    run: () => runThenQueueHermesPatrol(refreshWarehouseStockupCache, "warehouse-stockup-orders"),
  });
  external("wms", {
    id: "warehouse-return-facts",
    label: "WMS 退货事实",
    priority: 82,
    intervalMs: warehouseReturnFactSyncIntervalMs,
    initialDelayMs: returnSnapshotStale ? 25_000 : 5 * minute,
    run: runScheduledWarehouseReturnFactSync,
  });
  external("wms", {
    id: "warehouse-orders",
    label: "三方仓订单增量",
    priority: 80,
    intervalMs: warehouseOrderSyncIntervalMs,
    initialDelayMs: orderSnapshotStale ? 15_000 : 4 * minute,
    run: runScheduledOrderSync,
  });
  external("miaoshou", {
    id: "miaoshou-performance",
    label: "妙手订单与售后",
    enabled: performanceMiaoshouAutoSyncEnabled,
    priority: 75,
    intervalMs: performanceMiaoshouSyncIntervalMs,
    initialDelayMs: 6 * minute,
    run: runScheduledMiaoshouPerformanceSync,
  });
  external("jdy", {
    id: "products",
    label: "产品目录",
    priority: 60,
    intervalMs: productSyncIntervalMs,
    initialDelayMs: 8 * minute,
    run: runScheduledProductSync,
  });
  external("compute", {
    id: "performance-materialization",
    label: "经营分析快照",
    priority: 55,
    intervalMs: performanceMaterializationIntervalMs,
    initialDelayMs: 10 * minute,
    run: () => warmPerformanceAnalyticsMaterialization({ throwOnError: true }),
  });
  external("jdy", {
    id: "assets",
    label: "素材库",
    priority: 50,
    intervalMs: assetSyncIntervalMs,
    initialDelayMs: 12 * minute,
    run: refreshAssetCache,
  });
  external("jdy", {
    id: "warehouse-info",
    label: "仓库资料",
    priority: 40,
    intervalMs: warehouseInfoSyncIntervalMs,
    initialDelayMs: 16 * minute,
    run: refreshWarehouseInfoCache,
  });
  external("jdy", {
    id: "qualifications",
    label: "产品资质",
    priority: 30,
    intervalMs: qualificationSyncIntervalMs,
    initialDelayMs: 20 * minute,
    run: refreshQualificationCache,
  });
  external("publicApi", {
    id: "exchange-rates",
    label: "经营汇率",
    enabled: performanceFxAutoSyncEnabled,
    priority: 20,
    intervalMs: performanceFxSyncIntervalMs,
    initialDelayMs: 24 * minute,
    run: () => performanceExchangeRateSync.run({ reason: "scheduled" }),
  });
  console.log(`[sync-scheduler] registered ${syncScheduler.status().counts.tasks} staggered tasks; heartbeat ${Math.round(syncSchedulerHeartbeatMs / 1000)}s`);
}

async function runScheduledOpeningSnapshot() {
  const date = openingCaptureDate(new Date());
  if (!date || scheduledOpeningSnapshotRunning) return { skipped: true };
  const target = warehouseConnections.filter((item) => item.status !== "已停用" && hasWarehouseCredentials(item));
  const savedIds = new Set((cachedInventorySnapshots.openingSnapshots || []).find((item) => item.date === date)?.warehouseCaptures.map((item) => item.warehouseId));
  const remaining = target.filter((item) => !savedIds.has(item.id));
  if (!remaining.length) return { skipped: true };
  scheduledOpeningSnapshotRunning = true;
  const failed = [];
  try {
    for (const connection of remaining) {
      const startedAt = new Date();
      if (openingCaptureDate(startedAt) !== date) break;
      try {
        const result = await withTimeout(syncWarehouseSingleFlight(connection, "opening-inventory:" + date,
          (item) => syncWarehouseConnection(item)), 45_000, "仓库正式快照读取超时");
        const capturedAt = new Date();
        if (result?.ok !== true || result.skipped || !Array.isArray(result.inventory)) {
          failed.push(connection.id);
          continue;
        }
        const previous = cachedInventorySnapshots.openingSnapshots || [];
        const rows = buildInventorySnapshotRows(result.inventory, capturedAt.toISOString());
        if (rows.some((row) => row.warehouseId !== connection.id)) {
          failed.push(connection.id);
          continue;
        }
        const openingSnapshots = addOpeningWarehouse(previous, {
          date, warehouseId: connection.id, startedAt: startedAt.toISOString(), capturedAt: capturedAt.toISOString(), rows,
        });
        if (openingSnapshots === previous) {
          failed.push(connection.id);
          continue;
        }
        const next = { ...cachedInventorySnapshots, openingSnapshots, updatedAt: capturedAt.toISOString() };
        saveInventorySnapshotCache(next);
        cachedInventorySnapshots = next;
        console.log("[inventory-opening] " + date + " " + connection.id + " at " + capturedAt.toISOString());
      } catch (error) {
        failed.push(connection.id);
        console.warn("[inventory-opening] " + connection.id + " " + String(error?.message || error));
      }
    }
    return { date, failed };
  } finally {
    scheduledOpeningSnapshotRunning = false;
  }
}

async function runScheduledInventorySnapshot() {
  if (scheduledInventorySnapshotRunning) return;
  const now = new Date();
  const date = dateKeyInTimezone(now);
  const minutes = minutesInTimezone(now);
  const alreadyCaptured = (cachedInventorySnapshots.snapshots || []).some((item) => item.date === date && item.reason === "daily_eod") ||
    (cachedInventorySnapshots.versions || []).some((item) => item.date === date && item.reason === "daily_eod");
  if (minutes < 23 * 60 + 50 || minutes >= 24 * 60 || lastScheduledInventorySnapshotDate === date || alreadyCaptured) {
    return { skipped: true, message: "Outside the daily inventory snapshot window" };
  }
  scheduledInventorySnapshotRunning = true;
  try {
    await refreshWarehouseInventoryForSnapshot("daily_eod", date);
    upsertMovementSnapshot(date, "daily_eod", inventorySnapshotTimezone);
    // 日终快照是对账基准，立即写盘，不等合并。
    movementHistoryStore.flush?.();
    lastScheduledInventorySnapshotDate = date;
    console.log(`[inventory-snapshot] captured ${date} at ${new Date().toISOString()}`);
    return { date, captured: true };
  } catch (error) {
    console.error("[inventory-snapshot] failed", error);
    throw error;
  } finally {
    scheduledInventorySnapshotRunning = false;
  }
}

function agentSourceForType(type, auth) {
  const now = new Date().toISOString();
  if (type === "production_timeline") {
    const workflow = currentStockupWorkflowPayload();
    const collaborationTimelines = workflow.productionTimelines || [];
    const outsourcingOrders = new Map();
    for (const item of [...(cachedOutsourcingOrders.orders || []), ...(cachedOutsourcingOrders.domesticCustomizationOrders || [])]) {
      if (item?.id && !outsourcingOrders.has(item.id)) outsourcingOrders.set(item.id, item);
    }
    const outsourcingTimelines = [...outsourcingOrders.values()].map((item) => {
      const progress = item.materialProgress || {};
      const completedAt = !item.isInProduction ? (item.inboundCompletedAt || item.finishedShippedAt || item.updatedAt) : "";
      return {
        orderRecordId: item.id,
        orderNo: item.orderNo,
        status: item.status,
        project: item.productionRegion || item.productionType || "",
        country: item.country || item.destinationCountry || "",
        warehouseId: item.destinationWarehouseId || item.warehouseId || "",
        sku: item.tongzhouSku || item.productSku || "",
        skus: [item.tongzhouSku || item.productSku].filter(Boolean),
        openedAt: item.createdAt || "",
        updatedAt: item.updatedAt || progress.lastInboundAt || progress.lastPurchaseAt || "",
        expectedCompletedAt: item.factoryExpectedFinishedAt || item.expectedFinishedAt || item.packagingExpectedAt || "",
        materialReady: typeof progress.materialReady === "boolean"
          ? progress.materialReady
          : item.materialReady ? /到齐|已齐|ready/i.test(String(item.materialReady)) : undefined,
        missingMaterialQty: Number(progress.pendingMaterials || 0),
        events: completedAt ? [{ id: `completed:${item.id}`, type: "completed", occurredAt: completedAt, title: "生产已完成" }] : [],
      };
    });
    const scopes = normalizeDataScopes(auth?.user?.dataScopes || {});
    const records = [...collaborationTimelines, ...outsourcingTimelines].filter((item) => {
      if (scopes.warehouseIds.length && (!item.warehouseId || !scopes.warehouseIds.includes(String(item.warehouseId)))) return false;
      return isWithinDataScope(item, scopes);
    });
    const updatedAt = [workflow.cacheState?.syncedAt, cachedOutsourcingOrders.syncedAt, cachedOutsourcingOrders.materialSyncedAt]
      .filter(Boolean).sort().at(-1) || "";
    return {
      records,
      updatedAt,
      sourceSystem: "stockup-and-production",
      complete: Boolean(workflow.cacheState?.syncedAt && cachedOutsourcingOrders.syncedAt)
        && !stockupWorkflowRefreshError
        && !outsourcingRefreshError,
    };
  }
  if (["domestic_inventory_balance", "domestic_inventory_lot", "domestic_inventory_movement"].includes(type)) {
    const context = domesticInventoryContextForAuth(auth);
    if (type === "domestic_inventory_balance") {
      const payload = domesticInventoryService.list({}, context);
      return { records: payload.balances || [], syncedAt: payload.updatedAt || now, sourceSystem: "local", complete: true };
    }
    if (type === "domestic_inventory_lot") {
      const payload = domesticInventoryService.listLots({ limit: 500 }, context);
      return { records: payload.lots || [], syncedAt: payload.lots?.[0]?.updatedAt || now, sourceSystem: "local", complete: payload.total <= payload.limit, warning: payload.total > payload.limit ? "批次超过单次 Agent 索引上限，请使用国内仓批次接口分页查询。" : "" };
    }
    const payload = domesticInventoryService.listMovements({}, context);
    return { records: payload.movements || [], syncedAt: payload.movements?.[0]?.createdAt || now, sourceSystem: "local", complete: payload.movements.length < 300, warning: payload.movements.length >= 300 ? "流水达到单次 Agent 索引上限，请使用国内仓流水接口按条件查询。" : "" };
  }
  if (type === "product_base" || type === "product_catalog") {
    const products = productResponsePayload(cachedProducts, auth, "detail");
    return {
      records: type === "product_base" ? products.productBase || [] : products.catalog || [],
      syncedAt: cachedProducts.syncedAt || "",
      sourceSystem: cachedProducts.source === "sample" ? "sample" : "jiandaoyun",
      complete: true,
      warning: cachedProducts.source === "sample" ? "当前使用样例产品数据。" : "",
    };
  }
  if (type === "qualification") {
    const qualifications = scopedPartnerPayload(cachedQualifications, "qualifications", auth);
    return { records: qualifications.qualifications || [], syncedAt: cachedQualifications.syncedAt || "", sourceSystem: cachedQualifications.source || "jiandaoyun" };
  }
  if (type === "asset") {
    const assets = scopedPartnerPayload(cachedAssets, "assets", auth);
    return { records: assets.assets || [], syncedAt: cachedAssets.syncedAt || "", sourceSystem: cachedAssets.source || "jiandaoyun" };
  }
  if (type === "warehouse_info") {
    const warehouseInfo = scopedPartnerPayload(cachedWarehouseInfo, "warehouseInfo", auth);
    return { records: warehouseInfo.warehouseInfo || [], syncedAt: cachedWarehouseInfo.syncedAt || "", sourceSystem: cachedWarehouseInfo.source || "jiandaoyun" };
  }
  if (type === "wms_product") {
    return { records: cachedWarehouseSync.products || [], syncedAt: cachedWarehouseSync.syncedAt || "", sourceSystem: "wms" };
  }
  if (type === "inventory_position") {
    return { records: cachedWarehouseSync.inventory || [], syncedAt: cachedWarehouseSync.syncedAt || "", sourceSystem: "wms" };
  }
  if (type === "order_line") {
    const incomplete = (cachedOrdersSync.results || []).some((result) => (
      result.orderApiReachedPageLimit || result.orderApiComplete === false || result.ok === false
    ));
    return {
      records: cachedOrdersSync.orders || [],
      syncedAt: cachedOrdersSync.syncedAt || "",
      sourceSystem: "wms",
      complete: !incomplete,
      warning: incomplete ? "至少一个 WMS 订单快照不完整；正式数据仍保留上一份已发布版本。" : "",
    };
  }
  if (type === "inventory_snapshot") {
    return { records: cachedInventorySnapshots.snapshots || [], updatedAt: cachedInventorySnapshots.updatedAt || cachedInventorySnapshots.lastSnapshotAt || "", sourceSystem: "local" };
  }
  if (type === "movement_snapshot") {
    return {
      records: movementHistoryStore.getSnapshots({}, { includeRows: true }),
      updatedAt: movementHistoryStore.getMetadata().updatedAt || movementHistoryStore.getMetadata().lastSnapshotAt || "",
      sourceSystem: "sqlite",
    };
  }
  if (type === "movement_item") {
    const movement = movementResponsePayload(auth);
    return { records: movement.items || [], updatedAt: movement.generatedAt || now, sourceSystem: "derived" };
  }
  if (["stockup_recommendation", "stockup_plan"].includes(type)) {
    const stockup = buildCurrentStockupPayload({ notify: false, reason: "agent_index" });
    return {
      records: type === "stockup_recommendation"
        ? [...(stockup.recommendations || []), ...(stockup.abandonedRecommendations || [])]
        : stockup.plans || [],
      updatedAt: stockup.generatedAt || cachedStockupPlans.updatedAt || now,
      sourceSystem: type === "stockup_plan" ? "local" : "derived",
    };
  }
  if (type === "stockup_decision") {
    return {
      records: Object.entries(cachedStockupDecisions.decisions || {}).map(([key, decision]) => ({
        recommendationKey: key,
        ...decision,
      })),
      updatedAt: cachedStockupDecisions.updatedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "stockup_order") {
    return { records: cachedStockupSync.orders || [], syncedAt: cachedStockupSync.syncedAt || "", sourceSystem: "wms" };
  }
  if (type === "outsourcing_order") {
    return { records: cachedOutsourcingOrders.orders || [], syncedAt: cachedOutsourcingOrders.syncedAt || "", sourceSystem: cachedOutsourcingOrders.source || "jiandaoyun" };
  }
  if (type === "business_chain_contract") {
    const records = [];
    let page = 1;
    let payload;
    do {
      payload = businessChainService.listContracts({ page, pageSize: 100 }, { finance: false });
      records.push(...payload.contracts);
      page += 1;
    } while (page <= payload.pagination.totalPages);
    return {
      records,
      updatedAt: payload?.freshness?.updatedAt || "",
      sourceSystem: "sqlite",
      complete: true,
      warning: payload?.freshness?.complete ? "" : "部分简道云来源尚未成功建立索引，链路结论可能不完整。",
    };
  }
  if (type === "supplier_payable") {
    const payload = businessChainService.listPayables();
    return {
      records: payload.suppliers || [],
      updatedAt: payload.freshness?.updatedAt || "",
      sourceSystem: "sqlite",
      complete: true,
      warning: payload.freshness?.complete ? "" : "部分入库、预付款或结算来源尚未成功建立索引。",
    };
  }
  if (type === "inventory_value_summary") {
    const payload = inventoryValuePayload({}, auth);
    const summary = payload.summary || {};
    return {
      records: [{
        id: `inventory-value:${payload.period || "day"}:${summary.date || "current"}`,
        title: "当前仓库货值摘要",
        period: payload.period,
        snapshotDate: summary.date || payload.currentPeriod?.snapshotDate || "",
        onHandQty: summary.onHandQty || 0,
        inTransitQty: summary.inTransitQty || 0,
        onHandValueCny: summary.onHandValueCny || 0,
        inTransitValueCny: summary.inTransitValueCny || 0,
        costCoverageRate: summary.costCoverageRate || 0,
        missingCostSkuCount: summary.missingCostSkuCount || 0,
        periodChangeCny: summary.periodChangeCny || 0,
        periodChangeRate: summary.periodChangeRate,
        status: summary.missingCostSkuCount ? "成本待补齐" : "成本已覆盖",
        updatedAt: payload.generatedAt || "",
      }],
      updatedAt: payload.generatedAt || "",
      sourceSystem: "derived",
    };
  }
  if (type === "qualification_expiry") {
    const scoped = scopedPartnerPayload(cachedQualifications, "qualifications", auth);
    const records = qualificationExpiryRows(scoped, 90).map((item) => ({
      id: item.id || [item.sku, item.qualificationName, item.expiryDate].filter(Boolean).join(":"),
      sku: item.sku || "",
      productName: item.productName || "",
      qualificationName: item.qualificationName || "",
      qualificationCategory: item.qualificationCategory || "",
      market: item.market || "",
      expiryDate: item.expiryDate || "",
      daysLeft: item.daysLeft,
      urgency: item.urgency,
      status: item.daysLeft < 0 ? "已过期" : item.daysLeft <= 30 ? "即将到期" : "90天内到期",
      updatedAt: cachedQualifications.syncedAt || "",
    }));
    return { records, syncedAt: cachedQualifications.syncedAt || "", sourceSystem: cachedQualifications.source || "jiandaoyun" };
  }
  if (type === "after_sales_ticket") {
    const payload = afterSalesService.list({
      dataScopes: warehouseCollaborationDataScopes(auth),
      createdById: afterSalesCreatedByFilter(auth),
    });
    return {
      records: (payload.tickets || []).map((ticket) => ({
        id: ticket.id,
        originalOrderNumber: ticket.originalOrderNumber || "",
        platform: ticket.platform || "",
        site: ticket.site || "",
        warehouseId: ticket.warehouseId || "",
        warehouseName: ticket.warehouseName || "",
        primaryReason: ticket.primaryReason || "",
        secondaryReason: ticket.secondaryReason || "",
        responsibilityLabel: ticket.responsibility?.label || "",
        needsReissue: Boolean(ticket.needsReissue),
        reissueItemCount: (ticket.reissueItems || []).reduce((sum, item) => sum + numberOrZero(item.quantity), 0),
        warehouseLiabilityCny: numberOrZero(ticket.money?.totalWarehouseLiabilityCny),
        missingCostSkuCount: ticket.money?.missingCostSkus?.length || 0,
        status: ticket.status || "",
        createdAt: ticket.createdAt || "",
        updatedAt: ticket.updatedAt || "",
        completedAt: ticket.completedAt || "",
      })),
      updatedAt: payload.updatedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "warehouse_ticket") {
    const payload = warehouseTicketService.list({
      dataScopes: warehouseCollaborationDataScopes(auth),
      createdById: warehouseTicketCreatedByFilter(auth),
    });
    return {
      records: (payload.tickets || []).map((ticket) => ({
        id: ticket.id,
        warehouseId: ticket.warehouseId || "",
        warehouseName: ticket.warehouseName || "",
        country: ticket.country || "",
        category: ticket.category || "",
        priority: ticket.priority || "",
        relatedOrderNumber: ticket.relatedOrderNumber || "",
        title: ticket.title || "",
        status: ticket.status || "",
        createdAt: ticket.createdAt || "",
        updatedAt: ticket.updatedAt || "",
        acceptedAt: ticket.acceptedAt || "",
        resolvedAt: ticket.resolvedAt || "",
      })),
      updatedAt: payload.updatedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "performance_summary") {
    const dashboard = buildDashboardSummary(auth);
    const counts = dashboard.counts || {};
    const health = dashboard.sync?.dataHealth || {};
    return {
      records: [{
        id: `performance:${String(dashboard.generatedAt || "current").slice(0, 10)}`,
        title: "经营与订单摘要",
        dateFrom: "最近90天",
        dateTo: String(dashboard.generatedAt || "").slice(0, 10),
        orderCount: numberOrZero(counts.orderCount90),
        salesAmountCny: counts.salesAmount90Display?.displayCurrency === "CNY" ? counts.salesAmount90 : null,
        riskSkuCount: numberOrZero(counts.riskSku),
        healthyWarehouseCount: numberOrZero(health.healthy),
        warningWarehouseCount: numberOrZero(health.warning),
        failedWarehouseCount: numberOrZero(health.failed),
        generatedAt: dashboard.generatedAt || "",
        status: numberOrZero(health.failed) ? "存在仓库数据异常" : "数据可用",
        updatedAt: dashboard.generatedAt || "",
      }],
      updatedAt: dashboard.generatedAt || "",
      sourceSystem: "derived",
    };
  }
  if (type === "miaoshou_task") {
    const payload = miaoshouAutomation.publicPayload({ taskLimit: 100, eventLimit: 0 });
    return {
      records: (payload.tasks || []).map((task) => ({
        id: task.id,
        type: task.type || task.taskType || "",
        shopName: task.shopName || task.shopAlias || "",
        platform: task.platform || "",
        status: task.status || "",
        progress: task.progress || 0,
        message: task.message || task.lastError || "",
        createdAt: task.createdAt || "",
        updatedAt: task.updatedAt || "",
        completedAt: task.completedAt || "",
      })),
      updatedAt: payload.config?.lastRunAt || payload.shopsSyncedAt || "",
      sourceSystem: "miaoshou",
    };
  }
  if (type === "user") {
    return {
      records: (cachedUsers.users || []).map((user) => ({
        ...publicAccessUser(user),
        createdAt: user.createdAt || "",
        updatedAt: user.updatedAt || "",
      })),
      updatedAt: cachedUsers.syncedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "distributor_application") {
    const applications = publicDistributorApplications("all");
    return { records: applications.applications || [], updatedAt: applications.updatedAt || "", sourceSystem: "local" };
  }
  if (type === "warehouse_connection") {
    return { records: warehouseConnections.map(sanitizeWarehouse), updatedAt: cachedWarehouseSync.syncedAt || "", sourceSystem: "local" };
  }
  if (type === "quick_nav_category") {
    return { records: cachedQuickNav.categories || [], updatedAt: cachedQuickNav.updatedAt || "", sourceSystem: "local" };
  }
  if (type === "quick_nav_link") {
    return {
      records: (cachedQuickNav.categories || []).flatMap((category) =>
        (category.links || []).map((link) => ({ ...link, categoryId: category.id, categoryName: category.name }))),
      updatedAt: cachedQuickNav.updatedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "action_log") {
    const actionLog = publicActionLog();
    return { records: actionLog.entries || [], updatedAt: actionLog.updatedAt || "", sourceSystem: "local" };
  }
  if (type === "order_sync_job") {
    return {
      records: (cachedOrderSyncJobs.jobs || []).map(publicOrderSyncJob).filter(Boolean),
      updatedAt: cachedOrderSyncJobs.updatedAt || "",
      sourceSystem: "local",
    };
  }
  if (type === "notification_robot" || type === "notification_schedule") {
    const notifications = publicWecomNotificationPayload();
    return {
      records: type === "notification_robot" ? notifications.robots || [] : notifications.schedules || [],
      updatedAt: notifications.updatedAt || "",
      sourceSystem: "local",
    };
  }
  return { records: [], updatedAt: "", observedAt: now };
}

const agentIndexLayer = createAgentIndexLayer({
  cacheDir,
  rootDir: process.cwd(),
  getAuth: getAgentAuth,
  getSource: agentSourceForType,
  sendJson,
});

const openCenterMcp = createOpenCenterMcp({
  authenticate(req) {
    const key = agentApiKeyStore.authenticate(bearerToken(req));
    if (!key || key.scopes.length !== 1 || key.scopes[0] !== MCP_READ_SCOPE) return null;
    const account = cachedUsers.users.find((user) => user.id === key.userId);
    if (!account || account.role !== "admin" || account.status === "disabled") return { forbidden: true };
    const auth = { role: account.role, user: publicAccessUser(account), apiKeyId: key.id };
    return hasPermission(auth, "api_access") ? auth : { forbidden: true };
  },
  allowedOrigin: corsAllowedOrigin,
  parseBody: parseRequestBody,
  sendJson,
  agentIndex: agentIndexLayer,
  monthlyReport(auth, { month, warehouseId, sku, limit = 10 }) {
    if (!hasPermission(auth, "inventory_reconciliation")) return null;
    const { data } = monthlyConsumptionPayload(auth, { mode: "warehouse", month, warehouseId, sku });
    return {
      period: data.period, generatedAt: data.generatedAt, summary: data.summary, balance: data.balance,
      metricComplete: data.metricComplete, completeness: data.completeness, coverage: data.coverage,
      warehouseBalances: data.warehouseBalances,
      ...(sku ? { skuRows: data.rows.slice(0, limit), totalSkuRows: data.rows.length } : {}),
    };
  },
  audit(auth, name, outcome) {
    appendActionLog(auth, "调用 MCP 工具", "mcp_tool", name, { keyId: auth.apiKeyId, outcome });
  },
});

function hermesStockupContext(auth, { viewAll = false } = {}) {
  const dataScopes = auth?.user?.dataScopes || {};
  return {
    auth,
    viewAll: viewAll && (auth.role === "admin" || hasPermission(auth, "stockup_request_view_all") || hasPermission(auth, "stockup_workflow_manage")),
    viewCost: false,
    revealSupplier: false,
    countries: Array.isArray(dataScopes.countries) ? dataScopes.countries.map(String).filter(Boolean) : [],
    warehouseIds: Array.isArray(dataScopes.warehouseIds) ? dataScopes.warehouseIds.map(String).filter(Boolean) : [],
    skus: Array.isArray(dataScopes.skus) ? dataScopes.skus.map((value) => String(value).toUpperCase()).filter(Boolean) : [],
  };
}

function hermesDigestTeam() {
  return normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams)
    .find((team) => team.enabled && team.id === hermesDigestTeamId && team.robotIds.length) || null;
}

async function sendHermesTeamNotification(content, mentionUserIds = []) {
  const team = hermesDigestTeam();
  if (!team) throw Object.assign(new Error("Hermes 企业微信项目群尚未配置。"), { statusCode: 503, code: "digest_team_not_configured" });
  const results = await sendWecomNotification(team.robotIds, content, mentionUserIds);
  if (!results.some((item) => item.ok)) throw Object.assign(new Error(results.map((item) => item.message).filter(Boolean).join("；") || "企业微信发送失败。"), { statusCode: 502, code: "wecom_delivery_failed" });
  return results;
}

function hermesCaseMarkdown(item, heading) {
  return [
    `### ${heading}`,
    `> ${item.title}`,
    `> 严重度：${item.severity}｜状态：${item.status}`,
    item.summary,
    item.warehouseId ? `> 仓库：${item.warehouseId}` : "",
    item.sku ? `> SKU：${item.sku}` : "",
    "[进入智能体工作台](#hermes-agent)",
  ].filter(Boolean).join("\n");
}

async function notifyHermesSevereCase(item, { kind } = {}) {
  return sendHermesTeamNotification(hermesCaseMarkdown(item, kind === "escalated" ? "严重异常升级" : "新增严重异常"));
}

async function notifyHermesDailyDigest(cases, { date } = {}) {
  const counts = cases.reduce((acc, item) => {
    acc[item.severity] = (acc[item.severity] || 0) + 1;
    return acc;
  }, {});
  const lines = cases.slice(0, 12).map((item, index) => `${index + 1}. **${item.title}**｜${item.assigneeName || "未分派"}`).join("\n");
  return sendHermesTeamNotification([
    `### 同舟智能体异常日报 · ${date || "今日"}`,
    `活动异常 ${cases.length} 条｜严重 ${counts.critical || 0}｜高 ${counts.high || 0}｜中 ${counts.medium || 0}`,
    lines || "当前没有未关闭异常。",
    "[进入智能体工作台](#hermes-agent)",
  ].join("\n\n"));
}

let cachedHermesPartnerTaskSource = { enabled: false, complete: true, items: [], updatedAt: "", errors: [] };
let cachedHermesStockupSource = { requests: [], tasks: [], complete: false, updatedAt: "", errors: [] };

function collectHermesStockupSource(stockupContext) {
  try {
    const requestPayload = stockupCollaborationService.listRequests({}, stockupContext);
    const taskPayload = stockupCollaborationService.listTasks({}, stockupContext);
    return {
      requests: requestPayload.requests || [],
      tasks: taskPayload.tasks || [],
      complete: true,
      updatedAt: new Date().toISOString(),
      errors: [],
    };
  } catch (error) {
    return {
      requests: cachedHermesStockupSource.requests || [],
      tasks: cachedHermesStockupSource.tasks || [],
      complete: false,
      updatedAt: cachedHermesStockupSource.updatedAt || "",
      errors: [String(error?.message || "备货协同数据读取失败").slice(0, 500)],
    };
  }
}

async function collectHermesPartnerTasks(collaborationStatus) {
  if (collaborationStatus.enabled !== true) return { enabled: false, complete: true, items: [], updatedAt: new Date().toISOString(), errors: [] };
  try {
    const organizations = (await collaborationBridge.listOrganizations({ status: "active" })).organizations || [];
    const settled = await Promise.allSettled(organizations.slice(0, 100).map(async (organization) => {
      const payload = await collaborationBridge.listOrganizationWorkItems(organization.code, { limit: 500 });
      return (payload.items || []).map((item) => ({
        ...item,
        organizationCode: item.organizationCode || organization.code,
        organizationName: item.organizationName || organization.name,
      }));
    }));
    const errors = settled.filter((entry) => entry.status === "rejected").map((entry) => String(entry.reason?.message || "伙伴任务读取失败").slice(0, 500));
    return {
      enabled: true,
      complete: errors.length === 0 && organizations.length <= 100,
      items: settled.flatMap((entry) => entry.status === "fulfilled" ? entry.value : []),
      updatedAt: new Date().toISOString(),
      errors,
    };
  } catch (error) {
    return { enabled: true, complete: false, items: cachedHermesPartnerTaskSource.items || [], updatedAt: cachedHermesPartnerTaskSource.updatedAt || "", errors: [String(error?.message || "伙伴任务读取失败").slice(0, 500)] };
  }
}

async function collectHermesPatrolSources() {
  const movement = movementResponsePayload(directAuth);
  const stockupContext = hermesStockupContext(directAuth, { viewAll: true });
  cachedHermesStockupSource = collectHermesStockupSource(stockupContext);
  const productionSource = agentSourceForType("production_timeline", directAuth);
  const inventoryItems = (movement.items || []).filter((item) => ["缺货", "补货预警"].includes(item.status));
  const collaborationStatus = collaborationBridge.status();
  cachedHermesPartnerTaskSource = await collectHermesPartnerTasks(collaborationStatus);
  const bridgeStaleAfterMs = Math.max(30 * 60 * 1000, Number(collaborationStatus.pollIntervalMs || 0) * 5);
  const bridgeLastSuccessMs = Date.parse(String(collaborationStatus.lastSuccessfulSyncAt || ""));
  const collaborationBridgeSource = {
    ...collaborationStatus,
    staleAfterMs: bridgeStaleAfterMs,
    complete: collaborationStatus.enabled !== true || (
      !collaborationStatus.lastError
      && Number.isFinite(bridgeLastSuccessMs)
      && Date.now() - bridgeLastSuccessMs <= bridgeStaleAfterMs
    ),
  };
  const sources = {
    warehouseSync: {
      syncedAt: cachedWarehouseSync.syncedAt,
      results: cachedWarehouseSync.results || [],
      warehouses: warehouseConnections.map((item) => ({ id: item.id, name: item.name || item.warehouseName, country: item.country || item.countryCode })),
      complete: Boolean(cachedWarehouseSync.syncedAt)
        && Array.isArray(cachedWarehouseSync.results)
        && cachedWarehouseSync.results.every((item) => item.ok !== false || item.skipped),
    },
    inventoryRisk: {
      items: inventoryItems,
      generatedAt: movement.generatedAt,
      complete: Boolean(movement.generatedAt)
        && movement.orderDataComplete !== false
        && movement.syncState?.publishReady !== false
        && (movement.items || []).every((item) => item.dataCompleteness === "complete"),
    },
    stockup: cachedHermesStockupSource,
    production: {
      timelines: productionSource.records || [],
      complete: productionSource.complete !== false && Boolean(productionSource.updatedAt),
    },
    collaborationBridge: collaborationBridgeSource,
    partnerTasks: cachedHermesPartnerTaskSource,
    shopDataQuality: {
      manual: [...(collectorQuality.lastEvaluation()?.manual || []), ...miaoshouRuleIssues(), ...collectorReleaseIssues()],
      evaluatedAt: collectorQuality.lastEvaluation()?.evaluatedAt || "",
      complete: true,
    },
  };
  return {
    ...sources,
    complete: Object.values(sources).every((source) => source.complete !== false),
  };
}

const hermesPatrol = createAgentExceptionPatrol({
  store: hermesIntegrationStore,
  collect: collectHermesPatrolSources,
  notifySevere: notifyHermesSevereCase,
  notifyDigest: notifyHermesDailyDigest,
  enabled: hermesPatrolEnabled,
  notificationsEnabled: Boolean(hermesDigestTeamId),
});

const hermesToolProviders = {
  resolveAssignee(userId) {
    const user = partners.access((cachedUsers.users || []).find((item) => item.id === String(userId || "") && item.status !== "disabled"));
    return user ? publicAccessUser(user) : null;
  },
  searchResources(args, auth) {
    const types = Array.isArray(args.types) ? args.types.slice(0, 8) : String(args.types || "").split(",").slice(0, 8);
    const result = agentIndexLayer.queryResources({ types, q: String(args.query || args.q || "").slice(0, 500), limit: Math.min(100, Number(args.limit) || 30) }, auth);
    return { ok: true, ...result, evidence: result.sources.map((source) => ({ type: "agent_index", id: source.type, label: source.label, updatedAt: source.source_updated_at })) };
  },
  getResource(args, auth) {
    const type = String(args.type || "").trim();
    const id = String(args.id || "").trim();
    const result = agentIndexLayer.queryResources({ types: [type], q: id, limit: 200 }, auth);
    const record = result.records.find((item) => [item.id, item.source_id, item.data?.id, item.data?.sku].map(String).includes(id));
    if (!record) throw Object.assign(new Error("资源不存在或超出当前数据范围。"), { statusCode: 404, code: "resource_not_found" });
    return { ok: true, record, evidence: [{ type: "agent_index", id: record.id, label: type, updatedAt: record.updated_at }] };
  },
  queryInventoryRisk(args, auth) {
    const payload = movementResponsePayload(auth);
    const sku = String(args.sku || "").trim().toUpperCase();
    const warehouseId = String(args.warehouseId || "").trim();
    const items = (payload.items || []).filter((item) => ["缺货", "补货预警"].includes(item.status))
      .filter((item) => !sku || [item.sku, item.countrySku, item.id].map((value) => String(value || "").toUpperCase()).includes(sku))
      .filter((item) => !warehouseId || (item.warehouseBreakdown || []).some((row) => String(row.warehouseId || "") === warehouseId))
      .slice(0, Math.min(100, Number(args.limit) || 50));
    return { ok: true, generatedAt: payload.generatedAt, items, evidence: items.map((item) => ({ type: "movement_inventory", id: item.id, label: item.status, updatedAt: payload.generatedAt })) };
  },
  queryStockupExecution(args, auth) {
    const context = hermesStockupContext(auth, { viewAll: true });
    return {
      ok: true,
      requests: stockupCollaborationService.listRequests(args, context).requests || [],
      tasks: stockupCollaborationService.listTasks(args, context).tasks || [],
    };
  },
  queryProductionTimeline(args, auth) {
    const source = agentSourceForType("production_timeline", auth);
    const query = String(args.query || args.orderId || "").trim().toLowerCase();
    const status = String(args.status || "").trim().toLowerCase();
    const project = String(args.project || "").trim().toLowerCase();
    const sku = String(args.sku || "").trim().toUpperCase();
    const timelines = (source.records || [])
      .filter((item) => !query || JSON.stringify(item).toLowerCase().includes(query))
      .filter((item) => !status || String(item.status || "").toLowerCase() === status)
      .filter((item) => !project || String(item.project || "").toLowerCase().includes(project))
      .filter((item) => !sku || [item.sku, ...(item.skus || [])].map((value) => String(value || "").toUpperCase()).includes(sku))
      .slice(0, Math.min(100, Number(args.limit) || 50));
    return {
      ok: true,
      updatedAt: source.updatedAt,
      complete: source.complete !== false,
      timelines,
      evidence: timelines.map((item) => ({ type: "production_timeline", id: item.orderRecordId || item.id, label: item.orderNo || item.status, href: "#production", updatedAt: item.updatedAt || source.updatedAt })),
    };
  },
  queryPartnerTasks(args, auth) {
    if (!hasPermission(auth, "collaboration_task_view")) throw Object.assign(new Error("当前账号没有伙伴协同任务查看权限。"), { statusCode: 403, code: "business_permission_required" });
    const status = String(args.status || "").trim().toLowerCase();
    const organization = String(args.organization || "").trim().toLowerCase();
    const itemType = String(args.itemType || "").trim().toLowerCase();
    const overdueOnly = args.overdueOnly === true;
    const now = Date.now();
    const warehouseIds = new Set((auth?.user?.dataScopes?.warehouseIds || []).map(String));
    const tasks = (cachedHermesPartnerTaskSource.items || [])
      .filter((item) => !status || String(item.status || "").toLowerCase() === status)
      .filter((item) => !organization || [item.organizationCode, item.organizationName].some((value) => String(value || "").toLowerCase().includes(organization)))
      .filter((item) => !itemType || String(item.itemType || "").toLowerCase() === itemType)
      .filter((item) => {
        const warehouseRef = String(item.publicPayload?.warehouseRef || "");
        return auth.role === "admin" || !warehouseRef || warehouseIds.has(warehouseRef);
      })
      .filter((item) => !overdueOnly || (Number.isFinite(Date.parse(item.dueAt || "")) && Date.parse(item.dueAt) < now && !["completed", "rejected", "cancelled"].includes(item.status)))
      .slice(0, Math.min(200, Number(args.limit) || 50));
    return {
      ok: true,
      complete: cachedHermesPartnerTaskSource.complete !== false,
      updatedAt: cachedHermesPartnerTaskSource.updatedAt,
      tasks,
      evidence: tasks.map((item) => ({ type: "partner_task", id: item.id, label: item.title || item.id, href: "#partner-collaboration", updatedAt: item.updatedAt })),
    };
  },
  compareMovementInventory(args, auth) {
    return movementComparisonPayload(args, auth);
  },
  createStockupDraft(args, auth, idempotencyKey) {
    const context = hermesStockupContext(auth, { viewAll: false });
    const result = stockupCollaborationService.createSpotRequest({ ...args, workflowVersion: 2, submit: false, sourceType: "hermes", sourceRef: "tongzhou-business" }, context, idempotencyKey);
    const request = result?.request || result;
    return {
      ...result,
      evidence: request?.id ? [{ type: "stockup_request", id: request.id, label: request.project || request.title || "备货需求草稿", href: "#stockup", updatedAt: request.updatedAt || request.createdAt }] : [],
    };
  },
  assignException(args, auth, scopes) {
    const assignee = this.resolveAssignee(args.assigneeId);
    if (!assignee) throw Object.assign(new Error("责任人不存在或账号已停用。"), { statusCode: 404, code: "assignee_not_found" });
    const caseItem = hermesIntegrationStore.updateCase(args.caseId, {
      version: args.version,
      status: "investigating",
      assigneeId: assignee.id,
      assigneeName: assignee.displayName || assignee.username,
    }, { id: auth.user.id, name: auth.user.displayName || auth.user.username }, scopes);
    if (!caseItem) throw Object.assign(new Error("异常案例不存在或已超出当前数据范围。"), { statusCode: 404, code: "case_not_found" });
    return {
      ok: true,
      case: caseItem,
    };
  },
  async sendExceptionReminder(args, auth, idempotencyKey, scopes) {
    const item = hermesIntegrationStore.getCase(args.caseId, scopes);
    if (!item) throw Object.assign(new Error("异常案例不存在或超出当前数据范围。"), { statusCode: 404, code: "case_not_found" });
    if (Number(args.version || 0) && Number(args.version) !== item.version) throw Object.assign(new Error("异常案例版本已变化。"), { statusCode: 409, code: "version_conflict" });
    const assignee = (cachedUsers.users || []).find((user) => user.id === item.assigneeId && user.status !== "disabled");
    const mention = normalizeWecomUserId(assignee?.wecomUserId);
    const results = await sendHermesTeamNotification(hermesCaseMarkdown(item, "异常催办"), mention ? [mention] : []);
    hermesIntegrationStore.recordCaseEvent(item.id, "reminded", { idempotencyKey, note: String(args.note || ""), delivery: results }, { id: auth.user.id, name: auth.user.displayName || auth.user.username }, scopes);
    return {
      ok: true,
      caseId: item.id,
      delivered: results.filter((result) => result.ok).length,
      evidence: [{ type: "exception_case", id: item.id, label: item.title, href: item.href || "#hermes-agent", updatedAt: item.updatedAt }],
    };
  },
};

const hermesToolGateway = createHermesToolGateway({
  store: hermesIntegrationStore,
  bridgeSecret: hermesBridgeSecret,
  resolveAuthForUserId: getAuthForUserId,
  providers: hermesToolProviders,
  sendJson,
  appendActionLog,
});

const hermesPartnerDraftApi = createHermesPartnerDraftApi({
  store: hermesIntegrationStore,
  client: hermesPartnerClient,
  bridgeSecret: hermesPartnerBridgeSecret,
  resolveRuntimeConfig: () => hermesModelGateway.runtimeConfig(),
  sendJson,
});

const hermesApi = createHermesApi({
  enabled: hermesAgentEnabled,
  provider: hermesModelProvider,
  model: hermesModel,
  resolveRuntimeConfig: () => hermesModelGateway.runtimeConfig(),
  maxToolCalls: hermesMaxToolCalls,
  runTimeoutMs: hermesRunTimeoutMs,
  approvalTimeoutMs: hermesApprovalTimeoutMs,
  store: hermesIntegrationStore,
  client: hermesClient,
  getAuth,
  parseRequestBody,
  sendJson,
  appendActionLog,
  patrol: hermesPatrol,
  resolveAssignee: (userId) => hermesToolProviders.resolveAssignee(userId),
  reauthenticateAction: reauthenticateHermesAction,
});

if (warehouseConnectionBindingMigration.changed) {
  saveWarehouseConnections();
  pruneWarehouseCaches(warehouseConnectionBindingMigration.changedWarehouseIds);
  console.info(`[warehouse-binding] normalized ${warehouseConnectionBindingMigration.changedCount} stored warehouse connections`);
}

monitorLoop();
const handleFeedback = createFeedbackHandler({
  cacheDir, getAuth, sendJson, parseRequestBody, appendActionLog, cors: corsHeaders(corsAllowedOrigin),
  openbot: { encryptionSecret:integrationCredentialSecret, origin:process.env.PUBLIC_APP_ORIGIN || "https://gyl.tongzhoukuajing.com" },
});
const server = http.createServer((req, res) => {
  const { clientIp } = loginAudit.requestIp(req);
  const audit = { clientIp };
  const clearAudit = () => { audit.clientIp = ""; };
  res.once("finish", clearAudit);
  res.once("close", clearAudit);
  return observeApi(req, res, () => actionLogRequest.run(audit, () => handleRequest(req, res)));
});

async function handleRequest(req, res) {
  let maintenanceRequest = null;
  try {
    res.requestAcceptEncoding = req.headers["accept-encoding"] || "";
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const { clientIp } = loginAudit.requestIp(req);
    if (observeAccess(req, res, url, accessAudit, clientIp)) {
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 403, { ok: false, code: "ip_blocked", message: "当前 IP 已被限制访问，请联系管理员。" });
      return;
    }
    if (url.pathname === "/api/access-gate" && req.method === "GET") {
      res.writeHead(204, { "Cache-Control": "no-store" });
      res.end();
      return;
    }
    if (req.method === "OPTIONS" && url.pathname !== MCP_PATH) {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (url.pathname.startsWith("/api/")) requestTiming.begin(req, res, url.pathname);

    if (isInternalApiPath(url.pathname) && !isInternalApiSourceAllowed(req, internalApiAllowedCidrs)) {
      sendJson(res, 404, { ok: false, code: "not_found", message: "接口不存在。" });
      return;
    }

    maintenanceRequest = systemMaintenanceGate.beginRequest(req.method);
    if (!maintenanceRequest.allowed) {
      res.setHeader("Retry-After", String(maintenanceRequest.retryAfterSeconds || 5));
      sendJson(res, 503, {
        ok: false,
        code: "system_maintenance",
        message: "系统正在创建一致性备份快照，请稍后重试。",
      });
      return;
    }

    if (await hermesModelGateway.handle(req, res, url)) return;
    if (await hermesToolGateway(req, res, url)) return;

    if (url.pathname === MCP_PATH) {
      // Dedicated administrator keys retain their existing audited tool set.
      // Agent keys can only read the same scoped resources as the REST index.
      const key = req.method === "POST" && req.headers.origin === undefined &&
        /^Bearer\s+\S+$/i.test(req.headers.authorization || "") &&
        agentApiKeyStore.authenticate(bearerToken(req));
      if (key && key.scopes.length === 1 && key.scopes[0] === MCP_READ_SCOPE) {
        await openCenterMcp(req, res);
      } else {
        await handleMcp(req, res, {
          index: agentIndexLayer, parseRequestBody, sendJson,
          authorize(request) {
            const auth = getAgentAuth(request);
            return auth.credentialType === "agent_api_key" && hasPermission(auth, "api_access") ? auth : null;
          },
        });
      }
      return;
    }
    // The general Hermes handler deliberately owns every /api/hermes/* path and
    // returns a 404 for unknown routes. Keep the partner configuration handler
    // ahead of it so the admin-only extension remains reachable.
    if (await hermesPartnerConfigApi(req, res, url)) return;
    if (await hermesPartnerDraftApi(req, res, url)) return;
    if (await hermesApi(req, res, url)) return;
    if (url.pathname === "/api/verification-code-center" || url.pathname.startsWith("/api/verification-code-center/")) {
      sendJson(res, 410, { ok: false, code: "verification_code_center_retired", message: "店铺验证码中心已下线。" });
      return;
    }

    // 接口耗时与主线程卡顿统计（管理员）：每个接口的 P50 / P95、最近的慢请求、整库写盘等阻塞。
    if (url.pathname === "/api/system/performance" && ["GET", "DELETE"].includes(req.method)) {
      const auth = getAuth(req);
      if (auth.role !== "admin") {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "仅管理员可查看。" });
        return;
      }
      if (req.method === "DELETE") {
        requestTiming.reset();
        sendJson(res, 200, { ok: true });
        return;
      }
      const diskFreeGb = await availableDiskGb(cacheDir);
      const memory = process.memoryUsage();
      sendJson(res, 200, {
        ok: true,
        scheduler: syncScheduler.status(),
        jdyStorage: await jdy.status().catch(()=>({enabled:jdy.enabled,unavailable:true})),
        dailyReads: { ...dailyReads, pending: dailyPending.size },
        analyticsReads: performanceAnalyticsQueryService.stats(),
        reportEncoding: viewEncoder.stats(),
        comparisonReads: { ...comparisonReads, pending: comparisonPending.size },
        diskFreeGb,
        cpuSeconds: Math.round((process.cpuUsage().user + process.cpuUsage().system) / 1e6),
        node: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: { rss: Math.round(memory.rss / 1048576), heapUsed: Math.round(memory.heapUsed / 1048576), external: Math.round(memory.external / 1048576) },
        persist: persistSchedulerStatus(),
        postgres: storageStatus(),
        storageMonitor: process.env.SUPPLY_STORAGE_CONFIG ? loadJsonCache("/var/lib/tz-supply-storage/health.json") : null,
        ...requestTiming.snapshot({ limit: Number(url.searchParams.get("limit") || 60) }),
      });
      return;
    }

    if (url.pathname === "/api/system-backup/status" && req.method === "GET") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      sendJson(res, 200, systemBackupService.status());
      return;
    }

    if (url.pathname === "/api/system-backup/export" && req.method === "POST") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const payload = await parseRequestBody(req, 32 * 1024);
      reauthenticateAccountPassword(auth, payload.reauthPassword);
      const password = Buffer.from(String(payload.packagePassword || ""), "utf8");
      try {
        if (password.length < 12 || password.length > 1024) {
          sendJson(res, 400, { ok: false, message: "备份包密码需要 12 至 1024 个字节。" });
          return;
        }
        const job = systemBackupService.createExport({ actor: auth.user, password });
        appendActionLog(auth, "创建系统备份", "system_backup", job.id, { jobId: job.id });
        sendJson(res, 202, { ok: true, job });
      } finally {
        password.fill(0);
      }
      return;
    }

    const systemBackupJobMatch = url.pathname.match(/^\/api\/system-backup\/jobs\/([a-f0-9-]{36})(?:\/(download-ticket))?$/);
    if (systemBackupJobMatch && req.method === "GET" && !systemBackupJobMatch[2]) {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const job = systemBackupService.getJob(systemBackupJobMatch[1]);
      if (!job) {
        sendJson(res, 404, { ok: false, message: "备份任务不存在。" });
        return;
      }
      sendJson(res, 200, { ok: true, job });
      return;
    }

    if (systemBackupJobMatch && systemBackupJobMatch[2] === "download-ticket" && req.method === "POST") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const ticket = systemBackupService.createDownloadTicket(systemBackupJobMatch[1], auth.user);
      sendJson(res, 201, { ok: true, ...ticket });
      return;
    }

    if (url.pathname === "/api/system-backup/download" && req.method === "GET") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const download = systemBackupService.consumeDownloadTicket(req.headers["x-backup-download-ticket"], auth.user);
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": download.bytes,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(download.fileName)}`,
        "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
      });
      const stream = createReadStream(download.path);
      stream.on("error", (error) => res.destroy(error));
      res.once("finish", () => {
        try { systemBackupService.markDownloadFinished(download.id); }
        catch (error) { console.error("[system-backup] failed to remove downloaded artifact", error); }
      });
      stream.pipe(res);
      return;
    }

    if (url.pathname === "/api/system-backup/import" && req.method === "POST") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const payload = await parseRequestBody(req, 32 * 1024);
      reauthenticateAccountPassword(auth, payload.reauthPassword);
      const password = Buffer.from(String(payload.packagePassword || ""), "utf8");
      try {
        if (password.length < 12 || password.length > 1024) {
          sendJson(res, 400, { ok: false, message: "备份包密码需要 12 至 1024 个字节。" });
          return;
        }
        const created = systemBackupService.createImport({
          actor: auth.user,
          password,
          fileName: payload.fileName,
          fileSize: payload.fileSize,
          envMode: payload.envMode,
        });
        appendActionLog(auth, "创建系统导入校验", "system_backup", created.job.id, { jobId: created.job.id, envMode: created.job.envMode, fileSize: created.job.fileSize });
        sendJson(res, 201, { ok: true, ...created });
      } finally {
        password.fill(0);
      }
      return;
    }

    const systemBackupImportMatch = url.pathname.match(/^\/api\/system-backup\/import\/([a-f0-9-]{36})\/(file|apply)$/);
    if (systemBackupImportMatch && systemBackupImportMatch[2] === "file" && req.method === "PUT") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const job = await systemBackupService.receiveImportUpload({
        id: systemBackupImportMatch[1],
        token: req.headers["x-backup-upload-token"],
        stream: req,
        contentLength: req.headers["content-length"],
      });
      sendJson(res, 202, { ok: true, job });
      return;
    }

    if (systemBackupImportMatch && systemBackupImportMatch[2] === "apply" && req.method === "POST") {
      const auth = systemBackupAdmin(req, res);
      if (!auth) return;
      const payload = await parseRequestBody(req, 8 * 1024);
      reauthenticateAccountPassword(auth, payload.reauthPassword);
      if (String(payload.confirmation || "").trim() !== "确认恢复") {
        sendJson(res, 400, { ok: false, message: "请输入“确认恢复”后再执行。" });
        return;
      }
      const job = systemBackupService.applyImport({ id: systemBackupImportMatch[1], actor: auth.user });
      appendActionLog(auth, "确认应用系统备份", "system_backup", job.id, { jobId: job.id, envMode: job.envMode });
      sendJson(res, 202, { ok: true, job });
      return;
    }

    if (url.pathname === "/api/agent/stockup-request-drafts" && req.method === "POST") {
      const auth = getAgentAuth(req);
      if (auth.credentialType !== "agent_api_key" || !auth.agentScopes?.includes("stockup_request_draft_create")) {
        sendJson(res, 403, { ok: false, code: "agent_scope_required", message: "当前 Agent API Key 未授权创建备货草稿。" });
        return;
      }
      if (!hasPermission(auth, "stockup_request_create")) {
        sendJson(res, 403, { ok: false, code: "business_permission_required", message: "API Key 所属用户没有创建备货需求的业务权限。" });
        return;
      }
      const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
      if (!idempotencyKey) {
        sendJson(res, 400, { ok: false, code: "idempotency_key_required", message: "Agent 创建草稿必须提供 Idempotency-Key。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const dataScopes = auth.user?.dataScopes || {};
        const context = {
          auth,
          viewAll: false,
          viewCost: false,
          revealSupplier: false,
          countries: Array.isArray(dataScopes.countries) ? dataScopes.countries.map(String).filter(Boolean) : [],
          warehouseIds: Array.isArray(dataScopes.warehouseIds) ? dataScopes.warehouseIds.map(String).filter(Boolean) : [],
          skus: Array.isArray(dataScopes.skus) ? dataScopes.skus.map((value) => String(value).toUpperCase()).filter(Boolean) : [],
        };
        const result = stockupCollaborationService.createSpotRequest({ ...payload, workflowVersion: 2, submit: false, sourceType: "agent", sourceRef: auth.apiKeyId }, context, idempotencyKey);
        appendActionLog(auth, "Agent 创建备货需求草稿", "stockup_collaboration_request", result.requestNo, { requestId: result.requestId, apiKeyId: auth.apiKeyId, idempotentReplay: Boolean(result.idempotentReplay) });
        sendJson(res, result.idempotentReplay ? 200 : 201, result);
      } catch (error) {
        sendJson(res, Number(error?.statusCode || 400), { ok: false, code: error?.code || "agent_stockup_draft_error", message: error?.message || "创建备货草稿失败。" });
      }
      return;
    }

    if (url.pathname === "/api/agent/warehouse-liability-settlements" && req.method === "POST") {
      const auth = getAgentAuth(req);
      if (auth.credentialType !== "agent_api_key" || !auth.agentScopes?.includes(WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE) ||
        !hasPermission(auth, "api_access") || !canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, code: "agent_settlement_permission_required", message: "当前 API Key 缺少核销授权或账号没有费用核销权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req, 128 * 1024);
        if (!payload || Array.isArray(payload) || typeof payload !== "object" ||
          typeof payload.dryRun !== "boolean") throw new Error("请明确 dryRun 为 true（预检）或 false（确认）。");
        const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
        const result = afterSalesService.agentSettlementBatch(payload, auth.user, warehouseCollaborationDataScopes(auth), idempotencyKey);
        if (!result.dryRun && !result.idempotentReplay) {
          appendActionLog(auth, "Agent 确认仓库责任费用核销", "warehouse_liability_settlement", result.batch.id, {
            apiKeyId: auth.apiKeyId, warehouseId: result.batch.warehouseId,
            amountCny: result.batch.totalAmountCny, lineCount: result.batch.lines.length, method: result.batch.method,
          });
        }
        sendJson(res, result.dryRun || result.idempotentReplay ? 200 : 201, result);
      } catch (error) {
        sendJson(res, Number(error?.statusCode || 400), { ok: false, message: error?.message || "核销请求失败。" });
      }
      return;
    }

    if (await stockupPackingDraftApi(req, res, url)) return;
    if (await agentIndexLayer.handle(req, res, url)) return;

    if (await containerLoadingApi(req, res, url)) return;
    if (await stockupCollaborationApi(req, res, url)) return;
    if (await jiandaoyunDomesticInventoryApi(req, res, url)) return;
    if (await jiandaoyunDomesticInventoryOutboundApi(req, res, url)) return;
    if (await domesticInventoryApi(req, res, url)) return;
    if (await mobileAdminApi(req, res, url)) return;
    if (await collaborationBridgeApi(req, res, url)) return;
    if (await businessChainApi(req, res, url)) return;
    if (await productLaunchApi(req, res, url)) return;
    if (await catalogShareApi(req, res, url)) return;

    // Keep old bookmarks on the same report as the main navigation.
    if (req.method === "GET" && ["/api/shop-daily-report/tiktok-review","/api/shop-daily-report/tiktok-daily"].includes(url.pathname)) {
      // Older clients embed the legacy page during a rolling release.
      if(req.headers["sec-fetch-dest"]==="iframe"){sendTikTokReviewPage(res);return;}
      const query=new URLSearchParams();
      for(const k of ["day","shopKey"])if(url.searchParams.has(k))query.set(k,url.searchParams.get(k));
      res.writeHead(302,{Location:"/#tiktok-daily"+(query.toString()?"?"+query:""),"Cache-Control":"no-store"});
      res.end();
      return;
    }

    if (url.pathname.startsWith(catalogImagePrefix)) {
      catalogPrivateHeaders(res);
      if (url.pathname === catalogImagePrefix + "logout" && req.method === "POST") {
        writeCatalogImageCookie(res, null);
        sendJson(res, 200, { ok: true });
        return;
      }
      const auth = catalogImageAuth(req);
      if (!auth.user) { sendJson(res, 401, { ok: false, message: "查看产品图片需要登录。" }); return; }
      const key = url.pathname.slice(catalogImagePrefix.length);
      const image = /^[a-f0-9]{32}$/.test(key) && ["GET", "HEAD"].includes(req.method) ? findCatalogImage(auth, key) : "";
      if (!image || !await privateCatalogImages.servePrivate(req, res, image, () => findCatalogImage(catalogImageAuth(req), key) === image)) {
        sendJson(res, 404, { ok: false, message: "未找到授权的产品图片。" });
      }
      return;
    }

    // The private file capability stays in the fragment. Neither Nginx nor access logs see it in the URL.
    if (url.pathname === "/api/after-sales/openbot/attachment" && req.method === "GET") {
      const nonce = randomBytes(16).toString("hex");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy": "default-src 'none'; script-src 'nonce-" + nonce + "'; base-uri 'none'; connect-src 'self'; frame-ancestors 'none'",
      });
      res.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>同舟售后凭证</title><main><h2>同舟售后凭证</h2><p>仅供本单处理仓库使用，请勿转发。链接自发送准备起 24 小时内有效。</p>
        <button id="save">下载原文件</button><p id="hint">若微信无法下载，请使用浏览器打开原链接。</p></main>
        <script nonce="${nonce}">
        const grant=location.hash.slice(1),button=document.getElementById("save"),hint=document.getElementById("hint");
        button.onclick=async()=>{button.disabled=true;hint.textContent="正在获取文件…";try {
          const r=await fetch("/api/after-sales/openbot/download",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({grant}),credentials:"omit",redirect:"error"});
          if(!r.ok)throw Error();
          const a=document.createElement("a");a.href=URL.createObjectURL(await r.blob());
          a.download=r.headers.get("X-File-Name")||"attachment";document.body.append(a);a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(a.href),60000);hint.textContent="如未下载，请在浏览器中打开原链接。";
        } catch {hint.textContent="链接无效、已过期或文件不可用，请联系运营。";}finally{button.disabled=false;}};
        </script></html>`);
      return;
    }
    if (url.pathname === "/api/after-sales/openbot/download" && req.method === "POST") {
      res.setHeader("Cache-Control", "private, no-store");
      try {
        const { grant } = await parseRequestBody(req, 1024);
        const file = afterSalesBot.download(grant);
        res.writeHead(200, {
          "Content-Disposition": 'attachment; filename="' + file.name + '"', "Content-Type": "application/octet-stream",
          "Content-Length": file.size, "X-File-Name": file.name, "X-Content-Type-Options": "nosniff",
        });
        createReadStream(file.path).on("error", () => res.destroy()).pipe(res);
      } catch {
        sendJson(res, 404, { ok: false, message: "文件链接无效或已过期。" });
      }
      return;
    }
    if (url.pathname === "/api/after-sales/openbot/worker" && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, private");
      try {
        const body = await parseRequestBody(req, 16384);
        const result = afterSalesBot.call(body, req.headers["x-tongzhou-signature"]);
        if (result.file) {
          const { path, upload } = result.file;
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Content-Length", upload.size);
          res.setHeader("Content-Disposition", "attachment");
          res.setHeader("X-Content-Type-Options", "nosniff");
          createReadStream(path).on("error", () => res.destroy()).pipe(res);
        } else sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, error instanceof OpenBotError ? error.status : 400, {
          ok: false, message: error instanceof OpenBotError ? error.message : "售后回执无法处理，请核对订单进度。",
        });
      }
      return;
    }
    if (url.pathname === "/api/after-sales/openbot/status" && req.method === "GET") {
      const auth = getAuth(req);
      if (!auth.user || auth.user.role !== "admin" || !canManage(auth)) {
        sendJson(res, 403, { ok: false, message: "无权查看推送状态。" });
      } else sendJson(res, 200, { ok: true, ...afterSalesBot.status() });
      return;
    }
    // The OpenBot download is authenticated by a time-limited per-file capability.
    if (url.pathname === "/api/feedback/openbot/file" && req.method === "GET") {
      await handleFeedback(req,res,url);
      return;
    }
    if ((url.pathname.startsWith("/api/") || url.pathname.startsWith("/ai-videos/")) &&
        !anonymousApi.has(req.method + " " + url.pathname) && !getAuth(req).user && !hasSeparateApiCredential(req, url.pathname)) {
      catalogPrivateHeaders(res);
      sendJson(res, 401, { ok: false, code: "authentication_required", message: "请先登录中台。" });
      return;
    }

    if (url.pathname === "/api/feedback" || url.pathname.startsWith("/api/feedback/")) {
      await handleFeedback(req, res, url);
      return;
    }
    if (url.pathname === "/api/release-notes" && req.method === "GET") {
      res.setHeader("Cache-Control", "private, no-store");
      sendJson(res, 200, { ok:true, notes:await readReleaseNotes() });
      return;
    }

    if (url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (url.pathname === "/api/admin/health-details" && req.method === "GET") {
      if (getAuth(req).role !== "admin") { sendJson(res, 403, { ok: false, message: "仅管理员可查看诊断。" }); return; }
      catalogPrivateHeaders(res);
      sendJson(res, 200, {
        ok: true,
        source: cachedProducts.source,
        hasJdyCredentials: hasJdyCredentials(),
        productBaseForm: "6694ed87e77ca045d563d581 / 6756bedd6e3c85a3ea67d375",
        catalogForm: "6694ed87e77ca045d563d581 / 67f3d481b3fa6711aab2588f",
        qualificationForm: "6694ed87e77ca045d563d581 / 68ee195f8074d5854a7ebfb1",
        assetForm: "6694ed87e77ca045d563d581 / 68672aabdfae6388ba2e3ab5",
        warehouseInfoForm: "6694ed87e77ca045d563d581 / 6a2a8d48c3e061cc82bb27b7",
        outsourcingOrderForm: "67bc8e21da0d14f9f67224a5 / 67ce5652fb7c0d1442ddd88b",
        autoSyncIntervalMs,
        autoSyncIntervalMinutes: autoSyncIntervalMs ? Math.round(autoSyncIntervalMs / 60000) : 0,
        lastAutoSyncAt,
        scheduler: {
          enabled: syncScheduler.status().enabled,
          heartbeatMs: syncSchedulerHeartbeatMs,
          counts: syncScheduler.status().counts,
        },
      });
      return;
    }

    if (url.pathname === "/api/sync-scheduler" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "dashboard")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有同步状态查看权限。" });
        return;
      }
      sendJson(res, 200, { ok: true, ...syncScheduler.status() });
      return;
    }

    if (url.pathname === "/api/dashboard-summary/profit-risk" && req.method === "GET") {
      const auth = getAuth(req);
      if (!["dashboard", "performance_analysis", "performance_revenue", "performance_cost", "performance_profit"]
        .every(permission => hasPermission(auth, permission))) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看利润风险的权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ok: true, ...await scopedProfitSnapshot(auth) });
      return;
    }

    if (url.pathname === "/api/dashboard-summary" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "dashboard")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有经营总览权限。" });
        return;
      }
      let summary;
      try { summary = await readDashboard(auth); }
      catch (error) {
        if (error.statusCode !== 409) throw error;
        summary = await readDashboard(auth);
      }
      const response = url.searchParams.get("view") === "overview" ? compactDashboard(summary) : summary;
      sendJson(res, 200, { ...response, user: publicAccessUser(auth.user) });
      return;
    }

    if (url.pathname === "/api/review-center" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessReviewCenter(auth)) {
        sendJson(res, 403, { ok: false, message: "复盘中心仅管理员可访问。" });
        return;
      }
      const afterSales = afterSalesService.list().tickets;
      const warehouseTickets = warehouseTicketService.list().tickets;
      const shopDirectory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      sendJson(res, 200, buildReviewCenterPayload({
        from: url.searchParams.get("from"),
        to: url.searchParams.get("to"),
        actionLogs: [...cachedActionLog.entries, ...loginAudit.reviewEntries()],
        afterSalesTickets: afterSales,
        warehouseTickets,
        outboundOrders: cachedOrdersSync.orders,
        shopDirectory,
        products: [...(cachedProducts.catalog || []), ...(cachedProducts.productBase || [])],
        actionLogLimit: 5000,
      }));
      return;
    }

    if ((url.pathname.startsWith("/api/ai/videos/") || url.pathname.startsWith("/ai-videos/")) && req.method === "GET") {
      catalogPrivateHeaders(res);
      if (!canUseTongzhouAi(catalogImageAuth(req))) { sendJson(res, 403, { ok: false, message: "当前账号没有访问生成视频的权限。" }); return; }
      const fileName = basename(decodeURIComponent(url.pathname.replace(/^\/(?:api\/ai\/videos|ai-videos)\//, "")));
      if (!/^[a-f0-9]{24}\.(mp4|webm|mov|m4v)$/i.test(fileName)) {
        sendJson(res, 400, { ok: false, message: "Invalid video file name." });
        return;
      }
      const filePath = resolve(aiVideoPublicDir, fileName);
      if (!existsSync(filePath)) {
        sendJson(res, 404, { ok: false, message: "Video not found." });
        return;
      }
      const stat = statSync(filePath);
      const range = req.headers.range;
      if (range) {
        const match = String(range).match(/bytes=(\d*)-(\d*)/);
        const start = match?.[1] ? Number(match[1]) : 0;
        const end = match?.[2] ? Number(match[2]) : stat.size - 1;
        if (start >= stat.size || end >= stat.size || start > end) {
          res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          "Content-Type": videoMimeFromExtension(fileName),
          "Content-Length": end - start + 1,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": "private, no-store",
          "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        });
        createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        "Content-Type": videoMimeFromExtension(fileName),
        "Content-Length": stat.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      });
      createReadStream(filePath).pipe(res);
      return;
    }

    if (url.pathname === "/api/me" && req.method === "GET") {
      const { user } = getAuth(req);
      catalogPrivateHeaders(res);
      writeCatalogImageCookie(res, user);
      sendJson(res, 200, {
        ok: true, user: workbenchUser(user),
        reportWatermarkEnabled: Boolean(user && cachedUsers.systemPreferences.reportWatermarkEnabled),
      });
      return;
    }

    if (url.pathname === "/api/settings/report-watermark" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (auth.role !== "admin" || !hasPermission(auth, "users")) {
        sendJson(res, 403, { ok: false, message: "设置报表水印需要管理员权限。" });
        return;
      }
      const input = await parseRequestBody(req, 4096);
      if (typeof input?.enabled !== "boolean") {
        sendJson(res, 400, { ok: false, message: "报表水印开关必须是布尔值。" });
        return;
      }
      const previous = cachedUsers.systemPreferences.reportWatermarkEnabled;
      if (previous !== input.enabled) {
        const systemPreferences = { ...cachedUsers.systemPreferences, reportWatermarkEnabled: input.enabled };
        saveUsersCache({ systemPreferences });
        cachedUsers.systemPreferences = systemPreferences;
        appendActionLog(auth, "设置报表水印", "system", "关键报表", { enabled: input.enabled });
      }
      sendJson(res, 200, { ok: true, enabled: input.enabled });
      return;
    }

    const draftMatch = url.pathname.match(/^\/api\/me\/drafts\/(launch|demand)$/);
    if (draftMatch && ["GET","PUT"].includes(req.method)) {
      const auth = getAuth(req);
      const kind = draftMatch[1];
      const allowed = kind === "launch"
        ? hasPermission(auth, "product_launch_submit") || hasPermission(auth, "product_launch_manage")
        : hasPermission(auth, "stockup_workflow_manage");
      if (auth.role === "guest" || !auth.user?.id || !allowed) {
        sendJson(res, auth.role === "guest" ? 401 : 403, {ok:false,message:"无操作此草稿的权限。"});
        return;
      }
      res.setHeader("Cache-Control","private, no-store");
      const input = req.method === "PUT" ? await parseRequestBody(req, 98304) : undefined;
      if (req.method === "PUT" && input?.userId !== auth.user.id) {
        sendJson(res,409,{ok:false,message:"登录账号已变化，请重新打开草稿。"});
        return;
      }
      try {
        sendJson(res,200,{ok:true,...await jdy.draft(auth.user.id,kind,input)});
      } catch (err) {
        sendJson(res,err.statusCode || 503,{ok:false,message:err.statusCode ? err.message : "暂时无法同步草稿。"});
      }
      return;
    }

    if (url.pathname === "/api/me/preferences" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (auth.role === "guest" || !auth.user?.id) {
        sendJson(res, 401, { ok: false, message: "保存界面语言需要先登录。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const requestedLocale = String(payload.locale || "").trim();
      if (!/^(?:zh(?:[-_]cn)?|en(?:[-_](?:us|gb))?|id(?:[-_]id)?|in(?:[-_]id)?)$/i.test(requestedLocale)) {
        sendJson(res, 400, { ok: false, message: "暂时只支持中文、英文和印尼语。" });
        return;
      }
      const locale = normalizeUiLocale(requestedLocale);

      let user;
      if (auth.user.id === directAuth.user.id && auth.user.username === directAuth.user.username) {
        cachedUsers.systemPreferences = { ...(cachedUsers.systemPreferences || {}), locale };
        directAuth.user.locale = locale;
        user = directAuth.user;
      } else {
        user = (cachedUsers.users || []).find((item) => item.id === auth.user.id);
        if (!user || user.status === "disabled") {
          sendJson(res, 401, { ok: false, message: "当前账号已失效，请重新登录。" });
          return;
        }
        user.locale = locale;
        user.updatedAt = new Date().toISOString();
        cachedUsers.syncedAt = user.updatedAt;
      }

      saveUsersCache();
      appendActionLog(auth, "切换界面语言", "user_preference", user.displayName || user.username, {
        userId: user.id,
        locale,
      });
      sendJson(res, 200, { ok: true, user: publicAccessUser(user) });
      return;
    }

    if (url.pathname === "/api/agent-keys" && req.method === "GET") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (auth.role === "guest" || !auth.user?.id || !hasPermission(auth, "api_access")) {
        sendJson(res, 401, { ok: false, message: "查看 Agent API Key 需要先登录。" });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        scope: "agent:read",
        availableScopes: [
          ...AGENT_API_KEY_SCOPES.filter((scope) =>
            scope !== WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE || canAccessWarehouseLiabilitySettlements(auth)),
          ...(auth.role === "admin" ? [MCP_READ_SCOPE] : []),
        ],
        maxActiveKeys: auth.role === "admin" ? null : MAX_ACTIVE_KEYS_PER_USER,
        mcpResources: mcpResources(agentIndexLayer, auth),
        keys: agentApiKeyStore.listForUser(auth.user.id),
      });
      return;
    }

    if (url.pathname === "/api/agent-keys" && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (auth.role === "guest" || !auth.user?.id || !hasPermission(auth, "api_access")) {
        sendJson(res, 401, { ok: false, message: "创建 Agent API Key 需要先登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      if (Array.isArray(payload.scopes) && payload.scopes.includes(MCP_READ_SCOPE) && auth.role !== "admin") {
        sendJson(res, 403, { ok: false, message: "只有管理员可以创建 MCP 专用密钥。" });
        return;
      }
      if (Array.isArray(payload.scopes) && payload.scopes.includes(WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE) &&
        !canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有费用核销权限。" });
        return;
      }
      let created;
      try {
        created = agentApiKeyStore.create({
          userId: auth.user.id,
          name: payload.name,
          unlimited: auth.role === "admin",
          expiresInDays: payload.expiresInDays,
          scopes: Array.isArray(payload.scopes) ? payload.scopes : ["agent:read"],
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error.message || "创建 Agent API Key 失败。" });
        return;
      }
      appendActionLog(auth, "创建 Agent API Key", "agent_api_key", created.key.name, {
        keyId: created.key.id,
        keyPrefix: created.key.keyPrefix,
        expiresAt: created.key.expiresAt,
        scope: created.key.scope,
      });
      sendJson(res, 201, {
        ok: true,
        apiKey: created.apiKey,
        key: created.key,
        message: created.key.canReveal ? "MCP 密钥已创建，可在列表中验证密码后查看。" : "请立即复制此 API Key；关闭后无法再次查看完整内容。",
      });
      return;
    }

    const mcpKeySecretMatch = url.pathname.match(/^\/api\/agent-keys\/(ak_[A-Za-z0-9_-]+)\/secret$/);
    if (mcpKeySecretMatch && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (auth.role !== "admin" || !auth.user?.id || !hasPermission(auth, "api_access")) {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "请使用管理员账户登录后查看 MCP 密钥。" });
        return;
      }
      let payload;
      try {
        payload = await parseRequestBody(req, 4096);
      } catch (error) {
        sendJson(res, error.statusCode === 413 ? 413 : 400, { ok: false, message: "无法读取密钥验证请求。" });
        return;
      }
      if (typeof payload?.reauthPassword !== "string" || !payload.reauthPassword) {
        sendJson(res, 400, { ok: false, message: "请输入当前管理员密码。" });
        return;
      }
      const id = mcpKeySecretMatch[1];
      reauthenticateAccountPassword(auth, payload.reauthPassword);
      const result = agentApiKeyStore.accessMcpSecret({ userId: auth.user.id, id, existingApiKey: payload.existingApiKey });
      const failures = {
        not_found: [404, "MCP 密钥不存在。"],
        inactive: [409, "密钥已过期或撤销。"],
        legacy: [409, "此密钥仅保存了哈希。可从客户端复制原密钥后收录。"],
        mismatch: [400, "输入的原密钥与此记录不匹配。"],
        unavailable: [503, "暂时无法解密。若仍持有原密钥，可重新收录。"],
      };
      if (result.status !== "ok") {
        const [status, message] = failures[result.status];
        sendJson(res, status, { ok: false, message });
        return;
      }
      appendActionLog(auth, payload.existingApiKey === undefined ? "查看 MCP 密钥" : "收录 MCP 密钥", "agent_api_key", result.key.name, { keyId: id });
      sendJson(res, 200, { ok: true, apiKey: result.apiKey, key: result.key });
      return;
    }

    if (url.pathname === "/api/miaoshou" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canViewMiaoshouWorkspace(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手连接配置或自动运单权限。" });
        return;
      }
      sendJson(res, 200, miaoshouAutomation.publicPayload());
      return;
    }

    if (url.pathname === "/api/miaoshou/order-aliases/match" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAlias(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手订单别名匹配权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const result = await miaoshouOrderAliasMatcher.match({ orderNumbers: payload.orderNumbers });
        appendActionLog(auth, "匹配妙手订单店铺别名", "miaoshou_order_alias", `${result.counts.total} 个平台订单号`, {
          matched: result.counts.matched,
          unmatched: result.counts.unmatched,
          needsReview: result.counts.needsReview,
          cacheHits: result.counts.cacheHits,
          liveHits: result.counts.liveHits,
          queryComplete: result.queryComplete,
        });
        sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "订单店铺别名匹配失败。" });
      }
      return;
    }

    if (url.pathname === "/api/miaoshou/order-aliases/jobs" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAlias(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手订单别名匹配权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const job = miaoshouOrderAliasJobs.create(payload, auth.user);
        appendActionLog(auth, "创建订单店铺别名后台任务", "miaoshou_order_alias_job", job.id, {
          sourceName: job.sourceName,
          rowCount: job.rowCount,
          orderCount: job.total,
        });
        sendJson(res, 202, { ok: true, job });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "创建订单店铺别名任务失败。" });
      }
      return;
    }

    if (url.pathname === "/api/miaoshou/order-aliases/jobs" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAlias(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手订单别名匹配权限。" });
        return;
      }
      sendJson(res, 200, miaoshouOrderAliasJobs.list(auth.user.id));
      return;
    }

    const aliasJobMatch = url.pathname.match(/^\/api\/miaoshou\/order-aliases\/jobs\/([^/]+)(?:\/(download))?$/);
    if (aliasJobMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAlias(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手订单别名匹配权限。" });
        return;
      }
      const jobId = decodeURIComponent(aliasJobMatch[1]);
      try {
        if (aliasJobMatch[2] === "download") {
          const file = miaoshouOrderAliasJobs.download(jobId, auth.user.id);
          if (!file) {
            sendJson(res, 404, { ok: false, message: "任务不存在或无权访问。" });
            return;
          }
          const content = Buffer.from(file.content, "utf8");
          res.writeHead(200, {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Length": content.length,
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
            "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
          });
          res.end(content);
          return;
        }
        const detail = miaoshouOrderAliasJobs.detail(jobId, auth.user.id);
        if (!detail) {
          sendJson(res, 404, { ok: false, message: "任务不存在或无权访问。" });
          return;
        }
        sendJson(res, 200, detail);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "读取订单店铺别名任务失败。" });
      }
      return;
    }

    if (req.method === "GET" && ["/api/overseas-inventory-reconciliation/monthly", "/api/overseas-inventory-reconciliation/monthly/details", "/api/overseas-inventory-reconciliation/monthly/export"].includes(url.pathname)) {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_reconciliation")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有海外仓库存对账查看权限。" });
        return;
      }
      const input = Object.fromEntries(url.searchParams);
      try {
        if (url.pathname.endsWith("/monthly")) {
          const { data, snapshot, warehouses } = monthlyConsumptionPayload(auth, input);
          const { shipments, returns, exceptions, inbounds = [], ...summary } = data;
          sendJson(res, 200, { ok: true, ...summary, snapshot, warehouses, detailCounts: { shipments: shipments.length, returns: returns.length, exceptions: exceptions.length, inbounds: inbounds.length } });
          return;
        }
        const entry = monthlyConsumptionSnapshots.get(input.snapshot);
        if (!entry || entry.access !== monthlyConsumptionAccess(auth) || Date.now() - entry.createdAt > monthlyConsumptionSnapshotTtl) {
          sendJson(res, 409, { ok: false, message: "月报已过期，请刷新后查看明细或导出。" });
          return;
        }
        if (url.pathname.endsWith("/export")) {
          if (input.part !== undefined && !/^(0|[1-9][0-9]{0,5})$/.test(input.part)) throw new Error("无效的 Excel 文件分段。");
          entry.exportBytes ??= exportMonthlyConsumption(entry.data).catch((error) => {
            entry.exportBytes = null;
            throw error;
          });
          const bytes = await entry.exportBytes;
          if (input.part !== undefined) {
            sendJson(res, 200, { ok: true, ...monthlyConsumptionExportPart(bytes, Number(input.part)) });
            return;
          }
          const filename = "海外仓月报_" + entry.data.period.month + "_" + (entry.data.mode === "shipment" ? "发货追踪" : "仓库动作") + ".xlsx";
          res.writeHead(200, {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Length": bytes.byteLength,
            "Cache-Control": "private, no-store, no-transform",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(filename),
            "Access-Control-Allow-Origin": corsAllowedOrigin,
          });
          res.end(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
          return;
        }
        const kind = input.kind || "returns";
        if (!["shipments", "returns", "exceptions", "inbounds"].includes(kind)) throw new Error("请选择有效的明细类型。");
        const metric = String(input.metric || "");
        const validMetrics = ["shipped", "otherOutbound", "received", "restocked", "scrapped", "awaitingReceipt", "awaitingDisposition"];
        if (metric && !validMetrics.includes(metric)) throw new Error("请选择有效的统计指标。");
        const page = Math.max(1, Math.trunc(Number(input.page)) || 1);
        const pageSize = 50;
        const rows = (entry.data[kind] || []).filter((row) =>
          (!input.warehouseId || row.warehouseId === input.warehouseId) && (!input.sku || row.sku === input.sku) &&
          (!metric || (kind === "shipments" ? row.kind === metric : Number(row[metric]) > 0)));
        sendJson(res, 200, { ok: true, rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "海外仓月报读取失败。" });
      }
      return;
    }

    if (url.pathname === "/api/overseas-inventory-reconciliation" && req.method === "GET") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_reconciliation")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有海外仓库存对账查看权限。" });
        return;
      }
      try {
        const { view, ...filters } = Object.fromEntries(url.searchParams.entries());
        const result = await overseasReconciliationPayload(auth, filters);
        if (view === "quality") {
          const warehouses = result.warehouses.filter(row => !filters.warehouseId || row.warehouseId === filters.warehouseId);
          const items = [];
          let count = 0;
          for (const warehouse of warehouses) {
            count += warehouse.anomalySkuCount;
            // Each warehouse already sorts its SKU rows by absolute variance.
            let included = 0;
            for (const row of warehouse.skuRows) {
              if (row.differenceTone === "balanced") continue;
              const { warehouseName, sku, actualInventoryQty, theoreticalInventoryQty, varianceQty } = row;
              items.push({ warehouseName, sku, actualInventoryQty, theoreticalInventoryQty, varianceQty });
              if (++included === 20) break;
            }
          }
          items.sort((a, b) => Math.abs(b.varianceQty) - Math.abs(a.varianceQty));
          sendJson(res, 200, { ok: true, from: result.ranges.current.from, to: result.ranges.current.to,
            complete: result.dataWindow.complete, count, warehouses: warehouses.length, items: items.slice(0, 20) });
        } else sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "海外仓库存对账读取失败。" });
      }
      return;
    }

    if (url.pathname === "/api/overseas-inventory-reconciliation/refresh" && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_reconciliation") || !hasPermission(auth, "inventory_sync_run") || !canQueryWarehouseReturns(auth)) {
        sendJson(res, 403, { ok: false, message: "同步退货事实需要海外仓库存对账、库存同步和 WMS 退货查询权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const result = await refreshOverseasReconciliationReturns(auth, payload);
        appendActionLog(auth, "同步海外仓退货事实", "overseas_inventory_reconciliation", `${result.ranges.current.from}_${result.ranges.current.to}`, {
          from: result.ranges.previous.from,
          to: result.ranges.current.to,
          returnFacts: result.returnFacts.length,
          warehouses: result.warehouses.length,
        });
        sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, warehouseReturnQueryErrorStatus(error), { ok: false, code: error?.code || "refresh_failed", message: error?.message || "海外仓退货事实同步失败。" });
      }
      return;
    }

    const reconciliationClaimMatch = url.pathname.match(/^\/api\/overseas-inventory-reconciliation\/returns\/([^/]+)\/claim$/);
    if (reconciliationClaimMatch && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_reconciliation") || !hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "认领退货需要库存对账查看和售后运营填报权限。" });
        return;
      }
      try {
        const factId = decodeURIComponent(reconciliationClaimMatch[1]);
        const order = reconciliationReturnFactExists(factId);
        const allowedWarehouseIds = new Set(overseasReconciliationWarehouses(auth).map((item) => item.id));
        if (!order || !allowedWarehouseIds.has(String(order.warehouseId || ""))) {
          sendJson(res, 404, { ok: false, message: "待认领退货不存在或不在当前数据范围内。" });
          return;
        }
        const claim = {
          ownerId: String(auth.user?.id || auth.user?.username || "").trim(),
          ownerName: String(auth.user?.displayName || auth.user?.username || "运营").trim(),
          claimedAt: new Date().toISOString(),
        };
        cachedOverseasInventoryReconciliation = {
          ...cachedOverseasInventoryReconciliation,
          claims: { ...(cachedOverseasInventoryReconciliation.claims || {}), [factId]: claim },
        };
        saveJsonCache(overseasInventoryReconciliationCachePath, cachedOverseasInventoryReconciliation);
        invalidateDerivedResponses();
        appendActionLog(auth, "认领海外仓退货", "overseas_return_fact", factId, {
          warehouseId: order.warehouseId,
          returnOrderNumber: order.returnOrderNumber,
        });
        sendJson(res, 200, { ok: true, factId, claim });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "退货认领失败。" });
      }
      return;
    }

    if (url.pathname === "/api/warehouse-returns/query" && req.method === "POST") {
      res.setHeader("Cache-Control", "no-store, max-age=0");
      const auth = getAuth(req);
      if (!canQueryWarehouseReturns(auth)) {
        sendJson(res, 403, { ok: false, code: "forbidden", message: "当前账号没有WMS退货查询权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const query = String(payload.query || "").trim();
        const queryType = ["platform_order", "return_order", "tracking"].includes(payload.queryType)
          ? payload.queryType
          : "platform_order";
        if (!query) throw new WarehouseReturnQueryError("invalid_input", "请输入平台原订单号、WMS退货单号或退货物流单号。");
        if (query.length > 160) throw new WarehouseReturnQueryError("invalid_input", "查询编号过长，请检查后重试。");
        const requestedDateRange = validateWarehouseReturnDateRange(payload);
        const context = warehouseReturnLookupContext({ ...payload, query, queryType }, auth);
        const automaticDateRange = queryType === "platform_order" && !requestedDateRange.dateFrom
          ? automaticPlatformReturnDateRange(context.lookupDates)
          : null;
        const dateRange = automaticDateRange || requestedDateRange;
        const dateRangeMode = automaticDateRange ? "automatic" : requestedDateRange.dateFrom ? "manual" : "none";
        if (!context.options.length) throw new WarehouseReturnQueryError("unconfigured", "当前账号没有可查询的WMS仓库。");
        if (!context.warehouseId) {
          const requiredFields = queryType === "tracking" ? ["warehouseId", "dateRange"] : ["warehouseId"];
          sendJson(res, 200, {
            ok: true,
            needsInput: true,
            complete: false,
            requiredFields,
            message: queryType === "platform_order"
              ? "暂时无法从现有订单资料确定处理仓库，请选择仓库后继续查询。"
              : queryType === "tracking"
                ? "请选择需要查询的仓库和退货时间范围，系统不会自动扫描全部仓库。"
                : "请选择需要查询的仓库，系统不会自动扫描全部仓库。",
            queriedAt: new Date().toISOString(),
            query: { value: query, type: queryType, warehouseId: "", ...dateRange, dateRangeMode },
            warehouseOptions: context.options,
            source: null,
            orders: [],
          });
          return;
        }
        const warehouse = warehouseConnections.find((connection) => connection.id === context.warehouseId);
        const publicWarehouse = context.options.find((option) => option.id === context.warehouseId);
        if (!warehouse || !publicWarehouse) throw new WarehouseReturnQueryError("forbidden", "所选仓库不存在或不在当前账号的数据范围内。");

        const actorKey = String(auth.user?.id || auth.user?.username || "anonymous");
        const previousQuery = activeWarehouseReturnQueries.get(actorKey);
        if (previousQuery) previousQuery.controller.abort();
        const controller = new AbortController();
        const activeQuery = { controller, startedAt: Date.now(), deadlineReached: false };
        activeWarehouseReturnQueries.set(actorKey, activeQuery);
        const deadline = setTimeout(() => {
          activeQuery.deadlineReached = true;
          controller.abort();
        }, warehouseReturnQueryTimeoutMs);
        const cancelOnDisconnect = () => {
          if (!res.writableEnded) controller.abort();
        };
        req.once("aborted", cancelOnDisconnect);
        res.once("close", cancelOnDisconnect);
        try {
          const result = await queryWarehouseReturns(effectiveWarehouseReturnConnection(warehouse), {
            query,
            queryType,
            warehouseId: warehouse.id,
            dateFrom: dateRange.dateFrom,
            dateTo: dateRange.dateTo,
            lookupAliases: context.lookupAliases,
          }, {
            signal: controller.signal,
            timeoutMs: Math.min(25_000, warehouseReturnQueryTimeoutMs),
            maxPages: warehouseReturnQueryMaxPages,
          });
          if (result.needsDateRange) {
            sendJson(res, 200, {
              ok: true,
              needsInput: true,
              complete: false,
              requiredFields: ["dateRange"],
              message: `${publicWarehouse.name}无法仅凭当前编号完成精确查询，请补充退货发生时间（单次最多90天）。`,
              queriedAt: new Date().toISOString(),
              query: { value: query, type: queryType, warehouseId: warehouse.id, ...dateRange, dateRangeMode },
              warehouseOptions: context.options,
              source: publicWarehouse,
              orders: [],
            });
            return;
          }
          const orders = enrichWarehouseReturnOrders(result.orders, auth);
          const complete = Boolean(result.complete);
          const message = orders.length && complete
            ? `已从${publicWarehouse.name}查询到 ${orders.length} 张退货单。`
            : orders.length
              ? `已找到退货主单，但${publicWarehouse.name}未能完整返回商品处理明细，请稍后重新查询。`
            : complete
              ? `已完整查询${publicWarehouse.name}的当前条件，没有找到匹配的退货记录。`
              : `查询达到安全页数上限，当前范围内尚未找到匹配记录；这不代表仓库一定没有退货。`;
          sendJson(res, 200, {
            ok: true,
            needsInput: false,
            complete,
            requiredFields: [],
            message,
            queriedAt: new Date().toISOString(),
            query: { value: query, type: queryType, warehouseId: warehouse.id, ...dateRange, dateRangeMode },
            warehouseOptions: context.options,
            source: publicWarehouse,
            method: result.method,
            pagesRead: result.pagesRead,
            orders,
          });
        } catch (error) {
          if (activeQuery.deadlineReached) throw new WarehouseReturnQueryError("timeout", "WMS查询超过45秒，本次查询未完成，请缩小时间范围后重试。");
          throw error;
        } finally {
          clearTimeout(deadline);
          req.off("aborted", cancelOnDisconnect);
          res.off("close", cancelOnDisconnect);
          if (activeWarehouseReturnQueries.get(actorKey) === activeQuery) activeWarehouseReturnQueries.delete(actorKey);
        }
      } catch (error) {
        const normalizedError = error instanceof WarehouseReturnQueryError
          ? error
          : new WarehouseReturnQueryError("provider_error", error?.message || "WMS退货查询失败。");
        sendJson(res, warehouseReturnQueryErrorStatus(normalizedError), {
          ok: false,
          code: normalizedError.code,
          message: normalizedError.message,
          complete: false,
          orders: [],
        });
      }
      return;
    }

    if (url.pathname.startsWith("/api/ozon/quality/")) {
      res.setHeader("Cache-Control", "no-store");
      const auth = getAuth(req);
      if (!auth.user?.id) return sendJson(res, 401, { ok: false, message: "请先登录。" });
      if (!ozonQuality) return sendJson(res, 503, { ok: false, message: "证书库暂不可用，请联系管理员。" });
      const uid = auth.user.id;
      const [, action, id, command, ...rest] = url.pathname.slice("/api/ozon/quality".length).split("/");
      const key = req.method + " " + action;
      const body = async (limit = 65536) => {
        try { return (await parseRequestBody(req, limit)) || {}; }
        catch { throw new QualityError("请检查请求格式和附件大小"); }
      };
      try {
        ozonQuality.access(uid);
        let value;
        if (rest.length) throw new QualityError("请求路径无效", 404);
        if (key === "GET stores" && !id) value = ozonQuality.info(uid);
        else if (key === "POST refresh" && !id) {
          ozonQuality.access(uid,"submit");
          if (!hasPermission(auth,"qualification_sync")) throw new QualityError("没有同步资质权限",403);
          const fresh = await refreshOzonQualifications.run();
          value = {ok:true,id:"qualifications",syncedAt:fresh.syncedAt};
        }
        else if (key === "GET records" && id && command === "original") {
          const original = ozonQuality.download(uid,decodeURIComponent(id),Number(url.searchParams.get("version")),url.searchParams.get("sha"));
          res.writeHead(200, {
            "Content-Type":"application/octet-stream", "X-Content-Type-Options":"nosniff",
            "Content-Disposition":"attachment; filename*=UTF-8''" + encodeURIComponent(original.name),
            "Content-Length":original.bytes.length,
          });
          return res.end(original.bytes);
        }
        else if (key === "GET stores" && id && command === "check") value = await ozonQuality.probe(uid,decodeURIComponent(id));
        else if (key === "POST records" && id && command === "prepare") value = await ozonQuality.prepare(uid,decodeURIComponent(id),await body());
        else if (key === "PUT records" && id && !command) {
          ozonQuality.access(uid,"submit");
          value = await ozonQuality.save(uid, decodeURIComponent(id), await body(30 * 1024 * 1024));
        } else if (key === "POST previews" && !id) value = await ozonQuality.preview(uid, await body());
        else if (key === "GET batches" && !command) value = id ? ozonQuality.detail(uid,id) : ozonQuality.history(uid,Math.max(0,Number.parseInt(url.searchParams.get("offset"),10)||0));
        else if (key === "POST batches" && !id) value = ozonQuality.confirm(uid,await body());
        else if (key === "POST batches" && id && command === "cancel") value = ozonQuality.cancel(uid,id);
        else if (key === "POST items" && id && command === "reconcile") value = ozonQuality.reconcile(uid,id,await body());
        else throw new QualityError("请求路径无效",404);
        if (req.method !== "GET") appendActionLog(auth, "Ozon 证书" + ({refresh:"刷新资质",records:"保存资料",previews:"预检",batches:command?"停止批次":"确认提交",items:"核对回执"})[action],
          "ozon_quality", value.id, { ref: value.id, count: value.rows?.length });
        return sendJson(res,200,value);
      } catch (e) {
        const known = e instanceof QualityError;
        return sendJson(res, known ? e.status : 500, { ok:false, message: known ? e.message : "证书处理失败，请刷新核对记录后再操作。" });
      }
    }

    if (url.pathname === "/api/ozon" && req.method === "GET") {
      const auth = getAuth(req);
      if (!["ozon_orders", "ozon_order_push", "ozon_config"].some((permission) => hasPermission(auth, permission))) {
        sendJson(res, 403, { ok: false, message: "当前账号没有 Ozon 订单权限。" });
        return;
      }
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    if (url.pathname === "/api/ozon/operators" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "查看 Ozon 店铺协作者需要 Ozon 连接配置权限。" });
        return;
      }
      const operators = (cachedUsers.users || [])
        .filter((user) => user.status !== "disabled")
        .map((user) => publicAccessUser(user))
        .filter((user) => ["ozon_orders", "ozon_order_push", "ozon_config"].some((permission) => hasPermission(user, permission)))
        .map((user) => ({ id: user.id, username: user.username, displayName: user.displayName, roleLabel: user.roleLabel }));
      sendJson(res, 200, { ok: true, operators });
      return;
    }

    if (url.pathname === "/api/ozon/stores" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "保存 Ozon 店铺授权需要 Ozon 连接配置权限。" });
        return;
      }
      const payload = await parseRequestBody(req, 64 * 1024);
      const store = ozonIntegrationService.upsertStore(payload, auth.user);
      appendActionLog(auth, payload.id ? "更新 Ozon 店铺授权" : "新增 Ozon 店铺授权", "ozon_store", store.name, { storeId: store.id, clientId: store.clientId, credentialsUpdated: Boolean(payload.apiKey) });
      sendJson(res, payload.id ? 200 : 201, { ok: true, store, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    const ozonStoreActionMatch = url.pathname.match(/^\/api\/ozon\/stores\/([^/]+)\/(test|sync)$/);
    if (ozonStoreActionMatch && req.method === "POST") {
      const auth = getAuth(req);
      const action = ozonStoreActionMatch[2];
      const permission = action === "test" ? "ozon_config" : "ozon_orders";
      if (!hasPermission(auth, permission)) {
        sendJson(res, 403, { ok: false, message: action === "test" ? "测试 Ozon 授权需要连接配置权限。" : "当前账号没有 Ozon 订单同步权限。" });
        return;
      }
      const storeId = decodeURIComponent(ozonStoreActionMatch[1]);
      const result = action === "test"
        ? await ozonIntegrationService.testStore(storeId, auth.user)
        : await ozonIntegrationService.syncStore(storeId, auth.user);
      if (action === "sync") result.fulfillment = await ozonIntegrationService.processFulfillmentQueue({ limit: 3 }, auth.user);
      appendActionLog(auth, action === "test" ? "测试 Ozon 店铺授权" : "同步 Ozon 待处理订单", "ozon_store", storeId, action === "sync" ? { count: result.count } : {});
      sendJson(res, 200, { ok: true, result, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    const ozonStoreCollaboratorsMatch = url.pathname.match(/^\/api\/ozon\/stores\/([^/]+)\/collaborators$/);
    if (ozonStoreCollaboratorsMatch && req.method === "PUT") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "维护 Ozon 店铺协作者需要 Ozon 连接配置权限。" });
        return;
      }
      const storeId = decodeURIComponent(ozonStoreCollaboratorsMatch[1]);
      const input = await parseRequestBody(req, 64 * 1024);
      if (input.ownerId && auth.user?.role === "admin") {
        const owner = (cachedUsers.users || []).find((user) => user.id === String(input.ownerId) && user.status !== "disabled");
        if (!owner) {
          sendJson(res, 400, { ok: false, message: "指定的店主账号不存在或已停用。" });
          return;
        }
        ozonIntegrationService.assignStoreOwner(storeId, publicAccessUser(owner), auth.user);
      }
      const store = ozonIntegrationService.saveStoreCollaborators(storeId, input.collaboratorIds, auth.user);
      appendActionLog(auth, "维护 Ozon 店铺成员", "ozon_store", storeId, { ownerId: store.ownerId, collaboratorIds: store.collaboratorIds });
      sendJson(res, 200, { ok: true, store, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    const ozonStoreDeleteMatch = url.pathname.match(/^\/api\/ozon\/stores\/([^/]+)$/);
    if (ozonStoreDeleteMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "删除 Ozon 店铺授权需要连接配置权限。" });
        return;
      }
      const storeId = decodeURIComponent(ozonStoreDeleteMatch[1]);
      ozonIntegrationService.deleteStore(storeId, auth.user);
      appendActionLog(auth, "删除 Ozon 店铺授权", "ozon_store", storeId, {});
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    if (url.pathname === "/api/ozon/routes" && req.method === "PUT") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "配置 Ozon 仓库路由需要连接配置权限。" });
        return;
      }
      const payload = await parseRequestBody(req, 64 * 1024);
      const route = ozonIntegrationService.saveRoute(payload, auth.user);
      appendActionLog(auth, "配置 Ozon 仓库路由", "ozon_route", `${route.storeId}:${route.ozonWarehouseId}`, { warehouseConnectionId: route.warehouseConnectionId });
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    if (url.pathname === "/api/ozon/sku-mappings" && req.method === "PUT") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "维护 Ozon SKU 映射需要连接配置权限。" });
        return;
      }
      const payload = await parseRequestBody(req, 64 * 1024);
      const mapping = ozonIntegrationService.saveSkuMapping(payload, auth.user);
      appendActionLog(auth, "维护 Ozon SKU 映射", "ozon_sku_mapping", `${mapping.storeId}:${mapping.offerId || mapping.ozonSku}`, { warehouseConnectionId: mapping.warehouseConnectionId, wmsSku: mapping.wmsSku });
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    if (url.pathname === "/api/ozon/sku-mappings/auto" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "自动匹配 Ozon SKU 需要连接配置权限。" });
        return;
      }
      const payload = await parseRequestBody(req, 64 * 1024);
      const result = ozonIntegrationService.autoMap(payload, auth.user);
      appendActionLog(auth, "自动匹配 Ozon SKU", "ozon_sku_mapping", `${payload.storeId}:${payload.warehouseConnectionId}`, result);
      sendJson(res, 200, { ok: true, ...result, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    if (url.pathname === "/api/ozon/schedule-rules" && ["POST", "PUT"].includes(req.method || "")) {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "维护 Ozon 排单规则需要 Ozon 连接配置权限。" });
        return;
      }
      const input = await parseRequestBody(req, 64 * 1024);
      const rule = ozonIntegrationService.saveScheduleRule(input, auth.user);
      appendActionLog(auth, input.id ? "更新 Ozon 排单规则" : "新增 Ozon 排单规则", "ozon_schedule_rule", rule.id, { storeId: rule.storeId, cutoffTimes: rule.cutoffTimes });
      sendJson(res, input.id ? 200 : 201, { ok: true, rule, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    if (url.pathname === "/api/ozon/schedule-rules" && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "删除 Ozon 排单规则需要 Ozon 连接配置权限。" });
        return;
      }
      const input = await parseRequestBody(req, 64 * 1024);
      ozonIntegrationService.deleteScheduleRule(input.id, auth.user);
      appendActionLog(auth, "删除 Ozon 排单规则", "ozon_schedule_rule", input.id, {});
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    const ozonScheduleRuleActionMatch = url.pathname.match(/^\/api\/ozon\/schedule-rules\/([^/]+)(?:\/(generate))?$/);
    if (ozonScheduleRuleActionMatch && ((req.method === "DELETE" && !ozonScheduleRuleActionMatch[2]) || (req.method === "POST" && ozonScheduleRuleActionMatch[2] === "generate"))) {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_config")) {
        sendJson(res, 403, { ok: false, message: "维护 Ozon 排单规则需要 Ozon 连接配置权限。" });
        return;
      }
      const ruleId = decodeURIComponent(ozonScheduleRuleActionMatch[1]);
      if (req.method === "DELETE") {
        ozonIntegrationService.deleteScheduleRule(ruleId, auth.user);
        appendActionLog(auth, "删除 Ozon 排单规则", "ozon_schedule_rule", ruleId, {});
      } else {
        const result = ozonIntegrationService.evaluateScheduleRules({ ruleId, force: true }, auth.user);
        appendActionLog(auth, "立即生成 Ozon 预排", "ozon_schedule_rule", ruleId, { created: result.created });
      }
      sendJson(res, 200, ozonIntegrationService.payload(auth.user));
      return;
    }

    const ozonScheduleBatchConfirmMatch = url.pathname.match(/^\/api\/ozon\/schedule-batches\/([^/]+)\/confirm$/);
    if (ozonScheduleBatchConfirmMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_order_push")) {
        sendJson(res, 403, { ok: false, message: "确认排单需要 Ozon 审核推单权限。" });
        return;
      }
      const batchId = decodeURIComponent(ozonScheduleBatchConfirmMatch[1]);
      const input = await parseRequestBody(req, 64 * 1024);
      const batch = await ozonIntegrationService.confirmScheduleBatch(batchId, input, auth.user);
      const fulfillment = await ozonIntegrationService.processFulfillmentQueue({ limit: 3 }, auth.user);
      appendActionLog(auth, "确认 Ozon 排单批次", "ozon_schedule_batch", batchId, { orderCount: batch.confirmedOrderNumbers.length });
      sendJson(res, 200, { ok: true, batch, fulfillment, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    const ozonOrderRetryMatch = url.pathname.match(/^\/api\/ozon\/orders\/([^/]+)\/retry$/);
    if (ozonOrderRetryMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_order_push")) {
        sendJson(res, 403, { ok: false, message: "重试 Ozon 履约需要 Ozon 审核推单权限。" });
        return;
      }
      const postingNumber = decodeURIComponent(ozonOrderRetryMatch[1]);
      const input = await parseRequestBody(req, 64 * 1024);
      const order = ozonIntegrationService.retryOrder(postingNumber, input, auth.user);
      const fulfillment = await ozonIntegrationService.processFulfillmentQueue({ limit: 3 }, auth.user);
      appendActionLog(auth, "重试 Ozon 自动履约", "ozon_order", postingNumber, { stage: order.fulfillment?.stage || "" });
      sendJson(res, 200, { ok: true, order, fulfillment, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    const ozonOrderActionMatch = url.pathname.match(/^\/api\/ozon\/orders\/([^/]+)\/(review|push|verify-wms)$/);
    if (ozonOrderActionMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "ozon_order_push")) {
        sendJson(res, 403, { ok: false, message: "审核和推送 Ozon 订单需要 Ozon 审核推单权限。" });
        return;
      }
      const postingNumber = decodeURIComponent(ozonOrderActionMatch[1]);
      const action = ozonOrderActionMatch[2];
      const requestPayload = action === "review" ? await parseRequestBody(req, 64 * 1024) : {};
      const order = action === "review"
        ? ozonIntegrationService.reviewOrder(postingNumber, requestPayload, auth.user)
        : action === "verify-wms"
          ? await ozonIntegrationService.verifyOrderInWms(postingNumber, auth.user)
          : await ozonIntegrationService.pushOrder(postingNumber, auth.user);
      const actionLabel = action === "review" ? "审核 Ozon 订单"
        : action === "verify-wms" ? "设定 Ozon WMS SKU 并审单"
          : "查询并关联 Ozon WMS 订单";
      appendActionLog(auth, actionLabel, "ozon_order", postingNumber, { warehouseId: order.targetWarehouseId, wmsOrderNo: order.push?.wmsOrderNo || "", status: order.push?.status || "" });
      sendJson(res, 200, { ok: true, order, payload: ozonIntegrationService.payload(auth.user) });
      return;
    }

    if (url.pathname === "/api/warehouse-tickets" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessWarehouseTickets(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库工单权限。" });
        return;
      }
      const result = warehouseTicketService.list({
        status: url.searchParams.get("status"),
        keyword: url.searchParams.get("keyword"),
        dataScopes: warehouseCollaborationDataScopes(auth),
        createdById: warehouseTicketCreatedByFilter(auth, url.searchParams.get("mine") === "1"),
      });
      result.warehouseOptions = afterSalesWarehouseOptions({}, warehouseConnections, warehouseCollaborationDataScopes(auth));
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/warehouse-collaboration/notification-teams" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report") && !hasPermission(auth, "warehouse_ticket_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有海外仓协同提报权限。" });
        return;
      }
      const teams = normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams)
        .filter((team) => team.enabled)
        .map(({ id, name }) => ({ id, name }));
      const defaultTeamId = teams.some((team) => team.id === auth.user?.notificationTeamId) ? auth.user.notificationTeamId : "";
      sendJson(res, 200, { ok: true, teams, defaultTeamId, fallbackLabel: "全局运营群（兜底）" });
      return;
    }

    if (url.pathname === "/api/warehouse-tickets/uploads" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "warehouse_ticket_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有上传仓库工单附件的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const upload = warehouseTicketService.saveUpload(payload, auth.user, requestOrigin(req));
        appendActionLog(auth, "上传仓库工单附件", "warehouse_ticket_upload", upload.fileName, { uploadId: upload.id, size: upload.size });
        sendJson(res, 201, { ok: true, upload });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "上传仓库工单附件失败。" });
      }
      return;
    }

    if (url.pathname.startsWith("/api/warehouse-tickets/uploads/") && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessWarehouseTickets(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看仓库工单附件的权限。" });
        return;
      }
      const fileName = basename(decodeURIComponent(url.pathname.replace("/api/warehouse-tickets/uploads/", "")));
      if (!warehouseTicketService.canAccessUpload(fileName, warehouseCollaborationDataScopes(auth), auth.user?.id, warehouseTicketCreatedByFilter(auth))) {
        sendJson(res, 404, { ok: false, message: "仓库工单附件不存在或无权查看。" });
        return;
      }
      const resolvedUpload = warehouseTicketService.uploadPath(fileName);
      if (!resolvedUpload) {
        sendJson(res, 404, { ok: false, message: "仓库工单附件不存在。" });
        return;
      }
      serveFile(req, res, resolvedUpload.path);
      return;
    }

    if (url.pathname === "/api/warehouse-tickets" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "warehouse_ticket_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有创建仓库工单的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const warehouses = afterSalesWarehouseOptions({}, warehouseConnections, warehouseCollaborationDataScopes(auth));
        const warehouse = warehouses.find((item) => item.id === String(payload.warehouseId || "").trim());
        if (!warehouse) throw new Error(warehouses.length ? "请选择可用的处理仓库。" : "当前账号没有可用仓库，请先配置仓库授权。");
        const notificationRoute = resolveNotificationRouteSnapshot({
          actor: auth.user,
          requestedTeamId: payload.notificationTeamId,
          projectTeams: cachedWecomNotifications.projectTeams,
        });
        const result = warehouseTicketService.create({ ...payload, warehouseId: warehouse.id, warehouseName: warehouse.name, country: warehouse.country, notificationRoute }, auth.user);
        appendActionLog(auth, "提交仓库工单", "warehouse_ticket", result.ticket.id, { category: result.ticket.category, priority: result.ticket.priority });
        const notification = await deliverWarehouseTicketNotification(result.ticket, "created", requestOrigin(req));
        sendJson(res, 201, { ...result, ticket: warehouseTicketService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "创建仓库工单失败。" });
      }
      return;
    }

    const warehouseTicketDetailMatch = url.pathname.match(/^\/api\/warehouse-tickets\/([^/]+)$/);
    if (warehouseTicketDetailMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessWarehouseTickets(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看仓库工单的权限。" });
        return;
      }
      const ticket = warehouseTicketService.get(decodeURIComponent(warehouseTicketDetailMatch[1]), warehouseCollaborationDataScopes(auth), warehouseTicketCreatedByFilter(auth));
      if (!ticket) {
        sendJson(res, 404, { ok: false, message: "仓库工单不存在或无权查看。" });
        return;
      }
      sendJson(res, 200, { ok: true, ticket });
      return;
    }

    const warehouseTicketReminderMatch = url.pathname.match(/^\/api\/warehouse-tickets\/([^/]+)\/remind$/);
    if (warehouseTicketReminderMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "warehouse_ticket_report") && !canManage(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有催办仓库工单的权限。" });
        return;
      }
      try {
        const ticketId = decodeURIComponent(warehouseTicketReminderMatch[1]);
        const createdById = canManage(auth) ? "" : String(auth.user?.id || "").trim();
        if (!warehouseTicketService.get(ticketId, warehouseCollaborationDataScopes(auth), createdById)) {
          sendJson(res, 404, { ok: false, message: "仓库工单不存在，或只能由原填报人催办。" });
          return;
        }
        const result = warehouseTicketService.remind(ticketId, auth.user);
        appendActionLog(auth, "催办仓库工单", "warehouse_ticket", result.ticket.id, {
          status: result.ticket.status,
          warehouseId: result.ticket.warehouseId,
        });
        const notification = await deliverWarehouseTicketNotification(result.ticket, "remind", requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: warehouseTicketService.get(result.ticket.id), notification });
      } catch (error) {
        const cooldown = error?.code === "reminder_cooldown";
        if (cooldown && error.retryAfterSeconds) res.setHeader("Retry-After", String(error.retryAfterSeconds));
        sendJson(res, cooldown ? 429 : 400, { ok: false, code: error?.code || "", message: error?.message || "催办仓库工单失败。", retryAfterSeconds: error?.retryAfterSeconds || 0 });
      }
      return;
    }

    const warehouseTicketActionMatch = url.pathname.match(/^\/api\/warehouse-tickets\/([^/]+)\/warehouse$/);
    if (warehouseTicketActionMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      try {
        const payload = await parseRequestBody(req);
        const adminAction = ["cancel", "reopen"].includes(payload.action);
        if ((!adminAction && !hasPermission(auth, "warehouse_ticket_warehouse")) || (adminAction && !canManage(auth))) {
          sendJson(res, 403, { ok: false, message: adminAction ? "取消或重开仓库工单需要管理员权限。" : "当前账号没有仓库工单处理权限。" });
          return;
        }
        const ticketId = decodeURIComponent(warehouseTicketActionMatch[1]);
        if (!warehouseTicketService.get(ticketId, warehouseCollaborationDataScopes(auth))) {
          sendJson(res, 404, { ok: false, message: "仓库工单不存在或不在当前账号的数据范围内。" });
          return;
        }
        const result = warehouseTicketService.updateWarehouse(ticketId, payload, auth.user);
        appendActionLog(auth, "更新仓库工单", "warehouse_ticket", result.ticket.id, { action: payload.action, status: result.ticket.status });
        const notification = await deliverWarehouseTicketNotification(result.ticket, payload.action, requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: warehouseTicketService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "更新仓库工单失败。" });
      }
      return;
    }

    if (url.pathname === "/api/warehouse-liabilities" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库责任费用核销权限。" });
        return;
      }
      sendJson(res, 200, afterSalesService.settlements({
        keyword: url.searchParams.get("keyword"),
        warehouseId: url.searchParams.get("warehouseId"),
        status: url.searchParams.get("status"),
        dateFrom: url.searchParams.get("dateFrom"),
        dateTo: url.searchParams.get("dateTo"),
        dataScopes: warehouseCollaborationDataScopes(auth),
      }));
      return;
    }

    if (url.pathname === "/api/warehouse-liabilities/export" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有导出仓库责任费用的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const file = afterSalesService.exportSettlementLedger({
          keyword: payload.keyword,
          warehouseId: payload.warehouseId,
          status: payload.status,
          dateFrom: payload.dateFrom,
          dateTo: payload.dateTo,
          sourceIds: payload.sourceIds,
          dataScopes: warehouseCollaborationDataScopes(auth),
        });
        appendActionLog(auth, "导出仓库责任费用财务核对表", "warehouse_liability_settlement", "ledger", {
          rowCount: file.rowCount,
          warehouseCount: file.warehouseCount,
          totalOutstandingCny: file.totalOutstandingCny,
        });
        const content = Buffer.from(file.content, "utf8");
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Length": content.length,
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
        });
        res.end(content);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "导出仓库责任费用核对表失败。" });
      }
      return;
    }

    if (url.pathname === "/api/warehouse-liabilities/batches" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有生成仓库费用核销批次的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        payload.idempotencyKey = String(req.headers["idempotency-key"] || payload.idempotencyKey || "").trim();
        const result = afterSalesService.createSettlementBatch(payload, auth.user, warehouseCollaborationDataScopes(auth));
        appendActionLog(auth, "生成仓库责任费用核销批次", "warehouse_liability_settlement", result.batch.id, {
          warehouseId: result.batch.warehouseId,
          amountCny: result.batch.totalAmountCny,
          lineCount: result.batch.lines?.length || 0,
        });
        sendJson(res, result.idempotentReplay ? 200 : 201, result);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "生成核销批次失败。" });
      }
      return;
    }

    if (url.pathname === "/api/warehouse-liabilities/uploads/file" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        req.resume();
        sendJson(res, 403, { ok: false, message: "当前账号没有上传核销凭证的权限。" });
        return;
      }
      try {
        const bytes = await parseRequestBytes(req, 8 * 1024 * 1024);
        const upload = afterSalesService.saveSettlementUploadBytes({
          fileName: url.searchParams.get("fileName") || "",
          mimeType: req.headers["content-type"] || "",
          bytes,
        }, auth.user, requestOrigin(req));
        appendActionLog(auth, "上传仓库费用核销凭证", "warehouse_liability_settlement_upload", upload.fileName, {
          uploadId: upload.id,
          mimeType: upload.mimeType,
          size: upload.size,
        });
        sendJson(res, 201, { ok: true, upload });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "上传核销凭证失败。" });
      }
      return;
    }

    if (url.pathname.startsWith("/api/warehouse-liabilities/uploads/") && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看核销凭证的权限。" });
        return;
      }
      const fileName = basename(decodeURIComponent(url.pathname.replace("/api/warehouse-liabilities/uploads/", "")));
      if (!afterSalesService.canAccessSettlementUpload(fileName, auth.user?.id, warehouseCollaborationDataScopes(auth))) {
        sendJson(res, 404, { ok: false, message: "核销凭证不存在或不在当前账号的数据范围内。" });
        return;
      }
      const resolvedUpload = afterSalesService.uploadPath(fileName);
      if (!resolvedUpload) {
        sendJson(res, 404, { ok: false, message: "核销凭证不存在。" });
        return;
      }
      serveFile(req, res, resolvedUpload.path);
      return;
    }

    const warehouseLiabilityBatchMatch = url.pathname.match(/^\/api\/warehouse-liabilities\/batches\/([^/]+)(?:\/(export|post|reverse))?$/);
    if (warehouseLiabilityBatchMatch) {
      const auth = getAuth(req);
      if (!canAccessWarehouseLiabilitySettlements(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库责任费用核销权限。" });
        return;
      }
      const batchId = decodeURIComponent(warehouseLiabilityBatchMatch[1]);
      const action = warehouseLiabilityBatchMatch[2] || "";
      try {
        if (action === "export" && req.method === "GET") {
          const file = afterSalesService.exportSettlementBatch(batchId, warehouseCollaborationDataScopes(auth));
          const content = Buffer.from(file.content, "utf8");
          res.writeHead(200, {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Length": content.length,
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
            "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
          });
          res.end(content);
          return;
        }
        if (action === "post" && req.method === "POST") {
          const payload = await parseRequestBody(req);
          const result = afterSalesService.postSettlementBatch(batchId, payload, auth.user, warehouseCollaborationDataScopes(auth));
          appendActionLog(auth, "确认仓库责任费用核销", "warehouse_liability_settlement", result.batch.id, {
            warehouseId: result.batch.warehouseId,
            amountCny: result.batch.totalAmountCny,
            method: result.batch.method,
          });
          sendJson(res, 200, result);
          return;
        }
        if (action === "reverse" && req.method === "POST") {
          const payload = await parseRequestBody(req);
          const result = afterSalesService.reverseSettlementBatch(batchId, payload, auth.user, warehouseCollaborationDataScopes(auth));
          appendActionLog(auth, "冲销仓库责任费用核销批次", "warehouse_liability_settlement", result.batch.id, {
            amountCny: result.batch.totalAmountCny,
            reason: result.reversal.reason,
          });
          sendJson(res, 200, result);
          return;
        }
        sendJson(res, 405, { ok: false, message: "不支持的核销批次操作。" });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "核销批次操作失败。" });
      }
      return;
    }

    if (url.pathname === "/api/after-sales" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessAfterSales(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有售后协同权限。" });
        return;
      }
      sendJson(res, 200, afterSalesService.list({
        summaryOnly: url.searchParams.get("mode") === "workbench-counts",
        status: url.searchParams.get("status"),
        keyword: url.searchParams.get("keyword"),
        dataScopes: warehouseCollaborationDataScopes(auth),
        createdById: afterSalesCreatedByFilter(auth, url.searchParams.get("mine") === "1"),
      }));
      return;
    }

    if (url.pathname === "/api/after-sales/drafts" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看售后草稿的权限。" });
        return;
      }
      sendJson(res, 200, { ok: true, drafts: afterSalesService.listDrafts(auth.user) });
      return;
    }

    if (url.pathname === "/api/after-sales/drafts" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有保存售后草稿的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const draft = afterSalesService.saveDraft(payload, auth.user);
        appendActionLog(auth, payload.id || payload.draftId ? "更新售后草稿" : "保存售后草稿", "after_sales_draft", draft.id, {
          orderNumber: draft.orderNumber,
          warehouseId: draft.warehouseId,
        });
        sendJson(res, payload.id || payload.draftId ? 200 : 201, { ok: true, draft });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "保存售后草稿失败。" });
      }
      return;
    }

    const afterSalesDraftMatch = url.pathname.match(/^\/api\/after-sales\/drafts\/([^/]+)$/);
    if (afterSalesDraftMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有删除售后草稿的权限。" });
        return;
      }
      try {
        const draft = afterSalesService.deleteDraft(decodeURIComponent(afterSalesDraftMatch[1]), auth.user);
        appendActionLog(auth, "删除售后草稿", "after_sales_draft", draft.id, { orderNumber: draft.orderNumber });
        sendJson(res, 200, { ok: true, draftId: draft.id });
      } catch (error) {
        sendJson(res, 404, { ok: false, message: error?.message || "售后草稿不存在。" });
      }
      return;
    }

    if (url.pathname === "/api/after-sales/products" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有选择售后补发商品的权限。" });
        return;
      }
      sendJson(res, 200, afterSalesService.searchProducts({
        keyword: url.searchParams.get("keyword"),
        country: url.searchParams.get("country"),
        effectiveDate: url.searchParams.get("effectiveDate"),
        limit: url.searchParams.get("limit"),
        dataScopes: warehouseCollaborationDataScopes(auth),
      }));
      return;
    }

    if (url.pathname === "/api/after-sales/order-sync" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有售后运营填报权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const result = await afterSalesService.syncOrder(payload.orderNumber, {
          dataScopes: warehouseCollaborationDataScopes(auth),
        });
        const warehouseOptions = afterSalesWarehouseOptions(
          result.order,
          warehouseConnections,
          warehouseCollaborationDataScopes(auth),
        );
        result.order.warehouseOptions = warehouseOptions;
        if (warehouseOptions.length === 1) {
          result.order.warehouseId = warehouseOptions[0].id;
          result.order.warehouseName = warehouseOptions[0].name;
        }
        if (!warehouseOptions.length) {
          sendJson(res, 403, { ok: false, message: "当前账号没有可用于处理该订单的仓库。" });
          return;
        }
        if (!afterSalesService.orderInScope({
          site: result.order?.site,
          customer: result.order?.customer,
          originalItems: result.order?.items,
        }, warehouseCollaborationDataScopes(auth))) {
          sendJson(res, 403, { ok: false, message: "该订单不在当前账号的数据范围内。" });
          return;
        }
        const fee = await readAfterSalesFee(result.order, warehouseOptions);
        if (fee) {
          const { items, ...publicFee } = fee;
          result.order.operationFee = publicFee;
          result.order.packagingFeeCny = fee.amountCny;
          if (fee.status === "confirmed") {
            result.order.warehouseId = fee.warehouseId;
            result.order.warehouseName = fee.warehouseName;
          }
        }
        appendActionLog(auth, "同步售后原订单", "after_sales_order", String(payload.orderNumber || "").trim(), {
          source: result.source,
          itemCount: result.order?.items?.length || 0,
          existingTicketCount: result.order?.existingTickets?.length || 0,
        });
        sendJson(res, 200, result);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "同步售后原订单失败。" });
      }
      return;
    }

    if (url.pathname === "/api/after-sales/uploads/file" && req.method === "POST") {
      const auth = getAuth(req);
      const kind = url.searchParams.get("kind") === "label" ? "label" : "evidence";
      const requiredPermission = kind === "label" ? "after_sales_warehouse" : "after_sales_report";
      if (!hasPermission(auth, requiredPermission)) {
        req.resume();
        sendJson(res, 403, { ok: false, message: kind === "label" ? "当前账号没有上传仓库面单的权限。" : "当前账号没有上传售后凭证的权限。" });
        return;
      }
      try {
        const bytes = await parseRequestBytes(req, 50 * 1024 * 1024);
        const upload = afterSalesService.saveUploadBytes({
          fileName: url.searchParams.get("fileName") || "",
          mimeType: req.headers["content-type"] || "",
          kind,
          bytes,
        }, auth.user, requestOrigin(req));
        appendActionLog(auth, kind === "label" ? "上传售后补发面单" : "上传售后凭证", "after_sales_upload", upload.fileName, {
          uploadId: upload.id,
          kind: upload.kind,
          mimeType: upload.mimeType,
          size: upload.size,
        });
        sendJson(res, 201, { ok: true, upload });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "上传售后附件失败。" });
      }
      return;
    }

    if (url.pathname === "/api/after-sales/uploads" && req.method === "POST") {
      const auth = getAuth(req);
      try {
        const payload = await parseRequestBody(req);
        const requiredPermission = payload.kind === "label" ? "after_sales_warehouse" : "after_sales_report";
        if (!hasPermission(auth, requiredPermission)) {
          sendJson(res, 403, { ok: false, message: payload.kind === "label" ? "当前账号没有上传仓库面单的权限。" : "当前账号没有上传售后凭证的权限。" });
          return;
        }
        const upload = afterSalesService.saveUpload(payload, auth.user, requestOrigin(req));
        appendActionLog(auth, payload.kind === "label" ? "上传售后补发面单" : "上传售后凭证", "after_sales_upload", upload.fileName, {
          uploadId: upload.id,
          kind: upload.kind,
          size: upload.size,
        });
        sendJson(res, 201, { ok: true, upload });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "上传售后附件失败。" });
      }
      return;
    }

    if (url.pathname.startsWith("/api/after-sales/uploads/") && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessAfterSales(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看售后附件的权限。" });
        return;
      }
      const fileName = basename(decodeURIComponent(url.pathname.replace("/api/after-sales/uploads/", "")));
      if (!afterSalesService.canAccessUpload(
        fileName,
        warehouseCollaborationDataScopes(auth),
        auth.user?.id,
        afterSalesCreatedByFilter(auth),
      )) {
        sendJson(res, 404, { ok: false, message: "售后附件不存在或不在当前账号的数据范围内。" });
        return;
      }
      const resolvedUpload = afterSalesService.uploadPath(fileName);
      if (!resolvedUpload) {
        sendJson(res, 404, { ok: false, message: "售后附件不存在。" });
        return;
      }
      serveFile(req, res, resolvedUpload.path);
      return;
    }

    if (url.pathname === "/api/after-sales" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有创建售后单的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        if (payload.draftId && !afterSalesService.listDrafts(auth.user).some((draft) => draft.id === String(payload.draftId))) {
          sendJson(res, 404, { ok: false, message: "售后草稿不存在或不属于当前账号，请刷新草稿箱后重试。" });
          return;
        }
        const warehouseOptions = afterSalesWarehouseOptions(
          payload.order,
          warehouseConnections,
          warehouseCollaborationDataScopes(auth),
        );
        const requestedWarehouseId = String(payload.warehouseId || payload.order?.warehouseId || "").trim();
        const warehouse = warehouseOptions.find((item) => item.id === requestedWarehouseId)
          || (warehouseOptions.length === 1 ? warehouseOptions[0] : null);
        if (!warehouse) {
          sendJson(res, 400, { ok: false, message: warehouseOptions.length ? "请选择该售后单的处理仓库。" : "当前订单没有可用的处理仓库，请先配置仓库授权与数据范围。" });
          return;
        }
        payload.warehouseId = warehouse.id;
        payload.warehouseName = warehouse.name;
        payload.order = { ...(payload.order || {}), warehouseId: warehouse.id, warehouseName: warehouse.name };
        if (!afterSalesService.inScope({
          site: payload.order?.site,
          warehouseId: warehouse.id,
          customer: payload.customer || payload.order?.customer,
          originalItems: payload.originalItems || payload.order?.items,
          reissueItems: payload.reissueItems,
          wrongItems: payload.wrongItems,
        }, warehouseCollaborationDataScopes(auth))) {
          sendJson(res, 403, { ok: false, message: "该售后单不在当前账号的数据范围内。" });
          return;
        }
        payload.notificationRoute = resolveNotificationRouteSnapshot({
          actor: auth.user,
          requestedTeamId: payload.notificationTeamId,
          projectTeams: cachedWecomNotifications.projectTeams,
        });
        const operationFee = await readAfterSalesFee(payload.order, [warehouse]);
        const result = afterSalesService.create(payload, auth.user, {
          operationFee, allowSilent: auth.user.role === "admin" && canManage(auth),
        });
        if (payload.draftId) afterSalesService.deleteDraft(payload.draftId, auth.user);
        appendActionLog(auth, "提交售后单", "after_sales_ticket", result.ticket.id, {
          originalOrderNumber: result.ticket.originalOrderNumber,
          backfillBatch: result.ticket.backfillBatch || "",
          silentBackfill: Boolean(result.ticket.silentBackfill),
          operationFeeCny: result.ticket.operationFee?.amountCny,
          outboundOrderNo: result.ticket.operationFee?.orderNo,
          responsibility: result.ticket.responsibility?.party,
          warehouseLiabilityCny: result.ticket.money?.totalWarehouseLiabilityCny,
        });
        const notification = result.ticket.silentBackfill
          ? { status: "skipped", message: "历史错发静默补录", robotCount: 0, failedCount: 0 }
          : await deliverAfterSalesNotification(result.ticket, "created", requestOrigin(req));
        sendJson(res, 201, { ...result, ticket: afterSalesService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "创建售后单失败。" });
      }
      return;
    }

    const afterSalesLabelsMatch = url.pathname.match(/^\/api\/after-sales\/([^/]+)\/labels$/);
    if (afterSalesLabelsMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_warehouse")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有上传并归档补发面单的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        const ticketId = decodeURIComponent(afterSalesLabelsMatch[1]);
        if (!afterSalesService.get(ticketId, warehouseCollaborationDataScopes(auth))) {
          sendJson(res, 404, { ok: false, message: "售后单不存在或不在当前账号的数据范围内。" });
          return;
        }
        const result = afterSalesService.attachLabels(ticketId, payload.labelUploadIds, auth.user, payload.note);
        appendActionLog(auth, "上传并归档售后补发面单", "after_sales_ticket", result.ticket.id, {
          labelCount: result.ticket.labelUploads?.length || 0,
        });
        const notification = await deliverAfterSalesNotification(result.ticket, "label_uploaded", requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: afterSalesService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "归档补发面单失败。" });
      }
      return;
    }

    const afterSalesDetailMatch = url.pathname.match(/^\/api\/after-sales\/([^/]+)$/);
    if (afterSalesDetailMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canAccessAfterSales(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有查看售后单的权限。" });
        return;
      }
      const ticket = afterSalesService.get(
        decodeURIComponent(afterSalesDetailMatch[1]),
        warehouseCollaborationDataScopes(auth),
        afterSalesCreatedByFilter(auth),
      );
      if (!ticket) {
        sendJson(res, 404, { ok: false, message: "售后单不存在。" });
        return;
      }
      sendJson(res, 200, { ok: true, ticket });
      return;
    }

    const afterSalesReminderMatch = url.pathname.match(/^\/api\/after-sales\/([^/]+)\/remind$/);
    if (afterSalesReminderMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report") && !canManage(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有催办售后单的权限。" });
        return;
      }
      try {
        const ticketId = decodeURIComponent(afterSalesReminderMatch[1]);
        const createdById = canManage(auth) ? "" : String(auth.user?.id || "").trim();
        if (!afterSalesService.get(ticketId, warehouseCollaborationDataScopes(auth), createdById)) {
          sendJson(res, 404, { ok: false, message: "售后单不存在，或只能由原填报人催办。" });
          return;
        }
        const result = afterSalesService.remind(ticketId, auth.user);
        appendActionLog(auth, "催办售后单", "after_sales_ticket", result.ticket.id, {
          status: result.ticket.status,
          warehouseId: result.ticket.warehouseId,
        });
        const notification = await deliverAfterSalesNotification(result.ticket, "remind", requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: afterSalesService.get(result.ticket.id), notification });
      } catch (error) {
        const cooldown = error?.code === "reminder_cooldown";
        if (cooldown && error.retryAfterSeconds) res.setHeader("Retry-After", String(error.retryAfterSeconds));
        sendJson(res, cooldown ? 429 : 400, { ok: false, code: error?.code || "", message: error?.message || "催办售后单失败。", retryAfterSeconds: error?.retryAfterSeconds || 0 });
      }
      return;
    }

    const afterSalesWarehouseMatch = url.pathname.match(/^\/api\/after-sales\/([^/]+)\/warehouse$/);
    if (afterSalesWarehouseMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      try {
        const payload = await parseRequestBody(req);
        const adminAction = ["cancel", "reopen", "activate"].includes(payload.action);
        if ((!adminAction && !hasPermission(auth, "after_sales_warehouse")) || (adminAction && !canManage(auth))) {
          sendJson(res, 403, { ok: false, message: adminAction ? "作废、激活或重开售后单需要管理员权限。" : "当前账号没有仓库售后处理权限。" });
          return;
        }
        const ticketId = decodeURIComponent(afterSalesWarehouseMatch[1]);
        if (!afterSalesService.get(ticketId, warehouseCollaborationDataScopes(auth))) {
          sendJson(res, 404, { ok: false, message: "售后单不存在或不在当前账号的数据范围内。" });
          return;
        }
        const result = afterSalesService.updateWarehouse(ticketId, payload, auth.user);
        appendActionLog(auth, "更新售后单状态", "after_sales_ticket", result.ticket.id, {
          action: payload.action,
          status: result.ticket.status,
          labelCount: result.ticket.labelUploads?.length || 0,
        });
        const notification = await deliverAfterSalesNotification(result.ticket, payload.action, requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: afterSalesService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "更新售后单失败。" });
      }
      return;
    }

    const afterSalesOperatorMatch = url.pathname.match(/^\/api\/after-sales\/([^/]+)\/operator$/);
    if (afterSalesOperatorMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "after_sales_report")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有修改售后单的权限。" });
        return;
      }
      try {
        const payload = await parseRequestBody(req);
        if (payload.action !== "resubmit") throw new Error("不支持的运营处理动作。");
        const ticketId = decodeURIComponent(afterSalesOperatorMatch[1]);
        const ticket = afterSalesService.get(ticketId, warehouseCollaborationDataScopes(auth));
        if (!ticket || (!canManage(auth) && String(ticket.createdById || "") !== String(auth.user?.id || ""))) {
          sendJson(res, 404, { ok: false, message: "售后单不存在或只能由原填报人修改。" });
          return;
        }
        const operationFee = await readAfterSalesFee({ orderNumber: ticket.originalOrderNumber, warehouseId: ticket.warehouseId, platform: ticket.platform }, [{ id: ticket.warehouseId }]);
        const result = afterSalesService.resubmit(ticketId, payload, auth.user, { operationFee });
        appendActionLog(auth, "修改并重新提交售后单", "after_sales_ticket", result.ticket.id, { primaryReason: result.ticket.primaryReason, secondaryReason: result.ticket.secondaryReason });
        const notification = result.ticket.silentBackfill
          ? { status: "skipped", message: "历史错发静默补录", robotCount: 0, failedCount: 0 }
          : await deliverAfterSalesNotification(result.ticket, "resubmit", requestOrigin(req));
        sendJson(res, 200, { ...result, ticket: afterSalesService.get(result.ticket.id), notification });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "重新提交售后单失败。" });
      }
      return;
    }

    if (url.pathname === "/api/miaoshou/listings" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手 AI 上架权限。" });
        return;
      }
      const sku = String(url.searchParams.get("sku") || "").trim();
      const listingPayload = miaoshouListing.publicPayload({ sku });
      const listingShops = miaoshouAutomation.performanceContext().shops.map((shop) => ({
        shopId: String(shop.shopId || ""),
        platform: String(shop.platform || ""),
        site: String(shop.site || "").toUpperCase(),
        name: String(shop.shopNick || shop.platformShopName || shop.shopId || ""),
      }));
      const listingAiConfig = tongzhouCanvasAi.publicConfig(auth.user.id);
      sendJson(res, 200, {
        ...listingPayload,
        aiConfigured: listingAiConfig.configured,
        aiModels: listingAiConfig.catalog.models.filter((model) => model.category === "chat"),
        aiImageModels: listingAiConfig.catalog.models.filter((model) => model.category === "image"),
        selectedAiModel: listingAiConfig.models.text,
        selectedAiImageModel: listingAiConfig.models.image,
        defaults: { platform: "tiktok", site: "ID", language: "id", priceCurrency: "CNY" },
        shops: listingShops,
        drafts: listingPayload.drafts.map((draft) => ({ ...draft, validation: validateListingDraft(draft) })),
      });
      return;
    }

    if (url.pathname === "/api/miaoshou/tiktok/categories" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth)) {
        sendJson(res, 403, { ok: false, message: "读取妙手类目需要妙手 AI 上架权限。" });
        return;
      }
      try {
        const site = String(url.searchParams.get("site") || "ID").trim().toUpperCase();
        const query = String(url.searchParams.get("query") || "").trim().slice(0, 200);
        const categories = await miaoshouCategories.search(site, query, 60);
        sendJson(res, 200, { ok: true, site, query, categories });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "读取妙手 TikTok 类目失败。" });
      }
      return;
    }

    const miaoshouCategoryMetadataMatch = url.pathname.match(/^\/api\/miaoshou\/tiktok\/categories\/([^/]+)\/metadata$/);
    if (miaoshouCategoryMetadataMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth)) {
        sendJson(res, 403, { ok: false, message: "读取妙手类目要求需要妙手 AI 上架权限。" });
        return;
      }
      try {
        const site = String(url.searchParams.get("site") || "ID").trim().toUpperCase();
        const shopId = String(url.searchParams.get("shopId") || "").trim();
        const draftId = String(url.searchParams.get("draftId") || "").trim();
        const metadata = await miaoshouCategories.getMetadata({ site, shopId, cid: decodeURIComponent(miaoshouCategoryMetadataMatch[1]) });
        const draft = draftId ? miaoshouListing.getDraft(draftId) : null;
        sendJson(res, 200, {
          ok: true,
          metadata,
          readiness: draft ? validateTikTokReadiness(draft, metadata) : null,
          checkedAt: new Date().toISOString(),
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "读取妙手 TikTok 类目要求失败。" });
      }
      return;
    }

    if (url.pathname === "/api/miaoshou/listings/generate" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth) || !canUseTongzhouAi(auth)) {
        sendJson(res, 403, { ok: false, message: "生成妙手上架草稿需要妙手 AI 上架和同舟 AI 权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      if (!String(payload.sku || "").trim()) {
        sendJson(res, 400, { ok: false, message: "缺少产品 SKU。" });
        return;
      }
      try {
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const draft = await generateMiaoshouListingDraft(payload, actorName, auth.user.id);
        appendActionLog(auth, "生成妙手 AI 上架草稿", "miaoshou_listing", draft.sku, {
          draftId: draft.id,
          platform: draft.platform,
          site: draft.site,
        });
        sendJson(res, 201, { ok: true, draft: { ...draft, validation: validateListingDraft(draft) } });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "生成妙手上架草稿失败。" });
      }
      return;
    }

    const miaoshouListingMatch = url.pathname.match(/^\/api\/miaoshou\/listings\/([^/]+)$/);
    if (miaoshouListingMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth)) {
        sendJson(res, 403, { ok: false, message: "修改草稿需要妙手 AI 上架权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      try {
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const draft = miaoshouListing.updateDraft(decodeURIComponent(miaoshouListingMatch[1]), payload, actorName);
        appendActionLog(auth, "修改妙手上架草稿", "miaoshou_listing", draft.sku, { draftId: draft.id });
        sendJson(res, 200, { ok: true, draft: { ...draft, validation: validateListingDraft(draft) } });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "保存妙手上架草稿失败。" });
      }
      return;
    }

    const miaoshouSuggestCategoryMatch = url.pathname.match(/^\/api\/miaoshou\/listings\/([^/]+)\/suggest-category$/);
    if (miaoshouSuggestCategoryMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth) || !canUseTongzhouAi(auth)) {
        sendJson(res, 403, { ok: false, message: "AI 推荐类目需要妙手 AI 上架和同舟 AI 权限。" });
        return;
      }
      try {
        const draftId = decodeURIComponent(miaoshouSuggestCategoryMatch[1]);
        const current = miaoshouListing.getDraft(draftId);
        if (!current) throw new Error("未找到妙手上架草稿");
        if (current.platform !== "tiktok") throw new Error("当前仅支持推荐 TikTok 类目");
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const payload = await parseRequestBody(req);
        const result = await suggestMiaoshouTikTokCategory(current, actorName, auth.user.id, payload.model);
        const metadata = await miaoshouCategories.getMetadata({ site: result.draft.site, shopId: result.draft.shopId, cid: result.draft.categoryId });
        let attributeResult = { draft: result.draft, filled: 0, skipped: [], rejected: [], warnings: [] };
        let attributeError = "";
        try {
          attributeResult = await fillMiaoshouPlatformAttributes(result.draft, metadata, actorName, auth.user.id, payload.model);
        } catch (error) {
          attributeError = error?.message || "AI 平台属性补全失败，请稍后重试。";
        }
        sendJson(res, 200, {
          ok: true,
          reason: result.reason,
          category: result.category,
          metadata,
          readiness: validateTikTokReadiness(attributeResult.draft, metadata),
          draft: { ...attributeResult.draft, validation: validateListingDraft(attributeResult.draft) },
          attributeFill: {
            filled: attributeResult.filled,
            skipped: attributeResult.skipped,
            rejected: attributeResult.rejected,
            error: attributeError,
          },
          checkedAt: new Date().toISOString(),
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "AI 推荐 TikTok 类目失败。" });
      }
      return;
    }

    const miaoshouFillAttributesMatch = url.pathname.match(/^\/api\/miaoshou\/listings\/([^/]+)\/fill-attributes$/);
    if (miaoshouFillAttributesMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth) || !canUseTongzhouAi(auth)) {
        sendJson(res, 403, { ok: false, message: "AI 补全平台属性需要妙手 AI 上架和同舟 AI 权限。" });
        return;
      }
      try {
        const draftId = decodeURIComponent(miaoshouFillAttributesMatch[1]);
        const current = miaoshouListing.getDraft(draftId);
        if (!current) throw new Error("未找到妙手上架草稿");
        if (current.platform !== "tiktok" || !current.categoryId) throw new Error("请先选择 TikTok 末级类目。");
        const payload = await parseRequestBody(req);
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const metadata = await miaoshouCategories.getMetadata({ site: current.site, shopId: current.shopId, cid: current.categoryId });
        const result = await fillMiaoshouPlatformAttributes(current, metadata, actorName, auth.user.id, payload.model);
        appendActionLog(auth, "AI 补全妙手平台属性", "miaoshou_listing", result.draft.sku, { draftId, filled: result.filled, skipped: result.skipped });
        sendJson(res, 200, {
          ok: true,
          metadata,
          filled: result.filled,
          skipped: result.skipped,
          rejected: result.rejected,
          readiness: validateTikTokReadiness(result.draft, metadata),
          draft: { ...result.draft, validation: validateListingDraft(result.draft) },
          checkedAt: new Date().toISOString(),
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "AI 补全平台属性失败。" });
      }
      return;
    }

    const miaoshouImagePlanMatch = url.pathname.match(/^\/api\/miaoshou\/listings\/([^/]+)\/image-plan$/);
    if (miaoshouImagePlanMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth) || !canUseTongzhouAi(auth)) {
        sendJson(res, 403, { ok: false, message: "生成商品图方案需要妙手 AI 上架和同舟 AI 权限。" });
        return;
      }
      try {
        const draftId = decodeURIComponent(miaoshouImagePlanMatch[1]);
        const current = miaoshouListing.getDraft(draftId);
        if (!current) throw new Error("未找到妙手上架草稿");
        const payload = await parseRequestBody(req);
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const result = await generateMiaoshouImagePlan(current, actorName, auth.user.id, { model: payload.model, count: payload.count });
        appendActionLog(auth, "AI 生成妙手商品图方案", "miaoshou_listing", result.draft.sku, { draftId, imageCount: result.imageBriefs.length });
        sendJson(res, 200, {
          ok: true,
          imageBriefs: result.imageBriefs,
          draft: { ...result.draft, validation: validateListingDraft(result.draft) },
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error?.message || "AI 商品图方案生成失败。" });
      }
      return;
    }

    const miaoshouListingPushMatch = url.pathname.match(/^\/api\/miaoshou\/listings\/([^/]+)\/push$/);
    if (miaoshouListingPushMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouListing(auth)) {
        sendJson(res, 403, { ok: false, message: "推送采集箱需要妙手 AI 上架权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      try {
        const actorName = auth.user?.displayName || auth.user?.username || "管理员";
        const draft = await miaoshouListing.pushDraft(decodeURIComponent(miaoshouListingPushMatch[1]), {
          confirmed: payload.confirmed === true,
          actorName,
        });
        appendActionLog(auth, "推送妙手公共采集箱", "miaoshou_listing", draft.sku, {
          draftId: draft.id,
          commonCollectBoxDetailId: draft.commonCollectBoxDetailId,
        });
        sendJson(res, 200, { ok: true, draft: { ...draft, validation: validateListingDraft(draft) } });
      } catch (error) {
        const draft = miaoshouListing.getDraft(decodeURIComponent(miaoshouListingPushMatch[1]));
        sendJson(res, error?.ambiguous ? 409 : 400, {
          ok: false,
          message: error?.message || "推送妙手公共采集箱失败。",
          draft: draft ? { ...draft, validation: validateListingDraft(draft) } : null,
        });
      }
      return;
    }

    if (url.pathname === "/api/miaoshou/config" && req.method === "POST") {
      const auth = getAuth(req);
      const payload = await parseRequestBody(req);
      const connectionFields = ["appKey", "appSecret", "scopes", "clearCredentials"];
      const automationFields = ["automationEnabled", "autoFetchWaybillDefault", "pollIntervalMinutes", "maxPackagesPerRun"];
      const updatesConnection = connectionFields.some((field) => Object.hasOwn(payload, field));
      const updatesAutomation = automationFields.some((field) => Object.hasOwn(payload, field));
      if (!updatesConnection && !updatesAutomation) {
        sendJson(res, 400, { ok: false, message: "没有需要保存的妙手配置。" });
        return;
      }
      if (updatesConnection && !canConfigureMiaoshou(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手连接配置权限。" });
        return;
      }
      if (updatesAutomation && !canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const result = miaoshouAutomation.updateConfig(payload, auth.user?.displayName || auth.user?.username || "管理员");
      appendActionLog(auth, "更新妙手 ERP 配置", "miaoshou_config", "妙手开放平台", {
        automationEnabled: result.config.automationEnabled,
        pollIntervalMinutes: result.config.pollIntervalMinutes,
        scopeCount: result.config.scopes.length,
        credentialsUpdated: Boolean(payload.appKey || payload.appSecret),
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/miaoshou/test" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canConfigureMiaoshou(auth)) {
        sendJson(res, 403, { ok: false, message: "检测授权需要妙手连接配置权限。" });
        return;
      }
      const result = await miaoshouAutomation.testConnection();
      appendActionLog(auth, "检测妙手 ERP 授权", "miaoshou_connection", "妙手开放平台", { status: "success" });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/miaoshou/shops/sync" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canConfigureMiaoshou(auth)) {
        sendJson(res, 403, { ok: false, message: "同步店铺需要妙手连接配置权限。" });
        return;
      }
      const result = await miaoshouAutomation.syncShops();
      appendActionLog(auth, "同步妙手店铺", "miaoshou_shop", "妙手店铺", { syncedCount: result.syncedCount || 0 });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/miaoshou/shops/batch" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = miaoshouAutomation.updateShops(
        payload.shopIds,
        payload,
        auth.user?.displayName || auth.user?.username || "管理员",
      );
      const summary = result.batchSummary;
      appendActionLog(
        auth,
        summary.autoApplyTrackingNo ? "批量开启店铺自动申请运单号" : "批量关闭店铺自动申请运单号",
        "miaoshou_shop",
        `${summary.requestedCount} 家妙手店铺`,
        {
          shopIds: summary.shopIds,
          autoApplyTrackingNo: summary.autoApplyTrackingNo,
          updatedCount: summary.updatedCount,
          unchangedCount: summary.unchangedCount,
        },
      );
      sendJson(res, 200, result);
      return;
    }

    const miaoshouShopMatch = url.pathname.match(/^\/api\/miaoshou\/shops\/([^/]+)$/);
    if (miaoshouShopMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const shopId = decodeURIComponent(miaoshouShopMatch[1]);
      const result = miaoshouAutomation.updateShop(shopId, payload, auth.user?.displayName || auth.user?.username || "管理员");
      const shop = result.shops.find((item) => item.shopId === shopId);
      appendActionLog(auth, shop?.autoApplyTrackingNo ? "开启店铺自动申请运单号" : "关闭店铺自动申请运单号", "miaoshou_shop", shop?.platformShopName || shop?.shopNick || shopId, {
        shopId,
        autoApplyTrackingNo: Boolean(shop?.autoApplyTrackingNo),
        autoFetchWaybill: Boolean(shop?.autoFetchWaybill),
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/miaoshou/run" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const summary = await miaoshouAutomation.runAutomation({ force: true, shopIds: payload.shopIds || [] });
      appendActionLog(auth, "手动运行妙手运单任务", "miaoshou_tracking_task", "自动申请运单号", {
        discovered: summary.discovered || 0,
        attempted: summary.attempted || 0,
        succeeded: summary.succeeded || 0,
        failed: summary.failed || 0,
      });
      sendJson(res, 200, { ...miaoshouAutomation.publicPayload(), runSummary: summary });
      return;
    }

    const miaoshouTaskRetryMatch = url.pathname.match(/^\/api\/miaoshou\/tasks\/([^/]+)\/retry$/);
    if (miaoshouTaskRetryMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const task = await miaoshouAutomation.retryTask(decodeURIComponent(miaoshouTaskRetryMatch[1]));
      appendActionLog(auth, "确认重试妙手运单任务", "miaoshou_tracking_task", task.appPackageNo || task.opOrderPackageId, {
        taskId: task.id,
        status: task.status,
      });
      sendJson(res, 200, { ...miaoshouAutomation.publicPayload(), task });
      return;
    }

    const miaoshouTaskWaybillMatch = url.pathname.match(/^\/api\/miaoshou\/tasks\/([^/]+)\/waybill$/);
    if (miaoshouTaskWaybillMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseMiaoshouAutomation(auth)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有妙手自动运单权限。" });
        return;
      }
      const task = await miaoshouAutomation.getWaybill(decodeURIComponent(miaoshouTaskWaybillMatch[1]));
      appendActionLog(auth, "获取妙手运单面单", "miaoshou_waybill", task.appPackageNo || task.opOrderPackageId, { taskId: task.id });
      sendJson(res, 200, { ...miaoshouAutomation.publicPayload(), task });
      return;
    }

    const agentApiKeyMatch = url.pathname.match(/^\/api\/agent-keys\/([^/]+)$/);
    if (agentApiKeyMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (auth.role === "guest" || !auth.user?.id || !hasPermission(auth, "api_access")) {
        sendJson(res, 401, { ok: false, message: "撤销 Agent API Key 需要先登录。" });
        return;
      }
      const keyId = decodeURIComponent(agentApiKeyMatch[1]);
      const revoked = agentApiKeyStore.revoke({ userId: auth.user.id, id: keyId });
      if (!revoked) {
        sendJson(res, 404, { ok: false, message: "Agent API Key 不存在。" });
        return;
      }
      appendActionLog(auth, "撤销 Agent API Key", "agent_api_key", revoked.name, {
        keyId: revoked.id,
        keyPrefix: revoked.keyPrefix,
      });
      sendJson(res, 200, { ok: true, key: revoked });
      return;
    }

    if (url.pathname === "/api/products/sync" && req.method === "POST") {
      await handleSync(req, res);
      return;
    }

    if (url.pathname === "/api/products" && req.method === "GET") {
      const auth = getAuth(req);
      catalogPrivateHeaders(res);
      if (!auth.user || !hasPermission(auth, "product_view")) {
        sendJson(res, auth.user ? 403 : 401, { ok: false, message: "当前账号没有产品库权限。" });
        return;
      }
      const mode = url.searchParams.get("mode") === "detail" ? "detail" : "list";
      sendJson(res, 200, {
        ok: true,
        ...productResponsePayload(cachedProducts, auth, mode),
      });
      return;
    }

    if (url.pathname === "/api/qualifications" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "qualifications")) {
        sendJson(res, 401, { ok: false, message: "查看资质库需要登录。" });
        return;
      }
      sendJson(res, 200, scopedPartnerPayload(cachedQualifications, "qualifications", getAuth(req)));
      return;
    }

    if (url.pathname === "/api/qualifications/sync" && req.method === "POST") {
      await handleQualificationSync(req, res);
      return;
    }

    if (url.pathname.startsWith("/api/qualifications/files/") && req.method === "GET") {
      if (!hasPermission(getAuth(req), "qualifications")) {
        sendJson(res, 401, { ok: false, message: "下载资质附件需要登录。" });
        return;
      }
      await handleQualificationFile(req, res, url);
      return;
    }

    if (url.pathname === "/api/assets" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "assets")) {
        sendJson(res, 401, { ok: false, message: "查看素材库需要登录。" });
        return;
      }
      sendJson(res, 200, scopedPartnerPayload(cachedAssets, "assets", getAuth(req)));
      return;
    }

    if (url.pathname === "/api/assets/sync" && req.method === "POST") {
      await handleAssetSync(req, res);
      return;
    }

    if (url.pathname === "/api/warehouse-info" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "warehouse_info")) {
        sendJson(res, 401, { ok: false, message: "查看仓库信息需要登录。" });
        return;
      }
      sendJson(res, 200, scopedPartnerPayload(cachedWarehouseInfo, "warehouseInfo", getAuth(req)));
      return;
    }

    if (url.pathname === "/api/warehouse-info/sync" && req.method === "POST") {
      await handleWarehouseInfoSync(req, res);
      return;
    }

    if (url.pathname === "/api/quick-nav" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "quick_nav")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有快捷导航权限。" });
        return;
      }
      sendJson(res, 200, buildQuickNavPayload(cachedQuickNav.categories || []));
      return;
    }

    if (url.pathname === "/api/access-audit/event" && req.method === "POST") {
      const auth = getAuth(req);
      if (!auth.user) { sendJson(res, 401, { ok: false, message: "请先登录。" }); return; }
      const activity = browserActivity(await parseRequestBody(req, 2048));
      accessAudit.append({ ...req.accessIdentity, ...activity, ip: clientIp });
      sendJson(res, 200, { ok: true });
      return;
    }
    if (url.pathname === "/api/access-audit" || url.pathname === "/api/ip-blocklist") {
      res.setHeader("Cache-Control", "no-store");
      const auth = getAuth(req);
      const canManageBlocks = auth.role === "admin" && hasPermission(auth, "users");
      if (auth.role !== "admin" || !hasPermission(auth, "action_log") ||
          (req.method !== "GET" && !canManageBlocks)) {
        sendJson(res, 403, { ok: false, message: "当前账号无权执行此操作。" });
        return;
      }
      if (url.pathname === "/api/access-audit" && req.method === "GET") {
        const data = await accessAudit.list(Object.fromEntries(url.searchParams));
        sendJson(res, 200, { ok: true, ...data, clientIp, canManageBlocks });
        return;
      }
      if (url.pathname === "/api/ip-blocklist" && ["GET", "POST"].includes(req.method)) {
        if (req.method === "POST") {
          const body = await parseRequestBody(req, 4096);
          const ip = await accessAudit.change(body?.action, body, auth.user, clientIp);
          appendActionLog(auth, body.action === "add" ? "封禁 IP" : "解除 IP 封禁", "ip_blocklist", ip,
            { reason: body.action === "add" ? body.reason : "管理员解除封禁" });
        }
        sendJson(res, 200, { ok: true, ...accessAudit.rules(clientIp), canManageBlocks });
        return;
      }
      sendJson(res, 405, { ok: false, message: "请求方式无效。" });
      return;
    }

    if (url.pathname === "/api/login-audit" && req.method === "GET") {
      const auth = getAuth(req);
      if (auth.role !== "admin" || !hasPermission(auth, "action_log")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有登录日志权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ok: true, ...loginAudit.list(Object.fromEntries(url.searchParams)) });
      return;
    }

    if (url.pathname === "/api/action-log" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "action_log")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有操作日志权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      const filters = Object.fromEntries(url.searchParams);
      sendJson(res, 200, loginAudit.actions && Object.keys(filters).length
        ? loginAudit.actions.list(filters) : publicActionLog());
      return;
    }

    if (url.pathname === "/api/distributor-applications" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "users")) {
        sendJson(res, 401, { ok: false, message: "当前账号没有用户管理权限。" });
        return;
      }
      const view = url.searchParams.get("view") === "archived" ? "archived" : "active";
      sendJson(res, 200, publicDistributorApplications(view));
      return;
    }

    if (url.pathname === "/api/distributor-applications" && req.method === "POST") {
      const source = safeClientIp(req);
      const wait = applicationThrottle.check(source);
      if (wait) { res.setHeader("Retry-After", String(wait)); sendJson(res, 429, { ok: false, message: "请稍后再提交申请。" }); return; }
      applicationThrottle.record(source);
      const payload = await parseRequestBody(req, 8 * 1024);
      const application = createDistributorApplication(payload);
      sendJson(res, 201, { ok: true, application });
      return;
    }

    const distributorApplicationStatusMatch = url.pathname.match(/^\/api\/distributor-applications\/([^/]+)\/status$/);
    if (distributorApplicationStatusMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "更新分销账号申请需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const view = url.searchParams.get("view") === "archived" ? "archived" : "active";
      const { application, changed, previousStatus } = updateDistributorApplicationStatus(
        decodeURIComponent(distributorApplicationStatusMatch[1]), String(payload.status || ""), String(payload.expectedStatus || ""),
      );
      if (changed) {
        const action = application.status === "rejected" ? "拒绝并归档分销账号申请" : previousStatus === "rejected" ? "恢复分销账号申请" : "更新分销账号申请状态";
        appendActionLog(auth, action, "distributor_application", application.companyName, { applicationId: application.id, status: application.status, previousStatus });
      }
      sendJson(res, 200, { ...publicDistributorApplications(view), application });
      return;
    }

    if (url.pathname === "/api/wecom-notifications" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "notifications")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有企业微信通知权限。" });
        return;
      }
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    if (url.pathname === "/api/wecom-notifications/stockup-preview" && req.method === "GET") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "预览备货预警长图需要管理员登录。" });
        return;
      }
      const stockup = buildCurrentStockupPayload({ notify: false, reason: "wecom_preview" });
      const report = await renderStockupWarningReport(stockup);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": report.buffer.length,
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="stockup-warning-${report.model.reportDate || "preview"}.png"`,
      });
      res.end(report.buffer);
      return;
    }

    if (url.pathname === "/api/wecom-notifications/stockup-test" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "notifications")) {
        sendJson(res, 401, { ok: false, message: "测试发送备货预警长图需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const configuredRobots = cachedWecomNotifications.robots || [];
      const selectedRobotIds = normalizeWecomRobotIds(payload.robotIds);
      const activeRobots = configuredRobots.filter((robot) => selectedRobotIds.includes(robot.id) && robot.enabled);
      if (!activeRobots.length) {
        sendJson(res, 400, { ok: false, message: "请先在备货预警场景中选择至少一个已启用的企业微信机器人。" });
        return;
      }

      const stockup = buildCurrentStockupPayload({ notify: false, reason: "wecom_stockup_test" });
      const extraText = String(payload.extraText || "").trim();
      const linkUrl = absoluteNotificationLink(payload.linkUrl, "#stockup-recommendations");
      const visibleItems = (stockup.recommendations || []).slice(0, 8);
      const fallbackContent = [
        "### 备货建议提醒（测试）",
        `当前有 ${stockup.counts?.recommendations || 0} 个 SKU 需要关注备货，净建议备货 ${stockup.counts?.netRecommendedQty || 0} 件。`,
        extraText,
        visibleItems.map(stockupMarkdownItem).join("\n\n"),
        notificationLinkLine(linkUrl, "查看备货中心"),
      ].filter(Boolean).join("\n\n");
      const robotIds = activeRobots.map((robot) => robot.id);
      let report = null;
      let imageResults = [];
      let linkResults = [];
      let fallbackResults = [];
      let renderError = "";

      try {
        report = await renderStockupWarningReport(stockup);
        imageResults = await sendWecomImageNotification(robotIds, report.buffer);
        const imageSuccessRobotIds = imageResults.filter((item) => item.ok).map((item) => item.robotId);
        const imageFailedRobotIds = imageResults.filter((item) => !item.ok).map((item) => item.robotId);
        const linkContent = buildStockupWarningLinkMarkdown(report.model, { linkUrl, extraText });
        linkResults = imageSuccessRobotIds.length ? await sendWecomNotification(imageSuccessRobotIds, linkContent) : [];
        fallbackResults = imageFailedRobotIds.length ? await sendWecomNotification(imageFailedRobotIds, fallbackContent) : [];
      } catch (error) {
        renderError = error?.message || "长图生成失败";
        fallbackResults = await sendWecomNotification(robotIds, fallbackContent);
      }

      const deliveries = summarizeStockupWarningDeliveries({
        robots: activeRobots,
        imageResults,
        linkResults,
        fallbackResults,
        renderError,
      });
      const failed = deliveries.filter((item) => !item.ok);
      appendActionLog(auth, "测试发送备货预警长图", "wecom_scene", "备货预警长图", {
        robotCount: deliveries.length,
        failedCount: failed.length,
        recommendationCount: stockup.counts?.recommendations || 0,
        fallbackCount: deliveries.filter((item) => item.fallbackSent).length,
      });
      sendJson(res, 200, {
        ...publicWecomNotificationPayload(),
        results: deliveries.map(({ robotId, ok, message }) => ({ robotId, ok, message })),
        deliveries,
        report: {
          recommendationCount: stockup.counts?.recommendations || 0,
          imageBytes: report?.buffer?.length || 0,
          renderError,
        },
      });
      return;
    }

    if (url.pathname === "/api/wecom-notifications/robots" && req.method === "POST") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "配置企业微信机器人需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const now = new Date().toISOString();
      const id = String(payload.id || "").trim();
      const existingRobot = (cachedWecomNotifications.robots || []).find((item) => item.id === id);
      const webhookInput = String(payload.webhookUrl || "").trim();
      let webhookUrl = existingRobot?.webhookUrl || "";
      if (webhookInput) {
        try {
          webhookUrl = normalizeWecomWebhook(webhookInput);
        } catch (error) {
          sendJson(res, 400, { ok: false, message: error.message || "企业微信机器人 webhook 地址格式不正确。" });
          return;
        }
      }
      const robot = {
        id: id || wecomId("robot"),
        name: String(payload.name || "").trim(),
        webhookUrl,
        enabled: payload.enabled !== false,
        createdAt: existingRobot?.createdAt || payload.createdAt || now,
        updatedAt: now,
        lastSentAt: existingRobot?.lastSentAt || payload.lastSentAt || "",
        lastError: existingRobot?.lastError || payload.lastError || "",
      };
      if (!robot.name || !robot.webhookUrl) {
        sendJson(res, 400, { ok: false, message: "机器人名称和 webhook 地址不能为空。" });
        return;
      }
      cachedWecomNotifications.robots = [
        ...(cachedWecomNotifications.robots || []).filter((item) => item.id !== robot.id),
        robot,
      ];
      cachedWecomNotifications.updatedAt = now;
      saveWecomNotificationCache();
      appendActionLog(getAuth(req), existingRobot ? "更新企业微信机器人" : "新增企业微信机器人", "wecom_robot", robot.name, {
        enabled: robot.enabled,
      });
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    if (url.pathname === "/api/wecom-notifications/project-teams" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "notifications")) {
        sendJson(res, 401, { ok: false, message: "配置项目通知群需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const rawTeams = Array.isArray(payload.projectTeams) ? payload.projectTeams : [];
      const projectTeams = normalizeWecomProjectTeams(rawTeams);
      if (projectTeams.length !== rawTeams.length) {
        sendJson(res, 400, { ok: false, message: "项目团队名称或标识不正确，或存在重复标识。" });
        return;
      }
      const robotIds = new Set((cachedWecomNotifications.robots || []).map((robot) => robot.id));
      const unknownRobotIds = projectTeams.flatMap((team) => team.robotIds).filter((id) => !robotIds.has(id));
      if (unknownRobotIds.length) {
        sendJson(res, 400, { ok: false, message: `项目团队引用了不存在的机器人：${[...new Set(unknownRobotIds)].join("、")}` });
        return;
      }
      cachedWecomNotifications = buildWecomNotificationPayload({
        ...cachedWecomNotifications,
        projectTeams,
        updatedAt: new Date().toISOString(),
      });
      saveWecomNotificationCache();
      appendActionLog(auth, "更新项目群通知路由", "wecom_project_team", `${projectTeams.length} 个项目团队`, {
        teamIds: projectTeams.map((team) => team.id),
      });
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    const projectTeamTestMatch = url.pathname.match(/^\/api\/wecom-notifications\/project-teams\/([^/]+)\/test$/);
    if (projectTeamTestMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "notifications")) {
        sendJson(res, 401, { ok: false, message: "测试项目通知群需要管理员登录。" });
        return;
      }
      const teamId = decodeURIComponent(projectTeamTestMatch[1]);
      const team = normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams).find((item) => item.id === teamId);
      if (!team) {
        sendJson(res, 404, { ok: false, message: "项目团队不存在，请先保存配置。" });
        return;
      }
      if (!team.enabled || !team.robotIds.length) {
        sendJson(res, 400, { ok: false, message: "请先启用团队并至少选择一个群机器人。" });
        return;
      }
      const results = await sendWecomNotification(team.robotIds, [
        "### 海外仓协同项目群通知测试",
        `项目团队：${team.name}`,
        "配置成功。后续仓库处理进度会按提报时冻结的项目团队发送到本群。",
      ].join("\n\n"), team.mentionUserIds);
      appendActionLog(auth, "测试项目群通知", "wecom_project_team", team.name, {
        robotCount: team.robotIds.length,
        failedCount: results.filter((item) => !item.ok).length,
      });
      sendJson(res, 200, { ok: true, results, ...publicWecomNotificationPayload() });
      return;
    }

    const wecomRobotMatch = url.pathname.match(/^\/api\/wecom-notifications\/robots\/([^/]+)$/);
    if (wecomRobotMatch && req.method === "DELETE") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "删除企业微信机器人需要管理员登录。" });
        return;
      }
      const robotId = decodeURIComponent(wecomRobotMatch[1]);
      const deletedRobot = (cachedWecomNotifications.robots || []).find((robot) => robot.id === robotId);
      cachedWecomNotifications.robots = (cachedWecomNotifications.robots || []).filter((robot) => robot.id !== robotId);
      cachedWecomNotifications.schedules = (cachedWecomNotifications.schedules || []).map((schedule) => ({ ...schedule, robotIds: schedule.robotIds.filter((id) => id !== robotId) }));
      cachedWecomNotifications.projectTeams = normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams)
        .map((team) => ({ ...team, robotIds: team.robotIds.filter((id) => id !== robotId) }));
      for (const scene of Object.values(cachedWecomNotifications.scenes || {})) {
        scene.robotIds = (scene.robotIds || []).filter((id) => id !== robotId);
        if (scene.warehouseRobotIds && typeof scene.warehouseRobotIds === "object") {
          scene.warehouseRobotIds = Object.fromEntries(Object.entries(scene.warehouseRobotIds)
            .map(([warehouseId, robotIds]) => [warehouseId, (robotIds || []).filter((id) => id !== robotId)])
            .filter(([, robotIds]) => robotIds.length));
        }
      }
      cachedWecomNotifications.updatedAt = new Date().toISOString();
      saveWecomNotificationCache();
      appendActionLog(getAuth(req), "删除企业微信机器人", "wecom_robot", deletedRobot?.name || robotId, {
        robotId,
      });
      if (deletedRobot) {
        agentIndexLayer.recordDeletion({
          type: "notification_robot",
          nativeId: robotId,
        });
      }
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    if (url.pathname === "/api/wecom-notifications/schedules" && req.method === "POST") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "配置定时通知需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const now = new Date().toISOString();
      const schedule = {
        id: String(payload.id || wecomId("schedule")),
        name: String(payload.name || "").trim(),
        robotIds: normalizeWecomRobotIds(payload.robotIds),
        enabled: payload.enabled !== false,
        mode: payload.mode === "interval" ? "interval" : "daily",
        time: normalizeWecomDailyTime(payload.time, "09:00"),
        intervalMinutes: Math.max(5, Math.min(1440, Number(payload.intervalMinutes) || 60)),
        text: String(payload.text || "").trim(),
        linkUrl: String(payload.linkUrl || "").trim(),
        linkText: String(payload.linkText || "查看详情").trim(),
        createdAt: payload.createdAt || now,
        updatedAt: now,
        lastSentAt: payload.lastSentAt || "",
        lastRunKey: payload.lastRunKey || "",
        lastError: payload.lastError || "",
      };
      if (!schedule.name || !schedule.robotIds.length || !schedule.text) {
        sendJson(res, 400, { ok: false, message: "定时通知名称、机器人和推送文字不能为空。" });
        return;
      }
      if (schedule.mode === "daily" && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(payload.time || ""))) {
        sendJson(res, 400, { ok: false, message: "定时推送时间格式不正确，请选择 00:00 至 23:59 的北京时间。" });
        return;
      }
      const recipientCheck = validateExplicitWecomRecipients(schedule.robotIds, "定时推送");
      if (!recipientCheck.ok) {
        sendJson(res, 400, { ok: false, message: recipientCheck.message });
        return;
      }
      schedule.robotIds = recipientCheck.robotIds;
      cachedWecomNotifications.schedules = [
        ...(cachedWecomNotifications.schedules || []).filter((item) => item.id !== schedule.id),
        schedule,
      ];
      cachedWecomNotifications.updatedAt = now;
      saveWecomNotificationCache();
      appendActionLog(getAuth(req), payload.id ? "更新定时推送" : "新增定时推送", "wecom_schedule", schedule.name, {
        enabled: schedule.enabled,
        mode: schedule.mode,
        robotCount: schedule.robotIds.length,
      });
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    const wecomScheduleMatch = url.pathname.match(/^\/api\/wecom-notifications\/schedules\/([^/]+)$/);
    if (wecomScheduleMatch && req.method === "DELETE") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "删除定时通知需要管理员登录。" });
        return;
      }
      const scheduleId = decodeURIComponent(wecomScheduleMatch[1]);
      const deletedSchedule = (cachedWecomNotifications.schedules || []).find((schedule) => schedule.id === scheduleId);
      cachedWecomNotifications.schedules = (cachedWecomNotifications.schedules || []).filter((schedule) => schedule.id !== scheduleId);
      cachedWecomNotifications.updatedAt = new Date().toISOString();
      saveWecomNotificationCache();
      appendActionLog(getAuth(req), "删除定时推送", "wecom_schedule", deletedSchedule?.name || scheduleId, {
        scheduleId,
      });
      if (deletedSchedule) {
        agentIndexLayer.recordDeletion({
          type: "notification_schedule",
          nativeId: scheduleId,
        });
      }
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    if (url.pathname === "/api/wecom-notifications/scenes" && req.method === "POST") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "配置场景通知需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const stockupSceneInput = payload.scenes?.stockupRecommendation;
      if (stockupSceneInput?.enabled && ["daily", "both"].includes(stockupSceneInput.triggerMode)
        && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(stockupSceneInput.scheduleTime || ""))) {
        sendJson(res, 400, { ok: false, message: "备货预警定时推送时间格式不正确，请选择有效的北京时间。", sceneKey: "stockupRecommendation" });
        return;
      }
      const nextNotifications = buildWecomNotificationPayload({
        ...cachedWecomNotifications,
        scenes: {
          ...cachedWecomNotifications.scenes,
          ...(payload.scenes || {}),
        },
        updatedAt: new Date().toISOString(),
      });
      const previousExcludedWarehouseIds = normalizeWecomRobotIds(cachedWecomNotifications.scenes?.stockupRecommendation?.excludedWarehouseIds).sort();
      const nextExcludedWarehouseIds = normalizeWecomRobotIds(nextNotifications.scenes?.stockupRecommendation?.excludedWarehouseIds).sort();
      const warehouseExclusionsChanged = JSON.stringify(previousExcludedWarehouseIds) !== JSON.stringify(nextExcludedWarehouseIds);
      if (warehouseExclusionsChanged) {
        nextNotifications.scenes.stockupRecommendation.lastSignature = "";
        nextNotifications.scenes.stockupRecommendation.lastItemKeys = [];
      }
      if (nextNotifications.scenes.stockupRequestProgress.enabled
        && !nextNotifications.scenes.stockupRequestProgress.progressNodes.length) {
        sendJson(res, 400, {
          ok: false,
          message: "备货需求进度通知已启用，但尚未选择任何关键推送节点。默认不推送，请先勾选需要通知运营群的节点。",
          sceneKey: "stockupRequestProgress",
        });
        return;
      }
      const sceneEntries = Object.entries(nextNotifications.scenes || {});
      for (const [sceneKey, scene] of sceneEntries) {
        if (!scene?.enabled) continue;
        const warehouseRobotIds = sceneKey === "afterSalesNew"
          ? Object.values(scene.warehouseRobotIds || {}).flatMap((ids) => normalizeWecomRobotIds(ids))
          : [];
        const allRobotIds = [...new Set([...normalizeWecomRobotIds(scene.robotIds), ...warehouseRobotIds])];
        const sceneLabels = {
          stockupRequestSubmitted: "新备货需求提交",
          stockupRequestProgress: "备货需求进度",
          stockupRecommendation: "备货预警",
          inventorySnapshot: "库存快照",
          qualificationExpiry: "资质到期",
          afterSalesNew: "新售后/仓库工单",
          afterSalesProgress: "协同进度",
          ozonFulfillmentFailure: "Ozon 自动履约异常",
        };
        const recipientCheck = validateExplicitWecomRecipients(allRobotIds, `${sceneLabels[sceneKey] || "场景"}通知`);
        if (!recipientCheck.ok) {
          sendJson(res, 400, { ok: false, message: recipientCheck.message, sceneKey });
          return;
        }
      }
      cachedWecomNotifications = nextNotifications;
      saveWecomNotificationCache();
      if (warehouseExclusionsChanged) invalidateDerivedResponses();
      appendActionLog(getAuth(req), "更新企业微信场景配置", "wecom_scene", "场景推送", {
        sceneKeys: Object.keys(payload.scenes || {}),
        excludedWarehouseIds: nextExcludedWarehouseIds,
      });
      sendJson(res, 200, publicWecomNotificationPayload());
      return;
    }

    if (url.pathname === "/api/wecom-notifications/operating-summary" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "notifications")) {
        sendJson(res, 401, { ok: false, message: "发送今日经营摘要需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const content = buildOperatingSummaryMarkdown({
        extraText: payload.extraText,
        linkUrl: payload.linkUrl,
        linkText: payload.linkText,
      });
      if (payload.dryRun === true) {
        sendJson(res, 200, { ok: true, content, results: [], ...publicWecomNotificationPayload() });
        return;
      }
      const recipientCheck = validateExplicitWecomRecipients(payload.robotIds, "经营摘要");
      if (!recipientCheck.ok) {
        sendJson(res, 400, { ok: false, message: recipientCheck.message });
        return;
      }
      const results = await sendWecomNotification(recipientCheck.robotIds, content);
      const failed = results.filter((item) => !item.ok);
      appendActionLog(auth, "发送今日经营摘要", "wecom_summary", "今日经营摘要", {
        robotCount: recipientCheck.robotIds.length,
        failedCount: failed.length,
      });
      sendJson(res, 200, { ok: true, results, ...publicWecomNotificationPayload() });
      return;
    }

    if (url.pathname === "/api/wecom-notifications/test" && req.method === "POST") {
      if (!canManageModule(getAuth(req), "notifications")) {
        sendJson(res, 401, { ok: false, message: "测试企业微信通知需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const recipientCheck = validateExplicitWecomRecipients(payload.robotIds, "测试推送");
      if (!recipientCheck.ok) {
        sendJson(res, 400, { ok: false, message: recipientCheck.message });
        return;
      }
      const content = [
        "### 同舟供应链通知测试",
        String(payload.text || "这是一条企业微信机器人测试消息。").trim(),
        notificationLinkLine(payload.linkUrl, payload.linkText || "查看详情"),
      ].filter(Boolean).join("\n\n");
      const results = await sendWecomNotification(recipientCheck.robotIds, content);
      sendJson(res, 200, { ok: true, results, ...publicWecomNotificationPayload() });
      return;
    }

    if (url.pathname === "/api/quick-nav/categories" && req.method === "POST") {
      if (!canManageModule(getAuth(req), "quick_nav")) {
        sendJson(res, 401, { ok: false, message: "创建快捷导航分类需要管理员登录。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const name = String(payload.name || "").trim();
      if (!name) {
        sendJson(res, 400, { ok: false, message: "分类名称不能为空。" });
        return;
      }

      const now = new Date().toISOString();
      const category = {
        id: quickNavId("cat"),
        name,
        description: String(payload.description || "").trim(),
        sortOrder: numberOrZero(payload.sortOrder),
        createdAt: now,
        updatedAt: now,
        links: [],
      };
      cachedQuickNav.categories = [
        ...(cachedQuickNav.categories || []),
        category,
      ];
      saveQuickNavCache();
      appendActionLog(getAuth(req), "新增快捷导航分类", "quick_nav_category", category.name, {
        categoryId: category.id,
      });
      sendJson(res, 201, cachedQuickNav);
      return;
    }

    const quickNavCategoryMatch = url.pathname.match(/^\/api\/quick-nav\/categories\/([^/]+)$/);
    if (quickNavCategoryMatch && req.method === "DELETE") {
      if (!canManageModule(getAuth(req), "quick_nav")) {
        sendJson(res, 401, { ok: false, message: "删除快捷导航分类需要管理员登录。" });
        return;
      }

      const categoryId = decodeURIComponent(quickNavCategoryMatch[1]);
      const deletedCategory = (cachedQuickNav.categories || []).find((category) => category.id === categoryId);
      const before = (cachedQuickNav.categories || []).length;
      cachedQuickNav.categories = (cachedQuickNav.categories || []).filter((category) => category.id !== categoryId);
      if ((cachedQuickNav.categories || []).length === before) {
        sendJson(res, 404, { ok: false, message: "分类不存在。" });
        return;
      }
      saveQuickNavCache();
      appendActionLog(getAuth(req), "删除快捷导航分类", "quick_nav_category", deletedCategory?.name || categoryId, {
        categoryId,
        linkCount: deletedCategory?.links?.length || 0,
      });
      agentIndexLayer.recordDeletion({
        type: "quick_nav_category",
        nativeId: categoryId,
      });
      for (const link of deletedCategory?.links || []) {
        agentIndexLayer.recordDeletion({
          type: "quick_nav_link",
          nativeId: link.id,
        });
      }
      sendJson(res, 200, cachedQuickNav);
      return;
    }

    const quickNavLinksMatch = url.pathname.match(/^\/api\/quick-nav\/categories\/([^/]+)\/links$/);
    if (quickNavLinksMatch && req.method === "POST") {
      if (!canManageModule(getAuth(req), "quick_nav")) {
        sendJson(res, 401, { ok: false, message: "创建快捷方式需要管理员登录。" });
        return;
      }

      const categoryId = decodeURIComponent(quickNavLinksMatch[1]);
      const category = (cachedQuickNav.categories || []).find((item) => item.id === categoryId);
      if (!category) {
        sendJson(res, 404, { ok: false, message: "分类不存在。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const title = String(payload.title || "").trim();
      if (!title) {
        sendJson(res, 400, { ok: false, message: "快捷方式名称不能为空。" });
        return;
      }

      let safeUrl = "";
      try {
        safeUrl = normalizeQuickNavUrl(payload.url);
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error.message || "链接格式不正确。" });
        return;
      }
      if (!safeUrl) {
        sendJson(res, 400, { ok: false, message: "链接不能为空。" });
        return;
      }

      const now = new Date().toISOString();
      const link = {
        id: quickNavId("link"),
        categoryId,
        title,
        url: safeUrl,
        description: String(payload.description || "").trim(),
        sortOrder: numberOrZero(payload.sortOrder),
        createdAt: now,
        updatedAt: now,
      };
      category.links = [
        ...(category.links || []),
        link,
      ];
      category.updatedAt = now;
      saveQuickNavCache();
      appendActionLog(getAuth(req), "新增快捷导航链接", "quick_nav_link", link.title, {
        categoryId,
        categoryName: category.name,
        linkId: link.id,
      });
      sendJson(res, 201, cachedQuickNav);
      return;
    }

    const quickNavLinkMatch = url.pathname.match(/^\/api\/quick-nav\/categories\/([^/]+)\/links\/([^/]+)$/);
    if (quickNavLinkMatch && req.method === "DELETE") {
      if (!canManageModule(getAuth(req), "quick_nav")) {
        sendJson(res, 401, { ok: false, message: "删除快捷方式需要管理员登录。" });
        return;
      }

      const categoryId = decodeURIComponent(quickNavLinkMatch[1]);
      const linkId = decodeURIComponent(quickNavLinkMatch[2]);
      const category = (cachedQuickNav.categories || []).find((item) => item.id === categoryId);
      if (!category) {
        sendJson(res, 404, { ok: false, message: "分类不存在。" });
        return;
      }
      const deletedLink = (category.links || []).find((link) => link.id === linkId);
      const before = (category.links || []).length;
      category.links = (category.links || []).filter((link) => link.id !== linkId);
      if (category.links.length === before) {
        sendJson(res, 404, { ok: false, message: "快捷方式不存在。" });
        return;
      }
      category.updatedAt = new Date().toISOString();
      saveQuickNavCache();
      appendActionLog(getAuth(req), "删除快捷导航链接", "quick_nav_link", deletedLink?.title || linkId, {
        categoryId,
        categoryName: category.name,
        linkId,
      });
      agentIndexLayer.recordDeletion({
        type: "quick_nav_link",
        nativeId: linkId,
      });
      sendJson(res, 200, cachedQuickNav);
      return;
    }

    if (["/api/ai/agent/context", "/api/ai/agent/chat"].includes(url.pathname)) {
      sendJson(res, 410, {
        ok: false,
        code: "tongzhou_navigator_retired",
        message: "同舟领航员已停止服务，请使用 Hermes 智能体工作台。",
        href: "#hermes-agent",
      });
      return;
    }

    if (url.pathname === "/api/ai/config" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "查看同舟AI配置需要登录并拥有同舟AI权限。" });
        return;
      }
      sendJson(res, 200, tongzhouCanvasAi.publicConfig(auth.user.id));
      return;
    }

    if (url.pathname === "/api/ai/config" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "配置同舟AI需要登录并拥有同舟AI权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      try {
        const config = await tongzhouCanvasAi.saveUserConfig(auth.user.id, payload);
        appendActionLog(auth, payload.clearKey ? "清除个人同舟画布密钥" : "更新个人同舟画布配置", "tongzhou_ai_config", auth.user.id, {
          models: config.models,
          workflows: config.workflows,
        });
        sendJson(res, 200, config);
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "保存同舟画布配置失败。"));
      }
      return;
    }

    if (url.pathname === "/api/ai/config/refresh" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "刷新同舟画布能力需要登录并拥有同舟AI权限。" });
        return;
      }
      try {
        sendJson(res, 200, await tongzhouCanvasAi.refreshCatalog(auth.user.id));
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "刷新同舟画布能力失败。"));
      }
      return;
    }

    if (url.pathname === "/api/ai/jobs" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "查看同舟AI任务需要登录。" });
        return;
      }
      sendJson(res, 200, { ok: true, jobs: tongzhouCanvasAi.listJobs(auth.user.id) });
      return;
    }

    if (url.pathname === "/api/ai/jobs" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录并拥有同舟AI权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      try {
        const job = payload.kind === "workflow"
          ? await tongzhouCanvasAi.submitWorkflowRun(auth.user.id, payload)
          : await tongzhouCanvasAi.submitModelTask(auth.user.id, payload);
        appendActionLog(auth, payload.kind === "workflow" ? "提交同舟画布工作流" : "提交同舟画布生成任务", "tongzhou_ai_job", job.id, {
          kind: job.kind,
          category: job.category,
          model: job.model,
          workflowId: job.workflowId,
        });
        sendJson(res, 202, { ok: true, job });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "提交同舟AI任务失败。"));
      }
      return;
    }

    const canvasAiJobMatch = url.pathname.match(/^\/api\/ai\/jobs\/([^/]+)$/);
    if (canvasAiJobMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "查看同舟AI任务需要登录。" });
        return;
      }
      try {
        const job = await tongzhouCanvasAi.pollJob(auth.user.id, decodeURIComponent(canvasAiJobMatch[1]));
        sendJson(res, 200, { ok: true, job });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "读取同舟AI任务失败。"));
      }
      return;
    }

    if (url.pathname.startsWith("/api/ai/uploads/") && req.method === "GET") {
      catalogPrivateHeaders(res);
      if (!canUseTongzhouAi(catalogImageAuth(req))) { sendJson(res, 403, { ok: false, message: "当前账号没有访问参考图的权限。" }); return; }
      const fileName = decodeURIComponent(url.pathname.replace("/api/ai/uploads/", ""));
      if (!/^[a-z0-9-]+\.(png|jpg|jpeg|webp|gif)$/i.test(fileName)) {
        sendJson(res, 400, { ok: false, message: "文件名不正确。" });
        return;
      }
      const filePath = resolve(aiUploadDir, fileName);
      if (!existsSync(filePath)) {
        sendJson(res, 404, { ok: false, message: "图片不存在。" });
        return;
      }
      res.writeHead(200, {
        "Content-Type": mimeFromExtension(fileName),
        "Cache-Control": "private, no-store",
      });
      res.end(readFileSync(filePath));
      return;
    }

    if (url.pathname === "/api/ai/uploads" && req.method === "POST") {
      if (!canUseTongzhouAi(getAuth(req))) {
        sendJson(res, 401, { ok: false, message: "上传同舟AI参考图需要登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const upload = saveAiUpload(payload, req);
      sendJson(res, 201, { ok: true, upload });
      return;
    }

    if (url.pathname === "/api/ai/text/stream" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      if (!aiMessagesFromPayload(payload, auth).length) {
        sendJson(res, 400, { ok: false, message: "请输入文本任务。" });
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
    "Access-Control-Allow-Origin": corsAllowedOrigin,
      });

      try {
        const directAnswer = aiDirectSafeContextAnswer(payload, auth);
        if (directAnswer) {
          sendSse(res, "delta", { delta: directAnswer });
          sendSse(res, "done", { ok: true, direct: true });
        } else {
          const messages = aiMessagesFromPayload(payload, auth).map((message) => ({
            role: message.role,
            content: aiContentToText(message.content),
          })).filter((message) => message.content);
          const job = await tongzhouCanvasAi.submitModelTask(auth.user.id, {
            category: "chat",
            model: payload.model,
            messages,
            params: {
              temperature: Number.isFinite(Number(payload.temperature)) ? Number(payload.temperature) : 0.7,
              max_tokens: Number.isFinite(Number(payload.maxTokens)) ? Number(payload.maxTokens) : 2048,
            },
          });
          const completed = await tongzhouCanvasAi.waitForJob(auth.user.id, job.id);
          if (completed.output?.text) sendSse(res, "delta", { delta: completed.output.text });
          sendSse(res, "done", { ok: true, jobId: completed.id });
        }
      } catch (error) {
        sendSse(res, "error", { message: error.message || "同舟AI 对话失败。" });
      } finally {
        res.end();
      }
      return;
    }

    if (url.pathname === "/api/ai/text" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const messages = aiMessagesFromPayload(payload, auth);
      if (!messages.length) {
        sendJson(res, 400, { ok: false, message: "请输入文本任务。" });
        return;
      }
      const directAnswer = aiDirectSafeContextAnswer(payload, auth);
      if (directAnswer) {
        sendJson(res, 200, {
          ok: true,
          model: "TZ-Context",
          answer: directAnswer,
          direct: true,
        });
        return;
      }
      try {
        const canvasMessages = messages.map((message) => ({ role: message.role, content: aiContentToText(message.content) })).filter((message) => message.content);
        const job = await tongzhouCanvasAi.submitModelTask(auth.user.id, {
          category: "chat",
          model: payload.model,
          messages: canvasMessages,
          params: {
            temperature: Number.isFinite(Number(payload.temperature)) ? Number(payload.temperature) : 0.7,
            max_tokens: Number.isFinite(Number(payload.maxTokens)) ? Number(payload.maxTokens) : 2048,
          },
        });
        const completed = await tongzhouCanvasAi.waitForJob(auth.user.id, job.id);
        sendJson(res, 200, { ok: true, model: completed.model, answer: completed.output?.text || "", jobId: completed.id });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "同舟AI 对话失败。"));
      }
      return;
    }

    if (url.pathname === "/api/ai/image" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const prompt = String(payload.prompt || "").trim();
      if (!prompt) {
        sendJson(res, 400, { ok: false, message: "请输入图片提示词。" });
        return;
      }
      try {
        const referenceImages = normalizeAiReferenceImages(payload.referenceImages);
        const job = await tongzhouCanvasAi.submitModelTask(auth.user.id, {
          category: "image",
          model: payload.model,
          prompt: aiReferencedProductPrompt(prompt, referenceImages.length),
          images: referenceImages,
          params: {
            size: String(payload.size || "1024x1024"),
            resolution: String(payload.size || "1024x1024"),
            ...(payload.quality ? { quality: String(payload.quality) } : {}),
            ...(payload.style ? { style: String(payload.style) } : {}),
            ...(Number.isFinite(Number(payload.seed)) ? { seed: Number(payload.seed) } : {}),
            ...(payload.negativePrompt ? { negativePrompt: String(payload.negativePrompt) } : {}),
          },
        });
        const completed = await tongzhouCanvasAi.waitForJob(auth.user.id, job.id);
        sendJson(res, 200, {
          ok: true,
          model: completed.model,
          images: [completed.output?.url, ...(completed.output?.urls || [])].filter(Boolean),
          imageMode: referenceImages.length ? "reference-edit" : "generation",
          referenceCount: referenceImages.length,
          warnings: Number(payload.n) > 1 ? ["同舟画布单次任务按模型返回结果；如需多张请重复生成。"] : [],
          jobId: completed.id,
        });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "同舟AI 图片生成失败。"));
      }
      return;
    }

    if (url.pathname === "/api/ai/video" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const prompt = String(payload.prompt || "").trim();
      if (!prompt) {
        sendJson(res, 400, { ok: false, message: "请输入视频提示词。" });
        return;
      }
      try {
        const referenceImages = normalizeAiReferenceImages([
          ...(Array.isArray(payload.referenceImages) ? payload.referenceImages : []),
          payload.imageUrl,
          payload.firstFrameUrl,
          payload.lastFrameUrl,
        ]);
        const job = await tongzhouCanvasAi.submitModelTask(auth.user.id, {
          category: "video",
          model: payload.model,
          prompt,
          images: referenceImages,
          params: {
            duration: Number(payload.duration) || 5,
            aspectRatio: String(payload.aspectRatio || "16:9"),
            ...(payload.resolution ? { resolution: String(payload.resolution) } : {}),
            ...(Number.isFinite(Number(payload.seed)) ? { seed: Number(payload.seed) } : {}),
            ...(payload.negativePrompt ? { negativePrompt: String(payload.negativePrompt) } : {}),
            ...(payload.cameraControl ? { cameraControl: String(payload.cameraControl) } : {}),
            ...(Number.isFinite(Number(payload.motionStrength)) ? { motionStrength: Number(payload.motionStrength) } : {}),
          },
        });
        sendJson(res, 202, { ok: true, model: job.model, taskId: job.id, status: job.status, videoUrl: "", jobId: job.id });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "同舟AI 视频任务提交失败。"));
      }
      return;
    }

    const aiVideoStatusMatch = url.pathname.match(/^\/api\/ai\/video\/([^/]+)$/);
    if (aiVideoStatusMatch && req.method === "GET") {
      const auth = getAuth(req);
      if (!canUseTongzhouAi(auth)) {
        sendJson(res, 401, { ok: false, message: "使用同舟AI需要登录。" });
        return;
      }
      const taskId = decodeURIComponent(aiVideoStatusMatch[1]);
      try {
        const job = await tongzhouCanvasAi.pollJob(auth.user.id, taskId);
        const remoteVideoUrl = job.output?.url || job.output?.urls?.[0] || "";
        sendJson(res, 200, { ok: true, taskId, model: job.model, videoUrl: remoteVideoUrl, remoteVideoUrl, status: job.status, jobId: job.id });
      } catch (error) {
        sendJson(res, canvasAiErrorStatus(error), canvasAiErrorPayload(error, "查询同舟AI 视频任务失败。"));
      }
      return;
    }

    if (url.pathname === "/api/external-organizations/reminders" && req.method === "GET") {
      const auth = getAuth(req);
      if (auth.role !== "admin" || !hasPermission(auth, "users")) {
        sendJson(res, 403, { ok: false, message: "无权查看合作提醒。" });
        return;
      }
      res.setHeader("Cache-Control","no-store");
      const { orgs } = partners.run(auth, [], []);
      sendJson(res, 200, {
        ok: true, pending: orgs.filter(o => o.pending).length,
        soon: orgs.filter(o => o.state === "合作中" && o.days !== null && o.days <= 30).length,
      });
      return;
    }

    if (url.pathname === "/api/external-organizations" && ["GET", "POST"].includes(req.method)) {
      const command = req.method === "POST" ? await parseRequestBody(req, 128 * 1024) : undefined;
      const auth = getAuth(req);
      res.setHeader("Cache-Control", "no-store");
      const directory = auth.role === "admin" && hasPermission(auth, "users")
        ? partnerDirectory() : {};
      const result = partners.run(auth, cachedUsers.users, warehouseConnections, command, directory);
      if (result.admin) {
        const logins = new Map();
        for (const entry of cachedActionLog.entries || []) {
          if (entry.action === "登录系统" && !logins.has(entry.actorId)) logins.set(entry.actorId, entry.createdAt);
        }
        for (const person of result.people) person.lastLogin = logins.get(person.id) || "";
      }
      if (command) appendActionLog(auth, "外部组织管理", "external_organization", result.orgs[0].name, {
        action: command.action, orgId: result.orgs[0].id, revision: result.revision,
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/jdy-directory" && ["GET", "POST"].includes(req.method)) {
      const command = req.method === "POST" ? await parseRequestBody(req, 16384) : undefined;
      const auth = getAuth(req);
      if (!hasPermission(auth, "users") || auth.role !== "admin") {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "仅管理员可管理成员绑定。" });
        return;
      }
      const result = await directory.run(command, auth.user.username);
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ...result, events: result.events.slice(0, 100) });
      return;
    }

    if (url.pathname === "/api/organization" && ["GET", "POST"].includes(req.method)) {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "组织管理需要用户管理权限。" });
        return;
      }
      const command = req.method === "POST" ? await parseRequestBody(req, 256 * 1024) : undefined;
      const result = organization({
        cacheDir, users: cachedUsers.users || [], settings: cachedOrderAnalysisSettings,
        teams: normalizeWecomProjectTeams(cachedWecomNotifications.projectTeams),
        actor: auth.user, command,
      });
      if (result.savedId) {
        const event = result.history[0];
        appendActionLog(auth, event.action + "组织节点", "organization", event.current.name, {
          nodeId: result.savedId, changedIds: result.changedIds, subjectId: event.subjectId, leaderId: event.current.leaderId, previousLeaderId: event.previous?.leaderId,
        });
      }
      sendJson(res, 200, result);
      return;
    }

    if ((url.pathname === "/api/permission-risks" && req.method === "GET") ||
        (url.pathname === "/api/permission-governance" && req.method === "POST")) {
      const command = req.method === "POST" ? await parseRequestBody(req, 8192) : undefined;
      const auth = getAuth(req);
      res.setHeader("Cache-Control", "no-store");
      if (!hasPermission(auth, "users")) {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "风险中心需要用户管理权限。" });
        return;
      }
      const settings = cachedOrderAnalysisSettings;
      const org = organization({ cacheDir, users: cachedUsers.users, settings, teams: [] });
      const view = req.method === "GET" ? url.searchParams.get("view") : null;
      const brief = req.method === "GET" && !view && url.searchParams.get("brief") === "1";
      const context = { cache: cachedUsers, org, settings, daily: shopDailyPermissions, now: Date.now() };
      const { plans } = projectPermissions({
        ...context, cacheDir, manager: true, actorId: auth.user.id, inboxOnly: brief || view === "audit",
      });
      sendJson(res, 200, governance({
        ...context, plans, brief, view, actor: auth.user, command, cacheDir, logs: cachedActionLog.entries,
      }));
      return;
    }

    if (["/api/role-versions", "/api/project-permissions"].includes(url.pathname) && ["GET", "POST"].includes(req.method)) {
      const command = req.method === "POST" ? await parseRequestBody(req, 128 * 1024) : undefined;
      const auth = getAuth(req);
      const manager = hasPermission(auth, "users");
      if (!manager && (url.pathname !== "/api/project-permissions" || auth.role !== "direct")) {
        sendJson(res, auth.role === "guest" ? 401 : 403, { ok: false, message: "需要用户管理权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      if (url.pathname === "/api/role-versions") {
        sendJson(res, 200, { versions: roleVersions(cachedUsers, url.searchParams.get("id")) });
      } else {
        const settings = cachedOrderAnalysisSettings;
        const org = organization({ cacheDir, users: cachedUsers.users, settings, teams: [] });
        const actorId = auth.user.id;
        const leads = org.nodes.some(n => n.kind === "project" && n.status === "active" && n.leaderId === actorId);
        if (req.method === "GET" && url.searchParams.get("capability") === "1") {
          sendJson(res, 200, { leads });
          return;
        }
        if (!manager && !leads) {
          sendJson(res, 403, { ok: false, message: "仅当前项目主负责人或用户管理员可访问。" });
          return;
        }
        const result = projectPermissions({
          cacheDir, cache: cachedUsers, org, settings, daily: shopDailyPermissions, command,
          manager, actorId, actor: auth.user.username || auth.user.id,
        });
        sendJson(res, 200, result);
      }
      return;
    }

    if (["/api/access-review/role", "/api/access-review/user"].includes(url.pathname) && req.method === "POST") {
      const input = await parseRequestBody(req, 64 * 1024);
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, auth.role === "guest" ? 401 : 403, {ok:false,message:"需要用户管理权限。"});
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      if (url.pathname === "/api/access-review/role") {
        sendJson(res, 200, previewRole(cachedUsers, input.id || "", versionInput(cachedUsers, input.id, input)));
      } else {
        const account = cachedUsers.users.find(u => u.id === input.userId);
        if (!account) {
          sendJson(res,404,{ok:false,message:"账号不存在，请刷新。"});
          return;
        }
        const user = publicAccessUser(account);
        sendJson(res,200,inspectAccess(user,cachedOrderAnalysisSettings,shopDailyPermissions({user,role:user.role})));
      }
      return;
    }

    if (url.pathname === "/api/roles" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "创建角色需要用户管理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      checkReviewedRole(cachedUsers, "", payload);
      const role = createUserRole(cachedUsers.roles || [], payload);
      saveVersion(cachedUsers, usersCachePath, role, auth.user.username || auth.user.id);
      appendActionLog(auth, "创建角色", "user_role", role.name, {
        roleId: role.id,
        roleType: role.type,
        permissionCount: role.permissions.length,
      });
      const result = publicUsersPayload();
      sendJson(res, 201, {
        ...result,
        role: result.roles.find((item) => item.id === role.id),
      });
      return;
    }

    const roleMatch = url.pathname.match(/^\/api\/roles\/([^/]+)$/);
    if (roleMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "修改角色需要用户管理权限。" });
        return;
      }
      const roleId = decodeURIComponent(roleMatch[1]);
      const payload = versionInput(cachedUsers, roleId, await parseRequestBody(req));
      checkReviewedRole(cachedUsers, roleId, payload);
      const updatedRole = updateUserRole(cachedUsers.roles || [], roleId, payload);
      const number = saveVersion(cachedUsers, usersCachePath, updatedRole, auth.user.username || auth.user.id, payload.restoreVersion);
      appendActionLog(auth, payload.restoreVersion ? "回退角色" : "更新角色", "user_role", updatedRole.name, {
        number, restoreVersion: payload.restoreVersion,
        roleId: updatedRole.id,
        roleType: updatedRole.type,
        permissionCount: updatedRole.permissions.length,
        status: updatedRole.status,
      });
      const result = publicUsersPayload();
      sendJson(res, 200, {
        ...result,
        role: result.roles.find((item) => item.id === updatedRole.id),
      });
      return;
    }

    if (roleMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "删除角色需要用户管理权限。" });
        return;
      }
      const roleId = decodeURIComponent(roleMatch[1]);
      const role = (cachedUsers.roles || []).find((item) => item.id === roleId);
      cachedUsers.roles = deleteUserRole(cachedUsers.roles || [], roleId, cachedUsers.users || []);
      cachedUsers.syncedAt = new Date().toISOString();
      saveUsersCache();
      appendActionLog(auth, "删除角色", "user_role", role?.name || roleId, { roleId });
      sendJson(res, 200, { ...publicUsersPayload(), deletedRoleId: roleId });
      return;
    }

    if (url.pathname === "/api/users" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "users")) {
        sendJson(res, 401, { ok: false, message: "当前账号没有用户管理权限。" });
        return;
      }
      sendJson(res, 200, publicUsersPayload());
      return;
    }

    if (url.pathname === "/api/users" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "users")) {
        sendJson(res, 401, { ok: false, message: "创建用户需要管理员登录。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const username = String(payload.username || "").trim();
      if ((cachedUsers.users || []).some((user) => String(user.username).toLowerCase() === username.toLowerCase())) {
        sendJson(res, 409, { ok: false, message: "账号已存在。" });
        return;
      }

      const requestedAssignedRole = payload.roleId
        ? (cachedUsers.roles || []).find((role) => role.id === String(payload.roleId || "").trim())
        : resolveUserRole({ role: payload.role }, cachedUsers.roles || []);
      if (payload.roleId && !requestedAssignedRole) {
        sendJson(res, 400, { ok: false, message: "选择的角色不存在，请刷新后重试。" });
        return;
      }
      if (requestedAssignedRole?.status === "disabled") {
        sendJson(res, 400, { ok: false, message: "选择的角色已停用，不能分配给新用户。" });
        return;
      }
      const requestedRole = requestedAssignedRole?.type || normalizeRole(payload.role);
      if (requestedRole === "guest") {
        sendJson(res, 400, { ok: false, message: "请选择有效角色。" });
        return;
      }
      const requestedDataScopes = normalizeDataScopes(payload.dataScopes);
      const scopeError = warehouseAccountScopeError(requestedRole, requestedDataScopes);
      if (scopeError) {
        sendJson(res, 400, { ok: false, message: scopeError });
        return;
      }

      const notificationTeamId = String(payload.notificationTeamId || "").trim().toLowerCase();
      if (notificationTeamId && !userNotificationTeams().some((team) => team.id === notificationTeamId && team.enabled)) {
        sendJson(res, 400, { ok: false, message: "请选择一个已启用的项目团队，或留空使用全局运营群。" });
        return;
      }
      const rawWecomUserId = String(payload.wecomUserId || "").trim();
      const wecomUserId = normalizeWecomUserId(rawWecomUserId);
      if (rawWecomUserId && !wecomUserId) {
        sendJson(res, 400, { ok: false, message: "企业微信 UserID 只能包含字母、数字、点、下划线、短横线或 @。" });
        return;
      }

      const user = createLocalUser({
        username,
        password: payload.password,
        displayName: payload.displayName,
        role: requestedRole,
        roleId: requestedAssignedRole?.id || payload.roleId,
        roles: cachedUsers.roles,
        permissionOverrides: payload.permissionOverrides,
        dataScopes: requestedDataScopes,
        notificationTeamId,
        wecomUserId,
        mentionOnProgress: payload.mentionOnProgress,
      });

      if (!externalAccount(user)) {
        try {
          user.jdyDataId = await syncUserToJdy(user);
          user.jdySyncedAt = new Date().toISOString();
        } catch (error) {
          user.jdySyncError = error.message || "同步同舟供应链数智化系统失败";
        }
      }

      cachedUsers.users = [user, ...(cachedUsers.users || [])];
      cachedUsers.syncedAt = new Date().toISOString();
      saveUsersCache();
      appendActionLog(getAuth(req), "创建用户", "user", user.displayName || user.username, {
        userId: user.id,
        username: user.username,
        role: user.role,
        jdySynced: Boolean(user.jdyDataId),
      });

      sendJson(res, user.jdySyncError ? 202 : 201, {
        ok: true,
        user: publicAccessUser(user),
        warning: user.jdySyncError || "",
        ...publicUsersPayload(),
      });
      return;
    }

    const userDisplayNameMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/display-name$/);
    if (userDisplayNameMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (auth.role !== "admin" || !hasPermission(auth, "users")) {
        sendJson(res, 403, { ok: false, message: "修改显示名称需要管理员权限。" });
        return;
      }
      const userId = decodeURIComponent(userDisplayNameMatch[1]);
      const input = await parseRequestBody(req, 4096);
      const displayName = typeof input?.displayName === "string" ? input.displayName.trim() : "";
      if (!displayName || displayName.length > 80 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(displayName)) {
        sendJson(res, 400, { ok: false, message: "显示名称须填写 1 至 80 个字符，且不能包含控制字符。" });
        return;
      }
      const user = cachedUsers.users.find(item => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }
      const next = { ...user, displayName };
      if (user.displayName !== displayName) {
        next.updatedAt = new Date().toISOString();
        const users = cachedUsers.users.map(item => item.id === user.id ? next : item);
        saveUsersCache({ users });
        cachedUsers.users = users;
        cachedUsers.syncedAt = next.updatedAt;
        appendActionLog(auth, "修改用户显示名称", "user", displayName, {
          userId, username: user.username, previousDisplayName: user.displayName, displayName,
        });
      }
      sendJson(res, 200, { ...publicUsersPayload(), user: publicAccessUser(next) });
      return;
    }

    const userShopAccessMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/shop-access$/);
    if (userShopAccessMatch && (req.method === "GET" || req.method === "PATCH")) {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users") || !hasPermission(auth, "performance_manage")) {
        sendJson(res, 403, { ok: false, message: "配置账号店铺权限需要用户管理和经营贡献管理权限。" });
        return;
      }
      let id;
      try {
        id = decodeURIComponent(userShopAccessMatch[1]);
      } catch {
        sendJson(res, 400, { ok: false, message: "账号标识无效。" });
        return;
      }
      const input = req.method === "PATCH" ? await parseRequestBody(req) : null;
      const accounts = cachedUsers.users || [];
      const account = accounts.find((item) => item.id === id);
      if (!account) {
        sendJson(res, 404, { ok: false, message: "账号不存在，请刷新用户列表。" });
        return;
      }
      const user = publicAccessUser(account);
      let directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      if (req.method === "PATCH") {
        const actor = auth.user?.displayName || auth.user?.username || "管理员";
        const next = changeUserShopAccess({
          settings: cachedOrderAnalysisSettings, directory, user, accounts, input, actor, now: new Date().toISOString(),
        });
        saveOrderAnalysisSettings(next);
        const before = directory;
        directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
        refreshPerformanceAnalyticsShopDirectoryCache(directory);
        appendActionLog(auth, input.section === "groups" ? "配置账号项目组" : "配置账号店铺权限",
          "user", user.displayName || user.username || id, {
            userId: id,
            changes: input.changes.map(({ name, key, role }) => input.section === "groups"
              ? { name, role }
              : { key, role, previousOwner: before.byKey.get(key)?.ownerId || before.byKey.get(key)?.ownerName || "" }),
          });
      }
      const scopes = normalizeDataScopes(user.dataScopes);
      let dailyShopCount = null;
      if (user.status !== "disabled" && (scopes.warehouseIds.length || scopes.countries.length || scopes.skus.length)) {
        try {
          const context = await shopDailyContext({ user }, { scopeOnly: true });
          dailyShopCount = directory.shops.filter((shop) => context.visibleShopKeys?.has(shop.key)).length;
        } catch {
          // Shop grants remain editable if the reporting worker is temporarily unavailable.
        }
      }
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ok: true, ...describeUserShopAccess({ settings: cachedOrderAnalysisSettings, directory, user, accounts, dailyShopCount }) });
      return;
    }

    if (url.pathname === "/api/users/batch-role" && req.method === "PATCH") {
      const payload = await parseRequestBody(req, 128 * 1024).catch(error => {
        if (error instanceof SyntaxError) throw Object.assign(new Error("批量角色请求格式无效。"), { statusCode: 400 });
        throw error;
      });
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 403, { ok: false, message: "批量调整角色需要用户管理权限。" });
        return;
      }
      const selected = payload?.users;
      if (typeof payload?.roleId !== "string" || !Array.isArray(selected) || !selected.length || selected.length > 200 ||
          selected.some(item => typeof item?.id !== "string" || !item.id || item.id.length > 100 ||
            typeof item.expectedRoleId !== "string" || !item.expectedRoleId || item.expectedRoleId.length > 100) ||
          new Set(selected.map(item => item.id)).size !== selected.length) {
        sendJson(res, 400, { ok: false, message: "请选择 1 至 200 个不同账号和一个启用中的角色。" });
        return;
      }
      const nextRole = (cachedUsers.roles || []).find(role => role.id === payload.roleId && role.status === "active");
      if (!nextRole) {
        sendJson(res, 400, { ok: false, message: "选择的角色不存在或已停用，请刷新后重试。" });
        return;
      }
      const accounts = cachedUsers.users || [];
      const byId = new Map(accounts.map(user => [user.id, user]));
      const changes = new Map();
      const updatedAt = new Date().toISOString();
      let issues = [];
      for (const { id, expectedRoleId } of selected) {
        const user = byId.get(id);
        if (!user) { issues.push("有账号已不存在，请刷新账号列表。"); continue; }
        const previousRoleId = user.roleId || BUILTIN_ROLE_IDS[user.role];
        if (previousRoleId === nextRole.id) continue;
        const label = user.displayName || user.username;
        if (previousRoleId !== expectedRoleId) { issues.push(`${label} 的角色已被更新，请刷新后重试。`); continue; }
        if (id === auth.user.id && user.role === "admin" && nextRole.type !== "admin") {
          issues.push("不能通过批量配置修改自己的系统管理员角色。");
          continue;
        }
        const dataScopes = normalizeDataScopes(user.dataScopes);
        const scopeError = warehouseAccountScopeError(nextRole.type, dataScopes);
        if (scopeError) { issues.push(`${label}：${scopeError}`); continue; }
        changes.set(id, userWithAssignedRole(user, nextRole, dataScopes, updatedAt));
      }
      if (issues.length) {
        issues = [...new Set(issues)];
        const message = issues.slice(0, 3).join(" ") + (issues.length > 3 ? ` 另有 ${issues.length - 3} 项需要处理。` : "");
        sendJson(res, 409, { ok: false, message, issues });
        return;
      }
      const users = accounts.map(user => changes.get(user.id) || user);
      if (activeAdminCount(users) < 1) {
        sendJson(res, 409, { ok: false, message: "系统必须至少保留一名启用中的管理员。" });
        return;
      }
      if (changes.size) {
        saveUsersCache({ users, syncedAt: updatedAt });
        cachedUsers.users = users;
        cachedUsers.syncedAt = updatedAt;
        appendActionLog(auth, "批量调整用户角色", "user_role", nextRole.name, {
          roleId: nextRole.id, updatedCount: changes.size,
          accounts: Object.fromEntries([...changes.keys()].map(id => {
            const user = byId.get(id);
            return [id, { username: user.username, previousRoleId: user.roleId || BUILTIN_ROLE_IDS[user.role] }];
          })),
        });
      }
      sendJson(res, 200, { ...publicUsersPayload(), updatedCount: changes.size, unchangedCount: selected.length - changes.size });
      return;
    }

    const userRoleMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/role$/);
    if (userRoleMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "调整用户角色需要用户管理权限。" });
        return;
      }
      const userId = decodeURIComponent(userRoleMatch[1]);
      const user = (cachedUsers.users || []).find((item) => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const nextRoleId = String(payload.roleId || "").trim();
      const nextRole = (cachedUsers.roles || []).find((role) => role.id === nextRoleId);
      if (!nextRole) {
        sendJson(res, 400, { ok: false, message: "选择的角色不存在，请刷新后重试。" });
        return;
      }
      if (nextRole.status === "disabled") {
        sendJson(res, 400, { ok: false, message: "选择的角色已停用，不能分配给用户。" });
        return;
      }
      if (auth.user?.id === user.id && user.role === "admin" && nextRole.type !== "admin") {
        sendJson(res, 409, { ok: false, message: "不能修改自己当前的系统管理员角色，请由另一位管理员操作。" });
        return;
      }
      if (user.role === "admin" && nextRole.type !== "admin" && user.status !== "disabled" && activeAdminCount(cachedUsers.users || []) <= 1) {
        sendJson(res, 409, { ok: false, message: "系统必须至少保留一名启用中的管理员。" });
        return;
      }
      const nextDataScopes = Object.prototype.hasOwnProperty.call(payload, "dataScopes")
        ? normalizeDataScopes(payload.dataScopes)
        : normalizeDataScopes(user.dataScopes);
      const scopeError = warehouseAccountScopeError(nextRole.type, nextDataScopes);
      if (scopeError) {
        sendJson(res, 400, { ok: false, message: scopeError });
        return;
      }

      if (user.jdyLocked && !externalAccount(user) && externalAccount({role: nextRole.type})) {
        sendJson(res, 409, { ok: false, message: "请先核实并处理离职锁定。" });
        return;
      }
      if (user.role !== nextRole.type && (partners.linked(userId) || (!partners.available() && externalAccount(user)))) {
        sendJson(res, 409, { ok: false, message: "请先在外部组织中解除账号关联，再切换账号类型。" });
        return;
      }
      const priorAccess = publicAccessUser(user);
      const previousRoleId = user.roleId || BUILTIN_ROLE_IDS[user.role];
      Object.assign(user, userWithAssignedRole(user, nextRole, nextDataScopes, new Date().toISOString()));
      cachedUsers.syncedAt = user.updatedAt;
      saveUsersCache();
      appendActionLog(auth, "调整用户角色", "user", user.displayName || user.username, {
        userId: user.id,
        username: user.username,
        previousRoleId,
        changes: permissionChanges(priorAccess, publicAccessUser(user)),
        roleId: nextRole.id,
        roleType: nextRole.type,
      });
      sendJson(res, 200, { ok: true, user: publicAccessUser(user), ...publicUsersPayload() });
      return;
    }

    const userPermissionMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/permissions$/);
    if (userPermissionMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "调整用户权限需要管理员登录。" });
        return;
      }

      const userId = decodeURIComponent(userPermissionMatch[1]);
      const user = (cachedUsers.users || []).find((item) => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const priorAccess = publicAccessUser(user);
      const hasExplicitPermissionOverrides = Object.prototype.hasOwnProperty.call(payload, "permissionOverrides")
        || Object.prototype.hasOwnProperty.call(payload, "allow")
        || Object.prototype.hasOwnProperty.call(payload, "deny");
      if (Object.prototype.hasOwnProperty.call(payload, "dataScopes")) {
        const nextDataScopes = normalizeDataScopes(payload.dataScopes);
        const scopeError = warehouseAccountScopeError(user.role, nextDataScopes);
        if (scopeError) {
          sendJson(res, 400, { ok: false, message: scopeError });
          return;
        }
        user.dataScopes = nextDataScopes;
      }
      if (hasExplicitPermissionOverrides) {
        user.permissionOverrides = sanitizePermissionUpdate(user.role, payload.permissionOverrides || payload);
      }
      user.updatedAt = new Date().toISOString();
      cachedUsers.syncedAt = user.updatedAt;
      saveUsersCache();
      appendActionLog(auth, "更新用户权限", "user", user.displayName || user.username, {
        userId: user.id,
        username: user.username,
        role: user.role,
        changes: permissionChanges(priorAccess, publicAccessUser(user)),
        permissionOverrides: user.permissionOverrides,
        dataScopes: user.dataScopes,
      });
      sendJson(res, 200, {
        ok: true,
        user: publicAccessUser(user),
        ...publicUsersPayload(),
      });
      return;
    }

    const userNotificationProfileMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/notification-profile$/);
    if (userNotificationProfileMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "配置用户通知身份需要管理员登录。" });
        return;
      }
      const userId = decodeURIComponent(userNotificationProfileMatch[1]);
      const user = (cachedUsers.users || []).find((item) => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const teamId = String(payload.notificationTeamId || "").trim().toLowerCase();
      if (teamId && teamId !== user.notificationTeamId && !userNotificationTeams().some(team => team.id === teamId && team.enabled)) {
        sendJson(res, 400, { ok: false, message: "请选择一个已启用的项目团队，或留空使用全局运营群。" });
        return;
      }
      const rawWecomUserId = String(payload.wecomUserId || "").trim();
      const wecomUserId = normalizeWecomUserId(rawWecomUserId);
      if (rawWecomUserId && !wecomUserId) {
        sendJson(res, 400, { ok: false, message: "企业微信 UserID 只能包含字母、数字、点、下划线、短横线或 @。" });
        return;
      }
      user.notificationTeamId = teamId;
      user.wecomUserId = wecomUserId;
      user.mentionOnProgress = payload.mentionOnProgress !== false;
      user.updatedAt = new Date().toISOString();
      cachedUsers.syncedAt = user.updatedAt;
      saveUsersCache();
      appendActionLog(auth, "更新用户项目通知配置", "user", user.displayName || user.username, {
        userId: user.id,
        notificationTeamId: user.notificationTeamId,
        hasWecomUserId: Boolean(user.wecomUserId),
        mentionOnProgress: user.mentionOnProgress,
      });
      sendJson(res, 200, { ok: true, user: publicAccessUser(user), ...publicUsersPayload() });
      return;
    }

    const userStatusMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/status$/);
    if (userStatusMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "停用或启用用户需要管理员登录。" });
        return;
      }

      const userId = decodeURIComponent(userStatusMatch[1]);
      const payload = await parseRequestBody(req);
      const nextStatus = payload.status === "disabled" ? "disabled" : "active";
      const users = cachedUsers.users || [];
      const user = users.find((item) => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }
      if (!externalAccount(user) && user.jdyLocked && nextStatus === "active") {
        sendJson(res, 409, { ok: false, message: "简道云离职锁定，请在成员同步中审核复职。" });
        return;
      }
      if (auth.user?.id === user.id && nextStatus === "disabled") {
        sendJson(res, 400, { ok: false, message: "不能停用当前登录账号。" });
        return;
      }
      if (user.role === "admin" && user.status !== "disabled" && nextStatus === "disabled" && activeAdminCount(users) <= 1) {
        sendJson(res, 400, { ok: false, message: "至少需要保留一个启用的管理员账号。" });
        return;
      }

      if (nextStatus === "disabled") user.sessionRevokedAt = Date.now();
      user.status = nextStatus;
      user.updatedAt = new Date().toISOString();
      user.jdySyncError = "";
      if (!externalAccount(user)) {
        try {
          await syncUserStatusToJdy(user);
          user.jdySyncedAt = new Date().toISOString();
        } catch (error) {
          user.jdySyncError = error.message || "同步同舟供应链数智化系统状态失败";
        }
      }

      cachedUsers.syncedAt = new Date().toISOString();
      saveUsersCache();
      appendActionLog(auth, nextStatus === "disabled" ? "停用用户" : "启用用户", "user", user.displayName || user.username, {
        userId: user.id,
        username: user.username,
        status: nextStatus,
      });
      sendJson(res, user.jdySyncError ? 202 : 200, {
        ok: true,
        user: publicAccessUser(user),
        warning: user.jdySyncError || "",
        ...publicUsersPayload(),
      });
      return;
    }

    const userDeleteMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
    if (userDeleteMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "users")) {
        sendJson(res, 401, { ok: false, message: "删除用户需要管理员登录。" });
        return;
      }

      const userId = decodeURIComponent(userDeleteMatch[1]);
      const users = cachedUsers.users || [];
      const user = users.find((item) => item.id === userId);
      if (!user) {
        sendJson(res, 404, { ok: false, message: "用户不存在。" });
        return;
      }
      if (auth.user?.id === user.id) {
        sendJson(res, 400, { ok: false, message: "不能删除当前登录账号。" });
        return;
      }
      if (user.role === "admin" && user.status !== "disabled" && activeAdminCount(users) <= 1) {
        sendJson(res, 400, { ok: false, message: "至少需要保留一个启用的管理员账号。" });
        return;
      }

      if (partners.linked(userId) || (!partners.available() && externalAccount(user))) {
        sendJson(res, 409, { ok: false, message: "请先在外部组织中解除账号关联，或直接停用此账号。" });
        return;
      }
      cachedUsers.users = users.filter((item) => item.id !== user.id);
      cachedUsers.syncedAt = new Date().toISOString();
      tongzhouCanvasAi.deleteUserConfig(user.id);
      let warning = "";
      if (!externalAccount(user)) {
        try {
          await deleteUserFromJdy(user);
        } catch (error) {
          warning = error.message || "同步删除系统账号失败";
        }
      }
      saveUsersCache();
      appendActionLog(auth, "删除用户", "user", user.displayName || user.username, {
        userId: user.id,
        username: user.username,
        role: user.role,
      });
      agentIndexLayer.recordDeletion({
        type: "user",
        nativeId: user.id,
      });
      agentApiKeyStore.revokeAllForUser(user.id);
      sendJson(res, warning ? 202 : 200, {
        ok: true,
        deletedId: user.id,
        warning,
        ...publicUsersPayload(),
      });
      return;
    }

    if (url.pathname === "/api/outsourcing-orders" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "production_view")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有生产中心查看权限。" });
        return;
      }
      sendJson(res, 200, { ...cachedOutsourcingOrders, ...currentOutsourcingCacheState() });
      return;
    }

    if (url.pathname === "/api/outsourcing-orders/sync" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "production_sync")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有生产数据刷新权限。" });
        return;
      }
      const result = await refreshOutsourcingOrderCache();
      queueHermesPatrol("manual-production-materials");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/warehouses" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "warehouses") && !hasPermission(auth, "inventory_sync")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库授权权限。" });
        return;
      }
      const scoped = scopeMovementSources({ products: cachedProducts, warehouse: cachedWarehouseSync, orders: cachedOrdersSync, connections: warehouseConnections }, auth.user || directAuth.user);
      const mergedProducts = mergeWarehouseDataIntoProducts(scoped.products, scoped.warehouse);
      sendJson(res, 200, {
        ok: true,
        providers: WMS_PROVIDERS,
        warehouses: scoped.connections.map(sanitizeWarehouse),
        lastSync: {
          syncedAt: cachedWarehouseSync.syncedAt,
          results: scoped.warehouse.results,
          imageCount: scoped.warehouse.products.filter((item) => item.imageUrl).length,
          inventoryCount: scoped.warehouse.inventory.length,
          warehouseOnlyInventory: mergedProducts.warehouseOnlyInventory?.slice(0, 50) || [],
          warehouseOnlyCount: mergedProducts.counts?.warehouseOnlyInventory || 0,
          productMissingWarehouseCount: mergedProducts.counts?.productMissingWarehouse || 0,
          productMissingWarehouseItems: (mergedProducts.catalog || [])
            .filter((product) => product.dataGap === "warehouse_missing")
            .slice(0, 100)
            .map((product) => ({
              id: product.id,
              sku: product.sku,
              countrySku: product.countrySku,
              name: product.name,
              country: product.country,
              channel: product.channel,
              category: product.category,
              status: product.status,
              stockQty: product.stockQty,
              unit: product.unit,
            })),
        },
        nextRequiredSecrets: [
          "俄罗斯 YunWMS: appKey / appToken / warehouseCode",
          "SEA WMS: 各国家 baseUrl / clientId / clientSecret / warehouseCode",
        ],
      });
      return;
    }

    if (wmsProductImages.serve(req, res, url.pathname)) return;
    const productAttributesRoute = /^\/api\/wms\/product-attributes\/(options|preview|sync|jobs\/([a-f0-9-]+))$/.exec(url.pathname);
    if (productAttributesRoute) {
      const actor = productAttributeActor(getAuth(req));
      if (!actor) {
        sendJson(res, 403, { ok: false, message: "当前账号没有 WMS 商品资料同步权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      const action = productAttributesRoute[1];
      if (action === "options" && req.method === "GET") {
        sendJson(res, 200, wmsProductAttributes.options(actor));
      } else if (action === "preview" && req.method === "POST") {
        sendJson(res, 200, await wmsProductAttributes.preview(actor, await parseRequestBody(req, 32 * 1024)));
      } else if (action === "sync" && req.method === "POST") {
        const payload = await parseRequestBody(req, 8 * 1024);
        sendJson(res, 202, wmsProductAttributes.enqueue(actor, {
          previewId: payload.previewId, key: String(req.headers["idempotency-key"] || "").trim(),
        }));
      } else if (productAttributesRoute[2] && req.method === "GET") {
        sendJson(res, 200, wmsProductAttributes.getJob(actor, productAttributesRoute[2]));
      } else {
        sendJson(res, 405, { ok: false, message: "请求方式不支持。" });
      }
      return;
    }

    if (url.pathname === "/api/wms/product-prices/options" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "product_sync")) {
        sendJson(res, 403, { ok: false, code: "product_sync_permission_required", message: "当前账号没有产品价格同步权限。" });
        return;
      }
      const scopes = normalizeDataScopes(auth.user?.dataScopes);
      const payload = wmsProductPriceSyncService.options();
      const allowedCountryKeys = new Set(scopes.countries.map(normalizedCountryKey).filter(Boolean));
      sendJson(res, 200, {
        ...payload,
        warehouses: payload.warehouses.filter((warehouse) => (
          (!scopes.warehouseIds.length || scopes.warehouseIds.includes(warehouse.id))
          && (!allowedCountryKeys.size || allowedCountryKeys.has(normalizedCountryKey(warehouse.country)))
        )),
      });
      return;
    }

    if (url.pathname === "/api/wms/product-prices/preview" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "product_sync")) {
        sendJson(res, 403, { ok: false, code: "product_sync_permission_required", message: "当前账号没有产品价格同步权限。" });
        return;
      }
      const payload = await parseRequestBody(req, 64 * 1024);
      const scopes = normalizeDataScopes(auth.user?.dataScopes);
      const result = await wmsProductPriceSyncService.preview({
        warehouseIds: payload.warehouseIds,
        actorId: auth.user?.id || auth.user?.username,
        allowedWarehouseIds: scopes.warehouseIds,
        allowedSkus: scopes.skus,
        allowedCountries: scopes.countries,
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/wms/product-prices/sync" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "product_sync")) {
        sendJson(res, 403, { ok: false, code: "product_sync_permission_required", message: "当前账号没有产品价格同步权限。" });
        return;
      }
      const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
      if (!idempotencyKey) {
        sendJson(res, 400, { ok: false, code: "idempotency_key_required", message: "同步价格前缺少 Idempotency-Key，请重新打开预览。" });
        return;
      }
      const payload = await parseRequestBody(req, 32 * 1024);
      const scopes = normalizeDataScopes(auth.user?.dataScopes);
      const result = await wmsProductPriceSyncService.execute({
        previewToken: payload.previewToken,
        idempotencyKey,
        actorId: auth.user?.id || auth.user?.username,
        allowedWarehouseIds: scopes.warehouseIds,
        allowedCountries: scopes.countries,
        allowedSkus: scopes.skus,
      });
      if (!result.idempotentReplay) {
        appendActionLog(auth, "同步产品直营供货价到 WMS 采购价", "wms_product_price_sync", result.executionId, {
          warehouseIds: result.rows.map((row) => row.warehouseId).filter((value, index, values) => values.indexOf(value) === index),
          succeeded: result.summary.succeeded,
          failed: result.summary.failed,
        });
      }
      sendJson(res, result.ok ? 200 : 207, result);
      return;
    }

    if (url.pathname === "/api/warehouses/sync" && req.method === "POST") {
      await handleWarehouseSync(req, res);
      return;
    }

    if (url.pathname === "/api/warehouses/test" && req.method === "POST") {
      await handleWarehouseTest(req, res);
      return;
    }

    if (url.pathname === "/api/inventory-snapshots" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_snapshots")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有库存快照权限。" });
        return;
      }
      sendJson(res, 200, inventorySnapshotPayload(url.searchParams.get("date") || "", auth, url.searchParams.get("kind") || ""));
      return;
    }

    if (url.pathname.startsWith("/api/inventory/slow-moving-risk") && await slowMovingRiskApi(req, res, url)) return;

    if (url.pathname === "/api/inventory-value/monthly" || url.pathname.startsWith("/api/inventory-value/monthly/")) {
      await handleMonthlyValuation(req, res, url);
      return;
    }

    if (url.pathname === "/api/inventory-value" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_value")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库货值查看权限。" });
        return;
      }
      const payload = await inventoryValuePayload({
        period: url.searchParams.get("period") || "day",
        warehouseId: url.searchParams.get("warehouseId") || "",
        country: url.searchParams.get("country") || "",
        keyword: url.searchParams.get("keyword") || "",
      }, auth, true);
      const view = url.searchParams.get("view");
      if (view === "summary") {
        sendJson(res, 200, { ...payload, rows: [], missingCostTotal: payload.missingCosts.length, missingCosts: payload.missingCosts.slice(0, 6) });
      } else if (view === "details") {
        const rows = url.searchParams.get("onlyMissing") === "true" ? payload.rows.filter((row) => row.costSource === "missing") : payload.rows;
        const ordered = url.searchParams.get("sort") === "value" ? [...rows].sort((a, b) => b.onHandValueCny - a.onHandValueCny) : rows;
        const page = Math.min(Math.max(1, Number.parseInt(url.searchParams.get("page"), 10) || 1), Math.max(1, Math.ceil(ordered.length / 50)));
        sendJson(res, 200, { ok: true, page, pageSize: 50, total: ordered.length, rows: ordered.slice((page - 1) * 50, page * 50) });
      } else if (view === "missing") {
        sendJson(res, 200, { ok: true, missingCosts: payload.missingCosts });
      } else {
        sendJson(res, 200, payload);
      }
      return;
    }

    if (url.pathname === "/api/inventory-ledger" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_value") && !hasPermission(auth, "movement_inventory")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有库存台账查看权限。" });
        return;
      }
      const scopes = normalizeDataScopes(auth.user?.dataScopes);
      const requestedWarehouseId = url.searchParams.get("warehouseId") || "";
      const rows = (await inventoryLedgerStore.readDailyLedger({
        warehouseIds: scopes.warehouseIds,
        from: url.searchParams.get("from") || "",
        to: url.searchParams.get("to") || "",
        warehouseId: requestedWarehouseId,
        sku: url.searchParams.get("sku") || "",
        timezone: url.searchParams.get("timezone") || "",
      })).filter((row) => {
        if (scopes.warehouseIds.length && !scopes.warehouseIds.includes(row.warehouseId)) return false;
        return isWithinDataScope(row, scopes);
      });
      const numericFields = ["openingQty", "inboundQty", "returnRestockQty", "transferInQty", "transferOutQty", "orderOutboundQty", "otherOutboundQty", "adjustQty", "closingQty", "faultyQty", "temporaryQty", "inTransitQty", "varianceQty", "inventoryValueCny"];
      const summary = Object.fromEntries(numericFields.map((field) => [field, rows.reduce((sum, row) => sum + Number(row[field] || 0), 0)]));
      sendJson(res, 200, {
        ok: true,
        generatedAt: new Date().toISOString(),
        filters: {
          from: url.searchParams.get("from") || "",
          to: url.searchParams.get("to") || "",
          warehouseId: requestedWarehouseId,
          sku: url.searchParams.get("sku") || "",
        },
        summary: { rowCount: rows.length, ...summary },
        rows,
      });
      return;
    }

    if (url.pathname === "/api/inventory-value/supplemental-costs" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_value_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有仓库货值成本维护权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length || rows.length > 5000) {
        sendJson(res, 400, { ok: false, message: "每次请导入 1 至 5000 条产品成本。" });
        return;
      }
      const countryNames = { ID: "印度尼西亚", MY: "马来西亚", VN: "越南", RU: "俄罗斯", PH: "菲律宾", TH: "泰国", CN: "中国" };
      const identities = new Set();
      const normalizedRows = [];
      const errors = [];
      rows.forEach((row, index) => {
        const sku = String(row?.sku || "").trim().toUpperCase();
        const countryKey = normalizedCountryKey(row?.countryKey || row?.countryName || row?.country);
        const unitCostCny = Number(row?.unitCostCny);
        const effectiveDate = normalizeInventoryValueEffectiveDate(row?.effectiveDate);
        const timestamp = Date.parse(`${effectiveDate}T00:00:00.000Z`);
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)
          && Number.isFinite(timestamp)
          && new Date(timestamp).toISOString().slice(0, 10) === effectiveDate;
        const identity = `${sku}|${countryKey}|${effectiveDate}`;
        const rowErrors = [];
        if (!sku || sku.length > 120) rowErrors.push("SKU不能为空且不能超过120个字符");
        if (!/^[A-Z]{2}$/.test(countryKey)) rowErrors.push("国家必须是可识别的国家名称或两位代码");
        if (!Number.isFinite(unitCostCny) || unitCostCny <= 0 || unitCostCny > 10000000) rowErrors.push("人民币单位成本必须大于0且不超过10000000");
        if (!validDate) rowErrors.push("生效日期必须是有效的YYYY-MM-DD日期");
        if (identities.has(identity)) rowErrors.push("同一文件内SKU、国家和生效日期不能重复");
        identities.add(identity);
        if (rowErrors.length) {
          errors.push({ row: index + 2, sku, message: rowErrors.join("；") });
          return;
        }
        normalizedRows.push({
          sku,
          countryKey,
          countryName: String(countryNames[countryKey] || row?.countryName || row?.country || countryKey).trim(),
          productName: String(row?.productName || "").trim().slice(0, 200),
          unitCostCny,
          effectiveDate,
          enabled: row?.enabled !== false,
          note: String(row?.note || "仓库货值缺失成本补录").trim().slice(0, 500),
          source: "inventory_value_csv",
        });
      });
      if (errors.length) {
        const examples = errors.slice(0, 3).map((item) => `第${item.row}行${item.sku ? `（${item.sku}）` : ""}：${item.message}`).join("；");
        sendJson(res, 400, { ok: false, message: `CSV有${errors.length}行未通过校验：${examples}${errors.length > 3 ? "；其余错误请修正后重试" : ""}。未写入任何数据。`, errors: errors.slice(0, 50) });
        return;
      }
      const actor = auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员";
      performanceAnalyticsStore.upsertSupplementalProductCosts(normalizedRows, actor);
      invalidateDerivedResponses();
      lastMonthlyValuationRun = "";
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "导入仓库货值补录成本", "inventory_value_supplemental_cost", normalizedRows.map((row) => `${row.sku}/${row.countryKey}`).join(",").slice(0, 1000), { count: normalizedRows.length });
      sendJson(res, 200, { ok: true, importedCount: normalizedRows.length, updatedAt: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/inventory-snapshots/capture" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_snapshot_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有库存快照操作权限。" });
        return;
      }
      const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
      if (!idempotencyKey) {
        sendJson(res, 428, { ok: false, code: "idempotency_key_required", message: "生成库存快照需要 Idempotency-Key，请刷新后重试。" });
        return;
      }
      const date = dateKeyInTimezone();
      const idempotencyKeyHash = snapshotIdempotencyHash(idempotencyKey);
      const replay = findInventorySnapshotReplay(date, idempotencyKeyHash);
      if (replay) {
        sendJson(res, 200, { ok: true, idempotentReplay: true, snapshot: replay, ...inventorySnapshotPayload(date, auth, "reference") });
        return;
      }
      if (inventorySnapshotCapturesInFlight.has(date)) {
        sendJson(res, 409, { ok: false, code: "snapshot_capture_in_progress", message: "该日期的库存快照正在采集，请稍后重试。" });
        return;
      }
      inventorySnapshotCapturesInFlight.add(date);
      try {
        const snapshot = upsertInventorySnapshot(date, "manual", { idempotencyKeyHash });
        appendActionLog(auth, "生成库存快照", "inventory_snapshot", snapshot.captureId, {
          date: snapshot.date,
          version: snapshot.version,
          status: snapshot.status,
          rowCount: snapshot.rowCount,
        });
        sendJson(res, 200, { ok: true, idempotentReplay: false, snapshot, ...inventorySnapshotPayload(snapshot.date, auth, "reference") });
      } finally {
        inventorySnapshotCapturesInFlight.delete(date);
      }
      return;
    }

    if (url.pathname === "/api/inventory-snapshots/export" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "inventory_snapshot_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有库存快照操作权限。" });
        return;
      }
      const payload = inventorySnapshotPayload(url.searchParams.get("date") || "", auth, url.searchParams.get("kind") || "");
      if (!payload.snapshot) {
        sendJson(res, 404, { ok: false, message: "没有找到该日期的库存快照。" });
        return;
      }
      const warehouseId = url.searchParams.get("warehouseId") || "";
      const snapshot = warehouseId
        ? { ...payload.snapshot, rows: (payload.snapshot.rows || []).filter((row) => row.warehouseId === warehouseId) }
        : payload.snapshot;
      const csv = inventorySnapshotCsv(snapshot);
      const suffix = warehouseId ? `-${warehouseId}` : "";
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`inventory-snapshot-${payload.snapshot.date}${suffix}.csv`)}`,
    "Access-Control-Allow-Origin": corsAllowedOrigin,
      });
      res.end(csv);
      return;
    }

    // Historical aggregates have no shop key. Never return a whole-warehouse total for a scoped partner.
    if ((url.pathname === "/api/movement-history" || url.pathname.startsWith("/api/movement-history/"))
        && hasPartnerShopLimit(getAuth(req).user)) {
      sendJson(res, 403, { ok: false, message: "历史动销未按店铺拆分，当前合作范围无法查看或导出。" });
      return;
    }

    if (url.pathname === "/api/movement-history" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "movement_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有动销分析权限。" });
        return;
      }
      sendView(req, res, movementHistoryPayload({
        date: url.searchParams.get("date") || "",
        from: url.searchParams.get("from") || "",
        to: url.searchParams.get("to") || "",
        warehouseId: url.searchParams.get("warehouseId") || "",
        sku: url.searchParams.get("sku") || "",
        timezone: url.searchParams.get("timezone") || "",
      }, auth));
      return;
    }

    if (url.pathname === "/api/movement-history/compare" && req.method === "GET") {
      const auth = getAgentAuth(req);
      if (!hasPermission(auth, "movement_analysis") || !hasPermission(auth, "movement_inventory")) {
        sendJson(res, 403, { ok: false, message: "动销与库存对比需要动销分析和动销库存数据权限。" });
        return;
      }
      try {
        sendView(req, res, await movementComparisonPayload({
          period: url.searchParams.get("period") || "month",
          anchorDate: url.searchParams.get("anchorDate") || "",
          from: url.searchParams.get("from") || "",
          to: url.searchParams.get("to") || "",
          compareFrom: url.searchParams.get("compareFrom") || "",
          compareTo: url.searchParams.get("compareTo") || "",
          warehouseId: url.searchParams.get("warehouseId") || "",
          sku: url.searchParams.get("sku") || "",
          timezone: url.searchParams.get("timezone") || "",
        }, auth));
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error.message || "动销对比参数无效。" });
      }
      return;
    }

    if (url.pathname === "/api/movement-history/capture" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "movement_sync")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有生成动销快照权限。" });
        return;
      }
      const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
      if (!idempotencyKey) {
        sendJson(res, 428, { ok: false, code: "idempotency_key_required", message: "生成动销快照需要 Idempotency-Key，请刷新后重试。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const timezone = safeTimezone(payload.timezone || url.searchParams.get("timezone") || "", movementHistoryTimezone);
      const date = String(payload.date || url.searchParams.get("date") || dateKeyInTimezone(new Date(), timezone)).trim();
      const lockKey = `${date}|${timezone}`;
      const idempotencyKeyHash = snapshotIdempotencyHash(idempotencyKey);
      const replay = movementHistoryStore.listVersions({ date, timezone })
        .find((item) => item.idempotencyKeyHash === idempotencyKeyHash);
      if (replay) {
        sendJson(res, 200, { ok: true, idempotentReplay: true, capture: replay, ...movementHistoryPayload({
          date,
          from: String(payload.from || ""),
          to: String(payload.to || ""),
          warehouseId: String(payload.warehouseId || ""),
          sku: String(payload.sku || ""),
          timezone,
        }, auth) });
        return;
      }
      if (movementSnapshotCapturesInFlight.has(lockKey)) {
        sendJson(res, 409, { ok: false, code: "snapshot_capture_in_progress", message: "该日期和时区的动销快照正在采集，请稍后重试。" });
        return;
      }
      movementSnapshotCapturesInFlight.add(lockKey);
      try {
        const snapshot = upsertMovementSnapshot(date, "manual", timezone, { idempotencyKeyHash });
        appendActionLog(auth, "生成动销快照", "movement_snapshot", snapshot.captureId, {
          date: snapshot.date,
          timezone: snapshot.timezone,
          version: snapshot.version,
          status: snapshot.status,
          rowCount: snapshot.totals?.rowCount || 0,
        });
        sendJson(res, 200, { ok: true, idempotentReplay: false, capture: snapshot, ...movementHistoryPayload({
          date: snapshot.date,
          from: String(payload.from || ""),
          to: String(payload.to || ""),
          warehouseId: String(payload.warehouseId || ""),
          sku: String(payload.sku || ""),
          timezone,
        }, auth) });
      } finally {
        movementSnapshotCapturesInFlight.delete(lockKey);
      }
      return;
    }

    if (url.pathname === "/api/movement-history/export" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "movement_export") || !hasPermission(auth, "movement_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有动销导出权限。" });
        return;
      }
      const params = {
        date: url.searchParams.get("date") || "",
        from: url.searchParams.get("from") || "",
        to: url.searchParams.get("to") || "",
        warehouseId: url.searchParams.get("warehouseId") || "",
        sku: url.searchParams.get("sku") || "",
        timezone: url.searchParams.get("timezone") || "",
      };
      const user = auth.user || directAuth.user;
      const snapshots = movementHistorySnapshotsInRange(params).map((snapshot) => ({
        ...snapshot,
        rows: projectMovementPayload({ items: filterMovementHistoryRows(snapshot.rows || [], params, user) }, user).items,
      }));
      if (!snapshots.length) {
        sendJson(res, 404, { ok: false, message: "没有找到可导出的动销历史。" });
        return;
      }
      const csv = movementHistoryCsv(snapshots, params);
      const range = params.date || [params.from, params.to].filter(Boolean).join("_") || "all";
      const suffix = [params.warehouseId, params.sku].filter(Boolean).join("-");
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`movement-history-${range}${suffix ? `-${suffix}` : ""}.csv`)}`,
    "Access-Control-Allow-Origin": corsAllowedOrigin,
      });
      res.end(csv);
      return;
    }

    if (url.pathname === "/api/warehouses/export" && req.method === "GET") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "warehouses")) {
        sendJson(res, 401, { ok: false, message: "导出仓库配置需要内部登录。" });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        version: 2,
        exportedAt: new Date().toISOString(),
        credentialsIncluded: false,
        warehouses: visibleWarehouseConnections(auth).map(warehouseExportMetadata),
      });
      return;
    }

    if (url.pathname === "/api/warehouses/import" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "warehouses")) {
        sendJson(res, 401, { ok: false, message: "导入仓库配置需要内部登录。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const importedWarehouses = Array.isArray(payload) ? payload : payload.warehouses;
      if (!Array.isArray(importedWarehouses)) {
        sendJson(res, 400, { ok: false, message: "导入文件格式不正确，请提供 warehouses 数组。" });
        return;
      }

      const staged = [...warehouseConnections];
      let importedCount = 0;
      for (const imported of importedWarehouses) {
        if (!imported || typeof imported !== "object" || Array.isArray(imported)) {
          sendJson(res, 400, { ok: false, message: "仓库配置行无效，未写入任何数据。" });
          return;
        }
        const index = staged.findIndex((item) => item.id === imported.id);
        const previous = staged[index];
        const next = buildWarehouseConnection(imported, previous);
        if (scopedRussianWarehouses || next.id===retiredId) validateBusinessBinding(next,previous);
        if (!warehouseWriteAllowed(auth, previous, next)) return denyWarehouseWrite(res);
        if (index < 0 && staged.some((item) => item.id === next.id)) {
          sendJson(res, 409, { ok: false, message: "导入的仓库标识重复，未写入任何数据。" });
          return;
        }
        if (index >= 0) staged[index] = next;
        else staged.push(next);
        importedCount += 1;
      }
      warehouseConnections = staged;
      saveWarehouseConnections();
      appendActionLog(auth, "导入仓库配置", "warehouse", "仓库配置批量导入", {
        importedCount,
      });
      sendJson(res, 200, {
        ok: true,
        importedCount,
        warehouses: visibleWarehouseConnections(auth).map(sanitizeWarehouse),
      });
      return;
    }

    if (url.pathname === "/api/orders/sync" && req.method === "POST") {
      await handleOrderSync(req, res);
      return;
    }

    if (url.pathname === "/api/shop-wallet" || url.pathname.startsWith("/api/shop-wallet/")) {
      const auth = getAuth(req);
      res.setHeader("Cache-Control", "private, no-store");
      if (!walletPermissions(auth).view) {
        sendJson(res, auth.user ? 403 : 401, {ok:false, message:"没有查看店铺余额的权限"});
        return;
      }
      try {
        const input = req.method === "POST" ? await parseRequestBody(req, 32768) : Object.fromEntries(url.searchParams);
        const admin = auth.user.role === "admin";
        const candidates = [...shopeeBindings.byStore.values()].filter(b => ["ID","MY"].includes(b.site));
        const {scopes,materialization,exchangeRates} = await prepareDailyScope(auth);
        const directory = materialization.shopDirectory;
        const {visibleShopKeys} = resolveAccountShopScope({user:auth.user,directory,canManageAll:admin});
        const shops = candidates.filter(b => admin || (visibleShopKeys?.has(b.shopKey) &&
          !scopes.warehouseIds.length && !scopes.skus.length &&
          (!scopes.countries.length || scopes.countries.some(c=>normalizedCountryKey(c)===b.site)))).map(b => {
          const assignment = cachedOrderAnalysisSettings.shopAssignments[b.shopKey];
          return {...b,group:assignment?.projectGroup || directory?.shops?.find(s=>s.key===b.shopKey)?.projectGroup || "",
            owner:assignment?.ownerName || ""};
        });
        const paired = collectorCenter.listNodes().find(n=>shopeeBindings.protects(n.id));
        const data = await walletRequest({auth,method:req.method,action:url.pathname.split("/")[3] || "",input,shops,
          fullScope:admin || (shops.length>0 && shops.length===candidates.length),rates:exchangeRates,
          center:collectorCenter,node:paired && collectorCenter.getNode(paired.id),store:shopWallets,
          audit:(action,detail)=>appendActionLog(auth,action,"shop_wallet","店铺余额",detail)});
        sendJson(res,200,{ok:true,...data});
      } catch (error) {
        sendJson(res,error.walletStatus || error.statusCode || 503,{ok:false,message:error.walletStatus?error.message:"余额服务暂不可用，请稍后重试"});
      }
      return;
    }

    if (url.pathname === "/api/shop-daily-report/orders" && req.method === "GET") {
      const auth = getAuth(req);
      const permissions = shopDailyPermissions(auth);
      if (!permissions.view || !permissions.revenue) {
        sendJson(res, 403, { ok: false, message: "查看店铺订单明细需要日报查看与经营销售金额权限。" });
        return;
      }
      const shopKey = url.searchParams.get("shopKey") || "";
      if (!shopKey) {
        sendJson(res, 400, { ok: false, message: "请选择需要穿透查看的店铺。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, await buildShopDailyOrdersResponse({
        dateFrom: url.searchParams.get("dateFrom") || "",
        dateTo: url.searchParams.get("dateTo") || "",
        shopKey,
        platform: url.searchParams.get("platform") || "",
        search: url.searchParams.get("search") || "",
        page: url.searchParams.get("page") || "1",
        pageSize: url.searchParams.get("pageSize") || "50",
      }, auth));
      return;
    }

    if (url.pathname === "/api/shop-daily-report/tiktok-links" && ["GET","POST"].includes(req.method)) {
      const auth = getAuth(req);
      const permissions = shopDailyPermissions(auth);
      res.setHeader("Cache-Control","private, no-store");
      if (!permissions.view) { sendJson(res,403,{ok:false,message:"该账号没有查看店铺日报的权限。"});return; }
      const writing=req.method==="POST";
      try {
        if(writing)req.setEncoding("utf8");
        const input=writing?await parseRequestBody(req, 8192):Object.fromEntries(url.searchParams);
        const day=!writing&&validTikTokDate(input.day)?input.day:null;
        const exact=validTikTokDate(input.start)&&validTikTokDate(input.end)&&input.start<=input.end&&Date.parse(input.end)-Date.parse(input.start)<=6*86400000;
        const context=await shopDailyContext(auth, day?{scopeOnly:true,dateFrom:day,dateTo:day}:exact?{scopeOnly:true,dateFrom:input.start,dateTo:input.end}:{scopeOnly:true, dateFrom:qualityAddDays(new Date(Date.now()+28800000).toISOString().slice(0,10),-127), dateTo:new Date(Date.now()+28800000).toISOString().slice(0,10)});
        const result=await serveReviews({store:tikTokReviews,context,permissions,actor:auth.user.id,input,writing,
          shopAccess:visible=>reportShopAccess(visible,{
            nodes:organization({cacheDir,users:cachedUsers.users,settings:cachedOrderAnalysisSettings,teams:[]}).nodes,
            accounts:cachedUsers.users.map(publicAccessUser),
            includeEmptyGroups:permissions.allShops,
            scopeFor:(user,shops)=>resolveAccountShopScope({user,directory:{shops},canManageAll:false}).visibleShopKeys,
          }),
          visibleCatalog:hasPermission(auth,"product_view")?()=>productResponsePayload(cachedProducts,auth,"list").catalog:null,
          metricsForDay:date=>shopDailyReportStore.listMetrics({dateFrom:date,dateTo:date}).filter(m=>dailyRecordVisible(context,m)),
          log:(shopKey,start,end,productId)=>appendActionLog(auth,"填写 TikTok 商品核对意见","tiktok_link_review",shopKey,{start,end,productId})});
        sendJson(res,200,result);
      } catch(error) {
        if (!error.reviewCode) throw error;
        sendJson(res,error.reviewCode,{ok:false,message:error.message});
      }
      return;
    }

    const simulating = url.pathname === "/api/shop-simulation";
    const observingShops = simulating || url.pathname === "/api/shop-observation";
    if (observingShops || url.pathname === "/api/shop-governance" || url.pathname === "/api/shop-repairs") {
      if (observingShops && !simulating && req.method !== "GET") return sendJson(res, 405, { ok: false, message: "仅支持模拟查询。" });
      res.setHeader("Cache-Control", "no-store");
      if (!["GET", "POST"].includes(req.method)) return sendJson(res, 405, { ok: false });
      const allowed = auth => auth.user && !auth.user.externalOrg && hasPermission(auth, "performance_analysis") && hasPermission(auth, "performance_manage")
        && shopDailyPermissions(auth).view && !Object.values(normalizeDataScopes(auth.user.dataScopes)).some(list => list.length);
      const denied = () => sendJson(res, 403, { ok: false, message: "需要全范围的内部经营管理与日报查看权限。" });
      const initial = getAuth(req);
      if (!allowed(initial)) return denied();
      const command = req.method === "POST" ? await parseRequestBody(req, 65536) : undefined;
      const settingsAtStart = cachedOrderAnalysisSettings;
      const { scopesWithShops, materialization } = await prepareDailyScope(initial, true);
      const auth = getAuth(req);
      if (!allowed(auth) || initial.user.id !== auth.user.id || scopesWithShops.shopScopeApplied) return denied();
      if (settingsAtStart !== cachedOrderAnalysisSettings) return sendJson(res, 409, { ok: false, message: "店铺设置已变化，请刷新。" });
      const registry = observingShops ? createShopRegistry(resolve(cacheDir, "shop-identities.json"), { persist: false }) : shopRegistry;
      const { rows } = registry({ shops: materialization.shopDirectory.shops,
        history: shopDailyReportStore.listIdentityKeys(), settings: cachedOrderAnalysisSettings });
      const nodes = collectorCenter.listNodes().map(n => collectorCenter.getNode(n.id));
      const erp = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 }).shops || [];
      const invalidErp = new Set(erp.filter(s => s.connectionStatus === "invalid").map(s => String(s.shopId)));
      const actor = auth.user.displayName || auth.user.username;
      if (observingShops) {
        const observationInput = {
          rows, shops: materialization.shopDirectory.shops, nodes, erp, links: shopLinks.evidence(),
          settings: cachedOrderAnalysisSettings, journal: shopRepairs,
        };
        if (simulating) {
          const canManage = auth.role === "admin";
          if (req.method === "POST" && !canManage) return denied();
          if (req.method === "POST" && !command?.action) return sendJson(res, 400, {ok:false, message:"请选择模拟操作。"});
          const result = shopSafety(shopObserver, observationInput, command, actor);
          return sendJson(res, 200, {...result, canManage});
        }
        return sendJson(res, 200, shopObserver.report(observationInput));
      }
      if (url.pathname === "/api/shop-repairs") {
        const plan = repairPlan({ rows, erp, nodes, links: shopLinks.evidence(), settings: cachedOrderAnalysisSettings, journal: shopRepairs });
        if (req.method === "GET") return sendJson(res, 200, { ok: true, proposals: plan.proposals, history: plan.history });
        const { settings, journal, changes } = plan.apply(command, actor);
        persistShopSettings(settings, journal, changes);
        refreshPerformanceAnalyticsShopDirectoryCache(shopDirectoryForOrders(cachedOrdersSync.orders || []));
        clearPerformanceAnalyticsResponseCache();
        void warmPerformanceAnalyticsMaterialization();
        appendActionLog(auth, "店铺智能关联", "shop_repair", command.action, { batch: changes[0].batch, count: changes.length });
        return sendJson(res, 200, { ok: true, count: changes.length });
      }
      const { issues, events } = shopGovernance.view({ rows, nodes, invalidErp }, command, actor);
      if (command) appendActionLog(auth, "店铺关联核对", "shop_governance", command.action, { count: command.items.length });
      const q = (url.searchParams.get("q") || "").trim().slice(0, 120).toLowerCase();
      const workspace = url.searchParams.get("workspace");
      let reversible;
      if (!command && (workspace === "tasks" || workspace === "history")) {
        const plan = repairPlan({ rows, erp, nodes, links: shopLinks.evidence(), settings: cachedOrderAnalysisSettings, journal: shopRepairs });
        if (workspace === "tasks") return sendJson(res, 200, {ok:true, tasks:shopInbox(rows, issues, plan.proposals),events:[],total:0});
        reversible = plan.history.filter(item => item.next);
      }
      const repairLog = (shopRepairs.events || []).map(({ id, at, actor, action, subject, target, key }) => ({
        id, at, actor, subject: subject + " · " + key, action: { confirm: "确认关联", undo: "撤销关联", restore: "恢复关联" }[action],
        before: action === "undo" ? target : "未设置", after: action === "undo" ? "未设置" : target, note: "",
      }));
      const allEvents = [...events, ...repairLog].sort((a, b) => b.at.localeCompare(a.at));
      const filtered = q ? allEvents.filter(e => Object.values(e).join(" ").toLowerCase().includes(q)) : allEvents;
      const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset"), 10) || 0);
      return sendJson(res, 200, { ok: true, issues: reversible ? undefined : issues, reversible, events: filtered.slice(offset, offset + 20), total: filtered.length });
    }

    if (url.pathname === "/api/shop-identities") {
      res.setHeader("Cache-Control", "no-store");
      if (req.method !== "GET") return sendJson(res, 405, { ok: false, message: "店铺档案仅供查询。" });
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_analysis")) return sendJson(res, 403, { ok: false, message: "无店铺查看权限。" });
      const accessAtStart = derivedResponseKey("shop-identities", auth);
      const { scopesWithShops: scopes, materialization } = await prepareDailyScope(auth, true);
      const directory = materialization.shopDirectory;
      let visible = publicShopDirectory(directory, auth).shops;
      const restricted = scopes.skus.length || scopes.countries.length || scopes.warehouseIds.length;
      if (restricted) {
        const result = await performanceAnalyticsQueryService.query({
          dataVersion: materialization.dataVersion, scopes, queryType: "shop-identities",
          materializedFacts: Array.isArray(materialization.facts) ? materialization.facts : undefined,
          cachePath: Array.isArray(materialization.facts) ? "" : performanceMaterializationCachePath,
          partitionDir: !Array.isArray(materialization.facts) && materialization.partitioned ? (materialization.partitionDir || performancePartitionDir) : "",
        });
        if (result.dataVersion !== materialization.dataVersion || !Array.isArray(result.visibleShopKeys)) {
          return sendJson(res, 409, { ok: false, message: "店铺范围已变化，请刷新。" });
        }
        const allowed = new Set(result.visibleShopKeys);
        visible = visible.filter(shop => allowed.has(shop.key));
      }
      const current = getAuth(req);
      if (!current?.user || current.user.id !== auth.user?.id || !hasPermission(current, "performance_analysis")
          || accessAtStart !== derivedResponseKey("shop-identities", current)) {
        return sendJson(res, 403, { ok: false, message: "店铺访问权限已变化，请重新查询。" });
      }
      const external = Boolean(auth.user?.externalOrg);
      const history = !external && !restricted && !scopes.shopScopeApplied && hasPermission(auth, "performance_manage")
        && shopDailyPermissions(auth).view ? shopDailyReportStore.listIdentityKeys() : null;
      const archive = shopRegistry({ shops: visible, history, external, settings: history ? cachedOrderAnalysisSettings : {} });
      if (history) for (const row of archive.rows) row.collector = shopLinks.summary(row.key);
      return sendJson(res, 200, archive);
    }

    if (url.pathname === "/api/shop-daily-report" && req.method === "GET") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).view) {
        sendJson(res, 403, { ok: false, message: "该账号没有查看店铺日报的权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      const payload = await buildShopDailyReportResponse({
        dateFrom: url.searchParams.get("dateFrom") || "",
        dateTo: url.searchParams.get("dateTo") || "",
        shopKey: url.searchParams.get("shopKey") || "",
        projectGroup: url.searchParams.get("projectGroup") || "",
        country: url.searchParams.get("country") || "",
        platform: url.searchParams.get("platform") || "",
        salesChannel: url.searchParams.get("salesChannel") || "",
        rows: url.searchParams.get("rows") ?? "1",
        coverageDetails: url.searchParams.get("coverageDetails") ?? "0",
        page: url.searchParams.get("page"),
        pageSize: url.searchParams.get("pageSize"),
        detailShop: url.searchParams.get("detailShop"),
        status: url.searchParams.get("status"),
      }, auth, res.timing);
      res.timing?.time("serialize", () => {});
      if (payload.rowsIncluded === false) sendView(req, res, payload);
      else sendJson(res, 200, payload);
      return;
    }

    if (url.pathname === "/api/shop-daily-report/recollect" && req.method === "POST") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).view) {
        sendJson(res, 403, { ok: false, message: "发起补采需要查看店铺日报权限。" });
        return;
      }
      const body = await parseRequestBody(req, 8 * 1024);
      const shopKey = typeof body?.shopKey === "string" ? body.shopKey.trim() : "";
      const date = typeof body?.date === "string" ? body.date : "";
      if (!shopKey || shopKey.length > 200 || !Number.isFinite(shopDailyDateTime(date))) {
        sendJson(res, 400, { ok: false, message: "请选择一家店铺和一个有效的补采日期。" });
        return;
      }
      if (!await dailyWriteAllowed(auth, [{shopKey, date}])) {
        sendJson(res, 403, { ok: false, message: "当前账号无权补采该店铺。" });
        return;
      }
      const payload = await buildShopDailyReportResponse({ shopKey, dateFrom: date, dateTo: date, rows: "0", coverageDetails: "1" }, auth, res.timing);
      const shop = payload.coverage?.shops.find((item) => item.shopKey === shopKey);
      const gap = shop?.gaps?.find((item) => item.date === date);
      if (!gap?.canRecollect && !gap?.recollectStatus) {
        const message = gap?.recollectBlocked === "update" ? "请将该店的同舟智数更新到支持日报补采的版本。"
          : gap?.recollectBlocked === "mapping" ? "请在同舟智数重新确认该店的中台映射。"
          : "这一天当前没有可派发的采集缺口。请刷新日报并检查待补原因和节点状态。";
        sendJson(res, 409, { ok: false, message });
        return;
      }
      // Recheck the live queue after building the report. Keep selection and enqueue synchronous.
      const { owner, existing } = selectShopDailyRecollect(collectorCenter.storeIndex(), shopKey, date, {
        mappedShopKey: collectorQuality.mappedShopKey,
        activeCommands: (id) => collectorCenter.activeCommands(id),
      });
      if (existing) {
        sendJson(res, 200, { ok: true, status: existing.status === "running" ? "running" : "queued" });
        return;
      }
      if (!owner) {
        sendJson(res, 409, { ok: false, message: "采集节点当前不可用，请刷新日报后重试。" });
        return;
      }
      const actor = shopDailyActor(auth);
      const command = collectorCenter.createCommand(owner.nodeId, {
        type: "collect", storeIds: [owner.storeId], dates: [date], mode: "upload",
        targetShopKey: shopKey, createdBy: actor, source: "quality", note: "店铺日报手动补采",
      });
      collectorQuality.recordAttempts([{ key: `${shopKey}|${date}`, reason: "manual" }], { nodeId: owner.nodeId, commandId: command.id, manual: true });
      collectorQuality.logAction({ type: "manual_backfill", nodeId: owner.nodeId, nodeName: owner.nodeName,
        storeIds: [owner.storeId], dates: [date], note: `${shop.shopName} 日报补采（${actor}）`, commandId: command.id });
      appendActionLog(auth, "日报补采", "collector_quality", shop.shopName, { shopKey, date, nodeId: owner.nodeId, commandId: command.id });
      sendJson(res, 202, { ok: true, status: "queued" });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/import" && req.method === "POST") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).edit) {
        sendJson(res, 403, { ok: false, message: "该账号没有编辑店铺日报的权限。" });
        return;
      }
      const body = await parseRequestBody(req, 6 * 1024 * 1024);
      const content = String(body.content || "");
      if (!content.trim()) {
        sendJson(res, 400, { ok: false, message: "请粘贴表格内容或选择 CSV 文件。" });
        return;
      }
      const parsed = parseShopDailyImport(content, {
        defaultYear: Number(body.defaultYear) || Number(new Date().getFullYear()),
        defaultCountry: String(body.defaultCountry || ""),
        defaultPlatform: String(body.defaultPlatform || ""),
      });
      const result = await importShopDailyMetrics({
        rows: parsed.rows,
        errors: parsed.errors,
        skipped: parsed.skipped,
        columns: parsed.columns,
        source: "import",
        dryRun: body.dryRun !== false,
        auth,
      });
      if (!result.dryRun && !result.written && result.errorCount) {
        sendJson(res, 400, { ok: false, message: result.errors[0]?.message || "请检查导入内容和店铺授权。" });
        return;
      }
      if (!result.dryRun && result.written) {
        appendActionLog(auth, "导入店铺日报", "shop_daily_report", `${result.dateFrom}~${result.dateTo}`, { rows: result.written, shops: result.shopCount });
      }
      delete result.resolved;
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname.startsWith("/api/collector/")) {
      // ---- 采集节点（同舟智数）调用 ----
      if (url.pathname === "/api/collector/nodes/pair" && req.method === "POST") {
        const auth = getAuth(req);
        if (!auth.user) {
          sendJson(res, 401, { ok: false, message: "请先登录中台账号。" });
          return;
        }
        if (!shopDailyPermissions(auth).collectorManage) {
          sendJson(res, 403, { ok: false, message: "采集节点配对需要全店经营分析维护权限。" });
          return;
        }
        const body = await parseRequestBody(req, 64 * 1024).catch(() => ({}));
        const paired = collectorCenter.pairNode({
          nodeId: String(body?.nodeId || ""),
          name: body?.name,
          hostname: body?.hostname,
          platforms: body?.platforms,
          version: body?.version,
          pairedBy: auth.user.displayName || auth.user.username,
        });
        const session = verifySessionToken(bearerToken(req), sessionSecret, { includeCollectorLoginEventId: true });
        let linked = false;
        try { linked = loginAudit.linkCollectorNode(session?.collectorLoginEventId, auth.user.id, paired.node); }
        catch { console.error("[login-audit] failed to link collector node"); }
        if (!linked) recordLoginEvent(req, "collector", {
          user: auth.user, node: paired.node, outcome: "success", reason: "collector_paired", httpStatus: 200,
        });
        appendActionLog(auth, "采集节点配对", "collector_node", paired.node.name, { nodeId: paired.node.id, hostname: paired.node.hostname });
        sendJson(res, 200, { ok: true, node: paired.node, token: paired.token, user: { username: auth.user.username, displayName: auth.user.displayName || auth.user.username } });
        return;
      }

      if (url.pathname.startsWith("/api/collector/agent/")) {
        const node = collectorNodeFromRequest(req);
        if (!node) {
          sendJson(res, 401, { ok: false, message: "采集节点令牌无效或节点已停用，请在采集器里重新登录中台。" });
          return;
        }
        if (url.pathname === "/api/collector/agent/tiktok-check" && req.method==="POST") {
          const input=await parseRequestBody(req,4096);
          await tikTokRouting.ready();
          sendJson(res,200,{ok:true,...tikTokRouting.check(node.id,input || {})});
          return;
        }
        if (url.pathname === "/api/collector/agent/shopee-check" && req.method === "POST") {
          const input = await parseRequestBody(req,4096);
          sendJson(res,200,{ok:true, ...collectorHandover.check(node.id,input || {})});
          return;
        }
        if (url.pathname === "/api/collector/agent/wallet" && req.method === "POST") {
          try {
            const values = validateSample(shopeeBindings,node,await parseRequestBody(req,4096));
            sendJson(res,200,{ok:true,...await shopWallets.save(values)});
          } catch (error) {
            sendJson(res,error.walletStatus || 503,{ok:false,message:error.walletStatus?error.message:"余额记录暂未保存"});
          }
          return;
        }
        if (url.pathname === "/api/collector/agent/resolve-shop" && req.method === "POST") {
          const probe = await parseRequestBody(req, 8192);
          const { materialization } = await prepareDailyScope(directAuth, true);
          if (!collectorNodeFromRequest(req)) return sendJson(res, 401, { ok: false, message: "节点已停用" });
          const erp = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 }).shops || [];
          const result = shopLinks.resolve(probe, materialization.shopDirectory.shops, erp, shopRepairs);
          const { reason, shopKey, shopName } = result;
          try {
            shopObserver.capture(node.id, probe, result, materialization.shopDirectory.shops, erp);
          } catch {
            console.error("[shop-observation] 模拟样本记录失败，保留原核验结果");
          }
          return sendJson(res, 200, { ok: true, reason, shopKey, shopName });
        }
        if (url.pathname === "/api/collector/agent/heartbeat" && req.method === "POST") {
          const body = await parseRequestBody(req, 512 * 1024);
          const justFinished = node.status?.running && body.running === false &&
            ((node.id === collectorWatch.primaryNodeId && body.managed === true) ||
             (body.tikTokRouting === 1 && tikTokRouting.role(node.id) === "production"));
          const beat = collectorCenter.heartbeat(node.id, body);
          if (justFinished && !body.health?.nodeFailure && !collectorCenter.activeCommands(node.id).length) {
            scheduleCollectorQualityCycle(5000);
          }
          beat.managed = collectorWatch.primaryNodeId === node.id;
          if (body.tikTokRouting===1) {
            try {
              await tikTokRouting.ready();
              tikTokRouting.initialize();
              beat.tikTokRoute=tikTokRouting.route(node.id);
              if (body.productCoverage === 1 && collectorQuality.settings().autoBackfill && !body.tikTokPending &&
                  !body.running && node.schedule?.enabled && !collectorCenter.activeCommands(node.id).length) {
                beat.productGaps=productHints(productGapSnapshot,beat.tikTokRoute,node.id,Date.now());
              }
            } catch {
              // Keep update delivery and the independent Shopee heartbeat alive.
              console.warn("[collector] TikTok 归属暂不可用，等待下次同步");
            }
          }
          if (body.shopeeRouting === 1) beat.shopeeRoute = collectorHandover.routing(node.id);
          if (body?.shopeeWallet && beat.managed) beat.walletStores = walletPlan(shopeeBindings,node);
          sendJson(res, 200, { ok: true, ...beat, quality: collectorQuality.nodeSettings(), miaoshou: miaoshouRuleSchedule.report(node.id, body?.miaoshou), miaoshouReviewSync: miaoshouReviewSync.assigned(node.id), update: collectorReleases.targetFor(node, collectorCenter.listNodes()) });
          return;
        }
        if (url.pathname === "/api/collector/agent/tiktok-links" && req.method === "POST") {
          try {
            req.setEncoding("utf8");
            const input=await parseRequestBody(req, 16*1024*1024);
            const context=await shopDailyContext(directAuth,{scopeOnly:true});
            const report=prepareReview(input,{node,directory:context.shops,master:miaoshouAutomation.shopDirectoryContext().shops||[],
              pins:shopDailyReportStore.tikTokPins(),secret:sessionSecret});
            await tikTokRouting.ready();
            const receipt=await tikTokRouting.saveReport(node.id,report);
            if(receipt.written)tkProductRevision++;
            sendJson(res,200,{ok:true,...receipt});
          } catch(error) {
            const status=error.code==="STORE_MAPPING_REQUIRED"?409:error.reviewCode||error.statusCode;
            if(!status)throw error;
            sendJson(res,status,{ok:false,message:error.message});
          }
          return;
        }
        if (url.pathname === "/api/collector/agent/tiktok-order-proof" && req.method === "POST") {
          const input = await parseRequestBody(req, 8192);
          try {
            const context = await shopDailyContext(directAuth, { scopeOnly: true });
            await tikTokRouting.ready();
            const result = verifyTikTokOrders({ node, input, directory: context.shops,
              findOrders: performanceAnalyticsStore.findMiaoshouOrdersByPlatformOrderSns,
              master: miaoshouAutomation.shopDirectoryContext().shops || [],
              pins: shopDailyReportStore.tikTokPins(), secret: sessionSecret });
            tikTokRouting.guard(node.id,result.proof,input.preview===true);
            sendJson(res, 200, { ok: true, ...result });
          } catch (error) {
            if (error.code !== "STORE_MAPPING_REQUIRED") throw error;
            sendJson(res, 409, { ok: false, code: error.code, message: error.message });
          }
          return;
        }
        if (url.pathname === "/api/collector/agent/miaoshou-review-orders" && req.method === "POST") {
          if (!miaoshouReviewSync.assigned(node.id)) {
            sendJson(res, 403, { ok: false, message: "此节点未配置妙手测评订单同步。" });
            return;
          }
          const body = await parseRequestBody(req, 128 * 1024);
          if (body?.action === "plan") {
            sendJson(res, 200, { ok: true, ...miaoshouReviewSync.plan(body) });
            return;
          }
          const result = body?.action === "sync" ? miaoshouReviewSync.ingest(body) : null;
          sendJson(res, result ? 200 : 400, result || { ok: false, message: "妙手测评订单同步数据无效。" });
          return;
        }
        if (url.pathname === "/api/collector/agent/repair-check" && req.method === "POST") {
          const { commandId, storeId, shopKey } = await parseRequestBody(req, 8192);
          const command = collectorCenter.activeCommands(node.id).find(c => c.id === commandId && c.repairKeys);
          const binding = collectorCoverageIndex().filter(s => s.nodeId === node.id && s.enabled && s.matched && s.shopKey === shopKey);
          if (!collectorQuality.settings().autoBackfill || !command || binding.length !== 1 || binding[0].storeId !== storeId ||
              !command.storeIds?.includes(storeId) || Date.now() - Date.parse(command.createdAt) > 86400000) {
            sendJson(res, 200, { ok: true, dates: [] });
            return;
          }
          const dates = command.repairKeys.filter(k => k.storeId === storeId && k.key.slice(0, -11) === shopKey)
            .map(k => k.key.slice(-10)).sort();
          const metrics = dates.length ? shopDailyReportStore.listMetrics({ dateFrom: dates[0], dateTo: dates[dates.length - 1] }) : [];
          sendJson(res, 200, { ok: true, dates: collectorQuality.repairDates(shopKey, dates, metrics) });
          return;
        }
        if (url.pathname === "/api/collector/agent/runs" && req.method === "POST") {
          const body = await parseRequestBody(req, 2 * 1024 * 1024);
          const run = collectorCenter.recordRun(node.id, body?.run || body);
          if (run.finishedAt) {
            const command = node.commands.find(c => c.id === run.commandId);
            collectorQuality.confirmAttempt(node.id, command, run);
            if (command?.repairKeys) scheduleCollectorQualityCycle(30000);
          }
          sendJson(res, 200, { ok: true, runId: run.id });
          if (run.finishedAt) setImmediate(() => void runCollectorDiagnostic(node.id, run).catch(() => {}));
          return;
        }
        if (url.pathname === "/api/collector/agent/logs" && req.method === "POST") {
          const body = await parseRequestBody(req, 1024 * 1024);
          sendJson(res, 200, { ok: true, ...collectorCenter.appendLogs(node.id, body?.lines) });
          return;
        }
        if (url.pathname === "/api/collector/agent/evidence/screenshot" && req.method === "POST") {
          const body = await parseRequestBody(req, 8 * 1024 * 1024);
          const result = collectorQuality.attachScreenshot(node.id, { storeId: String(body?.storeId || ""), date: String(body?.date || ""), shopName: String(body?.shopName || ""), mime: String(body?.mime || "image/jpeg"), base64: String(body?.base64 || "") });
          sendJson(res, result.ok ? 200 : 404, result);
          return;
        }
        if (url.pathname === "/api/collector/agent/evidence/failure-screenshot" && req.method === "POST") {
          const body = await parseRequestBody(req, 1536 * 1024);
          const store = collectorCenter.storeIndex().find((item) => item.nodeId === node.id && item.storeId === body?.storeId);
          const outcome = store ? collectorQuality.attachFailureScreenshot(node.id, body, store) : { ok: false };
          sendJson(res, outcome.ok ? 200 : 404, outcome);
          if (outcome.ok) scheduleCollectorQualityCycle();
          return;
        }
        const bundleMatch = url.pathname.match(/^\/api\/collector\/agent\/releases\/([^/]+)\/bundle$/);
        if (bundleMatch && req.method === "GET") {
          const found = collectorReleases.bundle(decodeURIComponent(bundleMatch[1]));
          if (!found) {
            sendJson(res, 404, { ok: false, message: "没有这个版本的更新包。" });
            return;
          }
          res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": found.buffer.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
          res.end(found.buffer);
          return;
        }
        const ackMatch = url.pathname.match(/^\/api\/collector\/agent\/commands\/([^/]+)\/ack$/);
        if (ackMatch && req.method === "POST") {
          const body = await parseRequestBody(req, 64 * 1024).catch(() => ({}));
          const command = collectorCenter.ackCommand(node.id, decodeURIComponent(ackMatch[1]), body || {});
          sendJson(res, command ? 200 : 404, { ok: Boolean(command), command });
          return;
        }
        sendJson(res, 404, { ok: false, message: "未知的采集节点接口。" });
        return;
      }

      // ---- 发版脚本上传更新包（发版令牌；更新包自带签名，服务器校验后才保存）----
      if (url.pathname === "/api/collector/releases" && req.method === "POST" && req.headers["x-release-token"]) {
        if (!collectorReleases.tokenValid(req.headers["x-release-token"])) {
          sendJson(res, 401, { ok: false, message: "发版令牌无效，或服务器没有配置 COLLECTOR_RELEASE_TOKEN。" });
          return;
        }
        try {
          const body = await parseRequestBody(req, 48 * 1024 * 1024);
          const result = collectorReleases.upload({ manifest: body?.manifest, bundle: body?.bundle }, { by: "发版脚本" });
          appendActionLog({ user: { username: "release-script", displayName: "发版脚本" } }, "上传同舟智数更新包", "collector_release", result.release.version, { sha256: result.release.sha256, size: result.release.size });
          sendJson(res, 200, { ok: true, ...result });
        } catch (error) {
          sendJson(res, error.statusCode || 500, { ok: false, message: error.message || "上传更新包失败。" });
        }
        return;
      }

      // ---- 中台页面「采集中心」调用 ----
      const auth = getAuth(req);
      const permissions = shopDailyPermissions(auth);
      if (!auth.user || !permissions.collectorView) {
        sendJson(res, auth.user ? 403 : 401, { ok: false, message: "没有查看采集中心的权限（需要经营贡献分析和经营销售金额权限）。" });
        return;
      }
      const requireEdit = () => {
        if (permissions.collectorManage) return true;
        sendJson(res, 403, { ok: false, message: "没有管理采集节点的权限。" });
        return false;
      };
      if (url.pathname==="/api/collector/tiktok-handover" && ["GET","POST"].includes(req.method)) {
        if(req.method==="POST" && !requireEdit()) return;
        try {
          const input=req.method==="POST" ? await parseRequestBody(req,4096) : null;
          await tikTokRouting.ready();
          const context=await shopDailyContext(directAuth,{scopeOnly:true});
          if(req.method==="GET") {
            sendJson(res,200,{ok:true,canManage:permissions.collectorManage,...tikTokRouting.board(context.shops)});
          } else {
            const result=tikTokRouting.transfer(input,auth.user.displayName || auth.user.username,context.shops);
            await shopDailyReportStore.flush();
            appendActionLog(auth,"交接 TikTok 采集店铺","collector_node",result.to,result);
            sendJson(res,200,{ok:true,result});
          }
        } catch(error) {
          sendJson(res,error.statusCode || 503,{ok:false,message:error.code==="STORE_MAPPING_REQUIRED" ? error.message : "暂时无法核对 TikTok 归属，请刷新查看交接记录。"});
        }
        return;
      }
      if (url.pathname === "/api/collector/handover" && req.method === "GET") {
        sendJson(res, 200, {ok:true, canManage:permissions.collectorManage, ...collectorHandover.board()});
        return;
      }
      if (url.pathname === "/api/collector/handover" && req.method === "POST") {
        if (!requireEdit()) return;
        try {
          const input = await parseRequestBody(req,4096);
          const context = await shopDailyContext(directAuth, {scopeOnly:true});
          const directory = context.shops.map(s => ({key:s.key, miaoshouShopId:String(s.miaoshouShopId || ""),
            site:normalizedCountryKey(s.country), platform:s.platform}));
          const result = collectorHandover.transfer(input, auth.user.displayName || auth.user.username, directory);
          appendActionLog(auth, "交接 Shopee 采集店铺", "collector_node", result.to, result);
          sendJson(res,200,{ok:true, result});
        } catch (error) {
          sendJson(res,error.statusCode || 500,{ok:false, message:error.statusCode ? error.message : "交接未能确认，请刷新查看交接记录。"});
        }
        return;
      }
      // ---- 同舟智数版本更新 ----
      if (url.pathname === "/api/collector/releases" && req.method === "GET") {
        sendJson(res, 200, { ok: true, ...collectorReleases.view({ nodes: collectorCenter.listNodes() }) });
        return;
      }
      if (url.pathname === "/api/collector/releases/rollout" && req.method === "PATCH") {
        if (!requireEdit()) return;
        try {
          const body = await parseRequestBody(req, 16 * 1024);
          const rollout = collectorReleases.setRollout({ version: body?.version, mode: body?.mode, canaryNodeIds: body?.canaryNodeIds, autoPromoteMinutes: body?.autoPromoteMinutes }, { by: auth.user.displayName || auth.user.username });
          appendActionLog(auth, "调整同舟智数版本推送", "collector_release", rollout.version || "—", { mode: rollout.mode, canaryNodeIds: rollout.canaryNodeIds });
          sendJson(res, 200, { ok: true, ...collectorReleases.view({ nodes: collectorCenter.listNodes() }) });
        } catch (error) {
          sendJson(res, error.statusCode || 500, { ok: false, message: error.message || "操作失败。" });
        }
        return;
      }
      // ---- 妙手排单定时 ----
      if (url.pathname === "/api/collector/miaoshou-rules" && req.method === "GET") {
        sendJson(res, 200, { ok: true, ...miaoshouRuleSchedule.view({ nodes: collectorCenter.listNodes() }), nodes: collectorCenter.listNodes().map((item) => ({ id: item.id, name: item.name, online: item.online, disabled: item.disabled, version: item.version })) });
        return;
      }
      if (url.pathname === "/api/collector/miaoshou-rules" && req.method === "PATCH") {
        if (!requireEdit()) return;
        try {
          const body = await parseRequestBody(req, 64 * 1024);
          if (body?.nodeId) collectorCenter.getNode(String(body.nodeId));
          miaoshouRuleSchedule.update({ scheduleEnabled: body?.scheduleEnabled, nodeId: body?.nodeId, rules: body?.rules }, { by: auth.user.displayName || auth.user.username });
          appendActionLog(auth, "修改妙手排单定时", "miaoshou_rule_schedule", "settings", { scheduleEnabled: body?.scheduleEnabled, nodeId: body?.nodeId, rules: body?.rules });
          sendJson(res, 200, { ok: true, ...miaoshouRuleSchedule.view({ nodes: collectorCenter.listNodes() }) });
        } catch (error) {
          sendJson(res, error.statusCode || 500, { ok: false, message: error.message || "保存妙手排单定时失败。" });
        }
        return;
      }
      const miaoshouOverrideMatch = url.pathname.match(/^\/api\/collector\/miaoshou-rules\/([^/]+)\/override$/);
      if (miaoshouOverrideMatch && req.method === "POST") {
        if (!requireEdit()) return;
        try {
          const body = await parseRequestBody(req, 16 * 1024);
          const rule = miaoshouRuleSchedule.setOverride(decodeURIComponent(miaoshouOverrideMatch[1]), String(body?.state || ""), { by: auth.user.displayName || auth.user.username });
          appendActionLog(auth, "手动开关妙手排单规则", "miaoshou_rule_schedule", rule.name, { ruleId: rule.ruleId, state: body?.state });
          sendJson(res, 200, { ok: true, ...miaoshouRuleSchedule.view({ nodes: collectorCenter.listNodes() }) });
        } catch (error) {
          sendJson(res, error.statusCode || 500, { ok: false, message: error.message || "操作失败。" });
        }
        return;
      }
      // ---- 数据质量 ----
      if (url.pathname === "/api/collector/quality" && req.method === "GET") {
        const age = Date.now() - (Date.parse(collectorQuality.lastEvaluation()?.evaluatedAt || "") || 0);
        const forced = url.searchParams.get("refresh") === "1";
        if (age > qualityViewIntervalMs || forced) {
          const retryDelay = forced ? 3_000 : 60_000;
          if (!qualityCycleRunning && Date.now() - qualityLastStartedAt >= retryDelay) {
            void runCollectorQualityCycle({ act: false, reason: "view" }).catch((error) => console.error("[collector-quality] view refresh failed", error));
          }
        }
        sendJson(res, 200, qualityPayload());
        return;
      }
      if (url.pathname === "/api/collector/quality/run" && req.method === "POST") {
        if (!requireEdit()) return;
        const alreadyRunning = Boolean(qualityCycleRunning);
        const job = queueCollectorQualityCycle({ act: true, reason: "manual" });
        if (url.searchParams.get("async") === "1") {
          if (!alreadyRunning) appendActionLog(auth, "启动数据质量巡检", "collector_quality", "检查并补采", {});
          void job.promise.catch((error) => console.error("[collector-quality] manual cycle failed", error));
          sendJson(res, 202, qualityPayload());
          return;
        }
        const result = await job.promise;
        appendActionLog(auth, "数据质量巡检", "collector_quality", `自动补采 ${result.actions.length} 个节点`, { actions: result.actions.length });
        sendJson(res, 200, { ...qualityPayload(result), created: result.actions });
        return;
      }
      if (url.pathname === "/api/collector/quality/settings" && req.method === "PATCH") {
        if (!requireEdit()) return;
        const body = await parseRequestBody(req, 16 * 1024);
        const settings = collectorQuality.updateSettings(body || {});
        appendActionLog(auth, "修改数据质量设置", "collector_quality", "settings", settings);
        sendJson(res, 200, { ok: true, settings });
        return;
      }
      if (url.pathname === "/api/collector/quality/evidence" && req.method === "GET") {
        const detail = collectorQuality.evidenceDetail(url.searchParams.get("shopKey") || "", url.searchParams.get("date") || "");
        sendJson(res, detail ? 200 : 404, detail ? { ok: true, ...detail } : { ok: false, message: "这一天没有采集证据（可能是旧版本采集的数据）。" });
        return;
      }
      if (url.pathname === "/api/collector/quality/screenshot" && req.method === "GET") {
        const shot = collectorQuality.screenshotFile(url.searchParams.get("shopKey") || "", url.searchParams.get("date") || "");
        if (!shot) {
          sendJson(res, 404, { ok: false, message: "没有截图。" });
          return;
        }
        res.writeHead(200, { "content-type": shot.mime, "cache-control": "private, max-age=300" });
        res.end(readFileSync(shot.file));
        return;
      }
      if (url.pathname === "/api/collector/quality/recollect" && req.method === "POST") {
        if (!requireEdit()) return;
        const body = await parseRequestBody(req, 64 * 1024);
        const shopKey = String(body?.shopKey || "");
        const dates = (Array.isArray(body?.dates) ? body.dates : []).map(String).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)).slice(0, 31);
        const evaluation = collectorQuality.lastEvaluation() || (await runCollectorQualityCycle({ act: false, reason: "view" })).evaluation;
        const row = evaluation.rows.find((item) => item.shopKey === shopKey);
        const owner = row?.owners.find((item) => item.online) || row?.owners[0];
        if (!owner || !dates.length) {
          sendJson(res, 400, { ok: false, message: owner ? "请选择需要补采的日期。" : "没有采集节点负责这个店铺。" });
          return;
        }
        const command = collectorCenter.createCommand(owner.nodeId, { type: "collect", storeIds: [owner.storeId], dates, mode: "upload", createdBy: auth.user.displayName || auth.user.username, source: "quality", note: "手动补采" });
        collectorQuality.recordAttempts(dates.map((date) => ({ key: `${shopKey}|${date}`, reason: "manual" })), { nodeId: owner.nodeId, commandId: command.id, manual: true });
        collectorQuality.logAction({ type: "manual_backfill", nodeId: owner.nodeId, nodeName: owner.nodeName, storeIds: [owner.storeId], dates, note: `${row.shopName} 手动补采（${auth.user.displayName || auth.user.username}）`, commandId: command.id });
        appendActionLog(auth, "手动补采店铺数据", "collector_quality", row.shopName, { shopKey, dates, commandId: command.id });
        sendJson(res, 200, { ok: true, command, nodeName: owner.nodeName, storeName: owner.storeName });
        return;
      }

      if (url.pathname === "/api/collector/nodes" && req.method === "GET") {
        const incidents = collectorWatch.primaryNodeId ? loadJsonCache(resolve(cacheDir, "collector-incidents.json")) : null;
        const monitoring = incidents ? { nodeId: collectorWatch.primaryNodeId, notify: incidents.notify === true, checkedAt: incidents.checkedAt,
          coverage: incidents.coverage, alerts: Object.values(incidents.open || {}).map(event => event.note),
          pending: incidents.queue?.length || 0, events: incidents.events?.slice(0, 20) || [] } : null;
        if (monitoring && process.env.SUPPLY_STORAGE_CONFIG) {
          const health = loadJsonCache("/var/lib/tz-supply-storage/health.json");
          const alerts = Array.isArray(health?.alerts) ? health.alerts : [];
          monitoring.alerts.push(...alerts);
          if (!health?.checkedAt || Date.now() - Date.parse(health.checkedAt) > 15 * 60_000) monitoring.alerts.push("数据库巡检超过 15 分钟没有更新");
          for (const store of storageStatus()) if (store.failed) monitoring.alerts.push(store.name + " 数据库写入异常");
        }
        let nodes=collectorCenter.listNodes();
        try { await tikTokRouting.ready(); nodes=nodes.map(tikTokRouting.decorate); } catch { /* Keep other platforms usable. */ }
        sendJson(res, 200, { ok: true, nodes, monitoring, onlineWindowSeconds: 180, serverTime: new Date().toISOString() });
        return;
      }
      const nodeMatch = url.pathname.match(/^\/api\/collector\/nodes\/([^/]+)(\/[a-z-]+)?(\/[^/]+)?(\/[a-z-]+)?$/);
      if (nodeMatch) {
        const nodeId = decodeURIComponent(nodeMatch[1]);
        const action = nodeMatch[2] || "";
        try {
          if (!action && req.method === "GET") {
            let detail=collectorCenter.getNode(nodeId);
            try { await tikTokRouting.ready(); detail=tikTokRouting.decorate(detail); } catch { /* Show local status only. */ }
            sendJson(res, 200, { ok:true, node:detail });
            return;
          }
          if (!action && req.method === "PATCH") {
            if (!requireEdit()) return;
            const body = await parseRequestBody(req, 64 * 1024);
            const node = collectorCenter.updateNode(nodeId, { name: body?.name, alias: body?.alias, disabled: body?.disabled, schedule: body?.schedule, autoClosePendingWindow: body?.autoClosePendingWindow, windowPolicy:body?.windowPolicy });
            appendActionLog(auth, "修改采集节点", "collector_node", node.name, { nodeId, alias: node.alias, schedule: node.schedule, disabled: node.disabled, autoClosePendingWindow: node.autoClosePendingWindow, windowPolicy:node.windowPolicy });
            sendJson(res, 200, { ok: true, node });
            return;
          }
          if (!action && req.method === "DELETE") {
            if (!requireEdit()) return;
            collectorCenter.removeNode(nodeId);
            appendActionLog(auth, "删除采集节点", "collector_node", nodeId, {});
            sendJson(res, 200, { ok: true });
            return;
          }
          if (action === "/runs" && req.method === "GET" && !nodeMatch[3]) {
            sendJson(res, 200, { ok: true, runs: collectorCenter.getRuns(nodeId, { limit: Number(url.searchParams.get("limit")) || 50 }) });
            return;
          }
          if (action === "/runs" && nodeMatch[3] && nodeMatch[4] === "/retry" && req.method === "POST") {
            if (!requireEdit()) return;
            const body = await parseRequestBody(req, 64 * 1024).catch(() => ({}));
            const command = collectorCenter.retryRun(nodeId, decodeURIComponent(nodeMatch[3].slice(1)), { createdBy: auth.user.displayName || auth.user.username, storeIds: body?.storeIds });
            appendActionLog(auth, "重试采集", "collector_node", nodeId, { commandId: command.id, storeIds: command.storeIds });
            sendJson(res, 200, { ok: true, command });
            return;
          }
          if (action === "/logs" && req.method === "GET") {
            sendJson(res, 200, { ok: true, ...collectorCenter.getLogs(nodeId, { afterSeq: Number(url.searchParams.get("after")) || 0, limit: Number(url.searchParams.get("limit")) || 500 }) });
            return;
          }
          if (action === "/commands" && req.method === "POST") {
            if (!requireEdit()) return;
            const body = await parseRequestBody(req, 64 * 1024);
            const command = collectorCenter.createCommand(nodeId, { type: body?.type, storeIds: body?.storeIds, dates: body?.dates, mode: body?.mode, refresh: body?.refresh === true, createdBy: auth.user.displayName || auth.user.username });
            appendActionLog(auth, command.type === "collect-rebates" ? "下发历史广告返现补采" : command.type === "collect" ? "下发立即采集" : "下发采集命令", "collector_node", nodeId, { commandId: command.id, dates: command.dates, storeIds: command.storeIds, ...(command.refresh ? { refresh: true } : {}) });
            sendJson(res, 200, { ok: true, command });
            return;
          }
        } catch (error) {
          sendJson(res, error.statusCode || 500, { ok: false, message: error.message || "采集中心操作失败。" });
          return;
        }
      }
      sendJson(res, 404, { ok: false, message: "未知的采集中心接口。" });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/ingest/pair" && req.method === "POST") {
      // 同舟智数用中台账号登录后领取全店采集令牌。
      const auth = getAuth(req);
      if (!auth.user) {
        sendJson(res, 401, { ok: false, message: "请先登录中台账号。" });
        return;
      }
      if (!shopDailyPermissions(auth).collectorManage) {
        sendJson(res, 403, { ok: false, message: "领取采集令牌需要全店经营分析维护权限。" });
        return;
      }
      const body = await parseRequestBody(req, 64 * 1024).catch(() => ({}));
      appendActionLog(auth, "同舟智数配对", "shop_daily_report", String(body?.device || "").slice(0, 80) || "desktop", {});
      sendJson(res, 200, { ok: true, token: shopMetricsIngestToken, user: { username: auth.user.username, displayName: auth.user.displayName || auth.user.username } });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/ingest/shops" && req.method === "GET") {
      // 同舟智数（桌面采集端）用采集令牌读取店铺名单，用于把紫鸟店铺对应到中台店铺。
      if (!collectorIngestAuthorized(req)) {
        sendJson(res, 401, { ok: false, message: "采集令牌无效。" });
        return;
      }
      const context = await shopDailyContext(directAuth, { scopeOnly: true });
      const shops = context.shops.map((shop) => ({
        shopKey: String(shop.key || ""),
        miaoshouShopId: String(shop.miaoshouShopId || ""),
        shopName: String(shop.displayName || shop.rawName || ""),
        rawName: String(shop.rawName || ""),
        alias: String(shop.alias || ""),
        miaoshouShopName: String(shop.miaoshouShopName || ""),
        miaoshouAlias: String(shop.miaoshouAlias || ""),
        country: String(shop.country || ""),
        countryCode: normalizedCountryKey(shop.country || ""),
        platform: String(shop.platform || ""),
        projectGroup: String(shop.projectGroup || ""),
      })).filter((shop) => shop.shopKey && shop.shopName);
      sendJson(res, 200, { ok: true, shops: shopeeBindings.directory(collectorNodeFromRequest(req)?.id, shops) });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/ingest" && req.method === "POST") {
      if (!collectorIngestAuthorized(req)) {
        sendJson(res, 401, { ok: false, message: "采集令牌无效。" });
        return;
      }
      const ingestNode = collectorNodeFromRequest(req);
      // 采集节点每行带采集证据，请求体比人工导入大。
      const body = await parseRequestBody(req, (ingestNode ? 16 : 6) * 1024 * 1024);
      const rawIdempotencyKey = Array.isArray(req.headers["idempotency-key"])
        ? req.headers["idempotency-key"][0]
        : req.headers["idempotency-key"];
      const idempotencyKey = String(rawIdempotencyKey || "").trim().slice(0, 240);
      const requestDigest = idempotencyKey
        ? createHash("sha256").update(JSON.stringify(body)).digest("hex")
        : "";
      const idempotency = shopDailyIngestIdempotency.begin(idempotencyKey, requestDigest);
      if (idempotency.status === "conflict") {
        sendJson(res, 409, { ok: false, code: "IDEMPOTENCY_KEY_REUSED", message: "同一幂等键不能提交不同的采集内容。" });
        return;
      }
      if (idempotency.status === "pending") {
        sendJson(res, 409, {
          ok: false,
          code: "IDEMPOTENCY_IN_PROGRESS",
          message: "该批数据正在写入，请稍后直接重试，不要重新采集。",
          retryAfterSeconds: idempotency.retryAfterSeconds,
        });
        return;
      }
      if (idempotency.status === "replay") {
        sendJson(res, 200, idempotency.result);
        return;
      }
      const inputRows = Array.isArray(body.rows) ? body.rows.slice(0, 20000) : [];
      const rows = inputRows.map((row, index) => {
        const values = {};
        for (const field of SHOP_DAILY_METRIC_FIELDS) {
          const value = row?.[field];
          if (value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))) values[field] = Number(value);
        }
        return {
          line: index + 1,
          date: String(row?.date || "").slice(0, 10),
          shopKey: String(row?.shopKey || ""),
          shopName: String(row?.shopName || ""),
          country: String(row?.country || ""),
          platform: String(row?.platform || ""),
          currency: String(row?.currency || "").toUpperCase(),
          salesChannel: String(row?.salesChannel || row?.evidence?.salesChannel || "").toUpperCase(),
          purchaseChannel: String(row?.purchaseChannel || row?.evidence?.purchaseChannel || "").toUpperCase(),
          timezone: String(row?.timezone || row?.evidence?.timezone || ""),
          definitionVersion: String(row?.definitionVersion || row?.evidence?.definitionVersion || ""),
          dataStatus: String(row?.dataStatus || row?.evidence?.dataStatus || "").toUpperCase(),
          missingModules: Array.isArray(row?.missingModules)
            ? row.missingModules
            : Array.isArray(row?.evidence?.missingModules) ? row.evidence.missingModules : [],
          ...values,
        };
      }).filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date));
      const source = String(body.source || "ziniao").replace(/[^a-z0-9_-]/gi, "").slice(0, 32) || "ziniao";
      try {
        const bindingRevision = shopeeBindings.revision;
        const pin = shopeeBindings.validate(ingestNode, rows, inputRows, normalizedCountryKey);
        const pinIdentities = () => {
          if (bindingRevision !== shopeeBindings.revision && rows.some(r => /shopee/i.test(r.platform + "|" + r.shopKey))) {
            throw Object.assign(Error("采集归属已变化，请刷新店铺后重试。"), {code:"STORE_MAPPING_REQUIRED"});
          }
          pin();
        };
        if (source === "shopee_ad_history") {
          const stores = new Map(collectorCenter.storeIndex()
            .filter(store => store.nodeId === ingestNode?.id && store.enabled && store.matched && /shopee/i.test(store.platform))
            .map(store => [store.shopKey, store.site]));
          if (!ingestNode || !rows.every(row => stores.get(row.shopKey) === row.country &&
            row.platform === "shopee" && row.adRebate > 0 &&
            SHOP_DAILY_METRIC_FIELDS.every(field => field === "adRebate" || row[field] === undefined))) {
            shopDailyIngestIdempotency.abort(idempotencyKey, requestDigest);
            sendJson(res, 400, { ok: false, message: "历史返现必须由绑定节点提交，且只能写入已确认的 Shopee 返现金额。" });
            return;
          }
        }
        const { resolved, ...result } = await importShopDailyMetrics({ rows, source: source === "shopee_ad_history" ? "ziniao" : source, dryRun: Boolean(body.dryRun), auth: directAuth, preserveAdRebate: source === "shopee_ad_history", pinIdentities, collectorInput: { node: ingestNode, raw: inputRows } });
        if (!result.dryRun && result.written) {
          appendActionLog(directAuth, "采集写入店铺日报", "shop_daily_report", `${result.dateFrom}~${result.dateTo}`, { rows: result.written, source });
          if (ingestNode && source !== "shopee_ad_history" && Array.isArray(resolved)) {
            result.evidenceSaved = recordCollectorEvidence(ingestNode, inputRows, resolved);
            scheduleCollectorQualityCycle();
          }
        }
        shopDailyIngestIdempotency.complete(idempotencyKey, requestDigest, result);
        sendJson(res, 200, result);
      } catch (error) {
        shopDailyIngestIdempotency.abort(idempotencyKey, requestDigest);
        if (error.code === "STORE_MAPPING_REQUIRED") {
          sendJson(res, 409, { ok: false, code: error.code, message: error.message });
          return;
        }
        throw error;
      }
      return;
    }

    if (url.pathname === "/api/shop-daily-report/metrics" && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).edit) {
        sendJson(res, 403, { ok: false, message: "没有修改店铺日报的权限。" });
        return;
      }
      const shopKey = url.searchParams.get("shopKey") || "";
      const date = url.searchParams.get("date") || "";
      if (!shopKey || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        sendJson(res, 400, { ok: false, message: "请指定店铺和日期。" });
        return;
      }
      if (!shopKey.trim() || !(await dailyWriteAllowed(auth, [{ shopKey, date }]))) {
        sendJson(res, 403, { ok: false, message: "只能修改授权店铺的日报记录。" });
        return;
      }
      const removed = shopDailyReportStore.deleteMetric(shopKey, date);
      if (removed) appendActionLog(auth, "清除店铺日报录入", "shop_daily_report", `${shopKey}@${date}`, {});
      sendJson(res, 200, { ok: true, removed });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/review-orders" && req.method === "POST") {
      const auth = getAuth(req);
      const permissions = shopDailyPermissions(auth);
      if (!permissions.edit) {
        sendJson(res, 403, { ok: false, message: "该账号没有编辑店铺日报的权限。" });
        return;
      }
      const body = await parseRequestBody(req, 2 * 1024 * 1024);
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 2000).map(normalizeShopReviewInput);
      const invalid = rows.find((row) => !row.shopKey || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)
        || (row.amount !== null && (!Number.isFinite(row.amount) || row.amount < 0))
        || (row.receivedAmount !== null && (!Number.isFinite(row.receivedAmount) || row.receivedAmount < 0))
        || !Number.isFinite(row.quantity) || row.quantity < 1);
      if (!rows.length || invalid) {
        sendJson(res, 400, { ok: false, message: "每条测评登记都需要店铺、日期；金额不能为负数，数量至少为 1。" });
        return;
      }
      if (!(await dailyWriteAllowed(auth, rows))) {
        sendJson(res, 403, { ok: false, message: "只能修改授权店铺的日报记录。" });
        return;
      }
      const previous = rows.map((row) => shopDailyReportStore.findReviewOrder(row));
      if (!permissions.revenue) {
        rows.forEach((row, index) => {
          row.amount = previous[index]?.amount ?? null;
          row.receivedAmount = previous[index]?.receivedAmount ?? null;
        });
      }
      const saved = shopDailyReportStore.saveReviewOrders(rows, shopDailyActor(auth));
      appendActionLog(auth, "登记测评订单", "shop_review_orders", String(saved.length), { count: saved.length });
      sendJson(res, 200, { ok: true, reviewOrders: saved.map((row) => projectShopReviewOrder(row, permissions)) });
      return;
    }

    const shopReviewOrderMatch = url.pathname.match(/^\/api\/shop-daily-report\/review-orders\/([a-f0-9-]{36})$/);
    if (shopReviewOrderMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      const permissions = shopDailyPermissions(auth);
      if (!permissions.edit || !permissions.revenue) {
        sendJson(res, 403, { ok: false, message: "补录测评实收需要编辑店铺日报与经营销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req, 8 * 1024);
      const amount = body?.receivedAmount;
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
        sendJson(res, 400, { ok: false, message: "请输入有效的本币实收金额，未收款可填 0。" });
        return;
      }
      const existing = shopDailyReportStore.findReviewOrder({ id: shopReviewOrderMatch[1] });
      if (!existing) {
        sendJson(res, 404, { ok: false, message: "没有找到这条测评登记。" });
        return;
      }
      if (!await dailyWriteAllowed(auth, [{id:existing.id}])) {
        sendJson(res, 403, { ok: false, message: "当前账号无权编辑该店铺。" });
        return;
      }
      const latest = shopDailyReportStore.findReviewOrder({ id: existing.id });
      const saved = latest?.shopKey === existing.shopKey && latest.date === existing.date && shopDailyReportStore.fillReviewReceipt(existing.id, amount);
      if (!saved) {
        sendJson(res, 409, { ok: false, message: "测评登记已更新，请刷新后核对。" });
        return;
      }
      appendActionLog(auth, "补录测评实际收款", "shop_review_orders", saved.id, { shopKey: saved.shopKey, date: saved.date });
      sendJson(res, 200, { ok: true, reviewOrder: projectShopReviewOrder(saved, permissions) });
      return;
    }
    if (shopReviewOrderMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).edit) {
        sendJson(res, 403, { ok: false, message: "没有删除测评登记的权限。" });
        return;
      }
      if (!(await dailyWriteAllowed(auth, [{ id: shopReviewOrderMatch[1] }]))) {
        sendJson(res, 403, { ok: false, message: "只能修改授权店铺的日报记录。" });
        return;
      }
      const removed = shopDailyReportStore.deleteReviewOrder(shopReviewOrderMatch[1]);
      if (removed) appendActionLog(auth, "删除测评订单登记", "shop_review_orders", shopReviewOrderMatch[1], {});
      sendJson(res, 200, { ok: true, removed });
      return;
    }

    if (url.pathname === "/api/shop-daily-report/fee-rules" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!shopDailyPermissions(auth).manageRules) {
        sendJson(res, 403, { ok: false, message: "维护店铺费率需要经营分析维护及经营成本权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rules = (Array.isArray(body.rules) ? body.rules : []).slice(0, 500).map(normalizeShopFeeRule);
      const invalid = rules.map(validateShopFeeRule).find(Boolean);
      if (invalid || !rules.some((rule) => rule.scope === "default")) {
        sendJson(res, 400, { ok: false, message: invalid || "必须保留一条全局默认费率。" });
        return;
      }
      if (new Set(rules.map((rule) => rule.id)).size !== rules.length) {
        sendJson(res, 400, { ok: false, message: "同一店铺、平台或国家只能配置一条费率。" });
        return;
      }
      const saved = shopDailyReportStore.setFeeRules(rules, shopDailyActor(auth));
      appendActionLog(auth, "更新店铺日报费率", "shop_daily_fee_rules", String(saved.length), { count: saved.length });
      sendJson(res, 200, { ok: true, rules: saved });
      return;
    }

    if (url.pathname === "/api/performance-analytics/refresh-status" && req.method === "GET") {
      if (!hasPermission(getAuth(req), "performance_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有经营贡献分析权限。" });
        return;
      }
      const job = performanceAnalyticsMaterializationJob;
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ok: true, running: Boolean(job), stage: job?.stage || "" });
      return;
    }

    if (url.pathname === "/api/performance-analytics" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有经营贡献分析权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      sendView(req, res, await buildPerformanceAnalyticsResponse({
        dateFrom: url.searchParams.get("dateFrom") || "",
        dateTo: url.searchParams.get("dateTo") || "",
        country: url.searchParams.get("country") || "",
        warehouseId: url.searchParams.get("warehouseId") || "",
        platform: url.searchParams.get("platform") || "",
        shopName: url.searchParams.get("shopName") || "",
        projectGroup: url.searchParams.get("projectGroup") || "",
        brand: url.searchParams.get("brand") || "",
        keyword: url.searchParams.get("keyword") || "",
      }, auth));
      return;
    }

    if (url.pathname === "/api/performance-analytics/miaoshou/sync" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "同步妙手交易数据需要经营分析维护及销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const job = performanceMiaoshouSync.start({
        dateFrom: String(body.dateFrom || ""),
        dateTo: String(body.dateTo || ""),
        days: Math.max(0, Math.min(365, Number(body.days || 0))),
        reason: `manual:${auth.user?.username || auth.user?.id || "admin"}`,
        force: true,
      });
      if (job.completion) job.completion.then((sync) => {
        clearPerformanceAnalyticsResponseCache();
        appendActionLog(auth, "同步妙手经营交易", "performance_miaoshou", `${sync.dateFrom || ""}~${sync.dateTo || ""}`, {
          status: sync.status,
          orderCount: sync.orderCount || 0,
          itemCount: sync.itemCount || 0,
          returnCount: sync.returnCount || 0,
          warningCount: sync.warningCount || 0,
        });
        void warmPerformanceAnalyticsMaterialization();
      }).catch((error) => console.error("[miaoshou-performance] manual sync failed", error));
      sendJson(res, job.started ? 202 : 200, {
        ok: true,
        sync: {
          ...job.state,
          skipped: !job.started,
          message: job.started ? "妙手交易同步已在后台启动，可继续使用中台。" : "妙手交易同步正在运行。",
        },
      });
      return;
    }

    if (url.pathname === "/api/performance-analytics/revenue-basis" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "切换妙手金额口径需要经营分析维护及销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const revenueBasis = String(body.revenueBasis || "").trim();
      if (!MIAOSHOU_REVENUE_BASES.includes(revenueBasis)) {
        sendJson(res, 400, { ok: false, message: `金额口径只支持：${MIAOSHOU_REVENUE_BASES.join("、")}。` });
        return;
      }
      performanceAnalyticsStore.setPerformanceSettings({
        miaoshouRevenueBasis: revenueBasis,
        miaoshouRevenueBasisUpdatedBy: auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员",
      });
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "切换妙手金额口径", "performance_revenue_basis", revenueBasis, {});
      sendJson(res, 200, { ok: true, revenueBasis, updatedAt: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/performance-analytics/summary" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有经营贡献分析权限。" });
        return;
      }
      const groupBy = String(url.searchParams.get("groupBy") || "total");
      if (!SUMMARY_GROUPS[groupBy]) {
        sendJson(res, 400, { ok: false, message: `groupBy 只支持：${Object.keys(SUMMARY_GROUPS).join("、")}。` });
        return;
      }
      const startedAt = Date.now();
      const range = performanceDateRange({ dateFrom: url.searchParams.get("dateFrom") || "", dateTo: url.searchParams.get("dateTo") || "" });
      res.setHeader("Cache-Control", "no-store");
      const { scopesWithShops } = await prepareDailyScope(auth);
      const result = await analyticsSummaryStore.query({
        groupBy,
        filters: {
          ...range,
          country: url.searchParams.get("country") || "",
          warehouseId: url.searchParams.get("warehouseId") || "",
          platform: url.searchParams.get("platform") || "",
          shopKey: url.searchParams.get("shopKey") || url.searchParams.get("shopName") || "",
          projectGroup: url.searchParams.get("projectGroup") || "",
          brand: url.searchParams.get("brand") || "",
          revenueSource: url.searchParams.get("revenueSource") || "",
        },
        scopes: scopesWithShops,
        limit: Number(url.searchParams.get("limit") || 500),
      });
      const revenue = hasPermission(auth, "performance_revenue");
      const cost = hasPermission(auth, "performance_cost");
      const profit = revenue && cost && hasPermission(auth, "performance_profit");
      const projection = { revenue, cost, profit };
      sendJson(res, 200, {
        ok: true,
        groupBy,
        filters: range,
        backend: result.backend,
        table: result.table,
        rows: result.rows.map((row) => {
          const projected = omitPerformanceFields(row, projection);
          if (!profit) delete projected.profitMargin;
          return projected;
        }),
        store: analyticsSummaryStore.status(),
        queryDurationMs: Date.now() - startedAt,
      });
      return;
    }

    if (url.pathname === "/api/performance-analytics/miaoshou-shops" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "按店铺切换妙手口径需要经营分析维护及销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const shopKeys = [...new Set((Array.isArray(body.shopKeys) ? body.shopKeys : []).map((value) => String(value || "").trim()).filter(Boolean))];
      if (!shopKeys.length || shopKeys.length > 500) {
        sendJson(res, 400, { ok: false, message: "请选择 1 至 500 个店铺。" });
        return;
      }
      const settings = performanceAnalyticsStore.getPerformanceSettings();
      const current = new Set(miaoshouEnabledShopKeys(settings));
      for (const key of shopKeys) {
        if (body.enabled) current.add(key);
        else current.delete(key);
      }
      // 第一次按店铺启用时，自动从「影子核对」切到「按店铺切换」模式。
      const nextSource = body.enabled && ["shadow", "wms"].includes(requestedPerformanceRevenueSource(settings)) ? "per_shop" : requestedPerformanceRevenueSource(settings);
      performanceAnalyticsStore.setPerformanceSettings({
        miaoshouEnabledShops: [...current].sort(),
        revenueSource: nextSource,
        revenueSourceUpdatedBy: auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员",
      });
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, body.enabled ? "按店铺启用妙手口径" : "按店铺停用妙手口径", "performance_revenue_source", shopKeys.join(",").slice(0, 1000), { count: shopKeys.length, revenueSource: nextSource });
      sendJson(res, 200, { ok: true, revenueSource: nextSource, enabledShopKeys: [...current].sort() });
      return;
    }

    if (url.pathname === "/api/performance-analytics/revenue-source" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "切换经营收入来源需要经营分析维护及销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const revenueSource = String(body.revenueSource || "").trim().toLowerCase();
      if (!["wms", "shadow", "miaoshou", "per_shop"].includes(revenueSource)) {
        sendJson(res, 400, { ok: false, message: "收入来源只支持 WMS、影子核对、按店铺切换或妙手。" });
        return;
      }
      if (revenueSource === "miaoshou") {
        const exchangeRates = performanceAnalyticsStore.listExchangeRates();
        const currentSettings = performanceAnalyticsStore.getPerformanceSettings();
        const shopState = miaoshouAutomation.publicPayload({ taskLimit: 1, eventLimit: 1 });
        const current = await performanceMaterialization(exchangeRates, normalizePackagingFeeRules(currentSettings.packagingFeeRules), shopState, {
          ...currentSettings,
          revenueSource: "shadow",
        });
        if (!current.transactionReconciliation.activationEligible) {
          sendJson(res, 409, {
            ok: false,
            message: "双源对账尚未达到切换标准，已继续保持 WMS 正式口径。",
            blockers: current.transactionReconciliation.blockers,
          });
          return;
        }
      }
      performanceAnalyticsStore.setPerformanceSettings({
        revenueSource,
        revenueSourceUpdatedBy: auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员",
      });
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "切换经营收入来源", "performance_revenue_source", revenueSource, {});
      sendJson(res, 200, { ok: true, revenueSource, updatedAt: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/performance-analytics/packaging-fees" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_cost")) {
        sendJson(res, 403, { ok: false, message: "维护打包费规则需要经营分析维护及经营成本权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rules = Array.isArray(body.rules) ? body.rules : [];
      const invalid = rules.find((rule) => {
        const countryKey = normalizedCountryKey(rule?.countryKey || rule?.countryName || rule?.country);
        const mode = String(rule?.mode || "");
        const baseFeeCny = Number(rule?.baseFeeCny);
        const includedQuantity = Number(rule?.includedQuantity);
        const additionalFeePerItemCny = Number(rule?.additionalFeePerItemCny);
        if (!/^[A-Z]{2}$/.test(countryKey) || !["flat", "tiered"].includes(mode)) return true;
        if (!Number.isFinite(baseFeeCny) || baseFeeCny < 0) return true;
        if (mode === "tiered" && (!Number.isInteger(includedQuantity) || includedQuantity < 0 || !Number.isFinite(additionalFeePerItemCny) || additionalFeePerItemCny < 0)) return true;
        return false;
      });
      const countryKeys = rules.map((rule) => normalizedCountryKey(rule?.countryKey || rule?.countryName || rule?.country));
      if (!rules.length || rules.length > 30 || invalid || new Set(countryKeys).size !== countryKeys.length) {
        sendJson(res, 400, { ok: false, message: "请提供 1 至 30 条不重复的有效国家打包费规则，金额不能小于 0。" });
        return;
      }
      const packagingFeeRules = normalizePackagingFeeRules(rules);
      const settings = performanceAnalyticsStore.setPerformanceSettings({
        packagingFeeRules,
        updatedBy: auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员",
      });
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "更新经营分析打包费规则", "performance_packaging_fee", countryKeys.join(","), { count: packagingFeeRules.length });
      sendJson(res, 200, { ok: true, packagingFeeRules, updatedAt: settings.updatedAt || new Date().toISOString() });
      return;
    }

    const costPath = "/api/performance-analytics/supplemental-costs";
    const previewCosts = url.pathname === costPath + "/preview" && req.method === "POST";
    const confirmCosts = url.pathname === costPath + "/confirm" && req.method === "POST";
    if (previewCosts || confirmCosts || (url.pathname === costPath && req.method === "PATCH")) {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_cost")) {
        sendJson(res, 403, { ok: false, message: "维护经营补录成本需要经营分析维护及经营成本权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length || rows.length > 5000) {
        sendJson(res, 400, { ok: false, message: "每次请导入 1 至 5000 条产品成本。" });
        return;
      }
      const countryNames = { ID: "印度尼西亚", MY: "马来西亚", VN: "越南", RU: "俄罗斯", PH: "菲律宾", TH: "泰国" };
      const normalizedRows = [];
      const errors = [];
      const identities = new Set();
      rows.forEach((row, index) => {
        const rowNumber = index + 2;
        const sku = String(row?.sku || "").trim().toUpperCase();
        const countryKey = normalizedCountryKey(row?.countryKey || row?.countryName || row?.country);
        const unitCostCny = Number(row?.unitCostCny);
        const effectiveDate = normalizeInventoryValueEffectiveDate(row?.effectiveDate);
        const effectiveTimestamp = Date.parse(`${effectiveDate}T00:00:00.000Z`);
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)
          && Number.isFinite(effectiveTimestamp)
          && new Date(effectiveTimestamp).toISOString().slice(0, 10) === effectiveDate;
        const productName = String(row?.productName || "").trim();
        const note = String(row?.note || "").trim();
        const identity = `${sku}|${countryKey}|${effectiveDate}`;
        const rowErrors = [];
        if (!sku || sku.length > 120) rowErrors.push("SKU 不能为空且不能超过 120 个字符");
        if (!/^[A-Z]{2}$/.test(countryKey)) rowErrors.push("国家必须是支持识别的国家名称或两位代码");
        if (!Number.isFinite(unitCostCny) || unitCostCny <= 0 || unitCostCny > 10000000) rowErrors.push("人民币单位成本必须大于 0 且不超过 10000000");
        if (!validDate) rowErrors.push("生效日期必须为 YYYY-MM-DD 的有效日期");
        if (productName.length > 200) rowErrors.push("产品名称不能超过 200 个字符");
        if (note.length > 500) rowErrors.push("备注不能超过 500 个字符");
        if (identities.has(identity)) rowErrors.push("同一文件内 SKU、国家和生效日期不能重复");
        identities.add(identity);
        if (rowErrors.length) {
          errors.push({ row: rowNumber, sku, message: rowErrors.join("；") });
          return;
        }
        normalizedRows.push({
          sku,
          countryKey,
          countryName: String(countryNames[countryKey] || row?.countryName || row?.country || countryKey).trim(),
          productName,
          unitCostCny,
          effectiveDate,
          enabled: row?.enabled !== false,
          note,
          source: "csv_manual",
        });
      });
      if (errors.length) {
        const examples = errors.slice(0, 3).map((item) => `第${item.row}行${item.sku ? `（${item.sku}）` : ""}：${item.message}`).join("；");
        sendJson(res, 400, { ok: false, message: `CSV有${errors.length}行未通过校验：${examples}${errors.length > 3 ? "；其余错误请修正后重试" : ""}。未写入任何数据。`, errors: errors.slice(0, 50) });
        return;
      }
      const actor = auth.user?.displayName || auth.user?.username || auth.user?.id || "管理员";
      let changes = normalizedRows;
      if (previewCosts || confirmCosts) {
        const previous = performanceAnalyticsStore.lookupSupplementalCosts(normalizedRows);
        const previewToken = createHash("sha256")
          .update(JSON.stringify([auth.user.id, normalizedRows, previous])).digest("hex");
        const actions = normalizedRows.map((row, index) => {
          const before = previous[index];
          if (!before) return "新增";
          if (before.enabled !== row.enabled) return row.enabled ? "启用" : "停用";
          return ["unitCostCny", "note", "productName", "countryName"].some(key => before[key] !== row[key])
            ? "更新" : "不变";
        });
        if (previewCosts) {
          sendJson(res, 200, { ok: true, previewToken, previous, actions });
          return;
        }
        if (body.previewToken !== previewToken) {
          sendJson(res, 409, { ok: false, message: "成本记录或文件内容已变化，请重新选择 CSV 校对。本次未写入。" });
          return;
        }
        changes = normalizedRows.filter((_, index) => actions[index] !== "不变");
      }
      let supplementalProductCosts;
      if (changes.length) {
        supplementalProductCosts = performanceAnalyticsStore.upsertSupplementalProductCosts(changes, actor, !confirmCosts);
        clearPerformanceAnalyticsResponseCache();
        void warmPerformanceAnalyticsMaterialization();
        appendActionLog(auth, "导入经营补录成本", "performance_supplemental_cost", changes.map((row) => `${row.sku}/${row.countryKey}`).join(",").slice(0, 1000), { count: changes.length });
      }
      sendJson(res, 200, { ok: true, importedCount: changes.length, supplementalProductCosts, updatedAt: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/performance-analytics/exchange-rates" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "维护经营汇率需要经营分析维护及销售金额权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rates = Array.isArray(body.rates) ? body.rates : [];
      const invalid = rates.find((rate) => !/^[A-Z]{3}$/i.test(String(rate?.currency || "").trim()) || numberOrZero(rate?.rateToCny) <= 0);
      if (!rates.length || invalid) {
        sendJson(res, 400, { ok: false, message: "请提供有效的三位币种代码和大于 0 的人民币汇率。" });
        return;
      }
      const exchangeRates = performanceAnalyticsStore.upsertExchangeRates(rates, `manual:${auth.user?.username || auth.user?.id || "admin"}`);
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "更新经营分析汇率", "performance_analytics", rates.map((rate) => String(rate.currency || "").toUpperCase()).join(","), { count: rates.length });
      sendJson(res, 200, { ok: true, exchangeRates, updatedAt: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/shop-directory/dongda" && req.method==="POST") {
      const auth=getAuth(req);
      if (!auth.user || auth.role!=="admin" || !hasPermission(auth,"performance_analysis") ||
          !hasPermission(auth,"performance_manage") || Object.values(normalizeDataScopes(auth.user.dataScopes)).some(a=>a.length)) {
        sendJson(res,403,{ok:false,message:"需要完整店铺管理权限。"});return;
      }
      if(!dongdaMonitor.canStart()){sendJson(res,429,{ok:false,message:"巡检正在运行或距上次启动不足 15 分钟。"});return}
      if(!pollDongda(true)){sendJson(res,409,{ok:false,message:"东达仓库连接尚未就绪。"});return}
      appendActionLog(auth,"检测东达店铺授权","shop_directory",selfIds[1],{});
      sendJson(res,202,{ok:true});return;
    }

    if (url.pathname === "/api/shop-directory/refresh" && req.method==="POST") {
      const auth=getAuth(req);
      if (!hasPermission(auth,"performance_analysis") || !canConfigureMiaoshou(auth) ||
          Object.values(normalizeDataScopes(auth.user.dataScopes)).some(a=>a.length)) {
        sendJson(res,403,{ok:false,message:"需要妙手连接配置权限。"});return;
      }
      try {sendJson(res,200,await miaoshouAutomation.readShopStatus(true))}
      catch {sendJson(res,502,{ok:false,message:"妙手读取失败，仍显示上一次成功的记录。请检查连接配置。"})}
      return;
    }

    if (url.pathname === "/api/shop-directory/center" && ["GET","POST"].includes(req.method)) {
      const body = req.method === "POST" ? await parseRequestBody(req) : null;
      const auth = getAuth(req);
      const manage = hasPermission(auth, "performance_manage");
      if (!auth.user || !hasPermission(auth,"performance_analysis") || (req.method==="POST" && (!manage || !body))) {
        sendJson(res,403,{ok:false,message:"无店铺管理权限。"}); return;
      }
      const scopes = normalizeDataScopes(auth.user.dataScopes);
      const limited = Object.values(scopes).some(a=>a.length);
      const orders = cachedOrdersSync.orders || [];
      const scoped = limited ? orders.filter(o=>(!scopes.warehouseIds.length || scopes.warehouseIds.includes(o.warehouseId))
        && isWithinDataScope(o,scopes)) : orders;
      const directory = publicShopDirectory(shopDirectoryForOrders(scoped),auth);
      if (limited) {
        directory.projectGroups=[...new Set(directory.shops.map(s=>s.projectGroup).filter(Boolean))];
        directory.projectGroupTeams=directory.projectGroupTeams.filter(t=>directory.projectGroups.includes(t.name));
        directory.miaoshouShops=[]; directory.miaoshouShopCount=0;
      }
      const master = miaoshouAutomation.monitorContext().shops;
      const ids = new Set(directory.shops.map(s=>s.miaoshouShopId));
      if(manage&&!limited) {
        directory.miaoshouShops=master.map(m=>({shopId:m.shopId,name:m.shopNick||m.platformShopName||m.shopId,platform:m.platform,site:m.site,platformShopName:m.platformShopName}));
        directory.miaoshouShopCount=master.length;
      }
      const byId=new Map(master.map(m=>[m.shopId,m]));
      directory.shops=directory.shops.map(s=>{
        const m=byId.get(s.miaoshouShopId);
        return m ? {...s,miaoshouAlias:m.shopNick||"",miaoshouBindingStale:s.miaoshouBindingStale||m.connectionStatus==="invalid",
          displayName:s.aliasSource==="miaoshou" ? m.shopNick||s.rawName : s.displayName} : s;
      });
      const data = buildCenter({directory,settings:cachedOrderAnalysisSettings,
        master:limited ? master.filter(m=>ids.has(String(m.shopId))) : master,
        warehouses:warehouseConnections,register:shopRegister,admin:manage && !limited && auth.role==="admin"});
      applyDongda(data,dongdaMonitor.snapshot(),limited||!manage?shopDirectoryForOrders(orders).shops:directory.shops);
      if (body) {
        if (limited || !["profile","check","review"].includes(body.action)) {
          sendJson(res,403,{ok:false,message:"此操作需要完整店铺管理范围。"});return;
        }
        let next;
        try {
          next=changeCenter({data,settings:cachedOrderAnalysisSettings,body,user:auth.user,
            accounts:cachedUsers.users.map(publicAccessUser)});
        } catch (error) {
          sendJson(res,data.version===body.version?400:409,{ok:false,message:error.message});return;
        }
        saveOrderAnalysisSettings(next,auth.user.displayName||auth.user.username);
        appendActionLog(auth,({profile:"核实店铺档案及别名",check:"核查店铺授权",review:"确认历史编码"})[body.action],
          "shop_directory",String(body.key||body.code||""),{source:body.id||"",decision:body.decision||"",state:body.state||""});
        if (body.action==="profile") {
          refreshPerformanceAnalyticsShopDirectoryCache(shopDirectoryForOrders(orders));
          await queuePerformanceAnalyticsRefresh("shop-directory-profile");
        }
        sendJson(res,200,{ok:true});return;
      }
      const sn = (url.searchParams.get("order") || "").trim();
      if (sn) {
        if (!manage || limited || sn.length>128) {sendJson(res,403,{ok:false,message:"无权查询订单归属。"});return;}
        const matches = performanceAnalyticsStore.findMiaoshouOrdersByPlatformOrderSns([sn]);
        const result = matches.map(o=>{
          const candidates = data.records.filter(s=>s.miaoshouShopId===String(o.shopId) && !s.miaoshouBindingStale);
          const row=candidates.length===1?candidates[0]:null;
          const at=o.orderStartedAt;
          return {at,shop:row?.displayName||"",current:row?.ownerName||"",
            assignment:row ? ownerAt(cachedOrderAnalysisSettings.shopCenter?.history || [],row.key,at):null};
        });
        sendJson(res,200,{ok:true,result});return;
      }
      sendJson(res,200,{ok:true,...data,directory,canProfile:manage&&!limited,canSync:canConfigureMiaoshou(auth)&&!limited});
      return;
    }

    if (url.pathname === "/api/shop-directory/miaoshou-binding" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage")) {
        sendJson(res, 403, { ok: false, message: "绑定妙手店铺需要经营贡献管理权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const shopKey = String(body.shopKey || "").trim();
      // miaoshouShopId: 字符串=绑定；空字符串=明确不关联；null=清除人工设置，恢复自动匹配。
      const clear = body.miaoshouShopId === null;
      const miaoshouShopId = clear ? "" : String(body.miaoshouShopId ?? "").trim();
      const directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      if (!directory.shops.some((shop) => shop.key === shopKey)) {
        sendJson(res, 400, { ok: false, message: "店铺身份已变化，请刷新页面后重新选择。" });
        return;
      }
      if (miaoshouShopId && !miaoshouAutomation.monitorContext().shops.some((shop) => shop.shopId === miaoshouShopId)) {
        sendJson(res, 400, { ok: false, message: "妙手店铺不存在或已失效，请先在「妙手 ERP」同步店铺。" });
        return;
      }
      cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(cachedOrderAnalysisSettings);
      const bindings = { ...(cachedOrderAnalysisSettings.shopMiaoshouBindings || {}) };
      const describe = entry => entry ? entry.miaoshouShopId || "明确不关联" : "自动匹配";
      const before = describe(bindings[shopKey]);
      if (clear) delete bindings[shopKey];
      else bindings[shopKey] = { miaoshouShopId, updatedAt: new Date().toISOString(), updatedBy: auth.user?.displayName || auth.user?.username || "管理员" };
      const managed = { ...shopRepairs.managed };
      delete managed[shopKey];
      const manual = { ...shopRepairs.manual, [shopKey]: randomBytes(12).toString("hex") };
      persistShopSettings({ ...cachedOrderAnalysisSettings, updatedAt: new Date().toISOString(), shopMiaoshouBindings: bindings },
        { ...shopRepairs, manual, managed });
      try {
        shopGovernance.record(auth.user.displayName || auth.user.username, "妙手绑定变更", shopKey, before, describe(bindings[shopKey]));
      } catch { console.error("[shop-governance] 妙手绑定已保存，治理记录写入失败"); }
      appendActionLog(auth, clear ? "恢复店铺妙手自动匹配" : miaoshouShopId ? "绑定店铺妙手 ID" : "设置店铺不关联妙手", "shop_directory", shopKey, { miaoshouShopId });
      const updatedDirectory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      sendJson(res, 200, { ok: true, shopKey, miaoshouShopId, shopDirectory: publicShopDirectory(updatedDirectory, auth) });
      return;
    }

    if (url.pathname === "/api/shop-directory/project-group" && req.method === "PATCH") {
      const auth = getAuth(req);
      const settingsAtStart = cachedOrderAnalysisSettings;
      const canManageAll = hasPermission(auth, "performance_manage");
      const directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      const user = auth?.user || directAuth.user;
      const shopScope = resolveAccountShopScope({ user, directory, canManageAll });
      if (!canManageAll && !shopScope.leaderGroups.length) {
        sendJson(res, 403, { ok: false, message: "设置店铺归属需要经营贡献管理权限或项目组组长身份。" });
        return;
      }
      const body = await parseRequestBody(req);
      const freshAuth = getAuth(req);
      if (settingsAtStart !== cachedOrderAnalysisSettings || !freshAuth.user ||
          (canManageAll && !hasPermission(freshAuth, "performance_manage")) ||
          JSON.stringify(auth.user?.externalOrg) !== JSON.stringify(freshAuth.user.externalOrg)) {
        sendJson(res, 409, { ok: false, message: "店铺归属或登录状态已变化，请刷新后重试。" });
        return;
      }
      if (body.version && body.version !== JSON.stringify([cachedOrderAnalysisSettings.updatedAt,directory.miaoshouSyncedAt])) {
        sendJson(res,409,{ok:false,message:"店铺分配已发生变更，请刷新后再操作。"});return;
      }
      const shopKeys = [...new Set((Array.isArray(body.shopKeys) ? body.shopKeys : []).map((value) => String(value || "").trim()).filter(Boolean))];
      const projectGroup = body.projectGroup !== undefined ? String(body.projectGroup || "").trim() : undefined;
      const ownerId = body.ownerId !== undefined ? String(body.ownerId || "").trim() : undefined;
      let ownerName = body.ownerName !== undefined ? String(body.ownerName || "").trim() : undefined;
      const viewerIds = body.viewerIds !== undefined
        ? [...new Set((Array.isArray(body.viewerIds) ? body.viewerIds : []).map((value) => String(value || "").trim()).filter(Boolean))]
        : undefined;
      let viewerNames;
      const shopUrl = body.shopUrl !== undefined ? normalizeShopUrl(body.shopUrl) : undefined;
      const assignmentRequested = ownerId !== undefined || ownerName !== undefined || viewerIds !== undefined;
      if (!canManageAll && assignmentRequested) {
        sendJson(res, 403, { ok: false, message: "只有管理员可以设置店铺负责人和额外可查看人；项目组组长只能维护本组名称与店铺链接。" });
        return;
      }
      if (!shopKeys.length || shopKeys.length > 500) {
        sendJson(res, 400, { ok: false, message: "请选择 1 至 500 个店铺。" });
        return;
      }
      if (projectGroup !== undefined && projectGroup.length > 80) {
        sendJson(res, 400, { ok: false, message: "主项目组名称不能超过 80 个字符。" });
        return;
      }
      if (ownerId !== undefined && ownerId.length > 128) {
        sendJson(res, 400, { ok: false, message: "负责人 ID 不能超过 128 个字符。" });
        return;
      }
      if (ownerName !== undefined && ownerName.length > 80) {
        sendJson(res, 400, { ok: false, message: "负责人姓名不能超过 80 个字符。" });
        return;
      }
      if (viewerIds !== undefined && viewerIds.length > 50) {
        sendJson(res, 400, { ok: false, message: "单个店铺最多分配 50 位额外可查看人。" });
        return;
      }
      if (body.shopUrl !== undefined && String(body.shopUrl || "").trim() && !shopUrl) {
        sendJson(res, 400, { ok: false, message: "店铺链接必须是有效的 http 或 https 地址。" });
        return;
      }
      const knownKeys = new Set(directory.shops.map((shop) => shop.key));
      const unknownKeys = shopKeys.filter((key) => !knownKeys.has(key));
      if (unknownKeys.length) {
        sendJson(res, 400, { ok: false, message: `有 ${unknownKeys.length} 个店铺身份已变化，请刷新页面后重新选择。` });
        return;
      }
      if (!canManageAll && rejectShopTransfers(res, directory, shopScope, shopKeys.map((key) => ({ key, projectGroup })))) return;
      if (canManageAll && assignmentRequested) {
        const activeUsers = new Map((cachedUsers.users || [])
          .filter((candidate) => candidate.status !== "disabled")
          .map((candidate) => [String(candidate.id || ""), publicAccessUser(candidate)]));
        if (ownerId && (!activeUsers.has(ownerId) || activeUsers.get(ownerId)?.role !== "direct")) {
          sendJson(res, 400, { ok: false, message: "所选店铺负责人不存在、已停用或不是直营运营账号，请刷新用户列表后重试。" });
          return;
        }
        const invalidViewerIds = (viewerIds || []).filter((id) => !activeUsers.has(id) || activeUsers.get(id)?.role !== "direct");
        if (invalidViewerIds.length) {
          sendJson(res, 400, { ok: false, message: `有 ${invalidViewerIds.length} 位额外可查看人不存在、已停用或不是直营运营账号，请刷新用户列表后重试。` });
          return;
        }
        if (ownerId !== undefined) ownerName = ownerId ? activeUsers.get(ownerId)?.displayName || activeUsers.get(ownerId)?.username || "" : "";
        if (viewerIds !== undefined) viewerNames = viewerIds.map((id) => activeUsers.get(id)?.displayName || activeUsers.get(id)?.username || id);
      }
      cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(cachedOrderAnalysisSettings);
      const now = new Date().toISOString();
      const actor = auth.user?.displayName || auth.user?.username || "管理员";
      for (const key of shopKeys) {
        const current = cachedOrderAnalysisSettings.shopAssignments[key] || {};
        cachedOrderAnalysisSettings.shopAssignments[key] = {
          projectGroup: projectGroup !== undefined ? projectGroup : (current.projectGroup || ""),
          ownerId: ownerId !== undefined ? ownerId : (current.ownerId || ""),
          ownerName: ownerName !== undefined ? ownerName : (current.ownerName || ""),
          viewerIds: viewerIds !== undefined ? viewerIds : (current.viewerIds || []),
          viewerNames: viewerNames !== undefined ? viewerNames : (current.viewerNames || []),
          shopUrl: shopUrl !== undefined ? shopUrl : (current.shopUrl || ""),
          updatedAt: now,
          updatedBy: actor,
        };
      }
      if (projectGroup) {
        cachedOrderAnalysisSettings.projectGroups = [...new Set([
          ...cachedOrderAnalysisSettings.projectGroups,
          projectGroup,
        ])].sort((left, right) => left.localeCompare(right, "zh-CN"));
      }
      saveOrderAnalysisSettings();
      appendActionLog(auth, "批量设置店铺归属", "shop_directory", [projectGroup, ownerId, ownerName, shopUrl].filter(Boolean).join(" / ") || "清空", {
        shopCount: shopKeys.length,
        shopKeys,
        projectGroup,
        ownerId,
        ownerName,
        viewerIds,
        viewerNames,
        shopUrl,
      });
      const updatedDirectory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      refreshPerformanceAnalyticsShopDirectoryCache(updatedDirectory);
      await queuePerformanceAnalyticsRefresh("shop-directory-project-group");
      sendJson(res, 200, {
        ok: true,
        updatedCount: shopKeys.length,
        projectGroup,
        ownerId,
        ownerName,
        viewerIds,
        viewerNames,
        shopUrl,
        shopDirectory: publicShopDirectory(updatedDirectory, auth),
      });
      return;
    }

    if (url.pathname === "/api/shop-directory/project-group-teams" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage")) {
        sendJson(res, 403, { ok: false, message: "配置项目组团队需要经营贡献管理权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      const rawTeams = Array.isArray(body.teams) ? body.teams : [];
      if (rawTeams.length > 50) {
        sendJson(res, 400, { ok: false, message: "项目组团队不能超过 50 个。" });
        return;
      }
      cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(cachedOrderAnalysisSettings);
      const now = new Date().toISOString();
      const actor = auth.user?.displayName || auth.user?.username || "管理员";
      cachedOrderAnalysisSettings.projectGroupTeams = rawTeams.map((team) => ({
        name: String(team?.name || "").trim(),
        leaderIds: Array.isArray(team?.leaderIds) ? team.leaderIds.map((id) => String(id || "").trim()).filter(Boolean) : [],
        memberIds: Array.isArray(team?.memberIds) ? team.memberIds.map((id) => String(id || "").trim()).filter(Boolean) : [],
        inheritUnassignedShops: team?.inheritUnassignedShops === true,
        updatedAt: now,
        updatedBy: actor,
      })).filter((team) => team.name && team.name.length <= 80);
      cachedOrderAnalysisSettings.updatedAt = now;
      saveOrderAnalysisSettings();
      appendActionLog(auth, "配置项目组团队", "shop_directory_team", `${cachedOrderAnalysisSettings.projectGroupTeams.length} 个团队`, {
        teamCount: cachedOrderAnalysisSettings.projectGroupTeams.length,
        teams: cachedOrderAnalysisSettings.projectGroupTeams.map((team) => team.name),
      });
      const directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      clearPerformanceAnalyticsResponseCache();
      await queuePerformanceAnalyticsRefresh("shop-directory-project-group-teams");
      sendJson(res, 200, { ok: true, shopDirectory: publicShopDirectory(directory, auth) });
      return;
    }

    if (url.pathname === "/api/shop-directory/export" && req.method === "GET") {
      const auth = getAuth(req);
      const directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      const canManageAll = hasPermission(auth, "performance_manage");
      const shopScope = resolveAccountShopScope({ user: auth?.user || directAuth.user, directory, canManageAll });
      if (!canManageAll && !shopScope.leaderGroups.length) {
        sendJson(res, 403, { ok: false, message: "导出店铺归属需要经营贡献管理权限或项目组组长身份。" });
        return;
      }
      const visibleShops = shopScope.visibleShopKeys === null
        ? directory.shops
        : directory.shops.filter((shop) => shopScope.visibleShopKeys.has(shop.key));
      const headers = ["店铺ID", "店铺 / WMS 原名", "平台", "国家", "负责人ID", "负责人姓名", "可查看用户ID", "可查看用户姓名", "主项目组", "店铺链接", "妙手店铺ID", "妙手别名", "订单行数", "最近订单"];
      const rows = visibleShops.map(shop => projectPartnerShop(shop, auth.user)).map((shop) => [
        shop.key,
        shop.rawName,
        shop.platform || "",
        shop.country || "",
        shop.ownerId || "",
        shop.ownerName || "",
        (shop.viewerIds || []).join(";"),
        (shop.viewerNames || []).join(";"),
        shop.projectGroup || "",
        shop.shopUrl || "",
        shop.miaoshouShopId || "",
        shop.miaoshouAlias || "",
        auth.user?.externalOrg ? "" : shop.orderLines || 0,
        shop.latestOrderAt || "",
      ]);
      const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`shop-directory-${new Date().toISOString().slice(0, 10)}.csv`)}`,
        "Access-Control-Allow-Origin": corsAllowedOrigin,
      });
      res.end(csv);
      return;
    }

    if (url.pathname === "/api/shop-directory/import" && req.method === "POST") {
      const auth = getAuth(req);
      const settingsAtStart = cachedOrderAnalysisSettings;
      const canManageAll = hasPermission(auth, "performance_manage");
      const directory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      const shopScope = resolveAccountShopScope({ user: auth?.user || directAuth.user, directory, canManageAll });
      if (!canManageAll && !shopScope.leaderGroups.length) {
        sendJson(res, 403, { ok: false, message: "导入店铺归属需要经营贡献管理权限或项目组组长身份。" });
        return;
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 5 * 1024 * 1024) {
          sendJson(res, 413, { ok: false, message: "上传文件不能超过 5MB。" });
          return;
        }
        chunks.push(chunk);
      }
      const buffer = Buffer.concat(chunks);
      let grid;
      try {
        const isXlsx = buffer.length > 3 && buffer[0] === 0x50 && buffer[1] === 0x4b;
        if (isXlsx) {
          const { parseXlsx } = await import("./xlsx-lite.js");
          grid = parseXlsx(buffer);
        } else {
          grid = parseShopDirectoryCsv(decodeShopDirectoryCsv(buffer));
        }
      } catch (error) {
        sendJson(res, 400, { ok: false, message: error instanceof Error ? error.message : "文件解析失败，请确认是有效的 CSV 或 xlsx 格式。" });
        return;
      }
      if (grid.length < 2) {
        sendJson(res, 400, { ok: false, message: "文件只有表头，没有可导入的店铺数据。" });
        return;
      }
      if (containsQuestionMarkEncodingDamage(grid[0])) {
        sendJson(res, 400, {
          ok: false,
          message: "文件中的中文已被保存为问号，原内容无法恢复。请从系统重新导出 Excel 文件，修改后直接上传 .xlsx；不要继续使用这份 CSV。未写入任何数据。",
        });
        return;
      }
      const freshAuth = getAuth(req);
      if (settingsAtStart !== cachedOrderAnalysisSettings || !freshAuth.user ||
          (canManageAll && !hasPermission(freshAuth, "performance_manage")) ||
          JSON.stringify(auth.user?.externalOrg) !== JSON.stringify(freshAuth.user.externalOrg)) {
        sendJson(res, 409, { ok: false, message: "店铺归属或登录状态已变化，请刷新后重试。" });
        return;
      }
      const headers = grid[0].map((value) => String(value || "").replace(/[\s()（）_\-]/g, "").toLowerCase());
      const indexOf = (...aliases) => headers.findIndex((header) => aliases.map((alias) => alias.replace(/[\s()（）_\-]/g, "").toLowerCase()).includes(header));
      const indexes = {
        key: indexOf("店铺ID", "shopkey", "key"),
        ownerId: indexOf("负责人ID", "ownerid"),
        ownerName: indexOf("负责人姓名", "负责人", "ownername"),
        viewerIds: indexOf("可查看用户ID", "额外可查看人ID", "viewerids"),
        viewerNames: indexOf("可查看用户姓名", "额外可查看人", "viewernames"),
        projectGroup: indexOf("主项目组", "项目组", "projectgroup"),
        shopUrl: indexOf("店铺链接", "店铺网址", "shopurl", "url"),
      };
      if (indexes.key < 0) {
        sendJson(res, 400, { ok: false, message: "文件缺少必填列：店铺ID。请使用系统导出的 Excel 模板。" });
        return;
      }
      const damagedEditableRows = grid.slice(1).reduce((count, cells) => (
        containsQuestionMarkEncodingDamage([cells[indexes.projectGroup], cells[indexes.ownerName], cells[indexes.viewerNames]]) ? count + 1 : count
      ), 0);
      if (damagedEditableRows) {
        sendJson(res, 400, {
          ok: false,
          message: `有 ${damagedEditableRows} 行的项目组、负责人或可查看人姓名已变成问号，无法确定原值。请从系统重新导出 Excel 文件后再修改。未写入任何数据。`,
        });
        return;
      }
      const knownKeys = new Set(directory.shops.map((shop) => shop.key));
      const activeUsers = new Map((cachedUsers.users || [])
        .filter((candidate) => candidate.status !== "disabled")
        .map((candidate) => [String(candidate.id || ""), publicAccessUser(candidate)]));
      const errors = [];
      const updates = [];
      grid.slice(1).forEach((cells, rowIndex) => {
        const rowNumber = rowIndex + 2;
        const key = String(cells[indexes.key] || "").trim();
        const projectGroup = indexes.projectGroup >= 0 ? String(cells[indexes.projectGroup] || "").trim() : undefined;
        const ownerId = canManageAll && indexes.ownerId >= 0 ? String(cells[indexes.ownerId] || "").trim() : undefined;
        const suppliedOwnerName = canManageAll && indexes.ownerName >= 0 ? String(cells[indexes.ownerName] || "").trim() : undefined;
        const viewerIds = canManageAll && indexes.viewerIds >= 0
          ? [...new Set(String(cells[indexes.viewerIds] || "").split(/[;,，；]/).map((value) => value.trim()).filter(Boolean))]
          : undefined;
        const invalidViewerIds = (viewerIds || []).filter((id) => !activeUsers.has(id) || activeUsers.get(id)?.role !== "direct");
        const ownerName = ownerId !== undefined
          ? ownerId ? activeUsers.get(ownerId)?.displayName || activeUsers.get(ownerId)?.username || suppliedOwnerName || "" : ""
          : undefined;
        const viewerNames = viewerIds !== undefined
          ? viewerIds.map((id) => activeUsers.get(id)?.displayName || activeUsers.get(id)?.username || id)
          : undefined;
        const rawShopUrl = indexes.shopUrl >= 0 ? String(cells[indexes.shopUrl] || "").trim() : undefined;
        const shopUrl = rawShopUrl !== undefined ? normalizeShopUrl(rawShopUrl) : undefined;
        if (!key) errors.push(`第 ${rowNumber} 行：店铺ID 为空`);
        else if (!knownKeys.has(key)) errors.push(`第 ${rowNumber} 行：店铺ID “${key}” 不存在，可能已变更`);
        else if (projectGroup !== undefined && projectGroup.length > 80) errors.push(`第 ${rowNumber} 行：项目组名称不能超过 80 字符`);
        else if (ownerId !== undefined && ownerId.length > 128) errors.push(`第 ${rowNumber} 行：负责人ID 不能超过 128 字符`);
        else if (ownerId && (!activeUsers.has(ownerId) || activeUsers.get(ownerId)?.role !== "direct")) errors.push(`第 ${rowNumber} 行：负责人不存在、已停用或不是直营运营账号`);
        else if (viewerIds !== undefined && viewerIds.length > 50) errors.push(`第 ${rowNumber} 行：可查看用户不能超过 50 人`);
        else if (invalidViewerIds.length) errors.push(`第 ${rowNumber} 行：有 ${invalidViewerIds.length} 位可查看用户不存在、已停用或不是直营运营账号`);
        else if (rawShopUrl && !shopUrl) errors.push(`第 ${rowNumber} 行：店铺链接必须是 http 或 https 地址`);
        else updates.push({ key, projectGroup, ownerId, ownerName, viewerIds, viewerNames, shopUrl });
      });
      if (errors.length) {
        sendJson(res, 400, {
          ok: false,
          message: `${errors.length} 行未通过校验：${errors.slice(0, 5).join("；")}${errors.length > 5 ? "；其余错误请修正后重试" : ""}。未写入任何数据。`,
          errors: errors.slice(0, 50),
        });
        return;
      }
      if (!updates.length) {
        sendJson(res, 400, { ok: false, message: "没有可导入的有效数据行。" });
        return;
      }
      if (!canManageAll && rejectShopTransfers(res, directory, shopScope, updates)) return;
      cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(cachedOrderAnalysisSettings);
      const now = new Date().toISOString();
      const actor = auth.user?.displayName || auth.user?.username || "管理员";
      const newProjectGroups = new Set();
      for (const update of updates) {
        const current = cachedOrderAnalysisSettings.shopAssignments[update.key] || {};
        cachedOrderAnalysisSettings.shopAssignments[update.key] = {
          projectGroup: update.projectGroup !== undefined ? update.projectGroup : (current.projectGroup || ""),
          ownerId: update.ownerId !== undefined ? update.ownerId : (current.ownerId || ""),
          ownerName: update.ownerName !== undefined ? update.ownerName : (current.ownerName || ""),
          viewerIds: update.viewerIds !== undefined ? update.viewerIds : (current.viewerIds || []),
          viewerNames: update.viewerNames !== undefined ? update.viewerNames : (current.viewerNames || []),
          shopUrl: update.shopUrl !== undefined ? update.shopUrl : (current.shopUrl || ""),
          updatedAt: now,
          updatedBy: actor,
        };
        if (update.projectGroup) newProjectGroups.add(update.projectGroup);
      }
      cachedOrderAnalysisSettings.projectGroups = [...new Set([
        ...cachedOrderAnalysisSettings.projectGroups,
        ...newProjectGroups,
      ])].sort((left, right) => left.localeCompare(right, "zh-CN"));
      cachedOrderAnalysisSettings.updatedAt = now;
      saveOrderAnalysisSettings();
      appendActionLog(auth, "导入店铺归属", "shop_directory", `${updates.length} 个店铺`, { shopCount: updates.length });
      const updatedDirectory = shopDirectoryForOrders(cachedOrdersSync.orders || []);
      refreshPerformanceAnalyticsShopDirectoryCache(updatedDirectory);
      await queuePerformanceAnalyticsRefresh("shop-directory-import");
      sendJson(res, 200, {
        ok: true,
        importedCount: updates.length,
        message: `已导入 ${updates.length} 个店铺，经营贡献正在后台重算。`,
        shopDirectory: publicShopDirectory(updatedDirectory, auth),
      });
      return;
    }

    if (url.pathname === "/api/shop-directory/user-options" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage")) {
        sendJson(res, 403, { ok: false, message: "获取用户选项需要经营贡献管理权限。" });
        return;
      }
      const users = (cachedUsers.users || [])
        .filter((user) => user.status !== "disabled")
        .map((user) => publicAccessUser(user))
        .filter((user) => user.role === "direct")
        .map((user) => ({ id: user.id, username: user.username, displayName: user.displayName || user.username, role: user.role, roleLabel: user.roleLabel || user.role }))
        .sort((left, right) => left.displayName.localeCompare(right.displayName, "zh-CN"));
      sendJson(res, 200, { ok: true, users });
      return;
    }

    if (url.pathname === "/api/performance-analytics/exchange-rates/sync" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "performance_manage") || !hasPermission(auth, "performance_revenue")) {
        sendJson(res, 403, { ok: false, message: "立即同步汇率需要经营分析维护及销售金额权限。" });
        return;
      }
      const sync = await performanceExchangeRateSync.run({ force: true, reason: `manual:${auth.user?.username || auth.user?.id || "admin"}` });
      clearPerformanceAnalyticsResponseCache();
      void warmPerformanceAnalyticsMaterialization();
      appendActionLog(auth, "立即同步经营汇率", "performance_exchange_rate", sync.provider || "Frankfurter", {
        updatedCount: sync.lastUpdatedCount || 0,
        rateDate: sync.lastRateDate || "",
        missingCurrencies: sync.missingCurrencies || [],
      });
      sendJson(res, 200, { ok: true, sync, exchangeRates: performanceAnalyticsStore.listExchangeRates() });
      return;
    }

    if (url.pathname === "/api/ru-warehouse-monthly") {
      const auth = getAuth(req);
      res.setHeader("Cache-Control","no-store");
      try {
        if (req.method==="GET") sendJson(res,200,await ruMonthly.read(auth,url.searchParams.get("month"),url.searchParams));
        else if (req.method==="POST") {
          const event = await ruMonthly.change(auth,await parseRequestBody(req,4096));
          if (event.action) appendActionLog(auth,event.action,"ru_warehouse_monthly","俄罗斯仓月结",{kind:event.details.kind,month:event.details.month});
          sendJson(res,200,{ok:true,info:event.info});
          if (["bind","recount","self","ensureSelf"].includes(event.details?.kind)) {
            void ruMonthly.sync().catch(()=>console.warn("[ru-monthly] queue temporarily unavailable"));
          }
        } else sendJson(res,405,{ok:false,message:"请求方法不支持。"});
      } catch(error) {
        const status = error.statusCode || (error instanceof SyntaxError?400:503);
        if (status>=500) console.error("[ru-monthly] request failed",error.code || "database");
        sendJson(res,status,{ok:false,message:status>=500?"暂时无法核实月结数据，请刷新核对后重试。":error.message});
      }
      return;
    }

    if (url.pathname === "/api/order-analysis" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "order_analysis")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有订单分析权限。" });
        return;
      }
      sendView(req, res, await buildOrderAnalysisResponse({
        dateFrom: url.searchParams.get("dateFrom") || "",
        dateTo: url.searchParams.get("dateTo") || "",
        country: url.searchParams.get("country") || "",
        warehouseId: url.searchParams.get("warehouseId") || "",
        platform: url.searchParams.get("platform") || "",
        shopName: url.searchParams.get("shopName") || "",
        projectGroup: url.searchParams.get("projectGroup") || "",
        providerId: url.searchParams.get("providerId") || "",
        keyword: url.searchParams.get("keyword") || "",
        scope: url.searchParams.get("scope") || "russia",
      }, auth), url.searchParams.get("view") === "analysis"
        ? ({ recentOrders, shopDirectory, ...analysis }) => analysis
        : undefined);
      return;
    }

    if (url.pathname === "/api/order-analysis/shop-alias" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "order_analysis_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有订单分析设置维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const rawShopName = String(payload.shopName || "").trim();
      const alias = String(payload.alias || "").trim();
      if (!rawShopName || rawShopName === "未识别店铺") {
        sendJson(res, 400, { ok: false, message: "请选择有效店铺后再设置别称。" });
        return;
      }
      cachedOrderAnalysisSettings = normalizeOrderAnalysisSettings(cachedOrderAnalysisSettings);
      if (alias) cachedOrderAnalysisSettings.shopAliases[rawShopName] = alias;
      else delete cachedOrderAnalysisSettings.shopAliases[rawShopName];
      saveOrderAnalysisSettings();
      appendActionLog(auth, "设置店铺别称", "order_analysis", rawShopName, { alias });
      sendJson(res, 200, {
        ok: true,
        shopName: rawShopName,
        alias,
        settings: cachedOrderAnalysisSettings,
      });
      return;
    }

    if (url.pathname === "/api/orders/sync-jobs" && req.method === "POST") {
      await handleOrderSync(req, res, true);
      return;
    }

    if (url.pathname === "/api/orders/sync-jobs/latest" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "order_sync_run")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有动销同步任务权限。" });
        return;
      }
      const scoped = scopeMovementSources({ connections: warehouseConnections }, auth.user);
      sendJson(res, 200, { ok: true, job: publicOrderSyncJob(scopeOrderSyncJob(latestOrderSyncJob(), scoped)) });
      return;
    }

    if (url.pathname === "/api/stockup" && req.method === "GET") {
      const auth = getAuth(req);
      const view = url.searchParams.get("view") || "full";
      const requiredPermission = stockupPermissionForView(view);
      if (!hasPermission(auth, requiredPermission)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货中心权限。" });
        return;
      }
      const stockupPayload = stockupPayloadForView(
        buildCurrentStockupPayload({ notify: false, reason: "page_refresh" }),
        view,
        { inboundLimit: url.searchParams.get("inboundLimit") || 100 },
      );
      sendJson(res, 200, {
        ...stockupPayload,
        ...currentOutsourcingCacheState(),
        ...(outsourcingRefreshError ? { warning: `生产数据后台刷新失败，当前显示上一次结果：${outsourcingRefreshError}` } : {}),
      });
      return;
    }

    if (url.pathname === "/api/stockup/workflow" && req.method === "GET") {
      if (!hasAnyPermission(getAuth(req), stockupViewPermissions)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务链路权限。" });
        return;
      }
      sendJson(res, 200, currentStockupWorkflowPayload());
      return;
    }

    if (url.pathname === "/api/stockup/workflow/demands" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货需求维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = await createStockupDemand(payload);
      if (!payload.dryRun) appendActionLog(auth, "创建备货需求", "stockup_demand", result.demandBatchNo, { productName: payload.productName, requestedQty: payload.requestedQty, productSourceType: payload.productSourceType });
      if (!payload.dryRun) queueStockupWorkflowRefresh("demand_created");
      sendJson(res, payload.dryRun ? 200 : 201, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/executions" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await createStockupExecution(payload, workflow);
      if (!payload.dryRun) appendActionLog(auth, "需求转备货执行", "stockup_execution", result.orderNo, { demandRecordId: payload.demandRecordId, plannedQty: payload.plannedQty, executionMode: payload.executionMode });
      if (!payload.dryRun) queueStockupWorkflowRefresh("execution_created");
      sendJson(res, payload.dryRun ? 200 : 201, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/executions/cancel" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await cancelStockupExecution(payload, workflow);
      if (!payload.dryRun) appendActionLog(auth, "取消备货执行剩余数量", "stockup_execution", result.orderNo || result.stockupOrderRecordId, { cancelledQty: result.cancelledQty, reopenedDemandCount: result.reopenedDemandCount, reason: result.reason });
      if (!payload.dryRun) queueStockupWorkflowRefresh("execution_cancelled");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/execution-lines" && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await updateStockupExecutionLine(payload, workflow);
      if (!payload.dryRun) appendActionLog(auth, "更新备货执行进度", "stockup_execution_line", result.stockupLineRecordId, { status: result.status, orderStatus: result.orderStatus, totals: result.totals });
      if (!payload.dryRun) queueStockupWorkflowRefresh("execution_updated");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/execution-lines/rollback" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await rollbackStockupExecutionLine(payload, workflow);
      if (!payload.dryRun) appendActionLog(auth, "退回备货执行进度", "stockup_execution_line", result.stockupLineRecordId, { rollbackStage: result.rollbackStage, status: result.status, orderStatus: result.orderStatus, reason: result.reason });
      if (!payload.dryRun) queueStockupWorkflowRefresh("execution_rolled_back");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/shipments" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const warehouseOption = selectedShipmentWarehouse(payload);
      const shipmentPayload = {
        ...payload,
        destinationWarehouseRecordId: warehouseOption.warehouseRecordId,
        destinationWarehouseName: warehouseOption.warehouseName,
        destinationCountry: warehouseOption.country,
      };
      const result = await createWorkflowShipment(shipmentPayload, workflow);
      let wmsPushTask = null;
      let wmsTaskWarning = "";
      if (!payload.dryRun) {
        try {
          wmsPushTask = createPendingWmsPushTask({ payload: shipmentPayload, result, workflow, warehouseOption, auth });
        } catch (error) {
          wmsTaskWarning = `发货已经登记，但 WMS 待确认任务生成失败：${error.message || "未知错误"}。请勿重复登记发货，联系管理员补建任务。`;
        }
      }
      if (!payload.dryRun) {
        try {
          appendActionLog(auth, "登记发货", "shipment", result.shipmentRecordId, { stockupOrderRecordId: payload.stockupOrderRecordId, lineCount: result.lineCount, warehouseName: warehouseOption.warehouseName, wmsPushStatus: wmsPushTask ? "pending_confirmation" : "task_creation_failed" });
        } catch (error) {
          wmsTaskWarning = wmsTaskWarning || `发货和 WMS 待确认任务已保存，但操作日志写入失败：${error.message || "未知错误"}。`;
        }
      }
      if (!payload.dryRun) queueStockupWorkflowRefresh("shipment_created");
      sendJson(res, payload.dryRun ? 200 : 201, { ...result, wmsPushTask, wmsTaskWarning });
      return;
    }

    if (url.pathname === "/api/stockup/workflow/wms-pushes/confirm" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = await confirmWmsStockupPush(payload.taskId, auth);
      queueStockupWorkflowRefresh("wms_push_confirmed");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/shipments/void" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_execution_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货执行操作权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const linkedWmsTasks = (cachedWmsStockupPushes.tasks || []).filter((item) => item.shipmentRecordId === String(payload.shipmentRecordId || ""));
      const externallyStarted = linkedWmsTasks.find((item) => ["pushing", "pushed", "needs_manual_check"].includes(item.status));
      if (externallyStarted) {
        throw new Error(`该发货单的 WMS 任务状态为“${externallyStarted.status}”，请先在 WMS 核实/取消外部单据，再联系管理员处理，系统不会直接作废。`);
      }
      const workflow = await loadStockupWorkflow();
      const result = await voidWorkflowShipment(payload, workflow);
      if (!payload.dryRun && linkedWmsTasks.length) {
        for (const task of linkedWmsTasks) {
          task.status = "cancelled";
          task.cancelledAt = new Date().toISOString();
          task.lastError = "发货单已在中台作废，WMS 推送任务同步取消。";
        }
        saveWmsStockupPushCache();
      }
      if (!payload.dryRun) appendActionLog(auth, "作废发货单", "shipment", result.shipmentNo || result.shipmentRecordId, { reversedLineCount: result.reversedLineCount, reason: result.reason });
      if (!payload.dryRun) queueStockupWorkflowRefresh("shipment_voided");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/product-coding" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasAnyPermission(auth, stockupViewPermissions)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务链路权限。" });
        return;
      }
      sendJson(res, 200, skuCodingService.snapshot(cachedStockupWorkflow, currentWmsWarehouseOptions()));
      return;
    }

    if (url.pathname === "/api/stockup/workflow/product-coding/rules" && req.method === "PUT") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有 SKU 编码规则维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const rule = skuCodingService.upsertRule(payload, skuCodingActor(auth));
      appendActionLog(auth, "维护 SKU 编码规则", "sku_coding_rule", rule.id, { prefix: rule.prefix, name: rule.name, enabled: rule.enabled });
      sendJson(res, 200, { ok: true, rule, codingCenter: skuCodingService.snapshot(cachedStockupWorkflow, currentWmsWarehouseOptions()) });
      return;
    }

    if (url.pathname === "/api/stockup/workflow/product-coding/reservations" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有新品编码权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const reservation = skuCodingService.reserve(payload, cachedStockupWorkflow, skuCodingActor(auth));
      appendActionLog(auth, "预占新品 SKU", "product_coding", reservation.sku, { reservationId: reservation.id, productRecordId: reservation.productRecordId, ruleId: reservation.ruleId });
      sendJson(res, 201, { ok: true, reservation });
      return;
    }

    const codingRetryMatch = url.pathname.match(/^\/api\/stockup\/workflow\/product-coding\/reservations\/([^/]+)\/retry$/);
    if (codingRetryMatch && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) { sendJson(res, 403, { ok: false, message: "当前账号没有 WMS 商品建档重试权限。" }); return; }
      const payload = await parseRequestBody(req);
      const result = await skuCodingService.retry({ ...payload, reservationId: decodeURIComponent(codingRetryMatch[1]) }, skuCodingActor(auth));
      sendJson(res, 200, result);
      return;
    }

    const codingReservationMatch = url.pathname.match(/^\/api\/stockup\/workflow\/product-coding\/reservations\/([^/]+)$/);
    if (codingReservationMatch && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) { sendJson(res, 403, { ok: false, message: "当前账号没有新品编码权限。" }); return; }
      const payload = await parseRequestBody(req);
      const reservation = skuCodingService.cancel({ ...payload, reservationId: decodeURIComponent(codingReservationMatch[1]) }, skuCodingActor(auth));
      sendJson(res, 200, { ok: true, reservation });
      return;
    }

    if (url.pathname === "/api/stockup/workflow/product-coding" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = await skuCodingService.complete(payload, cachedStockupWorkflow, skuCodingActor(auth));
      if (!payload.dryRun) appendActionLog(auth, "完成新品编码", "product_coding", result.sku, { productRecordId: result.productRecordId, demandRecordId: result.demandRecordId });
      if (!payload.dryRun) queueStockupWorkflowRefresh("product_coded");
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/cost-preview" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      let shipment = payload.shipment;
      let fees = Array.isArray(payload.fees) ? payload.fees : [];
      if (!shipment && payload.shipmentRecordId) {
        const workflow = await loadStockupWorkflow();
        shipment = workflow.shipments.find((item) => item.id === String(payload.shipmentRecordId));
        if (!fees.length) fees = workflow.fees.filter((item) => item.shipmentRecordId === shipment?.id);
      }
      const preview = calculateShipmentCosts({
        shipment,
        fees,
        costType: payload.costType || "预估",
        version: Number(payload.version || 1),
        riskRate: Number(payload.riskRate || 0),
      });
      sendJson(res, 200, preview);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/fees" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await createShipmentFee(payload, workflow);
      if (!payload.dryRun) {
        appendActionLog(auth, "登记发货费用", "shipment_fee", payload.shipmentRecordId, {
          feeType: payload.feeType,
          originalAmount: Number(payload.originalAmount || 0),
          currency: payload.currency || "CNY",
          allocationMethod: payload.allocationMethod,
        });
        queueStockupWorkflowRefresh("shipment_fee_created");
      }
      sendJson(res, payload.dryRun ? 200 : 201, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/cost-batches" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await persistShipmentCostBatches(payload, workflow);
      if (!payload.dryRun) {
        appendActionLog(auth, "生成到仓成本批次", "shipment_cost_batch", payload.shipmentRecordId, {
          costType: payload.costType || "预估",
          riskRate: Number(payload.riskRate || 0),
          version: result.version,
          count: result.created?.length || 0,
        });
        queueStockupWorkflowRefresh("cost_batch_created");
      }
      sendJson(res, payload.dryRun ? 200 : 201, result);
      return;
    }

    if (url.pathname === "/api/stockup/workflow/cost-batches/lock" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_workflow_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货业务维护权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const workflow = await loadStockupWorkflow();
      const result = await lockShipmentCostVersion(payload, workflow);
      if (!payload.dryRun) {
        appendActionLog(auth, "锁定到仓成本", "shipment_cost_batch", payload.shipmentRecordId, {
          version: Number(payload.version || 0),
          count: result.lockedCount || 0,
        });
        queueStockupWorkflowRefresh("cost_batch_locked");
      }
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/sync" && req.method === "POST") {
      await handleStockupSync(req, res);
      return;
    }

    if (url.pathname === "/api/stockup/capital" && req.method === "GET") {
      const auth = getAuth(req);
      if (!["stockup_recommendations_view", "inventory_value", "movement", "movement_inventory", "movement_warehouse"]
        .every(permission => hasPermission(auth, permission))) {
        sendJson(res, 403, { ok: false, message: "当前账号缺少库存货值或动销仓库权限。" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      const movement = await readDashboardMovement(auth);
      const capital = buildStockupCapital({
        overview: url.searchParams.get("view") === "overview",
        movement, products: cachedProducts, date: dateKeyInTimezone(new Date(), inventorySnapshotTimezone),
        supplementalCosts: performanceAnalyticsStore.listSupplementalProductCosts(),
        exchangeRates: performanceAnalyticsStore.listExchangeRates(),
        warehouseCodes: new Map(warehouseConnections.map(wh => [wh.id, wh.resolvedWarehouseId || wh.warehouseCode])),
      });
      sendJson(res, 200, { ok: true, ...capital });
      return;
    }

    if (url.pathname === "/api/stockup/recommendations/check" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_recommendations_view")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议查看权限。" });
        return;
      }
      const body = await parseRequestBody(req);
      if (!Array.isArray(body.items) || !body.items.length || body.items.length > 40 ||
          body.items.some(item => typeof item?.sku !== "string" || !item.sku.trim() || item.sku.length > 150 ||
            typeof item.country !== "string" || !item.country.trim() || item.country.length > 80)) {
        sendJson(res, 400, { ok: false, message: "每次核对 1 至 40 个有效的 SKU 和国家组合。" });
        return;
      }
      const items = body.items.map(item => ({ sku: item.sku.trim().toUpperCase(), country: normalizedCountryKey(item.country) }));
      const canPurchase = ["stockup_execution_view", "stockup_execution_update", "stockup_execution_manage", "stockup_workflow_manage"]
        .some(permission => hasPermission(auth, permission));
      const canProfit = ["performance_analysis", "performance_revenue", "performance_cost", "performance_profit"]
        .every(permission => hasPermission(auth, permission));
      const purchases = canPurchase ? stockupCollaborationService.pendingPurchases(items, normalizeDataScopes(auth.user?.dataScopes)) : null;
      const profit = canProfit ? await scopedProfitSnapshot(auth, items).catch(error => {
        console.error("[stockup] profit snapshot unavailable", error);
        return { state: "unavailable" };
      }) : null;
      res.setHeader("Cache-Control", "no-store");
      sendJson(res, 200, { ok: true, purchases, profit });
      return;
    }

    if (url.pathname === "/api/stockup/recommendations/accept" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "stockup_recommendations_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const submitted = payload?.recommendation || payload || {};
      const current = buildCurrentStockupPayload().recommendations.find(row =>
        row.recommendationKey === (payload?.recommendationKey || stockupRecommendationKey(submitted)));
      if (!current || !(current.netReplenishQty > 0) ||
          Number(submitted.netReplenishQty ?? submitted.replenishQty) !== current.netReplenishQty) {
        sendJson(res, 409, { ok: false, message: "备货建议已变化或净需求为零，请刷新后重新核对。" });
        return;
      }
      const key = current.recommendationKey;
      if (current.workflowDemandRecordId || stockupTransfers.has(key)) {
        sendJson(res, 409, { ok: false, message: "该建议已转入或正在转入正式流程，请刷新后查看。" });
        return;
      }
      payload.recommendation = current;
      let transfer;
      stockupTransfers.add(key);
      try {
        transfer = await ensureRecommendationWorkflowDemand(payload);
        updateStockupDecision(payload, "accepted");
      } finally {
        stockupTransfers.delete(key);
      }
      const item = payload?.recommendation || payload || {};
      appendActionLog(getAuth(req), "采纳备货建议", "stockup_recommendation", String(item.sku || item.countrySku || payload?.recommendationKey || "").trim(), {
        recommendationKey: payload?.recommendationKey || stockupRecommendationKey(item),
        country: item.country,
        replenishQty: item.replenishQty,
        netReplenishQty: item.netReplenishQty,
        workflowDemandRecordId: transfer.demandRecordId,
      });
      queueStockupWorkflowRefresh("recommendation_transferred");
      sendJson(res, 200, buildCurrentStockupPayload({ notify: false, reason: "decision_accepted" }));
      return;
    }

    if (url.pathname === "/api/stockup/recommendations/abandon" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "stockup_recommendations_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = updateStockupDecision(payload, "abandoned");
      const item = payload?.recommendation || payload || {};
      appendActionLog(getAuth(req), "放弃备货建议", "stockup_recommendation", String(item.sku || item.countrySku || payload?.recommendationKey || "").trim(), {
        recommendationKey: payload?.recommendationKey || stockupRecommendationKey(item),
        country: item.country,
        replenishQty: item.replenishQty,
        netReplenishQty: item.netReplenishQty,
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/recommendations/restore" && req.method === "POST") {
      if (!hasPermission(getAuth(req), "stockup_recommendations_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const result = updateStockupDecision(payload, "pending");
      const item = payload?.recommendation || payload || {};
      appendActionLog(getAuth(req), "恢复备货建议", "stockup_recommendation", String(item.sku || item.countrySku || payload?.recommendationKey || "").trim(), {
        recommendationKey: payload?.recommendationKey || stockupRecommendationKey(item),
        country: item.country,
      });
      agentIndexLayer.recordDeletion({
        type: "stockup_decision",
        nativeId: payload?.recommendationKey || stockupRecommendationKey(item),
        reason: "restored_to_pending",
      });
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/stockup/plans" && req.method === "POST") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_recommendations_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const plan = createStockupPlan(payload);
      appendActionLog(auth, "创建备货计划", "stockup_plan", plan.sku, {
        planId: plan.id,
        recommendationKey: plan.recommendationKey,
        quantity: plan.quantity,
        planType: plan.planType,
        owner: plan.owner,
        expectedArrivalAt: plan.expectedArrivalAt,
      });
      sendJson(res, 201, buildCurrentStockupPayload({ notify: false, reason: "plan_create" }));
      return;
    }

    const stockupPlanStatusMatch = url.pathname.match(/^\/api\/stockup\/plans\/([^/]+)\/status$/);
    if (stockupPlanStatusMatch && req.method === "PATCH") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "stockup_recommendations_manage")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有备货建议处理权限。" });
        return;
      }
      const payload = await parseRequestBody(req);
      const plan = updateStockupPlanStatus(decodeURIComponent(stockupPlanStatusMatch[1]), String(payload.status || ""));
      appendActionLog(auth, "更新备货计划状态", "stockup_plan", plan.sku, {
        planId: plan.id,
        recommendationKey: plan.recommendationKey,
        status: plan.status,
      });
      sendJson(res, 200, buildCurrentStockupPayload({ notify: false, reason: "plan_status" }));
      return;
    }

    if (url.pathname === "/api/movement/review-tasks" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canReview(auth.user)) {
        sendJson(res, 403, { ok: false, message: "当前账号没有校对权限。" });
        return;
      }
      const input = await parseRequestBody(req);
      const payload = await movementRiskResponse(auth, false, true);
      if (input?.snapshotId !== payload.snapshotId) {
        sendJson(res, 409, { ok: false, message: "校对清单已更新，请刷新后重试。" });
        return;
      }
      const result = await reviewStore.save(auth.user, reviewIndex(payload), input,
        () => currentReviewTeam(req, auth, payload, true));
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === "/api/movement" && req.method === "GET") {
      const auth = getAuth(req);
      if (!hasPermission(auth, "movement")) {
        sendJson(res, 403, { ok: false, message: "当前账号没有动销监控权限。" });
        return;
      }
      const query = Object.fromEntries(url.searchParams);
      if (query.view === "risk" || query.view === "diagnostics") {
        if (query.view === "diagnostics" && !hasPermission(auth, "movement_sync")) {
          sendJson(res, 403, { ok: false, message: "当前账号没有查看库存风险诊断的权限。" });
          return;
        }
        sendJson(res, 200, await movementRiskResponse(auth, query.view === "diagnostics"));
        return;
      }
      const review = query.mode === "review" || query.mode === "review-export";
      if ((review && (!hasPermission(auth, "movement_sync") || !hasPermission(auth, "movement_warehouse"))) ||
          (["risks", "review-export"].includes(query.mode) && !hasPermission(auth, "movement_export")) ||
          (query.mode === "diagnostics" && !hasPermission(auth, "movement_sync"))) {
        sendJson(res, 403, { ok: false, message: "当前账号没有相应的导出或诊断权限。" });
        return;
      }
      const payload = query.mode ? await movementRiskResponse(auth, false, true) : await readDashboardMovement(auth);
      if (review || query.mode === "risks" || query.mode === "diagnostics") {
        if (query.snapshotId !== payload.snapshotId) {
          sendJson(res, 409, { ok: false, message: "库存或权限已更新，请刷新清单后重试。" });
          return;
        }
        if (review) {
          const records = await reviewStore.read(auth.user);
          sendJson(res, 200, reviewPage(payload, query, records, currentReviewTeam(req, auth, payload)));
          return;
        }
        const details = query.mode === "risks"
          ? { risks: movementExport(payload, query) }
          : { warehouseDiagnostics: (await movementRiskResponse(auth, true)).warehouseDiagnostics };
        sendJson(res, 200, { ok: true, snapshotId: payload.snapshotId, ...details });
        return;
      }
      if (query.mode === "page") {
        // The risk worker reuses its result, but live job status and permissions
        // are projected on every read. Validate the exact authorized page.
        const page = movementPage(payload, query);
        viewIds.set(page, createHash("sha256").update(JSON.stringify(page)).digest("hex"));
        sendView(req, res, page);
      }
      else sendJson(res, 200, payload);
      return;
    }

    if (url.pathname.startsWith("/api/warehouses/") && req.method === "DELETE") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "warehouses")) {
        sendJson(res, 401, { ok: false, message: "删除仓库需要内部登录。" });
        return;
      }

      const warehouseId = decodeURIComponent(url.pathname.replace("/api/warehouses/", ""));
      const index = warehouseConnections.findIndex((connection) => connection.id === warehouseId);
      if (index < 0) {
        sendJson(res, 404, { ok: false, message: "仓库不存在。" });
        return;
      }

      if (!warehouseWriteAllowed(auth, warehouseConnections[index], null)) return denyWarehouseWrite(res);
      const [deleted] = warehouseConnections.splice(index, 1);
      saveWarehouseConnections();
      pruneWarehouseCaches([deleted.id]);
      appendActionLog(auth, "删除仓库授权", "warehouse", deleted.name || deleted.id, {
        warehouseId: deleted.id,
        country: deleted.country,
        providerId: deleted.providerId,
      });
      agentIndexLayer.recordDeletion({
        type: "warehouse_connection",
        nativeId: deleted.id,
      });
      sendJson(res, 200, { ok: true, deletedId: deleted.id, warehouses: visibleWarehouseConnections(auth).map(sanitizeWarehouse) });
      return;
    }

    if (url.pathname.startsWith("/api/warehouses/") && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "warehouses")) {
        sendJson(res, 401, { ok: false, message: "更新仓库需要内部登录。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const warehouseId = decodeURIComponent(url.pathname.replace("/api/warehouses/", ""));
      const index = warehouseConnections.findIndex((connection) => connection.id === warehouseId);
      if (index < 0) {
        sendJson(res, 404, { ok: false, message: "仓库不存在。" });
        return;
      }

      const previousConnection = warehouseConnections[index];
      const previousWarehouseCode = previousConnection.warehouseCode || previousConnection.warehouseId || "";
      const nextConnection = buildWarehouseConnection(payload, previousConnection);
      if (scopedRussianWarehouses) validateBusinessBinding(nextConnection,previousConnection);
      if (!warehouseWriteAllowed(auth, previousConnection, nextConnection)) return denyWarehouseWrite(res);
      const bindingChanged = warehouseBindingChanged(previousConnection, nextConnection);
      if (bindingChanged) {
        pruneWarehouseCaches([
          previousConnection.id,
          previousConnection.warehouseCode,
          previousConnection.warehouseId,
          previousConnection.resolvedWarehouseId,
        ]);
      }
      warehouseConnections[index] = nextConnection;
      saveWarehouseConnections();
      appendActionLog(auth, "更新仓库授权", "warehouse", warehouseConnections[index].name || warehouseConnections[index].id, {
        warehouseId: warehouseConnections[index].id,
        country: warehouseConnections[index].country,
        providerId: warehouseConnections[index].providerId,
        previousWarehouseCode,
        warehouseCode: warehouseConnections[index].warehouseCode || warehouseConnections[index].warehouseId || "",
        bindingChanged,
        cachedWarehouseDataCleared: bindingChanged,
        credentialsReused: !payload.appKey && !payload.appSecret && !payload.clientId && !payload.clientSecret && !payload.token,
      });
      sendJson(res, 200, { ok: true, warehouse: sanitizeWarehouse(warehouseConnections[index]), warehouses: visibleWarehouseConnections(auth).map(sanitizeWarehouse) });
      return;
    }

    if (url.pathname === "/api/warehouses" && req.method === "POST") {
      const auth = getAuth(req);
      if (!canManageModule(auth, "warehouses")) {
        sendJson(res, 401, { ok: false, message: "新增仓库需要内部登录。" });
        return;
      }

      const payload = await parseRequestBody(req);
      const connection = buildWarehouseConnection(payload);

      if (scopedRussianWarehouses || connection.id===retiredId) validateBusinessBinding(connection);
      if (!warehouseWriteAllowed(auth, null, connection)) return denyWarehouseWrite(res);
      if (warehouseConnections.some((item) => item.id === connection.id)) {
        sendJson(res, 409, { ok: false, message: "仓库标识已存在。" });
        return;
      }
      warehouseConnections = [connection, ...warehouseConnections];
      saveWarehouseConnections();
      appendActionLog(auth, "新增仓库授权", "warehouse", connection.name || connection.id, {
        warehouseId: connection.id,
        country: connection.country,
        providerId: connection.providerId,
      });
      sendJson(res, 201, { ok: true, warehouse: sanitizeWarehouse(connection), warehouses: visibleWarehouseConnections(auth).map(sanitizeWarehouse) });
      return;
    }

    if (url.pathname === "/api/setup" && req.method === "GET") {
      sendJson(res, 200, setupStatusPayload());
      return;
    }

    if (url.pathname === "/api/setup/admin" && req.method === "POST") {
      const startedAt = performance.now();
      const audit = event => recordLoginEvent(req, "setup", { ...event, startedAt });
      if (!setupStatusPayload().setupRequired) {
        audit({ outcome: "denied", reason: "setup_closed", httpStatus: 409 });
        sendJson(res, 409, { ok: false, message: "系统已存在管理员，初始化入口已关闭。" });
        return;
      }
      let username = "";
      try {
        const payload = await parseRequestBody(req, 8192);
        username = String(payload?.username || "").trim();
        if ((cachedUsers.users || []).some((user) => String(user.username).toLowerCase() === username.toLowerCase())) {
          audit({ username, outcome: "denied", reason: "setup_rejected", httpStatus: 409 });
          sendJson(res, 409, { ok: false, message: "账号已存在。" });
          return;
        }
        const user = createInitialAdmin(payload);
        const loginEventId = audit({ user, outcome: "success", reason: "authenticated", httpStatus: 201 });
        const token = createSessionToken(user, sessionSecret, undefined, cachedUsers.roles, { loginEventId });
        sendJson(res, 201, { ok: true, token, user: publicAccessUser(user), setup: setupStatusPayload() });
      } catch (error) {
        audit({ username, outcome: "failure", reason: "setup_rejected", httpStatus: Number(error.statusCode || 500) });
        throw error;
      }
      return;
    }

    if (url.pathname === "/api/login" && req.method === "POST") {
      const startedAt = performance.now();
      catalogPrivateHeaders(res);
      const channel = req.headers["x-client"] === "tongzhou-zhishu" ? "collector" : "web";
      let reportedNode;
      const audit = event => recordLoginEvent(req, channel, { ...event, startedAt, node: reportedNode });
      let username = "";
      const source = safeClientIp(req);
      const rejectLimited = wait => {
        res.setHeader("Retry-After", String(wait));
        audit({ username, outcome: "denied", reason: "login_rate_limited", httpStatus: 429 });
        sendJson(res, 429, { ok: false, message: "登录尝试过多，请稍后重试。" });
      };
      const sourceWait = loginSourceThrottle.check(source);
      if (sourceWait) { rejectLimited(sourceWait); return; }
      loginSourceThrottle.record(source);
      try {
        const payload = await parseRequestBody(req, 8192);
        if (channel === "collector") {
          const { name, hostname } = payload?.collector || {};
          reportedNode = {
            name: typeof name === "string" ? name : "",
            hostname: typeof hostname === "string" ? hostname : "",
          };
        }
        username = String(payload?.username || "").trim();
        if (payload && Object.prototype.hasOwnProperty.call(payload, "code")) {
          audit({ username, outcome: "denied", reason: "access_code_disabled", httpStatus: 401 });
          sendJson(res, 401, { ok: false, message: "访问码登录已停用，请使用账号和密码。" });
          return;
        }

        const password = String(payload?.password || "");
        if (!username || !password) {
          audit({ username, outcome: "failure", reason: "credentials_required", httpStatus: 400 });
          sendJson(res, 400, { ok: false, message: "请输入账号和密码。" });
          return;
        }

        const accountKey = createHash("sha256").update(username.toLowerCase()).digest("hex");
        const accountWait = loginAccountThrottle.check(accountKey);
        if (accountWait) { rejectLimited(accountWait); return; }
        const user = partners.access(authenticateLocalUser(cachedUsers.users || [], username, password, cachedUsers.roles));
        if (!user || user.role === "guest") {
          loginAccountThrottle.record(accountKey);
          audit({ username, user, outcome: user ? "denied" : "failure", reason: user ? "role_forbidden" : "invalid_credentials", httpStatus: 401 });
          sendJson(res, 401, { ok: false, message: "账号、密码或角色无效。" });
          return;
        }

        loginAccountThrottle.clear(accountKey);
        const eventId = audit({ user, outcome: "success", reason: "authenticated", httpStatus: 200 });
        const token = createSessionToken(user, sessionSecret, undefined, cachedUsers.roles, {
          loginEventId: eventId,
          collectorLoginEventId: channel === "collector" ? eventId : undefined,
        });
        if (channel === "web") writeCatalogImageCookie(res, user);
        sendJson(res, 200, {
          ok: true, token, user: workbenchUser(user),
          reportWatermarkEnabled: cachedUsers.systemPreferences.reportWatermarkEnabled,
        });
      } catch (error) {
        const httpStatus = error instanceof SyntaxError ? 400 : Number(error.statusCode || 500);
        audit({ username, outcome: "failure", reason: httpStatus < 500 ? "invalid_request" : "internal_error", httpStatus });
        if (error instanceof SyntaxError) sendJson(res, 400, { ok: false, message: "登录请求格式无效。" });
        else throw error;
      }
      return;
    }

    if (!isProductionRuntime && serveDistFallback(req, res, url)) return;
    sendJson(res, 404, { ok: false, message: "Not found" });
  } catch (error) {
    if (!res.headersSent) sendJson(res, Number(error.statusCode) || 500, { ok: false, code: error.code || "request_failed", message: error.message });
    else res.destroy(error);
  } finally {
    maintenanceRequest?.release?.();
  }
}

// Bootstrap from the last paired inventories before upgraded desktops receive their first route.
try {
  await tikTokRouting.ready();
  tikTokRouting.initialize();
  await shopDailyReportStore.flush();
} catch {
  console.warn("[collector] TikTok 归属初始化待重试，未确认前暂停 TikTok 写入");
}
server.listen(port, () => {
  console.log(`Tongzhou API server listening on http://localhost:${port}`);
  if (backgroundJobsEnabled) {
    recoverOrphanedOrderSyncJobs("服务重启时发现上次订单同步尚未结束，已关闭旧任务并等待自动重试。");
    if (process.env.SYNC_SCHEDULER_ENABLED !== "false") {
      directory.start();
      const observe = () => {
        if (!shopRegister || !miaoshouAutomation.performanceContext().hasCredentials) return;
        if (Date.now()-Date.parse(miaoshouAutomation.monitorContext().shopsSyncedAt)<50*60000) return;
        void miaoshouAutomation.readShopStatus(true).catch(()=>console.warn("[shop-center] shop refresh failed, keeping last good snapshot"));
      };
      setTimeout(()=>pollDongda(),120000).unref();
      setInterval(()=>pollDongda(),5*60000).unref();
      setTimeout(observe,90000).unref();
      setInterval(observe,3600000).unref();
    }
    registerBackgroundSyncTasks();
    syncScheduler.start();
    setTimeout(() => { void movementRiskResponse(directAuth, false, true).catch((error) => console.warn("[movement-risk] prewarm:", error.message)); }, 1000).unref();
    collaborationBridge.start();
    setImmediate(() => {
      void analyticsSummaryStore.sync();
      void warmPerformanceAnalyticsMaterialization();
    });
  } else {
    console.log("Tongzhou background jobs are disabled for this process.");
  }
});

// 退出（PM2 重载 / 停止）前把合并写盘的库写完，避免丢最后几秒的改动。
let shuttingDown = false;
function shutdownGracefully(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  const started = Date.now();
  try {
    const flushed = flushAllPersistSchedulers();
    console.log(`[shutdown] ${signal}：已写盘 ${flushed.join("、") || "无待写改动"}，用时 ${Date.now() - started} ms`);
  } catch (error) {
    console.error("[shutdown] 写盘失败", error);
  }
  const deadline = setTimeout(() => process.exit(1), 4000);
  void accessAudit.close().catch(() => console.error("[access-audit] shutdown flush failed"))
    .finally(() => { clearTimeout(deadline); process.exit(0); });
}
process.once("SIGINT", () => shutdownGracefully("SIGINT"));
process.once("SIGTERM", () => shutdownGracefully("SIGTERM"));
