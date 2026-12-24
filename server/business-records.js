import fs from "node:fs";
import { join } from "node:path";
import { createCipheriv,createDecipheriv,randomBytes,hkdfSync } from "node:crypto";
import { gzipSync,gunzipSync } from "node:zlib";
import { forms,hash } from "./jdy-store.js";

// Capture every operational JSON document. Skip obsolete imports, derived indexes and
// the order mirror already in the ledger. Vendor credentials never enter the row index.
const skipped=new Set([...Object.keys(forms),"action-log","orders-sync","ozon-integration","performance-analytics-materialized.meta"]);
const dirs=new Set(["warehouse-rent","collector-quality","warehouse-ticket-uploads","after-sales-uploads","user-feedback",
  "catalog-images-private","stockup-dispatch-documents","ai-uploads","wms-product-attribute-images",
  "wms-product-attribute-jobs","miaoshou-order-alias-jobs","movement-review","collector-releases"]);
export function listSources(root) {
  const files=new Map();
  function walk(relative){
    for(const file of fs.readdirSync(join(root,relative),{withFileTypes:true})){
      if(file.name.startsWith(".") || /\.(tmp|bak|lock|part)$/i.test(file.name))continue;
      const path=relative?relative+"/"+file.name:file.name;
      if(file.isDirectory() && (relative || dirs.has(file.name))){walk(path);continue;}
      if(!file.isFile() || (!relative && (!/^[a-z0-9.-]+\.json$/i.test(path)||skipped.has(path.slice(0,-5)))))continue;
      const st=fs.statSync(join(root,path),{throwIfNoEntry:false});
      if(st)files.set(path,{stamp:[st.size,st.mtimeMs,st.ino].join(":"),modified:st.mtime,
        dataset:relative?relative.split("/")[0]:path.slice(0,-5)});
    }
  }
  walk("");
  return files;
}
export function recordKey(master) {
  if(master.length!==32)throw Error("Invalid key");
  return Buffer.from(hkdfSync("sha256",master,Buffer.alloc(0),"tongzhou-records-v1",32));
}
export function encode(data,key,path){
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(path));
  const content=Buffer.concat([cipher.update(gzipSync(data,{level:2})),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),content]);
}
export function decode(data,key,path){
  const cipher=createDecipheriv("aes-256-gcm",key,data.subarray(0,12));
  cipher.setAAD(Buffer.from(path));cipher.setAuthTag(data.subarray(12,28));
  return gunzipSync(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]));
}
const collections={
  "after-sales":["tickets","uploads","drafts","settlementBatches","settlementReversals"],
  "warehouse-tickets":["tickets","uploads"],"distributor-applications":["applications"],
  "product-launch-requests":["requests"],"stockup-plans":["plans"],"stockup-decisions":["decisions"],
  "sku-coding":["rules","reservations"],"order-analysis-settings":["projectGroups","projectGroupTeams","shopAssignments","shopAliases","shopMiaoshouBindings"],
  "overseas-inventory-reconciliation":["orders","claims","monthlyHistory","warehouseStates"],
  "inventory-snapshots":["snapshots","versions","openingSnapshots"],"legacy-opening-snapshots":["byDate"],
  "annual-warehouse-review":["months"],"monthly-warehouse-evidence":["months"],
  "warehouse-sync":["inventory","products"],"stockup-sync":["orders","monthlyReceipts"],
  "warehouse-rent":["bills","lines","lots","history","windows"],"miaoshou-listing-drafts":["drafts"],
  "miaoshou-order-alias-jobs":["jobs"],"wms-stockup-pushes":["tasks"],"wms-product-price-sync":["history"],
  "sync-scheduler":["tasks"],"order-sync-jobs":["jobs"],"agent-deletions":["deletions"],
  "shop-daily-ingest-idempotency":["entries"],"collector-quality":["evidence","failureEvidence","actions","attempts","storeHolds"],
};
const pick=(x,fields)=>Object.fromEntries(fields.filter(k=>x?.[k]!==undefined).map(k=>[k,x[k]]));
export function indexRows(path,dataset,doc) {
  const out=[];
  function add(collection,values,fields=null,prefix=""){
    if(!values || typeof values!=="object")return;
    const used=new Set();
    for(const [index,value] of Object.entries(values)){
      const key=String(Array.isArray(values)?value?.id??value?.key??index:index);
      let id=prefix+((key.length>220 || key.includes("\u0000"))?hash(key):key);
      while(used.has(id))id+="."+index;
      used.add(id);
      out.push({collection:dataset+"."+collection,item_key:id,item:JSON.stringify(fields?pick(value,fields):value)});
    }
  }
  if(path===dataset+".json" || (dataset==="warehouse-rent" && path.endsWith(".json")) || path==="collector-quality/quality.json"){
    for(const k of collections[dataset]||[])add(k,doc[k]);
  }
  // Keep descriptions, author identities and filenames in the encrypted document only.
  if(dataset==="user-feedback" && path.endsWith("/record.json")) {
    add("items",[doc],["id","createdAt","updatedAt","status","bytes"]);
  }
  if(dataset==="users"){
    add("users",doc.users,["id","username","displayName","role","status","enabled","dataScopes","updatedAt"]);
    add("roles",doc.roles,["id","name","permissions","enabled"]);
  }
  if(dataset==="warehouse-connections")add("connections",doc,["id","name","country","providerId","businessScope","status"]);
  if(dataset==="miaoshou-shops")add("shops",doc.shops,["shopId","name","platform","id","country","shopName"]);
  if(dataset==="collector-center"){
    add("nodes",doc.nodes,["id","alias","lastSeenAt","lastHeartbeatAt","platforms","schedule"]);
    for(const [node,n] of Object.entries(doc.nodes||{})){
      for(const kind of ["runs","commands","logs"])add(kind,n[kind],
        ["id","type","status","createdAt","startedAt","finishedAt","completedAt","level","at","errorCode","failureCategory"],node+"/");
    }
  }
  if(dataset==="collector-incidents")add("events",doc.events,["at","key","kind","status","type","since"]);
  return out;
}
async function indexDocument(client,path,rows){
  await client.query("CREATE TEMP TABLE IF NOT EXISTS incoming_records (collection text,item_key text,item text) ON COMMIT DELETE ROWS");
  for(let i=0;i<rows.length;i+=1000){
    await client.query("INSERT INTO incoming_records SELECT * FROM json_to_recordset($1::json) AS t(collection text,item_key text,item text)",[JSON.stringify(rows.slice(i,i+1000))]);
  }
  await client.query(`DELETE FROM business_records b WHERE path=$1 AND NOT EXISTS
    (SELECT 1 FROM incoming_records i WHERE i.collection=b.collection AND i.item_key=b.item_key)`,[path]);
  await client.query(`INSERT INTO business_records(path,collection,item_key,item)
    SELECT $1,collection,item_key,item::json FROM incoming_records
    ON CONFLICT(path,collection,item_key) DO UPDATE SET item=excluded.item,updated_at=now()
    WHERE business_records.item::text IS DISTINCT FROM excluded.item::text`,[path]);
}
export async function capture(client,root,key,{verify=false}={}){
  const files=listSources(root);
  const old=new Map((await client.query("SELECT path,stamp,sha256 FROM business_documents WHERE retired_at IS NULL")).rows.map(x=>[x.path,x]));
  let changed=0,errors=0;
  for(const [path,m] of files){
    const prev=old.get(path);old.delete(path);
    if(prev?.stamp===m.stamp && !verify)continue;
    try{
      const filename=join(root,path);
      // A scan can take minutes on its first pass. Pin one complete file generation,
      // even if an atomic publisher replaces its directory entry while we read.
      const fd=fs.openSync(filename,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW||0));
      let buf;
      try{
        const st=fs.fstatSync(fd);
        if(!st.isFile())throw Error("not a regular file");
        m.stamp=[st.size,st.mtimeMs,st.ino].join(":");
        m.modified=st.mtime;
        buf=fs.readFileSync(fd);
        const end=fs.fstatSync(fd);
        if(end.size!==buf.length || end.mtimeMs!==st.mtimeMs)throw Error("changed during read");
      }finally{fs.closeSync(fd);}
      const digest=hash(buf);
      if(prev?.sha256===digest){
        if(prev.stamp!==m.stamp) await client.query("UPDATE business_documents SET stamp=$2,modified_at=$3 WHERE path=$1",[path,m.stamp,m.modified]);
        continue;
      }
      const doc=path.endsWith(".json")?JSON.parse(buf.toString("utf8")):null;
      if(path.endsWith(".json") && (!doc || typeof doc!=="object"))throw Error("invalid");
      const rows=doc?indexRows(path,m.dataset,doc):[];
      const payload=encode(buf,key,path);
      await client.query("BEGIN");
      try {
        await client.query(`INSERT INTO business_documents(path,dataset,stamp,sha256,bytes,modified_at,payload)
          VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(path) DO UPDATE SET stamp=excluded.stamp,
          sha256=excluded.sha256,bytes=excluded.bytes,modified_at=excluded.modified_at,
          payload=excluded.payload,committed_at=now(),retired_at=NULL`,[path,m.dataset,m.stamp,digest,buf.length,m.modified,payload]);
        if(rows.length || (prev && doc))await indexDocument(client,path,rows);
        await client.query("COMMIT");changed++;
      } catch(err){await client.query("ROLLBACK").catch(()=>{});throw err;}
    }catch(e){errors++;console.error("capture_error",m.dataset,e.code||e.name);}
  }
  for(const [path] of old){
    if(!path.includes("/")){errors++;console.error("source_missing",path);continue;}
    await client.query("UPDATE business_documents SET retired_at=now() WHERE path=$1 AND retired_at IS NULL",[path]);
  }
  if(errors)throw Error("Documents pending: "+errors);
  await client.query(`INSERT INTO record_checks(name,last_ok,file_count,changed) VALUES('capture',now(),$1,$2)
    ON CONFLICT(name) DO UPDATE SET last_ok=now(),file_count=$1,changed=$2,failures=0`,[files.size,changed]);
  return {files:files.size,changed};
}
export async function recoverRecords(client,key,destination=null){
  const paths=(await client.query("SELECT path FROM business_documents WHERE retired_at IS NULL ORDER BY path")).rows;
  if(destination)fs.mkdirSync(destination,{mode:0o700});
  for(const {path} of paths){
    if(path.split(/[\\/]/).some(x=>!x||x==="."||x===".."||x.includes(":")))throw Error("Invalid path");
    const row=(await client.query("SELECT payload,sha256 FROM business_documents WHERE path=$1",[path])).rows[0];
    const data=decode(row.payload,key,path);
    if(hash(data)!==row.sha256)throw Error("Digest mismatch");
    if(destination){
      const file=join(destination,path);
      fs.mkdirSync(join(file,".."),{recursive:true,mode:0o700});
      fs.writeFileSync(file,data,{mode:0o600,flag:"wx"});
    }
  }
  return paths.length;
}
