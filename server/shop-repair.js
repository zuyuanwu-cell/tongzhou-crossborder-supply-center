import { createHash, randomUUID } from "node:crypto";
import { scopeOf } from "./shop-links.js";

const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const norm = (v) =>
  String(v ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const names = (values) => [...new Set(values.map(norm).filter(Boolean))].sort();
const scope = (p, c) =>
  p && c && /^[A-Z]{2}$/.test(JSON.parse(scopeOf(p, c))[1]) && norm(p) !== "unknown" ? scopeOf(p, c) : "";
const fail = (statusCode, message) => {
  throw Object.assign(new Error(message), { statusCode });
};
const conflict = () => fail(409, "推荐依据、目标占用或绑定状态已变化，本批未写入。请刷新后重新核对。");
const group = (m, k, v) => {
  if (!m.has(k)) m.set(k, []);
  m.get(k).push(v);
};
const sourceId = (kind, key) => hash([kind, key]);
const overlap = (a, b) => a.find((x) => b.includes(x));
const title = (r) => r.name + " · " + r.code;

export function repairPlan({ rows, erp, nodes, links, settings, journal = {} }) {
  const events = journal.events || [],
    latest = new Map(),
    proposals = [],
    byScope = new Map(),
    erpByScope = new Map(),
    claimed = new Map(),
    envs = new Map(),
    prior = new Map();
  for (const e of events) if (!latest.has(e.source)) latest.set(e.source, e);
  for (const l of links) {
    group(prior, l.key, l);
    if (l.erpId) group(claimed, l.erpId, l.key);
  }

  for (const r of rows) {
    for (const id of [r.manualId, r.erpId].filter(Boolean)) group(claimed, id, r.key);
    const s = scope(r.platform, r.country);
    if (!s) continue;
    group(byScope, s, { ...r, aliases: names([r.name, ...r.names, r.erpName]) });
  }
  const counts = new Map();
  for (const e of erp) {
    if (!e.shopId) continue;
    const id = String(e.shopId);
    counts.set(id, (counts.get(id) || 0) + 1);
    const s = scope(e.platform, e.site || e.siteName);
    if (!s || e.connectionStatus === "invalid") continue;
    group(erpByScope, s, {
      id,
      name: e.platformShopName || e.shopNick || id,
      aliases: names([e.shopNick, e.platformShopName]),
    });
  }
  function add(kind, source, subject, target, key, level, reasons, scope, extra = {}) {
    const item = {
      kind,
      source,
      subject,
      target,
      key,
      level,
      reasons,
      scope: JSON.parse(scope).join(" · "),
      ...extra,
    };
    proposals.push(item);
  }
  for (const [s, list] of byScope) {
    const current = list.filter((r) => r.status !== "history");
    const historical = list.filter((r) => r.status === "history");
    const targets = erpByScope.get(s) || [];
    const historyByName = new Map();
    for (const h of historical) for (const n of h.aliases) group(historyByName, n, h);
    for (const [n, histories] of historyByName)
      if (histories.length > 1) {
        const [first, ...rest] = histories;
        add(
          "history",
          sourceId("archive", [s, n]),
          title(first),
          rest.map(title).join("、"),
          first.key,
          "线索",
          ["多份历史档案重名 · " + n, ...rest.map((h) => h.key), "不自动合并"],
          s,
        );
      }
    for (const r of current) {
      const old = r.aliases.filter((n) => n !== norm(r.name));
      const past = (prior.get(r.key) || []).filter((l) => l.scope === s);
      const source = sourceId("erp", r.key);
      const base = title(r);
      const evidence = [...new Set(past.map((l) => l.erpId).filter(Boolean))].sort();
      if (old.length)
        add(
          "rename",
          sourceId("rename", r.key),
          old.join("、"),
          base,
          r.key,
          "线索",
          ["同一 Key 有多个名称，可能是改名或别名"],
          s,
        );
      for (const h of historical) {
        const same = overlap(r.aliases, h.aliases);
        const shared = [r.erpId, r.manualId, ...evidence]
          .filter(Boolean)
          .find((id) => id === h.manualId || (prior.get(h.key) || []).some((l) => l.erpId === id));
        if (shared || same)
          add(
            "history",
            sourceId("history", [h.key, r.key]),
            title(h) + " · " + h.key,
            base,
            r.key,
            "线索",
            [
              shared ? "共用历史妙手 ID " + shared : "历史名称重合 · " + same,
              "不同 Key，仅人工比对，保留两份档案",
            ],
            s,
          );
      }
      if (r.status !== "pending" || settings.shopMiaoshouBindings?.[r.key]) continue;
      const hits = targets.filter((t) => evidence.includes(t.id) || overlap(r.aliases, t.aliases));
      for (const t of hits) {
        const exact = overlap(r.aliases, t.aliases);
        const verified = evidence.includes(t.id);
        const reasons = [
          verified && "曾成功采集的妙手 ID 一致",
          exact && (exact === norm(r.name) ? "当前名称" : "曾用名或别名") + "精确一致 · " + exact,
        ].filter(Boolean);
        const blocked =
          hits.length > 1 || counts.get(t.id) > 1
            ? "存在多个候选或重复 ID"
            : evidence.some((id) => id !== t.id)
              ? "与历史采集 ID 冲突"
              : (claimed.get(t.id) || []).some((k) => k !== r.key)
                ? "该 ID 已关联其他档案"
                : list.some((other) => other.key !== r.key && overlap(other.aliases, t.aliases))
                  ? "其他档案也有此名称"
                  : "";
        if (blocked) reasons.push(blocked);
        add(
          "erp",
          source,
          base,
          t.name + " · " + t.id,
          r.key,
          blocked ? "线索" : verified || exact === norm(r.name) ? "高" : "中",
          reasons,
          s,
          { targetId: t.id, aliases: t.aliases },
        );
      }
      if (!hits.length) {
        const near = targets.filter((t) =>
          t.aliases.some((a) =>
            r.aliases.some((n) => Math.min(a.length, n.length) >= 4 && (a.includes(n) || n.includes(a))),
          ),
        );
        for (const t of near.slice(0, 3))
          add(
            "erp",
            source,
            base,
            t.name + " · " + t.id,
            r.key,
            "线索",
            ["名称部分重合，缺少唯一身份依据"],
            s,
          );
      }
    }
  }
  for (const n of nodes)
    if (!n.disabled)
      for (const store of n.stores) {
        const s = scope(store.platform, store.site);
        if (s && store.enabled && store.storeId) group(envs, JSON.stringify([s, store.storeId]), store);
      }
  for (const [k, stores] of envs) {
    const [s, id] = JSON.parse(k),
      source = sourceId("purple", k);
    if (stores.some((st) => st.shopKey || st.matched) || journal.environments?.[k]) continue;
    const labels = names(stores.flatMap((st) => [st.storeName, st.shopName]));
    const known = links.filter((l) => l.scope === s && l.storeId === id);
    const candidates = (byScope.get(s) || []).filter(
      (r) => known.some((l) => l.key === r.key) || overlap(labels, r.aliases),
    );
    for (const r of candidates) {
      const exact = overlap(labels, r.aliases);
      const reasons = [
        known.some((l) => l.key === r.key) && "原紫鸟环境曾成功上传",
        exact && "店名或曾用名精确一致 · " + exact,
      ].filter(Boolean);
      const blocked =
        candidates.length !== 1 ||
        known.some((l) => l.key !== r.key) ||
        !exact ||
        ["stale", "history", "excluded"].includes(r.status) ||
        (r.erpId && !erpByScope.get(s)?.some((e) => e.id === r.erpId)) ||
        stores.some((st) => !overlap(names([st.storeName, st.shopName]), r.aliases));
      if (blocked) reasons.push("目录、环境或绑定证据不足");
      add(
        "purple",
        source,
        stores[0].storeName + " · " + id,
        title(r),
        r.key,
        blocked ? "线索" : known.length ? "高" : "中",
        reasons,
        s,
        { env: k, aliases: labels.filter((l) => r.aliases.includes(l)) },
      );
    }
  }
  for (const i of proposals) {
    i.signature = hash(i);
    i.id = hash([i.signature, latest.get(i.source)?.id, journal.manual?.[i.key]]);
  }
  proposals.sort((a, b) => ["高", "中", "线索"].indexOf(a.level) - ["高", "中", "线索"].indexOf(b.level));
  const options = new Map(proposals.filter((i) => i.level !== "线索").map((i) => [i.id, i]));
  const history = events.map((e) => {
    const { id, at, actor, action, subject, target, key, source, kind } = e;
    const item = { id, at, actor, action, subject, target, key, kind, batch: e.batch };
    if (latest.get(source) !== e || (kind === "erp" && e.manual !== journal.manual?.[key])) return item;
    if (action === "undo") {
      if (proposals.some((i) => i.signature === e.signature && i.level !== "线索")) item.next = "restore";
    } else {
      const value = kind === "erp" ? settings.shopMiaoshouBindings?.[key] : journal.environments?.[e.env];
      if (hash(value || null) === hash(e.value)) item.next = "undo";
    }
    return item;
  });
  return {
    proposals,
    history,
    apply(command, actor) {
      const { action, ids } = command || {};
      if (
        !["confirm", "undo", "restore"].includes(action) ||
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 100 ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => typeof id !== "string")
      )
        fail(400, "请选择 1 至 100 条不同的关联记录。");
      const batch = randomUUID(),
        at = new Date().toISOString();
      const managed = { ...journal.managed },
        bindings = { ...settings.shopMiaoshouBindings },
        environments = { ...journal.environments },
        changes = [],
        seen = new Set();
      for (const id of ids) {
        let item = options.get(id);
        if (action !== "confirm") {
          const e = events.find((e) => e.id === id);
          if (!e || !history.some((h) => h.id === id && h.next === action)) conflict();
          item = action === "undo" ? e : proposals.find((i) => i.signature === e.signature);
        }
        if (!item || seen.has(item.source)) conflict();
        seen.add(item.source);
        const { source, key, kind, env, subject, target, signature } = item;
        let value = null;
        if (kind === "erp") {
          if (action === "undo") delete managed[key];
          else managed[key] = true;
          if (action === "undo") delete bindings[key];
          else value = bindings[key] = { miaoshouShopId: item.targetId, updatedAt: at, updatedBy: actor };
        } else {
          if (action === "undo") delete environments[env];
          else value = environments[env] = { key, aliases: item.aliases };
        }
        changes.push({
          id: randomUUID(),
          batch,
          at,
          actor,
          action,
          source,
          key,
          kind,
          env,
          subject,
          target,
          signature,
          value,
          manual: journal.manual?.[key],
        });
      }
      return {
        settings: { ...settings, shopMiaoshouBindings: bindings, updatedAt: at },
        journal: { ...journal, managed, environments, events: [...changes, ...events] },
        changes,
      };
    },
  };
}
