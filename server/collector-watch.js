// Independent reader. Only the API writes collector-center and quality snapshots.
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import http from "node:http";
import https from "node:https";
import { recentCollectorOutage } from "./collector-center.js";

const minute = 60000;
const localDay = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
const age = (now, date) => now - (Date.parse(date) || 0);
const clean = text => String(text || "").replace(/[<>\r\n@]/g, " ").slice(0, 80);
export function assess(node, quality, now, apiOk = true) {
  const issues = {};
  const date = localDay(now);
  const local = new Date(now + 8 * 3600000);
  const time = 60 * local.getUTCHours() + local.getUTCMinutes();
  const status = node?.status || {};
  const run = status.currentRun;
  const health = status.health || {};
  const rows = (quality?.lastEvaluation?.rows || []).filter(row => row.watched);
  const stale = !rows.length || age(now, quality?.lastCycle?.at) > 45 * minute;
  const stores = (status.stores || []).filter(s => s.enabled && /shopee/i.test(s.platform));
  const names = new Map(stores.filter(s => s.matched && s.shopKey).map(s => [s.shopKey, clean(s.storeName)]));
  const yesterday = localDay(now - 86400000);
  const coverage = { date: yesterday, expected: names.size, complete: 0, pending: 0, missing: 0, history: 0, unknownHistory: 0, attention: [], stale };
  const blockers = [];
  const reason = { login: "重新登录", manual_verification: "安全验证", device: "绑定设备", preopened: "窗口已保留，使用完毕后请关闭该店窗口", browser_session: "页面连接失败", bridge: "紫鸟连接失败" };
  for (const store of stores) {
    if (!store.matched || !store.shopKey) blockers.push(clean(store.storeName) + " · 核对绑定");
    else if (store.failureCategory === "preopened") blockers.push(clean(store.storeName) + " · " + reason.preopened);
    else if (["failed","partial"].includes(store.lastStatus) && ["login","manual_verification","device"].includes(store.failureCategory))
      blockers.push(clean(store.storeName) + " · " + reason[store.failureCategory]);
  }
  for (const [key, name] of names) {
    const row = rows.find(r => r.shopKey === key);
    const cell = row?.cells?.[yesterday];
    if (["verified","ok","warning"].includes(cell?.status)) coverage.complete++;
    else {
      if (cell?.status === "pending") coverage.pending++;
      else coverage.missing++;
      const store = stores.find(s => s.shopKey === key);
      coverage.attention.push(name + " · " + (reason[store.failureCategory] || clean(cell?.issues?.[0]?.message) || "待检查"));
    }
    for (const d of row?.dates || []) {
      if (d >= yesterday || !["missing","error","incomplete","pending"].includes(row.cells[d]?.status)) continue;
      if (d < row.firstKnown && !row.cells[d]?.confirmedDay) coverage.unknownHistory++;
      else coverage.history++;
    }
  }
  coverage.blockers = blockers;
  coverage.handover = (quality?.lastEvaluation?.manual || []).filter(m => m.code === "handover").map(m => clean(m.shopName));
  if (!apiOk) issues.api = "中台健康检查失败，请检查 API 服务";
  if (stale) issues.quality = "数据巡检已超过45分钟未成功，请检查后台调度";
  if (!node || node.disabled) issues.node = "主采集节点不存在或已停用，请核对节点配置";
  else if (age(now, node.lastSeenAt) >= 3 * minute) issues.node = "超过3分钟无心跳，请检查云电脑网络和同舟智数";
  else {
    if (["down", "missing", "login"].includes(health.bridge) || (!health.bridge && health.ziniaoCli === false))
      issues.bridge = "紫鸟不可用，请检查客户端和登录状态";
    if (/达到上限|守护进程异常/.test(health.recovery || "")) issues.guardian = "守护进程需要人工检查";
    if (status.managed && age(now, health.checkedAt) > 4 * minute) issues.probe = "紫鸟连接检测已停止";
    const until = run?.phase === "rate_limit" ? Date.parse(run.waitUntil) : NaN;
    const waiting = until > now && until <= now + 6 * 3600000;
    const lastProgress = Math.max(Date.parse(run?.progressedAt || run?.startedAt) || 0, until <= now ? until : 0);
    if (run && !waiting && now - lastProgress >= 10 * minute)
      issues.stall = "已超过10分钟无采集进展，当前阶段 " + clean(run.phase || run.progress);
    if (health.uploadPendingSince && age(now, health.uploadPendingSince) >= 10 * minute)
      issues.upload = "日报等待上传超过10分钟，请检查连接和写入结果";
    if (node.schedule?.enabled && node.schedule.times?.includes("14:30") && time >= 880 &&
      !(health.scheduledAt && localDay(Date.parse(health.scheduledAt) || 0) === date) &&
      !node.runs?.some(r => r.trigger === "schedule" && localDay(Date.parse(r.startedAt) || 0) === date) && coverage.complete < coverage.expected)
      issues.schedule = "14:30 定时采集未启动，请检查任务队列";
    if (health.resources?.state === "paused" && !issues.bridge) {
      const r=health.resources;
      const elapsed=Math.max(0,Math.floor((now-r.pausedSince)/minute));
      issues.paused = "电脑负载高，已暂停新开店铺 " + elapsed + " 分钟，CPU " + r.cpu + "%，内存 " + r.memory + "%。负载稳定后自动继续。";
    } else if (health.nodeFailure && !issues.bridge && age(now, health.nodeFailure.at) < 30 * minute)
      issues.paused = "采集暂停，请检查 " + clean(health.nodeFailure.stage);
    const outage = recentCollectorOutage(node, now);
    if (outage && !issues.bridge && !issues.paused) issues.paused = outage.message;
    if (health.recovery && !issues.guardian && age(now, String(health.recovery).split(" ")[0]) < 30 * minute)
      issues.restart = "自动恢复记录 " + clean(health.recovery);
    if (blockers.length) issues.manual = "待人工处理 " + blockers.length + " 家\n" + blockers.slice(0, 12).join("\n");
    if (!names.size) issues.binding = "没有可用的 Shopee 店铺绑定";
  }
  return { issues, coverage, date, summaryDue: time >= 1080 };
}

export function advance(state, report, now) {
  const { issues, coverage: c, date, summaryDue } = report;
  state.open ||= {};
  state.queue ||= [];
  state.events ||= [];
  state.coverage = c;
  state.checkedAt = new Date(now).toISOString();
  const footer = "\n[打开采集中心](https://gyl.tongzhoukuajing.com/#collectors)";
  const enqueue = (key, kind, title, note) => {
    const content = "**" + title + "**\n" + clean(state.name) + " · Shopee\n" + note + footer;
    state.queue.push({ key, kind, content, at: now, attempts: 0, next: now });
  };
  for (const [key, note] of Object.entries(issues)) {
    const prev = state.open[key];
    if (prev) prev.note = note;
    if (!prev) {
      state.open[key] = { since: now, next: now + 30 * minute, note };
      enqueue(key, "open", "采集异常", note);
    } else if (now >= prev.next) {
      prev.next = now + 120 * minute;
      if (!state.queue.some(item => item.key === key)) enqueue(key, "reminder", "采集异常持续 " + Math.floor((now - prev.since) / minute) + " 分钟", note);
    }
  }
  for (const [key, prev] of Object.entries(state.open)) {
    if (key in issues || (issues.node && !["api","quality"].includes(key))) continue;
    delete state.open[key];
    enqueue(key, "recovered", "采集异常已解除", prev.note.split("\n")[0] + "\n持续 " + Math.ceil((now - prev.since)/minute) + " 分钟，数据补齐情况请查看日报");
  }
  if (summaryDue && state.summaryDate !== date) {
    const note = [c.date + " 应采 " + c.expected + " 家，完整 " + c.complete + " 家（" + (100 * c.complete / Math.max(1,c.expected)).toFixed(1) +
      "%），等待出数 " + c.pending + "，缺失或异常 " + c.missing, "历史缺口 " + c.history + " 个店铺日，绑定期待核 " + c.unknownHistory,
      c.stale ? "巡检数据已过期，请复核" : "", ...c.attention.slice(0, 12)].filter(Boolean).join("\n");
    enqueue("daily", "daily", "Shopee 采集日报", note);
    state.summaryDate = date;
  }
  return state;
}

function request(url, payload) {
  return new Promise((resolve, reject) => {
    const transport = url.startsWith("https:") ? https : http;
    const req = transport.request(url, { method: payload ? "POST" : "GET", headers: {"Content-Type":"application/json"} }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", piece => { body += piece; });
      res.on("end", () => {
        try {
          const data = JSON.parse(body);
          if (res.statusCode !== 200 || (payload ? Number(data.errcode) !== 0 : data.ok !== true)) throw new Error();
          resolve(true);
        } catch { reject(new Error("响应未确认")); }
      });
    });
    const timer = setTimeout(() => req.destroy(new Error("超时")), 10000);
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end(payload ? JSON.stringify(payload) : undefined);
  });
}

export function applyNotificationPolicy(state, cfg, now) {
  // Never replay events generated while muted, including undelivered attempts.
  state.notify = cfg.notify === true && Boolean(cfg.robotId && cfg.robotName);
  if (state.notify) return true;
  for (const item of state.queue.splice(0)) {
    state.events.unshift({ key: item.key, kind: item.kind, at: new Date(item.at || now).toISOString(),
      muted: true, ok: false, message: item.content.slice(0, 420) });
  }
  state.events.length = Math.min(100, state.events.length);
  return false;
}

export async function deliver(state, send, now, save) {
  const failed = new Set();
  for (const item of state.queue.slice()) {
    if (failed.has(item.key)) continue;
    if (item.next > now) { failed.add(item.key); continue; }
    let ok = false;
    try { await send(item.content); ok = true; } catch {
      failed.add(item.key);
      item.attempts++;
      item.next = now + minute * Math.min(15, 2 ** (item.attempts - 1));
    }
    if (ok) state.queue.splice(state.queue.indexOf(item), 1);
    state.events.unshift({ key: item.key, kind: item.kind, at: new Date(now).toISOString(), ok, message: item.content.slice(0, 420) });
    state.events.length = Math.min(100, state.events.length);
    save();
  }
}

async function monitor() {
  const dir = resolve(process.env.CACHE_DIR || ".cache");
  const read = name => JSON.parse(readFileSync(resolve(dir, name + ".json"), "utf8"));
  read("collector-watch");
  const file = resolve(dir, "collector-incidents.json");
  const state = existsSync(file) ? read("collector-incidents") : {};
  const save = () => {
    writeFileSync(file + ".tmp", JSON.stringify(state), { mode: 0o600 });
    renameSync(file + ".tmp", file);
  };
  async function tick() {
    const apiOk = await request("http://127.0.0.1:8787/api/health").catch(() => false);
    state.failures = apiOk ? 0 : (state.failures || 0) + 1;
    const cfg = read("collector-watch");
    const node = read("collector-center").nodes[cfg.primaryNodeId];
    state.name = node?.alias || "主采集节点";
    const now = Date.now();
    const report = assess(node, read("collector-quality/quality"), now, state.failures < 2);
    advance(state, report, now);
    const enabled = applyNotificationPolicy(state, cfg, now);
    save();
    if (!enabled) return;
    const robot = read("wecom-notifications").robots.find(r => r.enabled && r.id === cfg.robotId && r.name === cfg.robotName);
    await deliver(state, content => {
      const live = read("collector-watch");
      if (live.notify !== true || live.robotId !== cfg.robotId || !robot?.webhookUrl) throw new Error("未绑定");
      while (Buffer.byteLength(content) > 3900) content = content.slice(0, -30);
      return request(robot.webhookUrl, { msgtype: "markdown", markdown: { content } });
    }, now, save);
  }
  async function loop() {
    try { await tick(); } catch { console.error("采集监控读取失败，请检查配置和快照"); }
    setTimeout(loop, 30000);
  }
  await loop();
}
if (process.env.TZ_COLLECTOR_WATCH === "1" || (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)) {
  monitor().catch(() => { console.error("采集监控启动失败"); process.exitCode = 1; });
}
