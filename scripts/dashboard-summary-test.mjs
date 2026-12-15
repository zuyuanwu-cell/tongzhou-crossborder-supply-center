import assert from "node:assert/strict";
import { createDashboardRollup, compactDashboard, buildWarehouseDataState, summarizeDataHealth, summarizeOrderAmounts } from "../server/dashboard-summary.js";

const mixed = summarizeOrderAmounts([
  { salesAmount: 100, currency: "CNY", salesAmountValid: true },
  { salesAmount: 20, currency: "usd", salesAmountValid: true },
  { salesAmount: 999, currency: "", salesAmountValid: true },
  { salesAmount: 50, currency: "CNY", salesAmountValid: false },
]);
assert.equal(mixed.displayMode, "multiple");
assert.equal(mixed.displayValue, null);
assert.deepEqual(mixed.amountsByCurrency, [{ currency: "CNY", amount: 100 }, { currency: "USD", amount: 20 }]);
assert.equal(mixed.excludedLines, 2);

const complete = buildWarehouseDataState({
  connection: { id: "complete", name: "完整仓" },
  hasCredentials: true,
  inventoryResult: { ok: true },
  orderResult: { ok: true, orderApiTotal: 100, orderApiReadRows: 100 },
});
assert.equal(complete.complete, true);
assert.equal(complete.completenessLabel, "数据完整");

const partial = buildWarehouseDataState({
  connection: { id: "partial", name: "截断仓" },
  hasCredentials: true,
  inventoryResult: { ok: true },
  orderResult: { ok: true, orderApiTotal: 46259, orderApiReadRows: 20000, orderApiReachedPageLimit: true },
});
assert.equal(partial.complete, false);
assert.equal(partial.completeness, "partial");
assert.equal(partial.completenessLabel, "数据不完整");

const missing = buildWarehouseDataState({ connection: { id: "missing", name: "未配置仓" }, hasCredentials: false });
assert.equal(missing.connection, "unconfigured");
assert.notEqual(missing.completenessLabel, "数据完整");

const health = summarizeDataHealth([complete, partial, missing]);
assert.equal(health.complete, false);
assert.equal(health.incompleteCount, 2);
assert.equal(health.failedCount, 1);
assert.equal(health.partialCount, 1);

console.log("[ok] mixed currencies are never added into one unlabeled amount");
console.log("[ok] truncated and unconfigured warehouses are not marked healthy");
console.log("[ok] overall health reflects the weakest warehouse dependency");

const rollup = createDashboardRollup("2026-06-10", "Asia/Shanghai");
const rows = [
  ["2026-06-09T16:00:00Z", 3, "A"], ["2026-06-09T15:59:59Z", 4, "B"],
  ["2026-06-04 08:00:00", 7, "A"], ["2026-06-03", 13, "A"],
  ["2026-05-12", 8, "B"], ["2026-05-11", 9, "B"], ["2026-03-13", 2, "B"],
  ["2026-03-12", 125, "A"], ["2026-06-11", 12, "A"], ["2026-02-30", 50, "A"],
  ["", 6, "B"], ["2026-06-10", null, "B"],
];
for (const [shippedAt, quantity, warehouseId] of rows) {
  rollup.add({ shippedAt, quantity, warehouseId, currency: "USD", salesAmount: 2 });
}
const agg = rollup.finish();
assert.equal(agg.lines90, 8);
assert.equal(agg.amounts.displayValue, 16);
assert.equal(agg.activity.daily.length, 30);
assert.equal(agg.activity.invalidDates, 2);
assert.deepEqual(agg.activity.daily.at(-1), { date: "2026-06-10", lines: 2, units: 3, unknownUnits: 1 });
assert.equal(agg.warehouse("A").day.units, 3);
assert.equal(agg.warehouse("A").week.units, 10);
assert.equal(agg.warehouse("A").month.units, 23);
assert.equal(agg.warehouse("B").month.units, 12);
assert.equal(agg.warehouse("B").day.unknownUnits, 1);
assert.equal(agg.warehouse("C").month.lines, 0);
assert.equal(summarizeDataHealth([]).complete, false);
const details = { movementDiagnostics: [{ warehouseId: "W", unmatchedSkus: ["SKU"], reason: "missing" }] };
const projected = compactDashboard(details);
assert.equal(projected.movementDiagnostics[0].reason, "missing");
assert.ok(!("unmatchedSkus" in projected.movementDiagnostics[0]));
assert.equal(details.movementDiagnostics[0].unmatchedSkus.length, 1);
console.log("[ok] business dates, 7/30/90 boundaries, missing quantities and compact summary");
assert.equal(buildWarehouseDataState({
  connection: { id: "empty" }, hasCredentials: true, inventoryResult: { ok: true },
  orderResult: { ok: true, orderApiTotal: 3, orderApiReadRows: 0 },
}).truncated, true);
