import { createRequire } from "node:module";
import { existsSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const pending = "state IN ('running','queued')";

export function dateSpan(from, to) {
  const dates = [];
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += 86400000) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

function incomplete() {
  throw Object.assign(new Error("平台明细不完整或重复，请核对。"), { code: "incomplete" });
}

// This file is independent of both the accounting ledger and the fulfillment queue.
// A scope also includes the verified seller + shop binding, never just the display name.
export function createRuReportStore(path) {
  let connection;
  function open(write = false) {
    if (connection) return connection;
    if (!write && !existsSync(path)) return null;
    const { DatabaseSync } = require("node:sqlite");
    if (path !== ":memory:" && !existsSync(path)) writeFileSync(path, "", { flag: "wx", mode: 0o600 });
    const db = new DatabaseSync(path);
    db.exec(`
      PRAGMA busy_timeout = 1500;
      CREATE TABLE IF NOT EXISTS jobs(
        id INTEGER PRIMARY KEY, scope TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL,
        module TEXT NOT NULL, dateFrom TEXT NOT NULL, dateTo TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'queued', message TEXT NOT NULL DEFAULT '',
        scheduled TEXT NOT NULL, ready INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
        finished TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS job_by_shop ON jobs(scope,module,state,id);
      CREATE TABLE IF NOT EXISTS coverage(
        scope TEXT, module TEXT, day TEXT, updated TEXT NOT NULL, warning TEXT NOT NULL,
        PRIMARY KEY(scope,module,day)
      );
      CREATE TABLE IF NOT EXISTS records(
        scope TEXT, module TEXT, id TEXT, day TEXT, order_id TEXT, posting TEXT, body TEXT,
        PRIMARY KEY(scope,module,id)
      );
      CREATE INDEX IF NOT EXISTS data_day ON records(scope,day,module);
      CREATE INDEX IF NOT EXISTS data_order ON records(scope,order_id);
      CREATE INDEX IF NOT EXISTS data_posting ON records(scope,posting);
      CREATE INDEX IF NOT EXISTS data_order_no ON records(scope,json_extract(body,'$.orderNo'));
      CREATE TABLE IF NOT EXISTS timers(name TEXT PRIMARY KEY, value INTEGER NOT NULL);
    `);
    connection = db;
    return db;
  }
  function transaction(callback) {
    const db = open(true);
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = callback(db);
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function enqueue(tasks, scheduled, autoDay) {
    if (!tasks.length) return 0;
    return transaction((db) => {
      let queued = 0;
      const active = db.prepare(`SELECT id FROM jobs WHERE scope=? AND module=? AND ${pending}
        AND version=? AND dateFrom<=? AND dateTo>=?`);
      const add = db.prepare(
        "INSERT INTO jobs(scope,version,actor,module,dateFrom,dateTo,scheduled) VALUES(?,?,?,?,?,?,?)",
      );
      for (const task of tasks) {
        const { scope, module, dateFrom, dateTo, actor, version } = task;
        if (active.get(scope, module, version, dateFrom, dateTo)) continue;
        add.run(scope, version, actor, module, dateFrom, dateTo, scheduled);
        queued++;
      }
      if (autoDay) db.prepare("INSERT OR REPLACE INTO timers VALUES('auto',?)").run(autoDay);
      db.prepare("DELETE FROM jobs WHERE finished!='' AND finished<?").run(
        new Date(Date.parse(scheduled) - 90 * 86400000).toISOString(),
      );
      return queued;
    });
  }
  // Several WB days can be queued together. A later success on another day
  // must not hide a failed day, and a successful backfill clears just its dates.
  function failedDays(scope, module, from = "0000-01-01", to = "9999-12-31") {
    const db = open();
    const failed = new Map();
    const issues = db
      ?.prepare(
        `SELECT dateFrom,dateTo,finished,message FROM jobs WHERE scope=? AND module=? AND
      state='failed' AND dateTo>=? AND dateFrom<=? ORDER BY finished DESC,id DESC`,
      )
      .all(scope, module, from, to);
    if (!issues?.length) return failed;
    const success = db.prepare("SELECT updated FROM coverage WHERE scope=? AND module=? AND day=?");
    for (const issue of issues) {
      for (const date of dateSpan(issue.dateFrom, issue.dateTo)) {
        if (date < from || date > to || failed.has(date)) continue;
        if ((success.get(scope, module, date)?.updated || "") < issue.finished) failed.set(date, issue.message);
      }
    }
    return failed;
  }
  function status(scope, module) {
    const db = open();
    const job = db
      ?.prepare(
        `SELECT state,message,dateFrom,dateTo FROM jobs WHERE scope=? AND module=?
      ORDER BY CASE state WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, id DESC LIMIT 1`,
      )
      .get(scope, module);
    const last = db
      ?.prepare("SELECT max(updated) AS at FROM coverage WHERE scope=? AND module=?")
      .get(scope, module);
    if (job && !["running", "queued"].includes(job.state)) {
      const failed = failedDays(scope, module);
      if (failed.size) {
        const [date, message] = failed.entries().next().value;
        return {
          module,
          state: "failed",
          message: failed.size + " 天待补采。" + message,
          dateFrom: date,
          dateTo: date,
          lastSuccessAt: last?.at || "",
        };
      }
    }
    return { module, state: "idle", message: "", dateFrom: "", dateTo: "", ...job, lastSuccessAt: last?.at || "" };
  }
  function ready(now, busy = []) {
    const skip = busy.length ? " AND scope NOT IN (" + busy.map(() => "?").join(",") + ")" : "";
    return open()
      ?.prepare("SELECT * FROM jobs WHERE state='queued' AND ready<=?" + skip + " ORDER BY ready,id LIMIT 1")
      .get(now, ...busy);
  }
  function hasQueued() {
    return !!open()?.prepare("SELECT id FROM jobs WHERE state='queued' LIMIT 1").get();
  }
  function update(id, state, message, readyAt = 0, finished = "") {
    open(true)
      .prepare(`UPDATE jobs SET state=?,message=?,ready=?,finished=?,attempts=attempts+? WHERE id=?`)
      .run(state, message, readyAt, finished, Number(state === "running"), id);
  }
  function commit(task, result, updated) {
    const { scope, module, dateFrom, dateTo } = task;
    const daily = module === "daily";
    const isEvent = module === "returns" || module === "sales";
    const rows = daily ? result.daily : isEvent ? result.events : result.orders;
    if (!Array.isArray(rows)) incomplete();
    const dates = new Set(dateSpan(dateFrom, dateTo));
    const unique = new Map();
    for (const row of rows) {
      const id = daily ? row.date : isEvent ? row.id : module === "orders" ? row.orderId : row.postingNo;
      if (!id || !dates.has(row.date)) incomplete();
      const json = JSON.stringify(row);
      if (unique.has(id) && unique.get(id).json !== json) incomplete();
      unique.set(id, { row, json });
    }
    transaction((db) => {
      // Do not replace a previously populated day by an empty/partial response.
      const days = new Set(rows.map((r) => r.date));
      const existing = db.prepare(
        "SELECT DISTINCT day FROM records WHERE scope=? AND module=? AND day BETWEEN ? AND ?",
      );
      if (existing.all(scope, module, dateFrom, dateTo).some((r) => !days.has(r.day))) incomplete();
      db.prepare("DELETE FROM records WHERE scope=? AND module=? AND day BETWEEN ? AND ?").run(
        scope,
        module,
        dateFrom,
        dateTo,
      );
      const save = db.prepare(
        "INSERT INTO records(scope,module,id,day,order_id,posting,body) VALUES(?,?,?,?,?,?,?)",
      );
      for (const [id, { row, json }] of unique) {
        save.run(scope, module, id, row.date, row.orderId || "", row.postingNo || "", json);
      }
      const stamp = db.prepare(
        "INSERT OR REPLACE INTO coverage(scope,module,day,updated,warning) VALUES(?,?,?,?,?)",
      );
      for (const date of dates) stamp.run(scope, module, date, updated, result.warning || "");
      update(task.id, "success", result.warning || "", 0, updated);
    });
  }
  function coverage(scope, dateFrom, dateTo) {
    return (
      open()
        ?.prepare("SELECT module,day,updated,warning FROM coverage WHERE scope=? AND day BETWEEN ? AND ?")
        .all(scope, dateFrom, dateTo) || []
    );
  }
  function read(scope, dateFrom, dateTo, daily) {
    const db = open();
    if (!db) return [];
    const rows = daily
      ? db
          .prepare("SELECT body FROM records WHERE scope=? AND module='daily' AND day BETWEEN ? AND ?")
          .all(scope, dateFrom, dateTo)
      : db
          .prepare(
            `WITH period AS (
          SELECT rowid AS rid,order_id,posting,json_extract(body,'$.orderNo') AS order_no
          FROM records WHERE scope=?1 AND module!='daily' AND day BETWEEN ?2 AND ?3
        ) SELECT module,body FROM records WHERE rowid IN (
          SELECT rid FROM period
          UNION SELECT rowid FROM records WHERE scope=?1 AND order_id IN (SELECT order_id FROM period WHERE order_id!='')
          UNION SELECT rowid FROM records WHERE scope=?1 AND posting IN (SELECT posting FROM period WHERE posting!='')
          UNION SELECT rowid FROM records WHERE scope=?1 AND json_extract(body,'$.orderNo') IN (SELECT order_no FROM period WHERE order_no!='')
        ) ORDER BY day DESC, module, id`,
          )
          .all({ "?1": scope, "?2": dateFrom, "?3": dateTo });
    return rows.map((row) => JSON.parse(row.body));
  }
  return {
    enqueue,
    status,
    failedDays,
    ready,
    hasQueued,
    update,
    commit,
    coverage,
    read,
    timer(name) {
      return open()?.prepare("SELECT value FROM timers WHERE name=?").get(name)?.value || 0;
    },
    setTimer(name, value) {
      open(true).prepare("INSERT OR REPLACE INTO timers VALUES(?,?)").run(name, value);
    },
    recover() {
      open()?.exec("UPDATE jobs SET state='queued',message='服务重启，等待复核' WHERE state='running'");
    },
    close() {
      connection?.close();
      connection = undefined;
    },
  };
}
