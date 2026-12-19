// Preloaded only by the isolated acceptance server. Intercept its two adapter
// imports so tests can revoke access while an upstream response is pending.
import { registerHooks } from "node:module";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

if (process.env.SKIP_ENV_FILE !== "true" || !process.env.CACHE_DIR)
  throw new Error("Isolated server required");
const adapter = new URL("../../server/wms-adapters.js", import.meta.url).href;
const server = new URL("../../server/server.js", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === server && specifier === "./wms-adapters.js")
      return { shortCircuit: true, url: adapter + "?paused" };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url !== adapter + "?paused") return next(url, context);
    return {
      shortCircuit: true,
      format: "module",
      source: `
     export * from "${adapter}";
     import { response } from "${import.meta.url}";
     export const syncWarehouseOrdersRange = connection => response("orders",connection);
     export const syncWarehouseConnection = connection => response("inventory",connection);
   `,
    };
  },
});
export async function response(type, { id }) {
  const path = join(process.env.CACHE_DIR, type);
  appendFileSync(path + ".calls", id + "\n");
  for (let i = 0; i < 500; i++) {
    if (existsSync(path + ".release"))
      return { warehouseId: id, ok: true, orders: [], inventory: [], products: [], orderApiComplete: true };
    await wait(20);
  }
  throw new Error("Fixture was not released");
}
