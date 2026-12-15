import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMovementPayload, buildMovementDiagnostics } from "../server/movement-analytics.js";
import { runMovementQuery } from "../server/movement-query.js";
import { buildOrderAnalysisFromFacts } from "../server/order-analysis.js";
import { buildStockupPayload } from "../server/stockup-center.js";
import { materializeWithPartitions } from "../server/performance-partitions.js";
import { createPerformanceAnalyticsQueryService } from "../server/performance-query-service.js";

import { movementPage, movementExport } from "../shared/movement-page.js";
import { createReviewStore, reviewTeam, reviewScope } from "../server/review-tasks.js";
import { attachReview, reviewPage, reviewIndex } from "../server/movement-review.js";
import { projectMovementPayload } from "../server/movement-access.js";

const duplicateAliases = buildStockupPayload({ items: [{ sku: "ABC", countrySku: "abc", id: "ABC", replenishQty: 10 }] },
  {}, { orders: [{ tongzhouSku: "ABC", inProductionQty: 3 }] });
assert.equal(duplicateAliases.recommendations[0].netReplenishQty, 7, "同一委外单只能扣一次");

const options = { todayKey: "2026-06-10", timezone: "Asia/Shanghai" };
const product = { id: "a", country: "俄罗斯", sku: "TZKJ-1234", stockQty: 0 };
const products = { catalog: [product] };
const sale = { sku: product.sku, country: "俄罗斯联邦", warehouseId: "A", quantity: 5, shippedAt: "2026-06-03T18:00:00Z" };
const orders = { syncedAt: options.todayKey, orders: [
  sale, { ...sale, country: "越南" }, { ...sale, sku: "OTHER" }, { ...sale, shippedAt: "invalid" },
] };
const result = buildMovementPayload(products, {}, orders, options);
assert.equal(result.items[0].sales7, 5);
assert.equal(result.items[0].dataCompleteness, "incomplete");
assert.deepEqual(result.attribution, { unmatchedRows: 2, unmatchedQty: 10, countryConflicts: 1, invalidDates: 1 });
assert.equal(buildStockupPayload(result).recommendations.length, 0);
assert.equal(buildMovementDiagnostics(products, {}, orders, [], options)[0].unmatchedOrderRows, 2);
const unknown = { orders: [{ ...sale, country: "" }] };
assert.equal(buildMovementPayload(products, {}, unknown, options).items[0].sales7, 5);
assert.equal(buildMovementPayload({ catalog: [product, { ...product, country: "越南" }] }, {}, unknown, options).attribution.unmatchedRows, 1);
assert.equal(buildMovementPayload(products, {}, orders, { ...options, timezone: "Europe/Moscow" }).items[0].sales7, 0);
const warehouse = { inventory: [sale, { ...sale, country: "越南" }] };
assert.equal(buildMovementPayload({}, warehouse, {}, options).items.length, 2);

const bulk = { ...orders, orders: Array.from({ length: 10001 }, () => sale) };
const worker = await runMovementQuery({ products, warehouse: {}, orders: bulk, connections: [], options });
const direct = buildMovementPayload(products, {}, bulk, options);
assert.equal(direct.items[0].sales7, 50005);
assert.deepEqual(worker.payload.items, direct.items);
assert.deepEqual(worker.diagnostics, buildMovementDiagnostics(products, {}, bulk, [], options));
console.log("[ok] country isolation, business day, multi-batch worker parity");

const facts = Array.from({ length: 801 }, (_, i) => ({
  orderId: String(i), orderDate: "2026-06-10", shippedAt: new Date(1e12 + (i % 103) * 1e5).toISOString(),
  currency: i % 2 ? "USD" : "IDR", salesAmount: i % 2 ? 10 : 100000, sku: "A", quantity: 1,
}));
const report = buildOrderAnalysisFromFacts({ facts, scope: "all", recentLimit: 13 });
for (const group of [report.counts, report.daily[0], report.byProduct[0], report.byWarehouse[0]]) {
  assert.equal(group.salesAmount, null);
  assert.deepEqual(group.amountsByCurrency, [{ currency: "IDR", amount: 40100000 }, { currency: "USD", amount: 4000 }]);
}
assert.deepEqual(report.recentOrders.map((r) => r.orderId),
  [...facts].sort((a, b) => b.shippedAt.localeCompare(a.shippedAt)).slice(0, 13).map((r) => r.orderId));
assert.equal(buildOrderAnalysisFromFacts({ facts: facts.slice(0, 1), scope: "all" }).counts.salesAmount, 100000);
console.log("[ok] original currencies, bounded stable recent orders");

const dir = mkdtempSync(join(tmpdir(), "empty-facts-"));
const service = createPerformanceAnalyticsQueryService();
try {
  const input = { partitionDir: dir, queryType: "order-analysis" };
  await assert.rejects(service.query({ ...input, dataVersion: "missing" }), /分区/);
  materializeWithPartitions({ cacheDirectory: dir, facts: [], staticHash: "valid", materialize: (rows) => rows });
  const empty = await service.query({ ...input, dataVersion: "empty" });
  assert.equal(empty.payload.counts.orderLines, 0);
  const refreshFacts = (rows) => materializeWithPartitions({
    cacheDirectory: dir, facts: rows, staticHash: "valid", materialize: (batch) => batch,
  });
  const lines = ["03", "01", "02", "02"].map((day, i) => ({
    orderDate: "2026-06-" + day, orderNo: i < 2 ? "shared" : String(i), sku: "S" + i, quantity: 1,
  }));
  const range = { ...input, onlyRussia: false, scope: "all", filters: { dateFrom: "2026-06-02", dateTo: "2026-06-02" } };
  refreshFacts(lines);
  for (const version of ["new", "same"]) {
    const daily = await service.query({ ...range, dataVersion: version });
    assert.equal(daily.payload.counts.orderLines, 2);
  }
  refreshFacts(lines.slice(0, 3));
  assert.equal((await service.query({ ...range, dataVersion: "edit" })).payload.counts.orderLines, 1);
  refreshFacts(lines.slice(0, 2));
  assert.equal((await service.query({ ...range, dataVersion: "delete" })).payload.counts.orderLines, 0);
  writeFileSync(join(dir, "index.json"), "{");
  await assert.rejects(service.query({ ...input, dataVersion: "broken" }), /分区/);
} finally {
  await service.close();
  rmSync(dir, { recursive: true, force: true });
}
console.log("[ok] empty, missing and corrupt partition indexes");

const scopedService = createPerformanceAnalyticsQueryService();
try {
  const input = {
    dataVersion: "scope", scope: "all", queryType: "order-analysis",
    materializedFacts: [
      { ...facts[0], orderDate: "2026-06-09", warehouseId: "A", shopName: "old" },
      { ...facts[1], warehouseId: "A", shopName: "new" },
      { ...facts[2], warehouseId: "B", shopName: "other" },
    ],
  };
  const query = (warehouse, date) => scopedService.query({
    ...input, scopes: { warehouseIds: [warehouse] }, filters: { dateFrom: date, dateTo: date },
  });
  const today = await query("A", "2026-06-10");
  assert.equal(today.payload.counts.orderLines, 1);
  assert.equal(today.payload.options.shops.length, 2);
  assert.equal(today.rangedFactCount, 1);
  assert.equal((await query("A", "2026-06-09")).payload.recentOrders[0].shopName, "old");
  assert.deepEqual((await query("B", "2026-06-10")).payload.options.shops.map((shop) => shop.value), ["other"]);
  assert.equal((await query("B", "2026-06-09")).payload.counts.orderLines, 0);
} finally {
  await scopedService.close();
}
console.log("[ok] authorized options, scoped date bounds and permission changes");

const snapshot = {
  warehouseDiagnostics: [{ warehouseId: "A", country: "俄罗斯" }],
  items: Array.from({ length: 127 }, (_, i) => ({
    ...result.items[0], sku: "sku-" + String(i).padStart(3, "0"),
    source: "catalog", status: i % 3 ? "缺货" : "健康", dataGap: "",
    estimatedStockoutDate: "2026-06-30",
  })),
};
const sort = { sortKey: "sku", sortDirection: "desc" };
const first = movementPage(snapshot, sort);
assert.equal(first.items.length, 50);
assert.equal(first.pagination.pages, 3);
assert.equal(first.items[0].sku, "sku-126");
assert.ok(!("warehouseDiagnostics" in first));
assert.equal(movementPage(snapshot, { ...sort, page: "99" }).items.length, 27);
const selected = { ...sort, keyword: "SKU-0", riskOnly: "1" };
const allRisks = ["1", "2"].flatMap(page => movementPage(snapshot, { ...selected, page }).items);
assert.equal(allRisks.length, 66);
assert.deepEqual(movementExport(snapshot, selected).map(r => r.sku), allRisks.map(r => r.sku));
assert.equal(new Set(allRisks.map(r => r.sku)).size, 66);
assert.equal(movementPage(snapshot, { warehouse: "A" }).items[0].sales7, 5);
const limited = projectMovementPayload(snapshot, { rolePermissions: ["movement", "movement_warehouse"] });
const limitedRow = movementPage(limited, { warehouse: "A" }).items[0];
assert.equal(limitedRow.status, "有动销");
assert.ok(!("availableQty" in limitedRow) && !("estimatedStockoutDate" in limitedRow));
const hidden = projectMovementPayload(snapshot, { rolePermissions: ["movement"] });
assert.deepEqual(movementPage(hidden).pagination.warehouses, []);
assert.equal(movementPage(hidden, { warehouse: "A" }).items.length, 0);
console.log("[ok] risk pagination, export parity, warehouse permission isolation");

const reviewOptions = { ...options, reviewGroups: new Map(), reviewInventory: true };
const issues = { orders: [
  ...orders.orders, { ...sale, sku: "OTHER" }, { ...sale, sku: "" },
  { ...sale, sku: "OTHER", shippedAt: "2024-01-01" },
  { ...sale, shippedAt: "2026-02-30T01:00:00Z" },
  { ...sale, shippedAt: "2026-06-05 99:90:10" },
] };
const stock = { inventory: Array.from({ length: 29 }, (_, i) => ({
  warehouseId: "B", sku: "X" + i, country: "印尼", availableQty: i,
})) };
const asyncResult = await runMovementQuery({ products, warehouse: stock, orders: issues, connections: [], options: reviewOptions });
const inline = buildMovementPayload(products, stock, issues, reviewOptions);
assert.deepEqual([...reviewOptions.reviewGroups.values()], asyncResult.reviewGroups);
assert.equal(inline.attribution.invalidDates, 3);
const review = attachReview(inline, reviewOptions.reviewGroups);
assert.equal(review.reviewCount, 33);
assert.ok(!JSON.stringify(review).includes("99:90:10"));
const pageOne = reviewPage(review, { kind: "catalog" });
assert.deepEqual(pageOne.counts, { all: 33, catalog: 29, date: 1, conflict: 1, missing: 1, unmatched: 1 });
assert.equal(pageOne.rows.length, 25);
assert.deepEqual([...pageOne.rows, ...reviewPage(review, { kind: "catalog", page: "2" }).rows],
  reviewPage(review, { kind: "catalog", mode: "review-export" }).rows);
const single = reviewPage(review, { keyword: "other" });
assert.equal(single.total, 1);
assert.equal(single.rows[0].quantity, 10);
assert.equal(single.rows[0].lines, 2);
assert.deepEqual(reviewPage(review, { kind: "conflict" }).rows[0].markets, ["俄罗斯联邦"]);
const restricted = new Map();
buildMovementPayload(products, stock, issues, { ...options, reviewGroups: restricted });
assert.equal(reviewPage(attachReview({}, restricted), {}).counts.catalog, 0);
assert.throws(() => reviewPage({ ...review }, {}), /不可用/);
console.log("[ok] review grouping, worker parity, invalid dates, window, scoped cache and export");

const taskDir = mkdtempSync(join(tmpdir(), "review-tasks-"));
try {
  const admin = { role: "admin", displayName: "管理员", id: "admin" };
  const member = { role: "direct", displayName: "甲", id: "a",
    rolePermissions: ["movement", "movement_warehouse", "movement_sync", "movement_inventory"] };
  const other = { ...member, id: "b" };
  const scoped = { ...member, id: "scoped", dataScopes: { skus: ["ONLY"] } };
  const team = () => reviewTeam(admin, [member, other, scoped, { ...member, id: "d", status: "disabled" }]);
  assert.deepEqual(team().members.map(m => m.id), ["admin", "a", "b"]);
  assert.equal(reviewScope(admin), reviewScope(member));
  const store = createReviewStore(taskDir);
  const index = reviewIndex(review);
  const [key, second] = index.keys();
  const batch = { items: [{ key, version: 0 }], ownerId: member.id, status: "working", note: "请检查" };
  const results = await Promise.allSettled([store.save(admin, index, batch, team), store.save(admin, index, batch, team)]);
  assert.equal(results[0].status, "fulfilled");
  assert.equal(results[1].reason.statusCode, 409);
  await assert.rejects(store.save(admin, index, { ...batch, items: [{ key: second, version: 0 }, ...batch.items] }, team), /修改/);
  assert.equal((await store.read(admin)).size, 1);
  assert.equal((await store.read(scoped)).size, 0);
  await assert.rejects(store.save(admin, index, { ...batch, ownerId: scoped.id }, team), /负责人/);
  await assert.rejects(store.save(admin, index, { ...batch, items: [{ key: "unknown", version: 0 }] }, team), /范围/);
  const done = { ...batch, items: [{ key, version: 1 }], status: "done", note: "已确认" };
  await assert.rejects(store.save(other, index, { ...done, ownerId: other.id }, () => reviewTeam(other, [])), /仅负责人/);
  await assert.rejects(store.save(member, index, { ...done, note: " " }, () => reviewTeam(member, [])), /核对结果/);
  await store.save(member, index, done, () => reviewTeam(member, []));
  const reloaded = await createReviewStore(taskDir).read(member);
  const mine = reviewPage(review, { progress: "mine" }, reloaded, reviewTeam(member, []));
  assert.equal(mine.total, 1);
  assert.equal(mine.progress.done, 1);
  assert.equal(mine.rows[0].task.history.length, 2);
  assert.equal(reviewPage(review, { progress: "mine" }, reloaded, team()).total, 0);
  const changed = attachReview({}, [{ ...index.get(key), quantity: index.get(key).quantity + 1 }]);
  const updated = reviewPage(changed, { progress: "changed" }, reloaded, team());
  assert.equal(updated.total, 1);
  assert.equal(updated.progress.done, 0);
  assert.equal(updated.rows[0].task.evidence.quantity + 1, updated.rows[0].quantity);
  console.log("[ok] review assignment, atomic conflicts, visibility, persistence, evidence changes");
} finally {
  rmSync(taskDir, { recursive: true, force: true });
}

const moneyRows = [null, "", 0, 12].map((salesAmount, i) => ({
  ...facts[i], currency: "USD", salesAmount, salesAmountValid: i !== 3,
}));
const money = buildOrderAnalysisFromFacts({ facts: moneyRows, scope: "all" });
assert.equal(money.counts.excludedLines, 3);
assert.equal(money.counts.salesAmount, null);
assert.deepEqual(money.counts.amountsByCurrency, [{ currency: "USD", amount: 0 }]);
assert.equal(money.recentOrders.filter(row => row.salesAmount === null).length, 3);
assert.equal(money.recentOrders.filter(row => row.salesAmount === 0).length, 1);
console.log("[ok] order detail and aggregate amount validity");
