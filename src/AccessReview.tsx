import React, { useState, useEffect, useRef } from "react";
import { ShieldCheck, Search, RefreshCw } from "lucide-react";
import {
  inspectUserAccess,
  type AccessReview,
  type PermissionDefinition,
  type RoleReview,
  type UserManagementPayload,
} from "./api";
import "./access-review.css";

const sensitive = (key: string) =>
  /cost|profit|revenue|export|manage|^users$|^operations$|^system_|^verification_code/.test(key);
const labelMap = (catalog: PermissionDefinition[]) => new Map(catalog.map((p) => [p.key, p.label]));

export function RoleImpact({
  review,
  catalog,
  busy,
  onCancel,
  onConfirm,
}: {
  review: RoleReview;
  catalog: PermissionDefinition[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const labels = labelMap(catalog);
  const names = (keys: string[]) => keys.map((k) => labels.get(k) || k).join("、") || "无";
  const changed = review.members.filter((m) => m.added.length || m.removed.length);
  const risks = Array.from(
    new Set([...review.added, ...review.removed, ...changed.flatMap((m) => [...m.added, ...m.removed])]),
  ).filter(sensitive);
  const [ack, setAck] = useState(false);
  return (
    <dialog
      className="org-panel access-impact"
      ref={ref}
      aria-label="角色变更预览"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2>{review.restoreVersion ? "回退至 V" + review.restoreVersion + " · 影响预览" : "角色变更预览"}</h2>
      <p>
        {review.previousName === review.name
          ? review.name
          : (review.previousName || "新建模板") + " → " + review.name}
      </p>
      {review.previousDescription !== review.description && (
        <p>
          说明　{review.previousDescription || "无"} → {review.description || "无"}
        </p>
      )}
      <div className="org-counts">
        <span>
          关联账号 <b>{review.members.length}</b>
        </span>
        <span>
          权限变化 <b>{changed.length}</b>
        </span>
        <span>
          启用中受影响 <b>{changed.filter((m) => m.status === "active").length}</b>
        </span>
      </div>
      <h4>模板差异</h4>
      <p>新增　{names(review.added)}</p>
      <p>移除　{names(review.removed)}</p>
      {risks.length > 0 && <p className="org-caution">重点核对　{names(risks)}</p>}
      {risks.includes("performance_manage") && (
        <p className="org-caution">经营分析规则管理权还控制全店范围，变更后请核对成员可见店铺。</p>
      )}
      <h4>成员实际权限差异</h4>
      <p>
        已计算个人例外、权限联动和身份限制。停用账号仅显示配置差异。个人范围配置和组织任职保持不变，实际可见数据可能随权限变化。
      </p>
      {changed.map((m) => (
        <div className="impact-person" key={m.id}>
          <strong>
            {m.displayName} · {m.username}
            {m.status === "disabled" && "（已停用）"}
          </strong>
          {m.added.length > 0 && <p>新增　{names(m.added)}</p>}
          {m.removed.length > 0 && <p>移除　{names(m.removed)}</p>}
        </div>
      ))}
      {!changed.length && <p className="org-review">没有现有账号的功能权限发生变化。</p>}
      {review.members.length > changed.length && (
        <details>
          <summary>权限不变的账号 · {review.members.length - changed.length}</summary>
          <p>
            {review.members
              .filter((m) => !m.added.length && !m.removed.length)
              .map((m) => m.displayName + " · " + m.username)
              .join("、")}
          </p>
        </details>
      )}
      <footer>
        <label>
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />{" "}
          我已核对差异，确认保存后立即生效
        </label>
        <div className="org-actions">
          <button type="button" disabled={busy} onClick={onCancel}>
            返回修改
          </button>
          <button type="button" className="primary" disabled={busy || !ack} onClick={onConfirm}>
            {busy ? "保存中…" : "确认保存角色"}
          </button>
        </div>
      </footer>
    </dialog>
  );
}

export function AccessInspector({
  payload,
  openProfile,
}: {
  payload: UserManagementPayload;
  openProfile: (id: string) => void;
}) {
  const [userId, choose] = useState("");
  const [selected, setShop] = useState("");
  const [action, setAction] = useState<keyof AccessReview["daily"]>("view");
  const [query, search] = useState("");
  const [filter, selectFilter] = useState("all");
  const [result, setResult] = useState<AccessReview>();
  const [revision, refresh] = useState(0);
  const [error, report] = useState("");
  useEffect(() => {
    if (!userId) return;
    const ctrl = new AbortController();
    inspectUserAccess(userId, ctrl.signal)
      .then((v) => {
        if (!ctrl.signal.aborted) setResult(v);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) report(e.message);
      });
    return () => ctrl.abort();
  }, [userId, revision]);
  const data = result?.user.id === userId ? result : undefined;
  const u = data?.user;
  const enabled = u?.status === "active";
  const shop = data?.shops.find((s) => s.key === selected);
  const rules = payload.hardRules;
  const hard =
    u?.role === "direct"
      ? rules.directDenied
      : u?.role === "warehouse"
        ? rules.warehouseDenied
        : u?.role === "distributor"
          ? rules.distributorDenied
          : [];
  const rows = payload.permissionCatalog.map((p) => {
    const k = p.key;
    const allowed = !!u?.permissions.includes(k);
    const source = allowed
      ? u?.role === "admin" && rules.adminRequired.includes(k)
        ? "管理员必需"
        : u?.permissionSources?.added.includes(k)
          ? u.permissionOverrides?.allow.includes(k)
            ? "个人允许"
            : "个人授权联动"
          : "角色继承"
      : hard.includes(k)
        ? "身份限制"
        : u?.permissionOverrides?.deny.includes(k)
          ? "个人禁止"
          : "未授予";
    return { ...p, source, allowed };
  });
  const filtered = rows.filter(
    (p) =>
      (filter === "all" ||
        (filter === "allow" && p.allowed) ||
        (filter === "deny" && !p.allowed) ||
        (filter === "personal" && p.source.startsWith("个人")) ||
        (filter === "risk" && sensitive(p.key))) &&
      [p.label, p.key, p.group, p.source].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const required = [
    "performance_analysis",
    "performance_revenue",
    ...(action === "profit"
      ? ["performance_profit"]
      : action === "cost"
        ? ["performance_cost"]
        : action === "manageRules"
          ? ["performance_manage", "performance_cost"]
          : []),
  ];
  const labels = labelMap(payload.permissionCatalog);
  const missing = required.filter((k) => !u?.permissions.includes(k)).map((k) => labels.get(k) || k);
  function reset() {
    setResult(undefined);
    report("");
    setShop("");
  }
  return (
    <section className="org-panel access-inspector">
      <div className="org-bar">
        <div>
          <h2>权限查询</h2>
          <p>只读核对已保存的账号配置。组织任职不会自动授予店铺权限。</p>
        </div>
        <button
          disabled={!userId}
          onClick={() => {
            reset();
            refresh(revision + 1);
          }}
        >
          <RefreshCw size={15} />
          刷新
        </button>
      </div>
      <label>
        查询账号
        <select
          value={userId}
          onChange={(e) => {
            reset();
            choose(e.target.value);
          }}
        >
          <option value="">请选择账号</option>
          {payload.users.map((a) => (
            <option key={a.id} value={a.id}>
              {a.displayName} · {a.username} · {a.roleLabel}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {userId && !data && !error && <p>正在核对权限…</p>}
      {data && u && (
        <>
          <div className="org-counts">
            <span>
              {u.roleLabel} · {enabled ? "启用中" : "已停用"}
            </span>
            <span>
              配置允许 <b>{u.permissions.length}</b>
            </span>
            <span>
              个人禁止 <b>{u.permissionSources?.denied.length || 0}</b>
            </span>
            <button onClick={() => openProfile(u.id)}>查看用户档案</button>
          </div>
          {!enabled && <p className="org-caution">账号已停用，无法登录。下方仅展示保留的配置。</p>}
          <h4>
            <ShieldCheck size={16} />
            店铺日报 · 范围试算
          </h4>
          <div className="inspect-controls">
            <label>
              已配置店铺
              <select value={selected} onChange={(e) => setShop(e.target.value)}>
                <option value="">仅核对功能条件</option>
                {data.shops.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.projectGroup || "未分组"} · {s.key}
                  </option>
                ))}
              </select>
            </label>
            <label>
              核对动作
              <select value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
                <option value="view">查看日报</option>
                <option value="edit">编辑日报</option>
                <option value="cost">查看成本</option>
                <option value="profit">查看利润</option>
                <option value="manageRules">维护费用规则</option>
              </select>
            </label>
          </div>
          <div
            className={!enabled || !data.daily[action] || (shop && !shop.matches) ? "org-caution" : "org-review"}
          >
            <strong>
              {!enabled
                ? "账号已停用"
                : !data.daily[action]
                  ? "功能条件未通过"
                  : !shop
                    ? "功能条件通过，未检查店铺"
                    : !shop.matches
                      ? "未命中店铺配置"
                      : "功能与店铺配置均命中"}
            </strong>
            <p>
              {missing.length
                ? "缺少　" + missing.join("、")
                : "已满足　" + required.map((k) => labels.get(k) || k).join("、")}
              {shop && "　·　" + shop.reason}
            </p>
            <p>
              国家　{u.dataScopes?.countries.join("、") || "未限制"}　仓库　
              {u.dataScopes?.warehouseIds.join("、") || (u.role === "warehouse" ? "未绑定" : "未限制")}　SKU　
              {u.dataScopes?.skus.join("、") || "未限制"}
            </p>
          </div>
          <p>
            仅检查显式配置，未扫描订单、推断归属或验证具体数据行。日报查看与编辑当前共用功能条件。实际结果以业务接口为准。
          </p>
          <h4>
            <Search size={16} />
            功能权限 · {filtered.length} 项
          </h4>
          <div className="inspect-controls">
            <input
              aria-label="搜索功能权限"
              placeholder="搜索模块、权限名、标识或来源"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="筛选权限" value={filter} onChange={(e) => selectFilter(e.target.value)}>
              <option value="all">全部配置</option>
              <option value="allow">配置允许</option>
              <option value="deny">未允许</option>
              <option value="personal">个人例外及联动</option>
              <option value="risk">重点核对</option>
            </select>
          </div>
          {!filtered.length && <p>无匹配权限，请调整筛选条件。</p>}
          {Array.from(new Set(filtered.map((p) => p.group))).map((group) => (
            <details key={group + "-" + filter + "-" + query} open={!!query || filter !== "all"}>
              <summary>
                {group} · {filtered.filter((p) => p.group === group).length}
              </summary>
              {filtered
                .filter((p) => p.group === group)
                .map((p) => (
                  <div className="org-row" key={p.key}>
                    <span>
                      {p.label}
                      <small>{p.key}</small>
                    </span>
                    <strong className={p.allowed ? "access-grant" : "access-deny"}>{p.source}</strong>
                  </div>
                ))}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
