
const returnMetrics = ["requested", "received", "restocked", "scrapped", "awaitingReceipt", "awaitingDisposition"];
const listKey = (warehouseId, sku) => JSON.stringify([warehouseId, sku]);
const qty = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;

export function applyAnnualWarehouseReview(report, store, allowedSkus = []) {
  const review = store?.version === 1 ? store.months?.[report.period.month] : null;
  if (report.mode !== "warehouse" || !review || !Array.isArray(review.returns) || !Array.isArray(review.issues)) return report;
  const scope = new Set(allowedSkus.map((sku) => String(sku).toUpperCase()));
  const warehouseMap = new Map(report.coverage.filter((row) => row.shipmentRelevant).map((row) => [row.warehouseId, row.warehouseName]));
  const skuFilter = (report.sku || "").toUpperCase();
  const allowed = (row) => warehouseMap.has(row.warehouseId) && (!scope.size || scope.has(row.sku))
    && (!skuFilter || row.sku?.includes(skuFilter) || row.productName?.toUpperCase().includes(skuFilter));
  const reviewed = new Map(Object.entries(review.warehouses || {}).filter(([id, value]) =>
    warehouseMap.has(id) && value?.returns && Object.values(value.returns).every((period) => ["verified", "partial"].includes(period))));
  const scopedReturns = review.returns.filter((row) => reviewed.has(row.warehouseId) && allowed(row));
  const changes = new Map();
  const rows = new Map(report.rows.map((row) => [listKey(row.warehouseId, row.sku), { ...row }]));
  for (const row of scopedReturns) {
    const id = listKey(row.warehouseId, row.sku);
    if (!rows.has(id)) rows.set(id, {
      warehouseId: row.warehouseId, warehouseName: warehouseMap.get(row.warehouseId), sku: row.sku, productName: row.productName || row.sku,
      openingQty: null, closingQty: null, inboundQty: null, theoreticalQty: null, variance: null, wmsClosingQty: null, wmsVariance: null,
      openingCapturedAt: "", closingCapturedAt: "", shipped: 0, otherOutbound: 0,
      balanceNote: "退货单已核对，期初和期末库存需按同仓同 SKU 核实。",
    });
    const totals = changes.get(id) || {};
    for (const field of returnMetrics) totals[field] = (totals[field] || 0) + qty(row[field]);
    changes.set(id, totals);
  }
  for (const [id, row] of rows) {
    if (!reviewed.has(row.warehouseId)) continue;
    const totals = changes.get(id);
    for (const field of returnMetrics) row[field] = totals?.[field] || 0;
  }
  const ordered = [...rows.values()].sort((a, b) => a.warehouseName.localeCompare(b.warehouseName) || a.sku.localeCompare(b.sku));
  const summarize = (items, fields) => Object.fromEntries(fields.map((field) =>
    [field, items.reduce((total, row) => total + qty(row[field]), 0)]));
  const relevantMetrics = [...returnMetrics, "shipped", "otherOutbound"];
  const summary = summarize(ordered, relevantMetrics);
  const metricCoverage = Object.fromEntries([...warehouseMap].map(([id]) =>
    [id, reviewed.get(id)?.returns || {}]));
  const metricComplete = Object.fromEntries(returnMetrics.map((field) =>
    [field, warehouseMap.size > 0 && [...warehouseMap.keys()].every((id) => metricCoverage[id]?.[field] === "verified")]));
  const coverage = report.coverage.map((row) => {
    const r = reviewed.get(row.warehouseId);
    if (!r) return row;
    return { ...row, returnSync: review.checkedAt,
      notes: [row.notes, r.note].filter(Boolean).join(" / ") };
  });
  const yearReview = scope.size || skuFilter ? [] : Object.values(store.months || {}).flatMap((month) =>
    Object.entries(month.warehouses || {}).filter(([id]) => warehouseMap.has(id)).map(([id, data]) => ({
      month: month.month, warehouseId: id, warehouseName: warehouseMap.get(id),
      ...data.controls, pendingQty: data.pendingQty, scrapQty: data.scrapQty,
      checkedThrough: month.checkedThrough || "",
    })));
  const warehouseBalances = (report.warehouseBalances || []).map((row) => {
    const r = reviewed.get(row.warehouseId);
    return r ? { ...row, ...summarize(ordered.filter((item) => item.warehouseId === row.warehouseId), returnMetrics),
      coverageNote: [row.coverageNote, r.note].filter(Boolean).join(" / ") } : row;
  });
  return {
    ...report, rows: ordered, summary, metricCoverage, metricComplete, yearReview, warehouseBalances, coverage,
    returns: [...report.returns.filter((row) => !reviewed.has(row.warehouseId)), ...scopedReturns],
    exceptions: [...report.exceptions.filter((row) => !reviewed.has(row.warehouseId)), ...review.issues.filter(allowed)],
    completeness: { ...report.completeness,
      returns: ["received", "restocked", "scrapped"].every((metric) => metricComplete[metric]),
      monthEnd: metricComplete.awaitingReceipt && metricComplete.awaitingDisposition },
  };
}

export function useReviewedOutbound(evidence, store, month) {
  const reviewed = store?.months?.[month]?.outboundCorrection;
  if (!evidence || !reviewed || !Object.hasOwn(evidence.warehouses || {}, reviewed.warehouseId)
      || !Array.isArray(reviewed.shipments) || !reviewed.shipments.length) return evidence;
  const id = reviewed.warehouseId;
  const rows = evidence.rows.map((row) => {
    const change = row.warehouseId === id ? reviewed.skuChanges?.[row.sku] : null;
    if (!change) return row;
    return { ...row, shipped: row.shipped + change.month, bridgeShipped: row.bridgeShipped + change.bridge,
      wmsVariance: row.wmsVariance == null ? null : row.wmsVariance + change.month,
      balanceNote: "逐日核对发现分页重单与漏单，已按正式出库单修正。库存差额待核对。" };
  });
  return {
    ...evidence,
    rows,
    shipments: [...evidence.shipments.filter((row) => row.warehouseId !== id), ...reviewed.shipments],
  };
}
