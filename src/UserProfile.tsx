import React, { useEffect, useRef, useState } from "react";
import { X, Network, ShieldCheck } from "lucide-react";
import {
  fetchOrganization,
  changeAssignments,
  type OrgSnapshot,
  type OrgNode,
  type UserManagementPayload,
} from "./api";
import "./user-profile.css";

type Props = {
  user: UserManagementPayload["users"][number];
  warehouses: { id: string; name: string }[];
  catalog: UserManagementPayload["permissionCatalog"];
  onClose: () => void;
  onSaved: () => void;
};
export function UserProfile({ user, warehouses, catalog, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<OrgSnapshot>();
  const [mode, setMode] = useState<"transfer" | "offboard" | "view">("view");
  const [selected, setSelected] = useState<string[]>([]);
  const [successors, setSuccessors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    fetchOrganization(ctrl.signal)
      .then((value) => {
        if (!ctrl.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e.message);
      });
    return () => ctrl.abort();
  }, [revision]);
  const nodes = data?.nodes.filter((n) => n.status !== "archived") || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const people = data?.people || [];
  const active = people.some((p) => p.id === user.id);
  const memberships = nodes.filter((n) => n.memberIds.includes(user.id));
  const name = (n: OrgNode): string => {
    const parent = byId.get(n.parentId);
    const owner = data?.roots?.find((root) => root.id === (n.parentId || "default"));
    return [parent ? name(parent) : owner?.name, n.name].filter(Boolean).join(" / ");
  };
  const position = (n: OrgNode) =>
    n.leaderId === user.id ? "主负责人" : n.deputyIds.includes(user.id) ? "副负责人" : "成员";
  const person = (id: string) => {
    const u = people.find((p) => p.id === id);
    return u ? u.displayName + " · " + u.username : "待接管";
  };
  const departments = nodes.filter((n) => n.kind === "department");
  const projects = nodes.filter(
    (n) => n.kind === "project" && (n.status === "active" || n.memberIds.includes(user.id)),
  );
  const remove = memberships.filter((n) => !selected.includes(n.id));
  const add = nodes.filter((n) => selected.includes(n.id) && !n.memberIds.includes(user.id));
  const leads = remove.filter((n) => n.leaderId === user.id);
  const scope = user.dataScopes;
  const label = (id: string) => catalog.find((item) => item.key === id)?.label || id;
  const title = mode === "transfer" ? "调整任职" : "离职交接";
  const start = (target: typeof mode) => {
    setMode(target);
    setPreview(false);
    setError("");
    setNotice("");
    setReason("");
    setSuccessors({});
    setSelected(target === "offboard" ? [] : memberships.map((n) => n.id));
    dialog.current?.scrollTo(0, 0);
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "view" || busy || !data) return;
    if (!preview) {
      setPreview(true);
      dialog.current?.scrollTo(0, 0);
      return;
    }
    setBusy(true);
    try {
      const next = await changeAssignments({
        version: data.version,
        userId: user.id,
        operation: mode,
        reason,
        successors: Object.fromEntries(leads.map((n) => [n.id, successors[n.id]])),
        addIds: add.map((n) => n.id),
        removeIds: mode === "offboard" ? [] : remove.map((n) => n.id),
      });
      setData(next);
      start("view");
      onSaved();
      setNotice(
        mode === "offboard"
          ? "组织交接已完成。账号状态未变，请另行核对停用、业务待办和通知路由。"
          : "任职已更新，原有业务授权保持不变。",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setPreview(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="org-panel user-profile"
      aria-label="用户档案"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="org-bar">
        <div>
          <small>用户档案　/　{user.username}</small>
          <h2>
            {user.displayName || user.username}　
            <small>
              {user.status === "disabled" ? "已停用" : "启用中"} · {user.roleLabel}
            </small>
          </h2>
        </div>
        <button type="button" disabled={busy} onClick={onClose} aria-label="关闭档案">
          <X size={16} />
        </button>
      </header>
      {notice && (
        <p role="status" className="org-review">
          {notice}
        </p>
      )}
      {mode === "view" ? (
        <>
          <h4>
            <Network size={17} />
            组织任职
          </h4>
          {!data && !error && <p>正在读取组织档案…</p>}
          {data && (
            <>
              {memberships.map((n) => (
                <div className="org-row" key={n.id}>
                  <span>
                    {name(n)}
                    <small>
                      {n.kind === "department" ? "主部门" : "项目组"}
                      {n.status === "draft" ? " · 草稿" : n.status === "vacant" ? " · 待接管" : ""}
                    </small>
                  </span>
                  <strong>{position(n)}</strong>
                </div>
              ))}
              {!memberships.some((n) => n.kind === "department") && (
                <p>{active ? "尚未分配主部门" : "当前账号不可新增任职"}</p>
              )}
              {!memberships.some((n) => n.kind === "project") && <p>暂无项目组任职</p>}
              {active && !departments.length && <p>请在「组织架构」中先创建部门。</p>}
              <div className="org-actions">
                {active && !!departments.length && (
                  <button className="primary" onClick={() => start("transfer")}>
                    调整任职
                  </button>
                )}
                {!!memberships.length && <button onClick={() => start("offboard")}>离职交接</button>}
              </div>
            </>
          )}
          <h4>
            <ShieldCheck size={17} />
            当前授权 · 只读
          </h4>
          <div className="org-counts">
            <span>角色　{user.roleLabel}</span>
            <span>
              权限 <b>{user.permissions.length}</b>
            </span>
            <span>
              额外允许 <b>{user.permissionSources?.added.length || 0}</b>
            </span>
            <span>
              单独禁止 <b>{user.permissionSources?.denied.length || 0}</b>
            </span>
          </div>
          <details>
            <summary>查看权限明细</summary>
            <p>{user.permissions.map(label).join("、") || "暂无"}</p>
            <p>个人允许　{user.permissionSources?.added.map(label).join("、") || "无"}</p>
            <p>个人禁止　{user.permissionSources?.denied.map(label).join("、") || "无"}</p>
          </details>
          <h4>账号数据范围</h4>
          <p>国家　{scope?.countries.join("、") || "未限制"}</p>
          <p>
            仓库　
            {scope?.warehouseIds.map((id) => warehouses.find((w) => w.id === id)?.name || id).join("、") ||
              (user.role === "warehouse" ? "未绑定，无仓库数据" : "未限制")}
          </p>
          <p>SKU　{scope?.skus.join("、") || "未限制"}</p>
          <p className="org-review">
            以上为已保存的账号配置。实际访问还受账号状态、店铺归属及业务规则限制。组织任职不会授予权限。
          </p>
        </>
      ) : (
        <form onSubmit={submit}>
          <h4>
            {title}
            {preview ? " · 确认变更" : ""}
          </h4>
          <p className="org-caution">仅更新组织档案。账号状态、权限、店铺归属、业务待办和企微通知均保持原样。</p>
          {!preview && mode === "transfer" && (
            <>
              <label>
                主部门
                <select
                  value={departments.find((n) => selected.includes(n.id))?.id || ""}
                  onChange={(e) =>
                    setSelected(
                      [...selected.filter((id) => byId.get(id)?.kind !== "department"), e.target.value].filter(
                        Boolean,
                      ),
                    )
                  }
                >
                  <option value="">暂未分配</option>
                  {departments.map((n) => (
                    <option key={n.id} value={n.id}>
                      {name(n)}
                    </option>
                  ))}
                </select>
              </label>
              <h4>参与项目组</h4>
              <p>勾选保留或加入，取消勾选将退出。新增人员按普通成员登记。</p>
              {projects.map((n) => (
                <label key={n.id} className="profile-choice">
                  <input
                    type="checkbox"
                    checked={selected.includes(n.id)}
                    onChange={(e) =>
                      setSelected(e.target.checked ? [...selected, n.id] : selected.filter((id) => id !== n.id))
                    }
                  />
                  {name(n)} {n.memberIds.includes(user.id) && " · " + position(n)}
                  {n.status === "draft" ? "（草稿）" : n.status === "vacant" ? "（待接管）" : ""}
                </label>
              ))}
              {!projects.length && <p>暂无可加入的项目组</p>}
            </>
          )}
          {add.map((n) => (
            <p key={n.id}>加入　{name(n)} · 成员</p>
          ))}
          {remove.map((n) => (
            <div key={n.id}>
              <p>
                退出　{name(n)} · {position(n)}
              </p>
              {n.leaderId === user.id &&
                (preview ? (
                  <strong>接任人　{person(successors[n.id])}</strong>
                ) : (
                  <label>
                    接任人 · {name(n)}
                    <select
                      required
                      value={successors[n.id] || ""}
                      onChange={(e) => setSuccessors({ ...successors, [n.id]: e.target.value })}
                    >
                      <option value="">选择接任人</option>
                      {people
                        .filter(
                          (p) =>
                            p.id !== user.id &&
                            (n.kind === "project" ||
                              !departments.some((d) => d.id !== n.id && d.memberIds.includes(p.id))),
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {person(p.id)}
                            {!n.memberIds.includes(p.id) ? "（同时加入）" : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
            </div>
          ))}
          {preview ? (
            <p>原因　{reason}</p>
          ) : (
            <label>
              变更原因
              <input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
          <div className="org-actions">
            <button type="button" disabled={busy} onClick={() => (preview ? setPreview(false) : start("view"))}>
              {preview ? "返回修改" : "取消"}
            </button>
            <button className="primary" disabled={busy || !reason.trim() || !(add.length + remove.length)}>
              {busy ? "保存中…" : preview ? "确认保存" : "预览变更"}
            </button>
          </div>
        </form>
      )}
      {error && (
        <div role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              start("view");
              setData(undefined);
              reload(revision + 1);
            }}
          >
            重新读取档案
          </button>
        </div>
      )}
    </dialog>
  );
}
