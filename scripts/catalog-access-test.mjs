import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCatalogShareStore } from "../server/catalog-share.js";
import { createWmsProductImages } from "../server/wms-product-images.js";
import { imageDimensions } from "../server/raster-thumbnail.js";
import { Resvg } from "@resvg/resvg-js";

const directory = mkdtempSync(join(tmpdir(), "tongzhou-catalog-access-"));
const baseCatalog = [
  { id: "1", sku: "DEMO-1", channel: "分销", name: "Test product 1", country: "ID", brand: "Test brand", specification: "300ml",
    imageUrl: "https://files.jiandaoyun.com/example-one.png", distributionPrice: 15000, distributionCurrency: "IDR", directPrice: 12, distributionCost: 10,
    stockQty: 50, warehouseBreakdown: [{ warehouseName: "internal" }], raw: { restricted: true }, qualificationImageUrl: "https://files.jiandaoyun.com/private-test.png" },
  { id: "2", sku: "DEMO-2", channel: "分销", name: "Test product 2", country: "MY",
    imageUrl: "https://files.jiandaoyun.com/example-two.png?token=test&" + new URLSearchParams({ e: String(Math.floor(Date.now() / 1000) + 3600) }), distributionPrice: 8, distributionCurrency: "MYR" },
  { id: "3", sku: "INTERNAL-3", channel: "直营", name: "Internal-only", country: "MY", imageUrl: "https://files.jiandaoyun.com/example-three.png?token=expired&e=100" },
];

let child;
try {
  let now = 1_000_000_000;
  const file = join(directory, "store.sqlite");
  const storeOptions = { path: file, origin: "https://gyl.example.test", secret: "test-auth-secret", now: () => now };
  const store = await createCatalogShareStore(storeOptions);
  const { url, link } = store.create({ all: true, skus: [], showPrice: false, label: "Expiry boundary" }, "Test admin", baseCatalog);
  const fragment = new URL(url).hash.slice(1);
  assert(!readFileSync(file).includes(fragment));
  const session = store.exchange(link.id, fragment, "127.0.0.1");
  assert(session && store.authorize(link.id, session.value).keys.size === 2);
  const restarted = await createCatalogShareStore(storeOptions);
  assert(restarted.authorize(link.id, session.value));
  now += 24 * 3600_000 - 1;
  assert(restarted.authorize(link.id, session.value));
  now++;
  assert.equal(restarted.authorize(link.id, session.value), null);
  assert.equal(restarted.exchange(link.id, fragment, "127.0.0.1"), null);

  const media = createWmsProductImages({ directory: join(directory, "media-test"), publicOrigin: storeOptions.origin,
    secret: storeOptions.secret, fetchImage: async () => new Response(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) });
  const target = baseCatalog[0].imageUrl;
  const response = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end() {} };
  assert.equal(await media.servePrivate({ method: "HEAD" }, response, target, () => false), false);
  assert.equal(await media.servePrivate({ method: "HEAD" }, response, target, () => true), true);
  assert.equal(response.status, 200);
  assert.equal(response.headers["Cache-Control"], "private, no-store");
  assert.equal(await media.servePrivate({ method: "HEAD" }, response, "https://example.test/file", () => true), false);

  const sampleImage = new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="teal"/></svg>').render().asPng();
  const thumbDirectory = join(directory, "media-thumbnails");
  const thumbMedia = createWmsProductImages({ directory: thumbDirectory, publicOrigin: storeOptions.origin, secret: storeOptions.secret,
    fetchImage: async () => new Response(sampleImage) });
  let checks = 0;
  assert.equal(await thumbMedia.servePrivate({ method: "HEAD" }, response, target, () => ++checks === 1, { thumbnail: true }), false);
  assert.equal(await thumbMedia.servePrivate({ method: "HEAD" }, response, target, () => true, { thumbnail: true }), true);
  assert(Number(response.headers["Content-Length"]) < sampleImage.length / 5);
  const preview = readFileSync(join(thumbDirectory, thumbMedia.sourceKey(target) + ".png.preview-384.png"));
  assert.deepEqual(imageDimensions(preview), { extension: "png", width: 384, height: 288 });

  const available = createServer();
  available.listen(0, "127.0.0.1");
  await once(available, "listening");
  const port = available.address().port;
  await new Promise(resolve => available.close(resolve));
  const base = "http://127.0.0.1:" + port;
  writeFileSync(join(directory, "products.json"), JSON.stringify({ source: "jiandaoyun", counts: {}, productBase: [], catalog: baseCatalog }));

  let logs = "";
  child = spawn(process.execPath, ["server/server.js"], {
    env: { ...process.env, API_PORT: String(port), SKIP_ENV_FILE: "true", CACHE_DIR: directory, AUTO_SYNC_INTERVAL_MS: "0",
      PERFORMANCE_FX_AUTO_SYNC: "false", AUTH_SESSION_SECRET: "catalog-qa-local-secret", NODE_ENV: "development" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", chunk => { logs += chunk; });
  child.stderr.on("data", chunk => { logs += chunk; });
  const request = (path, { method = "GET", body, token, cookie, headers = {} } = {}) => fetch(base + path, {
    method, headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: "Bearer " + token } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const read = async (route, options, expected = 200) => {
    const response = await request(route, options);
    const value = await response.json();
    assert.equal(response.status, expected, route + " " + (value.message || value.code || ""));
    return [value, response];
  };
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { ready = (await request("/api/health")).ok; } catch {}
    if (ready || child.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert(ready, logs);
  const [health] = await read("/api/health");
  assert.deepEqual(health, { ok: true });
  for (const route of ["/api/products", "/api/products?mode=detail", "/api/quick-nav", "/api/qualifications", "/api/catalog-images/" + "a".repeat(32), "/api/admin/catalog-shares"]) {
    const [, response] = await read(route, {}, 401);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  const [guest] = await read("/api/me");
  assert.deepEqual(guest.user.permissions, []);
  const [setup] = await read("/api/setup/admin", { method: "POST", body: { username: "catalog-admin", displayName: "QA administrator", password: "catalog-admin-local-test-42" } }, 201);
  const token = setup.token;
  assert(token);
  const [adminProducts] = await read("/api/products?mode=detail", { token });
  const first = adminProducts.catalog.find(item => item.sku === "DEMO-1");
  assert(first.imageUrl.startsWith("/api/catalog-images/"));
  await read(first.imageUrl, {}, 401);
  const signed = adminProducts.catalog.find(item => item.sku === "DEMO-2");
  assert.equal(signed.imageUrl, baseCatalog[1].imageUrl);
  assert(adminProducts.catalog.find(item => item.sku === "INTERNAL-3").imageUrl.startsWith("/api/catalog-images/"));
  await read("/api/products", { token: "expired-or-invalid" }, 401);
  const [viewer] = await read("/api/users", { method: "POST", token, body: { username: "formal-distributor", password: "distributor-test-password", displayName: "Distributor", role: "distributor" } }, 202);
  assert(viewer.user || viewer.users);
  const [signedIn] = await read("/api/login", { method: "POST", body: { username: "formal-distributor", password: "distributor-test-password" } });
  await read("/api/admin/catalog-shares", { token: signedIn.token }, 403);
  const [dist] = await read("/api/products", { token: signedIn.token });
  assert(dist.catalog.length && dist.catalog.every(item => item.channel === "分销"));

  async function create(all, showPrice, skus = []) {
    const [result, response] = await read("/api/admin/catalog-shares", { method: "POST", token, body: { all, showPrice, skus, label: "Local QA" } }, 201);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const url = new URL(result.url);
    assert.equal(url.origin, "https://gyl.tongzhoukuajing.com");
    return { id: result.link.id, shareToken: url.hash.slice(1), path: "/api/catalog-share/" + result.link.id + "/" };
  }
  const selected = await create(false, false, ["DEMO-1"]);
  const all = await create(true, true);
  await read(selected.path + "products", {}, 404);
  const [, exchangeResponse] = await read(selected.path + "session", { method: "POST", body: { token: selected.shareToken } });
  const selectedSetCookie = exchangeResponse.headers.get("set-cookie");
  assert(selectedSetCookie.includes("HttpOnly") && selectedSetCookie.includes("SameSite=Strict") && selectedSetCookie.includes("Path=" + selected.path));
  const cookie = selectedSetCookie.split(";")[0];
  const [shared] = await read(selected.path + "products", { cookie });
  assert.deepEqual(shared.products.map(item => item.sku), ["DEMO-1"]);
  const restricted = ["distributionPrice", "distributionCurrency", "distributionCost", "stockQty", "warehouseBreakdown", "raw", "directPrice", "qualificationImageUrl"];
  for (const key of restricted) assert(!(key in shared.products[0]), key);
  assert(shared.products[0].imageUrl.startsWith(selected.path));
  await read(shared.products[0].imageUrl, {}, 404);
  await read(all.path + "products", { cookie }, 404);
  await read("/api/products", { cookie }, 401);
  await read(selected.path + "session", { method: "POST", body: { token: all.shareToken } }, 404);
  const [, forwarded] = await read(selected.path + "session", { method: "POST", body: { token: selected.shareToken } });
  assert(forwarded.headers.get("set-cookie").includes("HttpOnly"));
  const [, allExchange] = await read(all.path + "session", { method: "POST", body: { token: all.shareToken } });
  const [priced] = await read(all.path + "products", { cookie: allExchange.headers.get("set-cookie").split(";")[0] });
  assert.deepEqual(priced.products.map(item => item.sku), ["DEMO-1", "DEMO-2"]);
  assert.equal(priced.products[0].distributionPrice, 15000);
  assert.equal(priced.products[0].distributionCurrency, "IDR");
  assert(priced.products[1].imageUrl.startsWith(all.path + "images/"));
  assert(!JSON.stringify(priced).includes("files.jiandaoyun.com"));
  assert(!("distributionCost" in priced.products[0]));
  await read("/api/admin/catalog-shares/" + selected.id, { method: "DELETE", token });
  await read(selected.path + "products", { cookie }, 404);
  await read(shared.products[0].imageUrl, { cookie }, 404);
  const [history] = await read("/api/admin/catalog-shares", { token });
  assert.equal(history.links.find(item => item.id === selected.id).opens, 2);
  assert(!JSON.stringify(history).includes(selected.shareToken));
  for (let index = 0; index < 8; index++) {
    await read("/api/login", { method: "POST", body: { username: "catalog-rate-test", password: "wrong-example-password" } }, 401);
  }
  const [, limited] = await read("/api/login", { method: "POST", body: { username: "catalog-rate-test", password: "wrong-example-password" } }, 429);
  assert(Number(limited.headers.get("retry-after")) > 0);
  console.log("Catalog access, private media, 24-hour sharing, price boundaries, share forwarding, revocation, role and rate-limit checks passed.");
} finally {
  if (child && child.exitCode === null && child.signalCode === null) {
    const closed = once(child, "close");
    child.kill();
    await closed;
  }
  rmSync(directory, { recursive: true, force: true });
}
