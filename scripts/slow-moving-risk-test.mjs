import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSlowMovingRisk } from "../server/slow-moving-risk.js";
import { workbookFromSheets } from "../server/monthly-consumption-export.js";
import { createSlowMovingRiskApi } from "../server/slow-moving-risk-api.js";
import { decodeWarehouseRentWorksheet, prepareWarehouseRentImport, createWarehouseRentStore, rentImportHeaders } from "../server/warehouse-rent-store.js";
import { createWarehouseRentSync } from "../server/warehouse-rent-sync.js";
import { readYunRentInventoryLots, readYunWarehouseRentBills } from "../server/wms-adapters.js";
import { parseXlsx } from "../server/xlsx-lite.js";
import { decodeYunDailyRentWorkbook } from "../server/yun-warehouse-rent-detail.js";

const now = new Date("2026-12-02T10:00:00.000Z");
const warehouse = {
  id: "russia", name: "俄罗斯 2 仓", country: "俄罗斯", timezone: "Europe/Moscow", names: ["俄罗斯 2 仓", "DD001"],
  inventoryAt: now.toISOString(), shipmentWindows: [{ from: "2026-11-02", to: "2026-11-19" }, { from: "2026-11-20", to: "2026-12-01" }],
  skuAllowed: () => true,
};
const inventory = [{ warehouseId: warehouse.id, sku: "SKU-A", availableQty: 70, lockedQty: 30 }];
const bill = { billNo: "B1", chargeOn: "2026-12-01", currency: "CNY", confirmed: true, source: "excel" };
const lot = { id: "IN1", sku: "SKU-A", shelvedOn: "2026-10-01", observedOn: "2026-12-02", qty: 100, availableQty: 70, source: "excel" };
const line = { billNo: "B1", lineId: "01", sku: "SKU-A", lotId: lot.id, from: "2026-10-01", to: "2026-12-01", billedQty: 100, currency: "CNY", source: "excel" };
const order = { warehouseId: warehouse.id, sku: "SKU-A", orderId: "o1", platformOrderSn: "p1", lineId: "1", verifiedShippedAt: "2026-11-15", quantity: 3, outboundType: "sale" };

function calculate(amount, overrides = {}) {
  const {
    details = [{ ...line, amount }], bills = [{ ...bill, amount }], lots = [lot], warehouseOverrides = {},
    orders = [], reviews = new Set(), rateFor = (currency) => currency === "CNY" ? { rateToCny: 1, effectiveDate: "2000-01-01" } : null,
    stock = inventory, costFor = () => ({ unitCostCny: 10 }), allowWarehouseTotals = true, rentMonth, rentFacts = {},
  } = overrides;
  return buildSlowMovingRisk({
    warehouses: [{ ...warehouse, ...warehouseOverrides, facts: { bills, lines: details, lots, ...rentFacts } }],
    inventory: stock, orders, now, costFor, rateFor, reviewOrders: reviews, allowWarehouseTotals, rentMonth,
  });
}

assert.equal(calculate(799.99).rows[0].level, "watch");
assert.equal(calculate(800).rows[0].level, "clearance");
assert.equal(calculate(800).rows[0].clearanceQty, 70);
assert.equal(calculate(999.99).rows[0].highRent, false);
assert.equal(calculate(1000).rows[0].highRent, true);
assert.equal(calculate(1000, { orders: [order, order] }).rows[0].sales30, 3);
assert.equal(calculate(1000, { orders: [order] }).rows[0].level, "watch");
assert.equal(calculate(1000, { orders: [{ ...order, verifiedShippedAt: "0000-00-00 00:00:00", createdAt: "2026-11-15" }] }).rows[0].sales30, null);
assert.equal(calculate(1000, { orders: [order], reviews: new Set(["P1", "p1"]) }).rows[0].level, "clearance");
assert.equal(calculate(1000, { orders: [{ ...order, outboundType: "reship" }] }).rows[0].level, "clearance");
assert.equal(calculate(800, { warehouseOverrides: { shipmentWindows: warehouse.shipmentWindows.slice(0, 1) } }).rows[0].sales30, null);
assert.notEqual(calculate(800, { warehouseOverrides: { disputedShipmentMonths: ["2026-11"] } }).rows[0].level, "clearance");
assert.equal(calculate(800, { warehouseOverrides: { inventoryAt: "" } }).rows[0].available, null);
assert.equal(calculate(800, { costFor: () => ({ unitCostCny: null }) }).rows[0].ratio, null);
assert.equal(calculate(800, { details: [{ ...line, amount: 800, billedQty: 120 }] }).rows[0].activeRent, null);
assert.equal(calculate(800, { details: [{ ...line, amount: 800, lotId: "" }] }).rows[0].activeRent, null);
assert.equal(calculate(800, { details: [{ ...line, amount: 800, from: "2026-10-02" }] }).rows[0].activeRent, null);
assert.equal(calculate(800, { details: [{ ...line, amount: 800 }], bills: [{ ...bill, amount: 900 }] }).rows[0].activeRent, null);
assert.equal(calculate(800, { rateFor: () => null }).rows[0].ratio, null);
assert.equal(calculate(800, { allowWarehouseTotals: false }).warehouses[0].bills.length, 0);
const split = calculate(810, {
  stock: [{ ...inventory[0], availableQty: 170 }],
  lots: [lot, { ...lot, id: "NEW", shelvedOn: "2026-11-28", availableQty: 100 }],
  details: [{ ...line, amount: 800 }, { ...line, lotId: "NEW", lineId: "02", from: "2026-11-28", amount: 10 }],
});
assert.equal(split.rows[0].clearanceQty, 70);
assert.deepEqual(split.rows[0].clearanceLotIds, ["IN1"]);
assert.equal(split.rows[0].ratio, 0.405);
const nov = calculate(800, {
  rentMonth: "2026-11", details: [{ ...line, from: "2026-11-01", to: "2026-11-30", amount: 800 }],
  bills: [{ ...bill, chargeOn: "2026-11-30", amount: 800 }],
});
assert.equal(nov.rows[0].periodRent, 800);
assert.equal(nov.warehouses[0].periodRent, 800);
assert.equal(nov.rows[0].ratio, null);

const ledgerOptions = {
  warehouseOverrides: { providerId: "sea_wms" },
  details: [],
  bills: [],
  lots: [],
  rentFacts: { monthlyRentReconciliation: [{
    month: "2026-11", through: "2026-11-30", amount: 1122.0229, currency: "CNY", account: "总账户",
    source: "topwms_reconciliation", observedAt: now.toISOString(),
  }] },
};
const ledgerMonth = calculate(0, { ...ledgerOptions, rentMonth: "2026-11" });
assert.equal(ledgerMonth.warehouses[0].periodRent, 1122.0229);
assert.equal(ledgerMonth.warehouses[0].rentCovered, true);
assert.equal(ledgerMonth.warehouses[0].bills[0].source, "topwms_reconciliation");
assert.equal(ledgerMonth.rows[0].periodRent, null);
assert.equal(ledgerMonth.rows[0].ratio, null);
assert.equal(ledgerMonth.rows[0].periodRentStatus, "warehouse_only");
assert.equal(ledgerMonth.warehouses[0].coverage.warehouseOnlyRent, true);

const movementWithoutDetail = calculate(0, {
  ...ledgerOptions, rentMonth: "2026-11",
  warehouseOverrides: { providerId: "sea_wms", disputedShipmentMonths: ["2026-11"] },
  stock: [{ ...inventory[0], firstInboundNotBefore: "2026-11-10" }],
  orders: [order],
});
assert.equal(movementWithoutDetail.rows[0].level, "moving");
assert.equal(movementWithoutDetail.rows[0].sales30, 3);
assert.equal(movementWithoutDetail.rows[0].salesComplete, false);
assert.equal(movementWithoutDetail.rows[0].salesEvidence, "activity");
assert.equal(movementWithoutDetail.rows[0].activeRent, null);
assert.equal(movementWithoutDetail.rows[0].recentFirstInbound, true);
assert.equal(movementWithoutDetail.rows[0].maxAge, null, "首次入库时间范围不可当作最老在库批次库龄");
assert.equal(movementWithoutDetail.warehouses[0].coverage.movingSkus, 1);
assert.equal(movementWithoutDetail.warehouses[0].coverage.recentInboundSkus, 1);
assert.deepEqual(movementWithoutDetail.warehouses[0].coverage.disputedMonths, ["2026-11"]);
const unverifiedNoSales = calculate(0, {
  ...ledgerOptions, rentMonth: "2026-11",
  warehouseOverrides: { providerId: "sea_wms", shipmentWindows: [], disputedShipmentMonths: ["2026-11"] },
  stock: [{ ...inventory[0], firstInboundNotBefore: "2026-10-01" }],
});
assert.equal(unverifiedNoSales.rows[0].sales30, null);
assert.equal(unverifiedNoSales.rows[0].salesEvidence, "unknown");
assert.equal(unverifiedNoSales.rows[0].level, "verify");
assert.equal(unverifiedNoSales.rows[0].recentFirstInbound, false);
assert.equal(unverifiedNoSales.warehouses[0].coverage.unknownSalesSkus, 1);
const shippedToday = calculate(800, { orders: [{ ...order, verifiedShippedAt: "2026-12-02" }] });
assert.equal(shippedToday.rows[0].sales30, 0, "完整统计日的销量不含今天");
assert.equal(shippedToday.rows[0].salesEvidence, "activity");
assert.equal(shippedToday.rows[0].soldToday, true);
assert.equal(shippedToday.rows[0].level, "watch", "今天有实发物流证据，不能建议清仓");
const ledgerRecent = calculate(0, ledgerOptions).warehouses[0];
assert.equal(ledgerRecent.periodRent, null);
assert.equal(ledgerRecent.rentCovered, false);
assert.match(ledgerRecent.rentSource, /2026-11/);
const limitedLedger = calculate(0, { ...ledgerOptions, rentMonth: "2026-11", allowWarehouseTotals: false }).warehouses[0];
assert.equal(limitedLedger.periodRent, null);
assert.equal(limitedLedger.bills.length, 0);
assert.doesNotMatch(limitedLedger.rentSource, /1,122/);


const vendorHeader = ["仓租类型", "SKU", "入库单(Receiving)", "上架时间(Putaway Date)", "计费时间(Charge Date)",
  "数量(Quantity)", "产品金额（Product amount）", "金额(Amount)", "币种(Currency)"];
const vendorSample = [
  ["标准", "SKU-A", "IN1", "2026-10-01 10:30:00", "2026-12-01", 70, 0.4001, 151.23, "RMB"],
  ["标准", "SKU-A", "IN1", "2026-10-01 10:30:00", "2026-12-01", 30, 0.20155, 151.23, "RMB"],
  ["", "", "", "", "", "", "", "", "RMB"],
];
const vendorBill = { ...bill, source: "wms", settlementCycle: "0", sourceId: "431", amount: 0.602 };
const vendorFile = await workbookFromSheets([["批次库龄", [vendorHeader, ...vendorSample]]]);
const vendorRent = decodeYunDailyRentWorkbook(vendorFile, vendorBill);
assert.equal(vendorRent.length, 1);
assert.equal(vendorRent[0].billedQty, 100);
assert.equal(vendorRent[0].amount, 0.60165);
assert.equal(vendorRent[0].lotId, "IN1");
assert.equal(calculate(0, { details: vendorRent, bills: [vendorBill] }).rows[0].periodRent, 0.60165);
assert.throws(() => decodeYunDailyRentWorkbook(vendorFile, { ...vendorBill, amount: 0.603 }), /未对上/);
assert.throws(() => decodeYunDailyRentWorkbook(vendorFile, { ...vendorBill, chargeOn: "2026-11-30" }), /日期/);

const dailyLot = { ...lot, shelvedOn: "2026-11-28", source: "wms" };
const dailyFees = [
  ["2026-11-29", 120, 120],
  ["2026-11-30", 80, 80],
  ["2026-12-01", 100, 0],
].map(([day, billedQty, amount]) => ({
  ...vendorRent[0], billNo: "bill-" + day, lineId: "yun:" + day,
  from: day, to: day, billedQty, amount, shelvedOn: dailyLot.shelvedOn,
}));
const dailyBills = dailyFees.map((row) => ({ ...vendorBill, billNo: row.billNo, chargeOn: row.to, amount: row.amount }));
const daily = calculate(0, { lots: [dailyLot], details: dailyFees, bills: dailyBills }).rows[0];
assert.equal(daily.activeRent, 180);
assert.equal(daily.ratio, 0.18);
assert.equal(daily.through, "2026-12-01");
assert.match(daily.rentBasis, /分摊/);
const gap = calculate(0, { lots: [dailyLot], details: [dailyFees[0], { ...dailyFees[2], sku: "SKU-B" }], bills: dailyBills }).rows[0];
assert.equal(gap.activeRent, null);
assert.ok(gap.reasons.some((reason) => reason.includes("2026-11-30")));
const absentFromBill = calculate(0, { lots: [dailyLot], details: [dailyFees[0], { ...dailyFees[1], sku: "SKU-B" }, dailyFees[2]], bills: dailyBills }).rows[0];
assert.equal(absentFromBill.activeRent, 100);
const mismatch = calculate(0, { lots: [{ ...dailyLot, availableQty: 71 }], details: dailyFees, bills: dailyBills }).rows[0];
assert.equal(mismatch.activeRent, null);
assert.match(mismatch.reasons[0], /库存 70\/100，批次 71\/100/);
const noCost = calculate(0, { lots: [dailyLot], details: dailyFees, bills: dailyBills, costFor: () => ({}) }).rows[0];
assert.equal(noCost.activeRent, 180);
assert.equal(noCost.ratio, null);

const directory = mkdtempSync(join(tmpdir(), "warehouse-rent-test-"));
const store = createWarehouseRentStore(directory);
const detailRow = (amount = 800, select = "DD001") => [
  "账单明细", select, "B1", "01", "2026-12-01", "2026-10-01", "2026-12-01", "SKU-A", "IN1", 100, amount, "RMB", amount, "", "", "", "",
];
const lotRow = ["批次库存", "DD001", "", "", "", "", "", "SKU-A", "IN1", "", "", "", "", "2026-10-01", 70, 30, "2026-12-02"];
const buildFile = (...input) => workbookFromSheets([["仓租和批次", [rentImportHeaders, ...input]]]);
const initial = await buildFile(detailRow(), lotRow);
const decode = (grid) => decodeWarehouseRentWorksheet(grid, warehouse, "2026-12-02");
assert.equal(decode([rentImportHeaders, detailRow(800, "MX001")]).errors.length, 1);
assert.throws(() => parseXlsx(initial, { maxUncompressedBytes: 2 }), /解压/);
const input = decode(parseXlsx(initial));
assert.equal(input.lines[0].currency, "CNY");
assert.equal(prepareWarehouseRentImport(store.get(warehouse.id), { ...input, bills: [{ ...input.bills[0], amount: 700 }] }).errors.length, 1);

const east = { ...warehouse, id: "sea", name: "神牛印尼仓", names: ["56064"] };
const authMap = {
  finance: { view: true, manage: true, user: { id: "finance" } },
  other: { view: true, manage: true, user: { id: "other" } },
  restricted: { view: true, manage: true, user: { id: "restricted" } },
  ops: { view: true, manage: false, user: { id: "ops" } },
};
const sendJson = (res, code, value) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(value)); };
const dataScopesRead = [];
const app = createSlowMovingRiskApi({
  rentStore: store, corsOrigin: "http://localhost", now: () => now,
  getContext: (auth) => ({
    warehouses: auth.user.id === "finance" ? [warehouse, east] : [warehouse], cacheKey: auth.user.id,
    get revisions() { return String(store.get(warehouse.id).revision); },
    allowWarehouseTotals: auth.user.id !== "restricted",
    getData: (warehouseIds) => {
      dataScopesRead.push(warehouseIds);
      return { now, inventory, orders: [], costFor: () => ({ unitCostCny: 10 }),
        rateFor: () => ({ rateToCny: 1, effectiveDate: "2026-01-01" }) };
    },
  }),
  getAuth: (req) => authMap[req.headers.authorization] || { user: {} },
  hasPermission: (auth, perm) => perm === "inventory_value" ? auth.view : auth.manage,
  sendJson, readJson: async (req) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks));
  },
  appendActionLog: () => {},
});
const server = http.createServer((req, res) => app(req, res, new URL(req.url, "http://127.0.0.1")));
server.listen(0, "127.0.0.1");
await once(server, "listening");
const get = (path = "", actor = "finance", options = {}) => fetch("http://127.0.0.1:" + server.address().port + "/api/inventory/slow-moving-risk" + path, {
  ...options, headers: { Authorization: actor },
});

try {
  assert.equal((await get("", "")).status, 403);
  assert.equal((await get("?warehouseId=sea", "other")).status, 403);
  const selected = await get("?warehouseId=sea");
  assert.equal(selected.status, 200);
  assert.deepEqual((await selected.json()).warehouses.map(({ id }) => id), ["sea"]);
  assert.deepEqual(dataScopesRead[0], ["sea"], "单仓查询仅聚合该仓，仓库选择范围仍保持完整");
  assert.equal((await get("/bills?warehouseId=russia", "restricted")).status, 403);
  assert.equal((await get("/import/template", "ops")).status, 403);
  assert.equal((await get("/import/template", "restricted")).status, 403);
  assert.equal((await get("/import/template")).status, 200);
  assert.equal((await get("?rentMonth=2026-13")).status, 400);
  const first = await get("/import/preview?warehouseId=russia", "finance", { method: "POST", body: initial });
  assert.equal(first.status, 200);
  const { token } = await first.json();
  assert.ok(token);
  assert.equal(store.get(warehouse.id).lines.length, 0);
  const confirm = (actor, value) => get("/import/confirm?warehouseId=russia", actor, {
    method: "POST", body: JSON.stringify({ token: value }),
  });
  assert.equal((await confirm("other", token)).status, 409);
  assert.equal((await confirm("finance", token)).status, 200);
  assert.equal((await confirm("finance", token)).status, 409);
  let response = await get("?level=clearance");
  const report = await response.json();
  assert.equal(report.rows[0].ratio, 0.8);
  assert.equal(report.rows[0].rentLines, undefined);
  response = await get("/detail?warehouseId=russia&sku=sku-a");
  assert.equal((await response.json()).row.rentLines[0].amount, 800);
  response = await get("/export?warehouseId=russia");
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(response.status, 200);
  assert.equal(parseXlsx(bytes)[1][7], "800");
  // Re-upload changes no fee facts. A posted refund is an independent signed adjustment.
  const again = await get("/import/preview?warehouseId=russia", "finance", { method: "POST", body: initial });
  assert.equal((await confirm("finance", (await again.json()).token)).status, 200);
  assert.equal(store.get(warehouse.id).lines.length, 1);
  const refund = detailRow(-20);
  refund[2] = "REFUND1";
  const adjustment = await get("/import/preview?warehouseId=russia", "finance", { method: "POST", body: await buildFile(refund) });
  assert.equal((await confirm("finance", (await adjustment.json()).token)).status, 200);
  const changed = (await (await get()).json()).rows[0];
  assert.equal(changed.activeRent, 780);
  assert.notEqual(changed.level, "clearance");
  assert.equal(createWarehouseRentStore(directory).get(warehouse.id).lines.length, 2);
  store.update("vendor", { bills: [vendorBill], lines: [{ ...line, amount: vendorBill.amount }] }, { source: "excel", at: now.toISOString() });
  const vendor = { id: "vendor", providerId: "yunwms_ru", country: "俄罗斯" };
  let reads = 0;
  const detailedScheduler = createWarehouseRentSync({
    getConnections: () => [vendor], getInventory: () => [], rentStore: store, historyFrom: "2026-12-01",
    enabledIds: new Set(["vendor"]), now: () => now, readBills: async () => ({ bills: [vendorBill] }),
    openDetails: async () => async () => { reads += 1; return vendorRent; },
  });
  await detailedScheduler.run();
  await detailedScheduler.run();
  assert.equal(reads, 1);
  assert.deepEqual(store.get("vendor").lines, vendorRent);
  assert.equal(store.get("vendor").history.filter((entry) => entry.kind === "line").length, 1);

  let accountNow = now;
  let accountStockReads = 0;
  let accountShipmentReads = 0;
  const account = { ...vendor, id: "independent-account", rentAccountScope: true };
  const accountScheduler = createWarehouseRentSync({
    getConnections: () => [account], getInventory: () => [], rentStore: store, historyFrom: "2026-12-01",
    enabledIds: new Set([account.id]), now: () => accountNow, readBills: async () => ({ bills: [] }),
    readStock: async () => {
      accountStockReads += 1;
      return {
        ok: true, products: [{ sku: "SKU-A", name: "商品 A" }],
        inventory: [{ warehouseId: account.id, sku: "SKU-A", providerWarehouseCode: "DD001", availableQty: 1 }],
      };
    },
    readShipments: async (_connection, from, to) => {
      accountShipmentReads += 1;
      if (to !== "2026-12-01") return { ok: true, orders: [{ warehouseId: "other" }] };
      assert.equal(from, "2026-11-02");
      return { ok: true, orders: [{ warehouseId: account.id, sku: "SKU-A", quantity: 1, receiverName: "unused" }] };
    },
  });
  await accountScheduler.run();
  await accountScheduler.run();
  assert.equal(accountStockReads, 1);
  assert.equal(accountShipmentReads, 1);
  const collected = store.get(account.id);
  assert.equal(collected.accountStock.rows[0].providerWarehouseCode, "");
  assert.equal(collected.accountStock.rows[0].name, "商品 A");
  assert.equal(collected.accountShipments.rows[0].receiverName, undefined);
  accountNow = new Date(now.getTime() + 86_400_000);
  await accountScheduler.run();
  assert.equal(store.get(account.id).accountShipments.window.to, "2026-12-01");
  assert.match(store.get(account.id).accountShipmentsError, /结算账户不符/);

  const calls = [];
  const connections = ["a", "b"].map((id) => ({ id, providerId: "yunwms_ru", country: "俄罗斯" }));
  const scheduler = createWarehouseRentSync({
    getConnections: () => connections, getInventory: () => [], rentStore: store, historyFrom: "2026-07-01",
    enabledIds: new Set(["a", "b"]), now: () => now, readBills: async (connection, from, to) => {
      calls.push({ id: connection.id, from, to });
      return { bills: [] };
    },
  });
  await scheduler.run();
  await scheduler.run();
  await scheduler.run();
  assert.deepEqual(calls.map((call) => call.id), ["a", "b", "a"]);
  assert.ok(calls[2].to < calls[0].from);
  assert.equal(store.get("a").windows.length, 1);
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
  rmSync(directory, { recursive: true, force: true });
}

const originalFetch = globalThis.fetch;
const yun = { id: "test-yun", baseUrl: "https://wms.invalid", warehouseCode: "DD001", credentials: { appKey: "test", token: "test" } };
const call = async (secondId) => {
  let page = 0;
  globalThis.fetch = async (_url, init) => {
    const isWarehouse = init.body.includes("getWarehouse");
    const data = isWarehouse ? [{ warehouse_id: 3, warehouse_code: "DD001" }] : [{
      wis_id: String(++page), wis_code: "b" + page, ow_id_charge: page === 1 ? 3 : secondId, is_date: "2026-11-03",
      is_amount: "80", customer_currency_code: "RMB", finish_flag: page === 1 ? "y" : "n",
    }];
    if (!isWarehouse) assert.match(init.body, /warehouseId[^\d]+3/);
    return { ok: true, text: async () => "<response>" + JSON.stringify({ ask: "Success", data, total: 2 }) + "</response>" };
  };
  return readYunWarehouseRentBills(yun, "2026-11-01", "2026-11-30");
};
try {
  const result = await call(3);
  assert.deepEqual(result.bills.map((row) => row.confirmed), [true, false]);
  await assert.rejects(() => call(5), /其他仓库/);
  const batchQuery = { customerCode: "CLIENT", sku: "SKU-A", from: "2026-01-01", to: "2026-12-01" };
  const mockBatch = (productSku, warehouseDesc = "DD001") => {
    globalThis.fetch = async () => ({
      ok: true,
      text: async () => "<response>" + JSON.stringify({ ask: "Success", nextPage: false, data: [{
        warehouseDesc, customer_code: "CLIENT", productSku, roCode: "R1", fifoTime: "2026-02-01 10:00:00",
        status: "1", type: "0", inUsed: "10", outQuantity: "2", holdStatus: "0",
      }] }) + "</response>",
    });
  };
  mockBatch("CLIENT-SKU-A");
  const lots = await readYunRentInventoryLots(yun, batchQuery);
  assert.deepEqual(lots.map(row => [row.sku, row.availableQty, row.qty]), [["SKU-A", 8, 10]]);
  mockBatch("OTHER-SKU-A");
  await assert.rejects(() => readYunRentInventoryLots(yun, batchQuery), /返回范围/);
  mockBatch("CLIENT-SKU-A", "DD002");
  await assert.rejects(() => readYunRentInventoryLots(yun, batchQuery), /返回范围/);
  const productBins = [
    { receiving_code: "R1", ib_fifo_time: "2026-02-01 10:00:00", ib_status: 1, ib_type: 0, ib_quantity: 10, sellable_quantity: 8, reserved_quantity: 2 },
    { receiving_code: "R1", ib_fifo_time: "2026-02-01 10:00:00", ib_status: 1, ib_type: 0, ib_quantity: 5, sellable_quantity: 5, reserved_quantity: 0 },
  ];
  const mockProductInventory = (sellable) => {
    globalThis.fetch = async (_url, init) => {
      assert.ok(init.body.includes("getProductInventory"));
      return { ok: true, text: async () => "<response>" + JSON.stringify({
        ask: "Success", data: [{ product_sku: "SKU-A", warehouse_code: "DD001", sellable, reserved: 2, batch_info: productBins }],
      }) + "</response>" };
    };
  };
  mockProductInventory(13);
  const verifiedLots = await readYunRentInventoryLots(yun, batchQuery);
  assert.deepEqual(verifiedLots.map(({ sku, qty, availableQty }) => [sku, qty, availableQty]), [["SKU-A", 15, 13]]);
  mockProductInventory(12);
  await assert.rejects(() => readYunRentInventoryLots(yun, batchQuery), /可售\/锁定汇总不一致/);
} finally {
  globalThis.fetch = originalFetch;
}
console.log("warehouse rent and slow-moving risk tests passed");
