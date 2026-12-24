// Access records contain only approved metadata. Never persist raw URLs, auth headers,
// arbitrary request bodies, customer details or file links.
const modules = {
  products:"产品库", qualifications:"资质库", assets:"素材库", "warehouse-info":"仓库信息",
  "shop-wallet":"店铺余额",
  "shop-daily":"店铺日报", "shop-daily-report":"店铺日报", "tiktok-product-daily":"TikTok 商品日报",
  "order-analysis":"订单分析", orders:"订单", inventory:"库存", "inventory-ledger":"库存流水",
  "inventory-value":"库存货值", "movement-history":"动销历史", movement:"动销分析",
  "performance-analytics":"经营贡献", "action-log":"操作日志", "login-audit":"登录日志",
  "access-audit":"访问审计", "ip-blocklist":"IP 黑名单", users:"用户管理", dashboard:"经营总览",
  "quick-nav":"快捷导航", "stockup-workflow":"备货协同", "order-snapshot":"订单快照",
  "domestic-inventory":"国内库存", "warehouse-sync":"仓库同步", "system-backup":"系统备份",
  "shop-daily-reports":"店铺日报", miaoshou:"妙手 ERP", "collector-center":"采集中心",
  "after-sales":"售后", "warehouse-connections":"仓库授权", "catalog-shares":"产品分享",
  "shop-daily-reviews":"日报核对", "stockup":"备货", "ozon":"Ozon 订单", "login":"登录",
  "catalog-images":"产品图片", "media":"媒体", "tiktok":"TikTok", "warehouse":"仓库",
};
const literal = new Set(["files","file","sync","export","download","export.csv","list","details","detail","summary","report","records","query","items","orders","status","daily","logs","shops","results","history","products","assets","qualifications","inventory","images","import","csv","xlsx","reports","order-analysis","settings","catalog","data","search","statistics"]);
function pathInfo(path) {
  const parts=path.slice(5).split("/");
  const head=parts[0];
  const label=Object.hasOwn(modules,head) ? modules[head] : "其他业务接口";
  const safePath="/api/"+parts.slice(0,6).map((part,i)=> (i===0 ? Object.hasOwn(modules,part) : literal.has(part)) ? part : "…").join("/");
  return {label,path:safePath};
}
const clean=(value,n=80)=>typeof value==="string"?value.replace(/[\x00-\x1f]/g," ").trim().slice(0,n):"";
const safeLabel=(value,n)=>/https?:|[?&#=]|\b(?:Bearer|token|cookie|password)\b/i.test(value)?"":clean(value,n);
export function recordResponseMeta(res,status,payload) {
  const state=res.accessMeta;
  if(!state || status<200 || status>=300 || !payload || state.blocked) return;
  const name=state.path.slice(5);
  const key=({products:"catalog",assets:"assets",qualifications:"qualifications","warehouse-info":"warehouseInfo"})[name];
  if(typeof key==="string" && Array.isArray(payload[key])) {
    const rows=payload[key];
    state.count=rows.length;
    if(key==="warehouseInfo") return;
    state.items=rows.slice(0,500).map(item=>[safeLabel(item?.sku||item?.skuNo,64),
      safeLabel(item?.qualificationName||item?.assetName||item?.name||item?.productName,80),
      Array.isArray(item?.files)?item.files.length:null]);
  } else {
    const list=Array.isArray(payload)?payload:[payload.rows,payload.items,payload.orders,payload.entries,payload.records,payload.shops,payload.inventory,payload.data].find(Array.isArray);
    if(list) state.count=list.length;
  }
}
// A short burst alone does not identify a bot. Surface it for manual review.
const bursts=new Map();
function highFrequency(userId,ip) {
  const key=userId+"|"+ip;
  const minute=Math.floor(Date.now()/60000);
  if(bursts.size>5000) bursts.clear();
  const previous=bursts.get(key);
  if(!previous || previous.minute!==minute) bursts.set(key,{minute,count:1});
  else previous.count++;
  return bursts.get(key).count>=100;
}
export function observeAccess(req,res,url,store,ip) {
  const blocked=store.blocked(ip);
  const path=url.pathname;
  if (!blocked && (!path.startsWith("/api/") || ["/api/login","/api/health","/api/me","/api/access-audit","/api/access-audit/event","/api/ip-blocklist","/api/access-gate"].includes(path) || req.method==="OPTIONS")) return false;
  const state=res.accessMeta={blocked,path};
  const start=Date.now();
  function finish(abort) {
    res.off("finish",done);
    res.off("close",closed);
    try {
      const auth=req.accessIdentity;
      if (!blocked && !auth?.username) return;
      const info=pathInfo(path);
      const status=abort?499:res.statusCode;
      const returned=status>=200 && status<300;
      const file=/attachment/i.test(String(res.getHeader("Content-Disposition")||"")) || /\/(?:files\/|download\b|export\b)/.test(path);
      const kind=blocked?"blocked":file?"download":req.method==="GET"?"read":"request";
      const ua=clean(req.headers["user-agent"],200);
      const client=(ua.match(/material-sync|python-urllib|python-requests|httpx|curl|wget|axios|postmanruntime|headlesschrome|go-http-client|node-fetch|undici|playwright/i)||[])[0];
      const flags=[];
      if (client) flags.push("自动化客户端特征");
      if (auth && highFrequency(auth.userId,ip)) flags.push("每分钟请求至少 100 次");
      if (blocked) flags.push("命中黑名单");
      else if (status===404) flags.push("路径不存在");
      else if (status===401 || status===403) flags.push("无权访问");
      const filters={};
      for (const key of ["from","to","date","startDate","endDate","page","pageSize","mode","platform","sku","shopId","country"]) {
        const value=url.searchParams.get(key);
        if(value && /^[\p{L}0-9_. -]{1,50}$/u.test(value)) filters[key]=value;
      }
      store.append({...auth,ip,kind,status,...info,flagged:flags.length>0,flags,method:req.method,
        client:client || (/Mozilla\//i.test(ua)?"浏览器标识":ua?"其他客户端":"未提供"),
        duration:Math.max(0,Date.now()-start),bytes:abort?null:Number(res.getHeader("Content-Length")||0)||null,
        ...(blocked?{}:{filters}),...(returned?{count:state.count,items:state.items}:{})});
    } catch { console.error("[access-audit] request summary failed"); }
  }
  const done=()=>finish(false),closed=()=>finish(true);
  res.once("finish",done);
  res.once("close",closed);
  return blocked;
}
export function browserActivity(data) {
  const label=safeLabel(data?.page,48);
  if (!label || !["page","click","export","product"].includes(data?.kind))
    throw Object.assign(new Error("访问事件无效。"),{statusCode:400});
  return {label,kind:data.kind,subject:data.kind==="page"?"":safeLabel(data.subject,100),sku:safeLabel(data.sku,64),status:200};
}
