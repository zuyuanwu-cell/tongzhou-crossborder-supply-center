import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, Boxes, CalendarClock, Check, ChevronRight, CircleDollarSign, ClipboardCheck, Factory, PackageCheck, PackagePlus, Plus, Route, Send, Truck, Undo2, X } from "lucide-react";
import { changeStockupCollaborationRequest, confirmStockupTransferAllocation, createStockupCollaborationTask, recoverStockupFulfillmentReservation, syncStockupTransferAllocation, updateStockupCollaborationTask } from "../api";
import type { StockupExecutionTask, StockupRequest } from "./types";
import { formatStockupDate, statusTone, stockupRequestStageLabel, stockupRequestStageTone, stockupTaskStatusLabels } from "./status";
import { ProgressTimeline } from "./ProgressTimeline";
import { RouteConfirmationPanel } from "./RouteConfirmationPanel";
import { OutsourcingLinkPanel } from "./OutsourcingLinkPanel";
import { AddRequestProductsPanel } from "./AddRequestProductsPanel";
import { StockupPackingDraftPanel } from "./StockupPackingDraftPanel";
import { StockupExportActions } from "./StockupExportActions";

type Props = {
  request: StockupRequest;
  canAccept: boolean;
  canExecute: boolean;
  canWarehouseManage: boolean;
  canShip: boolean;
  canCost: boolean;
  canWorkflowManage: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onNavigate: (section: "procurement" | "coding" | "execution" | "warehouse" | "logistics" | "costs") => void;
};

export function RequestDetailDrawer({ request, canAccept, canExecute, canWarehouseManage, canShip, canCost, canWorkflowManage, onClose, onChanged, onNavigate }: Props) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [taskLineId, setTaskLineId] = useState("");
  const [taskForm, setTaskForm] = useState({ plannedQty: 0, supplierName: "", expectedOrderAt: "", expectedCompletedAt: "" });
  const [editingTask, setEditingTask] = useState<StockupExecutionTask | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const [addProductsOpen, setAddProductsOpen] = useState(false);
  const [outsourcingOpen, setOutsourcingOpen] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState<"cancel" | "rollback" | "">("");
  const [lifecycleReason, setLifecycleReason] = useState("");
  const [progressForm, setProgressForm] = useState({ status: "in_progress", orderedQty: 0, completedQty: 0, expectedCompletedAt: "", exceptionType: "", exceptionNote: "" });

  const taskGroups = useMemo(() => Object.fromEntries((request.lines || []).map((line) => [line.id, (request.tasks || []).filter((task) => task.lineId === line.id)])), [request.lines, request.tasks]);
  const arrivalTotals = useMemo(() => request.lines.reduce((result, line) => ({
    requested: result.requested + line.requestedQty,
    purchaseReceived: result.purchaseReceived + (line.purchaseReceivedQty || 0),
    warehouseExpected: result.warehouseExpected + (line.warehouseExpectedQty || 0),
    warehouseGood: result.warehouseGood + (line.warehouseGoodQty || line.fulfilledQty || 0),
  }), { requested: 0, purchaseReceived: 0, warehouseExpected: 0, warehouseGood: 0 }), [request.lines]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (addProductsOpen) setAddProductsOpen(false);
      else if (lifecycleAction) setLifecycleAction("");
      else if (editingTask) setEditingTask(null);
      else if (taskLineId) setTaskLineId("");
      else if (!busy) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [addProductsOpen, busy, editingTask, lifecycleAction, onClose, taskLineId]);

  async function run(label: string, action: () => Promise<unknown>) {
    setBusy(label);
    setError("");
    try { await action(); await onChanged(); }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : "操作失败"); }
    finally { setBusy(""); }
  }

  async function claimAndOpenRoute() {
    setBusy("claim");
    setError("");
    try {
      await changeStockupCollaborationRequest(request.id, "accept");
      await onChanged();
      setRouteOpen(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "操作失败");
    } finally {
      setBusy("");
    }
  }

  function openTask(lineId: string) {
    const line = request.lines.find((item) => item.id === lineId);
    const planned = (taskGroups[lineId] || []).reduce((sum, task) => sum + task.plannedQty, 0);
    setTaskLineId(lineId);
    setTaskForm({ plannedQty: Math.max(0, Number(line?.requestedQty || 0) - planned), supplierName: "", expectedOrderAt: "", expectedCompletedAt: "" });
  }

  function openProgress(task: StockupExecutionTask) {
    setEditingTask(task);
    setProgressForm({ status: task.status, orderedQty: task.orderedQty, completedQty: task.completedQty, expectedCompletedAt: task.expectedCompletedAt, exceptionType: task.exceptionType, exceptionNote: task.exceptionNote });
  }

  function handleActionTarget(target: string) {
    if (target === "route_confirmation") { setRouteOpen(true); return; }
    if (target === "outsourcing") { setOutsourcingOpen(true); return; }
    if (target === "transfer") {
      void run("transfer", async () => {
        const transfers = (request.allocations || []).filter((allocation) => allocation.sourceType === "transfer" && allocation.readyQty < allocation.plannedQty);
        for (const allocation of transfers.filter((item) => item.status === "transfer_suggested")) await confirmStockupTransferAllocation(allocation.id);
        for (const allocation of transfers.filter((item) => item.status === "transfer_in_progress")) await syncStockupTransferAllocation(allocation.id);
      });
      return;
    }
    if (target === "reservation_recovery") {
      void run("recovery", async () => {
        const recoveries = (request.allocations || []).filter((allocation) => allocation.status === "reservation_recovery_required");
        for (const allocation of recoveries) await recoverStockupFulfillmentReservation(allocation.id);
      });
      return;
    }
    if (target === "procurement") { onNavigate("procurement"); return; }
    if (target === "warehouse") { onNavigate("warehouse"); return; }
    if (target === "logistics") { onNavigate("logistics"); return; }
    if (target === "costs") { onNavigate("costs"); return; }
    onNavigate("execution");
  }

  function canHandleTarget(target: string) {
    if (target === "route_confirmation") return canAccept || canExecute;
    if (target === "reservation_recovery") return canAccept || canExecute || canWarehouseManage;
    if (target === "outsourcing" || target === "procurement" || target === "execution") return canExecute;
    if (target === "transfer" || target === "warehouse") return canWarehouseManage;
    if (target === "logistics") return canShip;
    if (target === "costs") return canCost;
    return canExecute;
  }

  function handleNextAction() {
    handleActionTarget(request.nextAction?.target || "");
  }

  const packingFlow = request.packingFlow;
  const canHandleNextAction = canHandleTarget(request.nextAction?.target || "");
  const activeAllocations = (request.allocations || []).filter((allocation) => allocation.readyQty < allocation.plannedQty && !["cancelled", "superseded"].includes(allocation.status));
  const parallelActions = [
    activeAllocations.some((allocation) => allocation.sourceType === "transfer" && ["transfer_suggested", "transfer_in_progress"].includes(allocation.status)) ? { target: "transfer", label: "处理跨仓调拨" } : null,
    activeAllocations.some((allocation) => allocation.sourceType === "purchase") ? { target: "procurement", label: "处理采购缺口" } : null,
    activeAllocations.some((allocation) => allocation.sourceType === "outsourced_production") ? { target: "outsourcing", label: "处理委外生产" } : null,
  ].filter((action): action is { target: string; label: string } => Boolean(action && action.target !== request.nextAction?.target && canHandleTarget(action.target)));
  const lifecycleActions = request.lifecycleActions;

  async function submitLifecycleAction() {
    if (!lifecycleAction || !lifecycleReason.trim()) return;
    await run(lifecycleAction, async () => {
      await changeStockupCollaborationRequest(request.id, lifecycleAction, { reason: lifecycleReason.trim() });
      setLifecycleAction("");
      setLifecycleReason("");
    });
  }

  const canAddProducts = request.workflowVersion === 2
    && (canAccept || canExecute || canWorkflowManage)
    && !(request.shipments || []).some((shipment) => !["cancelled", "voided"].includes(shipment.status))
    && !["inventory_reserved", "wms_created", "instruction_issued", "handed_over", "overseas_received", "cost_locked", "cancelled", "rejected", "completed"].includes(request.status);

  const requestLines = <>
      <div className="sc-panel-head compact"><div><span className="sc-eyebrow">PRODUCT LINES</span><h3>产品与执行任务</h3></div><div className="sc-panel-head-actions">{!packingFlow && canAddProducts ? <button type="button" className="sc-button sc-button-secondary" onClick={() => setAddProductsOpen(true)}><PackagePlus size={16} />增加产品</button> : null}{!packingFlow && request.routePlanVersion > 0 && (canAccept || canExecute) && !["inventory_reserved", "wms_created", "instruction_issued", "handed_over", "overseas_received", "cost_locked", "cancelled", "rejected"].includes(request.status) ? <button type="button" className="sc-button sc-button-secondary" onClick={() => setRouteOpen(true)}><Route size={15} />调整执行方案</button> : null}<span className="sc-count-chip">{request.lines.length} 个产品</span></div></div>
      <div className="sc-detail-lines">
        {request.lines.map((line) => (
          <article key={line.id}>
            <div className="sc-line-summary"><span className="sc-product-thumb large">{line.imageUrl ? <img src={line.imageUrl} alt="" /> : <Boxes size={22} />}</span><div><b>{line.sku}</b><span>{line.productName}</span><small>{line.method} · {line.requestedQty} {line.unit}</small>{line.inventoryCheckedAt ? <small>国内可用 {line.domesticAvailableQty || 0} · 已分配库存 {line.domesticAllocatedQty || 0} · 采购缺口 {line.procurementRequiredQty ?? line.requestedQty} {line.unit}</small> : null}{line.allocations?.length ? <div className="sc-allocation-chips">{line.allocations.map((allocation) => <em key={allocation.id} className={`is-${allocation.sourceType}`}>{({ domestic_stock: "现货", transfer: "调拨", purchase: "采购", outsourced_production: "委外", unresolved: "待判断" }[allocation.sourceType] || allocation.sourceType)} {allocation.plannedQty}</em>)}</div> : null}{line.status === "procurement_cancelled" ? <small className="sc-line-procurement-closed">采购前已终止 · {line.procurementClosedReason || "不再采购"}</small> : null}</div><div className="sc-line-fulfillment"><b>{line.allocations?.reduce((sum, item) => sum + item.readyQty, 0) || line.warehouseGoodQty || line.fulfilledQty}/{line.requestedQty}</b><small>已齐套 / 需求</small><span>采购登记 {line.purchaseReceivedQty || 0} · 已移交 {line.warehouseExpectedQty || 0}</span></div></div>
            <div className="sc-task-list">
              {(taskGroups[line.id] || []).map((task) => <button key={task.id} disabled={Boolean(packingFlow)} onClick={() => canExecute && openProgress(task)}><span className={`sc-status-dot sc-status-${statusTone(task.status)}`} /><div><b>{task.taskNo}</b><small>{task.supplierName || "未填写供应方"} · 计划 {task.plannedQty}</small></div><span>{stockupTaskStatusLabels[task.status] || task.status}</span><ChevronRight size={16} /></button>)}
              {request.workflowVersion !== 2 && canExecute && ["accepted", "in_progress"].includes(request.status) ? <button className="sc-add-task" onClick={() => openTask(line.id)}><Plus size={16} />拆分采购 / 生产任务</button> : null}
            </div>
          </article>
        ))}
      </div>
  </>;

  return (
    <div className="sc-drawer-backdrop" role="presentation">
      <aside className="sc-drawer" role="dialog" aria-modal="true" aria-label={`备货需求 ${request.requestNo}`}>
        <header className="sc-drawer-head">
          <div><span className="sc-eyebrow">REQUEST JOURNEY</span><h2>{request.requestNo}</h2><p>{request.project} · {request.destinationWarehouseName}</p></div>
          <button className="sc-icon-button" type="button" aria-label="关闭需求详情" onClick={onClose}><X size={20} /></button>
        </header>
        <StockupExportActions source="requests" id={request.id} documentNo={request.requestNo} hasLines={request.lines.length > 0} />
        {error ? <div className="sc-alert sc-alert-danger">{error}</div> : null}
        <div className="sc-drawer-scroll">
          <section className="sc-journey-hero">
            <div><span className={`sc-status-badge sc-status-${stockupRequestStageTone(request)}`}>{stockupRequestStageLabel(request)}</span>
              {packingFlow ? <p>{packingFlow.nextStep}</p> : <><h3>{request.progress}%</h3><p>当前流程进度</p></>}
            </div>
            {!packingFlow ? <div className="sc-journey-progress"><span style={{ width: `${request.progress}%` }} /></div> : null}
            <dl><div><dt><CalendarClock size={15} />期望到仓</dt><dd>{formatStockupDate(request.expectedArrivalAt)}</dd></div><div><dt><Route size={15} />目的地</dt><dd>{request.destinationCountry} · {request.destinationWarehouseName}</dd></div><div><dt><ClipboardCheck size={15} />当前负责人</dt><dd>{({ supply_chain: "供应链负责人", procurement: "采购人员", production_followup: "生产跟单", domestic_warehouse: "国内仓", logistics: "物流人员", finance: "财务人员" }[request.ownerRole || ""] || request.assigneeName || "等待受理")}</dd></div></dl>
          </section>

          {request.workflowVersion === 2 && (canShip || canWorkflowManage) ? <StockupPackingDraftPanel key={request.id} requestId={request.id} requestVersion={request.version} flow={packingFlow} onChanged={onChanged} /> : null}

          {request.workflowVersion === 2 && request.status === "draft" ? <section className="sc-action-strip"><div><b>{request.sourceType === "agent" ? "Agent 已生成需求草稿" : request.sourceType === "recommendation" ? "备货建议已生成现货草稿" : "现货备货草稿待提交"}</b><span>请人工核对目的仓、数量和商品信息；提交后系统会按国内库存、调拨、采购或委外逐行分流。</span></div><div><button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => run("submit", () => changeStockupCollaborationRequest(request.id, "submit"))}><Send size={17} />审核并提交</button></div></section> : null}

          {!packingFlow && request.workflowVersion === 2 && request.status !== "draft" && request.nextAction ? <section className="sc-action-strip sc-action-strip-v3"><div><b>{request.nextAction.label}</b><span>{request.blockers?.[0]?.message || (canHandleNextAction ? "系统已根据当前库存与各分支进度确定唯一下一步。" : "当前步骤由对应负责人处理；你可以继续查看产品拆分和进度时间线。")}</span>{request.blockers && request.blockers.length > 1 ? <small>{request.blockers.slice(1).map((item) => item.message).join("；")}</small> : null}</div><div><button className="sc-button sc-button-primary" disabled={Boolean(busy) || request.nextAction.enabled === false || !canHandleNextAction} onClick={handleNextAction}><ChevronRight size={17} />{canHandleNextAction ? request.nextAction.label : "等待负责人处理"}</button></div></section> : null}

          {!packingFlow && parallelActions.length ? <section className="sc-parallel-actions"><div><b>并行履约分支</b><span>这些分支可同时推进，不必等待主动作完成。</span></div><div>{parallelActions.map((action) => <button key={action.target} type="button" className="sc-button sc-button-secondary" disabled={Boolean(busy)} onClick={() => handleActionTarget(action.target)}>{action.label}<ChevronRight size={15} /></button>)}</div></section> : null}

          {request.workflowVersion === 2 && !request.nextAction && request.status === "submitted" && (canAccept || canExecute) ? <section className="sc-action-strip"><div><b>{request.assigneeName ? "先确认逐 SKU 执行方案" : "这张备货单正在等待供应链负责人认领"}</b><span>{request.fulfillmentRoutingEnabled === false ? "当前需求尚未进入多来源履约范围，请刷新或联系管理员检查 V3 配置；系统不会把它默认送去采购。" : "系统会先使用国内可用库存，只把未覆盖的数量分流到调拨、采购或委外生产。"}</span></div><div>{request.assigneeName ? <button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => setRouteOpen(true)}><Route size={17} />确认执行方案</button> : <button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => void claimAndOpenRoute()}><Check size={17} />认领并确认方案</button>}</div></section> : null}

          {request.workflowVersion === 2 && !request.nextAction && request.status === "purchasing" ? <section className="sc-action-strip"><div><b>{arrivalTotals.purchaseReceived >= arrivalTotals.requested ? "采购侧已登记到齐，等待移交国内仓" : `采购到货 ${arrivalTotals.purchaseReceived}/${arrivalTotals.requested}`}</b><span>{arrivalTotals.warehouseExpected > 0 ? `已有 ${arrivalTotals.warehouseExpected} 件进入仓库验收；实际到仓数量以仓库提交并审核的数据为准。` : "采购人员不再代替仓库确认实收；请创建国内仓验收任务。"}</span></div><div><button className="sc-button sc-button-secondary" onClick={() => onNavigate("procurement")}>查看采购单</button><button className="sc-button sc-button-primary" onClick={() => onNavigate("warehouse")}><PackageCheck size={17} />移交国内仓验收</button></div></section> : null}

          {request.workflowVersion === 2 && !request.nextAction && ["warehouse_inspection", "inspection_review"].includes(request.status) ? <section className="sc-action-strip"><div><b>{request.status === "inspection_review" ? "仓库已提交验收，等待中台审核" : "国内仓正在签收并整理发运资料"}</b><span>仓库需核对实收数量、批次、条码、箱数、装箱数、尺寸、重量和凭证；完成后数据会回写本需求。</span></div><div><button className="sc-button sc-button-primary" onClick={() => onNavigate("warehouse")}><ChevronRight size={17} />查看仓库进度</button></div></section> : null}

          {request.workflowVersion === 2 && !request.nextAction && ["inventory_ready", "inventory_reserved", "wms_created", "instruction_issued"].includes(request.status) ? <section className="sc-action-strip"><div><b>国内仓已验收 {arrivalTotals.warehouseGood}/{arrivalTotals.requested}，发运基础数据已准备</b><span>下一步创建出运计划、选择货代并生成海外仓单和交接文件。</span></div><div><button className="sc-button sc-button-primary" onClick={() => onNavigate("logistics")}><Truck size={17} />进入物流与到仓</button></div></section> : null}

          {canAccept && request.status === "pending_acceptance" ? <section className="sc-action-strip"><div><b>这张需求正在等待供应链受理</b><span>受理后可按产品创建采购或生产任务。</span></div><div><button className="sc-button sc-button-secondary" disabled={Boolean(busy)} onClick={() => run("changes", () => changeStockupCollaborationRequest(request.id, "request-changes", { note: window.prompt("请填写需要运营补充的内容") || "请补充需求资料" }))}>要求补充</button><button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => run("accept", () => changeStockupCollaborationRequest(request.id, "accept"))}><Check size={17} />受理需求</button></div></section> : null}

          {packingFlow
            ? <details className="sc-detail-section"><summary>原备货需求与采购记录</summary>{requestLines}</details>
            : <section className="sc-detail-section">{requestLines}</section>}

          <section className="sc-detail-section">
            <div className="sc-panel-head compact"><div><span className="sc-eyebrow">TRACKING TIMELINE</span><h3>进度时间线</h3><p>像查看快递一样了解每一步。</p></div></div>
            <ProgressTimeline events={request.events} />
          </section>

          {!packingFlow ? <section className="sc-mini-flow">
            {[{ icon: Factory, label: "采购/生产", active: Boolean(request.tasks?.length) }, { icon: PackageCheck, label: "打包", active: request.tasks?.some((task) => ["packing", "waiting_shipment", "shipped"].includes(task.status)) }, { icon: Truck, label: "发运", active: Boolean(request.shipments?.length) }, { icon: Boxes, label: "到仓", active: Boolean(request.receipts?.length) }, { icon: CircleDollarSign, label: "成本", active: Boolean(request.costVersions?.length) }].map(({ icon: Icon, label, active }) => <div className={active ? "is-active" : ""} key={label}><span><Icon size={18} /></span><b>{label}</b></div>)}
          </section> : null}

          {canWorkflowManage && lifecycleActions ? <section className="sc-lifecycle-control">
            <div><span className="sc-eyebrow">CONTROLLED ACTIONS</span><h3>流程管理</h3><p>操作不会删除采购、委外、仓库、发运和审计记录；系统会先校验下游单据与库存锁定。</p></div>
            <div className="sc-lifecycle-control-actions">
              <button type="button" className="sc-button sc-button-secondary" disabled={Boolean(busy) || !lifecycleActions.rollback.enabled} title={lifecycleActions.rollback.reason} onClick={() => { setError(""); setLifecycleReason(""); setLifecycleAction("rollback"); }}><Undo2 size={16} />退回调整</button>
              <button type="button" className="sc-button sc-button-danger" disabled={Boolean(busy) || !lifecycleActions.cancel.enabled} title={lifecycleActions.cancel.reason} onClick={() => { setError(""); setLifecycleReason(""); setLifecycleAction("cancel"); }}><Ban size={16} />作废需求</button>
            </div>
            <small>{lifecycleActions.rollback.enabled ? lifecycleActions.rollback.reason : `暂不可回退：${lifecycleActions.rollback.reason}`}</small>
          </section> : null}
        </div>
      </aside>

      {taskLineId ? <div className="sc-submodal"><div><header><h3>创建执行任务</h3><button onClick={() => setTaskLineId("")}><X size={18} /></button></header><div className="sc-form-grid"><label>计划数量<input type="number" min="0.01" value={taskForm.plannedQty} onChange={(event) => setTaskForm({ ...taskForm, plannedQty: Number(event.target.value) })} /></label><label>供应商 / 生产方<input value={taskForm.supplierName} onChange={(event) => setTaskForm({ ...taskForm, supplierName: event.target.value })} placeholder="仅有权限人员可见" /></label><label>预计下单日<input type="date" value={taskForm.expectedOrderAt} onChange={(event) => setTaskForm({ ...taskForm, expectedOrderAt: event.target.value })} /></label><label>预计完成日<input type="date" value={taskForm.expectedCompletedAt} onChange={(event) => setTaskForm({ ...taskForm, expectedCompletedAt: event.target.value })} /></label></div><footer><button className="sc-button sc-button-secondary" onClick={() => setTaskLineId("")}>取消</button><button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => run("task", async () => { await createStockupCollaborationTask({ requestId: request.id, lineId: taskLineId, ...taskForm }); setTaskLineId(""); })}><Plus size={16} />创建任务</button></footer></div></div> : null}

      {editingTask ? <div className="sc-submodal"><div><header><h3>更新执行进度</h3><button onClick={() => setEditingTask(null)}><X size={18} /></button></header><div className="sc-form-grid"><label>当前节点<select value={progressForm.status} onChange={(event) => setProgressForm({ ...progressForm, status: event.target.value })}>{Object.entries(stockupTaskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>已下单数量<input type="number" value={progressForm.orderedQty} onChange={(event) => setProgressForm({ ...progressForm, orderedQty: Number(event.target.value) })} /></label><label>已完成数量<input type="number" value={progressForm.completedQty} onChange={(event) => setProgressForm({ ...progressForm, completedQty: Number(event.target.value) })} /></label><label>预计完成日<input type="date" value={progressForm.expectedCompletedAt} onChange={(event) => setProgressForm({ ...progressForm, expectedCompletedAt: event.target.value })} /></label><label>异常类型<select value={progressForm.exceptionType} onChange={(event) => setProgressForm({ ...progressForm, exceptionType: event.target.value })}><option value="">无异常</option><option>延期</option><option>数量异常</option><option>质量异常</option></select></label><label>异常说明<input value={progressForm.exceptionNote} onChange={(event) => setProgressForm({ ...progressForm, exceptionNote: event.target.value })} /></label></div><footer><button className="sc-button sc-button-secondary" onClick={() => setEditingTask(null)}>取消</button><button className="sc-button sc-button-primary" disabled={Boolean(busy)} onClick={() => run("progress", async () => { await updateStockupCollaborationTask(editingTask.id, { version: editingTask.version, ...progressForm }); setEditingTask(null); })}><Send size={16} />保存进度</button></footer></div></div> : null}
      {lifecycleAction ? <div className="sc-submodal"><div className="sc-flow-action-modal"><header><div><span className="sc-eyebrow">CONTROLLED ACTION</span><h3>{lifecycleAction === "cancel" ? "作废备货需求" : "退回上一步调整"}</h3></div><button type="button" aria-label="关闭" onClick={() => setLifecycleAction("")}><X size={18} /></button></header>{error ? <div className="sc-alert sc-alert-danger">{error}</div> : null}<div className={`sc-flow-action-warning ${lifecycleAction === "cancel" ? "is-danger" : ""}`}><AlertTriangle size={20} /><div><b>{lifecycleAction === "cancel" ? "作废不会删除任何历史记录" : "只退回到当前可安全恢复的节点"}</b><p>{lifecycleAction === "cancel" ? "未交接货代的库存锁定会释放；已产生的采购单、委外单或仓库单据仍保留，便于后续核对和单独关闭。" : "如已存在活动发运、在途调拨或外部采购/委外单据，系统会拒绝回退并明确告诉你先处理哪张单。"}</p></div></div><label className="sc-flow-reason">{lifecycleAction === "cancel" ? "作废原因" : "回退原因"}<textarea autoFocus rows={4} maxLength={500} value={lifecycleReason} onChange={(event) => setLifecycleReason(event.target.value)} placeholder="请说明原因，内容将写入进度时间线和审计记录" /><small>{lifecycleReason.trim().length}/500</small></label><footer><button className="sc-button sc-button-secondary" disabled={Boolean(busy)} onClick={() => setLifecycleAction("")}>取消</button><button className={`sc-button ${lifecycleAction === "cancel" ? "sc-button-danger" : "sc-button-primary"}`} disabled={Boolean(busy) || !lifecycleReason.trim()} onClick={() => void submitLifecycleAction()}>{lifecycleAction === "cancel" ? <Ban size={16} /> : <Undo2 size={16} />}{busy ? "处理中…" : lifecycleAction === "cancel" ? "确认作废" : "确认回退"}</button></footer></div></div> : null}
      {addProductsOpen ? <AddRequestProductsPanel request={request} onClose={() => setAddProductsOpen(false)} onChanged={onChanged} onOpenSkuCoding={() => { setAddProductsOpen(false); onNavigate("coding"); }} /> : null}
      {routeOpen ? <RouteConfirmationPanel key={request.id} request={request} onClose={() => setRouteOpen(false)} onConfirmed={onChanged} /> : null}
      {outsourcingOpen ? <OutsourcingLinkPanel request={request} onClose={() => setOutsourcingOpen(false)} onChanged={onChanged} onNavigateWarehouse={() => { setOutsourcingOpen(false); onNavigate("warehouse"); }} /> : null}
    </div>
  );
}
