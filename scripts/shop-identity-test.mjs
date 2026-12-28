import assert from "node:assert/strict";
import { writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { initShopDailyReportStore } from "../server/shop-daily-report-db.js";
import { createShopRegistry } from "../server/shop-identity.js";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
const { admin, cacheDir, baseUrl, password, account, call, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const path = "/api/shop-identities";
const date = "2026-08-28";
const orders = ["North", "South"].map((shopName, i) => ({
  providerId: "sea_wms",
  warehouseId: "id-warehouse",
  warehouseName: "印尼仓",
  country: "印度尼西亚",
  orderId: "ORDER-" + i,
  orderNo: "ORDER-" + i,
  lineId: "LINE-" + i,
  shippedAt: date + " 10:00:00",
  platform: "tiktok",
  shopName,
  sku: "SKU-" + i,
  quantity: 2,
  salesAmount: 10000,
  currency: "IDR",
}));
const [north, south] = orders.map(shopDirectoryKey);
const settings = {
  shopAssignments: {
    [north]: { ownerName: "North", projectGroup: "印尼一组" },
    [south]: { ownerName: "South", projectGroup: "印尼二组" },
  },
  shopMiaoshouBindings: {
    [north]: { miaoshouShopId: "" },
    [south]: { miaoshouShopId: "old-erp-009" },
    orphan: { miaoshouShopId: "manual-01" },
  },
};
try {
  const file = join(cacheDir, "test.json");
  const shop = {
    key: north,
    rawName: "North",
    displayName: "第一家",
    ownerName: "manager",
    miaoshouShopId: "123",
  };
  const old = createShopRegistry(file)({ shops: [shop] }).rows[0];
  const registry = createShopRegistry(file);
  const renamed = registry({ shops: [{ ...shop, displayName: "新店名" }], history: [] }).rows[0];
  assert.equal(old.id, renamed.id);
  assert.equal(old.code, renamed.code);
  assert.ok(renamed.names.includes("第一家"));
  const restricted = registry({ shops: [shop], external: true }).rows[0];
  assert.equal(restricted.owner, "");
  assert.equal(restricted.erpId, undefined);
  assert.ok(!restricted.names.includes("新店名"));
  assert.deepEqual(registry({ shops: [] }).rows, []);
  assert.equal(registry({ shops: [], history: [] }).rows[0].id, old.id);
  const save = (name, value) => writeFileSync(join(cacheDir, name + ".json"), JSON.stringify(value));
  save("orders-sync", { orders, syncedAt: date + "T00:00:00.000Z", results: [] });
  save("order-analysis-settings", settings);
  const dbFile = join(cacheDir, "shop-daily-report.sqlite");
  const db = await initShopDailyReportStore(dbFile);
  const input = {
    shopKey: "legacy-old",
    shopName: "North",
    country: "印度尼西亚",
    platform: "tiktok",
    date,
    values: { visitors: 100 },
  };
  db.upsertMetrics([input, { ...input, shopKey: north, shopName: "历史名称", salesChannel: "TIKTOK_SHOP" }]);
  assert.equal(db.listIdentityKeys().length, 2);
  const before = readFileSync(dbFile);
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const root = (await call("", "/api/login", "POST", { username: "testadmin", password })).token;
  const result = await call(root, path);
  assert.equal(result.showHistory, true);
  const rows = new Map(result.rows.map((r) => [r.key, r]));
  assert.equal(rows.get(north)?.status, "excluded");
  assert.equal(rows.get(south)?.status, "stale");
  assert.equal(rows.get(south)?.manualId, "old-erp-009");
  assert.equal(rows.get("legacy-old")?.status, "history");
  assert.equal(rows.get("orphan")?.manualId, "manual-01");
  assert.notEqual(rows.get(north).id, rows.get("legacy-old").id);
  assert.ok(rows.get(north).names.includes("历史名称"));
  assert.deepEqual(await call(root, path), result);
  const viewer = await account("North", ["performance_analysis"], { skus: ["SKU-0"] });
  const scoped = await call(viewer.token, path);
  assert.deepEqual(
    scoped.rows.map((r) => r.key),
    [north],
  );
  assert.equal(scoped.rows[0].id, rows.get(north).id);
  assert.ok(!JSON.stringify(scoped).includes("历史名称"));
  const wrongSku = await account("South", ["performance_analysis"], { skus: ["SKU-0"] });
  assert.deepEqual((await call(wrongSku.token, path)).rows, []);
  const limited = await account("limited", ["quick_nav"]);
  await call(limited.token, path, "GET", undefined, 403);
  await call(root, path, "PATCH", {}, 405);
  assert.deepEqual(readFileSync(dbFile), before);
  assert.deepEqual(
    JSON.parse(readFileSync(join(cacheDir, "order-analysis-settings.json"))).shopMiaoshouBindings,
    settings.shopMiaoshouBindings,
  );
  console.log("shop identity tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
