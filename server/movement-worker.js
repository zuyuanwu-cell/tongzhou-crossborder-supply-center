import { parentPort, workerData } from "node:worker_threads";
import { buildMovementDiagnostics, buildMovementPayload, movementCalendar } from "./movement-analytics.js";

const { products, warehouse, orders, connections, options } = workerData;
parentPort.on("message", (batch) => {
  if (batch) {
    for (const row of batch) orders.orders.push(row);
    parentPort.postMessage("next");
    return;
  }
  // Classification and diagnostics consume the same order array in the same order.
  if (options.todayKey) {
    const calendar = movementCalendar(options.todayKey, options.timezone);
    options.orderDays = orders.orders.map(row => calendar.dayOf(row.shippedAt || row.createdAt));
  }
  const payload = buildMovementPayload(products, warehouse, orders, options);
  const diagnostics = buildMovementDiagnostics(products, warehouse, orders, connections, options);
  parentPort.postMessage({ payload, diagnostics, reviewGroups: options.reviewGroups && Array.from(options.reviewGroups.values()) });
  parentPort.close();
});
