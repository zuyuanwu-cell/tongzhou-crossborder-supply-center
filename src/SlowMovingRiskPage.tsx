import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowDownToLine, FileSpreadsheet, RefreshCw, Search, Warehouse, X } from "lucide-react";
import {
  confirmSlowMovingRentImport, downloadSlowMovingWorkbook, fetchSlowMovingRisk, fetchSlowMovingRiskBills,
  fetchSlowMovingRiskDetail, previewSlowMovingRentImport,
  type SlowRiskBill, type SlowRiskFilters, type SlowRiskImportPreview, type SlowRiskLevel, type SlowRiskReport,
  type SlowRiskRowDetail, type SlowRiskWarehouse,
} from "./api";
import "./slow-moving-risk.css";

const labels: Record<SlowRiskLevel, string> = {
  clearance: "优先清仓评估", watch: "优先关注", verify: "待核实", moving: "已有动销", normal: "常规跟踪", supplies: "测评耗材",
};
const numbers = new Intl.NumberFormat("zh-CN");
const amounts = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const units = (value: number | null) => value === null ? "—" : numbers.format(value);
const money = (value: number | null) => value === null ? "—" : "¥" + amounts.format(value);
const percent = (value: number | null) => value === null ? "—" : (value * 100).toFixed(1) + "%";
const rentStatusLabels = { warehouse_only: "仅有仓级汇总", fx_missing: "缺折算汇率", missing: "缺 SKU 明细" };
const messageOf = (error: unknown) => error instanceof Error ? error.message : "操作失败，请重试。";
const displayTime = (value: string) => value ? new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) : "—";
const initialFilters: SlowRiskFilters = { warehouseId: "", country: "", keyword: "", level: "", rentMonth: "", page: 1 };

function saveWorkbook(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function WarehouseCard({ item, selected, onSelect, onBills }: {
  item: SlowRiskWarehouse; selected: boolean; onSelect: () => void; onBills: () => void;
}) {
  const coverage = item.coverage;
  const stockCount = coverage?.stockSkus || 0;
  return <article className={`smr-warehouse ${selected ? "selected" : ""} ${item.clearanceCount ? "priority" : ""}`}>
    <div className="smr-warehouse-top">
      <div className="smr-warehouse-name"><Warehouse size={17} /><button type="button" className="smr-link" onClick={onSelect}>{item.name}</button></div>
      {item.needsReview && <span className="smr-level verify">有待核实数据</span>}
    </div>
    <dl className="smr-card-values">
      <div><dt>已确认清仓评估</dt><dd>{units(item.clearanceCount)}</dd></div>
      <div><dt>涉及可售库存</dt><dd>{units(item.clearanceQty)} 件<small>{money(item.clearanceValue)}</small></dd></div>
      <div><dt>{item.hasRestrictedTotals ? "授权 SKU 仓租小计" : "期间已确认账单"}</dt><dd>{money(item.periodRent)}{item.pendingRent !== null && <small>待扣费 {money(item.pendingRent)}</small>}</dd></div>
    </dl>
    {coverage && stockCount > 0 ? <div className="smr-coverage" aria-label="经营 SKU 数据覆盖">
      <span>已有动销 <b>{units(coverage.movingSkus)}</b></span>
      <span>确认零出库 <b>{units(coverage.zeroSalesSkus)}</b></span>
      <span>动销待核对 <b>{units(coverage.unknownSalesSkus)}</b></span>
      <span>在库批次 <b>{units(coverage.batchSkus)}/{units(stockCount)}</b></span>
      <span>期间 SKU 仓租 <b>{units(coverage.periodRentSkus)}/{units(stockCount)}</b></span>
      {coverage.recentInboundSkus > 0 ? <span>近 30 天首次入库 <b>{units(coverage.recentInboundSkus)}</b></span> : null}
    </div> : null}
    <div className="smr-warehouse-meta">
      <span>{item.window.from} 至 {item.window.to} · {item.timezone}</span>
      <span>{item.rentSource}{!item.rentCovered && " · 账单覆盖待核实"}</span>
      {coverage?.disputedMonths.length ? <span className="smr-coverage-alert">{coverage.disputedMonths.join("、")} 出库总量待对账</span> : null}
      {selected && coverage ? <span>销售出库统计 {coverage.shipmentWindow.from} 至 {coverage.shipmentWindow.to}（仓库当地日期）</span> : null}
    </div>
    <div className="smr-warehouse-actions">
      <button type="button" onClick={onSelect}>{selected ? "查看全部仓库" : "查看 SKU"}</button>
      {!item.hasRestrictedTotals && <button type="button" onClick={onBills}>查看仓租账单</button>}
    </div>
  </article>;
}

function RowDetail({ detail }: { detail: SlowRiskRowDetail }) {
  return <>
    <div className="smr-facts">
      <div><small>当前库存累计仓租</small><strong>{money(detail.activeRent)}</strong><span>{detail.through ? "已确认计租截至 " + detail.through : "归属待核实"}</span></div>
      <div><small>在库货值</small><strong>{money(detail.value)}</strong><span>{detail.costSource || "成本待核实"} {detail.costEffectiveOn}</span></div>
      <div><small>仓租占货值</small><strong>{percent(detail.ratio)}</strong><span>单件成本 {money(detail.unitCost)}</span></div>
      <div><small>建议评估处理</small><strong>{detail.clearanceQty ? units(detail.clearanceQty) + " 件" : "—"}</strong><span>{detail.recommendation || "常规跟踪"}</span></div>
    </div>
    {detail.reasons.length > 0 && <div className="smr-notice" role="status">{detail.reasons.join(" · ")}</div>}
    <h3>当前在库批次</h3>
    {detail.lots.length ? <div className="smr-scroll"><table><thead><tr>{["入库批次", "上架日", "库龄", "可售 / 在库", "已确认仓租", "仓租占货值", "建议"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{detail.lots.map((lot) => <tr key={lot.id}>
        <td>{lot.id}</td><td>{lot.shelvedOn}</td><td>{lot.age} 天</td><td>{units(lot.availableQty)} / {units(lot.qty)}</td><td>{money(lot.rent)}</td>
        <td>{percent(lot.rent === null || !detail.unitCost ? null : lot.rent / (lot.qty * detail.unitCost))}</td>
        <td>{detail.clearanceLotIds.includes(lot.id) ? <span className="smr-level clearance">优先清仓评估</span> : "—"}
          {detail.unitCost && lot.rent !== null && lot.rent >= lot.qty * detail.unitCost && <small className="smr-high">仓租已达该批货值</small>}</td>
      </tr>)}</tbody></table></div> : <p className="smr-empty">{detail.recentFirstInbound ? "WMS 已确认该 SKU 在近 30 天首次入库，批次日期及数量仍待接入。" : "暂无可核对的在库批次。"}</p>}
    <h3>SKU 仓租明细</h3>
    {detail.rentLines.length ? <div className="smr-scroll smr-detail-table"><table>
      <thead><tr>{["账单 / 明细号", "计租期间", "入库批次", "计费数量", "原币金额", "折合人民币", "汇率 / 生效日", "来源"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{detail.rentLines.map((line) => <tr key={JSON.stringify([line.billNo, line.currency, line.lineId])}>
        <td>{line.billNo}<small>{line.lineId}</small></td><td>{line.from} 至 {line.to}</td><td>{line.lotId || "—"}</td>
        <td>{units(line.billedQty)}</td><td>{line.currency} {numbers.format(line.amount)}</td><td>{money(line.amountCny)}</td>
        <td>{line.rate ?? "—"}<small>{line.rateDate}</small></td><td>{line.source === "excel" ? "原始账单导入" : "WMS"}</td>
      </tr>)}</tbody></table></div> : <p className="smr-empty">{detail.periodRentStatus === "warehouse_only" ? "选定期间已有仓级账单，SKU 计费记录待接入。" : "暂无可核对的 SKU 仓租明细。"}</p>}
  </>;
}

type Panel = { warehouse: SlowRiskWarehouse; sku?: string };

export default function SlowMovingRiskPage() {
  const [filters, setFilters] = useState<SlowRiskFilters>(initialFilters);
  const [form, setForm] = useState<SlowRiskFilters>(initialFilters);
  const [report, setReport] = useState<SlowRiskReport>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const detailElement = useRef<HTMLElement>(null);
  const [rowDetail, setRowDetail] = useState<SlowRiskRowDetail | null>(null);
  const [bills, setBills] = useState<SlowRiskBill[] | null>(null);
  const [detailError, setDetailError] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importId, setImportId] = useState("");
  const [preview, setPreview] = useState<SlowRiskImportPreview | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    fetchSlowMovingRisk(filters, controller.signal).then((data) => {
      if (!controller.signal.aborted) setReport(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(messageOf(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [filters, refresh]);

  useEffect(() => {
    if (!panel) return;
    const controller = new AbortController();
    setRowDetail(null);
    setBills(null);
    setDetailError("");
    detailElement.current?.scrollIntoView({ block: "nearest" });
    detailElement.current?.focus({ preventScroll: true });
    const query = panel.sku
      ? fetchSlowMovingRiskDetail(panel.warehouse.id, panel.sku, filters.rentMonth, controller.signal).then((data) => {
          if (!controller.signal.aborted) setRowDetail(data.row);
        })
      : fetchSlowMovingRiskBills(panel.warehouse.id, filters.rentMonth, controller.signal).then((data) => {
          if (!controller.signal.aborted) setBills(data.bills);
        });
    query.catch((error) => {
      if (!controller.signal.aborted) setDetailError(messageOf(error));
    });
    return () => controller.abort();
  }, [panel, refresh, filters.rentMonth]);

  function query(input: SlowRiskFilters) {
    setForm(input);
    setFilters({ ...input, page: 1 });
    setPanel(null);
  }

  async function workbook(template: boolean) {
    setExporting(true);
    setMessage("");
    try {
      const blob = await downloadSlowMovingWorkbook(template ? {} : filters, template);
      saveWorkbook(blob, template ? "仓租与批次导入模板.xlsx" : "海外仓滞销预警.xlsx");
    } catch (error) {
      setMessage(messageOf(error));
    } finally {
      setExporting(false);
    }
  }

  async function previewFile(file: File) {
    setWorking(true);
    setMessage("");
    setPreview(null);
    try {
      setPreview(await previewSlowMovingRentImport(importId, file));
    } catch (error) {
      setMessage(messageOf(error));
    } finally {
      setWorking(false);
    }
  }

  async function submitImport() {
    if (!preview?.token) return;
    setWorking(true);
    try {
      await confirmSlowMovingRentImport(importId, preview.token);
      setPreview(null);
      setImportOpen(false);
      setMessage("仓租明细已导入。");
      setRefresh((value) => value + 1);
    } catch (error) {
      setMessage(messageOf(error));
    } finally {
      setWorking(false);
    }
  }

  const totalPages = report ? Math.max(1, Math.ceil(report.total / report.pageSize)) : 1;
  const countries = Array.from(new Set(report?.options.map((item) => item.country) || [])).filter(Boolean);
  const countryWarehouses = report?.options.filter((item) => !form.country || form.country === item.country) || [];
  return <div className="smr-page">
    <section className="smr-hero">
      <div><h2>海外仓滞销预警</h2><p>按仓租与在库货值识别待处理库存。近 30 天无有效销售出库、库龄满 30 天且仓租达货值 80% 的可售批次进入清仓评估。</p></div>
      <div className="smr-actions">
        <button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={15} />刷新</button>
        <button type="button" disabled={exporting || loading || !report} onClick={() => void workbook(false)}><ArrowDownToLine size={16} />导出 Excel</button>
        {report?.canImport && <button className="smr-primary" type="button" disabled={working} onClick={() => {
          setImportOpen(!importOpen);
          setImportId(filters.warehouseId || "");
          setPreview(null);
        }}><FileSpreadsheet size={16} />导入仓租明细</button>}
      </div>
    </section>

    <form className="smr-toolbar" onSubmit={(event: FormEvent) => { event.preventDefault(); query(form); }}>
      <label>国家<select aria-label="国家" value={form.country || ""} onChange={(event) => setForm({ ...form, country: event.target.value, warehouseId: "" })}>
        <option value="">全部国家</option>{countries.map((country) => <option key={country}>{country}</option>)}
      </select></label>
      <label>仓库<select aria-label="仓库" value={form.warehouseId || ""} onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}>
        <option value="">全部仓库</option>{countryWarehouses.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select></label>
      <label>风险<select aria-label="风险等级" value={form.level || ""} onChange={(event) => setForm({ ...form, level: event.target.value as SlowRiskFilters["level"] })}>
        <option value="">全部等级</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>仓租月份<input aria-label="仓租月份，留空显示近30天" title="留空显示近 30 天" type="month" value={form.rentMonth || ""} onChange={(event) => setForm({ ...form, rentMonth: event.target.value })} /></label>
      <label className="smr-search">商品<input aria-label="搜索 SKU 或商品" placeholder="搜索 SKU 或商品" value={form.keyword || ""} onChange={(event) => setForm({ ...form, keyword: event.target.value })} /></label>
      <button className="smr-primary" type="submit"><Search size={16} />查询</button>
    </form>
    {loadError && <div className="smr-notice" role="alert"><AlertTriangle size={16} />{loadError}</div>}
    {message && <div className="smr-notice" role="status">{message}</div>}

    {importOpen && report?.canImport && <section className="smr-panel smr-import">
      <div className="smr-panel heading">
        <div><h2>核对并导入仓租</h2><p>使用仓库原始账单填写模板。账单按原币核对，批次库存可单独上传。</p></div>
        <button type="button" disabled={exporting} onClick={() => void workbook(true)}><ArrowDownToLine size={16} />下载模板</button>
      </div>
      <div className="smr-actions">
        <label>导入仓库<select aria-label="导入仓库" disabled={working} value={importId} onChange={(event) => { setImportId(event.target.value); setPreview(null); }}>
          <option value="">选择仓库</option>{report.options.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select></label>
        <label className="smr-file">选择 Excel 文件<input aria-label="选择 Excel 文件" type="file" accept=".xlsx" disabled={!importId || working} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void previewFile(file);
        }} /></label>
      </div>
      {working && <p role="status">正在处理文件…</p>}
      {preview && <>
        <p>{preview.billCount} 张账单 · {preview.lineCount} 条租金明细 · {preview.lotCount} 个在库批次</p>
        {preview.errors.length > 0 && <ul className="smr-notice" role="alert">{preview.errors.map((error, index) => <li key={index}>{error.row ? "第 " + error.row + " 行 · " : ""}{error.sku ? error.sku + " · " : ""}{error.message}</li>)}</ul>}
        {preview.groups.length > 0 && <div className="smr-scroll smr-detail-table"><table><thead><tr>{["账单号", "账单日期", "币种", "原账单金额", "明细金额", "操作"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{preview.groups.map((bill) => <tr key={bill.billNo + bill.currency}>
            <td>{bill.billNo}</td><td>{bill.chargeOn}</td><td>{bill.currency}</td><td>{numbers.format(bill.amount)}</td><td>{numbers.format(bill.lineAmount)}</td><td>{bill.existing ? "核对已有账单" : "新增"}</td>
          </tr>)}</tbody></table></div>}
        {preview.samples.length > 0 && <details><summary>查看 SKU 明细预览</summary><div className="smr-scroll"><table><thead><tr>{["SKU", "账单 / 明细号", "计租期间", "批次", "原币金额"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{preview.samples.map((line) => <tr key={JSON.stringify([line.billNo, line.currency, line.lineId])}><td>{line.sku}</td><td>{line.billNo}<small>{line.lineId}</small></td><td>{line.from} 至 {line.to}</td><td>{line.lotId || "—"}</td><td>{line.currency} {numbers.format(line.amount)}</td></tr>)}</tbody>
        </table></div></details>}
        {preview.lotSamples.length > 0 && <details><summary>查看批次库存预览</summary><div className="smr-scroll"><table><thead><tr>{["SKU", "批次", "上架日期", "库存采集日", "可售 / 在库"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{preview.lotSamples.map((lot) => <tr key={JSON.stringify([lot.sku, lot.id])}><td>{lot.sku}</td><td>{lot.id}</td><td>{lot.shelvedOn}</td><td>{lot.observedOn}</td><td>{units(lot.availableQty)} / {units(lot.qty)}</td></tr>)}</tbody>
        </table></div></details>}
        <button className="smr-primary" type="button" disabled={!preview.token || working} onClick={() => void submitImport()}>确认导入</button>
      </>}
    </section>}

    <section>
      <header className="smr-section-heading"><h2>优先处理的仓库</h2><small>{filters.rentMonth ? filters.rentMonth + " 仓租" : "近 30 天仓租"} · 仓库按账单日期，SKU 按计租期间</small></header>
      <div className="smr-warehouses">
        {report?.warehouses.map((item) => <WarehouseCard key={item.id} item={item} selected={filters.warehouseId === item.id}
          onSelect={() => query({ ...filters, warehouseId: filters.warehouseId === item.id ? "" : item.id })}
          onBills={() => setPanel({ warehouse: item })} />)}
      </div>
      {!report?.warehouses.length && <p className="smr-empty" role="status">{loading ? "正在读取仓库…" : "当前范围内无海外仓。"}</p>}
    </section>

    {panel && <section className="smr-panel smr-detail" ref={detailElement} tabIndex={-1} aria-label="仓租明细">
      <header className="smr-section-heading"><div><h2>{panel.warehouse.name} · {panel.sku || "仓租账单"}</h2>
        <small>库存更新 {displayTime(panel.warehouse.stockAt)} · 订单更新 {displayTime(panel.warehouse.orderAt)} · 仓租更新 {displayTime(panel.warehouse.rentAt)}（北京时间）</small>
      </div><button type="button" onClick={() => setPanel(null)} aria-label="关闭明细"><X size={16} /></button></header>
      {detailError ? <p className="smr-notice" role="alert">{detailError}</p> : rowDetail ? <RowDetail detail={rowDetail} /> : bills ? (
        !bills.length ? <p className="smr-empty">当前期间暂无可核对的仓租账单。</p> : <div className="smr-scroll"><table>
          <thead><tr>{["账单号", "账单日期", "状态", "原币金额", "折合人民币", "汇率 / 生效日", "来源"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{bills.map((bill) => <tr key={JSON.stringify([bill.billNo, bill.currency])}>
            <td>{bill.billNo}</td><td>{bill.chargeOn}</td><td>{bill.confirmed ? "已确认" : "待扣费"}</td>
            <td>{bill.currency} {numbers.format(bill.amount)}</td><td>{money(bill.amountCny)}</td>
            <td>{bill.rate ?? "—"}<small>{bill.rateDate}</small></td><td>{bill.source === "excel" ? "原始账单导入" : "WMS"}</td>
          </tr>)}</tbody></table></div>
      ) : <p className="smr-empty" role="status">正在读取明细…</p>}
    </section>}

    <section className="smr-panel smr-sku">
      <header className="smr-section-heading"><h2>SKU 滞销与仓租</h2><small>{loading ? "正在刷新…" : units(report?.total ?? null) + " 个仓库 SKU"}</small></header>
      <div className="smr-scroll"><table aria-busy={loading}>
        <thead><tr>{["仓库 / SKU", "可售 / 锁定", "最老库龄", "近 30 个完整日出库", "在库货值", "期间已确认仓租", "当前库存累计仓租", "仓租占货值", "处理建议"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{report?.rows.map((row) => <tr key={JSON.stringify([row.warehouseId, row.sku])}>
          <td><button className="smr-link" type="button" onClick={() => {
            const warehouse = report.warehouses.find((item) => item.id === row.warehouseId);
            if (warehouse) setPanel({ warehouse, sku: row.sku });
          }}>{row.sku}</button><small>{row.warehouseName} · {row.name}</small></td>
          <td>{units(row.available)} / {units(row.locked)}</td>
          <td>
            {row.maxAge === null ? "—" : row.maxAge + " 天"}
            {row.agedAvailable !== null && row.agedAvailable > 0 ? <small>满 30 天可售 {units(row.agedAvailable)} 件</small> : null}
            {row.maxAge === null ? <small>{row.recentFirstInbound ? "近 30 天首次入库" : row.onHand ? "待核对批次" : ""}</small> : null}
          </td>
          <td>
            <span>{row.sales30 !== null && row.sales30 > 0 && !row.salesComplete ? `已确认 ${units(row.sales30)} 件` : units(row.sales30)}</span>
            {!row.salesComplete && <small>{row.salesEvidence === "unknown" ? "未核实有无出库" : "出库总量待核对"}</small>}
            <small>{row.soldToday ? "今天有出库" : row.lastSale ? `最近出库 ${row.lastSale}` : ""}</small>
          </td>
          <td>{money(row.value)}<small>{row.costSource || (row.onHand && row.value === null ? "缺货值成本或汇率" : "")}</small></td>
          <td>{money(row.periodRent)}{row.periodRentStatus && row.periodRentStatus !== "confirmed" ? <small>{rentStatusLabels[row.periodRentStatus]}</small> : null}</td>
          <td>{money(row.activeRent)}<small>{row.through || (row.onHand ? "待核对批次仓租" : "")}</small></td>
          <td className={row.highRent ? "smr-high" : ""}>{percent(row.ratio)}{row.highRent && <small>仓租已达货值</small>}</td>
          <td><span className={`smr-level ${row.level}`}>{labels[row.level]}</span>
            {row.clearanceQty > 0 ? <small>建议评估 {units(row.clearanceQty)} 件</small> : <small>{row.level === "verify" ? row.reasons[0] || row.recommendation : row.recommendation}</small>}
          </td>
        </tr>)}</tbody>
      </table></div>
      {!report?.rows.length && <p className="smr-empty" role="status">{loading ? "正在读取 SKU 数据…" : "当前筛选范围内暂无 SKU 记录。"}</p>}
      {report && totalPages > 1 && <div className="smr-pagination">
        <button type="button" disabled={loading || report.page <= 1} onClick={() => setFilters({ ...filters, page: report.page - 1 })}>上一页</button>
        <span>{report.page} / {totalPages}</span>
        <button type="button" disabled={loading || report.page >= totalPages} onClick={() => setFilters({ ...filters, page: report.page + 1 })}>下一页</button>
      </div>}
    </section>
  </div>;
}
