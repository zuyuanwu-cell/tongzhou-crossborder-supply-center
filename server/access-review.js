import { createHash } from "node:crypto";
import { publicUser } from "./user-auth.js";
import { createUserRole, updateUserRole, replaceUserRole, resolveUserRole } from "./user-roles.js";
import { hasPermission } from "./access-control.js";
import { normalizeShopDirectorySettings, resolveShopScope } from "./shop-directory.js";

const diff = (before, after) => ({
  added: after.filter((key) => !before.includes(key)),
  removed: before.filter((key) => !after.includes(key)),
});
function stale() {
  throw Object.assign(new Error("模板或成员配置已变化，请刷新用户管理后重新预览。"), { statusCode: 409 });
}

// Reuse the write path's validators without replacing any live roles.
export function previewRole({ roles, users }, id, input) {
  const previous = id ? roles.find((r) => r.id === id) : null;
  if (id && (!previous || previous.updatedAt !== input.baseUpdatedAt)) stale();
  const proposed = id ? updateUserRole(roles, id, input) : createUserRole(roles, input);
  const nextRoles = replaceUserRole(roles, proposed);
  const members = [];
  const memberConfig = [];
  if (previous) {
    for (const u of users) {
      if (resolveUserRole(u, roles)?.id !== id) continue;
      const prior = publicUser(u, roles);
      const next = publicUser(u, nextRoles);
      memberConfig.push([u.id, prior.permissionOverrides, prior.dataScopes]);
      members.push({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        status: prior.status,
        ...diff(prior.permissions, next.permissions),
      });
    }
  }
  const result = {
    restoreVersion: input.restoreVersion,
    previousName: previous?.name || "",
    previousDescription: previous?.description || "",
    name: proposed.name,
    description: proposed.description,
    ...diff(previous?.permissions || [], proposed.permissions),
    members,
  };
  // Protect the reviewed change, including changes to the affected membership.
  const reviewToken = createHash("sha256")
    .update(
      JSON.stringify([
        id,
        previous?.updatedAt,
        proposed.type,
        proposed.status,
        proposed.permissions,
        result,
        memberConfig,
      ]),
    )
    .digest("hex");
  return { ...result, reviewToken };
}

export function checkReviewedRole(cache, id, input) {
  // Older clients can still perform the original create/update operation.
  if (
    Object.prototype.hasOwnProperty.call(input, "reviewToken") &&
    previewRole(cache, id, input).reviewToken !== input.reviewToken
  )
    stale();
}

// Only explicitly configured shops. Never build an order materialization for a diagnostic.
export function inspectAccess(user, settings, daily) {
  const { shopAssignments, projectGroupTeams } = normalizeShopDirectorySettings(settings);
  const shops = Object.entries(shopAssignments).map(([key, item]) => ({ key, ...item }));
  const directory = { shops, projectGroupTeams };
  const canManageAll = hasPermission(user, "performance_manage");
  const scope = resolveShopScope({ user, directory, canManageAll });
  const byId = resolveShopScope({ user: { id: user.id }, directory, canManageAll });
  return {
    user,
    daily,
    shops: shops.map(({ key, projectGroup, ownerId, viewerIds }) => {
      const matches = scope.visibleShopKeys === null || scope.visibleShopKeys.has(key);
      const reason = !matches
        ? "未命中已配置范围"
        : canManageAll
          ? "经营管理权限覆盖全店"
          : !byId.visibleShopKeys.has(key)
            ? "依赖姓名或账号匹配，请复核"
            : ownerId === user.id
              ? "店铺负责人"
              : viewerIds.includes(user.id)
                ? "店铺额外查看人"
                : byId.leaderGroups.includes(projectGroup)
                  ? "原店铺团队负责人"
                  : "团队继承或历史身份匹配";
      return { key, projectGroup, matches, reason };
    }),
  };
}
