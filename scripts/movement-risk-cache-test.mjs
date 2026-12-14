import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMovementRiskCache, movementOrderCoverage } from "../server/movement-risk-cache.js";
import { projectMovementPayload } from "../server/movement-access.js";

const inventory = (warehouseId) => ({ warehouseId });
const risk = (sku, ...ids) => ({ sku, status: "缺货", warehouseBreakdown: ids.map(inventory) });
const coverage = movementOrderCoverage({ items: [risk("A", "ready"), risk("B", "cached"), risk("C", "ready", "missing"), risk("D", "missing")] }, {
  syncedAt: "2026-12-14T00:00:00Z",
  orders: [{ warehouseId: "cached" }],
  results: [
    { warehouseId: "ready", ok: true, published: true, orderCount: 0 },
    { warehouseId: "cached", ok: false, backgroundRunning: true, usingPreviousSuccessfulData: true },
    { warehouseId: "missing", ok: false, backgroundRunning: true },
  ],
}, ["ready", "cached", "missing"].map((id) => ({ id })));
assert.equal(coverage.orderDataAvailable, true);
assert.deepEqual(coverage.items.map((item) => item.riskOrderCoverage), ["ready", "cached", "partial", "missing"]);
assert.deepEqual(coverage.items.map((item) => item.status), ["缺货", "缺货", "待核实", "待核实"]);
assert.equal(projectMovementPayload(coverage, { role: "admin" }).counts.stockout, 2);

const builds = [];
const cache = createMovementRiskCache({
  build(input) { return new Promise((resolve) => builds.push({ input, resolve })); },
});
const cold = cache("scope", [1], () => "first");
const concurrent = cache("scope", [1], () => "ignored");
await Promise.resolve();
assert.equal(builds.length, 1);
builds[0].resolve("last successful result");
assert.equal((await cold).payload, (await concurrent).payload);
const whileUpdating = await cache("scope", [2], () => "second");
assert.equal(whileUpdating.payload, "last successful result");
assert.equal(whileUpdating.refreshing, true);
await Promise.resolve();
builds[1].resolve("new result");
await new Promise((resolve) => setImmediate(resolve));
assert.equal((await cache("scope", [2], () => "ignored")).payload, "new result");

const temp = mkdtempSync(join(tmpdir(), "movement-risk-"));
try {
  const orderCachePath = join(temp, "orders-sync.json");
  const day = "2026-12-14";
  const country = "印度尼西亚";
  const products = { catalog: [{ id: "a", sku: "ABC", country, stockQty: 999 }], productBase: [] };
  const connections = ["w1", "w2"].map((id) => ({ id, name: id, country, hasCredentials: true }));
  const warehouse = {
    syncedAt: day + "T05:00:00Z",
    inventory: [{ sku: "ABC", country, warehouseId: "w1", availableQty: 0, lockedQty: 0, inTransitQty: 0, totalQty: 0 },
      { sku: "ABC", country, warehouseId: "w2", availableQty: 100, lockedQty: 0, inTransitQty: 0, totalQty: 100 }],
  };
  writeFileSync(orderCachePath, JSON.stringify({
    syncedAt: day + "T05:00:00Z",
    orders: connections.flatMap(({ id }) => Array.from({ length: 125000 }, (_, index) => ({
      orderId: id + "-" + index, warehouseId: id, warehouseName: id, sku: "ABC", country,
      quantity: 1, shippedAt: day + "T02:00:00Z",
    }))),
    results: connections.map(({ id }) => ({ warehouseId: id, published: true, ok: true })),
  }));
  const read = createMovementRiskCache();
  const input = { orderCachePath, products, warehouse, connections, dataScopes: { warehouseIds: ["w1"] },
    excludedWarehouseIds: [], options: { timezone: "Asia/Shanghai", todayKey: day } };
  const startedAt = performance.now();
  const result = await read("warehouse-w1", [1], () => input);
  const coldMs = Math.round(performance.now() - startedAt);
  assert.equal(result.payload.items[0].sales90, 125000);
  assert.equal(result.payload.items[0].availableQty, 0);
  assert.deepEqual(result.payload.warehouseCoverage, { w1: "ready" });
  assert.equal(result.payload.items[0].status, "缺货");
  const warm = performance.now();
  await read("warehouse-w1", [1], () => { throw Error("unexpected rebuild"); });
  const warmMs = +(performance.now() - warm).toFixed(3);
  const diagnostic = await read("warehouse-w1-diagnostics", [1], () => ({ ...input, diagnostics: true }));
  assert.equal(diagnostic.payload[0].matchedOrderRows, 125000);
  console.log(`Inventory risk worker passed with 250,000 order rows (cold ${coldMs} ms, cache ${warmMs} ms).`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
