import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyTikTokOrders } from "../server/tiktok-order-proof.js";
import { prepareReview,projectReview,periodVisible,serveReviews } from "../server/tiktok-link-reviews.js";
import { sendTikTokReviewPage } from "../server/tiktok-review-page.js";
const orderIds = ["1000000000000000001", "1000000000000000002", "1000000000000000003", "1000000000000000004"];
const sellerId = "7000000000000999999";
const storeId = "1234", site = "ID", shopId = "17", shopKey = "ID|tiktok|test";

import { reportShopAccess } from "../server/tiktok-link-reviews.js";
import { resolveShopScope } from "../server/shop-directory.js";

test("授权中台账号与已启用的部门关联，排除全局权限、停用账号和不可见店铺",async()=>{
 const accounts=["店主","获授权人","组长","继承人","全局管理员","停用","隐藏","无日报权限"].map((displayName,i)=>({
   displayName,id:"private-"+i,role:i===2||i===4?"admin":"direct",status:i===5?"disabled":"active",
   rolePermissions:i===7?[]:["shop_daily_view","performance_manage"]
 }));
 const shops=[
   {key:shopKey,displayName:"TZ-运营-不相干的名字1",ownerId:"private-0",viewerIds:["private-1","private-5","private-7"],projectGroup:"店铺目录组"},
   {key:"MY|tiktok|b",projectGroup:"店铺目录组"},
   {key:"ID|tiktok|secret",ownerId:"private-6"}
 ];
 const nodes=[
   {id:"dept1",kind:"department",name:"组织甲",status:"active",memberIds:["private-0","private-2"]},
   {id:"dept2",kind:"department",name:"组织乙",status:"active",memberIds:["private-1"]},
   {id:"archived",kind:"department",name:"已停用",status:"archived",memberIds:["private-3"]},
   {id:"other",kind:"project",status:"draft",name:"草稿",memberIds:["private-0"]},
   {id:"empty",kind:"department",status:"active",name:"空组",memberIds:["private-6"]}
 ];
 const team={name:"店铺目录组",leaderIds:["private-2"],memberIds:["private-3"],inheritUnassignedShops:true};
 const grants={accounts,nodes,scopeFor:(user,shops)=>resolveShopScope({user,directory:{shops,projectGroupTeams:[team]},accounts,canManageAll:false}).visibleShopKeys};
 const visibleShopKeys=new Set(shops.slice(0,2).map(s=>s.key));
 const out=await serveReviews({context:{shops,visibleShopKeys},store:{list:async()=>[]},permissions:{view:true},input:{},
   shopAccess:visible=>reportShopAccess(visible,grants)});
 assert.deepEqual(out.access.groups.map(x=>x.label),["组织甲","组织乙"]);
 assert.deepEqual(out.access.operators.map(o=>[o.label,o.shopKeys]),[["店主",[shopKey]],["获授权人",[shopKey]],["组长",[shopKey,shops[1].key]],["继承人",[shops[1].key]]]);
 assert.equal(out.access.operators[1].groupId,out.access.groups[1].id);
 assert.equal(out.access.operators[3].groupId,"");
 assert(!/private-|secret|不相干|停用|全局管理员|草稿|隐藏/.test(JSON.stringify(out.access)));
 assert.equal(reportShopAccess(shops.slice(0,2),{...grants,includeEmptyGroups:true}).groups.length,3);
});
const context = {
  secret: "unit-test", now: Date.parse("2026-12-21T01:00:00Z"),
  node: { id: "device", status: { stores: [{ storeId, enabled: true, site, platform: "TikTok Shop" }] } },
  directory: [{ key: shopKey, miaoshouShopId: shopId, platform: "tiktok", rawName: "WMS" }],
  master: [{ shopId, site, platform: "tiktok", shopNick: "demo-IDTK1234-999999", status: "normal" }],
  input: { storeId, sellerId, site, orderIds }, pins: [],
  findOrders: ids => ids.slice(0, 3).map((platformOrderSn, i) => ({
    platformOrderSn, site, shopId, platform: "tiktok", orderStartedAt: "2026-12-19T" + (i ? "17" : "16") + ":30:00Z",
  })),
};
const verify = args => verifyTikTokOrders({ ...context, ...args });
const { proof } = verify();
const id="1734000000000000000";
const row={id,title:"测试",orders:1,skuOrders:1,units:1,impressions:64,uniqueImpressions:40,clicks:5,uniqueClicks:4,
  cart:2,cartUsers:2,gmv:1200,ad:{id,title:"测试",cost:2.1,adRevenue:3.2,adOrders:1,campaigns:1}};
const period=start=>({start,end:start,currency:"IDR",rows:[row],adOnly:[],costTotal:2.1,adZone:"+07:00",adCurrency:"USD",
 channels:{tiktok:{orders:1,gmv:1200,visitors:4},tokopedia:{orders:1,gmv:10,visitors:2},total:{orders:2,gmv:1210},
 products:[{id,title:"测试",orders:1,units:2,gmv:10,impressions:9,views:2}]}});
const report={version:1,site,shopId,storeId,collectedAt:new Date(context.now).toISOString(),hits:proof.hits,sample:proof.sample,periods:[period("2026-12-20"),period("2026-12-19")]};
const clone=o=>JSON.parse(JSON.stringify(o));
const ready=(r=report,p=proof)=>prepareReview({proof:p,report:r},context);
test("only covers from that channel's validated listing IDs survive, separate from sales facts",()=>{
 const url="https://p16-oec-sg.ibyteimg.com/tos/goods.jpg?x-signature=test";
 const r=clone(report);
 r.listingImages={tiktok:{[id]:url,"1734000000000000001":url},tokopedia:{[id]:url+"&toko=1"}};
 const result=ready(r);
 assert.deepEqual(result.images,[{channel:"tiktok",id,url},{channel:"tokopedia",id,url:url+"&toko=1"}]);
 assert.deepEqual(result.periods,ready().periods);
 assert.deepEqual(ready({...r,version:2,kind:"daily-backfill"}).images,result.images);
 for(const value of [null,"javascript:bad","https://p.tiktokcdn.com.evil.test/x","https://entry:p@p.tiktokcdn.com/x",
   "http://p.tiktokcdn.com/x",url+"&sessionid=y",url+"a".repeat(2048)]){
   assert.deepEqual(ready({...r,listingImages:{tiktok:{[id]:value}}}).images,[]);
 }
 for(const p of r.periods)p.channels=null;
 assert.deepEqual(ready(r).images,[{channel:"tiktok",id,url}]);
});
test("store proof and dates must match. Period totals come from channel reports",()=>{
 const x=ready().periods[0];assert.equal(x.summary.links,1);assert.equal(x.data.channels.total.orders,2);assert.deepEqual(x.data.issues,[]);
 assert.throws(()=>ready(report,{...proof,hits:5}));assert.throws(()=>ready({...report,site:"MY"}));
 assert.throws(()=>ready({...report,shopId:"2"}));assert.throws(()=>ready({...report,periods:[report.periods[0]]}));
 for(const change of [a=>a.rows.push(row),a=>a.rows[0].id=+id,a=>a.channels.total.orders=1,a=>a.channels.products[0].gmv=11,
  a=>a.rows[0].ad.id="1800000000000000000",a=>a.currency="USD",a=>a.rows[0].orders=-1,a=>a.end="2026-12-21"]){
   const r=clone(report);change(r.periods[0]);assert.throws(()=>ready(r));
 }
});
test("restricted views remove all costs and amounts including channel, ad and traffic sources",()=>{
 const r=clone(report);r.periods[0].rows[0].unexpected="private";const p=ready(r).periods[0].data;
 const a=projectReview(p,{revenue:false,cost:false});assert.equal(a.rows[0].ad,null);
 assert(!JSON.stringify(a).includes("private"));assert(!JSON.stringify(a).includes('"gmv":'));assert(!("costTotal" in a));assert.equal(a.channels.total.orders,2);
 assert(!("adRevenue" in projectReview(p,{cost:true}).rows[0].ad));assert.equal(p.costTotal,2.1);
});
test("missing is not zero. Non-Indonesia data cannot inject Tokopedia",()=>{
 const r=clone(report),p=r.periods[0];p.channels=null;p.rows[0].ad=null;p.costTotal=null;
 const a=ready(r).periods[0];assert(!a.summary.ads);assert.equal(a.data.channels.total.orders,null);assert(a.data.issues.length);
});
test("exact shop/date ACL, missing days and view-only notes fail closed",async()=>{
 const ctx={shops:context.directory,visibleShopKeys:new Set([shopKey]),wholeDays:new Set([JSON.stringify([shopKey,"2026-12-20"])])};
 assert.equal(periodVisible(ctx,shopKey,"2026-12-19","2026-12-20"),false);
 const base={context:ctx,actor:"123",permissions:{view:true},input:{key:shopKey,start:"2026-12-20",end:"2026-12-20"},store:{detail:async()=>({period:1}),list:async()=>[]}};
 assert.equal((await serveReviews(base)).period,1);
 for(const opts of [{input:{...base.input,key:"other"}},{writing:true},{permissions:{}},{input:{...base.input,start:"2026-12-19"}}])await assert.rejects(serveReviews({...base,...opts}),e=>e.reviewCode===403);
});
test("unauthenticated HTML shell contains no account data and uses a nonce",()=>{
 let data="",headers;
 sendTikTokReviewPage({writeHead:(status,h)=>{headers=h},end:s=>{data=s}});
 assert.match(headers["Content-Security-Policy"],/script-src 'nonce-/);
 assert(!data.includes(shopKey));assert(!data.includes(sellerId));assert(!data.includes(".innerHTML"));
 new Function(data.match(/<script nonce="[^"]+">([\s\S]+)<\/script>/)[1]);
});

test("signed backfills accept only distinct, complete local days and never replace a period",()=>{
 const batch={...report,version:2,kind:"daily-backfill"};
 assert.equal(ready(batch).insertOnly,true);
 assert.equal(ready({...batch,periods:[period("2026-10-01")]}).periods.length,1);
 for(const periods of [[],[period("2026-12-21")],[period("2026-02-30")],Array(15).fill(period("2026-12-19")),
  [period("2026-12-19"),period("2026-12-19")],[{...period("2026-12-18"),end:"2026-12-19"}],
  [{...period("2026-12-19"),rows:[],channels:null,costTotal:null}]]){
   assert.throws(()=>ready({...batch,periods}));
 }
 assert.throws(()=>ready({...batch,kind:"other"}));
 assert.throws(()=>ready(batch,{...proof,storeId:"999"}));
});
test("daily view joins only authorised TikTok metrics and suppresses stale totals and hidden revenue",async()=>{
 const date="2026-12-20",shop={...context.directory[0]},ctx={shops:[shop,{key:"ID|tiktok|other"}],visibleShopKeys:null,wholeDays:new Set([JSON.stringify([shopKey,date])])};
 const m={date,shopKey,salesChannel:"TIKTOK_SHOP",definitionVersion:"tiktok-shop-overview-v3",orderCount:3,payAmount:1200,currency:"IDR"};
 const opts={context:ctx,permissions:{view:true},input:{day:date},store:{list:async(_,d)=>{assert.equal(d,date);return []}},
   metricsForDay:()=>[m,{...m,shopKey:"ID|tiktok|other"},{...m,salesChannel:"TOKOPEDIA",orderCount:31},{...m,date:"2026-12-19",orderCount:10}]};
 const out=await serveReviews(opts);assert.equal(out.shops.length,1);assert.equal(out.periods.length,1);
 const [p]=out.periods;assert.equal(p.summary.noProducts,true);assert.equal(p.overview.orderCount,3);assert(!("payAmount" in p.overview));
 const all=await serveReviews({...opts,permissions:{view:true,revenue:true}});assert.equal(all.periods[0].overview.payAmount,1200);
 const old=await serveReviews({...opts,metricsForDay:()=>[{...m,definitionVersion:"tiktok-daily-v1"}]});
 assert.deepEqual(old.periods[0].overview,{legacy:true});
 await assert.rejects(serveReviews({...opts,input:{day:"2026-09-31"}}));
});
