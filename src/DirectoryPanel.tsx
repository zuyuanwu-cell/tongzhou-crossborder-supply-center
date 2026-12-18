import React, { useState, useEffect } from "react";
import { jdyDirectory, type DirectorySnapshot, type UserManagementPayload } from "./api";
import { RefreshCw } from "lucide-react";

const status = { active: "在职", left: "离职", unknown: "待核对", listed: "通讯录可见" };
type User = UserManagementPayload["users"][number];
export function DirectoryPanel({
  users,
  onProfile,
  onSync,
}: {
  users: User[];
  onProfile: (id: string) => void;
  onSync: () => Promise<void>;
}) {
  const [data, show] = useState<DirectorySnapshot>();
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [query, search] = useState("");
  const [id, select] = useState("");
  const [member, pick] = useState("");
  const [auto, toggle] = useState(false);
  function reset() {
    select("");
    pick("");
    toggle(false);
  }
  async function load(action?: string, userId = id) {
    wait(true);
    report("");
    try {
      const result = await jdyDirectory(
        action ? { action, revision: data?.revision, userId, memberId: member, auto } : undefined,
      );
      show(result);
      reset();
      if (action === "sync" || action === "unlock" || !action) await onSync();
    } catch (e) {
      report(e instanceof Error ? e.message : "读取失败");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const accounts = users.filter(
    (u) => ["admin", "direct"].includes(u.role) || data?.bindings.some((b) => b.userId === u.id),
  );
  const account = (u: User) => u.displayName + " · " + u.username;
  const who = (key: string) => {
    const u = users.find((u) => u.id === key);
    return u ? account(u) : key;
  };
  const byMember = new Map(data?.members.map((m) => [m.id, m]));
  const bindings = new Map(data?.bindings.map((b) => [b.userId, b]));
  const used = new Set(data?.bindings.map((b) => b.memberId));
  const binding = bindings.get(id);
  const selected = byMember.get(member);
  const target = accounts.find((u) => u.id === id);
  const candidates = data?.bindings.filter((b) => b.candidate) || [];
  const rows = accounts.filter((u) => {
    const b = bindings.get(u.id);
    return [account(u), b?.memberId, b && byMember.get(b.memberId)?.name]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  return (
    <section className="org-panel jdy-panel">
      <div className="org-bar">
        <div>
          <h2>简道云成员</h2>
          <p>最近成功同步　{data?.syncedAt ? new Date(data.syncedAt).toLocaleString("zh-CN") : "尚未同步"}</p>
        </div>
        <button disabled={busy} onClick={() => load()}>
          刷新
        </button>
        <button className="primary" disabled={busy || !data?.configured} onClick={() => load("sync")}>
          <RefreshCw size={15} />
          {busy ? "读取中…" : "立即同步"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          {data.error && <p role="alert">{data.error}</p>}
          {!data.configured ? (
            <p className="org-caution">尚未配置简道云通讯录。请在服务端配置部门编号及只读密钥。</p>
          ) : (
            <p className="org-review">
              {data.auto ? "自动锁定已开启，仅处理已单独勾选的账号。" : "仅预览，未开启自动锁定。"}
              {!data.staff
                ? "未配置员工档案，通讯录缺失或禁用均不判定离职。"
                : "仅同一档案从在职变为离职时可自动锁定。"}
              {!data.fresh && " 请重新同步后再核对。"}
            </p>
          )}
          <div className="org-counts">
            <span>
              已关联 <b>{bindings.size}</b>
            </span>
            <span>
              待核对 <b>{data.bindings.filter((b) => b.status === "unknown" || b.changed).length}</b>
            </span>
            <span>
              离职待锁定评估 <b>{candidates.length}</b>
            </span>
            <span>
              已锁定 <b>{data.bindings.filter((b) => b.locked).length}</b>
            </span>
          </div>
          {candidates.map((b) => (
            <p className="org-caution" key={b.userId}>
              {who(b.userId)} · {b.memberId}　{b.auto && data.auto ? "下次同步复核后锁定" : "仅预览，当前不会锁定"}
            </p>
          ))}
          {data.bindings
            .filter((b) => !users.some((u) => u.id === b.userId))
            .map((b) => (
              <div className="org-row" key={b.userId}>
                <span>
                  原账号待核对 · {b.memberId} / {b.userId}
                </span>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("确认原账号已删除并解除关联？")) void load("unlink", b.userId);
                  }}
                >
                  解除关联
                </button>
              </div>
            ))}
          {id && target && (
            <form
              className="jdy-editor"
              onSubmit={(e) => {
                e.preventDefault();
                void load("bind");
              }}
            >
              <h3>{account(target)} · 核对身份</h3>
              <label>
                简道云成员
                <select
                  required
                  disabled={!!binding || busy}
                  value={member}
                  onChange={(e) => {
                    pick(e.target.value);
                    toggle(false);
                  }}
                >
                  <option value="">请选择成员，核对唯一用户名</option>
                  {data.members
                    .filter((m) =>
                      binding
                        ? m.id === binding.memberId
                        : !used.has(m.id) && ["active", "listed"].includes(m.state),
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.id} · {m.department || "部门未提供"}
                      </option>
                    ))}
                </select>
              </label>
              {target.role === "direct" && selected?.state === "active" && target.status !== "disabled" && (
                <label>
                  <input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} />{" "}
                  允许离职自动锁定（需服务端同时开启）
                </label>
              )}
              <p>只绑定身份。部门、权限和项目任职保持原样。</p>
              <div className="org-actions">
                <button type="button" disabled={busy} onClick={reset}>
                  取消
                </button>
                {binding?.auto && (
                  <button type="button" disabled={busy} onClick={() => load("pause")}>
                    暂停自动锁定
                  </button>
                )}
                {binding && !binding.locked && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("解除关联后将停止该账号的离职检测，确定解除？")) void load("unlink");
                    }}
                  >
                    解除绑定
                  </button>
                )}
                {binding?.locked ? (
                  <button
                    type="button"
                    disabled={busy || !data.fresh || binding.status !== "active"}
                    onClick={() => {
                      if (window.confirm("已核实复职，确认恢复此账号登录？")) void load("unlock");
                    }}
                  >
                    审核解锁
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={busy || !data.fresh || !selected || !["active", "listed"].includes(selected.state)}
                  >
                    确认绑定
                  </button>
                )}
              </div>
            </form>
          )}
          <h4>内部账号</h4>
          <input
            type="search"
            placeholder="搜索姓名、中台账号或简道云用户名"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {rows.map((u) => {
            const b = bindings.get(u.id),
              m = b && byMember.get(b.memberId);
            return (
              <div className="org-row" key={u.id}>
                <span>
                  <strong>{account(u)}</strong>
                  <small>
                    {b
                      ? [
                          m?.name,
                          b.memberId,
                          m?.department || "部门未提供",
                          status[b.status],
                          b.changed ? "部门变化待核对" : "",
                          b.locked ? "离职锁定" : b.auto ? "已授权自动锁定" : "仅预览",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "未关联"}
                  </small>
                </span>
                <button onClick={() => onProfile(u.id)}>用户档案</button>
                <button
                  disabled={busy || !data.configured}
                  onClick={() => {
                    select(u.id);
                    pick(b?.memberId || "");
                    toggle(b?.auto || false);
                    requestAnimationFrame(() =>
                      document.querySelector(".jdy-editor")?.scrollIntoView({ block: "center" }),
                    );
                  }}
                >
                  {b ? "核对绑定" : "关联成员"}
                </button>
              </div>
            );
          })}
          {!rows.length && <p>无匹配的内部账号</p>}
          <details>
            <summary>未关联成员</summary>
            {data.members
              .filter((m) => !used.has(m.id) && m.name)
              .map((m) => (
                <p key={m.id}>
                  {m.name} · {m.id} · {m.department} · {status[m.state]}
                </p>
              ))}
          </details>
          <details>
            <summary>最近操作记录</summary>
            {data.events.map((e, i) => (
              <p key={i}>
                {new Date(e.at).toLocaleString("zh-CN")}　{e.actor} · {e.action} · {who(e.userId)} / {e.memberId}
              </p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
