import { dateKeyInTimezone } from "./date-time.js";

export const openingSnapshotTimezone = "Asia/Shanghai";
export const formalOpeningStartDate = "2026-12-02";

export function openingBasisForDate(date) {
  return date < formalOpeningStartDate ? "earliest_retained" : "formal";
}

export function openingCaptureDate(now) {
  const date = dateKeyInTimezone(now, openingSnapshotTimezone);
  if (!date) return "";
  const start = Date.parse(date + "T03:00:00+08:00");
  return now.getTime() >= start && now.getTime() < start + 15 * 60_000 ? date : "";
}

export function addOpeningWarehouse(snapshots, { date, warehouseId, startedAt, capturedAt, rows }) {
  if (!date || !warehouseId || openingCaptureDate(new Date(startedAt)) !== date || openingCaptureDate(new Date(capturedAt)) !== date
    || Date.parse(capturedAt) < Date.parse(startedAt)) return snapshots;
  const current = snapshots.find((snapshot) => snapshot.date === date);
  if (current?.warehouseCaptures?.some((item) => item.warehouseId === warehouseId)) return snapshots;
  const warehouseCaptures = [...(current?.warehouseCaptures || []), { warehouseId, capturedAt }];
  const next = {
    date,
    reason: "daily_opening",
    timezone: openingSnapshotTimezone,
    scheduledAt: date + "T03:00:00+08:00",
    capturedAt,
    sourceSyncedAt: capturedAt,
    warehouseCaptures,
    rows: [...(current?.rows || []), ...rows.filter((row) => row.warehouseId === warehouseId)],
  };
  return [next, ...snapshots.filter((snapshot) => snapshot.date !== date)]
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 370);
}

// Select one whole batch per warehouse, before applying SKU and product filters.
export function resolveDailyOpening(date, warehouseIds, inventory = {}, archive = []) {
  const formal = (inventory.openingSnapshots || []).find((snapshot) => snapshot.date === date);
  const allowed = new Set(warehouseIds);
  const captures = new Map();
  if (openingBasisForDate(date) === "formal") {
    for (const capture of formal?.warehouseCaptures || []) {
      if (!allowed.has(capture.warehouseId) || openingCaptureDate(new Date(capture.capturedAt)) !== date) continue;
      captures.set(capture.warehouseId, {
        capturedAt: capture.capturedAt,
        rows: (formal.rows || []).filter((row) => row.warehouseId === capture.warehouseId),
      });
    }
    return captures;
  }

  const best = new Map();
  const consider = (warehouseId, capturedAt, rows, source = "库存快照存档") => {
    if (!allowed.has(warehouseId) || !rows.length) return;
    const instant = new Date(capturedAt);
    if (dateKeyInTimezone(instant, openingSnapshotTimezone) !== date || instant.getTime() >= (best.get(warehouseId) ?? Infinity)) return;
    const valid = (value) => value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
    if (rows.some((row) => !String(row.sku || row.countrySku || "").trim() || !valid(row.availableQty) || !valid(row.lockedQty))) return;
    best.set(warehouseId, instant.getTime());
    captures.set(warehouseId, {
      capturedAt: instant.toISOString(),
      source,
      rows: rows.map((row) => ({ ...row, totalQty: Number(row.availableQty) + Number(row.lockedQty) })),
    });
  };
  for (const snapshot of [...(inventory.snapshots || []), ...(inventory.versions || [])]) {
    if (snapshot.date !== date) continue;
    const groups = new Map();
    for (const row of snapshot.rows || []) {
      if (!allowed.has(row.warehouseId)) continue;
      const group = groups.get(row.warehouseId) || [];
      group.push(row);
      groups.set(row.warehouseId, group);
    }
    for (const [warehouseId, rows] of groups) consider(warehouseId, snapshot.capturedAt, rows);
  }
  for (const capture of formal?.warehouseCaptures || []) {
    consider(capture.warehouseId, capture.capturedAt, (formal.rows || []).filter((row) => row.warehouseId === capture.warehouseId));
  }
  for (const candidate of archive) {
    consider(candidate.warehouseId, candidate.capturedAt,
      (candidate.rows || []).filter((row) => row.warehouseId === candidate.warehouseId),
      candidate.source === "movement_archive" ? "库存采集备份" : "库存快照存档");
  }
  return captures;
}
