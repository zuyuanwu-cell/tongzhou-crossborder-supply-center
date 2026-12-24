import pg from "pg";
import { hasPermission } from "./access-control.js";

const currencies = { ID:"IDR", MY:"MYR" };
const failures = new Set(["identity","login","verification","password","timeout","window","layout","currency","resource","failed"]);
const day = 86400000;
const beijing = ms => new Date(ms + 28800000).toISOString().slice(0,10);
const validDate = s => typeof s==="string" && /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const bad = (message,status=400) => { throw Object.assign(new Error(message),{walletStatus:status}); };
const forbidden = () => bad("没有该店铺的余额权限",403);
const validAmount = (s,c) => typeof s==="string" && (c==="IDR"?/^(0|[1-9]\d{0,12})$/:/^(0|[1-9]\d{0,12})(\.\d{1,2})?$/).test(s);
const eligible = b => /^[1-9]\d{6,}$/.test(b.id) && Object.hasOwn(currencies,b.site);
const matched = (b,stores) => {
  const hits=(stores||[]).filter(s=>s.enabled && s.matched && (s.storeId===b.storeId || s.shopKey===b.shopKey));
  return hits.length===1 && hits[0].storeId===b.storeId && hits[0].shopKey===b.shopKey && /shopee/i.test(hits[0].platform);
};

export function walletPlan(bindings,node){
  if(!bindings.protects(node?.id) || node.disabled)return [];
  return [...bindings.byStore.values()].filter(b=>eligible(b)&&matched(b,node.status?.stores))
    .map(b=>({storeId:b.storeId,site:b.site,shopId:b.id,shopKey:b.shopKey}));
}

export function validateSample(bindings,node,event,now=Date.now()){
  if(!bindings.protects(node?.id)||node.disabled)forbidden();
  const b=bindings.byStore.get(event?.storeId);
  if(!b||!eligible(b)||b.id!==event.shopId||b.site!==event.site||b.shopKey!==event.shopKey||
    currencies[b.site]!==event.currency||!matched(b,node.status?.stores))bad("钱包店铺身份不一致，请重新核实绑定",409);
  const {runId,code,amount,at,durationMs,trigger}=event;
  if(typeof runId!=="string"||!/^[a-z0-9_-]{3,100}$/i.test(runId)||!["manual","schedule"].includes(trigger)||
     typeof at!=="string"||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||
     Date.parse(at)>now+120000||Date.parse(at)<now-90*day||!Number.isSafeInteger(durationMs)||durationMs<0||durationMs>day||
     (code==="ok"?!validAmount(amount,event.currency):!failures.has(code)||amount!==undefined))bad("余额记录格式无效");
  return [node.id,runId,b.storeId,b.shopKey,b.id,b.site,event.currency,at,code,amount??null,durationMs,trigger];
}

export function walletRow(b,last,success,yesterday,rules,exchangeRates,now=Date.now()){
  const currency=currencies[b.site];
  const bound=eligible(b);
  const rate=exchangeRates.filter(r=>r.currency===currency && Number(r.rateToCny)>0 && r.effectiveDate<=beijing(now))
    .sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate))[0];
  const amount=success && bound?Number(success.amount):null;
  const override=rules.get(b.shopKey)??null;
  const threshold=override??rules.get(currency)??null;
  const stale=amount!==null && now-Date.parse(success.at)>day;
  const status=!bound?"identity":last?.code||"pending";
  const valid=status==="ok"&&!stale&&amount!==null;
  const advice=!valid?"hold":threshold===null?"unset":amount>=threshold?"ready":"below";
  return {key:b.shopKey,name:b.shopName,site:b.site,currency,amount,threshold,override,status,stale,valid,advice,
    lastAt:last?.at||null,successAt:amount!==null?success.at:null,
    delta:valid && yesterday && beijing(Date.parse(success.at))===beijing(now)?Number((amount-Number(yesterday.amount)).toFixed(2)):null,
    cny:amount!==null&&rate?Number((amount*Number(rate.rateToCny)).toFixed(2)):null,
    rateDate:rate?.effectiveDate||null,rate:rate?Number(rate.rateToCny):null};
}

export function walletPermissions(auth){
  const user=auth?.user;
  const view=Boolean(user && !auth.apiKey && ["direct","admin"].includes(user.role) && user.status!=="disabled" && hasPermission(auth,"shop_wallet_view"));
  return {view,manage:view&&hasPermission(auth,"shop_wallet_manage")};
}

export function createWalletStore(url){
  const pool=url?new pg.Pool({connectionString:url,application_name:"shop-wallet",max:3,connectionTimeoutMillis:5000,statement_timeout:15000}):null;
  pool?.on("error",()=>console.warn("[wallet] 数据库暂不可用"));
  let ready;
  async function db(){
    if(!pool)bad("尚未启用余额数据库",503);
    ready??=pool.query(`
      CREATE TABLE IF NOT EXISTS shop_wallet_snapshots(
        node_id text NOT NULL, run_id text NOT NULL, store_id text NOT NULL, shop_key text NOT NULL,
        shop_id text NOT NULL, site text NOT NULL, currency text NOT NULL, at timestamptz NOT NULL,
        code text NOT NULL, amount numeric(15,2), duration_ms int NOT NULL, trigger_type text NOT NULL,
        received_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(node_id,run_id,store_id),
        CHECK ((code='ok')=(amount IS NOT NULL)), CHECK(amount>=0),
        CHECK((site='ID' AND currency='IDR' AND amount=trunc(amount)) OR (site='MY' AND currency='MYR')));
      CREATE INDEX IF NOT EXISTS shop_wallet_time ON shop_wallet_snapshots(shop_id,at DESC);
      CREATE TABLE IF NOT EXISTS shop_wallet_rules(
        rule_key text PRIMARY KEY,currency text NOT NULL,threshold numeric(15,2) CHECK(threshold>0),
        updated_by text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());`).catch(e=>{ready=null;throw e;});
    await ready;
    return pool;
  }
  async function save(values){
    const result=await (await db()).query(`INSERT INTO shop_wallet_snapshots AS s
      (node_id,run_id,store_id,shop_key,shop_id,site,currency,at,code,amount,duration_ms,trigger_type)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT(node_id,run_id,store_id) DO NOTHING`,values);
    if(!result.rowCount){
      const existing=await pool.query(`SELECT 1 FROM shop_wallet_snapshots WHERE node_id=$1 AND run_id=$2 AND store_id=$3
        AND shop_key=$4 AND shop_id=$5 AND site=$6 AND currency=$7 AND at=$8 AND code=$9 AND amount IS NOT DISTINCT FROM $10::numeric AND duration_ms=$11 AND trigger_type=$12`,values);
      if(!existing.rowCount)bad("任务已上报不同结果",409);
    }
    return {written:result.rowCount};
  }
  async function cycles(shops){
    const ids=shops.filter(eligible).map(b=>b.id);
    const result=await (await db()).query(`SELECT min(at) AS started, count(*)::int AS attempts,
      count(*) FILTER(WHERE code='ok')::int AS successes,
      count(*) FILTER(WHERE code IN ('verification','password','login'))::int AS blocked,
      round(avg(duration_ms)/1000,1) AS seconds, round(sum(duration_ms)/60000.0,1) AS minutes
      FROM shop_wallet_snapshots WHERE shop_id=ANY($1) AND trigger_type='schedule'
      GROUP BY node_id,run_id ORDER BY min(at) DESC LIMIT 3`,[ids]);
    return result.rows;
  }
  async function list(shops,rates,now=Date.now()){
    const ids=shops.filter(eligible).map(b=>b.id);
    const start=Date.parse(beijing(now)+"T00:00:00+08:00");
    const read=async(condition,params=[]) => (await pool.query(`SELECT DISTINCT ON (shop_id) shop_id,shop_key,code,amount,at
      FROM shop_wallet_snapshots WHERE shop_id=ANY($1) ${condition} ORDER BY shop_id,at DESC,received_at DESC`,[ids,...params])).rows;
    await db();
    const [latest,success,yesterday,thresholds]=await Promise.all([
      read(""),read("AND code='ok'"),read("AND code='ok' AND at >= $2 AND at < $3",[new Date(start-day),new Date(start)]),
      pool.query("SELECT rule_key,threshold FROM shop_wallet_rules WHERE threshold IS NOT NULL AND rule_key=ANY($1)",[["IDR","MYR",...shops.map(b=>b.shopKey)]])
    ]);
    const rules=new Map(thresholds.rows.map(r=>[r.rule_key,Number(r.threshold)]));
    const rows=shops.map(b=>{
      const pick=items=>items.find(r=>r.shop_id===b.id&&r.shop_key===b.shopKey);
      return {...walletRow(b,pick(latest),pick(success),pick(yesterday),rules,rates,now),group:b.group,owner:b.owner};
    });
    return {rows,rules:{IDR:rules.get("IDR")??null,MYR:rules.get("MYR")??null}};
  }
  async function history(b,from,to){
    if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>365*day)bad("请选择不超过 366 天的日期范围");
    return (await (await db()).query(`SELECT at,code,amount,duration_ms AS "durationMs",trigger_type AS trigger
      FROM shop_wallet_snapshots WHERE shop_id=$1 AND shop_key=$2 AND at>=$3 AND at<$4 ORDER BY at DESC,received_at DESC`,
    [b.id,b.shopKey,new Date(Date.parse(from)-28800000),new Date(Date.parse(to)+day-28800000)])).rows;
  }
  async function setRule(key,currency,value,actor){
    if(value!==null && (!validAmount(value,currency)||Number(value)<=0))bad("请输入大于零的原币金额，印尼盾须为整数，马币最多两位小数");
    await (await db()).query(`INSERT INTO shop_wallet_rules(rule_key,currency,threshold,updated_by) VALUES($1,$2,$3,$4)
      ON CONFLICT(rule_key) DO UPDATE SET threshold=excluded.threshold,updated_by=excluded.updated_by,updated_at=now()`,[key,currency,value,actor]);
  }
  return {list,history,setRule,save,cycles,close:()=>pool?.end()};
}

export async function walletRequest({auth,method,action,input,shops,rates,center,node,store,audit,fullScope}){
  const {view,manage}=walletPermissions(auth);
  if(!view)forbidden();
  const specific=key=>shops.find(b=>b.shopKey===key)||forbidden();
  const canSetGlobal=manage&&fullScope;
  const available=b=>Boolean(eligible(b)&&node?.shopeeWallet&&!node.disabled&&matched(b,node.stores));
  if(method==="GET"&&action==="history"){
    const b=specific(input.key);
    return {items:await store.history(b,input.from,input.to)};
  }
  if((method==="GET"&&action==="")||(method==="POST"&&action==="export")){
    let selected=shops;
    if(action==="export"){
      if(!Array.isArray(input.keys)||!input.keys.length||input.keys.length>shops.length)bad("请先筛选店铺");
      selected=[...new Set(input.keys)].map(specific);
      audit("导出店铺余额",{count:selected.length});
    }
    const data=await store.list(selected,rates);
    const cycles=action==="" ? await store.cycles(selected) : [];
    return {...data,cycles,manage,canSetGlobal,online:!!node?.online,rows:data.rows.map((row,i)=>({...row,available:available(selected[i])}))};
  }
  if(method!=="POST"||!manage)forbidden();
  if(action==="rule"){
    const global=["IDR","MYR"].includes(input.key);
    if(global&&!canSetGlobal)forbidden();
    const currency=global?input.key:currencies[specific(input.key).site];
    await store.setRule(input.key,currency,input.value,auth.user.id);
    audit("调整余额提醒门槛",{currency,scope:global?"currency":"store",key:input.key,reset:input.value===null});
    return {};
  }
  if(action==="refresh"){
    if(!Array.isArray(input.keys)||!input.keys.length||input.keys.length>shops.length)bad("请先选择店铺");
    const selected=[...new Set(input.keys)].map(specific);
    if(!node?.online || selected.some(b=>!available(b)))bad("采集端离线、版本待更新或绑定发生变化，请刷新后重试",409);
    const busy=new Set(center.activeCommands(node.id).filter(c=>c.type==="collect-wallet").flatMap(c=>c.storeIds));
    const ids=selected.map(b=>b.storeId).filter(id=>!busy.has(id));
    if(ids.length){
      const command=center.createCommand(node.id,{type:"collect-wallet",storeIds:ids,source:"wallet",createdBy:auth.user.id});
      audit("刷新店铺余额",{count:ids.length,commandId:command.id});
    }
    return {queued:ids.length,existing:selected.length-ids.length};
  }
  bad("未找到余额操作",404);
}
