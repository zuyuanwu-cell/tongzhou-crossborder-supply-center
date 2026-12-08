import React from "react";
import { Download, RefreshCw, Search } from "lucide-react";
import {
  downloadOverseasMonthlyReport, fetchOverseasMonthlyDetails, fetchOverseasMonthlyReport,
  type OverseasMonthlyDetailPage, type OverseasMonthlyIdentity, type OverseasMonthlyKind,
  type OverseasMonthlyMetric, type OverseasMonthlyMode, type OverseasMonthlyReport,
} from "./api";
const beijingDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });

const labels: Record<OverseasMonthlyMetric, string> = {
  shipped: "订单实际发货", received: "退货实收", restocked: "重新上架", awaitingReceipt: "退货未到仓",
  awaitingDisposition: "已到仓待处置", scrapped: "确认报废", otherOutbound: "其他出库",
};
const metrics = Object.keys(labels) as OverseasMonthlyMetric[];
const ranges: Record<OverseasMonthlyMode, string> = { shipment: "按发货月追踪", warehouse: "按仓库动作月对账" };
const kinds: Record<OverseasMonthlyKind, string> = { inbounds: "备货上架", shipments: "出库明细", returns: "退货明细", exceptions: "异常明细" };
const balanceMetrics = [
  ["inboundQty", "备货好品上架"], ["closingQty", "期末实存"], ["theoreticalQty", "试算期末"], ["variance", "实存－试算"],
  ["wmsClosingQty", "WMS 日账期末"], ["wmsVariance", "WMS 日账差"],
] as const;
const count = new Intl.NumberFormat("zh-CN");
const dateTime = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short", hourCycle: "h23" });
const displayDate = (value: string) => value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : "—";
const formatQty = (value: number | null | undefined) => value == null ? "—" : count.format(value);
const defaultMonth = () => {
  const today = beijingDate.format(new Date());
  const date = new Date(today.slice(0, 7) + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
};
const emptySelection = { kind: "returns" as OverseasMonthlyKind, warehouseId: "", sku: "", metric: "" };
const resultPageSize = 50;

export function OverseasMonthlyConsumptionPage() {
  const [month, setMonth] = React.useState(defaultMonth);
  const [mode, setMode] = React.useState<OverseasMonthlyMode>("warehouse");
  const [warehouseId, setWarehouseId] = React.useState("");
  const [keyword, setKeyword] = React.useState("");
  const [sku, setSku] = React.useState("");
  const [reload, setReload] = React.useState(0);
  const [report, setReport] = React.useState<OverseasMonthlyReport>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [exporting, setExporting] = React.useState(false);
  const [selection, setSelection] = React.useState(emptySelection);
  const [details, setDetails] = React.useState<OverseasMonthlyDetailPage>();
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState("");
  const [detailPage, setDetailPage] = React.useState(1);
  const [summaryPage, setSummaryPage] = React.useState(1);
  const detailHeading = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setReport(undefined);
    setSelection(emptySelection);
    setDetailPage(1);
    setSummaryPage(1);
    fetchOverseasMonthlyReport({ month, mode, warehouseId, sku }, controller.signal)
      .then(setReport).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [month, mode, warehouseId, sku, reload]);

  const snapshot = report?.snapshot;
  React.useEffect(() => {
    if (!snapshot) return;
    const controller = new AbortController();
    setDetails(undefined);
    setDetailError("");
    setDetailLoading(true);
    fetchOverseasMonthlyDetails({ ...selection, snapshot, page: String(detailPage) }, controller.signal)
      .then(setDetails).catch((failure: Error) => { if (!controller.signal.aborted) setDetailError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [snapshot, selection, detailPage]);

  function showDetail(kind: OverseasMonthlyKind, row?: OverseasMonthlyIdentity, metric?: OverseasMonthlyMetric) {
    setSelection({ kind, warehouseId: row?.warehouseId || "", sku: row?.sku || "", metric: metric || "" });
    setDetailPage(1);
    detailHeading.current?.scrollIntoView({ block: "start" });
    detailHeading.current?.focus({ preventScroll: true });
  }

  async function exportReport() {
    if (!report) return;
    setExporting(true);
    setError("");
    try {
      const blob = await downloadOverseasMonthlyReport(report.snapshot);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "海外仓月报_" + report.period.month + "_" + ranges[report.mode] + ".xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "导出失败");
    } finally {
      setExporting(false);
    }
  }

  const coverageWarning = report && (!report.completeness.shipments || !report.completeness.returns ||
    (report.mode === "warehouse" && !report.completeness.monthEnd));
  const getKind = (metric: OverseasMonthlyMetric) => metric === "shipped" || metric === "otherOutbound" ? "shipments" as const : "returns" as const;
  const metricValue = (metric: OverseasMonthlyMetric, value: number | null, warehouseId?: string) => {
    if (value == null) return "待核实";
    const reviewed = warehouseId ? report?.metricCoverage?.[warehouseId]?.[metric] : report?.metricComplete?.[metric];
    if (reviewed !== undefined) return reviewed === "verified" || reviewed === true || value > 0 ? formatQty(value) : "待核实";
    const complete = getKind(metric) === "shipments" ? report?.completeness.shipments
      : mode === "warehouse" && (metric === "awaitingReceipt" || metric === "awaitingDisposition") ? report?.completeness.monthEnd : report?.completeness.returns;
    return value || complete ? formatQty(value) : "数据不足";
  };
  const detailRows = details?.rows || [];
  const totalDetails = details?.total || 0;

  return <section className="oir-page oir-monthly" data-testid="overseas-monthly-consumption">
    <header className="oir-hero oir-monthly-header"><div className="oir-hero-copy">
      <h2>海外仓库存履约月报</h2>
      <p>{mode === "shipment" ? "追踪当月实际发货的订单及后续退货结果。" : "按仓库盘点时点核对期初与期末，查看备货上架、订单实发和退货处置。"}</p>
    </div></header>

    <form className="oir-control-bar oir-monthly-controls" onSubmit={(event) => { event.preventDefault(); setSku(keyword.trim()); }}>
      <div className="oir-period-tabs" aria-label="统计口径">
        {(Object.keys(ranges) as OverseasMonthlyMode[]).map((item) => <button key={item} type="button" aria-pressed={mode === item} className={mode === item ? "active" : ""} onClick={() => setMode(item)}>{ranges[item]}</button>)}
      </div>
      <label>月份 <input required aria-label="月份" className="oir-anchor-date" type="month" value={month}
        max={beijingDate.format(new Date()).slice(0, 7)}
        onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} /></label>
      <label>仓库 <select className="oir-anchor-date" aria-label="仓库" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
        <option value="">全部仓库</option>
        {(report?.warehouses || []).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
      <label className="oir-monthly-search"><span className="visually-hidden">SKU 或商品</span>
        <input className="oir-anchor-date" value={keyword} maxLength={150} placeholder="SKU 或商品" onChange={(event) => setKeyword(event.target.value)} />
      </label>
      <button type="submit" className="oir-button"><Search size={16} />查询</button>
      <button type="button" className="oir-button" onClick={() => setReload((value) => value + 1)} disabled={loading}><RefreshCw size={16} />刷新</button>
      <button type="button" className="oir-button primary" onClick={() => void exportReport()} disabled={!report || exporting}><Download size={16} />{exporting ? "导出中…" : "导出 Excel"}</button>
    </form>

    {loading ? <p role="status" className="oir-monthly-notice">正在读取月报…</p> : null}
    {error ? <p role="alert" className="oir-monthly-notice warning">{error}</p> : null}
    {report ? <>
      <p className="oir-monthly-asof">{report.period.from} 至 {report.period.to} · 报表生成 {displayDate(report.generatedAt)}（北京时间）</p>
      {coverageWarning ? <p className="oir-monthly-notice warning">部分数据覆盖不足。数量为已确认小计，可展开数据覆盖查看各仓情况。</p> : null}
      <div className="oir-monthly-metrics">
        <article><span>月初期初库存</span><strong>{report.openingComplete ? formatQty(report.openingTotal) : "数据不足"}</strong><small>{report.openingBasis === "earliest_retained" ? "月初 1 日最早留存快照" : "月初 1 日北京时间 03:00"}</small></article>
        {metrics.filter((metric) => metric !== "otherOutbound").map((metric) => <button key={metric} type="button" onClick={() => showDetail(getKind(metric), undefined, metric)}>
          <span>{labels[metric]}</span><strong>{metricValue(metric, report.summary[metric])}</strong><small>{mode === "warehouse" && (metric === "awaitingReceipt" || metric === "awaitingDisposition") ? "期末余额" : "件"}{report.metricComplete?.[metric] === false && report.summary[metric] ? " · 已核对小计" : ""}</small>
        </button>)}
      </div>

      {report.warehouseBalances?.length ? <section className="oir-monthly-panel">
        <h3>仓库月结</h3>
        <p className="oir-monthly-asof">库存取可售加锁定。试算基于快照之间已确认的库存动作，缺少流水的差额待核实。</p>
        <div className="oir-table-shell"><table className="oir-monthly-table">
          <thead><tr>{["仓库", "月初期初", ...balanceMetrics.map((item) => item[1]), "核对说明"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{report.warehouseBalances.map((row) => <tr key={row.warehouseId}>
            <td>{row.warehouseName}</td><td title={displayDate(row.openingCapturedAt)}>{formatQty(row.openingQty)}</td>
            {balanceMetrics.map(([field]) => <td key={field} title={field === "closingQty" ? displayDate(row.closingCapturedAt) : undefined}>
              {formatQty(row[field])}</td>)}
            <td>{row.coverageNote}</td>
          </tr>)}</tbody>
        </table></div>
      </section> : null}

      <details className="oir-monthly-coverage">
        <summary>数据覆盖 · {formatQty(report.detailCounts.exceptions)} 条异常</summary>
        <div className="oir-table-shell"><table className="oir-monthly-table">
          <thead><tr>{["仓库", "业务时区", "订单同步（北京时间）", "退货同步（北京时间）", "期初采集（北京时间）", "说明"].map((text) => <th key={text}>{text}</th>)}</tr></thead>
          <tbody>{report.coverage.map((row) => <tr key={row.warehouseId}><td>{row.warehouseName}</td><td>{row.timezone}</td><td>{displayDate(row.orderSync)}</td>
            <td>{displayDate(row.returnSync)}</td><td>{displayDate(row.openingCapturedAt)}</td><td>{row.notes || "已覆盖"}</td></tr>)}</tbody>
        </table></div>
      </details>

      {report.yearReview?.length ? <details className="oir-monthly-coverage">
        <summary>{report.period.month.slice(0, 4)} 年逐月核对</summary>
        <p className="oir-monthly-asof">出库取 WMS 实发单。日账差按已确认动作试算。12 月列为截至核对日的数据。</p>
        <div className="oir-table-shell"><table className="oir-monthly-table">
          <thead><tr>{["月份", "仓库", "中台期初", "中台期末", "WMS 日账期末", "WMS 日账试算差", "WMS 出库单", "WMS 出库件数", "备货好品上架", "期末退货待处置", "确认报废", "覆盖说明"].map((text) => <th key={text}>{text}</th>)}</tr></thead>
          <tbody>{report.yearReview.map((row) => <tr key={row.month + ":" + row.warehouseId}>
            <td>{row.month}</td><td>{row.warehouseName}</td>
            {[row.openingQty, row.closingQty, row.wmsClosingQty, row.wmsVariance, row.outboundDocs, row.outboundQty, row.inboundQty, row.pendingQty, row.scrapQty].map((qty, i) => <td key={i}>{formatQty(qty)}</td>)}
            <td>{row.notes}</td>
          </tr>)}</tbody>
        </table></div>
      </details> : null}

      <section className="oir-monthly-panel">
        <h3>仓库与 SKU 汇总</h3>
        <div className="oir-table-shell"><table className="oir-monthly-table">
          <thead><tr><th>仓库</th><th>SKU / 商品</th><th>月初期初</th>
            {report.balance ? <><th>备货好品上架</th><th>当月申请退货</th></> : null}
            {metrics.map((metric) => <th key={metric}>{labels[metric]}</th>)}
            {report.balance ? <><th>期末实存</th><th>试算期末</th><th>实存－试算</th><th>差异说明</th></> : null}
          </tr></thead>
          <tbody>{report.rows.slice((summaryPage - 1) * resultPageSize, summaryPage * resultPageSize).map((row) => <tr key={row.warehouseId + ":" + row.sku}>
            <td>{row.warehouseName}</td><td><b>{row.sku}</b><small>{row.productName}</small></td>
            <td title={row.openingCapturedAt ? displayDate(row.openingCapturedAt) : "月初 1 日缺少可用快照"}>{row.openingQty == null ? "数据不足" : formatQty(row.openingQty)}</td>
            {report.balance ? <>
              <td>{row.inboundQty ? <button type="button" className="oir-monthly-number" onClick={() => showDetail("inbounds", row)}>{formatQty(row.inboundQty)}</button> : formatQty(row.inboundQty)}</td>
              <td>{formatQty(row.requested)}</td>
            </> : null}
            {metrics.map((metric) => <td key={metric}>{(row[metric] ?? 0) > 0 ? <button type="button" className="oir-monthly-number" aria-label={row.sku + " " + labels[metric] + "明细"}
              onClick={() => showDetail(getKind(metric), row, metric)}>{metricValue(metric, row[metric], row.warehouseId)}</button> : metricValue(metric, row[metric], row.warehouseId)}</td>)}
            {report.balance ? <>
              <td title={displayDate(row.closingCapturedAt || "")}>{formatQty(row.closingQty)}</td>
              <td>{formatQty(row.theoreticalQty)}</td><td>{formatQty(row.variance)}</td><td>{row.balanceNote}</td>
            </> : null}
          </tr>)}</tbody>
        </table></div>
        {!report.rows.length ? <p className="oir-monthly-asof">当前筛选范围没有可显示的记录。</p> : null}
        <Pager page={summaryPage} total={report.rows.length} onPage={setSummaryPage} />
      </section>

      <section className="oir-monthly-panel">
        <h3 ref={detailHeading} tabIndex={-1}>单据明细</h3>
        <div className="oir-period-tabs" aria-label="单据明细类型">
          {(Object.keys(kinds) as OverseasMonthlyKind[]).filter((kind) => kind !== "inbounds" || report.balance).map((kind) => <button type="button" key={kind} aria-pressed={selection.kind === kind && !selection.metric}
            className={selection.kind === kind ? "active" : ""} onClick={() => showDetail(kind)}>{kinds[kind]} {formatQty(report.detailCounts[kind])}</button>)}
        </div>
        {selection.metric || selection.sku ? <p className="oir-monthly-asof">{selection.sku || "全部 SKU"} · {labels[selection.metric as OverseasMonthlyMetric] || kinds[selection.kind]}
          <button type="button" className="oir-monthly-number" onClick={() => showDetail(selection.kind)}>清除明细筛选</button></p> : null}
        {detailLoading ? <p role="status" className="oir-monthly-asof">正在读取明细…</p> : null}
        {detailError ? <p role="alert" className="oir-monthly-notice warning">{detailError}</p> : null}
        {details && detailRows.length ? <div className="oir-table-shell"><table className="oir-monthly-table">
          <thead><tr>{(selection.kind === "inbounds" ? ["仓库", "SKU", "实际上架时间", "关联备货单", "WMS 入库单", "好品上架件数", "来源"]
            : selection.kind === "shipments" ? ["仓库", "SKU", "发货日期", "原订单号", "出库单号", "出库类型", "件数"]
            : selection.kind === "exceptions" ? ["仓库", "SKU", "原订单号", "退货单号", "原因"]
            : ["发货仓 / 退回仓", "SKU", "原订单号 / 退货单", "退货发起", "实收时间 / 件数", "上架时间 / 件数", "报废时间 / 件数", "未到仓", "已到仓待处置", "来源"]).map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{detailRows.map((row, index) => <tr key={row.warehouseId + ":" + row.sku + ":" + index}>
            {selection.kind === "inbounds" ? <>
              <td>{row.warehouseName}</td><td>{row.sku}</td><td>{row.receivedAt}</td><td>{row.orderNo || "—"}</td>
              <td>{row.wmsOrderNo}</td><td>{formatQty(row.quantity)}</td><td>{row.source}</td>
            </> : selection.kind === "shipments" ? <>
              <td>{row.warehouseName}</td><td>{row.sku}</td><td>{row.date}</td><td>{row.orderNo}</td><td>{row.wmsOrderNo}</td>
              <td>{row.kind === "shipped" ? "订单发货" : "其他出库"}</td><td>{formatQty(row.quantity)}</td>
            </> : selection.kind === "exceptions" ? <>
              <td>{row.warehouseName}</td><td>{row.sku}</td><td>{row.orderNo}</td><td>{row.returnNo}</td><td>{row.reason}</td>
            </> : <>
              <td>{row.shippingWarehouse || "—"}<small>{row.receivingWarehouse}</small></td><td>{row.sku}</td><td>{row.orderNo}<small>{row.returnNo}</small></td>
              <td>{row.initiatedAt || "—"}</td><td>{formatQty(row.received)}<small>{row.receivedAt}</small></td>
              <td>{formatQty(row.restocked)}<small>{row.restockedAt}</small></td><td>{formatQty(row.scrapped)}<small>{row.scrappedAt}</small></td>
              <td>{formatQty(row.awaitingReceipt)}</td><td>{formatQty(row.awaitingDisposition)}</td><td>{row.source}<small>{row.notes}</small></td>
            </>}
          </tr>)}</tbody>
        </table></div> : null}
        {details && !detailRows.length ? <p className="oir-monthly-asof">当前筛选范围没有明细。</p> : null}
        <Pager page={detailPage} total={totalDetails} onPage={setDetailPage} />
      </section>
    </> : null}
  </section>;
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.ceil(total / resultPageSize);
  if (pages <= 1) return null;
  return <div className="oir-monthly-pager">
    <button className="oir-button" type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>上一页</button>
    <span>{page} / {pages} 页 · {count.format(total)} 条</span>
    <button className="oir-button" type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>下一页</button>
  </div>;
}
