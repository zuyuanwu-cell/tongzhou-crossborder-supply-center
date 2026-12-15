import { parentPort, workerData } from "node:worker_threads";
import { buildMovementDiagnostics, buildMovementPayload } from "./movement-analytics.js";

const { products, warehouse, orders, connections, options } = workerData;
parentPort.on("message", (batch) => {
  if (batch) {
    for (const row of batch) orders.orders.push(row);
    parentPort.postMessage("next");
    return;
  }
  const payload = buildMovementPayload(products, warehouse, orders, options);
  const diagnostics = buildMovementDiagnostics(products, warehouse, orders, connections, options);
  parentPort.postMessage({ payload, diagnostics, reviewGroups: options.reviewGroups && Array.from(options.reviewGroups.values()) });
  parentPort.close();
});
