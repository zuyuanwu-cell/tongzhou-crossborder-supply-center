import { dateKeyInTimezone } from "./date-time.js";

export const openingSnapshotTimezone = "Asia/Shanghai";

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
