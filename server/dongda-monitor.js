import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { selfIds } from "./ru-warehouse-scope.js";

const hour=3600000;
const nowIso=()=>new Date().toISOString();
const pause=ms=>new Promise(done=>setTimeout(done,ms));
const key=(platform,account)=>String(platform).toLowerCase()+"|"+String(account).trim().toUpperCase();
function expiry(value) {
  const s=String(value||"").trim().replace(" ","T");
  if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(s))return "";
  const t=Date.parse(s+"+08:00");
  return Number.isFinite(t)&&new Date(t+8*hour).toISOString().slice(0,19)===s?new Date(t).toISOString():"";
}
export function checkState({state,message}) {
  const m=String(message||"").trim();
  if(String(state)==="1" && /^success$|^授权成功$|^验证成功$/i.test(m)) return "passed";
  if(String(state)!=="0" || /超时|稍后|限流|频繁|请求过多|登录|timeout|too many|rate limit|\b429\b|session/i.test(m))return "error";
  if(/(?:api[-_ ]?key|token|密钥|令牌|授权).{0,50}(?:expired|过期|失效|已撤销)/i.test(m)) return "expired";
  if(/invalid (?:api[-_ ]?key|api access token|access token)|(?:api[-_ ]?key|token|授权|密钥).{0,22}(?:invalid|无效|revoked)/i.test(m))return "invalid";
  return "error";
}
export async function readDongda(api,wait=pause,progress=()=>{}) {
  const list=[], ids=new Set();
  let total=0;
  for(let page=1;page<=50;page++){
    const batch=await api.list(page);
    if(!Number.isSafeInteger(batch.total)||batch.total<1||batch.total>5000||!batch.rows.length ||
      (page>1&&total!==batch.total)) throw Error("账号列表不完整");
    total=batch.total;
    for(const row of batch.rows){
      if(!/^\d+$/.test(row.id)||ids.has(row.id)||!row.account||!row.platform||row.enabled===null)throw Error("账号列表异常");
      ids.add(row.id);
      if(["ozon","wildberries"].includes(row.platform))list.push(row);
    }
    if(ids.size>=total)break;
  }
  if(!list.length||ids.size!==total)throw Error("账号列表不完整");
  const checked=[];
  let errors=0;
  for(const r of list) {
    let result=!r.enabled?"disabled":"error";
    if(r.enabled&&r.canCheck){
      try{result=checkState(await api.check(r.id))}catch{result="error"}
      if(result==="error") {
        await wait(2200);
        try{result=checkState(await api.check(r.id))}catch{result="error"}
      }
      if(result==="error"){if(++errors>=5)throw Error("连续检测异常")}else errors=0;
      await wait(900);
    }
    // Do not persist account payloads, returned error messages, session fields or secrets.
    checked.push({id:r.id,platform:r.platform,account:r.account,alias:r.alias,result,
      expiresAt:expiry(r.expiration),reportedExpired:r.expired===true,checkedAt:nowIso()});
    progress(checked.length,list.length);
  }
  return checked;
}
export function labelFor(r,now=Date.now()) {
  if(now-Date.parse(r.checkedAt)>12*hour||!Number.isFinite(Date.parse(r.checkedAt)))return "数据已过时";
  if(r.result==="disabled")return "已禁用";
  if(r.result==="expired")return "密钥已过期";
  if(r.result==="invalid")return "已失效";
  if(r.result!=="passed")return "检测异常";
  const end=Date.parse(r.expiresAt);
  if(r.reportedExpired||end<=now)return "日期已过待核实";
  return end-now<=14*24*hour?"即将到期":"检测通过";
}
export function linkAccounts(accounts,shops) {
  // Names can be reused. Only exact, platform-scoped, one-to-one joins can route a message.
  const index=new Map(), claims=new Map();
  for(const s of shops) if(s.warehouseIds?.includes(selfIds[1])){
    const k=key(s.platform,s.rawName);
    if(!index.has(k))index.set(k,new Set());
    index.get(k).add(s);
  }
  const candidates=accounts.map(r=>{
    const links=new Set([r.account,r.alias].flatMap(n=>[...(index.get(key(r.platform,n))||[])]));
    for(const s of links)claims.set(s.key,(claims.get(s.key)||0)+1);
    return links.size===1?[...links][0]:null;
  });
  return candidates.map(s=>s&&claims.get(s.key)===1?s:null);
}

export function applyDongda(data,snapshot,shops,now=Date.now()){
  const rows=snapshot.rows, links=linkAccounts(rows,shops);
  const original=data.grants.filter(g=>g.kind==="dd");
  const matched=new Set();
  let linked=0;
  for(const [i,r] of rows.entries()){
    const shop=links[i];
    if(shop)linked++;
    // Accounts without any warehouse order are only visible to unscoped administrators.
    const g=shop?original.find(grant=>grant.key===shop.key):null;
    if(!g && (shop||!data.admin))continue;
    const fields={automatic:true,account:r.account,platform:r.platform,alias:r.alias||r.account,
      label:labelFor(r,now),state:r.result,checkedAt:r.checkedAt,expiresAt:r.expiresAt,
      reference:r.id,enabled:r.result!=="disabled"};
    if(g){
      matched.add(g.key);
      Object.assign(g,fields);
    }else{
      data.grants.push({...fields,key:"dd:"+r.id,id:selfIds[1],kind:"dd",name:"俄罗斯 2 仓 · 东达",onlyAccount:true});
    }
  }
  if(snapshot.lastSuccess)for(const g of original)if(!matched.has(g.key)){
    g.label="未匹配账号";
    g.checkedAt="";g.expiresAt="";g.state="unknown";
  }
  if(data.admin)data.dongda={lastSuccess:snapshot.lastSuccess,lastError:snapshot.lastError,
    running:snapshot.running,progress:snapshot.progress,total:rows.length,linked,orderNames:original.length,canStart:snapshot.canStart};
}

// A complete inventory and all results are published in one atomic replacement.
// No notification, account modification, authorization refresh or key storage.
export function createDongdaMonitor({cacheDir,connect,wait=pause}){
  const file=resolve(cacheDir,"dongda-shop-monitor.json");
  let state={rows:[],lastSuccess:"",lastAttempt:"",lastError:""};
  if(existsSync(file)){
    try{
      const snapshot=JSON.parse(readFileSync(file,"utf8"));
      if(snapshot.version===1&&Array.isArray(snapshot.rows))state=snapshot;
    }catch{state.lastError="上次检测记录不可用，等待重试。"}
  }
  let job,progress="";
  function save(next){
    mkdirSync(cacheDir,{recursive:true});
    writeFileSync(file+".tmp",JSON.stringify({...next,version:1}),{mode:0o600});
    renameSync(file+".tmp",file);
    state=next;
  }
  const elapsed=()=>state.lastAttempt?Date.now()-Date.parse(state.lastAttempt):Infinity;
  const canStart=()=>!job && elapsed()>=15*60000;
  function start(){
    if(job)return job;
    const run=async()=>{
      progress="读取东达账号";
      const lastAttempt=nowIso();
      try{
        const rows=await readDongda(await connect(),wait,(n,total)=>{progress=n+" / "+total});
        if(state.rows.length && rows.length<state.rows.length*0.75)throw Error("返回数量异常");
        save({rows,lastSuccess:nowIso(),lastError:"",lastAttempt});
      }catch{
        save({...state,lastAttempt,lastError:"东达巡检异常，保留上次结果，30 分钟后重试。"});
      }
    };
    job=run().finally(()=>{job=null;progress=""});
    return job;
  }
  function tick(){
    if(job)return job;
    const retry=state.lastError||state.rows.some(r=>r.result==="error");
    if(elapsed()>=(retry?0.5:6)*hour)return start();
  }
  return {start,tick,canStart,snapshot:()=>({...state,running:!!job,progress,canStart:canStart()})};
}
