import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildOrderAnalysisFromFacts as orders } from "../server/order-analysis.js";
import { buildPerformanceAnalyticsPayload as contribution } from "../server/performance-analytics.js";
import { buildShopDailyOrderDrilldown as daily } from "../server/shop-daily-report.js";
import { createPerformanceAnalyticsQueryService } from "../server/performance-query-service.js";

const facts = Array.from({ length: 12000 }, (_, i) => {
  const order = i % 5 === 4 ? i - 1 : i;
  const shop = i % 2 ? "north" : "south";
  return {
    orderIdentity: String(order),
    orderNo: "ORD-" + order,
    orderDate: "2026-10-" + String((i % 28) + 1).padStart(2, "0"),
    shopKey: shop,
    shopName: shop,
    projectGroup: i % 4 ? "A" : "",
    country: i % 3 ? "印尼" : "马来西亚",
    platform: i % 11 ? "Shopee" : "",
    warehouseId: i % 7 ? "W1" : "W2",
    providerId: "sea_wms",
    productName: "商品" + i,
    sku: "S" + (i % 4000),
    brand: "B" + (i % 25),
    quantity: (i % 4) + 0.02001,
    salesCny: (i % 37) + (i % 3) * 0.0001,
    salesAmount: i % 97,
    currency: i % 4 ? "CNY" : "MYR",
    salesAmountValid: i % 13 !== 0,
    revenueCovered: true,
    productMatched: true,
    productCostCovered: true,
    profitCovered: true,
    productCostCny: 2,
    packagingFeeCny: 1,
    cogsCny: 3,
    estimatedProfitCny: (i % 37) - 3,
    status: ["已发货", "退货", "取消", "异常"][i % 4],
  };
});
const limits = { products: 100, recentFacts: 50 };
const ranked = contribution({ materializedFacts: facts, limits });
const all = contribution({ materializedFacts: facts });
assert.equal(ranked.resultCounts.products, 4000);
assert.deepEqual(ranked.products, all.products.slice(0, 100));
assert.deepEqual(ranked.topProduct, all.products[0]);
assert.deepEqual(ranked.totals, all.totals);
const result = orders({ facts, scope: "all" });
assert.equal(result.counts.orderCount, 9600);
for (const [field, key] of [
  ["daily", "orderDate"],
  ["byShop", "shopName"],
  ["byCountry", "country"],
  ["byWarehouse", "warehouseId"],
]) {
  for (const group of result[field]) {
    const rows = facts.filter((row) => row[key] === group.key);
    assert.equal(group.orderCount, new Set(rows.map((row) => row.orderIdentity)).size);
  }
}
const service = createPerformanceAnalyticsQueryService();
const north = { shopScopeApplied: true, shopKeys: ["north"] };
const query = { queryType: "shop-daily-orders", dataVersion: "v1", materializedFacts: facts, scopes: north };
const run = (params, changes = {}) => service.query({ ...query, params, ...changes });
try {
  const first = await run({ page: 1 });
  assert.equal(first.reusedOrderList, false);
  first.payload.orders[0].shopName = "mutated";
  const second = await run({ page: 2, pageSize: 40 });
  assert.equal(second.reusedOrderList, true);
  assert.equal(second.scannedFactCount, 0);
  assert.deepEqual(
    second.payload,
    daily(
      facts.filter((row) => row.shopKey === "north"),
      { page: 2, pageSize: 40 },
    ),
  );
  assert.equal((await run({ page: 1 })).payload.orders[0].shopName, "north");
  const searched = await run({ search: "商品17" });
  assert.equal(searched.reusedOrderList, false);
  assert.deepEqual(
    searched.payload,
    daily(
      facts.filter((row) => row.shopKey === "north"),
      { search: "商品17" },
    ),
  );
  const denied = await run({ search: "商品17" }, { scopes: { ...north, shopKeys: [] } });
  assert.equal(denied.reusedOrderList, false);
  assert.equal(denied.payload.total, 0);
  const south = await run({}, { scopes: { ...north, shopKeys: ["south"], skus: ["S2"] } });
  assert.ok(south.payload.total > 0);
  assert.ok(south.payload.orders.every((o) => o.shopKey === "south" && o.items.every((item) => item.sku === "S2")));
  await run({});
  const changed = await run({}, { dataVersion: "v2", materializedFacts: [] });
  assert.equal(changed.reusedOrderList, false);
  assert.equal(changed.payload.total, 0);
  const oversized = {
    dataVersion: "v3",
    scopes: {},
    materializedFacts: Array.from({ length: 15001 }, (_, i) => ({ ...facts[i % facts.length], orderIdentity: String(i) })),
  };
  const large = await run({}, oversized);
  assert.equal(large.payload.total, 15001);
  const last = await run({ page: 301 }, oversized);
  assert.equal(last.reusedOrderList, false);
  assert.equal(last.payload.orders.length, 1);
  assert.deepEqual(last.payload.totals, large.payload.totals);
} finally {
  await service.close();
}
console.log("Ranking, multi-line order counts, pagination, permission scope and version checks passed");

if (process.argv[2]) {
  const load = (file) => import(pathToFileURL(resolve(process.argv[2], "server", file)));
  const oldOrders = (await load("order-analysis.js")).buildOrderAnalysisFromFacts;
  const oldContribution = (await load("performance-analytics.js")).buildPerformanceAnalyticsPayload;
  const oldDaily = (await load("shop-daily-report.js")).buildShopDailyOrderDrilldown;
  const stable = ({ generatedAt, ...payload }) => payload;
  for (const filters of [
    {},
    { country: "印尼" },
    { keyword: "S19" },
    { shopName: "north", projectGroup: "A" },
    { platform: "none" },
  ]) {
    const orderInput = { facts, scope: "all", filters };
    assert.deepEqual(stable(orders(orderInput)), stable(oldOrders(orderInput)));
    const input = { materializedFacts: facts, limits, filters };
    assert.deepEqual(stable(contribution(input)), stable(oldContribution(input)));
  }
  const edge = [
    { sku: "", shopName: "", orderIdentity: "A", date: "2026-10-01", salesAmount: "0", currency: "usd" },
    { orderIdentity: "B", orderDate: "2026-10-02", shopName: "未识别店铺", platform: "未识别平台", quantity: -1 },
    { orderIdentity: "A", orderDate: "2026-10-02", salesAmount: "bad", shopName: "", sku: "test" },
    { orderIdentity: "A", shippedAt: "2026-10-03", salesAmount: -10, currency: "CNY", shopName: "other" },
  ];
  for (const scope of ["all", "russia", "shenniu"]) {
    const input = { facts: edge, scope };
    assert.deepEqual(stable(orders(input)), stable(oldOrders(input)));
  }
  for (const products of [0.5, 1, 7, 0]) {
    const input = { materializedFacts: facts.slice(0, 200), limits: { products } };
    assert.deepEqual(stable(contribution(input)), stable(oldContribution(input)));
    const legacy = { facts: input.materializedFacts, limits: input.limits };
    assert.deepEqual(stable(contribution(legacy)), stable(oldContribution(legacy)));
  }
  for (const params of [{}, { search: "商品12" }, { page: 99, pageSize: 120 }, { shopKey: "north" }]) {
    assert.deepEqual(daily(facts, params), oldDaily(facts, params));
  }
  function measure(name, before, after, input) {
    const samples = [[], []];
    const funcs = [before, after];
    for (let i = 0; i < 8; i++) {
      // Alternate the first implementation so warmup is not always in P3's favor.
      for (const idx of [i % 2, 1 - (i % 2)]) {
        const start = performance.now();
        funcs[idx](input);
        if (i) samples[idx].push(performance.now() - start);
      }
    }
    console.log(name, "median ms baseline/current", ...samples.map((list) => list.sort((a, b) => a - b)[3].toFixed(2)));
  }
  measure("orders", oldOrders, orders, { facts, scope: "all" });
  measure("contribution", oldContribution, contribution, { materializedFacts: facts, limits });
  measure("daily first page", oldDaily, daily, facts);
  const large = Array.from({ length: 90000 }, (_, i) => ({
    ...facts[i % facts.length],
    sku: "S" + (i % 300),
    orderNo: "N" + i,
    orderIdentity: String(Math.floor(i * 0.8)),
  }));
  const bulk = { facts: large, scope: "all" };
  assert.deepEqual(stable(orders(bulk)), stable(oldOrders(bulk)));
  measure("orders 90k", oldOrders, orders, bulk);
  async function pages(factory) {
    const worker = factory();
    const read = (page) => worker.query({ ...query, scopes: {}, params: { page } });
    try {
      await read(1);
      const times = [];
      for (let page = 2; page <= 8; page++) {
        const start = performance.now();
        const { payload } = await read(page);
        times.push(performance.now() - start);
        assert.equal(payload.page, page);
        assert.equal(payload.total, result.counts.orderCount);
      }
      return times.sort((a, b) => a - b)[3].toFixed(2);
    } finally {
      await worker.close();
    }
  }
  const previous = (await load("performance-query-service.js")).createPerformanceAnalyticsQueryService;
  console.log(
    "daily page median ms baseline/current",
    await pages(previous),
    await pages(createPerformanceAnalyticsQueryService),
  );
}
