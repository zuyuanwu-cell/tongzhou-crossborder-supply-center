import { setupTestAdmin } from "./support/setup-test-admin.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { shopDirectoryKey } from "../server/shop-directory.js";

const date = "2026-10-20";
const port = 23000 + Math.floor(Math.random() * 10000);
const base = `http://127.0.0.1:${port}`;
const cache = mkdtempSync(join(tmpdir(), "tongzhou-user-shop-access-"));
const fixturePassword = "local-pass-123";
const orders = [["Alpha Shop", "项目甲"], ["Beta Shop", "项目乙"], ["Legacy Shop", "项目甲"], ["Ambiguous Shop", "项目乙"]]
  .map(([shopName, projectGroup], index) => ({
    shopName, projectGroup, providerId: "sea_wms", country: "印度尼西亚", platform: "shopee",
    warehouseId: "id-warehouse", warehouseName: "印尼仓", orderId: `ORDER-${index + 1}`, orderNo: `ORDER-${index + 1}`,
    lineId: `LINE-${index + 1}`, shippedAt: `${date} 10:00:00`, sku: "TEST-SKU", productName: "测试商品",
    quantity: 1, salesAmount: 10000, currency: "IDR", salesAmountScope: "order_allocated",
    salesAmountOrderTotal: 10000, salesAmountSource: "order.orderAmount", salesAmountValid: true,
  }));
const [alpha, beta, legacy, ambiguous] = orders.map(shopDirectoryKey);
// Scoped daily reports require a verifiable warehouse for each imported shop-day.
orders.push({...orders[0],orderId:"OCT21",orderNo:"OCT21",lineId:"NEXT-DAY",shippedAt:"2026-10-21 10:00:00"});
writeFileSync(join(cache, "orders-sync.json"), JSON.stringify({ orders, syncedAt: `${date}T00:00:00.000Z` }));
writeFileSync(join(cache, "order-analysis-settings.json"), JSON.stringify({
  shopAssignments: {
    [legacy]: { viewerNames: ["历史运营"] },
    [ambiguous]: { viewerNames: ["同名运营"] },
  },
  projectGroupTeams: [{ name: "项目甲", leaderIds: [], memberIds: ["unrelated-member"], inheritUnassignedShops: true }],
}));

writeFileSync(join(cache,"shop-register.json"),JSON.stringify({
  codes:{IDSP6081:[{sheet:"来源",row:2}]},series:{TK:101},reserved:["IDSP6092"],
  rules:{channels:{TZ:"同舟"},markets:{ID:"印尼"},types:{"6":"本土"},platforms:{SP:"Shopee"}}
}));
writeFileSync(join(cache,"miaoshou-shops.json"),JSON.stringify({syncedAt:new Date().toISOString(),
  shops:[{shopId:"90210",shopNick:"待首单测试店铺",site:"ID",platform:"shopee",status:"normal",gmtExpire:"2025-12-01 00:00:00"}]}));
const server = spawn(process.execPath, ["server/server.js"], {
  env: {
    ...process.env,
    NODE_ENV: "development",
    API_PORT: String(port),
    CACHE_DIR: cache,
    SKIP_ENV_FILE: "true",
    AUTH_SESSION_SECRET: "local-shop-access-session",
    AUTO_SYNC_INTERVAL_MS: "0",
    SYNC_SCHEDULER_ENABLED: "false",
    BACKGROUND_JOBS_ENABLED: "false",
    PERFORMANCE_FX_AUTO_SYNC: "false",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
server.stdout.on("data", (data) => { logs += data; });
server.stderr.on("data", (data) => { logs += data; });

async function request(path, token = "", method = "GET", body, status = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  assert.ok([status].flat().includes(response.status), `${method} ${path}: ${JSON.stringify(result).slice(0, 600)}\n${logs.slice(-2200)}`);
  return result;
}

try {
  for (let attempt = 0; ; attempt += 1) {
    if (attempt === 160 || server.exitCode !== null) throw new Error(`Test server did not start\n${logs}`);
    const health = await fetch(base + "/api/health").catch(() => null);
    if (health?.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  const admin = (await setupTestAdmin(base)).token;
  const role = (await request("/api/roles", admin, "POST", {
    name: "店铺权限测试运营", type: "direct", permissions: ["performance_analysis", "performance_revenue"],
  }, 201)).role;
  async function createUser(username, displayName) {
    const created = await request("/api/users", admin, "POST", {
      username, displayName, password: fixturePassword, role: "direct", roleId: role.id,
    }, [201, 202]);
    return created.user.id;
  }
  async function login(username) {
    return (await request("/api/login", "", "POST", { username, password: fixturePassword })).token;
  }
  const originalOwner = await createUser("owner", "同名运营");
  const target = await createUser("target", "同名运营");
  const thirdViewer = await createUser("viewer", "历史运营");
  const targetToken = await login("target");
  const originalToken = await login("owner");
  const viewerToken = await login("viewer");
  const accessPath = (id) => `/api/users/${id}/shop-access`;
  const get = (id = target) => request(accessPath(id), admin);
  const patch = (state, section, changes, status = 200, id = target) =>
    request(accessPath(id), admin, "PATCH", { version: state.version, section, changes }, status);
  const row = (state, key) => state.shops.find((shop) => shop.key === key);
  const report = `/api/shop-daily-report?dateFrom=${date}&dateTo=${date}`;
  const details = (key) => `/api/shop-daily-report/orders?dateFrom=${date}&dateTo=${date}&shopKey=${encodeURIComponent(key)}`;

  const reportKeys = async (session) => (await request(report, session)).rows.map((item) => item.shopKey);
  await request(accessPath(target), "", "GET", undefined, 401);
  await request(accessPath(target), targetToken, "GET", undefined, 403);
  await request(accessPath(target), targetToken, "PATCH", {}, 403);

  await request("/api/shop-directory/project-group", admin, "PATCH", {
    shopKeys: [beta], ownerId: originalOwner, viewerIds: [thirdViewer],
  });
  const centerPath="/api/shop-directory/center";
  const first=await request(centerPath,admin);
  const draft=first.records.find(x=>x.virtual);
  assert.equal(draft.key,"ms:90210");
  assert.equal(first.grants.find(g=>g.kind==="ms").label,"日期已过待核实");
  assert.equal(first.history[0].after.ownerId,originalOwner);
  assert.equal(first.history[0].before.ownerId,"");
  const directCenter=await request(centerPath,originalToken);
  assert.deepEqual(directCenter.records.map(x=>x.key),[beta]);
  assert.deepEqual(directCenter.history,[]);
  assert.deepEqual(directCenter.reviews,[]);
  const save={action:"profile",key:draft.key,version:first.version,channel:"TZ",identity:"131000057",
    ownerId:target,kind:"6",market:"ID",newShop:true,fingerprint:draft.fingerprint,previewCode:"IDSP6093"};
  await request(centerPath,originalToken,"POST",save,403);
  await request(centerPath,admin,"POST",{...save,newShop:false},400);
  await request(centerPath,admin,"POST",save);
  await request(centerPath,admin,"POST",save,409);
  const after=await request(centerPath,admin);
  const registered=after.records.find(s=>s.key===draft.key);
  assert.equal(registered.code,"IDSP6093");
  assert.equal(registered.standard,"TZ-运营-同名运营-IDSP6093-000057");
  await request(centerPath,admin,"POST",{...save,version:after.version,fingerprint:registered.fingerprint,identity:"9999999"},400);
  await request(centerPath,admin,"POST",{action:"check",version:after.version,key:beta,id:"id-warehouse",state:"invalid"});
  const checked=await request(centerPath,admin);
  assert.equal(checked.grants.find(g=>g.key===beta).label,"已失效");
  assert.equal(checked.grants.find(g=>g.kind==="ms").label,"日期已过待核实");
  let state = await get();
  assert.equal(row(state, beta).owned, false, "duplicate names must not confer ID-backed ownership");
  assert.equal(row(state, beta).shared, false);
  assert.equal(row(state, ambiguous).viewerConflict, true);
  assert.equal(row(await get(thirdViewer), legacy).shared, true);
  assert.equal((await reportKeys(targetToken)).includes(beta), false);
  assert.equal((await reportKeys(viewerToken)).includes(legacy), true);

  await patch(state, "shops", [{ key: beta, role: "viewer" }, { key: ambiguous, role: "none" }], 409);
  assert.equal(row(await get(), beta).shared, false, "batch rejection must not apply any changes");
  const viewerState = await get(thirdViewer);
  await patch(viewerState, "shops", [{ key: legacy, role: "none" }], 200, thirdViewer);
  assert.equal((await reportKeys(viewerToken)).includes(legacy), false);

  const stale = state;
  state = await get();
  await patch(stale, "groups", [{ name: "项目甲", role: "leader" }], 409);
  const previous = state;
  state = await patch(state, "groups", [{ name: "项目甲", role: "leader" }, { name: "项目乙", role: "member" }]);
  assert.equal(state.groups.find((group) => group.name === "项目乙").inheritUnassignedShops, false);
  assert.equal(row(state, alpha).inherited, true);
  assert.equal(row(state, beta).inherited, false);
  assert.equal((await reportKeys(targetToken)).includes(alpha), true);
  assert.equal((await reportKeys(targetToken)).includes(beta), false);
  await patch(previous, "shops", [{ key: beta, role: "viewer" }], 409);

  state = await patch(state, "shops", [{ key: beta, role: "viewer" }]);
  assert.equal(row(state, beta).shared, true);
  assert.equal(row(state, beta).ownerRef, originalOwner);
  assert.equal(row(state, beta).projectGroup, "项目乙");
  assert.equal((await reportKeys(targetToken)).includes(beta), true);
  assert.equal((await request(details(beta), targetToken)).orders[0].orderNo, "ORDER-2");

  await patch(state, "shops", [{ key: beta, role: "owner" }], 409);
  await patch(state, "shops", [{ key: beta, role: "owner", expectedOwnerRef: thirdViewer }], 409);
  state = await patch(state, "shops", [{ key: beta, role: "owner", expectedOwnerRef: originalOwner }]);
  assert.equal(row(state, beta).owned, true);
  assert.equal(row(state, beta).shared, false);
  assert.equal(row(await get(thirdViewer), beta).shared, true);
  assert.equal((await reportKeys(originalToken)).includes(beta), false);
  assert.equal((await reportKeys(viewerToken)).includes(beta), true);

  state = await patch(state, "shops", [{ key: beta, role: "none" }]);
  assert.equal((await reportKeys(targetToken)).includes(beta), false);
  const revokedOrders = await fetch(base + details(beta), { headers: { Authorization: `Bearer ${targetToken}` } });
  assert.equal(revokedOrders.status, 200);
  const revokedPayload = await revokedOrders.json();
  assert.equal(revokedPayload.total, 0);
  assert.deepEqual(revokedPayload.orders, []);
  assert.equal(row(await get(thirdViewer), beta).shared, true);
  const directoryExport = await fetch(base + "/api/shop-directory/export", { headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(directoryExport.status, 200);
  const betaCsv = (await directoryExport.text()).split("\r\n").find((line) => line.includes("Beta Shop"));
  assert.ok(betaCsv.includes(thirdViewer) && betaCsv.includes("项目乙") && !betaCsv.includes(target));

  // An operator with a shop grant can open the report using its independent permission.
  const direct = (await request("/api/users", admin, "POST", {
    username: "daily-only", displayName: "独立日报运营", password: fixturePassword, role: "direct",
  }, [201, 202])).user;
  const directToken = await login(direct.username);
  const reportPermissions = (allow = [], deny = []) => request("/api/users/" + direct.id + "/permissions", admin, "PATCH", {
    permissionOverrides: { allow, deny },
    dataScopes: { warehouseIds: ["id-warehouse"] },
  });
  await patch(await get(direct.id), "shops", [{ key: alpha, role: "viewer" }], 200, direct.id);
  assert.deepEqual((await get(direct.id)).dailyAccess, {
    view: false, edit: false, enabled: true, allShops: false, grantedShopCount: 1, scopedShopCount: null,
  });
  await request(report, directToken, "GET", undefined, 403);
  await reportPermissions(["shop_daily_view"]);
  assert.deepEqual((await get(direct.id)).dailyAccess, {
    view: true, edit: false, enabled: true, allShops: false, grantedShopCount: 1, scopedShopCount: 1,
  });
  const nextDay = "2026-10-21";
  const importPath = "/api/shop-daily-report/import";
  const recollectPath = "/api/shop-daily-report/recollect";
  const reviewPath = "/api/shop-daily-report/review-orders";
  const metricsPath = (key) => "/api/shop-daily-report/metrics?shopKey=" + encodeURIComponent(key) + "&date=" + nextDay;
  const nextReport = "/api/shop-daily-report?dateFrom=" + nextDay + "&dateTo=" + nextDay;
  const review = (key, id) => ({ id, shopKey: key, date, orderNo: "REVIEW-1", amount: 14000, receivedAmount: 4000, quantity: 1 });
  const { reviewOrders: [outsideReview] } = await request(reviewPath, admin, "POST", { rows: [review(beta)] });
  const outsideReviewPath = reviewPath + "/" + outsideReview.id;
  const input = { content: "日期,店铺,国家,平台,访客数,订单数,支付金额\n" + nextDay + ",Alpha Shop,印度尼西亚,shopee,17,4,60000", dryRun: false };
  await request(importPath, admin, "POST", input);
  const basic = await request(nextReport, directToken);
  assert.deepEqual(basic.options.shops.map((shop) => shop.value), [alpha]);
  assert.equal(basic.rows.length, 1);
  assert.equal(basic.rows[0].visitors, 17);
  assert.equal(basic.rows[0].orderCount, 4);
  for (const projected of [basic.rows[0], basic.shops[0], basic.incompleteShops[0], basic.totals, basic.incompleteTotals].filter(Boolean)) {
    for (const field of ["payCny", "payLocal", "realSalesCny", "systemSalesCny", "adOnsiteCny", "adRebateLocal", "adRebateCny", "adNetLocal", "roi", "aovCny", "productCostCny", "profitCny", "profitMargin"]) {
      assert.ok(!(field in projected), field + " must be absent from a basic report");
    }
  }
  assert.deepEqual(basic.reviewOrders, []);
  assert.deepEqual(basic.importLog, []);
  // The scoped projection exposes counters for authorized shop-days only. The
  // review created for Beta above must never appear in Alpha's counters.
  assert.deepEqual(basic.store,{metricCount:1,reviewOrderCount:0,latestMetricDate:nextDay,lastImport:null});
  await request(details(alpha), directToken, "GET", undefined, 403);
  await request(importPath, directToken, "POST", input, 403);
  await request(recollectPath, "", "POST", { shopKey: alpha, date }, 401);
  await request(recollectPath, directToken, "POST", { shopKey: alpha, date }, 409);
  const { token: nodeToken, node: scopedNode } = await request("/api/collector/nodes/pair", admin, "POST", { name: "测试日报补采节点" });
  const heartbeat = () => request("/api/collector/agent/heartbeat", nodeToken, "POST", {
    scopedShopCommands: true, commandProtocol: 1, stores: [
      { storeId: "alpha", shopKey: alpha, enabled: true },
      { storeId: "beta", shopKey: beta, enabled: true },
    ],
  });
  await heartbeat();
  const recoverable = (await request(nextReport + "&coverageDetails=1", directToken)).coverage.shops.find((shop) => shop.shopKey === alpha);
  assert.equal(recoverable.gaps[0].canRecollect, true);
  await request(recollectPath, directToken, "POST", { shopKey: beta, date: nextDay }, 403);
  assert.equal((await request(recollectPath, directToken, "POST", { shopKey: alpha, date: nextDay }, 202)).status, "queued");
  assert.equal((await request(recollectPath, directToken, "POST", { shopKey: alpha, date: nextDay })).status, "queued");
  const queuedCommands = (await heartbeat()).commands;
  assert.equal(queuedCommands.length, 1);
  assert.equal(queuedCommands[0].targetShopKey, alpha);
  assert.deepEqual(queuedCommands[0].storeIds, ["alpha"]);
  assert.deepEqual(queuedCommands[0].dates, [nextDay]);
  await request(`/api/collector/nodes/${scopedNode.id}/commands`, directToken, "POST", { type: "collect" }, 403);
  await request(`/api/collector/nodes/${scopedNode.id}`, admin, "PATCH", { disabled: true });
  await request(reviewPath, directToken, "POST", { rows: [review(alpha)] }, 403);
  await request(metricsPath(alpha), directToken, "DELETE", undefined, 403);
  await request("/api/collector/nodes/pair", directToken, "POST", {}, 403);

  await reportPermissions(["shop_daily_view", "performance_revenue"]);
  const withRevenue = await request(nextReport, directToken);
  assert.equal(withRevenue.rows[0].payLocal, 60000);
  assert.equal("productCostCny" in withRevenue.rows[0], false);
  assert.equal("profitCny" in withRevenue.rows[0], false);
  assert.equal((await request(details(alpha), directToken)).orders[0].orderNo, "ORDER-1");
  assert.equal((await request(details(beta), directToken)).total, 0);

  await reportPermissions(["shop_daily_view", "performance_cost"]);
  const withCost = (await request(nextReport, directToken)).rows[0];
  assert.ok("productCostCny" in withCost);
  assert.ok("adOnsiteCny" in withCost);
  assert.ok(!("payCny" in withCost) && !("roi" in withCost) && !("profitCny" in withCost));

  await reportPermissions(["shop_daily_view", "performance_profit"]);
  const withProfit = (await request(nextReport, directToken)).rows[0];
  assert.ok("profitCny" in withProfit);
  assert.ok(!("payCny" in withProfit) && !("productCostCny" in withProfit) && !("profitMargin" in withProfit));

  await reportPermissions(["shop_daily_edit"]);
  assert.equal((await get(direct.id)).dailyAccess.edit, true);
  await request("/api/shop-daily-report/ingest/pair", directToken, "POST", {}, 403);
  await request(metricsPath(beta), directToken, "DELETE", undefined, 403);
  await request(recollectPath, directToken, "POST", { shopKey: beta, date }, 403);
  await request(recollectPath, directToken, "POST", { shopKey: alpha, date: "2026-02-30" }, 400);
  await request(recollectPath, directToken, "POST", { shopKey: alpha, date }, 409);
  await request(outsideReviewPath, directToken, "DELETE", undefined, 403);
  await request(reviewPath, directToken, "POST", { rows: [review(alpha), review(beta)] }, 403);
  await request(reviewPath, directToken, "POST", { rows: [review(alpha, outsideReview.id)] }, 403);
  const saved = await request(reviewPath, directToken, "POST", { rows: [review(alpha)] });
  assert.equal("amount" in saved.reviewOrders[0], false);
  assert.equal(saved.reviewOrders[0].shopKey, alpha);
  const reviewResult = await request(report, directToken);
  assert.equal("receivedAmount" in reviewResult.reviewOrders[0], false);
  assert.equal((await request(reviewPath + "/" + saved.reviewOrders[0].id, directToken, "DELETE")).removed, 1);

  const mixedImport = { ...input, content: input.content.replace(",17,4,", ",50,4,") + "\n" + nextDay + ",Beta Shop,印度尼西亚,shopee,19,5,70000" };
  await request(importPath, directToken, "POST", mixedImport, 400);
  assert.equal((await request(nextReport, directToken)).rows[0].visitors, 17);
  assert.equal((await request(importPath, directToken, "POST", input)).written, 1);
  assert.equal((await request(metricsPath(alpha), directToken, "DELETE")).removed, 1);
  const pendingReceipt = (await request(reviewPath, admin, "POST", {
    rows: [{ ...review(alpha), orderNo: "", receivedAmount: null, note: "keep this note" }],
  })).reviewOrders[0];
  const receiptPath = reviewPath + "/" + pendingReceipt.id;
  await request(receiptPath, directToken, "PATCH", { receivedAmount: 0 }, 403);
  await reportPermissions(["shop_daily_edit", "performance_revenue"]);
  await request(outsideReviewPath, directToken, "PATCH", { receivedAmount: 0 }, 403);
  await request(receiptPath, directToken, "PATCH", { receivedAmount: null }, 400);
  const { reviewOrder: updatedReceipt } = await request(receiptPath, directToken, "PATCH", { receivedAmount: 0 });
  assert.deepEqual({ ...updatedReceipt, updatedAt: pendingReceipt.updatedAt }, { ...pendingReceipt, receivedAmount: 0 });
  await request(receiptPath, directToken, "PATCH", { receivedAmount: 10 }, 409);
  const storedReceipt = (await request(report, directToken)).reviewOrders.find((order) => order.id === pendingReceipt.id);
  assert.equal(storedReceipt.receivedAmount, 0);
  await reportPermissions(["shop_daily_edit"], ["shop_daily_view"]);
  await request(report, directToken, "GET", undefined, 403);
  await request(recollectPath, directToken, "POST", { shopKey: alpha, date: nextDay }, 403);
  await request(importPath, directToken, "POST", input, 403);

  await request(`/api/users/${target}/status`, admin, "PATCH", { status: "disabled" }, [200, 202]);
  state = await get();
  assert.equal(state.canAssign, false);
  await patch(state, "shops", [{ key: beta, role: "viewer" }], 400);
  await patch(state, "groups", [{ name: "项目甲", role: "none" }]);
  assert.equal((await get()).groups.find((group) => group.name === "项目甲").role, "none");
  console.log("user shop access API tests passed");
} finally {
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
  rmSync(cache, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
