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
  // Existing departments use "" as the parent for the original company.
  // Keep that wire format and keep companies out of assignable memberships.
  const roots = state.roots ?? [{ id: "default", name: "同舟供应链" }];
  if (!Array.isArray(roots) || !roots.some((root) => root.id === "default")) {
    reject("一级组织档案读取失败，请检查备份。", 500);
  }
  const status = (node) =>
    node.status === "active" && node.kind === "project" && !active.has(node.leaderId) ? "vacant" : node.status;
  const version = () =>
    createHash("sha256")
      .update(JSON.stringify([roots, nodes, people, directory]))
      .digest("hex");
  const snapshot = () => ({
    ok: true,
    version: version(),
    roots,
    people,
    sources: directory,
    nodes: nodes.map((node) => ({ ...node, status: status(node) })),
    history: state.history.slice(0, 200),
  });
  if (command === undefined) return snapshot();
  if (command?.version !== version()) reject("组织、账号或来源已变化，请取消编辑并刷新后重新核对。", 409);
  const label = (person) => [person?.displayName, person?.username].filter(Boolean).join(" · ");
  let events;
  if (command.operation === "saveRoot") {
    events = [editRoot(roots, command, actor, label)];
    state.roots = roots;
  } else if (["transfer", "offboard"].includes(command.operation)) {
    events = changeAssignments(nodes, users, active, command, actor, label);
  } else {
    events = [editNode(nodes, roots, active, directory, command, actor, label)];
  }
  state.history.unshift(...events);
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
  return { ...snapshot(), savedId: events[0].nodeId, changedIds: events.map((e) => e.nodeId) };
}

function editRoot(roots, command, actor, label) {
  const { id, name } = command;
  const previous = roots.find((root) => root.id === id);
  if (id !== "" && !previous) reject("一级组织不存在。", 404);
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80) reject("请输入 1 到 80 字的一级组织名称。");
  if (roots.some((root) => root.id !== id && root.name.toLowerCase() === name.trim().toLowerCase())) {
    reject("已有同名一级组织。", 409);
  }
  const now = new Date().toISOString();
  const current = { id: previous?.id || randomUUID(), name: name.trim(), updatedAt: now };
  if (previous) roots[roots.indexOf(previous)] = current;
  else roots.push(current);
  return {
    nodeId: current.id, action: previous ? "修改一级组织" : "新建一级组织", at: now,
    actorId: actor.id, actor: label(actor), previous: previous || null, current, reason: "",
  };
}

function editNode(nodes, roots, active, directory, command, actor, label) {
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
    if (roots.some((root) => root.id !== "default" && root.id === cursor)) {
      if (kind === "project" && cursor === parentId) reject("项目组必须归属部门。");
      break;
    }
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
  return event;
}

// Change only the subject's memberships and explicitly named successors.
// Build the whole batch before the single atomic write, including its audit trail.
function changeAssignments(nodes, users, active, command, actor, label) {
  const { userId, operation, addIds, removeIds, successors } = command;
  const leaving = operation === "offboard";
  const user = users.find((u) => u.id === userId);
  const reason = typeof command.reason === "string" ? command.reason.trim() : "";
  if (!user || (!leaving && !active.has(userId))) reject("仅启用中的内部账号可调岗。");
  if (!reason || reason.length > 300) reject("请填写 1 到 300 字的变更原因。");
  if (
    ![addIds, removeIds].every((a) => Array.isArray(a) && a.every((id) => typeof id === "string")) ||
    !successors ||
    typeof successors !== "object" ||
    Array.isArray(successors)
  )
    reject("请核对任职变更。");
  const add = new Set(addIds),
    remove = new Set(removeIds);
  const index = new Map(nodes.map((n) => [n.id, n]));
  if (leaving && (add.size || remove.size)) reject("离职交接由系统核对全部任职。");
  if (leaving) {
    for (const n of nodes) if (n.status !== "archived" && n.memberIds.includes(userId)) remove.add(n.id);
  }
  for (const id of add) {
    const n = index.get(id);
    if (
      !n ||
      n.status !== "active" ||
      n.memberIds.includes(userId) ||
      (n.kind === "project" && !active.has(n.leaderId))
    )
      reject("只能加入启用中的部门或项目组。");
  }
  for (const id of remove) {
    const n = index.get(id);
    if (!n || n.status === "archived" || !n.memberIds.includes(userId)) reject("原任职已变化，请重新核对。");
  }
  if (Object.keys(successors).some((id) => !remove.has(id) || index.get(id).leaderId !== userId))
    reject("仅可交接本人退出的负责岗位。");
  const events = [];
  const now = new Date().toISOString();
  for (const id of [...remove, ...add]) {
    const previous = index.get(id);
    const current = { ...previous, updatedAt: now };
    if (remove.has(id)) {
      current.memberIds = previous.memberIds.filter((x) => x !== userId);
      current.deputyIds = previous.deputyIds.filter((x) => x !== userId);
      if (previous.leaderId === userId) {
        const successor = successors[id];
        if (!active.has(successor) || successor === userId)
          reject("请为「" + previous.name + "」指定有效接任人。");
        current.leaderId = successor;
        current.leaderName = label(active.get(successor));
        current.deputyIds = current.deputyIds.filter((x) => x !== successor);
        if (!current.memberIds.includes(successor)) current.memberIds.push(successor);
      }
    } else current.memberIds = [...previous.memberIds, userId];
    events.push({
      nodeId: id,
      action: leaving ? "离职交接" : add.has(id) ? "调岗加入" : "调岗退出",
      subjectId: userId,
      subject: label(user),
      reason,
      at: now,
      actorId: actor.id,
      actor: label(actor),
      previous,
      current,
    });
  }
  if (!events.length) reject("没有需要变更的任职。");
  for (const event of events) nodes[nodes.indexOf(event.previous)] = event.current;
  const assigned = new Set();
  for (const n of nodes) {
    if (n.kind !== "department" || n.status !== "active") continue;
    for (const id of n.memberIds) {
      if (assigned.has(id)) reject("人员或接任人已有其他主部门，请核对。", 409);
      assigned.add(id);
    }
  }
  return events;
}
