import { miaoshouBusinessDate } from "./miaoshou-performance.js";
import { COUNTRY_CURRENCY } from "./shop-daily-report.js";
import { normalizedCountryKey } from "./performance-analytics.js";

const DAY = 86400000;
const BEIJING = "+08:00";
const PLAN_SIZE = 160;
const SHOPEE_REVIEW_SKU = "kongbao-001";
const SHOPEE_CLOSED = /^(cancel(?:led|ed)?|closed|unpaid|wait_buyer_pay|to_cancel|in_cancel)$/i;
const text = (value) => String(value ?? "").trim();
const orderKey = ({ shopId, orderNo }) => JSON.stringify([shopId, orderNo]);
const dateAt = (time) => new Date(time).toISOString().slice(0, 10);
const isShopee = (value) => text(value).toLowerCase() === "shopee";

export function createMiaoshouReviewSync({ env, getShops, getWarehouseOrders = () => [], performanceStore, reviewStore, now = Date.now }) {
  const nodeId = text(env.MIAOSHOU_REVIEW_SYNC_NODE_ID);
  const shopIds = new Set(text(env.MIAOSHOU_REVIEW_SYNC_SHOP_IDS).split(",").map(text).filter(Boolean));
  const allBoundShops = shopIds.has("*");
  const mode = text(env.MIAOSHOU_REVIEW_SYNC_MODE) || "preview";
  const fromDate = text(env.MIAOSHOU_REVIEW_SYNC_FROM);
  const configuredStart = /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? Date.parse(`${fromDate}T00:00:00${BEIJING}`) : NaN;
  const validStart = !fromDate || (Number.isFinite(configuredStart) && dateAt(configuredStart + 8 * 3600000) === fromDate);
  const enabled = Boolean(nodeId && shopIds.size && validStart && ["preview", "apply"].includes(mode));
  const assigned = (candidate) => enabled && candidate === nodeId;
  const allowedShopId = (id) => Boolean(id && (allBoundShops || shopIds.has(id)));
  const historyStart = (time) => Math.max(time - 90 * DAY, configuredStart || 0);

  function shopScope() {
    const shops = new Map();
    const ambiguous = new Set();
    let unbound = 0;
    for (const shop of getShops()) {
      const id = text(shop.miaoshouShopId);
      if (!allowedShopId(id) || shop.miaoshouBindingStale) {
        if (allBoundShops) unbound += 1;
        continue;
      }
      if (shops.has(id)) ambiguous.add(id);
      shops.set(id, shop);
    }
    for (const id of ambiguous) shops.delete(id);
    const unboundShopCount = allBoundShops ? unbound + ambiguous.size : [...shopIds].filter((id) => !shops.has(id)).length;
    return { shops, unboundShopCount };
  }

  function plan({ recent, history, strategy }) {
    const { shops, unboundShopCount } = shopScope();
    const time = now();
    if (strategy === "marked") {
      const earliestCandidateDate = dateAt(historyStart(time) - DAY);
      const shopIdsByKey = new Map([...shops].map(([id, shop]) => [shop.key, id]));
      const tracked = reviewStore.listReviewOrders({ dateFrom: earliestCandidateDate, onlyMiaoshouManaged: true, excludeShopeeSku: true })
        .map((row) => ({ shopId: shopIdsByKey.get(row.shopKey), orderNo: row.orderNo }))
        .filter((row) => row.shopId && row.orderNo);
      return { mode, unboundShopCount, earliestCandidateDate, tracked };
    }
    const cutoff = dateAt(time - 2 * DAY);
    function page(from, to, cursor) {
      const safeCursor = /^\d{4}-\d{2}-\d{2}/.test(text(cursor?.date)) && text(cursor?.identity)
        ? { date: text(cursor.date).slice(0, 35), identity: text(cursor.identity).slice(0, 400) }
        : null;
      const rows = performanceStore.listMiaoshouReviewCandidates([...shops.keys()], { from, to, cursor: safeCursor, limit: PLAN_SIZE + 1 });
      const batch = rows.slice(0, PLAN_SIZE);
      const last = batch.at(-1);
      return {
        orders: batch.map(({ shopId, orderNo }) => ({ shopId, orderNo })),
        next: rows.length > PLAN_SIZE ? { date: last.date, identity: last.identity } : null,
      };
    }
    return {
      mode,
      unboundShopCount,
      recent: page(new Date(Math.max(Date.parse(cutoff), historyStart(time))).toISOString(), dateAt(time + 2 * DAY), recent),
      history: history === false ? null : page(new Date(historyStart(time)).toISOString(), cutoff, history),
    };
  }

  function reviewAmounts(order, shop) {
    const date = miaoshouBusinessDate(order.paidAt || order.orderStartedAt, order.site || shop.country);
    const currency = COUNTRY_CURRENCY[normalizedCountryKey(shop.country)];
    const amount = order.orderAmount > 0 ? order.orderAmount : order.payAmount > 0 ? order.payAmount : null;
    // 结算时间和非零金额同时出现时，才可区分实际结算和上游的缺失值。
    const receivedAmount = Number.isFinite(Date.parse(order.settledAt)) && order.escrowAmount !== 0 ? order.escrowAmount : null;
    return { date, currencyMatches: Boolean(order.currency && (!currency || currency === order.currency)), amount, receivedAmount };
  }

  function syncShopeeSku({ dryRun = mode === "preview" } = {}) {
    if (!enabled) return { skipped: true };
    const time = now();
    const cutoff = historyStart(time);
    const warehouseCutoff = dateAt(cutoff);
    const candidates = new Map();
    for (const line of getWarehouseOrders()) {
      if (!isShopee(line.platform) || text(line.sku).toLowerCase() !== SHOPEE_REVIEW_SKU ||
          line.status !== "has_out_storage" || !(Number(line.quantity) > 0) ||
          text(line.shippedAt || line.createdAt).slice(0, 10) < warehouseCutoff) continue;
      const orderNo = text(line.externalOrderNo || line.orderNo);
      const country = normalizedCountryKey(line.country);
      if (!orderNo || !country) continue;
      if (!candidates.has(orderNo)) candidates.set(orderNo, new Set());
      candidates.get(orderNo).add(country);
    }
    if (!candidates.size) return { ok: true, dryRun, candidates: 0 };

    const { shops } = shopScope();
    const matches = new Map();
    for (const order of performanceStore.findMiaoshouOrdersByPlatformOrderSns([...candidates.keys()])) {
      const shop = shops.get(order.shopId);
      if (!shop || !isShopee(order.platform) || !isShopee(shop.platform) ||
          !candidates.get(order.platformOrderSn)?.has(normalizedCountryKey(shop.country)) ||
          (order.site && normalizedCountryKey(order.site) !== normalizedCountryKey(shop.country))) continue;
      if (!matches.has(order.platformOrderSn)) matches.set(order.platformOrderSn, []);
      matches.get(order.platformOrderSn).push({ order, shop });
    }
    const rows = [];
    const byMonth = {};
    let outsideWindow = 0;
    let ineligible = 0;
    let missingSettlement = 0;
    let ambiguous = 0;
    for (const matched of matches.values()) {
      if (matched.length !== 1) {
        ambiguous += 1;
        continue;
      }
      const [{ order, shop }] = matched;
      const started = Date.parse(order.orderStartedAt);
      if (!Number.isFinite(started) || started < cutoff || started > time) {
        outsideWindow += 1;
        continue;
      }
      const { date, currencyMatches, amount, receivedAmount } = reviewAmounts(order, shop);
      if (!date || !currencyMatches || amount === null ||
          [order.appOrderStatus, order.platformOrderStatus].some((status) => SHOPEE_CLOSED.test(text(status)))) {
        ineligible += 1;
        continue;
      }
      if (receivedAmount === null) missingSettlement += 1;
      rows.push({ shopKey: shop.key, shopName: shop.displayName, orderNo: order.platformOrderSn,
        date, marked: true, shopeeSku: true, amount, receivedAmount });
      const month = date.slice(0, 7);
      byMonth[month] = (byMonth[month] || 0) + 1;
    }
    const counts = reviewStore.syncMiaoshouReviews(rows, { observedAt: new Date(time).toISOString(), dryRun: dryRun || mode === "preview" });
    return { ok: true, dryRun: dryRun || mode === "preview", candidates: candidates.size, byMonth,
      unmatched: candidates.size - matches.size, ambiguous, outsideWindow, ineligible, missingSettlement, ...counts };
  }

  function ingest(body) {
    const { observations, observedAt } = body ?? {};
    const time = now();
    const observed = Date.parse(observedAt);
    if (!Array.isArray(observations) || !observations.length || observations.length > PLAN_SIZE * 2 ||
        !Number.isFinite(observed) || observed > time + 5 * 60000 || observed < time - DAY) return null;
    const state = new Map();
    for (const row of observations) {
      const shopId = text(row?.shopId);
      const orderNo = text(row?.orderNo);
      if (!allowedShopId(shopId) || !orderNo || orderNo.length > 120 || typeof row.marked !== "boolean") return null;
      const key = orderKey({ shopId, orderNo });
      if (state.has(key) && state.get(key) !== row.marked) return null;
      state.set(key, row.marked);
    }
    const { shops } = shopScope();
    const orderNos = [...new Set(observations.map((row) => text(row.orderNo)))];
    const rows = [];
    let missingSettlement = 0;
    let outsideWindow = 0;
    for (const order of performanceStore.findMiaoshouOrdersByPlatformOrderSns(orderNos)) {
      const key = orderKey({ shopId: order.shopId, orderNo: order.platformOrderSn });
      const shop = shops.get(order.shopId);
      if (!state.has(key)) continue;
      if (Date.parse(order.orderStartedAt) < historyStart(time)) {
        state.delete(key);
        outsideWindow += 1;
        continue;
      }
      if (!shop || !Number.isFinite(Date.parse(order.orderStartedAt))) continue;
      const marked = state.get(key);
      const { date, currencyMatches, amount, receivedAmount } = reviewAmounts(order, shop);
      if (marked && (!date || !currencyMatches)) continue;
      if (marked && receivedAmount === null) missingSettlement += 1;
      rows.push({ shopKey: shop.key, shopName: shop.displayName, orderNo: order.platformOrderSn, date,
        marked, amount, receivedAmount });
      state.delete(key);
    }
    const dryRun = mode === "preview";
    const counts = reviewStore.syncMiaoshouReviews(rows, { observedAt: new Date(observed).toISOString(), dryRun });
    return { ok: true, dryRun, ...counts, unmatched: state.size, missingSettlement, outsideWindow };
  }

  return { assigned, plan, ingest, syncShopeeSku };
}
