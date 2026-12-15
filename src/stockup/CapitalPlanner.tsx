import * as React from "react";
import { fetchStockupCapital, type StockupCapital, type StockupRecommendation as Item } from "../api";

const yuan = (n: number) => n.toLocaleString("zh-CN", { style: "currency", currency: "CNY" });
const quoteKey = (item: { sku: string; country: string; unit: string }) =>
  JSON.stringify([item.country, item.sku, item.unit]);

type Draft = { quantity: string; price?: string };
export type BudgetLines = Map<string, Draft>;
export const itemKey = (row: Item) => row.recommendationKey || quoteKey(row);

function SlowStock({ data }: { data: StockupCapital }) {
  const [keyword, setKeyword] = React.useState("");
  const [limit, setLimit] = React.useState(10);
  const matches = data.slow.filter(row => [row.sku, row.country, row.status].some(v => v?.toLowerCase().includes(keyword.trim().toLowerCase())));
  const count = data.slow.filter(row => row.value == null).length;
  const classified = data.complete && data.evaluated > 0 && (!count || data.slow.length > count);
  const ratio = data.knownValue > 0 && classified ? 100 * data.slowValue / data.knownValue : null;
  return <>
    <div className="capital-metrics">
      <div>已计价可售库存<b>{data.inventorySyncedAt && (data.knownValue > 0 || !data.missing) ? yuan(data.knownValue) : "—"}</b>
        <small>{data.missing} 项缺价或库存待核对</small></div>
      <div>慢销与滞销占用<b>{classified ? yuan(data.slowValue) : "—"}</b>
        <small>识别到 {data.slow.length} 项，其中 {count} 项未计价</small></div>
      <div>占已计价可售货值<b>{ratio === null ? "—" : ratio.toFixed(1) + "%"}</b>
        <small>{data.uncertain} 项未参与动销判断</small></div>
    </div>
    <p>按当前动销仓库范围和 {data.date} 生效的成本估算，仅含可售库存。库存同步 {data.inventorySyncedAt ? new Date(data.inventorySyncedAt).toLocaleString("zh-CN") : "暂无"}，订单同步 {data.orderSyncedAt ? new Date(data.orderSyncedAt).toLocaleString("zh-CN") : "暂无"}。</p>
    {!data.complete ? <p role="status">订单或库存同步不完整，暂不判断慢销和滞销。</p> :
      !data.evaluated ? <p role="status">暂无可判断动销的可售库存，请核对 SKU、国家和同步范围。</p> :
      data.slow.length > 0 && <details className="capital-drill">
        <summary>按占用金额查看慢销与滞销明细 · {data.slow.length} 项</summary>
        <input placeholder="搜索 SKU、国家、慢销或滞销" aria-label="搜索资金占用" value={keyword} onChange={e => { setKeyword(e.target.value); setLimit(10); }} />
        <div><table>
          <thead><tr><th>SKU / 国家</th><th>状态</th><th>可售</th><th>30 / 90 天销量</th><th>可售天数</th><th>占用估算</th></tr></thead>
          <tbody>{matches.slice(0, limit).map((row, i) => <tr key={i}>
            <td>{row.sku} · {row.country}</td><td>{row.status}</td><td>{row.availableQty} {row.unit}</td>
            <td>{row.sales30} / {row.sales90}</td><td>{row.daysCover ?? "—"}</td><td>{row.value == null ? "待核价" : yuan(row.value)}</td>
          </tr>)}</tbody>
        </table></div>
        {!matches.length && <p>没有匹配的记录。</p>}
        {limit < matches.length && <button onClick={() => setLimit(limit + 20)}>再看 20 项</button>}
      </details>}
  </>;
}

export function CapitalPlanner({ rows, lines, setLines }: {
  rows: Item[]; lines: BudgetLines; setLines: React.Dispatch<React.SetStateAction<BudgetLines>>;
}) {
  const [budget, setBudget] = React.useState("");
  const [attempt, reload] = React.useReducer(n => n + 1, 0);
  const [data, setData] = React.useState<StockupCapital | null>();
  React.useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    fetchStockupCapital(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [attempt, rows]);
  const prices = React.useMemo(() => new Map(data?.quotes.map(q => [quoteKey(q), q])), [data]);
  const byKey = React.useMemo(() => new Map(rows.map(row => [itemKey(row), row])), [rows]);
  const entries = Array.from(lines, ([key, draft]) => {
    const row = byKey.get(key);
    const quote = row && prices.get(quoteKey(row));
    const price = draft.price ?? String(quote?.unitCost ?? "");
    const qty = Number(draft.quantity);
    const micros = Math.round(Number(price) * 1e6);
    const valid = row && row.netReplenishQty > 0 && !row.workflowDemandRecordId && row.decisionStatus !== "accepted"
      && Number.isSafeInteger(qty) && qty > 0 && micros > 0 && Number.isSafeInteger(micros)
      && /^\d+(?:\.\d{1,6})?$/.test(price);
    const cents = valid ? Number((BigInt(micros) * BigInt(qty) + 5000n) / 10000n) : null;
    return { row, key, draft, price, quote, cents: Number.isSafeInteger(cents) ? cents : null };
  });
  const unpriced = entries.filter(e => e.cents == null).length;
  const total = entries.reduce((sum, line) => sum + (line.cents ?? 0), 0);
  const budgetCents = Math.round(Number(budget) * 100);
  const remaining = /^\d+(?:\.\d{1,2})?$/.test(budget) && Number.isSafeInteger(budgetCents) && Number.isSafeInteger(total)
    ? budgetCents - total : null;
  function patch(key: string, update: Partial<Draft>) {
    setLines(old => new Map(old).set(key, { ...old.get(key)!, ...update }));
  }
  return <section className="capital-planner" aria-label="库存资金与采购预算">
    <header><h3>库存资金占用</h3><button onClick={reload}>刷新估值</button></header>
    {data ? <SlowStock data={data} /> : <p role="status">{data === null ? "货值读取失败，可重试或手动填写试算价格。" : "正在核对可售库存与成本…"}</p>}
    <header><h3>采购预算试算 · 已选 {lines.size} 项</h3>
      <label>预算（元） <input type="number" min="0" step="0.01" placeholder="输入金额" value={budget} onChange={e => setBudget(e.target.value)} /></label>
    </header>
    <p>从下方清单跨页加入。默认使用库存参考价，可临时改为采购报价。试算不含额外运费和税费，不会修改成本或采纳数量，离开页面后清空。</p>
    {!!lines.size && <>
      <div className="capital-table"><table>
        <thead><tr><th>SKU / 国家</th><th>净建议</th><th>试算数量</th><th>单价（元）</th><th>金额</th><th>操作</th></tr></thead>
        <tbody>{entries.map(({ key, row, draft, price, quote, cents }) => <tr key={key}>
          <td>{row ? row.sku + " · " + row.country : key}<small>{row && row.decisionStatus !== "accepted" && !row.workflowDemandRecordId ? "" : "建议已变化，请移除"}</small></td>
          <td>{row?.netReplenishQty} {row?.unit}</td>
          <td><input type="number" min="1" step="1" aria-label={key + " 试算数量"} value={draft.quantity} onChange={e => patch(key, { quantity: e.target.value })} /></td>
          <td><input type="number" min="0" step="any" aria-label={key + " 试算单价"} placeholder="待核价" value={price} onChange={e => patch(key, { price: e.target.value })} />
            <small>{draft.price != null ? "手填报价" : quote?.source || "无匹配参考价"}</small></td>
          <td>{cents == null ? "待核对" : yuan(cents / 100)}</td>
          <td><button onClick={() => setLines(old => { const next = new Map(old); next.delete(key); return next; })}>移除</button></td>
        </tr>)}</tbody>
      </table></div>
      <div className="capital-result" role="status">
        <strong>已计价合计 {unpriced === entries.length || !Number.isSafeInteger(total) ? "—" : yuan(total / 100)}</strong>
        {remaining !== null && remaining < 0 ? <b className="check-loss">超出预算 {yuan(-remaining / 100)}</b> :
          unpriced ? null : remaining == null ? "请填写有效预算" : <b>预算剩余 {yuan(remaining / 100)}</b>}
        {!Number.isSafeInteger(total) && <span>合计超出可计算范围</span>}
        {!!unpriced && <span>{unpriced} 项未计入，请使用正整数数量和最多 6 位小数的正单价，并核对建议状态</span>}
      </div>
    </>}
  </section>;
}
