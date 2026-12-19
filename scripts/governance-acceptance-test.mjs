import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { shopDirectoryKey, resolveShopScope } from "../server/shop-directory.js";
import { scopeOrderSyncJob } from "../server/order-sync-job-state.js";

const { cacheDir, admin, password, call, account, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const file = (name) => join(cacheDir, name);
const read = (name) => readFileSync(file(name), "utf8");
const save = (name, value) => writeFileSync(file(name), JSON.stringify(value));
const orders = ["alpha", "beta", "gamma", "private"].map((shopName, i) => ({
  country: "印度尼西亚",
  warehouseId: "one",
  warehouseName: "仓一",
  providerId: "sea_wms",
  platform: "tiktok",
  shopName,
  orderNo: "o" + i,
  orderId: "o" + i,
  lineId: "l" + i,
  sku: "sku" + i,
  quantity: 1,
  shippedAt: "2026-08-28 10:00:00",
}));
const keys = orders.map((o) => shopDirectoryKey(o));
const teamPath = "/api/shop-directory/project-group-teams";
const edit = (token, i, status) =>
  call(
    token,
    "/api/shop-directory/project-group",
    "PATCH",
    { shopKeys: [keys[i]], shopUrl: "https://example.test/" + i },
    status,
  );
const analysis = "/api/order-analysis?dateFrom=2026-08-28&dateTo=2026-08-28&scope=all";
async function expectOrders(token, ids) {
  const data = await call(token, analysis);
  assert.deepEqual(
    data.recentOrders.map((o) => o.orderNo).sort(),
    ids.map((i) => "o" + i),
  );
  assert.equal(data.counts.orderCount, ids.length);
}
const jobs = "/api/orders/sync-jobs";
const latest = async (token) => (await call(token, jobs + "/latest")).job;
const deny = (id, key) => call(admin, "/api/users/" + id + "/permissions", "PATCH", { deny: [key] });
async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (await check()) return;
    await wait(30);
  }
  assert.fail("Fixture did not reach the expected state");
}
try {
  save(
    "warehouse-connections.json",
    ["one", "two"].map((id) => ({ id, name: id, country: "印度尼西亚", providerId: "sea_wms" })),
  );
  save("warehouse-sync.json", {
    products: [],
    results: [],
    inventory: [{ warehouseId: "one", sku: "X", availableQty: 15 }],
  });
  save("orders-sync.json", { orders, results: [], syncedAt: "2026-08-28T00:00:00Z" });
  save("order-analysis-settings.json", {
    shopAssignments: Object.fromEntries(
      keys.map((key, i) => [
        key,
        { projectGroup: ["A", "B", "C", "C"][i], ...(i === 3 ? { ownerName: "other" } : {}) },
      ]),
    ),
  });
  startServer({ preload: new URL("./fixtures/paused-wms.mjs", import.meta.url).href });
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "rootadmin", password, role: "admin" }, 201);
  const lead = await account("multilead", ["order_analysis"]);
  const peer = await account("peer", ["order_analysis"]);
  const teams = async (transferred) =>
    call(admin, teamPath, "POST", {
      teams: [
        { name: "A", leaderIds: [transferred ? peer.id : lead.id] },
        { name: "B", leaderIds: [lead.id, peer.id] },
        { name: "C", memberIds: transferred ? [] : [lead.id], inheritUnassignedShops: true },
      ],
    });
  await teams(false);
  await expectOrders(lead.token, [0, 1, 2]);
  await expectOrders(peer.token, [1]);
  await edit(lead.token, 0, 200);
  await edit(lead.token, 1, 200);
  await edit(lead.token, 2, 403);
  await teams(true);
  await expectOrders(lead.token, [1]);
  await expectOrders(peer.token, [0, 1]);
  await edit(lead.token, 0, 403);
  await edit(peer.token, 0, 200);
  const { user } = await call(lead.token, "/api/me");
  const { role } = await call(
    admin,
    "/api/roles",
    "POST",
    { type: "direct", name: "受限岗", permissions: ["quick_nav"] },
    201,
  );
  await call(admin, "/api/users/" + lead.id + "/role", "PATCH", { roleId: role.id });
  await call(lead.token, analysis, "GET", undefined, 403);
  await call(admin, "/api/users/" + lead.id + "/role", "PATCH", { roleId: user.roleId });
  await expectOrders(lead.token, [1]);
  const status = "/api/users/" + lead.id + "/status";
  for (const value of ["disabled", "active"]) await call(admin, status, "PATCH", { status: value }, 202);
  assert.equal((await call(lead.token, "/api/me")).user.role, "guest");
  const fresh = await call("", "/api/login", "POST", { username: "multilead", password });
  await expectOrders(fresh.token, [1]);
  const sameName = resolveShopScope({
    user: { id: "new", displayName: "same" },
    directory: {
      shops: [
        { key: "a", ownerId: "old", ownerName: "same" },
        { key: "b", viewerIds: ["old"], viewerNames: ["same"] },
      ],
    },
  });
  assert.equal(sameName.visibleShopKeys.size, 0);
  console.log("Multi-project, team transfer, role and session checks passed");

  const runner = await account("runner", ["order_sync_run", "inventory_sync_run"], { warehouseIds: ["one"] });
  const second = await account("second", ["order_sync_run"], { warehouseIds: ["two"] });
  const original = read("orders-sync.json");
  await call(runner.token, jobs, "POST", { warehouseIds: ["one", "two"] }, 403);
  const accepted = await call(runner.token, "/api/orders/sync?days=30", "POST", {}, 202);
  assert.deepEqual(accepted.job.warehouseIds, ["one"]);
  await until(() => existsSync(file("orders.calls")));
  assert.equal(await latest(second.token), null);
  await call(second.token, jobs, "POST", { warehouseIds: ["two"] }, 409);
  await call(runner.token, jobs, "POST", { warehouseIds: ["two"] }, 403);
  assert.equal((await call(runner.token, jobs, "POST", { warehouseIds: ["one"] }, 202)).reused, true);
  await deny(runner.id, "order_sync_run");
  save("orders.release", true);
  await until(async () => (await latest(admin)).status === "failed");
  assert.equal(read("orders-sync.json"), original);
  assert.equal(read("orders.calls"), "one\n");
  await call(runner.token, jobs + "/latest", "GET", undefined, 403);
  const other = await call(second.token, jobs, "POST", { warehouseIds: ["two"], days: 1 }, 202);
  await until(async () => (await latest(second.token))?.status === "completed");
  assert.deepEqual(other.job.warehouseIds, ["two"]);
  assert.deepEqual(
    JSON.parse(read("orders-sync.json")).orders.map((o) => o.orderNo),
    orders.map((o) => o.orderNo),
  );
  // Keep the execution permission but move the actor to a different warehouse mid-job.
  rmSync(file("orders.release"));
  const mover = await account("mover", ["order_sync_run"], { warehouseIds: ["one"] });
  const moverRole = (await call(mover.token, "/api/me")).user.roleId;
  const beforeMove = read("orders-sync.json");
  const callCount = read("orders.calls").length;
  await call(mover.token, jobs, "POST", { warehouseIds: ["one"], days: 1 }, 202);
  await until(() => read("orders.calls").length > callCount);
  await call(admin, "/api/users/" + mover.id + "/role", "PATCH", {
    roleId: moverRole,
    dataScopes: { warehouseIds: ["two"] },
  });
  save("orders.release", true);
  await until(async () => (await latest(admin)).status === "failed");
  assert.equal(read("orders-sync.json"), beforeMove);
  assert.equal(await latest(mover.token), null);
  await call(mover.token, jobs, "POST", { warehouseIds: ["one"] }, 403);
  const previous = read("warehouse-sync.json");
  const pending = call(runner.token, "/api/warehouses/sync", "POST", {}, 403);
  await until(() => existsSync(file("inventory.calls")));
  await deny(runner.id, "inventory_sync_run");
  save("inventory.release", true);
  await pending;
  assert.equal(read("warehouse-sync.json"), previous);
  assert.equal(read("inventory.calls"), "one\n");
  const sample = {
    warehouseIds: ["one", "two"],
    currentWarehouseId: "two",
    currentWarehouseName: "private",
    currentChunkLabel: "private",
    message: "private",
    results: [{ warehouseId: "two" }],
    chunks: [
      { warehouseId: "one", status: "failed", orderCount: 0 },
      { warehouseId: "two", status: "completed", orderCount: 22 },
    ],
    failedChunks: 1,
    totalOrders: 22,
  };
  const scoped = scopeOrderSyncJob(sample, {
    scopes: { countries: [], warehouseIds: ["one"], skus: [] },
    connections: [{ id: "one" }],
  });
  assert.equal(scoped.failedChunks, 1);
  assert.equal(scoped.totalOrders, 0);
  assert.doesNotMatch(JSON.stringify(scoped), /private|two/);
  console.log("Order and inventory job isolation and in-flight revocation passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
