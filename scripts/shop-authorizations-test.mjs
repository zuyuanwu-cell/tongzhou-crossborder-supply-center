import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setImmediate as tick } from "node:timers/promises";
import { createShopAuthorizations } from "../server/shop-authorizations.js";

const dir = mkdtempSync(join(tmpdir(), "test-shop-auth-"));
const actor = { id: "manager", name: "管理测试" };
const directory = new Map([["TZ-SHOP-X", { key: "RU|wb|x", platform: "Wildberries" }]]);
const wb = { code: "WB-01", platform: "wb", tokenType: "personal", token: "test-token", shopCode: "TZ-SHOP-X" };
const ozon = { code: "OZ-01", platform: "ozon", legacyId: "existing", adClientId: "ads", adSecret: "test-ad-secret" };
const store = { id: "existing", apiKey: "test-secret", clientId: "123" };
let time = Date.now(),
  rateLimit = false,
  noExpiry = false,
  failAd = false,
  allowed = true;
let onSeller, onAd;
const calls = [];
const options = {
  path: join(dir, "authorizations.enc"),
  secret: "test-only-key-123456",
  legacyStores: () => [store],
  clock: () => time,
  async probe(input) {
    calls.push(input);
    if (input.adClientId) {
      onAd?.();
      if (failAd) throw new Error(input.adSecret);
      return { ad: { id: input.adClientId } };
    }
    onSeller?.();
    if (rateLimit) throw Object.assign(new Error(store.apiKey), { code: "rate_limit" });
    return {
      seller: {
        id: input.platform === "wb" ? (input.token === "wrong" ? "other" : "sid") : input.clientId,
        name: "模拟卖家",
        expiresAt: noExpiry ? "" : new Date(time + 7 * 86400000).toISOString(),
        capabilities: ["测试"],
      },
    };
  },
};
const authorized = () => allowed;
const service = createShopAuthorizations(options);
const poll = (ticket) => service.ticket({ action: "poll", ticket }, actor);
const cancel = (ticket) => service.ticket({ action: "cancel", ticket }, actor);
const preview = async (rows) => {
  const first = service.preview({ rows, wbConfirmed: true }, actor, directory, authorized);
  await tick();
  const result = poll(first.ticket);
  assert.ok(result.done);
  return result;
};
const confirm = (ticket, indexes = [0]) =>
  service.confirm({ action: "confirm", ticket, indexes, linkConfirmed: true, adConfirmed: true }, actor, directory);
const change = (row, action) => service.change({ id: row.id, version: row.version, action }, actor, authorized);
const current = () => service.list().rows.find((r) => r.platform === "ozon");
try {
  const duplicates = await preview([wb, { ...wb, code: "WB-02", shopCode: "" }]);
  assert.ok(duplicates.rows.every((r) => r.error));
  assert.throws(() => confirm(duplicates.ticket), /未通过/);
  cancel(duplicates.ticket);
  onSeller = () => {
    allowed = false;
  };
  const interrupted = service.preview({ rows: [ozon] }, actor, directory, authorized);
  await tick();
  allowed = true;
  onSeller = null;
  assert.throws(() => poll(interrupted.ticket), /失效/);
  assert.ok(!calls.some((c) => c.adClientId));
  const p = await preview([wb, ozon]);
  assert.equal(existsSync(options.path), false);
  const race = await preview([ozon]);
  confirm(p.ticket, [0, 1]);
  assert.throws(() => confirm(race.ticket), /重复编号/);
  cancel(race.ticket);
  assert.equal(statSync(options.path).mode & 0o777, 0o600);
  const disk = readFileSync(options.path, "utf8");
  assert.ok(!disk.includes("WB-01") && !disk.includes(wb.token));
  assert.deepEqual(createShopAuthorizations(options).list(), service.list());
  assert.throws(() => createShopAuthorizations({ ...options, secret: "wrong-key-1234567890" }).list());
  assert.equal(readFileSync(options.path, "utf8"), disk);
  const mismatch = await preview([
    { ...wb, token: "wrong" },
    { ...ozon, code: "OZ-02" },
  ]);
  assert.match(mismatch.rows[0].error, /身份/);
  assert.match(mismatch.rows[1].error, /卖家/);
  cancel(mismatch.ticket);
  const stale = await preview([
    { code: "OZ-01", platform: "ozon", name: "新名称" },
    { platform: "wb", code: "WB-03", registerOnly: true },
  ]);
  rateLimit = true;
  await change(current(), "verify");
  assert.match(current().error, /限流/);
  assert.equal(current().daysLeft, 7);
  assert.throws(() => confirm(stale.ticket, [1, 0]), /刷新/);
  assert.equal(service.list().rows.length, 2);
  cancel(stale.ticket);
  rateLimit = false;
  noExpiry = true;
  await change(current(), "verify");
  assert.equal(current().daysLeft, 7);
  assert.match(current().warning, /上次/);
  store.apiKey = "rotated-key";
  assert.equal(current().daysLeft, null);
  assert.match(current().error, /换钥/);
  noExpiry = false;
  await change(current(), "verify");
  assert.equal(current().error, "");
  await change(current(), "pause");
  onAd = () => {
    store.apiKey = "rotated-again";
  };
  await assert.rejects(change(current(), "resume"), /刷新/);
  assert.equal(current().status, "paused");
  onAd = null;
  failAd = true;
  await assert.rejects(change(current(), "resume"), /广告核验失败/);
  assert.equal(current().status, "paused");
  failAd = false;
  await change(current(), "resume");
  const fresh = await preview([{ platform: "ozon", code: "OZ-01", clientId: "123", apiKey: "separate-seller-key" }]);
  confirm(fresh.ticket);
  assert.equal(current().adClientId, "ads");
  assert.equal(current().legacyId, "");
  assert.equal(store.apiKey, "rotated-again");
  await change(current(), "removeAd");
  assert.equal(current().adClientId, "");
  assert.equal(current().sellerId, "123");
  const slow = change(current(), "verify");
  await change(current(), "revoke");
  await assert.rejects(slow, /刷新/);
  assert.equal(current().status, "revoked");
  assert.equal(current().sellerId, "123");
  const other = service.list().rows.find((r) => r.platform === "wb");
  await change(other, "unlink");
  assert.equal(service.list().rows.find((r) => r.id === other.id).shopCode, "");
  const retry = await preview([wb]);
  time += 8 * 86400000;
  assert.throws(() => confirm(retry.ticket), /过期|失效/);
  assert.equal(service.list().rows.find((r) => r.id === other.id).shopCode, "");
  const bulk = await preview(
    Array.from({ length: 50 }, (_, i) => ({
      platform: "ozon",
      code: "批量-" + i,
      clientId: String(6000 + i),
      apiKey: "test-key-" + i,
    })),
  );
  assert.ok(bulk.rows.every((r) => !r.error && !r.pending));
  const saved = confirm(
    bulk.ticket,
    bulk.rows.map((r) => r.index),
  );
  assert.equal(saved.rows.length, 52);
  assert.ok(!JSON.stringify(saved).includes("test-key-"));
  console.log("店铺授权并发、撤权、恢复、异常到期与持久化通过");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
