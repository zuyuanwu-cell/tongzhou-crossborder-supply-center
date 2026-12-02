function dateFrom(product) {
  const stamp = String(product?.createdAt || product?.raw?.createTime || "").trim();
  const instant = Date.parse(stamp);
  return Number.isFinite(instant) ? new Date(instant).toISOString() : "";
}

const key = (value) => String(value || "").trim().toUpperCase();

function earlier(index, id, date) {
  if (id && date && (!index.has(id) || date < index.get(id))) index.set(id, date);
}

export function withCatalogSkuDates(products, catalog, catalogHistory = catalog) {
  const baseBySku = new Map();
  const baseByNumber = new Map();
  const firstListed = new Map();
  for (const product of products) {
    const date = dateFrom(product);
    earlier(baseBySku, key(product.sku), date);
    earlier(baseByNumber, key(product.skuNo), date);
  }
  for (const row of catalogHistory) {
    earlier(firstListed, key(row.sku) || key(row.skuNo), dateFrom(row));
  }
  return catalog.map((row) => ({
    ...row,
    skuCreatedAt: baseBySku.get(key(row.sku)) || baseByNumber.get(key(row.skuNo))
      || firstListed.get(key(row.sku) || key(row.skuNo)) || "",
  }));
}
