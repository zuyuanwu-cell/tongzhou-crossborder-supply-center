import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../src/shop-daily/report-columns.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { reportScope, reportColumns, metricExportFields } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const admin = { revenue: true, cost: true, profit: true };

test("TikTok and Shopee do not share platform-specific columns", () => {
  assert.equal(reportScope("all", "TIKTOK_SHOP"), "tiktok-only");
  assert.equal(reportScope("tiktok", "TOKOPEDIA"), "tokopedia");
  assert.equal(reportScope("shopee", "TOKOPEDIA"), "shopee");
  for (const scope of ["tiktok", "tiktok-only"]) {
    const keys = reportColumns(scope, admin);
    assert.deepEqual(keys.filter(k => k.startsWith("ad") && !k.startsWith("add")), ["adTotal"]);
    assert(!keys.some(k => ["cancelledOrders", "cancellationRate"].includes(k)));
    const fields = metricExportFields(scope, admin);
    assert(!fields.some(([label]) => /Shopee|返现|站外|取消率|取消订单数/.test(label)));
    assert.equal(fields.some(([,key]) => key === "tokoOrders"), scope === "tiktok");
    assert(fields.some(([,key]) => key === "adAccountUsd"));
    assert(fields.some(([,key]) => key === "adTotalCny"));
  }
  assert.deepEqual(reportColumns("tokopedia", admin), ["payAmount", "orderCount", "visitors"]);
  assert.deepEqual(metricExportFields("tokopedia", admin).map(([,key]) => key), ["localPerCny", "payLocal", "payCny", "orderCount", "visitors"]);
  const shopee = reportColumns("shopee", admin);
  for (const key of ["adOnsite", "adOffsite", "adRebate", "adTotal", "cancelledOrders", "cancellationRate"]) assert(shopee.includes(key));
  assert(!metricExportFields("shopee", admin).some(([label]) => /TikTok|Tokopedia|自动识别|账户花费/.test(label)));
});

test("all platform and access combinations keep unique keys and respect amount visibility", () => {
  for (const scope of ["all", "shopee", "tiktok", "tiktok-only", "tokopedia", "other"]) {
    for (let mask = 0; mask < 8; mask++) {
      const permissions = { revenue: !!(mask & 1), cost: !!(mask & 2), profit: !!(mask & 4) };
      const keys = reportColumns(scope, permissions);
      const fields = metricExportFields(scope, permissions).map(([,key]) => key);
      assert.equal(new Set(keys).size, keys.length);
      assert.equal(new Set(fields).size, fields.length);
      assert(keys.includes("orderCount") && fields.includes("orderCount"));
      if (!permissions.revenue) assert(!fields.some(k => /^(pay|localPer|ttSales|tokoSales|realSales|reviewAmount|reviewReceived|aov|roi|profitMargin)/.test(k)));
      if (!permissions.cost) assert(!fields.some(k => /^(ad[A-Z]|adsCost|productCost|reviewCost|operationFee|platformFee|roi)/.test(k)));
      if (!permissions.profit) assert(!fields.some(k => k.startsWith("profit")));
      if (scope !== "tokopedia") {
        assert.equal(keys.includes("adTotal"), permissions.cost);
        assert.equal(keys.includes("roi"), permissions.cost && permissions.revenue);
        assert.equal(keys.includes("profitMargin"), permissions.profit && permissions.revenue);
      }
    }
  }
});
