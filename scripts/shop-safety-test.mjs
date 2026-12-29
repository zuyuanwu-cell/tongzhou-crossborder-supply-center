import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createShopLinks } from "../server/shop-links.js";
import { createShopObserver } from "../server/shop-observation.js";
import { createShopSafety, breakers, reverse } from "../server/shop-safety.js";

const dir = mkdtempSync(join(tmpdir(), "shop-safety-"));
try {
  const hour = 3600000;
  let now = Date.parse("2026-08-01T01:00Z");
  const ledger = join(dir, "ledger.sqlite");
  const probe = { platform: "shopee", site: "ID", region: "ID", storeId: "z1", names: ["A"], shopId: "1234" };
  const shop = {
    key: "store1",
    platform: "shopee",
    country: "印度尼西亚",
    rawName: "A",
    displayName: "A",
    projectGroup: "team1",
    miaoshouShopId: "erp1",
    miaoshouMatchSource: "auto",
  };
  const shops = [shop],
    erp = [{ platform: "shopee", site: "ID", platformShopName: "A", shopId: "erp1" }];
  const dataPath = join(dir, "links.json");
  const links = createShopLinks(dataPath);
  links.remember([links.resolve(probe, shops, erp).link]);
  const evidence = readFileSync(dataPath);
  const observer = createShopObserver(join(dir, "samples.json"), () => now);
  const capture = () => observer.capture("n", probe, links.resolve(probe, shops, erp), shops, erp);
  const node = {
    id: "n",
    name: "collector",
    online: true,
    stores: [{ platform: "shopee", site: "ID", storeId: "z1", enabled: true }],
  };
  const input = {
    shops,
    rows: [{ ...shop, name: "A", names: ["A"], code: "TZ", status: "auto", erpId: "erp1" }],
    nodes: [node],
    settings: {},
    journal: {},
    links: links.evidence(),
    erp,
  };
  const copy = structuredClone(input);
  const read = (v = input) => createShopSafety(ledger)(observer, v);
  const act = (action, extra = {}, v = input) =>
    createShopSafety(ledger)(observer, v, { revision: read().revision, action, ...extra }, "tester");
  const policy = { ...read().policy, site: "ID", percent: 100, limit: 1, group: "team1", allow: "store1" };
  assert.throws(() => act("run"), /恢复模拟/);
  assert.throws(() => act("save", { policy: { ...policy, mode: "live" } }), /站点/);
  assert.throws(() => act("plan", { apply: true }), /额外/);
  capture();
  now += 12 * hour;
  capture();
  now += 12 * hour;
  capture();
  assert.equal(read().rows.length, 1);
  act("save", { policy: { ...policy, exclude: "store1" } });
  assert.equal(act("resume").rows[0].reason, "排除名单");
  assert.equal(act("plan").pending, 0);
  act("save", { policy });
  assert.throws(() => act("resume", { revision: 0 }), /刷新/);
  act("resume");
  assert.equal(act("plan").pending, 1);
  assert.equal(act("run").used, 0);
  assert.equal(read().rows[0].ready, false);
  now += hour;
  capture();
  assert.equal(read().rows[0].ready, true);
  assert.equal(read({ ...input, erp: [] }).stops[0].level, "全局");
  assert.equal(read({ ...input, nodes: [{ ...node, online: false }] }).rows[0].ready, false);
  const modified = { ...input, settings: { shopAssignments: { store1: { viewerIds: ["new"] } } } };
  assert.equal(act("run", {}, modified).runs[0].failed, true);
  assert.equal(read().used, 0);
  act("plan");
  now += hour;
  capture();
  const run = act("run").runs[0];
  assert.equal(run.after.key, "store1");
  assert.equal(run.before.key, "");
  assert.equal(act("run").used, 1);
  assert.equal(act("rollback", { ref: run.ref }, modified).paused, true);
  assert.equal(read().runs[0].rolled, false);
  assert.equal(act("rollback", { ref: run.ref }).runs[0].rolled, true);
  assert.throws(() => act("rollback", { ref: run.ref }), /已回滚/);
  assert.equal(act("resume").rows[0].eligible, false);
  now += 24 * hour;
  capture();
  assert.equal(act("plan").pending, 1);
  now += hour;
  capture();
  const second = act("run").runs[0];
  const incident = act("mismatch", { ref: second.ref });
  assert.equal(incident.runs[0].rolled, true);
  assert.equal(incident.stops[0].level, "全局");
  assert.equal(incident.paused, true);
  assert.throws(() => act("plan"), /恢复模拟/);
  assert.equal(act("pause").pending, 0);
  assert.equal(act("drill", { kind: "severe" }).paused, true);
  assert.equal(reverse(run, { key: "manual" }, run.version).safe, false);
  assert.deepEqual(input, copy);
  assert.deepEqual(readFileSync(dataPath), evidence);
  const failures = [1, 2, 3].map((i) => ({
    grade: "D",
    nodeId: "n",
    key: String(i),
    last: now,
    at: now,
    failed: true,
    scenario: "restore",
  }));
  assert.deepEqual(
    breakers(failures, failures, now, 100, 80).map((x) => x.level),
    ["节点", "规则", "全局"],
  );
  assert.equal(breakers(failures, failures, now + hour, 100, 81).length, 0);
  const batch = Array.from({ length: 20 }, (_, i) => ({ at: now, failed: i < 2, scenario: "restore" }));
  assert.equal(breakers([], batch, now, 10, 10)[0].level, "平台");
  console.log("shop safety simulation passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
