import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";

const requests = new AsyncLocalStorage();
// Never log user-supplied paths, IDs, query strings, credentials or request bodies.
const groups = new Set(["health","login","login-audit","action-log","inventory-ledger","inventory-value",
  "overseas-inventory-reconciliation","movement-history","movement-comparison","movement","inventory",
  "orders","order-analysis","dashboard","performance-analytics","shop-daily-report","collector-center",
  "collector","stockup","collaboration","business-chain","hermes","agent","miaoshou","shops","me"]);
const rounded = x => Math.round(x * 10) / 10;

export function observeApi(req, res, next, emit = console.info) {
  if (!req.url.startsWith("/api/")) return next();
  const category = req.url.slice(5).split(/[/?#]/, 1)[0];
  const route = groups.has(category) ? category : "other";
  const started = performance.now();
  const state = { queries:0, dbMs:0, writes:0, journalMs:0, mark:(phase, ms) => res.timing?.mark(phase, ms) };
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    state.mark = null;
    const ms = performance.now() - started;
    emit("[api-latency]", JSON.stringify({ at:new Date().toISOString(), route, method:req.method,
      status:res.writableFinished ? res.statusCode : 499, ms:rounded(ms), queries:state.queries,
      dbMs:rounded(state.dbMs), writes:state.writes, journalMs:rounded(state.journalMs) }));
  }
  res.once("finish", finish);
  res.once("close", finish);
  return requests.run(state, next);
}

export function timeStorage(kind, name, start) {
  const ms = performance.now() - start;
  const state = requests.getStore();
  if (state) {
    if (kind === "read") { state.queries++; state.dbMs += ms; if (state.queries <= 12) state.mark?.("read_" + name, ms); }
    if (kind === "journal") { state.writes++; state.journalMs += ms; if (state.writes <= 12) state.mark?.("journal_" + name, ms); }
  }
  if (ms >= 500) console.warn("[storage-latency]", JSON.stringify({ at:new Date().toISOString(), kind, name, ms:rounded(ms) }));
}

export function monitorLoop() {
  let then = performance.now();
  return setInterval(() => {
    const now = performance.now();
    const delay = now - then - 1000;
    then = now;
    if (delay >= 500) console.warn("[loop-delay]", JSON.stringify({ at:new Date().toISOString(), ms:rounded(delay) }));
  }, 1000).unref();
}
