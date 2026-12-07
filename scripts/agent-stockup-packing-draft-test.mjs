import { setupTestAdmin } from "./support/setup-test-admin.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetch } from "undici";
import { initStockupCollaborationStore } from "../server/stockup-collaboration-db.js";
import { createStockupCollaborationService } from "../server/stockup-collaboration-service.js";

const cache = mkdtempSync(join(tmpdir(), "tongzhou-agent-packing-"));
const dbPath = join(cache, "stockup.sqlite");
const warehouseId = "fixture-sea-id";
const yunWarehouseId = "fixture-yun-id";
const project = "装箱导入测试";
const product = (sku) => ({ id: sku, sku, name: "商品 " + sku, unit: "盒" });
const products = ["PACK-A","PACK-B","PACK-C"].map(product);
const pushes = [];
const remoteOrders = [];
let yunOrder;
let yunPushCount = 0;
let missingSku = "";
let releasePush;
let pushStarted;
let wmsMode = "success";
const wms = createServer(async (req, res) => {
  const body = [];
  for await (const chunk of req) body.push(chunk);
  res.setHeader("Content-Type", "application/json");
  const path = new URL(req.url, "http://localhost").pathname;
  if (path.endsWith("/default/svc/web-service")) {
    const xml = Buffer.concat(body).toString("utf8");
    const service = xml.match(/<service>([^<]+)<\/service>/)?.[1];
    const params = JSON.parse(xml.match(/<paramsJson>([\s\S]+?)<\/paramsJson>/)[1]
      .replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&"));
    const result = { ask: "Success", nextPage: "false", data: [] };
    if (service === "getProductList") result.data = products.map(({ sku }) => ({ product_sku: sku }));
    if (service === "getAsnList" && yunOrder &&
      (yunOrder.reference_no === params.reference_no || yunOrder.receiving_code === params.receiving_code)) result.data = [yunOrder];
    if (service === "createAsn") {
      yunPushCount += 1;
      assert.equal(params.verify, 0);
      assert.equal(params.warehouse_code, "DD001");
      assert.equal(params.eta_date, "2026-12-01");
      yunOrder = {
        ...params, receiving_code: "YUN-FIXTURE-001", receiving_status: "C",
        box_total: params.items.length, sku_total: params.items.reduce((n, row) => n + row.quantity, 0),
      };
      result.data = { receiving_code: yunOrder.receiving_code };
    }
    res.setHeader("Content-Type", "text/xml");
    res.end("<response>" + JSON.stringify(result).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") + "</response>");
    return;
  }
  if (path.endsWith("/goods/search_goods_sku_page")) {
    const data = products.filter(({ sku }) => sku !== missingSku).map(({ sku }) => ({ goodsSkuOuterId: sku, goodsSkuId: sku }));
    res.end(JSON.stringify({ code: 0, success: true, data }));
    return;
  }
  if (path.endsWith("/warehouse_stock_order/search_page")) {
    res.end(JSON.stringify({ code: 0, success: true, data: remoteOrders }));
    return;
  }
  if (path.endsWith("/warehouse_stock_order/add")) {
    pushes.push(JSON.parse(Buffer.concat(body).toString("utf8")));
    pushStarted?.();
    if (wmsMode === "blocked") await new Promise((resolve) => { releasePush = resolve; });
    if (wmsMode === "disconnect") {
      req.socket.destroy();
      return;
    }
    res.end(JSON.stringify({ code: 0, success: true, data: { warehouseStockOrderNo: "SEA-FIXTURE-001" } }));
    return;
  }
  res.end(JSON.stringify({ code: 0, success: true, data: [] }));
});

const portProbe = createServer();
portProbe.listen(0, "127.0.0.1");
await once(portProbe, "listening");
const port = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const base = "http://127.0.0.1:" + port;
wms.listen(0, "127.0.0.1");
await once(wms, "listening");
writeFileSync(join(cache, "products.json"), JSON.stringify({ productBase: products, catalog: [], source: "fixture" }));
writeFileSync(join(cache, "warehouse-connections.json"), JSON.stringify([{
  id: warehouseId, name: "印尼测试仓", country: "印度尼西亚", status: "active",
  providerId: "sea_wms", warehouseId: "56064",
  baseUrl: "http://127.0.0.1:" + wms.address().port,
  credentials: { appKey: "fixture-wms", appSecret: "fixture-wms-secret" },
}, {
  id: yunWarehouseId, name: "俄罗斯测试仓", country: "俄罗斯", status: "active",
  providerId: "yunwms_ru", warehouseCode: "DD001", warehouseId: "DD001",
  baseUrl: "http://127.0.0.1:" + wms.address().port,
  credentials: { appKey: "fixture-yun", token: "fixture-yun-token" },
}]));

const store = await initStockupCollaborationStore(dbPath);
const service = createStockupCollaborationService(store);
const fixtureContext = { viewAll: true, auth: { role: "admin", user: { id: "fixture", displayName: "测试管理员" } } };
function makeRequest() {
  const r = service.createSpotRequest({
    project, destinationCountry: "印度尼西亚", destinationWarehouseId: warehouseId, destinationWarehouseName: "印尼测试仓",
    expectedArrivalAt: "2026-12-01", reason: "发货预检", submit: false,
    lines: [ { sku: "PACK-A", productName: "商品 A", requestedQty: 100 }, { sku: "PACK-C", productName: "商品 C", requestedQty: 25 } ],
  }, fixtureContext);
  store.transaction(() => store.run("UPDATE stockup_requests SET status='warehouse_inspection' WHERE id=?", [r.requestId]));
  return r;
}
const main = makeRequest();
const ambiguous = makeRequest();
const yunRequest = service.createSpotRequest({
  project, destinationCountry: "俄罗斯", destinationWarehouseId: yunWarehouseId, destinationWarehouseName: "俄罗斯测试仓",
  expectedArrivalAt: "2026-12-01", reason: "线下装箱表录入", submit: true,
  lines: [{ sku: "PACK-A", productName: "商品 A", requestedQty: 89 }, { sku: "PACK-B", productName: "商品 B", requestedQty: 20 }],
}, fixtureContext);
const historicOrderId = "packing-test-warehouse-order";
store.transaction(() => {
  const now = new Date().toISOString();
  store.run(`INSERT INTO stockup_warehouse_work_orders (id,request_id,work_order_no,organization_code,domestic_warehouse_id,domestic_warehouse_name,status,version,workflow_version,created_by,created_by_name,created_at,updated_at)
    VALUES (?,?,?,'fixture','fixture-warehouse','线下已作业仓','inspecting',1,2,'fixture','测试管理员',?,?)`, [historicOrderId, main.requestId, "PACK-WORK-ORDER", now, now]);
});

const child = spawn(process.execPath, ["server/server.js"], {
  env: {
    ...process.env, API_PORT: String(port), NODE_ENV: "development", SKIP_ENV_FILE: "true",
    CACHE_DIR: cache, STOCKUP_COLLABORATION_DB_PATH: dbPath,
    SYNC_SCHEDULER_ENABLED: "false", BACKGROUND_JOBS_ENABLED: "false",
    AUTO_SYNC_INTERVAL_MS: "0", PERFORMANCE_FX_AUTO_SYNC: "false", WMS_REQUEST_TIMEOUT_MS: "3500",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
child.stdout.on("data", (b) => { logs += b; });
child.stderr.on("data", (b) => { logs += b; });

async function call(path, { auth = "", method = "GET", data, key, status = 200 } = {}) {
  const res = await fetch(base + path, {
    method, headers: { ...(auth ? { Authorization: "Bearer " + auth } : {}), ...(key ? { "Idempotency-Key": key } : {}), ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json();
  assert.equal(res.status, status, method + " " + path + " " + JSON.stringify(json).slice(0, 500) + "\n" + logs.slice(-1200));
  return json;
}

const agentPath = (r) => "/api/agent/stockup-packing-drafts/" + r.requestNo;
const baseRequest = (r) => "/api/stockup/collaboration/requests/" + r.requestId;
const uiPath = (r) => baseRequest(r) + "/packing-draft";
const input = (state, overrides = {}) => ({
  expectedRequestVersion: state.requestVersion, expectedDraftVersion: state.draftVersion,
  source: { file: "测试最终发货表.xlsx", sheet: "Sheet1", range: "C3:I8" },
  transportMode: "海运",
  lines: [
    { sku: " pack-a ", quantity: 89, packagingGroups: [
      { cartonCount: 2, unitsPerCarton: 40, cartonLengthCm: 42, cartonWidthCm: 30, cartonHeightCm: 30, cartonWeightKg: 10.25 },
      { kind: "remainder", cartonCount: 1, unitsPerCarton: 9 },
    ] },
    { sku: "PACK-B", quantity: 20, packagingGroups: [{ cartonCount: 1, unitsPerCarton: 20 }] },
  ],
  ...overrides,
});

try {
  for (let attempt = 0;; attempt += 1) {
    if (attempt >= 150 || child.exitCode !== null) throw Error("Server did not start\n" + logs);
    if ((await fetch(base + "/api/health").catch(() => null))?.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const admin = (await setupTestAdmin(base)).token;
  const keyFor = async (name, scopes, token = admin) => (await call("/api/agent-keys", {
    auth: token, method: "POST", data: { name, scopes }, status: 201,
  })).apiKey;
  const readonly = await keyFor("只读", ["agent:read"]);
  const writer = await keyFor("装箱录入", ["agent:read","stockup_packing_draft_write"]);
  const catalog = await call("/api/agent/manifest", { auth: writer });
  assert.equal(catalog.operations.find((x) => x.id === "save_stockup_packing_draft").accessible, true);
  assert.ok((await call("/api/agent/openapi.json", { auth: writer })).paths["/api/agent/stockup-packing-drafts/{requestNo}"]);
  await call(agentPath(main), { auth: readonly, status: 403 });
  const yunState = await call(agentPath(yunRequest), { auth: writer });
  const yunPacking = input(yunState);
  yunPacking.lines[0].packagingGroups[0].productionDate = "2026-10-26";
  yunPacking.lines[0].packagingGroups[0].expiryDate = "2029-10-25";
  const yunSaved = await call(agentPath(yunRequest), { auth: writer, method: "POST", data: yunPacking, key: "yun-final", status: 201 });
  assert.equal(yunSaved.draft.providerId, "yunwms_ru");
  assert.equal(yunSaved.draft.lines[0].packagingGroups[0].productionDate, "2026-10-26");
  assert.equal((await call(baseRequest(yunRequest), { auth: admin })).request.status, "waiting_shipment");
  const yunPush = { confirmed: true, expectedDraftVersion: yunSaved.draft.version };
  const yunPath = uiPath(yunRequest) + "/wms-order";
  const yunPushed = await call(yunPath, { auth: admin, method: "POST", data: yunPush });
  assert.equal(yunPushed.draft.wmsOrderNo, "YUN-FIXTURE-001");
  assert.deepEqual(yunOrder.items.map(({ quantity, box_no }) => [quantity, box_no]), [[40, "1"], [40, "2"], [9, "3"], [20, "4"]]);
  const yunJourney = (await call(baseRequest(yunRequest), { auth: admin })).request;
  assert.equal(yunJourney.status, "wms_created");
  assert.equal(yunJourney.version, yunState.requestVersion + 1);
  assert.equal(yunJourney.packingFlow.label, "WMS 入库单 · 新建");
  assert.equal((await call(yunPath, { auth: admin, method: "POST", data: yunPush })).alreadyCreated, true);
  assert.equal(yunPushCount, 1);

  const state = await call(agentPath(main), { auth: writer });
  assert.equal(state.draftVersion, 0);
  const packing = input(state);
  const preview = await call(agentPath(main), { auth: writer, method: "POST", data: { ...packing, dryRun: true } });
  assert.deepEqual(preview.preview.stats, { skuCount: 2, cartonCount: 4, quantity: 109 });
  assert.deepEqual(preview.preview.lines.map((line) => line.change), ["changed","added"]);
  assert.deepEqual(preview.preview.omitted.map((line) => line.sku), ["PACK-C"]);
  assert.equal((await call(uiPath(main), { auth: admin })).draft, null);
  assert.equal((await call(agentPath(main), {
    auth: writer, method: "POST", data: input(state, { dryRun: true, lines: [{ ...packing.lines[0], quantity: 90 }] }), status: 400,
  })).code, "packing_quantity_mismatch");

  const saved = await call(agentPath(main), { auth: writer, method: "POST", data: packing, key: "first", status: 201 });
  assert.equal(saved.draft.status, "draft");
  assert.equal(saved.draft.version, 1);
  assert.equal(pushes.length, 0);
  const original = (await call(baseRequest(main), { auth: admin })).request;
  assert.equal(original.version, state.requestVersion);
  assert.equal(original.status, "waiting_shipment");
  assert.deepEqual(original.lines.map((line) => line.sku).sort(), ["PACK-A","PACK-C"]);
  assert.deepEqual(original.shipments, []);
  assert.equal((await call(agentPath(main), { auth: writer, method: "POST", data: packing, key: "first" })).idempotentReplay, true);
  await call(agentPath(main), { auth: writer, method: "POST", data: { ...packing, trackingNo: "A", carrier: "B" }, key: "first", status: 409 });
  await call(agentPath(main), { auth: writer, method: "POST", data: packing, key: "stale", status: 409 });
  const reviewBody = { confirmed: true, expectedDraftVersion: 1 };
  await call(uiPath(main) + "/wms-order", { auth: writer, method: "POST", data: reviewBody, status: 403 });
  await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: { ...reviewBody, confirmed: false }, status: 400 });
  await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: { ...reviewBody, expectedDraftVersion: 3 }, status: 409 });
  assert.equal(pushes.length, 0);

  missingSku = "PACK-B";
  const preflight = await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: reviewBody, status: 409 });
  assert.equal(preflight.code, "packing_wms_product_missing");
  assert.match(preflight.message, /PACK-B/);
  assert.equal(pushes.length, 0);
  missingSku = "";

  wmsMode = "blocked";
  const started = new Promise((resolve) => { pushStarted = resolve; });
  const first = call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: reviewBody });
  await Promise.race([started, first]);
  await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: reviewBody, status: 409 });
  await call("/api/stockup/collaboration/shipments", {
    auth: admin, method: "POST", data: { requestId: main.requestId, lines: [{ requestId: main.requestId, shippedQty: 1 }] }, status: 409,
  });
  releasePush();
  const pushed = await first;
  assert.equal(pushed.draft.status, "pushed");
  assert.equal(pushed.draft.wmsOrderNo, "SEA-FIXTURE-001");
  const createdRequest = (await call(baseRequest(main), { auth: admin })).request;
  assert.equal(createdRequest.status, "wms_created");
  assert.equal(createdRequest.packingFlow.label, "WMS 草稿待提交");
  assert.equal(createdRequest.packingFlow.nextStep, "在 WMS 提交备货单");
  assert.deepEqual(createdRequest.packingFlow.stats, { skuCount: 2, cartonCount: 4, quantity: 109 });
  assert.equal(createdRequest.lifecycleActions.cancel.enabled, false);
  assert.equal(createdRequest.lifecycleActions.rollback.enabled, false);
  assert.equal(createdRequest.events.some((event) => event.eventType === "packing_wms_created"), true);
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].isDraft, 1);
  assert.equal(pushes[0].thirdOrderSn, "TZPK-" + main.requestNo);
  assert.deepEqual(pushes[0].goodsSkuList.map(({ quantity }) => quantity), [40, 40, 9, 20]);
  assert.equal((await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: reviewBody })).alreadyCreated, true);
  assert.equal(pushes.length, 1);

  const syncPath = uiPath(main) + "/refresh-wms";
  await call(syncPath, { method: "POST", auth: writer, data: {}, status: 403 });
  await call(syncPath, { method: "POST", auth: admin, data: {}, status: 503 });
  const liveOrder = {
    thirdOrderSn: pushes[0].thirdOrderSn, warehouseStockOrderNo: "SEA-FIXTURE-001",
    tab: "on_way", gmtApply: "2026-11-30 15:38:14", goodsSkuList: pushes[0].goodsSkuList,
  };
  remoteOrders.push(liveOrder);
  const refreshed = await call(syncPath, { method: "POST", auth: admin, data: {} });
  assert.equal(refreshed.draft.wmsProgress.phase, "in_transit");
  const readMain = async () => (await call(baseRequest(main), { auth: admin })).request;
  const transit = await readMain();
  assert.equal(transit.packingFlow.label, "WMS 在途 · 待签收");
  assert.equal(transit.journeyStage, "in_transit");
  assert.equal(transit.events.filter((event) => event.eventType === "packing_wms_submitted").length, 1);
  assert.equal(transit.events.find((event) => event.eventType === "packing_wms_submitted").occurredAt, "2026-11-30T07:38:14.000Z");
  const list = await call("/api/stockup/collaboration/requests", { auth: admin });
  assert.deepEqual(list.items.find((item) => item.id === main.requestId).packingFlow, transit.packingFlow);
  const cancel = await call(baseRequest(main) + "/cancel", { method: "POST", auth: admin, data: { reason: "测试校验" }, status: 409 });
  assert.equal(cancel.code, "packing_wms_order_active");
  const warehousePath = "/api/stockup/collaboration/warehouse-work-orders/" + historicOrderId;
  const originalOrder = (await call(warehousePath, { auth: admin })).workOrder;
  assert.equal(originalOrder.status, "inspecting");
  assert.equal(originalOrder.packingHistory, true);
  const inspection = await call(warehousePath + "/inspection", { auth: admin, method: "POST", data: { lines: [] }, status: 409 });
  assert.equal(inspection.code, "packing_warehouse_history");
  const rollback = await call(baseRequest(main) + "/rollback", { method: "POST", auth: admin, data: { reason: "测试校验" }, status: 409 });
  assert.equal(rollback.code, "request_rollback_blocked");
  assert.equal(pushes.length, 1);

  liveOrder.tab = "wait_in_storage";
  liveOrder.gmtSignEnd = "2026-11-30 16:01:00";
  await call("/api/stockup/sync", { method: "POST", auth: admin, data: {} });
  assert.equal((await readMain()).packingFlow.phase, "signed");

  liveOrder.tab = "had_in_storage";
  liveOrder.gmtInStorageEnd = "2026-11-30 16:20:00";
  await call(syncPath, { method: "POST", auth: admin, data: {} });
  liveOrder.tab = "on_way";
  delete liveOrder.gmtSignEnd;
  delete liveOrder.gmtInStorageEnd;
  await call(syncPath, { method: "POST", auth: admin, data: {} });
  const received = await readMain();
  assert.equal(received.packingFlow.phase, "received");
  assert.equal(received.events.filter((event) => event.eventType === "packing_wms_received").length, 1);
  assert.equal(received.receipts.length, 0);

  const otherState = await call(agentPath(ambiguous), { auth: writer });
  await call(agentPath(ambiguous), { auth: writer, method: "POST", data: input(otherState), key: "uncertain", status: 201 });
  wmsMode = "disconnect";
  await call(uiPath(ambiguous) + "/wms-order", { auth: admin, method: "POST", data: reviewBody, status: 502 });
  assert.equal((await call(uiPath(ambiguous), { auth: admin })).draft.status, "needs_manual_check");
  const attempts = pushes.length;
  await call(uiPath(ambiguous) + "/wms-order", { auth: admin, method: "POST", data: reviewBody, status: 409 });
  assert.equal(pushes.length, attempts);
  const missing = await call(uiPath(ambiguous) + "/reconcile-wms", { auth: admin, method: "POST", data: reviewBody });
  assert.equal(missing.draft.status, "needs_manual_check");
  const rearmed = await call(uiPath(ambiguous) + "/reconcile-wms", { auth: admin, method: "POST", data: { ...reviewBody, allowRetry: true } });
  assert.equal(rearmed.draft.status, "draft");
  const lastPush = pushes.at(-1);
  remoteOrders.push({ warehouseStockOrderId: 974001, thirdOrderSn: lastPush.thirdOrderSn, tab: "draft", goodsSkuList: lastPush.goodsSkuList });
  const reconciled = await call(uiPath(ambiguous) + "/wms-order", { auth: admin, method: "POST", data: reviewBody });
  assert.equal(reconciled.reconciled, true);
  assert.equal(reconciled.draft.wmsOrderNo, "974001");
  assert.equal(pushes.length, attempts);
  const reconciledRequest = (await call(baseRequest(ambiguous), { auth: admin })).request;
  assert.equal(reconciledRequest.status, "wms_created");
  assert.equal(reconciledRequest.packingFlow.phase, "draft");
  const recoveredOrder = remoteOrders.at(-1);
  recoveredOrder.tab = "discard";
  recoveredOrder.gmtDiscard = "2026-11-30 16:22:00";
  await call(uiPath(ambiguous) + "/refresh-wms", { method: "POST", auth: admin, data: {} });
  const cancelledWms = (await call(baseRequest(ambiguous), { auth: admin })).request;
  assert.equal(cancelledWms.packingFlow.phase, "cancelled");
  assert.equal(cancelledWms.lifecycleActions.cancel.enabled, true);
  assert.equal(pushes.length, attempts);
  const newRequestInput = {
    project, destinationCountry: "印度尼西亚", destinationWarehouseId: warehouseId, destinationWarehouseName: "印尼测试仓",
    expectedArrivalAt: "2026-12-30", reason: "线下已装箱", submit: true,
    lines: [{ sku: "PACK-A", productName: "商品 A", requestedQty: 89 }, { sku: "PACK-B", productName: "商品 B", requestedQty: 20 }],
  };
  const makeSubmitted = data => call("/api/stockup/collaboration/requests", { auth: admin, method: "POST", data, status: 201 });
  const ordinary = await makeSubmitted(newRequestInput);
  const ordinaryState = await call(agentPath(ordinary), { auth: writer });
  const ordinarySave = await call(agentPath(ordinary), { auth: writer, method: "POST", data: { ...input(ordinaryState), dryRun: true }, status: 409 });
  assert.equal(ordinarySave.code, "packing_request_state");

  const offline = await makeSubmitted({
    ...newRequestInput, sourceType: "offline_final_packing", sourceRef: "CARGO-22", sourceSnapshot: { boxMark: "EXAMPLE-MARK" },
  });
  const offlineState = await call(agentPath(offline), { auth: writer });
  const offlineInput = input(offlineState, { carrier: "测试货代", trackingNo: "CARGO-22" });
  const mismatchedSource = await call(agentPath(offline), { auth: writer, method: "POST", data: { ...offlineInput, trackingNo: "OTHER", dryRun: true }, status: 409 });
  assert.equal(mismatchedSource.code, "packing_source_mismatch");
  const mismatchedLines = await call(agentPath(offline), { auth: writer, method: "POST", data: { ...offlineInput, lines: offlineInput.lines.slice(0, 1), dryRun: true }, status: 409 });
  assert.equal(mismatchedLines.code, "packing_offline_lines_mismatch");
  const offlineSaved = await call(agentPath(offline), { auth: writer, method: "POST", data: offlineInput, key: "offline-final-review", status: 201 });
  assert.equal((await call(baseRequest(offline), { auth: admin })).request.packingFlow.phase, "review");
  wmsMode = "success";
  const offlinePush = await call(uiPath(offline) + "/wms-order", { auth: admin, method: "POST", data: { confirmed: true, expectedDraftVersion: offlineSaved.draft.version } });
  assert.equal(offlinePush.draft.providerId, "sea_wms");
  assert.equal(offlinePush.draft.wmsOrderNo, "SEA-FIXTURE-001");
  assert.equal(pushes.at(-1).trackingNo, "CARGO-22");
  assert.match(pushes.at(-1).customerNote, /EXAMPLE-MARK/);
  const offlineReadback = (await call(baseRequest(offline), { auth: admin })).request;
  assert.equal(offlineReadback.status, "wms_created");
  assert.equal(offlineReadback.version, offlineState.requestVersion + 1);
  assert.equal(offlineReadback.routePlanVersion, 0);
  assert.deepEqual(offlineReadback.shipments, []);
  console.log("Agent packing draft preview, scope, WMS preflight, reconciliation and duplicate prevention passed.");
} finally {
  releasePush?.();
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
  wms.closeAllConnections?.();
  await new Promise((resolve) => wms.close(resolve));
  rmSync(cache, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
