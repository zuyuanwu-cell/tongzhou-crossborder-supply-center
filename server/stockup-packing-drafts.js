import { createHash } from "node:crypto";
import { hasPermission } from "./access-control.js";
import { buildSeaStockupItems, warehouseStockupCreateCapability } from "./wms-adapters.js";

import { STOCKUP_PACKING_DRAFT_SCOPE } from "./agent-api-keys.js";
export const STOCKUP_PACKING_EDIT_PERMISSIONS = ["stockup_execution_update", "stockup_execution_manage", "stockup_workflow_manage", "stockup_shipment_update"];
const PUSH_PERMISSIONS = ["stockup_execution_manage", "stockup_workflow_manage", "stockup_shipment_update"];
const OPEN_STATUSES = new Set(["accepted", "in_progress", "purchasing", "warehouse_inspection", "inspection_review", "inventory_ready", "waiting_shipment"]);
const normalizeSku = (value) => String(value ?? "").trim().toUpperCase();
const digest = (value) => createHash("sha256").update(value).digest("hex");

function fail(message, code, statusCode = 400) {
  throw Object.assign(new Error(message), { code, statusCode });
}

function text(value, max, label, required = false) {
  if (value == null) value = "";
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) {
    fail(label + "无效。", "packing_invalid_input");
  }
  return value.trim();
}

function positive(value, max, label, { integer = false, optional = false } = {}) {
  if (optional && (value == null || value === "")) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > max || (integer && !Number.isSafeInteger(value))) {
    fail(label + "无效。", "packing_invalid_input");
  }
  return value;
}

function parsePackingInput(input) {
  if (!Number.isSafeInteger(input?.expectedRequestVersion) || input.expectedRequestVersion < 1
    || !Number.isSafeInteger(input.expectedDraftVersion) || input.expectedDraftVersion < 0) {
    fail("请传入当前备货单版本和装箱草稿版本。", "packing_version_required");
  }
  const source = {
    file: text(input.source?.file, 250, "来源文件", true),
    sheet: text(input.source?.sheet, 120, "工作表"),
    range: text(input.source?.range, 80, "原表范围"),
  };
  const transportMode = text(input.transportMode, 30, "运输方式");
  const carrier = text(input.carrier, 100, "承运商");
  const trackingNo = text(input.trackingNo, 100, "运单号");
  if (trackingNo && !carrier) fail("填写运单号时请同时提供承运商。", "packing_carrier_required");
  if (!Array.isArray(input.lines) || !input.lines.length || input.lines.length > 500) {
    fail("请提交 1 到 500 个 SKU 的最终发货明细。", "packing_invalid_lines");
  }
  const seen = new Set();
  let cartonCount = 0;
  const lines = input.lines.map((line, index) => {
    const sku = normalizeSku(text(line?.sku, 120, "第 " + (index + 1) + " 行 SKU", true));
    if (seen.has(sku)) fail(sku + " 重复，请按 SKU 汇总到一行。", "packing_duplicate_sku");
    seen.add(sku);
    const quantity = positive(line.quantity, 10_000_000, sku + " 数量", { integer: true });
    if (!Array.isArray(line.packagingGroups) || !line.packagingGroups.length || line.packagingGroups.length > 100) {
      fail(sku + " 请填写装箱明细。", "packing_invalid_groups");
    }
    const packagingGroups = line.packagingGroups.map((group, groupIndex) => {
      const count = positive(group?.cartonCount, 2000, sku + " 箱数", { integer: true });
      cartonCount += count;
      return {
        kind: group.kind === "remainder" || (!group.kind && groupIndex > 0) ? "remainder" : "standard",
        cartonCount: count,
        unitsPerCarton: positive(group.unitsPerCarton, 10_000_000, sku + " 每箱件数", { integer: true }),
        cartonLengthCm: positive(group.cartonLengthCm, 2000, sku + " 箱长", { optional: true }),
        cartonWidthCm: positive(group.cartonWidthCm, 2000, sku + " 箱宽", { optional: true }),
        cartonHeightCm: positive(group.cartonHeightCm, 2000, sku + " 箱高", { optional: true }),
        cartonWeightKg: positive(group.cartonWeightKg, 2000, sku + " 单箱重量", { optional: true }),
      };
    });
    const packedQty = packagingGroups.reduce((sum, group) => sum + group.cartonCount * group.unitsPerCarton, 0);
    if (packedQty !== quantity) fail(sku + " 分箱数量 " + packedQty + " 与发货数量 " + quantity + " 不一致。", "packing_quantity_mismatch");
    return { sku, quantity, packagingGroups };
  });
  if (cartonCount > 2000) fail("单份装箱草稿最多 2,000 箱。", "packing_box_limit");
  return { source, transportMode, carrier, trackingNo, lines, expectedRequestVersion: input.expectedRequestVersion, expectedDraftVersion: input.expectedDraftVersion };
}

export function assertNoSubmittedPackingDraft(store, requestId) {
  if (store.first("SELECT 1 FROM stockup_packing_drafts WHERE request_id=? AND status IN ('pushing','pushed','needs_manual_check')", [requestId])) {
    fail("该需求的表格装箱草稿已有 WMS 建单记录，请在备货单详情核对，避免重复建单。", "packing_order_exists", 409);
  }
}

function readDraft(row) {
  if (!row) return null;
  return {
    ...JSON.parse(row.packing_json), requestId: row.request_id, requestVersion: row.request_version,
    version: row.version, status: row.status, referenceNo: row.reference_no,
    wmsOrderNo: row.wms_order_no, updatedAt: row.updated_at,
  };
}

function authorizeContext(auth, agent) {
  const permissions = agent ? STOCKUP_PACKING_EDIT_PERMISSIONS : PUSH_PERMISSIONS;
  if (!permissions.some((key) => hasPermission(auth, key)) ||
      (agent && (auth.credentialType !== "agent_api_key" || !auth.agentScopes?.includes(STOCKUP_PACKING_DRAFT_SCOPE))) ||
      (!agent && auth.user?.id === "legacy-internal")) {
    fail("当前凭证没有操作发货装箱草稿的权限。", "packing_forbidden", 403);
  }
  const scopes = auth.user?.dataScopes || {};
  return {
    auth, viewAll: true, viewCost: false, revealSupplier: false,
    countries: Array.isArray(scopes.countries) ? scopes.countries : [],
    warehouseIds: Array.isArray(scopes.warehouseIds) ? scopes.warehouseIds : [],
    skus: Array.isArray(scopes.skus) ? scopes.skus.map(normalizeSku) : [],
  };
}

export function createStockupPackingDraftApi({ store, getRequest, listProducts, getWmsConnection, createWmsOrder, getAuth, getAgentAuth, readBody, sendJson, appendActionLog }) {
  function assertScope(context, lines) {
    if (context.skus.length && lines.some((line) => !context.skus.includes(normalizeSku(line.sku)))) {
      fail("发货草稿包含当前账号范围外的 SKU。", "packing_sku_scope", 403);
    }
  }

  function loadRequest(id, context) {
    const request = getRequest(id, context);
    assertScope(context, store.all("SELECT sku FROM stockup_request_lines WHERE request_id=?", [id]));
    return request;
  }

  function ensureEligible(request) {
    if (request.workflowVersion !== 2 || !OPEN_STATUSES.has(request.status)) {
      fail("当前备货单阶段不支持录入或推送最终发货表。", "packing_request_state", 409);
    }
    if (store.first("SELECT 1 FROM stockup_shipments WHERE status NOT IN ('cancelled','voided') AND (request_id=? OR id IN (SELECT shipment_id FROM stockup_shipment_request_links WHERE request_id=?)) LIMIT 1", [request.id, request.id])) {
      fail("该需求已有活动发运单，请在原发运单核对，避免重复建单。", "packing_existing_shipment", 409);
    }
    const connection = getWmsConnection(request);
    if (connection.providerId !== "sea_wms") {
      fail("最终发货表建单目前支持 SEA WMS 仓库。", "packing_warehouse_unsupported", 409);
    }
    if (!warehouseStockupCreateCapability(connection).configured) {
      fail("目的仓的 SEA WMS 建单连接尚未配置。", "packing_warehouse_not_configured", 409);
    }
    return connection;
  }

  function currentDraft(requestId, context) {
    const draft = readDraft(store.first("SELECT * FROM stockup_packing_drafts WHERE request_id=?", [requestId]));
    if (draft) assertScope(context, draft.lines);
    return draft;
  }

  function save(request, draft, context, payload, rawKey) {
    const parsed = parsePackingInput(payload);
    assertScope(context, parsed.lines);
    const payloadHash = digest(JSON.stringify(parsed));
    const key = payload.dryRun === true ? "" : "packing:" + digest(JSON.stringify([
      request.id, context.auth.user.id, text(rawKey, 180, "Idempotency-Key", true),
    ]));
    if (key) {
      const previous = store.first("SELECT response_json FROM stockup_route_command_receipts WHERE idempotency_key=?", [key]);
      if (previous) {
        const receipt = JSON.parse(previous.response_json);
        if (receipt.payloadHash !== payloadHash) fail("该幂等键已用于另一份发货数据。", "packing_idempotency_conflict", 409);
        assertScope(context, receipt.lines);
        return { ok: true, idempotentReplay: true, draft, savedVersion: receipt.version };
      }
    }
    ensureEligible(request);
    if (draft && draft.status !== "draft") fail("当前草稿已进入 WMS 建单流程。", "packing_draft_state", 409);
    if (parsed.expectedRequestVersion !== request.version || parsed.expectedDraftVersion !== (draft?.version || 0)) {
      fail("备货单或装箱草稿已更新，请刷新后重新预览。", "packing_stale_version", 409);
    }

    const products = new Map(listProducts(context).map((product) => [normalizeSku(product.sku), product]));
    const requestBySku = new Map();
    for (const line of request.lines) {
      const sku = normalizeSku(line.sku);
      const old = requestBySku.get(sku);
      requestBySku.set(sku, { sku, productName: line.productName, requestQty: (old?.requestQty || 0) + line.requestedQty });
    }
    const lines = parsed.lines.map((line) => {
      const product = products.get(line.sku);
      if (!product) fail(line.sku + " 未在正式商品库匹配到 SKU。", "packing_unknown_sku");
      const requestQty = requestBySku.get(line.sku)?.requestQty || 0;
      requestBySku.delete(line.sku);
      return { ...line, productName: product.name, unit: product.unit || "件", requestQty, difference: line.quantity - requestQty,
        change: !requestQty ? "added" : line.quantity === requestQty ? "same" : "changed" };
    });
    const omitted = [...requestBySku.values()];
    const boxes = buildSeaStockupItems({ lines });
    const packing = {
      source: parsed.source, transportMode: parsed.transportMode, carrier: parsed.carrier, trackingNo: parsed.trackingNo,
      requestNo: request.requestNo, destinationWarehouseName: request.destinationWarehouseName, destinationWarehouseId: request.destinationWarehouseId,
      lines, omitted, stats: { skuCount: lines.length, cartonCount: boxes.length, quantity: lines.reduce((sum, line) => sum + line.quantity, 0) },
    };
    if (!key) return { ok: true, dryRun: true, preview: packing, requestVersion: request.version, draftVersion: draft?.version || 0 };

    return store.transaction(() => {
      const version = (draft?.version || 0) + 1;
      const now = new Date().toISOString();
      store.run(
        "INSERT INTO stockup_packing_drafts (request_id,request_version,version,status,reference_no,packing_json,updated_by,updated_at) VALUES (?,?,?,'draft',?,?,?,?) ON CONFLICT(request_id) DO UPDATE SET request_version=excluded.request_version,version=excluded.version,packing_json=excluded.packing_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at",
        [request.id, request.version, version, "TZPK-" + request.requestNo, JSON.stringify(packing), context.auth.user.id, now],
      );
      store.run("INSERT INTO stockup_route_command_receipts (idempotency_key,request_id,command_type,response_json,created_at) VALUES (?,?,'save_packing_draft',?,?)",
        [key, request.id, JSON.stringify({ payloadHash, version, lines: lines.map(({ sku }) => ({ sku })) }), now]);
      return { ok: true, draft: currentDraft(request.id, context), savedVersion: version };
    });
  }

  async function push(request, draft, context, input) {
    if (!draft) fail("请先保存装箱草稿。", "packing_not_found", 404);
    if (draft.status === "pushed") return { ok: true, alreadyCreated: true, draft };
    if (draft.status !== "draft") fail("已有 WMS 建单请求，请按中台参考单号核对。", "packing_draft_state", 409);
    if (input?.confirmed !== true) fail("请核对装箱明细后确认推送。", "packing_review_required");
    if (input.expectedDraftVersion !== draft.version || draft.requestVersion !== request.version) {
      fail("备货单或装箱草稿已变更，请重新导入核对。", "packing_stale_version", 409);
    }
    const connection = ensureEligible(request);
    function updateStatus(status, orderNo = "") {
      store.transaction(() => store.run("UPDATE stockup_packing_drafts SET status=?,wms_order_no=?,updated_by=?,updated_at=? WHERE request_id=?",
        [status, orderNo, context.auth.user.id, new Date().toISOString(), request.id]));
    }
    updateStatus("pushing");
    let created;
    try {
      created = await createWmsOrder(connection, {
        referenceNo: draft.referenceNo,
        customerNote: "同舟中台最终发货表 " + request.requestNo,
        transportMode: draft.transportMode, carrier: draft.carrier, trackingNo: draft.trackingNo, lines: draft.lines,
      });
      if (!created?.orderNo) throw new Error("Missing WMS order number");
    } catch {
      updateStatus("needs_manual_check");
      fail("请在 WMS 按参考单号 " + draft.referenceNo + " 核对订单结果，再处理该草稿。", "packing_wms_manual_check", 502);
    }
    updateStatus("pushed", String(created.orderNo));
    return { ok: true, draft: currentDraft(request.id, context) };
  }

  return async function stockupPackingDraftApi(req, res, url) {
    const agentRoute = url.pathname.match(/^\/api\/agent\/stockup-packing-drafts\/([^/]+)$/);
    const uiRoute = url.pathname.match(/^\/api\/stockup\/collaboration\/requests\/([^/]+)\/packing-draft(\/wms-order)?$/);
    if (!agentRoute && !uiRoute) return false;
    try {
      if (!(agentRoute && ["GET", "POST"].includes(req.method)) &&
          !(uiRoute && req.method === (uiRoute[2] ? "POST" : "GET"))) {
        fail("请求方式不支持。", "packing_method_not_allowed", 405);
      }
      const auth = agentRoute ? getAgentAuth(req) : getAuth(req);
      const context = authorizeContext(auth, Boolean(agentRoute));
      const ref = decodeURIComponent((agentRoute || uiRoute)[1]);
      const requestId = agentRoute ? store.first("SELECT id FROM stockup_requests WHERE request_no=?", [ref.trim().toUpperCase()])?.id : ref;
      if (!requestId) fail("备货单不存在。", "packing_request_not_found", 404);
      const payload = req.method === "POST" ? await readBody(req, 512 * 1024) : null;
      const request = loadRequest(requestId, context);
      const draft = currentDraft(request.id, context);
      if (req.method === "GET") {
        sendJson(res, 200, { ok: true, requestNo: request.requestNo, requestVersion: request.version, draftVersion: draft?.version || 0, draft });
      } else if (agentRoute) {
        const result = save(request, draft, context, payload, req.headers["idempotency-key"]);
        if (!result.dryRun && !result.idempotentReplay) {
          appendActionLog(auth, "Agent 保存发货装箱草稿", "stockup_collaboration_request", request.requestNo,
            { requestId: request.id, apiKeyId: auth.apiKeyId, draftVersion: result.savedVersion, ...result.draft.stats });
        }
        sendJson(res, result.dryRun || result.idempotentReplay ? 200 : 201, result);
      } else {
        const result = await push(request, draft, context, payload);
        if (!result.alreadyCreated) appendActionLog(auth, "推送最终发货表备货单", "stockup_collaboration_request", request.requestNo, { requestId: request.id, referenceNo: result.draft.referenceNo, wmsOrderNo: result.draft.wmsOrderNo });
        sendJson(res, 200, result);
      }
    } catch (error) {
      if (error instanceof URIError) {
        sendJson(res, 400, { ok: false, code: "packing_invalid_reference", message: "备货单编号无效。" });
      } else {
        sendJson(res, Number(error.statusCode) || 500, { ok: false, code: error.code || "packing_operation_failed", message: error.statusCode ? error.message : "操作装箱草稿失败，请稍后刷新核对。" });
      }
    }
    return true;
  };
}
