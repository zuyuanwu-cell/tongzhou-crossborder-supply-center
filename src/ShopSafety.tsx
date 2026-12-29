import { useState, useEffect, useRef } from "react";
import { ArrowLeft, RefreshCw, ShieldCheck, PauseCircle } from "lucide-react";
import { shopSimulation, type SimulationPolicy, type ShopSimulation } from "./api";
import "./shop-safety.css";

const time = (ms: number) =>
  new Date(ms).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
const scenario = (name: string) => (name === "restore" ? "恢复缺失映射" : "紫鸟环境重建");
const drills = [
  ["failure", "单店复核失败"],
  ["manual", "人工修改后回滚"],
  ["directory", "妙手目录减少 25%"],
  ["rule", "同规则连续失败"],
  ["severe", "严重误匹配"],
];
export function ShopSafety({ back }: { back: () => void }) {
  const [data, set] = useState<ShopSimulation>();
  const [draft, edit] = useState<SimulationPolicy>();
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [kind, choose] = useState("manual");
  const [query, search] = useState("");
  const [limit, more] = useState(12);
  const request = useRef<AbortController | null>(null);
  async function load(action?: string, extra: Record<string, unknown> = {}) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lock(true);
    fail("");
    notify("");
    try {
      const result = await shopSimulation(
        action ? { action, revision: data?.revision, ...extra } : undefined,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      set(result);
      edit(result.policy);
      if (action) notify(result.audit[0]?.message || "已更新");
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message);
    } finally {
      if (!controller.signal.aborted) lock(false);
    }
  }
  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data?.policy);
  const disabled = busy || !data?.canManage;
  const rows =
    data?.rows.filter((r) =>
      [r.title, r.key, r.storeId, r.group, r.reason]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ) || [];
  const ready = data?.rows.filter((r) => r.ready).length || 0;
  return (
    <main className="sgc-page safety">
      <header>
        <div>
          <b>自动化安全控制中心</b>
          <p>店铺身份核验 · Shopee</p>
        </div>
        <div>
          <button className="ghost-button" onClick={back}>
            <ArrowLeft size={16} />
            店铺管理
          </button>
          <button className="ghost-button" disabled={busy} onClick={() => load()}>
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </header>
      <section className="safe-banner">
        <ShieldCheck size={28} />
        <div>
          <strong>纯模拟 · {data?.paused ? "已暂停" : data?.stops.length ? "存在熔断" : "待手动演练"}</strong>
          <div>只保存演练记录和策略。不会触发采集、修改绑定或回写日报。</div>
        </div>
        {data?.canManage && (
          <button className="ghost-button" disabled={busy || data.paused} onClick={() => load("pause")}>
            <PauseCircle size={16} />
            暂停全部模拟
          </button>
        )}
      </section>
      {busy && <div role="status">正在重新核验…</div>}
      {error && (
        <div className="safe-alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="safe-note" role="status">
          {notice}
        </div>
      )}
      {data && draft && (
        <>
          {!data.canManage && <small>当前为只读视图，仅全范围内部管理员可操作模拟。</small>}
          <div className="safe-stats">
            {[
              ["核验环境", data.observed],
              ["单店拦截 D", data.blocked],
              ["待复核计划", data.pending],
              ["二次核验通过", ready],
              ["今日已模拟", data.used + " / " + data.policy.limit],
            ].map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          {data.stops.map((s) => (
            <div className="safe-alert" key={s.target + s.level}>
              {s.level}熔断 · {s.target === "*" ? "全部模拟" : s.target} · {s.reason}
            </div>
          ))}
          <div className="safe-layout">
            <section>
              <h3>
                灰度策略 <small>版本 {data.revision}</small>
              </h3>
              <fieldset disabled={disabled}>
                <label>
                  模拟场景
                  <select
                    value={draft.scenario}
                    onChange={(e) => edit({ ...draft, scenario: e.target.value })}
                  >
                    {["restore", "rebuild"].map((v) => (
                      <option key={v} value={v}>
                        {scenario(v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  站点代码
                  <input
                    value={draft.site}
                    placeholder="例如 ID"
                    maxLength={2}
                    onChange={(e) => edit({ ...draft, site: e.target.value.toUpperCase() })}
                  />
                </label>
                <label>
                  项目组
                  <input
                    placeholder="全部项目组"
                    value={draft.group}
                    onChange={(e) => edit({ ...draft, group: e.target.value })}
                  />
                </label>
                <label>
                  固定分组比例
                  <select
                    value={draft.percent}
                    onChange={(e) => edit({ ...draft, percent: Number(e.target.value) })}
                  >
                    {[5, 20, 50, 100].map((v) => (
                      <option key={v} value={v}>
                        {v}%
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  每日上限（家）
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={draft.limit}
                    onChange={(e) => edit({ ...draft, limit: Number(e.target.value) })}
                  />
                </label>
                <label>
                  白名单
                  <input
                    placeholder="店铺 Key，逗号分隔"
                    value={draft.allow}
                    onChange={(e) => edit({ ...draft, allow: e.target.value })}
                  />
                </label>
                <label>
                  排除名单
                  <input
                    placeholder="优先排除，逗号分隔"
                    value={draft.exclude}
                    onChange={(e) => edit({ ...draft, exclude: e.target.value })}
                  />
                </label>
              </fieldset>
              <p>按店铺 Key 固定分组，白名单仍受比例限制。保存会暂停模拟并清空待核验计划。</p>
              <div className="safe-actions">
                <button
                  className="ghost-button"
                  disabled={disabled || !dirty}
                  onClick={() => load("save", { policy: draft })}
                >
                  保存并暂停
                </button>
                <button
                  className="sync-button"
                  disabled={
                    disabled || dirty || !data.total || !draft.site || (!data.paused && !data.stops.length)
                  }
                  onClick={() => load("resume")}
                >
                  恢复模拟
                </button>
              </div>
            </section>
            <section>
              <h3>
                熔断保护 <small>按需检查</small>
              </h3>
              <p>
                有效妙手目录 {data.total} 家 · 恢复时基准 {data.baseline || "未建立"}
                {!data.total && " · 请等待有效目录后再恢复模拟"}
              </p>
              <ul>
                <li>单店身份冲突或旧环境仍在使用，跳过该店。</li>
                <li>节点 10 分钟内 3 家异常，暂停该节点。</li>
                <li>同规则 30 分钟内失败 3 次，暂停该规则。</li>
                <li>平台 30 分钟内至少 20 次，失败率超过 5% 时暂停。</li>
                <li>目录减少至少 20% 时暂停全部模拟。</li>
              </ul>
              <h3>独立故障演练</h3>
              <p>使用虚构店铺测试回滚或拒绝覆盖，不占用额度。演练结果记入审计。</p>
              <div className="safe-actions">
                <select aria-label="故障类型" value={kind} onChange={(e) => choose(e.target.value)}>
                  {drills.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  className="ghost-button"
                  disabled={disabled || dirty}
                  onClick={() => load("drill", { kind })}
                >
                  演练故障
                </button>
              </div>
            </section>
          </div>
          <section>
            <h3>
              身份二次核验 <small>A 级环境 {data.rows.length}</small>
            </h3>
            <p>
              生成计划后，等待同一节点下一次独立采集核验。刷新不计次数。版本变化或超过 48 小时须重新规划。
            </p>
            {data.invalid > 0 && <p className="safe-alert">{data.invalid} 项计划失效，复核时将拦截。</p>}
            <div className="safe-actions">
              <input
                aria-label="搜索候选"
                placeholder="搜索店名、Key、环境或原因"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  more(12);
                }}
              />
              <button
                className="ghost-button"
                disabled={disabled || dirty || data.paused || !data.rows.some((r) => r.eligible)}
                onClick={() => load("plan")}
              >
                {data.pending ? "替换计划" : "生成模拟计划"}
              </button>
              <button
                className="sync-button"
                disabled={disabled || dirty || data.paused || !data.pending}
                onClick={() => load("run")}
              >
                复核并模拟
              </button>
            </div>
            {!rows.length && (
              <p className="safe-empty">
                {data.rows.length
                  ? "没有符合搜索条件的候选"
                  : "暂无 A 级环境。可先演练故障，或在自动化观察中核对样本。"}
              </p>
            )}
            {rows.slice(0, limit).map((r) => (
              <details key={r.id}>
                <summary>
                  {r.title} · {r.site} · {r.reason || (r.ready ? "可模拟恢复" : "可加入计划")}
                </summary>
                <p>
                  {r.key} · {r.group} · 紫鸟 {r.storeId} · {scenario(r.scenario)} · 分组 {r.bucket + 1}/100
                </p>
                <small>
                  版本 {r.version.slice(0, 12)} · 连续核验 {r.count} 次 · {time(r.last)}
                </small>
              </details>
            ))}
            {rows.length > limit && (
              <button className="ghost-button" onClick={() => more(limit + 20)}>
                更多候选
              </button>
            )}
          </section>
          <section>
            <h3>执行与回滚</h3>
            {!data.runs.length && <small>还没有模拟快照。回滚前将核对绑定版本和后续变更。</small>}
            {data.runs.map((r) => (
              <details key={r.ref}>
                <summary>
                  {time(r.at)} · {r.title || r.ref} ·{" "}
                  {r.failed ? "失效拦截" : r.rolled ? "已模拟回滚" : "模拟映射已建立"}
                </summary>
                {r.before && (
                  <p>
                    节点 {r.before.node} · 紫鸟 {r.before.store} · 未绑定 → {r.after?.key} · 版本{" "}
                    {r.version?.slice(0, 12)}
                  </p>
                )}
                {!r.rolled && (
                  <div className="safe-actions">
                    <button
                      className="ghost-button"
                      disabled={disabled || dirty}
                      onClick={() => load("rollback", { ref: r.ref })}
                    >
                      模拟回滚
                    </button>
                    <button
                      className="ghost-button"
                      disabled={disabled || dirty}
                      onClick={() => load("mismatch", { ref: r.ref })}
                    >
                      模拟误配并暂停全部演练
                    </button>
                  </div>
                )}
              </details>
            ))}
          </section>
          <section>
            <h3>
              模拟审计 <small>最近 30 条 · 北京时间</small>
            </h3>
            {!data.audit.length && <small>暂无操作记录</small>}
            {data.audit.map((a) => (
              <div className="safe-log" key={a.rev}>
                <small>
                  {time(a.at)} · {a.actor}
                </small>{" "}
                {a.message}
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
