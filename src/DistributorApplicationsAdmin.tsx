import React from "react";
import { Archive, Plus, RotateCcw } from "lucide-react";
import {
  fetchDistributorApplications,
  updateDistributorApplicationStatus,
  type DistributorApplication,
  type DistributorApplicationPayload,
  type DistributorApplicationView,
} from "./api";

const statusLabels: Record<string, { label: string; tone: string }> = {
  pending: { label: "待处理", tone: "warning" },
  contacted: { label: "已联系", tone: "muted" },
  approved: { label: "已通过", tone: "good" },
  rejected: { label: "已拒绝", tone: "danger" },
};

export function DistributorApplicationsAdmin({ onCreateAccount }: { onCreateAccount: (application: DistributorApplication) => void }) {
  const [view, setView] = React.useState<DistributorApplicationView>("active");
  const [result, setResult] = React.useState<{ view: DistributorApplicationView; payload: DistributorApplicationPayload } | null>(null);
  const [retry, setRetry] = React.useState(0);
  const [busyId, setBusyId] = React.useState("");
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const payload = result?.view === view ? result.payload : null;
  const archived = view === "archived";

  React.useEffect(() => {
    const controller = new AbortController();
    void fetchDistributorApplications(view, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ view, payload: data });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "分销申请读取失败");
    });
    return () => controller.abort();
  }, [view, retry]);

  function selectView(next: DistributorApplicationView) {
    if (next === view) return;
    setError("");
    setNotice("");
    setView(next);
  }

  async function changeStatus(application: DistributorApplication, status: "pending" | "contacted" | "rejected") {
    if (busyId) return;
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      const data = await updateDistributorApplicationStatus(application.id, status, { view, expectedStatus: application.status });
      setResult({ view, payload: data });
      setNotice(status === "rejected" ? "申请已拒绝并归档。" : status === "pending" ? "申请已恢复为待处理。" : "申请已标记为已联系。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "分销申请状态更新失败");
    } finally {
      setBusyId("");
    }
  }

  return <section className="panel distributor-application-panel access-application-panel" aria-labelledby="distributor-applications-title">
    <div className="panel-heading">
      <div><h2 id="distributor-applications-title">分销账号申请</h2></div>
      {result ? <span className={`status-pill ${result.payload.counts.pending ? "warning" : "good"}`}>{result.payload.counts.pending} 条待处理</span> : null}
    </div>
    <div className="access-application-view" role="group" aria-label="分销申请列表">
      <button type="button" className="ghost-button compact-button" aria-pressed={!archived} disabled={Boolean(busyId)} onClick={() => selectView("active")}>当前申请</button>
      <button type="button" className="ghost-button compact-button" aria-pressed={archived} disabled={Boolean(busyId)} onClick={() => selectView("archived")}><Archive size={14} />已归档{result?.payload.counts.archived != null ? ` (${result.payload.counts.archived})` : ""}</button>
    </div>
    {notice ? <p className="notice access-global-notice" role="status">{notice}</p> : null}
    {error ? <div className="notice warning" role="alert">{error} <button type="button" className="ghost-button compact-button" onClick={() => { setError(""); setResult(null); setRetry((value) => value + 1); }}>刷新列表</button></div> : null}
    <div className="distributor-application-list" aria-busy={!payload && !error}>
      {!payload && !error ? <div className="stockup-empty">正在读取分销申请…</div> : null}
      {payload?.applications.map((application) => {
        const status = statusLabels[application.status];
        const waiting = application.status === "pending" || application.status === "contacted";
        return <article className="distributor-application-item" key={application.id}>
          <div>
            <strong>{application.companyName}</strong>
            <span>{application.contactName} · {application.market || "未填写市场"}</span>
            <small>{[application.phone, application.wechat, application.email].filter(Boolean).join(" / ") || "未填写联系方式"}</small>
            {application.sourceSku ? <small>来源 SKU {application.sourceSku}</small> : null}
            {application.note ? <small>{application.note}</small> : null}
            {archived && application.updatedAt ? <small>归档时间 {new Date(application.updatedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}（北京时间）</small> : null}
          </div>
          <span className={`status-pill ${status?.tone || "muted"}`}>{status?.label || application.status}</span>
          <div className="distributor-application-actions">
            {archived ? <button type="button" className="ghost-button compact-button" disabled={Boolean(busyId)} onClick={() => void changeStatus(application, "pending")}><RotateCcw size={14} />恢复待处理</button> : null}
            {!archived && waiting ? <>
              <button type="button" className="sync-button compact-button" disabled={Boolean(busyId)} onClick={() => onCreateAccount(application)}><Plus size={14} />建账号</button>
              {application.status === "pending" ? <button type="button" className="ghost-button compact-button" disabled={Boolean(busyId)} onClick={() => void changeStatus(application, "contacted")}>已联系</button> : null}
              <button type="button" className="ghost-button compact-button danger-button" disabled={Boolean(busyId)} onClick={() => void changeStatus(application, "rejected")}>拒绝并归档</button>
            </> : null}
          </div>
        </article>;
      })}
      {payload && !payload.applications.length ? <div className="stockup-empty">{archived ? "暂无已归档申请" : "暂无当前申请"}</div> : null}
    </div>
  </section>;
}
