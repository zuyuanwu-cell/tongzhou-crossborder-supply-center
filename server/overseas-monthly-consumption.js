import { addBusinessDays, eventDateInTimezone, safeTimezone } from "./date-time.js";
import { normalizeReturnIdentifier } from "./warehouse-return-query.js";
import { openingBasisForDate } from "./opening-inventory-snapshot.js";

const number = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const text = (value) => String(value ?? "").trim();
const skuKey = (value) => normalizeReturnIdentifier(value).toUpperCase();
const key = (...parts) => JSON.stringify(parts);
const inactive = (status) => ["draft", "cancelled", "canceled"].includes(text(status).toLowerCase());
const countryTimezones = { "俄罗斯": "Europe/Moscow", "印尼": "Asia/Jakarta", "印度尼西亚": "Asia/Jakarta", "越南": "Asia/Ho_Chi_Minh", "马来西亚": "Asia/Kuala_Lumpur", "泰国": "Asia/Bangkok", "菲律宾": "Asia/Manila" };
const quantities = ["shipped", "otherOutbound", "received", "restocked", "scrapped", "awaitingReceipt", "awaitingDisposition"];
const eventFields = [["received", "receivedAt"], ["restocked", "restockedAt"], ["scrapped", "scrappedAt"]];
const zero = () => Object.fromEntries(quantities.map((field) => [field, 0]));

export function monthlyWarehouseTimezone(warehouse) {
  return safeTimezone(warehouse.timezone, countryTimezones[warehouse.country] || "Asia/Shanghai");
}

export function monthlyPeriod(month) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("请选择有效的月份。");
  const from = month + "-01";
  const next = new Date(from + "T00:00:00Z");
  next.setUTCMonth(next.getUTCMonth() + 1);
  const until = next.toISOString().slice(0, 10);
  return { month, from, until, to: addBusinessDays(until, -1) };
}

export function returnOrderKey(order) {
  const legacyId = order.providerId === "sea_wms" ? text(order.id).match(/:(\d+)$/)?.[1] : "";
  const reference = text(order.warehouseReturnId || legacyId || order.returnOrderNumber || order.id);
  const warehouseId = text(order.warehouseId);
  return reference && warehouseId ? key(warehouseId, reference) : "";
}

function returnObservation(order, observedAt) {
  const counts = new Map();
  const lines = (order.items || []).map((item) => {
    const sku = skuKey(item.sku);
    const lineId = text(item.id);
    const identity = key(sku, lineId);
    counts.set(identity, (counts.get(identity) || 0) + 1);
    return {
      identity,
      sku,
      productName: text(item.productName),
      expected: item.monthly?.expected ?? null,
      received: item.monthly?.received ?? null,
      restocked: item.monthly?.restocked ?? null,
      scrapped: item.monthly?.scrapped ?? null,
      receivedAt: text(item.monthly?.receivedAt),
      restockedAt: text(item.monthly?.restockedAt),
      scrappedAt: text(item.monthly?.scrappedAt),
    };
  }).sort((a, b) => a.identity.localeCompare(b.identity));
  return {
    observedAt,
    status: text(order.status),
    originalOrderNumber: text(order.originalOrderNumber),
    returnOrderNumber: text(order.returnOrderNumber),
    trackingNumber: text(order.trackingNumber),
    initiatedAt: text(order.submittedAt || order.createdAt),
    completedAt: text(order.completedAt),
    cancelledAt: text(order.cancelledAt),
    lines: lines.map((line) => ({ ...line, ambiguous: counts.get(line.identity) > 1 })),
  };
}

export function recordMonthlyReturns(history, orders, observedAt) {
  const result = { ...history };
  for (const order of orders) {
    const id = returnOrderKey(order);
    if (!id) continue;
    const entry = result[id] || { warehouseId: order.warehouseId, versions: [] };
    const latest = entry.versions.at(-1);
    const next = returnObservation(order, observedAt);
    if (latest && latest.observedAt > observedAt) continue;
    if (latest && JSON.stringify({ ...latest, observedAt }) === JSON.stringify(next)) continue;
    result[id] = { ...entry, versions: [...entry.versions, next] };
  }
  return result;
}

export async function readMonthlyReturnWindow(from, to, read, splitIncomplete) {
  const result = await read(from, to);
  if (result.complete !== false) {
    return { orders: result.orders || [], pagesRead: result.pagesRead || 0, windows: [{ from, to }] };
  }
  if (!splitIncomplete || from >= to) return { orders: [], pagesRead: result.pagesRead || 0, windows: [] };
  const days = Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const middle = addBusinessDays(from, Math.floor(days / 2));
  const left = await readMonthlyReturnWindow(from, middle, read, true);
  const right = await readMonthlyReturnWindow(addBusinessDays(middle, 1), to, read, true);
  return {
    orders: [...left.orders, ...right.orders],
    pagesRead: (result.pagesRead || 0) + left.pagesRead + right.pagesRead,
    windows: [...left.windows, ...right.windows],
  };
}

export function mergeMonthlyCoverage(windows, window) {
  const result = [];
  for (const item of [...(windows || []), window].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = result.at(-1);
    if (last && item.from <= addBusinessDays(last.to, 1)) {
      if (item.to > last.to) last.to = item.to;
    } else result.push({ from: item.from, to: item.to });
  }
  return result;
}

function orderRefs(order) {
  return [...new Set([order.platformOrderSn, order.externalOrderNo, order.originalOrderNumber, order.orderNo, order.orderId,
    order.referenceNo, order.refrenceNo].map(normalizeReturnIdentifier).filter(Boolean))];
}

export function shipmentKind(order) {
  const type = text(order.outboundType || order.type).toLowerCase();
  if (/^(order|sale|sales|customer_order|platform_order)$/.test(type)) return "shipped";
  if (/other|b2b|fbo|stockup|transfer|reship|replacement|补发|调拨|备货/.test(type)) return "otherOutbound";
  return order.platformOrderSn || order.externalOrderNo || text(order.platform) ? "shipped" : "otherOutbound";
}

export function monthlyOutboundRows(orders) {
  const confirmedSeaRows = new Map();
  for (const order of orders) {
    if (order.providerId !== "sea_wms" || !order.orderId || !order.goodsSkuId
        || text(order.lineId) !== text(order.goodsSkuId) || /cancel|void|已取消/.test(text(order.status).toLowerCase())) continue;
    const id = key(order.warehouseId, text(order.orderId), skuKey(order.sku));
    const quantities = confirmedSeaRows.get(id) || new Set();
    quantities.add(number(order.quantity ?? order.shippedQty));
    confirmedSeaRows.set(id, quantities);
  }
  return orders.filter((order) => {
    if (order.providerId !== "sea_wms" || !order.orderId || order.goodsSkuId) return true;
    const sku = skuKey(order.sku);
    const orderNo = text(order.platformOrderSn || order.externalOrderNo || order.orderNo);
    const legacyPrefix = orderNo + "-" + sku + "-";
    const line = text(order.lineId);
    if (!orderNo || !line.toUpperCase().startsWith(legacyPrefix.toUpperCase()) || !/^\d+$/.test(line.slice(legacyPrefix.length))) return true;
    const id = key(order.warehouseId, text(order.orderId), sku);
    return !confirmedSeaRows.get(id)?.has(number(order.quantity ?? order.shippedQty));
  });
}

function versionLine(version, identity) {
  return version?.lines.find((item) => item.identity === identity && !item.ambiguous);
}

function monthlyMovements(versions, line, field, dateField, date, inPeriod, flag) {
  let previous = 0;
  let lastDate = "";
  let sum = 0;
  for (const version of versions) {
    const current = versionLine(version, line.identity);
    const value = current?.[field];
    if (value == null || value === previous) continue;
    const at = date(current[dateField]);
    const observed = date(version.observedAt);
    // A repeatedly reported old event date cannot date a newly observed increment.
    if (!at || (value > previous && at === lastDate && at !== observed)) {
      if (!at || inPeriod(at) || inPeriod(observed)) flag("处置变化缺少可确认的发生日期");
    } else if (inPeriod(at)) sum += value - previous;
    previous = value;
    lastDate = at;
  }
  if (sum < 0) flag("当月退货数量存在跨期更正");
  return Math.max(0, sum);
}

function monthEndQuantities(versions, line, until, date, flag) {
  const relevant = versions.filter((version) => date(version.observedAt) < until);
  const before = relevant.at(-1);
  const latest = versions.at(-1);
  const old = versionLine(before, line.identity);
  const started = date(before?.initiatedAt || latest.initiatedAt);
  const cancelled = date(latest.cancelledAt);
  if ((started && started >= until) || (cancelled && cancelled < until) || (before && inactive(before.status))) return [0, 0];
  if (!started) {
    flag("缺少退货发起日期，无法确认月末余额");
    return [0, 0];
  }
  if (inactive(latest.status) && !cancelled && !before) {
    flag("缺少状态变更时间，无法确认月末余额");
    return [0, 0];
  }
  const amounts = {};
  for (const [field, dateField] of eventFields) {
    const latestValue = line[field];
    const knownBefore = old?.[field];
    const at = date(line[dateField]);
    if (latestValue === knownBefore || (latestValue === 0 && knownBefore == null)) amounts[field] = latestValue;
    else if (at && at < until && !relevant.some((version) => date(version.observedAt) >= at && versionLine(version, line.identity)?.[field] !== latestValue)) {
      amounts[field] = latestValue;
    } else if (at && at >= until && (knownBefore != null || !before)) {
      amounts[field] = knownBefore ?? 0;
      if (knownBefore == null && latestValue > 0) flag("缺少月末前的退货状态记录");
    } else {
      amounts[field] = knownBefore;
      flag("月末退货状态缺少完整时间记录");
    }
  }
  const expected = old?.expected ?? line.expected;
  if (expected == null || amounts.received == null) flag("月末应退数量或实收数量缺失");
  if (!before && date(latest.observedAt) >= until && (!date(line.receivedAt) && line.received !== 0)) flag("缺少历史签收记录，无法确认月末余额");
  return [
    expected != null && amounts.received != null ? Math.max(0, expected - amounts.received) : 0,
    amounts.received != null && amounts.restocked != null && amounts.scrapped != null ? Math.max(0, amounts.received - amounts.restocked - amounts.scrapped) : 0,
  ];
}

export function buildMonthlyConsumption({
  month, mode, warehouseId = "", sku = "", warehouses, orders, returnOrders, returnHistory = {}, tickets = [], sources = {}, openingRows = [], allowedSkus = [], now = new Date(),
}) {
  const period = monthlyPeriod(month);
  const openingBasis = openingBasisForDate(period.from);
  if (!["shipment", "warehouse"].includes(mode)) throw new Error("请选择有效的统计口径。");
  const inPeriod = (value) => value && value >= period.from && value < period.until;
  const warehouseMap = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  if (warehouseId && !warehouseMap.has(warehouseId)) throw new Error("仓库不存在或超出当前账号权限。");
  const timezones = new Map(warehouses.map((warehouse) => [warehouse.id, monthlyWarehouseTimezone(warehouse)]));
  const dateFormatters = new Map([...timezones].map(([id, timeZone]) => [id, new Intl.DateTimeFormat("sv-SE", { timeZone })]));
  const dateFor = (id, value) => {
    if (!value || !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return eventDateInTimezone(value, timezones.get(id));
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? dateFormatters.get(id).format(timestamp) : "";
  };
  const skuFilter = skuKey(sku);
  const scopedSkus = new Set(allowedSkus.map(skuKey));
  const skuAllowed = (value) => !scopedSkus.size || scopedSkus.has(value);
  const selected = (row) => (!warehouseId || row.warehouseId === warehouseId) && (!skuFilter || row.sku.includes(skuFilter) || row.productName.toUpperCase().includes(skuFilter));
  const groups = new Map(), shipmentIndex = new Map(), outboundKeys = new Set();
  const shipments = [], returns = [], exceptions = [];
  let returnDetailsPartial = false;
  const makeRow = (id, value, name) => ({ warehouseId: id, warehouseName: warehouseMap.get(id)?.name || id, sku: value, productName: name || value });
  function accumulate(row, values) {
    const id = key(row.warehouseId, row.sku);
    const group = groups.get(id) || { ...row, ...zero() };
    for (const field of quantities) group[field] += number(values[field]);
    groups.set(id, group);
  }
  const openingBySku = new Map();
  for (const item of openingRows) {
    if (!warehouseMap.has(item.warehouseId) || !sources[item.warehouseId]?.openingCapturedAt) continue;
    const row = makeRow(item.warehouseId, skuKey(item.sku), text(item.productName));
    if (!row.sku || !skuAllowed(row.sku) || !selected(row)) continue;
    const id = key(row.warehouseId, row.sku);
    openingBySku.set(id, (openingBySku.get(id) || 0) + number(item.totalQty));
    accumulate(row, {});
  }
  function exception(row, reason) {
    if (selected(row)) exceptions.push({ ...row, reason });
  }
  for (const order of monthlyOutboundRows(orders)) {
    const id = text(order.warehouseId);
    if (!warehouseMap.has(id)) continue;
    const normalizedSku = skuKey(order.sku);
    if (!skuAllowed(normalizedSku) || /cancel|void|已取消/.test(text(order.status).toLowerCase())) continue;
    const row = makeRow(id, normalizedSku, text(order.productName));
    const verified = order.verifiedShippedAt ?? (order.providerId === "sea_wms" ? order.shippedAt : "");
    const day = verified ? dateFor(id, verified) : "";
    const kind = shipmentKind(order);
    const orderNo = text(order.platformOrderSn || order.externalOrderNo || order.orderNo || order.orderId);
    const lineKey = key(id, text(order.orderId) || orderNo, text(order.lineId), normalizedSku);
    if (!day || !normalizedSku || !orderNo || !text(order.lineId)) {
      if (inPeriod(day || dateFor(id, order.shippedAt || order.createdAt))) exception({ ...row, orderNo }, "出库缺少可确认的发货日期、SKU 或单号");
      continue;
    }
    if (outboundKeys.has(lineKey)) continue;
    outboundKeys.add(lineKey);
    const entry = { ...row, date: day, orderNo, wmsOrderNo: text(order.orderNo || order.orderId), quantity: number(order.quantity ?? order.shippedQty), kind, shippedAt: text(verified) };
    if (kind === "shipped") {
      for (const ref of orderRefs(order)) {
        const indexKey = key(ref, normalizedSku);
        const candidates = shipmentIndex.get(indexKey) || [];
        candidates.push(entry);
        shipmentIndex.set(indexKey, candidates);
      }
    }
    if (inPeriod(day) && selected(entry)) {
      shipments.push(entry);
      accumulate(entry, { [kind]: entry.quantity });
    }
  }

  const latestReturns = new Map(returnOrders.map((order) => [returnOrderKey(order), order]).filter(([id]) => id));
  const returnIds = new Set([...latestReturns.keys(), ...Object.keys(returnHistory)]);
  const wmsOrderSkus = new Set();
  const provisionalKeys = new Set();
  function shipmentFor(reference, lineSku) {
    const candidates = shipmentIndex.get(key(normalizeReturnIdentifier(reference), lineSku)) || [];
    const groups = new Map(candidates.map((row) => [key(row.warehouseId, row.orderNo, row.date.slice(0, 7)), row]));
    return groups.size === 1 ? groups.values().next().value : null;
  }
  function presentReturn(receivingId, line, version, versions, source) {
    const receiving = makeRow(receivingId, line.sku, line.productName);
    const shipment = shipmentFor(version.originalOrderNumber, line.sku);
    const row = mode === "shipment" && shipment ? makeRow(shipment.warehouseId, line.sku, line.productName || shipment.productName) : receiving;
    const date = (value) => dateFor(receivingId, value);
    const detail = { ...row, source, receivingWarehouse: receiving.warehouseName, shippingWarehouse: shipment?.warehouseName || "",
      orderNo: version.originalOrderNumber, returnNo: version.returnOrderNumber, trackingNumber: version.trackingNumber,
      shippingDate: shipment?.date || "", initiatedAt: version.initiatedAt, receivedAt: line.receivedAt,
      restockedAt: line.restockedAt, scrappedAt: line.scrappedAt, expected: line.expected };
    if (!skuAllowed(line.sku) || !selected(row)) return;
    const relevant = inPeriod(date(version.initiatedAt)) || eventFields.some(([, field]) => inPeriod(date(line[field])));
    if (mode === "shipment" && (!shipment || !inPeriod(shipment.date))) {
      if (!shipment && relevant) exception(detail, "退货无法唯一关联原订单和 SKU");
      return;
    }
    if (!line.sku || line.ambiguous) {
      if (mode === "shipment" || relevant) {
        exception(detail, "退货 SKU 缺失或明细标识重复");
        returnDetailsPartial = true;
      }
      return;
    }
    if (mode === "warehouse" && date(version.initiatedAt) >= period.until) return;
    const completed = date(version.completedAt);
    if (mode === "warehouse" && !relevant && completed && completed < period.from && !line.receivedAt &&
      ["restocked", "scrapped", "mixed"].includes(version.status) && line.received == null) return;
    if (mode === "warehouse" && inactive(version.status) && !line.received && versions.every((item) => inactive(item.status))) return;
    if (mode === "warehouse" && !relevant && date(version.observedAt) < period.from &&
      (inactive(version.status) || (line.received >= line.expected && line.restocked != null && line.scrapped != null &&
        line.restocked + line.scrapped >= line.received))) return;
    const reasons = new Set();
    const flag = (reason) => reasons.add(reason);
    const amounts = {};
    if (mode === "shipment") {
      if (inactive(version.status)) return;
      for (const [field] of eventFields) {
        if (line[field] == null) flag("仓库未提供可确认的" + ({ received: "实收", restocked: "上架", scrapped: "报废" })[field] + "数量");
        amounts[field] = number(line[field]);
      }
      if (line.expected == null) flag("缺少应退数量");
      amounts.awaitingReceipt = line.expected != null && line.received != null ? Math.max(0, line.expected - line.received) : 0;
      amounts.awaitingDisposition = eventFields.every(([field]) => line[field] != null)
        ? Math.max(0, amounts.received - amounts.restocked - amounts.scrapped) : 0;
    } else {
      for (const [field, dateField] of eventFields) amounts[field] = monthlyMovements(versions, line, field, dateField, date, inPeriod, flag);
      const cutoff = period.until > date(now.toISOString()) ? addBusinessDays(date(now.toISOString()), 1) : period.until;
      [amounts.awaitingReceipt, amounts.awaitingDisposition] = monthEndQuantities(versions, line, cutoff, date, flag);
      if (relevant && eventFields.some(([field]) => line[field] == null)) flag("仓库未提供完整的实收或已执行处置数量");
      if (!relevant && !Object.values(amounts).some(Boolean) && date(version.observedAt) < period.from && !reasons.size) return;
    }
    if (line.received != null && line.restocked != null && line.scrapped != null && (line.restocked + line.scrapped) > line.received) {
      flag("上架与报废合计超过实收数量");
      amounts.restocked = 0;
      amounts.scrapped = 0;
    }
    if (reasons.size) {
      returnDetailsPartial = true;
      for (const reason of reasons) exception(detail, reason);
    }
    if (!relevant && mode === "warehouse" && !Object.values(amounts).some(Boolean) && !reasons.size) return;
    const saved = { ...detail, ...zero(), ...amounts, notes: [...reasons].join(" / ") };
    returns.push(saved);
    accumulate(row, amounts);
  }

  for (const id of returnIds) {
    const order = latestReturns.get(id);
    const history = returnHistory[id];
    const receivingId = order?.warehouseId || history?.warehouseId;
    if (!warehouseMap.has(receivingId)) continue;
    const observedAt = sources[receivingId]?.returns?.syncedAt || now.toISOString();
    const versions = history?.versions?.length ? history.versions : [returnObservation(order, observedAt)];
    const latest = versions.at(-1);
    const latestLines = new Map();
    for (const version of versions) for (const line of version.lines) latestLines.set(line.identity, line);
    for (const line of latestLines.values()) {
      if (!skuAllowed(line.sku)) continue;
      if (latest.status !== "draft") wmsOrderSkus.add(key(normalizeReturnIdentifier(latest.originalOrderNumber), line.sku));
      if (mode === "shipment" && !versionLine(latest, line.identity) && !line.ambiguous) continue;
      presentReturn(receivingId, line, latest, versions, "WMS");
    }
  }
  for (const ticket of tickets) {
    const id = text(ticket.warehouseId);
    const reason = text(ticket.secondaryReason);
    if (!warehouseMap.has(id) || inactive(ticket.status) || !/^(客户退全款且退货|full_refund_and_return)$/.test(reason)) continue;
    for (const item of ticket.originalItems || []) {
      const itemSku = skuKey(item.sku);
      const originalOrderNumber = text(ticket.originalOrderNumber || ticket.orderNumber);
      const matchKey = key(normalizeReturnIdentifier(originalOrderNumber), itemSku);
      const expected = number(item.affectedQty);
      if (!itemSku || !skuAllowed(itemSku) || !originalOrderNumber || !expected || wmsOrderSkus.has(matchKey)) continue;
      const observedRow = makeRow(id, itemSku, text(item.productName));
      const shipment = shipmentFor(originalOrderNumber, itemSku);
      const relevant = mode === "shipment" ? shipment && inPeriod(shipment.date) : dateFor(id, ticket.createdAt) < period.until;
      const provisionalKey = key(id, matchKey);
      if (provisionalKeys.has(provisionalKey)) {
        if (relevant) exception({ ...observedRow, orderNo: originalOrderNumber }, "同一订单 SKU 有多笔售后记录，待核对应退数量");
        continue;
      }
      provisionalKeys.add(provisionalKey);
      const line = { identity: matchKey, sku: itemSku, productName: text(item.productName), expected, received: 0, restocked: 0, scrapped: 0 };
      const version = { initiatedAt: ticket.createdAt, observedAt: ticket.createdAt, status: ticket.status,
        originalOrderNumber, returnOrderNumber: text(ticket.ticketNo || ticket.id), trackingNumber: "", lines: [line] };
      presentReturn(id, line, version, [version], "售后已录单");
    }
  }

  const coverage = warehouses.filter((item) => mode === "shipment" || !warehouseId || item.id === warehouseId).map((warehouse) => {
    const source = sources[warehouse.id] || {};
    const localDate = dateFor(warehouse.id, now.toISOString());
    const end = localDate < period.to ? localDate : period.to;
    const covered = (windows, from, to) => (windows || []).some((window) => window.from <= from && window.to >= to);
    const shipmentRelevant = !warehouseId || warehouse.id === warehouseId;
    const shipmentComplete = shipmentRelevant && covered(source.shipments?.windows, period.from, end) && !source.shipments?.error;
    const returnsEnd = mode === "shipment" ? localDate : end;
    const returnComplete = covered(source.returns?.windows, period.from, returnsEnd) && !source.returns?.error;
    return {
      warehouseId: warehouse.id, warehouseName: warehouse.name, timezone: monthlyWarehouseTimezone(warehouse),
      shipmentRelevant, shipmentComplete, returnComplete, orderSync: shipmentRelevant ? source.shipments?.syncedAt || "" : "", returnSync: source.returns?.syncedAt || "",
      openingCapturedAt: shipmentRelevant ? source.openingCapturedAt || "" : "",
      earliestReturn: source.returns?.windows?.[0]?.from || "",
      notes: [shipmentRelevant && (source.shipments?.error || (!shipmentComplete && "出库覆盖不足")),
        source.returns?.error || (!returnComplete && "退货覆盖不足"),
        shipmentRelevant && source.openingSource && "期初取" + source.openingSource,
        shipmentRelevant && !source.openingCapturedAt && (openingBasis === "formal" ? "缺少月初 03:00 正式快照" : "月初 1 日无留存库存明细")].filter(Boolean).join(" / "),
    };
  });
  const rows = [...groups.values()].map((row) => ({
    ...row,
    openingCapturedAt: sources[row.warehouseId]?.openingCapturedAt || "",
    openingQty: sources[row.warehouseId]?.openingCapturedAt ? openingBySku.get(key(row.warehouseId, row.sku)) ?? 0 : null,
  })).sort((a, b) => a.warehouseName.localeCompare(b.warehouseName) || a.sku.localeCompare(b.sku));
  const openingCoverage = coverage.filter((row) => row.shipmentRelevant);
  const openingComplete = openingCoverage.length > 0 && openingCoverage.every((row) => row.openingCapturedAt);
  const openingTotal = rows.reduce((total, row) => total + (row.openingQty || 0), 0);
  const summary = zero();
  for (const row of rows) for (const field of quantities) summary[field] += row[field];
  return { period, mode, warehouseId, sku, generatedAt: now.toISOString(), rows, summary, coverage, shipments, returns, exceptions, openingBasis, openingComplete, openingTotal,
    completeness: {
      shipments: openingCoverage.length > 0 && openingCoverage.every((row) => row.shipmentComplete) && !exceptions.some((row) => row.reason.startsWith("出库")),
      returns: coverage.length > 0 && coverage.every((row) => row.returnComplete) && !returnDetailsPartial && !exceptions.some((row) => !row.reason.startsWith("出库")),
      monthEnd: mode === "warehouse" && coverage.length > 0 && coverage.every((row) => row.returnComplete && row.earliestReturn < period.from) && !returnDetailsPartial,
    },
  };
}
