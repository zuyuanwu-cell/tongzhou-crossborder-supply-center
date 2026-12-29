import { parentPort, workerData } from "node:worker_threads";
import { buildMovementComparison } from "./movement-comparison.js";

const { input, scopes } = workerData;
const warehouses = new Set(scopes.warehouseIds);
const countries = new Set(scopes.countries);
const skus = new Set(scopes.skus);
const orders = [];
parentPort.on("message", (batch) => {
  if (batch === null) {
    parentPort.postMessage(buildMovementComparison({ ...input, orders }));
    parentPort.close();
    return;
  }
  for (const json of batch) {
    let row;
    try {
      row = JSON.parse(json);
    } catch {
      continue;
    }
    if (warehouses.size && !warehouses.has(String(row.warehouseId || ""))) continue;
    if (countries.size && !countries.has(String(row.country || "").trim())) continue;
    if (
      skus.size &&
      ![row.sku, row.skuNo, row.countrySku].some((value) =>
        skus.has(
          String(value || "")
            .trim()
            .toUpperCase(),
        ),
      )
    )
      continue;
    const { warehouseId, warehouseName, sku, shippedAt, createdAt, quantity } = row;
    orders.push({ warehouseId, warehouseName, sku, shippedAt, createdAt, quantity });
  }
  parentPort.postMessage("next");
});
