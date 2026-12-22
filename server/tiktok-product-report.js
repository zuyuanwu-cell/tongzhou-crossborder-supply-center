import { buildRateLookup, marketRateToCny } from "./shop-daily-report.js";

// Keep marketplace IDs as strings. A rounded JS number can point to a different link.
export function packageLinks(payload) {
  const data=payload?.data ?? payload;
  const rows=Array.isArray(data)?data:data?.orderPackageList ?? data?.packageList;
  const found=[];
  for(const row of Array.isArray(rows)?rows:[]) {
    const shop=String(row?.orderInfo?.shopId ?? row?.shopId ?? "");
    if(!/^\d+$/.test(shop))continue;
    for(const item of Array.isArray(row.items)?row.items:[]) {
      const id=item?.platformItemId,sku=String(item?.platformOuterSkuId||"").trim();
      if(!item?.isGift && typeof id==="string" && /^\d{16,22}$/.test(id) &&
         sku && sku.length<=250 && !/kongbao-001/i.test(sku))found.push({shop,id,sku});
    }
  }
  return found;
}

export async function rememberLinks(pool,payload) {
  const links=packageLinks(payload);
  if(!links.length)return;
  await pool.query(
    "INSERT INTO tiktok_product_skus(shop_id,product_id,sku) "+
    "SELECT DISTINCT m.shop,m.id,m.sku FROM jsonb_to_recordset($1::jsonb) m(shop text,id text,sku text) "+
    "JOIN tiktok_review_shops s ON s.shop_id=m.shop ON CONFLICT DO NOTHING",[JSON.stringify(links)]);
}

const key=s=>String(s||"").trim().toUpperCase();
const countries={ID:["印度尼西亚","印尼","INDONESIA","ID"],MY:["马来西亚","马来","MALAYSIA","MY"],VN:["越南","VIETNAM","VN"]};
export function productMatches(links,catalog,site) {
  // Use the permission-filtered catalog only. Ambiguous aliases never select a random image.
  const index=new Map();
  for(const p of catalog) {
    if(site&&!countries[site]?.includes(key(p.country)))continue;
    for(const code of [key(p.sku),key(p.countrySku),key(p.skuNo)].filter(Boolean)) {
      if(!index.has(code))index.set(code,p);
      else if(index.get(code)!==p)index.set(code,null);
    }
  }
  const byId=new Map(),partial=new Set();
  for(const {id,sku} of links) {
    if(/kongbao-001/i.test(sku))continue;
    for(const part of key(sku).split("+")) {
      const code=part.replace(/\s*\*\d+\s*$/,"").trim();
      const suffix=/-(ID|MY|VN)SF\d+$/.exec(code);
      const p=index.has(code)?index.get(code):suffix&&(!site||site===suffix[1])?index.get(code.slice(0,suffix.index)):null;
      if(!p){partial.add(id);continue;}
      if(!byId.has(id))byId.set(id,new Map());
      const sku=key(p.sku||p.skuNo);
      byId.get(id).set(sku,{sku,name:p.name,category:p.category,image:p.imageUrl||""});
    }
  }
  return Object.fromEntries([...byId].map(([id,items])=>[id,[...items.values()]
    .map(p=>partial.has(id)?{...p,partial:true}:p).sort((a,b)=>a.sku.localeCompare(b.sku))]));
}

export async function readProductReport(pool,{key,start,end},permissions,exchangeRates,visibleCatalog,project) {
  // Prefer a native period. Only use daily facts if that exact report is unavailable.
  const {rows}=await pool.query(
    "WITH native AS (SELECT * FROM tiktok_review_periods WHERE shop_key=$1 AND day_from=$2 AND day_to=$3) "+
    "SELECT day_from::text AS start,day_to::text AS end_day,payload,collected_at AS updated FROM native UNION ALL "+
    "SELECT day_from::text,day_to::text,payload,collected_at FROM tiktok_review_periods WHERE shop_key=$1 "+
    "AND day_from=day_to AND day_from BETWEEN $2 AND $3 AND NOT EXISTS(SELECT 1 FROM native) ORDER BY 1",
    [key,start,end]);
  const lookup=buildRateLookup(exchangeRates);
  const periods=rows.map(({start,end_day,payload,updated})=>{
    const p=project(payload,permissions);
    return {...p,start,end:end_day,updated,
      ...(permissions.revenue?{fx:marketRateToCny(lookup,p.currency,end_day)||null}:{}),
      ...(permissions.cost?{adFx:marketRateToCny(lookup,p.adCurrency,end_day)||null}:{})};
  });
  const ids=[...new Set(periods.flatMap(p=>[...p.rows,...p.adOnly,...(p.channels?.products||[])].map(r=>r.id)))];
  let products={},mappingUnavailable=false;
  if(ids.length && visibleCatalog) {
    try {
      const links=await pool.query("SELECT product_id AS id,sku FROM tiktok_product_skus "+
        "JOIN tiktok_review_shops USING(shop_id) WHERE shop_key=$1 AND product_id=ANY($2::text[])",[key,ids]);
      if(links.rows.length)products=productMatches(links.rows,visibleCatalog(),key.split("|")[0]);
    } catch {
      mappingUnavailable=true;
      console.warn("[tiktok-products] 商品映射暂不可用");
    }
  }
  return {periods,products,mappingUnavailable};
}
