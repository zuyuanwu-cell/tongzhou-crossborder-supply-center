import assert from "node:assert/strict";
import { evaluateCell } from "../server/collector-quality.js";
import { test } from "node:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync } from "node:fs";
import { verifyTikTokOrders, validateTikTokUpload, mergeTikTokPins } from "../server/tiktok-order-proof.js";
import { initShopDailyReportStore } from "../server/shop-daily-report-db.js";

const orderIds = ["1000000000000000001", "1000000000000000002", "1000000000000000003", "1000000000000000004"];
const sellerId = "7000000000000999999";
const storeId = "1234", site = "ID", shopId = "17", shopKey = "ID|tiktok|test";
const context = {
  secret: "unit-test", now: Date.parse("2026-12-21T01:00:00Z"),
  node: { id: "device", status: { stores: [{ storeId, enabled: true, site, platform: "TikTok Shop" }] } },
  directory: [{ key: shopKey, miaoshouShopId: shopId, platform: "tiktok", rawName: "WMS" }],
  master: [{ shopId, site, platform: "tiktok", shopNick: "demo-IDTK1234-999999", status: "normal" }],
  input: { storeId, sellerId, site, orderIds }, pins: [],
  findOrders: ids => ids.slice(0, 3).map((platformOrderSn, i) => ({
    platformOrderSn, site, shopId, platform: "tiktok", orderStartedAt: "2026-12-19T" + (i ? "17" : "16") + ":30:00Z",
  })),
};
const verify = args => verifyTikTokOrders({ ...context, ...args });
const { proof } = verify();
const row = { line: 1, definitionVersion: "tiktok-shop-overview-v3", payAmount: 100, orderCount: 1, visitors: 10, impressions: 20, shopKey, country: "印度尼西亚", platform: "TikTok Shop", currency: "IDR",
  salesChannel: "TIKTOK_SHOP", purchaseChannel: "TIKTOK_SHOP" };
const upload = (args, p = proof) => validateTikTokUpload({
  ...context, rows: [row], countryKey: () => site, raw: [{ evidence: { storeId, site, tiktokProof: p } }], ...args,
});
const rejected = fn => assert.throws(fn, e => e.code === "STORE_MAPPING_REQUIRED");

test("exact orders, unsynced samples and local day boundary", () => {
  assert.equal(proof.hits, 3);
  assert.equal(proof.sample, 4);
  assert.equal(proof.days, 2);
  assert.equal(proof.shopKey, shopKey);
  assert.equal(JSON.stringify(proof).includes(orderIds[0]), false);
  assert.equal(upload().length, 1);
  assert.equal(verify({ input: { ...context.input, orderIds: [...orderIds, orderIds[1]] } }).proof.sample, 4);
});
test("fail closed on cross-shop, wrong site, stale directory, ambiguous, insufficient or rounded samples", () => {
  for (const orderIds of [[Number(context.input.orderIds[0])], ["123"], Array(4).fill(context.input.orderIds[0]), Array(61).fill(context.input.orderIds[0])]) {
    rejected(() => verify({ input: { ...context.input, orderIds } }));
  }
  const hits = context.findOrders(orderIds);
  for (const patch of [{ shopId: "another" }, { site: "VN" }, { orderStartedAt: "" }]) {
    rejected(() => verify({ findOrders: () => [...hits, { ...hits[0], ...patch }] }));
  }
  rejected(() => verify({ findOrders: () => hits.map(r => ({ ...r, orderStartedAt: hits[0].orderStartedAt })) }));
  rejected(() => verify({ input: { ...context.input, sellerId: "7000000000000000000" } }));
  rejected(() => verify({ directory: [...context.directory, ...context.directory] }));
  rejected(() => verify({ master: [{ ...context.master[0], status: "expired" }] }));
  rejected(() => verify({ node: { id: "other" } }));
});
test("recheck signature, current directory, channel, node and stable one-to-one links before ingestion", () => {
  rejected(() => upload({ raw: [{}] }));
  rejected(() => upload({ rows: [{ ...row, impressions: -1 }] }));
  rejected(() => upload({ node: { ...context.node, id: "other" } }));
  rejected(() => upload({ now: context.now + 8 * 86400000 }));
  rejected(() => upload({ directory: [] }));
  rejected(() => upload({ rows: [{ ...row, salesChannel: "TOKOPEDIA" }] }));
  rejected(() => upload({}, { ...proof, hits: 20 }));
  rejected(() => upload({}, { ...proof, sellerId: "7000000000001999999" }));
  for (const patch of [{ storeId: "9" }, { sellerId: "9" }, { miaoshouShopId: "9" }, { shopKey: "other" }]) {
    rejected(() => mergeTikTokPins([], [proof, { ...proof, ...patch }]));
  }
  assert.deepEqual(upload({ rows: [{ line: 1, shopKey: "ID|shopee|test", platform: "Shopee" }], raw: [{}] }), []);
});
test("only committed reports pin identities, conflicts leave historical metrics intact", async () => {
  const db = await initShopDailyReportStore(join(mkdtempSync(join(tmpdir(), "tt-proof-")), "daily.sqlite"));
  const rows = [{ ...row, date: "2026-12-20", values: { payAmount: 100, orderCount: 1 } }];
  assert.deepEqual(db.tikTokPins(), []);
  const verified = upload();
  assert.deepEqual(db.tikTokPins(), []);
  db.upsertMetrics(rows, { tikTokProofs: verified });
  assert.equal(db.tikTokPins().length, 1);
  assert.equal(db.tikTokPins()[0].sellerId, sellerId);
  rejected(() => db.upsertMetrics([{ ...rows[0], values: { payAmount: 999 } }], { tikTokProofs: [{ ...proof, storeId: "99" }] }));
  assert.equal(db.listMetrics({})[0].payAmount, 100);
  assert.equal(db.tikTokPins().length, 1);
  db.close?.();
});

test("TikTok quality requires exactly its four fields without fabricating ad or cart counts", () => {
  const evidence = { templateVersion: 3 };
  assert.equal(evaluateCell({ metric: row, evidence }).status, "ok");
  assert.deepEqual(evaluateCell({ metric: { ...row, impressions: null }, evidence }).missingFields, ["impressions"]);
});
