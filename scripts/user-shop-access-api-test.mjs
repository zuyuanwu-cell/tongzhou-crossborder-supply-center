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
const code = "local-shop-access-admin";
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
writeFileSync(join(cache, "orders-sync.json"), JSON.stringify({ orders, syncedAt: `${date}T00:00:00.000Z` }));
writeFileSync(join(cache, "order-analysis-settings.json"), JSON.stringify({
  shopAssignments: {
    [legacy]: { viewerNames: ["历史运营"] },
    [ambiguous]: { viewerNames: ["同名运营"] },
  },
  projectGroupTeams: [{ name: "项目甲", leaderIds: [], memberIds: ["unrelated-member"], inheritUnassignedShops: true }],
}));

const server = spawn(process.execPath, ["server/server.js"], {
  env: {
    ...process.env,
    NODE_ENV: "development",
    API_PORT: String(port),
    CACHE_DIR: cache,
    SKIP_ENV_FILE: "true",
    INTERNAL_ACCESS_CODE: code,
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
  const admin = (await request("/api/login", "", "POST", { code })).token;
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
  await request(accessPath(target), "", "GET", undefined, 403);
  await request(accessPath(target), targetToken, "GET", undefined, 403);
  await request(accessPath(target), targetToken, "PATCH", {}, 403);

  await request("/api/shop-directory/project-group", admin, "PATCH", {
    shopKeys: [beta], ownerId: originalOwner, viewerIds: [thirdViewer],
  });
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
