import { Worker } from "node:worker_threads";

// One batch in flight bounds cloning time on the API thread.
export function runMovementQuery({ products, warehouse, orders, connections, options }) {
  const rows = orders.orders || [];
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./movement-worker.js", import.meta.url), {
      workerData: { products, warehouse, orders: { ...orders, orders: [] }, connections, options },
      execArgv: process.execArgv.filter((flag) => !flag.startsWith("--input-type")),
    });
    let offset = 0;
    function sendBatch() {
      try {
        const batch = offset < rows.length ? rows.slice(offset, offset + 2000) : null;
        offset += 2000;
        worker.postMessage(batch);
      } catch (error) {
        void worker.terminate();
        reject(error);
      }
    }
    worker.once("error", reject);
    worker.once("exit", (code) => {
      if (code !== 0) reject(new Error(`库存风险计算中断 (${code})`));
    });
    worker.on("message", (result) => {
      if (result === "next") sendBatch();
      else resolve(result);
    });
    sendBatch();
  });
}
