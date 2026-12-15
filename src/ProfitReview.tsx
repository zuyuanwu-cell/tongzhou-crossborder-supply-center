import * as React from "react";
import type { CostPreviewData, PerformanceSupplementalProductCost as Cost, ProfitReviewData } from "./api";

export function CostPreview({ data, busy, cancel, confirm }: {
  data: CostPreviewData & { rows: Cost[] }; busy: boolean; cancel: () => void; confirm: () => void;
}) {
  const [page, setPage] = React.useState(0);
  const [filter, setFilter] = React.useState("");
  const counts = new Map<string, number>();
  data.actions.forEach(action => counts.set(action, (counts.get(action) || 0) + 1));
  const changed = data.rows.length - (counts.get("不变") || 0);
  const indices = data.rows.map((_, i) => i).filter(i => !filter || filter === data.actions[i]);
  const describe = (row: Cost | null) => row
    ? <>{row.enabled ? "启用" : "停用"} · ¥{row.unitCostCny}<small>{row.productName || "无产品名"} · {row.note || "无备注"}</small></> : "—";
  return <section className="tz-audit">
    <header><strong>导入预览 · 尚未写入</strong>
      <select aria-label="筛选变更类型" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        <option value="">全部 {data.rows.length} 条</option>
        {Array.from(counts, ([key, count]) => <option key={key} value={key}>{key} {count} 条</option>)}
      </select>
    </header>
    <p>按 SKU、国家和生效日期匹配。空白产品名和备注会覆盖原值。筛选仅用于查看，确认后写入整批变化。</p>
    <div><table>
      <thead><tr><th>变更</th><th>SKU · 国家</th><th>生效日期</th><th>原记录</th><th>导入后</th></tr></thead>
      <tbody>{indices.slice(page * 20, page * 20 + 20).map(i => {
        const row = data.rows[i];
        return <tr key={i}><td>{data.actions[i]}</td><td>{row.sku} · {row.countryKey}</td><td>{row.effectiveDate}</td>
          <td>{describe(data.previous[i])}</td><td>{describe(row)}</td></tr>;
      })}</tbody>
    </table></div>
    <footer>
      <button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
      <span>{page + 1} / {Math.ceil(indices.length / 20)}</span>
      <button disabled={(page + 1) * 20 >= indices.length} onClick={() => setPage(page + 1)}>下一页</button>
      <button disabled={busy} onClick={cancel}>取消导入</button>
      <button className="apply" disabled={busy || !changed} onClick={confirm}>{changed ? `确认写入 ${changed} 条` : "无变化"}</button>
    </footer>
  </section>;
}

export function ProfitReview({ data, openCosts }: { data: ProfitReviewData; openCosts: (sku: string) => void }) {
  const [selection, select] = React.useState("");
  const current = data.reasons.find(item => item.reason === selection) || data.reasons[0];
  return <section className="tz-audit">
    <header><strong>利润异常追踪</strong><span>涉及 {data.affected.toLocaleString()} 个订单行</span></header>
    {current ? <>
      <p>按当前筛选统计，同一行可有多项原因。妙手分摊行检查经营贡献，其他行检查预估毛利。亏损仅统计资料齐全的负值行。</p>
      <nav aria-label="按异常原因查看">{data.reasons.map(item =>
        <button key={item.reason} aria-pressed={current === item} onClick={() => select(item.reason)}>
          {item.reason} · {item.lines.toLocaleString()} 行
          <i style={{ width: (100 * item.lines / data.affected) + "%" }} />
        </button>)}</nav>
      <p>{current.reason}涉及 {current.count} 组 SKU 与国家，按订单行数显示前 {current.items.length} 组。</p>
      <div><table>
        <thead><tr><th>SKU</th><th>国家</th><th>订单行</th><th>件数</th><th>首次至末次</th><th>{current.reason.endsWith("亏损") ? "亏损额" : "核对建议"}</th></tr></thead>
        <tbody>{current.items.map((item, i) => <tr key={i}>
          <td>{item.sku || "缺 SKU"}</td><td>{item.country || "未知"}</td><td>{item.lines}</td><td>{item.quantity}</td>
          <td>{item.first === item.last ? item.first : item.first + " 至 " + item.last}</td>
          <td>{current.reason.endsWith("亏损") ? "¥" + item.loss.toFixed(2)
            : current.reason === "缺产品成本" && !item.sku ? "先补订单 SKU"
            : ["缺产品成本", "缺包装规则"].includes(current.reason)
              ? <button onClick={() => openCosts(current.reason === "缺产品成本" ? item.sku : "")}>查看成本维护</button>
              : current.reason === "缺币种或汇率" ? "核对订单币种和当日汇率" : "核对交易明细及来源"}</td>
        </tr>)}</tbody>
      </table></div>
    </> : <p>当前范围没有发现缺项或亏损行。</p>}
  </section>;
}
