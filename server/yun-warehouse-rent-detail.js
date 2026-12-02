
import { createHash } from "node:crypto";
import { parseXlsx } from "./xlsx-lite.js";
import { rentCurrency, rentDay, rentSku, warehouseRentMatchesBill } from "./slow-moving-risk.js";

const fields = { sku: "SKU", receiving: "入库单", shelf: "上架时间", day: "计费时间", quantity: "数量",
  charge: "产品金额", currency: "币种", category: "仓租类型" };
const clean = (value) => String(value ?? "").trim();

export function decodeYunDailyRentWorkbook(bytes, bill) {
  if (String(bill.settlementCycle) !== "0") throw new Error("云仓明细同步当前适用于日结账单。");
  const table = parseXlsx(bytes, { maxUncompressedBytes: 35 * 1024 * 1024, maxRows: 30_000, maxColumns: 50 });
  const headers = (table[0] || []).map((value) => clean(value).replace(/\s*[（(].*$/, ""));
  const columns = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, headers.indexOf(value)]));
  if (Object.values(columns).some((column) => column < 0)) throw new Error("云仓明细缺少计费日、SKU、批次或金额字段。");
  // The workbook repeats grouped totals in 金额. 产品金额 is the row's daily charge.
  const groups = new Map();
  for (const row of table.slice(1)) {
    const get = (key) => clean(row[columns[key]]);
    const sku = rentSku(get("sku"));
    if (!sku) {
      if (get("charge") && Number(get("charge")) !== 0) throw new Error("云仓明细有无法归属到 SKU 的费用。");
      continue;
    }
    const day = rentDay(get("day").slice(0, 10));
    const shelvedOn = rentDay(get("shelf").slice(0, 10));
    const quantity = Number(get("quantity"));
    const currency = rentCurrency(get("currency"));
    const amount = Number(get("charge"));
    if (day !== bill.chargeOn || currency !== bill.currency || !get("charge") || !Number.isFinite(amount)
        || !get("quantity") || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new Error("云仓明细行的计费日期、币种或数量与账单不一致。");
    }
    const lotId = get("category") === "标准" && shelvedOn && shelvedOn <= day ? get("receiving") : "";
    const key = JSON.stringify([sku, lotId, lotId ? shelvedOn : ""]);
    const group = groups.get(key) || {
      billNo: bill.billNo, lineId: "yun:" + createHash("sha256").update(key).digest("hex").slice(0, 28),
      sku, lotId, shelvedOn: lotId ? shelvedOn : "", from: day, to: day, billedQty: 0, currency, amount: 0, source: "wms",
    };
    group.billedQty += quantity;
    group.amount += amount;
    groups.set(key, group);
  }
  const lines = [...groups.values()];
  if (!lines.length || !warehouseRentMatchesBill(lines, bill)) throw new Error("云仓按日 SKU 计费合计与正式扣费未对上。");
  return lines;
}
