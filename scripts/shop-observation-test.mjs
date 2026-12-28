import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createShopLinks } from "../server/shop-links.js";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";

const { cacheDir, startServer, waitForServer, call, admin, account, stopServer, password } =
  isolatedPermissionServer();
const platform = "shopee",
  country = "印度尼西亚";
const probe = {
  platform,
  site: "ID",
  region: "ID",
  storeId: "z1",
  storeName: "Purple",
  names: ["A-1"],
  shopId: "4567",
};
const store = { key: "key-a", platform, country, rawName: "A-1", displayName: "A-1", miaoshouShopId: "erp1" };
import { createShopObserver } from "../server/shop-observation.js";
try {
  const hour = 3600000;
  let now = Date.parse("2026-09-01T00:00Z");
  const path = join(cacheDir, "unit.json"),
    observer = createShopObserver(path, () => now);
  const links = createShopLinks(join(cacheDir, "history.json"));
  const shop = { ...store, miaoshouMatchSource: "auto", projectGroup: "g1" };
  const erp = [{ shopId: "erp1", platform, site: "ID", platformShopName: "A-1" }];
  const shops = [shop];
  links.remember([links.resolve(probe, shops, erp).link]);
  const input = {
    shops,
    rows: [{ ...shop, name: "A-1", names: ["A-1"], code: "TZ", status: "auto", erpId: "erp1" }],
    nodes: [{ id: "n", name: "node", stores: [] }],
    settings: {},
    journal: {},
    links: links.evidence(),
    erp,
  };
  const original = structuredClone(input);
  const capture = (p = probe, directory = erp) =>
    observer.capture("n", p, links.resolve(p, shops, directory), shops, directory);
  const item = (override = {}) => observer.report({ ...input, ...override }).items.find((i) => i.last);
  capture();
  capture();
  assert.equal(item().count, 1);
  assert.equal(item().grade, "B");
  now += 12 * hour;
  capture();
  now += 12 * hour;
  capture();
  assert.equal(item().grade, "A");
  assert.equal(item().risk, 15);
  assert.equal(item({ journal: { managed: { [shop.key]: true } } }).grade, "C");
  const env = JSON.stringify([input.links[0].scope, probe.storeId]);
  assert.equal(item({ journal: { environments: { [env]: { key: "other" } } } }).grade, "D");
  const bytes = readFileSync(path, "utf8");
  assert.ok(!bytes.includes(probe.shopId));
  assert.deepEqual(createShopObserver(path, () => now).report(input), observer.report(input));
  assert.equal(item({ shops: [{ ...shop, projectGroup: "g2" }] }).grade, "D");
  assert.equal(item({ erp: [{ ...erp[0], connectionStatus: "invalid" }] }).grade, "D");
  assert.equal(item({ erp: [...erp, ...erp] }).grade, "D");
  assert.equal(item({ nodes: [] }).grade, "D");
  assert.equal(readFileSync(path, "utf8"), bytes);
  assert.deepEqual(input, original);
  now += 49 * hour;
  assert.equal(item().grade, "C");
  capture({ ...probe, shopId: "9999" });
  assert.equal(item().grade, "D");
  capture();
  assert.equal(item().count, 1);
  for (let i = 0; i < 3; i++) {
    now += 12 * hour;
    capture(probe, []);
  }
  assert.equal(item().grade, "C");
  capture();
  assert.equal(item().count, 1);
  capture({ ...probe, storeId: "new" });
  assert.ok(
    observer
      .report(input)
      .items.filter((i) => i.last)
      .every((i) => i.grade === "D"),
  );
  now += 15 * 24 * hour;
  assert.equal(item(), undefined);
  const date = "2026-08-28";
  const order = {
    platform,
    country,
    shopName: "A-1",
    providerId: "sea_wms",
    warehouseId: "warehouse",
    orderId: "order1",
    orderNo: "1",
    lineId: "L1",
    shippedAt: date + " 10:00:00",
    sku: "SKU",
    quantity: 1,
    salesAmount: 11000,
    currency: "IDR",
  };
  writeFileSync(
    join(cacheDir, "orders-sync.json"),
    JSON.stringify({ orders: [order], syncedAt: date + "T00:00:00.000Z", results: [] }),
  );
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const root = (await call("", "/api/login", "POST", { username: "testadmin", password })).token;
  const pair = async (name) =>
    (await call(root, "/api/collector/nodes/pair", "POST", { name, hostname: name })).token;
  const node = await pair("pc1");
  const route = "/api/collector/agent/resolve-shop";
  await call(root, route, "POST", probe, 401);
  const response = await call(node, route, "POST", probe);
  assert.equal(response.shopKey, shopDirectoryKey(order));
  assert.equal(response.link, undefined);

  const safety = "/api/shop-simulation";
  const ledger = join(cacheDir, "shop-simulation.sqlite");
  const api = "/api/shop-observation";
  const record = join(cacheDir, "shop-observation.json");
  const before = readFileSync(record, "utf8");
  for (const [name, permissions, scope] of [
    ["basic", ["performance_analysis", "performance_revenue"], {}],
    ["scoped", ["performance_analysis", "performance_revenue", "performance_manage"], { skus: ["SKU-0"] }],
  ]) {
    const viewer = await account(name, permissions, scope);
    await call(viewer.token, safety, "GET", undefined, 403);
    await call(viewer.token, safety, "POST", { action: "pause", revision: 0 }, 403);
    await call(viewer.token, api, "GET", undefined, 403);
  }
  const manager = await account(
    "manager",
    ["performance_analysis", "performance_revenue", "performance_manage"],
    {},
  );
  assert.equal((await call(manager.token, safety)).canManage, false);
  await call(manager.token, safety, "POST", { action: "pause", revision: 0 }, 403);
  assert.equal((await call(root, safety)).paused, true);
  assert.equal(existsSync(ledger), false);
  await call(root, safety, "POST", { action: "apply", revision: 0 }, 400);
  assert.equal((await call(root, safety)).revision, 0);
  const sim = await call(root, safety, "POST", { action: "drill", kind: "manual", revision: 0 });
  assert.match(sim.audit[0].message, /拒绝覆盖/);
  assert.equal(sim.mode, "simulation");
  const saved = readFileSync(ledger);
  assert.equal((await call(root, safety)).revision, 1);
  assert.deepEqual(readFileSync(ledger), saved);
  await call(root, api, "POST", {}, 405);
  for (let i = 0; i < 2; i++) {
    const report = await call(root, api);
    assert.equal(report.mode, "observe");
    assert.equal(report.daily[0].samples, 1);
    assert.equal(report.items.find((i) => i.last).grade, "B");
  }
  assert.equal(readFileSync(record, "utf8"), before);
  for (const file of ["shop-identities.json", "shop-governance.json", "shop-collector-links.json"])
    assert.equal(existsSync(join(cacheDir, file)), false, file);
  console.log("shop observation tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
