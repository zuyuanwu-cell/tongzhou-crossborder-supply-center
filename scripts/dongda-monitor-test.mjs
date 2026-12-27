import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {selfIds} from "../server/ru-warehouse-scope.js";
import {openDongdaChecks} from "../server/wms-adapters.js";
import {applyDongda,readDongda,checkState,labelFor,linkAccounts,createDongdaMonitor} from "../server/dongda-monitor.js";
const id=selfIds[1],t=Date.now();
const fake=(n,props={})=>({id:String(n),platform:"ozon",account:"S"+n,alias:"XX-RUOZ6001",enabled:true,canCheck:true,expiration:"0000-00-00 00:00:00",secret:"never-keep-this",...props});
const wait=()=>Promise.resolve();
const ok={state:1,message:"Success"},oz={state:0,message:"7:Api-key has expired, generate a new one"};
const wb={state:0,message:"401 unauthorized: invalid api access token: token is expired"};
assert.equal(checkState(oz),"expired");
assert.equal(checkState(wb),"expired");
for(const message of ["session expired","timeout","token expired 429","登录失效","未知错误","Unauthorized","Forbidden"])assert.equal(checkState({state:0,message}),"error");
for(const connection of [{id:selfIds[0]},{id,warehouseCode:"DD001",providerId:"yunwms_ru",baseUrl:"https://other.invalid",credentials:{appKey:"a",token:"b"}}])await assert.rejects(()=>openDongdaChecks(connection));
let calls=0;
const api={list:async page=>({total:4,rows:page===1?[fake(1),fake(2,{enabled:false})]:[fake(3,{expiration:"2027-01-03 09:00:00"}),fake(4)]}),
 check:async n=>{calls++;assert.notEqual(n,"2");return n==="1"?oz:n==="4"?wb:ok}};
const rows=await readDongda(api,wait);
assert.equal(calls,3);
assert.equal(rows[0].expiresAt,"");
assert.equal(rows[2].expiresAt,"2027-01-03T01:00:00.000Z");
assert.equal(labelFor({...rows[2],checkedAt:"2026-12-27T00:00:00Z"},Date.parse("2026-12-27T00:01:00Z")),"即将到期");
assert.equal(labelFor({...rows[2],checkedAt:new Date(t-13*3600000).toISOString()}),"数据已过时");
assert.equal(labelFor(rows[0]),"密钥已过期");
assert.equal(labelFor(rows[1]),"已禁用");
assert(!JSON.stringify(rows).includes("never-keep-this"));
const shops=["S1","S2","S3"].map(rawName=>({rawName,key:rawName,warehouseIds:[id],platform:"OZON"}));
assert.deepEqual(linkAccounts(rows,shops).map(x=>x?.key),["S1","S2","S3",undefined]);
assert(!linkAccounts([rows[0],{...rows[0],id:"9"}],shops)[0]);
assert(!linkAccounts([rows[0]],[{...shops[0],platform:"wildberries"}])[0]);
for(const admin of [true,false]){
 const data={grants:[{key:"S1",kind:"dd"},{key:"S2",kind:"sn"}],admin};
 applyDongda(data,{rows,lastSuccess:"today"},shops);
 assert.equal(data.grants[0].label,"密钥已过期");
 assert.equal(data.grants.length,admin?3:2);
 assert.equal(!!data.dongda,admin);
 assert(!data.grants.some(g=>g.account==="S2"||g.account==="S3"));
}
const cacheDir=mkdtempSync(join(tmpdir(),"tz-dongda-test-"));
try{
 let fail=false;
 const monitor=createDongdaMonitor({cacheDir,wait,connect:async()=>fail?{...api,list:async()=>({total:4,rows:[fake(1)]})}:api});
 const a=monitor.start();assert.equal(a,monitor.start());await a;
 assert.equal(monitor.snapshot().rows.length,4);assert(!monitor.canStart());
 fail=true;await monitor.start();assert(monitor.snapshot().lastError);assert.equal(monitor.snapshot().rows.length,4);
 const cache=readFileSync(join(cacheDir,"dongda-shop-monitor.json"),"utf8");
 assert(!cache.includes("never-keep-this")&&!cache.includes("generate a new one"));
 const retried=await readDongda({list:async()=>({total:1,rows:[fake(1)]}),check:async()=>{throw Error("offline")}},wait);
 assert.equal(retried[0].result,"error");
}finally{unlinkSync(join(cacheDir,"dongda-shop-monitor.json"));rmdirSync(cacheDir)}
console.log("Dongda authorization monitor PASS");
