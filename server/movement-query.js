import { Worker } from "node:worker_threads";

// Send only fields used by risk metrics, review samples and diagnostic fallbacks.
// The HTTP process has already applied the account's order scope.
function riskOrder(row) {
  const { id, name, sku, quantity, country, warehouseId, warehouseName, providerId, hasCredentials, shippedAt, createdAt } = row;
  const order = { id, name, sku, quantity, country, warehouseId, warehouseName, providerId, hasCredentials, shippedAt, createdAt };
  // Order identifiers and product descriptions are only displayed in missing-SKU samples.
  if (typeof sku !== "string" || !sku.trim()) {
    const { orderId, orderNo, productName, goodsSkuId, status } = row;
    return { ...order, orderId, orderNo, productName, goodsSkuId, status };
  }
  return order;
}

// Workers request at most one extra batch while processing the current one.
export function runMovementQuery({ products, warehouse, orders, connections, options }) {
  const rows = orders.orders || [];
  let offset = 0;
  return batchWorker("./movement-worker.js", { products, warehouse, orders: { ...orders, orders: [] }, connections, options }, () => {
    const batch = offset < rows.length ? rows.slice(offset, offset + 2000).map(riskOrder) : null;
    offset += 2000;
    return batch;
  });
}

export function runComparisonQuery(input, batches) {
  return batchWorker("./comparison-worker.js", input, () => batches.next().value ?? null);
}

function batchWorker(file, workerData, next) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(file, import.meta.url), {
      workerData,
      execArgv: process.execArgv.filter((flag) => !flag.startsWith("--input-type")),
    });
    function sendBatch() {
      try {
        worker.postMessage(next());
      } catch (error) {
        void worker.terminate();
        reject(error);
      }
    }
    worker.once("error", reject);
    worker.once("exit", (code) => {
      reject(new Error(`库存分析线程已退出 (${code})`));
    });
    worker.on("message", (result) => {
      if (result === "next") sendBatch();
      else resolve(result);
    });
    sendBatch();
  });
}
