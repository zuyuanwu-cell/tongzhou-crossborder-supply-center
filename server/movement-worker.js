import { parentPort, workerData } from "node:worker_threads";
import { createMovementDiagnosticsAccumulator, createMovementPayloadAccumulator, movementCalendar } from "./movement-analytics.js";

const { products, warehouse, orders, connections, options } = workerData;
const risk = createMovementPayloadAccumulator(products, warehouse, orders, options);
const diagnostic = createMovementDiagnosticsAccumulator(products, warehouse, orders, connections, options);
const calendar = options.todayKey ? movementCalendar(options.todayKey, options.timezone) : null;
parentPort.on("message", (batch) => {
  if (batch !== null) {
    // Allow one batch of read-ahead. Both consumers see the same business day
    // and input order, and neither retains the batch after this callback.
    parentPort.postMessage("next");
    for (const row of batch) {
      const day = calendar?.dayOf(row.shippedAt || row.createdAt);
      risk.add(row, day);
      diagnostic.add(row, day);
    }
    return;
  }
  parentPort.postMessage({
    payload: risk.finish(),
    diagnostics: diagnostic.finish(),
    reviewGroups: options.reviewGroups && Array.from(options.reviewGroups.values()),
  });
  parentPort.close();
});
