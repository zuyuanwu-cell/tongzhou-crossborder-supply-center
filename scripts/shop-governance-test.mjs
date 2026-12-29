import assert from "node:assert/strict";
import { writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { createShopGovernance } from "../server/shop-governance.js";

const { admin, cacheDir, baseUrl, password, account, call, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const path = "/api/shop-governance";
const date = "2026-08-28";
const orders = ["Coast Home", "Luna Living", "Ocean Mart", "Island Life"].map((shopName, i) => ({
  providerId: "sea_wms",
  warehouseId: "id-warehouse",
  warehouseName: "印尼仓",
  country: "印度尼西亚",
  orderId: "ORDER-" + i,
  orderNo: "ORDER-" + i,
  lineId: "LINE-" + i,
  shippedAt: date + " 10:00:00",
  platform: "shopee",
  shopName,
  sku: "SKU-" + i,
  quantity: 2,
  salesAmount: 10000,
  currency: "IDR",
}));
const [key, other, excluded, missing] = orders.map(shopDirectoryKey);
const settings = {
  shopMiaoshouBindings: {
    [key]: { miaoshouShopId: "erp-009" },
    [other]: { miaoshouShopId: "erp-009" },
    [excluded]: { miaoshouShopId: "" },
  },
};
const select = ({ id, version }) => ({ id, version });
try {
  const sample = {
    rows: [
      { name: "A", key, platform: "shopee", country: "ID" },
      { name: "A", key: other, platform: "shopee", country: "ID" },
      { name: "A", key: missing, platform: "shopee", country: "VN" },
    ],
    nodes: [],
    invalidErp: new Set(),
  };
  const db = join(cacheDir, "unit.json"),
    registry = createShopGovernance(db);
  const duplicate = registry.view(sample).issues[0];
  assert.deepEqual(new Set(duplicate.keys), new Set([key, other]));
  registry.view(sample, { action: "review", items: [select(duplicate)] }, "test");
  assert.equal(createShopGovernance(db).view(sample).issues[0].review.done, true);
  registry.view({ ...sample, rows: [] });
  assert.equal(registry.view(sample).issues[0].review, undefined);
  const auto = { ...sample, rows: [{ key, name: "A", status: "auto", erpId: "M1" }] };
  registry.view(auto);
  auto.rows[0].erpId = "M2";
  assert.equal(registry.view(auto).events[0].before, "M1");
  assert.equal(registry.view(auto).events[0].after, "M2");
  const n1 = { name: "采集A", id: "aa", online: true },
    n2 = { name: "采集B", id: "bb", online: true };
  registry.upload(n1, [{ key, storeId: "abc" }]);
  registry.upload(n2, [{ key, storeId: "abc" }]);
  const input = { ...auto, nodes: [n1, n2].map((n) => ({ ...n, stores: [] })) };
  const move = registry.view(input).issues.find((i) => i.type === "migration");
  registry.view(input, { action: "review", items: [select(move)] }, "test");
  input.nodes[0].online = false;
  assert.equal(registry.view(input).issues.find((i) => i.type === "migration").review.done, true);
  registry.upload(n1, [{ key, storeId: "abc" }]);
  assert.equal(registry.view(input).issues.find((i) => i.type === "migration").review, undefined);
  const file = join(cacheDir, "order-analysis-settings.json");
  writeFileSync(file, JSON.stringify(settings));
  writeFileSync(
    join(cacheDir, "orders-sync.json"),
    JSON.stringify({ orders, syncedAt: date + "T00:00:00.000Z", results: [] }),
  );
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const root = (await call("", "/api/login", "POST", { username: "testadmin", password })).token;
  for (const [name, permissions, scope] of [
    ["basic", ["performance_analysis", "performance_revenue"], {}],
    ["scoped", ["performance_analysis", "performance_revenue", "performance_manage"], { skus: ["SKU-0"] }],
  ]) {
    const viewer = await account(name, permissions, scope);
    await call(viewer.token, path, "GET", undefined, 403);
    for (const tab of ["tasks", "history"])
      await call(viewer.token, path + "?workspace=" + tab, "GET", undefined, 403);
    await call(viewer.token, path, "POST", {}, 403);
  }
  const pair = async (name) =>
    (await call(root, "/api/collector/nodes/pair", "POST", { name, hostname: name })).token;
  const a = await pair("上海采集机"),
    b = await pair("深圳采集机");
  const store = {
    platform: "shopee",
    site: "ID",
    storeId: "ZN-33",
    storeName: "Island Life",
    enabled: true,
    matched: true,
    shopKey: missing,
  };
  const beat = (token, stores) => call(token, "/api/collector/agent/heartbeat", "POST", { stores });
  await beat(a, [
    store,
    { ...store, storeId: "ZN-55", storeName: "New Market", shopKey: "", matched: false },
  ]);
  await beat(b, [store]);
  const initial = await call(root, path);
  assert.deepEqual(
    new Set(initial.issues.map((i) => i.type)),
    new Set(["missing", "stale", "duplicate", "migration"]),
  );
  assert.ok(!initial.issues.some((i) => i.keys.includes(excluded)));
  assert.ok(!JSON.stringify(initial).includes(a));
  const { tasks } = await call(root, path + "?workspace=tasks");
  assert.equal(tasks.flatMap((t) => t.issues).length, initial.issues.length);
  assert.equal(tasks.filter((t) => t.key === missing).length, 1);
  assert.deepEqual(
    new Set(tasks.find((t) => t.key === missing).issues.map((i) => i.type)),
    new Set(["missing", "migration"]),
  );
  assert.ok(tasks.some((t) => t.title === "New Market" && t.issues[0].env));
  const items = initial.issues.map(select);
  const cmd = { items, action: "review", note: "已比对目录" };
  await call(root, path, "POST", { ...cmd, items: [items[0], items[0]] }, 400);
  await call(root, path, "POST", { ...cmd, items: [items[0], { ...items[1], version: "stale" }] }, 409);
  assert.equal((await call(root, path)).total, 0);
  const reviewed = await call(root, path, "POST", cmd);
  assert.ok(reviewed.issues.every((i) => i.review.done));
  assert.equal(reviewed.total, items.length);
  await call(root, path, "POST", cmd, 409);
  const reopened = await call(root, path, "POST", { action: "reopen", items: [select(reviewed.issues[0])] });
  assert.equal(reopened.issues.filter((i) => !i.review?.done).length, 1);
  assert.equal((await call(root, path + "?q=" + encodeURIComponent("已比对目录"))).total, items.length);
  assert.deepEqual(JSON.parse(readFileSync(file)).shopMiaoshouBindings, settings.shopMiaoshouBindings);
  const row = {
    date,
    shopKey: missing,
    shopName: "Island Life",
    platform: "shopee",
    country: "印度尼西亚",
    visitors: 5,
    shopProbe: { ...store, names: ["Island Life"], shopId: "45678" },
    evidence: { storeId: "ZN-33", site: "ID", values: { visitors: 5 } },
  };
  for (const token of [a, b, b]) await call(token, "/api/shop-daily-report/ingest", "POST", { rows: [row] });
  const moved = await call(root, path);
  assert.equal(moved.events.filter((e) => e.action === "采集电脑变更").length, 1);
  assert.equal(moved.issues.find((i) => i.type === "migration").review, undefined);
  await call(root, "/api/shop-directory/miaoshou-binding", "PATCH", { shopKey: key, miaoshouShopId: null });
  const manual = (await call(root, path)).events.find((e) => e.action === "妙手绑定变更");
  assert.equal(manual.before, "erp-009");
  assert.equal(manual.after, "自动匹配");
  console.log("shop governance tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
