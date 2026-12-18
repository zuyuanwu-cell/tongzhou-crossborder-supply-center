// Offline only. Never alter either source. All login rows and node links are
// copied with explicit columns, and the new image must pass the normal PG verifier.
import { readFileSync, writeFileSync } from "node:fs";
import init from "sql.js";
import { storeSchemas } from "../server/storage-schemas.js";
import { tables } from "../server/storage-postgres.js";
import { actionRepository } from "../server/action-events.js";
const [, , login, action, target] = process.argv;
const SQL = await init();
const old = new SQL.Database(readFileSync(login));
const entries = JSON.parse(readFileSync(action, "utf8")).entries;
if (!Array.isArray(entries) || old.exec("PRAGMA quick_check")[0].values[0][0] !== "ok") throw Error("Invalid log source");
const db = new SQL.Database();
db.run(storeSchemas.audit.sql);
const defs = tables(db,"audit").filter(t=>t.name !== "action_events");
const names = old.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0].values.flat();
if (names.length !== defs.length || !defs.every(t => names.includes(t.name))) throw Error("Unrecognized login tables");
db.run("BEGIN");
for (const t of defs) {
  const fields = old.exec("PRAGMA table_info(" + t.name + ")")[0].values.map(r=>r[1].toLowerCase());
  if (fields.join() !== t.columns.join()) throw Error("Login schema mismatch");
  const rows = old.exec("SELECT " + t.columns + " FROM " + t.name)[0]?.values || [];
  const stmt = db.prepare("INSERT INTO " + t.name + " VALUES (" + t.columns.map(()=>"?") + ")");
  try { for (const row of rows) stmt.run(row); } finally { stmt.free(); }
  const copied = db.exec("SELECT " + t.columns + " FROM " + t.name + " ORDER BY rowid")[0]?.values || [];
  if (JSON.stringify(rows) !== JSON.stringify(copied)) throw Error("Invalid login copy");
  console.log(t.name, rows.length);
}
const actions = actionRepository(db, fn => fn());
for (const entry of entries.reverse()) actions.append(entry);
if (actions.list({ pageSize:1 }).total !== entries.length) throw Error("Invalid action copy");
db.run("COMMIT");
writeFileSync(target, db.export(), {flag:"wx",mode:0o600});
console.log("action_events", entries.length);
old.close();
db.close();
