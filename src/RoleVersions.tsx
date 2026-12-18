import React, { useEffect, useRef, useState } from "react";
import {
  fetchRoleVersions,
  reviewRole,
  updateRole,
  type PermissionDefinition,
  type RoleVersion,
  type RoleReview,
  type UserManagementPayload,
} from "./api";
import { RoleImpact } from "./AccessReview";

export function RoleVersions({
  id,
  catalog,
  close,
  save,
}: {
  id: string;
  catalog: PermissionDefinition[];
  close: () => void;
  save: (data: UserManagementPayload) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<RoleVersion[]>([]);
  const [selected, select] = useState(0);
  const [error, report] = useState("");
  const [impact, setImpact] = useState<RoleReview>();
  const [busy, wait] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    let active = true;
    fetchRoleVersions(id)
      .then(({ versions }) => {
        if (!active) return;
        setHistory(versions);
        select(Math.max(0, versions.length - 2));
      })
      .catch((e) => {
        if (active) report(e.message);
      });
    return () => {
      active = false;
      dialog.close();
    };
  }, [id]);
  const current = history[history.length - 1];
  const prior = history[selected];
  const labels = new Map(catalog.map((p) => [p.key, p.label]));
  const list = (values: string[]) => values.map((k) => labels.get(k) || k).join("、") || "无";
  async function review(confirm = false) {
    if (busy || !prior || !current || prior === current) return;
    wait(true);
    report("");
    try {
      const input = {
        id,
        name: prior.name,
        permissions: prior.permissions,
        baseUpdatedAt: current.updatedAt,
        restoreVersion: prior.number,
      };
      if (confirm && impact) {
        save(await updateRole(id, { ...input, reviewToken: impact.reviewToken }));
      } else setImpact(await reviewRole(input));
    } catch (e) {
      report(e instanceof Error ? e.message : "版本核对失败");
      setImpact(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="org-panel access-impact"
      aria-label="角色版本记录"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="org-bar">
        <div>
          <h2>角色版本记录</h2>
          <p>回退会新增一个版本，保留当前成员、角色状态和个人例外。</p>
        </div>
        <button disabled={busy} onClick={close}>
          关闭
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!current && !error && <p>读取中…</p>}
      {current && prior && (
        <>
          <div className="org-review">
            <strong>
              {current.name} · 当前 V{current.number}
            </strong>
            <p>
              {current.permissions.length} 项模板权限 · {current.actor} ·{" "}
              {new Date(current.updatedAt).toLocaleString("zh-CN")}
            </p>
          </div>
          {history.length === 1 ? (
            <p>仅有基线版本。下次保存后可比较差异。</p>
          ) : (
            <>
              <label>
                对照历史版本
                <select disabled={busy} value={selected} onChange={(e) => select(Number(e.target.value))}>
                  {history
                    .slice(0, -1)
                    .map((v, i) => (
                      <option key={v.number} value={i}>
                        V{v.number} · {v.name} · {v.actor} · {new Date(v.updatedAt).toLocaleString("zh-CN")}
                      </option>
                    ))
                    .reverse()}
                </select>
              </label>
              <h4>
                从 V{current.number} 回退至 V{prior.number} 的模板差异
              </h4>
              <p>名称　{current.name === prior.name ? "不变" : current.name + " → " + prior.name}</p>
              <p>
                说明　
                {current.description === prior.description
                  ? "不变"
                  : (current.description || "无") + " → " + (prior.description || "无")}
              </p>
              <p>新增　{list(prior.permissions.filter((k) => !current.permissions.includes(k)))}</p>
              <p>移除　{list(current.permissions.filter((k) => !prior.permissions.includes(k)))}</p>
              <button className="primary" disabled={busy} onClick={() => review()}>
                预览回退影响
              </button>
            </>
          )}
          <h4>变更记录</h4>
          {[...history].reverse().map((v) => (
            <details key={v.number}>
              <summary>
                V{v.number} · {v.name} · {v.actor}
                {v.source ? " · 回退自 V" + v.source : ""}
              </summary>
              <p>
                {new Date(v.updatedAt).toLocaleString("zh-CN")} · {v.description || "无说明"}
              </p>
              <p>{list(v.permissions)}</p>
            </details>
          ))}
        </>
      )}
      {impact && (
        <RoleImpact
          review={impact}
          catalog={catalog}
          busy={busy}
          onCancel={() => setImpact(undefined)}
          onConfirm={() => review(true)}
        />
      )}
    </dialog>
  );
}
