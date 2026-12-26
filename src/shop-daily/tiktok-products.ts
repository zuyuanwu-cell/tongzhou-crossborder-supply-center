export type Value = number | null;
export type Product = {sku:string;name:string;category:string;image:string;partial?:boolean};
export type Shop = {key:string;site:string;name:string;alias:string};
type Option = {id:string;label:string};
type Operator = Option & {groupId:string;shopKeys:string[]};
export type PeriodIndex = {key:string;start:string;end:string;summary:{ads?:boolean;tt:number;toko?:number|null}};
export type Directory = {shops:Shop[];periods:PeriodIndex[];cost:boolean;revenue:boolean;access?:{groups:Option[];operators:Operator[]}};
export type ShopFilters = {country:string;group:string;operator:string};
export const allShops:ShopFilters={country:"",group:"",operator:""};
const unassigned="unassigned";
const sortLabel=(a:Option,b:Option)=>a.label.localeCompare(b.label,"zh-CN")||a.id.localeCompare(b.id);

export function shopChoices(menu:Directory|undefined,filters:ShopFilters){
  const shops=menu?.shops||[],access=menu?.access;
  const countries=[...new Set(shops.map(s=>s.site))].sort();
  const bySite=shops.filter(s=>!filters.country||s.site===filters.country);
  const usersByShop=new Map(bySite.map(s=>[s.key,[] as Operator[]]));
  for(const user of access?.operators||[]){
    for(const key of user.shopKeys)usersByShop.get(key)?.push(user);
  }
  const users=(s:Shop)=>usersByShop.get(s.key)||[];
  const inGroup=(s:Shop,id:string)=>!id||(id===unassigned?!users(s).some(o=>o.groupId):users(s).some(o=>o.groupId===id));
  const groups=(access?.groups||[]).map(g=>({...g,count:bySite.filter(s=>inGroup(s,g.id)).length})).sort(sortLabel);
  const missingGroup=bySite.filter(s=>inGroup(s,unassigned)).length;
  if(access&&missingGroup)groups.push({id:unassigned,label:"未关联项目组",count:missingGroup});
  const group=groups.some(g=>g.id===filters.group&&g.count)?filters.group:"";
  const byGroup=bySite.filter(s=>inGroup(s,group));
  const candidates=new Map<string,Option & {count:number}>();
  for(const shop of byGroup){
    for(const user of users(shop)){
      if(group&&(user.groupId||unassigned)!==group)continue;
      const o=candidates.get(user.id);
      if(o)o.count++;
      else candidates.set(user.id,{id:user.id,label:user.label,count:1});
    }
  }
  const operators=[...candidates.values()].sort(sortLabel);
  const missing=byGroup.filter(s=>!users(s).length).length;
  if(access&&missing)operators.push({id:unassigned,label:"未关联运营",count:missing});
  const operator=operators.some(o=>o.id===filters.operator)?filters.operator:"";
  const selected=byGroup.filter(s=>!operator||(operator===unassigned?!users(s).length:users(s).some(o=>o.id===operator)));
  function caption(s:Shop){
    if(!access)return "";
    const people=users(s).filter(o=>!group||(o.groupId||unassigned)===group).sort(sortLabel);
    const titles=access.groups.filter(g=>people.some(o=>o.groupId===g.id)).map(g=>g.label);
    return (titles.join("、")||"未关联项目组")+" · "+(people.length?"运营 "+people.map(o=>o.label).join("、"):"未关联运营");
  }
  return {countries,groups,operators,filters:{country:filters.country,group,operator},shops:selected,caption};
}

export function chooseReportShop(shops:Shop[],selected:string,periods:PeriodIndex[],start:string,end:string){
  if(shops.some(s=>s.key===selected))return selected;
  const inRange=periods.filter(p=>p.start>=start&&p.end<=end);
  const exact=new Set(inRange.filter(p=>p.start===start&&p.end===end).map(p=>p.key));
  const available=new Set(inRange.map(p=>p.key));
  return (shops.find(s=>exact.has(s.key))||shops.find(s=>available.has(s.key))||shops[0])?.key||"";
}
type Ad = {id:string;title:string;listingImage?:string;cost:Value;adOrders:Value;adRevenue?:Value};
type Listing = {
  id:string;title:string;listingImage?:string;impressions:Value;clicks?:Value;uniqueImpressions?:Value;uniqueClicks?:Value;
  orders:Value;skuOrders?:Value;units:Value;cartUsers?:Value;views?:Value;gmv?:Value;refunds?:Value;
  videoGMV?:Value;cardGMV?:Value;liveGMV?:Value;creatorGMV?:Value;ad?:Ad|null;
};
type Period = {
  rows:Listing[];adOnly:Ad[];channels?:{products:Listing[]|null}|null;
  start:string;end:string;updated:string;issues:string[];currency:string;adCurrency?:string;adZone?:string;
  costTotal?:Value;costSum?:Value;gap?:Value;fx?:Value;adFx?:Value;
};
export type Report = {periods:Period[];products:Record<string,Product[]>;mappingUnavailable?:boolean};
export const blank = ():Report=>({periods:[],products:{}});
export const shift=(date:string,days:number)=>new Date(Date.parse(date)+86400000*days).toISOString().slice(0,10);
export const weekEnd=(date:string)=>shift(date,(7-new Date(date).getUTCDay())%7);
export function reportDates(site:string|undefined,now=Date.now()){
  const today=new Date(now+(site==="MY"?8:7)*3600000).toISOString().slice(0,10);
  return {yesterday:shift(today,-1),lastSunday:shift(weekEnd(today),-7)};
}
// The date picker anchors a calendar week. Only elapsed shop-local days
// belong to the open week. Comparison always shifts by a full seven days.
export function reportWindow(weekly:boolean,date:string,yesterday:string){
  const pick=date&&date<yesterday?date:yesterday;
  const sunday=weekEnd(pick);
  const start=weekly?shift(sunday,-6):pick;
  const end=weekly?(sunday<yesterday?sunday:yesterday):pick;
  const days=1+(Date.parse(end)-Date.parse(start))/86400000;
  const offset=weekly?-7:-1;
  const forward=weekly?shift(sunday,7):shift(pick,1);
  return {start,end,days,from:shift(start,offset),to:shift(end,offset),
    previous:weekly?shift(sunday,-7):shift(pick,-1),next:forward>yesterday?yesterday:forward,
    partial:weekly&&days<7};
}
export function latestDaily(periods:PeriodIndex[],key:string,toko:boolean,yesterday:string){
  let latest="";
  for(const p of periods){
    if(p.key===key&&p.start===p.end&&p.end<=yesterday&&p.end>latest&&
       (toko?p.summary.toko!=null:p.summary.tt!=null))latest=p.end;
  }
  return latest;
}
export const ratio=(a:Value,b:Value):Value=>a!=null&&b!=null&&b>0?a/b:null;
export const total=(values:(Value|undefined)[]):Value=>values.length && values.every(x=>x!=null)
  ?values.reduce<number>((s,v)=>s+Number(v),0):null;
const convert=(amount?:Value,rate?:Value):Value=>amount!=null&&rate!=null?amount*rate:null;
const fields=["impressions","clicks","uniqueImpressions","uniqueClicks","cartUsers","orders","skuOrders","units",
  "gmv","refunds","videoGMV","cardGMV","liveGMV","creatorGMV","views","cost","costCny","gmvCny","adOrders","adRevenue"] as const;
type Field=typeof fields[number];
type Metrics=Record<Field,Value>;
type Item={id:string;title:string;listingImage?:string;listing:boolean;m:Metrics};
const emptyMetrics=()=>Object.fromEntries(fields.map(k=>[k,null])) as Metrics;
function makeItem(p:Period,row?:Listing,ad?:Ad|null):Item {
  const m=emptyMetrics();
  if(row)for(const k of fields)if(k in row)m[k]=(row as unknown as Metrics)[k]??null;
  m.gmvCny=convert(row?.gmv,p.fx);
  m.cost=ad?.cost??null;m.costCny=convert(ad?.cost,p.adFx);
  m.adOrders=ad?.adOrders??null;m.adRevenue=ad?.adRevenue??null;
  return {id:row?.id||ad!.id,title:row?.title||ad?.title||"",listingImage:row?.listingImage||ad?.listingImage,listing:!!row,m};
}
export function aggregate(items:Item[]):Metrics {
  const m=emptyMetrics();
  const sales=items.filter(r=>r.listing);
  const ads=items.filter(r=>r.m.cost!=null);
  for(const k of fields){
    const basis=["cost","costCny","adOrders","adRevenue"].includes(k)?ads:sales;
    m[k]=total(basis.map(r=>r.m[k]));
  }
  return m;
}
export function summarize(report:Report,toko:boolean,days:number) {
  const periods=report.periods.filter(p=>!toko||p.channels?.products!=null);
  const native=periods.length===1&&(days===1||periods[0].start!==periods[0].end);
  const covered=native?days:periods.length;
  const groups=new Map<string,Item[]>();
  function push(r:Item){if(!groups.has(r.id))groups.set(r.id,[]);groups.get(r.id)!.push(r)}
  for(const p of periods) {
    if(toko)for(const r of p.channels!.products!)push(makeItem(p,r));
    else {
      for(const r of p.rows)push(makeItem(p,r,r.ad));
      for(const ad of p.adOnly)push(makeItem(p,undefined,ad));
    }
  }
  const items:Item[]=[];
  const adsComplete=!toko&&covered===days&&periods.every(p=>p.costTotal!=null);
  const adCurrencies=new Set(periods.map(p=>p.adCurrency).filter(Boolean));
  for(const rows of groups.values()){
    const first=rows.find(x=>x.listing)||rows[0];
    const m=aggregate(rows);
    // Daily per-link uniques cannot be added to obtain weekly uniques.
    if(!native)m.uniqueImpressions=m.uniqueClicks=m.cartUsers=null;
    if(!adsComplete)m.costCny=m.cost=m.adOrders=m.adRevenue=null;
    if(adCurrencies.size>1)m.cost=m.adRevenue=null;
    items.push({...first,listingImage:rows.find(r=>r.listingImage)?.listingImage,m});
  }
  const totals=aggregate(items);
  const issues=new Set(periods.flatMap(p=>p.issues).filter(x=>toko?x.includes("Tokopedia"):!x.includes("Tokopedia")));
  if(report.mappingUnavailable)issues.add("商品图映射暂不可用");
  return {items,totals,native,covered,complete:covered===days,adsComplete,issues:[...issues],
    currency:periods[0]?.currency||"",adCurrency:adCurrencies.size===1?[...adCurrencies][0]:"",
    costTotal:adsComplete&&adCurrencies.size===1?total(periods.map(p=>p.costTotal)):null,
    costSum:adsComplete&&adCurrencies.size===1?total(periods.map(p=>p.costSum)):null,
    gap:adsComplete&&adCurrencies.size===1?total(periods.map(p=>p.gap)):null,
    updated:periods.map(p=>p.updated).sort().at(-1)};
}
export type Summary=ReturnType<typeof summarize>;
export type Measure=Field|"ctr"|"cvr"|"roi"|"roas"|"cpm";
export function metric(m:Metrics,k:Measure):Value {
  switch(k){
    case "ctr":return ratio(m.uniqueClicks,m.uniqueImpressions);
    case "cvr":return ratio(m.skuOrders,m.uniqueClicks);
    case "roi":return ratio(m.gmvCny,m.costCny);
    case "roas":return ratio(m.adRevenue,m.cost);
    case "cpm":return ratio(m.costCny==null?null:m.costCny*1000,m.uniqueImpressions);
    default:return m[k];
  }
}
export type Entry={
  key:string;title:string;ids:string[];products:Product[];listingImage?:string;now:Metrics;prev:Metrics;
  present:boolean;past:boolean;adOnly:boolean;diff:Value;category:string;
};
function productCategory(matches:Product[]){
  const cats=[...new Set(matches.map(x=>x.category).filter(Boolean))];
  return matches.some(x=>x.partial)?"未分类":cats.length===1?cats[0]:cats.length?"多品类":"未分类";
}
export function compare(now:Summary,prev:Summary,products:Report["products"],bySku:boolean,toko:boolean,byCategory=false):Entry[] {
  const groups=new Map<string,{a:Item[];b:Item[]}>();
  for(const [list,column] of [[now.items,"a"],[prev.items,"b"]] as const)for(const item of list){
    const matches=products[item.id]||[];
    const key=byCategory?"category:"+productCategory(matches):
      bySku&&matches.length===1&&!matches[0].partial?"sku:"+matches[0].sku:"id:"+item.id;
    if(!groups.has(key))groups.set(key,{a:[],b:[]});
    groups.get(key)![column].push(item);
  }
  return [...groups].map(([key,{a,b}])=>{
    const combined=[...a,...b],ids=[...new Set(combined.map(r=>r.id))];
    const matches=byCategory?[]:products[ids[0]]||[];
    const category=byCategory?key.slice("category:".length):productCategory(matches);
    const current=aggregate(a),prior=aggregate(b),k=toko?"orders":"skuOrders";
    const comparable=now.complete&&prev.complete&&current[k]!=null&&prior[k]!=null;
    return {key,ids,category,products:matches,title:byCategory?category:combined[0].title,now:current,prev:prior,
      listingImage:bySku||byCategory?undefined:combined.find(r=>r.listingImage)?.listingImage,
      present:a.length>0,past:b.length>0,adOnly:a.length>0&&a.every(x=>!x.listing),
      diff:comparable?current[k]!-prior[k]!:null};
  });
}
export function csvCell(value:unknown) {
  const text=String(value??"");
  const safe=typeof value==="string"&&(/^[\s]*[=+@-]/.test(text)||/^\d{15,}$/.test(text))?"'"+text:text;
  return '"'+safe.replace(/"/g,'""')+'"';
}
