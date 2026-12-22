import React from "react";
import { RefreshCw } from "lucide-react";
import { fetchLoginAudit, type LoginAuditFilters, type LoginAuditPayload, type LoginAuditEntry } from "./api";
import "./login-audit.css";

const initial: LoginAuditFilters = { q: "", outcome: "", channel: "", from: "", to: "", page: 1 };
const channels = { web: "中台网页", mobile_admin: "中台移动端", setup: "管理员初始化", collector: "同舟智数" };
const methods = { account_password: "账号密码", legacy_access_code: "旧访问码", setup: "初始化", node_pair: "采集节点配对" };
const outcomes = { success: "成功", failure: "失败", denied: "拒绝" };
const reasons: Record<string, string> = {
  authenticated: "验证通过",
  collector_paired: "节点配对成功",
  legacy_success: "历史成功记录",
  access_code_disabled: "访问码已停用",
  invalid_request: "请求格式无效",
  credentials_required: "缺少账号或密码",
  unknown_account: "账号不存在",
  invalid_credentials: "账号或密码错误",
  account_disabled: "账号已停用",
  role_forbidden: "当前角色无权登录此端",
  login_rate_limited: "尝试次数过多",
  setup_closed: "初始化已关闭",
  setup_rejected: "初始化未通过",
  internal_error: "内部错误",
};
const dateTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

export function LoginAuditPanel({onTrace,onBlock}:{onTrace:(entry:LoginAuditEntry)=>void;onBlock?:(ip:string)=>void}) {
  const [draft, setDraft] = React.useState(initial);
  const [filters, setFilters] = React.useState(initial);
  const [payload, setPayload] = React.useState<LoginAuditPayload | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const requestVersion = React.useRef(0);

  React.useEffect(() => {
    const request = new AbortController();
    const version = ++requestVersion.current;
    setLoading(true);
    setError("");
    setPayload(null);
    fetchLoginAudit(filters, request.signal)
      .then(result => { if (version === requestVersion.current && !request.signal.aborted) setPayload(result); })
      .catch(reason => {
        if (version === requestVersion.current && !request.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "读取登录日志失败");
        }
      })
      .finally(() => { if (version === requestVersion.current && !request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [filters]);

  const pages = payload ? Math.max(1, Math.ceil(payload.total / payload.pageSize)) : 1;
  return (
    <main className="movement-page action-log-page login-audit-page">
      <section className="library-hero movement-hero">
        <div>
          <h2>登录日志</h2>
          <p>每个自然季度清理一次，保留当前季度和最近 {payload?.retentionQuarters ?? 1} 个完整季度。时间使用北京时间。</p>
        </div>
        <button className="sync-button" type="button" onClick={() => setFilters({ ...filters })} disabled={loading}>
          <RefreshCw size={16} />刷新
        </button>
      </section>
      <section className="panel action-log-panel">
        <form className="action-log-filters login-audit-filters" onSubmit={event => {
          event.preventDefault();
          setFilters({ ...draft, page: 1 });
        }}>
          <label><span>账号、节点、IP 或事件编号</span><input value={draft.q} onChange={e => setDraft({ ...draft, q: e.target.value })} /></label>
          <label><span>结果</span><select value={draft.outcome} onChange={e => setDraft({ ...draft, outcome: e.target.value })}>
            <option value="">全部结果</option>
            {Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label><span>登录端</span><select value={draft.channel} onChange={e => setDraft({ ...draft, channel: e.target.value })}>
            <option value="">全部登录端</option>
            {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label><span>开始日期</span><input type="date" value={draft.from} max={draft.to || undefined} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label>
          <label><span>结束日期</span><input type="date" value={draft.to} min={draft.from || undefined} onChange={e => setDraft({ ...draft, to: e.target.value })} /></label>
          <button type="submit" className="ghost-button">查询</button>
        </form>

        {loading ? <p role="status">正在读取登录日志…</p> : null}
        {error ? <p role="alert" className="login-audit-error">{error}</p> : null}
        {payload && !payload.entries.length ? <p role="status">当前筛选条件没有登录记录。</p> : null}
        {payload?.entries.length ? <div className="login-audit-table-wrap">
          <table className="login-audit-table">
            <thead><tr><th scope="col">时间</th><th scope="col">账号</th><th scope="col">登录端</th><th scope="col">结果</th><th scope="col">来源 IP</th><th scope="col">详情</th></tr></thead>
            <tbody>{payload.entries.map(entry => (
              <tr key={entry.id}>
                <td>{dateTime.format(new Date(entry.at))}</td>
                <td>{entry.username || "—"}{entry.displayName && entry.displayName !== entry.username ? <small>{entry.displayName}</small> : null}</td>
                <td>
                  {channels[entry.channel]}
                  {entry.channel === "collector" ? <small>
                    {entry.nodeName || entry.nodeHostname || "节点未记录"}
                    {!entry.nodeId && (entry.nodeName || entry.nodeHostname) ? "（客户端上报）" : ""}
                  </small> : null}
                </td>
                <td>
                  <span className={"status-pill " + (entry.outcome === "success" ? "good" : "warning")}>{outcomes[entry.outcome]}</span>
                  <small>{reasons[entry.reason] || entry.reason}</small>
                </td>
                <td>{entry.clientIp || "—"}<div>
                  {entry.outcome==="success" && ["web","setup","collector"].includes(entry.channel) &&
                    <button type="button" className="aa-link" onClick={()=>onTrace(entry)}>访问轨迹</button>}
                  {entry.clientIp && onBlock && <button type="button" className="aa-link aa-red" onClick={()=>onBlock(entry.clientIp)}>封禁 IP</button>}
                </div></td>
                <td><details><summary>查看</summary><dl>
                  <dt>事件编号</dt><dd>{entry.id}</dd>
                  <dt>用户编号</dt><dd>{entry.userId || "—"}</dd>
                  <dt>登录方式</dt><dd>{methods[entry.method] || "—"}</dd>
                  <dt>登录角色</dt><dd>{entry.role || "—"}</dd>
                  {entry.channel === "collector" ? <>
                    <dt>节点编号</dt><dd>{entry.nodeId || "—"}</dd>
                    <dt>电脑名称</dt><dd>{entry.nodeHostname || "—"}</dd>
                  </> : null}
                  <dt>直连对端 IP</dt><dd>{entry.peerIp || "—"}</dd>
                  <dt>访问来源</dt><dd>{entry.origin || "—"}</dd>
                  <dt>客户端</dt><dd>{entry.userAgent || "—"}</dd>
                  <dt>HTTP 状态</dt><dd>{entry.httpStatus}</dd>
                  <dt>响应耗时</dt><dd>{entry.durationMs === null ? "—" : entry.durationMs + " 毫秒"}</dd>
                </dl></details></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : null}
        {payload ? <div className="action-log-toolbar login-audit-pagination">
          <span>{payload.total.toLocaleString("zh-CN")} 条 · 第 {payload.page} / {pages} 页</span>
          <button type="button" className="ghost-button" disabled={payload.page <= 1} onClick={() => setFilters({ ...filters, page: payload.page - 1 })}>上一页</button>
          <button type="button" className="ghost-button" disabled={payload.page >= pages} onClick={() => setFilters({ ...filters, page: payload.page + 1 })}>下一页</button>
        </div> : null}
      </section>
    </main>
  );
}
