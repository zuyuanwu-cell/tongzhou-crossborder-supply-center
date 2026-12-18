import React, { useState, useEffect } from "react";
import {
  projectSnapshot,
  previewPlan,
  type ProjectAction,
  type ProjectDraft,
  type ProjectSnapshot,
  type PlanPreview,
  type ProjectRow,
} from "./api";
import "./project-permissions.css";

const labels = { view: "查看日报", edit: "编辑日报", cost: "查看成本", profit: "查看利润" };
const names = (a: ProjectAction[]) => a.map((k) => labels[k]).join("、") || "无";
const toggle = <T,>(items: T[], value: T) =>
  items.includes(value) ? items.filter((k) => k !== value) : [...items, value];
const empty: ProjectDraft = {
  projectId: "",
  userId: "",
  roleId: "",
  actions: ["view"],
  keys: [],
  reason: "",
  expiresAt: "",
};
const date = (s: string) => new Date(s).toLocaleString("zh-CN", { hour12: false });
function Rows({ rows }: { rows: ProjectRow[] }) {
  return (
    <div>
      {rows.map((r) => (
        <div key={r.key} className="impact-person">
          <strong>{r.key}</strong>
          <p>现有配置　{names(r.existing)}</p>
          <p>项目方案　{names(r.planned)}</p>
          <p>
            拟新增　{names(r.planned.filter((a) => !r.existing.includes(a)))}　·　方案未覆盖　
            {names(r.existing.filter((a) => !r.planned.includes(a)))}
          </p>
          {r.blocked.length > 0 && <p className="org-caution">模板或个人限制未通过　{names(r.blocked)}</p>}
        </div>
      ))}
    </div>
  );
}

export function ProjectPermissions() {
  const [data, set] = useState<ProjectSnapshot>();
  const [draft, edit] = useState(empty);
  const [proposal, preview] = useState<PlanPreview>();
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [message, notify] = useState("");
  const [revoke, setRevoke] = useState("");
  const [reason, setReason] = useState("");
  const [query, search] = useState("");
  const [now, tick] = useState(Date.now);
  const project = data?.projects.find((p) => p.id === draft.projectId);
  const shops = project?.shops.filter((key) => key.toLowerCase().includes(query.trim().toLowerCase())) || [];
  async function run(action: "refresh" | "preview" | "save" | "revoke") {
    if (busy) return;
    report("");
    notify("");
    wait(true);
    try {
      if (action === "preview" && data) {
        preview(
          await previewPlan({ ...draft, expiresAt: new Date(draft.expiresAt).toISOString() }, data.revision),
        );
        return;
      }
      const command =
        action === "refresh"
          ? undefined
          : action === "revoke"
            ? { action, revision: data?.revision, id: revoke, reason }
            : {
                ...draft,
                action,
                expiresAt: new Date(draft.expiresAt).toISOString(),
                revision: data?.revision,
                token: proposal?.token,
              };
      const value = await projectSnapshot(command);
      set(value);
      preview(undefined);
      setRevoke("");
      setReason("");
      tick(Date.now());
      if (action === "save" || action === "refresh") {
        edit(empty);
        search("");
      }
      if (action !== "refresh")
        notify(action === "save" ? "试算方案已保存，现有权限未改变。" : "方案已撤销，原权限保持不变。");
    } catch (e) {
      preview(undefined);
      report(e instanceof Error ? e.message : "请求失败");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run("refresh");
    const timer = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  function change(patch: Partial<ProjectDraft>) {
    edit({ ...draft, ...patch });
    preview(undefined);
    notify("");
    report("");
  }
  const active = (p: ProjectSnapshot["plans"][number]) =>
    p.status === "试算中" && Date.parse(p.expiresAt) <= now ? "已到期" : p.status;
  return (
    <section className="org-panel project-perms">
      <div className="org-bar">
        <div>
          <h2>项目级权限 · 试算</h2>
          <p>对比店铺日报的现有配置与项目方案。保存、撤销和到期均不改变实际访问权限。</p>
        </div>
        <button disabled={busy} onClick={() => run("refresh")}>
          刷新并重置
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <div className="org-counts">
            <span>
              启用项目 <b>{data.projects.length}</b>
            </span>
            <span>
              试算中 <b>{data.plans.filter((p) => active(p) === "试算中").length}</b>
            </span>
            <span>
              待核对 <b>{data.plans.filter((p) => /复核|失效/.test(active(p))).length}</b>
            </span>
          </div>
          {!data.projects.length ? (
            <p className="org-caution">请在组织架构中启用项目，指定负责人并关联店铺目录来源。</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run("preview");
              }}
            >
              <fieldset disabled={busy || !!proposal}>
                <div className="plan-fields">
                  <label>
                    所属项目
                    <select
                      required
                      value={draft.projectId}
                      onChange={(e) => {
                        change({ ...empty, projectId: e.target.value });
                        search("");
                      }}
                    >
                      <option value="">请选择项目</option>
                      {data.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.parent} / {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    项目成员
                    <select required value={draft.userId} onChange={(e) => change({ userId: e.target.value })}>
                      <option value="">请选择直营成员</option>
                      {project?.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    岗位模板
                    <select required value={draft.roleId} onChange={(e) => change({ roleId: e.target.value })}>
                      <option value="">请选择项目岗位</option>
                      {data.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · V{r.number}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    截止时间（本地时间）
                    <input
                      required
                      type="datetime-local"
                      value={draft.expiresAt}
                      onChange={(e) => change({ expiresAt: e.target.value })}
                    />
                  </label>
                </div>
                {project && (
                  <>
                    {!project.members.length && (
                      <p className="org-caution">该组没有启用的直营成员，管理员和外部账号不参与试算。</p>
                    )}
                    <h4>
                      店铺范围 · 已选 {draft.keys.length} / {project.shops.length}
                    </h4>
                    {!project.shops.length ? (
                      <p className="org-caution">未找到明确归属的店铺。请核对项目关联的店铺组及店铺归属。</p>
                    ) : (
                      <>
                        <input
                          type="search"
                          placeholder="搜索店铺标识"
                          value={query}
                          onChange={(e) => search(e.target.value)}
                        />
                        <div className="plan-options">
                          {shops.map((k) => (
                            <label key={k}>
                              <input
                                type="checkbox"
                                checked={draft.keys.includes(k)}
                                onChange={() => change({ keys: toggle(draft.keys, k) })}
                              />
                              {k}
                            </label>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
                <h4>本次允许的动作</h4>
                <div className="plan-options">
                  {(Object.keys(labels) as ProjectAction[]).map((a) => (
                    <label key={a}>
                      <input
                        type="checkbox"
                        disabled={a === "view"}
                        checked={draft.actions.includes(a)}
                        onChange={() => change({ actions: toggle(draft.actions, a) })}
                      />
                      {labels[a]}
                    </label>
                  ))}
                </div>
                <p>
                  查看为必选。编辑、成本和利润须单独勾选，并受本岗位模板和账号个人禁止限制。不会借用其他项目或个人额外允许。
                </p>
                <label>
                  方案原因
                  <input
                    required
                    maxLength={200}
                    value={draft.reason}
                    onChange={(e) => change({ reason: e.target.value })}
                  />
                </label>
              </fieldset>
              {!proposal && (
                <button className="primary" disabled={busy || !draft.keys.length || !draft.reason.trim()}>
                  预览项目方案
                </button>
              )}
            </form>
          )}
          {proposal && (
            <div className="org-review">
              <h3>逐店比较</h3>
              <Rows rows={proposal.rows} />
              <div className="org-actions">
                <button disabled={busy} onClick={() => preview(undefined)}>
                  返回修改
                </button>
                <button
                  className="primary"
                  disabled={busy || proposal.rows.some((r) => r.blocked.length > 0)}
                  onClick={() => run("save")}
                >
                  保存试算方案
                </button>
              </div>
            </div>
          )}
          <p>仅按明确的店铺配置核对，不含订单推断及国家、仓库、SKU 逐行判断。方案未覆盖的权限不会被收回。</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <h4>方案记录 · {data.plans.length}</h4>
          {!data.plans.length && <p>还没有保存的方案。</p>}
          {data.plans.map((p) => (
            <details key={p.id}>
              <summary>
                {p.projectName}　{p.member}　{p.roleName} · V{p.number}　{active(p)}
              </summary>
              <p>
                {p.actor} 创建于 {date(p.at)}　截止 {date(p.expiresAt)}
              </p>
              <p>
                {p.reason}　·　{names(p.actions)}　·　{p.keys.join("、")}
              </p>
              {active(p) === "试算中" && <Rows rows={p.rows} />}
              {p.revokedAt ? (
                <p>
                  {p.revokedBy} 于 {date(p.revokedAt)} 撤销　{p.revocationReason}
                </p>
              ) : revoke === p.id ? (
                <div className="org-actions">
                  <input
                    placeholder="撤销原因"
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <button disabled={busy} onClick={() => setRevoke("")}>
                    取消
                  </button>
                  <button disabled={busy || !reason.trim()} onClick={() => run("revoke")}>
                    确认撤销
                  </button>
                </div>
              ) : (
                <button
                  disabled={busy || !!proposal}
                  onClick={() => {
                    setRevoke(p.id);
                    setReason("");
                  }}
                >
                  撤销方案
                </button>
              )}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
