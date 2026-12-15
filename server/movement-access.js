import { hasPermission, isWithinDataScope, normalizeDataScopes } from "./access-control.js";

function matchesWarehouseScope(record, scopes) {
  if (!scopes.warehouseIds.length) return true;
  return scopes.warehouseIds.includes(String(record?.warehouseId || record?.id || "").trim());
}

function matchesWarehouseConnectionScope(connection, scopes) {
  if (!scopes.warehouseIds.length) return true;
  const identifiers = [connection?.id, connection?.warehouseId, connection?.resolvedWarehouseId]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  return identifiers.some((identifier) => scopes.warehouseIds.includes(identifier));
}

function normalizedWarehouseIdentifiers(values = []) {
  return new Set((values || [])
    .map((value) => String(value || "").trim())
    .filter(Boolean));
}

function connectionIdentifiers(connection) {
  return [connection?.id, connection?.warehouseId, connection?.resolvedWarehouseId]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

export function resolveExcludedWarehouseIdentifiers(connections = [], excludedWarehouseIds = []) {
  const requested = normalizedWarehouseIdentifiers(excludedWarehouseIds);
  const identifiers = new Set(requested);
  for (const connection of connections || []) {
    const aliases = connectionIdentifiers(connection);
    if (aliases.some((identifier) => requested.has(identifier))) {
      aliases.forEach((identifier) => identifiers.add(identifier));
    }
  }
  return identifiers;
}

export function isExcludedWarehouseRecord(record, excludedIdentifiers) {
  const identifiers = excludedIdentifiers instanceof Set
    ? excludedIdentifiers
    : normalizedWarehouseIdentifiers(excludedIdentifiers);
  if (!identifiers.size) return false;
  return [record?.warehouseId, record?.id, record?.resolvedWarehouseId]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .some((identifier) => identifiers.has(identifier));
}

export function excludeMovementWarehouses({ products, warehouse, orders, connections }, excludedWarehouseIds = []) {
  const excludedIdentifiers = resolveExcludedWarehouseIdentifiers(connections, excludedWarehouseIds);
  if (!excludedIdentifiers.size) {
    return { products, warehouse, orders, connections, excludedIdentifiers };
  }
  const keepRecord = (record) => !isExcludedWarehouseRecord(record, excludedIdentifiers);
  const keepConnection = (connection) => !connectionIdentifiers(connection)
    .some((identifier) => excludedIdentifiers.has(identifier));

  return {
    products,
    warehouse: {
      ...warehouse,
      products: (warehouse?.products || []).filter(keepRecord),
      inventory: (warehouse?.inventory || []).filter(keepRecord),
      results: (warehouse?.results || []).filter(keepRecord),
    },
    orders: {
      ...orders,
      orders: (orders?.orders || []).filter(keepRecord),
      results: (orders?.results || []).filter(keepRecord),
    },
    connections: (connections || []).filter(keepConnection),
    excludedIdentifiers,
  };
}

export function scopeMovementSources({ products, warehouse, orders, connections }, user) {
  const scopes = normalizeDataScopes(user?.dataScopes);
  // Normalize each permission list once for this snapshot, never once per order.
  const countries = new Set(scopes.countries);
  const skus = new Set(scopes.skus);
  const matchesProduct = (item) => {
    if (countries.size && !countries.has(String(item?.country || "").trim())) return false;
    return !skus.size || [item?.sku, item?.skuNo, item?.countrySku]
      .some(value => skus.has(String(value || "").trim().toUpperCase()));
  };
  const catalog = (products?.catalog || []).filter(matchesProduct);
  const visibleSkus = new Set(catalog.flatMap((item) => [item.sku, item.skuNo, item.countrySku])
    .map((value) => String(value || "").toUpperCase())
    .filter(Boolean));
  const productBase = (products?.productBase || []).filter((item) => {
    if (!scopes.countries.length && !scopes.skus.length) return true;
    return [item.sku, item.skuNo].some((value) => visibleSkus.has(String(value || "").toUpperCase()));
  });
  const countryScope = { countries: scopes.countries, warehouseIds: [], skus: [] };
  const scopedConnections = (connections || []).filter((item) => matchesWarehouseConnectionScope(item, scopes) && isWithinDataScope(item, countryScope));
  const visibleWarehouseIds = new Set(scopedConnections.map((item) => item.id));
  const filterWarehouseRecord = (item) => {
    if (!matchesWarehouseScope(item, scopes) || !matchesProduct(item)) return false;
    if (!scopes.warehouseIds.length) return true;
    return visibleWarehouseIds.has(item.warehouseId);
  };
  const scopedRows = (rows = []) => countries.size || skus.size || scopes.warehouseIds.length
    ? rows.filter(filterWarehouseRecord) : rows.slice();
  const filterWarehouseResult = (item) => {
    if (!matchesWarehouseScope(item, scopes)) return false;
    if (!scopes.warehouseIds.length && !scopes.countries.length) return true;
    return visibleWarehouseIds.has(String(item?.warehouseId || ""));
  };

  return {
    scopes,
    products: { ...products, catalog, productBase },
    warehouse: {
      ...warehouse,
      products: scopedRows(warehouse?.products || []),
      inventory: scopedRows(warehouse?.inventory || []),
      results: (warehouse?.results || []).filter(filterWarehouseResult),
    },
    orders: {
      ...orders,
      orders: scopedRows(orders?.orders || []),
      results: (orders?.results || []).filter(filterWarehouseResult),
    },
    connections: scopedConnections,
  };
}

function omit(value, fields) {
  const projected = { ...value };
  for (const field of fields) delete projected[field];
  return projected;
}

function movementCounts(items, inventoryVisible) {
  const statuses = items.reduce((result, item) => {
    if (!["partial", "missing"].includes(item.riskOrderCoverage)) result[item.status] = (result[item.status] || 0) + 1;
    return result;
  }, {});
  return {
    sku: items.length,
    ...(inventoryVisible ? {
      stockout: statuses["缺货"] || 0,
      replenish: statuses["补货预警"] || 0,
      slow: statuses["慢销"] || 0,
      stagnant: statuses["滞销"] || 0,
      warehouseOnly: items.filter((item) => item.source === "warehouse_only").length,
    } : {}),
    noSalesData: statuses["无动销数据"] || 0,
  };
}

export function projectMovementPayload(payload, user) {
  const inventoryVisible = hasPermission(user, "movement_inventory");
  const warehouseVisible = hasPermission(user, "movement_warehouse");
  const syncVisible = hasPermission(user, "movement_sync");
  const inventoryFields = [
    "availableQty",
    "lockedQty",
    "inTransitQty",
    "totalQty",
    "estimatedStockoutDate",
    "daysCover",
    "leadDays",
    "targetCoverDays",
    "replenishQty",
    "yesterdayReservedQty",
    "dataGap",
    "source",
  ];
  const items = (payload?.items || []).map((item) => {
    let projected = { ...item };
    if (!warehouseVisible) projected = omit(projected, ["warehouseBreakdown", "salesWarehouseBreakdown", "yesterdayWarehouseBreakdown"]);
    if (!inventoryVisible) {
      projected = omit(projected, [...inventoryFields, "warehouseBreakdown", "yesterdayWarehouseBreakdown"]);
      projected.status = Number(projected.sales90 || 0) > 0 ? "有动销" : "无动销数据";
      projected.suggestion = Number(projected.sales90 || 0) > 0 ? "该账号仅查看销量趋势。" : "近 90 天暂无动销数据。";
    }
    return projected;
  });
  let projectedPayload = {
    ...payload,
    items,
    counts: movementCounts(items, inventoryVisible),
  };
  if (!warehouseVisible) delete projectedPayload.warehouseCoverage;
  if (!syncVisible) {
    projectedPayload = omit(projectedPayload, ["orderSyncResults", "orderSyncJob", "warehouseFreshness", "warehouseDiagnostics", "syncState"]);
  }
  return projectedPayload;
}
