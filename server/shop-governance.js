import { scopeOf } from "./shop-links.js";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { normalizedCountryKey } from "./performance-analytics.js";

const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const norm = (value) =>
  String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const fail = (statusCode, message) => {
  throw Object.assign(new Error(message), { statusCode });
};
const label = (n) => n.name + " (" + n.id + ")";
function group(groups, key, value) {
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(value);
}

// Heartbeats are observations, not authority to redirect uploads or change ownership.
export function issuesFor({ rows, nodes, invalidErp }, uploads) {
  const issues = new Map(),
    shops = new Map(rows.map((r) => [r.key, r])),
    names = new Map(),
    erps = new Map(),
    devices = new Map(),
    environments = new Map();
  function add(type, subject, title, reason, details, keys = [], evidence = null) {
    const id = hash([type, subject]);
    // Offline/online is transient. A new node, target, disablement or upload transition is not.
    const facts = [title, reason, type === "migration" ? [] : details, keys, evidence];
    const fingerprint = hash(facts);
    const env = subject[0] === "env" && subject.length === 5 && subject[2] && subject[3] && subject[4]
      ? JSON.stringify([scopeOf(subject[2], subject[3]), subject[4]]) : undefined;
    issues.set(id, { id, type, title, reason, details, keys, fingerprint, env });
  }
  for (const row of rows) {
    const { name, key, code, erpId, manualId, platform, country, status } = row;
    const info = [code, key, [platform, country, row.project, row.owner].filter(Boolean).join(" · ")].filter(
      Boolean,
    );
    if (status === "pending") add("missing", ["shop", key], name, "中台档案未匹配妙手", info, [key]);
    if (
      status === "stale" ||
      (status !== "excluded" && (invalidErp.has(manualId) || invalidErp.has(erpId))) ||
      (status === "history" && manualId)
    )
      add(
        "stale",
        ["erp", key],
        name,
        status === "history" ? "人工绑定的 Key 已退出订单目录" : "妙手绑定失效或授权异常",
        [...info, manualId && "人工 ID " + manualId, erpId && "目录 ID " + erpId].filter(Boolean),
        [key],
      );
    if (platform && country && name && name !== key)
      group(
        names,
        JSON.stringify([
          norm(platform).replace(/^tiktok ?shop$/, "tiktok"),
          normalizedCountryKey(country),
          norm(name),
        ]),
        row,
      );
    for (const id of new Set([erpId, manualId].filter(Boolean))) group(erps, String(id), row);
  }
  for (const [map, kind] of [
    [names, "同平台同站点重名"],
    [erps, "共用妙手 ID"],
  ]) {
    for (const [key, items] of map) {
      if (items.length < 2) continue;
      items.sort((a, b) => a.key.localeCompare(b.key));
      add(
        "duplicate",
        [kind, key],
        map === names ? items[0].name : "妙手 " + key,
        kind,
        items.map((r) =>
          [r.name, r.code, r.key, r.status === "history" ? "历史档案" : r.project]
            .filter(Boolean)
            .join(" · "),
        ),
        items.map((r) => r.key),
        items.map((r) => [r.erpId, r.manualId, r.status]),
      );
    }
  }
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    if (n.disabled) continue;
    for (const s of n.stores) {
      if (!s.enabled) continue;
      const subject = ["env", n.id, s.platform, s.site, s.storeId];
      const description = [label(n), s.platform, s.site, "紫鸟 " + s.storeId].filter(Boolean);
      if (!s.shopKey || !s.matched) {
        add(
          "missing",
          subject,
          s.storeName || s.storeId,
          "紫鸟环境未确认中台 Key",
          [...description, s.shopKey].filter(Boolean),
          [],
          s.shopName,
        );
      } else if (!shops.has(s.shopKey) || shops.get(s.shopKey).status === "history") {
        add(
          "stale",
          subject,
          s.storeName || s.storeId,
          "采集目标已退出订单目录",
          [...description, s.shopKey],
          [s.shopKey],
        );
      }
      if (s.shopKey) group(devices, s.shopKey, { n, s });
      if (s.site && s.platform)
        group(environments, JSON.stringify([s.platform, s.site, s.storeId]), { n, s });
    }
  }
  for (const [env, items] of environments) {
    const keys = [...new Set(items.map((i) => i.s.shopKey).filter(Boolean))].sort();
    if (keys.length > 1)
      add(
        "duplicate",
        ["env", env],
        items.map(({ s }) => s.storeName || s.storeId).sort()[0],
        "同一紫鸟环境指向不同 Key",
        items.map(({ n, s }) => label(n) + " · " + s.shopKey).sort(),
        keys,
      );
  }
  for (const key of new Set([...devices.keys(), ...Object.keys(uploads)])) {
    const list = devices.get(key) || [],
      move = Object.hasOwn(uploads, key) ? uploads[key] : null;
    const multi = new Set(list.map((i) => i.n.id)).size > 1;
    if (!multi && !move?.from) continue;
    const describe = (node) => {
      const current = nodeMap.get(node.id);
      return (
        label(node) +
        " · " +
        (!current ? "已移除" : current.disabled ? "已停用" : current.online ? "在线" : "离线")
      );
    };
    const details = list.map(({ n, s }) => describe(n) + " · 紫鸟 " + s.storeId + " · " + s.storeName).sort();
    if (move?.from)
      details.unshift(
        "上次上传 " + describe(move.from),
        "最新上传 " + describe(move.to),
        "切换时间 " + move.at,
      );
    add(
      "migration",
      key,
      shops.get(key)?.name || key,
      multi ? "多台采集电脑上报同一店铺" : "已验证的上传电脑变更",
      [key, ...details],
      [key],
      [
        move?.at,
        move?.from?.id,
        move?.to?.id,
        [move?.from, move?.to].map((n) => n && nodeMap.get(n.id)?.disabled),
        list.map(({ n, s }) => JSON.stringify([n.id, s.storeId, s.site, s.platform, s.matched])).sort(),
      ],
    );
  }
  return [...issues.values()];
}

export function createShopGovernance(path) {
  let state;
  function read() {
    if (!state) {
      const data = existsSync(path)
        ? JSON.parse(readFileSync(path, "utf8"))
        : { version: 1, reviews: {}, events: [], uploads: {} };
      if (data.version !== 1 || !data.reviews || !data.uploads || !Array.isArray(data.events))
        throw Error("店铺治理数据异常");
      state = data;
    }
    return state;
  }
  function save(next) {
    writeFileSync(path + ".tmp", JSON.stringify(next), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    state = next;
  }
  function event(actor, action, subject, before, after, note = "") {
    return { id: randomUUID(), at: new Date().toISOString(), actor, action, subject, before, after, note };
  }
  function record(actor, action, subject, before, after) {
    if (before === after) return;
    const old = read();
    save({ ...old, events: [event(actor, action, subject, before, after), ...old.events] });
  }
  function upload(node, links) {
    const old = read(),
      uploads = { ...old.uploads },
      events = [];
    const to = { id: node.id, name: node.name };
    for (const link of links) {
      const { key, storeId, erpId, pageId } = link;
      const prior = Object.hasOwn(uploads, key) ? uploads[key] : null;
      const moved = prior && prior.to.id !== to.id;
      const envs = { ...(prior?.envs || {}) };
      const evidence =
        [pageId && "平台 " + pageId, erpId && "妙手 " + erpId].filter(Boolean).join(" · ") || "页面店名";
      if (!moved && envs[storeId] === evidence) continue;
      if (moved) events.push(event(label(to), "采集电脑变更", key, label(prior.to), label(to)));
      if (envs[storeId] !== evidence)
        events.push(
          event(
            label(to),
            "紫鸟关联核验",
            key + " · " + storeId,
            Object.hasOwn(envs, storeId) ? envs[storeId] : "未记录",
            evidence,
          ),
        );
      uploads[key] = {
        to,
        from: moved ? prior.to : prior?.from,
        at: moved || !prior ? new Date().toISOString() : prior.at,
        envs: { ...envs, [storeId]: evidence },
      };
    }
    if (events.length) save({ ...old, uploads, events: [...events, ...old.events] });
  }
  function view(input, command, actor) {
    const old = read();
    const issues = issuesFor(input, old.uploads);
    const reviews = {},
      events = [];
    // Keep an observed baseline for automatic matches, independent of the raw binding settings.
    const automatic = {};
    for (const row of input.rows) {
      if (!["pending", "auto"].includes(row.status)) continue;
      const current = row.erpId || "未匹配";
      automatic[row.key] = current;
      if (old.automatic && Object.hasOwn(old.automatic, row.key) && old.automatic[row.key] !== current)
        events.push(
          event(
            "系统巡检",
            "自动匹配变化",
            row.name + " · " + row.key,
            old.automatic[row.key],
            current,
            "按治理清单读取时间记录",
          ),
        );
    }
    for (const item of issues) {
      const prior = old.reviews[item.id];
      if (prior?.fingerprint === item.fingerprint) reviews[item.id] = prior;
    }
    const version = (i) => hash([i.fingerprint, reviews[i.id]?.revision]);
    if (command !== undefined) {
      const { items, action, note = "" } = command || {};
      if (
        !["review", "reopen"].includes(action) ||
        typeof note !== "string" ||
        note.length > 240 ||
        !Array.isArray(items) ||
        !items.length ||
        items.length > 100 ||
        new Set(items.map((i) => i?.id)).size !== items.length
      )
        fail(400, "请选择 1 到 100 条不同的核对项。");
      const byId = new Map(issues.map((i) => [i.id, i]));
      for (const selected of items) {
        const i = byId.get(selected?.id);
        if (!i || selected.version !== version(i) || Boolean(reviews[i.id]?.done) === (action === "review"))
          fail(409, "清单或核对状态已变化，请刷新后重新选择。");
        const done = action === "review";
        const entry = event(
          actor,
          done ? "批量核对" : "重新打开",
          [i.title, i.reason, ...(i.keys.length ? i.keys : i.details)].join(" · "),
          done ? "待核对" : "已核对",
          done ? "已核对" : "待核对",
          note.trim(),
        );
        events.push(entry);
        reviews[i.id] = {
          revision: entry.id,
          fingerprint: i.fingerprint,
          actor,
          at: entry.at,
          note: entry.note,
          done,
        };
      }
    }
    if (
      events.length ||
      Object.keys(reviews).length !== Object.keys(old.reviews).length ||
      JSON.stringify(automatic) !== JSON.stringify(old.automatic)
    )
      save({ ...old, reviews, automatic, events: [...events, ...old.events] });
    return {
      issues: issues.map((i) => ({ ...i, review: reviews[i.id], version: version(i) })),
      events: read().events,
    };
  }
  return { view, record, upload };
}
