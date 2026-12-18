import React, { useEffect, useState } from "react";
import { Building2, FolderKanban, RefreshCw, Plus, Users, ArrowLeftRight, Network } from "lucide-react";
import { fetchOrganization, saveOrganization, type OrgNode, type OrgSnapshot } from "./api";
import "./organization.css";

const states = { active: "启用中", draft: "草稿", archived: "已归档", vacant: "待接管" };
const kindName = { department: "部门", project: "项目组" };
const toggle = (list: string[], key: string) =>
  list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
const stamp = (s: string) => new Date(s).toLocaleString("zh-CN", { hour12: false });
type Source = OrgSnapshot["sources"][number];

export function OrganizationPanel({
  revisionKey,
  onProfile,
  userIds,
}: {
  revisionKey: number;
  onProfile: (id: string) => void;
  userIds: string[];
}) {
  const [data, setData] = useState<OrgSnapshot>();
  const [selected, select] = useState("");
  const [draft, edit] = useState<OrgNode>();
  const [query, search] = useState("");
  const [personQuery, filterPeople] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, notify] = useState("");
  const [error, report] = useState("");
  const [revision, refresh] = useState(0);
  const [preview, review] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);
    report("");
    notify("");
    fetchOrganization(ctrl.signal)
      .then((value) => {
        if (!ctrl.signal.aborted) setData(value);
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) report(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [revision, revisionKey]);
  if (!data)
    return (
      <div className="panel org-loading">
        {error || "正在加载组织架构…"} {error && <button onClick={() => refresh(revision + 1)}>重试</button>}
      </div>
    );
  const { nodes, people, sources, history, version } = data;
  const index = new Map(nodes.map((n) => [n.id, n]));
  const accounts = new Map(people.map((p) => [p.id, p]));
  const who = (id: string) => {
    const u = accounts.get(id);
    return u ? u.displayName + " · " + u.username : id ? "已失效 · " + id : "未指定";
  };
  const current = index.get(selected);
  const prior = index.get(draft?.id || "");
  const departments = nodes.filter((n) => n.kind === "department" && n.status === "active");
  const projects = nodes.filter((n) => n.kind === "project");
  const pending = sources.filter((s) => !nodes.some((n) => n.sourceKeys.includes(s.key)));
  const title = (s: Source) => (s.type === "shop" ? "店铺目录" : "企微通知");
  const path = (n: OrgNode) => {
    const ids: string[] = [];
    for (let p = index.get(n.parentId); p && !ids.includes(p.id); p = index.get(p.parentId)) ids.unshift(p.id);
    return ids;
  };
  const breadcrumb = (n: OrgNode) => ["同舟供应链", ...path(n).map((id) => index.get(id)?.name)].join(" / ");
  function begin(node: OrgNode) {
    edit({
      ...node,
      status: node.status === "vacant" ? "active" : node.status,
      leaderId: accounts.has(node.leaderId) ? node.leaderId : "",
      memberIds: node.memberIds.filter((x) => accounts.has(x)),
      deputyIds: node.deputyIds.filter((x) => accounts.has(x)),
    });
    setReason("");
    filterPeople("");
    notify("");
    report("");
    review(false);
  }
  function create(kind: OrgNode["kind"], source?: Source) {
    begin({
      id: "",
      kind,
      parentId:
        current?.kind === "department" && current.status === "active"
          ? current.id
          : kind === "project"
            ? current?.parentId || (departments.length === 1 ? departments[0].id : "")
            : "",
      status: kind === "project" ? "draft" : "active",
      name: source?.name || "",
      leaderId: "",
      memberIds: [],
      deputyIds: [],
      sourceKeys: source ? [source.key] : [],
    });
  }
  function change(fields: Partial<OrgNode>) {
    if (draft) edit({ ...draft, ...fields });
  }
  function choose(id: string) {
    select(id);
    report("");
    notify("");
  }
  function tree(parent: string, level = 0): React.ReactNode {
    return nodes
      .filter((n) => n.parentId === parent)
      .map((n) => {
        const matches = [n.name, who(n.leaderId), ...n.memberIds.map(who)]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        return (
          <React.Fragment key={n.id}>
            {matches && (
              <button
                className={selected === n.id ? "chosen" : ""}
                disabled={!!draft}
                style={{ paddingLeft: 12 + Math.min(level, 5) * 14 }}
                onClick={() => choose(n.id)}
              >
                {n.kind === "department" ? <Building2 size={16} /> : <FolderKanban size={16} />}
                <span>{n.name}</span>
                {n.status !== "active" && <small>{states[n.status]}</small>}
              </button>
            )}
            {tree(n.id, level + 1)}
          </React.Fragment>
        );
      });
  }
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    report("");
    try {
      const result = await saveOrganization(draft, version, reason);
      setData(result);
      select(result.savedId || "");
      edit(undefined);
      search("");
      notify("已保存组织档案，原店铺权限和通知配置保持不变。");
    } catch (e) {
      report(e instanceof Error ? e.message : "保存失败");
      review(false);
    } finally {
      setBusy(false);
    }
  }
  const project = draft?.kind === "project";
  const changedLeader = !!prior?.leaderId && draft?.leaderId !== prior.leaderId;
  const needsReason = changedLeader || (!!prior && prior.status !== draft?.status);
  const linked = (n: OrgNode) => n.sourceKeys.map((key) => sources.find((s) => s.key === key));
  const invalid = prior?.memberIds.filter((id) => !accounts.has(id)) || [];
  const sourceInfo = (s: Source) =>
    s.type === "shop"
      ? s.shops +
        " 条店铺归属记录 · 原负责人 " +
        (s.leaders.map((id) => (accounts.has(id) ? who(id) : id + "（待核对）")).join("、") || "未设置") +
        " · 原成员 " +
        s.members.length +
        " 人"
      : (s.enabled ? "启用中" : "未启用") + " · 仅作通知来源参考";
  const previewMembers = draft
    ? [...new Set([...draft.memberIds, ...draft.deputyIds, draft.leaderId].filter(Boolean))]
    : [];
  return (
    <section className="org-panel" aria-label="组织架构">
      <header className="org-bar">
        <div>
          <h2>组织架构</h2>
          <p>这里只登记组织关系。任命、交接和关联来源都不会改变业务权限或企微通知。</p>
        </div>
        <button disabled={busy || !!draft} onClick={() => refresh(revision + 1)}>
          <RefreshCw size={14} />
          刷新
        </button>
        <button disabled={busy || !!draft} onClick={() => create("department")}>
          <Plus size={15} />
          新建部门
        </button>
        <button
          className="primary"
          disabled={busy || !!draft || !departments.length}
          onClick={() => create("project")}
        >
          <Plus size={15} />
          新建项目组
        </button>
      </header>
      <div className="org-counts">
        <span>
          启用部门 <b>{departments.length}</b>
        </span>
        <span>
          启用项目组 <b>{projects.filter((n) => n.status === "active").length}</b>
        </span>
        <span>
          待接管 <b>{projects.filter((n) => n.status === "vacant").length}</b>
        </span>
        <span>
          待核对来源 <b>{pending.length}</b>
        </span>
      </div>
      {error && <div role="alert">{error}</div>}
      {message && <div role="status">{message}</div>}
      <div className="org-layout">
        <aside>
          <input
            type="search"
            aria-label="搜索组织或人员"
            placeholder="搜索组织或人员"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button className={!current ? "chosen" : ""} disabled={!!draft} onClick={() => choose("")}>
            <Network size={16} />
            同舟供应链
          </button>
          {tree("")}
          {!nodes.length && <p>先新建部门，再在部门下建立项目组。</p>}
        </aside>
        <article>
          {draft ? (
            <>
              <h3>{preview ? "确认变更" : (prior ? "编辑" : "新建") + kindName[draft.kind]}</h3>
              {preview ? (
                <div className="org-review">
                  <p>
                    {breadcrumb(draft)} / {draft.name} · {states[draft.status]}
                  </p>
                  <strong>
                    负责人　{prior?.leaderName || "未指定"} → {who(draft.leaderId)}
                  </strong>
                  <p>
                    成员共 {previewMembers.length} 人，副负责人 {draft.deputyIds.length} 人，关联来源{" "}
                    {draft.sourceKeys.length} 项。
                  </p>
                  {changedLeader && prior && (
                    <p>
                      前任{previewMembers.includes(prior.leaderId) ? "仍在成员名单内" : "将移出本节点成员名单"}
                      。店铺授权与业务待办不会自动交接，请另行核对。
                    </p>
                  )}
                  {reason && <p>原因　{reason}</p>}
                </div>
              ) : (
                <form
                  id="org-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    report("");
                    review(true);
                  }}
                >
                  <div className="org-fields">
                    <label>
                      {kindName[draft.kind]}名称
                      <input
                        required
                        maxLength={80}
                        value={draft.name}
                        onChange={(e) => change({ name: e.target.value })}
                      />
                    </label>
                    <label>
                      上级组织
                      <select
                        required={project}
                        value={draft.parentId}
                        onChange={(e) => change({ parentId: e.target.value })}
                      >
                        <option value="">{project ? "请选择部门" : "同舟供应链"}</option>
                        {departments
                          .filter((n) => n.id !== draft.id && !path(n).includes(draft.id))
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              {breadcrumb(n)} / {n.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      状态
                      <select
                        value={draft.status}
                        onChange={(e) => change({ status: e.target.value as OrgNode["status"] })}
                      >
                        {project && <option value="draft">草稿</option>}
                        <option value="active">启用</option>
                        {prior && <option value="archived">归档</option>}
                      </select>
                    </label>
                    <label>
                      主负责人{project && draft.status === "active" ? " *" : ""}
                      <select
                        required={project && draft.status === "active"}
                        value={draft.leaderId}
                        onChange={(e) =>
                          change({
                            leaderId: e.target.value,
                            deputyIds: draft.deputyIds.filter((id) => id !== e.target.value),
                          })
                        }
                      >
                        <option value="">未指定</option>
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {who(p.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {invalid.length > 0 && (
                    <p className="org-caution">
                      失效任职将在保存时移除，原记录保留在历史中。{invalid.map(who).join("，")}
                    </p>
                  )}
                  <h4>成员名单 · {previewMembers.length} 人</h4>
                  <p>
                    {project
                      ? "主副负责人自动列入成员，可跨部门参与多个项目。"
                      : "每人只能有一个启用中的主部门，项目任职单独维护。"}
                  </p>
                  <input
                    type="search"
                    aria-label="搜索成员"
                    placeholder="输入姓名或账号筛选"
                    value={personQuery}
                    onChange={(e) => filterPeople(e.target.value)}
                  />
                  <div className="org-members">
                    {people
                      .filter((p) => who(p.id).toLowerCase().includes(personQuery.trim().toLowerCase()))
                      .map(({ id }) => (
                        <div key={id}>
                          <label>
                            <input
                              type="checkbox"
                              disabled={draft.leaderId === id || draft.deputyIds.includes(id)}
                              checked={previewMembers.includes(id)}
                              onChange={() => change({ memberIds: toggle(draft.memberIds, id) })}
                            />
                            {who(id)}
                          </label>
                          {draft.leaderId === id ? (
                            <small>主负责人</small>
                          ) : (
                            project && (
                              <label>
                                <input
                                  type="checkbox"
                                  checked={draft.deputyIds.includes(id)}
                                  onChange={() => change({ deputyIds: toggle(draft.deputyIds, id) })}
                                />
                                副负责人
                              </label>
                            )
                          )}
                        </div>
                      ))}
                  </div>
                  {project && (
                    <details open={draft.sourceKeys.length > 0}>
                      <summary>关联现有来源 · {draft.sourceKeys.length} 项</summary>
                      <p>逐项确认。原负责人和成员不会自动写入组织档案。</p>
                      {sources
                        .filter((s) => pending.includes(s) || prior?.sourceKeys.includes(s.key))
                        .map((s) => (
                          <label className="org-source" key={s.key}>
                            <input
                              type="checkbox"
                              checked={draft.sourceKeys.includes(s.key)}
                              onChange={() => change({ sourceKeys: toggle(draft.sourceKeys, s.key) })}
                            />
                            <span>
                              {title(s)} · {s.name}
                              <small>{sourceInfo(s)}</small>
                            </span>
                          </label>
                        ))}
                      {draft.sourceKeys
                        .filter((k) => !sources.some((s) => s.key === k))
                        .map((k) => (
                          <label key={k}>
                            <input
                              type="checkbox"
                              checked
                              onChange={() => change({ sourceKeys: toggle(draft.sourceKeys, k) })}
                            />
                            来源已失效 · {k}
                          </label>
                        ))}
                    </details>
                  )}
                  <label className="org-reason">
                    变更原因{needsReason ? " *" : ""}
                    <input
                      required={needsReason}
                      maxLength={300}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="负责人交接或状态变更时必填"
                    />
                  </label>
                </form>
              )}
              <div className="org-actions">
                <button
                  disabled={busy}
                  onClick={() => {
                    edit(undefined);
                    report("");
                  }}
                >
                  取消
                </button>
                {preview ? (
                  <>
                    <button disabled={busy} onClick={() => review(false)}>
                      返回编辑
                    </button>
                    <button className="primary" disabled={busy} onClick={save}>
                      {busy ? "保存中…" : "确认保存"}
                    </button>
                  </>
                ) : (
                  <button className="primary" form="org-edit" type="submit" disabled={!draft.name.trim()}>
                    预览变更
                  </button>
                )}
              </div>
            </>
          ) : current ? (
            <>
              <p>{breadcrumb(current)}</p>
              <div className="org-bar">
                <div>
                  <h3>{current.name}</h3>
                  <p>
                    {kindName[current.kind]} · {states[current.status]} ·{" "}
                    {current.updatedAt && stamp(current.updatedAt)}
                  </p>
                </div>
                <button className="primary" disabled={busy} onClick={() => begin(current)}>
                  <ArrowLeftRight size={15} />
                  编辑与交接
                </button>
              </div>
              {current.status === "vacant" && (
                <p className="org-caution">
                  原负责人 {current.leaderName} 已失效，请指定接任人。该项目组不计入启用项目组。
                </p>
              )}
              <div className="org-review">
                <strong>主负责人　{who(current.leaderId)}</strong>
                {current.kind === "project" && <p>副负责人　{current.deputyIds.map(who).join("、") || "暂无"}</p>}
              </div>
              <h4>成员名单 · {current.memberIds.length} 人</h4>
              <div className="org-tags">
                {current.memberIds.map((id) =>
                  userIds.includes(id) ? (
                    <button type="button" key={id} onClick={() => onProfile(id)}>
                      {who(id)} · 档案
                    </button>
                  ) : (
                    <span key={id}>{who(id)}</span>
                  ),
                )}
              </div>
              {current.kind === "project" && (
                <>
                  <h4>关联来源</h4>
                  {linked(current).map((s, i) => (
                    <p key={i}>{s ? title(s) + " · " + s.name + "　" + sourceInfo(s) : "原来源已失效，请核对"}</p>
                  ))}
                  {!current.sourceKeys.length && <p>尚未关联</p>}
                </>
              )}
              <h4>变更记录</h4>
              <small>从全组织最近 200 条记录中筛选</small>
              {history
                .filter((h) => h.nodeId === current.id)
                .map((h) => (
                  <div key={h.at} className="org-record">
                    <strong>
                      {h.action} {h.subject} · 操作人 {h.actor}
                    </strong>
                    <small>　{stamp(h.at)}</small>
                    <p>
                      {h.previous?.leaderName || "未指定"} → {h.current.leaderName || "未指定"}　{h.reason}
                    </p>
                  </div>
                ))}
            </>
          ) : (
            <>
              <h3>项目组负责人总览</h3>
              {!departments.length && (
                <p className="org-caution">
                  先新建部门，之后可以把下方来源关联到新项目组。已有项目组可在编辑时选择关联来源。
                </p>
              )}
              {projects
                .filter((n) => n.status !== "archived")
                .sort((a, b) => Number(b.status === "vacant") - Number(a.status === "vacant"))
                .map((n) => (
                  <div className="org-row" key={n.id}>
                    <span>
                      {n.name} · {states[n.status]}
                      <small>
                        {breadcrumb(n)}　主负责人　{n.status === "vacant" ? "待接管" : who(n.leaderId)}
                      </small>
                    </span>
                    <button onClick={() => choose(n.id)}>查看档案</button>
                  </div>
                ))}
              <h4>
                <Users size={16} /> 待核对来源 · {pending.length}
              </h4>
              <p>
                来自店铺配置和企微团队，按来源分开列示。同名记录不会自动合并。仅统计已配置的店铺归属，不扫描历史订单。
              </p>
              {pending.map((s) => (
                <div key={s.key} className="org-row">
                  <span>
                    {s.name} · {title(s)}
                    <small>{sourceInfo(s)}</small>
                  </span>
                  <button disabled={!departments.length || busy} onClick={() => create("project", s)}>
                    登记项目组
                  </button>
                </div>
              ))}
              {!pending.length && <p>暂无待核对来源。</p>}
            </>
          )}
        </article>
      </div>
    </section>
  );
}
