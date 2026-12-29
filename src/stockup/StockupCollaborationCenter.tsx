import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, Calculator, ClipboardList, CircleDollarSign, PackageCheck, Plus, RefreshCw, Route, ShoppingCart, Sparkles, Tags, Truck, Warehouse } from "lucide-react";
import {
  AuthUser,
  CatalogProduct,
  WarehouseConnection,
  createStockupCollaborationRequest,
  fetchStockupCollaborationNotifications,
  fetchStockupCollaborationProducts,
  fetchStockupCollaborationReceipts,
  fetchStockupCollaborationRequest,
  fetchStockupCollaborationRequests,
  fetchStockupCollaborationShipments,
  fetchStockupCollaborationWarehouses,
} from "../api";
import type { StockupReceipt, StockupRequest, StockupRequestListPayload, StockupShipment, StockupWarehouseOption } from "./types";
import { CostSettlementWorkspace } from "./CostSettlementWorkspace";
import { ExecutionQueue } from "./ExecutionQueue";
import { MonthlyCostReport } from "./MonthlyCostReport";
import { MyRequests } from "./MyRequests";
import { ProcurementWorkspace } from "./ProcurementWorkspace";
import { ProductCodingWorkspace } from "./ProductCodingWorkspace";
import { RequestCreatePanel } from "./RequestCreatePanel";
import { RequestDetailDrawer } from "./RequestDetailDrawer";
import { ShipmentWorkspace } from "./ShipmentWorkspace";
import { SpotDispatchWorkspace } from "./SpotDispatchWorkspace";
import { WarehouseOperationsWorkbench } from "./WarehouseOperationsWorkbench";
import "./stockup-collaboration.css";
import "./stockup-v3.css";
import "./warehouse-operations.css";
import "./workflow-guidance.css";

export type StockupCollaborationSection = "requests" | "procurement" | "execution" | "coding" | "warehouse" | "logistics" | "costs" | "report";

type Props = {
  user: AuthUser;
  products: CatalogProduct[];
  warehouses?: WarehouseConnection[];
  initialSection?: StockupCollaborationSection;
};

function allowed(user: AuthUser, permission: string, legacy: string[] = []) {
  if (user.role === "admin") return true;
  return user.permissions?.includes(permission) || legacy.some((key) => user.permissions?.includes(key));
}

export function StockupCollaborationCenter({ user, products, warehouses = [], initialSection = "requests" }: Props) {
  const [section, setSection] = useState<StockupCollaborationSection>(initialSection);
  const [payload, setPayload] = useState<StockupRequestListPayload | null>(null);
  const [shipments, setShipments] = useState<StockupShipment[]>([]);
  const [receipts, setReceipts] = useState<StockupReceipt[]>([]);
  const [costReceiptId, setCostReceiptId] = useState("");
  const [selected, setSelected] = useState<StockupRequest | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [unread, setUnread] = useState(0);
  const [warehouseOptions, setWarehouseOptions] = useState<StockupWarehouseOption[]>(warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, country: warehouse.country, status: warehouse.status, address: "", contactName: "", contactPhone: "" })));
  const [projectTeams, setProjectTeams] = useState<Array<{ id: string; name: string }>>([]);
  const [defaultProjectTeamId, setDefaultProjectTeamId] = useState("");
  const [productOptions, setProductOptions] = useState<CatalogProduct[]>(products);
  const [procurementHandoff, setProcurementHandoff] = useState<{ requestId: string; token: number }>({ requestId: "", token: 0 });
  const [warehouseHandoff, setWarehouseHandoff] = useState<{ requestId: string; token: number }>({ requestId: "", token: 0 });
  const [shipmentHandoff, setShipmentHandoff] = useState<{ requestId: string; token: number }>({ requestId: "", token: 0 });
  const openedDeepLink = useRef("");

  const permissions = useMemo(() => ({
    canCreate: allowed(user, "stockup_request_create", ["stockup_workflow_manage"]),
    canAccept: allowed(user, "stockup_request_accept", ["stockup_workflow_manage"]),
    canExecute: allowed(user, "stockup_execution_update", ["stockup_execution_manage"]),
    canWarehouseView: allowed(user, "stockup_execution_view", ["stockup_execution_update", "stockup_execution_manage", "stockup_workflow_manage"]),
    canWarehouseManage: allowed(user, "stockup_execution_update", ["stockup_execution_manage", "stockup_workflow_manage"]),
    canShip: allowed(user, "stockup_shipment_update", ["stockup_execution_manage"]),
    canSplit: allowed(user, "stockup_split_shipment", ["stockup_workflow_manage"]),
    canReceive: allowed(user, "stockup_receipt_confirm", ["stockup_execution_manage"]),
    canCost: allowed(user, "stockup_cost_edit", ["stockup_workflow_manage"]),
    canLock: allowed(user, "stockup_cost_lock", ["stockup_workflow_manage"]),
    canReport: allowed(user, "stockup_cost_report_view", ["stockup_workflow_manage"]),
    canWorkflowManage: allowed(user, "stockup_workflow_manage"),
  }), [user]);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [requestData, shipmentData, receiptData, notificationData, warehouseData, productData] = await Promise.all([
        fetchStockupCollaborationRequests({ pageSize: 100 }),
        fetchStockupCollaborationShipments(),
        fetchStockupCollaborationReceipts({ lifecycle: "all" }),
        fetchStockupCollaborationNotifications(),
        fetchStockupCollaborationWarehouses(),
        fetchStockupCollaborationProducts(),
      ]);
      setPayload(requestData);
      setShipments(shipmentData.shipments);
      setReceipts(receiptData.receipts);
      setUnread(notificationData.unread);
      setWarehouseOptions(warehouseData.warehouses);
      setProjectTeams(warehouseData.projectTeams || []);
      setDefaultProjectTeamId(warehouseData.defaultTeamId || "");
      setProductOptions(productData.products || []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "备货协同数据读取失败");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { setSection(initialSection); }, [initialSection]);
  useEffect(() => { if (warehouses.length) setWarehouseOptions(warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, country: warehouse.country, status: warehouse.status, address: "", contactName: "", contactPhone: "" }))); }, [warehouses]);
  useEffect(() => { void loadAll(); }, [loadAll]);
  useEffect(() => {
    const requestId = new URLSearchParams(window.location.search).get("stockupRequest") || "";
    if (!requestId || openedDeepLink.current === requestId) return;
    openedDeepLink.current = requestId;
    setSection("execution");
    void fetchStockupCollaborationRequest(requestId)
      .then((result) => setSelected(result.request))
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : "备货需求读取失败"));
  }, []);

  async function loadDetail(requestId: string) {
    const result = await fetchStockupCollaborationRequest(requestId);
    return result.request;
  }

  async function openDetail(request: StockupRequest) {
    setError("");
    try { setSelected(await loadDetail(request.id)); }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : "需求详情读取失败"); }
  }

  async function reloadSelected() {
    await loadAll(true);
    if (selected) setSelected(await loadDetail(selected.id));
  }

  const sections = [
    { id: "requests" as const, label: "我的需求", detail: "提交与查看进度", icon: ClipboardList, visible: true },
    { id: "procurement" as const, label: "现货采购", detail: "1688 订单与 SKU", icon: ShoppingCart, visible: permissions.canAccept || permissions.canExecute },
    { id: "execution" as const, label: "供应链执行", detail: "受理、采购与生产", icon: PackageCheck, visible: permissions.canAccept || permissions.canExecute },
    { id: "coding" as const, label: "新品编码", detail: "临时商品转正式 SKU", icon: Tags, visible: permissions.canWorkflowManage },
    { id: "warehouse" as const, label: "国内仓作业", detail: "签收、验货与发运分流", icon: Warehouse, visible: permissions.canWarehouseView || permissions.canCost },
    { id: "logistics" as const, label: "物流与到仓", detail: "发运、ETA与收货", icon: Truck, visible: permissions.canShip || permissions.canReceive },
    { id: "costs" as const, label: "成本结算", detail: "费用归集与锁定", icon: CircleDollarSign, visible: permissions.canCost || permissions.canLock },
    { id: "report" as const, label: "月度成本", detail: "SKU加权到仓成本", icon: Calculator, visible: permissions.canReport },
  ].filter((item) => item.visible);
  const legacyRequests = (payload?.items || []).filter((item) => item.workflowVersion !== 2);
  const legacyShipments = shipments.filter((item) => item.workflowVersion !== 2);
  const legacyReceipts = receipts.filter((item) => {
    const shipment = shipments.find((candidate) => candidate.id === item.shipmentId);
    return !shipment?.workflowVersion || shipment.workflowVersion !== 2;
  });
  const hasLegacyLogistics = legacyRequests.length > 0 || legacyShipments.length > 0 || legacyReceipts.length > 0;

  const pageHeaders: Record<string, [string, string]> = {
    requests: ["备货单", "提交需求，跟踪受理与到仓进度"],
    execution: ["供应链执行", "按状态筛选，打开单据查看下一步"],
    coding: ["新品编码", "直接新建产品，或将临时商品转为正式 SKU"],
    logistics: ["物流与到仓", "创建出运计划，跟踪交货与收货"],
    costs: ["成本结算", "选择到仓批次，核对费用与分摊"],
    report: ["月度成本", "按实际到仓月份汇总已锁定批次"],
  };
  const compact = pageHeaders[section];
  return <main className={compact ? "stockup-collaboration-page supply-compact" : "stockup-collaboration-page"}>
    <section className="sc-hero">
      {compact ? <div className="supply-context">
        <h1>{compact[0]}</h1>
        <span>{compact[1]}</span>
      </div> : (
      <div><span className="sc-eyebrow"><i /> STOCKUP COLLABORATION</span><h1>备货协同中心</h1><p>从一张简单需求开始，采购、生产、物流、到仓和成本沿同一条航线协作。</p><div className="sc-hero-route"><span>需求</span><i /><span>执行</span><i /><span>发运</span><i /><span>到仓</span><i /><span>成本</span></div></div>
      )}
      <div className="sc-hero-actions"><button className="sc-notification-button" type="button" aria-label={`进度通知，${unread} 条未读`} title="未读进度通知"><BellRing size={18} /><b>进度通知</b><span>{unread}</span></button><button className="sc-button sc-button-secondary" disabled={loading} onClick={() => void loadAll()}><RefreshCw className={loading ? "spin" : ""} size={17} />刷新</button>{permissions.canCreate ? <button className="sc-button sc-button-primary" onClick={() => setShowCreate(true)}><Plus size={18} />新建需求</button> : null}</div>
      {!compact && <div className="sc-hero-mark"><Route size={46} /><span>同舟协同航线</span></div>}
    </section>

    <nav className="sc-tabs" aria-label="备货协同功能">
      {sections.map(({ id, label, detail, icon: Icon }) => (
        <button className={section === id ? "is-active" : ""} key={id} onClick={() => setSection(id)}
          aria-current={section === id ? "page" : undefined} title={detail}>
          <Icon size={18} /><span><b>{label}</b>{!compact && <small>{detail}</small>}</span>
        </button>
      ))}
    </nav>
    {error ? <div className="sc-alert sc-alert-danger">{error}</div> : null}
    {notice ? <div className={`sc-alert ${notice.tone === "success" ? "sc-alert-success" : "sc-alert-warning"}`}>{notice.text}</div> : null}

    {section === "requests" ? <MyRequests payload={payload} loading={loading} onOpen={(request) => void openDetail(request)} /> : null}
    {section === "procurement" ? <ProcurementWorkspace requests={payload?.items || []} canManage={permissions.canExecute || permissions.canAccept} initialRequestId={procurementHandoff.requestId} handoffToken={procurementHandoff.token} onChanged={() => loadAll(true)} onHandoff={(requestId) => { setWarehouseHandoff((current) => ({ requestId, token: current.token + 1 })); setSection("warehouse"); }} /> : null}
    {section === "execution" ? <ExecutionQueue total={payload?.total || 0} requests={payload?.items || []} loading={loading} onOpen={(request) => { if (!request.packingFlow && request.workflowVersion === 2 && ["inventory_ready", "inventory_reserved", "wms_created", "instruction_issued"].includes(request.status)) { if (request.status === "inventory_ready") setShipmentHandoff((current) => ({ requestId: request.id, token: current.token + 1 })); setSection("logistics"); return; } void openDetail(request); }} /> : null}
    {section === "coding" ? <ProductCodingWorkspace /> : null}
    {section === "warehouse" ? <WarehouseOperationsWorkbench requests={payload?.items || []} canManage={permissions.canWarehouseManage} canCost={permissions.canCost} initialRequestId={warehouseHandoff.requestId} handoffToken={warehouseHandoff.token} onChanged={() => loadAll(true)} /> : null}
    {section === "logistics" ? <><SpotDispatchWorkspace requests={payload?.items || []} shipments={shipments.filter((item) => item.workflowVersion === 2)} canShip={permissions.canShip} canSplit={permissions.canSplit} canReceive={permissions.canReceive} initialRequestId={shipmentHandoff.requestId} handoffToken={shipmentHandoff.token} onHandoffConsumed={() => setShipmentHandoff((current) => ({ ...current, requestId: "" }))} onStartCosting={(receiptId) => { setCostReceiptId(receiptId); setSection("costs"); }} onChanged={() => loadAll(true)} />{hasLegacyLogistics ? <details className="sc-legacy-logistics"><summary><span>历史出运记录（旧流程）</span><small>{legacyShipments.length} 个批次，仅用于查询和完成原有单据</small></summary><ShipmentWorkspace requests={legacyRequests} shipments={legacyShipments} receipts={legacyReceipts} warehouses={warehouseOptions} canShip={permissions.canShip} canReceive={permissions.canReceive} loadRequest={loadDetail} onStartCosting={(receiptId) => { setCostReceiptId(receiptId); setSection("costs"); }} onChanged={() => loadAll(true)} /></details> : null}</> : null}
    {section === "costs" ? <CostSettlementWorkspace receipts={receipts} initialReceiptId={costReceiptId} canEdit={permissions.canCost} canLock={permissions.canLock} loadRequest={loadDetail} onChanged={() => loadAll(true)} /> : null}
    {section === "report" ? <MonthlyCostReport canManage={permissions.canLock} /> : null}

    {!compact && <section className="sc-guidance"><Sparkles size={18} /><div><b>无需再记复杂步骤</b><span>系统根据当前角色和单据状态，只展示下一步要处理的动作。</span></div></section>}

    {showCreate ? <RequestCreatePanel products={productOptions} warehouses={warehouseOptions} projectTeams={projectTeams} defaultProjectTeamId={defaultProjectTeamId} onClose={() => setShowCreate(false)} onSave={async (data) => { const result = await createStockupCollaborationRequest(data); setShowCreate(false); await loadAll(true); setSelected((await fetchStockupCollaborationRequest(result.requestId)).request); const notification = result.notification; setNotice(notification ? { tone: notification.status === "sent" ? "success" : "warning", text: notification.message } : null); }} /> : null}
    {selected ? <RequestDetailDrawer request={selected} canAccept={permissions.canAccept} canExecute={permissions.canExecute} canWarehouseManage={permissions.canWarehouseManage} canShip={permissions.canShip} canCost={permissions.canCost} canWorkflowManage={permissions.canWorkflowManage} onClose={() => setSelected(null)} onChanged={reloadSelected} onNavigate={(target) => { if (target === "procurement") setProcurementHandoff((current) => ({ requestId: selected.id, token: current.token + 1 })); setSelected(null); setSection(target); }} /> : null}
  </main>;
}
