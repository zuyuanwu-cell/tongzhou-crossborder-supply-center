import React, { useState, useEffect } from "react";
import {
  projectSnapshot,
  projectCapability,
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

export function LeaderRequests() {
  const [leads, setLeads] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    projectCapability()
      .then((r) => {
        if (active) setLeads(r.leads);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (!leads) return null;
  return (
    <>
      <button
        className="leader-trigger"
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        项目申请
      </button>
      <dialog className="leader-dialog" aria-label="项目权限申请" ref={ref} onClose={() => setOpen(false)}>
        <div className="org-bar">
          <strong>项目权限申请</strong>
          <button onClick={() => ref.current?.close()}>关闭</button>
        </div>
        {open && <ProjectPermissions />}
      </dialog>
    </>
  );
}

type Decision = "approve" | "reject" | "revoke";
export function ProjectPermissions({
  focusPlan,
  onChange,
}: { focusPlan?: string; onChange?: () => void } = {}) {
  const focused = React.useRef<HTMLDetailsElement>(null);
  const [onlyFocused, limit] = useState(!!focusPlan);
  useEffect(() => limit(!!focusPlan), [focusPlan]);
  const [data, set] = useState<ProjectSnapshot>();
  const [draft, edit] = useState(empty);
  const [proposal, preview] = useState<PlanPreview>();
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [message, notify] = useState("");
  const [target, setTarget] = useState("");
  const [decision, choose] = useState<Decision>("revoke");
  const [pendingOnly, filterPending] = useState(false);
  const [reason, setReason] = useState("");
  const [query, search] = useState("");
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (onlyFocused && data && focused.current) {
      focused.current.open = true;
      focused.current.scrollIntoView({ block: "center" });
    }
  }, [onlyFocused, data]);
  const project = data?.projects.find((p) => p.id === draft.projectId);
  const shops = project?.shops.filter((key) => key.toLowerCase().includes(query.trim().toLowerCase())) || [];
  async function run(action: "refresh" | "preview" | "save" | Decision) {
    if (busy) return;
    report("");
    notify("");
    wait(true);
    try {
      if (action === "preview") {
        if (!data) return;
        preview(
          await previewPlan({ ...draft, expiresAt: new Date(draft.expiresAt).toISOString() }, data.revision),
        );
        return;
      }
      const command =
        action === "refresh"
          ? undefined
          : action !== "save"
            ? { action, revision: data?.revision, id: target, reason }
            : {
                ...draft,
                action,
                expiresAt: new Date(draft.expiresAt).toISOString(),
                revision: data?.revision,
                token: proposal?.token,
              };
      const value = await projectSnapshot(command);
      set(value);
      if (action !== "refresh") onChange?.();
      preview(undefined);
      setTarget("");
      setReason("");
      tick(Date.now());
      if (action === "save" || action === "refresh") {
        edit(empty);
        search("");
      }
      if (action !== "refresh")
        notify(
          {
            save: "申请已提交，请等待其他用户管理员审批。",
            approve: "审批通过，已进入试算。",
            reject: "已驳回申请。",
            revoke: "已取消该方案。",
          }[action] + "实际权限未改变。",
        );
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
    ["待审批", "试算中"].includes(p.status) && Date.parse(p.expiresAt) <= now ? "已到期" : p.status;
  return (
    <section className="org-panel project-perms">
      <div className="org-bar">
        <div>
          <h2>项目级权限 · 试算</h2>
          <p>
            {data?.manager
              ? "请核对逐店差异。申请人及受益人须回避审批。"
              : "可为本人负责项目的其他成员申请日报权限。"}{" "}
            审批通过仅用于试算，实际权限不变。
          </p>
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
              待审批 <b>{data.plans.filter((p) => active(p) === "待审批").length}</b>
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
                    <select
                      required
                      value={draft.userId}
                      onChange={(e) => change({ userId: e.target.value })}
                    >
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
                    <select
                      required
                      value={draft.roleId}
                      onChange={(e) => change({ roleId: e.target.value })}
                    >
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
              <h3>{data.manager ? "逐店比较" : "核对申请"}</h3>
              <p>
                {project?.name} · {project?.members.find((m) => m.id === draft.userId)?.label} ·{" "}
                {names(draft.actions)}
              </p>
              <p>
                {draft.keys.join("、")}　截止 {date(draft.expiresAt)}
              </p>
              {!data.manager && <p>管理员将核对模板、个人限制与当前权限差异。</p>}
              {draft.actions.some((a) => a === "cost" || a === "profit") && (
                <p className="org-caution">包含敏感财务权限，需说明业务用途。</p>
              )}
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
                  提交审批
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
          <div className="org-bar">
            <h4>
              {data.manager ? "申请与审批记录" : "我的申请"} · {data.plans.length}
            </h4>
            <button
              aria-pressed={pendingOnly}
              onClick={() => {
                limit(false);
                filterPending(!pendingOnly);
                setTarget("");
              }}
            >
              {pendingOnly ? "显示全部" : "只看待审批"}
            </button>
          </div>
          {onlyFocused && (
            <p>
              {data.plans.some((p) => p.id === focusPlan) ? "已定位风险中心记录。" : "当前记录已不可用。"}
              <button onClick={() => limit(false)}>查看全部记录</button>
            </p>
          )}
          {pendingOnly && !data.plans.some((p) => active(p) === "待审批") && <p>暂无待审批申请。</p>}
          {!data.plans.length && <p>还没有保存的方案。</p>}
          {data.plans
            .filter((p) => (onlyFocused ? p.id === focusPlan : !pendingOnly || active(p) === "待审批"))
            .map((p) => (
              <details key={p.id} ref={p.id === focusPlan ? focused : undefined}>
                <summary>
                  {p.projectName}　{p.member}　{p.roleName} · V{p.number}　{active(p)}
                </summary>
                <p>
                  {p.actor} 创建于 {date(p.at)}　截止 {date(p.expiresAt)}
                </p>
                <p>
                  {p.reason}　·　{names(p.actions)}　·　{p.keys.join("、")}
                </p>
                {p.actions.some((a) => a === "cost" || a === "profit") && (
                  <p className="org-caution">涉及敏感财务权限</p>
                )}
                {p.reviewedAt && (
                  <p>
                    {p.reviewedBy} 于 {date(p.reviewedAt)} {p.decision === "approved" ? "通过" : "驳回"}　
                    {p.reviewReason}
                  </p>
                )}
                {!p.decision && <p>历史试算方案，沿用原记录。</p>}
                {["试算中", "待审批"].includes(active(p)) && <Rows rows={p.rows} />}
                {data.manager && active(p) === "待审批" && !p.canReview && (
                  <p>申请人和受益人须回避，请由其他用户管理员审批。</p>
                )}
                {p.revokedAt ? (
                  <p>
                    {p.revokedBy} 于 {date(p.revokedAt)} {p.decision === "pending" ? "撤回" : "撤销"}　
                    {p.revocationReason}
                  </p>
                ) : target === p.id ? (
                  <div className="org-actions">
                    <input
                      placeholder={decision === "revoke" ? "取消原因" : "审批意见"}
                      maxLength={200}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <button disabled={busy} onClick={() => setTarget("")}>
                      取消
                    </button>
                    <button
                      disabled={
                        busy ||
                        !!proposal ||
                        !reason.trim() ||
                        (decision !== "revoke" && active(p) !== "待审批")
                      }
                      onClick={() => run(decision)}
                    >
                      确认
                      {decision === "approve"
                        ? "通过试算"
                        : decision === "reject"
                          ? "驳回"
                          : p.decision === "pending"
                            ? "撤回"
                            : "撤销"}
                    </button>
                  </div>
                ) : (
                  <div className="org-actions">
                    {(["approve", "reject", "revoke"] as const)
                      .filter((a) => (a === "revoke" ? p.canRevoke : p.canReview && active(p) === "待审批"))
                      .map((a) => (
                        <button
                          key={a}
                          className={a === "approve" ? "primary" : ""}
                          disabled={
                            busy || !!proposal || (a === "approve" && p.rows.some((r) => r.blocked.length))
                          }
                          onClick={() => {
                            choose(a);
                            setTarget(p.id);
                            setReason("");
                          }}
                        >
                          {a === "approve"
                            ? "通过试算"
                            : a === "reject"
                              ? "驳回"
                              : p.decision === "pending"
                                ? "撤回申请"
                                : "撤销方案"}
                        </button>
                      ))}
                  </div>
                )}
              </details>
            ))}
        </>
      )}
    </section>
  );
}
