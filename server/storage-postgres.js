import pg from "pg";
import { createHash } from "node:crypto";
import { storeSchemas } from "./storage-schemas.js";

export const history = "agent_case_events";
export const digest = data => createHash("sha256").update(data).digest("hex");

export function tables(db, key) {
  // Only identifiers from a checked-in schema may enter a query.
  return [...storeSchemas[key].sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map(([, name]) => {
    const info = db.exec(`PRAGMA table_info(${name})`)[0].values;
    const columns = info.map(row => row[1]);
    const pk = info.filter(row => row[5]).sort((a,b) => a[5]-b[5]).map(row => row[1]);
    if (!pk.length || columns.some(c => !/^[a-z_]+$/.test(c))) throw Error("Unsafe schema " + name);
    return { name, columns, pk };
  });
}

export async function connect(url, key, writer = false) {
  const client = new pg.Client({ connectionString: url, application_name: "supply-" + key,
    connectionTimeoutMillis: 6000, keepAlive: true, keepAliveInitialDelayMillis: 10000 });
  client.on("error", () => { client.lost = true; });
  await client.connect();
  try {
    await client.query("SET search_path = public; SET lock_timeout='4s'; SET statement_timeout='120s'");
    if (writer && !(await client.query("SELECT pg_try_advisory_lock(171996, 1) AS held")).rows[0].held)
      throw Error("Storage writer already active");
    return client;
  } catch (error) { await client.end(); throw error; }
}

export async function* scan(client, table, ordered = false) {
  const order = ordered ? " ORDER BY " + table.pk.map(c => c + ' COLLATE "C"').join(",") : "";
  await client.query(`DECLARE tz_read NO SCROLL CURSOR FOR SELECT ${table.columns} FROM ${table.name}${order}`);
  try {
    for (;;) {
      const { rows } = await client.query({ text: "FETCH 1000 FROM tz_read", rowMode: "array" });
      if (!rows.length) break;
      yield rows;
    }
  } finally { await client.query("CLOSE tz_read"); }
}

export async function insert(client, table, items, upsert = false) {
  if (!items.length) return;
  const {name, columns, pk} = table;
  const updates = columns.filter(c => !pk.includes(c)).map(c => c + "=excluded." + c);
  const onConflict = upsert ? ` ON CONFLICT (${pk}) DO UPDATE SET ${updates}` : "";
  for (let i = 0; i < items.length; i += 1000) {
    const chunk = items.slice(i, i + 1000);
    await client.query(`INSERT INTO ${name} (${columns}) SELECT ${columns} FROM json_populate_recordset(NULL::${name},$1::json)${onConflict}`, [JSON.stringify(chunk)]);
  }
}

export async function hydrate(db, client, defs, includeHistory = false) {
  db.run("BEGIN");
  try {
    for (const table of defs) {
      if (!includeHistory && table.name === history) continue;
      const add = db.prepare(`INSERT INTO ${table.name} (${table.columns}) VALUES (${table.columns.map(() => "?")})`);
      try {
        for await (const rows of scan(client, table)) for (const row of rows) add.run(row);
      } finally { add.free(); }
    }
    db.run("COMMIT");
  } catch (error) { db.run("ROLLBACK"); throw error; }
}
