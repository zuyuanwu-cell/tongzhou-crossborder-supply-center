import { WelcomeCaptain } from "./captain/WelcomeCaptain";
import React from "react";
import { ArrowUpRight, Boxes, RefreshCw, Store, Warehouse, Users } from "lucide-react";
import {
  fetchAfterSales, fetchWarehouseTickets, fetchShopDailyReport,
  type AuthUser, type AfterSalesPayload, type WarehouseTicketPayload, type ShopDailyReportPayload,
} from "./api";
import "./role-home.css";

export function roleHomeLabel(user: AuthUser) {
  if (user.role === "warehouse") return "海外仓工作台";
  if (user.leaderGroups?.length && ["direct", "admin"].includes(user.role)) return "项目负责人工作台";
  if (user.role === "direct") return "直营运营工作台";
  return "经营总览";
}

function reportDate(daysAgo: number) {
  return new Date(Date.now() + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10);
}

const count = (n?: number | null) => n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("zh-CN");
const destinations = [
  ["#shop-daily", "店铺日报"], ["#movement", "库存风险"], ["#products", "产品库"],
  ["#stockup", "备货协同"], ["#after-sales", "海外仓协同"], ["#hermes-agent", "智能体工作台"],
];
const ticketLabels: Record<string, string> = {
  pending_warehouse: "待仓库处理", processing: "处理中", awaiting_reshipment: "待补发", rejected: "已驳回",
};
type Props = { user: AuthUser; view: string; dailyAllowed: boolean; allowed: string[] };

export function RoleHome({ user, view, dailyAllowed, allowed }: Props) {
  const warehouse = view === "海外仓工作台", project = view === "项目负责人工作台";
  const groups = user.leaderGroups || [];
  const [group, setGroup] = React.useState(project ? groups[0] || "" : "");
  const [days, setDays] = React.useState(7);
  const [revision, refresh] = React.useReducer((n) => n + 1, 0);
  const [report, setReport] = React.useState<ShopDailyReportPayload>();
  const [tickets, setTickets] = React.useState<WarehouseTicketPayload>();
  const [sales, setSales] = React.useState<AfterSalesPayload>();
  const [errors, setErrors] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const has = (key: string) => !user.permissionOverrides?.deny?.includes(key) && user.permissions.includes(key);
  const ticketAllowed = !project && (has("warehouse_ticket_report") || has("warehouse_ticket_warehouse"));
  const salesAllowed = !project && (has("after_sales_report") || has("after_sales_warehouse"));
  const assigned = !warehouse || !!user.dataScopes?.warehouseIds?.length;
  const showReport = !warehouse && dailyAllowed && (!project || !!group && groups.includes(group));
  const Icon = warehouse ? Warehouse : project ? Users : Store;
  React.useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;
    setLoading(true);
    setErrors([]);
    setReport(undefined);
    setTickets(undefined);
    setSales(undefined);
    async function load<T>(label: string, source: Promise<T>, apply: (value: T) => void) {
      try {
        const result = await source;
        if (!signal.aborted) apply(result);
      } catch (error) {
        if (!signal.aborted) setErrors((old) => [...old, label + "读取失败，" + (error instanceof Error ? error.message : "请重试")]);
      }
    }
    const requests = [];
    if (showReport) requests.push(load("店铺日报", fetchShopDailyReport({
      dateFrom: reportDate(days), dateTo: reportDate(1), projectGroup: project ? group : undefined,
    }, signal, { rows: false }), setReport));
    if (assigned && ticketAllowed) requests.push(load("仓库工单", fetchWarehouseTickets({ mine: !warehouse }, signal), setTickets));
    if (assigned && salesAllowed) requests.push(load("售后单", fetchAfterSales({ mine: !warehouse }, signal), setSales));
    void Promise.all(requests).then(() => { if (!signal.aborted) setLoading(false); });
    return () => ctrl.abort();
  }, [assigned, showReport, project, group, warehouse, days, revision, ticketAllowed, salesAllowed]);

  const rows = report?.shops.filter((row) => !project || row.projectGroup === group) || [];
  const incomplete = report?.incompleteShops.filter((row) => !project || row.projectGroup === group) || [];
  const incompleteKeys = new Set(incomplete.map((row) => row.shopKey));
  const shops = [...rows, ...incomplete.filter((row) => !rows.some((s) => s.shopKey === row.shopKey))];
  const actions = [
    ...(tickets?.tickets || []).map((t) => ({ ...t, module: "tickets", urgent: t.priority === "urgent" })),
    ...(sales?.tickets || []).map((t) => ({ ...t, title: t.primaryReason || t.originalOrderNumber || "售后处理", module: "after_sales", urgent: false })),
  ].filter((t) => ticketLabels[t.status] && (!warehouse || user.dataScopes?.warehouseIds.includes(t.warehouseId)))
    .sort((a,b) => Number(b.urgent) - Number(a.urgent) || a.createdAt.localeCompare(b.createdAt));
  const warehouseList = tickets?.warehouseOptions?.filter((item) => user.dataScopes?.warehouseIds.includes(item.id)) || [];
  const link = (module: string) => "#after-sales?module=" + module + "&view=" + (warehouse ? "warehouse" : "mine");
  const metrics = warehouse ? [
    ["待仓库处理", count(tickets?.summary.pendingWarehouse)], ["处理中工单", count(tickets?.summary.processing)],
    ["紧急工单", count(tickets?.summary.urgent)], ["未结售后", count(sales?.summary.open)],
  ] : [
    ["有记录的店铺", count(report && shops.length)], ["有效订单", count(report?.totals.realOrders)],
    ["访客数", count(report?.totals.visitors)], ["待核对店铺", count(report && incompleteKeys.size)],
  ];
  return <main className="role-home" aria-label={view} aria-busy={loading}>
    <section className="rh-hero">
      <header>
        <WelcomeCaptain>
          <div><span><Icon size={16} />{view}</span><h2>欢迎回来，{user.displayName || user.username}</h2>
            <p>{warehouse ? (assigned ? warehouseList.map((w) => w.name).join(" · ") || "仅显示绑定仓库的协同任务" : "尚未绑定仓库，请联系管理员。")
              : project ? "查看负责项目的店铺表现与数据缺口" : "查看授权店铺的经营数据与我提交的协同任务"}</p>
          </div>
        </WelcomeCaptain>
        <div className="rh-controls">
          {!project && !warehouse && allowed.includes("#after-sales") && has("after_sales_report") && <a href="#after-sales?module=after_sales&view=create">提交售后单 <ArrowUpRight size={14}/></a>}
          {!project && !warehouse && allowed.includes("#after-sales") && has("warehouse_ticket_report") && <a href="#after-sales?module=tickets&view=create">提交仓库工单 <ArrowUpRight size={14}/></a>}
          {project && <select aria-label="负责项目" value={group} onChange={(e) => { setReport(undefined); setGroup(e.target.value); }}>{groups.map((g) => <option key={g}>{g}</option>)}</select>}
          {showReport && <select aria-label="报表时间范围" value={days} onChange={(e) => { setReport(undefined); setDays(Number(e.target.value)); }}>
            <option value="1">昨日</option><option value="7">近 7 天</option><option value="30">近 30 天</option>
          </select>}
          <button disabled={loading} onClick={refresh}><RefreshCw size={15} className={loading ? "spinning" : ""}/>刷新</button>
        </div>
      </header>
      {(warehouse || showReport) && <div className="rh-metrics">{metrics.map(([title, value]) => <div key={title}><span>{title}</span><strong>{value}</strong></div>)}</div>}
    </section>
    <nav aria-label="常用功能">{destinations.filter(([key]) => allowed.includes(key)).map(([key, label]) => <a key={key} href={key}>{label}<ArrowUpRight size={14}/></a>)}</nav>
    {errors.map((text) => <p key={text} role="alert">{text}</p>)}
    {loading && <p role="status">正在读取工作台数据…</p>}
    {!warehouse && !showReport && <p>当前账号未开通店铺日报，可使用上方已授权的功能。</p>}
    {report && <section className="rh-panel">
      <header><div><h3>{project ? group + " · 店铺表现" : "我的店铺"}</h3><p>{report.filters.dateFrom} 至 {report.filters.dateTo} · 汇总仅含完整日报{report.materializationStale ? " · 正在更新，显示上次结果" : ""}</p></div><a href="#shop-daily">查看日报 <ArrowUpRight size={15} /></a></header>
      {shops.length ? <div className="rh-table"><table><thead><tr><th>店铺</th><th>{project ? "平台" : "项目组"}</th><th>访客数</th><th>有效订单</th>
        {report.permissions.revenue && <th>实际销售额（元）</th>}<th>数据状态</th></tr></thead><tbody>
        {shops.sort((a,b) => Number(incompleteKeys.has(b.shopKey))-Number(incompleteKeys.has(a.shopKey)) || (b.realOrders || 0)-(a.realOrders || 0)).map((s) =>
          <tr key={s.shopKey}><td>{s.shopName}</td><td>{(project ? s.platform : s.projectGroup) || "—"}</td>
            <td>{count(s.visitors)}</td><td>{count(s.realOrders)}</td>{report.permissions.revenue && <td>{count(s.realSalesCny)}</td>}
            <td>{incompleteKeys.has(s.shopKey) ? <em>待核对</em> : "完整"}</td></tr>)}
      </tbody></table></div> : <p>该时段暂无可见店铺记录</p>}
    </section>}
    {!project && assigned && (salesAllowed || ticketAllowed) && <section className="rh-panel">
      <header><div><h3>{warehouse ? "仓库待办" : "我的协同单"}</h3><p>{warehouse ? "紧急工单优先，再按创建时间排序" : "仅显示本人提交的未结单据"}</p></div>
        <div className="rh-controls">{ticketAllowed && <a href={link("tickets")}>仓库工单 <ArrowUpRight size={14}/></a>}{salesAllowed && <a href={link("after_sales")}>售后单 <ArrowUpRight size={14}/></a>}</div></header>
      {actions.slice(0,12).map((t) => <a className="rh-task" href={link(t.module) + "&ticket=" + encodeURIComponent(t.id)} key={t.module+t.id}>
        <Boxes size={17}/><div><strong>{t.urgent && <em>紧急 </em>}{t.title}</strong><p>{t.warehouseName} · {t.module === "tickets" ? "工单" : "售后"} · {new Date(t.createdAt).toLocaleDateString("zh-CN")}</p></div>
        <span>{ticketLabels[t.status]}</span><ArrowUpRight size={15}/></a>)}
      {!actions.length && !loading && !errors.length && <p>暂无待处理单据</p>}
    </section>}
  </main>;
}
