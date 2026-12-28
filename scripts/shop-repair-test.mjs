import { createShopLinks } from "../server/shop-links.js";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { repairPlan } from "../server/shop-repair.js";

const { admin, cacheDir, baseUrl, password, account, call, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const path = "/api/shop-repairs";
const date = "2026-08-28";
const orders = ["Coast Home", "Luna Living", "Ocean Mart", "Island Life"].map((shopName, i) => ({
  providerId: "sea_wms",
  warehouseId: "id-warehouse",
  warehouseName: "印尼仓",
  country: "印度尼西亚",
  orderId: "ORDER-" + i,
  orderNo: "ORDER-" + i,
  lineId: "LINE-" + i,
  shippedAt: date + " 10:00:00",
  platform: "shopee",
  shopName,
  sku: "SKU-" + i,
  quantity: 2,
  salesAmount: 10000,
  currency: "IDR",
}));
const [coast, luna, ocean, island] = orders.map(shopDirectoryKey);
const file = join(cacheDir, "order-analysis-settings.json");
const settings = {
  shopAliases: { "Coast Home": "Coast Living", "Luna Living": "Luna ID" },
  shopMiaoshouBindings: { [ocean]: { miaoshouShopId: "" }, [island]: { miaoshouShopId: "previous-id" } },
};
const erp = ["Coast Living", "Luna ID", "Ocean Mart", "Island Life"].map((platformShopName, n) => ({
  shopId: "MS-" + n,
  platform: "shopee",
  site: "ID",
  platformShopName,
}));
const erpFile = join(cacheDir, "miaoshou-shops.json");
const save = (name, data) => writeFileSync(join(cacheDir, name), JSON.stringify(data));
const persisted = () => JSON.parse(readFileSync(file));
try {
  const base = {
    name: "Coast Living",
    code: "A",
    key: coast,
    status: "pending",
    platform: "shopee",
    country: "ID",
    names: ["Coast Home"],
  };
  const sample = { rows: [base], erp, nodes: [], links: [], settings };
  const plan = (overrides = {}) => repairPlan({ ...sample, ...overrides });
  const first = plan().proposals.find((i) => i.kind === "erp");
  assert.equal(first.level, "高");
  const renamed = plan({
    links: [{ key: coast, scope: JSON.stringify(["shopee", "ID"]), erpId: "MS-0" }],
    erp: [{ ...erp[0], platformShopName: "New name" }],
  }).proposals.find((i) => i.kind === "erp");
  assert.equal(renamed.level, "高");
  assert.ok(renamed.reasons.some((r) => r.includes("采集")));
  assert.equal(
    plan({ erp: [{ ...erp[0], connectionStatus: "invalid" }] }).proposals.some((i) => i.kind === "erp"),
    false,
  );
  const archived = { ...base, key: "legacy", code: "B", status: "history" };
  for (const props of [
    { rows: [base, archived] },
    { rows: [base, { ...archived, manualId: "MS-0", country: "", platform: "" }] },
    { erp: [erp[0], { ...erp[0], shopId: "x" }] },
    { erp: [{ ...erp[0], site: "VN" }] },
    { erp: [{ ...erp[0], connectionStatus: "invalid" }] },
  ]) {
    const result = plan(props);
    assert.ok(result.proposals.every((i) => i.level === "线索"));
    assert.throws(() => result.apply({ ids: [first.id], action: "confirm" }, "admin"), { statusCode: 409 });
  }
  const clues = plan({ rows: [base, archived] }).proposals;
  assert.ok(clues.some((i) => i.kind === "history") && clues.some((i) => i.kind === "rename"));
  const store = {
    storeId: "ZN-17",
    platform: "shopee",
    site: "ID",
    storeName: "Coast Home",
    enabled: true,
    matched: false,
  };
  const purple = plan({ nodes: [{ stores: [store] }] });
  const picked = purple.proposals.find((i) => i.kind === "purple");
  const { journal } = purple.apply({ action: "confirm", ids: [picked.id] }, "tester");
  const resolver = createShopLinks(join(cacheDir, "test.json"));
  const live = [{ key: coast, platform: "shopee", country: "ID", rawName: "Coast Living" }];
  const probe = { ...store, names: ["Coast Home"] };
  assert.equal(resolver.resolve(probe, live, [], journal).shopKey, coast);
  assert.equal(resolver.resolve({ ...probe, names: ["wrong"] }, live, [], journal).shopKey, undefined);
  const rollback = plan({ journal }).apply({ action: "undo", ids: [journal.events[0].id] }, "tester");
  assert.equal(resolver.resolve(probe, live, [], rollback.journal).shopKey, undefined);
  save("orders-sync.json", { orders, syncedAt: date + "T00:00:00.000Z", results: [] });
  save("order-analysis-settings.json", settings);
  save("miaoshou-shops.json", { shops: erp, syncedAt: date + "T00:00:00.000Z" });
  startServer();
  await waitForServer();
  await call(admin, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
  const root = (await call("", "/api/login", "POST", { username: "testadmin", password })).token;
  const viewer = await account(
    "limited",
    ["performance_manage", "performance_analysis", "performance_revenue"],
    { skus: ["SKU-0"] },
  );
  await call(viewer.token, path, "GET", undefined, 403);
  await call(viewer.token, path, "POST", {}, 403);
  const current = () => call(root, path);
  const submit = (action, ids, status = 200) => call(root, path, "POST", { action, ids }, status);
  const before = readFileSync(file);
  const initial = await current();
  const choices = initial.proposals.filter((i) => i.level !== "线索");
  assert.deepEqual(new Set(choices.map((i) => i.key)), new Set([coast, luna]));
  const ids = choices.map((i) => i.id);
  const inbox = await call(root, "/api/shop-governance?workspace=tasks");
  assert.deepEqual(
    new Set(inbox.tasks.flatMap((t) => t.suggestions.filter((p) => p.level !== "线索").map((p) => p.id))),
    new Set(ids),
  );
  assert.ok(
    inbox.tasks
      .filter((t) => [coast, luna].includes(t.key))
      .every((t) => t.issues.length && t.suggestions.length),
  );
  await submit("confirm", [ids[0], ids[0]], 400);
  await submit("confirm", [ids[0], "stale"], 409);
  assert.deepEqual(readFileSync(file), before);
  await submit("confirm", ids);
  assert.equal(persisted().shopMiaoshouBindings[coast].miaoshouShopId, "MS-0");
  assert.equal(persisted().shopMiaoshouBindings[luna].miaoshouShopId, "MS-1");
  assert.deepEqual(persisted().shopMiaoshouBindings[ocean], settings.shopMiaoshouBindings[ocean]);
  await submit("confirm", ids, 409);
  const original = (await current()).history;
  assert.equal(new Set(original.map((i) => i.batch)).size, 1);
  await submit(
    "undo",
    original.map((i) => i.id),
  );
  assert.deepEqual(persisted().shopMiaoshouBindings, settings.shopMiaoshouBindings);
  const undone = (await current()).history.filter((i) => i.next === "restore");
  assert.equal(undone.length, 2);
  const log = await call(root, "/api/shop-governance?workspace=history");
  assert.equal(log.reversible.length, 2);
  assert.ok(log.reversible.every((r) => r.next === "restore" && log.events.some((e) => e.id === r.id)));
  await submit(
    "restore",
    undone.map((i) => i.id),
  );
  const history = (await current()).history.filter((i) => i.next === "undo");
  const undo = history.find((e) => e.key === coast);
  await submit("undo", [undo.id]);
  assert.equal(persisted().shopMiaoshouBindings[coast], undefined);
  const restored = (await current()).history[0];
  assert.equal(restored.next, "restore");
  await submit("restore", [restored.id]);
  assert.equal(persisted().shopMiaoshouBindings[coast].miaoshouShopId, "MS-0");
  await call(root, "/api/shop-directory/miaoshou-binding", "PATCH", { shopKey: luna, miaoshouShopId: "" });
  await submit("undo", [history.find((e) => e.key === luna).id], 409);
  assert.equal(persisted().shopMiaoshouBindings[luna].miaoshouShopId, "");
  assert.ok((await call(root, "/api/shop-governance")).events.some((e) => e.action === "恢复关联"));
  const last = (await current()).history.find((i) => i.key === coast && i.next === "undo");
  const changed = { ...persisted(), imported: "concurrent" };
  save("order-analysis-settings.json", changed);
  await submit("undo", [last.id], 409);
  assert.deepEqual(persisted(), changed);
  console.log("shop repair tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
