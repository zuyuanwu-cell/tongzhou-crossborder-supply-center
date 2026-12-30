import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { businessDate, createRuJobs, readPolicy } from "../server/ru-report-jobs.js";
import { createRuReportStore } from "../server/ru-report-store.js";

const minute = 60000;
const today = "2026-12-03";
const from = "2026-11-27";
const base = Date.parse(today + "T03:00:00Z");
const actor = "operator";
const secret = "test-only-secret-never-persist";
const ozon = { scope: "scope-o", platform: "ozon", shopCode: "TZ-SHOP-0000000001", sellerId: "seller-1", version: 1 };
const wb = {
  scope: "scope-w",
  platform: "wb",
  shopCode: "TZ-SHOP-0000000002",
  sellerId: "seller-2",
  version: 1,
  tokenType: "basic",
};
const policy = readPolicy(
  JSON.stringify({
    [ozon.shopCode]: { platform: "ozon", sellerId: ozon.sellerId, currency: "RUB", traffic: true },
    [wb.shopCode]: { platform: "wb", sellerId: wb.sellerId },
    "TZ-SHOP-0000000003": { platform: "ozon", sellerId: "123", currency: "??" },
    "*": { platform: "ozon", sellerId: "anything" },
  }),
);
assert.equal(policy.size, 2);
assert.equal(readPolicy("").size, 0);
assert.equal(businessDate(Date.parse("2026-12-02T21:00:00Z")), today);
const range = (module, dateFrom = today, dateTo = today) => ({ module, dateFrom, dateTo });
const iso = (ts) => new Date(ts).toISOString();
const task = (link, request) => ({ actor, scope: link.scope, version: link.version, ...request });

async function until(condition, label) {
  for (let n = 0; n < 400; n++) {
    if (condition()) return;
    await wait(5);
  }
  assert.fail("等待超时：" + label);
}

// No live credentials, platform requests or production storage.
async function isolated(run) {
  const directory = mkdtempSync(join(tmpdir(), "ru-report-jobs-"));
  const path = join(directory, "test.sqlite");
  const store = createRuReportStore(path);
  try {
    const env = {
      ms: base,
      links: [ozon, wb],
      requests: [],
      async respond() {
        return { daily: [{ date: today, orderedAmount: 125 }] };
      },
    };
    const jobs = (autoActor) =>
      createRuJobs({
        policy,
        store,
        autoActor,
        clock: () => env.ms,
        getShops: async (id) => (id === actor ? env.links : []),
        credentials: (scope, version) =>
          env.links.some((s) => s.scope === scope && s.version === version)
            ? scope === ozon.scope
              ? { clientId: ozon.sellerId, apiKey: secret }
              : { token: secret }
            : null,
        fetchReport: async (options) => {
          await options.beforeRequest("simulated");
          env.requests.push([options.platform, options.module, options.dateFrom, options.dateTo]);
          return env.respond(options);
        },
      });
    await run(store, jobs, env);
    await wait(5); // drain the final queue wakeup
    assert.ok(!readFileSync(path).includes(secret), "SQLite 不应含报表凭据或平台错误原文");
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

// A 1-day job cannot suppress a wider catch-up. Old versions cannot block a replacement key.
await isolated(async (store) => {
  const add = (date, version) => store.enqueue([task({ ...ozon, version }, range("fbs", date))], iso(base));
  assert.equal(add(today, 1), 1);
  assert.equal(add(today, 1), 0);
  assert.equal(add(from, 1), 1);
  assert.equal(add("2026-11-29", 1), 0);
  assert.equal(add(today, 2), 1);
  const first = store.ready(base);
  store.update(first.id, "running", "处理中");
  store.close();
  store.recover();
  assert.equal(store.ready(base).id, first.id);
  assert.equal(store.ready(base).attempts, 1);
  assert.equal(store.ready(base, [ozon.scope]), undefined);
});

// Three identical replays and same-batch duplicates count once. Cross-period links stay scoped.
await isolated(async (store) => {
  function commit(link, module, date, result, time = base) {
    store.enqueue([task(link, range(module, date, date))], iso(time));
    const pending = store.ready(time);
    store.update(pending.id, "running", "处理中");
    try {
      store.commit(pending, result, iso(time));
    } catch (error) {
      store.update(pending.id, "failed", "拒绝覆盖", 0, iso(time));
      throw error;
    }
  }
  const order = { orderId: "A", postingNo: "P", date: from };
  for (let i = 0; i < 3; i++) commit(ozon, "fbs", from, { orders: [order, order] }, base + i);
  const refund = { id: "R", orderId: "A", date: today, kind: "return" };
  commit(ozon, "returns", today, { events: [refund] });
  commit(wb, "orders", from, { orders: [{ orderId: "A", date: from, basketId: "other-shop" }] });
  assert.deepEqual(store.read(ozon.scope, today, today, false), [refund, order]);
  assert.deepEqual(store.read(ozon.scope, from, from, false), [refund, order]);
  assert.equal(store.coverage(ozon.scope, from, today).length, 2);
  assert.throws(() => commit(ozon, "fbs", from, { orders: [] }), { code: "incomplete" });
  assert.throws(() => commit(ozon, "fbs", from, { orders: [order, { ...order, cancelled: true }] }), { code: "incomplete" });
  assert.deepEqual(store.read(ozon.scope, from, today, false), [refund, order]);
  assert.equal(store.status(ozon.scope, "fbs").lastSuccessAt, iso(base + 2));
});

await isolated(async (store, jobs, env) => {
  const service = jobs();
  const request = range("daily");
  for (const denied of [
    { ...ozon, sellerId: "wrong" },
    { ...ozon, platform: "wb" },
    { ...ozon, shopCode: "*" },
  ]) {
    assert.throws(() => service.queue(denied, actor, request), { status: 403 });
  }
  for (const invalid of [range("orders"), range("fbs", "2026-11-26"), range("fbs", today, "2026-12-04")]) {
    assert.throws(() => service.queue(ozon, actor, invalid), { status: 400 });
  }
  assert.equal(service.queue(ozon, actor, request), 1);
  assert.equal(service.queue(ozon, actor, request), 0);
  const state = () => store.status(ozon.scope, "daily");
  await until(() => state().state === "success", "首次日汇总");
  const baseline = store.read(ozon.scope, today, today, true);
  assert.equal(baseline[0].orderedAmount, 125);
  assert.equal(store.timer("next:" + ozon.scope + ":daily"), base + 61000);

  // Lose visibility or rotate the credential after the request leaves but before commit.
  for (const live of [[], [{ ...ozon, version: 2 }]]) {
    env.ms += 2 * minute;
    env.links = [ozon];
    env.respond = async ({ currency, traffic }) => {
      assert.equal(currency, "RUB");
      assert.equal(traffic, true);
      env.links = live;
      return { daily: [{ date: today, orderedAmount: 9999 }] };
    };
    assert.equal(service.queue(ozon, actor, request), 1);
    await until(() => state().state === "failed", "授权边界复核");
    assert.match(state().message, /已变化/);
    assert.deepEqual(store.read(ozon.scope, today, today, true), baseline);
    assert.equal(state().lastSuccessAt, iso(base));
  }
  env.ms += 2 * minute;
  service.queue(ozon, actor, request);
  await until(() => state().state === "failed", "旧凭据不得发起请求");
  assert.equal(env.requests.length, 3);
  env.links = [ozon];
  env.respond = async () => {
    throw Object.assign(new Error(secret), { code: "forbidden" });
  };
  service.queue(ozon, actor, request);
  await until(() => state().state === "failed", "拒绝访问保留旧数据");
  assert.match(state().message, /权限/);
  assert.deepEqual(store.read(ozon.scope, today, today, true), baseline);
});

await isolated(async (store, jobs, env) => {
  const service = jobs();
  const state = () => store.status(ozon.scope, "fbs");
  env.respond = async () => {
    throw Object.assign(new Error(secret), { code: "rate_limit" });
  };
  service.queue(ozon, actor, range("fbs"));
  for (const [index, delay] of [5, 30].entries()) {
    await until(
      () => env.requests.length === index + 1 && state().state === "queued" && state().message.includes("重试"),
      "限流退避",
    );
    assert.equal(env.requests.length, index + 1);
    assert.equal(store.ready(env.ms + delay * minute - 1), undefined);
    env.ms += delay * minute;
    assert.equal(store.ready(env.ms).attempts, index + 1);
    store.close();
    service.start(); // restart the pump under the advanced wall clock
  }
  await until(() => state().state === "failed", "重试次数上限");
  assert.equal(env.requests.length, 3);
  assert.equal(store.hasQueued(), false);
  assert.deepEqual(store.coverage(ozon.scope, today, today), []);
});

await isolated(async (store, jobs, env) => {
  const service = jobs();
  env.respond = async () => ({ orders: [] });
  const prior = "2026-12-02";
  assert.equal(service.queue(wb, actor, range("orders", prior)), 2);
  await until(() => store.status(wb.scope, "orders").message.includes("额度"), "WB 基础令牌按日分拆和限频");
  assert.equal(env.requests.length, 1);
  assert.equal(store.ready(base + 180 * minute - 1), undefined);
  env.ms += 180 * minute;
  service.start();
  await until(() => store.status(wb.scope, "orders").state === "success", "WB 第二日补采");
  assert.deepEqual(env.requests, [
    ["wb", "orders", today, today],
    ["wb", "orders", prior, prior],
  ]);
});

// A cross-period return can carry just an Ozon order number, with no ID or posting.
await isolated(async (store) => {
  const order = { postingNo: "PK-1", orderId: "123", orderNo: "RU-500", date: from };
  const returned = { id: "RET", kind: "return", orderNo: order.orderNo, date: today };
  for (const [date, module, data] of [
    [from, "fbs", { orders: [order] }],
    [today, "returns", { events: [returned] }],
  ]) {
    store.enqueue([task(ozon, range(module, date, date))], iso(base));
    store.commit(store.ready(base), data, iso(base));
  }
  assert.deepEqual(store.read(ozon.scope, today, today, false), [returned, order]);
  assert.deepEqual(store.read(ozon.scope, from, from, false), [returned, order]);
});

// Basic WB cannot fetch a second daily page within a single worker slot.
await isolated(async (store, jobs, env) => {
  env.respond = async ({ beforeRequest }) => {
    await beforeRequest("another page");
    return { daily: [] };
  };
  const service = jobs();
  service.queue(wb, actor, range("daily"));
  await until(() => store.status(wb.scope, "daily").state === "failed", "WB 基础令牌不可提交部分统计");
  assert.match(store.status(wb.scope, "daily").message, /完整商品分页/);
  assert.equal(store.hasQueued(), false);
  assert.equal(store.coverage(wb.scope, today, today).length, 0);
});

// A later successful date must not hide an earlier failure in a multi-day WB run.
await isolated(async (store) => {
  const start = (date) => {
    assert.equal(store.enqueue([task(wb, range("orders", date, date))], iso(base)), 1);
    return store.ready(base);
  };
  store.update(start(from).id, "failed", "需要补采", 0, iso(base));
  store.commit(start(today), { orders: [] }, iso(base + 1));
  assert.equal(store.status(wb.scope, "orders").state, "failed");
  assert.equal(store.status(wb.scope, "orders").dateFrom, from);
  assert.deepEqual([...store.failedDays(wb.scope, "orders", from, today)], [[from, "需要补采"]]);
  assert.equal(store.failedDays(wb.scope, "orders", today, today).size, 0);
  store.commit(start(from), { orders: [] }, iso(base + 2));
  assert.equal(store.status(wb.scope, "orders").state, "success");
  assert.equal(store.failedDays(wb.scope, "orders").size, 0);
});

await isolated(async (store, jobs, env) => {
  env.links = [ozon, { ...wb, sellerId: "changed" }];
  env.respond = async ({ module }) => (module === "daily" ? { daily: [] } : module === "returns" ? { events: [] } : { orders: [] });
  const scheduler = jobs(actor);
  env.ms = base - 1; // Moscow 05:59:59
  await scheduler.schedule();
  assert.equal(store.hasQueued(), false);
  env.ms = base;
  await Promise.all([scheduler.schedule(), scheduler.schedule()]);
  await until(() => store.coverage(ozon.scope, from, today).length === 28, "自动补采 7 日 × 4 模块");
  assert.ok(env.requests.every(([platform, , start, end]) => platform === "ozon" && start === from && end === today));
  store.close();
  await jobs(actor).schedule();
  assert.equal(store.hasQueued(), false);
  assert.equal(env.requests.length, 4);
});

console.log("俄区报表任务验收通过，覆盖白名单、幂等、跨期、撤权、限流、重启与定时补采");
