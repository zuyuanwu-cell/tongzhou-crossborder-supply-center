// Offline snapshot only. Never import server.js or initialize any production store.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildShopDirectory, normalizeShopDirectorySettings } from "../server/shop-directory.js";
import { createShopRegistry } from "../server/shop-identity.js";
import { scopeOf, createShopLinks } from "../server/shop-links.js";
import { issuesFor } from "../server/shop-governance.js";
import { repairPlan } from "../server/shop-repair.js";

const rate = (hits, total) => ({
  hits,
  total,
  percent: total ? Number(((100 * hits) / total).toFixed(2)) : null,
});
const count = (rows, fn) => rows.filter(fn).length;
const env = (s) => JSON.stringify([scopeOf(s.platform, s.site), s.storeId]);
const origin = (p) => (p.kind === "erp" ? p.key : p.env);
function score(items, truth) {
  let correct = 0,
    wrong = 0;
  for (const i of items) {
    const target = truth.get(origin(i));
    if (target === undefined) continue;
    if (target === (i.kind === "erp" ? i.targetId : i.key)) correct++;
    else wrong++;
  }
  return {
    correct,
    wrong,
    unknown: items.length - correct - wrong,
    verified: rate(correct + wrong, items.length),
    error: rate(wrong, correct + wrong),
  };
}
async function audit(dir) {
  const missing = [];
  function read(name, optional = false) {
    const path = join(dir, name + ".json");
    if (optional && !existsSync(path)) {
      missing.push(name);
      return null;
    }
    const value = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) !== ["independent-truth", "history-keys"].includes(name)
    )
      throw Error();
    return value;
  }
  const orders = read("orders-sync").orders,
    erp = read("miaoshou-shops").shops,
    raw = read("order-analysis-settings"),
    center = read("collector-center");
  if (
    !Array.isArray(orders) ||
    !Array.isArray(erp) ||
    !center.nodes ||
    typeof center.nodes !== "object" ||
    Array.isArray(center.nodes)
  )
    throw Error();
  const nodes = Object.values(center.nodes).map((n) => ({ ...n, stores: n.status?.stores ?? [] }));
  if (nodes.some((n) => !n.id || !Array.isArray(n.stores))) throw Error();
  const settings = normalizeShopDirectorySettings(raw);
  const { shops } = buildShopDirectory({ orders, miaoshouShops: erp, settings });
  const history = read("history-keys", true) ?? [];
  if (!Array.isArray(history) || history.some((h) => !h.key)) throw Error();
  for (const file of ["shop-identities", "shop-collector-links"])
    if (!existsSync(join(dir, file + ".json"))) missing.push(file);
  const { rows } = createShopRegistry(join(dir, "shop-identities.json"), { persist: false })({
    shops,
    settings,
    history,
  });
  const links = createShopLinks(join(dir, "shop-collector-links.json")).evidence();
  const invalidErp = new Set(
    erp.filter((e) => e.connectionStatus === "invalid").map((e) => String(e.shopId)),
  );
  const issues = issuesFor({ rows, nodes, invalidErp }, read("shop-governance", true)?.uploads || {});
  const { proposals } = repairPlan({ rows, erp, nodes, links, settings, journal: raw.shopRepairs });
  const current = rows.filter((r) => r.status !== "history");
  const eligible = current.filter((r) => r.status !== "excluded");
  const activeKeys = new Map(current.map((r) => [r.key, r]));
  const erpById = new Map(erp.map((e) => [String(e.shopId), e]));
  function scopeRisk(row, other) {
    const site = other?.site || other?.siteName;
    return (
      !row?.country ||
      !row.platform ||
      !site ||
      !other.platform ||
      scopeOf(row.platform, row.country) !== scopeOf(other.platform, site)
    );
  }
  const enabled = nodes
    .filter((n) => !n.disabled)
    .flatMap((n) => n.stores.filter((s) => s.enabled !== false));
  const environments = new Map();
  for (const s of enabled) {
    if (!s.storeId || !s.site || !s.platform) continue;
    const key = env(s);
    if (!environments.has(key)) environments.set(key, []);
    environments.get(key).push(s);
  }
  const purple = new Set(),
    open = new Set();
  let conflicts = 0;
  for (const [key, stores] of environments) {
    const keys = new Set(stores.map((s) => s.shopKey).filter(Boolean));
    if (keys.size > 1) conflicts++;
    if (keys.size === 1 && stores.every((s) => s.matched && activeKeys.has(s.shopKey))) purple.add(key);
    if (stores.every((s) => !s.shopKey && !s.matched) && !raw.shopRepairs?.environments?.[key]) open.add(key);
  }
  const truth = { erp: new Map(), purple: new Map() };
  for (const t of read("independent-truth", true) || []) {
    const id = t.kind === "erp" ? t.key : env(t);
    if (
      !["erp", "purple"].includes(t.kind) ||
      !id ||
      typeof t.expected !== "string" ||
      !t.expected.trim() ||
      truth[t.kind].has(id) ||
      (t.kind === "purple" && (!t.site || !t.platform || !t.storeId))
    )
      throw Error();
    truth[t.kind].set(id, t.expected);
  }
  function summary(kind, denominator) {
    const suggestions = proposals.filter((p) => p.kind === kind);
    const actionable = suggestions.filter((p) => p.level !== "线索");
    const withOptions = new Set(actionable.map(origin));
    return {
      coverage: rate(withOptions.size, denominator),
      clueOnly: new Set(suggestions.filter((p) => !withOptions.has(origin(p))).map(origin)).size,
      high: score(
        actionable.filter((p) => p.level === "高"),
        truth[kind],
      ),
      medium: score(
        actionable.filter((p) => p.level === "中"),
        truth[kind],
      ),
      all: score(actionable, truth[kind]),
    };
  }
  const valid = eligible.filter(
    (r) => ["manual", "auto"].includes(r.status) && r.erpId && !invalidErp.has(r.erpId),
  );
  const existingPurple = [...purple].map((k) => ({
    kind: "purple",
    env: k,
    key: environments.get(k)[0].shopKey,
  }));
  return {
    missing,
    orderStores: current.length,
    historyOnly: rows.length - current.length,
    excluded: current.length - eligible.length,
    erp: {
      existing: rate(valid.length, eligible.length),
      scopeRisk: count(valid, (r) => scopeRisk(r, erpById.get(r.erpId))),
      existingAccuracy: score(
        valid.map((r) => ({ kind: "erp", key: r.key, targetId: r.erpId })),
        truth.erp,
      ),
      recommendations: summary(
        "erp",
        count(eligible, (r) => r.status === "pending"),
      ),
    },
    purple: {
      nodes: nodes.length,
      nodesWithoutSnapshot: count(nodes, (n) => !n.status?.stores),
      enabledRows: enabled.length,
      missingScope: count(enabled, (s) => !s.site || !s.platform || !s.storeId),
      conflicts,
      scopeRisk: count(existingPurple, (i) => scopeRisk(activeKeys.get(i.key), environments.get(i.env)[0])),
      existing: rate(purple.size, environments.size),
      existingAccuracy: score(existingPurple, truth.purple),
      recommendations: summary("purple", open.size),
    },
    risks: Object.fromEntries(
      ["missing", "duplicate", "stale", "migration"].map((type) => [
        type,
        count(issues, (i) => i.type === type),
      ]),
    ),
    renameClues: count(proposals, (p) => p.kind === "rename"),
    historicalClues: count(proposals, (p) => p.kind === "history"),
  };
}
try {
  if (process.argv.length !== 3) throw Error();
  console.log(JSON.stringify(await audit(process.argv[2]), null, 2));
} catch {
  console.error("只读验证未完成。请按交接文档检查快照目录、文件结构、独立核验样本及读取权限。");
  process.exitCode = 1;
}
