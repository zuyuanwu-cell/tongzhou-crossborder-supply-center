import { createHmac, timingSafeEqual } from "node:crypto";

const platform = value => /^(?:tiktok(?:\s*shop)?|tk|tt|tokopedia)$/i.test(String(value || "").trim());
const currency = { ID: "IDR", MY: "MYR", VN: "VND" };
const fail = message => { throw Object.assign(Error(message), { code: "STORE_MAPPING_REQUIRED" }); };

function checkStore(node, storeId, site) {
  const stores = (node?.status?.stores || []).filter(s => s.storeId === storeId);
  if (!Object.hasOwn(currency, site) || stores.length !== 1 || !stores[0].enabled ||
      !platform(stores[0].platform) || stores[0].site !== site) {
    fail("请先刷新并启用当前节点的 TikTok 店铺，核对站点后重试。");
  }
}

export function checkDirectory({ site, shopKey, miaoshouShopId, sellerId }, directory, master) {
  const entries = directory.filter(s => String(s.miaoshouShopId) === miaoshouShopId &&
    platform(s.platform) && s.key?.startsWith(site + "|tiktok|"));
  const shops = master.filter(s => String(s.shopId) === miaoshouShopId && s.platform === "tiktok" && s.site === site);
  if (entries.length !== 1 || entries[0].miaoshouBindingStale || (shopKey && entries[0].key !== shopKey) ||
      shops.length !== 1 || shops[0].status !== "normal" || shops[0].connectionStatus === "invalid") fail("妙手店铺授权或中台店铺档案不唯一，请核对店铺归属。");
  const suffix = String(shops[0].shopNick || "").match(/TK\d+-(\d{6})\b/i)?.[1];
  if (suffix && !sellerId.endsWith(suffix)) fail("TikTok 卖家编号与妙手店铺编号尾号冲突，请核实。");
  return entries[0];
}

function sign(secret, proof) {
  const { nodeId, storeId, site, sellerId, miaoshouShopId, shopKey, hits, days, sample, issuedAt } = proof;
  return createHmac("sha256", secret).update(JSON.stringify([
    "tiktok-order-proof-v1", nodeId, storeId, site, sellerId, miaoshouShopId, shopKey, hits, days, sample, issuedAt,
  ])).digest("hex");
}

// Only the existing indexed order lookup receives order numbers. Never return or retain them in receipts.
export function verifyTikTokOrders({ node, input, findOrders, directory, master, pins, secret, now = Date.now() }) {
  const { storeId, site, sellerId, orderIds } = input || {};
  if (typeof storeId !== "string" || !/^\d{1,30}$/.test(storeId) ||
      typeof sellerId !== "string" || !/^\d{16,21}$/.test(sellerId) || !Array.isArray(orderIds) ||
      orderIds.length > 60 || orderIds.some(id => typeof id !== "string" || !/^\d{18,20}$/.test(id))) {
    fail("TikTok 卖家编号或订单号格式异常，未核验。");
  }
  checkStore(node, storeId, site);
  const samples = new Set(orderIds), hits = new Map(), days = new Set(), owners = new Set();
  for (const row of findOrders([...samples])) {
    if (row.platform !== "tiktok" || !samples.has(row.platformOrderSn)) continue;
    const time = Date.parse(row.orderStartedAt);
    if (!row.shopId || row.site !== site || !Number.isFinite(time)) fail("订单所属站点、店铺或下单日期异常。");
    const day = new Date(time + (site === "MY" ? 8 : 7) * 3600000).toISOString().slice(0, 10);
    if (hits.has(row.platformOrderSn) && hits.get(row.platformOrderSn) !== day) fail("同一订单的下单日期冲突。");
    hits.set(row.platformOrderSn, day);
    days.add(day);
    owners.add(String(row.shopId));
  }
  if (owners.size > 1) fail("订单命中多家妙手店铺，已暂停该店写入。");
  if (hits.size < 3 || days.size < 2) fail("有效订单样本不足，至少需要 3 个不同订单且跨 2 个当地自然日。");
  const proof = { nodeId: node.id, storeId, site, sellerId, miaoshouShopId: [...owners][0],
    sample: samples.size, hits: hits.size, days: days.size, issuedAt: now };
  const entry = checkDirectory(proof, directory, master);
  proof.shopKey = entry.key;
  mergeTikTokPins(pins, [proof]);
  return { proof: { ...proof, signature: sign(secret, proof) }, shopName: entry.displayName || entry.rawName };
}

// Merge under the daily store's write transaction, after the last async directory read.
export function mergeTikTokPins(pins, proofs) {
  const result = [...pins];
  for (const { storeId, sellerId, miaoshouShopId, site, shopKey } of proofs) {
    const same = result.filter(p => p.storeId === storeId || p.sellerId === sellerId ||
      p.miaoshouShopId === miaoshouShopId || p.shopKey === shopKey);
    const next = { storeId, sellerId, miaoshouShopId, site, shopKey };
    if (!same.length) result.push(next);
    else if (same.length !== 1 || Object.entries(next).some(([k, v]) => same[0][k] !== v)) {
      fail("紫鸟、卖家编号与妙手已有绑定冲突，未覆盖原绑定。");
    }
  }
  return result;
}

// Link reviews share daily seller proof, but have their own data and lifecycle.
export function checkTikTokReviewProof({ node, proof, directory, master, pins, secret, now = Date.now() }) {
  if (!node || !proof || proof.nodeId !== node.id || !Number.isSafeInteger(proof.issuedAt) ||
      proof.issuedAt > now || now - proof.issuedAt > 7 * 86400000 ||
      typeof proof.signature !== "string" || !/^[a-f0-9]{64}$/.test(proof.signature) ||
      !timingSafeEqual(Buffer.from(proof.signature), Buffer.from(sign(secret, proof)))) fail("店铺订单核验凭据无效或已过期。");
  checkStore(node, proof.storeId, proof.site);
  checkDirectory(proof, directory, master);
  mergeTikTokPins(pins, [proof]);
}

export function validateTikTokUpload({ node, rows, raw, directory, master, pins, secret, countryKey, now = Date.now() }) {
  const proofs = [];
  for (const row of rows) {
    const ev = raw[row.line - 1]?.evidence;
    const proof = ev?.tiktokProof;
    const isTikTok = platform(row.platform) || /\|tiktok\|/i.test(row.shopKey);
    if (!proof && !isTikTok) continue;
    if (!node && !proof && !ev?.storeId) continue; // Legacy non-node imports have no Ziniao identity.
    if (!node || !proof || !platform(row.platform) || proof.nodeId !== node.id ||
        proof.storeId !== ev.storeId || proof.site !== ev.site || countryKey(row.country) !== proof.site ||
        proof.shopKey !== row.shopKey || row.currency !== currency[proof.site] ||
        row.salesChannel !== "TIKTOK_SHOP" || row.purchaseChannel !== "TIKTOK_SHOP" ||
        row.definitionVersion !== "tiktok-shop-overview-v3" || !Number.isFinite(row.payAmount) || row.payAmount < 0 ||
        ![row.orderCount, row.impressions, row.visitors].every(v => Number.isSafeInteger(v) && v >= 0) ||
        !Number.isSafeInteger(proof.issuedAt) || proof.issuedAt > now || now - proof.issuedAt > 7 * 86400000 ||
        typeof proof.signature !== "string" || !/^[a-f0-9]{64}$/.test(proof.signature) ||
        !timingSafeEqual(Buffer.from(proof.signature), Buffer.from(sign(secret, proof)))) fail("TikTok 订单核验凭据无效或已过期，请重新采集。");
    checkStore(node, proof.storeId, proof.site);
    checkDirectory(proof, directory, master);
    proofs.push(proof);
  }
  if (proofs.length) mergeTikTokPins(pins, proofs);
  return proofs;
}
