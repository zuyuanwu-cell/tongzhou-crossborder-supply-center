import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actualOperationFee, readYunOperationFee } from "../server/after-sales-operation-fee.js";
import { createAfterSalesService, LIABILITY_ONLY } from "../server/after-sales.js";

const raw = { currency: "RMB", fee_details: { OPF: "5.000", totalFee: 88 },
  fee_items: [{ ft_code: "OPF", amount: "5", currency_code: "CNY" }, { ft_code: "shipping", amount: "83" }] };
assert.equal(readYunOperationFee(raw), 5);
assert.equal(readYunOperationFee({ currency: "CNY", fee_details: { OPF: "0" } }), 0);
for (const fields of [{ currency: "RUB" }, { fee_details: { OPF: "6" } }, { fee_details: { OPF: "-" } },
  { fee_items: [], fee_details: { totalFee: "6" } }, { fee_items: [{ ft_code: "OPF", amount: "-1" }] }]) {
  assert.equal(readYunOperationFee({ ...raw, ...fields }), null);
}
const warehouse = { id: "ru2", name: "俄2仓", providerId: "yunwms_ru" };
const order = { orderNumber: "A-123", platform: "OZON", shopAlias: "shop", site: "俄罗斯", warehouseId: "ru2" };
const hit = { found: true, actualReferenceNo: "A-123", platform: "OZON", platformShop: "shop", orderNo: "shipment",
  status: "D", shippedAt: "2026-10-21", items: [{ sku: "RIGHT", quantity: 1 }], operationFeeCny: 5 };
for (const fields of [{ actualReferenceNo: "A-1234" }, { status: "C" }, { operationFeeCny: null }, { found: false }, { platform: "OTHER" }]) {
  assert.equal((await actualOperationFee(order, [warehouse], async () => ({ ...hit, ...fields }))).status, "pending");
}
assert.equal(await actualOperationFee(order, [], async () => hit), null);
assert.equal((await actualOperationFee(order, [warehouse], async () => { throw Error("offline"); })).status, "pending");
assert.equal((await actualOperationFee({ ...order, warehouseId: "" }, [warehouse, { ...warehouse, id: "ru1" }], async () => hit)).status, "pending");
const operationFee = await actualOperationFee(order, [warehouse], async () => hit);
assert.equal(operationFee.status, "confirmed");
const dir = mkdtempSync(join(tmpdir(), "actual-fee-"));
try {
  const service = createAfterSalesService({ cachePath: join(dir, "test.json"), uploadDir: join(dir, "uploads"),
    getProducts: () => ({ catalog: [{ sku: "WRONG", country: "俄罗斯", name: "错发商品", directCostPrice: 11.97, directCostCurrency: "CNY" }] }) });
  const actor = { id: "admin-test", displayName: "测试" };
  const proof = service.saveUploadBytes({ fileName: "test.gif", kind: "evidence", bytes: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") }, actor);
  const input = { order: { ...order, operationFee, packagingFeeCny: 5 }, warehouseId: warehouse.id,
    originalItems: [{ sku: "RIGHT", orderedQty: 1, affectedQty: 1, unitCostCny: 10.13 }],
    wrongItems: [{ sku: "WRONG", affectedQty: 1, unitCostCny: 11.97 }], primaryReason: "仓库错发", secondaryReason: LIABILITY_ONLY,
    batchImport: true, silentBackfill: true, backfillBatch: "test", evidenceIds: [proof.id] };
  const opts = { operationFee, allowSilent: true };
  const submit = (p, options = opts) => service.create({ ...input, ...p }, actor, options);
  assert.throws(() => submit({}, { operationFee }), /管理员/);
  assert.throws(() => submit({ batchImport: 1 }), /管理员/);
  assert.throws(() => submit({ evidenceIds: [] }), /图片凭证/);
  assert.throws(() => submit({ needsReissue: true }), /仅追责/);
  assert.throws(() => submit({ order: { ...input.order, packagingFeeCny: 6 } }), /操作费/);
  assert.throws(() => submit({}, { ...opts, operationFee: { ...operationFee, amountCny: 6 } }), /操作费/);
  assert.throws(() => submit({}, { ...opts, operationFee: { status: "pending" } }), /实际操作费/);
  assert.throws(() => submit({ originalItems: [{ ...input.originalItems[0], affectedQty: 2 }] }), /数量/);
  assert.throws(() => submit({ wrongItems: [{ ...input.wrongItems[0], unitCostCny: 1 }] }), /成本/);
  const { ticket } = submit({});
  assert.equal(ticket.money.totalWarehouseLiabilityCny, 16.97);
  assert.equal(ticket.money.productCostCny, 11.97);
  assert.equal(ticket.money.packagingFeeWaiverCny, 5);
  assert.equal(ticket.wrongItems[0].sku, "WRONG");
  assert.equal(ticket.originalItems[0].sku, "RIGHT");
  assert.equal(ticket.needsReissue, false);
  assert.equal(ticket.silentBackfill, true);
  assert.equal(ticket.secondaryReason, LIABILITY_ONLY);
  const [liability] = service.settlements().items;
  assert.equal(liability.skuSummary, "应发 RIGHT×1 / 错发计费 WRONG×1");
  assert.equal(liability.outstandingCny, 16.97);
  assert.equal(liability.writtenOffCny, 0);
  assert.throws(() => submit({}), /已有售后/);
  assert.throws(() => submit({ silentBackfill: false, batchImport: false, secondaryReasonCode: "wrong_item_bad_review_no_return" }), /重复计费/);
  console.log("PASS actual warehouse charge and silent historic wrong-item registration");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
