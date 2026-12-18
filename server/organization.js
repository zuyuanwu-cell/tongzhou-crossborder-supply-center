import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";

function reject(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

// The reporting directory still owns access. These references only identify
// source records for a human to review, never grant membership or permissions.
function sources(settings, teams) {
  const groups = new Map();
  function add(name) {
    if (!groups.has(name))
      groups.set(name, {
        key: "shop:" + name,
        name,
        type: "shop",
        shops: 0,
        leaders: [],
        members: [],
      });
    return groups.get(name);
  }
  for (const name of settings.projectGroups) add(name);
  for (const shop of Object.values(settings.shopAssignments)) {
    if (shop.projectGroup) add(shop.projectGroup).shops++;
  }
  for (const team of settings.projectGroupTeams) {
    const group = add(team.name);
    group.leaders = team.leaderIds;
    group.members = team.memberIds;
  }
  return [
    ...groups.values(),
    ...teams.map((team) => ({
      key: "wecom:" + team.id,
      name: team.name,
      type: "wecom",
      enabled: team.enabled,
      shops: 0,
      leaders: [],
      members: [],
    })),
  ];
}

function read(path) {
  try {
    const state = JSON.parse(readFileSync(path, "utf8"));
    if (state.schema !== 1 || !Array.isArray(state.nodes) || !Array.isArray(state.history)) throw Error();
    return state;
  } catch (error) {
    if (error.code === "ENOENT") return { schema: 1, nodes: [], history: [] };
    reject("组织档案读取失败，已停止保存，请检查备份。", 500);
  }
}

export function organization({ cacheDir, users, settings, teams, actor, command }) {
  const path = join(cacheDir, "organization.json");
  const state = read(path);
  const people = users
    .filter((u) => ["admin", "direct"].includes(u.role) && u.status !== "disabled")
    .map(({ id, username, displayName }) => ({ id, username, displayName }));
  const active = new Map(people.map((person) => [person.id, person]));
  const directory = sources(settings, teams);
  const nodes = state.nodes;
  const status = (node) =>
    node.status === "active" && node.kind === "project" && !active.has(node.leaderId) ? "vacant" : node.status;
  const version = () =>
    createHash("sha256")
      .update(JSON.stringify([nodes, people, directory]))
      .digest("hex");
  const snapshot = () => ({
    ok: true,
    version: version(),
    people,
    sources: directory,
    nodes: nodes.map((node) => ({ ...node, status: status(node) })),
    history: state.history.slice(0, 200),
  });
  if (command === undefined) return snapshot();
  if (command?.version !== version()) reject("组织、账号或来源已变化，请取消编辑并刷新后重新核对。", 409);
  const { id, name, kind, parentId, leaderId, memberIds, deputyIds, sourceKeys } = command;
  const previous = nodes.find((node) => node.id === id);
  if (id !== "" && !previous) reject("组织节点不存在。", 404);
  if (!["department", "project"].includes(kind) || (previous && kind !== previous.kind)) reject("节点类型无效。");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80) reject("请输入 1 到 80 字的名称。");
  if (!["active", "draft", "archived"].includes(command.status)) reject("状态无效。");
  if (kind === "department" && command.status === "draft") reject("部门不能保存为草稿。");
  if (!previous && command.status === "archived") reject("不能直接新建归档节点。");
  if (command.status === "archived" && nodes.some((n) => n.parentId === id && n.status !== "archived")) {
    reject("请先转移或归档下属节点。");
  }
  if (
    nodes.some((n) => n.id !== id && n.parentId === parentId && n.name.toLowerCase() === name.trim().toLowerCase())
  ) {
    reject("同一上级下已有同名节点，请检查已归档记录。", 409);
  }
  if (typeof parentId !== "string" || (kind === "project" && !parentId)) reject("请选择归属部门。");
  const visited = new Set([id]);
  for (let cursor = parentId; cursor; ) {
    if (visited.has(cursor)) reject("不能将部门移动到自己或下属部门。");
    visited.add(cursor);
    const parent = nodes.find((n) => n.id === cursor);
    if (!parent || parent.kind !== "department" || parent.status !== "active") reject("上级必须是启用中的部门。");
    cursor = parent.parentId;
  }
  if (
    ![sourceKeys, memberIds, deputyIds].every(
      (arr) => Array.isArray(arr) && arr.every((v) => typeof v === "string" && v),
    )
  ) {
    reject("成员或关联来源格式无效。");
  }
  if (typeof leaderId !== "string" || (kind === "department" && (deputyIds.length || sourceKeys.length))) {
    reject("请核对负责人或项目组配置。");
  }
  if (kind === "project" && command.status === "active" && !leaderId) reject("启用项目组前必须指定一名主负责人。");
  if (deputyIds.includes(leaderId)) reject("主负责人不能同时担任副负责人。");
  const members = [...new Set([...memberIds, ...deputyIds, ...(leaderId ? [leaderId] : [])])];
  if (members.some((key) => !active.has(key))) reject("成员及负责人必须是启用中的内部账号。");
  if (kind === "department" && command.status === "active") {
    const conflict = nodes.find(
      (n) =>
        n.id !== id &&
        n.kind === "department" &&
        n.status === "active" &&
        n.memberIds.some((key) => members.includes(key)),
    );
    if (conflict) reject("成员已有主部门「" + conflict.name + "」，请先核对归属。", 409);
  }
  for (const key of sourceKeys) {
    if (!directory.some((s) => s.key === key) && !previous?.sourceKeys.includes(key)) reject("关联来源已失效。");
    if (nodes.some((n) => n.id !== id && n.sourceKeys.includes(key))) reject("该来源已关联其他项目组。", 409);
  }
  const now = new Date().toISOString();
  const label = (person) => [person?.displayName, person?.username].filter(Boolean).join(" · ");
  const node = {
    id: previous?.id || randomUUID(),
    kind,
    name: name.trim(),
    parentId,
    status: command.status,
    leaderId,
    leaderName: label(active.get(leaderId)),
    memberIds: members,
    deputyIds: [...new Set(deputyIds)],
    sourceKeys: [...new Set(sourceKeys)],
    updatedAt: now,
  };
  const transfer = previous?.leaderId && previous.leaderId !== leaderId;
  const reason = typeof command.reason === "string" ? command.reason.trim() : "";
  if (reason.length > 300 || ((transfer || (previous && previous.status !== node.status)) && !reason)) {
    reject("更换负责人或切换状态请填写原因，最多 300 字。");
  }
  const action = !previous
    ? "新建"
    : transfer
      ? "负责人变更"
      : node.status !== previous.status
        ? { active: "启用", draft: "转为草稿", archived: "归档" }[node.status]
        : "更新";
  if (previous) nodes[nodes.indexOf(previous)] = node;
  else nodes.push(node);
  const event = {
    nodeId: node.id,
    action,
    reason,
    at: now,
    actorId: actor.id,
    actor: label(actor),
    previous: previous || null,
    current: node,
  };
  state.history.unshift(event);
  // One synchronous read/check/rename per command in the single API process.
  // Persist the appointment and the history as a unit, never update users or teams.
  mkdirSync(cacheDir, { recursive: true });
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, JSON.stringify(state), { flag: "wx", mode: 0o600 });
    renameSync(temp, path);
  } catch {
    try {
      unlinkSync(temp);
    } catch {
      /* no temporary file */
    }
    reject("组织档案保存失败，请检查磁盘及目录权限。", 500);
  }
  return { ...snapshot(), savedId: node.id };
}
