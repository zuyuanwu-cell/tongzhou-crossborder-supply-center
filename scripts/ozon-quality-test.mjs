import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openQualityStore } from "../server/ozon-quality-store.js";
import { qualityService } from "../server/ozon-quality.js";
import { approved, fields, requirements, original } from "../server/ozon-quality-fields.js";
import { createOzonIntegrationService } from "../server/ozon-integration.js";
import { hasPermission } from "../server/access-control.js";

const dir=mkdtempSync(join(tmpdir(),"ozon-quality-"));
const pdf=Buffer.from("%PDF-1.7\nfixture\n%%EOF");
let db=await openQualityStore(dir);
const shops=["a","b","c"].map(id=>({id,account:id,name:id}));
const src=["R1","R2"].map(id=>({id,sku:id,qualificationCategory:"俄罗斯EAC",qualificationName:id,files:[{name:"doc.pdf",id:"1"}]}));
const users={a:{id:"a",role:"admin"},b:{id:"b",role:"direct"}};
let write=false, revoke=false, submitted=[], calls=[], duringValidation, duringCreate, receipt, existing=false;
const cert={certificate_id:302,status_code:"approved",certificate_number:"  00-Q c "};
const ozon={
  qualityStores:user=>user.id==="a"?shops:shops.slice(1,2),
  async qualityRequest(user,id,op,body){
    calls.push(op);
    if(op==="list"){
      assert.deepEqual(body,{page:1,page_size:100,status:"approved"});
      if(id==="c")return {};
      return {result:{page_count:1,certificates:id==="a"||existing?[cert]:[]}};
    }
    assert.equal(body.params.files[0].file_content,pdf.toString("base64"));
    assert.deepEqual(body.params.skus,[]);
    assert.deepEqual(body.params.expired_date,{infinite:true});
    if(op==="params"){duringValidation?.();return {params:[{name:"number",required:true}]};}
    assert.equal(op,"create"); submitted.push([id,body.params.number]);
    duringCreate?.();
    if(receipt instanceof Error)throw receipt;
    return receipt||{status:"COMPLETED",certificate_id:905};
  }
};
const boot=()=>qualityService({db,ozon,actorFor:id=>users[id],recordsFor:user=>user.id==="a"?src:src.slice(0,1),
  allowed:(user,key)=>!(revoke && key==="ozon_quality_submit"),mayWrite:()=>write,fetchOriginal:async()=>pdf,schedule:()=>{}});
let s=boot();
const save=(number,id="R1",version=0,files=[{index:0,name:"doc.pdf"}])=>s.save("a",id,{version,fields:{
  number,name:"QC",certificate_type:"DECLARATION",certificate_country:"RU",accordance_type:"EAEU",issue_date:"2026-01-01",infinite:true},files});
const preview=(storeIds=["b"],recordIds=["R1"],user="a")=>s.preview(user,{storeIds,recordIds,versions:Object.fromEntries(s.info(user).records.map(r=>[r.id,r.version]))});
const confirm=(p,user="a",count=1)=>s.confirm(user,{previewId:p.id,confirmed:true,count});
try {
  const client=createOzonIntegrationService({initialState:{},save:()=>{},fetchImpl:async(url,opts)=>{
    assert.equal(opts.redirect,"error");assert.equal(url,"https://api-seller.ozon.ru/v1/product/certificate/list");
    return {ok:true,text:async()=>"{}"};
  }});
  const store=client.upsertStore({name:"test",apiKey:"PRIVATE",clientId:"1234"},users.a);
  assert.equal(client.qualityStores(users.b).length,0);
  assert.equal(JSON.stringify(client.qualityStores(users.a)).includes("PRIVATE"),false);
  await client.qualityRequest(users.a,store.id,"list",{});
  await assert.rejects(client.qualityRequest(users.a,store.id,"bind",{}));
  await assert.rejects(client.qualityRequest(users.b,store.id,"list",{}));
  assert(!hasPermission({user:users.b},"ozon_quality_submit"));
  assert.throws(()=>s.info("absent"));
  await assert.rejects(preview(["a"],["R1"],"b"));
  await assert.rejects(preview(["b"],["R2"],"b"));
  await assert.rejects(original({url:"https://files.jiandaoyun.com.example.org/file.pdf"}));
  assert.throws(()=>db.putFile("x.png",pdf));
  assert.throws(()=>fields({expiry:"2027-03-01",infinite:true}));
  assert.throws(()=>fields({issue_date:"2026-02-29"}));
  assert.throws(()=>requirements({params:[{name:"product_type",required:true,variants:[{value:"UNKNOWN"}]}]},{product_type:"UNKNOWN"}));
  await assert.rejects(approved(()=>({result:{page_count:2,certificates:[cert]}})));
  await assert.rejects(approved(()=>({result:{page_count:2,certificates:[]}})));
  await assert.rejects(approved(()=>({result:{page_count:1,certificates:[{...cert,status_code:"pending"}]}})));
  assert.equal((await save(" 00-Q c ")).fields.number,"00-Q c");
  await save("00-Q c","R2");
  const ref=s.info("a").records[1].files[0];
  assert.deepEqual(s.download("a","R2",1,ref.sha).bytes,pdf);
  assert.throws(()=>s.download("b","R2",1,ref.sha));
  assert.throws(()=>s.download("a","R2",2,ref.sha));
  await assert.rejects(original({previewOnly:true,url:"https://files.jiandaoyun.com/file.png"}));
  assert.equal((await s.probe("a","a")).count,1);
  await assert.rejects(save("duplicate"));
  assert.deepEqual((await preview(["b"],["R1","R2"])).rows.map(r=>r.state),["conflict","conflict"]);
  const ro=await preview();assert.throws(()=>confirm(ro));assert(calls.every(c=>c==="list"));
  write=true;
  const old=await preview();shops[1].account="new";assert.throws(()=>confirm(old));shops[1].account="b";
  await save("00-Q c","R1",1);assert.throws(()=>confirm(old));
  const p=await preview(["c","a","b"]), other=await preview(["b"],["R1"],"b");
  assert.deepEqual(p.rows.map(r=>r.state),["check_failed","skipped_approved","ready"]);
  assert.throws(()=>confirm(p,"b"));
  const b=confirm(p);
  assert.equal(confirm(p).id,b.id);
  assert.throws(()=>confirm(other,"b"));
  assert.equal(s.detail("b",b.id).rows.length,1);
  await s.drain();
  assert.deepEqual(submitted,[["b","00-Q c"]]);
  assert.equal(s.detail("a",b.id).rows[2].state,"submitted");
  assert.equal((await preview()).rows[0].state,"pending");
  const item=b.rows[2].id;
  assert.throws(()=>s.reconcile("a",item,{approval:"not_received",reason:"没有收到"}));
  s.reconcile("a",item,{approval:"rejected",platformId:"905",reason:"模拟平台驳回"});
  existing=true;
  assert.equal((await preview()).rows[0].state,"skipped_approved");
  existing=false;
  const reduced=confirm(await preview());existing=true;await s.drain();existing=false;
  assert.equal(s.detail("a",reduced.id).rows[0].state,"skipped_approved");
  duringValidation=()=>{revoke=true;};
  const stopped=confirm(await preview()); await s.drain();revoke=false;duringValidation=null;
  assert.equal(s.detail("a",stopped.id).rows[0].state,"blocked");
  assert.equal(submitted.length,1);
  await save("00-Q C","R2",1);
  const two=confirm(await preview(["b"],["R1","R2"]),"a",2);
  duringCreate=()=>s.cancel("a",two.id);receipt=new Error("SECRET");
  await s.drain();duringCreate=null;
  assert.deepEqual(s.detail("a",two.id).rows.map(r=>r.state),["unknown","cancelled"]);
  assert.equal((await preview()).rows[0].state,"pending");
  receipt={status:"COMPLETED"};
  const incomplete=confirm(await preview(["b"],["R2"]));await s.drain();
  assert.equal(s.detail("a",incomplete.id).rows[0].state,"needs_review");
  await save("recover","R2",2);
  const interrupted=confirm(await preview(["b"],["R2"]));
  const sending=db.one("SELECT data FROM items WHERE batch=?",interrupted.id);
  db.transaction(()=>db.saveItem({...sending,state:"sending"}));
  await save("queue","R2",3);
  const queued=confirm(await preview(["b"],["R2"]));
  db.close();db=await openQualityStore(dir);s=boot();await s.drain();
  assert.equal(s.detail("a",interrupted.id).rows[0].state,"unknown");
  assert.equal(s.detail("a",queued.id).rows[0].state,"interrupted");
  assert.equal(submitted.length,3);
  assert(s.history("a").length>0);
  for(const secret of ["SECRET","PRIVATE",pdf.toString("base64")])assert(!readFileSync(join(dir,"certificates.sqlite")).includes(secret));
  console.log("Ozon quality checks passed: access, files, pagination, preview, account and version changes, locks, cancellation, lost receipts, restart");
} finally { db.close();rmSync(dir,{recursive:true,force:true}); }
