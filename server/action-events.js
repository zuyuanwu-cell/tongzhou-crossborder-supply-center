import { normalizeIpAddress } from "./client-ip.js";

export function sanitizeActionLogDetails(value, depth = 0) {
  if (depth > 3) return undefined;
  if (Array.isArray(value)) return value.slice(0, 20).map(item => sanitizeActionLogDetails(item, depth + 1));
  if (!value || typeof value !== "object") return value;
  const blocked = /password|secret|token|webhook|credential|authorization|api[-_]?key|app[-_]?key|access[-_]?key/i;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !blocked.test(key))
    .map(([key, item]) => [key, sanitizeActionLogDetails(item, depth + 1)])
    .filter(([, item]) => item !== undefined));
}

export function actionRepository(db, atomic) {
  let ordinal = Number(db.exec("SELECT coalesce(max(ordinal),0) FROM action_events")[0].values[0][0]);
  function append(entry) {
    if (!entry.id || !entry.action || !Number.isFinite(Date.parse(entry.createdAt))) throw Error("Invalid action event");
    const values = [entry.id, entry.createdAt, ordinal + 1, entry.action, entry.targetType || "system",
      entry.targetName || "", entry.actorId || "", entry.actorName || "", entry.actorRole || "",
      normalizeIpAddress(entry.clientIp), JSON.stringify(sanitizeActionLogDetails(entry.details || {}))];
    atomic(() => db.run("INSERT INTO action_events VALUES (?,?,?,?,?,?,?,?,?,?,?)", values));
    ordinal++;
  }
  function list(filters) {
    const args = [], terms = [];
    const invalid = () => { throw Object.assign(Error("操作日志筛选条件无效。"), { statusCode: 400 }); };
    const { page = 1, pageSize = filters ? 50 : 5000, from, to, actorId, targetType, q } = filters || {};
    if (![page, pageSize].every(v => /^\d{1,8}$/.test(String(v)) && Number(v) >= 1)) invalid();
    const size = Math.min(filters ? 200 : 5000, Number(pageSize));
    if (from && to && from > to) invalid();
    for (const [day, after] of [[from, false], [to, true]]) {
      if (!day) continue;
      const time = Date.parse(day + "T00:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== day) invalid();
      terms.push("created_at " + (after ? "<" : ">=") + " ?");
      args.push(new Date(time + (after ? 16 : -8) * 3600000).toISOString());
    }
    for (const [column, value] of [["actor_id", actorId], ["target_type", targetType]]) {
      if (value) { terms.push(column + " = ?"); args.push(String(value)); }
    }
    if (q) {
      terms.push("(instr(lower(actor_name),?) OR instr(lower(action),?) OR instr(lower(target_name),?))");
      args.push(...Array(3).fill(String(q).trim().toLowerCase().slice(0,100)));
    }
    const where = terms.length ? " WHERE " + terms.join(" AND ") : "";
    const total = db.exec("SELECT count(*) FROM action_events" + where, args)[0].values[0][0];
    const current = Math.min(Number(page), Math.max(1, Math.ceil(total / size)));
    const stmt = db.prepare("SELECT id,created_at,action,target_type,target_name,actor_id,actor_name,actor_role,client_ip,details_json FROM action_events" +
      where + " ORDER BY created_at DESC,ordinal DESC LIMIT ? OFFSET ?");
    const entries = [];
    try {
      stmt.bind([...args, size, (current - 1) * size]);
      while (stmt.step()) {
        const [id,createdAt,action,targetType,targetName,actorId,actorName,actorRole,clientIp,details] = stmt.get();
        entries.push({id,createdAt,action,targetType,targetName,actorId,actorName,actorRole,clientIp,details:JSON.parse(details)});
      }
    } finally { stmt.free(); }
    return { ok:true, source:"local", updatedAt:entries[0]?.createdAt || "", entries, total, page:current, pageSize:size };
  }
  return { append, list };
}
