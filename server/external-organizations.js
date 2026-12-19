import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { PERMISSION_KEYS, normalizeDataScopes, hasPermission } from "./access-control.js";

export const externalAccount = (user) => ["warehouse", "distributor"].includes(user?.role);
const fail = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};
function field(value, max = 100) {
  if (typeof value !== "string" || value.trim().length > max) fail("请检查名称、说明或联系方式的长度。");
  return value.trim();
}
function list(value) {
  if (!Array.isArray(value) || value.length > 2000) fail("请检查成员或范围列表。");
  return [...new Set(value.map((v) => field(v, 160)).filter(Boolean))];
}
function day(ms) {
  return new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
}
function date(value) {
  if (!value) return "";
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    day(Date.parse(value)) !== value
  )
    fail("日期无效。");
  return value;
}
function state(org, today) {
  if (org.suspended) return "已冻结";
  if (org.end && org.end < today) return "已到期";
  if (org.start && org.start > today) return "未生效";
  return "合作中";
}
function intersect(user, org) {
  const scopes = normalizeDataScopes(user.dataScopes);
  for (const key of ["warehouseIds", "countries", "skus"]) {
    const allowed = org.scopes[key];
    if (!allowed.length) continue;
    scopes[key] = scopes[key].length ? scopes[key].filter((v) => allowed.includes(v)) : allowed;
    if (!scopes[key].length) return null; // An empty list otherwise means unrestricted.
  }
  return scopes;
}

export function externalOrganizations(cacheDir, now = Date.now) {
  const path = join(cacheDir, "external-organizations.json");
  let data;
  try {
    data = existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : { revision: 0, orgs: [], events: [], revoked: {} };
    const ids = new Set();
    if (
      !Array.isArray(data.orgs) ||
      !Array.isArray(data.events) ||
      !Number.isSafeInteger(data.revision) ||
      !data.revoked
    )
      throw Error();
    for (const org of data.orgs) {
      if (
        !org.id ||
        !org.scopes ||
        !Array.isArray(org.denied) ||
        !Array.isArray(org.frozen) ||
        !Array.isArray(org.members)
      )
        throw Error();
      for (const key of ["warehouseIds", "countries", "skus"]) list(org.scopes[key]);
      list(org.shopKeys ?? []);
      list(org.projectGroups ?? []);
      date(org.start);
      date(org.end);
      for (const id of org.members) {
        if (ids.has(id)) throw Error();
        ids.add(id);
      }
    }
  } catch {
    data = null;
  }
  const find = (id) => data?.orgs.find((o) => o.members.includes(id));
  function access(user, issuedAt) {
    if (!user) return null;
    if (!data) return externalAccount(user) ? null : user;
    if (issuedAt !== undefined && Object.hasOwn(data.revoked, user.id) && data.revoked[user.id] >= issuedAt)
      return null;
    const org = find(user.id);
    if (!org) return user;
    if (user.role !== org.role || state(org, day(now())) !== "合作中" || org.frozen.includes(user.id))
      return null;
    const dataScopes = intersect(user, org);
    if (!dataScopes) return null;
    const overrides = user.permissionOverrides || {};
    return {
      ...user,
      dataScopes,
      permissionOverrides: {
        allow: (overrides.allow || []).filter((k) => !org.denied.includes(k)),
        deny: [...new Set([...(overrides.deny || []), ...org.denied])],
      },
      externalOrg: {
        name: org.name,
        leader: org.leader === user.id,
        end: org.end,
        shopKeys: org.shopKeys || [],
        projectGroups: org.projectGroups || [],
      },
    };
  }
  function run(auth, users, warehouses, command, directory = {}) {
    if (!data) fail("外部组织配置异常，请管理员核对备份。", 503);
    const actor = auth?.user?.id === "legacy-internal" ? "system" : auth?.user?.id;
    const admin = auth?.role === "admin" && hasPermission(auth, "users");
    const own = find(actor);
    if (!actor || (!admin && (!own || own.leader !== actor || !access(auth.user))))
      fail("没有外部组织管理权限。", 403);
    const time = now(),
      today = day(time);
    const accounts = new Map(users.map((u) => [u.id, u]));
    if (command !== undefined) {
      if (!command || command.revision !== data.revision) fail("资料已更新，请刷新后重试。", 409);
      const { action, id, member } = command;
      const old = data.orgs.find((o) => o.id === id);
      if (!admin && (action !== "freezeMember" || old !== own || actor === member))
        fail("负责人只能冻结本组织其他成员。", 403);
      const reason = field(command.reason, 300);
      if (!reason) fail("请填写操作原因。");
      if (!old && (id || action !== "save")) fail("组织不存在。", 404);
      const org = old
        ? structuredClone(old)
        : { id: randomUUID(), members: [], frozen: [], suspended: false, pending: null };
      const locked = old && ["已到期", "已冻结"].includes(state(old, today));
      let revoked = [];
      if (action === "save") {
        if (locked || org.pending) fail("请先完成恢复审核。", 409);
        const d = command.draft;
        if (!externalAccount(d) || (old && old.role !== d.role)) fail("组织账号类型无效。");
        const members = list(d.members);
        if (org.frozen.some((m) => !members.includes(m))) fail("冻结成员需先单独解冻才能解除关联。");
        for (const m of members) {
          if (accounts.get(m)?.role !== d.role) fail("成员账号类型不匹配。");
          if (find(m) && find(m) !== old) fail("同一账号只能关联一个外部组织。", 409);
          if (!org.members.includes(m) && accounts.get(m).status === "disabled")
            fail("不能新关联已停用账号。");
        }
        const leader = field(d.leader || ""),
          owner = field(d.owner || "");
        if (
          members.length &&
          (!members.includes(leader) ||
            accounts.get(leader)?.status === "disabled" ||
            org.frozen.includes(leader))
        )
          fail("请选择有效的外部负责人。");
        if (
          !["admin", "direct"].includes(accounts.get(owner)?.role) ||
          accounts.get(owner).status === "disabled"
        )
          fail("请选择在职的内部对接人。");
        const start = date(d.start),
          end = date(d.end);
        if (end && ((start && end < start) || end < today)) fail("截止日不能早于今天或生效日。");
        const scopes = normalizeDataScopes({
          countries: list(d.countries),
          skus: list(d.skus),
          warehouseIds: list(d.warehouseIds),
        });
        if (scopes.warehouseIds.some((k) => !warehouses.some((w) => w.id === k))) fail("请选择有效仓库。");
        const shopKeys = list(d.shopKeys === undefined ? org.shopKeys || [] : d.shopKeys);
        const projectGroups = list(d.projectGroups === undefined ? org.projectGroups || [] : d.projectGroups);
        const shops = new Map((directory.shops || []).map((shop) => [shop.key, shop]));
        for (const key of shopKeys) {
          const shop = shops.get(key);
          if (!shop || (projectGroups.length && !projectGroups.includes(shop.projectGroup)))
            fail("店铺已失效或不属于所选项目组，请核对授权范围。");
        }
        if (projectGroups.some((group) => !directory.projectGroups?.includes(group)))
          fail("项目组已失效，请核对授权范围。");
        const denied = list(d.denied);
        if (denied.some((k) => !PERMISSION_KEYS.includes(k))) fail("权限项无效。");
        const name = field(d.name);
        if (!name || data.orgs.some((o) => o !== old && o.name === name)) fail("请填写不重复的组织名称。");
        if (!["仓储服务商", "分销商", "供应商", "物流服务商", "其他伙伴"].includes(d.kind))
          fail("请选择合作类型。");
        Object.assign(org, {
          name,
          role: d.role,
          kind: d.kind,
          contact: field(d.contact || "", 180),
          note: field(d.note || "", 500),
          start,
          end,
          leader: members.length ? leader : "",
          owner,
          members,
          denied,
          shopKeys,
          projectGroups,
          scopes,
        });
        if (members.some((m) => !intersect(accounts.get(m), org)))
          fail("组织与成员的数据范围没有交集，请核对后再保存。");
        if (start > today) revoked = members;
      } else if (action === "suspend") {
        if (org.suspended) fail("已冻结。", 409);
        org.suspended = true;
        org.pending = null;
        revoked = org.members;
      } else if (action === "request") {
        if (!locked || org.pending) fail("当前状态不能申请恢复。", 409);
        const end = date(command.end);
        if (!end || end < today || end < org.start) fail("请提供新的有效截止日。");
        org.pending = { actor, end, reason };
      } else if (["approve", "reject"].includes(action)) {
        if (!org.pending || org.pending.actor === actor) fail("须由另一位管理员审核。", 403);
        if (action === "approve") {
          if (org.pending.end < today) fail("申请已过期，请驳回后重新申请。");
          org.end = org.pending.end;
          org.suspended = false;
          revoked = org.members;
        }
        org.pending = null;
      } else if (["freezeMember", "unfreezeMember"].includes(action)) {
        if (!org.members.includes(member) || member === org.leader) fail("请先交接负责人或检查成员。");
        const freeze = action === "freezeMember";
        if (org.frozen.includes(member) === freeze) fail("成员状态已变化。", 409);
        org.frozen = freeze ? [...org.frozen, member] : org.frozen.filter((v) => v !== member);
        revoked = [member];
      } else fail("未知操作。");
      const event = {
        action,
        orgId: org.id,
        name: org.name,
        actor,
        by: auth.user.username,
        at: new Date(time).toISOString(),
        reason,
        member: action.endsWith("Member") ? member : "",
        before: old || null,
        after: org,
      };
      const next = {
        revision: data.revision + 1,
        orgs: [org, ...data.orgs.filter((o) => o !== old)],
        events: [event, ...data.events],
        revoked: { ...data.revoked },
      };
      for (const m of revoked) next.revoked[m] = time;
      mkdirSync(cacheDir, { recursive: true });
      const tmp = path + "." + randomUUID();
      writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
      renameSync(tmp, path);
      data = next;
    }
    const visible = admin ? data.orgs : [find(actor)];
    const orgs = visible.map((o) => ({
      ...(admin
        ? o
        : { id: o.id, name: o.name, leader: o.leader, members: o.members, frozen: o.frozen, end: o.end }),
      state: state(o, today),
      days: o.end ? (Date.parse(o.end) - Date.parse(today)) / 86400000 : null,
    }));
    const people = users
      .filter((u) => admin || orgs[0].members.includes(u.id))
      .map((u) => ({
        id: u.id,
        label: u.displayName || u.username,
        username: u.username,
        role: u.role,
        disabled: u.status === "disabled",
        blocked: !access(u),
        orgId: find(u.id)?.id || "",
      }));
    return {
      ok: true,
      actor,
      admin,
      revision: data.revision,
      today,
      orgs,
      people,
      events: admin ? data.events.slice(0, 100) : [],
      projectGroups: admin ? directory.projectGroups || [] : [],
      shops: admin
        ? (directory.shops || []).map(({ key, displayName, country, platform, projectGroup }) => ({
            key,
            displayName,
            country,
            platform,
            projectGroup,
          }))
        : [],
      warehouses: admin ? warehouses.map(({ id, name }) => ({ id, name })) : [],
    };
  }
  function summary(user) {
    if (!data && externalAccount(user)) return "外部组织配置异常，访问已暂停";
    const org = find(user.id);
    if (!org) return undefined;
    let status = state(org, day(now()));
    if (org.frozen.includes(user.id)) status = "成员已冻结";
    else if (status === "合作中" && !access(user)) status = "范围冲突";
    return org.name + " · " + status;
  }
  return { access, run, summary, linked: (id) => !!find(id), available: () => !!data };
}
