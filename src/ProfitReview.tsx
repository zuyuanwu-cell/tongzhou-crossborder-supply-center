import * as React from "react";
import { previewSupplementalCosts, fetchDashboardProfitRisk, type DashboardProfitRisk } from "./api";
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

type ReviewItem = ProfitReviewData["reasons"][number]["items"][number];

export function ProfitReview({ data, openCosts, openSources, initialReason, canManage, canRates, canViewProducts, busy, save }: {
  initialReason?: string; data: ProfitReviewData; openCosts: (sku: string) => void; openSources: () => void;
  canManage: boolean; canRates: boolean; canViewProducts: boolean; busy: boolean;
  save: (rows: Cost[], token: string) => Promise<number>;
}) {
  const [selection, select] = React.useState(initialReason || "");
  const [draft, setDraft] = React.useState<Record<string, { amount: string; date: string }>>({});
  const [preview, setPreview] = React.useState<(CostPreviewData & { rows: Cost[] }) | null>(null);
  const [pending, setPending] = React.useState(false);
  const [message, notify] = React.useState("");
  const reasons = data.unmatched ? [...data.reasons, data.unmatched] : data.reasons;
  const current = reasons.find(item => selection === "待补资料"
    ? !item.reason.endsWith("亏损") : item.reason === selection) || reasons[0];
  const costs = current?.reason === "缺产品成本" && canManage;
  const key = (item: ReviewItem) => JSON.stringify([item.sku, item.country, item.currency]);
  const rows = costs ? current.items.flatMap(item => {
    const entry = draft[key(item)];
    if (!entry?.amount) return [];
    return [{ sku: item.sku, countryKey: item.country, countryName: item.country, enabled: true,
      effectiveDate: entry.date, unitCostCny: Number(entry.amount) }];
  }) : [];
  const locked = busy || pending;
  async function check() {
    setPending(true);
    notify("");
    try {
      const result = await previewSupplementalCosts(rows);
      if (result.previous.some(Boolean)) {
        notify("所选生效日已有补录版本。请调整日期或到成本维护核对原记录，未写入。");
        return;
      }
      setPreview({ ...result, rows });
    } catch (error) {
      notify(error instanceof Error ? error.message : "预览失败，请重试。");
    } finally { setPending(false); }
  }
  async function confirm() {
    if (!preview || locked) return;
    setPending(true);
    try {
      const count = await save(preview.rows, preview.previewToken);
      notify("已写入 " + count + " 条成本。请查看新版分析结果。");
      setDraft({});
    } catch (error) {
      notify(error instanceof Error ? error.message : "请核对成本台账后重试。");
    } finally { setPending(false); setPreview(null); }
  }
  return <section className="tz-audit quality-review">
    <header><strong>数据校对中心</strong><span>利润异常 {data.affected.toLocaleString()} 行 · SKU 未匹配 {data.unmatched?.lines ?? 0} 行</span></header>
    <p>按当前筛选统计，各类问题可能涉及同一订单行。亏损只计入资料齐全的负值行。补录成本不会修正 SKU 匹配关系。</p>
    {message && <p role="status">{message}</p>}
    {preview ? <CostPreview data={preview} busy={locked} cancel={() => setPreview(null)} confirm={confirm} /> : current ? <>
      <nav aria-label="按异常原因查看">{reasons.map(item =>
        <button key={item.reason} disabled={pending} aria-pressed={current === item} onClick={() => select(item.reason)}>
          {item.reason} · {item.lines.toLocaleString()} 行
          <i style={{ width: (100 * item.lines / Math.max(data.affected, item.lines, 1)) + "%" }} />
        </button>)}</nav>
      <p>{current.reason}涉及 {current.count} 组记录，按订单行数显示前 {current.items.length} 组。</p>
      {costs && <p>只填写已确认的人民币单位成本。生效日默认取本次筛选中首次缺成本的日期，可能影响筛选外的订单。已有版本请到成本维护处理。</p>}
      <div><table>
        <thead><tr><th>SKU · 国家</th><th>订单行</th><th>件数</th><th>首次至末次</th><th>{current.reason.endsWith("亏损") ? "亏损额" : costs ? "单位成本（元）与生效日" : "核对建议"}</th></tr></thead>
        <tbody>{current.items.map(item => {
          const id = key(item);
          const entry = draft[id] || { amount: "", date: item.first };
          const title = item.sku + " " + item.country;
          return <tr key={id}>
            <td>{item.sku || "缺 SKU"}<small>{item.country || "未知"}{item.currency && " · " + item.currency}</small></td><td>{item.lines}</td><td>{item.quantity}</td>
            <td>{item.first === item.last ? item.first : item.first + " 至 " + item.last}</td>
            <td>{current.reason.endsWith("亏损") ? "¥" + item.loss.toFixed(2)
              : current.reason === "SKU 未匹配" ? !item.sku ? "先补源订单 SKU" : canViewProducts ? <a href="#products">核对产品库与国家 SKU</a> : "联系产品管理员核对 SKU"
              : current.reason === "缺产品成本" && (!item.sku || !item.country) ? "先补订单 SKU 和国家"
              : costs ? <aside>
                <input type="number" min="0" step="any" disabled={locked} placeholder="待填写" aria-label={title + " 单位成本"} value={entry.amount}
                  onChange={e => setDraft({ ...draft, [id]: { ...entry, amount: e.target.value } })} />
                <input type="date" disabled={locked} aria-label={title + " 生效日"} value={entry.date}
                  onChange={e => setDraft({ ...draft, [id]: { ...entry, date: e.target.value } })} />
              </aside>
              : ["缺产品成本", "缺包装规则"].includes(current.reason)
                ? <button onClick={() => openCosts(current.reason === "缺产品成本" ? item.sku : "")}>查看成本维护</button>
              : ["缺币种或汇率", "缺成本汇率"].includes(current.reason) ? !item.currency ? "先补源数据币种" : canRates
                ? <button onClick={() => document.getElementById("quality-rates")?.scrollIntoView({ block: "center" })}>核对汇率</button>
                : "核对币种和当日汇率"
              : <button onClick={openSources}>核对交易来源</button>}</td>
          </tr>;
        })}</tbody>
      </table></div>
      {costs && <footer>
        <button disabled={locked} onClick={() => openCosts("")}>成本维护与 CSV 导入</button>
        <button disabled={locked || !rows.length} onClick={() => setDraft({})}>清空填写</button>
        <button className="apply" disabled={locked || !rows.length || rows.some(row => !row.effectiveDate || !(row.unitCostCny > 0))}
          onClick={check}>预览补录 {rows.length} 条</button>
      </footer>}
    </> : <p>当前范围没有发现缺项或亏损行。</p>}
  </section>;
}

type RiskState = DashboardProfitRisk | { state: "loading" | "error" };

export function useDashboardRisk(enabled: boolean, summary: object | null) {
  const [risk, setRisk] = React.useState<RiskState>({ state: "loading" });
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    if (!enabled || !summary) return;
    setRisk({ state: "loading" });
    const controller = new AbortController();
    let timer: number;
    let polls = 0;
    async function load() {
      try {
        const value = await fetchDashboardProfitRisk(controller.signal);
        if (controller.signal.aborted) return;
        setRisk(value);
        if (value.state === "updating" && polls++ < 12) timer = window.setTimeout(load, 5000);
      } catch {
        if (!controller.signal.aborted) setRisk({ state: "error" });
      }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [enabled, summary, attempt]);
  return { risk, retry };
}

export function RiskStrip({ risk, retry, open }: { risk: RiskState; retry: () => void; open: (reason: string) => void }) {
  const ready = risk.state === "ready" ? risk : null;
  const n = (value: number) => value.toLocaleString("zh-CN");
  const time = ready?.materializedAt ? new Date(ready.materializedAt).toLocaleString("zh-CN", { hour12: false }) : "";
  const hint = risk.state === "loading" ? "正在读取已完成的分析"
    : risk.state === "updating" ? "后台正在重算，请稍候"
    : risk.state === "error" ? "暂时无法读取利润风险"
    : ready ? "近 90 天没有可见订单行" : "尚无分析快照，请进入经营贡献生成";
  return <section className="panel risk-strip" aria-label="利润校对">
    <div className="risk-intro">
      <h2>利润校对</h2>
      <span>{ready ? ready.filters.dateFrom + " 至 " + ready.filters.dateTo : "近 90 天"}</span>
      {time && <small>快照更新于 {time}</small>}
    </div>
    {ready && ready.total ? <>
      <div className="risk-coverage">
        <b>{n(ready.total)} 行</b>
        <div aria-hidden="true">
          <i style={{ flex: ready.total - ready.missing - ready.negative }} />
          <i style={{ flex: ready.missing }} />
          <i style={{ flex: ready.negative }} />
        </div>
        <small>{ready.total === ready.missing ? "暂无可计算利润的明细" : `资料齐全且未亏损 ${n(ready.total - ready.missing - ready.negative)} 行`}</small>
      </div>
      <button type="button" onClick={() => open(ready.missingCost ? "缺产品成本" : "待补资料")} className="risk-missing">
        <span>待补资料 <b>{n(ready.missing)}</b> 行</span>
        <small>其中缺产品成本 {n(ready.missingCost)} 行 ↗</small>
      </button>
      <button type="button" onClick={() => open(ready.contributionLoss ? "贡献亏损" : ready.grossLoss ? "毛利亏损" : "全部")} className="risk-negative">
        {ready.total === ready.missing ? <>
          <span>测算亏损 <b>—</b></span>
          <small>资料不足，暂无法判断 ↗</small>
        </> : <>
          <span>测算亏损 <b>{n(ready.negative)}</b> 行</span>
          <small>贡献亏损 {n(ready.contributionLoss)} · 毛利亏损 {n(ready.grossLoss)} ↗</small>
        </>}
      </button>
    </> : <div className="risk-placeholder" role="status">
      {hint}
      {risk.state !== "loading" && <button type="button" onClick={retry}>重新检查</button>}
    </div>}
    <button type="button" className="risk-all" onClick={() => open("全部")}>查看明细 ↗</button>
  </section>;
}
