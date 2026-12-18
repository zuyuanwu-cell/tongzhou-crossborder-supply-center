import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
// Explicit offline migration and recovery. Uses credentials from a protected file, never argv.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import init from "sql.js";
import { storeSchemas, prepareChain } from "../server/storage-schemas.js";
import { connect, digest, tables, history, scan, hydrate, insert } from "../server/storage-postgres.js";

const [, , mode, key, file, config] = process.argv;
if (!Object.prototype.hasOwnProperty.call(storeSchemas, key) || !["stage","refresh","verify","restore"].includes(mode))
  throw Error("usage: storage-migrate.mjs stage|refresh|verify|restore storeKey file.sqlite config.json");
const schema = storeSchemas[key];
const SQL = await init();
const blank = new SQL.Database();
blank.run(schema.sql);
const defs = tables(blank,key);
const source = mode === "restore" ? null : readFileSync(file);
const sourceHash = source && digest(source);
const db = source ? new SQL.Database(source) : blank;
const url = JSON.parse(readFileSync(config, "utf8"))[key];
if (!url) throw Error("Missing explicit database URL");
const client = await connect(url, key, true);
const summary = {};
const hashRow = (h,row) => h.update(JSON.stringify(row)).update("\n");
function single(sql) { return db.exec(sql)[0]?.values[0][0]; }
function validate() {
  if (single("PRAGMA quick_check") !== "ok" || db.exec("PRAGMA foreign_key_check").length) throw Error("Invalid SQLite input");
  const extra = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0].values
    .filter(([name]) => !defs.some(t => t.name === name));
  if (extra.length) throw Error("Unexpected table in source");
  for (const t of defs) {
    const fields = db.exec(`PRAGMA table_info(${t.name})`)[0]?.values.map(r=>r[1]) || [];
    if (fields.sort().join() !== [...t.columns].sort().join()) throw Error("Schema mismatch " + t.name);
  }
}
async function check(t) {
  const a = createHash("sha256"), b = createHash("sha256");
  let count=0, pgCount=0;
  const s = db.prepare(`SELECT ${t.columns} FROM ${t.name} ORDER BY ${t.pk}`);
  try { while (s.step()) { hashRow(a,s.get()); count++; } } finally { s.free(); }
  for await (const rows of scan(client,t,true)) for (const row of rows) { hashRow(b,row); pgCount++; }
  const hash = a.digest("hex");
  if (count !== pgCount || hash !== b.digest("hex")) throw Error("Data mismatch " + t.name);
  console.log(t.name, count, hash.slice(0,12));
  summary[t.name] = { count, hash };
}

async function copy(t, after=0) {
  const s = db.prepare(`SELECT ${t.columns} FROM ${t.name} WHERE rowid > ? ORDER BY rowid`);
  s.bind([after]);
  let batch = [];
  try {
    while (s.step()) {
      batch.push(s.getAsObject());
      if (batch.length >= 1000) { await insert(client,t,batch); batch=[]; }
    }
    await insert(client,t,batch);
  } finally { s.free(); }
}

try {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  if (mode === "restore") {
    if (existsSync(file)) throw Error("Refusing to overwrite a file");
    await hydrate(db,client,defs,true);
  }
  if (mode !== "refresh" && source && key==="chain") {
    const quarantine = schema.sql.match(/CREATE TABLE IF NOT EXISTS bc_unlinked_document_lines [^;]+;/)[0];
    db.run(quarantine);
    prepareChain(db,Number(process.env.TZ_EXPECT_UNLINKED || 0));
  }
  if (mode !== "refresh") validate();
  const signature = digest(schema.sql.replace(/\r/g,""));
  let state;
  if (mode === "stage") {
    if ((await client.query("SELECT 1 FROM pg_tables WHERE schemaname='public'")).rowCount) throw Error("Target is not empty");
    await client.query(schema.sql.replace(/PRAGMA[^;]*;/g,"").replace(/\bREAL\b/g,"DOUBLE PRECISION"));
    await client.query("CREATE TABLE tz_storage (name text PRIMARY KEY, generation text NOT NULL, signature text NOT NULL, source text NOT NULL, seq bigint NOT NULL, manifest jsonb NOT NULL, activated boolean NOT NULL DEFAULT false)");
    await client.query("INSERT INTO tz_storage VALUES ($1,$2,$3,$4,0,'{}',false)",[key,randomUUID(),signature,sourceHash]);
  } else {
    state=(await client.query("SELECT * FROM tz_storage WHERE name=$1 AND signature=$2",[key,signature])).rows[0];
    if (!state) throw Error("Not initialized or schema changed");
  }
  if (mode === "refresh") {
    if (state.activated || Number(state.seq)) throw Error("Cannot refresh an activated store");
    if (state.source === sourceHash) { console.log("Source unchanged",key); }
    else if ((key === "ledger" && process.env.TZ_REFRESH_STAGED_LEDGER === "1") ||
             (["bridge","audit","performance","daily"].includes(key) && process.env.TZ_REFRESH_STAGED_STORE === key)) {
      // This path is limited to an unactivated shadow copy. The previous verified
      // image stays visible until the replacement has passed all per-table hashes.
      validate();
      let changed = defs;
      const previous = process.env.TZ_VERIFIED_SQLITE;
      if (previous && ["performance","bridge"].includes(key)) {
        // Reuse an already verified table only when an independent SQLite reader
        // proves every value is identical in both SHA-bound input images.
        const diff = JSON.parse(execFileSync("python3", [fileURLToPath(new URL("./storage/compare-images.py",import.meta.url)),
          previous, file, state.source, sourceHash], { input:JSON.stringify(defs),encoding:"utf8",timeout:120000 }));
        changed = defs.filter(t => diff.includes(t.name));
        for (const t of defs.filter(t=>!diff.includes(t.name))) {
          const old = state.manifest[t.name];
          if (!old?.hash || old.count !== Number((await client.query("SELECT count(*) FROM " + t.name)).rows[0].count))
            throw Error("Unverified previous table: " + t.name);
          summary[t.name]=old;
        }
      }
      if (changed.length) await client.query("TRUNCATE " + changed.map(t => t.name).join(","));
      for (const t of changed) { await copy(t); await check(t); }
      await client.query("UPDATE tz_storage SET source=$1,manifest=$2 WHERE name=$3 AND NOT activated AND seq=0",[sourceHash,summary,key]);
    } else {
      if (key !== "hermes") throw Error("Changed input requires staging a fresh database");
      // Only case events are append-only. Cold rows were checked on staging and are rechecked by verify.
      const old = state.manifest[history];
      if (!old || old.count !== Number(single(`SELECT count(*) FROM ${history} WHERE rowid<=${Number(old.last)}`))
          || (old.boundary ?? null) !== (single(`SELECT id FROM ${history} WHERE rowid=${Number(old.last)}`) ?? null))
        throw Error("Event stream was rewritten");
      const hot = defs.filter(t=>t.name!==history);
      for (const t of hot) {
        if (t.name === "agent_exception_cases") {
          const keys = db.exec("SELECT id FROM agent_exception_cases")[0]?.values.flat() || [];
          if ((await client.query("SELECT 1 FROM agent_exception_cases WHERE NOT(id=ANY($1::text[])) LIMIT 1",[keys])).rowCount)
            throw Error("Case deletion during migration");
        }
      }
      for (const t of [...hot].reverse()) if (t.name !== "agent_exception_cases") await client.query("DELETE FROM "+t.name);
      for (const t of hot) {
        if (t.name === "agent_exception_cases") {
          const rows = db.exec(`SELECT ${t.columns} FROM ${t.name}`)[0]?.values || [];
          await insert(client,t,rows.map(r=>Object.fromEntries(t.columns.map((c,i)=>[c,r[i]]))),true);
        } else await copy(t);
        await check(t);
      }
      await copy(defs.find(t=>t.name===history),old.last);
      const n = single("SELECT count(*) FROM agent_case_events");
      if (Number((await client.query("SELECT count(*) FROM agent_case_events")).rows[0].count)!==n) throw Error("Event count changed");
      summary[history]={count:n};
      console.log(history,n,"appended",n-old.count);
    }
  } else {
    for (const t of defs) {
      if (mode==="stage") await copy(t);
      await check(t);
    }
  }
  if (mode==="stage" || (mode==="refresh" && summary[history])) {
    if (summary[history]) {
      summary[history].last = single("SELECT coalesce(max(rowid),0) FROM agent_case_events");
      summary[history].boundary = single("SELECT id FROM agent_case_events ORDER BY rowid DESC LIMIT 1") ?? null;
    }
    await client.query("UPDATE tz_storage SET source=$1, manifest=$2 WHERE name=$3",[sourceHash,summary,key]);
  }
  await client.query("COMMIT");
  if (mode==="restore") writeFileSync(file,db.export(),{flag:"wx",mode:0o600});
  console.log(mode,key,"OK");
} catch (err) {
  await client.query("ROLLBACK").catch(()=>{});
  console.error("storage failure",err.code || "",err.message.split("\n")[0].slice(0,160));
  process.exitCode=1;
} finally { await client.end(); db.close(); if (blank!==db) blank.close(); }
