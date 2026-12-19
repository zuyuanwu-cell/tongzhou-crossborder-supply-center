import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { PERMISSION_CATALOG, hasPermission } from "./access-control.js";
import { publicUser } from "./user-auth.js";
import { resolveShopScope } from "./shop-directory.js";
import { permissionRisks, riskDirectory } from "./permission-risks.js";

const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const labels = new Map(PERMISSION_CATALOG.map((p) => [p.key, p.label]));
const list = (items = []) => items.map((k) => labels.get(k) || k).join("、") || "无";
const actions = { view: "查看", edit: "编辑", cost: "成本", profit: "利润" };
const describe = (a) => a.map((k) => actions[k]).join("、") || "无";
function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

export function permissionChanges(before, after) {
  const changes = [];
  for (const [label, first, last] of [
    ["实际功能", before.permissions, after.permissions],
    ["个人允许", before.permissionOverrides?.allow, after.permissionOverrides?.allow],
    ["个人禁止", before.permissionOverrides?.deny, after.permissionOverrides?.deny],
    ...["countries", "warehouseIds", "skus"].map((k, i) => [
      ["国家", "仓库", "SKU"][i],
      before.dataScopes?.[k],
      after.dataScopes?.[k],
    ]),
  ]) {
    const a = new Set(first || []),
      b = new Set(last || []);
    const added = [...b].filter((k) => !a.has(k)),
      removed = [...a].filter((k) => !b.has(k));
    if (added.length) changes.push(label + "新增 " + list(added));
    if (removed.length) changes.push(label + "移除 " + list(removed));
  }
  return changes.join("；") || "功能和个人配置未变";
}

function timeline({ cache, org, plans, logs = [] }, events) {
  const result = events.map((e) => ({
    at: e.at,
    actor: e.actor,
    source: "治理",
    target: e.target,
    action: e.status,
    detail: [e.note, ...e.checked].join(" · "),
  }));
  const push = (at, actor, source, target, action, detail) =>
    result.push({ at, actor, source, target, action, detail });
  for (const e of logs) {
    if (e.targetType !== "user" && e.targetType !== "user_role") continue;
    if (
      ![
        "创建用户",
        "调整用户角色",
        "更新用户权限",
        "停用用户",
        "启用用户",
        "删除用户",
        "首次初始化管理员",
        "创建角色",
        "更新角色",
        "回退角色",
        "删除角色",
      ].includes(e.action)
    )
      continue;
    const d = e.details || {};
    const text = [d.username, d.previousRoleId ? d.previousRoleId + " → " + d.roleId : d.roleId, d.changes]
      .filter(Boolean)
      .join(" · ");
    push(e.createdAt, e.actorName, "操作", e.targetName, e.action, text || "原日志未记录具体差异");
  }
  const prior = new Map();
  for (const r of cache.roleHistory || []) {
    const prev = prior.get(r.id);
    push(
      r.updatedAt,
      r.actor,
      "模板",
      r.name,
      "V" + r.number + (r.source ? " 回退自 V" + r.source : ""),
      prev ? permissionChanges(prev, r) : "初始权限 " + list(r.permissions),
    );
    prior.set(r.id, r);
  }
  for (const h of org.history) {
    const current = h.current,
      previous = h.previous;
    const changes = [];
    if (previous?.leaderId !== current.leaderId)
      changes.push("负责人 " + (previous?.leaderName || "无") + " → " + (current.leaderName || "无"));
    if (previous?.memberIds)
      for (const [a, b, label] of [
        [previous, current, "退出"],
        [current, previous, "加入"],
      ]) {
        const ids = a.memberIds.filter((id) => !b.memberIds.includes(id));
        if (ids.length)
          changes.push(
            label + " " + ids.map((id) => cache.users.find((u) => u.id === id)?.username || id).join("、"),
          );
      }
    push(
      h.at,
      h.actor,
      "组织",
      current.name,
      h.action,
      [h.subject, ...changes, h.reason].filter(Boolean).join(" · "),
    );
  }
  for (const p of plans) {
    const target = p.projectName + " · " + p.member;
    const details = describe(p.actions) + " · " + p.keys.join("、");
    push(p.at, p.actor, "项目", target, p.decision ? "提交申请" : "历史试算", details + " · " + p.reason);
    if (p.reviewedAt)
      push(
        p.reviewedAt,
        p.reviewedBy,
        "项目",
        target,
        p.decision === "approved" ? "通过试算" : "驳回",
        details + " · " + p.reviewReason,
      );
    if (p.revokedAt)
      push(
        p.revokedAt,
        p.revokedBy,
        "项目",
        target,
        p.decision === "pending" ? "撤回" : "撤销",
        details + " · " + p.revocationReason,
      );
  }
  return result.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

const checks = ["原项目与接任人", "店铺归属与团队继承", "角色、个人加权和数据范围", "未结申请与敏感方案"];
function handovers({ org, cache }) {
  const items = [];
  for (const e of org.history) {
    const prev = e.previous;
    if (!prev) continue;
    const removed = prev.memberIds.filter((id) => !e.current.memberIds.includes(id));
    if (prev.leaderId && prev.leaderId !== e.current.leaderId) removed.push(prev.leaderId);
    for (const userId of new Set(removed)) {
      const user = cache.users.find((u) => u.id === userId);
      const leader = userId === prev.leaderId;
      items.push({
        kind: "交接",
        title: e.action === "离职交接" ? e.action : leader ? "负责人交接" : "调岗或退出",
        userId,
        member: user?.username || e.subject || userId,
        project: e.current.name,
        keys: [],
        event: [e.nodeId, e.at],
        detail:
          e.at.slice(0, 10) +
          " · " +
          e.action +
          (leader ? " · 接任 " + (e.current.leaderName || "待指定") : ""),
        checks,
      });
    }
  }
  return items;
}

export function governance(ctx) {
  const { cacheDir, command, actor, now, brief, view, cache, org, plans } = ctx;
  const path = join(cacheDir, "permission-governance.json");
  let events = [];
  try {
    events = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(events) || events.some((e) => !e.id || !e.key || !Array.isArray(e.checked)))
      throw Error();
  } catch (e) {
    if (e.code !== "ENOENT") fail("治理记录读取失败，已停止写入。", 500);
  }
  if (view === "audit") return { entries: timeline(ctx, events) };
  if (view === "assessment") return assessment(ctx);
  const report = permissionRisks({ ...ctx, includeReminders: true });
  const latest = new Map(events.map((e) => [e.key, e]));
  const people = new Map(cache.users.map((u) => [u.id, u]));
  const related = new Map(plans.map((p) => [p.id, p]));
  const roles = new Map(cache.roles.map((r) => [r.id, r.updatedAt]));
  const evidence = new Map();
  const rows = [];
  for (const item of [...(report.items || []), ...(!brief ? handovers(ctx) : [])]) {
    if (item.kind === "审批") {
      rows.push(item);
      continue;
    }
    const u = people.get(item.userId);
    const p = related.get(item.planId);
    if (!evidence.has(item.userId))
      evidence.set(
        item.userId,
        digest([
          u?.status,
          u?.roleId,
          roles.get(u?.roleId),
          u?.permissionOverrides,
          u?.dataScopes,
          org.nodes.filter((n) => n.memberIds.includes(item.userId)).map((n) => [n.id, n.updatedAt]),
        ]),
      );
    const key = digest([
      item,
      evidence.get(item.userId),
      p?.roleStamp,
      p?.projectStamp,
      p?.reviewedAt,
      item.keys.map((k) => ctx.settings.shopAssignments?.[k]),
    ]);
    const last = latest.get(key);
    const sensitive = item.kind === "到期";
    const expired = last && now - Date.parse(last.at) >= 30 * 86400000;
    const status = expired && sensitive && last.status === "已复核" ? "待复核" : last?.status;
    const canHandle = !sensitive || ![p?.actorId, p?.userId].includes(actor.id);
    if (sensitive && status === "已复核") report.reminders--;
    rows.push({
      ...item,
      key,
      canHandle,
      status,
      version: last?.id || "",
      last: last && { at: last.at, actor: last.actor, note: last.note },
    });
  }
  if (brief) return { reminders: report.reminders };
  if (!command) return { ...report, items: rows };
  const item = rows.find((i) => i.key && i.key === command.key);
  if (!item || command.version !== item.version) fail("风险依据或处理状态已变化，请重新核查。", 409);
  if (!item.canHandle) fail("申请人和受益人不能确认敏感复核。", 403);
  const permitted =
    item.kind === "交接"
      ? ["交接完成", "待整改"]
      : item.kind === "到期"
        ? ["已复核", "待整改"]
        : ["已核实", "合理授权", "待整改"];
  if (!permitted.includes(command.status)) fail("请选择有效的处理结论。");
  const note = typeof command.note === "string" ? command.note.trim() : "";
  if (!note || note.length > 300) fail("请填写 1 至 300 字核查意见。");
  const checked = (item.checks || []).filter(
    (c) => Array.isArray(command.checked) && command.checked.includes(c),
  );
  if (command.status === "交接完成" && checked.length !== checks.length) fail("完成交接前请逐项确认。");
  const event = {
    id: randomUUID(),
    key: item.key,
    at: new Date(now).toISOString(),
    actor: actor.username || actor.id,
    actorId: actor.id,
    target: [item.title, item.member, item.project, ...item.keys].filter(Boolean).join(" · "),
    status: command.status,
    note,
    checked,
  };
  events.push(event);
  mkdirSync(cacheDir, { recursive: true });
  const temp = path + "." + randomUUID();
  writeFileSync(temp, JSON.stringify(events), { flag: "wx", mode: 0o600 });
  renameSync(temp, path);
  return { ok: true };
}

function assessment({ cache, settings, plans, daily, now }) {
  const { shops, shopAssignments, candidates } = riskDirectory(settings);
  const allKeys = Object.keys(shopAssignments);
  const active = plans.filter((p) => p.status === "试算中");
  const byUser = new Map();
  for (const p of active) {
    if (!byUser.has(p.userId)) byUser.set(p.userId, new Map());
    const index = byUser.get(p.userId);
    for (const row of p.rows) index.set(row.key, index.has(row.key) ? null : row);
  }
  const entries = [];
  let people = 0,
    compared = 0,
    same = 0;
  for (const raw of cache.users) {
    if (raw.role !== "direct" || raw.status !== "active") continue;
    people++;
    const user = publicUser(raw, cache.roles);
    const access = daily({ user, role: user.role });
    const existing = Object.keys(actions).filter((a) => access[a]);
    const trials = byUser.get(user.id);
    if (!trials && !existing.length) continue;
    const { visibleShopKeys } = resolveShopScope({
      user,
      directory: candidates(user),
      canManageAll: hasPermission(user, "performance_manage"),
    });
    const keys = new Set([...(existing.length ? visibleShopKeys || allKeys : []), ...(trials?.keys() || [])]);
    const groups = new Map();
    for (const key of keys) {
      compared++;
      const old = !visibleShopKeys || visibleShopKeys.has(key) ? existing : [];
      const row = trials?.get(key);
      const added = row?.planned.filter((k) => !old.includes(k)) || [];
      const lost = old.filter((k) => !row?.planned.includes(k));
      const action =
        row === null
          ? "重复覆盖"
          : !row
            ? "无试算覆盖"
            : row.blocked.length
              ? "动作受限"
              : added.length && lost.length
                ? "增减并存"
                : added.length
                  ? "拟新增"
                  : lost.length
                    ? "未覆盖"
                    : "一致";
      if (action === "一致") same++;
      const detail =
        "现有 " +
        describe(old) +
        " · 试算 " +
        (row ? describe(row.planned) : "未确定") +
        (row?.blocked.length ? " · 受限 " + describe(row.blocked) : "");
      const id = action + detail;
      if (!groups.has(id))
        groups.set(id, {
          source: "评估",
          actor: user.username,
          target: user.displayName,
          action,
          detail,
          keys: [],
        });
      groups.get(id).keys.push(key);
    }
    entries.push(...groups.values());
  }
  return { entries, people, compared, same, shops: shops.length, at: new Date(now).toISOString() };
}
