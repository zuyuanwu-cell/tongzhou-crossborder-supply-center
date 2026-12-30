import assert from "node:assert/strict";
import { fetchRuReport } from "../server/ru-report-client.js";

const date = "2026-12-01",
  next = "2026-12-02";
const at = "2026-11-30T21:00:00Z",
  end = "2026-12-01T20:59:59.999Z";
const apiKey = "seller-secret-never-return",
  token = "token-never-return";
const ozon = { platform: "ozon", clientId: "130", apiKey, dateFrom: date, dateTo: date };
const wb = { platform: "wb", token, dateFrom: date, dateTo: date };
const masked = "sensitive-address-and-phone";
const excluded = (result) => {
  const serialized = JSON.stringify(result);
  for (const secret of [masked, apiKey, token]) assert.ok(!serialized.includes(secret), "泄漏原始信息");
};

async function query(input, replies, errorCode) {
  const calls = [],
    pending = [];
  const fetchImpl = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ url, ...options, body, raw: options.body, path: pending.shift() });
    const reply = replies[calls.length - 1];
    if (reply instanceof Error) throw reply;
    return reply instanceof Response ? reply : Response.json(reply);
  };
  const result = fetchRuReport({ beforeRequest: async (path) => pending.push(path), ...input, fetchImpl });
  let data;
  if (errorCode) {
    await assert.rejects(result, (error) => {
      assert.equal(error.code, errorCode);
      assert.ok(!error.cause);
      excluded(error.message);
      return true;
    });
  } else {
    data = await result;
    excluded(data);
  }
  assert.equal(calls.length, replies.length);
  for (const call of calls) {
    const url = new URL(call.url);
    assert.equal(call.redirect, "error");
    assert.ok(call.signal instanceof AbortSignal);
    assert.equal(url.protocol, "https:");
    assert.equal(call.path, url.pathname);
    assert.ok(!url.href.includes(token) && !url.href.includes(apiKey));
    if (input.platform === "ozon") {
      assert.equal(url.hostname, "api-seller.ozon.ru");
      assert.equal(call.method, "POST");
      assert.equal(call.headers["Client-Id"], ozon.clientId);
      assert.equal(call.headers["Api-Key"], apiKey);
      assert.ok(!call.headers.Authorization);
    } else {
      assert.equal(call.headers.Authorization, token);
      assert.ok(!call.headers["Api-Key"]);
      const analytics = input.module === "daily";
      assert.equal(url.hostname, analytics ? "seller-analytics-api.wildberries.ru" : "statistics-api.wildberries.ru");
      assert.equal(call.method, analytics ? "POST" : "GET");
    }
  }
  assert.equal(pending.length, 0);
  return { data, calls };
}

const metrics = (...values) => ({ result: { data: [{ dimensions: [{ id: date, name: masked }], metrics: values }] } });
const basic = { ...ozon, module: "daily" };
const base = await query(basic, [metrics(260, 2)]);
assert.equal(base.calls[0].path, "/v1/analytics/data");
assert.deepEqual(base.calls[0].body.metrics, ["revenue", "ordered_units"]);
assert.deepEqual(base.calls[0].body.dimension, ["day"]);
assert.equal(base.data.daily[0].impressions, null);
assert.equal(base.data.daily[0].orderedAmount, 260);
assert.equal(base.data.daily[0].currency, "");
assert.match(base.data.warning, /币种/);
const traffic = await query({ ...basic, traffic: true, currency: "RUB" }, [metrics(210, 7, 160, 110, 45, 9, 1, 2)]);
assert.deepEqual(traffic.data.daily, [
  {
    date,
    orderedAmount: 210,
    orderedUnits: 7,
    currency: "RUB",
    impressions: 160,
    visitors: 110,
    opens: 45,
    cart: 9,
    returns: 2,
    cancellations: 1,
  },
]);
await query(basic, [metrics(21)], "incomplete");
await query(basic, [{ result: {} }], "incomplete");

const fbs = { ...ozon, module: "fbs" },
  fbo = { ...ozon, module: "fbo" };
const packet = {
  order_id: 22,
  order_number: "ORD",
  posting_number: "ORD-1",
  parent_posting_number: "ORD-0",
  in_process_at: at,
  created_at: end,
  shipment_date: "2026-12-09T10:00:00Z",
  status: "delivered",
  customer: { address: masked, name: masked },
  addressee: { phone: masked },
  products: [{ sku: 90, offer_id: "SKU-1", name: masked, quantity: 3, price: { amount: "9.99", currency: "RUB" } }],
};
const page = (postings, cursor = "") => ({ postings, has_next: !!cursor, cursor });
const large = "9223372036854775806";
const exact = (object) => new Response(JSON.stringify(object).replace('"INT64"', large));
const detail = await query(fbs, [
  exact(page([{ ...packet, order_id: "INT64" }], "cursor1")),
  page([{ ...packet, posting_number: "ORD-2", status: "cancelled_from_split_pending" }]),
]);
assert.equal(detail.calls[0].path, "/v4/posting/fbs/list");
assert.deepEqual(detail.calls[0].body.filter, { since: "2026-11-30T21:00:00.000Z", to: end });
assert.equal(detail.calls[1].body.cursor, "cursor1");
assert.equal(detail.data.orders.length, 2);
assert.equal(detail.data.orders[0].orderId, large);
assert.equal(detail.data.orders[0].date, date);
assert.equal(detail.data.orders[0].platformWarehouse, false);
assert.equal(detail.data.orders[0].parentPostingNo, "ORD-0");
assert.deepEqual(detail.data.orders[0].items, [{ sku: "90", offerId: "SKU-1", quantity: 3, amount: 29.97, currency: "RUB" }]);
assert.equal(detail.data.orders[1].cancelled, true);
const platform = await query(fbo, [page([{ ...packet, in_process_at: next }])]);
assert.equal(platform.calls[0].path, "/v3/posting/fbo/list");
assert.equal(platform.data.orders[0].platformWarehouse, true);
assert.equal(platform.data.orders[0].fulfillment, "FBO");
assert.deepEqual((await query(fbo, [page([])])).data.orders, []);
await query(fbs, [{ has_next: true, postings: [packet] }], "incomplete");
await query(fbs, [page([packet], "cur"), page([{ ...packet, posting_number: "ORD-2" }], "cur")], "incomplete");
await query(fbs, [page([packet], "cur"), page([packet])], "incomplete");
await query(fbs, [page([packet], "cur"), new Response(masked, { status: 429 })], "rate_limit");
await query(fbs, [page([{ ...packet, in_process_at: "2026-12-01T21:00:00Z" }])], "incomplete");
await query(fbs, [page([{ ...packet, products: [] }])], "incomplete");
await query(fbs, [page([{ ...packet, posting_number: apiKey }])], "incomplete");
await query(fbs, [new Response("{}", { headers: { "Content-Length": "999999999" } })], "incomplete");
await query(fbs, [{ postings: [] }], "incomplete");

const refund = {
  id: "INT64",
  posting_number: "PREVIOUS-1",
  order_id: 500,
  product: { sku: 90, quantity: 2, price: { price: 999, currency_code: "RUB" } },
  logistic: { return_date: at, barcode: masked },
  visual: { status: { sys_name: "received" } },
};
const event = await query({ ...ozon, module: "returns" }, [
  exact({ returns: [refund], has_next: true }),
  { returns: [], has_next: false },
]);
assert.equal(event.calls[0].path, "/v1/returns/list");
assert.deepEqual(event.calls[0].body.filter, { logistic_return_date: { time_from: "2026-11-30T21:00:00.000Z", time_to: end } });
assert.ok(event.calls[1].raw.includes('"last_id":' + large));
assert.equal(event.data.events[0].date, date);
assert.equal(event.data.events[0].id, large);
assert.equal(event.data.events[0].amount, null);
assert.equal(event.data.events[0].quantity, 2);

const funnel = { ...wb, module: "daily" };
const stats = {
  period: { start: date, end: date },
  openCount: 4,
  cartCount: 3,
  orderCount: 2,
  orderSum: 20,
  buyoutCount: 1,
  cancelCount: 1,
};
const card = (nmId, selected = stats) => ({ product: { nmId, title: masked }, statistic: { selected, past: { orderSum: 999 } } });
const full = { data: { currency: "RUB", products: Array.from({ length: 1000 }, (_, i) => card(i + 1)) } };
const more = { data: { currency: "RUB", products: [card(1001)] } };
const overview = await query(funnel, [full, more]);
assert.equal(overview.calls[0].path, "/api/analytics/v3/sales-funnel/products");
assert.deepEqual(overview.calls[0].body.selectedPeriod, { start: date, end: date });
assert.equal(overview.calls[1].body.offset, 1000);
assert.deepEqual(overview.data.daily, [
  {
    date,
    currency: "RUB",
    orderedAmount: 20020,
    orderedUnits: 2002,
    impressions: null,
    visitors: null,
    opens: 4004,
    cart: 3003,
    buyouts: 1001,
    cancellations: null,
    returns: null,
    cancellationsAndReturns: 1001,
  },
]);
await query(funnel, [full, full], "incomplete");
await query(funnel, [full, { data: { ...more.data, currency: "CNY" } }], "incomplete");
await query(funnel, [full, { data: {} }], "incomplete");
const absent = await query(funnel, [{ data: { products: [card(1), card(2, { ...stats, cartCount: null })] } }]);
assert.equal(absent.data.daily[0].cart, null);
assert.deepEqual((await query(funnel, [{ data: { products: [] } }])).data.daily, []);

const units = { ...wb, module: "orders", currency: "RUB" };
const item = {
  srid: "S.1",
  date: date + "T00:20:00",
  lastChangeDate: next,
  nmId: 900,
  supplierArticle: "SKU-9",
  priceWithDisc: 135,
  finishedPrice: 101,
  forPay: 80,
  gNumber: "1234",
  isCancel: false,
  regionName: masked,
  warehouseType: "Склад WB",
};
const lines = await query({ ...units, dateTo: next }, [
  [item],
  [{ ...item, date: next, srid: "S.2", isCancel: true, warehouseType: "Склад продавца" }],
]);
assert.equal(lines.calls[0].url, "https://statistics-api.wildberries.ru/api/v1/supplier/orders?dateFrom=" + date + "&flag=1");
assert.ok(lines.calls[1].url.endsWith(next + "&flag=1"));
assert.equal(lines.data.orders[0].orderId, "S.1");
assert.equal(lines.data.orders[0].items[0].amount, 135);
assert.equal(lines.data.orders[0].fulfillment, "FBW");
assert.equal(lines.data.orders[1].fulfillment, "FBS");
assert.equal(lines.data.orders[1].cancelled, true);
assert.equal(lines.data.orders[1].basketId, lines.data.orders[0].basketId);
await query(units, [[item, item]], "incomplete");
await query(units, [[{ ...item, srid: "" }]], "incomplete");

const sales = { ...units, module: "sales" };
const movement = await query(sales, [
  [
    { ...item, saleID: "S01" },
    { ...item, saleID: "R02", priceWithDisc: -135 },
  ],
]);
assert.equal(movement.calls[0].path, "/api/v1/supplier/sales");
assert.deepEqual(
  movement.data.events.map((e) => [e.kind, e.amount]),
  [
    ["sale", 135],
    ["return", 135],
  ],
);
assert.equal((await query(sales, [[{ ...item, saleID: "S03", priceWithDisc: 0 }]])).data.events[0].amount, null);
await query(sales, [[{ ...item, saleID: "?" }]], "incomplete");
await query(sales, [{ error: masked }], "incomplete");

for (const [status, code] of [
  [302, "unavailable"],
  [401, "unauthorized"],
  [403, "forbidden"],
  [429, "rate_limit"],
  [500, "unavailable"],
]) {
  await query(units, [new Response(masked + token, { status })], code);
}
await query(basic, [new Error(masked + apiKey)], "unavailable");
await query(sales, [new Response("not-json " + token)], "incomplete");
await query({ ...units, module: "fbo" }, [], "invalid");
await query({ ...units, dateFrom: "2026-02-30" }, [], "invalid");
await query({ ...units, dateTo: "2026-12-08" }, [], "invalid");
await query({ ...basic, clientId: "" }, [], "invalid");
let checks = 0,
  requests = 0;
const revoked = new Error("权限已收回");
await assert.rejects(
  fetchRuReport({
    ...fbs,
    beforeRequest: async () => {
      if (++checks === 2) throw revoked;
    },
    fetchImpl: async () => {
      requests++;
      return Response.json(page([packet], "next"));
    },
  }),
  (e) => e === revoked,
);
assert.equal(requests, 1);
console.log("Ozon、WB 只读报表模拟验收通过，覆盖七类接口、归日、分页、撤权、精度与字段隔离");
