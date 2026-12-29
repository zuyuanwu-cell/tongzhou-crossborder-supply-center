import { mergeTikTokPins } from "./tiktok-order-proof.js";
import { openRowStore } from "./storage-projection.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import initSqlJs from "sql.js";
import { METRIC_FIELDS, invalidShopeeTrafficFields, normalizeShopFeeRules } from "./shop-daily-report.js";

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
  const { db, projection, commit, atomic } = await openRowStore(SQL, dbPath, "daily");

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
    if (projection) return;
    const temporaryPath = `${dbPath}.tmp`;
    writeFileSync(temporaryPath, Buffer.from(db.export()));
    renameSync(temporaryPath, dbPath);
  }

  function getMeta(key) {
    return text(first(db, "SELECT value FROM shop_daily_meta WHERE key = ?", [key])?.value);
  }

  // Repair only the paired placeholder observed in Shopee product-card history.
  // Keep other sources, amounts, dates and provenance intact. Use the normal
  // journal so the live store and PostgreSQL see the same correction on restart.
  const placeholder = `lower(platform) = 'shopee' AND impressions = -1000000 AND product_clicks = -1000000
    AND CASE WHEN json_valid(field_sources) THEN
      json_extract(field_sources, '$.impressions') = 'ziniao'
      AND json_extract(field_sources, '$.productClicks') = 'ziniao' ELSE 0 END`;
  if (first(db, `SELECT 1 FROM shop_daily_metrics WHERE ${placeholder} LIMIT 1`)) {
    atomic(() => db.run(`UPDATE shop_daily_metrics SET impressions = NULL, product_clicks = NULL,
      field_sources = json_remove(field_sources, '$.impressions', '$.productClicks') WHERE ${placeholder}`));
    persist();
    await projection?.drain();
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
    atomic(() => setMeta("feeRules", JSON.stringify(normalized)));
    persist();
    return normalized;
  }

  if (!getMeta("shopeeIdFeeRuleInitialized")) {
    atomic(() => {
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
    });
    persist();
    }

  // 仅对照旧 Key 和名称，不读取金额、成本或订单号。
  let identityCache;
  function listIdentityKeys() {
    if (identityCache?.revision !== revision) {
      const rows = all(db, `
        SELECT shop_key AS key, shop_name AS name, country, platform, '日报' AS source, MAX(metric_date) AS latest
        FROM shop_daily_metrics GROUP BY shop_key, shop_name, country, platform
        UNION ALL
        SELECT shop_key, shop_name, country, platform, '分渠道日报', MAX(metric_date)
        FROM shop_daily_channel_metrics GROUP BY shop_key, shop_name, country, platform
        UNION ALL
        SELECT shop_key, shop_name, '', '', '测评订单', MAX(order_date)
        FROM shop_review_orders GROUP BY shop_key, shop_name
        ORDER BY latest DESC, key, name`);
      identityCache = { revision, rows };
    }
    return identityCache.rows;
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
  function tikTokPins() {
    return JSON.parse(getMeta("tiktokZiniaoBindingsV1") || "[]");
  }

  function upsertMetrics(rows = [], { source = "import", updatedBy = "", preserveAdRebate = false, tikTokProofs = [] } = {}) {
    const now = new Date().toISOString();
    let written = 0;
    let dateFrom = "";
    let dateTo = "";
    db.run("BEGIN");
    try {
      if (tikTokProofs.length) {
        const previous = tikTokPins();
        const next = mergeTikTokPins(previous, tikTokProofs);
        if (next.length !== previous.length) setMeta("tiktokZiniaoBindingsV1", JSON.stringify(next));
      }
      for (const input of Array.isArray(rows) ? rows : []) {
        let row = input;
        const shopKey = text(row.shopKey);
        const date = text(row.date);
        if (!shopKey || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const invalid = invalidShopeeTrafficFields(text(row.platform) || shopKey.split("|")[1], row.values || {});
        if (invalid.length) {
          const values = { ...row.values };
          for (const field of invalid) delete values[field];
          if (!METRIC_FIELDS.some(field => nullable(values[field]) !== null)) continue;
          row = { ...row, values };
        }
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
      commit();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    if (written) persist();
    return { written, dateFrom, dateTo };
  }

  function deleteMetric(shopKey, date) {
    const changed = atomic(() => {
      db.run("DELETE FROM shop_daily_metrics WHERE shop_key = ? AND metric_date = ?", [text(shopKey), text(date)]);
      const legacyChanged = db.getRowsModified();
      db.run("DELETE FROM shop_daily_channel_metrics WHERE shop_key = ? AND metric_date = ?", [text(shopKey), text(date)]);
      return legacyChanged + db.getRowsModified();
    });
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
      commit();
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
      commit();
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
    const changed = atomic(() => {
      db.run(
        "UPDATE shop_review_orders SET received_amount = ?, updated_at = ? WHERE id = ? AND miaoshou_active = 1 AND received_amount IS NULL",
        [receivedAmount, new Date().toISOString(), id],
      );
      return db.getRowsModified();
    });
    if (changed) persist();
    return changed ? findReviewOrder({ id }) : null;
  }

  function deleteReviewOrder(id) {
    const changed = atomic(() => {
      db.run("DELETE FROM shop_review_orders WHERE id = ?", [text(id)]);
      return db.getRowsModified();
    });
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
    listIdentityKeys,
    listMetrics,
    tikTokPins,
    tikTokAssignments: () => JSON.parse(getMeta("tiktokCollectorAssignmentsV1") || '{"owners":{},"history":[]}'),
    saveTikTokAssignments(state) {
      atomic(() => setMeta("tiktokCollectorAssignmentsV1", JSON.stringify(state)));
      persist();
    },
    upsertMetrics,
    deleteMetric,
    listImportLog,
    reviewScope: id => first(db, "SELECT shop_key AS shopKey, order_date AS date FROM shop_review_orders WHERE id = ?", [text(id)]),
    listReviewOrders,
    saveReviewOrders,
    syncMiaoshouReviews,
    findReviewOrder,
    fillReviewReceipt,
    deleteReviewOrder,
    metadata,
    flush: () => projection?.drain(),
    close: () => { db.close(); return projection?.close(); },
  };
}
