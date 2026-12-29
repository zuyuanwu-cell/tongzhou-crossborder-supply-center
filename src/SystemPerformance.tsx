import * as React from "react";
import { fetchSystemPerformance, type SystemPerformanceSnapshot } from "./api";
import "./system-performance.css";

function duration(ms: number) {
  return ms < 1000 ? ms + " ms" : (ms / 1000).toFixed(1) + " 秒";
}

export function SystemPerformance() {
  const [version, refresh] = React.useReducer(n => n + 1, 0);
  const [data, setData] = React.useState<SystemPerformanceSnapshot>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    const controller = new AbortController();
    setError("");
    setLoading(true);
    fetchSystemPerformance(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message || "读取失败");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [version]);

  const scheduler = data?.scheduler;
  const daily = data?.dailyReads;
  const tasks = scheduler?.tasks || [];
  const rank = (task: typeof tasks[number]) => !task.enabled ? 4 : task.running ? 0 : task.waiting ? 1 : task.status === "failed" ? 2 : 3;
  const active = tasks.filter(task => rank(task) < 3).sort((a,b) => rank(a) - rank(b));
  const blockers = (lane: string) => tasks.filter(task => task.running && task.lane === lane).map(task => task.label).join("、");
  return <section className="dashboard-diagnostic-section system-perf" aria-label="性能与任务">
    <header><strong>性能与任务</strong><small>{scheduler && new Date(scheduler.generatedAt).toLocaleTimeString()} 快照</small>
      <button type="button" disabled={loading} onClick={refresh}>{loading ? "读取中…" : "刷新诊断"}</button>
    </header>
    {error && <p role="alert">{error}{data && " · 保留上次快照"}</p>}
    {data && scheduler && daily ? <>
      <div className="perf-grid">
        <div>后台同步<strong>{scheduler.enabled ? scheduler.counts.running + " 项运行中" : "自动调度已暂停"}</strong>
          <small>{active.filter(t => t.waiting).length} 项排队 · {active.filter(t => t.status === "failed").length} 项失败</small></div>
        <div>店铺日报<strong>{daily.pending} 项计算中</strong>
          <small>累计复用 {daily.hits} 次 · 合并 {daily.joined} 次 · 计算 {daily.builds} 次</small></div>
        <div>主线程延迟 P99<strong>{data.eventLoop ? duration(data.eventLoop.p99Ms) : "暂无样本"}</strong>
          <small>进程累计 CPU 时间 {data.cpuSeconds} 秒</small></div>
        <div>进程内存<strong>{data.memoryMb.rss} MB</strong>
          <small>缓存盘可用 {data.diskFreeGb == null ? "未知" : data.diskFreeGb + " GB"}</small></div>
      </div>
      {active.map(task => <div key={task.id} className="perf-row">
        <b>{task.label}</b>
        <span>{task.running ? "已运行 " + duration(Math.max(0, Date.parse(scheduler.generatedAt) - Date.parse(task.lastStartedAt))) + (task.rerunQueued ? " · 已安排再执行一次" : "")
          : task.waiting ? "排队中，等待 " + (blockers(task.lane) || "可用执行位")
          : "连续失败 " + task.failureCount + " 次" + (scheduler.enabled ? " · 预计重试 " + new Date(task.nextRunAt).toLocaleString() : "")}</span>
      </div>)}
      <details><summary>接口耗时排名 · 最多 8 项</summary>
        <p>每个接口取最近最多 300 次请求，95% 的响应耗时不超过所列值。请求数和服务端错误数为累计值。</p>
        {data.reportEncoding && <p>报表响应自服务启动以来已复用 {data.reportEncoding.hits} 次，
          合并并发请求 {data.reportEncoding.joined} 次，实际编码 {data.reportEncoding.encoded} 次。
          当前缓存 {data.reportEncoding.entries} 份，占用 {(data.reportEncoding.bytes / 1048576).toFixed(1)} MiB。</p>}
        {data.routes.map(row => <div className="perf-row" key={row.route}>
          <code>{row.route}</code><small>{row.count} 次 · {row.errors} 次错误</small>
          <b className={row.p95Ms >= data.slowThresholdMs ? "perf-slow" : ""}>{duration(row.p95Ms)}</b>
        </div>)}
      </details>
    </> : data && <p>当前服务版本暂不支持详细诊断。</p>}
  </section>;
}
