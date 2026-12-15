import * as React from "react";
import { fetchInventoryReview, type PerformanceAnalyticsPayload as Snapshot } from "./api";

export function ReviewDelta({ before, after, clear }: { before: Snapshot; after: Snapshot; clear: () => void }) {
  const same = JSON.stringify(before.filters) === JSON.stringify(after.filters);
  const ready = before.dataVersion && after.dataVersion && before.dataVersion !== after.dataVersion && !after.materializationStale;
  const metrics = (data: Snapshot) => [
    data.profitReview?.affected, data.quality.missingCostLines, data.quality.missingExchangeRateLines, data.quality.unmatchedProductLines,
  ];
  const previous = metrics(before);
  return <section className="tz-audit review-delta" role="status">
    <header><strong>最近一次修正前后 · 订单行</strong><button onClick={clear}>关闭对比</button></header>
    {!same ? <p>筛选条件已变化，恢复原筛选后可对比。</p>
      : !ready ? <p>正在等待新版分析结果，暂不计算变化。若长时间未更新，请重新查询。</p>
      : <><aside>{metrics(after).map((n, i) => <span key={i}>
        {["利润异常", "成本缺失", "汇率缺失", "SKU 未匹配"][i]}
        <strong>{previous[i] ?? "—"} → {n ?? "—"}</strong>
      </span>)}</aside><small>按相同筛选对比两版数据，期间订单同步等变化也会影响结果。</small></>}
  </section>;
}

export function InventoryReview({ filters }: { filters: Snapshot["filters"] }) {
  const [attempt, load] = React.useReducer(n => n + 1, 0);
  const [data, setData] = React.useState<Awaited<ReturnType<typeof fetchInventoryReview>> | null>();
  const { dateFrom, dateTo, warehouseId } = filters;
  React.useEffect(() => {
    if (!attempt) return;
    const controller = new AbortController();
    setData(undefined);
    fetchInventoryReview(dateFrom, dateTo, warehouseId, controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [attempt, dateFrom, dateTo, warehouseId]);
  const pending = attempt > 0 && data === undefined;
  return <section className="tz-audit">
    <header><strong>海外仓库存差异</strong><button disabled={pending} onClick={load}>
      {pending ? "核对中…" : attempt ? "重新核对库存" : "核对库存"}</button></header>
    <p>仅按日期和海外仓范围对账，不应用店铺、品牌等经营筛选。库存调整请核实仓库流水后在源系统处理。</p>
    {data === null && <p role="alert">未能读取库存对账，请重试。</p>}
    {data && <>
      <p>{data.from} 至 {data.to} · {data.warehouses} 个仓库 · <a href="#inventory-reconciliation">进入海外仓库存对账</a></p>
      {!data.warehouses ? <p>当前范围没有可核对的海外仓。</p> : !data.complete
        ? <p role="status">库存快照或流水不完整，以下差异仅供排查，暂不能确认盈亏。</p>
        : <p>发现 {data.count} 项仓库与 SKU 差异，按绝对差异量显示前 20 项。</p>}
      {!!data.items.length && <div><table>
        <thead><tr><th>仓库</th><th>SKU</th><th>理论库存</th><th>实际库存</th><th>差异</th></tr></thead>
        <tbody>{data.items.map((row, i) => <tr key={i}><td>{row.warehouseName}</td><td>{row.sku}</td>
          <td>{row.theoreticalInventoryQty}</td><td>{row.actualInventoryQty}</td><td>{row.varianceQty}</td></tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}
