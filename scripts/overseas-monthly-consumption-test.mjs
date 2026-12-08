import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { addOpeningWarehouse, openingCaptureDate, resolveDailyOpening } from "../server/opening-inventory-snapshot.js";
import { buildMonthlyConsumption, mergeMonthlyCoverage, monthlyOutboundRows, readMonthlyReturnWindow, recordMonthlyReturns } from "../server/overseas-monthly-consumption.js";
import { applyAnnualWarehouseReview } from "../server/annual-warehouse-review.js";
import { extendMonthlyWarehouseReport, monthlyWarehouseEvidence } from "../server/monthly-warehouse-close.js";
import { exportMonthlyConsumption, monthlyConsumptionExportPart } from "../server/monthly-consumption-export.js";
import { normalizeSeaReturnOrder, normalizeYunReturnOrder } from "../server/warehouse-return-query.js";
import { monthlyStockupReceiptRows, normalizeYunOrderRows } from "../server/wms-adapters.js";

const pickup = { id: "sea", providerId: "sea_wms", country: "印尼", name: "印尼仓" };
const other = { id: "ru", providerId: "yunwms_ru", country: "俄罗斯", name: "俄罗斯仓" };
const after = new Date("2026-12-05T06:00:00Z");
const ship = { warehouseId: pickup.id, providerId: pickup.providerId, orderId: "packet-a", lineId: "one",
  platformOrderSn: "000ABC", orderNo: "WMS-1", platform: "Shopee", verifiedShippedAt: "2026-11-30T16:00:00Z",
  sku: "SKU-A", productName: "商品一", quantity: 10 };
const orderRow = {
  warehouseReturnOrderId: "11", returnSn: "R-1", platformOrderSn: "000ABC", gmtSubmit: "2026-11-30 23:00:00", tab: "on_way",
  goodsSkuList: [{ id: "item-1", goodsSkuOuterId: "SKU-A", quantity: 5, signQuantity: 0, inStorageQuantity: 0, discardQuantity: 0 }],
};
const pending = normalizeSeaReturnOrder(orderRow, pickup, true);
const processed = normalizeSeaReturnOrder({ ...orderRow, tab: "finish", gmtSign: "2026-12-02 10:00:00", gmtFinish: "2026-12-03 15:00:00",
  goodsSkuList: [{ ...orderRow.goodsSkuList[0], signQuantity: 3, inStorageQuantity: 3, inStorageGoodQuantity: 2, inStorageBadQuantity: 1, discardQuantity: 1 }] }, pickup, true);
let history = recordMonthlyReturns({}, [pending], "2026-11-30T16:15:00Z");
history = recordMonthlyReturns(history, [processed], "2026-12-03T12:00:00Z");
const unchanged = recordMonthlyReturns(history, [processed], "2026-12-04T12:00:00Z");
assert.deepEqual(unchanged, history);
assert.deepEqual(recordMonthlyReturns(history, [pending], "2026-11-30T17:00:00Z"), history, "an out-of-order sync cannot rewind a current return");
const windows = mergeMonthlyCoverage([{ from: "2026-10-01", to: "2026-11-30" }], { from: "2026-12-01", to: "2026-12-05" });
assert.deepEqual(windows, [{ from: "2026-10-01", to: "2026-12-05" }]);

const queried = [];
const divided = await readMonthlyReturnWindow("2026-11-27", "2026-11-30", async (from, to) => {
  queried.push([from, to]);
  return { complete: from === to && from !== "2026-11-30", pagesRead: 1, orders: [{ from, to }] };
}, true);
assert.equal(queried.length, 7);
assert.deepEqual(divided.orders.map((row) => row.from), ["2026-11-27", "2026-11-28", "2026-11-29"]);
assert.equal(divided.windows.length, 3);
assert.equal(divided.pagesRead, 7);

const world = {
  warehouses: [pickup],
  orders: [ship, ship, { ...ship, orderId: "other", lineId: "other", outboundType: "replacement", quantity: 3 },
    { ...ship, orderId: "invalid", lineId: "invalid", verifiedShippedAt: "", createdAt: "2026-11-01" }],
  returnOrders: [processed, processed],
  returnHistory: history,
  tickets: [
    { warehouseId: pickup.id, originalOrderNumber: "000ABC", secondaryReason: "客户退全款且退货", status: "pending_warehouse", createdAt: "2026-11-30", originalItems: [{ sku: "SKU-A", affectedQty: 5 }] },
    { warehouseId: pickup.id, originalOrderNumber: "000ABC", secondaryReason: "仅退款", status: "pending_warehouse", createdAt: "2026-11-30", originalItems: [{ sku: "SKU-A", affectedQty: 10 }] },
  ],
  sources: { sea: { shipments: { windows }, returns: { windows, syncedAt: "2026-12-05T06:00:00Z" }, openingCapturedAt: "2026-10-31T19:03:00Z" } },
  openingRows: [{ warehouseId: "sea", sku: "SKU-A", totalQty: 80 }],
  now: after,
};

const tracked = buildMonthlyConsumption({ ...world, month: "2026-11", mode: "shipment" });
assert.deepEqual(tracked.summary, { shipped: 10, otherOutbound: 3, received: 3, restocked: 2, scrapped: 1, awaitingReceipt: 2, awaitingDisposition: 0 });
assert.equal(tracked.openingTotal, 80);
assert.equal(tracked.rows[0].openingQty, 80);
assert.equal(tracked.shipments.length, 2);
assert.equal(tracked.returns.length, 1);
assert.equal(tracked.exceptions.length, 1);
const legacyBeforeMonth = {
  ...processed, id: "sea_wms:sea:99", warehouseReturnId: "99", returnOrderNumber: "OLD",
  createdAt: "2026-09-01", submittedAt: "2026-09-01", completedAt: "2026-09-05",
  items: processed.items.map(({ monthly, ...item }) => item),
};
const legacyNoise = buildMonthlyConsumption({ ...world, month: "2026-11", mode: "warehouse",
  returnOrders: [...world.returnOrders, legacyBeforeMonth] });
assert.equal(legacyNoise.exceptions.filter((row) => row.returnNo === "OLD").length, 0);

const november = buildMonthlyConsumption({ ...world, month: "2026-11", mode: "warehouse" });
assert.equal(november.summary.awaitingReceipt, 5);
assert.equal(november.summary.received, 0);
assert.equal(november.summary.restocked, 0);
const december = buildMonthlyConsumption({ ...world, month: "2026-12", mode: "warehouse" });
assert.equal(december.summary.received, 3);
assert.equal(december.summary.restocked, 2);
assert.equal(december.summary.scrapped, 1);
assert.equal(december.summary.awaitingReceipt, 2);
assert.equal(december.summary.shipped, 0);

const across = normalizeSeaReturnOrder({ ...orderRow, returnSn: "R-OTHER" }, { ...pickup, id: other.id, name: other.name }, true);
const crossWarehouse = buildMonthlyConsumption({ ...world, warehouses: [pickup, other], month: "2026-11", mode: "shipment", warehouseId: "sea",
  returnHistory: {}, returnOrders: [across], tickets: [] });
assert.equal(crossWarehouse.returns[0].shippingWarehouse, pickup.name);
assert.equal(crossWarehouse.returns[0].receivingWarehouse, other.name);
assert.equal(crossWarehouse.returns[0].warehouseId, pickup.id);
const scoped = buildMonthlyConsumption({ ...world, allowedSkus: ["SKU-B"], month: "2026-11", mode: "shipment" });
assert.equal(scoped.returns.length, 0);
assert.equal(scoped.shipments.length, 0);
assert.equal(scoped.exceptions.length, 0);
assert.equal(scoped.rows.length, 0);
assert.throws(() => buildMonthlyConsumption({ ...world, month: "2026-11", mode: "shipment", warehouseId: "unauthorized" }), /权限/);

const cancelled = normalizeSeaReturnOrder({ ...orderRow, tab: "canceled", gmtCancel: "2026-12-02 11:00:00", goodsSkuList: [] }, pickup, true);
const cancelledHistory = recordMonthlyReturns(history, [cancelled], "2026-12-04T12:00:00Z");
assert.equal(buildMonthlyConsumption({ ...world, tickets: [], returnHistory: cancelledHistory, month: "2026-11", mode: "shipment" }).summary.awaitingReceipt, 0);
const incomplete = buildMonthlyConsumption({ ...world, tickets: [], returnHistory: {}, returnOrders: [{
  ...processed, items: processed.items.map((item) => ({ ...item, monthly: { ...item.monthly, restockedAt: "", scrappedAt: "" } })),
}], month: "2026-12", mode: "warehouse" });
assert.equal(incomplete.summary.restocked, 0);
assert.equal(incomplete.summary.scrapped, 0);
assert.equal(incomplete.completeness.returns, false);

const yun = normalizeYunReturnOrder({ return_code: "RU1", spo_status: "5", spo_complete_time: "2026-12-03",
  items: [{ product_sku: "SKU-A", back_quantity: 5, received_qty: 5, sop_unsellable_qty: 3, exception_process_instruction: 4 }] }, other, true);
assert.equal(yun.items[0].monthly.scrapped, null, "a disposal instruction does not prove a confirmed scrap amount");
const yunShipment = normalizeYunOrderRows({ order_code: "R-123", date_create: "2026-11-01", items: [{ product_sku: "SKU-A", quantity: 1 }] }, other)[0];
assert.ok(yunShipment.shippedAt);
assert.equal(yunShipment.verifiedShippedAt, "");

const day = "2026-12-01";
assert.equal(openingCaptureDate(new Date("2026-11-30T18:59:59Z")), "");
assert.equal(openingCaptureDate(new Date("2026-11-30T19:00:00Z")), day);
assert.equal(openingCaptureDate(new Date("2026-11-30T19:15:00Z")), "");
const capture = { date: day, warehouseId: "sea", startedAt: "2026-11-30T19:00:10Z", capturedAt: "2026-11-30T19:00:40Z",
  rows: [{ warehouseId: "sea", sku: "SKU-A", totalQty: 80 }] };
const opening = addOpeningWarehouse([], capture);
assert.equal(opening[0].reason, "daily_opening");
assert.equal(opening[0].scheduledAt, "2026-12-01T03:00:00+08:00");
assert.strictEqual(addOpeningWarehouse(opening, { ...capture, rows: [] }), opening, "a retry cannot overwrite an accepted warehouse snapshot");
assert.strictEqual(addOpeningWarehouse(opening, { ...capture, warehouseId: "ru", capturedAt: "2026-11-30T19:16:00Z" }), opening);
assert.equal(addOpeningWarehouse(opening, { ...capture, warehouseId: "ru", rows: [] })[0].warehouseCaptures.length, 2);
const historicalDay = "2026-11-01";
const historicalRow = (warehouseId, availableQty, lockedQty = 0) => ({
  warehouseId, sku: "SKU-A", availableQty, lockedQty, totalQty: 900, inTransitQty: 200,
});
const historyInventory = {
  snapshots: [
    { date: historicalDay, capturedAt: "2026-11-01T15:00:00Z", rows: [historicalRow("sea", 13), historicalRow("ru", 16)] },
    { date: day, capturedAt: "2026-11-30T16:45:00Z", rows: [historicalRow("ru", 40)] },
    { date: "2026-12-02", capturedAt: "2026-12-02T13:00:00Z", rows: [historicalRow("ru", 65)] },
  ],
  versions: [
    { date: historicalDay, capturedAt: "2026-10-31T15:58:00Z", rows: [historicalRow("sea", 99)] },
    { date: historicalDay, capturedAt: "2026-10-31T16:45:00Z", rows: [historicalRow("sea", 12), historicalRow("ru", 15)] },
  ],
  openingSnapshots: [opening[0], { date: "2026-12-02", warehouseCaptures: [{ warehouseId: "sea", capturedAt: "2026-12-01T19:00:10Z" }], rows: [{ warehouseId: "sea", sku: "SKU-A", totalQty: 80 }] }],
};
const historicalOpening = resolveDailyOpening(historicalDay, ["sea", "ru"], historyInventory, [
  { warehouseId: "sea", capturedAt: "2026-10-31T16:30:00Z", source: "movement_archive", rows: [historicalRow("sea", 8, 1)] },
  { warehouseId: "hidden", capturedAt: "2026-10-31T16:20:00Z", rows: [historicalRow("hidden", 999)] },
]);
assert.equal(historicalOpening.get("sea").capturedAt, "2026-10-31T16:30:00.000Z");
assert.equal(historicalOpening.get("sea").rows[0].totalQty, 9);
assert.equal(historicalOpening.get("sea").source, "库存采集备份");
assert.equal(historicalOpening.get("ru").rows[0].totalQty, 15);
assert.equal(historicalOpening.has("hidden"), false);
assert.equal(resolveDailyOpening(day, ["sea", "ru"], historyInventory).get("ru").rows[0].totalQty, 40);
assert.equal(resolveDailyOpening("2026-12-02", ["sea", "ru"], historyInventory).get("sea").rows[0].totalQty, 80);
assert.equal(resolveDailyOpening("2026-12-02", ["sea", "ru"], historyInventory).has("ru"), false);
assert.equal(tracked.openingBasis, "earliest_retained");

const missing = buildMonthlyConsumption({ ...world, month: "2026-11", mode: "shipment", sources: {}, openingRows: [] });
assert.equal(missing.openingComplete, false);
assert.equal(missing.rows[0].openingQty, null);

const workbook = await exportMonthlyConsumption(tracked);
const sample = Buffer.concat(Array.from({ length: 128 }, () => Buffer.from(workbook)));
const firstPart = monthlyConsumptionExportPart(sample, 0);
assert.ok(firstPart.totalParts > 1);
const reconstructed = Buffer.concat(Array.from({ length: firstPart.totalParts }, (_, part) => {
  const result = monthlyConsumptionExportPart(sample, part);
  assert.equal(result.part, part);
  assert.equal(result.byteLength, sample.length);
  return Buffer.from(result.data, "base64");
}));
assert.deepEqual(reconstructed, sample);
assert.throws(() => monthlyConsumptionExportPart(sample, firstPart.totalParts), /分段/);
const files = unzipSync(workbook);
assert.match(strFromU8(files["xl/workbook.xml"]), /SKU 月汇总.*出库明细.*退货明细.*数据覆盖与异常/);
assert.match(strFromU8(files["xl/worksheets/sheet2.xml"]), /000ABC/);
assert.match(strFromU8(files["xl/worksheets/sheet1.xml"]), /<v>80<\/v>/);
assert.match(strFromU8(files["xl/worksheets/sheet4.xml"]), /最早留存/);
console.log("monthly consumption, workbook and 03:00 opening snapshot tests passed");

const oldSea = { ...ship, lineId: "000ABC-SKU-A-0" };
const catalogSea = { ...ship, lineId: "goods-a", goodsSkuId: "goods-a" };
assert.deepEqual(monthlyOutboundRows([oldSea, catalogSea]), [catalogSea]);
assert.deepEqual(monthlyOutboundRows([oldSea, { ...catalogSea, quantity: 15 }]).length, 2);
assert.equal(monthlyOutboundRows([oldSea, { ...catalogSea, warehouseId: "other" }]).length, 2);
assert.equal(monthlyOutboundRows([oldSea, { ...catalogSea, status: "canceled" }]).length, 2);
assert.equal(monthlyOutboundRows([{ ...oldSea, lineId: "custom-line" }, catalogSea]).length, 2);

const yunDone = normalizeYunReturnOrder({
  spo_code: "YUN-1", spo_status: "5", spo_add_time: "2026-11-28 17:01:00", spo_complete_time: "2026-11-28 18:00:00",
  detail: [{ product_sku: "SKU-RU", sop_id: "777", sop_quantity: "12", sop_received_qty: "12", sop_putaway_qty: "11", ok_qty: "12" }],
}, other, true);
assert.equal(yunDone.items[0].id, "777");
assert.equal(yunDone.items[0].monthly.receivedAt, "2026-11-28 18:00:00");
assert.equal(yunDone.items[0].monthly.restocked, 11);
assert.equal(yunDone.items[0].monthly.scrapped, null);

const inbound = monthlyStockupReceiptRows({
  warehouseStockOrderId: "S1", tab: "had_in_storage", gmtInStorageEnd: "2026-11-05 08:00:00",
  goodsSkuList: [{ goodsSkuOuterId: "SKU-A", quantity: 20, signQuantity: 18, inStorageGoodQuantity: 6 }],
}, pickup);
assert.equal(inbound[0].quantity, 6);
const yunReceipts = monthlyStockupReceiptRows({
  receiving_code: "ASN1", receiving_status: "E", warehouse_shelf_time: "2026-11-05 08:00:00",
  shelf_inventory_records: [{ product_sku: "SKU-RU", sku_quantity: "5", ib_type: 0 }, { product_sku: "SKU-RU", sku_quantity: "2", ib_type: 1 }],
  items: [{ product_sku: "SKU-RU", putaway_quantity: 50 }],
}, other);
assert.deepEqual(yunReceipts.map((row) => row.quantity), [5]);

const opAt = "2026-11-01T00:00:00Z";
const clAt = "2026-12-01T00:00:00Z";
const ref = { warehouseId: "sea", sku: "SKU-A", productName: "商品一" };
const openingCapture = new Map([["sea", { capturedAt: opAt, rows: [{ ...ref, totalQty: 80 }] }]]);
const closingCapture = new Map([["sea", { capturedAt: clAt, rows: [{ ...ref, totalQty: 74 }, { ...ref, sku: "SKU-B", totalQty: 9 }] }]]);
const archive = { month: "2026-11", checkedAt: after.toISOString(),
  warehouses: { sea: { openingCapturedAt: opAt, closingCapturedAt: clAt, scrapConfirmed: false, note: "凭证" } },
  rows: [{ ...ref, shipped: 10, restocked: 1, requested: 2, bridgeInbound: 6, bridgeShipped: 10, bridgeRestocked: 1, bridgeOtherOutbound: 0 }],
  shipments: [{ ...ref, quantity: 10 }], returns: [], inbounds: [{ ...ref, quantity: 6 }],
};
assert.equal(monthlyWarehouseEvidence({ version: 1, months: { "2026-11": archive } }, "2026-10"), null);
const auditedReport = extendMonthlyWarehouseReport(november, { opening: openingCapture, closing: closingCapture, receipts: [], evidence: archive, allowedSkus: ["SKU-A"] });
assert.equal(auditedReport.rows.length, 1);
assert.deepEqual(auditedReport.rows.map((row) => [row.shipped, row.requested, row.inboundQty, row.theoreticalQty, row.variance, row.scrapped]),
  [[10, 2, 6, 77, -3, null]]);
assert.equal(auditedReport.shipments.length, 1);
const withoutAudit = extendMonthlyWarehouseReport(november, { opening: openingCapture, closing: new Map(), receipts: inbound, evidence: archive, allowedSkus: ["SKU-A"] });
assert.equal(withoutAudit.balance.closingQty, null);
assert.equal(withoutAudit.balance.theoreticalQty, null);
assert.equal(withoutAudit.balance.inboundQty, 6);
assert.ok(withoutAudit.shipments.length > 1);

const annual = { version: 1, months: { "2026-11": {
  month: "2026-11", checkedAt: after.toISOString(), checkedThrough: "2026-11-30",
  warehouses: { sea: { returns: { received: "verified", restocked: "verified", scrapped: "verified",
    awaitingReceipt: "verified", awaitingDisposition: "verified" }, pendingQty: 8, scrapQty: 0, controls: { outboundDocs: 1 } } },
  returns: [{ ...ref, returnNo: "verified-RMA", awaitingDisposition: 8 },
    { ...ref, sku: "SKU-B", returnNo: "restricted-RMA", awaitingDisposition: 5 }],
  issues: [],
} } };
const auditedAnnual = applyAnnualWarehouseReview(auditedReport, annual);
assert.equal(auditedAnnual.summary.awaitingDisposition, 13);
assert.equal(auditedAnnual.metricComplete.scrapped, true);
assert.equal(auditedAnnual.yearReview.length, 1);
const scopedAnnual = applyAnnualWarehouseReview(auditedReport, annual, ["SKU-A"]);
assert.equal(scopedAnnual.summary.awaitingDisposition, 8);
assert.equal(scopedAnnual.returns.length, 1);
assert.equal(scopedAnnual.yearReview.length, 0);
assert.equal(scopedAnnual.rows[0].scrapped, 0);
