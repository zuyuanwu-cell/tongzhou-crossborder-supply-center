import { readFileSync } from "node:fs";

// Operator-managed and outside the data backup. Recheck at confirmation and dispatch.
export function qualityPermit(id, account, env = process.env, path = ".env.ozon-quality.json") {
  if (!id || !/^[a-f0-9]{64}$/.test(account)) return false;
  const pair = id + ":" + account;
  if (env.OZON_QUALITY_WRITE !== undefined || env.OZON_QUALITY_VERIFIED_STORES !== undefined) {
    return env.OZON_QUALITY_WRITE === "1" &&
      (env.OZON_QUALITY_VERIFIED_STORES || "").split(",").some(item => item.trim() === pair);
  }
  try {
    const rules = JSON.parse(readFileSync(path, "utf8"));
    return rules.enabled === true && Array.isArray(rules.stores) && rules.stores.includes(pair);
  } catch {
    return false;
  }
}
