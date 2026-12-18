import pg from "pg";
import { randomUUID, createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";

export const forms = {
  products: ["productBase","catalog","warehouseCosts"],
  qualifications: ["qualifications"],
  assets: ["assets"],
  "warehouse-info": ["warehouseInfo"],
  "outsourcing-orders": ["orders","domesticCustomizationOrders"],
  "production-materials": ["byOrderNo"],
  "stockup-workflow": ["demands","stockupOrders","stockupLines","shipments","fees","costBatches","productOptions"],
};
export function checkSnapshot(key, next, prev) {
  if (!Object.hasOwn(forms,key) || next?.source !== "jiandaoyun" ||
      !Number.isFinite(Date.parse(next.syncedAt)) || next.ok === false ||
      next.warnings?.some(w=>/读取失败/.test(w))) throw Error("简道云同步结果不完整，保留上次成功数据");
  for (const field of forms[key]) {
    const rows=next[field];
    if (!rows || typeof rows!=="object" || (field!=="byOrderNo" && !Array.isArray(rows)) ||
      (!Object.keys(rows).length && (Object.keys(prev?.[field]||{}).length ||
        ["productBase","catalog","qualifications","assets","warehouseInfo","orders","productOptions"].includes(field)))) {
      throw Error("简道云返回空表或数据结构异常，保留上次成功数据 ("+field+")");
    }
  }
  if (prev?.source==="jiandaoyun" && Date.parse(next.syncedAt)<Date.parse(prev.syncedAt))
    throw Error("拒绝较旧的简道云同步结果");
}
export const hash = data=>createHash("sha256").update(data).digest("hex");
export async function commitSource(client, batch, seed=false) {
  const names=Object.keys(batch).sort();
  if (names.includes("outsourcing-orders")!==names.includes("production-materials"))
    throw Error("委外与物料必须一起提交");
  const revision=randomUUID();
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(171997, 11)");
    for(const name of names){
      const prev=(await client.query("SELECT body FROM jdy_versions WHERE name=$1 AND current_version",[name])).rows[0];
      if(seed && prev) throw Error("拒绝覆盖已迁移的简道云版本");
      checkSnapshot(name,batch[name],prev?.body);
      const raw=JSON.stringify(batch[name]);
      await client.query("DELETE FROM jdy_versions WHERE name=$1 AND NOT current_version",[name]);
      await client.query("UPDATE jdy_versions SET current_version=false WHERE name=$1 AND current_version",[name]);
      await client.query("INSERT INTO jdy_versions(name,revision,synced_at,body,sha256) VALUES($1,$2,$3,$4,$5)",
        [name,revision,batch[name].syncedAt,raw,hash(raw)]);
      await client.query("DELETE FROM jdy_failures WHERE name=$1",[name]);
    }
    await client.query("COMMIT");
  } catch(e){await client.query("ROLLBACK").catch(()=>{});throw e;}
}
export async function readSources(client) {
  const rows=(await client.query("SELECT name,revision,body::text AS raw,sha256 FROM jdy_versions WHERE current_version")).rows;
  const snapshots={};
  for(const name of Object.keys(forms)){
    const row=rows.find(r=>r.name===name);
    if(!row || row.sha256!==hash(row.raw)) throw Error("简道云数据库快照缺失或校验失败 "+name);
    const value=JSON.parse(row.raw);
    checkSnapshot(name,value);
    snapshots[name]=value;
  }
  const pair=rows.filter(r=>["production-materials","outsourcing-orders"].includes(r.name));
  if(pair[0].revision!==pair[1].revision) throw Error("委外和物料版本不一致");
  return snapshots;
}
export function localSource(dir,name){
  const file=join(dir,name+".json");
  return existsSync(file)?JSON.parse(readFileSync(file,"utf8")):null;
}
export async function startSources(dir, config=process.env.SUPPLY_STORAGE_CONFIG){
  const url=config && JSON.parse(readFileSync(config,"utf8")).records;
  if (!url && existsSync(join(dir,".records-active"))) throw Error("缺少已启用的业务数据库配置");
  const pool=url?new pg.Pool({connectionString:url,application_name:"supply-records",max:2,
    connectionTimeoutMillis:6000,statement_timeout:30000,idleTimeoutMillis:15000}):null;
  pool?.on("error",()=>console.error("[records] connection lost"));
  const snapshots=pool?await readSources(pool):{};
  const get=name=>snapshots[name] ?? localSource(dir,name);
  async function publish(batch){
    for(const [name,value] of Object.entries(batch))checkSnapshot(name,value,get(name));
    if(pool){
      const client=await pool.connect();
      try{await commitSource(client,batch);}finally{client.release();}
    }
    // JSON copies support legacy readers. Production reads the committed database on every boot.
    for(const [name,value] of Object.entries(batch)){
      const file=join(dir,name+".json"),tmp=file+"."+randomUUID()+".tmp";
      try{writeFileSync(tmp,JSON.stringify(value),{mode:0o600,flag:"wx"});renameSync(tmp,file);}
      catch(error){try{unlinkSync(tmp);}catch{} if(!pool)throw error;console.error("[records] compatibility file failed",name);}
    }
    Object.assign(snapshots,batch);
  }
  async function run(names,task){
    try{return await task();}
    catch(error){
      if(pool)await pool.query("INSERT INTO jdy_failures(name) SELECT unnest($1::text[]) ON CONFLICT(name) DO UPDATE SET failed_at=now(), failures=jdy_failures.failures+1",[names]).catch(()=>{});
      const at=get(names[0])?.syncedAt;
      console.error("[jdy] refresh failed",names.join(","),error.code||"sync_error");
      throw new Error(at?"简道云同步失败，保留上次成功数据（"+new Date(at).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})+"）":"简道云同步失败，尚无已验证的数据");
    }
  }
  async function status(){
    if(!pool)return {enabled:false};
    const rows=(await pool.query(`SELECT v.name,v.synced_at AS "lastSuccessAt",v.saved_at AS "storedAt",
      f.failed_at AS "lastFailureAt",coalesce(f.failures,0) AS failures
      FROM jdy_versions v LEFT JOIN jdy_failures f USING (name) WHERE v.current_version ORDER BY v.name`)).rows;
    return {enabled:true,sources:rows};
  }
  async function draft(userId,kind,input){
    if(!pool)throw Object.assign(Error("当前未启用数据库草稿"),{statusCode:503});
    if(!userId||!["launch","demand"].includes(kind))throw Object.assign(Error("无权读取草稿"),{statusCode:403});
    if(input===undefined){
      const {rows}=await pool.query("SELECT body,version::text,updated_at FROM user_drafts WHERE user_id=$1 AND kind=$2",[userId,kind]);
      return rows[0]||{body:null,version:"0"};
    }
    if(!/^\d{1,16}$/.test(input?.version)||!(input.body===null||(typeof input.body==="object"&&!Array.isArray(input.body))))
      throw Object.assign(Error("草稿格式无效"),{statusCode:400});
    const body=input.body===null?null:JSON.stringify(input.body);
    const args=[userId,kind,body];
    const {rows}=String(input.version)==="0" ?
      await pool.query("INSERT INTO user_drafts(user_id,kind,body,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING RETURNING version::text,updated_at",args) :
      await pool.query("UPDATE user_drafts SET version=version+1,body=$3,updated_at=now() WHERE user_id=$1 AND kind=$2 AND version=$4 RETURNING version::text,updated_at",[...args,input.version]);
    if(!rows.length)throw Object.assign(Error("其他设备已更新草稿，暂存本机"),{statusCode:409});
    return rows[0];
  }
  return {get,publish,run,status,draft,enabled:!!pool,close:()=>pool?.end()};
}
