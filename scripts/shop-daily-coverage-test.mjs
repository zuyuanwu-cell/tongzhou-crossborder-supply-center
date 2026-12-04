import assert from "node:assert/strict";
import { buildShopDailyCoverage } from "../server/shop-daily-coverage.js";

const dateFrom = "2026-11-01";
const dateTo = "2026-11-04";
const second = "2026-11-02";
const third = "2026-11-03";
const shop = (shopKey, shopName) => ({ shopKey, shopName, country: "印度尼西亚", platform: "shopee", projectGroup: "逐梦" });
const directory = [
  shop("good", "店铺甲"), shop("unassigned", "店铺乙"), shop("mapping", "店铺丙"),
  shop("disabled", "店铺丁"), shop("offline", "店铺戊"), shop("outside", "其他团队店铺"),
];
const rows = [
  { ...directory[0], date: dateFrom, dataStatus: "complete" },
  { ...directory[0], date: second, dataStatus: "incomplete", incompleteReasons: ["missing_traffic"] },
  { ...directory[1], date: third, dataStatus: "incomplete", incompleteReasons: ["review_received_missing"] },
  { ...directory[0], date: dateTo, dataStatus: "complete" },
];
const node = (storeId, props) => ({ nodeId: "n1", nodeName: "天翼云一号", online: true, enabled: true, platform: "shopee", site: "ID", storeId, ...props });
const at = "2026-11-04T01:00:00Z";
const fixtures = {
  report: { filters: { dateFrom, dateTo }, rows, shopRoster: directory.slice(0, -1) },
  directory: directory.map(({ shopKey, ...data }) => ({ ...data, key: shopKey })),
  storeIndex: [
    node("s1", { shopKey: "good", storeName: "店铺甲" }),
    node("s2", { storeName: "店铺丙" }),
    node("s3", { shopKey: "disabled", enabled: false }),
    node("s4", { shopKey: "offline", nodeId: "n2", online: false }),
    node("s5", { shopKey: "outside" }),
  ],
  runsForNode: (nodeId) => nodeId === "n1" ? [
    { id: "preview1", mode: "preview", finishedAt: "2026-11-04T03:00:00Z", dates: [third], stores: [{ storeId: "s1", status: "failed", failureCategory: "website" }] },
    {
      id: "upload1", mode: "upload", finishedAt: at, dates: [second, third],
      stores: [{ storeId: "s1", storeName: "店铺甲", status: "partial", rowCount: 1 }],
      issues: [{ storeName: "店铺甲", date: second, level: "error", failureCategory: "rate_limit" }],
    },
    { id: "old", mode: "upload", finishedAt: "2026-11-03T01:00:00Z", dates: [third], stores: [{ storeId: "s1", status: "skipped", failureCategory: "preopened" }] },
  ] : [],
  evidenceFor: (key, date) => key === "good" && date === third ? { collectedAt: at, notReady: ["impressions"] } : null,
  failureFor: (key, date) => key === "offline" && date === dateFrom ? { collectedAt: at, category: "browser_session" } : null,
  showNodeDetails: true,
  includeDetails: true,
  now: Date.parse("2026-11-04T05:00:00Z"),
};
const coverage = buildShopDailyCoverage(fixtures);
const byKey = new Map(coverage.shops.map((value) => [value.shopKey, value]));
assert.equal(byKey.size, 5, "只返回所选权限及筛选范围内的店铺");
assert.equal(coverage.totals.completeDays, 2);
assert.equal(coverage.totals.incompleteDays, 2);
assert.equal(coverage.totals.missingDays, 12, "已存在今天日报的店铺计入，其他店铺只计算到昨天");
assert.equal(coverage.totals.partialShops, 1);
assert.equal(coverage.totals.noCompleteShops, 4);
assert.equal(byKey.get("good").nodes[0].name, "天翼云一号");
assert.deepEqual(byKey.get("good").gaps.map(({ date, code, missing }) => ({ date, code, missing })), [
  { date: third, code: "source_pending", missing: true },
  { date: second, code: "failed", missing: false },
]);
assert.equal(byKey.get("good").gaps[1].label, "平台接口限流");
assert.equal(byKey.get("good").gaps[1].failedAt, at);
assert.deepEqual(byKey.get("good").gaps[1].missingFields, ["曝光、访客或加购"]);
assert.equal(byKey.get("unassigned").collection, "no_node");
assert.equal(byKey.get("unassigned").gaps[0].code, "business");
assert.equal(byKey.get("mapping").collection, "mapping");
assert.equal(byKey.get("disabled").collection, "disabled");
assert.equal(byKey.get("offline").collection, "offline");
assert.equal(byKey.get("offline").gaps.at(-1).label, "紫鸟浏览器会话异常");

const scoped = buildShopDailyCoverage({ ...fixtures, showNodeDetails: false });
const scopedShop = scoped.shops.find(({ shopKey }) => shopKey === "good");
assert.deepEqual(scopedShop.nodes, []);
assert.equal("failedAt" in scopedShop.gaps[1], false);
assert.ok(buildShopDailyCoverage({ ...fixtures, includeDetails: false }).shops.every((entry) => !("gaps" in entry)));
assert.equal(buildShopDailyCoverage({ ...fixtures, report: { ...fixtures.report, filters: { dateFrom: dateTo, dateTo: dateFrom } } }), null);
const actionRows = rows.concat({
  ...directory[0], date: third, dataStatus: "incomplete", sources: { review: "registry" },
  incompleteReasons: ["review_received_missing"],
});
const actions = {
  ...fixtures, allowRecollect: true, allowReviewReceipt: true,
  report: { ...fixtures.report, rows: actionRows },
  storeIndex: fixtures.storeIndex.map((store) => ({ ...store, scopedShopCommands: true })),
};
const actionDays = (input) => buildShopDailyCoverage(input).shops.find((entry) => entry.shopKey === "good").gaps;
const [receiptOnly, traffic] = actionDays(actions);
assert.equal(receiptOnly.canFillReviewReceipt, true);
assert.equal(receiptOnly.canRecollect, false);
assert.equal(traffic.canRecollect, true);
assert.equal(actionDays({ ...actions, allowReviewReceipt: false })[0].canFillReviewReceipt, false);
assert.equal(actionDays({ ...actions, storeIndex: fixtures.storeIndex })[1].recollectBlocked, "update");
assert.equal(actionDays({
  ...actions,
  storeIndex: actions.storeIndex.map((store) => store.storeId === "s1" ? { ...store, shopKey: "" } : store),
  mappedShopKey: (_nodeId, storeId) => storeId === "s1" ? "good" : "",
})[1].recollectBlocked, "mapping");
const queued = actionDays({ ...actions, activeCommands: () => [{
  targetShopKey: "good", type: "collect", mode: "upload", dates: [second], storeIds: ["s1"], status: "running",
}] })[1];
assert.equal(queued.canRecollect, false);
assert.equal(queued.recollectStatus, "running");
console.log("shop daily coverage tests passed");
