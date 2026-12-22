import { randomUUID } from "node:crypto";
import { readFileSync, existsSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import initSqlJs from "sql.js";
import { storageUrl } from "./storage-projection.js";
import { createTrustedProxySet, normalizeIpAddress } from "./client-ip.js";

// Keep high-volume request history out of the in-memory login projection.
const schema = readFileSync(new URL("./access-audit-schema.sql", import.meta.url), "utf8");
const bad = (message,statusCode=400) => Object.assign(new Error(message),{statusCode});
const day = 86400000;
const offset = 8 * 3600000;
function dateMs(raw) {
  const ms = Date.parse(raw+"T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10)!==raw)
    throw bad("日期无效。");
  return ms-offset;
}
export async function openAccessAudit(dir, { trustedProxies="", retentionQuarters=1, now=Date.now }={}) {
  const url = storageUrl("audit",join(dir,"audit.sqlite"));
  const path = join(dir,"access-audit.sqlite");
  const trust = createTrustedProxySet(trustedProxies);
  const quarters = Number.isInteger(retentionQuarters) ? Math.max(1, Math.min(12,retentionQuarters)) : 1;
  let db, pool;
  if (url) {
    pool = new pg.Pool({connectionString:url,application_name:"supply-access-audit",max:3,
      connectionTimeoutMillis:5000,statement_timeout:10000, idleTimeoutMillis:30000});
    pool.on("error",()=>console.error("[access-audit] database connection interrupted"));
    // Provision with the database owner before rollout. The app cannot create tables.
    await pool.query("SELECT at_ms FROM access_audit_events LIMIT 0");
  } else {
    const SQL = await initSqlJs();
    db = new SQL.Database(existsSync(path)?readFileSync(path):undefined);
    db.run(schema);
  }
  async function query(sql, args=[], write=false) {
    if (pool) {
      let index=0;
      const result = await pool.query(sql.replace(/\?/g,()=>"$"+(++index)),args);
      return write ? result.rowCount : result.rows;
    }
    if (write) {
      db.run(sql,args);
      const n=db.getRowsModified();
      if(n) {
        try {
          writeFileSync(path+".tmp",db.export(),{mode:0o600});
          renameSync(path+".tmp",path);
        } catch(error) {
          db.close();
          const SQL = await initSqlJs();
          db = new SQL.Database(existsSync(path)?readFileSync(path):undefined);
          db.run(schema);
          throw error;
        }
      }
      return n;
    }
    const stmt=db.prepare(sql);
    const result=[];
    try { stmt.bind(args); while(stmt.step()) result.push(stmt.getAsObject()); }
    finally { stmt.free(); }
    return result;
  }
  const active = new Map();
  // The server holds the exclusive audit writer lock for its entire lifetime.
  for (const row of await query("SELECT * FROM access_ip_rules WHERE removed_at IS NULL")) active.set(row.ip,row);
  function rules(clientIp) {
    return { clientIp, entries:[...active.values()].sort((a,b)=>Number(b.created_at)-Number(a.created_at)).map(r=>({
      id:r.id,ip:r.ip,reason:r.reason,by:r.created_by,at:new Date(Number(r.created_at)).toISOString()
    })) };
  }
  async function change(action, input, actor, clientIp) {
    const raw=String(input?.ip||"").trim();
    const ip=normalizeIpAddress(raw);
    if (!ip || raw.includes("%") || /[\s/]/.test(raw)) throw bad("请填写单个有效的 IPv4 或 IPv6 地址。");
    const by=actor.username || actor.id;
    if (action==="add") {
      if (ip===clientIp || trust.has(ip) || /^127\./.test(ip) || ip==="::" || ip==="0.0.0.0")
        throw bad("不能封禁当前 IP、回环地址或可信代理。");
      const reason=String(input.reason||"").trim();
      if (!reason || reason.length>160 || /[\x00-\x1f]/.test(reason)) throw bad("请填写 1 至 160 个字的封禁原因。");
      const row={id:randomUUID(),ip,reason,created_by:by,created_at:now()};
      const n=await query("INSERT INTO access_ip_rules(id,ip,reason,created_by,created_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
        [row.id,ip,reason,by,row.created_at],true);
      if (!n) throw bad("该 IP 已被封禁，请刷新。",409);
      active.set(ip,row);
    } else if (action==="remove") {
      const id=String(input.id||"");
      const n=await query("UPDATE access_ip_rules SET removed_at=?,removed_by=? WHERE ip=? AND id=? AND removed_at IS NULL",[now(),by,ip,id],true);
      if (!n) throw bad("记录已变更，请刷新后重试。",409);
      if(active.get(ip)?.id===id) active.delete(ip);
    } else throw bad("不支持的操作。");
    return ip;
  }
  const queue=[];
  let writing, dropped=0, errorAt=0;
  async function drain() {
    while(queue.length) {
      const batch=queue.slice(0,80);
      await query("INSERT INTO access_audit_events(id,at_ms,login_id,username,display_name,ip,kind,label,status,flagged,details) VALUES "+
        batch.map(()=>"(?,?,?,?,?,?,?,?,?,?,?)").join(",")+" ON CONFLICT DO NOTHING",batch.flat(),true);
      queue.splice(0,batch.length);
    }
    errorAt=0;
  }
  function flush(){
    if (!writing) writing=drain().finally(()=>{writing=null});
    return writing;
  }
  function background(){
    if (!writing && queue.length) void flush().catch(()=>{
      if(!errorAt) console.error("[access-audit] insert failed, retrying");
      errorAt=now();
    });
  }
  function append(event) {
    if(queue.length>=3000){dropped++;return;}
    const {loginId="",username="",displayName="",ip="",kind,label,status,flagged,...detail}=event;
    queue.push([randomUUID(),now(),loginId,username,displayName,ip,kind,label,status,flagged?1:0,JSON.stringify(detail)]);
    if(queue.length>=80 && !errorAt) background();
  }
  const tick=setInterval(background,750);
  tick.unref();
  async function prune(){
    const dt=new Date(now()+offset);
    const boundary=Date.UTC(dt.getUTCFullYear(),Math.floor(dt.getUTCMonth()/3)*3-quarters*3,1)-offset;
    await query("DELETE FROM access_audit_events WHERE at_ms < ?",[boundary],true);
  }
  await prune();
  const cleanup=setInterval(()=>void prune().catch(()=>console.error("[access-audit] cleanup failed")),86400000);
  cleanup.unref();
  async function list({q="",ip="",loginId="",from="",to="",kind="",page=1}={}) {
    const where=[], args=[];
    if (from && to && from>to) throw bad("请检查起止日期。");
    if (from) {where.push("at_ms>=?");args.push(dateMs(from));}
    if (to) {where.push("at_ms<?");args.push(dateMs(to)+day);}
    if (loginId) {where.push("login_id=?");args.push(loginId);}
    if (ip) {
      if(!normalizeIpAddress(ip)) throw bad("来源 IP 格式无效。");
      where.push("ip=?");args.push(normalizeIpAddress(ip));
    }
    if (kind==="flagged") where.push("flagged=1");
    else if(kind==="failed") where.push("status>=400");
    else if(kind==="reads") where.push("kind='read' AND status BETWEEN 200 AND 299");
    else if(kind){where.push("kind=?");args.push(kind);}
    if(q.trim()) {
      const term="%"+q.trim().slice(0,80).toLowerCase().replace(/[!%_]/g,m=>"!"+m)+"%";
      const cols=["username","display_name","ip","label","details"];
      where.push("("+cols.map(c=>"lower("+c+") LIKE ? ESCAPE '!'").join(" OR ")+")");
      args.push(...cols.map(()=>term));
    }
    await flush();
    const clause=" FROM access_audit_events"+(where.length?" WHERE "+where.join(" AND "):"");
    const [stats]=await query("SELECT count(*) AS total,sum(flagged) AS flagged,sum(CASE WHEN kind='blocked' THEN 1 ELSE 0 END) AS blocked"+clause,args);
    const total=Number(stats.total);
    const current=Math.min(Math.ceil(total/50)||1,Math.max(1,Math.floor(Number(page))||1));
    const rows=await query("SELECT *"+clause+" ORDER BY at_ms DESC,id DESC LIMIT 50 OFFSET ?",[...args,(current-1)*50]);
    return { total,flagged:Number(stats.flagged),blocked:Number(stats.blocked),page:current,pageSize:50,quarters,dropped,
      entries:rows.map(r=>({...JSON.parse(r.details), id:r.id,at:new Date(Number(r.at_ms)).toISOString(),loginId:r.login_id,
        username:r.username,displayName:r.display_name,ip:r.ip,kind:r.kind,label:r.label,status:r.status,flagged:Boolean(r.flagged)})) };
  }
  return { append,list,rules,change,blocked:ip=>active.has(ip),flush,
    async close(){clearInterval(tick);clearInterval(cleanup);await flush();if(pool) await pool.end();else db.close();} };
}
