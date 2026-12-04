import { addBusinessDays, closedBusinessDate, dateDistanceInDays, eventDateInTimezone } from "./date-time.js";
import { monthlyPeriod, monthlyWarehouseTimezone, shipmentKind } from "./overseas-monthly-consumption.js";
import { normalizeReturnIdentifier } from "./warehouse-return-query.js";

const text = (value) => String(value ?? "").trim();
export const rentSku = (value) => normalizeReturnIdentifier(value).toUpperCase();
export const rentCurrency = (value) => text(value).toUpperCase().replace(/^RMB$/, "CNY");
export const rentBillKey = (row) => JSON.stringify([row.billNo, row.currency]);
export const rentRound = (value) => Math.round(value * 1e6) / 1e6;

export function warehouseRentMatchesBill(entries, bill) {
  if (!entries.length) return false;
  const total = entries.reduce((sum, row) => sum + row.amount, 0);
  if (bill.source === "wms" && bill.settlementCycle === "0" && entries.every((row) => row.source === "wms" && text(row.lineId).startsWith("yun:"))) {
    // The vendor posts daily totals to milliyuan but reports product charges at higher precision.
    return Math.round(total * 1000) === Math.round(bill.amount * 1000);
  }
  return rentRound(total) === bill.amount;
}
const quantity = (value) => Math.max(0, Number(value) || 0);
const keyed = (rows, selector) => {
  const index = new Map();
  for (const row of rows) {
    const key = selector(row);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(row);
  }
  return index;
};
const excludedSku = (sku) => sku === "KONGBAO-001";
const yunDailyLine = (row) => row.source === "wms" && text(row.lineId).startsWith("yun:") && row.from === row.to;
const latestRentDay = (lines) => lines.reduce((latest, line) => line.to > latest ? line.to : latest, "");
export const rentLevels = {
  clearance: "优先清仓评估", watch: "优先关注", verify: "待核实", moving: "已有动销", normal: "常规跟踪", supplies: "测评耗材",
};

export function rentDay(value) {
  const iso = text(value).replaceAll("/", "-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const timestamp = Date.parse(iso + "T00:00:00Z");
    if (Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === iso) return iso;
  }
  if (/^\d{5}$/.test(iso)) return new Date(Date.UTC(1899, 11, 30) + Number(iso) * 86400000).toISOString().slice(0, 10);
  return "";
}

export function rentWindowCovered(windows, from, to) {
  if (!from || !to || from > to) return false;
  let next = from;
  for (const window of [...windows].sort((left, right) => left.from.localeCompare(right.from))) {
    if (window.to < next) continue;
    if (window.from > next) return false;
    if (window.to >= to) return true;
    next = addBusinessDays(window.to, 1);
  }
  return false;
}

function inWindow(from, to, window) {
  return from >= window.from && to <= window.to;
}

function dailyLotRent(lot, fees, { days, through }) {
  // The daily statement starts on the day following putaway. Include a posted putaway-day charge if present.
  const first = addBusinessDays(lot.shelvedOn, 1);
  const seen = new Set();
  let amount = 0;
  for (const row of fees) {
    if (row.to > through) continue;
    if (!yunDailyLine(row) || row.shelvedOn !== lot.shelvedOn || row.from < lot.shelvedOn || seen.has(row.from)) {
      return { rent: null, reason: "仓租明细的批次、上架日或账单日期冲突" };
    }
    if (row.amountCny === null) return { rent: null, reason: "该批仓租缺计费日折算汇率" };
    if (!Number.isSafeInteger(row.billedQty) || row.billedQty < 0 || (!row.billedQty && row.amountCny)) {
      return { rent: null, reason: "仓租明细缺有效计费数量" };
    }
    seen.add(row.from);
    // Attribute the actual charge by weighted average per piece within this receiving lot and billing day.
    if (row.billedQty) amount += row.amountCny * Math.min(lot.qty, row.billedQty) / row.billedQty;
  }
  for (let day = first; day <= through; day = addBusinessDays(day, 1)) {
    if (!days.has(day)) return { rent: null, reason: "该批缺 " + day + " 起的已核对日账单" };
  }
  return { rent: rentRound(amount) };
}

function matchedRent(lots, lines, unitCost, onHand, locked, today, yunBilling) {
  const empty = { lots: [], rent: null, ratio: null, aged: null, through: "", basis: "" };
  if (!onHand) return { ...empty, reasons: [] };
  const lotQty = lots.reduce((sum, lot) => sum + lot.qty, 0);
  const lotAvailable = lots.reduce((sum, lot) => sum + lot.availableQty, 0);
  if (!lots.length || lots.some((lot) => !lot.shelvedOn || !lot.observedOn || lot.shelvedOn > today
    || dateDistanceInDays(lot.observedOn, today) > 2 || lot.observedOn > today)) {
    return { ...empty, reasons: ["缺近期可核对的在库批次"] };
  }
  if (lotQty !== onHand || lotAvailable !== onHand - locked) return { ...empty,
    reasons: [`库存与批次可售/在库数不一致（库存 ${onHand - locked}/${onHand}，批次 ${lotAvailable}/${lotQty}）`] };
  const aged = lots.filter((lot) => dateDistanceInDays(lot.shelvedOn, today) >= 30)
    .reduce((sum, lot) => sum + lot.availableQty, 0);
  const useYunDaily = Boolean(yunBilling.through) && lots.every((lot) => lot.source === "wms")
    && lines.filter((line) => line.lotId).every(yunDailyLine);
  const through = useYunDaily ? yunBilling.through : latestRentDay(lines);
  const byLot = keyed(lines, (line) => line.lotId);
  const reasons = new Set();
  const attributed = lots.map((lot) => {
    const fees = byLot.get(lot.id) || [];
    const matchesOriginal = !useYunDaily && fees.length && rentWindowCovered(fees, lot.shelvedOn, through)
      && fees.every((row) => row.from >= lot.shelvedOn && (!row.shelvedOn || row.shelvedOn === lot.shelvedOn)
        && row.billedQty === lot.qty && row.amountCny !== null);
    const result = useYunDaily ? dailyLotRent(lot, fees, yunBilling) : {
      rent: matchesOriginal ? rentRound(fees.reduce((sum, row) => sum + row.amountCny, 0)) : null,
      reason: matchesOriginal ? "" : "在库批次的计租期间、计费数量或折算金额不足",
    };
    if (result.reason) reasons.add(result.reason);
    return {
      ...lot,
      age: dateDistanceInDays(lot.shelvedOn, today),
      rent: result.rent,
    };
  });
  // SKU-level charges since the current batches arrived may belong to any batch.
  const earliest = lots.reduce((date, lot) => lot.shelvedOn < date ? lot.shelvedOn : date, today);
  if (lines.some((line) => !line.lotId && line.to >= earliest && line.to <= through && line.amount !== 0)) {
    reasons.add("仓租明细有未归属到批次的费用");
  }
  const rent = reasons.size ? null : rentRound(attributed.reduce((sum, lot) => sum + lot.rent, 0));
  if (!(unitCost > 0)) reasons.add("缺仓库货值成本或折算汇率");
  return { reasons: [...reasons], lots: attributed, rent, ratio: rent === null || !(unitCost > 0) ? null : rent / (onHand * unitCost),
    aged, through: rent === null ? "" : through, basis: rent === null ? "" : useYunDaily ? "WMS 实际日仓租按同批计费数量分摊至现存件数" : "原始账单按在库批次核对" };
}

const totalMoney = (entries) => entries.length && entries.every((entry) => entry.amountCny !== null)
  ? rentRound(entries.reduce((sum, row) => sum + row.amountCny, 0)) : null;

const cnyDisplay = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });

function monthlyRentReconciliation(records, rentMonth, billingWindow) {
  const valid = (records || []).filter((row) => row.source === "topwms_reconciliation" && row.currency === "CNY"
    && Number.isFinite(row.amount) && /^20\d{2}-(0[1-9]|1[0-2])$/.test(row.month)
    && rentDay(row.through) === row.through && row.through.slice(0, 7) === row.month && row.through <= billingWindow.to);
  if (rentMonth) return {
    current: valid.filter((row) => row.month === rentMonth).sort((a, b) => b.through.localeCompare(a.through))[0],
  };
  const prior = valid.filter((row) => monthlyPeriod(row.month).to === row.through).sort((a, b) => b.through.localeCompare(a.through))[0];
  const current = valid.find((row) => billingWindow.from === row.month + "-01" && billingWindow.to === row.through);
  return { current, prior };
}

function withRate(row, rateFor) {
  const rate = rateFor(row.currency, row.to || row.chargeOn);
  return { ...row, amountCny: rate ? rentRound(row.amount * rate.rateToCny) : null, rate: rate?.rateToCny ?? null, rateDate: rate?.effectiveDate || "" };
}

function salesIndex(orders, warehouse, window, complete, reviewOrders) {
  const result = new Map();
  const seen = new Set();
  const dateCache = new Map();
  const dateOf = (value) => {
    if (!dateCache.has(value)) dateCache.set(value, rentDay(eventDateInTimezone(value, warehouse.timezone)));
    return dateCache.get(value);
  };
  const unresolved = new Set();
  for (const order of orders) {
    const sku = rentSku(order.sku);
    if (!sku || excludedSku(sku) || order.isReviewOrder || order.reviewOrder || order.isTestOrder
      || /cancel|void|已取消|作废/.test(text(order.status).toLowerCase()) || shipmentKind(order) !== "shipped") continue;
    const verified = order.verifiedShippedAt ?? (order.providerId === "sea_wms" ? order.shippedAt : "");
    const orderNo = text(order.orderId || order.platformOrderSn || order.externalOrderNo || order.orderNo);
    if ([order.platformOrderSn, order.externalOrderNo, order.orderNo].some((ref) => reviewOrders.has(normalizeReturnIdentifier(ref)))) continue;
    const lineId = text(order.lineId);
    const day = dateOf(verified);
    if (!day || !orderNo || !lineId || !(Number(order.quantity ?? order.shippedQty) > 0)) {
      const observed = day || dateOf(order.shippedAt) || dateOf(order.createdAt);
      if (complete && (!observed || (observed >= window.from && observed <= window.to))) unresolved.add(sku);
      continue;
    }
    const id = JSON.stringify([orderNo, lineId, sku]);
    if (seen.has(id) || day > window.today) continue;
    seen.add(id);
    const entry = result.get(sku) || { lastSale: "", sales30: 0 };
    if (day > entry.lastSale) entry.lastSale = day;
    if (day >= window.from && day <= window.to) entry.sales30 += Number(order.quantity ?? order.shippedQty);
    result.set(sku, entry);
  }
  return { rows: result, complete, unresolved };
}

export function buildSlowMovingRisk({ warehouses, inventory, orders, costFor, rateFor, now = new Date(), allowWarehouseTotals = true, reviewOrders = new Set(), rentMonth = "" }) {
  const inventoryIndex = keyed(inventory, (row) => row.warehouseId);
  const ordersIndex = keyed(orders, (row) => row.warehouseId);
  const summaries = [];
  const rows = [];
  for (const warehouse of warehouses) {
    const timezone = monthlyWarehouseTimezone(warehouse);
    const to = closedBusinessDate(now, timezone);
    const window = { to, from: addBusinessDays(to, -29), today: addBusinessDays(to, 1) };
    const month = rentMonth ? monthlyPeriod(rentMonth) : window;
    const billingWindow = { from: month.from, to: month.to < to ? month.to : to };
    const facts = warehouse.facts || {};
    const stockDate = eventDateInTimezone(warehouse.inventoryAt, timezone);
    const stockKnown = Boolean(stockDate && dateDistanceInDays(stockDate, window.today) <= 2 && stockDate <= window.today);
    const acceptedBills = (facts.bills || []).filter((bill) => bill.confirmed);
    const byBill = keyed(facts.lines || [], rentBillKey);
    const reconciledBills = new Set(acceptedBills.filter((bill) => {
      const entries = byBill.get(rentBillKey(bill));
      return entries && warehouseRentMatchesBill(entries, bill);
    }).map(rentBillKey));
    const lines = (facts.lines || []).filter((line) => reconciledBills.has(rentBillKey(line)) && line.to <= window.to).map((line) => withRate(line, rateFor));
    const dailyBills = keyed((facts.bills || []).filter((bill) => bill.source === "wms" &&
      bill.settlementCycle === "0" && !bill.withdrawn && bill.chargeOn <= window.to), (bill) => bill.chargeOn);
    const yunDays = new Set([...dailyBills].filter(([, bills]) => bills.every((bill) => {
      const id = rentBillKey(bill);
      return reconciledBills.has(id) && byBill.get(id).every(yunDailyLine);
    })).map(([day]) => day));
    const yunBilling = { days: yunDays, through: [...yunDays].sort().at(-1) || "" };
    const disputedSkus = new Set((facts.lines || []).filter((line) => !reconciledBills.has(rentBillKey(line))).map((line) => line.sku));
    const detailsBySku = keyed(lines, (line) => line.sku);
    const stockBySku = keyed(inventoryIndex.get(warehouse.id) || [], (row) => rentSku(row.sku || row.countrySku));
    const lotsBySku = keyed(facts.lots || [], (lot) => lot.sku);
    const disputedMonths = (warehouse.disputedShipmentMonths || [])
      .filter((month) => month >= window.from.slice(0, 7) && month <= window.to.slice(0, 7));
    const shipmentCovered = rentWindowCovered(warehouse.shipmentWindows || [], window.from, window.to);
    const sales = salesIndex(ordersIndex.get(warehouse.id) || [], { ...warehouse, timezone }, window,
      shipmentCovered && !disputedMonths.length, reviewOrders);
    const billedCoverage = rentWindowCovered(facts.windows || [], billingWindow.from, billingWindow.to);
    const ledger = allowWarehouseTotals && warehouse.providerId === "sea_wms" && !billedCoverage
      ? monthlyRentReconciliation(facts.monthlyRentReconciliation, rentMonth, billingWindow) : {};
    const periodBillRecords = acceptedBills.filter((bill) => bill.chargeOn >= billingWindow.from && bill.chargeOn <= billingWindow.to);
    const billedSkuLines = lines.filter((line) => inWindow(line.from, line.to, billingWindow));
    const warehouseOnlyRent = !billedSkuLines.length && Boolean(ledger.current || periodBillRecords.length);
    const listableSkus = new Set([...stockBySku.keys(), ...billedSkuLines.map((line) => line.sku)]);
    const warehouseRows = [];
    for (const sku of listableSkus) {
      if (!sku || !warehouse.skuAllowed(sku)) continue;
      const stock = stockBySku.get(sku) || [];
      const skuLines = detailsBySku.get(sku) || [];
      const periodLines = skuLines.filter((line) => inWindow(line.from, line.to, billingWindow));
      const nearRent = rentMonth ? skuLines.filter((line) => inWindow(line.from, line.to, window)) : periodLines;
      const available = stockKnown ? stock.reduce((sum, item) => sum + quantity(item.availableQty), 0) : null;
      const locked = stockKnown ? stock.reduce((sum, item) => sum + quantity(item.lockedQty), 0) : null;
      const onHand = stockKnown ? available + locked : null;
      if (!onHand && stockKnown && !periodLines.length) continue;
      const name = text(stock.find((item) => item.productName)?.productName || stock.find((item) => item.name)?.name || sku);
      const cost = onHand ? costFor({ ...stock[0], sku, country: warehouse.country }, stockDate) : {};
      const value = onHand && cost.unitCostCny > 0 ? rentRound(onHand * cost.unitCostCny) : null;
      const movement = sales.rows.get(sku);
      const salesComplete = sales.complete && !sales.unresolved.has(sku);
      const sales30 = movement?.sales30 || (salesComplete ? 0 : null);
      const soldToday = movement?.lastSale === window.today;
      const availableStock = stock.filter((item) => quantity(item.availableQty) + quantity(item.lockedQty) > 0);
      const recentFirstInbound = Boolean(onHand && availableStock.length && availableStock.every((item) => {
        const from = rentDay(item.firstInboundNotBefore);
        return from && from <= window.today && dateDistanceInDays(from, window.today) < 30;
      }));
      const salesEvidence = sales30 > 0 || soldToday ? "activity" : salesComplete ? "zero" : "unknown";
      const periodRent = totalMoney(periodLines);
      const periodRentStatus = periodRent !== null ? "confirmed" : periodLines.length ? "fx_missing"
        : warehouseOnlyRent ? "warehouse_only" : "missing";
      const carrying = matchedRent(lotsBySku.get(sku) || [], detailsBySku.get(sku) || [], cost.unitCostCny, onHand, locked, window.today, yunBilling);
      const reasons = [...carrying.reasons];
      if (!salesComplete && onHand) {
        if (disputedMonths.length) reasons.push(`${disputedMonths.join("、")} 出库总量待对账`);
        if (!shipmentCovered) reasons.push("近 30 天销售出库日期覆盖不足");
        if (sales.unresolved.has(sku)) reasons.push("有出库记录缺实发时间或明细标识");
      }
      if (onHand && periodRentStatus !== "confirmed") {
        const rentReason = periodRentStatus === "warehouse_only" ? "选定期间只有仓级账单金额"
          : periodRentStatus === "fx_missing" ? "选定期间的 SKU 仓租缺折算汇率" : "缺选定期间的 SKU 仓租明细";
        reasons.push(rentReason);
      }
      if (onHand && !cost.unitCostCny && !reasons.some((reason) => reason.includes("成本"))) reasons.push("缺仓库货值成本或折算汇率");
      if (disputedSkus.has(sku)) {
        reasons.push("账单金额或状态已变更，请核对 SKU 明细");
        carrying.rent = null;
        carrying.ratio = null;
        carrying.through = "";
        carrying.basis = "";
        for (const lot of carrying.lots) lot.rent = null;
      }
      if (!stockKnown) reasons.push("缺近期成功的库存同步");
      const agedLots = carrying.lots.filter((lot) => lot.age >= 30 && lot.availableQty > 0);
      const clearanceLots = carrying.ratio === null ? [] : agedLots.filter((lot) => lot.rent !== null
        && lot.rent / (lot.qty * cost.unitCostCny) >= 0.8);
      const freshRent = !yunBilling.through || (carrying.through && dateDistanceInDays(carrying.through, window.to) <= 1);
      if (carrying.rent !== null && !freshRent) reasons.push("最新已核对日账单截至 " + carrying.through);
      const eligible = freshRent && salesEvidence === "zero" && clearanceLots.length > 0;
      const clearanceQty = eligible ? clearanceLots.reduce((sum, lot) => sum + lot.availableQty, 0) : 0;
      const highRent = carrying.ratio !== null && carrying.ratio >= 1;
      const watch = carrying.ratio >= 0.5 || (salesEvidence === "zero" && carrying.lots.some((lot) => lot.age >= 30));
      const level = excludedSku(sku) ? "supplies" : eligible ? "clearance" : watch ? "watch"
        : salesEvidence === "activity" && onHand ? "moving" : reasons.length ? "verify" : "normal";
      const recommendation = level === "clearance" ? "评估降价、组合销售或清仓"
        : level === "watch" ? (locked ? "核查锁定库存，评估促销和减少补货" : "评估促销和减少补货")
          : level === "moving" ? "持续跟踪销量与仓租" : level === "verify" ? "核对缺项后评估" : "";
      warehouseRows.push({
        warehouseId: warehouse.id, warehouseName: warehouse.name, country: warehouse.country, sku, name,
        available, locked, onHand, value, unitCost: cost.unitCostCny ?? null, costSource: cost.sourceLabel || "",
        costEffectiveOn: cost.costEffectiveDate || "", sales30, salesComplete, salesEvidence, soldToday, lastSale: movement?.lastSale || "",
        maxAge: carrying.lots.length ? Math.max(...carrying.lots.map((lot) => lot.age)) : null, recentFirstInbound,
        agedAvailable: carrying.aged, activeRent: carrying.rent, ratio: carrying.ratio, through: carrying.through, rentBasis: carrying.basis, highRent,
        periodRent, periodRentStatus, recentPeriodRent: totalMoney(nearRent), level, reasons, recommendation, clearanceQty: level === "clearance" ? clearanceQty : 0,
        clearanceLotIds: level === "clearance" ? clearanceLots.map((lot) => lot.id) : [],
        clearanceValue: level === "clearance" ? rentRound(clearanceLots.reduce((sum, lot) => sum + lot.availableQty, 0) * cost.unitCostCny) : null,
        lots: carrying.lots, rentLines: skuLines,
      });
    }
    const periodBills = allowWarehouseTotals ? periodBillRecords.map((bill) => withRate(bill, rateFor)) : [];
    const pendingBills = allowWarehouseTotals ? (facts.bills || []).filter((bill) => !bill.confirmed && !bill.withdrawn && bill.chargeOn >= billingWindow.from && bill.chargeOn <= billingWindow.to).map((bill) => withRate(bill, rateFor)) : [];
    const clearance = warehouseRows.filter((row) => row.level === "clearance");
    const ledgerSummary = ledger.current ? {
      billNo: `WMS 财务对账月汇总 ${ledger.current.month}（${ledger.current.account}）`,
      from: ledger.current.month + "-01", chargeOn: ledger.current.through, currency: "CNY",
      amount: ledger.current.amount, amountCny: ledger.current.amount, rate: 1, rateDate: "",
      source: "topwms_reconciliation", confirmed: true,
    } : null;
    const covered = billedCoverage || Boolean(ledgerSummary && ledgerSummary.chargeOn === billingWindow.to);
    const detailedDays = new Set(lines.filter((line) => line.source === "wms" && inWindow(line.from, line.to, billingWindow)).map((line) => line.to)).size;
    const ledgerSource = ledger.current
      ? `WMS 财务仓租对账汇总 · 截至 ${ledger.current.through} · SKU 明细待核对`
      : ledger.prior ? `WMS ${ledger.prior.month} 仓租已扣 ${cnyDisplay.format(ledger.prior.amount)} · 选择该月查看` : "";
    const operatingStock = warehouseRows.filter((row) => row.onHand > 0 && row.level !== "supplies");
    const coverage = {
      stockSkus: operatingStock.length,
      movingSkus: operatingStock.filter((row) => row.salesEvidence === "activity").length,
      zeroSalesSkus: operatingStock.filter((row) => row.salesEvidence === "zero").length,
      unknownSalesSkus: operatingStock.filter((row) => row.salesEvidence === "unknown").length,
      batchSkus: operatingStock.filter((row) => row.maxAge !== null).length,
      recentInboundSkus: operatingStock.filter((row) => row.recentFirstInbound).length,
      periodRentSkus: operatingStock.filter((row) => row.periodRent !== null).length,
      activeRentSkus: operatingStock.filter((row) => row.activeRent !== null).length,
      valuedSkus: operatingStock.filter((row) => row.value !== null).length,
      shipmentWindow: { from: window.from, to: window.to },
      disputedMonths,
      warehouseOnlyRent,
    };
    summaries.push({
      coverage,
      id: warehouse.id, name: warehouse.name, country: warehouse.country, timezone, window: billingWindow, stockKnown, stockAt: warehouse.inventoryAt || "",
      orderAt: warehouse.orderAt || "", salesComplete: sales.complete, rentAt: (ledger.current || ledger.prior)?.observedAt || facts.syncedAt || facts.importedAt || "",
      rentSource: facts.error || (detailedDays ? `WMS 已核对 ${detailedDays} 天 SKU 仓租明细`
        : ledgerSource || facts.detailError || (facts.syncedAt ? (lines.length ? "WMS 仓租账单及已核对明细" : "WMS 仓级账单，明细待同步")
          : facts.importedAt ? "已导入仓库原始明细" : warehouse.rentNote || "待接入仓租明细")),
      rentCovered: covered, bills: [...(ledgerSummary ? [ledgerSummary] : periodBills), ...pendingBills],
      periodRent: allowWarehouseTotals ? (ledgerSummary?.amountCny ?? (covered && !periodBills.length ? 0 : totalMoney(periodBills)))
        : totalMoney(warehouseRows.filter((row) => row.periodRent !== null).map((row) => ({ amountCny: row.periodRent }))),
      pendingRent: totalMoney(pendingBills), hasRestrictedTotals: !allowWarehouseTotals,
      clearanceCount: clearance.length, clearanceQty: clearance.reduce((sum, row) => sum + row.clearanceQty, 0),
      clearanceValue: rentRound(clearance.reduce((sum, row) => sum + row.clearanceValue, 0)),
      clearancePeriodRent: totalMoney(clearance.map((row) => ({ amountCny: row.recentPeriodRent }))),
      needsReview: !stockKnown || !sales.complete || !covered || warehouseRows.some((row) => row.reasons.length),
    });
    rows.push(...warehouseRows);
  }
  const levelRank = Object.keys(rentLevels);
  rows.sort((a, b) => levelRank.indexOf(a.level) - levelRank.indexOf(b.level)
    || (b.ratio ?? -1) - (a.ratio ?? -1) || (b.periodRent ?? -Infinity) - (a.periodRent ?? -Infinity) || a.sku.localeCompare(b.sku));
  summaries.sort((a, b) => Number(b.clearanceCount > 0) - Number(a.clearanceCount > 0)
    || (b.clearancePeriodRent ?? -Infinity) - (a.clearancePeriodRent ?? -Infinity) || b.clearanceCount - a.clearanceCount || a.name.localeCompare(b.name, "zh-CN"));
  return { generatedAt: now.toISOString(), rows, warehouses: summaries };
}
