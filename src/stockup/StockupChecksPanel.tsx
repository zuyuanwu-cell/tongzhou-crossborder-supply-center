import * as React from "react";
import { checkStockupRecommendations, type StockupChecks, type StockupRecommendation as Item } from "../api";

import { itemKey, CapitalPlanner, type BudgetLines } from "./CapitalPlanner";

const size = 20;
const count = (n: number) => Number.isFinite(n) ? n.toLocaleString("zh-CN") : "—";
const amount = (n: number) => n.toLocaleString("zh-CN", { style: "currency", currency: "CNY" });
const eligible = (item: Item) => item.decisionStatus !== "accepted" && !item.workflowDemandRecordId && item.netReplenishQty > 0;

function useChecks(rows: Item[]) {
  const [attempt, refresh] = React.useReducer(n => n + 1, 0);
  const [response, setResponse] = React.useState<{ rows: Item[]; data: StockupChecks | null }>();
  React.useEffect(() => {
    setResponse(undefined);
    const items = rows.filter(row => row.sku?.trim() && row.country?.trim()).map(({ sku, country }) => ({ sku, country }));
    if (!items.length) return;
    const controller = new AbortController();
    let timer: number;
    let tries = 0;
    async function run() {
      try {
        const data = await checkStockupRecommendations(items, controller.signal);
        if (controller.signal.aborted) return;
        setResponse({ rows, data });
        if (data.profit?.state === "updating" && tries++ < 10) timer = window.setTimeout(run, 4000);
      } catch {
        if (!controller.signal.aborted) setResponse({ rows, data: null });
      }
    }
    timer = window.setTimeout(run, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [rows, attempt]);
  return { checks: response?.rows === rows ? response.data : undefined, refresh };
}

export function StockupChecksPanel({ canViewCapital, rows, busy, canManage, decide, renderProduct, renderDetails }: {
  canViewCapital: boolean; rows: Item[]; busy: boolean; canManage: boolean;
  decide: (item: Item, action: "accept" | "abandon") => Promise<boolean>;
  renderProduct: (item: Item) => React.ReactNode;
  renderDetails: (item: Item) => React.ReactNode;
}) {
  const [opened, setOpened] = React.useState<boolean | null>(null);
  const [lines, setLines] = React.useState<BudgetLines>(new Map());
  const [threshold, setThreshold] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("全部");
  const [page, setPage] = React.useState(0);
  const [batch, setBatch] = React.useState(false);
  const [notice, setNotice] = React.useState("");
  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(item => (status === "全部" || (status === "待采纳" ? eligible(item) :
      status === "无需新增" ? item.netReplenishQty === 0 : item.status === status))
      && (!term || [item.sku, item.country, item.name, item.countrySku].some(v => v?.toLowerCase().includes(term))));
  }, [rows, search, status]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages - 1);
  const visible = React.useMemo(() => filtered.slice(current * size, (current + 1) * size), [filtered, current]);
  const { checks, refresh } = useChecks(visible);
  const profit = checks?.profit;
  const ready = profit?.state === "ready" ? profit : null;
  const pending = visible.filter(eligible);
  const low = (margin?: number | null) => margin != null && threshold !== "" && Number(threshold) >= 0 && Number(threshold) <= 100 && margin * 100 < Number(threshold);
  const belowFloor = visible.filter(row => row.sku?.trim() && row.country?.trim()).filter((row, index) => {
    const risk = ready?.items[index];
    return eligible(row) && (low(risk?.gross?.margin) || low(risk?.contribution?.margin));
  }).length;
  const disabled = busy || batch;
  async function acceptPage() {
    if (!pending.length || disabled || !window.confirm(`将本页 ${pending.length} 项净需求转入正式流程。${belowFloor ? `其中 ${belowFloor} 项低于利润提示线。` : ""}按原净建议采纳，试算数量不生效。请先核对采购待收及利润风险。确认采纳？`)) return;
    setBatch(true);
    setNotice("");
    let completed = 0;
    try {
      for (const item of pending) {
        if (!await decide(item, "accept")) {
          setNotice(`已完成 ${completed} 项，${item.sku} 未确认成功，后续 ${pending.length - completed - 1} 项未提交。请先核对正式需求。`);
          return;
        }
        completed++;
      }
      setNotice(`本次已采纳 ${completed} 项。`);
    } finally { setBatch(false); }
  }
  let index = -1;
  return <section id="supply-checks" tabIndex={-1} className="panel stockup-panel recommendation-queue-panel stock-check">
    <header>
      <h2>建议备货清单 <small>{filtered.length} / {rows.length} 项</small></h2>
      {canViewCapital && <button type="button" aria-expanded={Boolean(opened)} onClick={() => setOpened(!opened)}>
        {opened ? "收起试算" : "库存资金与采购预算"}{lines.size ? ` · ${lines.size} 项` : ""}
      </button>}
      <button type="button" onClick={refresh}>刷新核对数据</button>
      {canManage && <button type="button" className="primary" onClick={acceptPage} disabled={disabled || !pending.length}>
        {batch ? "正在采纳" : `采纳本页 ${pending.length} 项`}
      </button>}
    </header>
    {canViewCapital && opened !== null && <div hidden={!opened}>
      <CapitalPlanner rows={rows} lines={lines} setLines={setLines} />
    </div>}
    <p>净建议已扣除 WMS 在途及委外在产。采购待收按协同采购单扣除收货和取消数量，可能与在途重叠，仅作提示。</p>
    <div className="stock-filters">
      <input disabled={batch} aria-label="搜索备货建议" placeholder="搜索 SKU、产品或国家" value={search} onChange={e => { setPage(0); setSearch(e.target.value); }} />
      <select disabled={batch} aria-label="筛选备货建议" value={status} onChange={e => { setPage(0); setStatus(e.target.value); }}>
        {["全部","缺货","补货预警","待采纳","无需新增"].map(s => <option key={s}>{s}</option>)}
      </select>
      {(search || status !== "全部") && <button type="button" disabled={batch} onClick={() => { setSearch(""); setStatus("全部"); setPage(0); }}>清除筛选</button>}
      {ready && <label>低利润提示（%） <input className="margin-floor" type="number" min="0" max="100" step="0.1" aria-label="低利润提示" placeholder="选填" value={threshold} onChange={e => setThreshold(e.target.value)} /></label>}
      <button disabled={batch || !current} onClick={() => setPage(current - 1)}>上一页</button>
      <span>{current + 1} / {pages}</span>
      <button disabled={batch || current + 1 >= pages} onClick={() => setPage(current + 1)}>下一页</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {threshold && !(Number(threshold) >= 0 && Number(threshold) <= 100) && <p role="alert">提示比例请填写 0 至 100。</p>}
    {belowFloor > 0 && <p role="status">本页待采纳建议中有 {belowFloor} 项低于利润提示线，请先核对价格和费用。</p>}
    {checks === null && <p role="alert">核对数据读取失败，请刷新核对数据。</p>}
    {ready && <p>利润范围为可见店铺 · {ready.filters.dateFrom} 至 {ready.filters.dateTo} · 快照 {new Date(ready.materializedAt).toLocaleString("zh-CN")}。仅按相同 SKU 和国家匹配，缺资料行不计入金额。</p>}
    {visible.map(item => {
      const i = item.sku?.trim() && item.country?.trim() ? ++index : -1;
      const purchase = checks?.purchases?.[i];
      const risk = ready?.items[i];
      const key = itemKey(item);
      const fallback = i < 0 ? "缺 SKU 或国家" : checks === undefined ? "读取中…" : checks === null ? "暂不可用" : "无查看权限";
      return <article key={item.recommendationKey || item.id} className="stock-check-row">
        <div className="stock-identity">
          {renderProduct(item)}
          <div><strong>{item.sku || "缺 SKU"}</strong>{item.name !== item.sku && <small>{item.name}</small>}
            <small>{item.country} · {item.status}</small></div>
        </div>
        <div>
          <small>可售 / WMS 在途</small>
          <strong>{count(item.availableQty)} / {count(item.inTransitQty)} {item.unit}</strong>
          <small>近 7 / 30 天销量　{count(item.sales7)} / {count(item.sales30)}</small>
          <small>可售天数　{item.daysCover == null ? "—" : count(item.daysCover)}</small>
        </div>
        <div>
          <small>采购待收</small>
          <strong className={purchase?.orders ? "check-warn" : ""}>{purchase ? purchase.orders
            ? purchase.quantities.map(q => count(q.quantity) + q.unit).join(" / ") : "未查到待收单" : fallback}</strong>
          {!!purchase?.orders && <small className="check-warn">{purchase.orders} 张单 · 核对重复采购</small>}
          <small>委外在产　{count(item.outsourcingInProductionQty)} {item.unit}</small>
        </div>
        <div>
          <small>近 90 天利润</small>
          {risk ? <>
            {!risk.total ? <strong>无匹配订单</strong> : <>
              {risk.gross && <strong>毛利 {amount(risk.gross.amount)} · {risk.gross.lines} 行</strong>}
              {risk.contribution && <strong>贡献 {amount(risk.contribution.amount)} · {risk.contribution.lines} 行</strong>}
              {risk.gross?.margin != null && <small className={low(risk.gross.margin) ? "check-loss" : ""}>毛利率 {(risk.gross.margin * 100).toFixed(1)}%{low(risk.gross.margin) && " · 低于提示线"}</small>}
              {risk.contribution?.margin != null && <small className={low(risk.contribution.margin) ? "check-loss" : ""}>贡献率 {(risk.contribution.margin * 100).toFixed(1)}%{low(risk.contribution.margin) && " · 低于提示线"}</small>}
              {risk.total === risk.missing && <strong>暂无法判断</strong>}
              {!!risk.missing && <small className="check-warn">{risk.missing} 行待补资料</small>}
              {!!risk.negative && <small className="check-loss">{risk.negative} 行亏损 · 复核售价与成本</small>}
            </>}
          </> : <strong>{profit?.state === "updating" ? "后台更新中" : profit?.state === "unavailable" ? "暂无快照" : fallback}</strong>}
        </div>
        <div>
          <small>净建议</small><strong className="net">{count(item.netReplenishQty)} {item.unit}</strong>
          <small>原建议 {count(item.replenishQty)} {item.unit}</small>
          {canViewCapital && opened && eligible(item) && <button className="budget-add" aria-pressed={lines.has(key)} onClick={() => setLines(old => {
            const next = new Map(old);
            if (old.has(key)) next.delete(key);
            else next.set(key, { quantity: String(item.netReplenishQty) });
            return next;
          })}>{lines.has(key) ? "移出试算" : "加入试算"}</button>}
        </div>
        <div className="stock-choice">
          {item.workflowDemandRecordId ? <strong>已转入需求</strong> : item.decisionStatus === "accepted" ? <strong>已采纳</strong>
            : !canManage ? "只读" : !eligible(item) ? "无需新增" :
            <button className="primary" disabled={disabled} onClick={() => decide(item, "accept")}>采纳</button>}
          {canManage && !item.workflowDemandRecordId && <button disabled={disabled} onClick={() => decide(item, "abandon")}>放弃</button>}
        </div>
        <details>
          <summary>计算口径与仓库明细</summary>
          <div>{renderDetails(item)}</div>
          {item.warehouseBreakdown?.map(wh => <small key={wh.warehouseId}>{wh.warehouseName} · 可售 {count(wh.availableQty)} · 在途 {count(wh.inTransitQty)}</small>)}
        </details>
      </article>;
    })}
    {!visible.length && <p>{rows.length ? "未找到匹配的备货建议，请调整筛选条件。" : "暂无备货建议，请确认库存与订单同步状态。"}</p>}
  </section>;
}
