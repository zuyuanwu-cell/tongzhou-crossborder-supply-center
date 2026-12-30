import assert from "node:assert/strict";
import { probeShopAuth } from "../server/shop-auth-probe.js";

const now = Date.parse("2026-06-01T00:00:00Z");
const expiresAt = "2026-06-02T00:00:00.000Z";
const seller = { platform: "ozon", clientId: "12345", apiKey: "test-seller-secret" };
const ad = { platform: "ozon", adClientId: "oz-ad@example.test", adSecret: "test-ad-secret" };
const sid = "927c4b09-f430-40bd-a2be-e6377a9dc592";
function wb(claims = {}, tokenType = "personal") {
  const payload = { sid, exp: Date.parse(expiresAt) / 1000, acc: 3, for: "self", t: false, s: 2 ** 30 + 68, ...claims };
  return { platform: "wb", tokenType, token: "header." + Buffer.from(JSON.stringify(payload)).toString("base64url") + ".signature" };
}

async function run(input, replies) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, ...init });
    const value = replies[calls.length - 1];
    if (value instanceof Error) throw value;
    return value instanceof Response ? value : Response.json(value);
  };
  const result = await probeShopAuth(input, { fetchImpl, now });
  assert.equal(calls.length, replies.length);
  for (const call of calls) {
    assert.equal(call.redirect, "error");
    assert.ok(call.signal instanceof AbortSignal);
  }
  const visible = JSON.stringify(result);
  for (const secret of [input.apiKey, input.adSecret, input.token, "short-access-token", "diagnostic-raw"].filter(Boolean)) {
    assert.ok(!visible.includes(secret));
  }
  return { result, calls };
}

async function fails(input, replies, code) {
  let count = 0;
  const fetchImpl = async () => {
    const value = replies[count++];
    if (value instanceof Error) throw value;
    return value instanceof Response ? value : Response.json(value);
  };
  await assert.rejects(probeShopAuth(input, { fetchImpl, now }), (error) => {
    assert.equal(error.code, code);
    assert.match(error.message, /[\u4e00-\u9fff]/);
    assert.ok(!error.cause);
    for (const secret of [seller.apiKey, ad.adSecret, "diagnostic-raw", input.token].filter(Boolean)) {
      assert.ok(!error.message.includes(secret));
    }
    return true;
  });
  assert.equal(count, replies.length);
}

const info = { company: { name: "Тест", legal_name: "测试公司" } };
const roles = { expires_at: "2026-06-02T03:00:00+03:00", roles: [
  { name: "diagnostic-raw", methods: ["/v1/analytics/data", "/v4/posting/fbs/list", "/v4/posting/fbs/ship"] },
] };
const tokenResponse = { access_token: "short-access-token", token_type: "Bearer", expires_in: 1800 };
const combined = await run({ ...seller, ...ad }, [info, roles, tokenResponse]);
assert.deepEqual(combined.result, {
  seller: { id: seller.clientId, name: "Тест", expiresAt, capabilities: ["经营分析", "FBS 订单"] },
  ad: { id: ad.adClientId },
});
assert.deepEqual(combined.calls.map((call) => call.url), [
  "https://api-seller.ozon.ru/v1/seller/info",
  "https://api-seller.ozon.ru/v1/roles",
  "https://api-performance.ozon.ru/api/client/token",
]);
for (const call of combined.calls.slice(0, 2)) {
  assert.equal(call.method, "POST");
  assert.equal(call.headers["Client-Id"], seller.clientId);
  assert.equal(call.headers["Api-Key"], seller.apiKey);
  assert.equal(call.body, "{}");
  assert.ok(!JSON.stringify(call).includes(ad.adSecret));
}
const adCall = combined.calls[2];
assert.equal(adCall.method, "POST");
assert.deepEqual(JSON.parse(adCall.body), { client_id: ad.adClientId, client_secret: ad.adSecret, grant_type: "client_credentials" });
assert.ok(!JSON.stringify(adCall).includes(seller.apiKey));
assert.deepEqual((await run(ad, [tokenResponse])).result, { ad: { id: ad.adClientId } });
const denied = await run(seller, [{ result: info }, new Response("diagnostic-raw", { status: 403 })]);
assert.equal(denied.result.seller.expiresAt, "");
assert.match(denied.result.seller.warning, /无权/);
assert.equal((await run(seller, [info, { roles: [] }])).result.seller.expiresAt, "");
await fails({ ...seller, adSecret: ad.adSecret }, [], "invalid");
await fails({ ...seller, apiKey: "" }, [], "invalid");
await fails({ platform: "else" }, [], "invalid");
await fails(ad, [{}], "unauthorized");
await fails(seller, [{}], "unavailable");
await fails(seller, [info, { expires_at: new Date(now).toISOString() }], "unauthorized");
await fails(seller, [{ company: { name: seller.apiKey } }, roles], "invalid");
for (const [status, code] of [[302, "unavailable"], [400, "invalid"], [401, "unauthorized"], [403, "forbidden"],
  [429, "rate_limit"], [503, "unavailable"]]) {
  await fails(seller, [new Response("diagnostic-raw " + seller.apiKey, { status })], code);
}
await fails(seller, [new Response("diagnostic-raw " + seller.apiKey)], "unavailable");
await fails(ad, [new Error("diagnostic-raw " + ad.adSecret)], "unavailable");
await fails(seller, [info, new Response("diagnostic-raw", { status: 429 })], "rate_limit");

const wbInfo = { sid, name: "WB 测试", tin: "diagnostic-raw" };
const verified = await run(wb(), [wbInfo]);
assert.deepEqual(verified.result, { seller: { id: sid, name: wbInfo.name, expiresAt, capabilities: ["分析", "广告推广", "只读"] } });
assert.equal(verified.calls[0].url, "https://common-api.wildberries.ru/api/v1/seller-info");
assert.equal(verified.calls[0].method, "GET");
assert.equal(verified.calls[0].headers.Authorization, wb().token);
assert.equal(verified.calls[0].body, undefined);
assert.match((await run(wb({ acc: 1, for: undefined, s: 0 }, "basic"), [wbInfo])).result.seller.warning, /只读/);
await run(wb({ acc: 4, for: "asid:1234" }, "service"), [wbInfo]);
await fails(wb({ exp: now / 1000 }), [], "unauthorized");
await fails(wb({ exp: null }), [], "invalid");
await fails(wb({ acc: 2, t: true }), [], "invalid");
await fails(wb({ acc: 1 }), [], "invalid");
await fails(wb({ sid: "" }), [], "invalid");
await fails(wb(), [{ ...wbInfo, sid: "other" }], "invalid");
await fails(wb(), [new Response("diagnostic-raw", { status: 401 })], "unauthorized");
await fails({ platform: "wb", token: "diagnostic-raw" }, [], "invalid");
console.log("店铺只读验权、密钥隔离、身份核对与错误脱敏通过（模拟接口）");
