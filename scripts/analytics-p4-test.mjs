import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { buildMovementPayload, buildMovementDiagnostics } from "../server/movement-analytics.js";
import { buildMovementComparison } from "../server/movement-comparison.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const load = (dir) => import(pathToFileURL(resolve(dir, "server/movement-query.js")));
const catalog = Array.from({ length: 100 }, (_, i) => ({
  id: String(i),
  sku: "TZKJ-" + (1000 + i),
  country: "印尼",
  stockQty: 30,
}));
const skus = catalog.map((p) => p.sku);
const timezone = "Asia/Shanghai";
const todayKey = "2026-06-10";
const sample = (i) => ({
  sku: skus[i % 100],
  warehouseId: "w",
  country: "印尼",
  quantity: 1,
  shippedAt: "2026-06-03T18:00:00Z",
  orderNo: "NO-" + i,
  productName: "测试商品" + i,
  status: "已发货",
});
function risk(rows) {
  return {
    products: { catalog },
    warehouse: { inventory: [] },
    orders: {
      syncedAt: todayKey,
      results: [
        { warehouseId: "w", ok: false },
        { warehouseId: "b", ok: true },
      ],
      orders: rows,
    },
    connections: [],
    options: { timezone, todayKey, reviewGroups: new Map(), reviewInventory: true },
  };
}
const input = {
  timezone,
  snapshots: ["2026-05-31", todayKey].map((date) => ({
    date,
    rows: catalog.map((p) => ({ ...p, warehouseId: "w", totalQty: 30, availableQty: 30 })),
  })),
  ranges: { previous: { from: "2026-05-01", to: "2026-05-31" }, current: { from: "2026-06-01", to: todayKey } },
  ordersSyncedAt: todayKey,
  orderCoverageDaysByWarehouse: { w: 60 },
};
const scopes = { warehouseIds: ["w"], countries: ["印尼"], skus };
function* batches(rows) {
  for (let i = 0; i < rows.length; i += 1500) yield rows.slice(i, i + 1500);
}
function stable(result) {
  assert.ok(Date.parse(result.payload.generatedAt));
  delete result.payload.generatedAt;
  return result;
}
async function parity() {
  const versions = [await load(root)];
  if (process.argv[2]) versions.push(await load(process.argv[2]));
  const extras = [
    { sku: "  ", goodsSkuId: "123" },
    { sku: null },
    { sku: "unknown" },
    { sku: 123 },
    { quantity: -3 },
    { shippedAt: "invalid" },
    { shippedAt: "2026-05-31T16:01:00Z" },
    { shippedAt: "2026-06-10T16:00:00Z" },
    { shippedAt: "2025-12-01" },
    { warehouseId: "b" },
    { country: "俄罗斯" },
  ].map((o, i) => ({ ...sample(i), ...o }));
  for (const rows of [[], [...extras, ...Array.from({ length: 4100 }, (_, i) => sample(i)), ...extras]]) {
    const { products, warehouse, orders, connections, options } = risk(rows);
    const expected = stable({
      payload: buildMovementPayload(products, warehouse, orders, options),
      diagnostics: buildMovementDiagnostics(products, warehouse, orders, connections, options),
      reviewGroups: [...options.reviewGroups.values()],
    });
    const allowed = rows.filter((r) => r.country === "印尼" && r.warehouseId === "w" && skus.includes(r.sku));
    const comparison = buildMovementComparison({ ...input, orders: allowed });
    for (const api of versions) {
      assert.deepEqual(stable(await api.runMovementQuery(risk(rows))), expected);
      assert.deepEqual(
        await api.runComparisonQuery({ input, scopes }, batches(["bad", ...rows.map((r) => JSON.stringify(r))])),
        comparison,
      );
    }
  }
  console.log("P4 parity passed");
}
async function measure(dir, scenario) {
  const api = await load(dir);
  const n = 120000;
  const startDate = Date.parse("2026-06-03T18:00:00Z");
  const rows = Array.from({ length: n }, (_, i) => {
    const row = { ...sample(i), shippedAt: new Date(startDate + i * 1000).toISOString() };
    return scenario === "risk" ? row : JSON.stringify(row);
  });
  const start = performance.now();
  if (scenario === "risk") {
    const { payload } = await api.runMovementQuery(risk(rows));
    assert.equal(
      payload.items.reduce((sum, r) => sum + r.sales7, 0),
      n,
    );
  } else {
    const result = await api.runComparisonQuery({ input, scopes }, batches(rows));
    assert.equal(result.inventorySummary.matchedOrderRows, n);
  }
  console.log(
    JSON.stringify({
      ms: Math.round(performance.now() - start),
      peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
    }),
  );
}
if (process.argv[2] === "--measure") await measure(process.argv[3], process.argv[4]);
else {
  await parity();
  if (process.argv[2])
    for (const scenario of ["risk", "comparison"])
      for (let i = 0; i < 3; i++)
        for (const dir of [process.argv[2], root]) {
          const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--measure", dir, scenario], {
            encoding: "utf8",
          });
          assert.equal(child.status, 0, child.stderr);
          console.log(scenario, dir === root ? "candidate" : "baseline", JSON.parse(child.stdout));
        }
}
