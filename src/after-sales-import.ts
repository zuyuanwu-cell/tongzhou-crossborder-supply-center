import type { AfterSalesOrderSyncPayload, createAfterSalesTicket } from "./api";
import type { ImportRow } from "./after-sales-workbook";
import { headers, primaryReasonOptions, secondaryReasonOptions } from "./after-sales-import-schema.json";

export function reasonCode(options: Array<{ code: string; label: string }>, label: string) {
  return options.find((item) => item.label === label)?.code || "";
}

export function responsibilityFor(primary: string, secondary: string) {
  if (["仓库错发", "仓库漏发少发"].includes(primary) || secondary === "仓库发错货，客户差评不退货") {
    return { party: "warehouse", label: "仓库承担", explanation: "履约环节责任，计入商品成本与操作费。" };
  }
  if (primary === "产品质量问题") return { party: "supplier_quality", label: "产品 / 供应链", explanation: "默认进入质量追责，仓库承担金额为 0；管理员可复核转责。" };
  if (["快递丢失", "运输破损"].includes(primary)) return { party: "logistics", label: "物流承运方", explanation: "默认进入物流索赔，仓库仅协助举证；包装不当时应由管理员转责。" };
  if (primary === "SKU匹配错误") return { party: "operations", label: "运营 / 系统", explanation: "默认按映射或配置问题处理，不自动计入仓库承担。" };
  return { party: "pending_review", label: "待选择原因", explanation: "选择一级分类后自动判断责任归属。" };
}

type TicketInput = Parameters<typeof createAfterSalesTicket>[0];
export type ImportGroup = {
  number: string;
  rows: ImportRow[];
  files: File[];
  error: string;
  pending: string[];
  input?: TicketInput;
  source?: string;
  amount?: number;
  result?: string;
};
const imageExt = /\.(png|jpe?g|webp|gif)$/i;
const key = (text: string) => text.trim().toLowerCase();
const cents = (value: number) => Math.round((value + Number.EPSILON) * 100);
const at = (row: ImportRow, message: string) => "第 " + row.line + " 行" + message;

function checkRows(group: ImportGroup) {
  const first = group.rows[0].cells;
  const [number, primary, secondary] = first;
  if (!number || number.length > 160 || /[\r\n,]/.test(number)) return "请填写有效的平台后台订单号";
  if (!reasonCode(primaryReasonOptions, primary)) return "请在首行选择有效的售后一级分类";
  if (!reasonCode(secondaryReasonOptions, secondary)) return "请在首行选择有效的售后二级分类";
  for (const row of group.rows) {
    if (row.error) return row.error;
    const cells = row.cells;
    for (const i of [1, 2, 5, 6, 8, 9, 10, 11, 12]) {
      if (cells[i] && cells[i] !== first[i]) return at(row, "「" + headers[i] + "」与同单首行不一致");
    }
    if (!/^[1-9]\d*$/.test(cells[3]) || !Number.isSafeInteger(Number(cells[3]))) return at(row, "受影响数量须为正整数");
    if (cells[7] && (!/^\d+$/.test(cells[7]) || Number(cells[7]) > Number(cells[3]))) return at(row, "补发数量须为不超过受影响数量的非负整数");
    if (group.rows.length > 1 && !cells[4]) return at(row, "同单多行须逐行填写 SKU");
  }
  if ([first[9], first[10]].some((v) => v && (!/^\d+(\.\d{1,2})?$/.test(v) || !Number.isSafeInteger(cents(Number(v)))))) return "金额须为非负数，最多两位小数";
  if ((Number(first[9]) || Number(first[10])) && !first[11]) return "请填写金额调整说明";
  return "";
}

export function groupOrders(rows: ImportRow[], files: File[], existing: Set<string>) {
  const groups = new Map<string, ImportGroup>();
  for (const row of rows) {
    const number = row.cells[0];
    const id = number || "\0" + row.line;
    if (!groups.has(id)) groups.set(id, { number, rows: [], error: "", files: [], pending: [] });
    groups.get(id)!.rows.push(row);
  }
  const byName = new Map<string, File[]>();
  const byOrder = new Map<string, string[]>();
  for (const file of files) {
    const name = key(file.name);
    byName.set(name, [...(byName.get(name) || []), file]);
    const stem = name.replace(imageExt, "");
    if (stem !== name) byOrder.set(stem, [...(byOrder.get(stem) || []), name]);
  }
  const claims = new Map<string, ImportGroup>();
  const numbers = new Set([...groups.keys()].map(key));
  for (const group of groups.values()) {
    const explicit = group.rows[0].cells[5];
    const names = explicit ? explicit.split(/[;；\n]/).map(key).filter(Boolean) : byOrder.get(key(group.number)) || [];
    group.error = checkRows(group);
    if (existing.has(group.number)) group.error = "本人已有草稿，请到草稿箱继续编辑";
    if (names.length > 8) group.error ||= "每单最多选择 8 张图片";
    if (new Set(names).size !== names.length) group.error ||= "存在同名图片，请检查是否重复选择或填写";
    if (!names.length) group.pending.push("待补图片");
    for (const name of names) {
      const previous = claims.get(name);
      if (previous && previous !== group) {
        previous.error = group.error = "同一图片被多单引用，请核对 " + name;
      }
      claims.set(name, group);
      const stem = name.replace(imageExt, "");
      if (numbers.has(stem) && stem !== key(group.number)) group.error ||= "图片名对应另一订单，请核对 " + name;
      const matches = byName.get(name) || [];
      if (!imageExt.test(name) || /[\\/]/.test(name)) group.error ||= "请填写图片文件名（含扩展名），不要填路径或链接";
      else if (!matches.length) group.pending.push("未选择 " + name);
      else if (matches.length > 1) group.error ||= "选中了同名图片，请重命名 " + name;
      else if (!matches[0].size || matches[0].size > 8 * 1024 * 1024) group.error ||= "图片为空或超过 8 MB，" + name;
      else group.files.push(matches[0]);
    }
  }
  return { groups: [...groups.values()], unused: files.filter((file) => !claims.has(key(file.name))) };
}

export function matchOrder(group: ImportGroup, response: AfterSalesOrderSyncPayload, teamId: string): ImportGroup {
  const { order, source } = response;
  const [, primary, secondary, , , , warehouse, , recipient, extra, recovery, adjustment, remark] = group.rows[0].cells;
  if (!order || order.orderNumber !== group.number) throw new Error("原单号不一致，已停止导入");
  if (order.existingTickets?.length) throw new Error("已有售后记录，请在单笔填报中核实");
  const choices = order.warehouseOptions || [];
  const warehouses = warehouse ? choices.filter((w) => w.name === warehouse)
    : choices.filter((w) => choices.length === 1 || w.id === order.warehouseId);
  if (warehouses.length !== 1) throw new Error("请填写唯一的授权仓库名称" + (choices.length ? "（" + choices.map((w) => w.name).join(" / ") + "）" : ""));
  const items = order.items.map((item) => ({ ...item, affectedQty: 0 }));
  const reissueItems: TicketInput["reissueItems"] = [];
  const mustReissue = secondary === "补发且留错品";
  for (const row of group.rows) {
    const sku = row.cells[4];
    const matches = sku ? items.filter((item) => item.sku === sku) : items;
    if (matches.length !== 1 || !matches[0].sku) throw new Error(at(row, "请填写原单中唯一匹配的 SKU" + (sku ? "，当前为 " + sku : "")));
    const item = matches[0];
    if (item.affectedQty) throw new Error(at(row, "同单 SKU 重复，请合并数量"));
    item.affectedQty = Number(row.cells[3]);
    if (!Number.isFinite(item.orderedQty) || item.affectedQty > item.orderedQty) throw new Error(at(row, "受影响数量超过原购数量 " + item.orderedQty));
    const quantity = row.cells[7] ? Number(row.cells[7]) : mustReissue ? item.affectedQty : 0;
    if (quantity) reissueItems.push({ sku: item.sku, productName: item.productName, imageUrl: item.imageUrl, quantity,
      unitCostCny: item.unitCostCny, costSource: item.costSource, costMissing: item.costMissing });
  }
  const pending = [...group.pending];
  const needsReissue = mustReissue || reissueItems.length > 0;
  const customer = { ...order.customer, recipientInfo: recipient || order.customer?.recipientInfo || "" };
  if (needsReissue && !reissueItems.length) pending.push("待选择补发商品");
  if (needsReissue && !customer.recipientInfo.trim()) pending.push("待补收件信息");
  const liable = responsibilityFor(primary, secondary).party === "warehouse";
  const affected = items.filter((item) => item.affectedQty > 0);
  const missing = liable && affected.some((item) => !(item.unitCostCny > 0));
  if (missing) pending.push("待补商品成本");
  const base = liable ? affected.reduce((sum, item) => sum + cents(item.unitCostCny) * item.affectedQty, cents(order.packagingFeeCny || 0)) : 0;
  const fee = order.operationFee;
  const feePending = liable && fee && (fee.status !== "confirmed" || fee.warehouseId !== warehouses[0].id);
  if (feePending) pending.push(fee.reason || "实际操作费与处理仓库不匹配，请核对原单");
  const amount = missing || feePending ? undefined : Math.max(0, base + cents(Number(extra)) - cents(Number(recovery))) / 100;
  const input: TicketInput = {
    batchImport: true, order, customer, warehouseId: warehouses[0].id, warehouseName: warehouses[0].name,
    notificationTeamId: teamId, originalItems: items, reissueItems, needsReissue, evidenceIds: [],
    primaryReason: primary, secondaryReason: secondary,
    primaryReasonCode: reasonCode(primaryReasonOptions, primary), secondaryReasonCode: reasonCode(secondaryReasonOptions, secondary),
    additionalLiabilityCny: Number(extra), customerRecoveryCny: Number(recovery), adjustmentReason: adjustment, operatorRemark: remark,
  };
  return { ...group, input, pending, amount, source };
}
