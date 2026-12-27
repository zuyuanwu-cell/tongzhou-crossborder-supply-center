import { addDays, siteToday } from "./collector-quality.js";

export const COVERAGE_DAYS = 90;
const isTikTok = s => /^(tiktok(\s*shop)?|tk|tt|tokopedia)$/i.test(s.platform);

// A visible window is not necessarily a writer. Use the same production route
// as the upload guard. Never fall back to another computer when the owner is busy.
export function coverageIndex({ center, routing, shopee, daily }) {
  const nodes = new Map(center.listNodes().map(n => [n.id,n]));
  const routes = new Map(), pins = new Map(daily.tikTokPins().map(p => [p.storeId,p]));
  const stores = [];
  for (const s of center.storeIndex()) {
    const node = nodes.get(s.nodeId);
    if (!node || node.disabled || !s.enabled) continue;
    if (isTikTok(s)) {
      if (routing.role(s.nodeId) !== "production" || !node.tikTokRouting) continue;
      if (!routes.has(s.nodeId)) {
        try { routes.set(s.nodeId,routing.route(s.nodeId)); }
        catch (error) {
          console.warn("[collector-quality] TikTok assignment unavailable",error.message);
          routes.set(s.nodeId,null);
        }
      }
      const route = routes.get(s.nodeId), rule = route?.stores.find(r => r.storeId === s.storeId);
      if (!rule?.allowed || rule.ownerId !== s.nodeId || route.role !== "production") continue;
      if (!rule.verified || !s.matched || !s.shopKey || s.shopKey !== rule.shopKey || s.site !== rule.site) {
        stores.push({...s, matched:false, shopKey:"", failureCategory:"mapping"});
        continue;
      }
      const pin = pins.get(s.storeId);
      stores.push({...s, platform:"TikTok", routed:true,
        miaoshouShopId:pin?.shopKey === s.shopKey && pin.site === s.site ? pin.miaoshouShopId : "",
        running:s.running || !!node.health?.uploadPendingSince ||
          node.tikTokRevision !== route.revision || !node.schedule?.enabled});
    } else if (/shopee/i.test(s.platform) && shopee.protects(s.nodeId)) {
      const binding = shopee.byStore.get(s.storeId);
      if (!s.matched || !binding || binding.shopKey !== s.shopKey || binding.site !== s.site) {
        stores.push({...s,matched:false,shopKey:"",failureCategory:"mapping"});
        continue;
      }
      stores.push({...s,primaryBinding:true, miaoshouShopId:binding.miaoshouShopId,
        running:s.running || !!node.health?.uploadPendingSince || !node.schedule?.enabled});
    } else if (/shopee/i.test(s.platform)) stores.push(s);
  }
  return stores;
}

// Keep the expensive order aggregation independent of the frequent gap scans.
// Only dated activity is used here. Placed orders cannot substitute for paid orders.
export function createCoverageReader({ performance, reviews, now = Date.now }) {
  let orders = [], cacheKey = "", expires = 0;
  let photos = [], photoKey = "", photoExpires = 0;
  return async function read(stores) {
    const eligible = stores.filter(s => s.routed || s.primaryBinding);
    const ids = [...new Set(eligible.map(s => s.miaoshouShopId).filter(Boolean))].sort();
    const today = siteToday("MY",now()), key = JSON.stringify([today,ids]);
    if (key !== cacheKey || now() >= expires) {
      try {
        orders = ids.length ? performance.listCollectorActivity(ids,addDays(today,-COVERAGE_DAYS-2)) : [];
        cacheKey = key;
        expires = now()+60*60_000;
      } catch (error) {
        if (cacheKey !== key) orders = [];
        console.warn("[collector-quality] order activity unavailable",error.message);
      }
    }
    const days = new Map();
    const add = (shopKey,date) => {
      if (!days.has(shopKey)) days.set(shopKey,new Set());
      days.get(shopKey).add(date);
    };
    const byIdentity = new Map(eligible.filter(s=>s.miaoshouShopId).map(s =>
      [[s.miaoshouShopId,s.site,s.routed?"tiktok":"shopee"].join("|"),s.shopKey]));
    for (const r of orders) {
      const shopKey = byIdentity.get([r.shop_id,r.site,r.platform].join("|"));
      if (shopKey && r.day) add(shopKey,r.day);
    }
    const keys = eligible.filter(s=>s.routed).map(s=>s.shopKey);
    let periods = null;
    if (keys.length) {
      try {
        periods = await reviews.list(keys);
        for (const p of periods) if (p.start === p.end) add(p.key,p.start);
      } catch (error) {
        console.warn("[collector-quality] product coverage unavailable",error.message);
      }
    }
    const scope = JSON.stringify([today,keys.slice().sort()]);
    if (keys.length && periods && (scope !== photoKey || now() >= photoExpires)) {
      try {
        photos = await reviews.missingImageDays(keys,addDays(today,-8));
        photoKey = scope;
        photoExpires = now()+30*60_000;
      } catch (error) {
        photos = [];
        console.warn("[collector-quality] photo coverage unavailable",error.message);
      }
    }
    return {days,periods,photos:scope===photoKey ? photos : []};
  };
}

// Snapshot only. The desktop chooses one window while idle, checks ownership
// again, and may only submit insert-only daily reports and listing pictures.
export function productGaps(evaluation,coverage,now) {
  if (!coverage.periods) return [];
  const seen = new Set(coverage.periods.filter(p=>p.start===p.end).map(p=>p.key+"|"+p.start));
  const photos = new Set(coverage.photos.map(p=>p.key+"|"+p.day));
  const result = [];
  for (const row of evaluation.rows) {
    if (!row.routed || row.owners.length !== 1) continue;
    const owner = row.owners[0];
    if (!owner.online || owner.nodeFailure || owner.bridgeDown ||
        ["login","manual_verification","mapping","device","preopened","window"].includes(owner.failureCategory)) continue;
    const today = siteToday(row.site,now);
    const missing = [], pictures = [];
    for (const day of row.dates.slice(0,31)) {
      if (day >= today || !row.cells[day].confirmedDay) continue;
      const key = row.shopKey+"|"+day;
      if (!seen.has(key)) missing.push(day);
      else if (day >= addDays(today,-7) && photos.has(key)) pictures.push(day);
    }
    if (missing.length || pictures.length) result.push({nodeId:owner.nodeId,storeId:owner.storeId,
      shopKey:row.shopKey,site:row.site,missing,pictures});
  }
  return result;
}

export function productHints(snapshot,route,nodeId,now) {
  if (!snapshot || now < snapshot.at || now-snapshot.at >= 12*60_000 || route?.role !== "production") return [];
  return snapshot.rows.filter(g=>g.nodeId === nodeId && route.stores.some(r=>r.allowed && r.verified &&
    r.ownerId===nodeId && r.storeId===g.storeId && r.shopKey===g.shopKey && r.site===g.site));
}
