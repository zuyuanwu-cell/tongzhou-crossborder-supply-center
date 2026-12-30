import { setTimeout as sleep } from "node:timers/promises";
import { dateSpan } from "./ru-report-store.js";
import { fetchRuReport } from "./ru-report-client.js";

const day = 86400000;
const minute = 60000;
export const businessDate = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
export const shift = (date, days) => new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
export const modules = (platform) =>
  platform === "ozon" ? ["daily", "fbs", "fbo", "returns"] : ["daily", "orders", "sales"];
const messages = {
  unauthorized: "平台授权无效或已过期，请核验卖家授权。",
  forbidden: "该报表没有读取权限，请核对订阅和授权范围。",
  rate_limit: "平台限流，请稍后补采。",
  unavailable: "平台暂时不可用。",
  incomplete: "平台返回不完整或记录冲突，保留上次数据。",
  wb_page_limit: "WB 基础令牌无法在本轮读取完整商品分页，已保留上次数据。请核对令牌类型及平台额度。",
  invalid: "报表参数或响应不符合预期。",
  stale: "授权、档案或操作权限已变化，任务已停止。",
};
export class ReportProblem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function checkPeriod(from, to, today, maxDays) {
  const valid = (d) =>
    typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && shift(d, 0) === d;
  if (!valid(from) || !valid(to) || from > to || to > today || from < shift(to, 1 - maxDays))
    throw new ReportProblem("日期范围不正确，每次最多选择 " + maxDays + " 天，不含未来日期。");
}
export function readPolicy(value) {
  // No wildcard, no default seller, no credentials from the browser.
  const rules = new Map();
  if (!value) return rules;
  try {
    for (const [code, rule] of Object.entries(JSON.parse(value))) {
      if (
        !/^TZ-SHOP-[0-9A-F]{10}$/.test(code) ||
        !["ozon", "wb"].includes(rule?.platform) ||
        typeof rule.sellerId !== "string" ||
        !rule.sellerId.trim() ||
        (rule.currency && !/^[A-Z]{3}$/.test(rule.currency))
      )
        continue;
      rules.set(code, {
        platform: rule.platform,
        sellerId: rule.sellerId,
        currency: rule.currency || "",
        traffic: rule.traffic === true,
      });
    }
  } catch {
    console.error("[ru-reports] 未启用采集，请检查试点配置格式。");
    rules.clear();
  }
  return rules;
}
function interval(link, module) {
  if (link.platform === "ozon") return module === "daily" ? 61000 : 1000;
  if (link.tokenType === "basic") return { orders: 180, sales: 120, daily: 30 }[module] * minute;
  return module === "daily" ? 21000 : 61000;
}

export function createRuJobs({
  store,
  policy,
  autoActor,
  getShops,
  credentials,
  fetchReport = fetchRuReport,
  clock = Date.now,
}) {
  const enabled = (link) => {
    const rule = policy.get(link.shopCode);
    return !!rule && rule.platform === link.platform && rule.sellerId === link.sellerId;
  };
  const today = () => businessDate(clock());
  const now = () => new Date(clock()).toISOString();
  function tasks(link, actor, request) {
    if (!enabled(link)) throw new ReportProblem("该档案和卖家尚未启用报表采集。", 403);
    const { module, dateFrom, dateTo } = request;
    const parts = modules(link.platform);
    if (module !== "all" && !parts.includes(module)) throw new ReportProblem("请选择有效的报表类型。");
    checkPeriod(dateFrom, dateTo, today(), 7);
    if (dateFrom < shift(today(), -89)) throw new ReportProblem("仅支持补采最近 90 天。");
    if (link.platform === "wb" && ["daily", "all"].includes(module) && dateFrom < shift(today(), -6))
      throw new ReportProblem("WB 经营数据试点限最近 7 天，请缩短日期范围。");
    const base = { actor, scope: link.scope, version: link.version };
    return parts
      .filter((p) => module === "all" || p === module)
      .flatMap((part) =>
        link.platform === "wb"
          ? dateSpan(dateFrom, dateTo)
              .reverse()
              .map((date) => ({ ...base, module: part, dateFrom: date, dateTo: date }))
          : [{ ...base, module: part, dateFrom, dateTo }],
      );
  }
  const stale = () => {
    throw Object.assign(new Error("任务已失效"), { code: "stale" });
  };
  const fence = async (task) => {
    const link = (await getShops(task.actor)).find((s) => s.scope === task.scope && s.version === task.version);
    if (!link || !enabled(link)) stale();
    return link;
  };
  const busy = new Set();
  let pendingTimer;
  let pumping = false;
  // A task may outlive the HTTP request. Verify live account + seller + binding again
  // after any rate-limit wait and just before the transaction.
  async function execute(task) {
    const throttle = "next:" + task.scope + ":" + task.module;
    try {
      const link = await fence(task);
      const rule = policy.get(link.shopCode);
      const keys = credentials(task.scope, task.version);
      if (!keys) stale();
      const beforeRequest = async () => {
        const wait = store.timer(throttle) - clock();
        if (wait > 65000 && link.platform === "wb" && link.tokenType === "basic" && task.module === "daily") {
          throw Object.assign(new Error("WB 商品分页受限"), { code: "wb_page_limit" });
        }
        if (wait > 65000) throw Object.assign(new Error("等待平台额度"), { code: "rate_limit" });
        if (wait > 0) await sleep(wait);
        await fence(task);
        if (task.module === "daily" && link.platform === "ozon") {
          const quota = "analytics:" + task.scope + ":" + today();
          const used = store.timer(quota);
          if (used >= 50) throw Object.assign(new Error("当日额度用尽"), { code: "rate_limit" });
          store.setTimer(quota, used + 1);
        }
        store.setTimer(throttle, clock() + interval(link, task.module));
      };
      const result = await fetchReport({
        ...keys,
        platform: link.platform,
        module: task.module,
        dateFrom: task.dateFrom,
        dateTo: task.dateTo,
        currency: rule.currency,
        traffic: rule.traffic,
        beforeRequest,
      });
      await fence(task);
      store.commit(task, result, now());
    } catch (error) {
      const code = error instanceof ReportProblem ? "stale" : error?.code;
      const safe = Object.hasOwn(messages, code) ? messages[code] : "核对任务失败，请检查配置或数据。";
      if (["rate_limit", "unavailable"].includes(code) && task.attempts < 2) {
        const at = Math.max(store.timer(throttle), clock() + minute * (task.attempts ? 30 : 5));
        if (code === "rate_limit") store.setTimer(throttle, at);
        store.update(task.id, "queued", safe + " 等待重试。", at);
      } else store.update(task.id, "failed", safe, 0, now());
    }
  }
  function wake(delay = 0) {
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(pump, delay);
    pendingTimer.unref();
  }
  function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (busy.size < 3) {
        const task = store.ready(clock(), [...busy]);
        if (!task) {
          if (store.hasQueued()) wake(10000);
          return;
        }
        const throttle = "next:" + task.scope + ":" + task.module;
        const ready = store.timer(throttle);
        if (ready > clock()) {
          store.update(task.id, "queued", "等待该店铺的采集额度。", Math.max(ready, clock() + 1000));
          continue;
        }
        store.update(task.id, "running", "正在读取平台数据。");
        busy.add(task.scope);
        void execute(task)
          .catch(() => console.error("[ru-reports] 无法保存任务状态。"))
          .finally(() => {
            busy.delete(task.scope);
            wake();
          });
      }
    } catch {
      console.error("[ru-reports] 无法读取报表队列。");
    } finally {
      pumping = false;
    }
  }
  let scheduling = false;
  async function schedule() {
    if (scheduling || !autoActor || !policy.size) return;
    scheduling = true;
    try {
      const current = today();
      const value = Date.parse(current);
      if (store.timer("auto") >= value || (clock() + 3 * 3600000) % day < 6 * 3600000) return;
      const links = await getShops(autoActor);
      const batch = links.filter(enabled).flatMap((link) =>
        tasks(link, autoActor, {
          module: "all",
          dateFrom: shift(current, -6),
          dateTo: current,
        }),
      );
      if (batch.length) {
        store.enqueue(batch, now(), value);
        wake();
      }
    } finally {
      scheduling = false;
    }
  }
  function start() {
    if (!policy.size) return;
    try {
      store.recover();
      wake();
    } catch {
      console.error("[ru-reports] 队列恢复失败。");
    }
    if (autoActor) {
      const run = () =>
        schedule().catch(() => console.error("[ru-reports] 暂停自动采集，请检查操作者和试点配置。"));
      setInterval(run, 15 * minute).unref();
      run();
    }
  }
  function queue(link, actor, request) {
    const queued = store.enqueue(tasks(link, actor, request), now());
    if (queued) wake();
    return queued;
  }
  return { queue, start, enabled, today, schedule };
}
