import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { shopDirectoryKey } from "../server/shop-directory.js";

const dir = mkdtempSync(join(tmpdir(), "audit-"));
const save = (file, value) => writeFileSync(join(dir, file + ".json"), JSON.stringify(value));
const snapshot = () =>
  readdirSync(dir)
    .sort()
    .map((file) => [file, readFileSync(join(dir, file), "utf8")]);
function run() {
  const before = snapshot();
  const result = spawnSync(
    process.execPath,
    ["--permission", "--allow-fs-read=*", "scripts/shop-readonly-audit.mjs", dir],
    { encoding: "utf8" },
  );
  assert.deepEqual(snapshot(), before);
  assert.ok(!JSON.stringify([result.stdout, result.stderr]).includes("Private"));
  return result;
}
try {
  const orders = ["PrivateA", "PrivateB", "PrivateC"].map((shopName) => ({
    shopName,
    platform: "shopee",
    country: "ID",
  }));
  const [a, b, c] = orders.map(shopDirectoryKey);
  save("orders-sync", { orders });
  save("order-analysis-settings", {
    shopAliases: { PrivateB: "PrivateBeta" },
    shopMiaoshouBindings: { [c]: { miaoshouShopId: "" } },
  });
  save("miaoshou-shops", {
    shops: ["PrivateA", "PrivateBeta"].map((platformShopName, i) => ({
      shopId: "id" + i,
      platformShopName,
      site: "ID",
      platform: "shopee",
    })),
  });
  const store = {
    site: "ID",
    platform: "shopee",
    storeId: "Private-1",
    enabled: true,
    matched: false,
    storeName: "PrivateB",
  };
  save("collector-center", {
    nodes: { a: { id: "a", status: { stores: [store] } }, b: { id: "b", status: { stores: [store] } } },
  });
  const test = run();
  assert.equal(test.status, 0, test.stderr);
  const report = JSON.parse(test.stdout);
  assert.equal(report.erp.existing.percent, 50);
  assert.equal(report.excluded, 1);
  assert.equal(report.purple.existing.total, 1);
  assert.equal(report.purple.recommendations.coverage.hits, 1);
  assert.equal(report.erp.recommendations.high.error.percent, null);
  save("independent-truth", [
    { kind: "erp", key: a, expected: "id0" },
    { kind: "erp", key: b, expected: "other" },
    { kind: "purple", ...store, expected: b },
  ]);
  const labeled = JSON.parse(run().stdout);
  assert.equal(labeled.erp.existingAccuracy.error.percent, 0);
  assert.equal(labeled.erp.recommendations.high.error.percent, 100);
  assert.equal(labeled.purple.recommendations.medium.correct, 1);
  save("independent-truth", [
    { kind: "erp", key: b, expected: "id1" },
    { kind: "erp", key: b, expected: "other" },
  ]);
  assert.equal(run().status, 1);
  console.log("read-only snapshot audit passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
