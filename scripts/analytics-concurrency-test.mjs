import assert from "node:assert/strict";
import { createPerformanceAnalyticsQueryService } from "../server/performance-query-service.js";

const service = createPerformanceAnalyticsQueryService();
const facts = Array.from({ length: 10000 }, (_, i) => ({
  orderIdentity: String(i),
  orderId: String(i),
  orderNo: String(i),
  sku: "S" + (i % 5),
  shopKey: i % 2 ? "north" : "south",
  orderDate: "2026-06-10",
  quantity: 2,
  country: "印尼",
  warehouseId: "w",
  currency: "CNY",
  salesAmount: 10,
  salesAmountValid: true,
}));
const input = {
  dataVersion: "one",
  materializedFacts: facts,
  filters: { dateFrom: "2026-06-10", dateTo: "2026-06-10" },
  scopes: { shopScopeApplied: true, shopKeys: ["north"] },
  scope: "all",
};
try {
  for (const queryType of ["performance", "order-analysis", "shop-daily"]) {
    const before = service.stats();
    const results = await Promise.all(Array.from({ length: 12 }, () => service.query({ ...input, queryType })));
    const after = service.stats();
    assert.equal(after.dispatched - before.dispatched, 1);
    assert.equal(after.joined - before.joined, 11);
    assert.equal(after.pending, 0);
    for (const result of results) {
      assert.deepEqual(result.visibleShopKeys, ["north"]);
      assert.deepEqual(result.payload, results[0].payload);
    }
    results[0].payload.changed = true;
    assert.equal(results[1].payload.changed, undefined);
    const [empty, south] = await Promise.all(
      [[], ["south"]].map((shopKeys) =>
        service.query({ ...input, queryType, scopes: { shopScopeApplied: true, shopKeys } }),
      ),
    );
    assert.deepEqual(empty.visibleShopKeys, []);
    assert.deepEqual(south.visibleShopKeys, ["south"]);
    console.log(queryType, "12 concurrent reads, one worker dispatch, 11 joined");
  }
  const start = service.stats().dispatched;
  await Promise.all(
    [{ limits: { products: 1 } }, { filters: {} }, { params: { costKeys: ["x"] } }, { scope: "russia" }].map((extra) =>
      service.query({ ...input, ...extra }),
    ),
  );
  assert.equal(service.stats().dispatched - start, 4);
  const beforeRefresh = service.query(input);
  const refresh = service.invalidate();
  const afterRefresh = service.query({ ...input, materializedFacts: [] });
  assert.deepEqual((await beforeRefresh).visibleShopKeys, ["north"]);
  await refresh;
  assert.deepEqual((await afterRefresh).visibleShopKeys, []);
  console.log("Directory refresh drains readers and isolates subsequent queries");
  const versions = await Promise.all(
    ["two", "three"].map((dataVersion, i) =>
      service.query({ ...input, dataVersion, materializedFacts: facts.slice(0, 2 + i * 2) }),
    ),
  );
  assert.deepEqual(
    versions.map((r) => r.dataVersion),
    ["two", "three"],
  );
  assert.deepEqual(
    versions.map((r) => r.scannedFactCount),
    [1, 2],
  );
  const cancelled = service.query({ ...input, dataVersion: "cancel" });
  const rejected = assert.rejects(cancelled, /已关闭/);
  await service.close();
  await rejected;
  assert.equal((await service.query(input)).scannedFactCount, 5000);
} finally {
  await service.close();
}

// Compare every output field against the original synchronous calculation.
const { runComparisonQuery } = await import("../server/movement-query.js");
const { buildMovementComparison } = await import("../server/movement-comparison.js");
const scopes = { warehouseIds: ["w"], countries: ["印尼"], skus: ["A"] };
const rows = [{ sku: "A", warehouseId: "w", country: "印尼", totalQty: 30, availableQty: 30 }];
const comparison = {
  snapshots: ["2026-05-31", "2026-06-10"].map((date) => ({ date, rows })),
  ranges: { previous: { from: "2026-05-01", to: "2026-05-31" }, current: { from: "2026-06-01", to: "2026-06-10" } },
  timezone: "Asia/Shanghai",
};
const orders = Array.from({ length: 4000 }, (_, i) => ({
  warehouseId: "w",
  country: "印尼",
  sku: "A",
  quantity: 1,
  shippedAt: "2026-05-31T17:30:00Z",
  ...[{}, { warehouseId: "x" }, { country: "泰国" }, { sku: "B" }][i % 4],
}));
function* batches() {
  for (let i = 0; i < orders.length; i += 1500) yield orders.slice(i, i + 1500).map((o) => JSON.stringify(o));
}
const streamed = await runComparisonQuery({ input: comparison, scopes }, batches());
assert.deepEqual(streamed, buildMovementComparison({ ...comparison, orders: orders.filter((_, i) => i % 4 === 0) }));
assert.equal(streamed.rows[0].outboundQty, 1000);
console.log("Streamed comparison matches synchronous metrics and scope");
