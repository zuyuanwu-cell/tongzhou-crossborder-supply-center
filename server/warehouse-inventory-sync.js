function rowsForWarehouse(rows, warehouseId) {
  return (Array.isArray(rows) ? rows : []).filter((item) => String(item?.warehouseId || "") === String(warehouseId || ""));
}

export async function collectWarehouseInventorySync({
  connections = [],
  syncConnection,
  previousProducts = [],
  previousInventory = [],
} = {}) {
  if (typeof syncConnection !== "function") throw new TypeError("syncConnection is required");
  const results = [];
  const products = [];
  const inventory = [];

  for (const connection of connections) {
    try {
      const result = await syncConnection(connection);
      const nextProducts = Array.isArray(result?.products) ? result.products : [];
      const nextInventory = Array.isArray(result?.inventory) ? result.inventory : [];
      results.push({
        warehouseId: result?.warehouseId || connection?.id || "",
        ok: result?.ok === true,
        skipped: result?.skipped === true,
        stale: false,
        message: String(result?.message || ""),
        productCount: nextProducts.length,
        inventoryCount: nextInventory.length,
      });
      products.push(...nextProducts);
      inventory.push(...nextInventory);
    } catch (error) {
      const staleProducts = rowsForWarehouse(previousProducts, connection?.id);
      const staleInventory = rowsForWarehouse(previousInventory, connection?.id);
      results.push({
        warehouseId: connection?.id || "",
        ok: false,
        skipped: false,
        stale: true,
        message: String(error?.message || "Warehouse inventory sync failed"),
        productCount: staleProducts.length,
        inventoryCount: staleInventory.length,
      });
      products.push(...staleProducts);
      inventory.push(...staleInventory);
    }
  }

  return { results, products, inventory };
}

// Only completed warehouses replace rows. Partial refreshes must not advance
// the global timestamp or mark a whole warehouse fresh for a SKU-only sync.
export function mergeScopedInventorySync(previous, batch, connections, scopes) {
  const ids = new Set(connections.map((item) => item.id));
  const results = batch.results.filter((item) => ids.has(item.warehouseId));
  const completed = new Set(results.filter((item) => item.ok && !item.skipped).map((item) => item.warehouseId));
  const skus = new Set(scopes.skus);
  const matches = (row) => completed.has(row.warehouseId) && (!skus.size ||
    [row.sku, row.skuNo, row.countrySku].some((sku) => skus.has(String(sku || "").trim().toUpperCase())));
  const merge = (key) => [
    ...(previous[key] || []).filter((row) => !matches(row)),
    ...batch[key].filter(matches),
  ];
  const cache = {
    ...previous,
    products: merge("products"),
    inventory: merge("inventory"),
    results: skus.size ? previous.results : [
      ...(previous.results || []).filter((item) => !ids.has(item.warehouseId)),
      ...results,
    ],
  };
  const visibleResults = skus.size
    ? results.map(({warehouseId, ok, skipped, stale}) => ({warehouseId, ok, skipped, stale}))
    : results;
  return { cache, visibleResults };
}
