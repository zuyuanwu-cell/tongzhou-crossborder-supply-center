import assert from "node:assert/strict";
import fs from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import pg from "pg";
import {randomBytes} from "node:crypto";
import {startSources,commitSource,readSources,forms} from "../../server/jdy-store.js";
import {capture,recordKey,recoverRecords} from "../../server/business-records.js";
import {fetchJdyDataList} from "../../server/jiandaoyun-client.js";

const url="postgres://postgres@127.0.0.1:56129/records_test";
const db=new pg.Client({connectionString:url});
await db.connect();
const root=fs.mkdtempSync(join(tmpdir(),"records-test-"));
const put=(f,data)=>fs.writeFileSync(join(root,f),JSON.stringify(data));
const old=globalThis.fetch;
let source;
try{
  assert.equal((await db.query("SELECT current_database() AS db")).rows[0].db,"records_test");
  await db.query("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='tz_records_runtime') THEN CREATE ROLE tz_records_runtime LOGIN;CREATE ROLE tz_records_writer LOGIN;END IF; END $$;");
  await db.query(fs.readFileSync(new URL("records.sql",import.meta.url),"utf8"));
  await db.query("TRUNCATE jdy_versions,jdy_failures,business_records,business_documents,record_checks");
  const snapshots=Object.fromEntries(Object.entries(forms).map(([k,cols])=>[k,{
    source:"jiandaoyun",syncedAt:"2026-12-10T06:00:00Z",...Object.fromEntries(cols.map(f=>[f,f==="byOrderNo"?{A:"一"}:[{id:1}]]))
  }]));
  await db.query("SET ROLE tz_records_runtime");
  await commitSource(db,snapshots,true);
  assert.equal((await db.query("SELECT count(*) FROM jdy_rows")).rows[0].count,"16");
  const config=join(root,"active.cfg");put("active.cfg",{records:url.replace("postgres@","tz_records_runtime@")});
  put("products.json",{source:"sample",productBase:[]});
  source=await startSources(root,config);
  assert.equal(source.get("products").source,"jiandaoyun");
  const products={...snapshots.products,syncedAt:"2026-12-12T06:00:00Z",productBase:[{id:3}]};
  await source.publish({products});
  await assert.rejects(source.publish({products:snapshots.products}));
  await assert.rejects(source.publish({products:{...products,productBase:[]}}));
  await assert.rejects(source.publish({products:{...products,source:"sample"}}));
  await assert.rejects(commitSource(db,{"outsourcing-orders":{...snapshots["outsourcing-orders"],orders:[{id:7}]},"production-materials":{...snapshots["production-materials"],byOrderNo:{}}}));
  assert.deepEqual((await readSources(db))["outsourcing-orders"],snapshots["outsourcing-orders"]);
  await assert.rejects(source.run(["products"],async()=>{throw Error("network down")}));
  assert.equal((await db.query("SELECT count(*) FROM jdy_failures")).rows[0].count,"1");
  await source.close();
  fs.unlinkSync(join(root,"products.json"));
  source=await startSources(root,config);
  assert.deepEqual(source.get("products"),products);
  await source.publish({products});
  assert.equal((await db.query("SELECT count(*) FROM jdy_failures")).rows[0].count,"0");
  await assert.rejects(db.query("SELECT * FROM business_documents"),{code:"42501"});
  await db.query("RESET ROLE; SET ROLE tz_records_writer");
  const key=recordKey(randomBytes(32));
  put("users.json",{users:[{id:"one",password:"never-index"}],roles:[]});
  put("warehouse-tickets.json",{tickets:[{id:"A",text:"工单"}]});
  fs.mkdirSync(join(root,"after-sales-uploads"));fs.writeFileSync(join(root,"after-sales-uploads","01"),randomBytes(426));
  assert.equal((await capture(db,root,key)).changed,3);
  assert.equal((await capture(db,root,key)).changed,0);
  assert(!JSON.stringify((await db.query("SELECT item FROM business_records")).rows).includes("never-index"));
  put("warehouse-tickets.json",{tickets:[{id:"B",text:"新版"}]});
  assert.equal((await capture(db,root,key)).changed,1);
  fs.writeFileSync(join(root,"warehouse-tickets.json"),"{");
  await assert.rejects(capture(db,root,key));
  assert.deepEqual((await db.query("SELECT item_key FROM business_records WHERE collection='warehouse-tickets.tickets'")).rows,[{item_key:"B"}]);
  await assert.rejects(recoverRecords(db,randomBytes(32)));
  const dest=join(root,"restore");
  assert.equal(await recoverRecords(db,key,dest),3);
  assert.equal(JSON.parse(fs.readFileSync(join(dest,"warehouse-tickets.json"))).tickets[0].id,"B");
  assert.deepEqual(fs.readFileSync(join(dest,"users.json")),fs.readFileSync(join(root,"users.json")));
  await assert.rejects(recoverRecords(db,key,dest));
  process.env.JIANYUN_API_KEY="test-only";
  for(const val of [{}, {data:[],code:500}, {data:[],total:2}, {data:[{id:"same"}]}, {data:[{}]}]){
    globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify(val)});
    await assert.rejects(fetchJdyDataList({}, {limit:1}));
  }
  const arr=[{data:[{id:"a"}]},{data:[{id:"b"}]},{data:[]}];
  globalThis.fetch=async()=>({ok:true,text:async()=>JSON.stringify(arr.shift())});
  assert.equal((await fetchJdyDataList({}, {limit:1})).length,2);
  console.log("PASS: atomic publication, empty and partial data, restart without files, API failures, permissions, incremental refresh, authenticated restore");
}finally{globalThis.fetch=old;await source?.close();await db.end();fs.rmSync(root,{recursive:true,force:true});}
