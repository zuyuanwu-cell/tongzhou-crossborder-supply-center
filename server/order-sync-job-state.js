function rows(value) {
  return Array.isArray(value) ? value : [];
}

function isoTime(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export function recoverInterruptedOrderSyncJobs(store = {}, {
  now = new Date(),
  message = "服务重启或上次进程中断，原同步任务已结束，系统将自动重新同步。",
} = {}) {
  const completedAt = isoTime(now);
  const recoveredJobIds = [];
  for (const job of rows(store.jobs)) {
    if (!job || !["queued", "running"].includes(job.status)) continue;
    recoveredJobIds.push(String(job.id || ""));
    job.status = "failed";
    job.completedAt = completedAt;
    job.currentWarehouseId = "";
    job.currentWarehouseName = "";
    job.currentChunkLabel = "";
    job.message = message;
    job.chunks = rows(job.chunks).map((chunk) => (
      chunk?.status === "running"
        ? { ...chunk, status: "failed", completedAt, message }
        : chunk
    ));
  }
  return {
    recoveredCount: recoveredJobIds.length,
    recoveredJobIds: recoveredJobIds.filter(Boolean),
  };
}

// Project nested progress and counters together. A job for unrelated warehouses
// must not appear as the current user's job.
export function scopeOrderSyncJob(job, { scopes, connections }) {
  if (!job) return null;
  if (!scopes.warehouseIds.length && !scopes.countries.length && !scopes.skus.length) return job;
  const allowed = new Set(connections.map((item) => item.id));
  const warehouseIds = rows(job.warehouseIds).filter((id) => allowed.has(id));
  if (!warehouseIds.length) return null;
  const visible = (row) => warehouseIds.includes(row.warehouseId);
  const current = allowed.has(job.currentWarehouseId);
  const results = rows(job.results).filter(visible);
  const chunks = rows(job.chunks).filter(visible);
  const partial = warehouseIds.length !== rows(job.warehouseIds).length;
  const completed = chunks.filter((chunk) => ["completed", "failed"].includes(chunk.status));
  const hideCounts = scopes.skus.length > 0;
  return {
    id: job.id, status: job.status, days: job.days, reason: job.reason,
    incremental: job.incremental, chunkDays: job.chunkDays,
    createdAt: job.createdAt, startedAt: job.startedAt, completedAt: job.completedAt,
    warehouseIds,
    currentWarehouseId: current ? job.currentWarehouseId : "",
    currentWarehouseName: current ? job.currentWarehouseName : "",
    currentChunkLabel: current ? job.currentChunkLabel : "",
    results: hideCounts ? [] : results,
    chunks: hideCounts ? [] : chunks,
    totalChunks: partial ? chunks.length : job.totalChunks,
    completedChunks: partial ? completed.length : job.completedChunks,
    failedChunks: completed.filter((chunk) => chunk.status === "failed").length,
    totalOrders: hideCounts ? 0 : completed.reduce((sum, chunk) => sum + Number(chunk.orderCount || 0), 0),
    message: partial || hideCounts ? "" : job.message,
  };
}
