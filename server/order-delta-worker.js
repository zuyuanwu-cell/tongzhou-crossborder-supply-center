import { workerData, parentPort } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { orderKey } from "./inventory-ledger-db.js";
import { storageUrl } from "./storage-projection.js";
import { connect } from "./storage-postgres.js";
import { contentDigest } from "./snapshot-version.js";

const { snapshotPath, dbPath } = workerData;
const { orders } = JSON.parse(readFileSync(snapshotPath, "utf8"));
if (!Array.isArray(orders)) throw Error("Missing order snapshot");
const version = contentDigest(orders);
const index = new Map();
orders.forEach((row, i) => index.set(orderKey(row, i), i));
const remove = [];
const client = await connect(storageUrl("ledger", dbPath), "order-comparison");
try {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await client.query("DECLARE order_compare NO SCROLL CURSOR FOR SELECT order_key,payload_json,line_id FROM warehouse_orders");
  for (;;) {
    const { rows } = await client.query({ text:"FETCH 1000 FROM order_compare", rowMode:"array" });
    if (!rows.length) break;
    for (const [key, payload, lineId] of rows) {
      const i = index.get(key);
      if (i === undefined) { remove.push(key); continue; }
      const row = orders[i];
      const line = [row?.lineId, row?.orderItemId, i].map(v=>String(v ?? "").trim()).find(Boolean);
      if (line === lineId && JSON.stringify(row || {}) === payload) index.delete(key);
    }
  }
  await client.query("COMMIT");
} finally { await client.end(); }
const positions = [...index.values()];
parentPort.postMessage({ version, positions, rows:positions.map(i=>orders[i]), remove });
