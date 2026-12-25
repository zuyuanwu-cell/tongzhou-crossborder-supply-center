import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";

const token = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}_]+/gu, "");
const read = (file, fallback) => existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;

export function loadShopeeBindings(dir) {
  const observedFile = join(dir, "shopee-observed-ids.json");
  const file = join(dir, "shopee-store-bindings.json");
  let plan = read(file, null);
  if (!plan && existsSync(observedFile)) throw Error("缺少已启用的 Shopee 店铺绑定表");
  const active = createShopeeBindings(plan, read(observedFile, {}), ids => {
    writeFileSync(observedFile + ".tmp", JSON.stringify(ids), { mode: 0o600 });
    renameSync(observedFile + ".tmp", observedFile);
  });
  active.append = item => {
    if (!plan || JSON.stringify(read(file,null)) !== JSON.stringify(plan)) throw Error("绑定表已变化，请重新加载后再交接");
    const next = { ...plan, stores: [...plan.stores,item] };
    const observed = read(observedFile, {});
    const checked = createShopeeBindings(next, observed, active.saveObserved);
    const temp = file + "." + randomUUID() + ".tmp";
    writeFileSync(temp, JSON.stringify(next,null,2), {flag:"wx",mode:0o600});
    renameSync(temp,file);
    plan = next;
    Object.assign(active,checked);
  };
  return active;
}

// The node, Ziniao store, marketplace shop and ERP shop have separate ID namespaces.
export function createShopeeBindings(plan, observed = {}, save = () => {}) {
  const byStore = new Map(), byKey = new Map(), owners = new Map(), erp = new Set();
  if (plan && (plan.version !== 1 || !plan.nodeId || !plan.stores?.length)) throw Error("Shopee 绑定表无效");
  for (const item of plan?.stores || []) {
    const { storeId, site, shopKey, miaoshouShopId, platformShopName, shopName, aliases = [] } = item;
    const prefix = site + "|shopee|";
    const suffix = shopName.match(/SP\d+-(\d{6})\b/i)?.[1] || "";
    const id = item.shopeeShopId || observed[miaoshouShopId] || "";
    if (!storeId || !site || !miaoshouShopId || !token(platformShopName) || !shopName ||
        shopKey !== prefix + token(platformShopName) || byStore.has(storeId) || erp.has(miaoshouShopId) ||
        (id && (!/^\d+$/.test(id) || !id.endsWith(suffix) || owners.has(id) ||
          (observed[miaoshouShopId] && observed[miaoshouShopId] !== id)))) throw Error("Shopee 绑定编号或店铺键冲突");
    const binding = { ...item, aliases, suffix, id };
    byStore.set(storeId, binding);
    erp.add(miaoshouShopId);
    if (id) owners.set(id, miaoshouShopId);
    for (const key of [shopKey, ...aliases]) {
      if (!key.startsWith(prefix) || !key.slice(prefix.length) || byKey.has(key)) throw Error("Shopee 历史店铺键冲突");
      byKey.set(key, binding);
    }
  }

  const protects = nodeId => Boolean(nodeId && nodeId === plan?.nodeId);
  function profiles(shops, master) {
    if (!plan) return shops;
    const present = new Set(shops.map(s => s.key));
    const result = [...shops];
    for (const b of byStore.values()) {
      if (present.has(b.shopKey)) continue;
      // No warehouse order yet. Never infer an owner or grant additional access.
      const hits = master.filter(s => s.platform === "shopee" && s.site === b.site &&
        token(s.platformShopName) === token(b.platformShopName));
      if (hits.length !== 1 || String(hits[0].shopId) !== b.miaoshouShopId || hits[0].status !== "normal") continue;
      result.push({ key: b.shopKey, rawName: b.platformShopName, displayName: hits[0].shopNick,
        miaoshouShopId: b.miaoshouShopId, miaoshouAlias: hits[0].shopNick, miaoshouShopName: b.platformShopName,
        platform: "shopee", country: hits[0].siteName || b.site, projectGroup: "", warehouseIds: [], orderLines: 0 });
    }
    return result;
  }
  function directory(nodeId, shops) {
    if (!protects(nodeId)) return shops;
    return shops.filter(s => !byKey.has(s.shopKey) || byKey.get(s.shopKey).shopKey === s.shopKey).map(s => {
      const b = byKey.get(s.shopKey);
      const verified = b && s.miaoshouShopId === b.miaoshouShopId && s.countryCode === b.site && token(s.platform) === "shopee";
      return { ...s, bindingRequired: true, ...(verified ? { ziniaoStoreId: b.storeId, expectedShopId: b.id, requireFullShopId: !!b.handover,
        expectedSuffix: b.suffix, verifiedNames: [b.platformShopName, ...b.aliases.map(k => k.split("|")[2])] } : {}) };
    });
  }
  function validate(node, rows, raw, countryKey) {
    const additions = new Map();
    const seen = new Map(owners);
    const reject = () => { throw Object.assign(Error("Shopee 店铺身份与已核验绑定不一致或证据不足，整批未写入。请刷新店铺并核实紫鸟店铺编号、站点和 Shopee ID。"), { code: "STORE_MAPPING_REQUIRED" }); };
    for (const row of rows) {
      const b = byKey.get(row.shopKey);
      const ev = raw[row.line - 1]?.evidence || {};
      const store = byStore.get(String(ev.storeId || ""));
      if (!protects(node?.id)) {
        if (b || store || owners.has(String(ev.shopeeShopId || ""))) reject();
        continue;
      }
      if (!b && !store && token(row.platform) && token(row.platform) !== "shopee" && !row.shopKey.includes("|shopee|")) continue;
      if (!b || store !== b || countryKey(row.country) !== b.site || token(row.platform) !== "shopee" ||
          (ev.site && countryKey(ev.site) !== b.site) || (ev.shopRegion && countryKey(ev.shopRegion) !== b.site)) reject();
      const id = String(ev.shopeeShopId || "");
      if (b.handover && !id) reject();
      const expected = b.id || additions.get(b);
      const named = byKey.get(b.site + "|shopee|" + token(ev.platformShopName));
      if (named && named !== b) reject();
      const knownName = named === b;
      if (id && (!/^\d{7,}$/.test(id) || (expected && id !== expected) || !id.endsWith(b.suffix) ||
          (seen.has(id) && seen.get(id) !== b.miaoshouShopId) || (!expected && !b.suffix && !knownName))) reject();
      // 0.6.41 has store/site evidence only. Its verified old keys may still be in the outbox.
      if (!id && !knownName && node.version !== "0.6.41") reject();
      if (id && !expected) { additions.set(b, id); seen.set(id, b.miaoshouShopId); }
      row.shopKey = b.shopKey;
      row.shopName = b.shopName;
    }
    return () => {
      if (!additions.size) return;
      const next = { ...observed };
      for (const [b, id] of additions) {
        if ((b.id && b.id !== id) || (owners.has(id) && owners.get(id) !== b.miaoshouShopId)) reject();
        next[b.miaoshouShopId] = id;
      }
      save(next);
      observed = next;
      for (const [b, id] of additions) { b.id = id; owners.set(id, b.miaoshouShopId); }
    };
  }
  const aliases = [...byKey].filter(([key, b]) => key !== b.shopKey)
    .map(([key, b]) => [key, { shopKey: b.shopKey, shopName: b.shopName }]);
  const revision = createHash("sha256").update(JSON.stringify(plan || null)).digest("hex");
  return { profiles, directory, protects, validate, byKey, byStore, aliases, revision, saveObserved: save };
}

export function canonicalDailyFacts(facts, aliases, visibleKeys) {
  if (!aliases?.length) return facts;
  const visible = visibleKeys === null ? null : new Set(visibleKeys);
  const replacements = new Map(aliases.filter(([, item]) => !visible || visible.has(item.shopKey)));
  return facts.map(fact => {
    const target = replacements.get(fact.shopKey);
    return target ? { ...fact, ...target } : fact;
  });
}
