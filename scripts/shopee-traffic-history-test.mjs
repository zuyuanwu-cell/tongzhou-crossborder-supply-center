import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import initSqlJs from "sql.js";
import { initShopDailyReportStore } from "../server/shop-daily-report-db.js";
import { buildShopDailyReport, prepareShopDailyMetrics } from "../server/shop-daily-report.js";
import { shopDirectoryKey } from "../server/shop-directory.js";

assert.ok(!process.env.SUPPLY_STORAGE_CONFIG, "Run only against an isolated test DB");
const shop = { country: "印度尼西亚", platform: "Shopee", rawName: "History fixture", displayName: "History fixture" };
shop.key = shopDirectoryKey({ ...shop, rawShopName: shop.rawName });
const ref = { shopKey: shop.key, platform: "shopee", date: "2026-06-18" };
const bad = { impressions: -1000000, productClicks: -1000000 };
const prepared = prepareShopDailyMetrics([
  { ...ref, line: 1, impressions: 123, productClicks: 0 },
  { ...ref, line: 2, ...bad, visitors: 55 },
  { ...ref, line: 3, date: "2026-06-19", ...bad },
  { ...ref, line: 4, date: "2026-06-17", impressions: 0, productClicks: -1, orderCount: 2 },
], [shop]);
assert.equal(prepared.errors.length, 0);
assert.equal(prepared.warnings.length, 3);
assert.equal(prepared.rows.length, 2);
assert.deepEqual(prepared.rows[0].values, { impressions: 123, productClicks: 0, visitors: 55 });
assert.deepEqual(prepared.rows[1].values, { impressions: 0, orderCount: 2 });
const report = buildShopDailyReport({ shops: [shop], metrics: [{ ...ref, ...bad, visitors: 11, addToCart: 3 }] });
assert.equal(report.rows[0].productClicks, null);
assert.ok(report.rows[0].incompleteReasons.includes("missing_traffic"));
assert.equal(report.rows[0].impressions, null);
assert.equal(report.rows[0].visitRate, null);

const dir = mkdtempSync(join(tmpdir(), "shopee-placeholder-"));
try {
  const file = join(dir, "daily.sqlite");
  let store = await initShopDailyReportStore(file);
  const ziniao = { source: "ziniao" };
  const good = { payAmount: 99, orderCount: 3, impressions: 600, productClicks: 27, visitors: 90 };
  const daily = (date, values) => ({ ...ref, date, values });
  const original = Object.freeze({ ...bad, visitors: 111 });
  store.upsertMetrics([daily(ref.date, good)], ziniao);
  assert.equal(store.upsertMetrics([daily(ref.date, bad)], ziniao).written, 0);
  store.upsertMetrics([daily(ref.date, original)], ziniao);
  const on = date => store.listMetrics({ dateFrom: date, dateTo: date })[0];
  assert.deepEqual([on(ref.date).impressions, on(ref.date).productClicks, on(ref.date).visitors], [600, 27, 111]);
  store.upsertMetrics([daily("2026-06-17", { ...bad, payAmount: 123 })], ziniao);
  assert.deepEqual([on("2026-06-17").impressions, on("2026-06-17").productClicks, on("2026-06-17").payAmount], [null, null, 123]);
  store.upsertMetrics([daily("2026-06-16", { impressions: 0, productClicks: 0 })], ziniao);
  store.upsertMetrics([daily("2026-06-15", good)], { source: "import" });
  store.close();

  // Simulate an old client snapshot without bypassing the live writer.
  const SQL = await initSqlJs();
  const seed = new SQL.Database(readFileSync(file));
  seed.run("UPDATE shop_daily_metrics SET product_clicks=-1000000, impressions=-1000000 WHERE metric_date IN ('2026-06-18','2026-06-15')");
  writeFileSync(file, Buffer.from(seed.export()));
  seed.close();
  for (let attempt = 0; attempt < 2; attempt++) {
    store = await initShopDailyReportStore(file);
    const row = on(ref.date);
    assert.deepEqual([row.impressions, row.productClicks, row.payAmount, row.orderCount, row.visitors], [null, null, 99, 3, 111]);
    assert.deepEqual(row.fieldSources, { payAmount: "ziniao", orderCount: "ziniao", visitors: "ziniao" });
    assert.equal(on("2026-06-16").impressions, 0);
    assert.equal(on("2026-06-15").impressions, -1000000, "Never migrate a manual import");
    assert.equal(store.revision, attempt === 0 ? 1 : 0);
    store.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log("Shopee history traffic checks passed");
