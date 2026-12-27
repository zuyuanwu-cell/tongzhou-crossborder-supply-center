import pg from "pg";
import {createHash} from "node:crypto";
import {shopDailyPermissions} from "./shop-daily-access.js";
import {listingImages,readProductReport,rememberLinks,saveListingImages} from "./tiktok-product-report.js";
import {readDailyFacts} from "./tiktok-daily-join.js";
import { checkTikTokReviewProof } from "./tiktok-order-proof.js";
const codes={ID:"IDR",VN:"VND",MY:"MYR"};
const counts=["orders","skuOrders","units","impressions","uniqueImpressions","clicks","uniqueClicks","cart","cartUsers","refundedUnits"];
const revenue=["gmv","liveGMV","videoGMV","creatorGMV","cardGMV","refunds"];
const required=[...counts.slice(0,-1),"gmv"];
const day=86400000;
const err=(m="商品核对数据格式错误",code=400)=>{throw Object.assign(Error(m),{reviewCode:code})};
const check=(x,m)=>{if(!x)err(m)};
export const validDate=x=>typeof x==="string"&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const shift=(date,n)=>new Date(Date.parse(date)+n*day).toISOString().slice(0,10);
const id=v=>typeof v==="string"&&/^\d{16,22}$/.test(v);
const num=(n,integer=false)=>{
  if(n==null)return null;
  check(Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER&&(!integer||Number.isSafeInteger(n)),"指标无效");
  return n;
};
const fields=(x,keys,integer=false)=>Object.fromEntries(keys.map(k=>[k,num(x[k],integer)]));
const sum=(a,b)=>a==null||b==null?null:num(a+b,true);
const title=s=>String(s||"").slice(0,500);
function group(list,fn,seen=new Set()){
  check(Array.isArray(list)&&list.length<=12000);
  return list.map(x=>{
    check(id(x?.id)&&!seen.has(x.id),"商品编号重复、缺失或精度丢失");
    seen.add(x.id);
    return {id:x.id,title:title(x.title),...fn(x)};
  });
}
function channelTotals(c){
  if(!c)return null;
  return fields(c,["orders","visitors","gmv","units","skuOrders"],true);
}
function period(source,site){
  check(source?.currency===codes[site],"币种与站点不符");
  const issues=[],adIds=new Set();
  function ad(a){
    check(id(a?.id)&&!adIds.has(a.id)&&a.cost!=null,"广告明细重复或花费缺失");
    adIds.add(a.id);
    return {id:a.id,title:title(a.title),...fields(a,["adOrders","campaigns"],true),...fields(a,["cost","adRevenue"])};
  }
  const rows=group(source.rows,r=>{
    if(r.ad)check(r.ad.id===r.id,"广告商品错位");
    const clean={...fields(r,counts,true),...fields(r,revenue),ad:r.ad?ad(r.ad):null};
    return {...clean,missing:required.filter(k=>clean[k]===null)};
  });
  const adOnly=group(source.adOnly,ad),costTotal=num(source.costTotal);
  const tt=new Set(rows.map(r=>r.id));check(!adOnly.some(a=>tt.has(a.id)),"广告与商品行重复");
  if(rows.some(r=>r.missing.length))issues.push("TikTok 商品有缺项");
  const hasAds=costTotal!==null;
  if(hasAds){
    check(/^[A-Z]{3}$/.test(source.adCurrency)&&/^[+-]\d\d:\d\d$/.test(source.adZone)&&!source.adIssue,"广告币种、时区或总额缺失");
  }else{
    check(!adIds.size);issues.push("广告待补");
  }
  const costSum=hasAds?[...adOnly,...rows.map(x=>x.ad).filter(Boolean)].reduce((n,a)=>n+Math.round(100*a.cost),0)/100:null;
  const gap=hasAds?Math.round((costTotal-costSum)*100)/100:null;
  if(gap)issues.push("广告账户总额和商品明细存在差额");
  if(hasAds&&source.adZone!==(site==="MY"?"+08:00":"+07:00"))issues.push("广告与店铺时区不同");
  let channels=null;
  if(site==="ID"){
    const c=source.channels||{},tiktok=channelTotals(c.tiktok),tokopedia=channelTotals(c.tokopedia);
    const total={orders:sum(tiktok?.orders,tokopedia?.orders),gmv:sum(tiktok?.gmv,tokopedia?.gmv)};
    if(total.orders==null||total.gmv==null)issues.push("印尼渠道店铺数据待补");
    if(c.total)check(c.total.gmv===total.gmv&&c.total.orders===total.orders,"渠道合计不一致");
    const products=c.products==null?null:group(c.products,r=>fields(r,["gmv","orders","units","impressions","views"],true));
    if(!products)issues.push("Tokopedia 商品待补");
    else{
      check(products.every(r=>r.gmv!=null)&&products.reduce((n,r)=>n+r.gmv,0)===tokopedia?.gmv,"Tokopedia 明细和后台金额不一致");
      if(products.some(r=>r.orders==null||r.units==null||r.impressions==null||r.views==null))issues.push("Tokopedia 商品有缺项");
    }
    if(tiktok?.gmv!=null&&rows.every(r=>r.gmv!=null)&&rows.reduce((n,r)=>n+r.gmv,0)!==tiktok.gmv)issues.push("TikTok 商品与店铺金额不同");
    channels={tiktok,tokopedia,total,products};
  }else check(source.channels==null,"非印尼店不接受 Tokopedia 数据");
  const data={rows,adOnly,channels,currency:codes[site],adCurrency:hasAds?source.adCurrency:"",adZone:hasAds?source.adZone:"",costTotal,costSum,gap,issues};
  const summary={links:new Set([...tt,...(channels?.products||[]).map(r=>r.id)]).size,tt:rows.length,toko:channels?.products?.length??null,
    ads:hasAds,dual:!!channels?.products&&channels.total.orders!=null&&channels.total.gmv!=null,issues};
  return {start:source.start,end:source.end,summary,data};
}

export function prepareReview(input,ctx){
  const {proof,report:r}=input||{};
  checkTikTokReviewProof({...ctx,proof});
  const daily=r?.version===2&&r.kind==='daily-backfill';
  check(r&&(r.version===1||daily)&&r.site===proof.site&&r.storeId===proof.storeId&&r.shopId===proof.miaoshouShopId&&
    r.hits===proof.hits&&r.sample===proof.sample,"凭据和店铺不一致");
  const now=ctx.now??Date.now(),collected=Date.parse(r.collectedAt);
  check(Number.isFinite(collected)&&collected>=proof.issuedAt-120000&&collected<=now+120000,"采集时间不正确");
  const first=r.periods?.[0];
  check(Array.isArray(r.periods)&&validDate(first?.start)&&validDate(first?.end),"统计日期有误");
  const {start,end}=first,n=1+(Date.parse(end)-Date.parse(start))/day;
  const today=new Date(now+(r.site==="MY"?8:7)*3600000).toISOString().slice(0,10);
  check(n>=1&&n<=7&&end<today,"日期区间无效");
  if(daily){
    check(r.periods.length<=14,"逐日报表每批最多 14 天");
    const seen=new Set();
    const periods=r.periods.map(p=>{
      check(validDate(p?.start)&&p.start===p.end&&p.end<today&&!seen.has(p.start),"日报日期重复或无效");
      seen.add(p.start);
      const result=period(p,r.site);
      check(result.summary.links>0,"缺少商品明细，不能按零写入");
      Object.assign(result.summary,{hits:proof.hits,sample:proof.sample});
      return result;
    });
    return {proof,collectedAt:new Date(collected).toISOString(),periods,insertOnly:true,images:listingImages(r.listingImages,periods)};
  }
  const windows=[[start,end],[shift(start,-n),shift(end,-n)]];
  if(n>1)for(let i=0;i<n;i++)windows.push([shift(start,i),shift(start,i)]);
  check(r.periods.length===windows.length,"采集时段不完整");
  const periods=r.periods.map((p,i)=>{
    check(p?.start===windows[i][0]&&p?.end===windows[i][1],"采集日期错位");
    const result=period(p,r.site);result.summary.hits=proof.hits;result.summary.sample=proof.sample;
    return result;
  });
  check(periods[0].summary.links>0,"本期没有商品");
  return {proof,collectedAt:new Date(collected).toISOString(),periods,images:listingImages(r.listingImages,periods)};
}

export function projectReview(data,permissions){
  const clean=structuredCloneCompat(data);
  if(!permissions.revenue){
    for(const r of clean.rows){for(const k of revenue)delete r[k];if(r.ad)delete r.ad.adRevenue}
    for(const a of clean.adOnly)delete a.adRevenue;
    const c=clean.channels;
    if(c)for(const r of [c.tiktok,c.tokopedia,c.total,...(c.products||[])])if(r)delete r.gmv;
  }
  if(!permissions.cost){
    for(const r of clean.rows)r.ad=null;
    clean.adOnly=[];for(const k of ["adCurrency","adZone","costTotal","costSum","gap"])delete clean[k];
    clean.issues=clean.issues.filter(s=>!s.includes("广告"));
  }
  return clean;
}
function structuredCloneCompat(x){return JSON.parse(JSON.stringify(x))}

export function createReviewStore(url){
  const pool=url?new pg.Pool({connectionString:url,application_name:"tiktok-review",max:3,connectionTimeoutMillis:6000,
    statement_timeout:18000,idleTimeoutMillis:20000}):null;
  pool?.on("error",()=>console.warn("[tiktok-review] 连接已中断，将在下次访问重连"));
  function db(){if(!pool)err("商品核对数据库未启用",503);return pool}
  async function save({proof:p,periods,collectedAt,insertOnly=false,images}){
    const client=await db().connect();
    try{
      await client.query("BEGIN");
      const pin=[p.shopKey,p.site,p.sellerId,p.miaoshouShopId,p.storeId];
      await client.query("INSERT INTO tiktok_review_shops(shop_key,site,seller_id,shop_id,store_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",pin);
      const hit=await client.query("SELECT 1 FROM tiktok_review_shops WHERE shop_key=$1 AND site=$2 AND seller_id=$3 AND shop_id=$4 AND store_id=$5 FOR UPDATE",pin);
      if(!hit.rowCount)err("卖家与商品核对库既有店铺冲突，已暂停写入",409);
      // Keep the last complete period across stale uploads, retries and outages.
      const saved=await client.query(
        "INSERT INTO tiktok_review_periods AS t(shop_key,day_from,day_to,collected_at,node_id,summary,payload) "+
        "SELECT $1,p.start,p.\"end\",$2,$3,p.summary,p.data FROM jsonb_to_recordset($4::jsonb) p(start date,\"end\" date,summary jsonb,data jsonb) "+
        "ON CONFLICT(shop_key,day_from,day_to) DO UPDATE SET collected_at=excluded.collected_at,node_id=excluded.node_id,summary=excluded.summary,payload=excluded.payload "+
        "WHERE NOT $5::boolean AND t.collected_at<excluded.collected_at AND (NOT (t.summary->>'ads')::boolean OR (excluded.summary->>'ads')::boolean) "+
        "AND (NOT (t.summary->>'dual')::boolean OR (excluded.summary->>'dual')::boolean) "+
        "AND ((t.summary->>'links')::int=0 OR (excluded.summary->>'links')::int>0) RETURNING day_from",
        [p.shopKey,collectedAt,p.nodeId,JSON.stringify(periods),insertOnly]);
      const receipt=await client.query("SELECT (summary->>'links')::int AS links,collected_at FROM tiktok_review_periods WHERE shop_key=$1 AND day_from=$2 AND day_to=$3",[p.shopKey,periods[0].start,periods[0].end]);
      check(receipt.rowCount===1);
      if(images?.length){
        // A missing migration or a photo-only failure must not lose sales data.
        await client.query("SAVEPOINT covers");
        try{await saveListingImages(client,p.shopKey,collectedAt,images)}
        catch{
          await client.query("ROLLBACK TO SAVEPOINT covers");
          console.warn("[tiktok-products] 链接原图保存失败，已保留商品报表");
        }
      }
      await client.query("COMMIT");
      return {written:saved.rowCount,retained:periods.length-saved.rowCount,links:receipt.rows[0].links,collectedAt:receipt.rows[0].collected_at};
    }catch(e){await client.query("ROLLBACK").catch(()=>{});throw e}finally{client.release()}
  }
  async function missingImageDays(keys,from) {
    if (!keys.length) return [];
    // Read only recent daily payloads. A missing SKU picture is not a listing gap.
    return (await db().query(`SELECT p.shop_key AS key,p.day_from::text AS day
      FROM tiktok_review_periods p
      WHERE p.shop_key=ANY($1::text[]) AND p.day_from=p.day_to AND p.day_from >= $2::date
        AND EXISTS (
          SELECT 1 FROM (VALUES ('tiktok',p.payload->'rows'),('tokopedia',p.payload->'channels'->'products')) v(channel,items)
          CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.items)='array' THEN v.items ELSE '[]'::jsonb END) x
          WHERE x->>'id' IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM tiktok_listing_images i WHERE i.shop_key=p.shop_key
              AND i.channel=v.channel AND i.product_id=x->>'id'
          )
        ) ORDER BY p.day_from DESC`,[keys,from])).rows;
  }
  async function list(keys,date=null){
    if(!keys.length)return [];
    return (await db().query("SELECT shop_key AS key,day_from::text AS start,day_to::text AS end,collected_at AS updated,summary FROM tiktok_review_periods WHERE shop_key=ANY($1::text[]) AND (($2::date IS NULL AND day_to>=current_date-120) OR (day_from=$2::date AND day_to=$2::date)) ORDER BY day_to DESC,day_from ASC",[keys,date])).rows;
  }
  async function detail(key,start,end,permissions,actor){
    const args=[key,start,end];
    const res=await db().query("SELECT payload, collected_at AS updated FROM tiktok_review_periods WHERE shop_key=$1 AND day_from=$2 AND day_to=$3",args);
    if(!res.rowCount)err("所选时段尚未入库",404);
    const notes=permissions.cost&&permissions.revenue?(await db().query("SELECT product_id AS id,comment,changed_at AS changed,author_id=$4 AS mine FROM tiktok_review_notes WHERE shop_key=$1 AND day_from=$2 AND day_to=$3 ORDER BY changed_at DESC",[...args,actor])).rows:[];
    return {updated:res.rows[0].updated,period:projectReview(res.rows[0].payload,permissions),notes};
  }
  async function note(key,start,end,input,actor){
    const {productId,comment}=input;
    check(id(productId)&&typeof comment==="string"&&comment.trim().length>0&&comment.length<=500,"核对意见需填写 1–500 字");
    const result=await db().query("INSERT INTO tiktok_review_notes(shop_key,day_from,day_to,product_id,author_id,comment) "+
      "SELECT shop_key,day_from,day_to,$4,$5,$6 FROM tiktok_review_periods WHERE shop_key=$1 AND day_from=$2 AND day_to=$3 "+
      "AND (payload->'rows' @> $7::jsonb OR payload->'channels'->'products' @> $7::jsonb OR payload->'adOnly' @> $7::jsonb) "+
      "ON CONFLICT(shop_key,day_from,day_to,product_id,author_id) DO UPDATE SET comment=excluded.comment,changed_at=now()",
      [key,start,end,productId,actor,comment.trim(),JSON.stringify([{id:productId}])]);
    if(!result.rowCount)err("未找到对应商品",404);
  }
  async function bindings() {
    if (!pool) return [];
    return (await db().query('SELECT store_id AS "storeId", shop_key AS "shopKey", seller_id AS "sellerId", shop_id AS "miaoshouShopId", site FROM tiktok_review_shops')).rows;
  }
  return {save,bindings,list,missingImageDays,detail,note,dailyFacts:(keys,range)=>readDailyFacts(db(),keys,range),close:()=>pool?.end(),
    rememberLinks:payload=>rememberLinks(db(),payload),
    report:(input,permissions,rates,catalog)=>readProductReport(db(),input,permissions,rates,catalog,projectReview)};
}

export function periodVisible(context,key,start,end){
  if(!validDate(start)||!validDate(end)||end<start||Date.parse(end)-Date.parse(start)>6*day)return false;
  if(context.visibleShopKeys!==null&&!context.visibleShopKeys.has(key))return false;
  if(context.wholeDays)for(let d=start;d<=end;d=shift(d,1))if(!context.wholeDays.has(JSON.stringify([key,d])))return false;
  return true;
}

// Intersect the viewer's visible shops with concrete grants only. The organization
// assigns labels, never permissions. A global administrator is not every shop's operator.
export function reportShopAccess(shops,{nodes,accounts,scopeFor,includeEmptyGroups=false}){
  const keys=new Set(shops.map(s=>s.key));
  const groups=new Map(),membership=new Map();
  for(const n of nodes){
    if(n.kind!=="department"||n.status!=="active")continue;
    const id=filterId("department",n.id);
    groups.set(id,{id,label:n.name});
    for(const uid of new Set([n.leaderId,...(n.memberIds||[])].filter(Boolean)))membership.set(uid,id);
  }
  const operators=[];
  for(const user of accounts){
    if(!["admin","direct"].includes(user.role)||!shopDailyPermissions(user).view)continue;
    const granted=scopeFor(user,shops);
    const shopKeys=[...(granted||[])].filter(k=>keys.has(k));
    if(!shopKeys.length)continue;
    const label=String(user.displayName||user.username||"").trim();
    if(!label)continue;
    operators.push({id:filterId("account",user.id),label,groupId:membership.get(user.id)||"",shopKeys});
  }
  const used=new Set(operators.map(o=>o.groupId));
  return {groups:[...groups.values()].filter(g=>includeEmptyGroups||used.has(g.id)),operators};
}

function filterId(kind,id){
  return createHash("sha256").update(kind+"|"+id).digest("hex").slice(0,24);
}

export async function serveReviews({store,context,permissions,actor,input,writing,log,metricsForDay,visibleCatalog,shopAccess}){
  if(!permissions.view)err("该账号无权查看店铺日报",403);
  const shops=context.shops.filter(s=>/^(ID|MY|VN)\|tiktok\|/.test(s.key)&&
    (context.visibleShopKeys===null||context.visibleShopKeys.has(s.key)));
  const canNote=!!(permissions.edit&&permissions.cost&&permissions.revenue);
  if(input.key||writing){
    const {key,start,end}=input;
    if(!shops.some(x=>x.key===key)||!periodVisible(context,key,start,end))err("当前账号无权查看该店铺或时段",403);
    if(writing){
      if(!canNote)err("当前账号只有查看权限",403);
      await store.note(key,start,end,input,actor);
      log(key,start,end,input.productId);return {ok:true};
    }
    if(input.report==="1")return {ok:true,...await store.report(input,permissions,context.exchangeRates,visibleCatalog)};
    return {ok:true,...await store.detail(key,start,end,permissions,actor)};
  }
  const date=input.day??null;
  if(date!==null)check(validDate(date),"请选择有效的日报日期");
  const list=await store.list(shops.map(x=>x.key),date);
  const overview=new Map();
  if(date){
    const keys=new Set(shops.map(s=>s.key));
    for(const m of metricsForDay(date)){
      if(m.date!==date||m.salesChannel!=="TIKTOK_SHOP"||!keys.has(m.shopKey)||!periodVisible(context,m.shopKey,date,date))continue;
      if(m.definitionVersion!=="tiktok-shop-overview-v3"){
        overview.set(m.shopKey,{legacy:true});
        continue;
      }
      overview.set(m.shopKey,{orderCount:m.orderCount,visitors:m.visitors,impressions:m.impressions,currency:m.currency,
        ...(permissions.revenue?{payAmount:m.payAmount}:{})});
    }
  }
  const periods=list.filter(r=>periodVisible(context,r.key,r.start,r.end)).map(r=>{
    const summary={...r.summary};
    if(!permissions.cost){delete summary.ads;summary.issues=summary.issues.filter(s=>!s.includes("广告"))}
    return {...r,summary,...(date?{overview:overview.get(r.key)||null}:{})};
  });
  for(const [key,value] of overview){
    if(!periods.some(p=>p.key===key))periods.push({key,start:date,end:date,overview:value,summary:{noProducts:true,issues:["商品待补"]}});
  }
  const visible=shops.filter(s=>date?periodVisible(context,s.key,date,date):!context.wholeDays||periods.some(p=>p.key===s.key));
  return {ok:true,canNote,cost:permissions.cost,revenue:permissions.revenue,periods,
    ...(!date&&shopAccess?{access:shopAccess(visible)}:{}),
    shops:visible.map(s=>({key:s.key,site:s.key.split("|")[0],
      name:s.displayName||s.rawName||s.key,alias:s.miaoshouShopName||s.rawName||"",linked:!!s.miaoshouShopId&&!s.miaoshouBindingStale}))};
}
