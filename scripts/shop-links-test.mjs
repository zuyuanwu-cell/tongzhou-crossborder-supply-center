import assert from "node:assert/strict";
import { writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createShopLinks } from "../server/shop-links.js";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";

const { cacheDir, startServer, waitForServer, call, admin, stopServer, password } =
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
const second = { ...store, key: "key-b", rawName: "B", displayName: "B", miaoshouShopId: "erp2" };
const path = join(cacheDir, "unit.json");
const links = createShopLinks(path);
const live = [store, second];
try {
  const first = links.resolve(probe, live);
  assert.equal(first.shopKey, store.key);
  assert.equal(links.resolve({ ...probe, names: ["A1"] }, live).shopKey, undefined);
  assert.equal(links.resolve(probe, [store, { ...second, alias: "A-1" }]).reason, "conflict");
  assert.equal(links.resolve(probe, [{ ...store, miaoshouBindingStale: true }]).reason, "inactive");
  assert.equal(links.resolve(probe, [{ ...store, miaoshouMatchSource: "manual_none" }]).link.erpId, "");
  assert.equal(existsSync(path), false);
  links.remember([first.link]);
  const restored = createShopLinks(path);
  const renamed = { ...probe, names: ["NEW"], storeName: "NEW", storeId: "z2" };
  assert.equal(restored.resolve(renamed, live).reason, "platform_id");
  for (const changes of [
    { region: "VN" },
    { site: "MY" },
    { shopId: "123" },
    { names: ["B"] },
    { storeName: "B" },
    { platform: "tiktok" },
  ]) {
    assert.equal(restored.resolve({ ...renamed, ...changes }, live).shopKey, undefined);
  }
  assert.equal(restored.resolve(probe, [{ ...store, miaoshouShopId: "changed" }]).reason, "erp_conflict");
  const tiktok = { ...store, platform: "tiktok", key: "tk" };
  const tk = { ...probe, platform: "TikTok Shop", shopId: "" };
  links.remember([links.resolve(tk, [tiktok]).link]);
  const after = { ...tiktok, miaoshouShopId: "" };
  const erp = [{ shopId: "erp1", platform: "tiktok", site: "ID", platformShopName: "Renamed" }];
  assert.equal(links.resolve(tk, [tiktok], [{ ...erp[0], connectionStatus: "invalid" }]).reason, "inactive");
  const changed = { ...tk, names: ["Renamed"] };
  assert.equal(links.resolve(changed, [after]).shopKey, undefined);
  assert.equal(links.resolve(changed, [after], erp).reason, "erp");
  assert.equal(
    links.resolve(changed, [{ ...after, miaoshouMatchSource: "manual_none" }], erp).shopKey,
    undefined,
  );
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
  const row = {
    date,
    shopKey: response.shopKey,
    shopName: "A-1",
    platform,
    country,
    visitors: 10,
    shopProbe: probe,
    evidence: { storeId: "z1", site: "ID", storeName: "Purple", values: { visitors: 10 } },
  };
  const ingest = "/api/shop-daily-report/ingest";
  const file = join(cacheDir, "shop-collector-links.json");
  await call(node, ingest, "POST", { rows: [row], dryRun: true });
  await call(node, ingest, "POST", { rows: [{ ...row, shopProbe: { ...probe, names: ["other"] } }] }, 409);
  await call(node, ingest, "POST", { rows: [{ ...row, country: "越南" }] }, 409);
  await call(node, ingest, "POST", { rows: [{ ...row, platform: "TikTok Shop" }] }, 409);
  assert.equal(existsSync(file), false);
  const result = await call(node, ingest, "POST", { rows: [row] });
  assert.equal(result.written, 1);
  const pc2 = await pair("pc2");
  assert.equal((await call(pc2, route, "POST", renamed)).shopKey, response.shopKey);
  assert.equal((await call(root, "/api/shop-identities")).rows[0].collector.count, 1);
  await call(pc2, ingest, "POST", { rows: [{ ...row, shopProbe: { ...probe, shopId: "123" } }] }, 409);
  console.log("shop link tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
