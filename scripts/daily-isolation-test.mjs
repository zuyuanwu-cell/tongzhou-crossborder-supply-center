import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fetch } from "undici";
import { randomUUID } from "node:crypto";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { createAnalyticsSummaryStore } from "../server/analytics-summary-store.js";

const cacheDir = mkdtempSync(join(tmpdir(), "tongzhou-isolation-"));
const port = 19787 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
const accessCode = randomUUID();
let child = null;

function startServer() {
  child = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      PATH: process.env.PATH,
      AUTO_SYNC_INTERVAL_MS: "0",
      PERFORMANCE_FX_AUTO_SYNC: "false",
      API_PORT: String(port),
      CACHE_DIR: cacheDir,
      INTERNAL_ACCESS_CODE: accessCode,
      AUTH_SESSION_SECRET: randomUUID(),
      NODE_ENV: "development",
      SKIP_ENV_FILE: "true",
      JIANYUN_API_KEY: "",
      SYNC_SCHEDULER_ENABLED: "false",
      BACKGROUND_JOBS_ENABLED: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitForServer() {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 20_000) {
    if (child?.exitCode !== null) throw new Error("Role API test server exited before becoming ready.");
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Role API test server did not become ready in time.");
}

async function stopServer() {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await new Promise((resolve) => {
    const timeout = setTimeout(resolve, 3000);
    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function jsonRequest(path, { token = "", method = "GET", body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json();
  return { response, payload };
}

const date = "2026-08-28",
  range = "?dateFrom=" + date + "&dateTo=" + date;
const root = "/api/shop-daily-report";
const daily = root + range;
const admin = accessCode;
const password = randomUUID();
const base = ["performance_analysis", "performance_revenue"];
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
const [north, south] = orders.map((o) => shopDirectoryKey(o));
const mixedDate = "2026-08-27";
orders.push(
  ...orders.map((o, i) => ({
    ...o,
    shopName: "North",
    orderNo: "MIX-" + i,
    orderId: "MIX-" + i,
    lineId: "MIX-" + i,
    shippedAt: mixedDate + " 10:00:00",
  })),
);
async function call(token, path, method = "GET", body, status = 200) {
  const { response, payload } = await jsonRequest(path, { token, method, body });
  assert.ok(
    (path === "/api/users" && status === 201 && response.status === 202) || response.status === status,
    response.status + " " + method + " " + path + " " + (payload.message || ""),
  );
  return payload;
}
async function account(username, permissions, dataScopes = {}) {
  const { role } = await call(
    admin,
    "/api/roles",
    "POST",
    { name: "测试" + username, type: "direct", permissions },
    201,
  );
  const credentials = { username, password };
  const { user } = await call(
    admin,
    "/api/users",
    "POST",
    { ...credentials, displayName: username, role: "direct", roleId: role.id, dataScopes },
    201,
  );
  return { id: user.id, token: (await call("", "/api/login", "POST", credentials)).token };
}
try {
  writeFileSync(
    join(cacheDir, "orders-sync.json"),
    JSON.stringify({
      syncedAt: date + "T00:00:00.000Z",
      results: [
        {
          warehouseId: "id-warehouse",
          ok: true,
          orderApiComplete: true,
          orderApiTotal: 4,
          orderApiReadRows: 4,
        },
      ],
      orders,
    }),
  );
  writeFileSync(
    join(cacheDir, "order-analysis-settings.json"),
    JSON.stringify({
      shopAssignments: {
        [north]: {
          ownerName: "sales",
          viewerNames: ["costs", "profits", "both", "restricted", "warehouseonly", "countryonly"],
        },
        [south]: { ownerName: "southern" },
      },
    }),
  );
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const sales = await account("sales", base);
  const costs = await account("costs", [...base, "performance_cost"]);
  const profits = await account("profits", [...base, "performance_profit"]);
  const both = await account("both", [...base, "performance_cost", "performance_profit"]);
  const southern = await account("southern", base);
  const empty = await account("emptyuser", base);
  const restricted = await account("restricted", base, { skus: ["SKU-1"] });
  const warehouse = await account("warehouseonly", base, { warehouseIds: ["other"] });
  const country = await account("countryonly", base, { countries: ["马来西亚"] });
  const basic = await account("basic", ["dashboard"]);
  await call(admin, "/api/performance-analytics/supplemental-costs", "PATCH", {
    rows: ["SKU-0", "SKU-1", "OTHER"].map((sku) => ({
      sku,
      countryKey: "ID",
      effectiveDate: "2026-08-01",
      unitCostCny: 5,
    })),
  });
  await call(admin, root + "/fee-rules", "PATCH", {
    rules: [{ scope: "default" }, { scope: "shop", shopKey: north }, { scope: "shop", shopKey: south }],
  });
  const report = await call(admin, daily);
  assert.equal(report.rules.filter((r) => r.scope === "shop").length, 2);
  // PostgreSQL contract without connecting to any database.
  let statement;
  const store = createAnalyticsSummaryStore({
    databaseUrl: "fixture",
    createPool: async () => ({
      query: async (sql, values) => {
        if (values) statement = { sql, values };
        return { rows: [] };
      },
      end: async () => {},
    }),
  });
  for (const shopKeys of [[], [north]]) {
    const result = await store.query({
      groupBy: "shop",
      filters: { shopKey: south },
      scopes: { shopScopeApplied: true, shopKeys, skus: ["SKU-1"] },
    });
    assert.equal(result.backend, "postgres");
    assert.match(statement.sql, /shop_key = ANY\(\$1::text\[\]\).*shop_key = \$2.*upper\(sku\) = ANY\(\$3\)/);
    assert.ok(!statement.sql.includes("undefined"));
    assert.deepEqual(statement.values, [shopKeys, south, ["SKU-1"]]);
  }
  await store.close();
  assert.deepEqual(report.rows.map((r) => r.shopKey).sort(), [north, south].sort());
  const summary = "/api/performance-analytics/summary" + range;
  for (let i = 0; i < 50; i++) {
    if ((await call(admin, summary)).rows[0]?.orderCount === 2) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal((await call(admin, summary)).rows[0].orderCount, 2);
  const orderPath = (key) => root + "/orders" + range + "&shopKey=" + encodeURIComponent(key);
  for (const token of ["", basic.token]) {
    for (const path of [daily, orderPath(north), summary, "/api/performance-analytics" + range])
      await call(token, path, "GET", undefined, 403);
  }
  for (const [path, method, status] of [
    ["/api/movement-history/export", "GET", 403],
    ["/api/inventory-snapshots/export", "GET", 403],
    ["/api/warehouses/export", "GET", 401],
    ["/api/performance-analytics/supplemental-costs/preview", "POST", 403],
    [root + "/fee-rules", "PATCH", 403],
  ])
    await call(sales.token, path, method, method === "GET" ? undefined : {}, status);
  for (const { token } of [empty, restricted, country, warehouse]) {
    const r = await call(token, daily);
    assert.equal(r.rowCount, 0);
    assert.equal((await call(token, orderPath(north))).total, 0);
    assert.deepEqual((await call(token, summary + "&groupBy=shop")).rows, []);
  }
  const versions = new Set(),
    accounts = [];
  for (const [user, key, cost, profit] of [
    [sales, north, false, false],
    [costs, north, true, false],
    [profits, north, false, true],
    [both, north, true, true],
    [southern, south, false, false],
  ]) {
    const token = user.token;
    const [full, header, page, detail, drill, grouped, analytics] = await Promise.all(
      [
        daily,
        daily + "&rows=0",
        daily + "&page=1",
        daily + "&detailShop=" + encodeURIComponent(key),
        orderPath(key),
        summary + "&groupBy=shop",
        "/api/performance-analytics" + range,
      ].map((path) => call(token, path)),
    );
    assert.deepEqual(
      (await call(token, daily + "&detailShop=" + encodeURIComponent(key === north ? south : north))).rows,
      [],
    );
    assert.deepEqual(
      full.rules.filter((r) => r.scope === "shop").map((r) => r.shopKey),
      cost ? [key] : [],
    );
    assert.equal(full.rows.length, 1);
    assert.equal(full.rows[0].shopKey, key);
    assert.deepEqual(
      full.options.shops.map((s) => s.value),
      [key],
    );
    assert.equal(header.rowCount, 1);
    assert.deepEqual(header.rows, []);
    assert.ok(full.scopeVersion);
    assert.equal(full.scopeVersion, drill.scopeVersion);
    versions.add(full.scopeVersion);
    accounts.push({
      token,
      name: key === north ? "North" : "South",
      order: key === north ? "ORDER-0" : "ORDER-1",
      incomplete: full.rows[0].dataStatus === "incomplete",
      cost,
      profit,
    });
    for (const part of [page, detail]) {
      assert.deepEqual(part.rows, full.rows);
      assert.equal(part.reportVersion, header.reportVersion);
    }
    assert.equal(full.reportVersion, header.reportVersion);
    assert.deepEqual(
      grouped.rows.map((r) => r.shopKey),
      [key],
    );
    assert.equal((await call(token, summary)).rows[0].orderCount, 1);
    assert.ok(analytics.transactionSource.reconciliation.shops.every((s) => s.shopKey === key));
    assert.deepEqual(
      analytics.supplementalProductCosts.map((r) => r.sku).sort(),
      cost ? ["SKU-0", "SKU-1"] : [],
    );
    assert.deepEqual(
      analytics.shopDirectory.shops.map((s) => s.key),
      [key],
    );
    assert.equal(drill.total, 1);
    assert.equal(drill.orders[0].orderNo, key === north ? "ORDER-0" : "ORDER-1");
    for (const row of [
      full.rows[0],
      full.totals,
      full.incompleteTotals,
      ...full.shops,
      ...full.incompleteShops,
    ]) {
      assert.equal("productCostCny" in row, cost);
      assert.equal("profitCny" in row, profit);
      if (!cost)
        for (const k of ["operationFeeCny", "reviewCostCny", "reviewLossCny", "platformFeeCny"])
          assert.ok(!(k in row));
      if (!profit) assert.ok(!("profitMargin" in row));
    }
    for (const row of [drill.totals, drill.orders[0], drill.orders[0].items[0]])
      assert.equal("productCostCny" in row, cost);
    for (const row of [grouped.rows[0], analytics.totals]) {
      assert.equal("productCostCny" in row, cost);
      assert.equal("estimatedProfitCny" in row, cost && profit);
    }
  }
  assert.equal(versions.size, 5);
  if (process.argv.includes("--csv")) {
    const browser = spawn("python3", ["scripts/daily-isolation-csv.py"], {
      stdio: ["pipe", "inherit", "inherit"],
    });
    const done = new Promise((res, rej) => {
      browser.once("error", rej);
      browser.once("exit", res);
    });
    browser.stdin.end(JSON.stringify({ baseUrl, accounts }));
    assert.equal(await done, 0);
  }
  const review = root + "/review-orders";
  const row = { shopKey: north, date, quantity: 1, amount: 12 };
  const saved = await call(sales.token, review, "POST", { rows: [row] });
  const id = saved.reviewOrders[0].id;
  await call(sales.token, review, "POST", { rows: [row, { ...row, shopKey: south }] }, 403);
  await call(southern.token, review, "POST", { rows: [{ ...row, id, shopKey: south }] }, 403);
  await call(southern.token, review + "/" + id, "DELETE", undefined, 403);
  await call(
    southern.token,
    root + "/metrics?shopKey=" + encodeURIComponent(north) + "&date=" + date,
    "DELETE",
    undefined,
    403,
  );
  assert.deepEqual(
    (await call(sales.token, daily)).reviewOrders.map((r) => r.id),
    [id],
  );
  assert.deepEqual((await call(southern.token, daily)).reviewOrders, []);
  await call(sales.token, review + "/" + id, "DELETE");
  const mixedPath = root + "?dateFrom=" + mixedDate + "&dateTo=" + mixedDate;
  const input = {
    content:
      "日期\t店铺\t平台\t国家\t支付金额\t访客数\t订单数\n" +
      mixedDate +
      "\tNorth\tTikTok\t印尼\t875432\t33\t2",
    dryRun: false,
  };
  const imported = await call(admin, root + "/import", "POST", input);
  assert.equal(imported.written, 1);
  assert.equal((await call(sales.token, mixedPath)).rows[0].payLocal, 875432);
  assert.deepEqual((await call(southern.token, mixedPath)).importLog, []);
  assert.equal((await call(southern.token, mixedPath)).store.metricCount, 0);
  const mixed = await call(restricted.token, mixedPath);
  assert.equal(mixed.rows.length, 1);
  assert.equal(mixed.rows[0].sources.revenue, "system");
  assert.equal(mixed.rows[0].systemOrderCount, 1);
  assert.equal(
    (await call(restricted.token, root + "/import", "POST", { ...input, dryRun: true })).rowCount,
    0,
  );
  await call(restricted.token, review, "POST", { rows: [{ ...row, date: mixedDate }] }, 403);
  assert.deepEqual(
    (
      await call(
        restricted.token,
        mixedPath.replace(root, root + "/orders") + "&shopKey=" + encodeURIComponent(north),
      )
    ).orders.map((o) => o.orderNo),
    ["MIX-1"],
  );
  const old = await call(both.token, daily);
  await call(admin, "/api/users/" + both.id + "/permissions", "PATCH", { deny: ["performance_cost"] });
  const updated = await call(both.token, daily);
  assert.notEqual(updated.scopeVersion, old.scopeVersion);
  assert.notEqual(updated.reportVersion, old.reportVersion);
  assert.ok(!("productCostCny" in updated.rows[0]));
  console.log(
    "daily isolation passed: two shops, ten accounts, CSV source pages, field projections, summaries and scoped writes",
  );
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
