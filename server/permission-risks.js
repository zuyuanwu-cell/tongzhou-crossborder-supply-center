import { publicUser } from "./user-auth.js";
import { normalizeShopDirectorySettings, resolveShopScope } from "./shop-directory.js";
import { hasPermission } from "./access-control.js";

const day = 86400000;
const names = { view: "查看日报", edit: "编辑日报", cost: "成本", profit: "利润" };
const describe = (actions) => actions.map((a) => names[a]).join("、") || "无";

// Only the management route calls this. No orders, remote directory calls or writes.
export function permissionRisks({
  cache,
  org,
  settings,
  daily,
  plans,
  now = Date.now(),
  brief = false,
  includeReminders = false,
}) {
  const items = [];
  const accounts = new Map(cache.users.map((u) => [u.id, u]));
  const overlaps = new Map();
  for (const p of plans) {
    const pending = p.status === "待审批";
    const trial = p.status === "试算中";
    const sensitive = p.actions.some((a) => a === "profit" || a === "cost");
    const base = {
      project: p.projectName,
      member: p.member,
      userId: p.userId,
      planId: p.id,
      keys: p.keys,
      expiresAt: p.expiresAt,
    };
    const flag = (kind, title, detail) => items.push({ ...base, kind, title, detail });
    if (pending && p.canReview)
      flag(
        "审批",
        sensitive ? "敏感权限待审批" : "待我审批",
        p.actor + " 申请 " + describe(p.actions) + "。请逐店核对。",
      );
    if (trial && sensitive) {
      const remaining = Date.parse(p.expiresAt) - now;
      if (remaining > 0 && remaining <= 7 * day)
        flag("到期", "敏感方案 7 天内到期", describe(p.actions) + "。试算到期不会自动收回业务权限。");
      else if (now - Date.parse(p.reviewedAt || p.at) >= 30 * day)
        flag("到期", "敏感方案满 30 天待复核", "请核对 " + describe(p.actions) + " 是否仍符合岗位需要。");
    }
    if (brief) continue;
    if (!trial && !pending) {
      if (/复核|失效/.test(p.status))
        flag(
          "任职",
          p.status,
          p.roleName + " · V" + p.number + "。请核对当前项目、成员、模板与店铺后再决定是否重新申请。",
        );
      continue;
    }
    for (const row of p.rows) {
      const key = JSON.stringify([p.userId, row.key]);
      const other = overlaps.get(key);
      if (other && other.id !== p.id)
        items.push({
          ...base,
          keys: [row.key],
          kind: "冲突",
          title: "成员与店铺重复覆盖",
          detail: "另有 " + other.projectName + " 的" + other.status + "记录。请核对两份方案。",
        });
      overlaps.set(key, p);
      const info = { ...base, keys: [row.key] };
      if (row.blocked.length)
        items.push({
          ...info,
          kind: "冲突",
          title: "模板或个人禁止限制",
          detail: describe(row.blocked) + " 未通过当前限制，请核对权限来源。",
        });
      const added = row.planned.filter((a) => !row.existing.includes(a));
      const absent = row.existing.filter((a) => !row.planned.includes(a));
      if (added.length || absent.length)
        items.push({
          ...info,
          kind: "差异",
          title: p.status + " · " + p.roleName,
          detail:
            "现有 " +
            describe(row.existing) +
            "。方案 " +
            describe(row.planned) +
            "。拟新增 " +
            describe(added) +
            "。未覆盖 " +
            describe(absent) +
            "。",
        });
    }
  }
  const reminders = items.filter((i) => i.kind === "到期" || i.kind === "审批").length;
  if (brief) return includeReminders ? { reminders, items } : { reminders };
  const { shops, shopAssignments, candidates } = riskDirectory(settings);
  const groups = new Map();
  for (const n of org.nodes) {
    if (n.kind !== "project" || !["vacant", "active"].includes(n.status)) continue;
    if (n.status === "vacant")
      items.push({
        project: n.name,
        kind: "任职",
        title: "项目负责人空缺",
        nodeId: n.id,
        projectStamp: n.updatedAt,
        detail: "主负责人已失效，请在组织架构中核对接任人。",
        keys: [],
      });
    for (const id of new Set([...n.memberIds, n.leaderId])) {
      const u = accounts.get(id);
      if (!u || u.status === "disabled" || !["direct", "admin"].includes(u.role))
        items.push({
          project: n.name,
          kind: "任职",
          title: "项目保留失效任职",
          nodeId: n.id,
          projectStamp: n.updatedAt,
          subjectId: id,
          userId: u?.id,
          member: u?.displayName || id,
          detail: "账号停用、缺失或身份变化，请核对组织成员名单。",
          keys: [],
        });
    }
    for (const key of n.sourceKeys)
      if (key.startsWith("shop:")) {
        const group = key.slice(5);
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(n);
      }
  }
  for (const raw of accounts.values()) {
    if (raw.role !== "direct") continue;
    const user = publicUser(raw, cache.roles);
    const disabled = user.status === "disabled" || raw.jdyLocked;
    const person = { member: user.displayName + " · " + user.username, userId: user.id };
    if (disabled && user.permissionOverrides.allow.length)
      items.push({
        ...person,
        keys: [],
        kind: "任职",
        title: "停用或锁定账号保留个人加权",
        detail: "保留 " + user.permissionOverrides.allow.length + " 项额外允许，请在重新启用前核对。",
      });
    const access = daily({ role: user.role, user });
    if (!disabled && !access.view) continue;
    if (!disabled && hasPermission(user, "performance_manage")) {
      items.push({
        ...person,
        kind: "范围",
        title: "经营管理覆盖全店",
        detail: "按管理权限覆盖全部店铺，请核对是否仍需全店范围。",
        keys: [],
      });
      continue;
    }
    const directory = candidates(user);
    if (!directory.shops.length) continue;
    const scope = resolveShopScope({ user, directory });
    const ids = resolveShopScope({ user: { id: user.id }, directory });
    const grouped = new Map();
    for (const key of scope.visibleShopKeys) {
      const s = shopAssignments[key];
      const nodes = groups.get(s.projectGroup) || [];
      const oldLead = scope.leaderGroups.includes(s.projectGroup);
      const reason = !ids.visibleShopKeys.has(key)
        ? "姓名或账号匹配"
        : oldLead
          ? "原店铺团队负责人"
          : s.ownerId === user.id
            ? "店铺负责人"
            : s.viewerIds.includes(user.id)
              ? "额外查看人"
              : "团队继承";
      const project = nodes.map((n) => n.name).join("、") || s.projectGroup || "未关联项目";
      const title = disabled
        ? "停用或锁定账号保留店铺配置"
        : oldLead &&
            nodes.length &&
            !nodes.some((n) => n.leaderId === user.id || n.deputyIds?.includes(user.id))
          ? "原团队负责人范围待核对"
          : nodes.length && !nodes.some((n) => n.memberIds.includes(user.id))
            ? "店铺可见但无对应项目任职"
            : !ids.visibleShopKeys.has(key)
              ? "依赖姓名或账号匹配"
              : "";
      if (!title) continue;
      const id = JSON.stringify([project, title, reason]);
      if (!grouped.has(id))
        grouped.set(id, {
          ...person,
          project,
          kind: disabled ? "任职" : "范围",
          title,
          detail:
            "命中" +
            reason +
            "。" +
            (disabled ? "仅为配置残留，重新启用前请核对。" : "请核对跨组支援、历史归属和同名账号。"),
          keys: [],
        });
      grouped.get(id).keys.push(key);
    }
    items.push(...grouped.values());
  }
  return { items, reminders, at: new Date(now).toISOString(), shops: shops.length };
}

export function riskDirectory(settings) {
  const { shopAssignments, projectGroupTeams } = normalizeShopDirectorySettings(settings);
  const shops = Object.entries(shopAssignments).map(([key, s]) => ({ key, ...s }));
  // Candidate index only. Match the same identity fields as resolveShopScope and
  // keep the original scope resolver as the final authority for each candidate.
  const direct = new Map();
  const teams = new Map();
  const index = (map, token, shop) => {
    if (!token) return;
    if (!map.has(token)) map.set(token, []);
    map.get(token).push(shop);
  };
  for (const shop of shops) {
    for (const token of [shop.ownerId, shop.ownerName, ...shop.viewerIds, ...shop.viewerNames])
      index(direct, token.toLowerCase(), shop);
    index(teams, shop.projectGroup, shop);
  }
  function candidates(user) {
    const matches = new Set();
    for (const field of [user.id, user.username, user.displayName]) {
      for (const shop of direct.get(
        String(field || "")
          .trim()
          .toLowerCase(),
      ) || [])
        matches.add(shop);
    }
    const membership = resolveShopScope({ user, directory: { shops: [], projectGroupTeams } });
    for (const group of membership.teams) {
      for (const shop of teams.get(group) || []) matches.add(shop);
    }
    return { shops: [...matches], projectGroupTeams };
  }
  return { shops, shopAssignments, candidates };
}
