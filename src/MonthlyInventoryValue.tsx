import React from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Coins, Download, LockKeyhole, RefreshCw, Search } from "lucide-react";
import {
  downloadMonthlyInventoryValue, fetchMonthlyInventoryValue, fetchMonthlyInventoryValueDetails, updateMonthlyInventoryValue,
} from "./api";
import type { InventoryValuePageResult, MonthlyValueFilters, MonthlyValueRow, MonthlyValueSummary } from "./api";

const quantity = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const timestamp = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium", hour12: false });
const countries: Record<string, string> = { RU: "俄罗斯", ID: "印度尼西亚", MY: "马来西亚", VN: "越南" };
const countryAliases: Record<string, string> = {
  "俄罗斯": "RU", "俄罗斯联邦": "RU", "印尼": "ID", "印度尼西亚": "ID", "马来西亚": "MY", "马来": "MY", "越南": "VN",
  indonesia: "ID", malaysia: "MY", vietnam: "VN", russia: "RU",
};
const costBasis: Record<string, string> = { current_direct_price: "直营供货价", effective_dated_warehouse_cost: "仓库加权供货价", effective_dated_manual_cost: "历史补录成本", missing: "缺失" };
const qty = (value: number | null) => value === null ? "—" : quantity.format(value);
const money = (value: number | null) => value === null ? "—" : currency.format(value / 100);
const dateTime = (value: string) => value ? timestamp.format(new Date(value)) : "—";
const isAbort = (error: unknown) => error instanceof Error && error.name === "AbortError";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "读取货值失败，请重试。";

function MonthTrend({ summary, select }: { summary: MonthlyValueSummary; select: (month: string) => void }) {
  const max = Math.max(1, ...summary.trend.map((point) => point.confirmedCents || 0));
  return <section className="iv-panel iv-month-trend">
    <header><h2>月度货值趋势</h2><span>浅色柱为已核实小计 · 锁定版本带锁标识</span></header>
    <div className="iv-month-bars">
      {summary.trend.map((point) => {
        const label = point.status === "in_progress" ? "进行中" : point.confirmedCents === null ? "缺快照" : money(point.valueCents ?? point.confirmedCents);
        return <button key={point.month} type="button" className={point.month === summary.month ? "active" : ""} onClick={() => select(point.month)}
          aria-pressed={point.month === summary.month} title={point.month + " · " + label}>
          <span className="iv-month-bar-track"><span className={point.valueCents === null ? "partial" : ""} style={{ height: point.confirmedCents === null ? "0" : Math.max(2, point.confirmedCents / max * 100) + "%" }} /></span>
          <strong>{point.month.slice(2)}</strong><small>{point.status === "confirmed" && <LockKeyhole size={11} />}{label}</small>
        </button>;
      })}
    </div>
  </section>;
}

function SkuValuation({ row, label }: { row: MonthlyValueRow["current"]; label: string }) {
  return <div>
    <strong>{label}</strong>
    {row ? <>
      <p>{row.costBasis in costBasis ? costBasis[row.costBasis] : row.costBasis} · {row.reliability === "confirmed" ? "已核实" : row.reliability === "estimated" ? "当前价格追溯估算" : "缺历史成本或汇率"}</p>
      <p>单位成本 {row.unitCostCny === null ? "—" : "¥" + row.unitCostCny.toFixed(6)} · 成本生效日 {row.costEffectiveDate || "—"} · {row.costEvidence || "无成本凭据"}</p>
      {row.costRevision && <p>成本版本时间 {row.costRevision}</p>}
      <p>原币单价 {row.foreignUnitCost ?? "—"} {row.currency} · 汇率 {row.rateToCny ?? "—"} · 汇率日期 {row.rateEffectiveDate || "—"}</p>
      <p>可售 {qty(row.availableQty)} · 锁定 {qty(row.lockedQty)} · 在途 {qty(row.inTransitQty)}（{money(row.transitValueCents)}） · 待入库 {qty(row.waitInQty)} · 不良 {qty(row.faultyQty)} · 暂存 {qty(row.temporaryQty)}</p>
      <p>快照 {dateTime(row.capturedAt)} · {row.source}</p>
    </> : <p>该期快照无此 SKU 明细。</p>}
  </div>;
}

export function MonthlyInventoryValue() {
  const [input, setInput] = React.useState<MonthlyValueFilters>({});
  const [applied, setApplied] = React.useState<MonthlyValueFilters>({});
  const [summary, setSummary] = React.useState<MonthlyValueSummary | null>(null);
  const [details, setDetails] = React.useState<(InventoryValuePageResult & { rows: MonthlyValueRow[] }) | null>(null);
  const [page, setPage] = React.useState(1);
  const [expanded, setExpanded] = React.useState("");
  const [error, setError] = React.useState("");
  const [detailError, setDetailError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [revisionMode, setRevisionMode] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [notice, setNotice] = React.useState("");

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setSummary(null);
    fetchMonthlyInventoryValue(applied, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setSummary(result);
      setInput((current) => ({ ...current, month: result.month }));
      setLoading(false);
    }).catch((error) => {
      if (!isAbort(error) && !controller.signal.aborted) {
        setError(errorMessage(error));
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [applied]);

  const pinned = React.useMemo<MonthlyValueFilters | null>(() => summary && ({
    ...applied, month: summary.month, versionId: summary.version?.id || "",
    previousVersionId: summary.previousVersion?.id || "",
  }), [applied, summary]);

  React.useEffect(() => {
    setDetails(null);
    setDetailError("");
    setExpanded("");
    if (!pinned || !summary?.total) return;
    const controller = new AbortController();
    fetchMonthlyInventoryValueDetails({ ...pinned, page }, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetails(result);
    }).catch((error) => { if (!isAbort(error) && !controller.signal.aborted) setDetailError(errorMessage(error)); });
    return () => controller.abort();
  }, [pinned, summary?.total, page]);

  function apply(filters: MonthlyValueFilters) {
    setSummary(null);
    setDetails(null);
    setPage(1);
    setApplied(filters);
  }

  function chooseMonth(month: string) {
    const filters = { ...applied, month, versionId: undefined };
    setInput(filters);
    apply(filters);
  }

  async function mutate(action: "confirm" | "rebuild") {
    if (!summary || busy) return;
    if (action === "confirm" && !window.confirm(`确认锁定 ${summary.month} V${summary.version?.version}？`)) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await updateMonthlyInventoryValue(action, { month: summary.month, versionId: summary.versions[0]?.id, reason });
      setNotice(action === "confirm" ? "月结版本已锁定。" : result.changed ? "已生成新的核算草稿。" : "已重新核对，快照及成本依据一致。");
      setReason("");
      setRevisionMode(false);
      apply({ ...applied, month: summary.month, versionId: result.versionId });
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function exportExcel() {
    if (!pinned || busy) return;
    setBusy(true);
    setNotice("");
    try { await downloadMonthlyInventoryValue(pinned); }
    catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }

  const options = summary?.options || [];
  const countryOptions = [...new Set(options.map((option) => countryAliases[option.country] || option.country))];
  const total = summary?.currentTotal;

  return <>
    <form className="iv-toolbar iv-month-toolbar" onSubmit={(event) => { event.preventDefault(); apply({ ...input }); }}>
      <label>月份<input type="month" min={summary?.firstMonth || "2026-01"} max={summary?.nowMonth} value={input.month || ""}
        onChange={(event) => setInput({ ...input, month: event.target.value, versionId: undefined })} /></label>
      <label>国家<select value={input.country || ""} onChange={(event) => setInput({ ...input, country: event.target.value, warehouseId: "" })}>
        <option value="">全部国家</option>
        {countryOptions.map((country) => <option key={country} value={country}>{countries[country] || country}</option>)}
      </select></label>
      <label>仓库<select value={input.warehouseId || ""} onChange={(event) => setInput({ ...input, warehouseId: event.target.value })}>
        <option value="">全部仓库</option>
        {options.filter((item) => !input.country || (countryAliases[item.country] || item.country) === input.country).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select></label>
      <label>SKU 或产品<input type="search" value={input.keyword || ""} onChange={(event) => setInput({ ...input, keyword: event.target.value })} /></label>
      <button type="submit" className="iv-primary" disabled={loading}><Search size={16} />查询</button>
      <button type="button" disabled={busy || !summary?.version} onClick={() => void exportExcel()}><Download size={16} />导出 Excel</button>
    </form>
    {notice && <div className="iv-message" role="status">{notice}</div>}
    {loading && <div className="iv-empty" role="status"><RefreshCw className="spin" size={20} />正在读取月结快照</div>}
    {error && <div className="iv-completeness partial" role="alert"><AlertTriangle size={17} />{error}<button type="button" onClick={() => apply({ ...applied })}>重试</button></div>}
    {summary && total && <>
      <section className={`iv-completeness ${total.complete ? "ready" : "partial"}`}>
        {total.complete ? <Coins size={18} /> : <AlertTriangle size={18} />}
        <div>
          <strong>{summary.inProgress ? "当月进行中" : total.complete ? "在库货值已核实" : "月结覆盖待补齐"}</strong>
          <span>{summary.inProgress ? `计划于 ${summary.boundary.date} 北京时间 03:00 采集期末快照。` :
            `期末基准 ${summary.boundary.date}${summary.boundary.basis === "formal" ? " 北京时间 03:00 正式快照" : " 各仓最早留存快照"} · 库存覆盖 ${total.warehousesKnown}/${total.warehousesExpected} 仓 · 缺历史成本 ${total.missingCostCount} SKU · 估算 ${total.estimatedCostCount} SKU`}</span>
          {summary.version?.status === "confirmed" && <span>锁定人 {summary.version.confirmedBy} · {dateTime(summary.version.confirmedAt)}（北京时间）</span>}
          {summary.version?.reason && <span>版本说明 {summary.version.reason}</span>}
          {summary.previousVersion && <span>对比 {summary.previousMonth} V{summary.previousVersion.version} · {summary.previousVersion.status === "confirmed" ? "已锁定" : "待确认"}</span>}
        </div>
      </section>
      <section className="iv-toolbar iv-month-actions">
        {summary.versions.length > 0 && <label>月结版本<select aria-label="月结版本" value={summary.version?.id || ""} onChange={(event) => apply({ ...applied, month: summary.month, versionId: event.target.value })}>
          {summary.versions.map((version) => <option value={version.id} key={version.id}>V{version.version} · {version.status === "confirmed" ? "已锁定" : "待确认"}</option>)}
        </select></label>}
        <button type="button" disabled={busy} onClick={() => apply({ ...applied })}><RefreshCw size={15} />刷新</button>
        {summary.permissions.manage && !summary.inProgress && <>
          <button type="button" disabled={busy} onClick={() => setRevisionMode(!revisionMode)}>重新核算</button>
          <button type="button" className="iv-primary" disabled={busy || !summary.canConfirm} onClick={() => void mutate("confirm")}><LockKeyhole size={15} />财务确认并锁定</button>
        </>}
        {revisionMode && summary.permissions.manage && !summary.inProgress && <label>核算原因<input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          <button type="button" disabled={busy || Boolean(summary.version && !reason.trim())} onClick={() => void mutate("rebuild")}>生成草稿</button></label>}
      </section>
      <section className="iv-kpis">
        <article><span>期末在库货值</span><strong>{money(total.valueCents)}</strong><small>可售 + 锁定 · {qty(total.onHandQty)} 件已覆盖库存</small></article>
        <article><span>上月期末货值</span><strong>{money(summary.previousTotal.valueCents)}</strong><small>{summary.previousMonth}</small></article>
        <article><span>环比差额</span><strong>{money(summary.changeCents)}</strong><small>按所选范围核对两期</small></article>
        <article><span>数量变化影响</span><strong>{money(summary.quantityCents)}</strong><small>按上月单位成本计价 · 新增 SKU 按本月成本</small></article>
        <article><span>单价与汇率影响</span><strong>{money(summary.priceCents)}</strong><small>同一 SKU 单位人民币成本变化</small></article>
        <article><span>已核实 / 估算小计</span><strong>{money(total.confirmedCents)}</strong><small>另有估算 {money(total.estimatedCents)}</small></article>
        <article><span>在途货值</span><strong>{money(total.transitValueCents)}</strong><small>{qty(total.inTransitQty)} 件在途</small></article>
        <article><span>待入库 / 不良 / 暂存</span><strong>{qty(total.waitInQty)} / {qty(total.faultyQty)} / {qty(total.temporaryQty)}</strong><small>分别显示库存数量</small></article>
      </section>
      <MonthTrend summary={summary} select={chooseMonth} />
      <section className="iv-panel">
        <header><h2>各仓月结与快照覆盖</h2></header>
        <div className="iv-month-table"><table>
          <thead><tr><th>仓库</th><th>快照时间（北京时间）</th><th>期末件数</th><th>已核实小计</th><th>估算小计</th><th>上月货值</th><th>本月货值</th><th>环比</th><th>成本覆盖</th></tr></thead>
          <tbody>{summary.coverage.map(({ current, previous, changeCents }) => <tr key={current.warehouseId}>
            <th scope="row"><button type="button" className="iv-month-link" onClick={() => {
              const filters = { ...applied, month: summary.month, warehouseId: current.warehouseId };
              setInput(filters);
              apply(filters);
            }}>{current.warehouseName}</button></th>
            <td>{current.known ? dateTime(current.capturedAt) : summary.inProgress ? "待采集" : "缺快照"}<small>{current.source}</small></td>
            <td>{qty(current.onHandQty)}</td><td>{money(current.confirmedCents)}</td><td>{money(current.estimatedCents)}</td>
            <td>{money(previous.valueCents)}</td><td>{money(current.valueCents)}</td><td>{money(changeCents)}</td>
            <td>{current.known ? `已核实 ${qty(current.knownQty)} 件 · 缺成本 ${current.missingCostCount} · 估算 ${current.estimatedCostCount}` : "—"}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="iv-panel">
        <header><h2>仓库 SKU 明细</h2><span>共 {summary.total} 条 · 金额为人民币</span></header>
        <div className="iv-month-table"><table>
          <thead><tr><th>SKU / 产品</th><th>上月件数</th><th>本月件数</th><th>上月货值</th><th>本月货值</th><th>环比</th><th>数量影响</th><th>单价与汇率影响</th></tr></thead>
          <tbody>{details?.rows.map((row) => {
            const key = JSON.stringify([row.warehouseId, row.sku]);
            const open = key === expanded;
            return <React.Fragment key={key}>
              <tr><th scope="row"><button className="iv-month-link" type="button" aria-expanded={open} onClick={() => setExpanded(open ? "" : key)}>{row.sku} · {row.productName}</button><small>{row.warehouseName}</small></th>
                <td>{qty(row.startQty)}</td><td>{qty(row.endQty)}</td><td>{money(row.startValue)}</td>
                <td>{row.current?.reliability === "estimated" && row.endValue === null ? <>{money(row.current.valueCents)}<small>追溯估算</small></> : money(row.endValue)}</td>
                <td>{money(row.changeCents)}</td><td>{money(row.quantityCents)}</td><td>{money(row.priceCents)}</td></tr>
              {open && <tr><td colSpan={8}><div className="iv-month-sku-sources"><SkuValuation row={row.current} label="本月快照" /><SkuValuation row={row.previous} label="上月快照" /></div></td></tr>}
            </React.Fragment>;
          })}</tbody>
        </table></div>
        {detailError && <div className="iv-message" role="alert">{detailError}<button type="button" onClick={() => apply({ ...applied })}>重试</button></div>}
        {!details && !detailError && <div className="iv-empty compact">{summary.total ? "正在读取明细…" : "当前筛选无月结明细"}</div>}
        {details && <footer className="iv-pager">
          <button type="button" aria-label="上一页" disabled={details.page <= 1} onClick={() => { setDetails(null); setPage(details.page - 1); }}><ChevronLeft size={16} /></button>
          <span>第 {details.page} / {Math.max(1, Math.ceil(details.total / details.pageSize))} 页</span>
          <button type="button" aria-label="下一页" disabled={details.page * details.pageSize >= details.total} onClick={() => { setDetails(null); setPage(details.page + 1); }}><ChevronRight size={16} /></button>
        </footer>}
      </section>
    </>}
  </>;
}
