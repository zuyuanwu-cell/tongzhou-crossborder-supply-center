import assert from "node:assert/strict";
import { collectWarehouseInventorySync, mergeScopedInventorySync } from "../server/warehouse-inventory-sync.js";

const output = await collectWarehouseInventorySync({
  connections: [{ id: "unconfigured" }, { id: "healthy" }],
  previousProducts: [{ warehouseId: "unconfigured", sku: "STALE-PRODUCT" }],
  previousInventory: [{ warehouseId: "unconfigured", sku: "STALE-INVENTORY", availableQty: 7 }],
  syncConnection: async (connection) => {
    if (connection.id === "unconfigured") throw new Error("explicit warehouse_code is required");
    return {
      warehouseId: connection.id,
      ok: true,
      skipped: false,
      products: [{ warehouseId: connection.id, sku: "FRESH-PRODUCT" }],
      inventory: [{ warehouseId: connection.id, sku: "FRESH-INVENTORY", availableQty: 11 }],
    };
  },
});

assert.deepEqual(output.results.map((item) => ({ warehouseId: item.warehouseId, ok: item.ok, stale: item.stale })), [
  { warehouseId: "unconfigured", ok: false, stale: true },
  { warehouseId: "healthy", ok: true, stale: false },
]);
assert.deepEqual(output.products.map((item) => item.sku), ["STALE-PRODUCT", "FRESH-PRODUCT"]);
assert.deepEqual(output.inventory.map((item) => item.sku), ["STALE-INVENTORY", "FRESH-INVENTORY"]);
assert.match(output.results[0].message, /warehouse_code/);
assert.equal(output.results[0].inventoryCount, 1);

console.log("warehouse inventory sync isolation tests passed");

const previous = {
  syncedAt: "original",
  inventory: [
    { warehouseId: "north", sku: "A", availableQty: 1 },
    { warehouseId: "north", sku: "B", availableQty: 2 },
    { warehouseId: "south", sku: "A", availableQty: 3 },
  ],
  products: [],
  results: [{ warehouseId: "south", ok: true }],
};
const batch = {
  inventory: previous.inventory.map((row) => ({ ...row, availableQty: 10 })),
  products: [],
  results: ["north", "south"].map((warehouseId) => ({ warehouseId, ok: true, inventoryCount: 2 })),
};
const selected = [{ id: "north" }];
const partial = mergeScopedInventorySync(previous, batch, selected, { skus: ["A"] });
assert.deepEqual(partial.cache.inventory, [previous.inventory[1], previous.inventory[2], batch.inventory[0]]);
assert.equal(partial.cache.syncedAt, "original");
assert.deepEqual(partial.cache.results, previous.results);
assert.equal(partial.visibleResults.length, 1);
assert.equal("inventoryCount" in partial.visibleResults[0], false);
const whole = mergeScopedInventorySync(previous, batch, selected, { skus: [] });
assert.deepEqual(whole.cache.inventory, [previous.inventory[2], ...batch.inventory.slice(0, 2)]);
assert.deepEqual(whole.cache.results, [...previous.results, batch.results[0]]);
