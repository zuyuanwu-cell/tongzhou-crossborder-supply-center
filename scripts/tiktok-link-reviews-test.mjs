import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyTikTokOrders } from "../server/tiktok-order-proof.js";
import { prepareReview,projectReview,periodVisible,serveReviews } from "../server/tiktok-link-reviews.js";
import { sendTikTokReviewPage } from "../server/tiktok-review-page.js";
const orderIds = ["1000000000000000001", "1000000000000000002", "1000000000000000003", "1000000000000000004"];
const sellerId = "7000000000000999999";
const storeId = "1234", site = "ID", shopId = "17", shopKey = "ID|tiktok|test";

test("商品报表只提供可见店铺的归属，优先正式负责人，限定运营标记并去掉站点和序号",async()=>{
 const names=["TZ-运营-李明12-IDTK6000","TZ-运营-李明ID2-IDTK6001","TZ-运营-李明MY11-MYTK6002",
   "TZ-运营-小王M4-MYTK6003","TZ-运营-陈静VN3-VNTK6004","TZ-运营-小陈(代管）-IDTK6005",
   "TZ-运营-李明-运营-王明","品牌店铺6","TZ-运营-待定-IDTK999","TZ-运营-旧人8-IDTK6010", "TZ-运营-旧名-IDTK6011"];
 const shops=names.map((displayName,i)=>({key:"ID|tiktok|s"+i,displayName,projectGroup:"团队甲"}));
 Object.assign(shops[9],{ownerId:"user-private",ownerName:"新负责人"});
 Object.assign(shops[10],{ownerId:"user-hidden"});
 const visibleShopKeys=new Set(shops.map(s=>s.key));
 shops.push({key:"ID|tiktok|secret",displayName:"未授权",projectGroup:"其他团队",ownerName:"隐私"});
 const out=await serveReviews({context:{shops,visibleShopKeys},store:{list:async()=>[]},permissions:{view:true},input:{}});
 assert.deepEqual(out.shops.map(s=>s.operator),["李明","李明","李明","小王","陈静","小陈(代管)","","","","新负责人",""]);
 assert.equal(out.shops[9].operatorSource,"owner");
 assert.equal(out.shops[0].operatorSource,"alias");
 assert(out.shops.every(s=>s.projectGroup==="团队甲"&&!Object.hasOwn(s,"ownerId")));
 assert(!JSON.stringify(out).includes("隐私"));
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
