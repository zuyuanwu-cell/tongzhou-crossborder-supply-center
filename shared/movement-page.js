import { leadTimeDays, statusFor, suggestionFor } from "./movement-rules.js";

function movementDetailMatches(detail, warehouse) {
  return (detail.warehouseId || detail.warehouseName) === warehouse;
}

function sumTrend30(rows) {
  return Array.from({ length: 30 }, (_, index) => rows.reduce((sum, row) => sum + (row.trend30?.[index] || 0), 0));
}

function movementWarehouseScopedItem(
  item,
  warehouse,
  warehouseCountry = "",
) {
  if (warehouse === "全部") return item;
  const inventoryRows = (item.warehouseBreakdown || []).filter((detail) => movementDetailMatches(detail, warehouse));
  const salesRows = (item.salesWarehouseBreakdown || []).filter((detail) => movementDetailMatches(detail, warehouse));
  const evidenceRows = (item.yesterdayWarehouseBreakdown || []).filter((detail) => movementDetailMatches(detail, warehouse));
  if (!inventoryRows.length && !salesRows.length) return null;

  // Never synthesize zero inventory or a stockout for sales-only accounts.
  if (!Object.hasOwn(item, "availableQty")) {
    const sales = Object.fromEntries([3, 7, 15, 30, 60, 90].map((days) => [
      "sales" + days, salesRows.reduce((sum, row) => sum + (row["sales" + days] || 0), 0),
    ]));
    const avgDaily7 = sales.sales7 / 7, avgDaily30 = sales.sales30 / 30, avgDaily90 = sales.sales90 / 90;
    const dailyWeighted = avgDaily7 * .5 + avgDaily30 * .3 + avgDaily90 * .2;
    return {
      ...item, ...sales, avgDaily3: sales.sales3 / 3, avgDaily7, avgDaily30, avgDaily90, dailyWeighted,
      calculation: item.calculation && { ...item.calculation, dailySalesBasis: dailyWeighted },
      status: sales.sales90 ? "有动销" : "无动销数据",
      salesWarehouseBreakdown: salesRows, trend30: sumTrend30(salesRows),
    };
  }
  const availableQty = inventoryRows.reduce((sum, detail) => sum + (detail.availableQty || 0), 0);
  const lockedQty = inventoryRows.reduce((sum, detail) => sum + (detail.lockedQty || 0), 0);
  const inTransitQty = inventoryRows.reduce((sum, detail) => sum + (detail.inTransitQty || 0), 0);
  const totalQty = inventoryRows.reduce((sum, detail) => sum + (detail.totalQty || 0), 0);
  const sales3 = salesRows.reduce((sum, detail) => sum + (detail.sales3 || 0), 0);
  const sales7 = salesRows.reduce((sum, detail) => sum + (detail.sales7 || 0), 0);
  const sales15 = salesRows.reduce((sum, detail) => sum + (detail.sales15 || 0), 0);
  const sales30 = salesRows.reduce((sum, detail) => sum + (detail.sales30 || 0), 0);
  const sales60 = salesRows.reduce((sum, detail) => sum + (detail.sales60 || 0), 0);
  const sales90 = salesRows.reduce((sum, detail) => sum + (detail.sales90 || 0), 0);
  const yesterdayOutboundQty = evidenceRows.some((detail) => detail.yesterdayOutboundQty !== null)
    ? evidenceRows.reduce((sum, detail) => sum + (detail.yesterdayOutboundQty || 0), 0)
    : null;
  const yesterdayReservedQty = evidenceRows.some((detail) => detail.yesterdayReservedQty !== null)
    ? evidenceRows.reduce((sum, detail) => sum + (detail.yesterdayReservedQty || 0), 0)
    : null;
  const avgDaily3 = sales3 / 3;
  const avgDaily7 = sales7 / 7;
  const avgDaily30 = sales30 / 30;
  const avgDaily90 = sales90 / 90;
  const dailyWeighted = avgDaily7 * 0.5 + avgDaily30 * 0.3 + avgDaily90 * 0.2;
  const country = warehouseCountry || item.country;
  const leadDays = leadTimeDays(country);
  const targetCoverDays = leadDays + 20;
  const daysCover = dailyWeighted > 0 ? Math.round((availableQty / dailyWeighted) * 10) / 10 : null;
  const replenishQty = Math.max(0, Math.ceil(dailyWeighted * targetCoverDays - availableQty - inTransitQty));
  const scoped = {
    ...item,
    country,
    availableQty,
    lockedQty,
    inTransitQty,
    totalQty,
    warehouseBreakdown: inventoryRows,
    salesWarehouseBreakdown: salesRows,
    sales3,
    sales7,
    sales15,
    sales30,
    sales60,
    sales90,
    avgDaily3,
    avgDaily7,
    avgDaily30,
    avgDaily90,
    dailyWeighted,
    daysCover,
    leadDays,
    targetCoverDays,
    replenishQty,
    yesterdayOutboundQty,
    yesterdayReservedQty,
    yesterdayWarehouseBreakdown: evidenceRows,
    trend30: sumTrend30(salesRows),
    calculation: item.calculation ? { ...item.calculation, dailySalesBasis: dailyWeighted } : undefined,
    estimatedStockoutDate: undefined, // The country-wide forecast is not valid for a single warehouse.
  };
  const status = statusFor(scoped);
  return {
    ...scoped,
    status,
    suggestion: suggestionFor(status, scoped),
  };
}

function movementSortValue(item, key) {
  if (key === "sku") return item.sku || "";
  if (key === "country") return item.country || "";
  if (key === "status") return displayStatus(item) || "";
  if (key === "availableQty") return item.availableQty;
  if (key === "sales3") return item.sales3;
  if (key === "sales7") return item.sales7;
  if (key === "sales15") return item.sales15;
  if (key === "sales30") return item.sales30;
  if (key === "sales60") return item.sales60;
  if (key === "avgDaily7") return item.avgDaily7;
  if (key === "sales90") return item.sales90;
  if (key === "daysCover") return item.daysCover ?? Number.POSITIVE_INFINITY;
  return 0;
}

// Bound each immutable snapshot to one warehouse and a few recent filter results.
// A different snapshot or user scope never reuses the previous page's rows.
const views = new WeakMap();
const collator = new Intl.Collator("zh-CN");
const PAGE_SIZE = 50;

function createView(payload) {
  const names = new Map();
  for (const item of payload.items) {
    for (const detail of [...(item.warehouseBreakdown || []), ...(item.salesWarehouseBreakdown || [])]) {
      const id = detail.warehouseId || detail.warehouseName;
      if (id) names.set(id, detail.warehouseName || id);
    }
  }
  const warehouses = Array.from(names, ([id, name]) => ({ id, name }))
    .sort((a, b) => collator.compare(a.name, b.name));
  return { warehouses };
}

function isRisk(item) {
  if (item.riskOrderCoverage === "partial" || item.riskOrderCoverage === "missing") return false;
  return item.status !== "健康" || item.source === "warehouse_only" || Boolean(item.dataGap);
}

function displayStatus(item) {
  if (item.dataGap === "country_conflict") return "国家待核对";
  return ["partial", "missing"].includes(item.riskOrderCoverage) ? "待核实" : item.status;
}

function selectRows(payload, query) {
  let view = views.get(payload);
  if (!view) {
    view = createView(payload);
    views.set(payload, view);
  }
  const { warehouse = "全部", country = "全部", status = "全部", sortKey = "sales90", sortDirection = "desc" } = query;
  const keyword = (query.keyword || "").trim().toLowerCase();
  if (view.warehouse !== warehouse) {
    const market = payload.warehouseDiagnostics?.find((row) => row.warehouseId === warehouse)?.country;
    view.scoped = warehouse === "全部" ? payload.items :
      payload.items.flatMap((item) => {
        const scoped = movementWarehouseScopedItem(item, warehouse, market);
        if (!scoped) return [];
        const riskOrderCoverage = payload.warehouseCoverage?.[warehouse] || scoped.riskOrderCoverage;
        return [{ ...scoped, riskOrderCoverage }];
      });
    view.countries = [...new Set(view.scoped.map((item) => item.country).filter(Boolean))].sort(collator.compare);
    view.warehouse = warehouse;
    view.matches = new Map();
    view.references = 0;
    view.search = null;
  }
  const key = JSON.stringify([country, status, keyword, sortKey, sortDirection]);
  const cached = view.matches.get(key);
  if (cached) {
    view.matches.delete(key);
    view.matches.set(key, cached);
    return cached;
  }
  // Build searchable strings only when requested, once per warehouse selection.
  if (keyword && !view.search) {
    view.search = view.scoped.map(item =>
      [item.sku, item.name, item.brand, item.category, item.country].join(" ").toLowerCase());
  }
  const direction = sortDirection === "asc" ? 1 : -1;
  const filtered = view.scoped.filter((item, index) =>
    (country === "全部" || item.country === country) &&
    (status === "全部" || displayStatus(item) === status) &&
    (!keyword || view.search[index].includes(keyword)));
  filtered.sort((a, b) => {
    const left = movementSortValue(a, sortKey);
    const right = movementSortValue(b, sortKey);
    const order = typeof left === "number" && typeof right === "number"
      ? left - right : collator.compare(String(left), String(right));
    return order * direction || collator.compare(a.sku, b.sku) ||
      collator.compare(a.country, b.country) || collator.compare(a.id, b.id);
  });
  const risks = filtered.filter(isRisk);
  const result = { filtered, risks, countries: view.countries, warehouses: view.warehouses };
  view.matches.set(key, result);
  view.references += filtered.length + risks.length;
  // Always keep the latest selection for pagination, even on oversized snapshots.
  while (view.matches.size > 1 && (view.matches.size > 6 || view.references > 100_000)) {
    const [oldest, rows] = view.matches.entries().next().value;
    view.references -= rows.filtered.length + rows.risks.length;
    view.matches.delete(oldest);
  }
  return result;
}

export function movementPage(payload, query = {}) {
  const view = selectRows(payload, query);
  const rows = query.riskOnly === "1" ? view.risks : view.filtered;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page)) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const { warehouseDiagnostics, ...summary } = payload;
  return {
    ...summary,
    items: rows.slice(start, start + PAGE_SIZE),
    pagination: {
      page, pages, pageSize: PAGE_SIZE, total: rows.length,
      filtered: view.filtered.length, risks: view.risks.length,
      countries: view.countries, warehouses: view.warehouses,
    },
  };
}

export function movementExport(payload, query) {
  return selectRows(payload, query).risks.map(({
    sku, name, country, status, unit, source, dataGap, suggestion,
    availableQty, inTransitQty, sales3, sales7, sales30, sales90, daysCover, leadDays, replenishQty,
  }) => ({
    sku, name, country, status, unit, source, dataGap, suggestion,
    availableQty, inTransitQty, sales3, sales7, sales30, sales90, daysCover, leadDays, replenishQty,
  }));
}
