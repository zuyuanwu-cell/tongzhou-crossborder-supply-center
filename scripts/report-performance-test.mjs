import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { brotliDecompressSync, gunzipSync, gzipSync } from "node:zlib";
import { createViewEncoder } from "../server/http-response.js";
import { movementPage, movementExport } from "../shared/movement-page.js";

const items = Array.from({ length: 12000 }, (_, i) => ({
  id: String(i), sku: "SKU-" + i, name: "货品 " + i, country: i % 2 ? "越南" : "印尼",
  status: i % 3 ? "健康" : "缺货", sales90: (i * 53) % 137, availableQty: i % 10,
}));
const payload = { items };
const encoder = createViewEncoder({ maxEntries: 2 });
function encode(tag, value, encoding, target = encoder) {
  return new Promise((resolve, reject) => {
    target.encode(tag, value, encoding, (err, result) => err ? reject(err) : resolve(result));
  });
}
const batch = await Promise.all(Array.from({length: 12}, () => encode("north", payload, "br")));
assert.equal(encoder.stats().encoded, 1);
assert.equal(encoder.stats().joined, 11);
assert.equal(encoder.stats().pending, 0);
assert.ok(batch.every(result => result.body === batch[0].body));
const raw = Buffer.from(JSON.stringify(payload));
assert.deepEqual(brotliDecompressSync(batch[0].body), raw);
assert.equal((await encode("north", payload, "br")).body, batch[0].body);
assert.equal(encoder.stats().hits, 1);
assert.deepEqual(gunzipSync((await encode("north", payload, "gzip")).body), raw);
const south = { items: items.slice(0, 100) };
assert.deepEqual(JSON.parse(brotliDecompressSync((await encode("south", south, "br")).body)), south);
assert.equal(encoder.stats().entries, 2);
assert.notEqual((await encode("north", payload, "br")).body, batch[0].body);
const tiny = createViewEncoder({maxBytes: 100});
assert.deepEqual((await encode("identity", south, "", tiny)).body, Buffer.from(JSON.stringify(south)));
assert.equal(tiny.stats().bytes, 0);
const circular = {};
circular.self = circular;
await assert.rejects(encode("bad", circular, "br"), /circular/i);
assert.equal(encoder.stats().pending, 0);
console.log("12 concurrent reads, one encoding, 11 joined. Encoding, scope, errors and eviction passed.");

// Compare alternating warm filters to independent snapshots, including full exports.
const queries = [
  { country: "印尼", page: "2" },
  { keyword: " sKu-1 ", sortKey: "availableQty", sortDirection: "asc" },
  { status: "缺货", riskOnly: "1", page: "3" },
  { keyword: "越南", sortKey: "sku" },
];
for (const query of [...queries, ...queries, ...items.slice(0, 8).map(i => ({keyword: i.sku})), ...queries]) {
  assert.deepEqual(movementPage(payload, query), movementPage({items}, query));
  assert.deepEqual(movementExport(payload, query), movementExport({items}, query));
}
assert.equal(movementPage(south, queries[0]).pagination.total, 50);
function benchmark(page) {
  for (const query of queries) page(payload, query);
  const samples = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    for (let j = 0; j < 100; j++) page(payload, queries[j % queries.length]);
    samples.push(performance.now() - start);
  }
  return samples.sort((a, b) => a - b)[2].toFixed(2);
}

// Optional comparison with a trusted local build of the previous revision.
function initialBytes(root) {
  const index = readFileSync(resolve(root, "dist/index.html"), "utf8");
  const urls = new Set(Array.from(index.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g), m => m[1]));
  assert.ok(urls.size);
  return [...urls].reduce((sum, file) => sum + gzipSync(readFileSync(resolve(root, "dist/assets", file))).length, 0);
}
if (process.argv[2]) {
  const baseline = process.argv[2];
  const previous = await import(pathToFileURL(resolve(baseline, "shared/movement-page.js")));
  for (const query of queries) {
    assert.deepEqual(movementPage(payload, query), previous.movementPage(payload, query));
    assert.deepEqual(movementExport(payload, query), previous.movementExport(payload, query));
  }
  console.log("Initial JS+CSS gzip bytes (baseline, candidate)", initialBytes(baseline), initialBytes("."));
  console.log("Baseline: median ms per 100 warm switches", benchmark(previous.movementPage));
}
console.log("12,000 items: median ms per 100 warm switches", benchmark(movementPage));
