import { timeStorage } from "./api-latency.js";
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, renameSync, openSync, closeSync, fsyncSync } from "node:fs";
import pg from "pg";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { connect, digest, tables, history, hydrate, insert } from "./storage-postgres.js";
import { storeSchemas, prepareChain } from "./storage-schemas.js";

function syncDirectory(dir) {
  if (process.platform === "win32") return;
  const fd = openSync(dir, "r");
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

function durable(path, dir, value) {
  const tmp = path + "." + randomUUID() + ".tmp";
  const fd = openSync(tmp,"wx",0o600);
  try { writeFileSync(fd, value); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, path);
  syncDirectory(dir);
}

function capture(db, defs) {
  // Triggers participate in the same SQLite transaction. Only the final value per key is sent.
  db.run("CREATE TEMP TABLE tz_changes (tbl TEXT, k TEXT, rid INTEGER, PRIMARY KEY(tbl,k)) WITHOUT ROWID");
  for (const {name,pk} of defs) {
    for (const verb of ["INSERT","UPDATE","DELETE"]) {
      const key = alias => `json_array(${pk.map(c=>alias+"."+c)})`;
      const mark = (alias,id) => `INSERT INTO tz_changes VALUES ('${name}',${key(alias)},${id})
         ON CONFLICT(tbl,k) DO UPDATE SET rid=excluded.rid;`;
      db.run(`CREATE TEMP TRIGGER tz_${verb}_${name} AFTER ${verb} ON ${name} BEGIN
        ${verb!=="INSERT"?mark("old","NULL"):""}
        ${verb!=="DELETE"?mark("new","new.rowid"):""} END`);
    }
  }
}

function changes(db, defs) {
  const result = {};
  for (const {name,columns,pk} of defs) {
    const stmt = db.prepare(`SELECT d.k,d.rid,${columns.map(c=>"t."+c)}
      FROM tz_changes d LEFT JOIN ${name} t ON t.rowid=d.rid WHERE d.tbl=?`);
    stmt.bind([name]);
    const put=[], remove=[];
    try {
      while (stmt.step()) {
        const [k,id,...values] = stmt.get();
        if (id===null) {
          const keys=JSON.parse(k);
          remove.push(Object.fromEntries(pk.map((c,i)=>[c,keys[i]])));
        } else {
          put.push(Object.fromEntries(columns.map((c,i)=>[c,values[i]])));
        }
      }
    } finally { stmt.free(); }
    if (put.length || remove.length) result[name]={put,remove};
  }
  return result;
}

async function apply(client,defs,entry) {
  await client.query("BEGIN");
  try {
    const state = (await client.query("SELECT generation,seq FROM tz_storage FOR UPDATE")).rows[0];
    if (!state || state.generation !== entry.generation || Number(state.seq)+1 !== entry.seq)
      throw Error("Storage log discontinuity");
    for (const t of [...defs].reverse()) {
      const remove=entry.data[t.name]?.remove;
      if (remove?.length) {
        const match=t.pk.map(c=>`t.${c}=r.${c}`).join(" AND ");
        await client.query(`DELETE FROM ${t.name} t USING json_populate_recordset(NULL::${t.name},$1::json) r WHERE ${match}`,[JSON.stringify(remove)]);
      }
    }
    for (const t of defs) if (entry.data[t.name]) await insert(client,t,entry.data[t.name].put,t.name !== "action_events");
    await client.query("UPDATE tz_storage SET seq=$1",[entry.seq]);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK").catch(()=>{}); throw e; }
}

const stores = new Map();
export const storageStatus = () => [...stores.values()].map(s=>s.status());
export async function drainStores() { for (const store of stores.values()) await store.drain(); }

export function storageUrl(key, dbPath) {
  const config = process.env.SUPPLY_STORAGE_CONFIG;
  const url = config && JSON.parse(readFileSync(config,"utf8"))[key];
  if (!url && existsSync(dbPath+".pg-log")) throw Error("Refusing stale SQLite fallback: "+key);
  return url;
}

// Boot from an exact verified migration image once. Later starts replay pending
// writes before reading the database and never load the retired SQLite file.
export async function openRowStore(SQL, dbPath, key) {
  const url = storageUrl(key, dbPath);
  const image = !existsSync(dbPath + ".pg-log") && existsSync(dbPath) ? readFileSync(dbPath) : null;
  const db = image ? new SQL.Database(image) : new SQL.Database();
  try {
    db.run(storeSchemas[key].sql);
    // REPLACE may remove an old row with a different primary key through a unique index.
    if (url) db.run("PRAGMA recursive_triggers=ON");
    const projection = url ? await openProjection(db, dbPath, key, url, image && digest(image)) : null;
    function commit() {
      if (projection) projection.commit();
      else db.run("COMMIT");
    }
    function atomic(fn) {
      db.run("BEGIN");
      try {
        const result = fn();
        commit();
        return result;
      } catch (error) { db.run("ROLLBACK"); throw error; }
    }
    return { db, projection, commit, atomic };
  } catch (e) { db.close(); throw e; }
}

// A local fsynced outbox keeps the synchronous store contract. A single ordered consumer
// commits row changes and the cursor in the same PostgreSQL transaction. Startup always
// replays the log before reading PostgreSQL. No background job exports the entire database.
export async function openProjection(db, dbPath, key, url, bootstrapHash=null) {
  const dir = dbPath+".pg-log";
  const defs = tables(db,key);
  let client = await connect(url,key,true);
  let stopped=false, failure=null, seq=0, applied=0, pending=null, since=0;
  const filename = n=>join(dir,String(n).padStart(16,"0")+".json");
  const signature = digest(storeSchemas[key].sql.replace(/\r/g,""));
  let generation, retry;
  function fail(error) {
    if (!failure) console.error("[storage]", key, "writer unavailable",error.code || "storage_error");
    failure=error;
    if (!retry && !stopped && (client.lost || /^08|^57P0|ECONN|EPIPE|ETIMEDOUT/.test(error.code || ""))) {
      retry=setTimeout(reconnect,5000);
      retry.unref();
    }
  }
  client.on("error", fail);
  async function reconnect() {
    let next;
    try {
      await client.end().catch(()=>{});
      if (stopped) return;
      next=await connect(url,key,true);
      const state=(await next.query("SELECT generation,seq FROM tz_storage WHERE name=$1",[key])).rows[0];
      if (stopped || state?.generation!==generation || ![applied,applied+1].includes(Number(state.seq)) || Number(state.seq)>seq)
        throw Error("Storage changed during disconnect");
      if (Number(state.seq)>applied) {
        applied++;
        if (existsSync(filename(applied))) unlinkSync(filename(applied));
      }
      client=next;
      client.on("error",fail);
      failure=null;
      retry=null;
      if (seq===applied) since=0;
      start();
    } catch {
      if (next) await next.end().catch(()=>{});
      if (!stopped) { retry=setTimeout(reconnect,30000); retry.unref(); }
    }
  }
  async function replay() {
    while (applied<seq) {
      const path=filename(applied+1);
      const entry=JSON.parse(readFileSync(path,"utf8"));
      if (entry.generation!==generation || entry.seq!==applied+1 || entry.hash!==digest(JSON.stringify(entry.data)))
        throw Error("Invalid pending storage entry");
      const began = performance.now();
      await apply(client,defs,entry);
      timeStorage("postgres", key, began);
      applied++;
      unlinkSync(path);
    }
    since=0;
  }
  function start() {
    if (!pending && seq>applied && !failure) {
      pending = Promise.resolve().then(replay).catch(fail).finally(()=>{pending=null; start();});
    }
  }
  async function drain() {
    start();
    while (pending) await pending;
    if (failure || stopped || client.lost) throw Error("Storage unavailable: "+key);
  }
  try {
    const state=(await client.query("SELECT * FROM tz_storage WHERE name=$1 AND signature=$2",[key,signature])).rows[0];
    if (!state) throw Error("Missing or incompatible PG baseline: "+key);
    generation=state.generation;
    seq=applied=Number(state.seq);
    if (bootstrapHash && (state.activated || seq!==0 || bootstrapHash!==state.source)) throw Error("Invalid bootstrap image: "+key);
    if (!state.activated && !bootstrapHash && digest(readFileSync(dbPath))!==state.source) throw Error("Source changed since staging: "+key);
    if (bootstrapHash && key==="chain") {
      prepareChain(db,Number(state.manifest.bc_unlinked_document_lines.count));
      if (db.exec("PRAGMA foreign_key_check").length) throw Error("Invalid bootstrap relations");
    }
    const marker=join(dir,"generation");
    if (!existsSync(marker)) {
      if (state.activated) throw Error("Missing projection log: "+key);
      mkdirSync(dir,{recursive:true,mode:0o700});
      durable(marker,dir,generation);
    }
    if (readFileSync(marker,"utf8")!==generation) throw Error("Wrong storage generation");
    for (const file of readdirSync(dir).sort()) {
      if (file==="generation" || file.endsWith(".tmp")) continue;
      if (!/^\d{16}\.json$/.test(file)) throw Error("Unexpected storage log");
      const n=Number(file.slice(0,16));
      if (n<=applied) unlinkSync(join(dir,file));
      else if (n===seq+1) seq=n;
      else throw Error("Missing storage log entry");
    }
    await replay();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    if (!bootstrapHash) await hydrate(db,client,defs);
    await client.query("UPDATE tz_storage SET activated=true WHERE NOT activated");
    await client.query("COMMIT");
    capture(db,defs);
  } catch(e) { await client.end(); throw e; }
  let readers;
  const store={
    async read(sql, params) {
      await drain();
      // A separate, bounded read pool cannot interleave with writer transactions.
      if (!readers) {
        readers = new pg.Pool({ connectionString: url, max: 2, idleTimeoutMillis: 20000,
          application_name: "supply-read-" + key, connectionTimeoutMillis: 5000,
          options: "-c default_transaction_read_only=on -c search_path=public -c statement_timeout=20000" });
        readers.on("error", e => console.error("[storage] reader", key, e.code || "disconnected"));
      }
      const began = performance.now();
      try { return (await readers.query(sql, params)).rows; }
      finally { timeStorage("read", key, began); }
    },
    commit() {
      if (stopped || failure || client.lost || seq-applied>=1000) throw Error("Storage writer unavailable: "+key);
      const began = performance.now();
      const data=changes(db,defs);
      if (!Object.keys(data).length) { db.run("COMMIT"); return; }
      if (data[history]) db.run("DELETE FROM agent_case_events");
      db.run("DELETE FROM tz_changes");
      const entry={generation,seq:seq+1,data,hash:digest(JSON.stringify(data))};
      const file=filename(seq+1);
      try {
        durable(file,dir,JSON.stringify(entry));
        db.run("COMMIT");
      } catch (err) { fail(err); throw err; }
      timeStorage("journal", key, began);
      if (!since) since=Date.now();
      seq++;
      start();
    },
    async events(id) {
      await drain();
      return (await client.query("SELECT * FROM agent_case_events WHERE case_id=$1 ORDER BY created_at,id",[id])).rows;
    },
    drain,
    status() { return { name:key, engine:"postgresql", pending:seq-applied, since, failed:Boolean(failure || client.lost) }; },
    async close() {
      try { await drain(); }
      finally { stopped=true; clearTimeout(retry); stores.delete(key); await Promise.all([readers?.end(),client.end()]); }
    }
  };
  stores.set(key,store);
  return store;
}
