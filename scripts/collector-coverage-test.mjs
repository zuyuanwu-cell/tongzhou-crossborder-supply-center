import assert from "node:assert/strict";
import { createCollectorQuality, addDays } from "../server/collector-quality.js";
import { coverageIndex, createCoverageReader, productGaps, productHints, COVERAGE_DAYS } from "../server/collector-coverage.js";

let now=Date.parse("2026-12-27T09:30:00Z");
const day="2026-12-26", old=addDays(day,-86);
const tk = {nodeId:"lin",enabled:true,matched:true,site:"ID",platform:"TikTok Shop",online:true,
  storeId:"10",shopKey:"ID|tiktok|first"};
const tk2 = {...tk,storeId:"11",shopKey:"ID|tiktok|second"};
const sp = {...tk,nodeId:"cloud",platform:"Shopee",storeId:"12",shopKey:"ID|shopee|store",managed:true};
const rules = [tk,tk2].map(s=>({...s,allowed:true,verified:true,ownerId:"lin"}));
const route = {role:"production",revision:"v",stores:rules};
const nodes = ["cloud","lin","test"].map(id=>({id,tikTokRouting:true,tikTokRevision:"v",schedule:{enabled:true}}));
const ctx = {
  center:{listNodes:()=>nodes,storeIndex:()=>[{...tk,nodeId:"test"},tk,tk2,sp]},
  routing:{role:id=>id==="test"?"test":"production",route:()=>route},
  shopee:{protects:id=>id==="cloud",byStore:new Map([["12",{...sp,miaoshouShopId:"112"}]])},
  daily:{tikTokPins:()=>[tk,tk2].map(s=>({...s,miaoshouShopId:"1"+s.storeId}))}
};
const index=()=>coverageIndex(ctx);
assert.deepEqual(index().map(s=>s.nodeId),["lin","lin","cloud"]);
rules[0].allowed=false;assert.equal(index().some(s=>s.storeId==="10"),false);rules[0].allowed=true;
rules[0].verified=false;assert.equal(index()[0].matched,false);rules[0].verified=true;
nodes[1].tikTokRevision="stale";assert.equal(index()[0].running,true);nodes[1].tikTokRevision="v";
let reads=0;
const read=createCoverageReader({now:()=>now,performance:{listCollectorActivity(){
  reads++;return [{shop_id:"112",site:"ID",platform:"shopee",day:old},
    {shop_id:"110",site:"MY",platform:"tiktok",day:day},{shop_id:"111",site:"ID",platform:"tiktok",day}];
}}, reviews:{list:async()=>[old,day].map(start=>({key:tk.shopKey,start,end:start})),
  missingImageDays:async()=>[{key:tk.shopKey,day}]}});
const coverage=await read(index());await read(index());assert.equal(reads,1);
assert.deepEqual([...coverage.days.get(sp.shopKey)],[old]);
const q=createCollectorQuality({primaryNodeId:"cloud",now:()=>now});
const complete=(date)=>({date,shopKey:tk.shopKey,platform:"TikTok",salesChannel:"TIKTOK_SHOP",
  definitionVersion:"tiktok-shop-overview-v3",payAmount:10,orderCount:2,visitors:4,impressions:20,
  fieldSources:{visitors:"ziniao"}});
const evalRows=(metrics=[])=>q.evaluate({storeIndex:index(),metrics,coverageDays:COVERAGE_DAYS,activity:coverage.days});
const evaluation=evalRows([{...complete(day),salesChannel:"TOKOPEDIA"}]);
const row=evaluation.rows.find(r=>r.shopKey===tk.shopKey);
assert.equal(row.cells[day].status,"missing");
assert.equal(row.cells[old].status,"missing");
assert.ok(!row.cells[addDays(old,1)]);
const planned=q.plan(evaluation);
assert.deepEqual(planned.actions.map(a=>a.storeIds.length),[1,1,1]);
assert.ok(planned.actions.every(a=>a.dates.length<=7 && a.nodeId!=="test"));
const repair=planned.actions.find(a=>a.storeIds.includes("10"));
assert.deepEqual(repair.dates,[day]);
assert.deepEqual(q.repairDates(tk.shopKey,[day],[complete(day)]),[]);
assert.deepEqual(q.repairDates(tk.shopKey,[old],[]),[old]);
assert.ok(q.plan(evalRows([complete(day)])).actions.some(a=>a.storeIds[0]==="10" && a.dates.includes(old)));
assert.equal(evalRows([complete(old)]).rows.find(r=>r.routed && r.shopKey===tk.shopKey).cells[old],undefined);
const incomplete={...complete(old),payAmount:null};
assert.equal(evalRows([incomplete]).rows.find(r=>r.shopKey===tk.shopKey).cells[old].status,"incomplete");
const snapshot={at:now,rows:productGaps(evaluation,coverage,now)};
assert.deepEqual(snapshot.rows.find(r=>r.storeId==="10").pictures,[day]);
assert.deepEqual(snapshot.rows.find(r=>r.storeId==="11").missing,[day]);
assert.deepEqual(productGaps(evaluation,{...coverage,periods:null},now),[]);
assert.equal(productHints(snapshot,route,"lin",now).length,2);
assert.deepEqual(productHints(snapshot,route,"test",now),[]);
assert.deepEqual(productHints(snapshot,route,"lin",now+720000),[]);
rules[0].ownerId="other";assert.equal(productHints(snapshot,route,"lin",now).length,1);rules[0].ownerId="lin";
const tries=()=>q.plan(evalRows()).actions.map(a=>a.storeIds[0]);
const fail=id=>q.confirmAttempt("lin",{id,repairKeys:repair.keys.map(k=>({...k,storeId:"10"}))},
  {dates:[day],stores:[{storeId:"10",status:"failed",stage:"window_open",failureCategory:"bridge"}]});
fail("1");fail("1");assert.ok(!tries().includes("10") && tries().includes("11"));
now+=30*60000;assert.ok(tries().includes("10"));fail("2");
now+=31*60000;assert.ok(!tries().includes("10"));
now+=30*60000;assert.ok(tries().includes("10"));
assert.equal(q.plan(evalRows(),{activeCommands:()=>[{}]}).actions.length,0);
q.recordAttempts(repair.keys,{nodeId:"lin",commandId:"3"});
const latest=()=>q.plan(evalRows()).actions.some(a=>a.storeIds.includes("10") && a.dates.includes(day));
now+=44*60000;assert.equal(latest(),false);now+=60000;assert.equal(latest(),true);
console.log("PASS coverage: owner, tests excluded, site, 90-day evidence, channel, no blind history, isolation, holds, image hints and rechecks");
