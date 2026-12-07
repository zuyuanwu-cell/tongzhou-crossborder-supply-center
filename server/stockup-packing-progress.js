const PHASE_LABELS = {
  draft: ["WMS 草稿待提交", "在 WMS 提交备货单"],
  in_transit: ["WMS 在途 · 待签收", "等待海外仓签收"],
  signing: ["WMS 签收中", "等待海外仓完成签收"],
  signed: ["WMS 已签收 · 待入库", "等待海外仓入库"],
  receiving: ["WMS 入库处理中", "等待海外仓完成入库"],
  received: ["WMS 已入库", "查看海外仓入库结果"],
  cancelled: ["WMS 已作废", "核对中台备货需求"],
  unknown: ["WMS 状态待核对", "同步 WMS 状态"],
};

const ARRIVAL_PHASES = new Set(["in_transit", "signing", "signed", "receiving", "received"]);
const PACKING_REQUEST_STATES = new Set(["accepted", "in_progress", "purchasing", "warehouse_inspection", "inspection_review", "inventory_ready", "waiting_shipment", "wms_created"]);

export function canUseSubmittedPacking(request, providerId) {
  return request.status === "submitted" && (providerId === "yunwms_ru" || (
    providerId === "sea_wms" && request.sourceType === "offline_final_packing" && Boolean(request.sourceRef)
  ));
}

function packingData(row) {
  const value = JSON.parse(row.packing_json || "{}");
  return value && typeof value === "object" ? value : {};
}

function packingRow(store, requestId) {
  return store.first("SELECT status,wms_order_no,reference_no,request_version,packing_json,updated_at FROM stockup_packing_drafts WHERE request_id=?", [requestId]);
}

export function isPackingWarehouseHistory(store, requestId) {
  return Boolean(store.first("SELECT 1 FROM stockup_packing_drafts WHERE request_id=? AND status IN ('pushed','pushing','needs_manual_check')", [requestId]));
}

export function assertPackingWarehouseWorkOpen(store, requestId) {
  if (isPackingWarehouseHistory(store, requestId)) {
    throw Object.assign(new Error("该需求已走最终发货表流程，原国内仓工单仅供查询。"), { statusCode: 409, code: "packing_warehouse_history" });
  }
}

export function packingLifecycleBlocker(store, requestId) {
  const row = packingRow(store, requestId);
  if (!row || row.status === "draft") return "";
  if (row.status === "pushed") {
    if (packingData(row).wmsProgress?.phase === "cancelled") return "";
    return "已关联 WMS 备货单 " + row.wms_order_no + "，请先在 WMS 处理并同步作废结果。";
  }
  return "WMS 建单结果待核对，请先按参考单号 " + row.reference_no + " 确认结果。";
}

export function assertPackingLifecycleCanClose(store, requestId) {
  const issue = packingLifecycleBlocker(store, requestId);
  if (issue) throw Object.assign(new Error(issue), { statusCode: 409, code: "packing_wms_order_active" });
}

export function updatePackingWmsProgress(store, warehouseIds, orders) {
  const relevant = orders.filter((order) => order.referenceNo?.startsWith("TZPK-") && order.orderNo);
  if (!relevant.length) return;
  store.transaction(() => {
    for (const order of relevant) {
      const row = store.first(`SELECT d.request_id,d.packing_json,r.destination_warehouse_id FROM stockup_packing_drafts d
        JOIN stockup_requests r ON r.id=d.request_id
        WHERE d.status='pushed' AND d.reference_no=? AND d.wms_order_no=?`, [order.referenceNo, order.orderNo]);
      if (!row || !warehouseIds.includes(row.destination_warehouse_id)) continue;
      const packing = packingData(row);
      const previous = packing.wmsProgress || {};
      if (previous.checkedAt && order.checkedAt <= previous.checkedAt) continue;
      const { referenceNo, orderNo, ...progress } = order;
      for (const field of ["createdAt", "submittedAt", "signingAt", "signedAt", "receivingAt", "receivedAt", "cancelledAt"]) {
        if (!progress[field]) progress[field] = previous[field] || "";
      }
      // An unrecognized response or an older milestone cannot erase a verified arrival.
      const phases = ["draft", "in_transit", "signing", "signed", "receiving", "received"];
      const previousRank = phases.indexOf(previous.phase);
      const observedRank = phases.indexOf(progress.phase);
      if (previous.phase === "cancelled" || (previousRank >= 0 && progress.phase !== "cancelled" && observedRank < previousRank)) {
        progress.phase = previous.phase;
        progress.providerStatus = previous.providerStatus;
      }
      store.run("UPDATE stockup_packing_drafts SET packing_json=? WHERE request_id=?",
        [JSON.stringify({ ...packing, wmsProgress: progress }), row.request_id]);
    }
  });
}

export function applyPackingFlow(store, request, context) {
  if (!PACKING_REQUEST_STATES.has(request.status) && request.status !== "submitted") return null;
  const row = packingRow(store, request.id);
  if (!row) return null;
  const packing = packingData(row);
  if (request.status === "submitted" && !canUseSubmittedPacking(request, packing.providerId)) return null;
  const yun = packing.providerId === "yunwms_ru";
  const pushed = row.status === "pushed" && Boolean(row.wms_order_no);
  const pending = ["pushing", "needs_manual_check"].includes(row.status);
  const progress = packing.wmsProgress || {};
  const reviewPhase = row.request_version === request.version ? "review" : "stale";
  const phase = pushed ? progress.phase || "unknown" : row.status === "draft" ? reviewPhase : row.status;
  const [label, nextStep] = pushed ? (yun && phase === "draft" ? ["WMS 入库单 · 新建", "在 WMS 核对入库单"] : PHASE_LABELS[phase] || PHASE_LABELS.unknown)
    : phase === "stale" ? ["发货表待重新核对", "重新导入并核对最终发货表"]
    : pending ? ["WMS 建单待核对", "核对 WMS 建单结果"] : ["待核对最终发货表", "核对明细后推送 WMS"];
  const scopes = new Set((context.skus || []).map((sku) => String(sku).trim().toUpperCase()));
  const lines = (packing.lines || []).filter((line) => !scopes.size || scopes.has(line.sku));
  const canSeeOrderNo = !scopes.size || lines.length === packing.lines?.length;
  const stats = lines.reduce((total, line) => ({
    skuCount: total.skuCount + 1,
    quantity: total.quantity + line.quantity,
    cartonCount: total.cartonCount + line.packagingGroups.reduce((sum, group) => sum + group.cartonCount, 0),
  }), { skuCount: 0, quantity: 0, cartonCount: 0 });
  request.packingFlow = { phase, label, nextStep, stats, checkedAt: progress.checkedAt || "", orderNo: canSeeOrderNo ? row.wms_order_no : "" };
  request.status = pushed ? "wms_created" : "waiting_shipment";
  const stages = [
    ["packing_wms_created", yun ? "WMS 入库单已创建" : "WMS 草稿已创建", progress.createdAt || (pushed ? row.updated_at : "")],
    ["packing_wms_submitted", "WMS 已提交备货单", progress.submittedAt],
    ["packing_wms_signing", "海外仓开始签收", progress.signingAt],
    ["packing_wms_signed", "海外仓已签收", progress.signedAt],
    ["packing_wms_receiving", "海外仓开始入库", progress.receivingAt],
    ["packing_wms_received", "海外仓已入库", progress.receivedAt],
    ["packing_wms_cancelled", "WMS 已作废", progress.cancelledAt],
  ];
  const milestones = stages.filter(([, , occurredAt]) => occurredAt).map(([eventType, title, occurredAt]) => ({
    id: request.id + ":" + eventType, requestId: request.id, lineId: "", taskId: "", shipmentId: "", receiptId: "",
    eventType, title, description: canSeeOrderNo ? row.wms_order_no : "", actorName: yun ? "YunWMS" : "神牛 WMS", occurredAt,
  }));
  if (request.events) request.events = [...milestones, ...request.events].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  if (request.latestEvent !== undefined && milestones.length) {
    request.latestEvent = [...milestones, request.latestEvent].sort((a, b) => (Date.parse(b.occurredAt) || 0) - (Date.parse(a.occurredAt) || 0))[0];
  }
  const issue = packing.wmsIssue;
  if (phase === "received") request.isOverdue = false;
  return {
    journeyStage: ARRIVAL_PHASES.has(phase) ? (phase === "in_transit" ? "in_transit" : "arrival") : "shipment_planning",
    ownerRole: "logistics",
    blockers: issue ? [{ code: "packing_wms", message: issue }] : [],
    nextAction: { key: "view_packing_wms", label: nextStep, target: "logistics", objectId: request.id, enabled: true, reason: "" },
  };
}
