const permissionDefinitions = [
  ["dashboard", "经营总览", "运营分析"],
  ["inventory_sync", "库存同步看板", "运营分析"],
  ["inventory_sync_run", "执行库存同步", "数据同步操作"],
  ["inventory_snapshots", "库存快照", "运营分析"],
  ["inventory_snapshot_manage", "生成与删除库存快照", "运营分析操作"],
  ["inventory_value", "仓库货值", "运营分析"],
  ["inventory_value_month_close", "仓库货值月结确认", "运营分析操作"],
  ["inventory_value_manage", "维护仓库货值成本", "运营分析操作"],
  ["inventory_reconciliation", "海外仓库存对账", "库存与履约"],
  ["domestic_inventory_view", "国内仓库进销存查看", "库存与履约"],
  ["domestic_inventory_receive", "国内仓入库与批次维护", "库存与履约"],
  ["domestic_inventory_issue", "国内仓出库登记", "库存与履约"],
  ["domestic_inventory_transfer", "国内仓库存调拨", "库存与履约"],
  ["domestic_inventory_adjust", "国内仓库存调整", "库存与履约"],
  ["domestic_inventory_manage", "国内仓档案、期初与安全库存管理", "库存与履约"],
  ["order_analysis", "订单分析", "运营分析"],
  ["ru_monthly", "俄罗斯仓月结查看", "运营分析"],
  ["ru_monthly_manage", "登记俄罗斯客户仓及单量", "运营分析操作"],
  ["ru_monthly_receive", "财务确认俄罗斯仓储费收款", "运营分析操作"],
  ["order_analysis_manage", "维护订单分析设置", "运营分析操作"],
  ["performance_analysis", "经营贡献分析", "运营分析"],
  ["shop_daily_view", "查看店铺日报", "运营分析"],
  ["shop_wallet_view", "查看和导出店铺余额", "资金管理"],
  ["shop_wallet_manage", "刷新余额与设置提款门槛", "资金管理"],
  ["shop_daily_edit", "编辑店铺日报", "运营分析操作"],
  ["performance_revenue", "经营销售金额", "经营分析字段"],
  ["performance_cost", "经营成本", "经营分析字段"],
  ["performance_profit", "经营预估利润", "经营分析字段"],
  ["performance_manage", "维护经营分析规则", "运营分析操作"],
  ["movement", "动销监控", "动销"],
  ["movement_analysis", "动销分析", "动销"],
  ["movement_inventory", "动销库存数据", "动销"],
  ["movement_warehouse", "动销仓库明细", "动销"],
  ["movement_export", "动销数据导出", "动销"],
  ["movement_sync", "动销数据同步", "动销"],
  ["order_sync_run", "执行订单同步", "数据同步操作"],
  ["product_sync", "执行产品同步", "数据同步操作"],
  ["qualification_sync", "执行资质同步", "数据同步操作"],
  ["asset_sync", "执行素材同步", "数据同步操作"],
  ["warehouse_info_sync", "执行仓库信息同步", "数据同步操作"],
  ["stockup_workflow_view", "备货业务链查看", "备货协同"],
  ["stockup_workflow_manage", "备货需求、编码与成本维护", "备货协同"],
  ["stockup_recommendations_view", "备货建议查看", "备货协同"],
  ["stockup_recommendations_manage", "备货建议处理", "备货协同"],
  ["stockup_execution_view", "备货执行查看", "备货协同"],
  ["stockup_execution_manage", "备货执行操作", "备货协同"],
  ["stockup_request_create", "备货需求创建", "备货协同"],
  ["stockup_request_view_own", "本人/项目备货需求查看", "备货协同"],
  ["stockup_request_view_all", "授权范围备货需求查看", "备货协同"],
  ["stockup_request_accept", "备货需求受理", "备货协同"],
  ["stockup_execution_update", "采购生产进度维护", "备货协同"],
  ["stockup_shipment_update", "备货发运维护", "备货协同"],
  ["stockup_split_shipment", "备货分批发运", "备货协同"],
  ["stockup_receipt_confirm", "备货到仓确认", "备货协同"],
  ["container_loading_view", "智能装柜查看", "备货协同"],
  ["container_loading_manage", "智能装柜创建与调整", "备货协同"],
  ["container_loading_confirm", "智能装柜确认与作废", "备货协同"],
  ["stockup_cost_edit", "备货费用录入与试算", "备货协同"],
  ["stockup_cost_review", "备货成本复核", "备货协同"],
  ["stockup_cost_lock", "备货成本锁定与调整", "备货协同"],
  ["stockup_cost_report_view", "月度到仓成本报表", "备货协同"],
  ["stockup_supplier_view", "备货真实供应商查看", "备货字段"],
  ["production_view", "生产中心查看", "备货协同"],
  ["production_sync", "生产数据刷新", "备货协同"],
  ["business_chain_view", "业务链路中心查看", "备货协同"],
  ["contract_finance_view", "合同财务台账查看", "经营分析字段"],
  ["business_chain_sync", "业务链路索引同步", "数据同步操作"],
  ["after_sales_report", "售后运营填报", "海外仓协同"],
  ["after_sales_warehouse", "售后仓库处理", "海外仓协同"],
  ["warehouse_return_query", "WMS退货查询", "海外仓协同"],
  ["warehouse_ticket_report", "仓库工单提交", "海外仓协同"],
  ["warehouse_ticket_warehouse", "仓库工单处理", "海外仓协同"],
  ["warehouse_qualification_coverage", "本仓资质覆盖查询", "海外仓协同"],
  ["warehouse_liability_settlement", "仓库责任费用核销", "海外仓协同"],
  ["collaboration_task_view", "伙伴协同任务查看", "伙伴协同"],
  ["collaboration_task_publish", "伙伴协同任务发布", "伙伴协同"],
  ["product_view", "产品库", "商品与协同"],
  ["distribution_price", "分销价", "产品字段"],
  ["sales_price", "销售价", "产品字段"],
  ["direct_price", "直营价", "产品字段"],
  ["inventory", "产品库存", "产品字段"],
  ["qualifications", "资质库", "商品与协同"],
  ["ozon_quality_view", "查看和预检 Ozon 证书", "Ozon 质量文件"],
  ["ozon_quality_submit", "维护资料和提交 Ozon 证书", "Ozon 质量文件"],
  ["ozon_quality_review", "核对 Ozon 证书回执与解除重发限制", "Ozon 质量文件"],
  ["assets", "素材库", "商品与协同"],
  ["product_launch_view", "开品需求查看", "商品与协同"],
  ["product_launch_submit", "开品需求提交", "商品与协同"],
  ["product_launch_manage", "开品评审与进度推进", "商品与协同"],
  ["warehouse_info", "仓库信息", "商品与协同"],
  ["quick_nav", "快捷导航", "智能与开放"],
  ["tongzhou_ai", "同舟 AI", "智能与开放"],
  ["hermes_agent_use", "Hermes 智能体工作台", "智能与开放"],
  ["hermes_agent_action", "批准 Hermes 业务动作", "智能与开放"],
  ["hermes_agent_admin", "Hermes 运行与巡检管理", "智能与开放"],
  ["api_access", "API 接入", "智能与开放"],
  ["miaoshou_alias", "妙手订单别名匹配", "妙手 ERP"],
  ["miaoshou_listing", "妙手 AI 上架", "妙手 ERP"],
  ["miaoshou_automation", "妙手自动运单", "妙手 ERP"],
  ["miaoshou_config", "妙手连接配置", "妙手 ERP"],
  ["ozon_orders", "Ozon 订单查看与同步", "Ozon 订单"],
  ["ozon_order_push", "Ozon 订单审核推单", "Ozon 订单"],
  ["ozon_config", "Ozon 店铺与映射配置", "Ozon 订单"],
  ["warehouses", "仓库授权", "系统管理"],
  ["users", "用户与权限", "系统管理"],
  ["notifications", "企业微信通知", "系统管理"],
  ["action_log", "操作日志", "系统管理"],
  ["system_backup", "系统备份与恢复", "工具与设置"],
  ["operations", "全局同步与管理操作", "系统管理"],
];

export const PERMISSION_CATALOG = Object.freeze(permissionDefinitions.map(([key, label, group]) => ({ key, label, group })));
const LEGACY_PERMISSION_KEYS = Object.freeze(["miaoshou", "stockup"]);
const MIAOSHOU_PERMISSION_KEYS = Object.freeze([
  "miaoshou_alias",
  "miaoshou_listing",
  "miaoshou_automation",
  "miaoshou_config",
]);
const OZON_PERMISSION_KEYS = Object.freeze(["ozon_orders", "ozon_order_push", "ozon_config", "ozon_quality_view", "ozon_quality_submit", "ozon_quality_review"]);
export const STOCKUP_VIEW_PERMISSION_KEYS = Object.freeze([
  "stockup_workflow_view",
  "stockup_recommendations_view",
  "stockup_execution_view",
  "stockup_request_view_own",
  "stockup_request_view_all",
  "stockup_cost_report_view",
  "container_loading_view",
  "production_view",
]);
export const STOCKUP_MANAGE_PERMISSION_KEYS = Object.freeze([
  "stockup_workflow_manage",
  "stockup_recommendations_manage",
  "stockup_execution_manage",
  "stockup_request_create",
  "stockup_request_accept",
  "stockup_execution_update",
  "stockup_shipment_update",
  "stockup_split_shipment",
  "stockup_receipt_confirm",
  "container_loading_manage",
  "container_loading_confirm",
  "stockup_cost_edit",
  "stockup_cost_review",
  "stockup_cost_lock",
  "stockup_supplier_view",
  "production_sync",
]);
const STOCKUP_PERMISSION_KEYS = Object.freeze([...STOCKUP_VIEW_PERMISSION_KEYS, ...STOCKUP_MANAGE_PERMISSION_KEYS]);
const INTERNAL_SYNC_PERMISSION_KEYS = Object.freeze([
  "inventory_sync_run",
  "order_sync_run",
  "product_sync",
  "qualification_sync",
  "asset_sync",
  "warehouse_info_sync",
  "business_chain_sync",
]);
const INTERNAL_ANALYSIS_MANAGE_PERMISSION_KEYS = Object.freeze([
  "inventory_snapshot_manage",
  "inventory_value_manage",
  "inventory_value_month_close",
  "order_analysis_manage",
  "performance_manage",
]);
export const PERMISSION_KEYS = Object.freeze([...PERMISSION_CATALOG.map((item) => item.key), ...LEGACY_PERMISSION_KEYS]);
const permissionKeySet = new Set(PERMISSION_KEYS);

export const ROLE_DEFAULT_PERMISSIONS = Object.freeze({
  admin: Object.freeze(PERMISSION_CATALOG.map((item) => item.key)),
  direct: Object.freeze([
    "product_view",
    "distribution_price",
    "sales_price",
    "direct_price",
    "inventory",
    "domestic_inventory_view",
    "qualifications",
    "assets",
    "warehouse_info",
    "after_sales_report",
    "warehouse_return_query",
    "warehouse_ticket_report",
    "quick_nav",
    "tongzhou_ai",
    "api_access",
    "miaoshou_alias",
    "ozon_orders",
    "ozon_order_push",
    "ozon_config",
    "stockup_request_create",
    "stockup_request_view_own",
    "product_launch_view",
    "product_launch_submit",
  ]),
  warehouse: Object.freeze([
    "product_view",
    "domestic_inventory_view",
    "domestic_inventory_receive",
    "domestic_inventory_issue",
    "domestic_inventory_transfer",
    "domestic_inventory_adjust",
    "after_sales_warehouse",
    "warehouse_ticket_warehouse",
    "warehouse_qualification_coverage",
    "stockup_request_view_all",
    "stockup_receipt_confirm",
  ]),
  distributor: Object.freeze([
    "product_view",
    "distribution_price",
    "sales_price",
    "inventory",
    "qualifications",
    "assets",
    "warehouse_info",
    "quick_nav",
    "tongzhou_ai",
    "api_access",
  ]),
  guest: Object.freeze([]),
});

const REQUIRED_ADMIN_PERMISSIONS = new Set(["operations", "users", "shop_wallet_view", "shop_wallet_manage"]);
const DIRECT_PRICE_DENIED_ROLES = new Set(["distributor", "guest"]);
const SHOP_DAILY_PERMISSION_KEYS = ["shop_daily_view", "shop_daily_edit", "shop_wallet_view", "shop_wallet_manage"];
const SHOP_DAILY_DENIED_ROLES = new Set(["warehouse", "distributor", "guest"]);
const PERFORMANCE_COST_DENIED_ROLES = new Set(["distributor", "guest"]);
const SYSTEM_MANAGEMENT_DENIED_ROLES = new Set(["direct", "warehouse", "distributor", "guest"]);
const WAREHOUSE_COLLABORATION_DENIED_ROLES = new Set(["distributor", "guest"]);
const MIAOSHOU_DENIED_ROLES = new Set(["distributor", "guest"]);
const OZON_DENIED_ROLES = new Set(["distributor", "guest"]);
const STOCKUP_DENIED_ROLES = new Set(["distributor", "guest"]);
const INTERNAL_SYNC_DENIED_ROLES = new Set(["distributor", "guest"]);
const DOMESTIC_INVENTORY_DENIED_ROLES = new Set(["distributor", "guest"]);
const DOMESTIC_INVENTORY_PERMISSION_KEYS = Object.freeze(["domestic_inventory_view", "domestic_inventory_receive", "domestic_inventory_issue", "domestic_inventory_transfer", "domestic_inventory_adjust", "domestic_inventory_manage"]);
const COLLABORATION_TASK_PERMISSION_KEYS = Object.freeze(["collaboration_task_view", "collaboration_task_publish"]);
// 开品需求含内部开发计划与目标成本，不开放给分销商和访客。
const PRODUCT_LAUNCH_PERMISSION_KEYS = Object.freeze(["product_launch_view", "product_launch_submit", "product_launch_manage"]);
const PRODUCT_LAUNCH_DENIED_ROLES = new Set(["distributor", "guest"]);
const ADMIN_ONLY_PERMISSION_KEYS = Object.freeze(["business_chain_view", "business_chain_sync", "system_backup"]);
const WAREHOUSE_ALLOWED_PERMISSIONS = new Set(["product_view", "domestic_inventory_view", "domestic_inventory_receive", "domestic_inventory_issue", "domestic_inventory_transfer", "domestic_inventory_adjust", "domestic_inventory_manage", "after_sales_report", "after_sales_warehouse", "warehouse_ticket_warehouse", "warehouse_qualification_coverage", "stockup_request_view_all", "stockup_receipt_confirm"]);

function roleOf(user) {
  return ["admin", "direct", "warehouse", "distributor"].includes(user?.role) ? user.role : "guest";
}

function uniqueStrings(values) {
  return Array.from(new Set((Array.isArray(values) ? values : [])
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)));
}

export function normalizePermissionOverrides(value) {
  const allow = uniqueStrings(value?.allow).filter((key) => permissionKeySet.has(key));
  const deny = uniqueStrings(value?.deny).filter((key) => permissionKeySet.has(key));
  return { allow, deny };
}

function addPermission(values, permission) {
  if (!values.includes(permission)) values.push(permission);
}

export function migrateLegacyPermissionOverrides(role, value) {
  const overrides = normalizePermissionOverrides(value);
  const allowedLegacyMiaoshou = overrides.allow.includes("miaoshou");
  const allowedLegacyStockup = overrides.allow.includes("stockup");
  const deniedLegacyStockup = overrides.deny.includes("stockup");
  const hadGlobalOperations = overrides.allow.includes("operations") && !overrides.deny.includes("operations") && role !== "admin";
  const legacyEffective = new Set([...(ROLE_DEFAULT_PERMISSIONS[role] || []), ...overrides.allow]);
  if (hadGlobalOperations) {
    const legacyOperationMappings = [
      ["product_view", "product_sync"],
      ["qualifications", "qualification_sync"],
      ["assets", "asset_sync"],
      ["warehouse_info", "warehouse_info_sync"],
      ["inventory_sync", "inventory_sync_run"],
      ["inventory_snapshots", "inventory_snapshot_manage"],
      ["inventory_value", "inventory_value_manage"],
      ["order_analysis", "order_analysis_manage"],
      ["performance_analysis", "performance_manage"],
    ];
    for (const [viewPermission, operationPermission] of legacyOperationMappings) {
      if (legacyEffective.has(viewPermission)) addPermission(overrides.allow, operationPermission);
    }
  }
  if (overrides.allow.includes("movement_sync") && !overrides.deny.includes("movement_sync")) {
    addPermission(overrides.allow, "order_sync_run");
  }
  if (allowedLegacyMiaoshou && overrides.allow.includes("operations") && !overrides.deny.includes("operations") && role !== "admin") {
    // 旧版用 miaoshou + operations 表示妙手管理能力。迁移为妙手域内权限后，
    // 即可安全移除非管理员的全局 operations 权限。
    for (const permission of ["miaoshou_listing", "miaoshou_automation", "miaoshou_config"]) {
      addPermission(overrides.allow, permission);
    }
  }
  if (allowedLegacyStockup) {
    for (const permission of STOCKUP_VIEW_PERMISSION_KEYS) addPermission(overrides.allow, permission);
    // 历史上只有 stockup + operations 才能执行备货写操作。迁移时把这组能力
    // 收敛为备货域内的细权限，避免继续保留全局管理权。
    if (overrides.allow.includes("operations") && !overrides.deny.includes("operations") && role !== "admin") {
      for (const permission of STOCKUP_MANAGE_PERMISSION_KEYS) addPermission(overrides.allow, permission);
    }
  }
  if (deniedLegacyStockup) {
    for (const permission of STOCKUP_PERMISSION_KEYS) addPermission(overrides.deny, permission);
  }
  return overrides;
}

export function normalizeDataScopes(value) {
  return {
    countries: uniqueStrings(value?.countries),
    warehouseIds: uniqueStrings(value?.warehouseIds),
    skus: uniqueStrings(value?.skus).map((sku) => sku.toUpperCase()),
  };
}

export function effectivePermissions(user) {
  const role = roleOf(user);
  const overrides = sanitizePermissionUpdate(role, user?.permissionOverrides);
  const rolePermissions = Array.isArray(user?.rolePermissions)
    ? uniqueStrings(user.rolePermissions).filter((key) => permissionKeySet.has(key))
    : (ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.guest);
  const effective = new Set(rolePermissions);
  for (const permission of overrides.allow) effective.add(permission);

  // 兼容历史“妙手 ERP”总权限：原先普通账号可使用别名匹配，只有同时具备
  // 全局管理权限的账号可以配置、上架和执行自动运单。细权限显式拒绝仍优先。
  if (effective.has("miaoshou")) {
    effective.add("miaoshou_alias");
    if (effective.has("operations")) {
      effective.add("miaoshou_listing");
      effective.add("miaoshou_automation");
      effective.add("miaoshou_config");
    }
  }
  if (effective.has("stockup")) {
    for (const permission of STOCKUP_VIEW_PERMISSION_KEYS) effective.add(permission);
  }
  if (effective.has("stockup_workflow_view")) effective.add("stockup_request_view_own");
  if (effective.has("stockup_workflow_manage")) {
    for (const permission of ["stockup_request_create", "stockup_request_accept", "stockup_cost_edit", "stockup_cost_review", "stockup_cost_lock", "stockup_cost_report_view", "stockup_supplier_view"]) effective.add(permission);
  }
  if (effective.has("inventory_value_month_close")) effective.add("inventory_value");
  if (effective.has("stockup_execution_view")) effective.add("stockup_request_view_all");
  if (effective.has("product_launch_submit") || effective.has("product_launch_manage")) effective.add("product_launch_view");
  if (effective.has("stockup_execution_manage")) {
    for (const permission of ["stockup_request_view_all", "stockup_execution_update", "stockup_shipment_update", "stockup_receipt_confirm", "container_loading_view", "container_loading_manage", "container_loading_confirm", "stockup_supplier_view"]) effective.add(permission);
  }
  if (effective.has("stockup_shipment_update")) {
    effective.add("container_loading_view");
    effective.add("container_loading_manage");
  }
  // Warehouse users created before this scoped read-only permission existed
  // receive it automatically. An explicit user deny below still wins.
  if (role === "warehouse") effective.add("warehouse_qualification_coverage");
  if (effective.has("container_loading_manage") || effective.has("container_loading_confirm")) effective.add("container_loading_view");
  for (const permission of overrides.deny) effective.delete(permission);

  if (DIRECT_PRICE_DENIED_ROLES.has(role)) effective.delete("direct_price");
  if (SHOP_DAILY_DENIED_ROLES.has(role)) for (const permission of SHOP_DAILY_PERMISSION_KEYS) effective.delete(permission);
  if (PERFORMANCE_COST_DENIED_ROLES.has(role)) {
    effective.delete("performance_cost");
    effective.delete("performance_profit");
    effective.delete("inventory_value");
  }
  if (SYSTEM_MANAGEMENT_DENIED_ROLES.has(role)) {
    effective.delete("users");
    effective.delete("operations");
  }
  if (WAREHOUSE_COLLABORATION_DENIED_ROLES.has(role)) {
    effective.delete("inventory_reconciliation");
    effective.delete("after_sales_report");
    effective.delete("after_sales_warehouse");
    effective.delete("warehouse_return_query");
    effective.delete("warehouse_ticket_report");
    effective.delete("warehouse_ticket_warehouse");
    effective.delete("warehouse_qualification_coverage");
    effective.delete("warehouse_liability_settlement");
    for (const permission of COLLABORATION_TASK_PERMISSION_KEYS) effective.delete(permission);
  }
  if (MIAOSHOU_DENIED_ROLES.has(role)) {
    effective.delete("miaoshou");
    for (const permission of MIAOSHOU_PERMISSION_KEYS) effective.delete(permission);
  }
  if (OZON_DENIED_ROLES.has(role)) {
    for (const permission of OZON_PERMISSION_KEYS) effective.delete(permission);
  }
  if (STOCKUP_DENIED_ROLES.has(role)) {
    effective.delete("stockup");
    for (const permission of STOCKUP_PERMISSION_KEYS) effective.delete(permission);
  }
  if (INTERNAL_SYNC_DENIED_ROLES.has(role)) {
    for (const permission of INTERNAL_SYNC_PERMISSION_KEYS) effective.delete(permission);
    for (const permission of INTERNAL_ANALYSIS_MANAGE_PERMISSION_KEYS) effective.delete(permission);
  }
  if (DOMESTIC_INVENTORY_DENIED_ROLES.has(role)) {
    for (const permission of DOMESTIC_INVENTORY_PERMISSION_KEYS) effective.delete(permission);
  }
  if (PRODUCT_LAUNCH_DENIED_ROLES.has(role)) {
    for (const permission of PRODUCT_LAUNCH_PERMISSION_KEYS) effective.delete(permission);
  }
  if (role !== "admin") {
    for (const permission of ADMIN_ONLY_PERMISSION_KEYS) effective.delete(permission);
  }
  if (role === "warehouse") {
    for (const permission of [...effective]) {
      if (!WAREHOUSE_ALLOWED_PERMISSIONS.has(permission)) effective.delete(permission);
    }
  }
  if (role === "admin") {
    for (const permission of REQUIRED_ADMIN_PERMISSIONS) effective.add(permission);
  }
  return PERMISSION_KEYS.filter((key) => effective.has(key));
}

export function hasPermission(authOrUser, permission) {
  if (!permissionKeySet.has(permission)) return false;
  const user = authOrUser?.user || authOrUser;
  return effectivePermissions(user).includes(permission);
}

export function permissionConfiguration() {
  const deniedForRole = (role) => PERMISSION_CATALOG
    .map((item) => item.key)
    .filter((permission) => !sanitizePermissionUpdate(role, { allow: [permission], deny: [] }).allow.includes(permission));
  return {
    permissionCatalog: PERMISSION_CATALOG,
    roleDefaults: ROLE_DEFAULT_PERMISSIONS,
    hardRules: {
      directDenied: deniedForRole("direct"),
      warehouseDenied: deniedForRole("warehouse"),
      distributorDenied: deniedForRole("distributor"),
      guestDenied: deniedForRole("guest"),
      adminRequired: Array.from(REQUIRED_ADMIN_PERMISSIONS),
      adminOnly: ADMIN_ONLY_PERMISSION_KEYS,
    },
  };
}

export function sanitizePermissionUpdate(role, input) {
  const overrides = migrateLegacyPermissionOverrides(role, input);
  const permissionImplications = [
    ["inventory_snapshot_manage", "inventory_snapshots"],
    ["inventory_value_manage", "inventory_value"],
    ["inventory_value_month_close", "inventory_value"],
    ["order_analysis_manage", "order_analysis"],
    ["performance_manage", "performance_analysis"],
    ["stockup_workflow_manage", "stockup_workflow_view"],
    ["stockup_recommendations_manage", "stockup_recommendations_view"],
    ["stockup_execution_manage", "stockup_execution_view"],
    ["stockup_request_create", "stockup_request_view_own"],
    ["stockup_request_accept", "stockup_request_view_all"],
    ["stockup_execution_update", "stockup_request_view_all"],
    ["stockup_shipment_update", "stockup_request_view_all"],
    ["stockup_receipt_confirm", "stockup_request_view_all"],
    ["container_loading_manage", "container_loading_view"],
    ["container_loading_confirm", "container_loading_view"],
    ["stockup_cost_edit", "stockup_request_view_all"],
    ["stockup_cost_review", "stockup_request_view_all"],
    ["stockup_cost_lock", "stockup_request_view_all"],
    ["production_sync", "production_view"],
    ["business_chain_sync", "business_chain_view"],
    ["domestic_inventory_receive", "domestic_inventory_view"],
    ["domestic_inventory_issue", "domestic_inventory_view"],
    ["domestic_inventory_transfer", "domestic_inventory_view"],
    ["domestic_inventory_adjust", "domestic_inventory_view"],
    ["domestic_inventory_manage", "domestic_inventory_view"],
    ["collaboration_task_publish", "collaboration_task_view"],
    ["product_launch_submit", "product_launch_view"],
    ["product_launch_manage", "product_launch_view"],
  ];
  for (const [operationPermission, viewPermission] of permissionImplications) {
    if (overrides.allow.includes(operationPermission) && !overrides.deny.includes(operationPermission)) {
      addPermission(overrides.allow, viewPermission);
      overrides.deny = overrides.deny.filter((permission) => permission !== viewPermission);
    }
  }
  if (DIRECT_PRICE_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => key !== "direct_price");
  }
  if (SHOP_DAILY_DENIED_ROLES.has(role)) overrides.allow = overrides.allow.filter((key) => !SHOP_DAILY_PERMISSION_KEYS.includes(key));
  if (PERFORMANCE_COST_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !["performance_cost", "performance_profit", "inventory_value"].includes(key));
  }
  if (SYSTEM_MANAGEMENT_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !["users", "operations"].includes(key));
  }
  if (WAREHOUSE_COLLABORATION_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !["inventory_reconciliation", "after_sales_report", "after_sales_warehouse", "warehouse_return_query", "warehouse_ticket_report", "warehouse_ticket_warehouse", "warehouse_qualification_coverage", "warehouse_liability_settlement", ...COLLABORATION_TASK_PERMISSION_KEYS].includes(key));
  }
  if (MIAOSHOU_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => key !== "miaoshou" && !MIAOSHOU_PERMISSION_KEYS.includes(key));
  }
  if (OZON_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !OZON_PERMISSION_KEYS.includes(key));
  }
  if (STOCKUP_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => key !== "stockup" && !STOCKUP_PERMISSION_KEYS.includes(key));
  }
  if (INTERNAL_SYNC_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !INTERNAL_SYNC_PERMISSION_KEYS.includes(key) && !INTERNAL_ANALYSIS_MANAGE_PERMISSION_KEYS.includes(key));
  }
  if (DOMESTIC_INVENTORY_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !DOMESTIC_INVENTORY_PERMISSION_KEYS.includes(key));
  }
  if (PRODUCT_LAUNCH_DENIED_ROLES.has(role)) {
    overrides.allow = overrides.allow.filter((key) => !PRODUCT_LAUNCH_PERMISSION_KEYS.includes(key));
  }
  if (role !== "admin") {
    overrides.allow = overrides.allow.filter((key) => !ADMIN_ONLY_PERMISSION_KEYS.includes(key));
  }
  if (role === "warehouse") {
    overrides.allow = overrides.allow.filter((key) => WAREHOUSE_ALLOWED_PERMISSIONS.has(key));
    overrides.deny = overrides.deny.filter((key) => WAREHOUSE_ALLOWED_PERMISSIONS.has(key));
  }
  if (role === "admin") {
    overrides.deny = overrides.deny.filter((key) => !REQUIRED_ADMIN_PERMISSIONS.has(key));
  }
  return overrides;
}

export function isWithinDataScope(item, dataScopes) {
  const scopes = normalizeDataScopes(dataScopes);
  const country = String(item?.country || "").trim();
  const skuValues = [item?.sku, item?.skuNo, item?.countrySku]
    .map((value) => String(value || "").trim().toUpperCase())
    .filter(Boolean);
  if (scopes.countries.length && !scopes.countries.includes(country)) return false;
  if (scopes.skus.length && !skuValues.some((sku) => scopes.skus.includes(sku))) return false;
  return true;
}

const directPriceFields = ["directPrice", "directCurrency", "directCostPrice", "directCostCurrency"];
const distributionPriceFields = ["distributionPrice", "distributionCurrency", "distributionCost", "distributionCostPrice", "distributionCostCurrency"];
const salesPriceFields = ["salesPrice", "salesCurrency"];
const inventoryFields = ["stockQty", "lockedQty", "inTransitQty", "warehouseTotalQty", "warehouseBreakdown", "warehouseSyncedAt", "dataGap", "status", "alert"];

function omitFields(value, fields) {
  const result = { ...value };
  for (const field of fields) delete result[field];
  return result;
}

export function projectCatalogProduct(product, user) {
  let result = omitFields(product, ["raw"]);
  if (!hasPermission(user, "direct_price")) result = omitFields(result, directPriceFields);
  if (!hasPermission(user, "distribution_price")) result = omitFields(result, distributionPriceFields);
  if (!hasPermission(user, "sales_price")) result = omitFields(result, salesPriceFields);
  if (!hasPermission(user, "inventory")) result = omitFields(result, inventoryFields);
  return result;
}

export function projectProductBase(product, user) {
  const sensitiveCostFields = ["latestCostBatchId", "latestLandedUnitCostCny", "latestCostEffectiveAt"];
  const projected = omitFields(product, ["raw"]);
  return hasPermission(user, "performance_cost") ? projected : omitFields(projected, sensitiveCostFields);
}
