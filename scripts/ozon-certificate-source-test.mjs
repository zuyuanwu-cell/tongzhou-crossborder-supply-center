import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { qualityPermit } from "../server/ozon-quality-permit.js";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { candidate, kindOf } from "../server/ozon-certificate-source.js";
import { JIANYUN_FORMS } from "../server/field-mapping.js";
import { normalizeQualifications,projectQualificationSnapshot } from "../server/normalize-qualifications.js";
import { requirements } from "../server/ozon-quality-fields.js";
import { openQualityStore } from "../server/ozon-quality-store.js";
import { qualityService } from "../server/ozon-quality.js";

const folder=mkdtempSync(join(tmpdir(),"ozon-permit-")),path=join(folder,"permit.json"),account="a".repeat(64);
try {
  const check=(id="one",value=account,env={})=>qualityPermit(id,value,env,path);
  assert.equal(check(),false);
  writeFileSync(path,"{");
  assert.equal(check(),false);
  writeFileSync(path,JSON.stringify({enabled:true,stores:["one:"+account]}));
  assert.equal(check(),true);assert.equal(check("two"),false);assert.equal(check("one","b".repeat(64)),false);
  assert.equal(check("one",account,{OZON_QUALITY_WRITE:"0"}),false);
  assert.equal(check("one",account,{OZON_QUALITY_WRITE:"1",OZON_QUALITY_VERIFIED_STORES:"one:"+account}),true);
} finally { rmSync(folder,{recursive:true,force:true}); }
const f=JIANYUN_FORMS.qualifications.fields;
const raw=(i,category="俄罗斯EAC",no="ЕАЭС N RU Д-CN.РА01.В.00123/26")=>({
  _id:"doc"+i,[f.sku]:"sku"+i,[f.productName]:"产品"+i,[f.qualificationCategory]:category,
  [f.factory]:"工厂",[f.certificateNumber]:{value:no},[f.effectiveDate]:"2026-01-01T16:00:00Z",
  [f.expiryDate]:"2031-01-01T16:00:00Z",[f.dateCheck]:"已核验",[f.termType]:"固定期限",
  [f.files]:[{name:i+".pdf",url:"https://files.jiandaoyun.com/"+i+".pdf?token=sample"}],
});
const q=normalizeQualifications([raw(1),raw(2),raw(3,"俄罗斯国际认证","KG.11.01.09.001.R.000023.02.26"),
  raw(4,"马来NOT"),{...raw(5),[f.dateCheck]:"证书日期异常"},raw(6,"俄罗斯国际认证","RU.54.НС.01.001.R.000124.05.26")]);
assert.equal(q[0].factory,"工厂");assert.equal(q[0].market,"俄罗斯");
assert.equal(q[0].issuer,"");
assert.equal(projectQualificationSnapshot({qualifications:[{raw:raw(1),issuer:"old"}]}).qualifications[0].certificateNumber,q[0].certificateNumber);
const a=candidate(q[0]), b=candidate(q[2]);
assert.equal(a.fields.issue_date,"2026-01-02");assert.equal(a.fields.expiry,"2031-01-02");assert.equal(a.fields.certificate_type,"DECLARATION");
assert.equal(a.fields.certificate_country,"RU");assert.equal(b.fields.certificate_country,"KG");
assert.equal(b.fields.certificate_type,"CERTIFICATE_OF_REGISTRATION");
assert.equal(b.fields.product_type,"PRODUCTS_SUBJECT_TO_REGISTRATION");assert.equal(candidate(q[5]).fields.certificate_country,"RU");
assert(!a.problem && !b.problem);assert(!kindOf(q[3]));assert(candidate(q[4]).problem);
assert(candidate({...q[0],certificateNumber:"INVALID"}).problem);
assert(candidate({...q[0],files:[]}).problem);
assert(candidate({...q[0],files:[...q[0].files,...q[0].files]}).problem);
assert(candidate({...q[0],termType:"待核实"}).problem);
const variants=["RU","BY","AM","KZ","KG","NotEAEU"].map(name=>({name,value:"unknown"}));
const response={params:[{name:"CERTIFICATE_COUNTRY",required:true,variants},{name:"INFINITE",required:true},{name:"EXPIRED_DATE",required:true}]};
requirements(response,{certificate_country:"KG",expired_date:{date:{year:2031,month:1,day:2}}});
assert.throws(()=>requirements(response,{certificate_country:"DE",expired_date:{infinite:true}}));
const dir=mkdtempSync(join(tmpdir(),"ozon-source-")),db=await openQualityStore(dir);
try{
  const writes=[], calls=[];
  let canSubmit=true,visible=q;
  const svc=qualityService({db,allowed:(_,key)=>key!=="ozon_quality_submit" || canSubmit,actorFor:id=>({id,role:"direct"}),
    recordsFor:()=>visible,mayWrite:()=>true,schedule:()=>{},
    fetchOriginal:async()=>Buffer.from("%PDF-1.7\nsample\n%%EOF"),
    ozon:{qualityStores:()=>[{id:"s",account:"account",name:"store"}],
      async qualityRequest(user,id,op,body){
        calls.push(op);
        if(op==="list")return {result:{page_count:0,certificates:[]}};
        if(op==="params")return response;
        assert.equal(op,"create");assert.deepEqual(body.params.skus,[]);writes.push(body.params);return {status:"COMPLETED",certificate_id:65};
      }}});
  const data=svc.info("u");assert.equal(data.records.length,5);
  assert(!JSON.stringify(data).includes("token=sample"));
  const prepare=d=>svc.prepare("u",d.id,{sourceTag:d.sourceTag,version:d.version});
  await assert.rejects(svc.prepare("u","doc4",{}));
  await assert.rejects(prepare(data.records.find(d=>d.id==="doc5")));
  canSubmit=false;await assert.rejects(prepare(data.records[0]));canSubmit=true;
  await assert.rejects(prepare({...data.records[0],sourceTag:"old"}));
  const saved=await Promise.all(data.records.slice(0,3).map(prepare));
  assert.equal((await prepare(data.records[0])).version,1);assert.equal(calls.length,0);
  const preview=()=>svc.preview("u",{recordIds:saved.map(r=>r.id),storeIds:["s"],versions:{doc1:1,doc2:1,doc3:1}});
  const seen=await preview();assert.equal(seen.rows.length,2);assert.deepEqual(seen.rows[0].skus,["sku1","sku2"]);assert.deepEqual(calls,["list"]);
  const confirm=()=>svc.confirm("u",{previewId:seen.id,confirmed:true,count:2});
  assert.throws(()=>svc.confirm("u",{previewId:seen.id,count:2}));
  visible=q.filter(r=>r.id!=="doc2");assert.throws(confirm);visible=q;
  const old=q[1].dateCheck;q[1].dateCheck="证书日期异常";assert.throws(confirm);q[1].dateCheck=old;
  confirm();confirm();assert.equal(writes.length,0);await svc.drain();
  assert.equal(writes.length,2);assert.equal(writes[0].number,q[0].certificateNumber);assert.equal(writes[1].certificate_country,"KG");
  assert.equal(writes[0].issue_date,"2026-01-02T00:00:00Z");
  assert.equal((await preview()).rows[0].state,"pending");
  console.log("Russian Ozon source tests passed: automatic fields, permission, grouping, preflight, staff confirmation, single send");
} finally {db.close();rmSync(dir,{recursive:true,force:true});}
