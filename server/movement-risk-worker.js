import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { buildMovementDiagnostics, buildMovementPayload } from "./movement-analytics.js";
import { excludeMovementWarehouses, scopeMovementSources } from "./movement-access.js";
import { movementOrderCoverage } from "./movement-risk-cache.js";
import { mergeWarehouseDataIntoProducts } from "./wms-adapters.js";
import { dateKeyInTimezone } from "./date-time.js";

const { orderCachePath, products, warehouse, connections, dataScopes, excludedWarehouseIds, options, diagnostics } = workerData;
let orders;
try {
  orders = JSON.parse(readFileSync(orderCachePath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  orders = { syncedAt: "", orders: [], results: [] };
}
const sources = excludeMovementWarehouses({ products, warehouse, orders, connections }, excludedWarehouseIds);
const scoped = scopeMovementSources(sources, { dataScopes });
const catalog = scoped.products.catalog.map((item) => ({
  ...item, stockQty: 0, lockedQty: 0, inTransitQty: 0, warehouseTotalQty: 0, warehouseBreakdown: [],
}));
const merged = mergeWarehouseDataIntoProducts({ ...scoped.products, catalog }, scoped.warehouse);
if (diagnostics) {
  parentPort.postMessage(buildMovementDiagnostics(merged, scoped.warehouse, scoped.orders, scoped.connections, options));
} else {
  const reviewGroups = options.includeReview ? new Map() : undefined;
  const optionsWithSyncDate = { ...options, reviewGroups, orderSyncDateKey: scoped.orders.syncedAt ? dateKeyInTimezone(scoped.orders.syncedAt, options.timezone) : "" };
  const payload = buildMovementPayload(merged, scoped.warehouse, scoped.orders, optionsWithSyncDate);
  parentPort.postMessage({ ...movementOrderCoverage(payload, scoped.orders, scoped.connections), reviewGroups });
}
