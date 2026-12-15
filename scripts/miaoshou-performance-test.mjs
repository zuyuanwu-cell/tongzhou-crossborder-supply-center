import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initPerformanceAnalyticsStore } from "../server/performance-analytics-db.js";
import { buildPerformanceAnalyticsPayload, materializePerformanceFacts } from "../server/performance-analytics.js";
import { createMiaoshouPerformanceSyncService } from "../server/miaoshou-performance-sync.js";
import {
  normalizeMiaoshouCancellations,
  normalizeMiaoshouPackages,
  normalizeMiaoshouReturns,
  reconcileMiaoshouPerformance,
} from "../server/miaoshou-performance.js";

const packagePayload = {
  data: {
    orderPackageList: [
      {
        opOrderPackageId: 10,
        orderInfo: {
          opOrderId: 100,
          platform: "tiktok",
          shopId: 200,
          platformOrderSn: "ORDER-1",
          site: "ID",
          currency: "IDR",
          payAmount: 100,
          orderAmount: 110,
          commissionFee: 5,
          actualShippingCost: 3,
          gmtOrderStart: "2026-08-01 10:00:00",
        },
        items: [
          { opOrderItemId: 1, opOrderPackageItemId: 11, platformOuterSkuId: "SKU-A", quantity: 1, discountedPrice: 60 },
        ],
      },
      {
        opOrderPackageId: 11,
        orderInfo: {
          opOrderId: 100,
          platform: "tiktok",
          shopId: 200,
          platformOrderSn: "ORDER-1",
          site: "ID",
          currency: "IDR",
          payAmount: 100,
        },
        items: [
          // The same order item can be physically split across packages. Distinct
          // package-item IDs must both count toward the fulfilled quantity.
          { opOrderItemId: 1, opOrderPackageItemId: 12, platformOuterSkuId: "SKU-A", quantity: 2, discountedPrice: 60 },
          { opOrderItemId: 2, opOrderPackageItemId: 13, platformOuterSkuId: "SKU-B", quantity: 2, discountedPrice: 20 },
        ],
      },
    ],
  },
};

const normalized = normalizeMiaoshouPackages(packagePayload);
assert.equal(normalized.packageCount, 2);
assert.equal(normalized.sourceRowCount, 2);
assert.equal(normalized.orders.length, 1);
assert.equal(normalized.items.length, 3);
assert.equal(normalized.items.reduce((sum, item) => sum + item.quantity, 0), 5);
assert.equal(normalized.orders[0].payAmount, 100);

const returns = normalizeMiaoshouReturns({
  data: {
    orderReturnList: [{
      opOrderReturnId: 900,
      platform: "tiktok",
      shopId: 200,
      platformOrderSn: "ORDER-1",
      currency: "IDR",
      refundAmount: 10,
      appReturnStatusText: "退款成功",
      gmtFinish: "2026-08-03 12:00:00",
    }],
  },
});
assert.equal(returns.length, 1);
assert.equal(returns[0].finalized, true);

const facts = [
  { id: "w1", sourceSystem: "sea_wms", warehouseId: "id", sourceOrderId: "ORDER-1", orderNo: "ORDER-1", orderDate: "2026-08-01", country: "ID", platform: "TikTok Shop", miaoshouShopId: "200", sku: "SKU-A", quantity: 3, salesAmount: 60, currency: "IDR", salesAmountValid: true },
  { id: "w2", sourceSystem: "sea_wms", warehouseId: "id", sourceOrderId: "ORDER-1", orderNo: "ORDER-1", orderDate: "2026-08-01", country: "ID", platform: "TikTok Shop", miaoshouShopId: "200", sku: "SKU-B", quantity: 2, salesAmount: 40, currency: "IDR", salesAmountValid: true },
];
const shadow = reconcileMiaoshouPerformance({
  facts,
  orders: normalized.orders,
  items: normalized.items,
  returns,
  requestedSource: "shadow",
  syncState: { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" },
});
assert.equal(shadow.reconciliation.orderMatchRate, 1);
assert.equal(shadow.reconciliation.quantityVarianceRate, 0);
assert.equal(shadow.reconciliation.amountVarianceRate, 0);
assert.equal(shadow.reconciliation.activationEligible, true);
assert.equal(shadow.reconciliation.effectiveSource, "wms");
assert.equal(shadow.facts.reduce((sum, row) => sum + row.salesAmount, 0), 100);
assert.equal(shadow.facts.reduce((sum, row) => sum + row.miaoshouNetAmount, 0), 90);

const approved = reconcileMiaoshouPerformance({
  facts,
  orders: normalized.orders,
  items: normalized.items,
  returns,
  requestedSource: "miaoshou",
  syncState: { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" },
});
assert.equal(approved.reconciliation.effectiveSource, "miaoshou");
assert.ok(approved.facts.every((row) => row.salesAmountScope === "miaoshou_order_allocated"));
assert.equal(approved.facts.reduce((sum, row) => sum + row.miaoshouCommissionAmount, 0), 5);
assert.equal(approved.facts.reduce((sum, row) => sum + row.miaoshouLogisticsAmount, 0), 3);
const approvedPayload = buildPerformanceAnalyticsPayload({
  materializedFacts: materializePerformanceFacts({
    facts: approved.facts,
    products: {
      productBase: [
        { sku: "SKU-A", name: "A", brand: "Brand" },
        { sku: "SKU-B", name: "B", brand: "Brand" },
      ],
      catalog: [
        { sku: "SKU-A", country: "ID", directCostPrice: 1, directCostCurrency: "CNY" },
        { sku: "SKU-B", country: "ID", directCostPrice: 1, directCostCurrency: "CNY" },
      ],
    },
    exchangeRates: [
      { currency: "IDR", effectiveDate: "2026-01-01", rateToCny: 1 },
      { currency: "CNY", effectiveDate: "2000-01-01", rateToCny: 1 },
    ],
  }),
  exchangeRates: [
    { currency: "IDR", effectiveDate: "2026-01-01", rateToCny: 1 },
    { currency: "CNY", effectiveDate: "2000-01-01", rateToCny: 1 },
  ],
  filters: { dateFrom: "2026-08-01", dateTo: "2026-08-01" },
});
assert.equal(approvedPayload.totals.commissionFeeCny, 5);
assert.equal(approvedPayload.totals.logisticsFeeCny, 3);
assert.equal(approvedPayload.totals.contributionProfitCny, 74.9);
assert.equal(approvedPayload.totals.contributionSalesCny, 90);
assert.equal(approvedPayload.totals.contributionOperatingCostCny, 15.1);
assert.equal(approvedPayload.totals.contributionSalesCny - approvedPayload.totals.contributionOperatingCostCny, approvedPayload.totals.contributionProfitCny);
assert.equal(approvedPayload.quality.contributionCoverageRate, 1);

const active = reconcileMiaoshouPerformance({
  facts: facts.map((row) => ({ ...row, salesAmount: 1 })),
  orders: normalized.orders,
  items: normalized.items,
  returns,
  requestedSource: "miaoshou",
  syncState: { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" },
});
assert.equal(active.reconciliation.effectiveSource, "wms", "amount variance must block unsafe activation");

const cancellation = normalizeMiaoshouCancellations({
  data: { cancelList: [{ platform: "tiktok", shopId: 200, platformOrderSn: "ORDER-1", appReturnStatusText: "cancelled", textReasonCn: "buyer cancelled" }] },
});
assert.equal(cancellation[0].identity, "tiktok|200|ORDER-1|cancel");
assert.equal(cancellation[0].appCancelStatusText, "cancelled");
assert.equal(cancellation[0].reason, "buyer cancelled");
const cancelled = reconcileMiaoshouPerformance({
  facts,
  orders: normalized.orders,
  items: normalized.items,
  returns,
  cancellations: cancellation,
  requestedSource: "miaoshou",
  syncState: { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" },
});
assert.equal(cancelled.reconciliation.activationEligible, false);
assert.equal(cancelled.reconciliation.cancelledOutboundOrders, 1);

// A known zero and an absent fee must not collapse into one value.
function withFees(fields) {
  const copy = structuredClone(packagePayload);
  const info = copy.data.orderPackageList[0].orderInfo;
  delete info.actualShippingCost;
  delete info.commissionFee;
  Object.assign(info, fields);
  return normalizeMiaoshouPackages(copy);
}
const zeroFees = withFees({ commissionFee: "0", actualShippingCost: 0, estimatedShippingFee: 9 });
const absentFees = withFees({ commissionFee: "", actualShippingCost: null });
function allocatedFees(source) {
  return reconcileMiaoshouPerformance({
    facts, orders: source.orders, items: source.items, returns, requestedSource: "miaoshou",
    syncState: { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" },
  }).facts;
}
assert.ok(allocatedFees(zeroFees).every(row => row.miaoshouLogisticsAmount === 0 && row.miaoshouCommissionAmount === 0));
assert.ok(allocatedFees(absentFees).every(row => row.miaoshouLogisticsAmount === null && row.miaoshouCommissionAmount === null));
const input = {
  products: { catalog: ["SKU-A", "SKU-B"].map(sku => ({ sku, country: "ID", directCostPrice: 1, directCostCurrency: "CNY" })) },
  exchangeRates: ["IDR", "CNY"].map(currency => ({ currency, effectiveDate: "2026-01-01", rateToCny: 1 })),
  filters: { dateFrom: "2026-08-01", dateTo: "2026-08-01" },
};
for (const source of [zeroFees, absentFees]) {
  const rows = allocatedFees(source);
  const expected = source === zeroFees ? rows.length : 0;
  const materializedFacts = materializePerformanceFacts({ ...input, facts: rows });
  for (const payload of [buildPerformanceAnalyticsPayload({ ...input, facts: rows }),
    buildPerformanceAnalyticsPayload({ ...input, materializedFacts })]) {
    assert.equal(payload.totals.profitCoveredLines, rows.length);
    assert.equal(payload.totals.contributionCoveredLines, expected);
    assert.equal(payload.quality.missingTransactionFeeLines, rows.length - expected);
    assert.equal(payload.totals.contributionSalesCny, expected ? 90 : 0);
  }
}

const temporaryDirectory = mkdtempSync(join(tmpdir(), "tongzhou-miaoshou-performance-"));
try {
  const dbPath = join(temporaryDirectory, "analytics.sqlite");
  const store = await initPerformanceAnalyticsStore(dbPath);
  store.upsertMiaoshouPerformance({
    orders: normalized.orders,
    items: normalized.items,
    returns,
    cancellations: cancellation,
  }, { status: "success", lastSuccessAt: "2026-08-04T00:00:00.000Z" });
  const initialDataVersion = store.getMetadata().miaoshouDataVersion;
  assert.match(initialDataVersion, /^[a-f0-9]{16}$/);
  store.upsertMiaoshouPerformance({
    orders: normalized.orders,
    items: normalized.items,
    returns,
    cancellations: cancellation,
  }, { status: "success", lastSuccessAt: "2026-08-04T01:00:00.000Z" });
  assert.equal(store.getMetadata().miaoshouDataVersion, initialDataVersion, "sync timestamps alone must not invalidate the analytics materialization");
  store.upsertMiaoshouPerformance({
    orders: normalized.orders.map((order) => ({ ...order, payAmount: Number(order.payAmount || 0) + 1 })),
    items: normalized.items,
    returns,
    cancellations: cancellation,
  }, { status: "success", lastSuccessAt: "2026-08-04T02:00:00.000Z" });
  assert.notEqual(store.getMetadata().miaoshouDataVersion, initialDataVersion, "real transaction changes must invalidate the analytics materialization");
  store.flush(); // 写盘已改为合并延迟写，模拟正常退出先写完
  const reopened = await initPerformanceAnalyticsStore(dbPath);
  const snapshot = reopened.listMiaoshouPerformance();
  assert.equal(snapshot.orders.length, 1);
  assert.equal(snapshot.items.length, 3);
  const rangedBundle = reopened.listMiaoshouOrderBundles({ from: "2026-08-01", to: "2026-08-31" });
  assert.equal(rangedBundle.orders.length, 1);
  assert.equal(rangedBundle.items.length, 3);
  assert.strictEqual(reopened.listMiaoshouOrderBundles({ from: "2026-08-01", to: "2026-08-31" }), rangedBundle, "identical bundle windows reuse decoded rows");
  reopened.upsertMiaoshouPerformance({ orders: normalized.orders.map((order) => ({ ...order, payAmount: Number(order.payAmount || 0) + 2 })), items: normalized.items });
  assert.notStrictEqual(reopened.listMiaoshouOrderBundles({ from: "2026-08-01", to: "2026-08-31" }), rangedBundle, "transaction changes invalidate bundle reuse");
  assert.equal(reopened.listMiaoshouOrderBundles({ from: "2026-09-01", to: "2026-09-30" }).orders.length, 0);
  assert.equal(snapshot.returns[0].refundAmount, 10);
  assert.equal(snapshot.cancellations[0].finalized, true);
  assert.equal(reopened.getMiaoshouPerformanceSyncState().status, "success");

  const feePath = join(temporaryDirectory, "fee-roundtrip.sqlite");
  const feeStore = await initPerformanceAnalyticsStore(feePath);
  feeStore.upsertMiaoshouPerformance({ orders: [
    { ...zeroFees.orders[0], identity: "zero", platformOrderSn: "zero" }, { ...absentFees.orders[0], identity: "missing", platformOrderSn: "missing" },
  ] });
  feeStore.flush();
  const stored = (await initPerformanceAnalyticsStore(feePath)).listMiaoshouPerformance().orders;
  assert.equal(stored.find(row => row.identity === "zero").actualShippingCost, 0);
  assert.equal(stored.find(row => row.identity === "zero").commissionFee, 0);
  assert.equal(stored.find(row => row.identity === "missing").actualShippingCost, null);
  assert.equal(stored.find(row => row.identity === "missing").commissionFee, null);
  // Simulate the previous schema where an absent fee was persisted as zero.
  const SQL = await initSqlJs();
  const legacy = new SQL.Database(readFileSync(feePath));
  legacy.run("ALTER TABLE miaoshou_performance_orders DROP COLUMN fee_mask");
  legacy.run("PRAGMA user_version = 4");
  const legacyPath = join(temporaryDirectory, "legacy.sqlite");
  writeFileSync(legacyPath, legacy.export());
  legacy.close();
  const upgraded = await initPerformanceAnalyticsStore(legacyPath);
  const oldFree = upgraded.listMiaoshouPerformance().orders.find(order => order.identity === "zero");
  assert.equal(oldFree.commissionFee, null);
  assert.equal(oldFree.actualShippingCost, null);
  assert.equal(oldFree.estimatedShippingFee, 9);
  upgraded.upsertMiaoshouPerformance({ orders: [{ ...zeroFees.orders[0], identity: "zero", platformOrderSn: "zero" }] });
  upgraded.flush();
  const verified = (await initPerformanceAnalyticsStore(legacyPath)).listMiaoshouPerformance().orders;
  assert.equal(verified.find(order => order.identity === "zero").commissionFee, 0);
  assert.equal(verified.find(order => order.identity === "missing").commissionFee, null);

  const calls = { packages: 0, returns: 0, cancellations: 0 };
  const inputs = { packages: [], returns: [], cancellations: [] };
  const connector = {
    performanceContext: () => ({
      hasCredentials: true,
      shopsSyncedAt: "2026-08-01T00:00:00.000Z",
      shops: [{ shopId: "200", platform: "tiktok", site: "ID" }],
    }),
    searchPerformancePackages: async (input) => {
      calls.packages += 1;
      inputs.packages.push(input);
      return packagePayload;
    },
    searchPerformanceReturns: async (input) => {
      calls.returns += 1;
      inputs.returns.push(input);
      return { data: { orderReturnList: [] } };
    },
    searchPerformanceCancellations: async (input) => {
      calls.cancellations += 1;
      inputs.cancellations.push(input);
      return { data: { orderCancelList: [] } };
    },
  };
  const syncService = createMiaoshouPerformanceSyncService({
    connector,
    store: reopened,
    now: () => new Date("2026-08-05T00:00:00.000Z"),
  });
  const syncResult = await syncService.run({ dateFrom: "2026-08-01", dateTo: "2026-08-01", force: true });
  assert.equal(syncResult.status, "success");
  assert.equal(syncResult.orderCount, 1);
  assert.deepEqual(calls, { packages: 1, returns: 1, cancellations: 1 });
  assert.equal(inputs.packages.at(-1).gmtModifiedTo, "2026-08-01 23:59:59");
  assert.equal(inputs.returns.at(-1).gmtStartTo, "2026-08-01 23:59:59");

  calls.packages = 0;
  calls.returns = 0;
  calls.cancellations = 0;
  const fullSweep = await syncService.run({ reason: "scheduled", force: true });
  assert.equal(fullSweep.status, "success");
  assert.equal(fullSweep.afterSalesDateFrom, "2026-05-08");
  assert.equal(fullSweep.lastAfterSalesFullSweepAt, "2026-08-05T00:00:00.000Z");
  assert.deepEqual(calls, { packages: 1, returns: 13, cancellations: 13 });
  assert.equal(inputs.packages.at(-1).gmtModifiedTo, "2026-08-05 08:00:00");
  assert.equal(inputs.returns.at(-1).gmtStartTo, "2026-08-05 08:00:00");

  calls.packages = 0;
  calls.returns = 0;
  calls.cancellations = 0;
  const incrementalSweep = await syncService.run({ reason: "scheduled", force: true });
  assert.equal(incrementalSweep.afterSalesDateFrom, "2026-08-03");
  assert.deepEqual(calls, { packages: 1, returns: 1, cancellations: 1 });

  const futureDateResult = await syncService.run({ dateFrom: "2026-08-05", dateTo: "2026-08-07", force: true });
  assert.equal(futureDateResult.dateTo, "2026-08-05", "future end dates must be clamped to the current business date");
  assert.equal(inputs.packages.at(-1).gmtModifiedTo, "2026-08-05 08:00:00");

  const resilientCalls = [];
  const invalidatedShops = [];
  const resilientConnector = {
    performanceContext: () => ({
      hasCredentials: true,
      shopsSyncedAt: "2026-08-01T00:00:00.000Z",
      shops: [
        { shopId: "200", platform: "tiktok", site: "ID" },
        { shopId: "STALE", platform: "tiktok", site: "ID" },
      ],
    }),
    searchPerformancePackages: async (input) => {
      resilientCalls.push([...input.shopIds]);
      if (input.shopIds.includes("STALE")) {
        const error = new Error("\u5b58\u5728\u5df2\u89e3\u7ed1\u6216\u4e0d\u5b58\u5728\u5e97\u94fa\uff0c\u8bf7\u8c03\u6574\u5e97\u94fa\u53c2\u6570");
        error.code = "fail";
        throw error;
      }
      return packagePayload;
    },
    searchPerformanceReturns: async () => ({ data: { orderReturnList: [] } }),
    searchPerformanceCancellations: async () => ({ data: { orderCancelList: [] } }),
    invalidatePerformanceShop: (shopId, reason) => invalidatedShops.push({ shopId, reason }),
  };
  const resilientSyncService = createMiaoshouPerformanceSyncService({
    connector: resilientConnector,
    store: reopened,
    now: () => new Date("2026-08-05T00:00:00.000Z"),
  });
  const resilientResult = await resilientSyncService.run({ dateFrom: "2026-08-01", dateTo: "2026-08-01", force: true });
  assert.equal(resilientResult.status, "partial");
  assert.equal(resilientResult.orderCount, 1);
  assert.deepEqual(resilientCalls, [["200", "STALE"], ["200"], ["STALE"]]);
  assert.deepEqual(invalidatedShops.map((item) => item.shopId), ["STALE"]);
  assert.match(resilientResult.warnings.join("\n"), /STALE/);
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}

console.log("miaoshou performance tests passed");
