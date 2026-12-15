import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import initSqlJs from "sql.js";
import { METRIC_FIELDS, normalizeShopFeeRules } from "./shop-daily-report.js";

function all(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

function first(db, sql, params = []) {
  return all(db, sql, params)[0] || null;
}

function text(value) {
  return String(value ?? "").trim();
}

function nullable(value) {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

const COLUMN_BY_FIELD = Object.freeze({
  payAmount: "pay_amount",
  orderCount: "order_count",
  impressions: "impressions",
  visitors: "visitors",
  addToCart: "add_to_cart",
  reviewAmount: "review_amount",
  reviewReceived: "review_received",
  reviewCount: "review_count",
  adOnsite: "ad_onsite",
  adOffsite: "ad_offsite",
  productCostCny: "product_cost_cny",
  operationFeeCny: "operation_fee_cny",
  productClicks: "product_clicks",
  confirmedOrderCount: "confirmed_order_count",
  cancelledOrderCount: "cancelled_order_count",
  adRebate: "ad_rebate",
});
const LEGACY_METRIC_FIELDS = Object.freeze(Object.keys(COLUMN_BY_FIELD));

function parseFieldSources(value) {
  try {
    const parsed = JSON.parse(text(value) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function metricFromDb(row) {
  const metric = {
    shopKey: text(row.shop_key),
    date: text(row.metric_date),
    shopName: text(row.shop_name),
    country: text(row.country),
    platform: text(row.platform),
    currency: text(row.currency),
    source: text(row.source),
    fieldSources: parseFieldSources(row.field_sources),
    updatedAt: text(row.updated_at),
    updatedBy: text(row.updated_by),
  };
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) metric[field] = nullable(row[column]);
  return metric;
}

function parseJsonObject(value) {
  try {
    const parsed = JSON.parse(text(value) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseJsonArray(value) {
  try {
    const parsed = JSON.parse(text(value) || "[]");
    return Array.isArray(parsed) ? parsed.map(text).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function metricFromChannelDb(row) {
  const values = parseJsonObject(row.values_json);
  const metric = {
    shopKey: text(row.shop_key),
    date: text(row.metric_date),
    salesChannel: text(row.sales_channel) || "TIKTOK_SHOP",
    shopName: text(row.shop_name),
    country: text(row.country),
    platform: text(row.platform),
    currency: text(row.currency),
    purchaseChannel: text(row.purchase_channel),
    timezone: text(row.timezone),
    definitionVersion: text(row.definition_version),
    dataStatus: text(row.data_status) || "PARTIAL",
    missingModules: parseJsonArray(row.missing_modules),
    source: text(row.source),
    fieldSources: parseFieldSources(row.field_sources),
    updatedAt: text(row.updated_at),
    updatedBy: text(row.updated_by),
  };
  for (const field of METRIC_FIELDS) metric[field] = nullable(values[field]);
  return metric;
}

function reviewFromDb(row) {
  return {
    id: text(row.id),
    shopKey: text(row.shop_key),
    shopName: text(row.shop_name),
    date: text(row.order_date),
    orderNo: text(row.order_no),
    amount: nullable(row.amount),
    receivedAmount: nullable(row.received_amount),
    quantity: Number(row.quantity) || 1,
    note: text(row.note),
    createdAt: text(row.created_at),
    createdBy: text(row.created_by),
    updatedAt: text(row.updated_at),
  };
}

export async function initShopDailyReportStore(dbPath) {
  const SQL = await initSqlJs();
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = existsSync(dbPath) ? new SQL.Database(readFileSync(dbPath)) : new SQL.Database();
  db.run(`
    CREATE TABLE IF NOT EXISTS shop_daily_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shop_daily_metrics (
      shop_key TEXT NOT NULL,
      metric_date TEXT NOT NULL,
      shop_name TEXT,
      country TEXT,
      platform TEXT,
      currency TEXT,
      pay_amount REAL,
      order_count REAL,
      impressions REAL,
      visitors REAL,
      add_to_cart REAL,
      review_amount REAL,
      review_received REAL,
      review_count REAL,
      ad_onsite REAL,
      ad_offsite REAL,
      product_cost_cny REAL,
      operation_fee_cny REAL,
      source TEXT,
      field_sources TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT,
      PRIMARY KEY (shop_key, metric_date)
    );
    CREATE INDEX IF NOT EXISTS idx_shop_daily_metrics_date ON shop_daily_metrics (metric_date);
    CREATE TABLE IF NOT EXISTS shop_daily_channel_metrics (
      shop_key TEXT NOT NULL,
      metric_date TEXT NOT NULL,
      sales_channel TEXT NOT NULL,
      shop_name TEXT,
      country TEXT,
      platform TEXT,
      currency TEXT,
      purchase_channel TEXT,
      timezone TEXT,
      definition_version TEXT,
      data_status TEXT,
      missing_modules TEXT,
      values_json TEXT NOT NULL,
      source TEXT,
      field_sources TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT,
      PRIMARY KEY (shop_key, metric_date, sales_channel)
    );
    CREATE INDEX IF NOT EXISTS idx_shop_daily_channel_metrics_date ON shop_daily_channel_metrics (metric_date);
    CREATE TABLE IF NOT EXISTS shop_review_orders (
      id TEXT PRIMARY KEY,
      shop_key TEXT NOT NULL,
      shop_name TEXT,
      order_date TEXT NOT NULL,
      order_no TEXT,
      amount REAL,
      received_amount REAL,
      quantity REAL NOT NULL DEFAULT 1,
      note TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shop_review_orders_date ON shop_review_orders (order_date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_shop_review_orders_no ON shop_review_orders (shop_key, order_no) WHERE order_no IS NOT NULL AND order_no <> '';
    CREATE TABLE IF NOT EXISTS shop_daily_import_log (
      id TEXT PRIMARY KEY,
      source TEXT,
      row_count INTEGER NOT NULL DEFAULT 0,
      date_from TEXT,
      date_to TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );
  `);
  const metricColumns = new Set(all(db, "PRAGMA table_info(shop_daily_metrics)").map((row) => text(row.name)));
  if (!metricColumns.has("field_sources")) db.run("ALTER TABLE shop_daily_metrics ADD COLUMN field_sources TEXT");
  for (const column of ["product_clicks", "confirmed_order_count", "cancelled_order_count", "ad_rebate"]) {
    if (!metricColumns.has(column)) db.run("ALTER TABLE shop_daily_metrics ADD COLUMN " + column + " REAL");
  }
  const reviewColumns = new Set(all(db, "PRAGMA table_info(shop_review_orders)").map((row) => text(row.name)));
  if (!reviewColumns.has("miaoshou_observed_at")) db.run("ALTER TABLE shop_review_orders ADD COLUMN miaoshou_observed_at TEXT");
  if (!reviewColumns.has("miaoshou_active")) db.run("ALTER TABLE shop_review_orders ADD COLUMN miaoshou_active INTEGER NOT NULL DEFAULT 1");
  if (!reviewColumns.has("miaoshou_shopee_sku")) db.run("ALTER TABLE shop_review_orders ADD COLUMN miaoshou_shopee_sku INTEGER NOT NULL DEFAULT 0");
  db.run("PRAGMA user_version = 2");

  let revision = 0;
  function persist() {
    revision++;
    const temporaryPath = `${dbPath}.tmp`;
    writeFileSync(temporaryPath, Buffer.from(db.export()));
    renameSync(temporaryPath, dbPath);
  }

  function getMeta(key) {
    return text(first(db, "SELECT value FROM shop_daily_meta WHERE key = ?", [key])?.value);
  }

  function setMeta(key, value) {
    db.run("INSERT OR REPLACE INTO shop_daily_meta (key, value) VALUES (?, ?)", [key, text(value)]);
  }

  function getFeeRules() {
    const raw = getMeta("feeRules");
    if (!raw) return normalizeShopFeeRules();
    try {
      return normalizeShopFeeRules(JSON.parse(raw));
    } catch {
      return normalizeShopFeeRules();
    }
  }

  function setFeeRules(rules, updatedBy = "") {
    const now = new Date().toISOString();
    const normalized = normalizeShopFeeRules((Array.isArray(rules) ? rules : []).map((rule) => ({ ...rule, updatedAt: now, updatedBy })));
    setMeta("feeRules", JSON.stringify(normalized));
    persist();
    return normalized;
  }

  if (!getMeta("shopeeIdFeeRuleInitialized")) {
    const rules = getFeeRules();
    if (!rules.some((rule) => rule.id === "platform:shopee|ID")) {
      const base = rules.find((rule) => rule.id === "country:ID") || rules.find((rule) => rule.id === "default");
      setMeta("feeRules", JSON.stringify(normalizeShopFeeRules([...rules, {
        ...base, scope: "platform", platform: "shopee", countryKey: "ID", label: "Shopee · 印度尼西亚",
        mode: "standard", commissionRate: 0.205, reviewUnitCostCny: 15,
        updatedAt: new Date().toISOString(), updatedBy: "Shopee 印尼费率调整",
      }])));
    }
    setMeta("shopeeIdFeeRuleInitialized", "1");
    persist();
  }

  function listMetrics({ dateFrom = "", dateTo = "" } = {}) {
    const legacy = all(
      db,
      `SELECT * FROM shop_daily_metrics legacy
       WHERE (? = '' OR metric_date >= ?) AND (? = '' OR metric_date <= ?)
         AND NOT EXISTS (
           SELECT 1 FROM shop_daily_channel_metrics channel
           WHERE channel.shop_key = legacy.shop_key AND channel.metric_date = legacy.metric_date
         )
       ORDER BY metric_date DESC, shop_key`,
      [dateFrom, dateFrom, dateTo, dateTo],
    ).map(metricFromDb);
    const channels = all(
      db,
      "SELECT * FROM shop_daily_channel_metrics WHERE (? = '' OR metric_date >= ?) AND (? = '' OR metric_date <= ?) ORDER BY metric_date DESC, shop_key, sales_channel",
      [dateFrom, dateFrom, dateTo, dateTo],
    ).map(metricFromChannelDb);
    return [...channels, ...legacy].sort((a, b) => b.date.localeCompare(a.date) || a.shopKey.localeCompare(b.shopKey));
  }

  /**
   * 合并写入：只覆盖本次提供的字段，未提供的字段保留原值。
   * 这样流量（紫鸟）和推广费（人工）可以分别写入同一店铺同一天。
   */
  function upsertMetrics(rows = [], { source = "import", updatedBy = "", preserveAdRebate = false } = {}) {
    const now = new Date().toISOString();
    let written = 0;
    let dateFrom = "";
    let dateTo = "";
    db.run("BEGIN");
    try {
      for (const row of Array.isArray(rows) ? rows : []) {
        const shopKey = text(row.shopKey);
        const date = text(row.date);
        if (!shopKey || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        // Keep historical/manual TikTok imports on the legacy daily table unless the
        // collector explicitly identifies a sales channel.  Otherwise old rows that
        // predate channel-aware collection would be reclassified as PARTIAL and vanish
        // from the established complete-shop aggregates.
        const isChannelMetric = Boolean(text(row.salesChannel));
        if (isChannelMetric) {
          const salesChannel = text(row.salesChannel).toUpperCase() || "TIKTOK_SHOP";
          const existing = first(db, "SELECT * FROM shop_daily_channel_metrics WHERE shop_key = ? AND metric_date = ? AND sales_channel = ?", [shopKey, date, salesChannel]);
          const previous = existing ? metricFromChannelDb(existing) : { fieldSources: {} };
          const values = {};
          const fieldSources = { ...(previous.fieldSources || {}) };
          for (const field of METRIC_FIELDS) {
            const incoming = nullable(row.values?.[field]);
            const value = incoming === null ? nullable(previous[field]) : incoming;
            if (value !== null) values[field] = value;
            if (incoming !== null) fieldSources[field] = source;
          }
          db.run(
            `INSERT OR REPLACE INTO shop_daily_channel_metrics (
              shop_key, metric_date, sales_channel, shop_name, country, platform, currency,
              purchase_channel, timezone, definition_version, data_status, missing_modules,
              values_json, source, field_sources, updated_at, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              shopKey, date, salesChannel,
              text(row.shopName) || text(previous.shopName),
              text(row.country) || text(previous.country),
              text(row.platform) || text(previous.platform) || "TikTok Shop",
              text(row.currency).toUpperCase() || text(previous.currency),
              text(row.purchaseChannel) || text(previous.purchaseChannel),
              text(row.timezone) || text(previous.timezone),
              text(row.definitionVersion) || text(previous.definitionVersion) || "tiktok-daily-v1",
              text(row.dataStatus).toUpperCase() || text(previous.dataStatus) || "PARTIAL",
              JSON.stringify(Array.isArray(row.missingModules) ? row.missingModules.map(text).filter(Boolean) : (previous.missingModules || [])),
              JSON.stringify(values), source, JSON.stringify(fieldSources), now, updatedBy,
            ],
          );
          written += 1;
          if (!dateFrom || date < dateFrom) dateFrom = date;
          if (!dateTo || date > dateTo) dateTo = date;
          continue;
        }
        const existing = first(db, "SELECT * FROM shop_daily_metrics WHERE shop_key = ? AND metric_date = ?", [shopKey, date]);
        const next = existing ? metricFromDb(existing) : { shopKey, date, fieldSources: {} };
        if (preserveAdRebate && existing && (
          (next.currency && row.currency && next.currency !== row.currency) ||
          (next.adRebate !== null && next.adRebate >= nullable(row.values?.adRebate))
        )) continue;
        if (preserveAdRebate && existing && (
          (next.currency && row.currency && next.currency !== row.currency) ||
          (next.adRebate !== null && next.adRebate >= nullable(row.values?.adRebate))
        )) continue;
        // 记录每个字段最后由谁写入：同一行的流量可能来自紫鸟，推广费来自人工导入。
        const fieldSources = { ...(next.fieldSources || {}) };
        const suppliedConfirmed = nullable(row.values?.confirmedOrderCount);
        const suppliedCancelled = nullable(row.values?.cancelledOrderCount);
        if (suppliedConfirmed !== null && suppliedConfirmed !== next.confirmedOrderCount && suppliedCancelled === null) {
          next.cancelledOrderCount = null;
          delete fieldSources.cancelledOrderCount;
        }
        for (const field of METRIC_FIELDS) {
          const value = nullable(row.values?.[field]);
          if (value !== null) {
            next[field] = value;
            fieldSources[field] = source;
          }
        }
        db.run(
          `INSERT OR REPLACE INTO shop_daily_metrics (
            shop_key, metric_date, shop_name, country, platform, currency,
            pay_amount, order_count, impressions, visitors, add_to_cart,
            review_amount, review_received, review_count, ad_onsite, ad_offsite,
            product_cost_cny, operation_fee_cny, product_clicks, confirmed_order_count, cancelled_order_count, ad_rebate,
            source, field_sources, updated_at, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            shopKey,
            date,
            text(row.shopName) || text(next.shopName),
            text(row.country) || text(next.country),
            text(row.platform) || text(next.platform),
            text(row.currency).toUpperCase() || text(next.currency),
            ...LEGACY_METRIC_FIELDS.map((field) => nullable(next[field])),
            source,
            JSON.stringify(fieldSources),
            now,
            updatedBy,
          ],
        );
        written += 1;
        if (!dateFrom || date < dateFrom) dateFrom = date;
        if (!dateTo || date > dateTo) dateTo = date;
      }
      if (written) {
        db.run(
          "INSERT INTO shop_daily_import_log (id, source, row_count, date_from, date_to, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [randomUUID(), source, written, dateFrom, dateTo, now, updatedBy],
        );
      }
      db.run("COMMIT");
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    if (written) persist();
    return { written, dateFrom, dateTo };
  }

  function deleteMetric(shopKey, date) {
    db.run("DELETE FROM shop_daily_metrics WHERE shop_key = ? AND metric_date = ?", [text(shopKey), text(date)]);
    const legacyChanged = db.getRowsModified();
    db.run("DELETE FROM shop_daily_channel_metrics WHERE shop_key = ? AND metric_date = ?", [text(shopKey), text(date)]);
    const changed = legacyChanged + db.getRowsModified();
    if (changed) persist();
    return changed;
  }

  function listImportLog(limit = 20) {
    return all(db, "SELECT * FROM shop_daily_import_log ORDER BY created_at DESC LIMIT ?", [Math.max(1, Math.min(200, Number(limit) || 20))])
      .map((row) => ({
        id: text(row.id),
        source: text(row.source),
        rowCount: Number(row.row_count) || 0,
        dateFrom: text(row.date_from),
        dateTo: text(row.date_to),
        createdAt: text(row.created_at),
        createdBy: text(row.created_by),
      }));
  }

  function listReviewOrders({ dateFrom = "", dateTo = "", onlyMiaoshouManaged = false, excludeShopeeSku = false } = {}) {
    return all(
      db,
      `SELECT * FROM shop_review_orders WHERE miaoshou_active = 1
       AND (? = 0 OR miaoshou_observed_at IS NOT NULL) AND (? = 0 OR miaoshou_shopee_sku = 0)
       AND (? = '' OR order_date >= ?) AND (? = '' OR order_date <= ?) ORDER BY order_date DESC, created_at DESC`,
      [onlyMiaoshouManaged ? 1 : 0, excludeShopeeSku ? 1 : 0, dateFrom, dateFrom, dateTo, dateTo],
    ).map(reviewFromDb);
  }

  let reviewSyncNeedsPersist = false;
  function hasImportedReviewTotals(shopKey, date) {
    const params = [shopKey, date];
    if (first(db, `SELECT 1 FROM shop_daily_metrics WHERE shop_key = ? AND metric_date = ?
      AND (review_amount != 0 OR review_received != 0 OR review_count != 0)`, params)) return true;
    return all(db, "SELECT values_json FROM shop_daily_channel_metrics WHERE shop_key = ? AND metric_date = ?", params)
      .some((row) => {
        const { reviewAmount, reviewReceived, reviewCount } = parseJsonObject(row.values_json);
        return Boolean(Number(reviewAmount) || Number(reviewReceived) || Number(reviewCount));
      });
  }

  function syncMiaoshouReviews(rows, { observedAt, dryRun }) {
    const counts = { added: 0, updated: 0, removed: 0, unchanged: 0, manual: 0, importedDay: 0 };
    let wrote = false;
    db.run("BEGIN");
    try {
      for (const row of rows) {
        const existing = first(db, "SELECT * FROM shop_review_orders WHERE shop_key = ? AND order_no = ?", [row.shopKey, row.orderNo]);
        if (existing && !existing.miaoshou_observed_at) {
          if (row.marked) counts.manual += 1;
          continue;
        }
        if (existing?.miaoshou_observed_at >= observedAt) continue;
        if (!row.marked && (!existing || existing.miaoshou_shopee_sku)) continue;
        if (!row.marked) {
          counts[existing.miaoshou_active ? "removed" : "unchanged"] += 1;
          if (!dryRun) {
            db.run("UPDATE shop_review_orders SET miaoshou_active = 0, miaoshou_observed_at = ? WHERE id = ?", [observedAt, existing.id]);
            wrote = true;
          }
          continue;
        }
        // 报表以明细替代同日汇总，历史导入的测评汇总需要先完成对账。
        if (!existing && hasImportedReviewTotals(row.shopKey, row.date)) {
          counts.importedDay += 1;
          continue;
        }
        const amount = row.amount ?? existing?.amount ?? null;
        const received = row.receivedAmount ?? existing?.received_amount ?? null;
        const shopeeSku = row.shopeeSku || existing?.miaoshou_shopee_sku ? 1 : 0;
        const changed = !existing?.miaoshou_active || existing.order_date !== row.date ||
          existing.shop_name !== row.shopName || existing.amount !== amount || existing.received_amount !== received;
        if (!existing) counts.added += 1;
        else if (changed) counts.updated += 1;
        else counts.unchanged += 1;
        if (dryRun || (row.shopeeSku && !changed && existing?.miaoshou_shopee_sku)) continue;
        db.run(`INSERT INTO shop_review_orders (
          id, shop_key, order_no, shop_name, order_date, amount, received_amount, quantity,
          created_at, created_by, updated_at, miaoshou_observed_at, miaoshou_active, miaoshou_shopee_sku
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, '妙手同步', ?, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET
          shop_name = excluded.shop_name, order_date = excluded.order_date,
          amount = excluded.amount, received_amount = excluded.received_amount,
          updated_at = excluded.updated_at, miaoshou_observed_at = excluded.miaoshou_observed_at, miaoshou_active = 1,
          miaoshou_shopee_sku = excluded.miaoshou_shopee_sku`,
        [existing?.id || randomUUID(), row.shopKey, row.orderNo, row.shopName, row.date,
          amount, received, observedAt, changed ? observedAt : existing.updated_at, observedAt, shopeeSku]);
        wrote = true;
      }
      db.run("COMMIT");
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    reviewSyncNeedsPersist ||= wrote;
    if (!dryRun && reviewSyncNeedsPersist) {
      persist();
      reviewSyncNeedsPersist = false;
    }
    return counts;
  }

  function saveReviewOrders(rows = [], createdBy = "") {
    const now = new Date().toISOString();
    const saved = [];
    db.run("BEGIN");
    try {
      for (const row of Array.isArray(rows) ? rows : []) {
        const shopKey = text(row.shopKey);
        const date = text(row.date);
        if (!shopKey || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const orderNo = text(row.orderNo);
        const existing = text(row.id)
          ? first(db, "SELECT * FROM shop_review_orders WHERE id = ?", [text(row.id)])
          : orderNo ? first(db, "SELECT * FROM shop_review_orders WHERE shop_key = ? AND order_no = ?", [shopKey, orderNo]) : null;
        const id = text(existing?.id) || randomUUID();
        db.run(
          `INSERT OR REPLACE INTO shop_review_orders (
            id, shop_key, shop_name, order_date, order_no, amount, received_amount, quantity, note, created_at, created_by, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            shopKey,
            text(row.shopName),
            date,
            orderNo || null,
            nullable(row.amount),
            nullable(row.receivedAmount),
            Math.max(1, Number(row.quantity) || 1),
            text(row.note),
            text(existing?.created_at) || now,
            text(existing?.created_by) || createdBy,
            now,
          ],
        );
        saved.push(id);
      }
      db.run("COMMIT");
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    if (saved.length) persist();
    return saved.map((id) => reviewFromDb(first(db, "SELECT * FROM shop_review_orders WHERE id = ?", [id])));
  }

  function findReviewOrder({ id = "", shopKey = "", orderNo = "" }) {
    const row = id
      ? first(db, "SELECT * FROM shop_review_orders WHERE id = ?", [id])
      : shopKey && orderNo ? first(db, "SELECT * FROM shop_review_orders WHERE shop_key = ? AND order_no = ?", [shopKey, orderNo]) : null;
    return row ? reviewFromDb(row) : null;
  }

  function fillReviewReceipt(id, receivedAmount) {
    db.run(
      "UPDATE shop_review_orders SET received_amount = ?, updated_at = ? WHERE id = ? AND miaoshou_active = 1 AND received_amount IS NULL",
      [receivedAmount, new Date().toISOString(), id],
    );
    const changed = db.getRowsModified();
    if (changed) persist();
    return changed ? findReviewOrder({ id }) : null;
  }

  function deleteReviewOrder(id) {
    db.run("DELETE FROM shop_review_orders WHERE id = ?", [text(id)]);
    const changed = db.getRowsModified();
    if (changed) persist();
    return changed;
  }

  function metadata() {
    const legacyMetricCount = Number(first(db, "SELECT COUNT(*) AS count FROM shop_daily_metrics")?.count) || 0;
    const channelMetricCount = Number(first(db, "SELECT COUNT(*) AS count FROM shop_daily_channel_metrics")?.count) || 0;
    return {
      metricCount: legacyMetricCount + channelMetricCount,
      channelMetricCount,
      reviewOrderCount: Number(first(db, "SELECT COUNT(*) AS count FROM shop_review_orders WHERE miaoshou_active = 1")?.count) || 0,
      latestMetricDate: text(first(db, "SELECT MAX(value) AS value FROM (SELECT MAX(metric_date) AS value FROM shop_daily_metrics UNION ALL SELECT MAX(metric_date) AS value FROM shop_daily_channel_metrics)")?.value),
      lastImport: listImportLog(1)[0] || null,
    };
  }

  return {
    get revision() { return revision; },
    getFeeRules,
    setFeeRules,
    listMetrics,
    upsertMetrics,
    deleteMetric,
    listImportLog,
    listReviewOrders,
    saveReviewOrders,
    syncMiaoshouReviews,
    findReviewOrder,
    fillReviewReceipt,
    deleteReviewOrder,
    metadata,
    close: () => db.close(),
  };
}
