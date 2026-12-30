import { initShopDailyReportStore } from "../server/shop-daily-report-db.js";
import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { businessDate } from "../server/ru-report-jobs.js";

const date = businessDate(Date.now() - 86400000),
  at = date + "T05:00:00Z";
const codes = ["TZ-SHOP-00000000AB", "TZ-SHOP-00000000CD"];
const sid = "fixture-seller-id";
const orders = ["North", "South"].map((shopName, i) => ({
  providerId: "sea_wms",
  warehouseId: "ru-store",
  warehouseName: "俄罗斯仓",
  country: "俄罗斯",
  orderId: "order-" + i,
  orderNo: i ? "other" : "A-1",
  lineId: "line-" + i,
  shippedAt: at,
  orderDate: date,
  platform: i ? "wb" : "ozon",
  shopName,
  sku: "K1",
  quantity: 2,
  salesAmount: 205,
  currency: "RUB",
}));
const [north, south] = orders.map(shopDirectoryKey);
const key = "mock-api-secret";
const token =
  "header." +
  Buffer.from(JSON.stringify({ sid, exp: Date.parse(date) / 1000 + 3 * 86400, acc: 3, s: 2 ** 30 + 4 })).toString(
    "base64url",
  ) +
  ".fixture";
const api = "/api/ru-reports",
  authApi = "/api/shop-authorizations";

function stub() {
  assert.equal(process.env.SKIP_ENV_FILE, "true");
  process.env.RU_REPORT_SHOPS = JSON.stringify({
    [codes[0]]: { platform: "ozon", sellerId: "1001", currency: "RUB", traffic: true },
    [codes[1]]: { platform: "wb", sellerId: sid, currency: "RUB" },
  });
  const wb = {
    date: at,
    srid: "WB-01",
    gNumber: "basket1",
    nmId: 51,
    supplierArticle: "SKU1",
    warehouseType: "Склад WB",
    priceWithDisc: 120,
    isCancel: false,
  };
  globalThis.fetch = async (url, options) => {
    const { pathname } = new URL(url);
    appendFileSync(join(process.env.CACHE_DIR, "calls"), pathname + "\n");
    const json = (data) => Response.json(data);
    switch (pathname) {
      case "/v1/seller/info":
        return json({ company: { name: "North" } });
      case "/v1/roles":
        return json({ roles: [], expires_at: new Date(Date.now() + 36000000).toISOString() });
      case "/api/v1/seller-info":
        return json({ sid, name: "South" });
      case "/v1/analytics/data":
        assert.equal(options.headers["Api-Key"], key);
        return json({
          result: { data: [{ dimensions: [{ id: date }], metrics: [240, 2, 100, 80, 70, 20, 1, 0] }] },
        });
      case "/v4/posting/fbs/list":
        return json({
          has_next: false,
          postings: [
            {
              order_id: 42,
              order_number: "A",
              posting_number: "A-1",
              in_process_at: at,
              status: "delivered",
              products: [{ sku: 51, offer_id: "K1", quantity: 2, price: { amount: "120", currency: "RUB" } }],
            },
          ],
        });
      case "/v3/posting/fbo/list":
        return json({ has_next: false, postings: [] });
      case "/v1/returns/list":
        return json({
          has_next: false,
          returns: [
            {
              id: 12,
              order_id: 42,
              order_number: "A",
              posting_number: "A-1",
              logistic: { return_date: at },
              product: { sku: 51, quantity: 1 },
              visual: { status: { sys_name: "returned" } },
            },
          ],
        });
      case "/api/analytics/v3/sales-funnel/products":
        assert.equal(options.headers.Authorization, token);
        return json({
          data: {
            currency: "RUB",
            products: [
              {
                product: { nmId: 51 },
                statistic: {
                  selected: {
                    period: { start: date, end: date },
                    openCount: 90,
                    cartCount: 10,
                    orderCount: 2,
                    orderSum: 240,
                    buyoutCount: 1,
                    cancelCount: 1,
                  },
                },
              },
            ],
          },
        });
      case "/api/v1/supplier/orders":
        return json([wb]);
      case "/api/v1/supplier/sales":
        return json([
          { ...wb, saleID: "S1" },
          { ...wb, saleID: "R1" },
        ]);
      default:
        throw Error("Unexpected remote request blocked");
    }
  };
}
async function test() {
  const { admin, cacheDir, baseUrl, password, call, startServer, waitForServer, stopServer, account } =
    isolatedPermissionServer();
  const file = (name) => join(cacheDir, name);
  const fixture = (name, data) => writeFileSync(file(name + ".json"), JSON.stringify(data));
  const calls = () => (existsSync(file("calls")) ? readFileSync(file("calls"), "utf8").trim().split("\n") : []);
  const safe = (body) => {
    const out = JSON.stringify(body);
    for (const secret of [key, token, sid, "sellerId", "creds", "apiKey"])
      assert.ok(!out.includes(secret), "不得暴露凭据或卖家标识");
    return body;
  };
  try {
    fixture("ozon-integration", {
      stores: [{ id: "legacy", name: "履约店", clientId: "1001", apiKey: "other-original-key", enabled: true }],
      orders: [{ storeId: "legacy", postingNumber: "legacy-1", status: "awaiting_packaging" }],
    });
    fixture("warehouse-connections", [{ id: "ru-store", name: "俄罗斯仓", country: "俄罗斯" }]);
    fixture("orders-sync", { orders, syncedAt: at, results: [] });
    fixture("shop-identities", {
      version: 1,
      entries: [north, south].map((key, i) => ({ id: "shop-" + i, key, code: codes[i], names: [] })),
    });
    const manual = await initShopDailyReportStore(file("shop-daily-report.sqlite"));
    manual.upsertMetrics(
      orders.map((o, i) => ({
        shopKey: [north, south][i],
        date,
        currency: "RUB",
        country: "俄罗斯",
        platform: o.platform,
        shopName: o.shopName,
        values: { payAmount: 205, orderCount: 1, adOnsite: 23, impressions: 180, visitors: 145, addToCart: 15 },
      })),
      { source: "import" },
    );
    startServer({ preload: import.meta.url + "?offline" });
    await waitForServer();
    await call(admin, "/api/users", "POST", { username: "ruadmin", role: "admin", password }, 201);
    const root = (await call("", "/api/login", "POST", { username: "ruadmin", password })).token;
    const read = ["performance_analysis", "performance_revenue"];
    const owner = await account("rureader", read);
    const team = await account("ruorders", [...read, "order_analysis"]);
    const blocked = await account("limited", [...read, "order_analysis"], { skus: ["K1"] });
    const external = await account("extru", read, {}, "distributor");
    const get = async (path = "", who = root, status = 200) =>
      safe(await call(who, api + path, "GET", undefined, status));
    const queue = (shopKey, who = root, status = 202, module = "all") =>
      call(who, api, "POST", { module, shopKey, dateFrom: date, dateTo: date }, status);
    const auth = (body) => call(root, authApi, "POST", body);
    const view = (v, k = north) =>
      "?view=" + v + "&dateFrom=" + date + "&dateTo=" + date + "&shopKey=" + encodeURIComponent(k);
    await call(root, "/api/shop-directory/project-group", "PATCH", { shopKeys: [north], ownerId: owner.id });
    await call(root, "/api/shop-directory/project-group", "PATCH", { shopKeys: [south], ownerId: team.id });
    assert.deepEqual((await get()).shops, []);
    const { ticket } = await auth({
      action: "preview",
      wbConfirmed: true,
      rows: [
        { platform: "ozon", code: "RU-OZ", shopCode: codes[0], clientId: "1001", apiKey: key },
        { platform: "wb", code: "RU-WB", shopCode: codes[1], tokenType: "personal", token },
      ],
    });
    let preview;
    for (let i = 0; i < 100; i++) {
      preview = await auth({ action: "poll", ticket });
      if (preview.done) break;
      await wait(50);
    }
    assert.ok(preview.done && preview.rows.every((r) => !r.error), JSON.stringify(preview));
    const saved = await auth({ action: "confirm", ticket, indexes: [0, 1], linkConfirmed: true });
    const metadata = await get();
    assert.equal(metadata.shops.length, 2);
    assert.equal(metadata.canManage, true);
    assert.equal(metadata.enabled, true);
    for (const who of [admin, external.token, blocked.token]) await get("", who, 403);
    assert.deepEqual(
      (await get("", owner.token)).shops.map((s) => s.shopKey),
      [north],
    );
    assert.equal((await get("", owner.token)).shops[0].modules.length, 1);
    await get(view("orders"), owner.token, 403);
    await get(view("orders"), team.token, 403);
    await get(view("daily", south), owner.token, 403);
    await queue(north, owner.token, 403);
    await queue(north, root, 400, "sales");
    await queue(north, root, 400, "ship");
    const original = async () => {
      const range = "?dateFrom=" + date + "&dateTo=" + date;
      const daily = await call(root, "/api/shop-daily-report" + range);
      const analysis = await call(root, "/api/order-analysis" + range + "&scope=russia");
      const contribution = await call(root, "/api/performance-analytics" + range);
      assert.ok(analysis.counts && contribution.totals && daily.totals);
      return {
        daily: daily.totals,
        other: daily.incompleteTotals,
        order: analysis.counts,
        shop: analysis.byShop,
        performance: contribution.totals,
      };
    };
    const before = await original();
    const unchanged = [
      "shop-daily-report.sqlite",
      "shop-authorizations.enc",
      "ozon-integration.sqlite",
      "orders-sync.json",
      "shop-identities.json",
    ].map((name) => [name, readFileSync(file(name))]);
    assert.equal((await get(view("daily"))).rows[0].official, null);
    assert.ok(!existsSync(file("ru-reports.sqlite")));
    assert.equal(calls().length, 3);
    assert.equal((await queue(north)).queued, 4);
    assert.equal((await queue(south)).queued, 3);
    let states = [];
    for (let n = 0; n < 100; n++) {
      states = (await get()).shops.flatMap((s) => s.modules);
      if (states.every((m) => m.state === "success" || m.state === "failed")) break;
      await wait(90);
    }
    assert.equal(states.filter((m) => m.state === "success").length, 7, JSON.stringify(states));
    assert.equal(calls().length, 10);
    const day = (await get(view("daily"), owner.token)).rows[0];
    assert.equal(day.official.orderedAmount, 240);
    assert.equal(day.official.visitors, 80);
    assert.equal(day.current.payLocal, 205);
    const trace = await get(view("orders"));
    assert.equal(trace.summary.matched, 1, JSON.stringify(trace));
    assert.equal(trace.periodEvents[0].orderDate, date);
    assert.equal(trace.rows[0].events[0].amount, null);
    assert.equal((await get(view("orders") + "&match=review")).total, 0);
    assert.equal((await get(view("orders") + "&keyword=A-1")).total, 1);
    assert.equal((await get(view("orders") + "&page=2")).rows.length, 0);
    const wb = await get(view("orders", south), team.token);
    assert.equal(wb.summary.exempt, 1);
    assert.equal(wb.summary.returns, 1);
    assert.equal(wb.summary.baskets, 1);
    assert.equal(wb.rows[0].events.length, 2);
    assert.equal((await get(view("daily", south))).rows[0].official.opens, 90);
    assert.deepEqual(await original(), before);
    for (const [name, data] of unchanged) assert.deepEqual(readFileSync(file(name)), data, name);
    if (process.argv.includes("--ui")) {
      const child = spawn("python3", ["scripts/ru-report-ui.py"], {
        stdio: ["pipe", "inherit", "inherit"],
        timeout: 120000,
      });
      const finished = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", resolve);
      });
      child.stdin.end(JSON.stringify({ baseUrl, root, date }));
      assert.equal(await finished, 0);
    }
    assert.equal(calls().length, 10, "访问页面不触发平台请求");
    const oz = saved.rows.find((row) => row.platform === "ozon");
    await auth({ action: "pause", id: oz.id, version: oz.version });
    await get(view("daily"), root, 403);
    assert.equal((await get()).shops.length, 1);
    console.log("四类权限、七类报表、订单追溯与原日报/订单/贡献/履约隔离通过（模拟平台）");
  } finally {
    await stopServer();
    rmSync(cacheDir, { recursive: true, force: true });
  }
}
if (import.meta.url.endsWith("?offline")) stub();
else await test();
