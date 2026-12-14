import { Worker } from "node:worker_threads";

const hasEvidence = (result) => (result?.published || result?.usingPreviousSuccessfulData ||
  (result?.ok && !result.skipped && result.orderApiComplete !== false && !result.orderApiReachedPageLimit));

export function movementOrderCoverage(payload, orders, connections) {
  const results = new Map((orders.results || []).map((item) => [item.warehouseId, item]));
  const idsWithSavedOrders = new Set((orders.orders || []).map((item) => item.warehouseId).filter(Boolean));
  const warehouseIds = new Set([...connections.map((row) => row.id), ...results.keys(), ...idsWithSavedOrders]);
  const warehouseCoverage = Object.fromEntries([...warehouseIds].map((id) => {
    const result = results.get(id);
    const usable = Boolean(orders.syncedAt && (hasEvidence(result) || idsWithSavedOrders.has(id)));
    const state = !usable ? "missing" : result?.ok && hasEvidence(result) && !result.backgroundRunning && !result.usingPreviousSuccessfulData ? "ready" : "cached";
    return [id, state];
  }));
  const items = payload.items.map((row) => {
    const ids = new Set([...(row.warehouseBreakdown || []), ...(row.salesWarehouseBreakdown || [])].map((part) => part.warehouseId).filter(Boolean));
    const states = [...ids].map((id) => warehouseCoverage[id] || "missing");
    const available = states.filter((state) => state !== "missing").length;
    const riskOrderCoverage = !available ? "missing" : available < states.length ? "partial" : states.includes("cached") ? "cached" : "ready";
    return riskOrderCoverage === "partial" || riskOrderCoverage === "missing"
      ? { ...row, riskOrderCoverage, status: "待核实", suggestion: "缺少仓库订单快照，可按仓查看覆盖情况。" }
      : { ...row, riskOrderCoverage };
  });
  return {
    ...payload, items, orderDataAvailable: Object.values(warehouseCoverage).some((state) => state !== "missing"),
    warehouseCoverage,
  };
}

function runWorker(input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./movement-risk-worker.js", import.meta.url), { workerData: input });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error("库存风险计算超时"));
    }, 30_000);
    worker.once("message", (payload) => { clearTimeout(timer); resolve(payload); });
    worker.once("error", (error) => { clearTimeout(timer); reject(error); });
    worker.once("exit", (code) => { clearTimeout(timer); reject(new Error(`库存风险计算进程结束 (${code})`)); });
  });
}

export function createMovementRiskCache({ build = runWorker, limit = 18, onError = console.error } = {}) {
  const entries = new Map();
  // The risk view and optional diagnostics share one background execution lane.
  let tail = Promise.resolve();
  return async function read(key, revision, input) {
    let entry = entries.get(key);
    if (!entry) {
      if (entries.size >= limit) {
        const oldestIdle = [...entries].find(([, value]) => !value.pending);
        if (!oldestIdle) {
          const error = new Error("库存风险正在准备，请稍后重试。");
          error.statusCode = 503;
          throw error;
        }
        entries.delete(oldestIdle[0]);
      }
      entry = { value: null, revision: null, pending: null, retryAt: 0 };
    }
    entries.delete(key);
    entries.set(key, entry);
    const current = () => entry.revision?.every((value, index) => value === revision[index]);
    if (!current() && !entry.pending && Date.now() >= entry.retryAt) {
      const rebuild = tail.then(() => build(input()));
      tail = rebuild.catch(() => {});
      entry.pending = rebuild.then((value) => {
        entry.value = value;
        entry.revision = revision;
        entry.retryAt = 0;
      }).catch((error) => {
        entry.retryAt = Date.now() + 5000;
        onError("[movement-risk]", error.message);
      }).finally(() => { entry.pending = null; });
    }
    if (!entry.value) await entry.pending;
    if (!entry.value) {
      const error = new Error("库存风险暂时读取失败，请重试。");
      error.statusCode = 503;
      throw error;
    }
    return { payload: entry.value, refreshing: Boolean(entry.pending), cached: !current() };
  };
}
