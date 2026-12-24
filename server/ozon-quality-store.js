import initSqlJs from "sql.js";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const digest = data => createHash("sha256").update(data).digest("hex");
export class QualityError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function check(value, message, status) { if (!value) throw new QualityError(message, status); }

function publish(path, bytes) {
  const tmp = path + "." + randomUUID() + ".tmp";
  const fd = openSync(tmp, "wx", 0o600);
  try { writeFileSync(fd, bytes); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, path);
  if (process.platform !== "win32") {
    const dir = openSync(join(path, ".."), "r");
    try { fsyncSync(dir); } finally { closeSync(dir); }
  }
}

// Single API writer, like the local Ozon order database. No attachment bytes in SQL.
export async function openQualityStore(root) {
  const SQL = await initSqlJs();
  const path = join(root, "certificates.sqlite");
  const blobs = join(root, "originals");
  mkdirSync(blobs, { recursive: true, mode: 0o700 });
  const db = new SQL.Database(existsSync(path) ? readFileSync(path) : undefined);
  db.run("CREATE TABLE IF NOT EXISTS versions (source TEXT, version INTEGER, data TEXT NOT NULL, PRIMARY KEY(source,version));" +
    "CREATE TABLE IF NOT EXISTS previews (id TEXT PRIMARY KEY, expires INTEGER, data TEXT NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, preview TEXT UNIQUE, data TEXT NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, batch TEXT, account TEXT, number TEXT, locked INTEGER, data TEXT NOT NULL);" +
    "CREATE UNIQUE INDEX IF NOT EXISTS active_number ON items(account,number) WHERE locked=1;" +
    "CREATE INDEX IF NOT EXISTS by_batch ON items(batch);" +
    "CREATE INDEX IF NOT EXISTS by_number ON items(account,number);" +
    "CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, time TEXT, actor TEXT, action TEXT, ref TEXT, detail TEXT)");
  let broken = false;
  function all(sql, ...args) {
    check(!broken, "证书库写入异常，已停止处理，请联系管理员。", 503);
    const stmt = db.prepare(sql);
    const values = [];
    try { stmt.bind(args); while (stmt.step()) values.push(JSON.parse(stmt.get()[0])); }
    finally { stmt.free(); }
    return values;
  }
  const one = (...args) => all(...args)[0];
  function transaction(fn) {
    check(!broken, "证书库已暂停", 503);
    db.run("BEGIN IMMEDIATE");
    let result;
    try { result = fn(); db.run("COMMIT"); }
    catch (error) { db.run("ROLLBACK"); throw error; }
    // A failed durable write must prevent dispatch, even when SQL committed in memory.
    try { publish(path, db.export()); } catch (error) { broken = true; throw error; }
    return result;
  }
  function event(actor, action, ref, detail = {}) {
    db.run("INSERT INTO events(time,actor,action,ref,detail) VALUES (?,?,?,?,?)",
      [new Date().toISOString(), actor, action, ref, JSON.stringify(detail)]);
  }
  function saveItem(row) {
    db.run("INSERT INTO items VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, locked=excluded.locked",
      [row.id, row.batch, row.account, row.number, Number(row.locked), JSON.stringify(row)]);
  }
  function putFile(name, bytes) {
    check(typeof name === "string" && name.length <= 180 && !/[/\\\x00-\x1f]/.test(name), "文件名无效");
    check(bytes.length > 12 && bytes.length <= 20 * 1024 * 1024, "原件为空或超过 20 MB");
    const hex = bytes.subarray(0, 8).toString("hex");
    check((/\.pdf$/i.test(name) && hex.startsWith("255044462d") && bytes.subarray(-1024).includes("%%EOF")) ||
      (/\.png$/i.test(name) && hex === "89504e470d0a1a0a" && bytes.subarray(-12).includes("IEND")) ||
      (/\.jpe?g$/i.test(name) && hex.startsWith("ffd8ff") && bytes.readUInt16BE(bytes.length - 2) === 0xffd9),
    "原件格式、内容或完整性不符，请使用原始 PDF、PNG 或 JPG");
    const sha = digest(bytes);
    if (!existsSync(join(blobs, sha))) publish(join(blobs, sha), bytes);
    const file = { name, sha, size: bytes.length };
    readFile(file);
    return file;
  }
  function readFile(file) {
    check(/^[a-f0-9]{64}$/.test(file.sha), "原件标识异常");
    const path = join(blobs, file.sha);
    check(existsSync(path), "原件丢失，请重新保存");
    const data = readFileSync(path);
    check(data.length === file.size && digest(data) === file.sha, "原件校验不通过，请联系管理员");
    return data;
  }
  return { transaction, event, saveItem, one, all, putFile, readFile, run: (sql, ...args) => db.run(sql, args), close: () => db.close() };
}
