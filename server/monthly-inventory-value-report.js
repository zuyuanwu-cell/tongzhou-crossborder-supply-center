import { compareValuations, firstValuationMonth, shiftValuationMonth, summarizeValuation, valuationMonthBoundary } from "./monthly-inventory-value.js";
import { normalizedCountryKey } from "./performance-analytics.js";
import { workbookFromSheets } from "./monthly-consumption-export.js";

const optionalQuantities = ["waitInQty", "inTransitQty", "faultyQty", "temporaryQty"];
const amount = (cents) => cents == null ? null : cents / 100;
const sum = (rows, key) => rows.every((row) => row[key] != null) ? rows.reduce((total, row) => total + row[key], 0) : null;
const versionLabel = (version) => version ? {
  id: version.id, version: version.version, status: version.status, month: version.month, reason: version.reason,
  generatedAt: version.generatedAt, confirmedAt: version.confirmedAt, confirmedBy: version.confirmedBy,
} : null;

function coverageFor(version, warehouse) {
  const stored = version?.warehouses.find((row) => row.warehouseId === warehouse.value);
  return stored ? { ...stored, expected: true } : {
    warehouseId: warehouse.value, warehouseName: warehouse.label, country: warehouse.country, known: false, expected: false,
    capturedAt: "", source: "", ...summarizeValuation([], false),
  };
}

function monthTotal(coverage) {
  const expected = coverage.filter((row) => row.expected);
  const relevant = expected.length ? expected : coverage;
  const complete = expected.length > 0 && expected.every((row) => row.complete);
  const known = coverage.filter((row) => row.known);
  const result = {
    complete, warehousesKnown: known.length, warehousesExpected: relevant.length,
    onHandQty: known.length ? sum(known, "onHandQty") : null,
    confirmedCents: known.some((row) => row.confirmedCents != null) ? known.reduce((total, row) => total + (row.confirmedCents || 0), 0) : null,
    estimatedCents: known.some((row) => row.estimatedCents != null) ? known.reduce((total, row) => total + (row.estimatedCents || 0), 0) : null,
    missingCostCount: sum(known, "missingCostCount"), estimatedCostCount: sum(known, "estimatedCostCount"),
    valueCents: complete ? sum(expected, "valueCents") : null,
    transitValueCents: expected.length ? sum(expected, "transitValueCents") : null,
  };
  for (const key of optionalQuantities) result[key] = expected.length ? sum(expected, key) : null;
  return result;
}

function warehouseChange(rows, current, previous) {
  if (!current.complete || !previous.complete) return { changeCents: null, quantityCents: null, priceCents: null };
  return { changeCents: sum(rows, "changeCents"), quantityCents: sum(rows, "quantityCents"), priceCents: sum(rows, "priceCents") };
}

export function createMonthlyValuationReport(store) {
  const cache = new Map();
  function read({ month, nowMonth, options, skus = [], warehouseId = "", country = "", keyword = "", versionId = "", previousVersionId }) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < firstValuationMonth || month > nowMonth) return null;
    const warehouses = options.filter((row) =>
      (!warehouseId || row.value === warehouseId) && (!country || country === normalizedCountryKey(row.country)));
    const versions = store.versions(month);
    const latest = versions[0];
    const current = versionId ? versions.find((row) => row.id === versionId) : versions.find((row) => row.status === "confirmed") || latest;
    const previousMonth = shiftValuationMonth(month, -1);
    const previous = current
      ? (current.previousId && store.get(current.previousId)) || null
      : store.preferred(previousMonth);
    if ((versionId && !current) || (previousVersionId !== undefined && previousVersionId !== (previous?.id || ""))) return null;
    const query = { warehouseIds: warehouses.map((row) => row.value), skus, keyword };
    const cacheKey = JSON.stringify([month, current?.id, previous?.id, query]);
    let data = cache.get(cacheKey);
    if (!data) {
      let currentRows = store.listRows(current?.id, { ...query, keyword: "" });
      let previousRows = store.listRows(previous?.id, { ...query, keyword: "" });
      if (keyword) {
        const key = (row) => JSON.stringify([row.warehouseId, row.sku]);
        const matching = new Set([...currentRows, ...previousRows]
          .filter((row) => [row.sku, row.productName, row.warehouseName].some((value) => value.toLowerCase().includes(keyword)))
          .map(key));
        currentRows = currentRows.filter((row) => matching.has(key(row)));
        previousRows = previousRows.filter((row) => matching.has(key(row)));
      }
      function scopedCoverage(version, rows) {
        return warehouses.map((warehouse) => {
          const coverage = coverageFor(version, warehouse);
          return skus.length || keyword ? { ...coverage, ...summarizeValuation(rows.filter((row) => row.warehouseId === warehouse.value), coverage.known) } : coverage;
        });
      }
      const currentCoverage = scopedCoverage(current, currentRows);
      const previousCoverage = scopedCoverage(previous, previousRows);
      const rows = compareValuations(currentRows, previousRows, currentCoverage, previousCoverage);
      const currentTotal = monthTotal(currentCoverage);
      const previousTotal = monthTotal(previousCoverage);
      data = {
        currentTotal, previousTotal, rows, coverage: currentCoverage.map((row, index) => ({
          current: row, previous: previousCoverage[index],
          ...warehouseChange(rows.filter((item) => item.warehouseId === row.warehouseId), row, previousCoverage[index]),
        })),
        ...warehouseChange(rows, currentTotal, {
          ...previousTotal,
          complete: previousTotal.complete && currentCoverage.every((row, index) => row.expected === previousCoverage[index].expected),
        }),
      };
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, data);
    }
    return {
      ...data, month, previousMonth, boundary: valuationMonthBoundary(month), inProgress: month === nowMonth,
      version: versionLabel(current), previousVersion: versionLabel(previous), versions: versions.map(versionLabel),
      canConfirm: current?.id === latest?.id && current?.status === "draft" && current.warehouses.length > 0 &&
        current.warehouses.every((row) => row.complete),
    };
  }

  function trend({ nowMonth, options, skus, warehouseId, country, keyword, month, versionId }) {
    const points = [];
    for (let key = firstValuationMonth; key <= nowMonth; key = shiftValuationMonth(key, 1)) {
      const version = key === month && versionId ? store.get(versionId) : store.preferred(key);
      const warehouses = options.filter((row) =>
        (!warehouseId || row.value === warehouseId) && (!country || country === normalizedCountryKey(row.country)));
      const rows = skus.length || keyword ? store.listRows(version?.id, { warehouseIds: warehouses.map((row) => row.value), skus, keyword }) : null;
      const coverage = warehouses.map((warehouse) => {
        const result = coverageFor(version, warehouse);
        return rows ? { ...result, ...summarizeValuation(rows.filter((row) => row.warehouseId === warehouse.value), result.known) } : result;
      });
      const total = monthTotal(coverage);
      points.push({ month: key, confirmedCents: total.confirmedCents, valueCents: total.valueCents, status: version?.status || (key === nowMonth ? "in_progress" : "missing") });
    }
    return points;
  }

  return { read, trend };
}

const costStatus = { confirmed: "已核实", estimated: "当前价格追溯估算", missing: "缺少历史成本或汇率" };
const costBasis = { current_direct_price: "直营供货价", effective_dated_warehouse_cost: "仓库加权供货价", effective_dated_manual_cost: "历史补录成本", missing: "缺失" };
export function exportMonthlyValuation(report) {
  const stockFields = (row) => [
    row?.availableQty, row?.lockedQty, row?.inTransitQty, row?.waitInQty, row?.faultyQty, row?.temporaryQty,
    row?.unitCostCny, costStatus[row?.reliability], costBasis[row?.costBasis] || row?.costBasis, row?.costEvidence, row?.costEffectiveDate, row?.costRevision, row?.currency,
    row?.foreignUnitCost, row?.rateToCny, row?.rateEffectiveDate, row?.capturedAt, row?.source, amount(row?.valueCents), amount(row?.transitValueCents),
  ];
  const stockHeaders = ["可售", "锁定", "在途", "待入库", "不良", "暂存", "单位成本 CNY", "成本核实", "成本来源", "成本证据", "成本生效日期", "成本版本时间", "原币种", "原币单位成本", "折人民币汇率", "汇率日期", "快照采集时间", "快照来源", "货值 CNY（含估算）", "在途货值 CNY"];
  return workbookFromSheets([
    ["月度汇总", [
      ["月份", report.month, "月结版本", report.version?.version, "状态", report.version?.status === "confirmed" ? "已锁定" : report.version ? "待确认" : "暂无快照", "确认人", report.version?.confirmedBy, "确认时间", report.version?.confirmedAt],
      ["上月", report.previousMonth, "上月版本", report.previousVersion?.version, "版本说明", report.version?.reason],
      ["范围", "本月期末数量", "本月已核实小计 CNY", "本月估算小计 CNY", "本月期末货值 CNY", "上月期末货值 CNY", "环比差额 CNY", "数量影响 CNY", "单价及汇率影响 CNY", "在途", "待入库", "不良", "暂存"],
      ["合计", report.currentTotal.onHandQty, amount(report.currentTotal.confirmedCents), amount(report.currentTotal.estimatedCents), amount(report.currentTotal.valueCents),
        amount(report.previousTotal.valueCents), amount(report.changeCents), amount(report.quantityCents), amount(report.priceCents), ...optionalQuantities.map((key) => report.currentTotal[key])],
      ...report.coverage.map(({ current, previous, changeCents, quantityCents, priceCents }) => [
        current.warehouseName, current.onHandQty, amount(current.confirmedCents), amount(current.estimatedCents), amount(current.valueCents),
        amount(previous.valueCents), amount(changeCents), amount(quantityCents), amount(priceCents), ...optionalQuantities.map((key) => current[key]),
      ]),
    ]],
    ["SKU 货值明细", [
      ["仓库", "国家", "SKU", "产品", "期末件数", "上月期末件数", "本月货值 CNY", "上月货值 CNY", "环比差额 CNY", "数量影响 CNY", "单价及汇率影响 CNY",
        ...stockHeaders.map((label) => "本月 " + label), ...stockHeaders.map((label) => "上月 " + label)],
      ...report.rows.map((row) => [row.warehouseName, row.country, row.sku, row.productName, row.endQty, row.startQty, amount(row.endValue), amount(row.startValue),
        amount(row.changeCents), amount(row.quantityCents), amount(row.priceCents), ...stockFields(row.current), ...stockFields(row.previous)]),
    ]],
    ["快照与覆盖", [
      ["仓库", "月份", "库存覆盖", "快照采集时间", "快照来源", "库存件数", "确认成本件数", "缺成本 SKU", "估算成本 SKU"],
      ...report.coverage.flatMap(({ current, previous }) => [[report.month, current], [report.previousMonth, previous]].map(([month, row]) =>
        [row.warehouseName, month, row.known ? "有快照" : "缺快照", row.capturedAt, row.source, row.onHandQty, row.knownQty, row.missingCostCount, row.estimatedCostCount])),
    ]],
  ]);
}
