import { normalizedCountryKey } from "./performance-analytics.js";
import { miaoshouBusinessDate } from "./miaoshou-performance.js";

export const currentTikTok = m => m.definitionVersion==="tiktok-shop-overview-v3" &&
  m.salesChannel==="TIKTOK_SHOP" && /^(ID|MY|VN)\|tiktok\|/.test(m.shopKey);
const cell=(key,date)=>JSON.stringify([key,date]);
const finite=v=>typeof v==="number" && Number.isFinite(v);
const closed=/^(cancel(?:led|ed)?|closed|unpaid|wait_buyer_pay|to_cancel|in_cancel)$/i;

// Collect only totals. A product may occur on both channels. Never sum its orders,
// GMV or distinct visitor counts to replace an authoritative shop total.
export async function readDailyFacts(db,keys,{dateFrom,dateTo}){
  if(!keys.length)return [];
  const {rows}=await db.query(`
    SELECT p.shop_key AS "shopKey",s.shop_id AS "shopId",p.day_from::text AS date,
      p.payload->>'currency' AS currency, p.payload->'channels'->'tokopedia' AS toko,
      p.payload->'channels'->'tiktok' AS tt, p.payload->'costTotal' AS cost,
      p.payload->>'adCurrency' AS "adCurrency",p.payload->>'adZone' AS "adZone",
      p.payload->'gap' AS gap, t.*, ad."adRevenue"
    FROM tiktok_review_periods p JOIN tiktok_review_shops s USING(shop_key)
    CROSS JOIN LATERAL (
      SELECT CASE WHEN count(*)=count(clicks) THEN sum(clicks)::float8 END AS clicks,
        CASE WHEN count(*)=count("cartUsers") THEN sum("cartUsers")::float8 END AS carts,
        CASE WHEN count(*)=count("liveGMV") THEN sum("liveGMV")::float8 END AS live,
        CASE WHEN count(*)=count("videoGMV") THEN sum("videoGMV")::float8 END AS video,
        CASE WHEN count(*)=count("cardGMV") THEN sum("cardGMV")::float8 END AS card,
        CASE WHEN count(*)=count(refunds) THEN sum(refunds)::float8 END AS refunds,
        jsonb_agg(ad) FILTER (WHERE ad IS NOT NULL AND ad<>'null'::jsonb) AS ads
      FROM jsonb_to_recordset(p.payload->'rows') AS x(clicks bigint,"cartUsers" bigint,
        "liveGMV" numeric,"videoGMV" numeric,"cardGMV" numeric,refunds numeric,ad jsonb)
    ) t
    CROSS JOIN LATERAL (
      SELECT CASE WHEN count(*)=count("adRevenue") THEN sum("adRevenue")::float8 END AS "adRevenue"
      FROM jsonb_to_recordset(coalesce(t.ads,'[]'::jsonb)||coalesce(p.payload->'adOnly','[]'::jsonb)) AS a("adRevenue" numeric)
    ) ad
    WHERE p.shop_key=ANY($1::text[]) AND p.day_from=p.day_to
      AND p.day_from BETWEEN $2::date AND $3::date`,[keys,dateFrom,dateTo]);
  return rows;
}

// Shipment and COD settlement can be days apart. Filter by local order day
// only after matching the small SKU-specific set to authorized shop days.
export function readTrialLines(ledger){
  return ledger.readOrders({sku:"KONGBAO-001"});
}

// Match a shipped warehouse order to a unique ERP order and the current signed
// store pin. A missing receipt remains unknown. Manual registrations take priority.
export function matchTrialOrders({warehouse,lookup,registered,eligible}){
  const candidates=new Map(),seen=new Set(registered.map(r=>r.orderNo));
  for(const line of warehouse){
    if(String(line.sku).trim().toLowerCase()!=="kongbao-001"||line.platform!=="tiktok"||
      line.status!=="has_out_storage"||!(line.quantity>0))continue;
    const id=String(line.externalOrderNo||line.orderNo||"").trim();
    if(!/^\d{18,20}$/.test(id)||seen.has(id))continue;
    const site=normalizedCountryKey(line.country);
    if(!candidates.has(id))candidates.set(id,site);
    else if(candidates.get(id)!==site)candidates.set(id,null);
  }
  if(!candidates.size)return [];
  const orders=new Map();
  for(const order of lookup([...candidates.keys()])){
    const id=order.platformOrderSn;
    if(order.platform!=="tiktok"||!candidates.has(id))continue;
    orders.set(id,orders.has(id)?null:order);
  }
  const result=[];
  for(const [orderNo,o] of orders){
    if(!o||!o.site||o.site!==candidates.get(orderNo)||[o.appOrderStatus,o.platformOrderStatus].some(v=>closed.test(v)))continue;
    // Platform shop orders follow the placement day, especially for COD.
    const date=miaoshouBusinessDate(o.orderStartedAt,o.site)||miaoshouBusinessDate(o.paidAt,o.site);
    const m=eligible.get(cell(String(o.shopId),date));
    if(!m||!m.shopKey.startsWith(o.site+"|")||o.currency!==m.currency)continue;
    const amount=o.orderAmount>0?o.orderAmount:o.payAmount>0?o.payAmount:null;
    const receivedAmount=Number.isFinite(Date.parse(o.settledAt))&&finite(o.escrowAmount)&&o.escrowAmount!==0?o.escrowAmount:null;
    result.push({shopKey:m.shopKey,shopName:m.shopName,date,orderNo,amount,receivedAmount,quantity:1,autoTrial:true});
  }
  return result;
}

export function joinTikTok({metrics,shops,facts,warehouse,lookup,registered,channel=""}){
  const directory=new Map(shops.map(s=>[s.key,s]));
  const index=new Map(facts.map(x=>[cell(x.shopKey,x.date),x]));
  const existing=new Set(metrics.filter(m=>m.salesChannel==="TOKOPEDIA").map(m=>cell(m.shopKey,m.date)));
  const eligible=new Map(),extra=[];
  const rows=metrics.map(m=>{
    if(!currentTikTok(m))return m;
    const key=cell(m.shopKey,m.date),f=index.get(key),s=directory.get(m.shopKey);
    const id=m.shopKey.startsWith("ID|");
    if(!f||!s||s.miaoshouBindingStale||!s.miaoshouShopId||String(s.miaoshouShopId)!==String(f.shopId)||
       f.currency!==m.currency||existing.has(key))return {...m,joinUnavailable:true};
    const toko=id&&finite(f.toko?.gmv)&&finite(f.toko.orders)?f.toko:null;
    const discrepancy=!!f.tt&&((finite(f.tt.gmv)&&f.tt.gmv!==m.payAmount)||(finite(f.tt.orders)&&f.tt.orders!==m.orderCount));
    const detail={id,toko,ttOrders:m.orderCount,ttPay:m.payAmount,discrepancy,cost:f.cost,adCurrency:f.adCurrency,
      adZone:f.adZone,adRevenue:f.adRevenue,gap:f.gap,ttVisitors:m.visitors,ttClicks:f.clicks,ttCarts:f.carts};
    if(toko)extra.push({shopKey:m.shopKey,date:m.date,currency:m.currency,country:m.country,platform:m.platform,
      salesChannel:"TOKOPEDIA",purchaseChannel:"TOKOPEDIA",definitionVersion:"tokopedia-shop-daily-v1",payAmount:toko.gmv,
      orderCount:toko.orders,visitors:toko.visitors,source:"ziniao",dataStatus:"COMPLETE",updatedAt:m.updatedAt,tk:detail});
    if(!channel||(!id||toko?.orders===0)&&channel==="TIKTOK_SHOP")eligible.set(cell(String(f.shopId),m.date),m);
    return {...m,tk:detail,productClicks:f.clicks,addToCart:f.carts,videoGmv:f.video,liveGmv:f.live,productCardGmv:f.card,
      refundAmount:f.refunds,fieldSources:{...m.fieldSources,addToCart:"ziniao",productClicks:"ziniao"}};
  });
  return {metrics:[...rows,...extra],trials:matchTrialOrders({warehouse,lookup,registered,eligible})};
}
