// YunWMS OPF is charged once per outbound order. Never use totalFee, shipping
// or a default rate in place of an absent operation charge.
const text = (value) => String(value ?? "").trim();
const isRmb = (value) => ["RMB", "CNY"].includes(text(value).toUpperCase());

function asCents(value) {
  const raw = text(value);
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const cents = Math.round((Number(raw) + Number.EPSILON) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function readYunOperationFee(order) {
  const lines = (Array.isArray(order.fee_items) ? order.fee_items : [])
    .filter((line) => text(line?.ft_code).toUpperCase() === "OPF");
  const raw = order.fee_details?.OPF;
  const currency = text(order.currency) || text(lines[0]?.currency_code);
  if (!isRmb(currency) || !lines.length && !text(raw)) return null;
  const summary = asCents(raw);
  if (text(raw) && summary == null) return null;
  let amount = 0;
  for (const line of lines) {
    const cents = asCents(line.amount);
    if (cents == null || !isRmb(line.currency_code || currency)) return null;
    amount += cents;
  }
  if (lines.length && summary != null && amount !== summary) return null;
  return (summary ?? amount) / 100;
}

const pending = (reason) => ({ status: "pending", reason, amountCny: null });

// Look up the exact reference again on submission, including when the original
// items came from the ERP or from an older WMS cache without a fee snapshot.
export async function actualOperationFee(order, connections, findOutboundOrder) {
  const choices = connections.filter((c) => c.providerId === "yunwms_ru");
  if (!choices.length) return null;
  const requested = text(order.warehouseId);
  const eligible = requested ? choices.filter((c) => c.id === requested) : choices;
  const ref = text(order.orderNumber);
  if (!ref || !eligible.length) return pending("请核对原单号和处理仓库");
  const results = await Promise.allSettled(eligible.map((c) => findOutboundOrder(c, ref)));
  if (results.some((item) => item.status === "rejected")) return pending("仓库查费失败，请稍后重新同步原单");
  const matches = results.map((item, i) => ({ order: item.value, warehouse: eligible[i] })).filter((m) => m.order?.found);
  if (matches.length !== 1) return pending(matches.length ? "多仓命中，请核实处理仓库" : "未找到对应的仓库出库记录");
  const { order: hit, warehouse } = matches[0];
  if (hit.actualReferenceNo !== ref || !hit.orderNo || hit.status !== "D" || !hit.shippedAt || /^0000-/.test(hit.shippedAt)) {
    return pending("仓库参考号不一致或尚未实际出库");
  }
  if (order.platform && hit.platform && !["WMS", text(hit.platform).toUpperCase()].includes(text(order.platform).toUpperCase())) {
    return pending("出库平台与原单不符");
  }
  if (!Number.isFinite(hit.operationFeeCny) || hit.operationFeeCny < 0) return pending("未取得可核对的人民币操作费");
  return {
    status: "confirmed", source: "YunWMS OPF", amountCny: hit.operationFeeCny,
    referenceNo: ref, orderNo: hit.orderNo, warehouseId: warehouse.id, warehouseName: warehouse.name,
    shop: hit.platformShop, shippedAt: hit.shippedAt, verifiedAt: new Date().toISOString(),
    items: hit.items.map(({ sku, quantity }) => ({ sku, quantity })),
  };
}

export function assertOperationFee(fee, order, originalItems) {
  if (fee?.status !== "confirmed") throw new Error(fee?.reason || "未取得实际操作费，请重新同步原单。");
  if (order.operationFee?.status !== "confirmed" || order.operationFee.warehouseId !== fee.warehouseId ||
      order.operationFee.orderNo !== fee.orderNo || order.operationFee.referenceNo !== fee.referenceNo ||
      order.operationFee.amountCny !== fee.amountCny || order.packagingFeeCny !== fee.amountCny) {
    throw new Error("实际操作费或出库单已变化，请重新同步原单后再提交。");
  }
  const quantities = new Map();
  for (const line of fee.items) quantities.set(line.sku, (quantities.get(line.sku) || 0) + line.quantity);
  for (const item of originalItems || []) {
    if (!Number(item.affectedQty)) continue;
    const sku = text(item.sku).toUpperCase();
    if (!Number.isSafeInteger(item.affectedQty) || item.affectedQty < 1 ||
        item.affectedQty > (quantities.get(sku) || 0) || item.affectedQty > item.orderedQty) {
      throw new Error("受影响的 SKU 或数量与仓库出库明细不一致，请重新核对。");
    }
    quantities.set(sku, quantities.get(sku) - item.affectedQty);
  }
}
