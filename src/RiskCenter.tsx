import { RiskDecision, GovernanceList } from "./Governance";
import React, { useEffect, useState } from "react";
import { permissionInbox, permissionRisks, type RiskReport } from "./api";
import "./risk-center.css";

const categories = ["全部", "审批", "冲突", "任职", "范围", "到期", "差异", "交接"];
const captions = [
  "全部记录",
  "待我审批",
  "权限冲突",
  "任职变动",
  "店铺范围",
  "到期与复核",
  "逐店差异",
  "交接清单",
];
const pageSize = 15;

export function RiskTab({ active, open, revision }: { active: boolean; open: () => void; revision: number }) {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      if (document.hidden) return;
      try {
        const result = await permissionInbox(controller.signal);
        if (!controller.signal.aborted) setCount(result.reminders);
      } catch {
        if (!controller.signal.aborted) setCount(undefined);
      }
    }
    void update();
    const timer = setInterval(update, 120000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", update);
    };
  }, [active, revision]);
  return (
    <button type="button" onClick={open} className={active ? "active" : ""}>
      风险中心{count ? <span title="待我审批和敏感方案提醒">{count}</span> : null}
    </button>
  );
}

export function RiskCenter({
  plan,
  profile,
  org,
  revision,
  refresh,
}: {
  plan: (id: string) => void;
  profile: (id: string) => void;
  org: () => void;
  revision: number;
  refresh: () => void;
}) {
  const [view, show] = useState<"risks" | "audit" | "assessment">("risks");
  const [status, filter] = useState("");
  const [notice, notify] = useState("");
  const [data, set] = useState<RiskReport>();
  const [err, error] = useState("");
  const [query, search] = useState("");
  const [category, choose] = useState("全部");
  const [page, go] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    error("");
    go(0);
    if (view !== "risks") return;
    permissionRisks(c.signal)
      .then((r) => {
        if (!c.signal.aborted) set(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) error(e.message || "读取失败");
      });
    return () => c.abort();
  }, [revision, view]);
  const term = query.trim().toLowerCase();
  const items = (data?.items || [])
    .filter((i) => !status || status === (i.status || "未处理"))
    .filter(
      (i) =>
        !term ||
        [i.title, i.member, i.project, i.detail, ...i.keys].some((s) => s?.toLowerCase().includes(term)),
    );
  const visible = category === "全部" ? items : items.filter((i) => i.kind === category);
  return (
    <section className="org-panel risk-panel">
      <div className="org-bar">
        <div>
          <h2>权限风险中心</h2>
          <p>核查与留痕 · 不改变账号、权限或审批结果</p>
        </div>
        <button
          onClick={() => {
            notify("");
            refresh();
          }}
          disabled={view === "risks" && !data && !err}
        >
          重新核查
        </button>
      </div>
      <div className="risk-filters">
        {(["risks", "audit", "assessment"] as const).map((v, i) => (
          <button
            key={v}
            onClick={() => {
              show(v);
              notify("");
            }}
            aria-pressed={view === v}
          >
            {["风险处理", "审计日志", "上线前评估"][i]}
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {view !== "risks" ? (
        <GovernanceList key={view} view={view} revision={revision} />
      ) : err ? (
        <p role="alert">{err}</p>
      ) : !data ? (
        <p role="status">正在核对任职和店铺配置…</p>
      ) : (
        <>
          <div className="risk-inbox">
            <strong>站内待办 · {data.reminders}</strong>
            <span>
              待我审批 {data.items.filter((i) => i.kind === "审批").length}　敏感方案提醒{" "}
              {data.items.filter((i) => i.kind === "到期" && i.status !== "已复核").length}
            </span>
            <small>
              {new Date(data.at).toLocaleString("zh-CN")} · {data.shops} 家已配置店铺
            </small>
          </div>
          <div className="risk-search">
            <select
              aria-label="按处理状态筛选"
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                go(0);
              }}
            >
              <option value="">所有处理状态</option>
              {["未处理", "待整改", "已核实", "合理授权", "交接完成", "已复核", "待复核"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <input
              type="search"
              aria-label="搜索风险记录"
              placeholder="搜索员工、项目、店铺或命中原因"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
          </div>
          <div className="risk-filters">
            {categories.map((k, i) => (
              <button
                key={k}
                aria-pressed={category === k}
                onClick={() => {
                  choose(k);
                  go(0);
                }}
              >
                {captions[i]} <b>{k === "全部" ? items.length : items.filter((r) => r.kind === k).length}</b>
              </button>
            ))}
          </div>
          <p>
            跨组支援和全店管理可能符合岗位需要，请结合任职核对。逐店差异仅比较日报显式配置，未验证订单推断、国家、仓库或
            SKU 限制。各类按记录计数，同一方案可出现多次。
          </p>
          {category === "到期" && <p>成本、利润试算到期前 7 天提醒。通过或创建满 30 天后提示复核。</p>}
          {!visible.length && (
            <p role="status">{term ? "没有符合搜索条件的记录。" : "本次核查未发现该范围内的记录。"}</p>
          )}
          {visible.slice(page * pageSize, (page + 1) * pageSize).map((r, i) => (
            <article className="risk-line" key={r.key || [r.planId, r.title, page, i].join("-")}>
              <span data-kind={r.kind}>{r.kind}</span>
              <div>
                <strong>{r.title}</strong>
                <p>{[r.member, r.project].filter(Boolean).join("　·　")}</p>
                <p>{r.detail}</p>
                {r.keys.length > 3 ? (
                  <details>
                    <summary>查看 {r.keys.length} 家店铺</summary>
                    {r.keys.join("、")}
                  </details>
                ) : (
                  r.keys.length > 0 && <small>{r.keys.join("、")}</small>
                )}
                {r.expiresAt && <p>截止 {new Date(r.expiresAt).toLocaleString("zh-CN")}</p>}
                <RiskDecision
                  item={r}
                  refresh={() => {
                    notify("已保存，可在审计日志查看处理历史。");
                    refresh();
                  }}
                />
              </div>
              {r.planId ? (
                <button onClick={() => plan(r.planId!)}>{r.kind === "审批" ? "去审批" : "查看方案"}</button>
              ) : r.userId ? (
                <button onClick={() => profile(r.userId!)}>用户档案</button>
              ) : (
                <button onClick={org}>组织架构</button>
              )}
            </article>
          ))}
          {visible.length > pageSize && (
            <div className="org-actions">
              <button disabled={!page} onClick={() => go(page - 1)}>
                上一页
              </button>{" "}
              {page + 1} / {Math.ceil(visible.length / pageSize)}{" "}
              <button disabled={(page + 1) * pageSize >= visible.length} onClick={() => go(page + 1)}>
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
