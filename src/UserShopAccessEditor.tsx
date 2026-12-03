import React from "react";
import { fetchUserShopAccess, updateUserShopAccess, type UserShopAccess, type UserShopGroupRole, type UserShopRole } from "./api";
import "./user-shop-access.css";

type Shop = UserShopAccess["shops"][number];
type Tab = "groups" | "shops";
type ConfirmTransfer = (options: { title: string; body: string; confirmText: string; tone: "warning"; details: string[] }) => Promise<boolean>;
type ShopFilters = { query: string; projectGroup: string; platform: string; country: string };
const pageSize = 15;
const emptyFilters: ShopFilters = { query: "", projectGroup: "", platform: "", country: "" };
const shopRoles: Record<UserShopRole, string> = { none: "无个人授权", viewer: "仅查看", owner: "主负责人" };
const groupRoles: Record<UserShopGroupRole, string> = { none: "未加入", member: "成员", leader: "组长" };
const savedRole = (shop: Shop): UserShopRole => shop.owned ? "owner" : shop.shared ? "viewer" : "none";
const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));

function canSetShop(shop: Shop, role: UserShopRole, canAssign: boolean) {
  if (shop.viewerConflict || (shop.owned && shop.ownerConflict)) return false;
  return role === savedRole(shop) || ((role === "none" || canAssign) && (role !== "owner" || !shop.ownerConflict));
}

export function UserShopAccessEditor({ userId, userName, accessVersion, confirm }: { userId: string; userName: string; accessVersion: string; confirm: ConfirmTransfer }) {
  const [tab, setTab] = React.useState<Tab>("shops");
  const [payload, setPayload] = React.useState<UserShopAccess>();
  const [reload, setReload] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const savingRef = React.useRef(false);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [groupDraft, setGroupDraft] = React.useState<Record<string, UserShopGroupRole>>({});
  const [shopDraft, setShopDraft] = React.useState<Record<string, UserShopRole>>({});
  const [filters, setFilters] = React.useState<ShopFilters>(emptyFilters);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [bulkRole, setBulkRole] = React.useState<UserShopRole>("viewer");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void fetchUserShopAccess(userId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setPayload(result);
      setShopDraft({});
      setGroupDraft({});
      setSelected([]);
      setPage(1);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "账号店铺权限读取失败。");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, reload, accessVersion]);

  const daily = payload?.dailyAccess;
  const dailyStatus = daily && (!daily.enabled ? "账号已停用" : !daily.view ? "日报入口未开通" : daily.edit ? "可查看和编辑日报" : "可查看日报");
  const dailyShopCount = daily?.scopedShopCount ?? daily?.grantedShopCount;
  const shops = payload?.shops || [];
  const byKey = new Map(shops.map((shop) => [shop.key, shop]));
  const query = filters.query.trim().toLowerCase();
  const filtered = shops.filter((shop) =>
    (!filters.projectGroup || shop.projectGroup === filters.projectGroup)
    && (!filters.platform || shop.platform === filters.platform)
    && (!filters.country || shop.country === filters.country)
    && (!query || [shop.name, shop.rawName, shop.ownerName].some((value) => value.toLowerCase().includes(query))),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const shown = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectable = shown.filter((shop) => !shop.viewerConflict && !(shop.ownerConflict && shop.owned)
    && (payload?.canAssign || savedRole(shop) !== "none"));
  const pageChecked = selectable.length > 0 && selectable.every((shop) => selected.includes(shop.key));
  const canBulkApply = selected.length > 0 && selected.every((key) => {
    const shop = byKey.get(key);
    return shop && canSetShop(shop, bulkRole, Boolean(payload?.canAssign));
  });
  const pendingShops = Object.entries(shopDraft).filter(([key, role]) => {
    const shop = byKey.get(key);
    return shop && savedRole(shop) !== role;
  });
  const pendingGroups = (payload?.groups || []).filter((group) => Object.hasOwn(groupDraft, group.name) && groupDraft[group.name] !== group.role);

  function updateFilter(key: keyof ShopFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
    setSelected([]);
  }

  function toggleShop(key: string) {
    setSelected((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);
  }

  function togglePage() {
    const keys = new Set(selectable.map((shop) => shop.key));
    setSelected((current) => pageChecked ? current.filter((key) => !keys.has(key)) : [...new Set([...current, ...keys])]);
  }

  async function save(section: Tab) {
    if (!payload || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (section === "shops") {
        const transfers = pendingShops.flatMap(([key, role]) => {
          const shop = byKey.get(key);
          return role === "owner" && shop?.ownerRef && !shop.owned ? [shop] : [];
        });
        if (transfers.length) {
          const accepted = await confirm({
            title: "确认转交店铺负责人",
            body: `将 ${transfers.length} 家店铺的主负责人转交给 ${userName}。其他查看人的授权继续有效。`,
            confirmText: "确认并保存",
            tone: "warning",
            details: transfers.map((shop) => `${shop.name}：${shop.ownerName} → ${userName}`),
          });
          if (!accepted) return;
        }
        const confirmedOwners = new Map(transfers.map((shop) => [shop.key, shop.ownerRef]));
        const result = await updateUserShopAccess(userId, payload.version, {
          section,
          changes: pendingShops.map(([key, role]) => ({ key, role, expectedOwnerRef: confirmedOwners.get(key) })),
        });
        setPayload(result);
        setSelected([]);
        setShopDraft({});
        setMessage(`已保存 ${pendingShops.length} 家店铺的权限。`);
      } else {
        const result = await updateUserShopAccess(userId, payload.version, {
          section,
          changes: pendingGroups.map(({ name }) => ({ name, role: groupDraft[name] })),
        });
        setPayload(result);
        setGroupDraft({});
        setMessage("已保存项目组归属。");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "配置保存失败。");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="user-shop-access" aria-label="项目组与店铺权限">
      <header className="user-shop-access-header">
        <nav aria-label="账号店铺配置">
          <button type="button" className={tab === "groups" ? "sync-button" : "ghost-button"} aria-pressed={tab === "groups"} onClick={() => setTab("groups")}>项目组</button>
          <button type="button" className={tab === "shops" ? "sync-button" : "ghost-button"} aria-pressed={tab === "shops"} onClick={() => setTab("shops")}>店铺权限</button>
        </nav>
        <button type="button" className="ghost-button compact-button" disabled={loading || saving} onClick={() => {
          setMessage("");
          setReload((value) => value + 1);
        }}>刷新配置</button>
      </header>
      {!loading && daily ? <p className="user-shop-access-status" role="status">
        <strong>{daily.allShops ? "全部店铺" : "已授权 " + daily.grantedShopCount + " 家店铺"} · {dailyStatus}</strong>
        {daily.enabled && daily.view && !dailyShopCount ? " · 当前没有可查看的店铺" : null}
        {daily.scopedShopCount !== null && daily.scopedShopCount !== daily.grantedShopCount ? " · 按数据范围可访问 " + daily.scopedShopCount + " 家" : null}
        {daily.enabled && !daily.view ? <small>在下方「运营分析」勾选「查看店铺日报」并保存权限。</small> : null}
      </p> : null}
      {loading ? <p role="status">正在读取账号配置…</p> : null}
      {error ? <p className="user-shop-access-error" role="alert">{error}</p> : null}
      {message ? <p className="user-shop-access-success" role="status">{message}</p> : null}
      {!loading && payload && (tab === "groups" ? <>
        <div className="user-shop-table">
          <table>
            <thead><tr><th scope="col">项目组</th><th scope="col">成员身份</th><th scope="col">店铺权限</th></tr></thead>
            <tbody>{payload.groups.map((group) => (
              <tr key={group.name}>
                <th scope="row">{group.name}</th>
                <td><select aria-label={group.name + "成员身份"} value={Object.hasOwn(groupDraft, group.name) ? groupDraft[group.name] : group.role} disabled={saving || group.legacyConflict} onChange={(event) => setGroupDraft((current) => ({ ...current, [group.name]: event.target.value as UserShopGroupRole }))}>
                  {Object.entries(groupRoles).map(([role, title]) => <option key={role} value={role} disabled={!payload.canJoin && role !== "none" && role !== group.role}>{title}</option>)}
                </select></td>
                <td>{group.legacyConflict ? "历史成员待核对" : group.inheritUnassignedShops ? "组长可查看本组，成员可查看组内未分配店铺" : "组长可查看本组，成员按店授权"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {!payload.groups.length ? <p>暂无可配置项目组。</p> : null}
        <footer className="user-shop-access-footer"><button type="button" className="sync-button" disabled={saving || !pendingGroups.length} onClick={() => void save("groups")}>{saving ? "保存中…" : "保存项目组"}</button></footer>
      </> : <>
        <div className="user-shop-access-filters">
          <label><span>搜索店铺</span><input type="search" value={filters.query} placeholder="店铺名、WMS 原名或负责人" onChange={(event) => updateFilter("query", event.target.value)} /></label>
          {([
            ["projectGroup", "项目组", options([...payload.groups.map((group) => group.name), ...shops.map((shop) => shop.projectGroup)])],
            ["platform", "平台", options(shops.map((shop) => shop.platform))],
            ["country", "国家", options(shops.map((shop) => shop.country))],
          ] as const).map(([key, title, values]) => <label key={key}><span>{title}</span><select value={filters[key]} onChange={(event) => updateFilter(key, event.target.value)}><option value="">全部</option>{values.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>)}
        </div>
        {payload.allShops ? <p>该账号的经营贡献店铺范围为全部店铺。</p> : null}
        {!payload.canAssign ? <p>该账号可以撤销已有个人授权。新增店铺授权适用于启用的直营运营账号。</p> : null}
        <div className="user-shop-access-bulk">
          <span>已勾选 {selected.length} 家</span>
          <select aria-label="批量店铺权限" value={bulkRole} disabled={saving} onChange={(event) => setBulkRole(event.target.value as UserShopRole)}>
            {Object.entries(shopRoles).map(([role, title]) => <option key={role} value={role} disabled={!payload.canAssign && role !== "none"}>{title}</option>)}
          </select>
          <button type="button" className="ghost-button compact-button" disabled={saving || !canBulkApply} onClick={() => {
            setShopDraft((current) => ({ ...current, ...Object.fromEntries(selected.map((key) => [key, bulkRole])) }));
            setSelected([]);
          }}>应用到勾选店铺</button>
        </div>
        <div className="user-shop-table">
          <table>
            <thead><tr><th scope="col"><input aria-label="勾选本页店铺" type="checkbox" checked={pageChecked} disabled={saving || !selectable.length} onChange={togglePage} /></th><th scope="col">店铺</th><th scope="col">主项目组</th><th scope="col">当前主负责人</th><th scope="col">权限来源</th><th scope="col">个人授权</th></tr></thead>
            <tbody>{shown.map((shop) => {
              const sources = [shop.owned && "本人负责", shop.shared && "单独授权", shop.inherited && "项目组继承"].filter(Boolean);
              return <tr key={shop.key}>
                <td><input type="checkbox" aria-label={`勾选 ${shop.name}`} checked={selected.includes(shop.key)} disabled={saving || !selectable.includes(shop)} onChange={() => toggleShop(shop.key)} /></td>
                <th scope="row">{shop.name}<small>{[shop.name !== shop.rawName ? shop.rawName : "", shop.platform, shop.country].filter(Boolean).join(" · ")}</small></th>
                <td>{shop.projectGroup || "未归属"}</td>
                <td>{shop.ownerName || "未分配"}</td>
                <td>{sources.join("、") || "—"}{shop.ownerConflict || shop.viewerConflict ? <small className="user-shop-access-error">历史授权待核对</small> : null}</td>
                <td><select aria-label={shop.name + "个人授权"} value={shopDraft[shop.key] ?? savedRole(shop)} disabled={saving || !selectable.includes(shop)} onChange={(event) => setShopDraft((current) => ({ ...current, [shop.key]: event.target.value as UserShopRole }))}>
                  {Object.entries(shopRoles).map(([role, title]) => <option key={role} value={role} disabled={!canSetShop(shop, role as UserShopRole, payload.canAssign)}>{title}</option>)}
                </select></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {!filtered.length ? <p>没有符合条件的店铺。</p> : null}
        <footer className="user-shop-access-footer">
          <div className="user-shop-access-pagination">
            <span>共 {filtered.length} 家 · 第 {currentPage} / {pageCount} 页</span>
            <button type="button" className="ghost-button compact-button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>上一页</button>
            <button type="button" className="ghost-button compact-button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>下一页</button>
          </div>
          <button type="button" className="sync-button" disabled={saving || !pendingShops.length} onClick={() => void save("shops")}>{saving ? "保存中…" : pendingShops.length ? `保存店铺权限（${pendingShops.length}）` : "保存店铺权限"}</button>
        </footer>
      </>)}
    </section>
  );
}
