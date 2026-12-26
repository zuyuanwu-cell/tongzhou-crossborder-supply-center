import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const src=fs.readFileSync(new URL("./tiktok-products.ts",import.meta.url),"utf8");
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {summarize,metric,compare,csvCell,weekEnd,reportDates,reportWindow,latestDaily,shopChoices,chooseReportShop,allShops}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("本周累计按店铺已结束日期截断，周日可看周一至周六，向前后翻周可返回本周",()=>{
 const saturday=reportWindow(true,"","2026-12-25");
 assert.deepEqual(saturday,{start:"2026-12-21",end:"2026-12-25",days:5,from:"2026-12-14",to:"2026-12-18",previous:"2026-12-20",next:"2026-12-25",partial:true});
 const sunday=reportWindow(true,"","2026-12-26");
 assert.equal(sunday.days,6);assert.equal(sunday.to,"2026-12-19");assert.equal(sunday.start,"2026-12-21");
 const prior=reportWindow(true,sunday.previous,"2026-12-26");
 assert.equal(prior.days,7);assert.equal(prior.start,"2026-12-14");assert.equal(prior.end,"2026-12-20");
 assert.deepEqual(reportWindow(true,prior.next,"2026-12-26"),sunday);
 assert.deepEqual(reportWindow(true,"2026-12-21","2026-12-26"),sunday);
 assert.equal(reportWindow(true,"","2026-12-27").partial,false);
 const tuesday=reportWindow(true,"","2026-12-28");
 assert.equal(tuesday.days,1);assert.equal(tuesday.from,"2026-12-21");assert.equal(tuesday.to,tuesday.from);
 assert.equal(reportWindow(true,"","2027-01-02").start,"2026-12-28");
 assert.equal(reportWindow(false,"2026-12-23","2026-12-26").from,"2026-12-22");
});
test("最新日报按店铺、渠道和当地日期选择",()=>{
 const asOf=Date.parse("2026-12-26T11:27:00Z");
 const dates=reportDates("ID",asOf);
 assert.deepEqual(dates,{yesterday:"2026-12-25",lastSunday:"2026-12-20"});
 const daily=(key,n,toko)=>({key,start:"2026-12-"+n,end:"2026-12-"+n,summary:{toko,tt:10}});
 const periods=[daily("A",25,null),daily("A",24,0),daily("B",25,15),daily("A",26,14),
  {...daily("C",20,20),start:"2026-12-14"}];
 assert.equal(latestDaily(periods,"A",true,dates.yesterday),"2026-12-24");
 assert.equal(latestDaily(periods,"A",false,dates.yesterday),"2026-12-25");
 assert.equal(latestDaily(periods,"C",true,dates.yesterday),"");
 const midnight=Date.parse("2026-12-27T16:30:00Z");
 assert.equal(reportDates("MY",midnight).lastSunday,"2026-12-27");
 assert.equal(reportDates("VN",midnight).lastSunday,"2026-12-20");
});
test("按组织和授权交叉筛选，跨组共管不重复，清除无效的下级筛选",()=>{
  const shops=["a","b","c","d","e"].map((key,i)=>({key,site:i===0||i===4?"ID":"MY"}));
  const menu={shops,access:{groups:[{id:"1",label:"一组"},{id:"2",label:"二组"},{id:"3",label:"空组"}],
    operators:[{id:"x",label:"小雨",groupId:"1",shopKeys:["a","e"]},{id:"y",label:"阿明",groupId:"2",shopKeys:["b","c","e"]},
     {id:"z",label:"同组共管",groupId:"2",shopKeys:["e"]}]}};
  const scope={country:"MY",group:"2",operator:"y"};
  const pick=shopChoices(menu,scope);
  assert.deepEqual(pick.shops.map(s=>s.key),["b","c"]);
  assert.deepEqual(pick.operators.map(o=>o.label),["阿明"]);
  const both=shopChoices(menu,{...scope,country:"ID",operator:"x"});
  assert.deepEqual(both.filters,{country:"ID",group:"2",operator:""});
  assert.equal(both.shops.length,1);
  assert.equal(both.groups.find(g=>g.id==="2").count,1);
  assert(!both.caption(shops[4]).includes("小雨"));
  assert.deepEqual(shopChoices(menu,{...scope,group:"1",operator:"x"}).filters,{...allShops,country:"MY"});
  assert.deepEqual(shopChoices(menu,{...allShops,operator:"unassigned"}).shops,[shops[3]]);
  assert.equal(shopChoices(menu,allShops).shops.length,5);
  assert.equal(shopChoices(menu,allShops).groups.find(g=>g.id==="3").count,0);
  const periods=[{key:"a",start:"2026-12-14",end:"2026-12-20"},{key:"c",start:"2026-12-15",end:"2026-12-15"}];
  const choose=k=>chooseReportShop(pick.shops,k,periods,"2026-12-14","2026-12-20");
  assert.equal(choose("a"),"c");assert.equal(choose("b"),"b");
  periods.push({key:"b",start:"2026-12-14",end:"2026-12-20"});
  assert.equal(choose("a"),"b");
  assert.equal(chooseReportShop([],"a",periods,"2026-12-14","2026-12-20"),"");
});
const a={id:"1736399316416300457",gmv:1000,skuOrders:10,orders:9,uniqueImpressions:200,uniqueClicks:50,impressions:800,clicks:80,
  ad:{cost:1,adRevenue:5,adOrders:4}};
const b={...a,id:"1736399316416300458",gmv:500,skuOrders:2,uniqueClicks:10,uniqueImpressions:800,ad:null};
const week={start:"2026-12-14",end:"2026-12-20",rows:[a,b],adOnly:[{id:"1736399316416300459",cost:2,adRevenue:4,adOrders:2}],
  adCurrency:"USD",currency:"IDR",fx:.01,adFx:2,costTotal:4,costSum:3,gap:1,issues:[],
  channels:{products:[{id:a.id,gmv:300,orders:2,views:9,impressions:500}]}};
const now=summarize({periods:[week]},false,7);
test("原图跟随链接、渠道及仅上期行，按 SKU 汇总不会误用某个链接的图",()=>{
 const period={...week,rows:[{...a,listingImage:"a"},{...b,listingImage:"b"}],channels:{products:[{...a,listingImage:"toko"}]}};
 const all=summarize({periods:[period]},false,7),empty=summarize({periods:[]},false,7);
 const toko=summarize({periods:[period]},true,7);
 assert.equal(compare(toko,empty,{},false,true)[0].listingImage,"toko");
 assert.equal(compare(empty,all,{},false,false)[1].listingImage,"b");
 const sku={sku:"A",image:"sku-cover"},catalog={[a.id]:[sku],[b.id]:[sku]};
 assert.equal(compare(all,empty,catalog,false,false)[0].listingImage,"a");
 const merged=compare(all,empty,catalog,true,false)[0];
 assert.equal(merged.listingImage,undefined);assert.equal(merged.products[0].image,"sku-cover");
});
test("native week: recompute ratios, include unlinked spend once, exclude the account gap and ad revenue",()=>{
 assert.equal(weekEnd("2026-12-14"),week.end);assert.equal(weekEnd(week.end),week.end);
 assert.equal(now.totals.skuOrders,12);assert.equal(now.totals.gmv,1500);
 assert.equal(metric(now.totals,"ctr"),.06);assert.equal(metric(now.totals,"cvr"),.2);
 assert.equal(metric(now.totals,"roi"),2.5);assert.equal(metric(now.totals,"roas"),3);
 assert.equal(metric(now.totals,"cpm"),6);assert.equal(now.gap,1);
 assert.equal(now.items[2].m.skuOrders,null);assert.equal(metric(now.items[1].m,"roi"),null);
});
test("daily fallback never adds unique counts, missing ads or missing days do not invent zeroes",()=>{
 const daily=Array.from({length:7},(_,i)=>({...week,start:String(i),end:String(i)}));
 const r=summarize({periods:daily},false,7);
 assert.equal(r.totals.impressions,11200);assert.equal(r.totals.uniqueImpressions,null);
 assert.equal(metric(r.totals,"ctr"),null);assert.equal(r.totals.skuOrders,84);assert.equal(r.native,false);
 daily[1].costTotal=null;assert.equal(summarize({periods:daily},false,7).totals.cost,null);
 daily.pop();const partial=summarize({periods:daily},false,7);
 assert.equal(partial.complete,false);assert.equal(compare(partial,now,{},false,false)[0].diff,null);
});
test("separate Tokopedia and TikTok, never assign full bundle GMV to multiple products",()=>{
 const t=summarize({periods:[week]},true,7);
 assert.equal(t.totals.gmv,300);assert.equal(t.totals.cost,null);assert.equal(t.totals.uniqueImpressions,null);
 const p={sku:"A",category:"牙膏"},all={[a.id]:[p],[b.id]:[p]};
 const result=compare(now,now,all,true,false);assert.equal(result.length,2);assert.equal(result[0].now.gmv,1500);
 all[b.id]=[p,{sku:"B",category:"牙膏"}];
 assert.equal(compare(now,now,all,true,false).length,3);
 assert.equal(compare(now,now,all,false,false,true)[0].now.gmv,1500);
 all[b.id]=[{...p,partial:true}];assert.equal(compare(now,now,all,true,false).length,3);
});
test("compare exact link IDs across rank changes, retain previous-only rows and escape CSV",()=>{
 const prev=summarize({periods:[{...week,rows:[b,{...a,id:"999"}]}]},false,7);
 const entries=compare(now,prev,{},false,false);
 assert.equal(entries.find(x=>x.ids[0]===a.id).past,false);
 assert.equal(entries.find(x=>x.ids[0]==="999").present,false);
 assert.match(csvCell(a.id),/^"'173/);assert.match(csvCell("=1+2"),/^"'=/);assert.equal(csvCell(-2),'"-2"');
});
