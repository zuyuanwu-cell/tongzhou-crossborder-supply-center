import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mergeMonthlyCoverage } from "./overseas-monthly-consumption.js";
import { rentBillKey, rentCurrency, rentDay, rentRound, rentSku } from "./slow-moving-risk.js";

const text = (value) => String(value ?? "").trim();
const lineKey = (row) => JSON.stringify([rentBillKey(row), row.lineId]);
const lotKey = (row) => JSON.stringify([row.sku, row.id]);
const initialState = () => ({ bills: [], lines: [], lots: [], windows: [], history: [], revision: 0 });

function trackChanges(previous, incoming, keyOf, kind, history, meta) {
  const records = new Map(previous.map((row) => [keyOf(row), row]));
  for (const row of incoming) {
    const key = keyOf(row);
    const prior = records.get(key);
    if (JSON.stringify(prior) === JSON.stringify(row)) continue;
    if (prior) history.push({ kind, key, prior, ...meta });
    records.set(key, row);
  }
  return [...records.values()];
}

export function applyWarehouseRentChanges(state, patch, meta) {
  const history = [...state.history];
  const bills = trackChanges(state.bills, patch.bills || [], rentBillKey, "bill", history, meta);
  const replacedBills = new Set(patch.replaceLineBills || []);
  const incomingLineKeys = new Set((patch.lines || []).map(lineKey));
  const lines = trackChanges(state.lines, patch.lines || [], lineKey, "line", history, meta).filter((row) => {
    const key = lineKey(row);
    if (!replacedBills.has(rentBillKey(row)) || incomingLineKeys.has(key)) return true;
    history.push({ kind: "line", key, prior: row, ...meta });
    return false;
  });
  const replacedSkus = new Set(patch.lotSkus || []);
  const incomingLots = new Set((patch.lots || []).map(lotKey));
  const lots = trackChanges(state.lots, patch.lots || [], lotKey, "lot", history, meta).filter((row) => {
    const key = lotKey(row);
    if (!replacedSkus.has(row.sku) || incomingLots.has(key)) return true;
    history.push({ kind: "lot", key, prior: row, ...meta });
    return false;
  });
  const windows = patch.window ? mergeMonthlyCoverage(state.windows, patch.window) : state.windows;
  return { ...state, ...patch.metadata, bills, lines, lots, windows, history, revision: state.revision + 1 };
}

export function createWarehouseRentStore(directory) {
  const cache = new Map();
  const pathFor = (id) => join(directory, createHash("sha256").update(id).digest("hex") + ".json");
  function get(id) {
    if (!cache.has(id)) {
      const path = pathFor(id);
      cache.set(id, existsSync(path) ? { ...initialState(), ...JSON.parse(readFileSync(path, "utf8")) } : initialState());
    }
    return cache.get(id);
  }
  function update(id, patch, meta, expectedRevision) {
    const current = get(id);
    if (expectedRevision !== undefined && current.revision !== expectedRevision) throw new Error("仓租或库存批次在预览后有更新，请重新预览。");
    const next = applyWarehouseRentChanges(current, patch, meta);
    const path = pathFor(id);
    const temporary = path + "." + randomBytes(8).toString("hex") + ".tmp";
    mkdirSync(directory, { recursive: true });
    try {
      writeFileSync(temporary, JSON.stringify(next), { flag: "wx" });
      renameSync(temporary, path);
    } finally {
      rmSync(temporary, { force: true });
    }
    cache.set(id, next);
    return next;
  }
  return { get, update };
}

export const rentImportHeaders = [
  "记录类型", "仓库", "账单号", "账单明细号", "账单日期", "计租开始日", "计租截止日", "SKU", "入库批次",
  "计费数量", "金额", "币种", "原账单总金额", "批次上架日", "批次可售量", "批次锁定量", "库存采集日",
];
const expectedType = new Set(["账单明细", "批次库存"]);

function decimal(value) {
  const source = text(value);
  if (!/^-?(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,6})?$/.test(source)) return null;
  return Number(source.replaceAll(",", ""));
}

function wholeQuantity(value) {
  const number = decimal(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

export function decodeWarehouseRentWorksheet(grid, warehouse, today) {
  const columns = new Map((grid[0] || []).map((name, index) => [text(name), index]));
  if (!["记录类型", "仓库", "SKU"].every((header) => columns.has(header))) throw new Error("请使用仓租导入模板，保留记录类型、仓库和 SKU 表头。");
  if (grid.length > 10001) throw new Error("单次最多导入 10,000 行，请按账单拆分文件。");
  const names = new Set(warehouse.names.map((value) => text(value).toUpperCase()).filter(Boolean));
  const bills = new Map(), lines = new Map(), lots = new Map(), errors = [];
  const get = (row, header) => text(row[columns.get(header)]);
  for (const [index, row] of grid.slice(1).entries()) {
    if (!row.some((value) => text(value))) continue;
    const field = (name) => get(row, name);
    const type = field("记录类型"), sku = rentSku(field("SKU")), id = field("入库批次");
    const reject = (message) => errors.push({ row: index + 2, sku, message });
    if (!expectedType.has(type) || !names.has(field("仓库").toUpperCase()) || !sku || sku.length > 128 || id.length > 150) {
      reject("请核对记录类型、SKU 及工作表中的仓库与所选仓库是否一致。");
      continue;
    }
    if (type === "批次库存") {
      const shelvedOn = rentDay(field("批次上架日"));
      const observedOn = rentDay(field("库存采集日"));
      const availableQty = wholeQuantity(field("批次可售量"));
      const locked = wholeQuantity(field("批次锁定量"));
      if (!id || !shelvedOn || !observedOn || shelvedOn > observedOn || observedOn > today || availableQty === null || locked === null || availableQty + locked <= 0) {
        reject("批次库存需填写入库批次、上架日、库存采集日、可售量及锁定量。");
        continue;
      }
      const lot = { sku, id, shelvedOn, observedOn, qty: availableQty + locked, availableQty, source: "excel" };
      if (lots.has(lotKey(lot))) reject("同一 SKU 与入库批次重复。请汇总批次的全部库位。");
      else lots.set(lotKey(lot), lot);
      continue;
    }
    const billNo = field("账单号"), lineId = field("账单明细号"), chargeOn = rentDay(field("账单日期"));
    const from = rentDay(field("计租开始日")), to = rentDay(field("计租截止日"));
    const amount = decimal(field("金额")), billAmount = decimal(field("原账单总金额")), currency = rentCurrency(field("币种"));
    const billedQty = wholeQuantity(field("计费数量"));
    if (!billNo || billNo.length > 150 || !lineId || lineId.length > 150 || !chargeOn || chargeOn > today
      || !from || !to || from > to || to > today || amount === null || billAmount === null || !/^[A-Z]{3}$/.test(currency)
      || (id && !(billedQty > 0))) {
      reject("请检查账单号、明细号、日期、原币金额和账单总额；有入库批次时须填写该批计费数量。");
      continue;
    }
    const bill = { billNo, chargeOn, currency, amount: billAmount, confirmed: true, source: "excel" };
    const existing = bills.get(rentBillKey(bill));
    if (existing && (existing.chargeOn !== chargeOn || existing.amount !== billAmount)) {
      reject("同账单号及币种的账单日期和原账单总额应一致。");
      continue;
    }
    const line = { billNo, lineId, sku, lotId: id, from, to, billedQty, currency, amount, source: "excel" };
    if (lines.has(lineKey(line))) reject("同一账单内的明细号重复。");
    else {
      bills.set(rentBillKey(bill), bill);
      lines.set(lineKey(line), line);
    }
  }
  if (!lines.size && !lots.size && !errors.length) throw new Error("表格里没有账单明细或批次库存。");
  return { bills: [...bills.values()], lines: [...lines.values()], lots: [...lots.values()], errors };
}

export function prepareWarehouseRentImport(state, input) {
  const errors = [...input.errors];
  const knownBills = new Map(state.bills.map((bill) => [rentBillKey(bill), bill]));
  const existingLines = new Map(state.lines.map((line) => [lineKey(line), line]));
  const billTotals = new Map();
  for (const line of input.lines) {
    const key = rentBillKey(line);
    billTotals.set(key, rentRound((billTotals.get(key) || 0) + line.amount));
    const prior = existingLines.get(lineKey(line));
    if (prior?.source === "wms" && JSON.stringify({ ...line, source: "wms" }) !== JSON.stringify(prior)) {
      errors.push({ message: `账单 ${line.billNo} 的明细 ${line.lineId} 来自 WMS，请先核对官方记录。` });
    }
  }
  const dates = new Map();
  for (const lot of input.lots) {
    if (dates.has(lot.sku) && dates.get(lot.sku) !== lot.observedOn) errors.push({ sku: lot.sku, message: "同一 SKU 的各批次须来自同一天的在库明细。" });
    dates.set(lot.sku, lot.observedOn);
  }
  for (const existing of state.lots) {
    if (dates.has(existing.sku) && dates.get(existing.sku) < existing.observedOn) {
      errors.push({ sku: existing.sku, message: "批次库存采集日早于当前记录。" });
      dates.delete(existing.sku);
    }
  }
  const groups = [];
  for (const bill of input.bills) {
    const key = rentBillKey(bill);
    const previous = knownBills.get(key);
    const lineAmount = billTotals.get(key);
    if (previous?.source === "wms" && (!previous.confirmed || bill.amount !== previous.amount || bill.chargeOn !== previous.chargeOn)) {
      errors.push({ message: `账单 ${bill.billNo} 的日期、总额或扣费状态与 WMS 不一致。` });
    }
    if (lineAmount !== bill.amount) errors.push({ message: `账单 ${bill.billNo} ${bill.currency} 的明细合计与原账单总额不一致。` });
    groups.push({ ...bill, lineAmount, existing: Boolean(previous) });
  }
  // Each upload contains the verified full statement. Amendments use the same line ID
  // or post a signed correction under its own ID; absent old line IDs need an explicit zero.
  const billKeys = new Set(input.bills.map(rentBillKey));
  const submittedKeys = new Set(input.lines.map(lineKey));
  for (const existing of state.lines) {
    if (billKeys.has(rentBillKey(existing)) && !submittedKeys.has(lineKey(existing))) {
      errors.push({ message: `账单 ${existing.billNo} 缺少已有明细 ${existing.lineId}，修改时请提交完整账单。` });
    }
  }
  return {
    groups, errors,
    patch: {
      bills: input.bills.filter((bill) => knownBills.get(rentBillKey(bill))?.source !== "wms"),
      lines: input.lines.filter((line) => existingLines.get(lineKey(line))?.source !== "wms"),
      lots: input.lots, lotSkus: [...dates.keys()],
    },
  };
}
