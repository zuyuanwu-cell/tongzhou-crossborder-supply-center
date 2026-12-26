import test from "node:test";
import assert from "node:assert/strict";
import { packageLinks, productMatches, readProductReport } from "../server/tiktok-product-report.js";
import { serveReviews, projectReview } from "../server/tiktok-link-reviews.js";

const id="1736399316416300457",key="ID|tiktok|a",start="2026-12-14",end="2026-12-20";
test("ERP association preserves IDs and ignores gifts, trial SKUs, unsafe numbers",()=>{
  const item={platformItemId:id,platformOuterSkuId:"SKU01*2"};
  const data={orderPackageList:[{orderInfo:{shopId:38},items:[item,{...item,isGift:true},
    {...item,platformItemId:Number(id)},{...item,platformOuterSkuId:"kongbao-001"}]}]};
  assert.deepEqual(packageLinks({data}),[{shop:"38",id,sku:"SKU01*2"}]);
});
test("variant bundles are distinct, quantities deduplicated, ambiguous aliases never guessed",()=>{
  const links=["A-IDSF001*3","A+B","X","C","kongbao-001","hidden"].map(sku=>({id,sku}));
  const catalog=[{sku:"A",skuNo:"X",imageUrl:"1",secret:"never"},{sku:"B",skuNo:"X"},{sku:"C1"},{sku:"kongbao-001"}];
  const r=productMatches(links,catalog)[id];
  assert.deepEqual(r.map(p=>p.sku),["A","B"]);
  assert.equal(r[0].image,"1");assert(!("secret" in r[0]));
  assert.deepEqual(productMatches([{id,sku:"X"}],catalog),{});
});
test("regional SKUs select the exact national catalog entry and preserve incomplete bundles",()=>{
 const catalog=[{sku:"ABC",country:"印度尼西亚",imageUrl:"id"},{sku:"ABC",country:"马来西亚",imageUrl:"my"}];
 const links=[{id,sku:"ABC-IDSF001*2+missing"}];
 assert.deepEqual(productMatches(links,catalog,"MY"),{});
 const result=productMatches(links,catalog,"ID")[id];
 assert.equal(result[0].image,"id");assert.equal(result[0].partial,true);
 assert.deepEqual(productMatches([{id,sku:"ABC"}],catalog,"VN"),{});
});
test("report enforces every day of shop scope before resolving any product",async()=>{
 let calls=0;
 const cfg={permissions:{view:true},input:{report:"1",key,start,end},context:{shops:[{key}],visibleShopKeys:new Set([key]),wholeDays:new Set()},
   store:{report:async()=>{calls++;return {periods:[]}}}};
 await assert.rejects(serveReviews(cfg),e=>e.reviewCode===403);assert.equal(calls,0);
 cfg.context.wholeDays=null; await serveReviews(cfg);assert.equal(calls,1);
});
test("authorized listing pictures follow the shop, exact ID and channel without unlocking the SKU catalog",async()=>{
 const url="https://p16.tiktokcdn.com/goods.jpg",other="1736399316416300458";
 const payload={rows:[{id}],channels:{products:[{id},{id:other}]},adOnly:[],issues:[]};
 const db={query:async(sql,params)=>{
   if(sql.includes("tiktok_listing_images")){
     assert.match(sql,/shop_key=\$1 AND product_id=ANY/);
     assert.deepEqual(params,[key,[id,other]]);
     return {rows:[{channel:"tiktok",id,url},{channel:"tiktok",id:other,url},{channel:"tokopedia",id,url:url+"?toko"}]};
   }
   assert.match(sql,/WITH native/);
   return {rows:[{start,end_day:end,payload}]};
 }};
 const result=await readProductReport(db,{key,start,end},{},[],null,projectReview);
 assert.deepEqual(result.products,{});
 assert.equal(result.periods[0].rows[0].listingImage,url);
 assert.equal(result.periods[0].channels.products[0].listingImage,url+"?toko");
 assert.equal(result.periods[0].channels.products[1].listingImage,undefined);
 assert.equal(payload.rows[0].listingImage,undefined);
});
test("sales, ads and product images obey independent permissions",async()=>{
 const payload={rows:[{id,gmv:12,ad:{cost:2}}],adOnly:[],costTotal:2,currency:"MYR",adCurrency:"USD",issues:[]};
 const db={query:async()=>({rows:[{start,end_day:end,payload}]})};
 const input={key,start,end};
 const r=await readProductReport(db,input,{},[],null,projectReview);
 assert.deepEqual(r.products,{});assert.equal(r.periods[0].rows[0].ad,null);
 assert.equal(r.periods[0].rows[0].gmv,undefined);assert(!("adFx" in r.periods[0]));
 const full=await readProductReport(db,input,{cost:true,revenue:true},[{currency:"MYR",rateToCny:1.6,effectiveDate:start}],null,projectReview);
 assert.equal(full.periods[0].fx,1.6);assert.equal(full.periods[0].adFx,null);
});
