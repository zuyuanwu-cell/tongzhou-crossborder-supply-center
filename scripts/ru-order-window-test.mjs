import assert from "node:assert/strict";
import { selfIds } from "../server/ru-warehouse-scope.js";
import { planRussianOrders, retryRussianOrderRead, reviewProgress } from "../server/ru-order-window.js";
import { selectWarehouseOrderSnapshot } from "../server/order-cache-policy.js";
import { withTransientRetry } from "../server/transient-retry.js";
import { syncYunWmsOrdersRange } from "../server/wms-adapters.js";

const ru = { id: selfIds[1], providerId: "yunwms_ru", warehouseCode: "DD001",
  baseUrl: "https://example.invalid", credentials: { appKey: "fixture", token: "fixture" } };
const job = { incremental: true, reason: "scheduled_incremental", createdAt: "2026-12-20T06:00:00+08:00" };
for (const patch of [{ id: selfIds[0] }, { id: "client" }, { businessScope: "customer" },
  { status: "已停用" }, { providerId: "sea_wms" }]) assert.equal(planRussianOrders({ ...ru, ...patch }, job), null);
assert.equal(planRussianOrders(ru, { ...job, incremental: false }), null);
assert.equal(planRussianOrders(ru, { ...job, reason: "manual" }), null);

const previous = { reviewedThrough: "2026-12-18" };
const plan = planRussianOrders(ru, job, previous);
const dates = (p) => p.chunks.map(c => c.from);
assert.deepEqual(dates(plan), Array.from({ length: 8 }, (_, i) => "2026-12-" + (i + 13)));
assert.ok(plan.chunks.every(c => c.from === c.to));
const run = (createdAt, cursor) => planRussianOrders(ru, { ...job, createdAt }, cursor);
assert.deepEqual(dates(run("2026-12-20T05:59:59+08:00", previous)), ["2026-12-19", "2026-12-20"]);
assert.deepEqual(dates(run("2026-12-20T04:59:59+08:00", previous)), ["2026-12-18", "2026-12-19"]);
assert.equal(run("2027-01-01T06:00:00+08:00").chunks[0].from, "2026-12-25");
assert.equal(run("2028-03-01T06:00:00+08:00").reviewThrough, "2028-02-29");
const failed = reviewProgress(previous, plan, false, Date.parse(job.createdAt));
assert.equal(failed.reviewedThrough, "2026-12-18");
const short = run("2026-12-20T06:15:00+08:00", failed);
assert.deepEqual(dates(short), ["2026-12-19", "2026-12-20"]);
assert.deepEqual(reviewProgress(failed, short, true), failed);
assert.equal(run("2026-12-20T06:30:00+08:00", failed).reviewThrough, "2026-12-19");
const published = reviewProgress(failed, plan, true);
assert.deepEqual(published, { reviewedThrough: "2026-12-19" });
assert.deepEqual(dates(run("2026-12-20T22:00:00+08:00", JSON.parse(JSON.stringify(published)))), dates(short));

const cached = ["18", "19", "20"].map(d => ({ orderNo: d, shippedAt: "2026-12-" + d }));
const params = { cachedWarehouseOrders: cached, result: { orders: [cached[2]] },
  mergeWindow: { dateFrom: short.chunks[0].from, dateTo: short.chunks[1].to } };
assert.deepEqual(selectWarehouseOrderSnapshot({ ...params, publishable: false }).orders, cached);
assert.deepEqual(selectWarehouseOrderSnapshot({ ...params, publishable: true }).orders, [cached[0], cached[2]]);

for (const e of [Object.assign(new Error("This operation was aborted"), { name: "AbortError" }), new Error("HTTP 403"),
  Object.assign(new Error("timeout"), { code: "sync_access_changed" }),
  new TypeError("fetch failed", { cause: { code: "CERT_HAS_EXPIRED" } })]) assert.equal(retryRussianOrderRead(e), false);
assert.equal(retryRussianOrderRead(new Error("WMS request failed 503")), true);
assert.equal(retryRussianOrderRead(new TypeError("fetch failed", { cause: { code: "UND_ERR_SOCKET" } })), true);
const prior = globalThis.fetch;
const delays = [];
try {
  process.env.WMS_REQUEST_TIMEOUT_MS = "1010";
  process.env.WMS_ORDER_MAX_PAGES = "1";
  const response = nextPage => ({ ok: true, text: async () => "<response>" + JSON.stringify({ ask:"Success", data:[], nextPage }) + "</response>" });
  const read = () => syncYunWmsOrdersRange(ru, "2026-12-19", "2026-12-19");
  let calls = 0;
  globalThis.fetch = async (_, { body, signal }) => {
    calls++;
    assert.match(body, /getOrderList/);
    assert.match(body, /2026-12-19 23:59:59/);
    if (calls === 1) return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    if (calls === 2) throw new TypeError("fetch failed");
    return response(false);
  };
  const retry = { attempts: 3, delayMs: 1500, shouldRetry: retryRussianOrderRead, sleep: ms => delays.push(ms) };
  assert.equal((await withTransientRetry(read, retry)).ok, true);
  assert.deepEqual(delays, [1500, 3000]);
  assert.equal(calls, 3);
  globalThis.fetch = async () => response(true);
  await assert.rejects(withTransientRetry(read, retry), /未完整读取/);
  assert.equal(delays.length, 2);
  calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError("fetch failed"); };
  await assert.rejects(withTransientRetry(read, retry), /fetch failed/);
  assert.equal(calls, 3);
} finally {
  globalThis.fetch = prior;
}
console.log("RU2 scheduled orders: timezone, isolation, complete snapshots, pagination, retry and backoff passed");
