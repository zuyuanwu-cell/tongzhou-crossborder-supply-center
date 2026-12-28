// 只读本机快照，只输出计数，不输出账号配置、令牌或错误原文。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import collectorModule from "../desktop/tongzhou-zhishu/core/collector.js";
import configModule from "../desktop/tongzhou-zhishu/core/config.js";

const { Collector, inspectMapping } = collectorModule;
const [dir, snapshot] = process.argv.slice(2);
if (!dir) throw new Error("用法：node scripts/collector-mapping-audit.mjs 同舟智数数据目录 [最新店铺名单JSON]");
function read(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("本机文件缺失或格式不正确，请核对目录和名单。");
  }
}
const input = read(join(dir, "config.json"));
if (!Array.isArray(input?.storeCache)) throw new Error("缺少 storeCache，请核对客户端版本和目录。");
const config = configModule.mergeDefaults(input);
const file = snapshot ? read(snapshot) : config.zhongtaiShops;
const shops = Array.isArray(file) ? file : file?.shops;
if (!Array.isArray(shops) || shops.some(s => !s?.shopKey)) throw new Error("需要 ingest/shops 对应的店铺名单");
const collector = new Collector({ store: { get: () => config, history: () => [] }, cli: {} });
const rows = collector.storeOverview();
const counts = {};
for (const row of rows) {
  const target = row.targets[0];
  const identity = config.stores[row.storeId]?.identity;
  const local = inspectMapping(config.zhongtaiShops, row.storeName, row.site, identity, row.platform);
  const check = inspectMapping(shops, row.storeName, row.site, identity, row.platform);
  let reason = check.reason;
  if (!row.enabled) reason = "disabled";
  else if (!target.auto) reason = "manual";
  else if (target.shopKey) reason = check.shop?.shopKey === target.shopKey ? "exact" : "existing_review";
  else if (["ambiguous", "scope_missing", "scope_conflict"].includes(local.reason)) reason = local.reason;
  else if (check.shop) {
    const hasIdentity = identity?.shopName || identity?.username || identity?.shopNames?.length;
    const fromPage = inspectMapping(shops, "", row.site, identity, row.platform);
    reason = hasIdentity && fromPage.shop?.shopKey !== check.shop.shopKey ? "identity_conflict" : "recoverable";
  }
  counts[reason] = (counts[reason] || 0) + 1;
}
console.log(JSON.stringify({
  source: snapshot ? "snapshot" : "cache",
  directorySize: shops.length,
  recognized: rows.length,
  unrecognized: config.storeCache.length - rows.length,
  counts,
}, null, 2));
