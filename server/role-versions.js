import { randomUUID } from "node:crypto";
import { renameSync, writeFileSync } from "node:fs";

function snapshot(role, number, actor, source) {
  const { id, name, description, type, permissions, updatedAt, status } = role;
  return { id, name, description, type, permissions, updatedAt, status, number, actor, source };
}

export function roleVersions(cache, id) {
  const role = cache.roles.find((r) => r.id === id);
  if (!role) throw Object.assign(new Error("角色不存在。"), { statusCode: 404 });
  const versions = (cache.roleHistory || []).filter((v) => v.id === id);
  if (!versions.length) return [snapshot(role, 1, "原有模板")];
  return versions;
}

// Recovery reuses the current identity type, status and assignment list.
export function versionInput(cache, id, input) {
  if (input.restoreVersion === undefined) return input;
  const history = roleVersions(cache, id);
  const target = history.find((v) => v.number === input.restoreVersion);
  if (!target || target === history.at(-1) || !id)
    throw Object.assign(new Error("请选择较早的角色版本。"), { statusCode: 400 });
  return {
    name: target.name,
    description: target.description,
    permissions: target.permissions,
    baseUpdatedAt: input.baseUpdatedAt,
    restoreVersion: target.number,
    reviewToken: input.reviewToken,
  };
}

// The new template and its history cross the persistence boundary together.
export function saveVersion(cache, path, role, actor, source) {
  const previous = cache.roles.find((r) => r.id === role.id);
  const roleHistory = [...(cache.roleHistory || [])];
  const history = previous ? roleVersions(cache, role.id) : [];
  if (previous && !roleHistory.some((v) => v.id === role.id)) roleHistory.push(...history);
  const number = history.length + 1;
  roleHistory.push(snapshot(role, number, actor, source));
  const roles = previous ? cache.roles.map((r) => (r.id === role.id ? role : r)) : [...cache.roles, role];
  const syncedAt = new Date().toISOString();
  const temp = path + "." + randomUUID();
  writeFileSync(temp, JSON.stringify({ ...cache, roles, roleHistory, syncedAt }, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
  renameSync(temp, path);
  Object.assign(cache, { roles, roleHistory, syncedAt });
  return number;
}
