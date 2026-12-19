import { useEffect, useRef, useState } from "react";
import { Building2, ChevronRight, Plus, RefreshCw, Users } from "lucide-react";
import {
  partnerRequest,
  type Partner,
  type Partners,
  type PartnerDraft,
  type PermissionDefinition,
} from "./api";
import "./partners.css";
const labels: Record<string, string> = {
  save: "保存资料",
  suspend: "冻结组织",
  request: "申请恢复",
  approve: "批准恢复",
  reject: "驳回申请",
  freezeMember: "冻结成员",
  unfreezeMember: "解冻成员",
};
const toggle = (items: string[], id: string) =>
  items.includes(id) ? items.filter((x) => x !== id) : [...items, id];
const stamp = (date: string) => new Date(date).toLocaleString("zh-CN", { hour12: false });
const split = (s: string) =>
  s
    .split(/[,，\n]+/)
    .map((v) => v.trim())
    .filter(Boolean);
const status = (o: Partner) =>
  o.pending
    ? "待审核"
    : o.state === "合作中" && o.days !== null && o.days <= 30
      ? o.days === 0
        ? "今日到期"
        : o.days + " 天后到期"
      : o.state;
export function PartnerTeam() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="pt-team"
        onClick={() => {
          set(true);
          dialog.current?.showModal();
        }}
      >
        合作成员
      </button>
      <dialog ref={dialog} className="pt-modal" onClose={() => set(false)}>
        <button className="pt-team" onClick={() => dialog.current?.close()}>
          关闭
        </button>
        {open && <PartnersPanel catalog={[]} team />}
      </dialog>
    </>
  );
}

export function PartnersPanel({
  catalog,
  team = false,
  onSaved,
}: {
  catalog: PermissionDefinition[];
  team?: boolean;
  onSaved?: () => void;
}) {
  const [data, set] = useState<Partners>();
  const [id, pick] = useState("");
  const [shopSearch, searchShops] = useState("");
  const [draft, edit] = useState<PartnerDraft>();
  const [query, search] = useState("");
  const [accountQuery, filter] = useState("");
  const [reason, explain] = useState("");
  const [end, extend] = useState("");
  const [member, choose] = useState("");
  const [action, ask] = useState("");
  const [busy, wait] = useState(false);
  const [message, notify] = useState("");
  const [error, report] = useState("");
  const [limit, show] = useState("全部");
  const [countries, country] = useState("");
  const [skus, sku] = useState("");
  const org = data?.orgs.find((o) => o.id === id);
  const form = useRef<HTMLFormElement>(null);
  const name = (key: string) => data?.people.find((p) => p.id === key)?.label || "未指定";
  function close() {
    edit(undefined);
    ask("");
    explain("");
    extend("");
    choose("");
    filter("");
    report("");
    notify("");
  }
  function confirm(action: string, m = "") {
    ask(action);
    choose(m);
    explain("");
    report("");
    notify("");
    setTimeout(() => form.current?.scrollIntoView({ block: "nearest" }), 0);
  }
  async function load(save = false) {
    wait(true);
    report("");
    notify("");
    try {
      const next = await partnerRequest(
        save
          ? {
              revision: data?.revision,
              action: draft ? "save" : action,
              id,
              member,
              reason,
              end,
              draft: draft ? { ...draft, countries: split(countries), skus: split(skus) } : undefined,
            }
          : undefined,
      );
      if (next.admin === team) throw new Error("当前账号身份已变化，请重新登录。");
      set(next);
      pick(next.orgs[0]?.id || "");
      close();
      if (save) onSaved?.();
      if (save) notify(labels[draft ? "save" : action] + "成功，已记录操作原因。");
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function begin(o?: Partner) {
    close();
    pick(o?.id || "");
    searchShops("");
    country(o?.scopes.countries.join("，") || "");
    sku(o?.scopes.skus.join("，") || "");
    edit(
      o
        ? { ...o, ...o.scopes, shopKeys: o.shopKeys || [], projectGroups: o.projectGroups || [] }
        : {
            name: "",
            kind: "仓储服务商",
            role: "warehouse",
            owner: "",
            leader: "",
            start: "",
            end: "",
            contact: "",
            note: "",
            members: [],
            denied: [],
            countries: [],
            skus: [],
            warehouseIds: [],
            projectGroups: [],
            shopKeys: [],
          },
    );
  }
  if (!data)
    return (
      <section className="pt">
        {error ? (
          <p role="alert">
            {error} <button onClick={() => load()}>重试</button>
          </p>
        ) : (
          "正在读取外部组织…"
        )}
      </section>
    );
  const shopNames = new Map(
    data.shops.map((s) => [
      s.key,
      [s.displayName, s.country, s.platform, s.projectGroup].filter(Boolean).join(" · "),
    ]),
  );
  const eligible = data.shops.filter(
    (s) => !draft?.projectGroups.length || draft.projectGroups.includes(s.projectGroup),
  );
  const visibleKeys = new Set(eligible.map((s) => s.key));
  const unbound = data.people.filter((p) => !p.orgId && ["warehouse", "distributor"].includes(p.role));
  const soon = data.orgs.filter((o) => o.state === "合作中" && o.days !== null && o.days <= 30);
  const pending = data.orgs.filter((o) => o.pending);
  const visible = data.orgs.filter(
    (o) =>
      (limit === "全部" ||
        (limit === "即将到期" && soon.includes(o)) ||
        (limit === "待审核" && o.pending) ||
        (limit === "已停用" && ["已冻结", "已到期"].includes(o.state))) &&
      [o.name, o.kind, o.contact, ...o.members.map(name)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const candidates = data.people.filter(
    (p) =>
      draft &&
      p.role === draft.role &&
      (!p.orgId || p.orgId === id) &&
      (!p.disabled || p.orgId === id) &&
      [p.label, p.username].join(" ").toLowerCase().includes(accountQuery.toLowerCase()),
  );
  const active = org && !org.pending && !["已冻结", "已到期"].includes(org.state);
  const locked = busy || !!action || !!draft;
  const summary = (o: Partner) => o.members.length + " 人 · " + (o.end || "长期有效");
  const value = (key: keyof PartnerDraft, text: string) => draft && edit({ ...draft, [key]: text });
  return (
    <section className="pt">
      <div className="pt-bar">
        <div>
          <h2>{team ? org?.name : "外部组织"}</h2>
          <p>
            {team
              ? "可冻结其他成员，解冻请联系中台管理员。"
              : "合作账号由中台管理，独立于简道云通讯录。合作截止日按北京时间计算。"}
          </p>
        </div>
        <div className="pt-actions">
          <button disabled={busy} onClick={() => load()} title="刷新并放弃未保存内容">
            <RefreshCw size={14} />
            刷新
          </button>
          {!team && (
            <button className="primary" disabled={locked} onClick={() => begin()}>
              <Plus size={16} />
              新建组织
            </button>
          )}
        </div>
      </div>
      {!team && (
        <>
          <div className="pt-counts">
            {[
              ["合作组织", data.orgs.length],
              ["未关联账号", unbound.length],
              ["30 天内到期", soon.length],
              ["待审核恢复", pending.length],
            ].map(([label, count]) => (
              <div key={label}>
                <span>{label}</span>
                <b>{count}</b>
              </div>
            ))}
          </div>
          {!!unbound.length && (
            <details>
              <summary>未关联账号 · {unbound.length} 人，保留原有权限</summary>
              <p>{unbound.map((p) => p.label + "（" + p.username + "）").join("、")}</p>
            </details>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
      <div className={team ? "" : "pt-layout"}>
        {!team && (
          <aside>
            <div className="pt-filters">
              <input
                aria-label="搜索组织或成员"
                type="search"
                placeholder="搜索组织或成员"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <select aria-label="合作状态" value={limit} onChange={(e) => show(e.target.value)}>
                {["全部", "即将到期", "待审核", "已停用"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
            {visible.map((o) => (
              <button
                key={o.id}
                disabled={locked}
                className={id === o.id ? "selected" : ""}
                onClick={() => {
                  close();
                  pick(o.id);
                }}
              >
                <Building2 size={17} />
                <span>
                  <b>{o.name}</b>
                  <small>
                    {o.kind} · {o.members.length} 人 · {status(o)}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            {!visible.length && <p>{data.orgs.length ? "没有符合条件的组织" : "尚未建立合作档案"}</p>}
          </aside>
        )}
        <article>
          {draft ? (
            <>
              <h3>{id ? "编辑组织" : "新建外部组织"}</h3>
              <div className="pt-fields">
                <label>
                  组织名称
                  <input maxLength={100} value={draft.name} onChange={(e) => value("name", e.target.value)} />
                </label>
                <label>
                  合作类型
                  <select
                    value={draft.kind}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        kind: e.target.value,
                        role:
                          id || draft.members.length
                            ? draft.role
                            : e.target.value === "分销商"
                              ? "distributor"
                              : "warehouse",
                      })
                    }
                  >
                    {["仓储服务商", "分销商", "供应商", "物流服务商", "其他伙伴"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  账号类型
                  <select
                    disabled={!!id || !!draft.members.length}
                    value={draft.role}
                    onChange={(e) => value("role", e.target.value)}
                  >
                    <option value="warehouse">仓库账号</option>
                    <option value="distributor">分销账号</option>
                  </select>
                </label>
                <label>
                  内部对接人
                  <select value={draft.owner} onChange={(e) => value("owner", e.target.value)}>
                    <option value="">请选择</option>
                    {data.people
                      .filter((p) => ["admin", "direct"].includes(p.role) && !p.disabled)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} · {p.username}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  生效日（可选）
                  <input type="date" value={draft.start} onChange={(e) => value("start", e.target.value)} />
                </label>
                <label>
                  截止日（可选）
                  <input
                    type="date"
                    min={data.today}
                    value={draft.end}
                    onChange={(e) => value("end", e.target.value)}
                  />
                </label>
                <label>
                  联系人及联系方式
                  <input
                    value={draft.contact}
                    maxLength={180}
                    onChange={(e) => value("contact", e.target.value)}
                  />
                </label>
                <label>
                  合作项目 / 店铺备注（仅记录）
                  <input value={draft.note} maxLength={500} onChange={(e) => value("note", e.target.value)} />
                </label>
              </div>
              <h4>关联已有账号 · 已选 {draft.members.length} 人</h4>
              <input
                type="search"
                placeholder="搜索账号或姓名"
                value={accountQuery}
                onChange={(e) => filter(e.target.value)}
              />
              <div className="pt-options">
                {candidates.map((p) => (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      disabled={org?.frozen.includes(p.id)}
                      checked={draft.members.includes(p.id)}
                      onChange={() =>
                        edit({
                          ...draft,
                          members: toggle(draft.members, p.id),
                          leader: draft.leader === p.id ? "" : draft.leader,
                        })
                      }
                    />
                    {p.label} · {p.username}
                  </label>
                ))}
                {!candidates.length && <p>暂无可关联账号，请先在用户账号中创建或检查账号类型。</p>}
              </div>
              {!!draft.members.length && (
                <label>
                  外部负责人
                  <select value={draft.leader} onChange={(e) => value("leader", e.target.value)}>
                    <option value="">请选择成员</option>
                    {draft.members.map((k) => (
                      <option key={k} value={k}>
                        {name(k)} · {data.people.find((p) => p.id === k)?.username}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <details>
                <summary>组织权限上限与业务范围</summary>
                <p>只收窄已有授权。范围留空沿用个人设置，多个值用逗号分隔。勾选下方权限后，全组禁用该项。</p>
                <div className="pt-fields">
                  <label>
                    国家 / 地区
                    <input value={countries} onChange={(e) => country(e.target.value)} />
                  </label>
                  <label>
                    商品 SKU
                    <input value={skus} onChange={(e) => sku(e.target.value)} />
                  </label>
                </div>
                <h4>允许的仓库</h4>
                <div className="pt-options">
                  {data.warehouses.map((w) => (
                    <label key={w.id}>
                      <input
                        type="checkbox"
                        checked={draft.warehouseIds.includes(w.id)}
                        onChange={() => edit({ ...draft, warehouseIds: toggle(draft.warehouseIds, w.id) })}
                      />
                      {w.name}
                    </label>
                  ))}
                </div>
                <h4>
                  项目组与店铺 · 已选 {draft.projectGroups.length} 组 / {draft.shopKeys.length} 店
                </h4>
                <p>
                  只限制已有的店铺访问权。两项同时选择时取交集，留空沿用个人设置。仅选项目组时跟随店铺调组。
                </p>
                <div className="pt-options">
                  {[...new Set([...draft.projectGroups, ...data.projectGroups])].map((g) => (
                    <label key={g}>
                      <input
                        type="checkbox"
                        checked={draft.projectGroups.includes(g)}
                        onChange={() => edit({ ...draft, projectGroups: toggle(draft.projectGroups, g) })}
                      />
                      {g}
                      {!data.projectGroups.includes(g) && "（已失效）"}
                    </label>
                  ))}
                  {!data.projectGroups.length && "暂无项目组"}
                </div>
                <label>
                  筛选店铺
                  <input
                    placeholder="店铺名称、国家、平台或项目组"
                    value={shopSearch}
                    onChange={(e) => searchShops(e.target.value)}
                  />
                </label>
                <div className="pt-options">
                  {[...new Set([...draft.shopKeys, ...visibleKeys])]
                    .filter(
                      (k) =>
                        !visibleKeys.has(k) ||
                        (shopNames.get(k) || k).toLowerCase().includes(shopSearch.trim().toLowerCase()),
                    )
                    .map((k) => (
                      <label key={k}>
                        <input
                          type="checkbox"
                          checked={draft.shopKeys.includes(k)}
                          onChange={() => edit({ ...draft, shopKeys: toggle(draft.shopKeys, k) })}
                        />
                        {shopNames.get(k) || k}
                        {!visibleKeys.has(k) && "（范围外，请核对）"}
                      </label>
                    ))}
                  {!eligible.length && "暂无匹配项目组的店铺"}
                </div>
                {!!(draft.shopKeys.length || draft.projectGroups.length) && (
                  <p className="pt-warn">
                    历史动销按仓库汇总，限制店铺后将停止提供该历史数据及导出。商品、价格与库存仍按仓库、国家、SKU
                    和功能权限管理。
                  </p>
                )}
                {!!(
                  (org?.shopKeys?.length && !draft.shopKeys.length) ||
                  (org?.projectGroups?.length && !draft.projectGroups.length)
                ) && <p className="pt-warn">已清空一项限制，保存后成员可见范围可能扩大。</p>}
                <h4>全组禁用 · {draft.denied.length} 项</h4>
                <div className="pt-options">
                  {catalog.map((p) => (
                    <label key={p.key}>
                      <input
                        type="checkbox"
                        checked={draft.denied.includes(p.key)}
                        onChange={() => edit({ ...draft, denied: toggle(draft.denied, p.key) })}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </details>
              {org && org.members.some((k) => !draft.members.includes(k)) && (
                <p className="pt-warn">
                  解除关联后将恢复个人原有权限。请确认需要移除的成员为{" "}
                  {org.members
                    .filter((k) => !draft.members.includes(k))
                    .map(name)
                    .join("、")}
                  。
                </p>
              )}
            </>
          ) : org ? (
            <>
              <div className="pt-bar">
                <h3>{org.name}</h3>
                <strong className={status(org) === "合作中" ? "pt-ok" : "pt-warn"}>{status(org)}</strong>
              </div>
              {!team && (
                <>
                  <p>
                    {org.kind} · {summary(org)} · 对接人 {name(org.owner)}
                  </p>
                  <p>
                    合作期　{org.start || "即日"} 至 {org.end || "长期"}　{org.contact}
                  </p>
                  <p>{org.note}</p>
                  <details>
                    <summary>业务范围与禁用权限 · {org.denied.length} 项</summary>
                    <p>
                      仓库　
                      {org.scopes.warehouseIds
                        .map((k) => data.warehouses.find((w) => w.id === k)?.name || k)
                        .join("、") || "沿用个人设置"}
                    </p>
                    <p>
                      国家　{org.scopes.countries.join("、") || "沿用个人设置"}　商品　
                      {org.scopes.skus.join("、") || "沿用个人设置"}
                    </p>
                    <p>项目组　{org.projectGroups?.join("、") || "沿用个人设置"}</p>
                    <p>
                      店铺　{org.shopKeys?.map((k) => shopNames.get(k) || k).join("、") || "沿用个人设置"}
                    </p>
                    <p>
                      禁用　
                      {org.denied.map((k) => catalog.find((p) => p.key === k)?.label || k).join("、") || "无"}
                    </p>
                  </details>
                  {org.pending && (
                    <p className="pt-warn">
                      申请续至 {org.pending.end} · {org.pending.reason} · 需另一位管理员审核
                    </p>
                  )}
                  <div className="pt-actions">
                    {active ? (
                      <>
                        <button disabled={locked} onClick={() => begin(org)}>
                          编辑资料与成员
                        </button>
                        <button className="danger" disabled={locked} onClick={() => confirm("suspend")}>
                          冻结组织
                        </button>
                      </>
                    ) : org.pending ? (
                      <>
                        {["approve", "reject"].map((a) => (
                          <button
                            key={a}
                            disabled={locked || org.pending?.actor === data.actor}
                            onClick={() => confirm(a)}
                          >
                            {labels[a]}
                          </button>
                        ))}
                      </>
                    ) : (
                      <button disabled={locked} onClick={() => confirm("request")}>
                        申请恢复
                      </button>
                    )}
                  </div>
                </>
              )}
              <h4>合作成员 · {org.members.length} 人</h4>
              {org.members.map((k) => {
                const p = data.people.find((u) => u.id === k);
                return (
                  <div key={k} className="pt-person">
                    <span>
                      {p?.label} {org.leader === k && "· 负责人"}
                      <small>
                        {p?.username} {p?.lastLogin && "· 最近登录 " + stamp(p.lastLogin)}
                      </small>
                    </span>
                    <span>
                      {p?.disabled
                        ? "个人已停用"
                        : org.frozen.includes(k)
                          ? "已冻结"
                          : p?.blocked
                            ? "受限"
                            : "可访问"}
                    </span>
                    {active && k !== org.leader && (!team || !org.frozen.includes(k)) && (
                      <button
                        disabled={locked}
                        onClick={() => confirm(org.frozen.includes(k) ? "unfreezeMember" : "freezeMember", k)}
                      >
                        {org.frozen.includes(k) ? "解冻" : "冻结"}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <div className="pt-empty">
              <Users size={30} />
              <h3>建立第一份合作档案</h3>
              <p>先选择仓库或分销账号，再指定负责人和合作期。</p>
              <button className="primary" onClick={() => begin()}>
                新建外部组织
              </button>
            </div>
          )}
          {(action || draft) && (
            <form
              ref={form}
              onSubmit={(e) => {
                e.preventDefault();
                void load(true);
              }}
            >
              <h4>
                {labels[action] || "保存资料"} · {member ? name(member) : draft?.name || org?.name}{" "}
                {member ? "" : "（" + (draft?.members.length ?? org?.members.length) + " 人）"}
              </h4>
              {action === "suspend" && (
                <p className="pt-warn">所有成员将失去访问权限。恢复需要另一位管理员审核。</p>
              )}
              {action === "request" && (
                <label>
                  新截止日
                  <input
                    required
                    type="date"
                    min={data.today}
                    value={end}
                    onChange={(e) => extend(e.target.value)}
                  />
                </label>
              )}
              <label>
                操作原因
                <input
                  required
                  maxLength={300}
                  value={reason}
                  onChange={(e) => explain(e.target.value)}
                  placeholder="填写原因，保存到操作记录"
                />
              </label>
              <div className="pt-actions">
                <button type="submit" className="primary" disabled={busy || !reason.trim()}>
                  确认{labels[action] || "保存"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    close();
                    if (!org) pick(data.orgs[0]?.id || "");
                  }}
                >
                  取消
                </button>
              </div>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
          {!draft && org && !team && (
            <details>
              <summary>近期操作记录</summary>
              {data.events
                .filter((e) => e.orgId === org.id)
                .map((e, i) => (
                  <p key={i}>
                    {stamp(e.at)} · {e.by} · {labels[e.action]} {e.member && name(e.member)} · {e.reason}
                  </p>
                ))}
            </details>
          )}
        </article>
      </div>
    </section>
  );
}
