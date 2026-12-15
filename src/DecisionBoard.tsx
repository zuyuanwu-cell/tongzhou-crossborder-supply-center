import * as React from "react";
import { ChevronDown, ArrowRight } from "lucide-react";
import { fetchCapitalOverview, checkStockupRecommendations, type CapitalOverview, type DashboardProfitRisk, type StockupChecks } from "./api";

const money = (n: number) => n.toLocaleString("zh-CN", { style: "currency", currency: "CNY" });
const stamp = (time: string) => time ? new Date(time).toLocaleString("zh-CN", { hour12: false }) : "待同步";

export function DecisionBoard({ openBudget, openRisk, risk }: {
  openBudget: () => void;
  openRisk: (reason: string) => void;
  risk: DashboardProfitRisk | { state: "loading" | "error" } | null;
}) {
  const [expanded, toggle] = React.useState(false);
  const [attempt, refresh] = React.useReducer(n => n + 1, 0);
  const [data, setData] = React.useState<CapitalOverview | null>();
  const [checks, setChecks] = React.useState<StockupChecks | null>();
  React.useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setData(undefined);
      setChecks(undefined);
      try {
        const overview = await fetchCapitalOverview(signal);
        if (signal.aborted) return;
        if (!Array.isArray(overview.urgent)) throw new Error("overview unavailable");
        setData(overview);
        if (!overview.urgent.length) return;
        try {
          const items = overview.urgent.map(({ sku, country }) => ({ sku, country }));
          const result = await checkStockupRecommendations(items, signal);
          if (!signal.aborted) setChecks(result);
        } catch {
          if (!signal.aborted) setChecks(null);
        }
      } catch {
        if (!signal.aborted) setData(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [expanded, attempt]);

  const valued = data && data.inventorySyncedAt && (data.knownValue > 0 || !data.missing);
  const classified = data?.complete && data.evaluated > 0 && (!data.slowCount || data.slowCount > data.slowMissing);
  const losses = risk?.state === "ready" ? risk.topLosses : null;
  return <section className="panel decision-board">
    <button className="decision-toggle" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
      <strong>供应链经营驾驶舱</strong><span>补货优先级 · 滞销资金 · 亏损复核</span>
      <b>{expanded ? "收起" : "展开分析"} <ChevronDown size={16} /></b>
    </button>
    {expanded && (data === undefined ? <p role="status">正在估算可售库存货值…</p>
      : !data ? <p role="alert">暂时无法读取资金摘要。 <button onClick={refresh}>重试</button></p>
      : <>
        <div className="decision-summary">
          <span>已计价可售库存 <strong>{valued ? money(data.knownValue) : "—"}</strong></span>
          <span>慢销与滞销占用 <strong>{classified ? money(data.slowValue) : "—"}</strong></span>
          <span>缺价或库存待核对 <strong>{data.inventorySyncedAt ? data.missing + " 项" : "—"}</strong></span>
          <button onClick={refresh}>重新核对</button>
        </div>
        {!data.complete && <p role="status">库存或订单同步不完整，暂不判断补货与慢滞销。</p>}
        <div className="decision-columns">
          <article>
            <h3>优先核对补货 {data.complete && <small>{data.urgentCount} 项</small>}</h3>
            <small>缺货优先，再看可售天数 · 最多 3 项</small>
            {data.urgent.map((row, i) => {
              const purchase = checks?.purchases?.[i];
              const profit = checks?.profit?.state === "ready" ? checks.profit.items[i] : null;
              return <div key={i}>
                <strong>{row.sku} · {row.country}</strong>
                <span>{row.status} · 可售 {row.daysCover ?? "—"} 天 · 30 天销量 {row.sales30} {row.unit}</span>
                <small>{checks === undefined ? "核对中…" : !checks ? "核对失败，请重新核对" : <>
                  {!purchase ? "采购待收未知" : purchase.orders ? <b>待收 {purchase.orders} 单</b> : "未查到待收单"}
                  {" · "}{!profit?.total ? "利润待核对" : <>
                    {profit.negative > 0 && <b>亏损 {profit.negative} 行 </b>}
                    {profit.missing > 0 && <b>缺资料 {profit.missing} 行 </b>}
                    {!profit.negative && !profit.missing && "未见亏损行"}
                  </>}
                </>}</small>
              </div>;
            })}
            {!data.urgent.length && <p>{data.complete ? "已核实的商品中暂无补货预警" : "等待同步"}</p>}
          </article>
          <article>
            <h3>慢销与滞销 {data.complete && data.evaluated > 0 && <small>{data.slowCount} 项</small>}</h3>
            <small>按可售库存占用排序 · 最多 3 项</small>
            {data.slow.map((row, i) => <div key={i}>
              <strong>{row.sku} · {row.country}</strong>
              <span>{row.status} · 可售 {row.availableQty} {row.unit} · 90 天销量 {row.sales90}</span>
              <b>{row.value == null ? "待核价" : money(row.value)}</b>
            </div>)}
            {!data.slow.length && <p>{classified ? "已核实的商品中暂无慢销与滞销" : "暂无可判断的库存"}</p>}
            {!!data.slowMissing && <p>{data.slowMissing} 项未计价，未计入占用金额</p>}
          </article>
          {risk && <article>
            <h3>亏损复核</h3>
            <small>近 90 天仅累计亏损行，未抵扣盈利行</small>
            {losses?.map((row, i) => <div key={i}>
              <strong>{row.sku} · {row.country}</strong>
              <span>{row.metric} · {row.lines} 行</span>
              <b>{money(row.loss)}</b>
            </div>)}
            {!losses?.length && <p>{risk.state === "ready" && risk.total > risk.missing && !risk.negative
              ? "已核算的订单中未见亏损行" : "暂无可用排名，请查看利润校对"}</p>}
            {!!losses?.length && <button onClick={() => openRisk(losses[0].metric)}>查看{losses[0].metric}明细 <ArrowRight size={14} /></button>}
          </article>}
        </div>
        <footer>
          <small>库存同步 {stamp(data.inventorySyncedAt)} · 订单同步 {stamp(data.orderSyncedAt)} · {data.date} 成本估算<br/>
            {data.uncertain} 项可售库存未参与动销判断。采购前请核对在途、待收和利润资料。</small>
          <button onClick={openBudget}>备货建议与预算试算 <ArrowRight size={15} /></button>
        </footer>
      </>)}
  </section>;
}
