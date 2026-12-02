
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetch, Response } from "undici";
import { withCatalogSkuDates } from "../server/catalog-sku-order.js";
import { readWarehouseProductAttributes, warehouseProductAttributeAccount, writeWarehouseProductAttributes } from "../server/wms-adapters.js";
import { createWmsProductAttributeSync } from "../server/wms-product-attribute-sync.js";
import { createWmsProductImages } from "../server/wms-product-images.js";

const stamped = (sku, createTime, updateTime = "2026-11-25T02:00:00Z") => ({ sku, raw: { createTime, updateTime } });
const dated = withCatalogSkuDates([stamped("A", "2026-09-01T01:00:00Z")], [
  stamped("A", "2026-11-25T01:00:00Z"), stamped("A", "2026-11-29T01:00:00Z"),
  stamped("B", "2026-11-01T01:00:00Z"), stamped("B", "2026-11-20T01:00:00Z"), stamped("C", "invalid"),
]);
assert.deepEqual(dated.map((row) => row.skuCreatedAt), [
  "2026-09-01T01:00:00.000Z", "2026-09-01T01:00:00.000Z",
  "2026-11-01T01:00:00.000Z", "2026-11-01T01:00:00.000Z", "",
]);

const sea = [
  { goodsSkuId: 11, goodsSkuOuterId: "A", goodsName: "仓库商品 A", length: 1, width: 2, height: 3, weight: 0.04, purchasePrice: 7, productPrice: 10 },
  { goodsSkuId: 12, goodsSkuOuterId: "B", goodsName: "仓库商品 B", length: 1, width: 2, height: 3, weight: 0.04 },
  { goodsSkuId: 13, goodsSkuOuterId: "DUP", goodsName: "重复一" },
  { goodsSkuId: 14, goodsSkuOuterId: "DUP", goodsName: "重复二" },
];
const yun = [
  { product_sku: "A", product_title: "仓库商品 A", product_status: "D",
    product_length: "1", product_width: "2", product_height: "3", product_weight: "0.04",
    product_declared_value: "10", product_declared_name: "Test A", product_declared_name_zh: "测试 A" },
  { product_sku: "B", product_title: "仓库商品 B", product_status: "S", product_weight: "0.06" },
];
const payloads = [];
const wmsServer = createServer(async (req, res) => {
  const parts = [];
  for await (const chunk of req) parts.push(chunk);
  const body = Buffer.concat(parts).toString();
  if (req.url === "/goods/search_goods_sku_page") {
    res.end(JSON.stringify({ success: true, data: sea }));
    return;
  }
  if (req.url === "/goods/save_single_sku_goods") {
    const patch = JSON.parse(body);
    payloads.push(patch);
    const item = sea.find((row) => String(row.goodsSkuId) === patch.goodsSkuId);
    if (!item || item.goodsSkuOuterId === "B") {
      res.end(JSON.stringify({ success: false, message: "商品暂不能更新" }));
      return;
    }
    Object.assign(item, patch);
    res.end(JSON.stringify({ success: true }));
    return;
  }
  const service = /<service>([^<]+)<\/service>/.exec(body)?.[1];
  const reply = (json) => res.end("<response>" + JSON.stringify(json) + "</response>");
  if (service === "getProductList") return reply({ ask: "Success", nextPage: "false", data: yun });
  if (service === "modifyProduct") {
    const json = /<paramsJson>([\s\S]+?)<\/paramsJson>/.exec(body)?.[1];
    const patch = JSON.parse(json.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    payloads.push(patch);
    Object.assign(yun.find((row) => row.product_sku === patch.product_sku), patch);
    return reply({ ask: "Success" });
  }
  res.writeHead(404).end();
});
wmsServer.listen(0, "127.0.0.1");
await once(wmsServer, "listening");
const endpoint = "http://127.0.0.1:" + wmsServer.address().port;
const connections = [
  ...["ID", "MY", "VN"].map((id) => ({
    id, name: "共享仓 " + id, country: id, providerId: "sea_wms", baseUrl: endpoint,
    credentials: { appKey: "shared", appSecret: "secret" }, warehouseId: id,
  })),
  { id: "RU", name: "俄仓", country: "RU", providerId: "yunwms_ru", baseUrl: endpoint,
    credentials: { appKey: "yun", token: "secret" }, warehouseCode: "DD001" },
];
const directory = mkdtempSync(join(tmpdir(), "wms-product-images-"));
const signature = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00]);
const images = createWmsProductImages({
  directory, publicOrigin: "https://catalog.example.test", secret: "fixture-secret",
  fetchImage: async (url, options) => {
    assert.equal(url.hostname, "files.jiandaoyun.com");
    assert.equal(options.redirect, "error");
    return new Response(signature);
  },
});
const assetsServer = createServer((req, res) => { if (!images.serve(req, res, req.url)) res.writeHead(404).end(); });
assetsServer.listen(0, "127.0.0.1");
await once(assetsServer, "listening");
const productA = { sku: "A", name: "正式商品 A", packageLengthCm: 7.65, packageWidthCm: 0, packageHeightCm: 3,
  grossWeightKg: 0.126, grossWeightG: 126, imageUrl: "https://files.jiandaoyun.com/asset?token=secret-image-source" };
const products = [productA, { sku: "B", name: "正式商品 B", packageLengthCm: 9, grossWeightG: 90 },
  { sku: "MISSING", packageLengthCm: 5 }, { sku: "DUP", packageLengthCm: 9 }];
const admin = { id: "admin" };
const limited = { id: "limited", allowed: ["ID"] };
const actors = { admin, limited };
const stored = new Map();
let audits = 0;
const layer = createWmsProductAttributeSync({
  listConnections: () => connections, accountFor: warehouseProductAttributeAccount,
  listProducts: () => products, canSeeSku: (_actor, sku) => products.some((product) => product.sku === sku),
  canUseWarehouse: (actor, connection) => !actor.allowed || actor.allowed.includes(connection.id),
  resolveActor: (id) => actors[id], images, readCatalog: readWarehouseProductAttributes,
  writeProduct: writeWarehouseProductAttributes, load: () => ({ jobs: [...stored.values()] }),
  persist: (job) => { stored.set(job.id, JSON.parse(JSON.stringify(job))); },
  audit: () => audits++,
});
const finished = async (id) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    const job = layer.getJob(admin, id);
    if (job.status === "finished") return job;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw Error("同步任务未完成");
};
try {
  const options = layer.options(admin).targets;
  assert.equal(options.length, 2);
  const shared = options.find((target) => target.providerId === "sea_wms");
  const russian = options.find((target) => target.providerId === "yunwms_ru");
  assert.equal(shared.warehouseNames.length, 3);
  assert.equal(layer.options(limited).targets.length, 0);
  await assert.rejects(layer.preview(limited, { targetIds: [shared.id], skus: ["A"] }), { statusCode: 403 });
  await assert.rejects(layer.preview(admin, { targetIds: [shared.id], skus: ["OUTSIDE"] }), { statusCode: 403 });
  const preview = await layer.preview(admin, { targetIds: [shared.id, shared.id, russian.id], skus: ["A", "B", "MISSING", "DUP"] });
  const field = (result, target, sku, key) => result.rows.find((row) => row.targetId === target.id && row.sku === sku).fields.find((row) => row.field === key);
  assert.equal(preview.rows.length, 8);
  assert.equal(field(preview, shared, "A", "width").status, "missing_source");
  assert.equal(field(preview, shared, "A", "height").status, "unchanged");
  assert.equal(field(preview, shared, "MISSING", "length").status, "missing_target");
  assert.equal(field(preview, shared, "DUP", "length").status, "conflict");
  assert.equal(field(preview, russian, "B", "weight").status, "locked");
  assert.equal(field(preview, russian, "A", "image").status, "unsupported");
  assert.equal(payloads.length, 0);
  assert.throws(() => layer.enqueue(limited, { previewId: preview.id, key: "shared" }), { statusCode: 403 });

  const job = layer.enqueue(admin, { previewId: preview.id, key: "shared" });
  assert.equal(layer.enqueue(admin, { previewId: preview.id, key: "shared" }).id, job.id);
  assert.equal(layer.enqueue(admin, { previewId: preview.id, key: "retry-same-preview" }).id, job.id);
  const done = await finished(job.id);
  const updatedSea = payloads.find((body) => body.goodsSkuId === "11");
  assert.deepEqual(Object.keys(updatedSea).filter((key) => key !== "requestTimestamp").sort(), ["goodsName", "goodsSkuId", "goodsSkuOuterId", "length", "logoUrl", "weight"]);
  assert.equal(sea[0].purchasePrice, 7);
  assert.equal(sea[0].productPrice, 10);
  assert.equal(sea[0].width, 2);
  assert.equal(sea[0].goodsName, "仓库商品 A");
  assert.equal(payloads.filter((body) => body.goodsSkuId === "11").length, 1);
  assert.equal(field(done, shared, "A", "image").status, "verified");
  assert.equal(field(done, shared, "B", "length").status, "failed");
  const asset = await fetch("http://127.0.0.1:" + assetsServer.address().port + new URL(updatedSea.logoUrl).pathname);
  assert.equal(asset.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()), signature);
  assert.equal(images.sourceKey("https://files.jiandaoyun.com/asset?token=new"), images.sourceKey(productA.imageUrl));
  assert.equal(images.sourceKey("https://files.jiandaoyun.com.example.test/asset"), "");
  const updatedYun = payloads.find((body) => body.product_sku === "A");
  assert.equal(updatedYun.verify, 0);
  assert.equal(updatedYun.product_declared_value, "10");
  assert.equal(updatedYun.product_width, 2);
  assert.equal(field(done, russian, "A", "weight").status, "verified");
  assert.equal(audits, 1);
  assert.ok(!JSON.stringify([...stored.values()]).includes("secret-image-source"));

  productA.packageLengthCm = 8;
  const stale = await layer.preview(admin, { targetIds: [shared.id], skus: ["A"] });
  productA.packageLengthCm = 9;
  const before = payloads.length;
  const secondJob = layer.enqueue(admin, { previewId: stale.id, key: "stale" });
  assert.equal(field(await finished(secondJob.id), shared, "A", "length").status, "stale");
  assert.equal(payloads.length, before);
  assert.throws(() => layer.enqueue(admin, { previewId: stale.id, key: "shared" }), { statusCode: 409 });

  productA.grossWeightG = 900;
  const conflicting = await layer.preview(admin, { targetIds: [shared.id], skus: ["A"] });
  assert.match(field(conflicting, shared, "A", "weight").reason, /不一致/);
  console.log("catalog creation dates, shared WMS scope, attributes, image delivery, revalidation and verified writes passed");
} finally {
  await Promise.all([wmsServer, assetsServer].map((server) => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  })));
  rmSync(directory, { recursive: true, force: true });
}
