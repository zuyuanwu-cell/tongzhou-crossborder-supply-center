import assert from "node:assert/strict";
import test from "node:test";
import { createShopeeBindings, canonicalDailyFacts } from "../server/shopee-bindings.js";
import { Collector } from "../desktop/tongzhou-zhishu/core/collector.js";
import { normalizedCountryKey } from "../server/performance-analytics.js";

const b = { storeId: "111", platformShopName: "Beauty Store", shopName: "Test IDSP1234-456789",
  site: "ID", miaoshouShopId: "42", shopKey: "ID|shopee|beautystore", aliases: ["ID|shopee|login1"] };
const plan = { version: 1, nodeId: "node", stores: [b] };
const node = { id: "node", version: "0.6.42" };
const base = { shopKey: b.shopKey, line: 1, platform: "Shopee", country: "印尼" };
const evidence = { storeId: "111", site: "ID", shopeeShopId: "123456789" };
const check = (bindings, row = {}, ev = {}, current = node) =>
  bindings.validate(current, [{ ...base, ...row }], [{ evidence: { ...evidence, ...ev } }], normalizedCountryKey);
const sample = { shopKey: b.shopKey, shopName: b.shopName, countryCode: "ID", platform: "shopee", miaoshouShopId: "42" };
const login = { ...sample, shopKey: b.aliases[0], shopName: "login1", miaoshouShopId: "" };
test("紫鸟编号优先于历史登录名，旧手选和相似名称不能覆盖绑定", () => {
  const bindings = createShopeeBindings(plan);
  const shops = bindings.directory(node.id, [sample, login]);
  const store = { storeId: "111", storeName: "7店 Beauty Store", platformName: "Shopee-印尼-本土" };
  const config = { storeCache: [store], stores: { "111": { identity: { username: "login1" }, targets: [login] } }, zhongtaiShops: shops, templates: {} };
  const collector = new Collector({ cli: {}, store: { get: () => config, history: () => [] }, zhongtaiFactory: () => null });
  assert.equal(shops.length, 1);
  assert.equal(collector.storeOverview()[0].targets[0].shopKey, b.shopKey);
  const targets = collector.plan().plan[0].targets;
  assert.equal(targets[0].shopKey, b.shopKey);
  assert.equal(collector.matchZhongtaiShop(store.storeName, "ID", {}, "shopee", "999"), null);
  assert.equal(collector.matchZhongtaiShop(store.storeName, "MY", {}, "shopee", "111"), null);
  collector.verifyShopeeIdentity(store, targets, { shopId: "123456789", region: "ID" });
  for (const identity of [null, { shopId: "987654321" }, { shopId: "123456789", region: "MY" }, { shopName: "Beauty" }]) {
    assert.throws(() => collector.verifyShopeeIdentity(store, targets, identity), { code: "STORE_MAPPING_REQUIRED" });
  }
  config.zhongtaiShops = [sample, login];
  assert.equal(collector.matchZhongtaiShop("Beauty", "ID", { username: "login1" }, "shopee"), null);
  config.zhongtaiShops.push({ ...sample, shopKey: "other" });
  assert.equal(collector.matchZhongtaiShop(b.shopName, "ID", {}, "shopee"), null);
});
test("只在完整校验后记住 Shopee ID，之后连相同尾号的账号也拦截", () => {
  let saved;
  const bindings = createShopeeBindings(plan, {}, ids => { saved = ids; });
  const pin = check(bindings);
  assert.equal(saved, undefined);
  assert.throws(() => check(bindings, {}, { shopeeShopId: "111111111" }));
  for (const row of [{ shopKey: "" }, { country: "MY" }, { platform: "tiktok" }, { shopKey: "ID|shopee|other" }]) {
    assert.throws(() => check(bindings, row));
  }
  for (const ev of [{ site: "MY" }, { storeId: "999" }, { shopRegion: "MY" }, { shopeeShopId: "" }]) {
    assert.throws(() => check(bindings, {}, ev));
  }
  pin();
  assert.equal(saved["42"], "123456789");
  assert.throws(() => check(createShopeeBindings(plan, saved), {}, { shopeeShopId: "999456789" }));
  const rows = [{ ...base, shopKey: b.aliases[0] }];
  bindings.validate({ ...node, version: "0.6.41" }, rows, [{ evidence: { storeId: b.storeId } }], normalizedCountryKey);
  assert.equal(rows[0].shopKey, b.shopKey);
  assert.throws(() => createShopeeBindings({ ...plan, stores: [b,b] }));
  assert.throws(() => check(bindings, { shopKey: b.aliases[0] }, {}, { id: "else" }));
});
test("无出库店只用唯一同站点授权，历史订单沿用原有授权边界", () => {
  const bindings = createShopeeBindings(plan);
  const master = { platform: "shopee", site: "ID", shopId: "42", status: "normal", platformShopName: b.platformShopName, shopNick: b.shopName };
  assert.equal(bindings.profiles([], [master])[0].key, b.shopKey);
  assert.deepEqual(bindings.profiles([], [master, master]), []);
  assert.deepEqual(bindings.profiles([], [{ ...master, site: "MY" }]), []);
  assert.equal(bindings.directory(node.id, [{ ...sample, miaoshouShopId: "different" }])[0].ziniaoStoreId, undefined);
  const f = [{ shopKey: b.aliases[0] }];
  assert.equal(canonicalDailyFacts(f, bindings.aliases, null)[0].shopKey, b.shopKey);
  assert.equal(canonicalDailyFacts(f, bindings.aliases, b.aliases)[0].shopKey, b.aliases[0]);
  assert.equal(f[0].shopKey, b.aliases[0]);
});
