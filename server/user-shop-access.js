import { createHash } from "node:crypto";
import { shopDailyPermissions } from "./shop-daily-access.js";
import { directShopAccess, inheritsShopAccess, normalizeShopDirectorySettings, shopProjectGroupMembership } from "./shop-directory.js";

const label = (user) => user.displayName || user.username || user.id;
const token = (value) => String(value ?? "").trim().toLowerCase();

function accountIndex(accounts) {
  const ids = new Map();
  const names = new Map();
  for (const account of accounts) {
    ids.set(token(account.id), account);
    for (const name of new Set([token(account.username), token(account.displayName)].filter(Boolean))) {
      const matches = names.get(name) || [];
      matches.push(account);
      names.set(name, matches);
    }
  }
  const resolve = (ref) => {
    const id = ids.get(token(ref));
    return id ? [id] : names.get(token(ref)) || [];
  };
  return { ids, resolve };
}

function listChanges(changes, field, roles, limit) {
  if (!Array.isArray(changes) || !changes.length || changes.length > limit) throw requestError("请选择要保存的配置。", 400);
  const seen = new Set();
  for (const change of changes) {
    if (typeof change?.[field] !== "string" || !change[field] || seen.has(change[field]) || !roles.includes(change.role)) {
      throw requestError("配置含无效或重复的选项，请刷新后重试。", 400);
    }
    seen.add(change[field]);
  }
  return changes;
}

function requestError(message, statusCode = 409) {
  return Object.assign(new Error(message), { statusCode });
}

function versionOf(settings, directory, user) {
  // Include inferred groups and the current catalog because they are valid assignment targets.
  return createHash("sha256").update(JSON.stringify([
    settings.shopAssignments, settings.projectGroupTeams,
    directory.projectGroups, directory.shops.map((shop) => [shop.key, shop.projectGroup]),
    user.id, user.role, user.status,
  ])).digest("hex");
}

function groupChoices(directory) {
  const teams = new Map(directory.projectGroupTeams.map((team) => [team.name, team]));
  for (const name of directory.projectGroups) {
    if (!teams.has(name)) teams.set(name, { name, leaderIds: [], memberIds: [], inheritUnassignedShops: false });
  }
  return teams;
}

function currentOwner(shop, index) {
  if (shop.ownerId) return index.ids.get(token(shop.ownerId)) || null;
  const matches = index.resolve(shop.ownerName);
  return matches.length === 1 ? matches[0] : null;
}

function legacyViewers(shop, index) {
  return (shop.viewerIds || []).length ? [] : (shop.viewerNames || []).map((name) => index.resolve(name));
}

function legacyViewerLock(viewers) {
  return viewers.some((matches) => matches.length !== 1);
}

function canAssign(user) {
  return user.status !== "disabled" && user.role === "direct";
}

function canJoin(user) {
  return user.status !== "disabled" && ["admin", "direct"].includes(user.role);
}

export function describeUserShopAccess({ settings, directory, user, accounts, dailyShopCount = null }) {
  const index = accountIndex(accounts);
  const knownIds = new Set(index.ids.keys());
  const teamsByName = groupChoices(directory);
  const groups = [...teamsByName.values()].map((team) => ({
    name: team.name,
    role: shopProjectGroupMembership(user, team, knownIds),
    inheritUnassignedShops: team.inheritUnassignedShops,
    legacyConflict: [...team.leaderIds, ...team.memberIds].some((ref) => {
      const matches = index.resolve(ref);
      return matches.length > 1 && matches.some((account) => account.id === user.id);
    }),
  }));
  const membershipByName = new Map(groups.map((group) => [group.name, group.role]));
  const daily = shopDailyPermissions(user);
  const shops = directory.shops.map((shop) => {
    const access = directShopAccess(user, shop);
    const owner = currentOwner(shop, index);
    const viewers = legacyViewers(shop, index);
    const team = teamsByName.get(shop.projectGroup);
    const membership = membershipByName.get(shop.projectGroup);
    return {
      key: shop.key,
      name: shop.displayName,
      rawName: shop.rawName,
      platform: shop.platform,
      country: shop.country,
      projectGroup: shop.projectGroup,
      ownerRef: shop.ownerId || shop.ownerName || "",
      ownerName: owner ? label(owner) : shop.ownerName || shop.ownerId || "",
      owned: access.owner,
      shared: access.viewer,
      inherited: Boolean(team && inheritsShopAccess(shop, team, membership)),
      ownerConflict: Boolean(shop.ownerName && !shop.ownerId && !owner),
      viewerConflict: legacyViewerLock(viewers),
    };
  });
  return {
    version: versionOf(settings, directory, user),
    canAssign: canAssign(user),
    canJoin: canJoin(user),
    allShops: user.status !== "disabled" && user.permissions?.includes("performance_manage") === true,
    groups,
    shops,
    dailyAccess: {
      view: daily.view,
      edit: daily.edit,
      enabled: user.status !== "disabled",
      allShops: daily.allShops,
      grantedShopCount: user.permissions?.includes("performance_manage") ? shops.length : shops.filter((shop) => shop.owned || shop.shared || shop.inherited).length,
      scopedShopCount: dailyShopCount,
    },
  };
}

export function changeUserShopAccess({ settings, directory, user, accounts, input, actor, now }) {
  if (!input || input.version !== versionOf(settings, directory, user)) {
    throw requestError("配置已有更新，请刷新后重新选择。");
  }
  const next = normalizeShopDirectorySettings(settings);
  const index = accountIndex(accounts);
  const { section } = input;
  if (section === "groups") {
    const teams = groupChoices(directory);
    const changed = listChanges(input.changes, "name", ["none", "member", "leader"], 50).map(({ name, role }) => {
      const team = teams.get(name);
      if (!team) throw requestError("有项目组已变更，请刷新后重试。");
      if (role !== "none" && !canJoin(user)) throw requestError("仅限启用的内部账号加入项目组。", 400);
      const removeTarget = (refs) => refs.filter((ref) => {
        const matches = index.resolve(ref);
        if (!matches.some((account) => account.id === user.id)) return true;
        if (matches.length > 1) throw requestError("项目组内有同名历史账号，请先核对成员。");
        return false;
      });
      const leaderIds = removeTarget(team.leaderIds);
      const memberIds = removeTarget(team.memberIds);
      if (role === "leader") leaderIds.push(user.id);
      if (role === "member") memberIds.push(user.id);
      return { ...team, leaderIds, memberIds, updatedAt: now, updatedBy: actor };
    });
    const byName = new Map(next.projectGroupTeams.map((team) => [team.name, team]));
    for (const team of changed) byName.set(team.name, team);
    if (byName.size > 50) throw requestError("项目组团队不能超过 50 个。", 400);
    next.projectGroupTeams = [...byName.values()];
    return next;
  }
  if (section !== "shops") throw requestError("请选择要保存的配置类型。", 400);
  for (const { key, role, expectedOwnerRef } of listChanges(input.changes, "key", ["none", "viewer", "owner"], 500)) {
    const shop = directory.byKey.get(key);
    if (!shop) throw requestError("有店铺已变更，请刷新后重试。");
    if (role !== "none" && !canAssign(user)) throw requestError("仅限启用的直营运营账号获得店铺授权。", 400);
    const owner = currentOwner(shop, index);
    const direct = directShopAccess(user, shop);
    const legacy = legacyViewers(shop, index);
    if (direct.owner && owner?.id !== user.id) throw requestError("该店铺的历史负责人需核对后再调整。");
    if (legacyViewerLock(legacy)) throw requestError("该店铺的历史可查看人需核对后再调整。");
    const ownerRef = shop.ownerId || shop.ownerName || "";
    if (role === "owner" && ownerRef && !direct.owner) {
      if (!shop.ownerId && !owner) throw requestError("该店铺的历史负责人需核对后再转交。");
      if (expectedOwnerRef !== ownerRef) throw requestError("请核对原负责人后确认转交。");
    }

    const viewerIds = new Set([
      ...shop.viewerIds,
      ...legacy.map(([account]) => account.id),
    ].filter((id) => token(id) !== token(user.id)));
    if (role === "viewer") viewerIds.add(user.id);
    if (viewerIds.size > 50) throw requestError("单个店铺最多可分配 50 位额外查看人。", 400);
    next.shopAssignments[key] = {
      ...next.shopAssignments[key],
      ownerId: role === "owner" ? user.id : direct.owner ? "" : shop.ownerId,
      ownerName: role === "owner" ? label(user) : direct.owner ? "" : shop.ownerName,
      viewerIds: [...viewerIds],
      viewerNames: [...viewerIds].map((id) => index.ids.has(token(id)) ? label(index.ids.get(token(id))) : id),
      updatedAt: now,
      updatedBy: actor,
    };
  }
  return next;
}
