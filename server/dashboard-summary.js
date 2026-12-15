import { movementCalendar } from "./movement-analytics.js";

function text(value) {
  return String(value ?? "").trim();
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export const DASHBOARD_MARKETS = Object.freeze([
  { country: "俄罗斯", countryCode: "RU", city: "莫斯科", currency: "RUB", timeZone: "Europe/Moscow" },
  { country: "印度尼西亚", countryCode: "ID", city: "雅加达", currency: "IDR", timeZone: "Asia/Jakarta" },
  { country: "越南", countryCode: "VN", city: "胡志明市", currency: "VND", timeZone: "Asia/Ho_Chi_Minh" },
  { country: "马来西亚", countryCode: "MY", city: "吉隆坡", currency: "MYR", timeZone: "Asia/Kuala_Lumpur" },
]);

export function buildDashboardMarketSnapshot(exchangeRates = [], syncStatus = {}) {
  const latestRates = new Map();
  for (const rate of Array.isArray(exchangeRates) ? exchangeRates : []) {
    const currency = text(rate?.currency).toUpperCase();
    const effectiveDate = text(rate?.effectiveDate).slice(0, 10);
    const rateToCny = Number(rate?.rateToCny);
    if (!currency || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) || !Number.isFinite(rateToCny) || rateToCny <= 0) continue;
    const current = latestRates.get(currency);
    if (!current || effectiveDate > current.effectiveDate) {
      latestRates.set(currency, {
        currency,
        effectiveDate,
        rateToCny,
        source: text(rate?.source),
        updatedAt: text(rate?.updatedAt),
      });
    }
  }
  return {
    baseCurrency: "CNY",
    provider: text(syncStatus?.provider) || "Frankfurter",
    providerUrl: text(syncStatus?.providerUrl),
    lastSuccessAt: text(syncStatus?.lastSuccessAt),
    lastRateDate: text(syncStatus?.lastRateDate),
    items: DASHBOARD_MARKETS.map((market) => ({
      ...market,
      rateToCny: latestRates.get(market.currency)?.rateToCny ?? null,
      effectiveDate: latestRates.get(market.currency)?.effectiveDate || "",
      source: latestRates.get(market.currency)?.source || "",
      updatedAt: latestRates.get(market.currency)?.updatedAt || "",
    })),
  };
}

function amountAccumulator() {
  const totals = new Map();
  let excludedLines = 0;

  function add(order) {
    const amount = Number(order?.salesAmount);
    const currency = text(order?.currency).toUpperCase();
    if (!text(order?.salesAmount) || !Number.isFinite(amount) || order?.salesAmountValid === false || !currency) {
      excludedLines += 1;
      return;
    }
    totals.set(currency, number(totals.get(currency)) + amount);
  }

  return { add, finish: () => amountSummary(totals, excludedLines) };
}

function amountSummary(totals, excludedLines) {
  const amountsByCurrency = Array.from(totals, ([currency, amount]) => ({
    currency,
    amount: Math.round(amount * 100) / 100,
  })).sort((left, right) => left.currency.localeCompare(right.currency));

  return {
    amountsByCurrency,
    currencyCount: amountsByCurrency.length,
    excludedLines,
    displayMode: amountsByCurrency.length === 0 ? "unavailable" : amountsByCurrency.length === 1 ? "single" : "multiple",
    displayCurrency: amountsByCurrency.length === 1 ? amountsByCurrency[0].currency : "",
    displayValue: amountsByCurrency.length === 1 ? amountsByCurrency[0].amount : null,
  };
}

export function summarizeOrderAmounts(orders = []) {
  const amounts = amountAccumulator();
  for (const order of orders) amounts.add(order);
  return amounts.finish();
}

const bucket = () => ({ lines: 0, units: 0, unknownUnits: 0 });
const periods = () => ({ day: bucket(), week: bucket(), month: bucket() });

function count(target, quantity) {
  target.lines++;
  if (quantity === null) target.unknownUnits++;
  else target.units += quantity;
}

// The HTTP path yields between batches. Scheduled reports use the same accumulator synchronously.
export function createDashboardRollup(todayKey, timezone) {
  const calendar = movementCalendar(todayKey, timezone);
  const amounts = amountAccumulator();
  const warehouses = new Map();
  const daily = Array.from(calendar.ages.keys()).slice(0, 30).reverse().map(date => ({ date, ...bucket() }));
  let invalidDates = 0;
  let lines90 = 0;
  function add(order) {
    const date = calendar.dayOf(order.shippedAt || order.createdAt);
    if (!date) { invalidDates++; return; }
    const age = calendar.ages.get(date);
    if (age === undefined) return;
    lines90++;
    amounts.add(order);
    if (age >= 30) return;
    const id = text(order.warehouseId);
    if (!warehouses.has(id)) warehouses.set(id, periods());
    const warehouse = warehouses.get(id);
    const units = text(order.quantity) && Number.isFinite(Number(order.quantity)) ? Number(order.quantity) : null;
    count(daily[29 - age], units);
    count(warehouse.month, units);
    if (age < 7) count(warehouse.week, units);
    if (!age) count(warehouse.day, units);
  }
  return {
    add,
    finish() {
      return { activity: { daily, todayKey, timezone, invalidDates }, lines90, amounts: amounts.finish(),
        warehouse: id => warehouses.get(text(id)) || periods() };
    },
  };
}

export function compactDashboard(summary) {
  return {
    ...summary,
    movementDiagnostics: summary.movementDiagnostics.map(({
      warehouseId, warehouseName, reason, reasonLabel, failed, hasCredentials,
      unmatchedOrderRows, inventorySku, recentOrderRows, matchedOrderRows,
    }) => ({ warehouseId, warehouseName, reason, reasonLabel, failed, hasCredentials,
      unmatchedOrderRows, inventorySku, recentOrderRows, matchedOrderRows })),
  };
}

function resultWasTruncated(result = {}) {
  const apiTotal = number(result?.orderApiTotal);
  const readRows = number(result?.orderApiReadRows || result?.orderApiReadSkuRows);
  const reported = result?.orderApiReadRows != null || result?.orderApiReadSkuRows != null;
  return Boolean(result?.orderApiReachedPageLimit) || (reported && apiTotal > 0 && readRows < apiTotal);
}

function streamState(result, { running = false, hasCredentials = true } = {}) {
  if (!hasCredentials) return { code: "unconfigured", label: "未配置", complete: false };
  if (running || result?.backgroundRunning) return { code: "syncing", label: "同步中", complete: false };
  if (resultWasTruncated(result)) return { code: "partial", label: "数据不完整", complete: false };
  if (result && result.ok === false && !result.skipped) return { code: "failed", label: "失败", complete: false };
  if (result?.ok) return { code: "complete", label: "完整", complete: true };
  return { code: "waiting", label: "待同步", complete: false };
}

export function buildWarehouseDataState({ connection = {}, inventoryResult = null, orderResult = null, hasCredentials = false } = {}) {
  const taskRunning = Boolean(orderResult?.backgroundRunning);
  const inventory = streamState(inventoryResult, { hasCredentials });
  const orders = streamState(orderResult, { hasCredentials, running: taskRunning });
  const codes = [inventory.code, orders.code];
  const overallCode = codes.includes("unconfigured")
    ? "unconfigured"
    : codes.includes("failed")
      ? "failed"
      : codes.includes("partial")
        ? "partial"
        : codes.includes("syncing")
          ? "syncing"
          : codes.every((code) => code === "complete")
            ? "complete"
            : "waiting";
  const labels = {
    unconfigured: "待配置",
    failed: "同步失败",
    partial: "数据不完整",
    syncing: "同步中",
    complete: "数据完整",
    waiting: "待同步",
  };

  return {
    warehouseId: text(connection.id),
    warehouseName: text(connection.name) || text(connection.id),
    connection: hasCredentials ? "connected" : "unconfigured",
    task: taskRunning ? "running" : orderResult?.ok ? "completed" : orderResult?.ok === false ? "failed" : "waiting",
    inventory,
    orders,
    completeness: overallCode,
    completenessLabel: labels[overallCode],
    complete: overallCode === "complete",
    truncated: resultWasTruncated(orderResult),
  };
}

export function summarizeDataHealth(warehouses = []) {
  const incomplete = warehouses.filter((warehouse) => !warehouse.complete);
  const failed = warehouses.filter((warehouse) => ["failed", "unconfigured"].includes(warehouse.completeness));
  const partial = warehouses.filter((warehouse) => warehouse.completeness === "partial");
  const syncing = warehouses.filter((warehouse) => warehouse.completeness === "syncing");
  const code = !warehouses.length ? "waiting" : failed.length ? "failed" : partial.length ? "partial" : syncing.length ? "syncing" : incomplete.length ? "waiting" : "complete";
  const labels = {
    failed: "存在阻断项",
    partial: "部分数据不完整",
    syncing: "数据更新中",
    waiting: "存在待同步数据",
    complete: "数据完整",
  };
  return {
    code,
    label: labels[code],
    complete: code === "complete",
    warehouseCount: warehouses.length,
    completeCount: warehouses.length - incomplete.length,
    incompleteCount: incomplete.length,
    failedCount: failed.length,
    partialCount: partial.length,
    syncingCount: syncing.length,
  };
}
