import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

// 单进程写入，沿用业务缓存的临时文件 + 原子替换。只存身份和名称，不保存可见范围。
export function createShopRegistry(path, { persist = true } = {}) {
  let records;
  function load() {
    if (records) return records;
    const stored = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { version: 1, entries: [] };
    if (stored.version !== 1 || !Array.isArray(stored.entries)) throw new Error("店铺身份档案格式异常");
    const map = new Map(),
      ids = new Set(),
      codes = new Set();
    for (const entry of stored.entries) {
      if (
        !entry.key ||
        !entry.id ||
        !entry.code ||
        !Array.isArray(entry.names) ||
        map.has(entry.key) ||
        ids.has(entry.id) ||
        codes.has(entry.code)
      )
        throw new Error("店铺身份对照重复或缺失");
      map.set(entry.key, entry);
      ids.add(entry.id);
      codes.add(entry.code);
    }
    return (records = map);
  }

  return function directory({ shops, history = null, settings = {}, external = false }) {
    const previous = load();
    const next = new Map(previous);
    const codes = new Set([...previous.values()].map((row) => row.code));
    const current = new Map(shops.map((shop) => [shop.key, shop]));
    const historical = new Map();
    const bindings = settings.shopMiaoshouBindings || {};
    const assignments = settings.shopAssignments || {};
    const showHistory = history !== null && !external;
    if (showHistory) {
      for (const row of history) {
        if (!historical.has(row.key)) historical.set(row.key, []);
        historical.get(row.key).push(row);
      }
    }
    // 旧 Key 是唯一对照依据。重名、同一 ERP 编号均不触发合并。
    const keys = new Set(current.keys());
    if (showHistory) {
      for (const source of [
        historical.keys(),
        Object.keys(bindings),
        Object.keys(assignments),
        previous.keys(),
      ]) {
        for (const key of source) if (key) keys.add(key);
      }
    }
    let changed = false;
    const rows = [];
    for (const key of keys) {
      const shop = current.get(key);
      const past = historical.get(key) || [];
      const binding = Object.hasOwn(bindings, key) ? bindings[key] : undefined;
      const assignment = Object.hasOwn(assignments, key) ? assignments[key] : undefined;
      let entry = previous.get(key);
      if (!entry) {
        let id, code;
        do {
          id = randomUUID();
          code = "TZ-SHOP-" + id.replaceAll("-", "").slice(0, 10).toUpperCase();
        } while (codes.has(code));
        codes.add(code);
        entry = { id, code, key, names: [], createdAt: new Date().toISOString() };
        changed = true;
      }
      const names = [
        ...new Set(
          [
            ...entry.names,
            shop?.displayName,
            shop?.rawName,
            shop?.alias,
            ...past.map((row) => row.name),
          ].filter(Boolean),
        ),
      ];
      if (names.length !== entry.names.length) {
        entry = { ...entry, names };
        changed = true;
      }
      next.set(key, entry);
      const name =
        shop?.displayName || shop?.rawName || past.find((row) => row.name)?.name || names.at(-1) || key;
      const status = external
        ? "restricted"
        : !shop
          ? "history"
          : shop.miaoshouBindingStale
            ? "stale"
            : shop.miaoshouMatchSource === "manual_none"
              ? "excluded"
              : shop.miaoshouMatchSource === "manual"
                ? "manual"
                : shop.miaoshouMatched
                  ? "auto"
                  : "pending";
      rows.push({
        id: entry.id,
        code: entry.code,
        key,
        name,
        status,
        country: shop?.country || past.find((row) => row.country)?.country || "",
        platform: shop?.platform || past.find((row) => row.platform)?.platform || "",
        project: shop?.projectGroup || assignment?.projectGroup || "",
        owner: external ? "" : shop?.ownerName || assignment?.ownerName || "",
        names: showHistory ? names : [...new Set([shop?.rawName, shop?.alias].filter(Boolean))],
        sources: [
          ...new Set(
            [
              shop && "订单目录",
              ...past.map((row) => row.source),
              showHistory && assignment && "归属设置",
              showHistory && binding && "绑定设置",
            ].filter(Boolean),
          ),
        ],
        ...(!external && {
          erpId: shop?.miaoshouShopId || "",
          erpName: shop?.miaoshouShopName || shop?.miaoshouAlias || "",
          ...(showHistory && binding && { manualId: binding.miaoshouShopId }),
        }),
      });
    }
    if (changed && persist) {
      const temporary = path + ".tmp";
      writeFileSync(temporary, JSON.stringify({ version: 1, entries: [...next.values()] }), { mode: 0o600 });
      renameSync(temporary, path);
      records = next;
    }
    return { ok: true, rows, showHistory, external };
  };
}
