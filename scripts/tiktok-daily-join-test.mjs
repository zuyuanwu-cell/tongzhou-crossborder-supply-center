import {test} from "node:test";
import assert from "node:assert/strict";
import {joinTikTok,readTrialLines} from "../server/tiktok-daily-join.js";
import {buildShopDailyReport,formatDailyRow} from "../server/shop-daily-report.js";
import {projectShopDailyRow} from "../server/shop-daily-access.js";
const shopKey="ID|tiktok|demo",date="2026-12-20";
const shop={key:shopKey,displayName:"test",country:"印度尼西亚",platform:"tiktok",miaoshouShopId:"8"};
const m={shopKey,date,definitionVersion:"tiktok-shop-overview-v3",salesChannel:"TIKTOK_SHOP",currency:"IDR",
  payAmount:100000,orderCount:7,visitors:90,impressions:360,source:"ziniao",dataStatus:"COMPLETE"};
const fact={shopKey,shopId:"8",date,currency:"IDR",clicks:120,carts:23,toko:{orders:2,gmv:25000,visitors:14},
  tt:{orders:7,gmv:100000},cost:2,adRevenue:5,adCurrency:"USD",adZone:"+08:00",gap:.02};
const sale={shopKey,date,currency:"IDR",orderCount:100,productCostCny:9,packagingFeeCny:2};
const rates=[{currency:"IDR",rateToCny:.001},{currency:"USD",rateToCny:7}];
const line={sku:"kongbao-001",platform:"tiktok",status:"has_out_storage",quantity:2,orderNo:"123456789012345678",country:"印度尼西亚"};
const order={platform:"tiktok",platformOrderSn:line.orderNo,site:"ID",shopId:"8",currency:"IDR",orderAmount:10000,
  paidAt:"2026-12-19T18:00:00Z",settledAt:"2026-12-21T12:00:00Z",escrowAmount:9000};
function run({channel="",facts=[fact],orders=[order],registered=[],exchangeRates=rates,systemDaily=[sale],shops=[shop],metrics=[m]}={}){
 const j=joinTikTok({metrics,channel,facts,shops,registered,warehouse:[line,line],lookup:()=>orders});
 const r=buildShopDailyReport({metrics:j.metrics,reviewOrders:[...registered,...j.trials],shops,systemDaily,exchangeRates,
   filters:{dateFrom:date,dateTo:date,salesChannel:channel}});
 return {...r,row:r.rows[0],trials:j.trials};
}
test("channel totals, product clicks, account FX, taxes and trial settlement are applied once",()=>{
 const r=run(),x=r.row;
 assert.equal(x.orderCount,9);assert.equal(x.visitors,90);assert.equal(x.productClicks,120);assert.equal(x.addToCart,23);
 assert.equal(x.ttOrders,7);assert.equal(x.tokoOrders,2);assert.equal(x.realOrders,8);assert.equal(x.autoTrialCount,1);
 assert.equal(x.realSalesCny,115);assert.equal(x.adAccountUsd,2);assert.equal(x.adTotalCny,15.54);
 assert.equal(x.profitCny,48.09);assert.equal(x.dataStatus,"complete");assert.equal(r.tiktok.ads.costCny,14);
 assert.equal(r.tiktok.ads.roas,2.5);assert.equal(r.verifiedShops[0].orderCount,9);assert.equal(r.totals.productClicks,120);
 assert.equal(r.tiktok.business.orders,9);assert.equal(r.verifiedRowCount,1);assert.equal(r.trials.length,1);
});
test("channel filter never assigns merged costs or trials to the wrong channel",()=>{
 const tk=run({channel:"TIKTOK_SHOP"}).row,tp=run({channel:"TOKOPEDIA"}).row;
 assert.equal(tk.tokoOrders,null);assert.equal(tk.productCostCny,null);assert.equal(tk.orderCount,7);assert.equal(tk.reviewCount,0);assert.equal(tk.profitCny,null);
 assert.equal(tp.orderCount,2);assert.equal(tp.visitors,14);assert.equal(tp.productClicks,null);assert.equal(tp.adTotalCny,null);
 assert.equal(tp.profitCny,null);assert.equal(tp.reviewCount,0);assert.equal(tp.payCny,25);
});
test("missing evidence remains missing, valid zero is allowed, system-only orders do not inflate platform totals",()=>{
 for(const opts of [{facts:[]},{facts:[{...fact,shopId:"other"}]},{facts:[{...fact,cost:null}]},
   {exchangeRates:rates.slice(0,1)},{systemDaily:[]},{facts:[{...fact,toko:null}]},{orders:[{...order,settledAt:""}]},
   {facts:[{...fact,tt:{orders:19}}]}]){
   const r=run(opts);assert.equal(r.row.dataStatus,"incomplete");assert.equal(r.row.profitCny,null);
   assert.equal(r.verifiedShops[0].profitCny,null);assert.equal(r.shops.length,0);
 }
 assert.equal(run({orders:[{...order,settledAt:""}]}).row.reviewCostCny,null);
 assert.equal(run({facts:[{...fact,cost:0}]}).row.adTotalCny,0);
 assert.equal(run({facts:[{...fact,cost:null}]}).row.adTotalCny,null);
 assert.equal(run({metrics:[]}).tiktok.business.orders,null);
});
test("safe trial assignment, deduplication, and no disclosure of protected figures",()=>{
 assert.equal(run({registered:[{shopKey,date,orderNo:line.orderNo,quantity:1,amount:9000,receivedAmount:8000}]}).trials.length,0);
 for(const orders of [[order,order],[{...order,site:"VN"}],[{...order,shopId:"9"}],[{...order,currency:"USD"}]])assert.equal(run({orders}).trials.length,0);
 for(const x of [run().row,run().verifiedShops[0]]){
  const v=projectShopDailyRow(x,{});
  for(const k of ["ttSalesCny","tokoSalesCny","adAccountUsd","profitCny","payLocal","adsCostCny"])assert(!(k in v));
 }
});
test("legacy versions and separately supplied Tokopedia reports never get overwritten",()=>{
 const r=run({metrics:[{...m,definitionVersion:"tiktok-daily-v1"}]});
 assert.equal(r.verifiedRowCount,0);assert.equal(r.trials.length,0);assert.equal(r.row.orderCount,7);
 assert.equal(run({metrics:[m,{...m,salesChannel:"TOKOPEDIA",orderCount:2}]}).row.orderCount,9);
});

test("a COD payment or shipment on another date cannot hide a trial on the order date",async()=>{
  const lines=await readTrialLines({readOrders(filters){
    assert.deepEqual(filters,{sku:"KONGBAO-001"});
    return [{...line,shipDate:"2026-12-19"}];
  }});
  const facts=[fact,{...fact,date:"2026-12-19"}],metrics=[m,{...m,date:"2026-12-19"}];
  const results=[1,2].map(n=>joinTikTok({metrics:metrics.slice(0,n),shops:[shop],warehouse:lines,
    facts:facts.slice(0,n),lookup:()=>[{...order,orderStartedAt:order.paidAt,paidAt:"2026-12-23T01:00:00Z"}],registered:[]}).trials);
  assert.equal(results[0][0].date,date);assert.deepEqual(results[0],results[1]);
  const conflict=run({orders:[{...order,orderAmount:250000}]});
  assert.equal(conflict.row.realSalesCny,null);assert.equal(conflict.row.realOrders,null);
  assert.equal(conflict.verifiedShops[0].realSalesCny,null);
});
