import assert from "node:assert/strict";
import { compareRuOrders } from "../server/ru-order-comparison.js";
import { shopDirectoryKey } from "../server/shop-directory.js";

const rawShop = { country: "俄罗斯", platform: "Ozon", shopName: "Север" };
const shopKey = shopDirectoryKey(rawShop);
const day = "2026-09-12";
const base = { platform: "ozon", shopKey, storeId: "linked", miaoshouShopId: "erp1", dateFrom: day, dateTo: day };
const product = { offerId: "ART", sku: "987654", quantity: 1, amount: 129.2, currency: "RUB" };
const a = {
  date: day,
  orderId: "1001",
  orderNo: "ORDER-1",
  postingNo: "POST-A",
  status: "delivered",
  fulfillment: "FBS",
  items: [product, product],
};
const b = { ...a, postingNo: "POST-B", items: [{ ...product, sku: "other", offerId: "B", quantity: 3, amount: null }] };
const link = { postingNumber: "POST-A", storeId: "linked", push: { status: "linked", wmsOrderNo: "W-1" } };
const f = {
  ...rawShop,
  warehouseId: "N",
  orderNo: "W-1",
  sourceOrderId: "w1",
  id: "line1",
  quantity: 1,
  sku: "ART",
  salesAmount: 999999,
};
const f2 = { ...f, id: "line2" };
const f3 = { ...f, id: "line3", orderNo: "POST-B", sourceOrderId: "w2", sku: "B", quantity: 3 };
const erp = { platform: "ozon", shopId: "erp1", platformOrderSn: "ORDER-1", orderAmount: 12345 };
const ret = {
  kind: "return",
  id: "RET-A",
  date: day,
  orderId: "1001",
  postingNo: "POST-A",
  sku: product.sku,
  quantity: 1,
  amount: 120,
  currency: "RUB",
};
const data = {
  ...base,
  orders: [a, b, a, { ...a, shopKey: "other" }],
  postings: [link, { ...link, storeId: "foreign", push: { status: "linked", wmsOrderNo: "not-ours" } }],
  facts: [f, f2, f3, f3, { ...f, id: "foreign", shopKey: "other" }, { ...f, id: "wrong", platform: "WB", shopKey }],
  miaoshou: {
    orders: [
      erp,
      erp,
      { ...erp, platformOrderSn: "POST-B", shopId: "elsewhere" },
      { ...erp, platform: "wb", platformOrderSn: "POST-A" },
    ],
  },
  events: [ret, ret, { ...ret, shopKey: "other", id: "unrelated" }],
};
const before = structuredClone(data);
const result = compareRuOrders(data);
assert.deepEqual(data, before, "只读对照不能更改正式事实");
assert.deepEqual(result.summary, {
  total: 1,
  matched: 1,
  review: 0,
  exempt: 0,
  units: 5,
  baskets: 0,
  postings: 2,
  returns: 1,
});
assert.deepEqual(result.rows[0].wms, ["W-1", "POST-B"]);
assert.deepEqual(result.rows[0].miaoshou, ["ORDER-1"]);
assert.deepEqual(result.rows[0].items, [product, product, b.items[0]], "相同 SKU 不折叠，不引入正式金额");
assert.equal(result.rows[0].events.length, 1, "部分退货不能复制到全部包裹或同 SKU 明细");
assert.equal(result.rows[0].events[0].orderDate, day);
assert.equal(result.rows[0].events[0].orderNo, "ORDER-1");
assert.ok(!JSON.stringify(result).includes("999999"));
assert.ok(!JSON.stringify(result).includes("12345"));

function single(changes) {
  return compareRuOrders({ ...base, orders: [a], facts: [f, f2], postings: [link], ...changes }).rows[0];
}
assert.equal(single({ storeId: "other" }).match, "review");
assert.equal(single({ postings: [{ ...link, push: { ...link.push, status: "pending" } }] }).match, "review");
assert.equal(single({ facts: [{ ...f, orderNo: "POST-A", quantity: 2 }] }).match, "matched");
assert.equal(single({ facts: [{ ...f, externalOrderNo: "POST-A", quantity: 2 }], postings: [] }).match, "matched");
assert.equal(single({ facts: [{ ...f, sourceOrderId: "POST-A", quantity: 2 }], postings: [] }).match, "review");
assert.equal(single({ facts: [{ ...f, shopName: "Другой", quantity: 2 }] }).match, "review");
assert.equal(single({ facts: [{ ...f, orderNo: "ART", quantity: 2 }], postings: [] }).match, "review");
assert.equal(single({ facts: [], miaoshou: { orders: [erp] } }).match, "review");
assert.deepEqual(single({ miaoshouShopId: "", miaoshou: { orders: [erp] } }).miaoshou, []);
assert.equal(single({ orders: [{ ...a, status: "awaiting_packaging" }], facts: [] }).reason.includes("待发货"), true);
assert.equal(single({ orders: [{ ...a, platformWarehouse: true, fulfillment: "FBO" }], facts: [] }).match, "exempt");
assert.equal(single({ orders: [{ ...a, cancelled: true }], facts: [] }).match, "exempt");
assert.equal(single({ orders: [{ ...a, cancelled: true }] }).match, "review");
assert.equal(single({ orders: [a, { ...b, cancelled: true }] }).match, "review");
assert.equal(single({ orders: [a, b], facts: [{ ...f, orderNo: "ORDER-1", quantity: 5 }] }).match, "review");
assert.equal(
  single({
    orders: [a, b],
    facts: [
      { ...f, quantity: 4 },
      { ...f3, quantity: 1 },
    ],
  }).match,
  "review",
);
assert.equal(single({ orders: [a, { ...a, items: [product] }] }).match, "review");
assert.equal(single({ facts: [f, { ...f, quantity: 2 }] }).match, "review");
const other = { ...a, orderId: "1002", orderNo: "ORDER-2", postingNo: "POST-C" };
const conflict = compareRuOrders({
  ...base,
  orders: [a, other],
  facts: [{ ...f, orderNo: "POST-A", externalOrderNo: "POST-C", quantity: 2 }],
});
assert.equal(conflict.summary.review, 2);
assert.deepEqual(
  conflict.rows.flatMap((r) => r.wms),
  [],
);
const reused = compareRuOrders({
  ...base,
  orders: [a, other],
  facts: [
    { ...f, externalOrderNo: "POST-A", quantity: 2 },
    { ...f2, externalOrderNo: "POST-C", quantity: 2 },
  ],
});
assert.equal(reused.summary.review, 2, "同一 WMS 单号指向不同订单，双方都要核对");
assert.equal(single({ postings: [{ ...link, orderId: "1002" }] }).match, "review");
assert.equal(compareRuOrders({ ...base, orders: [a], events: [{ ...ret, sku: "wrong" }] }).orphanEvents.length, 1);
const split = single({ orders: [a, { ...b, parentPostingNo: "POST-A" }] });
assert.equal(split.match, "review");
assert.equal(split.items.length, 1, "已拆分的原包裹不能重复计件");

const later = "2026-09-25";
const refund = { ...ret, date: later };
const missing = { ...refund, id: "RET-B", postingNo: "UNKNOWN", orderId: "unknown" };
const ledger = { ...data, events: [refund, refund, missing] };
const original = compareRuOrders(ledger);
assert.equal(original.summary.returns, 0);
assert.equal(original.rows[0].events[0].date, later, "下单日可看后续退货");
const occurrence = compareRuOrders({ ...ledger, dateFrom: later, dateTo: later });
assert.equal(occurrence.summary.total, 0);
assert.equal(occurrence.summary.returns, 2);
assert.equal(occurrence.orphanEvents.length, 1);
assert.equal(occurrence.periodEvents[0].orderDate, day, "退货日可追溯订单日期");
assert.equal(occurrence.periodEvents[1].orderDate, "");
assert.equal(compareRuOrders({ ...base, orders: [a], events: [ret, { ...ret, amount: 1 }] }).orphanEvents.length, 1);

const wbOrder = {
  orderId: "srid.1",
  orderNo: "basket-1",
  basketId: "basket-1",
  status: "buyout",
  fulfillment: "FBS",
  date: day,
  items: [product],
};
const wbSale = {
  kind: "sale",
  id: "S1",
  date: day,
  orderId: "srid.1",
  sku: product.sku,
  quantity: 1,
  amount: 100,
  currency: "RUB",
};
const wb = compareRuOrders({
  ...base,
  platform: "wb",
  shopKey: "wb-shop",
  orders: [wbOrder, wbOrder, { ...wbOrder, orderId: "srid.2", fulfillment: "FBW", platformWarehouse: true }],
  facts: [
    { ...f, platform: "Wildberries", shopKey: "wb-shop", orderNo: "srid.1" },
    { ...f, platform: "WB", shopKey: "wb-shop", orderNo: "basket-1" },
  ],
  events: [wbSale, { ...wbSale, id: "R1", kind: "return", amount: 50 }, wbSale],
  miaoshou: {
    orders: [
      { ...erp, platform: "wb", platformOrderSn: "srid.1" },
      { ...erp, platform: "wb", platformOrderSn: "basket-1" },
    ],
  },
});
assert.deepEqual(wb.summary, {
  total: 2,
  matched: 1,
  review: 0,
  exempt: 1,
  units: 2,
  baskets: 1,
  postings: 0,
  returns: 1,
});
assert.deepEqual(wb.rows[0].miaoshou, ["srid.1"]);
assert.deepEqual(
  wb.rows[0].events.map((e) => e.id),
  ["S1", "R1"],
);
assert.deepEqual(wb.rows[1].events, []);
assert.deepEqual(wb.rows[1].wms, []);

assert.deepEqual(wb.rows[0].refunds, [], "WB 退货记录本身不等于退款");
assert.deepEqual(result.rows[0].refunds, [], "Ozon 退货记录本身不等于退款");

const originalOrder = { ...erp, identity: "ozon|erp1|ORDER-1", currency: "RUB", opOrderId: "internal-001" };
const paid = {
  platform: "ozon",
  shopId: "erp1",
  identity: "refund-id",
  platformReturnSn: "R-765",
  orderIdentity: originalOrder.identity,
  platformOrderSn: originalOrder.platformOrderSn,
  opOrderId: "internal-001",
  finalized: true,
  statusClass: "finalized",
  refundAmount: 59.15,
  currency: "RUB",
  finishedAt: "2026-09-27T00:00:00Z",
};
function refunds(returns, orders = [originalOrder], overrides = {}) {
  return compareRuOrders({ ...data, miaoshou: { orders, returns }, ...overrides });
}
const refunded = refunds([paid]);
assert.deepEqual(refunded.summary, result.summary);
assert.deepEqual(refunded.rows[0].events, result.rows[0].events);
assert.deepEqual(refunded.rows[0].refunds, [{ id: "R-765", date: paid.finishedAt, amount: 59.15, currency: "RUB" }]);
const another = {
  ...paid,
  identity: "ozon|erp1|ORDER-1|return|time|30",
  platformReturnSn: "",
  finishedAt: "",
  refundAmount: 30,
};
const partial = refunds([paid, another]).rows[0].refunds;
assert.equal(partial.length, 2, "同单分次退款独立展示，不向商品或包裹重复分摊");
assert.match(partial[1].id, /^MS-[a-f0-9]{16}$/);
assert.equal(partial[1].date, "");
assert.equal(JSON.stringify(partial).includes("erp1"), false);
assert.equal(refunds([another]).rows[0].refunds[0].id, partial[1].id);
for (const change of [
  { platform: "wb" },
  { shopId: "erp2" },
  { platformOrderSn: "POST-B" },
  { orderIdentity: "wrong" },
  { opOrderId: "wrong" },
  { currency: "USD" },
  { currency: "" },
  { refundAmount: 0 },
  { refundAmount: -1 },
  { refundAmount: Infinity },
  { finalized: false },
  { statusClass: "pending" },
  { identity: "", platformReturnSn: "" },
])
  assert.deepEqual(refunds([{ ...paid, ...change }]).rows[0].refunds, []);
for (const second of [
  paid,
  { ...paid, identity: "other", refundAmount: 66 },
  { ...paid, platformReturnSn: "R-777", finalized: false },
]) {
  assert.deepEqual(refunds([paid, second]).rows[0].refunds, [], "有重复或冲突的退款记录整组跳过");
}
assert.deepEqual(refunds([paid], [originalOrder, { ...originalOrder, identity: "other" }]).rows[0].refunds, []);
assert.deepEqual(refunds([paid], []).rows[0].refunds, []);
assert.deepEqual(refunds([paid], [{ ...originalOrder, currency: "" }]).rows[0].refunds, []);
assert.deepEqual(refunds([paid], [originalOrder], { miaoshouShopId: "" }).rows[0].refunds, []);
assert.deepEqual(
  refunds([paid], [originalOrder], { orders: [{ ...a, items: [{ ...product, currency: "USD" }] }] }).rows[0].refunds,
  [],
);
assert.deepEqual(refunds([paid, { ...paid, shopId: "foreign" }]).rows[0].refunds, refunded.rows[0].refunds);
console.log(
  "RU order comparison, shop isolation, split postings, WB baskets, returns and confirmed ERP refunds passed",
);
