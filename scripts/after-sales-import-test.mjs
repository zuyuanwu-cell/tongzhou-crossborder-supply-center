import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { unzipSync, strFromU8 } from "fflate";
import {
  AFTER_SALES_PRIMARY_REASON_CODES, AFTER_SALES_SECONDARY_REASON_CODES, calculateAfterSalesLiability,
} from "../server/after-sales.js";

// Load the same typed matching functions as the operator page, with no HTTP listener.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, optimizeDeps: { disabled: true } });
try {
  const { groupOrders, matchOrder } = await vite.ssrLoadModule("/src/after-sales-import.ts");
  const schema = JSON.parse(readFileSync(new URL("../src/after-sales-import-schema.json", import.meta.url)));
  const book = unzipSync(readFileSync(new URL("../public/templates/after-sales-import-v1.xlsx", import.meta.url)));
  const xml = strFromU8(book["xl/worksheets/sheet1.xml"]);
  const text = xml + (book["xl/sharedStrings.xml"] ? strFromU8(book["xl/sharedStrings.xml"]) : "");
  assert.match(strFromU8(book["xl/workbook.xml"]), /name="售后导入"/);
  assert.match(xml, /state="frozen"/);
  assert.match(xml, /sqref="B2:B201"/);
  assert.match(xml, /sqref="C2:C201"/);
  for (const header of schema.headers) assert.ok(text.includes(header), header);
  for (const [options, codes] of [[schema.primaryReasonOptions, AFTER_SALES_PRIMARY_REASON_CODES], [schema.secondaryReasonOptions, AFTER_SALES_SECONDARY_REASON_CODES]]) {
    assert.deepEqual(Object.fromEntries(options.map(({ code, label }) => [code, label])), codes);
    for (const item of options) assert.ok(xml.includes(item.label));
  }
  const number = "001234567890123456";
  const row = (patch = {}, line = 2) => {
    const cells = [number, "仓库错发", "补发且留错品", "2", "SKU-A", "", "", "", "测试收件信息", "3.50", "1", "包装差额", ""];
    return { cells: Object.assign(cells, patch), line };
  };
  const pic = (name = number + ".png") => ({ name, size: 100 });
  const file = pic();
  const group = (rows, files = [file], existing = new Set()) => groupOrders(rows, files, existing).groups[0];
  const response = { source: "warehouse_wms_cache", order: {
    orderNumber: number, customer: {}, items: ["SKU-A", "SKU-B", "SKU-C"].map((sku) => ({ sku, orderedQty: 3, affectedQty: 3, unitCostCny: 10.13 })),
    packagingFeeCny: 6, warehouseOptions: [{ id: "1", name: "一仓" }], existingTickets: [],
  } };
  const match = (g, patch = {}) => matchOrder(g, { ...response, order: { ...response.order, ...patch } }, "demo");
  const detail = group([row(), row({ 1: "", 2: "", 3: "1", 4: "SKU-B", 7: "0" }, 4)]);
  const result = match(detail);
  assert.equal(detail.error, "");
  assert.deepEqual(detail.files, [file]);
  assert.deepEqual(result.input.originalItems.map((item) => item.affectedQty), [2, 1, 0]);
  assert.deepEqual(result.input.reissueItems.map((item) => item.quantity), [2]);
  assert.equal(result.input.notificationTeamId, "demo");
  assert.equal(result.amount, 38.89);
  assert.equal(result.amount, calculateAfterSalesLiability({ ...result.input, affectedItems: result.input.originalItems, packagingFeeCny: 6 }).totalWarehouseLiabilityCny);
  assert.deepEqual(result.pending, []);
  assert.deepEqual(match(group([row()], [])).pending, ["待补图片"]);
  assert.match(group([row()], [], new Set([number])).error, /草稿/);
  assert.match(group([row(), row({ 1: "运输破损" }, 3)]).error, /第 3 行/);
  for (const patch of [{ 1: "错" }, { 2: "错" }, { 3: "0" }, { 3: "1.2" }, { 7: "3" }, { 9: "-2" }, { 10: "1.005" }, { 11: "" }]) {
    assert.ok(group([row(patch)]).error, JSON.stringify(patch));
  }
  const two = [{ id: "1", name: "一仓" }, { id: "2", name: "二仓" }];
  assert.throws(() => match(detail, { warehouseOptions: two }), /唯一的授权仓库/);
  assert.equal(match(group([row({ 6: "二仓" })]), { warehouseOptions: two }).input.warehouseId, "2");
  assert.throws(() => match(detail, { existingTickets: [{ id: "AS-1" }] }), /已有售后/);
  assert.throws(() => match(detail, { orderNumber: "OTHER" }), /原单号不一致/);
  assert.throws(() => match(group([row(), row({}, 3)])), /SKU 重复/);
  assert.throws(() => match(group([row({ 3: "4" })])), /超过原购/);
  assert.throws(() => match(group([row({ 4: "" })])), /匹配的 SKU/);
  assert.throws(() => match(group([row({ 4: "SKU-UNKNOWN" })])), /匹配的 SKU/);
  const missing = match(group([row({ 8: "" })]), { items: [{ sku: "SKU-A", orderedQty: 2, unitCostCny: 0 }] });
  assert.deepEqual(missing.pending, ["待补收件信息", "待补商品成本"]);
  assert.equal(missing.amount, undefined);
  assert.match(group([row()], [file, file]).error, /同名图片/);
  assert.match(group([row()], [{ ...file, size: 8388609 }]).error, /超过 8 MB/);
  const conflict = groupOrders([row({ 5: "同图.jpg" }), row({ 0: "other", 5: "同图.jpg" }, 3)], [pic("同图.jpg"), file], new Set());
  assert.equal(conflict.groups.every((g) => /多单引用/.test(g.error)), true);
  assert.deepEqual(conflict.unused, [file]);
  assert.match(group([row({ 5: "A.png；B.jpg" })], [pic("a.png")]).pending[0], /未选择/);
  console.log("after-sales import schema, grouping, attachments and liability checks passed");
} finally {
  await vite.close();
}
