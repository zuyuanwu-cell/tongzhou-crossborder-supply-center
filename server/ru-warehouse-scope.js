// Bind the self-operated warehouses to their existing connections. DD001 alone
// cannot identify an account: a customer can use the same physical facility.
export const selfIds = ["俄罗斯1仓-mqg56nga", "俄罗斯2仓-mqg5os1y"];
export const retiredId = "俄罗斯国投仓库-mrliiml0";
export const isRussian = w => w.providerId === "yunwms_ru" ||
  /^(俄罗斯|俄罗斯联邦|Russia|Russian Federation|RU|RUS|Россия)$/iu.test(String(w.country || "").trim());
export function allowedWarehouse(w) {
  return w.id !== retiredId && w.status !== "已停用" && w.businessScope !== "customer" &&
    (!isRussian(w) || selfIds.includes(w.id));
}
export function validateBusinessBinding(w, previous) {
  if (!allowedWarehouse({ ...w, status:"" }) || (!previous && selfIds.includes(w.id))) {
    throw Object.assign(Error("俄罗斯自营业务仅允许原有 1 仓和 2 仓。客户仓请在「俄罗斯仓月结」登记。"), { statusCode:400 });
  }
  const i = selfIds.indexOf(w.id);
  if (i !== -1 && (w.providerId !== "yunwms_ru" || w.warehouseCode !== ["MX001","DD001"][i])) {
    throw Object.assign(Error("自营仓绑定不匹配，请核实仓库归属。"), { statusCode:400 });
  }
}
export function withoutWarehouseRows(data, excluded, fields) {
  if (!data) return data;
  const result = { ...data };
  for (const field of fields) {
    if (Array.isArray(data[field])) result[field] = data[field].filter(r => !excluded.has(r.warehouseId));
  }
  return result;
}
export function businessJobs(input, excluded) {
  const jobs = (input.jobs || []).map(job => {
    if (!(job.warehouseIds || []).some(id => excluded.has(id)) &&
        ![...(job.chunks||[]),...(job.results||[])].some(x => excluded.has(x.warehouseId))) return job;
    const next = withoutWarehouseRows(job, excluded, ["chunks","results"]);
    next.warehouseIds = (job.warehouseIds || []).filter(id => !excluded.has(id));
    next.chunks ||= [];
    next.results ||= [];
    next.totalOrders = next.results.reduce((n,x)=>n+Number(x.orderCount||0),0);
    next.failedChunks = next.chunks.filter(x => x.status === "failed").length;
    const removed = (job.chunks||[]).length - next.chunks.length;
    next.totalChunks = Math.max(0, job.totalChunks - removed);
    next.completedChunks = next.chunks.filter(x => ["completed","failed","skipped"].includes(x.status)).length;
    if (excluded.has(job.currentWarehouseId)) {
      next.currentWarehouseId = ""; next.currentWarehouseName = ""; next.currentChunkLabel = "";
    }
    if (job.status === "partial" && !next.failedChunks && next.completedChunks === next.totalChunks && next.results.every(x=>x.ok))
      next.message = "原任务部分失败，停用仓已归档，当前自营仓均完成";
    return next;
  });
  return { ...input, jobs:jobs.filter(job=>!Array.isArray(job.warehouseIds)||job.warehouseIds.length) };
}

// Keep the original evidence on disk for audits. Scope the in-memory working copy.
export function scopeEvidence(store, excluded) {
  for (const month of Object.values(store?.months || {})) {
    for (const id of excluded) if (month.warehouses) delete month.warehouses[id];
    if (excluded.has(month.outboundCorrection?.warehouseId)) delete month.outboundCorrection;
    Object.assign(month,withoutWarehouseRows(month,excluded,["rows","shipments","returns","inbounds","issues"]));
  }
}
