export function leadTimeDays(country) {
  const normalized = country;
  if (/俄罗斯/.test(normalized)) return 55;
  if (/印度尼西亚|印尼/.test(normalized)) return 35;
  if (/马来西亚|越南/.test(normalized)) return 30;
  return 35;
}

export function statusFor({ availableQty, sales7, sales30, sales90, dailyWeighted, daysCover, leadDays }) {
  daysCover ??= 9999;
  if (availableQty <= 0 && (sales7 > 0 || sales30 > 0 || sales90 > 0)) return "缺货";
  if (dailyWeighted > 0 && daysCover <= leadDays + 10) return "补货预警";
  if (availableQty > 0 && sales30 === 0) return "滞销";
  if (availableQty > 0 && sales90 <= 2) return "滞销";
  if (dailyWeighted > 0 && daysCover > 90) return "慢销";
  if (sales90 === 0 && availableQty <= 0) return "无动销数据";
  return "健康";
}

export function suggestionFor(status, item) {
  if (status === "缺货") return "立即核查库存，确认是否有在途或可调拨库存。";
  if (status === "补货预警") return `建议按 ${item.targetCoverDays} 天覆盖量安排补货，参考补货量 ${item.replenishQty}。`;
  if (status === "慢销") return "库存覆盖过高，建议暂停补货并评估促销或调价。";
  if (status === "滞销") return "近 30 天动销不足，建议检查渠道曝光、价格和是否清仓。";
  if (status === "无动销数据") return "暂无订单出库数据，先确认订单接口或 SKU 映射。";
  return "库存和销量处于可控区间。";
}
