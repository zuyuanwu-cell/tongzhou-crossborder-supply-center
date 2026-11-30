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
const accessCode = "packing-draft-integration";
const warehouseId = "fixture-sea-id";
const project = "装箱导入测试";
const product = (sku) => ({ id: sku, sku, name: "商品 " + sku, unit: "盒" });
const products = ["PACK-A","PACK-B","PACK-C"].map(product);
const pushes = [];
const remoteOrders = [];
let missingSku = "";
let releasePush;
let pushStarted;
let wmsMode = "success";
const wms = createServer(async (req, res) => {
  const body = [];
  for await (const chunk of req) body.push(chunk);
  res.setHeader("Content-Type", "application/json");
  const path = new URL(req.url, "http://localhost").pathname;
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

const child = spawn(process.execPath, ["server/server.js"], {
  env: {
    ...process.env, API_PORT: String(port), NODE_ENV: "development", SKIP_ENV_FILE: "true",
    CACHE_DIR: cache, STOCKUP_COLLABORATION_DB_PATH: dbPath,
    INTERNAL_ACCESS_CODE: accessCode, AUTH_SESSION_SECRET: "packing-synthetic-session-secret",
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
  const login = await call("/api/login", { method: "POST", data: { code: accessCode } });
  const admin = login.token;
  const keyFor = async (name, scopes, token = admin) => (await call("/api/agent-keys", {
    auth: token, method: "POST", data: { name, scopes }, status: 201,
  })).apiKey;
  const readonly = await keyFor("只读", ["agent:read"]);
  const writer = await keyFor("装箱录入", ["agent:read","stockup_packing_draft_write"]);
  const catalog = await call("/api/agent/manifest", { auth: writer });
  assert.equal(catalog.operations.find((x) => x.id === "save_stockup_packing_draft").accessible, true);
  assert.ok((await call("/api/agent/openapi.json", { auth: writer })).paths["/api/agent/stockup-packing-drafts/{requestNo}"]);
  await call(agentPath(main), { auth: readonly, status: 403 });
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
  assert.equal(createdRequest.nextAction.label, "WMS 备货单已创建");
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].isDraft, 1);
  assert.equal(pushes[0].thirdOrderSn, "TZPK-" + main.requestNo);
  assert.deepEqual(pushes[0].goodsSkuList.map(({ quantity }) => quantity), [40, 40, 9, 20]);
  assert.equal((await call(uiPath(main) + "/wms-order", { auth: admin, method: "POST", data: reviewBody })).alreadyCreated, true);
  assert.equal(pushes.length, 1);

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
  assert.equal((await call(baseRequest(ambiguous), { auth: admin })).request.status, "wms_created");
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
