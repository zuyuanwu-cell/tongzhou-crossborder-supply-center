// Simulation only. The only writable resource is a separate rehearsal ledger.
import { deserialize, serialize } from "node:v8";
import { readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import initSqlJs from "sql.js";
import { existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { scopeOf } from "./shop-links.js";

const SQL = await initSqlJs();
const structuredClone = value => deserialize(serialize(value));
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const hour = 3600000;
const day = (t) => Math.floor((t + 8 * hour) / (24 * hour));
function check(condition, message, statusCode = 409) {
  if (!condition) throw Object.assign(new Error(message), { statusCode });
}
const initial = () => ({
  revision: 0,
  paused: true,
  baseline: 0,
  policy: { site: "", group: "", scenario: "restore", percent: 5, limit: 5, allow: "", exclude: "" },
  tickets: [],
  runs: [],
  stops: [],
});
const keys = (s) =>
  s
    .split(/[，,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
function policyOf(p) {
  check(
    p &&
      Object.keys(p).sort().join() === Object.keys(initial().policy).sort().join() &&
      ["site", "group", "allow", "exclude"].every((k) => typeof p[k] === "string" && p[k].length <= 4096) &&
      (!p.allow || keys(p.allow).length > 0) &&
      typeof p.site === "string" &&
      /^[A-Z]{2}$/.test(p.site) &&
      ["restore", "rebuild"].includes(p.scenario) &&
      [5, 20, 50, 100].includes(p.percent) &&
      Number.isInteger(p.limit) &&
      p.limit >= 1 &&
      p.limit <= 30,
    "请指定站点、模拟场景、比例和每日额度（1–30）。",
    400,
  );
  return p;
}
export function breakers(samples, runs, now, baseline, total) {
  const stops = [];
  const recent = samples.filter((s) => s.grade === "D" && s.last >= now - hour / 6);
  for (const node of new Set(recent.map((s) => s.nodeId))) {
    if (new Set(recent.filter((s) => s.nodeId === node).map((s) => s.key || s.id)).size >= 3)
      stops.push({ level: "节点", target: node, reason: "10 分钟内至少 3 家身份异常" });
  }
  const window = runs.filter((r) => r.at >= now - hour / 2);
  const failed = window.filter((r) => r.failed);
  for (const scenario of new Set(failed.map((r) => r.scenario))) {
    if (failed.filter((r) => r.scenario === scenario).length >= 3)
      stops.push({ level: "规则", target: scenario, reason: "30 分钟内同规则失败至少 3 次" });
  }
  if (window.length >= 20 && failed.length / window.length > 0.05)
    stops.push({ level: "平台", target: "shopee", reason: "30 分钟内失败率超过 5%" });
  if (baseline > 0 && total <= baseline * 0.8)
    stops.push({ level: "全局", target: "*", reason: "有效妙手目录较基准减少至少 20%" });
  if (window.some((r) => r.severe))
    stops.push({ level: "全局", target: "*", reason: "身份误配或权限边界异常" });
  return stops;
}
// A snapshot describes only the proposed environment mapping. No mutable business references.
export function reverse(run, current, version) {
  const safe = hash(current) === hash(run.after) && version === run.version;
  return { safe, result: safe ? structuredClone(run.before) : current };
}
function drill(kind, now) {
  const run = { before: { key: "" }, after: { key: "example" }, version: "v1" };
  const changed = kind === "manual";
  const events = Array.from({ length: kind === "rule" ? 3 : 1 }, () => ({
    at: now,
    failed: true,
    severe: kind === "severe",
    scenario: "restore",
  }));
  const alarms = breakers([], events, now, 100, kind === "directory" ? 75 : 100);
  const rollback = reverse(run, changed ? { key: "manual" } : run.after, run.version);
  return [
    alarms[0]?.reason || "单店复核失败",
    rollback.safe ? "已恢复模拟快照" : "检测到后续人工修改，拒绝覆盖",
  ].join(" · ");
}

function inspect(observer, input) {
  const samples = [];
  const { at: now, version } = observer.report(input, (s, info) => samples.push({ ...s, ...info }));
  const shops = new Map(input.shops.map((s) => [s.key, s]));
  const environments = input.nodes.flatMap((n) =>
    n.disabled
      ? []
      : n.stores
          .filter((e) => e.enabled)
          .map((e) => ({
            nodeId: n.id,
            online: n.online,
            scope: scopeOf(e.platform, e.site),
            storeId: e.storeId,
            key: e.shopKey || "",
            matched: e.matched,
          })),
  );
  const candidates = samples
    .filter((s) => s.grade === "A")
    .map((s) => {
      const [platform, site] = JSON.parse(s.scope);
      const shop = shops.get(s.key);
      const group = shop?.projectGroup || "";
      const links = input.links.filter((l) => l.scope === s.scope && l.key === s.key);
      const scenario = links.some((l) => l.storeId === s.storeId) ? "restore" : "rebuild";
      const live = environments.filter(
        (e) =>
          e.scope === s.scope &&
          (e.storeId === s.storeId || e.key === s.key || links.some((l) => l.storeId === e.storeId)),
      );
      const dest = live.find((e) => e.storeId === s.storeId && e.nodeId === s.nodeId);
      let block = "";
      if (platform !== "shopee" || !s.verified || !group || !shop?.miaoshouShopId)
        block = "缺少独立佐证或项目组";
      else if (now - s.last > 24 * hour) block = "核验已超过 24 小时";
      else if (!dest?.online) block = "等待目标节点在线并上报环境";
      else if (dest.key || dest.matched) block = "当前环境已有映射，不覆盖";
      else if (live.length !== 1) block = "旧环境仍启用或存在重复目标";
      const fingerprint = hash([
        version,
        s.signature,
        s.first,
        shop?.viewerIds,
        shop?.alias,
        shop?.projectGroupSource,
        links,
        live,
        input.journal.manual?.[s.key],
        input.settings.shopAssignments?.[s.key],
        input.settings.shopMiaoshouBindings?.[s.key],
      ]);
      return {
        id: s.id,
        title: s.title,
        key: s.key,
        nodeId: s.nodeId,
        site,
        group,
        storeId: s.storeId,
        scenario,
        block,
        last: s.last,
        count: s.count,
        version: fingerprint,
        bucket: parseInt(hash(s.key).slice(0, 8), 16) % 100,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  return {
    now,
    candidates,
    samples,
    total: input.erp.filter((e) => e.connectionStatus !== "invalid").length,
  };
}

function simulate(state, view, cmd) {
  const { now, candidates, samples, total } = view;
  const action = cmd?.action;
  if (cmd)
    check(
      Object.keys(cmd).every((k) =>
        [
          "action",
          "revision",
          ...(action === "save"
            ? ["policy"]
            : action === "drill"
              ? ["kind"]
              : ["rollback", "mismatch"].includes(action)
                ? ["ref"]
                : []),
        ].includes(k),
      ),
      "不接受额外的执行参数。",
      400,
    );
  const p = state.policy;
  const live = breakers(samples, state.runs, now, state.baseline, total);
  const stops = [...new Map([...state.stops, ...live].map((s) => [s.level + s.target, s])).values()];
  const used = state.runs.filter((r) => !r.failed && day(r.at) === day(now));
  const tickets = new Map(state.tickets.map((t) => [t.id, t]));
  const rows = candidates.map((c) => {
    const t = tickets.get(c.id);
    let reason = c.block;
    if (!reason) {
      if (state.paused) reason = "演练已暂停";
      else if (
        stops.some(
          (s) =>
            s.level === "全局" ||
            s.level === "平台" ||
            (s.level === "节点" && s.target === c.nodeId) ||
            (s.level === "规则" && s.target === c.scenario),
        )
      )
        reason = "触发熔断";
      else if (c.site !== p.site || c.scenario !== p.scenario || (p.group && c.group !== p.group))
        reason = "不在策略范围";
      else if (keys(p.exclude).includes(c.key)) reason = "排除名单";
      else if (keys(p.allow).length && !keys(p.allow).includes(c.key)) reason = "不在白名单";
      else if (c.bucket >= p.percent) reason = "未命中固定灰度分组";
      else if (used.length >= p.limit || used.some((r) => r.key === c.key))
        reason = "今日额度已用或本店已模拟";
      else if (state.runs.some((r) => r.id === c.id && !r.rolled)) reason = "已有模拟映射";
    }
    const eligible = !reason;
    if (!reason && t && (t.version !== c.version || now - t.at > 48 * hour))
      reason = "身份或版本变化，请重新生成计划";
    else if (!reason && t && (c.last <= t.at || c.count <= t.count)) reason = "等待下一次独立核验";
    return { ...c, eligible, reason, ready: !reason && !!t };
  });
  if (!cmd)
    return {
      mode: "simulation",
      revision: state.revision,
      paused: state.paused,
      policy: p,
      baseline: state.baseline,
      total,
      used: used.length,
      stops,
      rows,
      observed: samples.length,
      blocked: samples.filter((s) => s.grade === "D").length,
      pending: state.tickets.length,
      invalid: state.tickets.filter(
        (t) => !rows.some((c) => c.id === t.id && c.version === t.version) || now - t.at > 48 * hour,
      ).length,
      runs: state.runs.filter((r, i) => i < 30 || !r.rolled),
    };
  check(cmd.revision === state.revision, "模拟状态已变化，请刷新。");
  state.stops = stops;
  const invalidate = () => {
    state.tickets = [];
  };
  if (action === "pause") {
    state.paused = true;
    invalidate();
    return "紧急暂停模拟，已撤销待核验计划";
  }
  if (action === "save") {
    state.policy = policyOf(cmd.policy);
    state.paused = true;
    invalidate();
    return "保存灰度策略，保持暂停";
  }
  if (action === "resume") {
    policyOf(p);
    check(!live.length && total > 0, "当前仍有异常或目录为空，不能恢复。");
    state.paused = false;
    state.baseline = Math.max(total, state.baseline);
    state.stops = [];
    invalidate();
    return "恢复模拟，重新观察";
  }
  if (action === "drill") {
    check(["manual", "severe", "directory", "rule", "failure"].includes(cmd.kind), "未知故障类型", 400);
    return "独立故障演练 · " + drill(cmd.kind, now);
  }
  if (["rollback", "mismatch"].includes(action)) {
    const run = state.runs.find((r) => r.ref === cmd.ref && !r.rolled);
    check(run, "模拟记录不存在或已回滚。");
    if (action === "mismatch") {
      state.paused = true;
      invalidate();
      state.stops.push({ level: "全局", target: "*", reason: "模拟严重误配，需人工恢复" });
    }
    const current = candidates.find((c) => c.id === run.id && !c.block);
    const result = reverse(run, run.shadow, current?.version);
    if (!result.safe) {
      state.paused = true;
      invalidate();
      return "版本变化，拒绝模拟回滚并暂停 · " + run.ref;
    }
    run.shadow = result.result;
    run.rolled = true;
    return (action === "mismatch" ? "误配演练，已全局暂停并自动模拟回滚 · " : "模拟回滚完成 · ") + run.ref;
  }
  check(["plan", "run"].includes(action), "只支持模拟操作。", 400);
  check(!state.paused, "请先恢复模拟。");
  if (action === "plan") {
    state.tickets = rows
      .filter((c) => c.eligible)
      .slice(0, Math.max(0, p.limit - used.length))
      .map((c) => ({ id: c.id, version: c.version, count: c.count, at: now, scenario: c.scenario }));
    return "生成计划，等待新核验 · " + state.tickets.length + " 家";
  }
  let done = 0,
    failed = 0;
  for (const t of state.tickets) {
    const alarms = breakers([], state.runs, now, state.baseline, total);
    if (alarms.some((a) => a.level !== "规则" || a.target === t.scenario)) break;
    const c = rows.find((c) => c.id === t.id);
    if (!c || c.version !== t.version || now - t.at > 48 * hour) {
      state.runs.unshift({
        id: t.id,
        scenario: t.scenario,
        at: now,
        failed: true,
        rolled: true,
        ref: hash([t, now]).slice(0, 12),
      });
      failed++;
      tickets.delete(t.id);
      continue;
    }
    if (!c.ready || done + used.length >= p.limit) continue;
    const before = { node: c.nodeId, store: c.storeId, key: "" };
    const after = { ...before, key: c.key };
    state.runs.unshift({
      id: c.id,
      at: now,
      scenario: c.scenario,
      key: c.key,
      title: c.title,
      version: c.version,
      ref: hash([t, now]).slice(0, 12),
      before,
      after,
      shadow: structuredClone(after),
      rolled: false,
    });
    tickets.delete(t.id);
    done++;
  }
  state.tickets = [...tickets.values()];
  state.stops = [
    ...new Map(
      [...stops, ...breakers([], state.runs, now, state.baseline, total)].map((s) => [s.level + s.target, s]),
    ).values(),
  ];
  return "二次核验 · 模拟恢复 " + done + " 家，拦截失效计划 " + failed + " 家";
}

export function createShopSafety(path) {
  return (observer, input, cmd, actor) => {
    const view = inspect(observer, input);
    if (!cmd && (!existsSync(path) || !statSync(path).size))
      return { ...simulate(initial(), view), audit: [] };
    const db = new SQL.Database(existsSync(path) ? readFileSync(path) : undefined);
    function query(sql) {
      const [result] = db.exec(sql);
      return result ? result.values.map(row => Object.fromEntries(result.columns.map((name, i) => [name, row[i]]))) : [];
    }
    try {
      if (cmd)
        db.exec(
          "BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS simulation(id INTEGER PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS audit(rev INTEGER PRIMARY KEY,at INTEGER,actor TEXT,message TEXT,detail TEXT)",
        );
      const raw = query("SELECT data FROM simulation WHERE id=1")[0];
      const state = raw ? JSON.parse(raw.data) : initial();
      if (cmd) {
        const message = simulate(state, view, cmd);
        state.revision++;
        db.run("INSERT OR REPLACE INTO simulation VALUES(1,?)", [JSON.stringify(state)]);
        db.run("INSERT INTO audit VALUES(?,?,?,?,?)", [
          state.revision,
          view.now,
          actor,
          message,
          JSON.stringify(cmd),
        ]);
        db.exec("COMMIT");
        // The API has a single writer. Persist only completed simulations, never on reads.
        const temp = path + "." + randomBytes(10).toString("hex") + ".tmp";
        try {
          writeFileSync(temp, db.export(), { flag: "wx", mode: 0o600 });
          renameSync(temp, path);
        } finally {
          rmSync(temp, { force: true });
        }
      }
      return {
        ...simulate(state, view),
        audit: query("SELECT rev,at,actor,message FROM audit ORDER BY rev DESC LIMIT 30"),
      };
    } finally {
      db.close();
    }
  };
}
