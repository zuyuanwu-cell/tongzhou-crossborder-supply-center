import { createHash } from "node:crypto";
import { serialize, deserialize } from "node:v8";
import { Worker } from "node:worker_threads";

export function createPerformanceAnalyticsQueryService({ timeoutMs = 120_000 } = {}) {
  let active = null;
  let initializing = null;
  let sequence = 0;

  function invalidateTarget(target, error) {
    if (target.closed) return;
    target.closed = true;
    if (active === target) active = null;
    if (initializing === target) initializing = null;
    target.ready.reject(error);
    for (const pending of target.pending.values()) pending.reject(error);
    target.pending.clear();
    target.refreshing?.reject(error);
    target.refreshing = null;
  }

  function terminate(target, error) {
    invalidateTarget(target, error);
    return target.worker.terminate().catch(() => {});
  }

  function exchange(target, label) {
    let timer;
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
      resolve = (value) => { clearTimeout(timer); resolvePromise(value); };
      reject = (error) => { clearTimeout(timer); rejectPromise(error); };
      timer = setTimeout(() => {
        void terminate(target, new Error(label + "超时"));
      }, timeoutMs);
      timer.unref?.();
    });
    return { promise, resolve, reject };
  }

  function createTarget(input) {
    const worker = new Worker(new URL("./performance-query-worker.js", import.meta.url), {
      execArgv: process.execArgv.filter((argument) => !argument.startsWith("--input-type")),
    });
    const target = {
      worker,
      dataVersion: input.dataVersion,
      pending: new Map(),
      partitioned: Boolean(input.partitionDir),
      refreshing: null,
      closed: false,
    };
    target.ready = exchange(target, "经营分析快照读取");
    worker.on("message", (message = {}) => {
      if (target.closed) return;
      if (message.type === "ready") {
        target.ready.resolve(target);
        return;
      }
      if (message.type === "initialization-error") {
        target.ready.reject(new Error(message.message || "经营分析快照读取失败"));
        return;
      }
      if (message.type === "refreshed" || message.type === "refresh-error") {
        const refreshing = target.refreshing;
        target.refreshing = null;
        if (!refreshing) return;
        if (message.type === "refreshed" && message.dataVersion === refreshing.dataVersion) {
          target.dataVersion = message.dataVersion;
          refreshing.resolve(target);
        } else {
          refreshing.reject(new Error(message.message || "经营分析分区刷新失败或版本不一致"));
        }
        return;
      }
      const pending = target.pending.get(message.id);
      if (!pending) return;
      target.pending.delete(message.id);
      if (message.type === "error" || message.dataVersion !== pending.dataVersion) {
        pending.reject(new Error(message.message || "经营贡献筛选版本不一致"));
      } else {
        pending.resolve(message);
      }
    });
    worker.once("error", (error) => invalidateTarget(target, error));
    worker.once("exit", (code) => invalidateTarget(target, new Error("经营贡献筛选线程已退出，状态码 " + code)));
    try {
      worker.postMessage({
        type: "initialize",
        dataVersion: input.dataVersion,
        facts: Array.isArray(input.materializedFacts) ? input.materializedFacts : undefined,
        cachePath: input.cachePath || "",
        partitionDir: input.partitionDir || "",
        exchangeRates: input.exchangeRates || [],
        packagingFeeRules: input.packagingFeeRules || [],
      });
    } catch (error) {
      void terminate(target, error);
    }
    return target;
  }

  async function refresh(target, input) {
    const entry = { ...exchange(target, "经营分析分区刷新"), dataVersion: input.dataVersion };
    target.refreshing = entry;
    try {
      target.worker.postMessage({
        type: "refresh",
        dataVersion: input.dataVersion,
        partitionDir: input.partitionDir,
        exchangeRates: input.exchangeRates || [],
        packagingFeeRules: input.packagingFeeRules || [],
      });
    } catch (error) {
      void terminate(target, error);
    }
    return entry.promise;
  }

  async function ensure(input, expectedGeneration) {
    if (generation !== expectedGeneration) throw new Error("经营贡献筛选服务正在重新加载");
    if (active?.dataVersion === input.dataVersion) return active;
    if (active?.partitioned && input.partitionDir) {
      try {
        return await refresh(active, input);
      } catch {
        if (generation !== expectedGeneration) throw new Error("经营贡献筛选服务正在重新加载");
      }
    }
    const target = createTarget(input);
    initializing = target;
    try {
      await target.ready.promise;
      if (generation !== expectedGeneration || target.closed) throw new Error("经营贡献筛选服务正在重新加载");
      const previous = active;
      active = target;
      initializing = null;
      if (previous && previous !== target) void terminate(previous, new Error("经营贡献筛选快照已更新"));
      return target;
    } catch (error) {
      await terminate(target, error);
      throw error;
    }
  }

  // Only the worker computation is shared. Projection, actor-specific options and
  // exports remain outside this service. Never retain finished results here.
  const inFlight = new Map();
  let queue = Promise.resolve();
  let generation = 0;
  let joined = 0;
  async function query(input) {
    const message = {
      filters: input.filters || {},
      scopes: input.scopes || {},
      limits: input.limits || {},
      queryType: input.queryType || "performance",
      onlyRussia: input.onlyRussia !== false,
      scope: input.scope || "",
      params: input.params || {},
    };
    const key = createHash("sha256").update(serialize([input.dataVersion, message])).digest("hex");
    const pending = inFlight.get(key);
    if (pending) {
      joined++;
      return deserialize(serialize(await pending));
    }

    // One synchronous worker. Serialize version transitions with queries so a
    // partition refresh cannot replace the facts of an outstanding request.
    const epoch = generation;
    const task = queue.then(async () => {
      if (generation !== epoch) throw new Error("经营贡献筛选服务已关闭");
      const target = await ensure(input, epoch);
      if (generation !== epoch || target.closed) throw new Error("经营贡献筛选服务已关闭");
      const id = ++sequence;
      const pending = { ...exchange(target, "经营贡献查询"), dataVersion: input.dataVersion };
      target.pending.set(id, pending);
      try {
        target.worker.postMessage({ type: "query", id, ...message });
      } catch (error) {
        target.pending.delete(id);
        pending.reject(error);
      }
      return pending.promise;
    }).finally(() => {
      if (inFlight.get(key) === task) inFlight.delete(key);
    });
    inFlight.set(key, task);
    queue = task.then(() => {}, () => {});
    return task;
  }

  function stats() {
    return { dispatched: sequence, joined, pending: inFlight.size };
  }

  // Drain admitted reads. New reads cannot join a pre-refresh computation,
  // even when a directory edit leaves the facts version unchanged.
  function invalidate() {
    inFlight.clear();
    queue = queue.then(async () => {
      const previous = active;
      active = null;
      if (previous) await previous.worker.terminate().catch(() => {});
    });
    return queue;
  }

  async function close() {
    generation++;
    inFlight.clear();
    const targets = [...new Set([active, initializing].filter(Boolean))];
    active = null;
    initializing = null;
    await Promise.all(targets.map((target) => terminate(target, new Error("经营贡献筛选服务已关闭"))));
  }

  return { query, close, stats, invalidate };
}
