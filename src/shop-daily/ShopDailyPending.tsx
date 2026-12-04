import React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  fetchShopDailyReport,
  recollectShopDailyGap,
  type ShopDailyCoverage,
  type ShopDailyCoverageShop,
  type ShopDailyGap,
} from "../api";

const COLLECTION_LABELS: Record<string, string> = {
  assigned: "已匹配节点",
  no_node: "未匹配节点",
  mapping: "匹配待确认",
  disabled: "采集已停用",
  offline: "节点当前离线",
};
const PAGE_SIZE = 200;
type ReportFilters = NonNullable<Parameters<typeof fetchShopDailyReport>[0]>;

function NodeStatus({ shop }: { shop: ShopDailyCoverageShop }) {
  return <>
    <span className={`shop-daily-gap-badge ${shop.collection === "assigned" ? "assigned" : "attention"}`}>
      {COLLECTION_LABELS[shop.collection] || "待核对"}
    </span>
    {shop.nodes.map((node, index) => <small key={index}>
      {node.name} · {node.disabled ? "已停用" : node.online ? "在线" : "离线"}
    </small>)}
  </>;
}

type ReviewFocus = { shopKey: string; date: string };

function GapStatus({ gap, shopKey, onFillReviewReceipt }: {
  gap: ShopDailyGap;
  shopKey: string;
  onFillReviewReceipt: (focus: ReviewFocus) => void;
}) {
  const [requested, setRequested] = React.useState<ShopDailyGap["recollectStatus"]>();
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState("");
  const status = gap.recollectStatus || requested;

  async function recollect() {
    setSending(true);
    setError("");
    try {
      const result = await recollectShopDailyGap(shopKey, gap.date);
      setRequested(result.status);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "提交补采失败");
    } finally {
      setSending(false);
    }
  }

  return <>
    <strong>{gap.label}</strong>
    <small>{gap.action}</small>
    {gap.missingFields.length ? <small>缺少 {gap.missingFields.join("、")}</small> : null}
    {gap.failedAt ? <small>异常记录于 {new Date(gap.failedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}（北京时间）</small> : null}
    {gap.canRecollect || status || gap.canFillReviewReceipt ? <div className="shop-daily-gap-actions">
      {status ? <span className="shop-daily-gap-badge assigned" role="status">{status === "running" ? "正在补采" : "补采已排队"}</span>
        : gap.canRecollect ? <button className="ghost-button" type="button" disabled={sending} onClick={() => void recollect()}>{sending ? "正在提交…" : "立即补采"}</button> : null}
      {gap.canFillReviewReceipt ? <button className="ghost-button" type="button" onClick={() => onFillReviewReceipt({ shopKey, date: gap.date })}>补录测评实收</button> : null}
    </div> : null}
    {gap.recollectBlocked === "update" ? <small>节点更新同舟智数后可直接补采</small> : null}
    {gap.recollectBlocked === "mapping" ? <small>请在同舟智数重新确认该店的中台映射</small> : null}
    {status ? <small>完成后可刷新日报查看结果</small> : null}
    {error ? <small role="alert">{error}</small> : null}
  </>;
}

export function ShopDailyPending({ coverage, filters, view, initialShop = "", onFillReviewReceipt }: {
  coverage: ShopDailyCoverage;
  filters: ReportFilters;
  view: "shops" | "days";
  initialShop?: string;
  onFillReviewReceipt: (focus: ReviewFocus) => void;
}) {
  const causeId = React.useId();
  const [cause, setCause] = React.useState("");
  const [expanded, setExpanded] = React.useState(initialShop);
  const [limit, setLimit] = React.useState(PAGE_SIZE);
  const [retry, setRetry] = React.useState(0);
  const [detail, setDetail] = React.useState<{ scope: string; shops?: ShopDailyCoverageShop[]; error?: string } | null>(null);
  const scope = view === "days" ? "all" : expanded;
  React.useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    const selected = view === "shops" ? { ...filters, shopKey: scope } : filters;
    void fetchShopDailyReport(selected, controller.signal, { rows: false, coverageDetails: true }).then((payload) => {
      if (controller.signal.aborted) return;
      if (!payload.coverage) throw new Error("日报接口暂未返回待补明细");
      setDetail({ scope, shops: payload.coverage.shops });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setDetail({ scope, error: error instanceof Error ? error.message : "待补明细读取失败" });
    });
    return () => controller.abort();
  }, [filters, scope, view, retry]);

  const shops = coverage.shops.filter((shop) => shop.causes.some((item) => !cause || item.code === cause));
  const currentDetail = detail?.scope === scope ? detail : null;
  const filterGaps = (shop: ShopDailyCoverageShop) => (shop.gaps || []).filter((gap) => !cause || gap.code === cause);
  const days = view === "days" ? (currentDetail?.shops || []).flatMap((shop) => filterGaps(shop).map((gap) => ({ gap, shop })))
    .sort((a, b) => b.gap.date.localeCompare(a.gap.date) || a.shop.shopName.localeCompare(b.shop.shopName, "zh-CN")) : [];
  const pendingCount = coverage.totals.incompleteDays + coverage.totals.missingDays;

  function statusMessage() {
    if (currentDetail?.error) return <div className="shop-daily-gap-message" role="status">
      {currentDetail.error}
      <button type="button" className="ghost-button" onClick={() => { setDetail(null); setRetry((value) => value + 1); }}>重试</button>
    </div>;
    if (!currentDetail) return <div className="shop-daily-gap-message" role="status">正在读取待补明细…</div>;
    return null;
  }

  return <div className="shop-daily-pending">
    <div className="shop-daily-pending-toolbar">
      <div className="shop-daily-gap-filter"><label htmlFor={causeId}>待补原因</label>
        <select id={causeId} value={cause} onChange={(event) => { setCause(event.target.value); setLimit(PAGE_SIZE); }}>
          <option value="">全部原因（{pendingCount} 天）</option>
          {Object.entries(coverage.labels).filter(([code]) => coverage.totals.causes[code]).map(([code, label]) => (
            <option value={code} key={code}>{label}（{coverage.totals.causes[code]} 天）</option>
          ))}
        </select>
      </div>
      <small>已有日报待补 {coverage.totals.incompleteDays} 个店铺日 · 无日报 {coverage.totals.missingDays} 个店铺日</small>
    </div>
    <div className="shop-daily-table-wrap">
      <table className="shop-daily-table shop-daily-pending-table">
        <thead><tr><th>{view === "days" ? "日期 / 店铺" : "店铺"}</th><th>日报覆盖</th><th>当前采集节点</th><th>待补原因</th></tr></thead>
        <tbody>
          {view === "shops" ? shops.map((shop) => <React.Fragment key={shop.shopKey}>
            <tr>
              <td><button className="shop-daily-gap-link" type="button" aria-expanded={expanded === shop.shopKey} onClick={() => setExpanded((current) => current === shop.shopKey ? "" : shop.shopKey)}>
                {expanded === shop.shopKey ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{shop.shopName}
              </button><small>{[shop.platform, shop.country, shop.projectGroup].filter(Boolean).join(" · ")}</small></td>
              <td><strong>完整 {shop.completeDays}/{shop.days} 天</strong><small>待补 {shop.incompleteDays} 天 · 无日报 {shop.missingDays} 天</small></td>
              <td><NodeStatus shop={shop} /></td>
              <td>{shop.causes.filter((item) => !cause || cause === item.code).map((item) => <span className="shop-daily-gap-badge attention" title={item.action} key={item.label}>{item.label} · {item.count} 天</span>)}</td>
            </tr>
            {expanded === shop.shopKey ? <>
              {!currentDetail?.shops ? <tr><td colSpan={4}>{statusMessage()}</td></tr> : null}
              {currentDetail?.shops?.flatMap(filterGaps).map((gap) => <tr className="day-row" key={gap.date}>
                <td>{gap.date}</td><td>{gap.missing ? "无日报" : "已有日报待补"}</td><td /><td><GapStatus gap={gap} shopKey={shop.shopKey} onFillReviewReceipt={onFillReviewReceipt} /></td>
              </tr>)}
            </> : null}
          </React.Fragment>) : days.slice(0, limit).map(({ shop, gap }) => <tr key={`${shop.shopKey}-${gap.date}`}>
            <td><strong>{gap.date} · {shop.shopName}</strong></td>
            <td>{gap.missing ? "无日报" : "已有日报待补"}</td>
            <td><NodeStatus shop={shop} /></td><td><GapStatus gap={gap} shopKey={shop.shopKey} onFillReviewReceipt={onFillReviewReceipt} /></td>
          </tr>)}
        </tbody>
      </table>
      {view === "days" && pendingCount ? statusMessage() : null}
      {view === "days" && days.length > limit ? <div className="shop-daily-gap-message">
        <button className="ghost-button" type="button" onClick={() => setLimit((current) => current + PAGE_SIZE)}>再显示 {Math.min(PAGE_SIZE, days.length - limit)} 行</button>
      </div> : null}
      {!shops.length ? <div className="shop-daily-gap-message">当前筛选范围没有待补数据</div> : null}
    </div>
  </div>;
}
