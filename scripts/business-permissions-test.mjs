import { spawn } from "node:child_process";
import { fetch } from "undici";
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { shopDirectoryKey } from "../server/shop-directory.js";

import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
const { admin, baseUrl, cacheDir, password, startServer, waitForServer, stopServer, account, call } =
  isolatedPermissionServer();

const date = "2026-08-28",
  range = "?dateFrom=" + date + "&dateTo=" + date;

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
  productName: "产品" + i,
  quantity: 2,
  salesAmount: 10000 * (i + 1),
  currency: "IDR",
  salesAmountScope: "order_allocated",
  salesAmountSource: "order.orderAmount",
  salesAmountOrderTotal: 10000 * (i + 1),
  salesAmountAllocationResidual: 0,
  salesAmountValid: true,
}));
const warehouses = ["id-warehouse", "other", "foreign"].map((id, i) => ({
  id,
  name: id,
  country: i === 2 ? "泰国" : "印度尼西亚",
  providerId: "sea_wms",
  apiKey: "fixture-secret",
  credentials: { appSecret: "fixture-secret" },
}));
const catalog = orders.map((o, i) => ({
  sku: o.sku,
  country: o.country,
  name: o.productName,
  channel: i ? "直营" : "分销",
  directPrice: 321,
  distributionPrice: 222,
  stockQty: 98,
  raw: { note: "secret-note" },
}));
const save = (file, value) => writeFileSync(join(cacheDir, file + ".json"), JSON.stringify(value));
const scopes = { warehouseIds: ["id-warehouse", "foreign"], countries: ["印度尼西亚"], skus: ["sku-0"] };
try {
  save("warehouse-connections", warehouses);
  save("warehouse-info", {
    warehouseInfo: warehouses.map(({ id, name, country }) => ({ id, name, country })),
  });
  save("warehouse-sync", {
    syncedAt: date + "T00:00:00.000Z",
    inventory: [
      // Cover each ordered SKU and keep the separate out-of-scope stock canary.
      ...orders.map(({sku, country, warehouseId}) => ({sku, country, warehouseId,
        availableQty:0, totalQty:0, lockedQty:0, inTransitQty:0})),
      {
        country: orders[0].country,
        sku: "SKU-0",
        warehouseId: "other",
        availableQty: 899,
        totalQty: 899,
        lockedQty: 0,
        inTransitQty: 0,
      },
    ],
    products: [],
    results: [],
  });
  save("products", {
    catalog,
    productBase: catalog.map(({ sku }) => ({ sku, latestLandedUnitCostCny: 999 })),
    counts: {},
  });
  save("orders-sync", { orders, syncedAt: date + "T00:00:00.000Z", results: [] });
  save("order-analysis-settings", {
    projectGroupTeams: orders.map((o) => ({ name: o.shopName, leaderIds: ["eastern", "western"] })),
    shopAssignments: Object.fromEntries(
      orders.map((o) => [shopDirectoryKey(o), { ownerName: o.shopName, projectGroup: o.shopName }]),
    ),
  });
  const rows = orders.map((o, i) => ({
    sku: o.sku,
    country: o.country,
    warehouseId: o.warehouseId,
    warehouseName: o.warehouseName,
    availableQty: 78654 + i,
    totalQty: 78654 + i,
    sales30: 12 + i,
    sales90: 44,
    status: "健康",
  }));
  rows.push({ ...rows[0], warehouseId: "other", warehouseName: "OtherDepot", sales30: 99 });
  save("movement-history", {
    snapshots: [
      { date: "2026-07-31", timezone: "Asia/Shanghai", capturedAt:"2026-07-31T15:00:00Z", rows },
      { date, timezone: "Asia/Shanghai", capturedAt: date + "T00:00:00.000Z", rows }],
  });
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const { token: limited } = await account("limited", ["quick_nav"]);
  for (const key of [
    "products",
    "products?mode=detail",
    "movement",
    "movement-history",
    "order-analysis",
    "warehouses",
    "stockup/collaboration/tasks",
    "wms/product-prices/options",
  ])
    await call(limited, "/api/" + key, "GET", undefined, 403);
  for (const key of ["warehouse-info", "warehouses/export", "distributor-applications"])
    await call(limited, "/api/" + key, "GET", undefined, 401);
  await call(admin, "/api/distributor-applications");
  const { token: north } = await account(
    "North",
    ["product_view", "movement", "warehouse_info", "warehouses", "order_analysis"],
    scopes,
  );
  const { token: south } = await account("South", ["order_analysis", "movement_analysis"]);
  const { token: partner } = await account(
    "partner",
    ["product_view", "distribution_price"],
    {},
    "distributor",
  );
  for (const path of ["/api/products", "/api/products?mode=detail"]) {
    assert.equal((await call(admin, path)).catalog.length, 2);
    for (const token of [north, partner]) {
      const p = await call(token, path);
      assert.deepEqual(
        p.catalog.map((r) => r.sku),
        ["SKU-0"],
      );
      for (const key of ["raw", "stockQty", "directPrice", "latestLandedUnitCostCny"])
        assert.ok(!JSON.stringify(p).includes('"' + key + '"'), key);
      assert.equal(p.catalog[0].distributionPrice, token === partner ? 222 : undefined);
    }
  }
  await call(partner, "/api/distributor-applications", "GET", undefined, 401);
  await call(
    admin,
    "/api/users",
    "POST",
    { username: "scopedadmin", role: "admin", password, dataScopes: scopes },
    201,
  );
  const { token: manager } = await call("", "/api/login", "POST", { username: "scopedadmin", password });
  for (const token of [admin, manager, north]) {
    const expected = token === admin ? warehouses.map((w) => w.id) : ["id-warehouse"];
    for (const path of ["/api/warehouses", "/api/warehouse-info", "/api/warehouses/export"]) {
      if (token === north && path.endsWith("/export")) {
        await call(token, path, "GET", undefined, 401);
        continue;
      }
      const response = await call(token, path);
      assert.deepEqual(
        (response.warehouses || response.warehouseInfo).map((w) => w.id).sort(),
        expected.sort(),
      );
      assert.ok(!JSON.stringify(response).includes("fixture-secret"));
      if (path.endsWith("/export")) assert.equal(response.credentialsIncluded, false);
    }
  }
  const route = "/api/order-analysis" + range + "&scope=all";
  async function validate(token, path, tag, status) {
    const response = await fetch(baseUrl + path, {
      headers: { Authorization: "Bearer " + token, ...(tag ? { "If-None-Match": tag } : {}) },
    });
    assert.equal(response.status, status, path);
    const body = await response.text();
    if (status === 304) {
      assert.equal(body, "");
      assert.equal(response.headers.get("etag"), tag);
    }
    if (status === 200) assert.match(response.headers.get("cache-control"), /no-store/);
    return response.headers.get("etag");
  }
  const tag = await validate(north, route, "", 200);
  assert.ok(tag);
  const full = await call(north, route);
  const compact = await call(north, route + "&view=analysis");
  assert.ok(full.recentOrders && full.shopDirectory);
  const { recentOrders, shopDirectory, ...expected } = full;
  assert.deepEqual(compact, expected);
  await validate(north, route, tag, 304);
  await validate(north, route + "&keyword=other", tag, 200);
  await validate(south, route, tag, 200);
  await validate(limited, route, tag, 403);
  for (const token of [north, south, north]) {
    const data = await call(token, route);
    const i = token === north ? 0 : 1;
    assert.deepEqual(
      data.recentOrders.map((o) => o.orderNo),
      [orders[i].orderNo],
    );
    assert.deepEqual(
      data.byProduct.map((o) => o.sku),
      [orders[i].sku],
    );
    assert.equal(data.counts.salesAmount, orders[i].salesAmount);
    assert.equal(data.counts.orderCount, 1);
    assert.equal(data.shopDirectory.scope.visibleShopCount, 1);
    assert.equal((await call(token, route + "&shopName=" + orders[1 - i].shopName)).counts.orderCount, 0);
  }
  for (const path of [
    "/api/movement-history",
    "/api/movement?mode=risks",
    "/api/movement?mode=review",
    "/api/movement?mode=diagnostics",
  ])
    await call(north, path, "GET", undefined, 403);
  for (const path of ["/api/movement", "/api/movement-history/compare", "/api/movement-history/export"])
    await call(south, path, "GET", undefined, 403);
  await call(south, "/api/movement-history");
  const movement = await call(north, "/api/movement");
  assert.deepEqual(
    movement.items.map((i) => i.sku),
    ["SKU-0"],
  );
  for (const key of ["availableQty", "warehouseBreakdown", "replenishQty", "daysCover"])
    assert.ok(!(key in movement.items[0]), key);
  const exporter = await account("riskreader", ["movement", "movement_export"], scopes);
  const page = await call(exporter.token, "/api/movement?mode=page");
  const riskPath = "/api/movement?mode=page";
  const riskTag = await validate(exporter.token, riskPath, "", 200);
  await validate(exporter.token, riskPath, riskTag, 304);
  const exportPath = "/api/movement?mode=risks&snapshotId=";
  await call(exporter.token, exportPath + "stale", "GET", undefined, 409);
  const exported = await call(exporter.token, exportPath + encodeURIComponent(page.snapshotId));
  assert.deepEqual(
    exported.risks.map((row) => row.sku),
    ["SKU-0"],
  );
  assert.ok(!("availableQty" in exported.risks[0]));
  await call(admin, "/api/users/" + exporter.id + "/permissions", "PATCH", { deny: ["movement_export"] });
  await call(exporter.token, exportPath + encodeURIComponent(page.snapshotId), "GET", undefined, 403);
  await call(exporter.token, "/api/movement?mode=page");
  await validate(exporter.token, riskPath, riskTag, 200);
  await call(admin, "/api/users/" + exporter.id + "/permissions", "PATCH", { deny: ["movement_export", "movement"] });
  await validate(exporter.token, riskPath, riskTag, 403);
  const history = "/api/movement-history";
  const query = "?timezone=Asia%2FShanghai&date=" + date;
  for (const inventory of [false, true]) {
    const { token } = await account(
      inventory ? "stockreader" : "trendreader",
      ["movement_analysis", "movement_export", ...(inventory ? ["movement_inventory"] : [])],
      scopes,
    );
    const snapshot = await call(token, history + query);
    assert.deepEqual(
      snapshot.snapshot.rows.map((r) => r.sku),
      ["SKU-0"],
    );
    assert.equal(snapshot.snapshot.rows[0].availableQty, inventory ? 78654 : undefined);
    assert.equal(snapshot.snapshot.totals.sales30, 12);
    assert.equal(snapshot.dates.find((d) => d.date === date).rowCount, 1);
    assert.deepEqual(
      snapshot.warehouseOptions.map((w) => w.warehouseId),
      ["id-warehouse"],
    );
    assert.equal((await call(token, history + query + "&warehouseId=other")).snapshot.rows.length, 0);
    const response = await fetch(baseUrl + history + "/export" + query, {
      headers: { Authorization: "Bearer " + token },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://gyl.tongzhoukuajing.com");
    const csv = await response.text();
    assert.equal(csv.trim().split(/\r?\n/).length, 2);
    assert.match(csv, /SKU-0/);
    assert.doesNotMatch(csv, /SKU-1|OtherDepot/);
    assert.equal(csv.includes("78654"), inventory);
  }
  const compare = history + "/compare?period=month&anchorDate=" + date;
  const readers = await Promise.all(["compareone", "comparetwo"].map(name =>
    account(name, ["movement_analysis", "movement_inventory"], scopes)));
  const results = await Promise.all(Array.from({length:8},(_,i)=>call(readers[i%2].token,compare)));
  for (const result of results) {
    assert.deepEqual(result.rows.map(r=>r.sku), ["SKU-0"]);
    assert.equal(result.rows[0].outboundQty, 2);
  }
  const diagnostics = await call(admin, "/api/system/performance");
  assert.ok(diagnostics.reportEncoding.encoded > 0);
  assert.ok(diagnostics.reportEncoding.hits + diagnostics.reportEncoding.joined > 0);
  assert.ok(diagnostics.reportEncoding.bytes <= 12 * 1024 * 1024);
  const stats = diagnostics.comparisonReads;
  assert.equal(stats.builds, 1);
  assert.equal(stats.hits + stats.joined, 7);
  const other = await account("compareother", ["movement_analysis", "movement_inventory"], { skus: ["SKU-1"] });
  assert.deepEqual((await call(other.token,compare)).rows.map(r=>r.sku), ["SKU-1"]);
  await call(south,compare,"GET",undefined,403);
  if (process.argv.includes("--ui")) {
    const browser = spawn(process.platform === "win32" ? "python" : "python3", ["scripts/business-permissions-ui.py"], {
      stdio: ["pipe", "inherit", "inherit"],
    });
    const done = new Promise((res, rej) => {
      browser.once("error", rej);
      browser.once("exit", res);
    });
    browser.stdin.end(JSON.stringify({ baseUrl, north, south, partner }));
    assert.equal(await done, 0);
  }
  const owner = await account("ownerpartners", ["product_view"]);
  const endpoint = "/api/external-organizations";
  const rights = [
    "product_view",
    "distribution_price",
    "warehouse_info",
    "inventory",
    "order_analysis",
    "movement_analysis",
    "movement_export",
  ];
  const first = await account("eastern", rights, {}, "distributor");
  const second = await account("western", rights, {}, "distributor");
  const unassigned = await account("noaccess", rights, {}, "distributor");
  const partnerDraft = (person, i) => ({
    name: "合作方" + i,
    kind: "分销商",
    role: "distributor",
    owner: owner.id,
    leader: person.id,
    members: [person.id],
    warehouseIds: ["id-warehouse"],
    skus: [],
    countries: [],
    denied: i ? [] : ["distribution_price"],
    projectGroups: [orders[i].shopName],
    shopKeys: [shopDirectoryKey(orders[i])],
  });
  let state = await call(admin, endpoint);
  const savePartner = async (draft, id = "", status = 200) => {
    const next = await call(
      admin,
      endpoint,
      "POST",
      { id, revision: state.revision, action: "save", reason: "测试范围", draft },
      status,
    );
    if (status === 200) state = next;
  };
  const east = partnerDraft(first, 0);
  await savePartner({ ...east, shopKeys: ["missing"] }, "", 400);
  await savePartner({ ...east, projectGroups: ["South"] }, "", 400);
  await savePartner({ ...east, members: [first.id, unassigned.id] });
  const firstId = state.orgs[0].id;
  await savePartner(partnerDraft(second, 1));
  assert.equal((await call(unassigned.token, route)).counts.orderCount, 0);
  for (const [person, i] of [
    [first, 0],
    [second, 1],
    [first, 0],
  ]) {
    const data = await call(person.token, route);
    assert.deepEqual(
      data.recentOrders.map((o) => o.orderNo),
      [orders[i].orderNo],
    );
    assert.equal(data.counts.salesAmount, orders[i].salesAmount);
    assert.deepEqual(data.shopDirectory.projectGroupTeams, []);
    assert.equal(data.shopDirectory.shops[0].orderLines, undefined);
    assert.equal(
      (await call(person.token, route + "&shopName=" + orders[1 - i].shopName)).counts.orderCount,
      0,
    );
    assert.deepEqual(
      data.options.warehouses.map((w) => w.warehouseId),
      ["id-warehouse"],
    );
    const product = (await call(person.token, "/api/products?mode=detail")).catalog[0];
    assert.equal(product.distributionPrice, i ? 222 : undefined);
    assert.equal(product.stockQty, 0);
    assert.deepEqual(product.warehouseBreakdown, [
      { warehouseId: "id-warehouse", availableQty: 0, totalQty: 0, lockedQty: 0, inTransitQty: 0 },
    ]);
    assert.deepEqual(
      (await call(person.token, "/api/warehouse-info")).warehouseInfo.map((w) => w.id),
      ["id-warehouse"],
    );
    await call(person.token, "/api/movement-history/export", "GET", undefined, 403);
    await call(person.token, "/api/movement-history", "GET", undefined, 403);
    const csv = await fetch(baseUrl + "/api/shop-directory/export", {
      headers: { Authorization: "Bearer " + person.token },
    });
    assert.equal(csv.status, 200);
    const content = await csv.text();
    assert.ok(content.includes(orders[i].shopName));
    assert.ok(!content.includes(orders[1 - i].shopName));
  }
  await savePartner({ ...east, projectGroups: ["South"], shopKeys: [] }, firstId);
  assert.deepEqual(
    (await call(first.token, route)).recentOrders.map((o) => o.orderNo),
    ["ORDER-1"],
  );
  await savePartner({ ...east, projectGroups: [] }, firstId);
  assert.deepEqual(
    (await call(first.token, route)).recentOrders.map((o) => o.orderNo),
    ["ORDER-0"],
  );
  console.log("Business permission matrix passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
