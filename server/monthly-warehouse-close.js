
import { eventDateInTimezone } from "./date-time.js";

const metrics = ["shipped", "otherOutbound", "requested", "received", "restocked", "scrapped", "awaitingReceipt", "awaitingDisposition"];
const trialFields = ["bridgeInbound", "bridgeShipped", "bridgeOtherOutbound", "bridgeRestocked"];
const skuKey = (value) => String(value ?? "").trim().toUpperCase();
const rowKey = (warehouseId, sku) => JSON.stringify([warehouseId, sku]);
const sum = (items, field) => items.reduce((total, row) => total + (row[field] ?? 0), 0);
const quantity = (value) => Number.isSafeInteger(value) && value >= 0;

export function monthlyWarehouseEvidence(store, month) {
  if (store?.version !== 1) return null;
  const evidence = store.months?.[month];
  if (evidence?.month !== month || !Number.isFinite(Date.parse(evidence.checkedAt))
      || !Array.isArray(evidence.rows) || !Array.isArray(evidence.shipments)
      || !Array.isArray(evidence.returns) || !Array.isArray(evidence.inbounds)) return null;
  return evidence;
}

export function extendMonthlyWarehouseReport(report, { opening, closing, receipts, evidence, allowedSkus, receiptSources = [] }) {
  const warehouses = new Map(report.coverage.filter((row) => row.shipmentRelevant).map((row) => [row.warehouseId, row]));
  const scopedSkus = new Set(allowedSkus.map(skuKey));
  const searchedSku = skuKey(report.sku);
  const selected = (row) => warehouses.has(row.warehouseId) && row.sku
    && (!scopedSkus.size || scopedSkus.has(row.sku))
    && (!searchedSku || row.sku.includes(searchedSku) || skuKey(row.productName).includes(searchedSku));
  const identity = (id, sku, productName) => ({ warehouseId: id, warehouseName: warehouses.get(id)?.warehouseName, sku, productName: productName || sku });
  const rows = new Map(report.rows.map((row) => [rowKey(row.warehouseId, row.sku), { ...row }]));
  const get = (row) => {
    const key = rowKey(row.warehouseId, row.sku);
    if (!rows.has(key)) rows.set(key, { ...identity(row.warehouseId, row.sku, row.productName), ...Object.fromEntries(metrics.map((field) => [field, 0])) });
    return rows.get(key);
  };

  const aggregateSnapshots = (snapshots) => {
    const totals = new Map();
    for (const [id, snapshot] of snapshots) {
      if (!warehouses.has(id)) continue;
      for (const item of snapshot.rows) {
        const row = identity(id, skuKey(item.sku), item.productName);
        if (!selected(row)) continue;
        const k = rowKey(id, row.sku);
        totals.set(k, (totals.get(k) || 0) + item.totalQty);
        get(row);
      }
    }
    return totals;
  };
  const completeReceipts = new Set(receiptSources.filter((row) => row.monthlyReceiptsComplete).map((row) => row.warehouseId));
  const openingQty = aggregateSnapshots(opening);
  const closingQty = aggregateSnapshots(closing);
  const verified = new Map();
  for (const [id, source] of Object.entries(evidence?.warehouses || {})) {
    if (warehouses.has(id) && source.openingCapturedAt === opening.get(id)?.capturedAt
        && source.closingCapturedAt === closing.get(id)?.capturedAt) verified.set(id, source);
  }
  const historicalRows = (evidence?.rows || []).filter((row) => verified.has(row.warehouseId) && selected(row));
  const historicalBySku = new Map(historicalRows.map((row) => [rowKey(row.warehouseId, row.sku), row]));
  const directDetails = (records) => (records || []).filter((row) => verified.has(row.warehouseId) && selected(row))
    .map((row) => ({ ...row, warehouseName: warehouses.get(row.warehouseId).warehouseName }));
  const shipments = [...report.shipments.filter((row) => !verified.has(row.warehouseId)), ...directDetails(evidence?.shipments)];
  const returns = [...report.returns.filter((row) => !verified.has(row.warehouseId)), ...directDetails(evidence?.returns)];
  const inbounds = directDetails(evidence?.inbounds);
  for (const item of receipts) {
    const row = { ...item, ...identity(item.warehouseId, skuKey(item.sku), item.productName) };
    if (!selected(row) || verified.has(row.warehouseId) || !quantity(row.quantity)) continue;
    const date = eventDateInTimezone(item.receivedAt, warehouses.get(row.warehouseId).timezone);
    if (date >= report.period.from && date < report.period.until) inbounds.push({ ...row, date, source: "WMS 好品上架" });
  }
  const inboundBySku = new Map();
  for (const row of inbounds) {
    if (!selected(row)) continue;
    get(row);
    const k = rowKey(row.warehouseId, row.sku);
    inboundBySku.set(k, (inboundBySku.get(k) || 0) + row.quantity);
  }
  const requestedBySku = new Map();
  for (const row of returns) {
    if (!selected(row) || row.source === "售后已录单" || !quantity(row.expected)) continue;
    get(row);
    const date = eventDateInTimezone(row.initiatedAt, warehouses.get(row.warehouseId).timezone);
    if (date >= report.period.from && date < report.period.until) {
      const k = rowKey(row.warehouseId, row.sku);
      requestedBySku.set(k, (requestedBySku.get(k) || 0) + row.expected);
    }
  }
  for (const source of historicalRows) get(source);
  for (const [k, row] of rows) {
    const historical = historicalBySku.get(k);
    const id = row.warehouseId;
    const audited = verified.get(id);
    if (audited) {
      for (const field of metrics) row[field] = historical?.[field] ?? 0;
      if (!audited.scrapConfirmed) row.scrapped = null;
    } else {
      row.requested = requestedBySku.get(k) || 0;
    }
    row.openingQty = opening.has(id) ? openingQty.get(k) ?? 0 : null;
    row.openingCapturedAt = opening.get(id)?.capturedAt || "";
    row.closingQty = closing.has(id) ? closingQty.get(k) ?? 0 : null;
    row.closingCapturedAt = closing.get(id)?.capturedAt || "";
    row.inboundQty = inboundBySku.get(k) ?? (audited || completeReceipts.has(id) ? 0 : null);
    const coverage = warehouses.get(id);
    const calendarTrial = !audited && completeReceipts.has(id) && coverage.shipmentComplete && coverage.returnComplete
      && !report.exceptions.some((exception) => exception.warehouseId === id);
    row.theoreticalQty = null;
    if (row.openingQty != null && row.closingQty != null) {
      if (audited && (!historical || trialFields.every((field) => quantity(historical[field])))) {
        row.theoreticalQty = row.openingQty + (historical?.bridgeInbound || 0) + (historical?.bridgeRestocked || 0)
          - (historical?.bridgeShipped || 0) - (historical?.bridgeOtherOutbound || 0);
      } else if (calendarTrial) {
        row.theoreticalQty = row.openingQty + row.inboundQty + row.restocked - row.shipped - row.otherOutbound;
      }
    }
    row.balanceBasis = audited ? "verified_window" : calendarTrial ? "calendar_trial" : "";
    row.variance = row.theoreticalQty == null ? null : row.closingQty - row.theoreticalQty;
    row.wmsClosingQty = historical?.wmsClosingQty ?? null;
    row.wmsVariance = historical?.wmsVariance ?? null;
    row.balanceNote = historical?.balanceNote || (row.theoreticalQty == null ? "待核实完整的快照间流水"
      : calendarTrial ? "按自然月流水试算，差额可能含快照边界动作"
        : row.variance ? "待核对库存调整、其他出库及快照口径" : "已确认动作与库存快照对平");
  }
  const ordered = [...rows.values()].sort((a, b) => a.warehouseName.localeCompare(b.warehouseName) || a.sku.localeCompare(b.sku));
  const summarize = (items, id, field) => {
    if (!items.length) return id && verified.has(id) ? 0 : null;
    if (field === "inboundQty") return items.some((row) => row[field] != null) ? sum(items, field) : null;
    return items.every((row) => row[field] != null) ? sum(items, field) : null;
  };
  const fields = ["openingQty", "closingQty", "inboundQty", "theoreticalQty", "variance", "wmsClosingQty", "wmsVariance"];
  const total = (items, id) => Object.fromEntries(fields.map((field) => [field, summarize(items, id, field)]));
  const warehouseBalances = [...warehouses.values()].map((warehouse) => {
    const id = warehouse.warehouseId;
    const items = ordered.filter((row) => row.warehouseId === id);
    const audited = verified.get(id);
    const coverageNote = audited?.note || (items.some((row) => row.theoreticalQty != null)
      ? "按自然月流水试算。快照边界和库存调整待核对。" : "尚缺完整仓库流水。");
    return {
      warehouseId: id, warehouseName: warehouse.warehouseName, ...total(items, id),
      ...Object.fromEntries(metrics.map((field) => [field, summarize(items, id, field)])),
      openingCapturedAt: opening.get(id)?.capturedAt || "", closingCapturedAt: closing.get(id)?.capturedAt || "",
      verifiedAt: audited ? evidence.checkedAt : "", coverageNote,
    };
  });
  const coverage = report.coverage.map((row) => {
    const audited = verified.get(row.warehouseId);
    const closingCapturedAt = closing.get(row.warehouseId)?.capturedAt || "";
    return {
      ...row, closingCapturedAt,
      ...(audited ? { shipmentComplete: true, orderSync: evidence.checkedAt, returnSync: evidence.checkedAt,
        notes: "出库和退货已按 WMS 单据核对。 " + audited.note } : {}),
    };
  });
  return {
    ...report, rows: ordered, shipments, returns, inbounds, coverage,
    exceptions: report.exceptions.filter((row) => !verified.has(row.warehouseId)),
    summary: Object.fromEntries(metrics.map((field) => [field, sum(ordered, field)])),
    balance: total(ordered), warehouseBalances,
    openingComplete: warehouses.size > 0 && [...warehouses.keys()].every((id) => opening.has(id)),
    openingTotal: sum(ordered, "openingQty"),
    completeness: {
      ...report.completeness,
      shipments: coverage.length > 0 && coverage.every((row) => row.shipmentComplete) && !report.exceptions.some((row) => !verified.has(row.warehouseId) && row.reason.startsWith("出库")),
      // A verified quantity from one source does not prove a missing field such as Russian scrap or older returns.
      returns: report.completeness.returns,
      monthEnd: report.completeness.monthEnd,
    },
  };
}
