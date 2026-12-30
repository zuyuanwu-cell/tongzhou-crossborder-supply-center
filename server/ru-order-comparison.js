import { createHash } from "node:crypto";
import { shopDirectoryKey } from "./shop-directory.js";

const text = (value) => String(value ?? "").trim();
const key = (...parts) => JSON.stringify(parts);
const unique = (values) => [...new Set(values.filter(Boolean))];
const units = (items) => items.reduce((total, item) => total + item.quantity, 0);
const quantity = (value) => (Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0);
const amount = (value) => (Number.isFinite(value) ? value : null);
function platformOf(value) {
  const normalized = text(value).toLowerCase();
  return normalized === "wildberries" ? "wb" : normalized;
}

function itemOf(item) {
  return {
    sku: text(item.sku),
    offerId: text(item.offerId),
    quantity: quantity(item.quantity),
    amount: amount(item.amount),
    currency: text(item.currency),
  };
}

function packetOf(order) {
  return {
    date: text(order.date),
    orderId: text(order.orderId),
    orderNo: text(order.orderNo),
    postingNo: text(order.postingNo),
    parentPostingNo: text(order.parentPostingNo),
    basketId: text(order.basketId),
    status: text(order.status),
    fulfillment: text(order.fulfillment),
    cancelled: order.cancelled === true,
    platformWarehouse:
      order.platformWarehouse === true || ["FBO", "FBW"].includes(text(order.fulfillment).toUpperCase()),
    items: (order.items || []).map(itemOf),
  };
}

function eventOf(event) {
  return {
    id: text(event.id),
    date: text(event.date),
    kind: event.kind,
    orderId: text(event.orderId),
    orderNo: text(event.orderNo),
    postingNo: text(event.postingNo),
    sku: text(event.sku),
    quantity: quantity(event.quantity),
    amount: amount(event.amount),
    currency: text(event.currency),
    status: text(event.status),
  };
}

// One ambiguous identifier must never assign an external document to the first order found.
function claim(index, value, group) {
  if (!value) return;
  if (!index.has(value)) index.set(value, group);
  else if (index.get(value) !== group) {
    index.get(value)?.issues.add("订单或包裹标识冲突");
    group.issues.add("订单或包裹标识冲突");
    index.set(value, null);
  }
}

// A WB srid identifies one ordered unit, not its basket. An Ozon order can have many postings.
// Compare complete order line quantities without ever multiplying them by the number of events.
function orderIndex(orders, wb) {
  const groups = new Map(),
    references = new Map(),
    postings = new Map();
  const packets = orders.map(packetOf);
  const orderIds = new Map();
  for (const p of packets) {
    if (!p.orderId || !p.orderNo) continue;
    if (!orderIds.has(p.orderNo)) orderIds.set(p.orderNo, p.orderId);
    else if (orderIds.get(p.orderNo) !== p.orderId) orderIds.set(p.orderNo, null);
  }
  for (const [i, p] of packets.entries()) {
    const id = p.orderId || (!wb && orderIds.get(p.orderNo));
    const identity = id ? key("id", id) : !wb && p.orderNo ? key("no", p.orderNo) : key("missing", i);
    let g = groups.get(identity);
    if (!g) {
      g = {
        orderId: id || "",
        orderNo: p.orderNo,
        basketId: p.basketId,
        date: p.date,
        packets: new Map(),
        wms: new Set(),
        miaoshou: new Set(),
        issues: new Set(),
        covered: new Map(),
        wmsQty: 0,
        events: [],
        refunds: [],
      };
      groups.set(identity, g);
    }
    if (!id && (wb || !p.orderNo)) g.issues.add("缺少平台订单标识");
    if (g.orderNo && p.orderNo && g.orderNo !== p.orderNo) g.issues.add("同一订单对应不同订单号");
    g.orderNo ||= p.orderNo;
    if (p.date && (!g.date || p.date < g.date)) g.date = p.date;
    claim(references, p.orderId, g);
    if (!wb) {
      claim(references, p.orderNo, g);
      claim(references, p.postingNo, g);
      claim(postings, p.postingNo, g);
    }
    const packetKey = wb ? "" : p.postingNo;
    const previous = g.packets.get(packetKey);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(p)) g.issues.add("同一标识的明细不一致");
    } else g.packets.set(packetKey, p);
  }
  for (const g of groups.values()) {
    // A retained split parent and its children must not both contribute units.
    for (const p of g.packets.values()) {
      if (p.parentPostingNo && p.parentPostingNo !== p.postingNo && g.packets.delete(p.parentPostingNo)) {
        g.issues.add("拆包前后记录同时存在，请核对");
      }
    }
    g.parts = [...g.packets.values()];
    g.items = g.parts.flatMap((p) => p.items);
  }
  return { groups, references, postings };
}

// A warehouse return is not a payment. Only completed, independently identified
// Miaoshou refunds can be traced, and only via one seller's verified order.
function linkMiaoshou(index, miaoshou, platform, shopId) {
  const scoped = (row) => platformOf(row.platform) === platform && text(row.shopId) === shopId;
  const byIdentity = new Map(),
    byNumber = new Map();
  for (const order of miaoshou.orders || []) {
    if (!scoped(order)) continue;
    const no = text(order.platformOrderSn),
      id = text(order.identity);
    index.references.get(no)?.miaoshou.add(no);
    byNumber.set(no, byNumber.has(no) ? null : order);
    if (id) byIdentity.set(id, byIdentity.has(id) ? null : order);
  }
  // Count both identifiers before filtering by status. Never pick a side when
  // two rows disagree about completion, amount, currency or the original order.
  const refunds = (miaoshou.returns || []).filter(scoped);
  const counts = new Map();
  const ids = (row) => unique([text(row.identity), text(row.platformReturnSn)]);
  for (const row of refunds) for (const id of ids(row)) counts.set(id, (counts.get(id) || 0) + 1);
  for (const row of refunds) {
    const identifiers = ids(row);
    if (!identifiers.length || identifiers.some((id) => counts.get(id) !== 1)) continue;
    if (row.finalized !== true || (row.statusClass && row.statusClass !== "finalized")) continue;
    if (!Number.isFinite(row.refundAmount) || row.refundAmount <= 0) continue;
    const no = text(row.platformOrderSn);
    const order = byIdentity.get(text(row.orderIdentity));
    if (!order || byNumber.get(no) !== order) continue;
    if (text(row.opOrderId) && text(order.opOrderId) && text(row.opOrderId) !== text(order.opOrderId)) continue;
    const group = index.references.get(no);
    if (!group || group.issues.size) continue;
    const currency = text(row.currency).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency) || text(order.currency).toUpperCase() !== currency) continue;
    if (group.items.some((item) => item.currency && item.currency.toUpperCase() !== currency)) continue;
    // Local fallback identities can contain the shop ID. Do not send them to the UI.
    const serial = text(row.platformReturnSn);
    const id =
      serial && !serial.includes(shopId) && !serial.includes("|")
        ? serial
        : "MS-" + createHash("sha256").update(identifiers[0]).digest("hex").slice(0, 16);
    const date = text(row.finishedAt);
    group.refunds.push({ id, date: Number.isFinite(Date.parse(date)) ? date : "", amount: row.refundAmount, currency });
  }
}

function linkWms(index, facts, links, storeId) {
  const bridge = new Map();
  for (const link of links) {
    const no = text(link.push?.wmsOrderNo);
    const posting = text(link.postingNumber);
    if (!storeId || text(link.storeId) !== storeId || !no || !["linked", "pushed"].includes(link.push.status)) continue;
    const group = index.postings.get(posting);
    if (!group) continue;
    if (
      (text(link.orderId) && group.orderId && text(link.orderId) !== group.orderId) ||
      (text(link.orderNumber) && group.orderNo && text(link.orderNumber) !== group.orderNo)
    ) {
      group.issues.add("履约连接与平台订单标识不一致");
      continue;
    }
    if (bridge.has(no) && bridge.get(no)?.posting !== posting) {
      bridge.get(no)?.group.issues.add("同一 WMS 单号关联多个包裹");
      group.issues.add("同一 WMS 单号关联多个包裹");
      bridge.set(no, null);
    } else bridge.set(no, { group, posting });
  }
  const seen = new Map(),
    documents = new Map();
  for (const fact of facts) {
    const no = text(fact.orderNo);
    const refs = unique([no, text(fact.externalOrderNo), text(fact.referenceNo)]);
    const link = bridge.get(no);
    const matches = new Set(refs.map((ref) => index.references.get(ref)).filter(Boolean));
    if (link) matches.add(link.group);
    if (!matches.size) continue;
    if (matches.size > 1 || link === null || refs.some((ref) => index.references.get(ref) === null)) {
      for (const g of matches) g.issues.add("WMS 关联标识冲突");
      continue;
    }
    const [g] = matches;
    const targets = unique([...refs.filter((ref) => index.postings.has(ref)), link?.posting]);
    const wms = no || refs[0];
    const origin = key(fact.sourceSystem, fact.warehouseId, fact.sourceOrderId || fact.orderId || wms);
    const doc = documents.get(wms);
    if (doc && (doc.origin !== origin || doc.group !== g)) {
      doc.group.issues.add("同号 WMS 单据来源不唯一");
      g.issues.add("同号 WMS 单据来源不唯一");
    } else documents.set(wms, { origin, group: g });
    const line = text(fact.id) || text(fact.sourceLineId || fact.lineId);
    const qty = quantity(fact.quantity);
    if (line) {
      const id = key(origin, line);
      const signature = key(wms, targets, qty, fact.sku);
      const prev = seen.get(id);
      if (prev) {
        if (prev.signature !== signature || prev.g !== g) {
          prev.g.issues.add("WMS 行标识冲突");
          g.issues.add("WMS 行标识冲突");
        }
        continue;
      }
      seen.set(id, { signature, g });
    }
    g.wms.add(wms);
    if (!qty) g.issues.add("WMS 件数缺失");
    if (targets.length > 1) g.issues.add("WMS 单据包裹标识冲突");
    if (targets.length === 1) g.covered.set(targets[0], (g.covered.get(targets[0]) || 0) + qty);
    g.wmsQty += qty;
  }
}

function linkEvents(index, events, wb, inPeriod) {
  const seen = new Map(),
    orphanEvents = [],
    periodEvents = [];
  for (const raw of events) {
    if (!["sale", "return"].includes(raw.kind)) continue;
    const e = eventOf(raw);
    const id = e.id ? key(e.kind, e.id) : Symbol();
    const previous = seen.get(id);
    if (!previous) seen.set(id, { e, conflict: false });
    else if (JSON.stringify(previous.e) !== JSON.stringify(e)) previous.conflict = true;
  }
  for (const { e, conflict } of seen.values()) {
    const ref = wb ? e.orderId : e.postingNo || e.orderId || e.orderNo;
    const g = index.references.get(ref);
    const lines = !wb && e.postingNo ? g?.packets.get(e.postingNo)?.items : g?.items;
    const sameSku = !e.sku || !lines?.some((item) => item.sku) || lines.some((item) => item.sku === e.sku);
    const valid =
      g &&
      !conflict &&
      e.id &&
      sameSku &&
      (!e.orderId || e.orderId === g.orderId) &&
      (wb || !e.orderNo || e.orderNo === g.orderNo) &&
      (wb || !e.postingNo || g.packets.has(e.postingNo));
    let event;
    if (valid) {
      event = { ...e, orderId: g.orderId, orderNo: g.orderNo, orderDate: g.date };
      g.events.push(event);
    } else {
      const reason = conflict
        ? "销退事件标识冲突"
        : !e.id
          ? "缺少销退事件标识"
          : !sameSku
            ? "销退商品与原单不一致"
            : g || g === null
              ? "销退事件与原单标识冲突"
              : "未找到对应原单";
      event = { ...e, orderDate: "", reason };
      if (inPeriod(e.date)) orphanEvents.push(event);
      if (g) g.issues.add(reason);
    }
    if (inPeriod(e.date)) periodEvents.push(event);
  }
  return { orphanEvents, periodEvents };
}

function classify(g) {
  const allCancelled = g.parts.every((p) => p.cancelled);
  const platformWarehouse = g.parts.every((p) => p.platformWarehouse);
  if (g.issues.size) return ["review", [...g.issues].join("；")];
  if (allCancelled || platformWarehouse) {
    if (g.wms.size) return ["review", allCancelled ? "已取消仍有 WMS 出库" : "平台仓仍有自仓出库，请核对"];
    return ["exempt", allCancelled ? "已取消，无需核对出库" : "平台仓履约，无需自仓出库"];
  }
  if (g.parts.some((p) => p.cancelled || p.platformWarehouse)) return ["review", "部分取消或混合履约，请按包裹核对"];
  if (!g.wms.size) {
    if (
      !g.events.length &&
      g.parts.every((p) => /^(created|new|pending|awaiting_packaging|awaiting_deliver|待发货)$/i.test(p.status))
    ) {
      return ["review", "待发货，暂不判断缺单"];
    }
    if (!g.events.length && g.parts.every((p) => p.status === "ordered"))
      return ["review", "仅有下单记录，待核对发货状态"];
    return ["review", g.miaoshou.size ? "已关联妙手，尚未核对 WMS 出库" : "未找到唯一的 WMS 出库依据"];
  }
  if (!g.items.length || g.items.some((i) => !i.quantity) || units(g.items) !== g.wmsQty)
    return ["review", "平台与 WMS 件数不一致或缺失"];
  if (g.parts.length > 1 && g.parts.some((p) => !p.postingNo || g.covered.get(p.postingNo) !== units(p.items))) {
    return ["review", "拆包出库依据不完整或包裹件数不一致"];
  }
  return ["matched", "同店强标识与出库件数一致"];
}

// The caller supplies one verified seller scope. This read-only result is never an order fact.
export function compareRuOrders({
  platform,
  shopKey,
  storeId,
  miaoshouShopId,
  orders = [],
  events = [],
  facts = [],
  postings = [],
  miaoshou = {},
  dateFrom = "",
  dateTo = "",
}) {
  const wb = platform === "wb";
  const sameShop = (row) =>
    (!row.shopKey || row.shopKey === shopKey) && (!row.platform || platformOf(row.platform) === platform);
  const inPeriod = (date) => (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
  const index = orderIndex(orders.filter(sameShop), wb);
  if (shopKey && ["wb", "ozon"].includes(platform)) {
    const scoped = facts.filter(
      (f) => platformOf(f.platform) === platform && (f.shopKey || shopDirectoryKey(f)) === shopKey,
    );
    if (text(miaoshouShopId)) linkMiaoshou(index, miaoshou, platform, text(miaoshouShopId));
    linkWms(index, scoped, wb ? [] : postings, text(storeId));
  }
  const { orphanEvents, periodEvents } = linkEvents(index, events.filter(sameShop), wb, inPeriod);
  const rows = [];
  for (const g of index.groups.values()) {
    if (!inPeriod(g.date)) continue;
    const [match, reason] = classify(g);
    rows.push({
      date: g.date,
      orderId: g.orderId,
      orderNo: g.orderNo,
      basketId: g.basketId,
      postings: unique(g.parts.map((p) => p.postingNo)),
      fulfillment: unique(g.parts.map((p) => p.fulfillment)).join(" / "),
      status: unique(g.parts.map((p) => p.status)).join(" / "),
      match,
      reason,
      items: g.items,
      wms: [...g.wms],
      miaoshou: [...g.miaoshou],
      events: g.events,
      refunds: g.refunds,
    });
  }
  const summary = {
    total: rows.length,
    matched: 0,
    review: 0,
    exempt: 0,
    units: rows.reduce((n, r) => n + units(r.items), 0),
    baskets: wb ? unique(rows.map((r) => r.basketId)).length : 0,
    postings: unique(rows.flatMap((r) => r.postings)).length,
    returns: periodEvents.filter((e) => e.kind === "return").length,
  };
  for (const row of rows) summary[row.match]++;
  return { rows, summary, orphanEvents, periodEvents };
}
