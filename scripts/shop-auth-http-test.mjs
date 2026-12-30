import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { shopDirectoryKey } from "../server/shop-directory.js";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";

const day = 86400000;
const sid = "d6ac69ea-0e12-49c3-bf8d-b9db9469c6cd";
const oldId = "ozon-existing";
const path = "/api/shop-authorizations";
const reminders = "/api/shop-authorization-reminders";

// Preload this module in the isolated API only. All remote fetches are intercepted,
// including unexpected requests from the old order/fulfillment implementation.
function offline() {
  assert.equal(process.env.SKIP_ENV_FILE, "true");
  const file = (name) => join(process.env.CACHE_DIR, name);
  const now = Date.now;
  Date.now = () => now() + (existsSync(file("advance-clock")) ? 10 * 60000 : 0);
  globalThis.fetch = async (url, options) => {
    const endpoint = new URL(url);
    const id = options.headers["Client-Id"];
    const request = options.method + " " + endpoint.origin + endpoint.pathname;
    appendFileSync(file("calls"), request + "\n");
    switch (request) {
      case "POST https://api-seller.ozon.ru/v1/seller/info":
        if (id === "1003" && existsSync(file("fail-check"))) return new Response("private diagnostic", { status: 401 });
        if (id === "1001" && options.headers["Api-Key"] !== "legacy-api-secret")
          return new Response(null, { status: 401 });
        return Response.json({ company: { name: "Ozon " + id } });
      case "POST https://api-seller.ozon.ru/v1/roles": {
        const ttl = { 1001: 5 * 60000, 1002: 5 * day, 1003: 45 * day }[id];
        return Response.json({ expires_at: new Date(Date.now() + ttl).toISOString(), roles: [] });
      }
      case "POST https://api-performance.ozon.ru/api/client/token":
        return Response.json({ access_token: "short-lived-secret", expires_in: 1800 });
      case "GET https://common-api.wildberries.ru/api/v1/seller-info":
        return Response.json({ sid, name: "WB 店铺" });
      default:
        appendFileSync(file("unexpected"), request + "\n");
        throw new Error("外部请求已拦截");
    }
  };
}

async function test() {
  const {
    admin: internal,
    baseUrl,
    cacheDir,
    password,
    call,
    account,
    startServer,
    waitForServer,
    stopServer,
  } = isolatedPermissionServer();
  const file = (name) => join(cacheDir, name);
  const fixture = (name, data) => writeFileSync(file(name + ".json"), JSON.stringify(data));
  const calls = () => (existsSync(file("calls")) ? readFileSync(file("calls"), "utf8") : "");
  const ozonDb = () => readFileSync(file("ozon-integration.sqlite"));
  const orders = ["North", "South"].map((shopName, i) => ({
    providerId: "sea_wms",
    warehouseId: "ru-warehouse",
    warehouseName: "俄罗斯仓",
    country: "俄罗斯",
    orderId: "ORDER-" + i,
    orderNo: "ORDER-" + i,
    lineId: "LINE-" + i,
    shippedAt: "2026-08-28 10:00:00",
    platform: i ? "wb" : "ozon",
    shopName,
    sku: "SKU-" + i,
    quantity: 2,
    salesAmount: 1000,
    currency: "RUB",
  }));
  const [north, south] = orders.map(shopDirectoryKey);
  const token =
    "header." +
    Buffer.from(
      JSON.stringify({
        sid,
        exp: Math.floor((Date.now() + 20 * day) / 1000),
        acc: 3,
        for: "self",
        t: false,
        s: 2 ** 30 + 4,
      }),
    ).toString("base64url") +
    ".signature";
  const secrets = [
    token,
    "legacy-api-secret",
    "fresh-api-secret",
    "other-api-secret",
    "ad-client-secret",
    "short-lived-secret",
    "private diagnostic",
  ];
  function safe(data) {
    const json = JSON.stringify(data);
    for (const secret of secrets) assert.ok(!json.includes(secret), "授权响应不得包含凭据或平台原始诊断");
    return data;
  }

  try {
    fixture("warehouse-connections", [{ id: "ru-warehouse", name: "俄罗斯仓", country: "俄罗斯" }]);
    fixture("orders-sync", { orders, syncedAt: "2026-08-28T12:00:00Z", results: [] });
    fixture("order-analysis-settings", {
      shopAssignments: {
        [north]: { ownerName: "North", projectGroup: "一组" },
        [south]: { ownerName: "South", projectGroup: "二组" },
      },
    });
    fixture("ozon-integration", {
      stores: [{ id: oldId, name: "原履约店", clientId: "1001", apiKey: "legacy-api-secret", enabled: true }],
      orders: [{ id: "old-order", postingNumber: "001-001", storeId: oldId, status: "awaiting_packaging" }],
      routes: [{ storeId: oldId, ozonWarehouseId: "WH-1" }],
      scheduleRules: [{ id: "old-rule", storeId: oldId, ozonWarehouseId: "WH-1" }],
    });
    startServer({ preload: import.meta.url + "?offline" });
    await waitForServer();
    await call(internal, "/api/users", "POST", { username: "testadmin", role: "admin", password }, 201);
    const root = (await call("", "/api/login", "POST", { username: "testadmin", password })).token;
    await call(internal, "/api/users", "POST", { username: "otheradmin", role: "admin", password }, 201);
    const otherAdmin = (await call("", "/api/login", "POST", { username: "otheradmin", password })).token;
    const viewer = await account("North", ["performance_analysis"]);
    const scoped = await account("WBowner", ["performance_analysis"], { skus: ["SKU-1"] });
    const wrongSku = await account("South", ["performance_analysis"], { skus: ["SKU-0"] });
    const limited = await account("limited", ["quick_nav"]);
    const external = await account("partner", ["performance_analysis"], {}, "distributor");
    const warehouse = await account(
      "whpartner",
      ["performance_analysis"],
      { warehouseIds: ["ru-warehouse"] },
      "warehouse",
    );
    const post = async (body, status = 200, actor = root) => safe(await call(actor, path, "POST", body, status));
    const list = async () => safe(await call(root, path));
    const counts = async (actor, expected = {}) =>
      assert.deepEqual(await call(actor, reminders), {
        ok: true,
        expired: 0,
        urgent: 0,
        week: 0,
        month: 0,
        failed: 0,
        canManage: actor === root,
        ...expected,
      });

    for (const actor of [internal, viewer.token, limited.token, external.token, warehouse.token]) {
      await call(actor, path, "GET", undefined, 403);
      await post({ action: "preview", rows: [] }, 403, actor);
    }
    for (const actor of [internal, limited.token, external.token, warehouse.token])
      await call(actor, reminders, "GET", undefined, 403);
    await call(root, "/api/shop-directory/project-group", "PATCH", { shopKeys: [north], ownerId: viewer.id });
    await call(root, "/api/shop-directory/project-group", "PATCH", { shopKeys: [south], ownerId: scoped.id });
    const directory = new Map((await call(root, "/api/shop-identities")).rows.map((row) => [row.key, row.code]));
    assert.ok(directory.get(north) && directory.get(south));
    const before = await call(root, "/api/ozon");
    assert.equal(before.orders.length, 1);
    assert.equal(before.scheduleRules.length, 1);
    const beforeDb = ozonDb();
    const initial = await list();
    assert.equal(initial.rows.length, 0);
    assert.equal(initial.legacy[0].id, oldId);
    await counts(root);

    const template = await post({ action: "template", platform: "wb" });
    assert.equal(Buffer.from(template.base64, "base64").subarray(0, 2).toString(), "PK");
    const upload = {
      platform: "wb",
      fileName: "授权.csv",
      base64: Buffer.from("店铺编号,令牌类型,WB Token\nRU-04,个人," + token).toString("base64"),
    };
    const pending = await post({ action: "preview", file: upload });
    assert.match(pending.rows[0].error, /确认/);
    await post({ action: "cancel", ticket: pending.ticket });
    await post({ action: "poll", ticket: pending.ticket }, 409);
    assert.equal(calls(), "", "未确认 WB 使用范围前不得发送令牌");

    const rows = [
      {
        platform: "ozon",
        code: "RU-01",
        shopCode: directory.get(north),
        legacyId: oldId,
        adClientId: "ads@example.test",
        adSecret: "ad-client-secret",
      },
      { platform: "ozon", code: "RU-02", clientId: "1002", apiKey: "fresh-api-secret" },
      { platform: "ozon", code: "RU-03", clientId: "1003", apiKey: "other-api-secret" },
      { platform: "wb", code: "RU-04", shopCode: directory.get(south), tokenType: "personal", token },
    ];
    const start = await post({ action: "preview", rows, wbConfirmed: true });
    assert.ok(start.ticket);
    const { ticket } = start;
    let preview;
    for (let i = 0; i < 125; i++) {
      preview = await post({ action: "poll", ticket });
      if (preview.done) break;
      await wait(40);
    }
    assert.equal(preview.done, true);
    assert.equal(preview.rows.length, rows.length);
    for (const row of preview.rows) assert.ok(!row.error && !row.pending, row.error);
    assert.deepEqual(await list(), initial, "预览未确认不得写入");
    const confirm = {
      action: "confirm",
      ticket,
      linkConfirmed: true,
      adConfirmed: true,
      indexes: preview.rows.map((row) => row.index),
    };
    await post(confirm, 403, viewer.token);
    await post({ action: "poll", ticket }, 409, otherAdmin);
    await post(confirm, 409, otherAdmin);
    assert.match((await post({ ...confirm, linkConfirmed: false }, 400)).message, /档案/);
    assert.match((await post({ ...confirm, adConfirmed: false }, 400)).message, /广告/);
    assert.deepEqual(await list(), initial, "广告归属未确认时不得部分写入");
    const confirmed = await post(confirm);
    await post(confirm, 409);
    safe(readFileSync(file("shop-authorizations.enc"), "utf8"));
    assert.equal(confirmed.rows.length, rows.length);
    assert.equal(confirmed.rows.find((r) => r.code === "RU-04").sellerId, sid);
    const original = confirmed.rows.find((r) => r.code === "RU-01");
    assert.equal(original.legacyId, oldId);
    assert.equal(original.sellerId, "1001");
    assert.ok(original.adCheckedAt && original.checkedAt);
    const logged = calls();
    await counts(root, { urgent: 1, week: 1, month: 1 });
    await counts(viewer.token, { urgent: 1 });
    await counts(wrongSku.token);
    await counts(scoped.token, { month: 1 });
    const ownRows = safe(await call(scoped.token, "/api/shop-identities")).rows;
    assert.equal(ownRows.length, 1);
    assert.equal(ownRows[0].key, south);
    assert.match(ownRows[0].authReminder, /管理员/);
    assert.equal(calls(), logged, "读取提醒不应重新验权");

    if (process.argv.includes("--ui")) {
      const child = spawn("python3", ["scripts/shop-auth-ui.py"], { stdio: ["pipe", "inherit", "inherit"] });
      child.stdin.end(JSON.stringify({ baseUrl, root, scoped: scoped.token }));
      await new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (code) => (code === 0 ? resolve() : reject(new Error("授权页面验证失败"))));
      });
    }

    const change = async (row, action) => {
      const result = await post({ action, id: row.id, version: row.version });
      return result.rows.find((r) => r.id === row.id);
    };
    await post({ action: "revoke", id: original.id, version: original.version }, 403, viewer.token);
    const verified = await change(original, "verify");
    assert.ok(verified.version > original.version && !verified.error && !verified.adError);
    await post({ action: "pause", id: original.id, version: original.version }, 409);
    const paused = await change(verified, "pause");
    assert.equal(paused.status, "paused");
    await counts(viewer.token);
    await counts(root, { week: 1, month: 1 });
    const active = await change(paused, "resume");
    assert.equal(active.status, "active");
    await counts(viewer.token, { urgent: 1 });
    writeFileSync(file("fail-check"), "");
    const failed = await change(
      confirmed.rows.find((r) => r.code === "RU-03"),
      "verify",
    );
    assert.ok(failed.error);
    writeFileSync(file("advance-clock"), "");
    await counts(root, { expired: 1, week: 1, month: 1, failed: 1 });
    await counts(viewer.token, { expired: 1 });
    const revoked = await change(active, "revoke");
    assert.equal(revoked.status, "revoked");
    await counts(root, { week: 1, month: 1, failed: 1 });
    await counts(viewer.token);
    await call(root, "/api/shop-directory/project-group", "PATCH", { shopKeys: [south], ownerId: wrongSku.id });
    await counts(scoped.token);
    await counts(wrongSku.token);
    assert.deepEqual((await call(wrongSku.token, "/api/shop-identities")).rows, []);
    assert.deepEqual(await call(root, "/api/ozon"), before);
    assert.ok(ozonDb().equals(beforeDb), "不得修改原 Ozon 存储和履约记录");
    assert.equal(existsSync(file("unexpected")), false, "只允许调用身份、权限和短令牌验证接口");
    console.log("店铺授权 HTTP 生命周期、受限提醒与 Ozon 原履约隔离通过");
  } finally {
    await stopServer();
    rmSync(cacheDir, { recursive: true, force: true });
  }
}

if (new URL(import.meta.url).search === "?offline") offline();
else await test();
