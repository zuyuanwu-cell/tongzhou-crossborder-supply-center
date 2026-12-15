import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasPermission, normalizeDataScopes } from "./access-control.js";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const reviewKey = row => digest([row.kind, row.warehouseId || row.warehouse, row.country, row.sku]);

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

export function canReview(user) {
  return user?.id && user.status !== "disabled" &&
    ["movement", "movement_sync", "movement_warehouse"].every(p => hasPermission(user, p));
}

// A task note is shared only inside an identical data scope and inventory visibility level.
export function reviewScope(user) {
  const scope = normalizeDataScopes(user.dataScopes);
  return digest([scope.countries.sort(), scope.warehouseIds.sort(), scope.skus.sort(),
    hasPermission(user, "movement_inventory")]);
}

function identity(user) {
  return { id: user.id, name: user.displayName || user.username };
}

export function reviewTeam(user, users) {
  if (!canReview(user)) fail(403, "当前账号没有校对权限。");
  const scope = reviewScope(user);
  const members = new Map([[user.id, identity(user)]]);
  if (user.role === "admin") {
    for (const candidate of users) {
      if (canReview(candidate) && reviewScope(candidate) === scope) members.set(candidate.id, identity(candidate));
    }
  }
  return { admin: user.role === "admin", me: user.id, members: [...members.values()] };
}

function evidence(row) {
  return { lines: row.lines, quantity: row.quantity, latest: row.latest, sample: row.sample, markets: row.markets };
}

export function taskStatus(row, record) {
  if (!record) return "pending";
  if (record.status === "done" && JSON.stringify(record.evidence) !== JSON.stringify(evidence(row))) return "changed";
  return record.status;
}

export function withTask(row, record, includeHistory) {
  const { history, ...fields } = record || { version: 0 };
  return { ...row, task: { ...fields, status: taskStatus(row, record), history: includeHistory ? history || [] : [] } };
}

function updateBatch(records, index, team, input) {
  const { items, ownerId, status, note } = input;
  if (!Array.isArray(items) || !items.length || items.length > 200) fail(400, "每批请选择 1 至 200 组记录。");
  if (!["pending", "working", "done"].includes(status) || typeof note !== "string" || note.length > 300)
    fail(400, "请选择有效状态，备注最多 300 字。");
  if (status === "done" && !note.trim()) fail(400, "请填写核对结果。");
  const owner = team.members.find(m => m.id === ownerId);
  if (!owner && !(ownerId === "" && status === "pending" && team.admin)) fail(400, "请选择有效负责人。");
  const by = team.members.find(m => m.id === team.me);
  const at = new Date().toISOString();
  const next = new Map(records);
  const seen = new Set();
  for (const item of items) {
    const row = index.get(item?.key);
    if (!row || seen.has(item.key)) fail(400, "选中记录重复或超出当前校对范围。");
    seen.add(item.key);
    const old = records.get(item.key);
    if (item.version !== (old?.version || 0)) fail(409, "任务已被其他人修改，请刷新清单后重新选择。");
    if (!team.admin && old?.owner && old.owner.id !== team.me) fail(403, "仅负责人或管理员可以修改已分派任务。");
    const change = { owner: owner || null, by, at, status, note: note.trim(), evidence: evidence(row) };
    next.set(item.key, {
      ...change, version: item.version + 1,
      history: [change, ...(old?.history || [])].slice(0, 10),
    });
  }
  return next;
}

// Serialize read-modify-write per scope. Publish only after the atomic rename succeeds.
export function createReviewStore(directory) {
  const scopes = new Map();
  async function open(scope) {
    if (!scopes.has(scope)) {
      const path = join(directory, scope + ".json");
      const ready = readFile(path, "utf8").then(raw => {
        const rows = JSON.parse(raw);
        if (!Array.isArray(rows)) throw new Error("校对记录格式异常");
        return new Map(rows);
      }).catch(error => {
        if (error.code === "ENOENT") return new Map();
        scopes.delete(scope);
        fail(503, "校对记录读取失败，请联系管理员检查存储。");
      }).then(records => ({ path, records, queue: Promise.resolve() }));
      scopes.set(scope, ready);
    }
    return scopes.get(scope);
  }
  return {
    async read(user) {
      return (await open(reviewScope(user))).records;
    },
    async save(user, index, input, currentTeam) {
      const state = await open(reviewScope(user));
      const job = state.queue.then(async () => {
        const next = updateBatch(state.records, index, currentTeam(), input);
        const temp = state.path + "." + randomUUID() + ".tmp";
        try {
          await mkdir(directory, { recursive: true });
          await writeFile(temp, JSON.stringify([...next]), { mode: 0o600, flag: "wx" });
          currentTeam();
          await rename(temp, state.path);
        } catch (error) {
          await unlink(temp).catch(() => {});
          if (error.statusCode) throw error;
          fail(503, "校对任务未能保存，请稍后重试。");
        }
        state.records = next;
        return { ok: true, updated: input.items.length };
      });
      state.queue = job.catch(() => {});
      return job;
    },
  };
}
