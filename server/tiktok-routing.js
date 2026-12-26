import { createHash } from "node:crypto";
import { checkDirectory, mergeTikTokPins } from "./tiktok-order-proof.js";

const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const tk = s => /^(tiktok(\s*shop)?|tk|tt|tokopedia)$/i.test(s.platform);
const reject = message => { throw Object.assign(Error(message), {code:"STORE_MAPPING_REQUIRED",statusCode:409}); };
const valid = id => typeof id === "string" && /^\d{1,30}$/.test(id);
const same = (s,t) => ["storeId","sellerId","miaoshouShopId","shopKey"].some(k => s[k] && s[k]===t[k]);
const deviceIssue = s => s.deviceState === "disabled" || /封了|不续|不要续|已停用/.test(s.storeName) ? "已标记停用" :
  s.deviceState === "missing" || s.failureCategory === "device" && !s.deviceState ? "未关联设备" : "";
const active = n => !!n && !n.disabled;

// A heartbeat is evidence of visibility, never authority to take an existing assignment.
// Production roles are keyed by immutable paired node IDs, never by editable aliases.
export function createTikTokRouting({center,daily,reviews,policy,master,now=Date.now}) {
  const production = new Set(policy?.productionNodeIds || []);
  const tests = new Set(policy?.testNodeIds || []);
  const role = id => tests.has(id) ? "test" : production.has(id) ? "production" : "unassigned";
  const starts = new Map(), saving = new Set();
  let products, loading;
  async function ready() {
    if (!products) {
      loading ||= reviews.bindings().then(rows => { products=rows; }).finally(()=>{ loading=null; });
      await loading;
    }
  }
  function pins() {
    if (!products) reject("尚未取得商品报表绑定，稍后重试");
    return [...daily.tikTokPins(), ...products];
  }
  function snapshot() {
    const nodes = center.listNodes().map(n=>center.getNode(n.id));
    const groups = new Map();
    for(const node of nodes) for(const store of node.stores.filter(tk)) {
      if (!valid(store.storeId)) continue;
      if (!groups.has(store.storeId)) groups.set(store.storeId,[]);
      groups.get(store.storeId).push({node,store});
    }
    const state=daily.tikTokAssignments();
    return {nodes,groups,state,identities:pins(),shops:master()};
  }
  // Seed once on a paired node heartbeat. Unknown or ambiguous nodes cannot win by timing.
  function initialize() {
    const {groups,state}=snapshot();
    let changed=false;
    for(const [id,entries] of groups) {
      if (state.owners[id]) continue;
      const candidates=entries.filter(e=>role(e.node.id)==="production");
      if (candidates.length!==1 || !active(candidates[0].node) || !candidates[0].store.enabled) continue;
      state.owners[id]={nodeId:candidates[0].node.id,site:candidates[0].store.site,since:0};
      changed=true;
    }
    if(changed) daily.saveTikTokAssignments(state);
  }
  function describe(ctx,id,directory) {
    const entries=ctx.groups.get(id) || [], assignment=ctx.state.owners[id];
    const owner=ctx.nodes.find(n=>n.id===assignment?.nodeId);
    const pin=ctx.identities.find(p=>p.storeId===id);
    const site=pin?.site || assignment?.site || entries[0]?.store.site;
    let conflict="", shopName="";
    if (!["ID","MY","VN"].includes(site) || (assignment && assignment.site!==site) ||
        entries.some(e=>e.store.site!==site) || new Set(entries.map(e=>e.node.id)).size!==entries.length) conflict="站点或紫鸟窗口不唯一";
    if (pin) {
      try {
        for (const other of ctx.identities.filter(p=>same(p,pin))) mergeTikTokPins([pin],[other]);
        if(directory) checkDirectory(pin,directory,ctx.shops);
        const matches=ctx.shops.filter(m=>m.platform==="tiktok" && String(m.shopId)===pin.miaoshouShopId && m.site===site);
        shopName=matches[0]?.shopNick || pin.shopKey;
        if (matches.length!==1 || matches[0].status!=="normal" || matches[0].connectionStatus==="invalid") conflict="妙手授权异常";
      } catch(e) { conflict=e.message; }
    }
    const current=entries.find(e=>e.node.id===owner?.id);
    return {entries,assignment,owner,current,site,pin,conflict,shopName};
  }
  function status(ctx,id,nodeId,info=describe(ctx,id)) {
    const {pin,owner,shopName,assignment,conflict}=info;
    const e=info.entries.find(x=>x.node.id===nodeId);
    const s=e?.store;
    let reason=conflict;
    if (!reason && pin && ((s?.shopKey && s.shopKey!==pin.shopKey) || (s?.tikTokSeller && s.tikTokSeller!==pin.sellerId))) reason="本机店铺身份冲突";
    const issue=s && deviceIssue(s);
    const other=owner && nodeId!==owner.id;
    const label=reason ? "身份冲突" : issue ? "设备异常" : pin ? "已验证" : "待验证";
    const block=reason || (!active(e?.node) || !s.enabled ? "节点或窗口已停用" : issue) ||
      (role(nodeId)==="test" ? "测试电脑，仅限单店只读试采" : other ? "由"+owner.name+"负责" :
      !owner || role(nodeId)!=="production" ? "待分配主采集电脑" : "");
    return {storeId:id,site:info.site,shopKey:pin?.shopKey || "",shopName,verified:!!pin && !reason,
      label,ownerName:owner?.name || "",ownerId:assignment?.nodeId || "",block,
      allowed:!block, preview:!reason && !issue && active(e?.node) && s.enabled && role(nodeId)==="test"};
  }
  function route(nodeId,ctx=snapshot()) {
    const stores=[];
    for (const [id,entries] of ctx.groups) if (entries.some(e=>e.node.id===nodeId)) stores.push(status(ctx,id,nodeId));
    const data={role:role(nodeId),stores};
    return {...data,revision:hash([nodeId,data])};
  }
  function check(nodeId,{storeId,site,preview=false,shopKey=""}={}) {
    if(!valid(storeId)) return {allowed:false,message:"无效的紫鸟窗口"};
    const ctx=snapshot(), info=describe(ctx,storeId), s=status(ctx,storeId,nodeId,info);
    if(!(s.allowed || preview===true && s.preview) || !info.entries.some(e=>e.node.id===nodeId && e.node.online) ||
        site!==s.site || (s.shopKey && shopKey && s.shopKey!==shopKey)) {
      return {allowed:false,message:s.block || "电脑离线或店铺身份已变更，请刷新"};
    }
    if (s.preview && (starts.get(storeId)>now() || info.owner?.running)) {
      return {allowed:false,message:"主电脑正在采集或刚启动该店，暂缓试采"};
    }
    starts.set(storeId,now()+180000);
    return {allowed:true,shopKey:s.shopKey};
  }
  function guard(nodeId,proof,dryRun=false) {
    const ctx=snapshot(), info=describe(ctx,proof.storeId);
    const s=status(ctx,proof.storeId,nodeId,info);
    if (!(s.allowed || dryRun && s.preview) || proof.nodeId!==nodeId || proof.site!==s.site ||
        proof.issuedAt <= (info.assignment?.since || 0)) reject(s.block || "采集归属已变更，请重新核验");
    // Check against both committed stores as well as first-time product writes in flight.
    for(const p of [...ctx.identities,...saving].filter(p=>same(p,proof))) mergeTikTokPins([p],[proof]);
  }
  async function saveReport(nodeId,report) {
    const p=report.proof;
    guard(nodeId,p);
    saving.add(p);
    try {
      const result=await reviews.save(report);
      if (!products.some(x=>x.storeId===p.storeId)) products=mergeTikTokPins(products,[p]);
      return result;
    } finally { saving.delete(p); }
  }
  function board(directory) {
    const ctx=snapshot(), rows=[];
    const devices=ctx.nodes.map(n=>({id:n.id,name:n.name,role:role(n.id),online:n.online,running:n.running,
      schedule:n.schedule.enabled ? n.schedule.times.join("、") : "",synced:!!(n.online && n.tikTokRouting && route(n.id,ctx).revision===n.tikTokRevision),
      upgraded:n.tikTokRouting,storeListAt:n.storeListAt}));
    function problem(n) {
      const fresh=t=>now()-Date.parse(t)>=-60000 && now()-Date.parse(t)<=1800000;
      if(!active(n) || !n.online) return "离线或停用";
      if(!n.tikTokRouting) return "请升级同舟智数";
      if(!devices.find(d=>d.id===n.id)?.synced) return "等待同步规则";
      if(n.running || center.activeCommands(n.id).length || n.tikTokPending || n.health?.uploadPendingSince) return "有任务或待上传数据";
      if(!fresh(n.storeListAt) || !fresh(n.health?.checkedAt) || n.health?.bridge!=="ok" || !n.health?.ziniaoCli || n.health?.nodeFailure) return "请刷新店铺并确认紫鸟连接";
      return "";
    }
    const issues=new Map(ctx.nodes.map(n=>[n.id,problem(n)]));
    for (const [id,entries] of ctx.groups) {
      const info=describe(ctx,id,directory);
      const {pin,owner,assignment,current,conflict}=info;
      const source=current || entries.find(x=>role(x.node.id)==="production") || entries[0];
      const s=status(ctx,id,source.node.id,info);
      const copies=entries.map(e=>({nodeId:e.node.id,name:e.node.name,...status(ctx,id,e.node.id,info)}));
      const targets=[];
      for (const {node:n,store:t} of entries) {
        if (n.id===owner?.id || role(n.id)!=="production") continue;
        const dest=copies.find(c=>c.nodeId===n.id);
        const reasons=[];
        if(conflict || dest.label==="身份冲突" || s.label==="身份冲突") reasons.push(conflict || "窗口身份冲突");
        if(!pin && assignment) reasons.push("请先由主电脑完成订单核验");
        if(assignment && !current) reasons.push("原电脑缺少该窗口，请先核实");
        if(!t.enabled || t.deviceState!=="ready" || deviceIssue(t)) reasons.push("接手窗口未启用或设备异常");
        if(starts.get(id)>now() || [...saving].some(p=>p.storeId===id)) reasons.push("刚开始采集或正在入库，请稍后重试");
        for(const m of [owner,n].filter(Boolean)) if(issues.get(m.id)) reasons.push(m.name+" · "+issues.get(m.id));
        const token=reasons.length?"":hash([id,info.site,assignment,pin,n.id,t.storeName,n.schedule,owner?.name,n.name]);
        targets.push({id:n.id,name:n.name,token,reasons});
      }
      const state=conflict || s.label==="身份冲突" ? "身份冲突" : !current ? "待分配" :
        !current.store.enabled || deviceIssue(current.store) ? "设备异常" : !pin ? "待验证" : "已验证";
      const hint=conflict || (assignment && !current ? "原电脑缺少该窗口" : !current && !targets.length ? "请在正式电脑授权同编号窗口" :
        !current ? "请选择主采集电脑" : s.block || (!pin ? source.store.lastMessage || "采集时自动核对妙手订单" : ""));
      rows.push({storeId:id,storeName:source.store.storeName,site:info.site,shopName:info.shopName,
        ownerName:owner?.name || "",ownerId:owner?.id || "",verified:s.verified,state,hint,copies,targets});
    }
    return {devices,rows,history:ctx.state.history.slice(-100).reverse()};
  }
  function transfer(input,by,directory) {
    if(input?.confirmed!==true || !input.token) reject("请核对店铺和电脑再确认");
    const {rows}=board(directory);
    const row=rows.find(r=>r.targets.some(x=>x.token===input.token));
    if(!row) reject("店铺归属、身份或任务状态已变化，请刷新");
    const to=row.targets.find(x=>x.token===input.token);
    const state=daily.tikTokAssignments(), at=now();
    const event={storeId:row.storeId,shopName:row.shopName || row.storeName,from:row.ownerId,fromName:row.ownerName,
      to:to.id,toName:to.name,at:new Date(at).toISOString(),by};
    state.owners[row.storeId]={nodeId:to.id,site:row.site,since:at};
    state.history.push(event);
    daily.saveTikTokAssignments(state);
    return event;
  }
  function decorate(node) {
    const items=route(node.id).stores;
    const stores=(node.stores || center.getNode(node.id).stores).map(store=>{
      if(!tk(store)) return store;
      const r=items.find(x=>x.storeId===store.storeId);
      return {...store,matched:!!r?.verified,shopKey:r?.shopKey || "",shopName:r?.shopName || "",tikTok:r};
    });
    return {...node,...(node.stores?{stores}:{}),unmatchedStoreCount:stores.filter(s=>s.enabled&&!s.matched).length};
  }
  return {ready,initialize,role,route,check,guard,saveReport,board,transfer,decorate};
}
