import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { normalizedCountryKey } from "./performance-analytics.js";

const text = (value) => String(value ?? "").trim();
const norm = (value) => text(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
const platform = (value) =>
  ({ "tiktok shop": "tiktok", tiktokshop: "tiktok", 虾皮: "shopee" })[norm(value)] || norm(value);
const site = (value) =>
  ({ 新加坡: "SG", 台湾: "TW", 墨西哥: "MX", 巴西: "BR", 智利: "CL", 哥伦比亚: "CO" })[text(value)] ||
  normalizedCountryKey(value);
export const scopeOf = (p, c) => JSON.stringify([platform(p), site(c)]);
const reject = (reason) => ({ reason });
const sameScope = (row, scope) => scopeOf(row.platform, row.country || row.site || row.siteName) === scope;

export function matchesUploadScope(link, input) {
  return link.scope === scopeOf(input.platform, input.country);
}

// A collector node is a transport, never a shop identifier. Only completed imports teach the index.
export function createShopLinks(path) {
  let saved, summaryIndex;
  function read() {
    if (saved) return saved;
    const file = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { version: 1, links: [] };
    if (
      file.version !== 1 ||
      !Array.isArray(file.links) ||
      file.links.some((l) => !l?.scope || !l.key || !l.storeId)
    )
      throw Error("采集店铺对照文件异常");
    return (saved = file.links);
  }
  function resolve(probe, shops, erp = [], repairs = {}) {
    const storeId = text(probe?.storeId),
      p = platform(probe?.platform),
      country = site(probe?.site);
    const scope = scopeOf(p, country);
    if (
      !storeId ||
      storeId.length > 80 ||
      !["shopee", "tiktok"].includes(p) ||
      !/^[A-Z]{2}$/.test(country) ||
      (probe.region && site(probe.region) !== country)
    )
      return reject("scope");
    const pageId = p === "shopee" ? text(probe.shopId) : "";
    if (pageId && !/^[1-9]\d{0,23}$/.test(pageId)) return reject("identity");
    const names = Array.isArray(probe.names) ? probe.names.map(norm).filter(Boolean) : [];
    if (names.length > 16 || names.some((n) => n.length > 160)) return reject("identity");
    const previous = read().filter((l) => l.scope === scope);
    const known = previous.filter((l) => l.storeId === storeId || (pageId && l.pageId === pageId));
    if (known.some((l) => l.pageId && l.pageId !== pageId)) return reject("changed_id");
    const candidates = shops.filter((s) => sameScope(s, scope));
    const active = erp.filter(
      (s) => sameScope(s, scope) && text(s.shopId) && s.connectionStatus !== "invalid",
    );
    const exact = (...values) => values.some((v) => names.includes(norm(v)));
    const erpHits = active.filter((s) => exact(s.shopNick, s.platformShopName));
    if (erpHits.length > 1) return reject("ambiguous_erp");
    const keys = new Set(known.map((l) => l.key));
    const approved = repairs.environments?.[JSON.stringify([scope, storeId])];
    if (approved) keys.add(approved.key);
    const matched = candidates.filter((s) =>
      exact(s.rawName, s.displayName, s.alias, s.miaoshouShopName, s.miaoshouAlias),
    );
    for (const s of matched) keys.add(s.key);
    const hitId = text(erpHits[0]?.shopId);
    if (hitId) {
      for (const s of candidates) if (s.miaoshouShopId === hitId) keys.add(s.key);
      for (const l of previous) if (l.erpId === hitId) keys.add(l.key);
    }
    if (keys.size !== 1) return reject(keys.size ? "conflict" : "missing");
    const shop = candidates.find((s) => keys.has(s.key));
    if (!shop || shop.miaoshouBindingStale) return reject("inactive");
    const prior = previous.filter((l) => l.key === shop.key);
    const excluded = shop.miaoshouMatchSource === "manual_none";
    if (
      !excluded &&
      shop.miaoshouShopId &&
      erp.length &&
      !active.some((s) => text(s.shopId) === shop.miaoshouShopId)
    )
      return reject("inactive");
    const pinned = pageId && prior.some((l) => l.pageId === pageId);
    if (prior.some((l) => l.pageId && l.pageId !== pageId)) return reject("changed_id");
    const erpId = excluded ? "" : text(shop.miaoshouShopId || hitId);
    if (hitId && !excluded && shop.miaoshouShopId && shop.miaoshouShopId !== hitId)
      return reject("erp_conflict");
    if (
      erpId &&
      (prior.some((l) => l.erpId && l.erpId !== erpId) ||
        previous.some((l) => l.erpId === erpId && l.key !== shop.key) ||
        candidates.some((s) => s.key !== shop.key && s.miaoshouShopId === erpId))
    )
      return reject("erp_conflict");
    const erpMatch =
      hitId && !excluded && (shop.miaoshouShopId === hitId || prior.some((l) => l.erpId === hitId));
    const assisted = approved && approved.key === shop.key && approved.aliases.some(a => names.includes(a));
    if (assisted && hitId && !erpMatch) return reject("erp_conflict");
    if (!assisted && !pinned && !matched.length && !erpMatch) return reject("unconfirmed");
    // A renamed Purple Bird label may be unknown, but must never point at a different shop.
    const label = norm(probe.storeName);
    if (
      label &&
      candidates.some(
        (s) =>
          s.key !== shop.key &&
          [s.rawName, s.displayName, s.alias, s.miaoshouShopName, s.miaoshouAlias].some(
            (v) => norm(v) === label,
          ),
      )
    )
      return reject("label_conflict");
    return {
      // Do not turn reversible decisions into independent permanent evidence.
      provisional: Boolean(assisted || repairs.managed?.[shop.key]),
      reason: assisted ? "approved" : pinned ? "platform_id" : erpMatch ? "erp" : "page",
      shopKey: shop.key,
      shopName: shop.displayName || shop.rawName,
      link: {
        scope,
        key: shop.key,
        storeId,
        pageId,
        erpId: excluded
          ? ""
          : text(shop.miaoshouShopId || (erpMatch ? hitId : prior.find((l) => l.erpId)?.erpId)),
      },
    };
  }
  function remember(links) {
    const next = read().slice();
    let changed = false;
    for (const link of links) {
      const index = next.findIndex((l) => l.scope === link.scope && l.storeId === link.storeId);
      const old = next[index];
      if (old && (old.key !== link.key || (old.pageId && old.pageId !== link.pageId)))
        throw Error("采集身份冲突");
      if (old && old.pageId === link.pageId && old.erpId === link.erpId) continue;
      const value = { ...link, verifiedAt: new Date().toISOString() };
      if (old) next[index] = value;
      else next.push(value);
      changed = true;
    }
    if (!changed) return;
    writeFileSync(path + ".tmp", JSON.stringify({ version: 1, links: next }), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    saved = next;
    summaryIndex = undefined;
  }
  return {
    resolve,
    remember,
    evidence: () => read().map(link => ({ ...link })),
    summary(key) {
      if (!summaryIndex) {
        const links = read();
        summaryIndex = new Map();
        for (const link of links) {
          if (!summaryIndex.has(link.key)) summaryIndex.set(link.key, []);
          summaryIndex.get(link.key).push(link);
        }
      }
      const rows = summaryIndex.get(key) || [];
      if (!rows.length) return;
      return {
        count: rows.length,
        verifiedAt: rows
          .map((l) => l.verifiedAt)
          .sort()
          .at(-1),
        platformId: rows.some((l) => l.pageId),
      };
    },
  };
}
