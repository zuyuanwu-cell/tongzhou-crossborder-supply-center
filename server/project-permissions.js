import { randomUUID, createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { roleVersions } from "./role-versions.js";
import { publicUser } from "./user-auth.js";
import { normalizeShopDirectorySettings, resolveShopScope } from "./shop-directory.js";
import { hasPermission } from "./access-control.js";

const actions = ["view", "edit", "cost", "profit"];
function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Isolated model for comparing assignments. No business request reads this file.
export function projectPermissions({ cacheDir, cache, org, settings, daily, command, actor, now = Date.now() }) {
  const path = join(cacheDir, "project-permission-plans.json");
  let plans = [];
  try {
    plans = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(plans)) throw Error();
  } catch (e) {
    if (e.code !== "ENOENT") fail("无法读取项目方案，已停止保存。", 500);
  }
  const directory = normalizeShopDirectorySettings(settings);
  const accounts = new Map(
    cache.users.filter((u) => u.role === "direct" && u.status === "active").map((u) => [u.id, u]),
  );
  const projects = org.nodes
    .filter((n) => n.kind === "project" && n.status === "active")
    .map((n) => ({
      id: n.id,
      name: n.name,
      parent: org.nodes.find((p) => p.id === n.parentId)?.name || "",
      updatedAt: n.updatedAt,
      members: n.memberIds
        .filter((id) => accounts.has(id))
        .map((id) => {
          const u = accounts.get(id);
          return { id, label: u.displayName + " · " + u.username };
        }),
      shops: Object.entries(directory.shopAssignments)
        .filter(([, s]) => s.projectGroup && n.sourceKeys.includes("shop:" + s.projectGroup))
        .map(([key]) => key),
    }));
  const roles = cache.roles
    .filter((r) => r.type === "direct" && r.status === "active")
    .map((r) => ({
      id: r.id,
      name: r.name,
      number: roleVersions(cache, r.id).at(-1).number,
      updatedAt: r.updatedAt,
    }));
  const revision = () =>
    hash([
      plans,
      projects,
      roles,
      directory,
      [...accounts.values()].map((u) => [u.id, u.roleId, u.permissionOverrides, u.dataScopes]),
    ]);
  const state = (p) => {
    if (p.revokedAt) return "已撤销";
    if (Date.parse(p.expiresAt) <= now) return "已到期";
    const project = projects.find((x) => x.id === p.projectId);
    if (!project || !project.members.some((m) => m.id === p.userId)) return "任职失效";
    if (project.updatedAt !== p.projectStamp || !p.keys.every((k) => project.shops.includes(k)))
      return "项目待复核";
    const role = roles.find((r) => r.id === p.roleId);
    if (!role || role.number !== p.number || role.updatedAt !== p.roleStamp) return "模板待复核";
    return "试算中";
  };
  function compare(project, userId, roleId, keys, selected) {
    if (!project || !project.members.some((m) => m.id === userId)) fail("请选择启用项目组的在职内部运营成员。");
    const role = roles.find((r) => r.id === roleId);
    if (!role) fail("请选择启用的内部员工模板。");
    if (!Array.isArray(keys) || !keys.length || keys.some((k) => !project.shops.includes(k)))
      fail("请选择本项目已关联的店铺。");
    if (!Array.isArray(selected) || !selected.includes("view") || selected.some((a) => !actions.includes(a)))
      fail("项目方案必须包含查看，其他动作需单独选择。");
    const raw = accounts.get(userId);
    const user = publicUser(raw, cache.roles);
    // Never borrow a global allow or permissions from a second project. Keep personal denies.
    const simulated = publicUser(
      { ...raw, roleId, permissionOverrides: { allow: [], deny: user.permissionOverrides.deny } },
      cache.roles,
    );
    const old = daily({ user, role: user.role }),
      proposed = daily({ user: simulated, role: simulated.role });
    const scope = resolveShopScope({
      user,
      directory: { ...directory, shops: keys.map((key) => ({ key, ...directory.shopAssignments[key] })) },
      canManageAll: hasPermission(user, "performance_manage"),
    });
    return keys.map((key) => ({
      key,
      existing: actions.filter((a) => old[a] && (!scope.visibleShopKeys || scope.visibleShopKeys.has(key))),
      planned: actions.filter((a) => selected.includes(a) && proposed[a]),
      blocked: selected.filter((a) => !proposed[a]),
    }));
  }
  const snapshot = () => ({
    revision: revision(),
    projects,
    roles,
    plans: plans.map((p) => {
      const status = state(p);
      return {
        ...p,
        status,
        rows:
          status === "试算中"
            ? compare(
                projects.find((x) => x.id === p.projectId),
                p.userId,
                p.roleId,
                p.keys,
                p.actions,
              )
            : [],
      };
    }),
  });
  if (!command) return snapshot();
  if (command.revision !== revision()) fail("项目、人员或授权配置已变化，请刷新核对。", 409);
  const reason = typeof command.reason === "string" ? command.reason.trim() : "";
  if (!reason || reason.length > 200) fail("请填写 1 至 200 字的原因。");
  const at = new Date(now).toISOString();
  if (command.action === "revoke") {
    const p = plans.find((p) => p.id === command.id && !p.revokedAt);
    if (!p) fail("方案不存在或已撤销。");
    Object.assign(p, { revokedAt: at, revokedBy: actor, revocationReason: reason });
  } else {
    const { projectId, userId, roleId, expiresAt } = command;
    const project = projects.find((p) => p.id === projectId);
    if (typeof expiresAt !== "string" || !(Date.parse(expiresAt) > now)) fail("截止时间必须晚于当前时间。");
    const rows = compare(project, userId, roleId, command.keys, command.actions);
    const keys = [...new Set(command.keys)],
      chosen = [...new Set(command.actions)];
    if (plans.some((p) => state(p) === "试算中" && p.userId === userId && p.keys.some((k) => keys.includes(k))))
      fail("同一成员在该店铺已有试算方案，请先撤销旧方案。", 409);
    const role = roles.find((r) => r.id === roleId);
    const record = {
      projectId,
      userId,
      roleId,
      keys,
      actions: chosen,
      expiresAt,
      reason,
      number: role.number,
      projectStamp: project.updatedAt,
      roleStamp: role.updatedAt,
      projectName: project.name,
      roleName: role.name,
      member: project.members.find((m) => m.id === userId).label,
    };
    const token = hash([revision(), record, rows]);
    if (command.action === "preview") return { rows, token };
    if (command.action !== "save" || command.token !== token) fail("请先预览最新方案。", 409);
    if (rows.some((row) => row.blocked.length)) fail("存在模板或个人限制不允许的动作，请调整。");
    plans.unshift({ ...record, id: randomUUID(), actor, at });
  }
  mkdirSync(cacheDir, { recursive: true });
  const temp = path + "." + randomUUID();
  writeFileSync(temp, JSON.stringify(plans), { flag: "wx", mode: 0o600 });
  renameSync(temp, path);
  return snapshot();
}
