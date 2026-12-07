import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { dirname } from "node:path";
import initSqlJs from "sql.js";
import { createPersistScheduler } from "./sqljs-persist-scheduler.js";

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const QUERY_LIMIT = 50;
const CHANNELS = new Set(["web", "mobile_admin", "setup", "collector"]);
const OUTCOMES = new Set(["success", "failure", "denied"]);
const REASONS = new Set([
  "authenticated", "legacy_success", "access_code_disabled", "invalid_request", "credentials_required",
  "unknown_account", "invalid_credentials", "account_disabled", "role_forbidden", "login_rate_limited",
  "setup_closed", "setup_rejected", "internal_error", "collector_paired",
]);

function text(value, max = 160) {
  return String(value ?? "").replace(/[\x00-\x1F\x7F]/g, " ").trim().slice(0, max);
}

function ipAddress(value) {
  const candidate = text(value, 64).replace(/^::ffff:/i, "").split("%")[0];
  return isIP(candidate) ? candidate : "";
}

export function loginRequestMetadata(req, trustedProxies) {
  const peerIp = ipAddress(req.socket?.remoteAddress);
  const forwarded = trustedProxies.has(peerIp)
    ? String(req.headers["x-forwarded-for"] || "").split(",").slice(-16).map(ipAddress).filter(Boolean)
    : [];
  const clientIp = [...forwarded].reverse().find(address => !trustedProxies.has(address)) || peerIp;
  let origin = "";
  try {
    const parsed = new URL(String(req.headers.origin || req.headers.referer || ""));
    if (["https:", "http:"].includes(parsed.protocol)) origin = text(parsed.origin);
  } catch {
    // Some clients do not send an origin.
  }
  return { clientIp, peerIp, userAgent: text(req.headers["user-agent"], 512), origin };
}

function dayBoundary(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const time = Date.parse(value + "T00:00:00.000Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time - BEIJING_OFFSET_MS : null;
}

function legacyEvent(entry) {
  const method = entry.details?.loginMethod;
  const mobile = entry.action === "登录中台移动端" && entry.targetType === "mobile_admin_session";
  if (!mobile && !(entry.action === "登录系统" && method)) return null;
  const at = Date.parse(entry.createdAt);
  if (!Number.isFinite(at) || !entry.id) return null;
  return {
    id: "legacy:" + entry.id,
    method: method === "internal_code" || entry.details?.credentialType === "access_code" ? "legacy_access_code" : method === "setup_admin" ? "setup" : "account_password",
    at, channel: mobile ? "mobile_admin" : method === "setup_admin" ? "setup" : "web",
    username: entry.targetName, userId: entry.actorId, displayName: entry.actorName, role: entry.actorRole,
    outcome: "success", reason: "legacy_success", httpStatus: 200,
    clientIp: ipAddress(entry.details.loginIp || entry.details.ipAddress),
    userAgent: entry.details.userAgent,
  };
}

export async function initLoginAuditStore(dbPath, {
  legacyEntries = [], now = Date.now, retentionQuarters = 1, trustedProxies = "", persistDelayMs = 1000,
} = {}) {
  const Sql = await initSqlJs();
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = existsSync(dbPath) ? new Sql.Database(readFileSync(dbPath)) : new Sql.Database();
  const trust = new Set(["127.0.0.1", "::1", ...String(trustedProxies).split(",").map(ipAddress).filter(Boolean)]);
  const retain = Number.isInteger(retentionQuarters) ? Math.min(12, Math.max(1, retentionQuarters)) : 1;
  db.run([
    "CREATE TABLE IF NOT EXISTS login_events (",
    " id TEXT PRIMARY KEY, at INTEGER NOT NULL, channel TEXT NOT NULL, method TEXT NOT NULL, username TEXT NOT NULL,",
    " userId TEXT NOT NULL, displayName TEXT NOT NULL, role TEXT NOT NULL,",
    " outcome TEXT NOT NULL, reason TEXT NOT NULL, httpStatus INTEGER NOT NULL,",
    " clientIp TEXT NOT NULL, peerIp TEXT NOT NULL, userAgent TEXT NOT NULL, origin TEXT NOT NULL, durationMs INTEGER",
    ");",
    "CREATE INDEX IF NOT EXISTS login_events_recent ON login_events(at DESC, id DESC);",
    "CREATE INDEX IF NOT EXISTS login_events_by_outcome ON login_events(outcome, at DESC);",
    "CREATE TABLE IF NOT EXISTS login_audit_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    "CREATE TABLE IF NOT EXISTS login_event_collector_nodes (",
    " eventId TEXT PRIMARY KEY, nodeId TEXT NOT NULL, nodeName TEXT NOT NULL, nodeHostname TEXT NOT NULL",
    ");",
  ].join("\n"));

  const disk = createPersistScheduler({
    name: "login-audit", delayMs: persistDelayMs,
    persistNow() {
      const temporary = dbPath + "." + process.pid + ".tmp";
      writeFileSync(temporary, Buffer.from(db.export()), { mode: 0o600 });
      renameSync(temporary, dbPath);
    },
  });
  // Keep the base table compatible with older API versions during a rollback.
  const writeStatement = "INSERT OR IGNORE INTO login_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
  function insert(event) {
    db.run(writeStatement, [
      event.id, event.at, event.channel, event.method, text(event.username), text(event.userId), text(event.displayName), text(event.role, 100),
      event.outcome, event.reason, event.httpStatus, event.clientIp || "", event.peerIp || "",
      text(event.userAgent, 512), text(event.origin), event.durationMs ?? null,
    ]);
    if (event.nodeId || event.nodeName || event.nodeHostname) {
      db.run("INSERT INTO login_event_collector_nodes VALUES (?, ?, ?, ?)",
        [event.id, text(event.nodeId), text(event.nodeName, 120), text(event.nodeHostname, 120)]);
    }
  }

  let cleaned = db.exec("SELECT value FROM login_audit_settings WHERE key = 'last_cleaned_quarter'")[0]?.values[0]?.[0];
  function cleanQuarter(force = false) {
    const beijing = new Date(now() + BEIJING_OFFSET_MS);
    const month = Math.floor(beijing.getUTCMonth() / 3) * 3;
    const year = beijing.getUTCFullYear();
    const key = year + "-" + (month / 3 + 1);
    if (!force && cleaned === key) return;
    const cutoff = Date.UTC(year, month - 3 * retain, 1) - BEIJING_OFFSET_MS;
    db.run("DELETE FROM login_events WHERE at < ?", [cutoff]);
    db.run("DELETE FROM login_event_collector_nodes WHERE eventId NOT IN (SELECT id FROM login_events)");
    db.run("INSERT OR REPLACE INTO login_audit_settings VALUES ('last_cleaned_quarter', ?)", [key]);
    cleaned = key;
    disk.request();
  }

  const migratedIds = [];
  for (const entry of legacyEntries) {
    const previous = legacyEvent(entry);
    if (!previous) continue;
    insert(previous);
    migratedIds.push(entry.id);
  }
  cleanQuarter(Boolean(migratedIds.length));
  disk.flush();
  // The operation log copy may only be removed once SQLite is durable.
  const importedIds = disk.status().pending ? [] : migratedIds;

  function record(req, { channel, username = "", user, outcome, reason, httpStatus, startedAt, node }) {
    cleanQuarter();
    const id = randomUUID();
    insert({
      id, at: now(), channel, username: user?.username || username,
      method: channel === "setup" ? "setup" : reason === "collector_paired" ? "node_pair"
        : reason === "access_code_disabled" ? "legacy_access_code" : "account_password",
      nodeId: node?.id, nodeName: node?.name, nodeHostname: node?.hostname,
      userId: user?.id, displayName: user?.displayName, role: user?.role,
      outcome, reason: REASONS.has(reason) ? reason : "internal_error", httpStatus,
      durationMs: Number.isFinite(startedAt) ? Math.max(0, Math.round(performance.now() - startedAt)) : null,
      ...loginRequestMetadata(req, trust),
    });
    disk.request();
    return id;
  }

  function linkCollectorNode(eventId, userId, node) {
    if (!eventId) return false;
    db.run(`INSERT INTO login_event_collector_nodes (eventId, nodeId, nodeName, nodeHostname)
      SELECT id, ?, ?, ? FROM login_events
      WHERE id = ? AND userId = ? AND channel = 'collector' AND outcome = 'success' AND at >= ?
      ON CONFLICT(eventId) DO UPDATE SET nodeId = excluded.nodeId, nodeName = excluded.nodeName,
        nodeHostname = excluded.nodeHostname WHERE login_event_collector_nodes.nodeId = ''`,
    [text(node.id), text(node.name, 120), text(node.hostname, 120), eventId, userId, now() - 10 * 60 * 1000]);
    if (!db.getRowsModified()) return false;
    disk.request();
    return true;
  }

  function list({ q = "", outcome = "", channel = "", from = "", to = "", page = 1 } = {}) {
    cleanQuarter();
    const terms = [];
    const args = [];
    const fromTime = dayBoundary(from);
    const toTime = dayBoundary(to);
    if ((from && fromTime === null) || (to && toTime === null) ||
        (fromTime !== null && toTime !== null && fromTime > toTime) ||
        (outcome && !OUTCOMES.has(outcome)) || (channel && !CHANNELS.has(channel))) {
      throw Object.assign(new Error("登录日志筛选条件无效。"), { statusCode: 400 });
    }
    if (fromTime !== null) { terms.push("at >= ?"); args.push(fromTime); }
    if (toTime !== null) { terms.push("at < ?"); args.push(toTime + DAY_MS); }
    if (outcome) { terms.push("outcome = ?"); args.push(outcome); }
    if (channel) { terms.push("channel = ?"); args.push(channel); }
    const keyword = text(q, 100).toLowerCase();
    if (keyword) {
      terms.push(`(instr(lower(username), ?) > 0 OR instr(lower(displayName), ?) > 0 OR instr(clientIp, ?) > 0
        OR instr(lower(nodeName), ?) > 0 OR instr(lower(nodeHostname), ?) > 0 OR lower(nodeId) = ? OR id = ?)`);
      args.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword);
    }
    const fromEvents = " FROM login_events LEFT JOIN login_event_collector_nodes ON eventId = id";
    const where = terms.length ? " WHERE " + terms.join(" AND ") : "";
    const total = Number(db.exec("SELECT COUNT(*)" + fromEvents + where, args)[0].values[0][0]);
    const pages = Math.max(1, Math.ceil(total / QUERY_LIMIT));
    const currentPage = Math.min(pages, Math.max(1, Math.trunc(Number(page)) || 1));
    const statement = db.prepare(`SELECT login_events.*, coalesce(nodeId, '') AS nodeId,
      coalesce(nodeName, '') AS nodeName, coalesce(nodeHostname, '') AS nodeHostname` +
      fromEvents + where + " ORDER BY at DESC, id DESC LIMIT ? OFFSET ?");
    const entries = [];
    try {
      statement.bind([...args, QUERY_LIMIT, (currentPage - 1) * QUERY_LIMIT]);
      while (statement.step()) {
        const row = statement.getAsObject();
        entries.push({ ...row, at: new Date(row.at).toISOString() });
      }
    } finally {
      statement.free();
    }
    return { entries, total, page: currentPage, pageSize: QUERY_LIMIT, retentionQuarters: retain };
  }

  function reviewEntries() {
    const rows = db.exec("SELECT id, at, userId, displayName, username, role FROM login_events WHERE outcome = 'success' AND channel IN ('web', 'setup', 'collector') AND method <> 'node_pair' ORDER BY at DESC LIMIT 5000")[0]?.values || [];
    return rows.map(([id, at, actorId, displayName, username, actorRole]) => ({
      id, createdAt: new Date(at).toISOString(), action: "登录系统", targetType: "user",
      targetName: displayName || username, actorId, actorName: displayName || username, actorRole,
    }));
  }

  return { record, linkCollectorNode, list, reviewEntries, importedIds, cleanQuarter, flush: disk.flush,
    requestMetadata: req => loginRequestMetadata(req, trust),
  };
}
