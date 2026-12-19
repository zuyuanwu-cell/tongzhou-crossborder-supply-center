import assert from "node:assert/strict";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fetch } from "undici";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { shopDirectoryKey } from "../server/shop-directory.js";

const { admin, password, baseUrl, cacheDir, startServer, waitForServer, stopServer, account, call } =
  isolatedPermissionServer();
const file = (name) => join(cacheDir, name + ".json");
const save = (name, data) => writeFileSync(file(name), JSON.stringify(data));
const read = (name) => readFileSync(file(name), "utf8");
const orders = ["North", "South"].map((shopName, i) => ({
  shopName,
  platform: "tiktok",
  country: "印度尼西亚",
  warehouseId: "north",
  warehouseName: "印尼仓",
  providerId: "sea_wms",
  orderId: "o" + i,
  orderNo: "o" + i,
  lineId: "l" + i,
  sku: "sku" + i,
  shippedAt: "2026-08-28 10:00:00",
  quantity: 1,
}));
const [north, south] = orders.map((o) => shopDirectoryKey(o));
const directory = "order-analysis-settings";
const shops = "/api/shop-directory";
const wh = "/api/warehouses";
const config = "warehouse-connections";
const assignment = (key) => JSON.parse(read(directory)).shopAssignments[key];
const csv = async (token, rows, status) => {
  const response = await fetch(baseUrl + shops + "/import", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "text/csv" },
    body:
      "\uFEFFshopkey,projectgroup,shopurl\r\n" +
      rows
        .map(
          ([key, group]) =>
            JSON.stringify(key.replaceAll('"', '""')) + "," + group + ",https://example.test/shop",
        )
        .join("\r\n"),
  });
  const result = await response.json();
  assert.equal(response.status, status, result.message);
};
try {
  save("orders-sync", { orders, results: [], syncedAt: "2026-08-28T10:00:00.000Z" });
  save(directory, {
    shopAssignments: { [north]: { projectGroup: "A" }, [south]: { projectGroup: "B" } },
    projectGroupTeams: [
      { name: "A", leaderIds: ["leader"] },
      { name: "B", leaderIds: ["other"] },
    ],
  });
  const inventory = ["north", "south"].map((warehouseId) => ({ warehouseId, sku: "X", availableQty: 12 }));
  save("warehouse-sync", { syncedAt: "2026-01-02T00:00:00Z", inventory, products: [], results: [] });
  save(
    config,
    ["north", "south", "foreign"].map((id) => ({
      id,
      name: id,
      country: id === "foreign" ? "泰国" : "印度尼西亚",
      providerId: "sea_wms",
    })),
  );
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "rootadmin", role: "admin", password }, 201);
  const leader = await account("leader", ["order_analysis"]);
  const reader = await account("reader", ["product_view", "order_analysis", "stockup_execution_view"]);
  const partner = await account("partner", ["product_view", "distribution_price"], {}, "distributor");
  const statusPath = "/api/users/" + partner.id + "/status";
  for (const path of [
    "/api/products/sync",
    "/api/product-launch/requests",
    "/api/outsourcing-orders/sync",
    "/api/stockup/collaboration/shipments/sample/documents",
    "/api/wms/product-prices/preview",
    "/api/wms/product-prices/sync",
    wh + "/sync",
    "/api/orders/sync",
    "/api/stockup/collaboration/tasks",
    "/api/stockup/collaboration/cost-items",
  ]) {
    await call(reader.token, path, "POST", {}, 403);
  }
  await call(reader.token, wh + "/north", "POST", { name: "changed" }, 401);
  await call(
    reader.token,
    "/api/stockup/collaboration/tasks/task",
    "PATCH",
    { supplierName: "changed" },
    403,
  );
  const group = shops + "/project-group";
  const edit = (token, keys, fields, status) =>
    call(token, group, "PATCH", { shopKeys: keys, ...fields }, status);
  const before = read(directory);
  await edit(reader.token, [north], { projectGroup: "A" }, 403);
  await edit(leader.token, [north], { ownerId: reader.id }, 403);
  await edit(leader.token, [north], { viewerIds: [reader.id] }, 403);
  await edit(leader.token, [north, south], { shopUrl: "https://example.test" }, 403);
  for (const target of ["B", ""]) await edit(leader.token, [north], { projectGroup: target }, 403);
  await csv(
    leader.token,
    [
      [north, "A"],
      [south, "B"],
    ],
    403,
  );
  await csv(leader.token, [[north, "B"]], 403);
  assert.equal(read(directory), before);
  await edit(leader.token, [north], { shopUrl: "https://example.test/first" }, 200);
  assert.equal(assignment(north).shopUrl, "https://example.test/first");
  await csv(leader.token, [[north, "A"]], 200);
  assert.equal(assignment(north).shopUrl, "https://example.test/shop");
  await edit(admin, [north], { projectGroup: "B", ownerId: reader.id }, 200);
  assert.equal(assignment(north).ownerId, reader.id);
  await edit(leader.token, [north], { shopUrl: "https://example.test/old" }, 403);
  assert.equal(assignment(north).projectGroup, "B");
  console.log("Shop scope and batch writes passed");
  const creds = { username: "scopedadmin", password };
  await call(
    admin,
    "/api/users",
    "POST",
    {
      ...creds,
      role: "admin",
      dataScopes: { warehouseIds: ["north", "foreign"], countries: ["印度尼西亚"] },
    },
    201,
  );
  const { token } = await call("", "/api/login", "POST", creds);
  const original = read(config);
  const sync = await call(token, wh + "/sync", "POST", {});
  assert.equal(sync.partial, true);
  assert.deepEqual(
    sync.results.map((item) => item.warehouseId),
    ["north"],
  );
  assert.equal(sync.results[0].skipped, true);
  assert.deepEqual(JSON.parse(read("warehouse-sync")).inventory, inventory);
  const empty = await account("empty", ["inventory_sync_run"], { warehouseIds: ["unassigned"] });
  await call(empty.token, wh + "/sync", "POST", {}, 403);
  for (const id of ["south", "foreign"]) {
    await call(token, wh + "/" + id, "POST", { name: "changed" }, 403);
    await call(token, wh + "/" + id, "DELETE", undefined, 403);
    await call(token, wh + "/test", "POST", { id }, 403);
    await call(
      token,
      wh + "/import",
      "POST",
      {
        warehouses: [
          { id: "north", name: "changed" },
          { id, name: "changed" },
        ],
      },
      403,
    );
  }
  await call(token, wh + "/north", "POST", { country: "泰国" }, 403);
  await call(token, wh, "POST", { id: "new", country: "印度尼西亚" }, 403);
  assert.equal(read(config), original);
  assert.deepEqual(
    (await call(admin, wh)).warehouses.map((w) => w.name),
    ["north", "south", "foreign"],
  );
  const updated = await call(token, wh + "/north", "POST", { name: "new name" });
  assert.deepEqual(
    updated.warehouses.map((w) => w.name),
    ["new name"],
  );
  const imported = await call(token, wh + "/import", "POST", {
    warehouses: [{ id: "north", name: "local" }],
  });
  assert.deepEqual(
    imported.warehouses.map((w) => w.name),
    ["local"],
  );
  assert.deepEqual((await call(token, wh + "/north", "DELETE")).warehouses, []);
  assert.deepEqual(
    (await call(admin, wh)).warehouses.map((w) => w.name),
    ["south", "foreign"],
  );
  console.log("Warehouse configuration writes passed");
  const applications = "/api/distributor-applications";
  const { application } = await call(
    "",
    applications,
    "POST",
    { companyName: "Fixture", contactName: "Partner", email: "partner@example.test" },
    201,
  );
  const review = applications + "/" + application.id + "/status";
  await call(partner.token, review, "PATCH", { status: "approved" }, 401);
  assert.equal((await call(admin, applications)).applications[0].status, "pending");
  assert.equal((await call(admin, review, "PATCH", { status: "approved" })).application.status, "approved");
  await call(reader.token, statusPath, "PATCH", { status: "disabled" }, 401);
  assert.equal((await call(partner.token, "/api/me")).user.role, "distributor");
  await call(admin, statusPath, "PATCH", { status: "disabled" }, 202);
  assert.equal((await call(partner.token, "/api/me")).user.role, "guest");
  await call(partner.token, "/api/me/preferences", "PATCH", { locale: "en" }, 401);
  await call("", "/api/login", "POST", { username: "partner", password }, 401);
  console.log("Distributor approval and suspension passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
