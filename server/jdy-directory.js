import { randomUUID, createHash } from "node:crypto";
import { readFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
const string = (value) => (typeof value === "string" ? value.trim() : "");

export function directoryConfig(env = process.env) {
  const {
    JDY_DIRECTORY_DEPT: dept,
    JDY_STAFF_APP: app,
    JDY_STAFF_ENTRY: entry,
    JDY_STAFF_USERNAME: username,
    JDY_STAFF_STATUS: status,
  } = env;
  const host = (env.JIANYUN_API_HOST || "https://api.jiandaoyun.com").replace(/\/+$/, "");
  const key = env.JDY_DIRECTORY_KEY || env.JIANYUN_API_KEY;
  const configured = Boolean(key && /^\d+$/.test(dept || "") && Number.isSafeInteger(Number(dept)));
  const staff = Boolean(app && entry && username && status && username !== status);
  const source = createHash("sha256")
    .update(JSON.stringify([host, dept, app, entry, username, status]))
    .digest("hex");
  return {
    host,
    directorySource: createHash("sha256")
      .update(JSON.stringify([host, dept]))
      .digest("hex"),
    key,
    configured,
    staff,
    source,
    dept: Number(dept),
    app,
    entry,
    username,
    status,
    auto: staff && env.JDY_AUTO_LOCK === "true",
  };
}

// Directory membership alone never establishes employment termination.
export async function readDirectory(c, request = fetch) {
  const signal = AbortSignal.timeout(45000);
  async function post(path, body) {
    const response = await request(c.host + "/api/v5/" + path, {
      method: "POST",
      redirect: "error",
      signal,
      headers: { Authorization: "Bearer " + c.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (result.code != null && result.code !== 0) throw Error();
    return result;
  }
  const { users } = await post("corp/department/user/list", { dept_no: c.dept, has_child: true });
  if (!Array.isArray(users) || !users.length) throw Error();
  const members = new Map();
  for (const u of users) {
    const id = string(u.username);
    if (!id || members.has(id)) throw Error();
    const department = Array.isArray(u.departments)
      ? u.departments
          .map((d) => (typeof d === "object" ? d?.name || d?.dept_no : d))
          .filter((d) => typeof d === "string" || Number.isInteger(d))
          .join("、")
      : "";
    members.set(id, { id, name: string(u.name), department, enabled: u.status === 1 || u.status === undefined });
  }
  const records = new Map();
  if (c.staff) {
    let cursor = "";
    const seen = new Set();
    for (let page = 0; ; page++) {
      if (page >= 100) throw Error();
      const { data } = await post("app/entry/data/list", {
        app_id: c.app,
        entry_id: c.entry,
        limit: 100,
        ...(cursor ? { data_id: cursor } : {}),
      });
      if (!Array.isArray(data) || data.length > 100) throw Error();
      for (const row of data) {
        const id = string(row[c.username]?.username ?? row[c.username]);
        const rowId = string(row._id || row.data_id);
        if (!rowId || seen.has(rowId)) throw Error();
        seen.add(rowId);
        if (!id) continue;
        const value = string(row[c.status]);
        records.set(id, records.has(id) ? null : { rowId, value });
        if (!members.has(id)) members.set(id, { id, name: "", department: "", enabled: false });
      }
      if (data.length < 100) break;
      cursor = data.at(-1)._id || data.at(-1).data_id;
    }
  }
  return [...members.values()].map((m) => {
    const record = records.get(m.id);
    const state =
      record?.value === "离职"
        ? "left"
        : !m.enabled
          ? "unknown"
          : !c.staff
            ? "listed"
            : record?.value === "在职"
              ? "active"
              : "unknown";
    return { ...m, state, rowId: record?.rowId || "" };
  });
}

export function createDirectory({
  cacheDir,
  users,
  commitUsers,
  config = directoryConfig(),
  read = readDirectory,
}) {
  const path = join(cacheDir, "jdy-directory.json");
  let state = { revision: "", members: [], bindings: [], events: [], syncedAt: "", error: "" };
  let broken = false,
    busy = false;
  try {
    const saved = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(saved.bindings) || !Array.isArray(saved.members) || !Array.isArray(saved.events))
      throw Error();
    state = saved;
  } catch (e) {
    broken = e.code !== "ENOENT";
  }
  // Adding a staff form to a directory-only preview requires a new sync and explicit re-binding.
  if (
    !broken &&
    state.source &&
    state.source !== config.source &&
    state.directorySource === config.directorySource &&
    !state.staff &&
    config.staff
  ) {
    state = { ...state, source: config.source, syncedAt: "", members: [], revision: randomUUID() };
  }
  const valid = () => !broken && (!state.source || config.source === state.source);
  const fresh = () => !state.error && Date.now() - Date.parse(state.syncedAt) < 30 * 60 * 1000;
  function persist(next) {
    const value = {
      ...next,
      revision: randomUUID(),
      source: config.source,
      directorySource: config.directorySource,
      staff: config.staff,
    };
    mkdirSync(cacheDir, { recursive: true });
    const temp = path + "." + value.revision;
    writeFileSync(temp, JSON.stringify(value), { mode: 0o600, flag: "wx" });
    renameSync(temp, path);
    state = value;
  }
  function snapshot() {
    if (!valid()) fail("绑定档案损坏或数据源已变更，请先核对配置和备份。", 409);
    const accounts = new Map(users().map((u) => [u.id, u]));
    const index = new Map(state.members.map((m) => [m.id, m]));
    const bindings = state.bindings.map((b) => {
      const m = index.get(b.memberId),
        u = accounts.get(b.userId);
      const mismatch = b.rowId && m?.rowId !== b.rowId;
      const status = !u || !m || mismatch || (config.staff && !b.rowId) ? "unknown" : m.state;
      const candidate = Boolean(
        status === "left" && b.rowId && u?.role === "direct" && u.status !== "disabled" && fresh(),
      );
      return {
        ...b,
        status,
        candidate,
        locked: Boolean(u?.jdyLocked),
        changed: Boolean(m && b.department !== m.department),
      };
    });
    return {
      ...state,
      bindings,
      configured: config.configured,
      staff: config.staff,
      auto: config.auto,
      fresh: fresh(),
      busy,
    };
  }
  function event(actor, action, b) {
    return { actor, action, userId: b.userId, memberId: b.memberId, at: new Date().toISOString() };
  }
  async function run(command, actor) {
    if (!command) return snapshot();
    if (!valid() || busy) fail("同步进行中或配置异常，请稍后刷新。", 409);
    if (!config.configured) fail("请配置简道云目录密钥及部门编号。");
    if (command.action === "sync") {
      busy = true;
      try {
        let members;
        try {
          members = await read(config);
        } catch {
          persist({ ...state, error: "读取失败，请检查简道云授权、部门范围及员工档案字段。已保留上次结果。" });
          return snapshot();
        }
        persist({ ...state, members, syncedAt: new Date().toISOString(), error: "" });
        const locks = snapshot().bindings.filter((b) => b.candidate && b.auto && config.auto);
        if (locks.length) {
          commitUsers(
            locks.map((b) => b.userId),
            true,
          );
          persist({ ...state, events: [...locks.map((b) => event(actor, "自动锁定", b)), ...state.events] });
        }
      } finally {
        busy = false;
      }
      return snapshot();
    }
    if (command.revision !== state.revision) fail("绑定或成员信息已更新，请刷新。", 409);
    const u = users().find((u) => u.id === command.userId);
    const b = state.bindings.find((b) => b.userId === command.userId);
    const m = state.members.find((m) => m.id === command.memberId);
    let bindings = state.bindings.filter((x) => x !== b);
    let action;
    if (command.action === "pause") {
      if (!b || !b.auto) fail("未开启自动锁定。");
      bindings.push({ ...b, auto: false });
      action = "暂停离职自动锁定";
    } else if (command.action === "unlink") {
      if (!b || u?.jdyLocked) fail("请先核对账号状态。");
      action = "解除绑定";
    } else if (command.action === "bind") {
      if (
        !fresh() ||
        !u ||
        !["admin", "direct"].includes(u.role) ||
        !m ||
        !["active", "listed"].includes(m.state) ||
        u.jdyLocked
      )
        fail("请先同步并选择有效内部成员。");
      if ((b && b.memberId !== m.id) || bindings.some((x) => x.memberId === m.id))
        fail("成员或账号已绑定，请先核对。", 409);
      const auto = command.auto === true;
      if (auto && (!m.rowId || u.role !== "direct" || u.status === "disabled"))
        fail("自动锁定仅适用于已核实在职的直营账号。");
      bindings.push({ userId: u.id, memberId: m.id, department: m.department, rowId: m.rowId, auto });
      action = auto ? "绑定并授权离职锁定" : "绑定并仅预览";
    } else if (command.action === "unlock") {
      if (
        !u?.jdyLocked ||
        !b ||
        !fresh() ||
        snapshot().bindings.find((x) => x.userId === u.id)?.status !== "active"
      )
        fail("须重新同步确认原档案在职后才可解锁。");
      commitUsers([u.id], false);
      bindings = state.bindings;
      action = "审核解锁";
    } else fail("未知操作。");
    persist({
      ...state,
      bindings,
      events: [event(actor, action, b || { userId: u.id, memberId: m.id }), ...state.events],
    });
    return snapshot();
  }
  function start() {
    if (!config.configured || !valid()) return;
    const sync = () =>
      run({ action: "sync" }, "定时同步").catch(() => console.error("简道云成员同步异常，请核对目录及账号存储"));
    setInterval(sync, 900000).unref();
    void sync();
  }
  return { run, start };
}
