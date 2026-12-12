import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMonthlyValuation, compareValuations, initMonthlyValuationStore, valuationMonthBoundary } from "../server/monthly-inventory-value.js";
import { createMonthlyValuationReport, exportMonthlyValuation } from "../server/monthly-inventory-value-report.js";
import { resolveDailyOpening } from "../server/opening-inventory-snapshot.js";

const date = (value) => new Date(value + "+08:00");
const warehouses = [
  { id: "id-1", label: "印尼仓", country: "印度尼西亚" },
  { id: "ml-1", label: "马来仓", country: "马来西亚" },
];
const options = warehouses.map((row) => ({ value: row.id, label: row.label, country: row.country }));
const row = (sku, availableQty, extras = {}) => ({ sku, availableQty, lockedQty: 0, inTransitQty: 0, waitInQty: 0, faultyQty: 0, temporaryQty: 0, ...extras });
const capture = (at, rows) => ({ capturedAt: date(at).toISOString(), rows });
const cost = (unitCostCny, extras = {}) => ({ unitCostCny, costBasis: "effective_dated_manual_cost", costEffectiveDate: "2026-01-01", ...extras });
const lookup = (sku, day) => sku === "ABC" ? cost(day.endsWith("31") ? 4 : 5) : cost(3);

const previous = buildMonthlyValuation({
  month: "2026-10", warehouses, now: date("2026-12-12T09:00:00"), ledgerRows: [],
  captures: new Map([
    ["id-1", capture("2026-11-01T02:00:00", [row("abc", 8, { lockedQty: 2, productName: "原品名" }), row("GONE", 2)])],
    ["ml-1", capture("2026-11-01T02:00:00", [])],
  ]),
  costFor: ({ sku }, day) => lookup(sku, day),
});
const current = buildMonthlyValuation({
  month: "2026-11", warehouses, now: date("2026-12-12T09:00:00"), ledgerRows: [],
  captures: new Map([
    ["id-1", capture("2026-12-01T02:01:00", [row("abc", 8, { lockedQty: 4, inTransitQty: 2, productName: "新名称" }), row("NEW", 5)])],
    ["ml-1", capture("2026-12-01T02:03:00", [])],
  ]),
  costFor: ({ sku }, day) => lookup(sku, day),
});
assert.equal(valuationMonthBoundary("2026-12").date, "2027-01-01");
assert.equal(valuationMonthBoundary("2026-11").basis, "earliest_retained");
assert.equal(valuationMonthBoundary("2026-12").basis, "formal");
const legacyRows = [{ warehouseId: "id-1", ...row("ABC", 4) }];
const legacy = resolveDailyOpening("2026-12-01", ["id-1"], { snapshots: [
  { date: "2026-12-01", ...capture("2026-12-01T18:00:00", legacyRows.map((item) => ({ ...item, availableQty: 9 }))) },
  { date: "2026-12-01", ...capture("2026-12-01T02:01:00", legacyRows) },
] });
assert.equal(legacy.get("id-1").rows[0].availableQty, 4);
// An unavailable warehouse never silently implies zero inventory.
const missing = buildMonthlyValuation({
  month: "2026-11", warehouses, captures: new Map(), now: date("2026-12-12T09:00:00"), ledgerRows: [],
  costFor: () => cost(1),
});
assert.equal(compareValuations(missing.rows, previous.rows, missing.warehouses, previous.warehouses)[0].endQty, null);
const estimated = buildMonthlyValuation({
  month: "2026-11", warehouses, now: date("2026-12-12T09:00:00"), ledgerRows: [],
  captures: new Map([["id-1", capture("2026-12-01T02:01:00", [row("A", 10)])]]),
  costFor: () => cost(2, { costBasis: "current_direct_price" }),
});
assert.equal(estimated.rows[0].reliability, "estimated");
assert.equal(estimated.warehouses[0].valueCents, null);
assert.equal(estimated.warehouses[0].confirmedCents, null);
assert.equal(estimated.warehouses[0].estimatedCents, 2000);
assert.equal(estimated.warehouses[1].onHandQty, null);

const temp = mkdtempSync(join(tmpdir(), "monthly-value-test-"));
try {
  const dbFile = join(temp, "monthly.sqlite");
  const store = await initMonthlyValuationStore(dbFile);
  const monthA = store.save(previous);
  const monthB = store.save(current, { previousId: monthA.id });
  assert.equal(store.save(current, { previousId: monthA.id }).id, monthB.id);
  assert.equal(store.confirm(monthB.id, "财务", "2026-12-09T02:30:00.000Z", "user-finance").confirmedById, "user-finance");
  assert.equal(store.confirm(store.save(estimated, { previousId: monthA.id, reason: "测试缺覆盖" }).id, "财务", "2026-12-09T02:30:00.000Z"), null);
  assert.equal(store.preferred("2026-11").id, monthB.id);
  const report = createMonthlyValuationReport(await initMonthlyValuationStore(dbFile));
  const params = { nowMonth: "2026-12", month: "2026-11", options, skus: [] };
  const summary = report.read(params);
  assert.equal(summary.version.status, "confirmed");
  assert.equal(summary.currentTotal.valueCents, 7500);
  assert.equal(summary.previousTotal.valueCents, 4600);
  assert.equal(summary.changeCents, 2900);
  assert.equal(summary.quantityCents, 1700);
  assert.equal(summary.priceCents, 1200);
  assert.equal(summary.rows.find((item) => item.sku === "GONE").endValue, 0);
  assert.equal(report.read({ ...params, skus: ["ABC"] }).rows.length, 1);
  assert.equal(report.read({ ...params, keyword: "新名称" }).changeCents, 2000);
  assert.equal(report.read({ ...params, previousVersionId: "bad-version" }), null);
  assert.equal(report.read({ ...params, month: "2026-12" }).inProgress, true);
  assert.equal(report.trend(params).length, 12);
  const bytes = await exportMonthlyValuation(summary);
  assert.equal(Buffer.from(bytes).readUInt32LE(), 0x04034b50);
  assert.equal(store.warehouses().length, 2);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log("Monthly inventory valuation tests passed.");
