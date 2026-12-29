// Shadow evaluation only. No binding, repair, daily report or task writer is imported here.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { scopeOf } from "./shop-links.js";
import { issuesFor } from "./shop-governance.js";
import { repairPlan } from "./shop-repair.js";

const HOUR = 3600000,
  retention = 14 * 24 * HOUR;
const digest = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const norm = (v) =>
  String(v ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const environment = (scope, id) => digest([scope, String(id).trim()]);
const version = "6.1.1";
const conflicts = {
  scope: "平台或站点不符",
  identity: "页面身份异常",
  changed_id: "已验证的平台 ID 改变",
  conflict: "身份指向多个档案",
  inactive: "档案或绑定已失效",
  ambiguous_erp: "妙手名称存在多个候选",
  erp_conflict: "妙手 ID 占用或冲突",
  label_conflict: "紫鸟名称指向其他店铺",
};
const context = (r) =>
  digest([
    r.key,
    r.platform,
    r.country,
    r.rawName,
    r.ownerId,
    r.ownerName,
    r.projectGroup,
    r.miaoshouShopId,
    r.miaoshouMatchSource,
    r.miaoshouBindingStale,
  ]);

function corroborated(shop, scope, erp) {
  const name = norm(shop?.rawName);
  if (!name || !shop.miaoshouShopId) return false;
  const hits = erp.filter(
    (e) =>
      e.connectionStatus !== "invalid" &&
      scopeOf(e.platform, e.country || e.site || e.siteName) === scope &&
      [e.platformShopName, e.shopNick].some((n) => norm(n) === name),
  );
  return (
    hits.length === 1 &&
    String(hits[0].shopId) === shop.miaoshouShopId &&
    erp.filter((e) => String(e.shopId) === shop.miaoshouShopId).length === 1
  );
}

// Observe existing authenticated preflights. Refreshing a report never counts as a sample.
export function createShopObserver(path, clock = Date.now) {
  let cache;
  function load() {
    if (cache) return cache;
    const data = existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : { version, latest: {}, events: [] };
    if (data.version !== version || !data.latest || !Array.isArray(data.events))
      throw Error("观察记录格式异常");
    return (cache = data);
  }
  function capture(nodeId, probe, result, shops, erp = []) {
    const storeId = String(probe?.storeId || "").trim();
    if (!storeId || storeId.length > 80) return;
    const now = clock(),
      old = load(),
      scope = scopeOf(probe.platform, probe.site);
    if (scope.length > 80) return;
    const id = environment(scope, storeId),
      prev = old.latest[id];
    const shop = shops.find((s) => s.key === result.shopKey);
    const key = shop?.key || "",
      reason = result.reason;
    const page = result.link?.pageId ? digest(result.link.pageId) : "";
    const facts = {
      id,
      scope,
      storeId,
      nodeId,
      key,
      reason,
      page,
      context: shop ? context(shop) : "",
      verified:
        !!probe.region &&
        !!result.link?.erpId &&
        result.link.erpId === shop?.miaoshouShopId &&
        corroborated(shop, scope, erp),
      provisional: !!result.provisional,
    };
    const signature = digest(facts);
    const same = prev?.signature === signature && now >= prev.last && now - prev.last <= 48 * HOUR;
    if (same && now - prev.last < HOUR) return;
    const sample = {
      ...facts,
      signature,
      first: same ? prev.first : now,
      last: now,
      count: key ? (same ? prev.count + 1 : 1) : 0,
    };
    const latest = Object.fromEntries(
      Object.entries(old.latest).filter(([, s]) => s.last >= now - retention),
    );
    latest[id] = sample;
    const events = [
      { last: now, reason, matched: !!key },
      ...old.events.filter((s) => s.last >= now - retention),
    ].slice(0, 10000);
    const next = { version, latest, events };
    writeFileSync(path + ".tmp", JSON.stringify(next), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    cache = next;
  }
  function report(input, inspect) {
    const now = clock(),
      state = load();
    const samples = Object.values(state.latest).filter((s) => s.last >= now - retention);
    const daily = new Map();
    for (const e of state.events) {
      if (e.last < now - retention) continue;
      const date = new Date(e.last + 8 * HOUR).toISOString().slice(0, 10);
      if (!daily.has(date)) daily.set(date, { date, samples: 0, resolved: 0, conflicts: 0 });
      const day = daily.get(date);
      day.samples++;
      if (e.matched) day.resolved++;
      if (conflicts[e.reason]) day.conflicts++;
    }
    return {
      mode: "observe",
      version,
      at: now,
      daily: [...daily.values()],
      items: evaluate({ ...input, samples, now, inspect }),
    };
  }
  return { capture, report };
}

function evaluate({ rows, shops, links, nodes, erp, settings, journal, samples, now, inspect }) {
  const items = [];
  const profiles = new Map(shops.map((s) => [s.key, s]));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const invalidErp = new Set(
    erp.filter((e) => e.connectionStatus === "invalid").map((e) => String(e.shopId)),
  );
  const issues = issuesFor({ rows, nodes, invalidErp }, {});
  const blocked = new Map();
  for (const issue of issues)
    if (["duplicate", "stale", "migration"].includes(issue.type))
      for (const key of issue.keys) blocked.set(key, issue.reason);
  const plans = repairPlan({
    rows: rows.map((r) => ({ ...r, code: r.key })),
    erp,
    nodes,
    settings,
    links,
    journal,
  }).proposals;
  const active = new Set(samples.map((s) => s.id));
  const envKeys = new Map();
  for (const n of nodes)
    if (!n.disabled)
      for (const s of n.stores)
        if (s.enabled && s.shopKey) {
          const id = environment(scopeOf(s.platform, s.site), s.storeId);
          if (!envKeys.has(id)) envKeys.set(id, new Set());
          envKeys.get(id).add(s.shopKey);
        }
  function add(title, key, source, grade, evidence, reasons, sample) {
    const points = evidence.reduce((sum, e) => sum + e.points, 0);
    const risk = grade === "D" ? 100 : Math.max(grade === "A" ? 0 : grade === "B" ? 25 : 50, 100 - points);
    if (sample) inspect?.(sample, { grade, risk, title, reasons });
    items.push({
      title,
      key,
      source,
      grade,
      risk,
      evidence,
      reasons,
      count: sample?.count || 0,
      first: sample?.first,
      last: sample?.last,
    });
  }
  for (const s of samples) {
    const shop = profiles.get(s.key);
    const [platform, site] = JSON.parse(s.scope);
    const title = shop?.displayName || shop?.rawName || s.storeId;
    const source = [platform, site, "紫鸟 " + s.storeId, nodeById.get(s.nodeId)?.name || "已移除节点"].join(
      " · ",
    );
    const hard = [],
      evidence = [],
      notes = [];
    const link = links.filter((l) => l.scope === s.scope && l.key === s.key);
    const matchId =
      platform === "shopee" &&
      s.reason === "platform_id" &&
      s.page &&
      link.some((l) => l.pageId && digest(l.pageId) === s.page);
    const target = shop?.miaoshouShopId;
    const targets = target ? erp.filter((e) => String(e.shopId) === target) : [];
    const verifiedErp =
      target &&
      targets.length === 1 &&
      !invalidErp.has(target) &&
      scopeOf(targets[0].platform, targets[0].site || targets[0].siteName) === s.scope;
    if (conflicts[s.reason]) hard.push(conflicts[s.reason]);
    if (s.key && !shop) hard.push("原 Key 已不在订单目录");
    if (blocked.has(s.key)) hard.push(blocked.get(s.key));
    const approval = journal.environments?.[JSON.stringify([s.scope, s.storeId])];
    const protectedChoice =
      s.provisional || shop?.miaoshouMatchSource === "manual" || approval || journal.managed?.[s.key];
    if (approval && approval.key !== s.key) hard.push("与已确认的紫鸟关联不一致");
    if (s.last > now || s.first > s.last) hard.push("核验时间异常");
    if (shop) {
      if (context(shop) !== s.context) hard.push("核验后店名、组织归属或绑定变化");
      if (scopeOf(shop.platform, shop.country) !== s.scope) hard.push("平台或国家不一致");
      if (shop.miaoshouMatchSource === "manual_none" || shop.miaoshouBindingStale)
        hard.push("明确排除或绑定失效");
      if (target && !verifiedErp) hard.push("妙手记录不唯一、失效或站点不符");
      if (protectedChoice) notes.push("保护人工决定，禁止自动替换");
      if (
        link.some((l) => l.pageId && digest(l.pageId) !== s.page) ||
        links.some(
          (l) =>
            l.scope === s.scope &&
            l.key !== s.key &&
            (l.storeId === s.storeId ||
              (l.pageId && digest(l.pageId) === s.page) ||
              (target && l.erpId === target)),
        ) ||
        link.some((l) => l.erpId && target && l.erpId !== target)
      )
        hard.push("历史标识与当前目标冲突");
    }
    if ([...(envKeys.get(s.id) || [])].some((k) => s.key && k !== s.key)) hard.push("心跳目标不一致");
    if (!nodeById.has(s.nodeId) || nodeById.get(s.nodeId).disabled) hard.push("节点已移除或停用");
    if (
      s.key &&
      samples.some(
        (other) =>
          other.id !== s.id &&
          other.scope === s.scope &&
          (other.key === s.key || (s.page && other.page === s.page)),
      )
    )
      hard.push("多个紫鸟环境同时指向同一身份，需核对迁移");
    if (matchId) evidence.push({ name: "本次平台店铺 ID 与已验证历史一致", points: 60 });
    else if (s.reason === "page") evidence.push({ name: "页面店名匹配，仅作辅助", points: 10 });
    if (verifiedErp && link.some((l) => l.erpId === target))
      evidence.push({ name: "妙手目录及历史 ID 一致", points: 20 });
    if (link.some((l) => l.storeId === s.storeId)) evidence.push({ name: "紫鸟环境已验证", points: 5 });
    const complete = s.count >= 3 && s.last - s.first >= 24 * HOUR;
    const strong =
      matchId &&
      s.verified &&
      corroborated(shop, s.scope, erp) &&
      verifiedErp &&
      link.some((l) => l.erpId === target) &&
      !s.provisional;
    if (now - s.last > 48 * HOUR) notes.push("样本超过 48 小时，需重新核验");
    if (!strong) notes.push("缺少稳定平台 ID 或独立妙手佐证");
    if (!complete) notes.push("需连续 3 次且跨度至少 24 小时");
    const grade = hard.length
      ? "D"
      : protectedChoice || now - s.last > 48 * HOUR
        ? "C"
        : strong && complete
          ? "A"
          : s.key && (!complete || strong)
            ? "B"
            : s.reason === "missing"
              ? "B"
              : "C";
    add(
      title,
      s.key,
      source,
      grade,
      evidence,
      [...new Set([...hard, ...notes, ...(grade === "A" ? ["模拟复用已验证身份，不执行写入"] : [])])],
      s,
    );
  }
  const covered = new Set();
  for (const p of plans) {
    if (p.kind === "purple" && p.env && active.has(environment(...JSON.parse(p.env)))) continue;
    const archive = ["rename", "history"].includes(p.kind);
    const stop =
      blocked.get(p.key) ||
      (!archive && p.level === "线索" && p.kind === "erp" && p.targetId ? "身份或候选冲突" : null);
    const reasons = [...p.reasons, stop || "目录线索不代替卖家页面核验"];
    add(
      p.subject + " → " + p.target,
      p.key,
      p.scope +
        " · " +
        { purple: "紫鸟候选", erp: "妙手候选", history: "历史档案", rename: "改名线索" }[p.kind],
      stop ? "D" : "C",
      p.level === "线索" ? [] : [{ name: "目录候选（同源证据只计一次）", points: p.level === "高" ? 20 : 8 }],
      reasons,
    );
    if (p.kind === "erp") covered.add(p.key);
  }
  for (const i of issues) {
    if (i.type === "missing" && i.keys.length === 1 && covered.has(i.keys[0])) continue;
    add(
      i.title,
      i.keys.join("、"),
      "治理核验",
      i.type === "missing" ? "B" : "D",
      [],
      [i.reason, ...i.details],
    );
  }
  for (const r of rows)
    if (r.status === "excluded") add(r.name, r.key, "人工设置", "D", [], ["已明确不关联妙手，保留原设置"]);
  return items.sort((a, b) => b.risk - a.risk);
}
