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
export function projectPermissions({
  cacheDir,
  cache,
  org,
  settings,
  daily,
  command,
  actor,
  actorId,
  manager = false,
  inboxOnly = false,
  now = Date.now(),
}) {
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
  if (!actorId || (!manager && !accounts.has(actorId))) fail("无项目申请权限。", 403);
  const projects = org.nodes
    .filter((n) => n.kind === "project" && n.status === "active" && (manager || n.leaderId === actorId))
    .map((n) => ({
      id: n.id,
      leaderId: n.leaderId,
      name: n.name,
      parent: org.nodes.find((p) => p.id === n.parentId)?.name || "",
      updatedAt: n.updatedAt,
      members: n.memberIds
        .filter((id) => accounts.has(id) && (manager || id !== actorId))
        .map((id) => {
          const u = accounts.get(id);
          return { id, label: u.displayName + " · " + u.username };
        }),
      shops: Object.entries(directory.shopAssignments)
        .filter(([, s]) => s.projectGroup && n.sourceKeys.includes("shop:" + s.projectGroup))
        .map(([key]) => key),
    }));
  if (!manager && !projects.length) fail("当前未负责启用中的项目。", 403);
  const visible = (p) =>
    manager ||
    (p.actorId === actorId &&
      projects.some(
        (x) =>
          x.id === p.projectId &&
          x.members.some((m) => m.id === p.userId) &&
          p.keys.every((k) => x.shops.includes(k)),
      ));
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
      actorId,
      manager,
      plans,
      projects,
      roles,
      directory,
      [...accounts.values()].map((u) => [u.id, u.roleId, u.permissionOverrides, u.dataScopes]),
    ]);
  const state = (p) => {
    if (p.revokedAt) return p.decision === "pending" ? "已撤回" : "已撤销";
    if (p.decision === "rejected") return "已驳回";
    if (Date.parse(p.expiresAt) <= now) return "已到期";
    const project = projects.find((x) => x.id === p.projectId);
    if (!project || !project.members.some((m) => m.id === p.userId)) return "任职失效";
    if (project.updatedAt !== p.projectStamp || !p.keys.every((k) => project.shops.includes(k)))
      return "项目待复核";
    const role = roles.find((r) => r.id === p.roleId);
    if (!role || role.number !== p.number || role.updatedAt !== p.roleStamp) return "模板待复核";
    if (p.decision === "pending") {
      if (p.leaderRequest && project.leaderId !== p.actorId) return "负责人待复核";
      return "待审批";
    }
    return "试算中";
  };
  function compare(project, userId, roleId, keys, selected) {
    if (!project || !project.members.some((m) => m.id === userId))
      fail("请选择启用项目组的在职内部运营成员。");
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
  const rowsFor = (p) =>
    compare(
      projects.find((x) => x.id === p.projectId),
      p.userId,
      p.roleId,
      p.keys,
      p.actions,
    );
  const canReview = (p) => manager && p.actorId !== actorId && p.userId !== actorId && state(p) === "待审批";
  const canRevoke = (p) =>
    !p.revokedAt && p.decision !== "rejected" && (manager || (visible(p) && p.decision === "pending"));
  const snapshot = () => ({
    revision: revision(),
    manager,
    projects,
    roles,
    plans: plans.filter(visible).map((p) => {
      const status = state(p);
      return {
        ...p,
        status,
        canReview: canReview(p),
        canRevoke: canRevoke(p),
        rows: manager && ["待审批", "试算中"].includes(status) ? rowsFor(p) : [],
      };
    }),
  });
  if (manager && inboxOnly && !command)
    return {plans:plans.map(p=>({...p,status:state(p),canReview:canReview(p)}))};
  if (!command) return snapshot();
  if (command.revision !== revision()) fail("项目、人员或授权配置已变化，请刷新核对。", 409);
  const reason = typeof command.reason === "string" ? command.reason.trim() : "";
  if (!reason || reason.length > 200) fail("请填写 1 至 200 字的原因。");
  const at = new Date(now).toISOString();
  if (["approve", "reject"].includes(command.action)) {
    const p = plans.find((x) => x.id === command.id);
    if (!manager || !p || !canReview(p)) fail("仅其他用户管理员可审批有效申请，申请人和受益人须回避。", 403);
    if (command.action === "approve") {
      if (rowsFor(p).some((row) => row.blocked.length)) fail("模板或个人限制不允许，无法通过。");
      if (
        plans.some(
          (other) =>
            state(other) === "试算中" &&
            other.userId === p.userId &&
            other.keys.some((k) => p.keys.includes(k)),
        )
      )
        fail("已有重叠方案，请先核对。", 409);
    }
    Object.assign(p, {
      decision: command.action === "approve" ? "approved" : "rejected",
      reviewedBy: actor,
      reviewerId: actorId,
      reviewedAt: at,
      reviewReason: reason,
    });
  } else if (command.action === "revoke") {
    const p = plans.find((p) => p.id === command.id && !p.revokedAt);
    if (!p || !canRevoke(p)) fail("不可撤销该记录。", 403);
    Object.assign(p, { revokedAt: at, revokedBy: actor, revokedById: actorId, revocationReason: reason });
  } else {
    const { projectId, userId, roleId, expiresAt } = command;
    const project = projects.find((p) => p.id === projectId);
    if (!project || (!manager && userId === actorId)) fail("请选择负责项目中的其他成员。", 403);
    if (typeof expiresAt !== "string" || !(Date.parse(expiresAt) > now)) fail("截止时间必须晚于当前时间。");
    const rows = compare(project, userId, roleId, command.keys, command.actions);
    const keys = [...new Set(command.keys)],
      chosen = [...new Set(command.actions)];
    if (
      plans.some(
        (p) =>
          ["试算中", "待审批"].includes(state(p)) &&
          p.userId === userId &&
          p.keys.some((k) => keys.includes(k)),
      )
    )
      fail("同一成员在该店铺已有申请或试算方案，请先联系管理员核对。", 409);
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
    if (command.action === "preview") return { rows: manager ? rows : [], token };
    if (command.action !== "save" || command.token !== token) fail("请先预览最新方案。", 409);
    if (manager && rows.some((row) => row.blocked.length)) fail("存在模板或个人限制不允许的动作，请调整。");
    plans.unshift({
      ...record,
      id: randomUUID(),
      actor,
      actorId,
      leaderRequest: !manager,
      decision: "pending",
      at,
    });
  }
  mkdirSync(cacheDir, { recursive: true });
  const temp = path + "." + randomUUID();
  writeFileSync(temp, JSON.stringify(plans), { flag: "wx", mode: 0o600 });
  renameSync(temp, path);
  return snapshot();
}
