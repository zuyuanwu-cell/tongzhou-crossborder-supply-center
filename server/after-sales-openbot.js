import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { decode, encode } from "./business-records.js";
import { credentials, postOpenBot, OpenBotError } from "./openbot-webhook.js";

const minute = 60000;
const hour = 60 * minute;
const maxAge = 24 * hour;
const inspectInterval = 10 * minute;
const configName = "after-sales-openbot.bin";
const signingKey = secret => createHmac("sha256",secret).update("after-sales/openbot/config/v1").digest();
const signature = (secret,text) => createHmac("sha256",secret).update(text).digest("hex");
const active = new Set(["pending_warehouse","processing","awaiting_reshipment","shipped"]);
const actor = { id:"system:after-sales-wechat", displayName:"团团微信" };
const clean = value => String(value || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g," ").trim();
const replyCode = ticket => ticket.id + "/" + ticket.wechatDispatch.id.slice(0,8).toUpperCase();
function requireTrue(ok, message="请求无法核实", status=409) {
  if (!ok) throw new OpenBotError(message,status);
}
function validate(input) {
  const {url,secret}=credentials(input);
  requireTrue(!!secret && /^[a-f0-9]{64}$/.test(input.workerKey) && typeof input.enabled==="boolean"
    && /^[a-z0-9-]{16,80}$/i.test(input.revision),"售后连接配置无效");
  const routes = input.routes;
  requireTrue(Array.isArray(routes) && routes.length>0 && routes.length<=20);
  for (const r of routes) {
    for (const k of ["id","name","chat","sender"]) requireTrue(typeof r[k]==="string" && r[k] && r[k]===clean(r[k]) && r[k].length<=128);
    requireTrue(!r.senderKey || /^[a-f0-9]{64}$/.test(r.senderKey));
  }
  for(const key of ["id","chat"])requireTrue(new Set(routes.map(r=>r[key])).size===routes.length,"推送目标重复");
  return {url,secret,workerKey:input.workerKey,revision:input.revision,enabled:input.enabled,routes};
}
export function protectAfterSalesConfig(input,secret) {
  requireTrue(secret && secret.length >= 32);
  return encode(Buffer.from(JSON.stringify(validate(input))),signingKey(secret),configName);
}
export function loadAfterSalesConfig(path,secret) {
  try {
    const bytes=readFileSync(path);
    requireTrue(secret && secret.length>=32);
    return validate(JSON.parse(decode(bytes,signingKey(secret),configName).toString("utf8")));
  } catch (e) {
    if (e.code!=="ENOENT") console.error("[after-sales] OpenBot 配置不可读，推送已停止");
    return null;
  }
}

export function warehouseText(ticket) {
  const code=replyCode(ticket);
  const need=ticket.needsReissue;
  const lines=[
    need ? "【售后补发｜请安排补发】" : "【售后通知｜无需补发，请勿发货】",
    "售后单 "+code,
    (ticket.wechatDispatch.revised?"重新提交 · 请先核对原单，切勿重复发货\n":"")+
      "仓库 "+clean(ticket.warehouseName)+" · 原订单 "+clean(ticket.originalOrderNumber),
    "问题 "+[ticket.primaryReason,ticket.secondaryReason].map(clean).filter(Boolean).join(" / "),
    "受影响商品 "+ticket.originalItems.filter(i=>i.affectedQty>0).map(i=>clean(i.sku)+" × "+i.affectedQty).join("、"),
  ];
  if (need) {
    lines.push("请按以下清单补发",...ticket.reissueItems.map(i=>clean(i.sku)+" × "+i.quantity+" "+clean(i.productName)));
    lines.push("收件信息 "+clean(ticket.customer?.recipientInfo));
  }
  lines.push("凭证 "+ticket.evidence.length+" 份");
  lines.push("请引用本条回复，或复制上方完整售后单号及斜杠后校验码，加空格和处理结果。");
  lines.push(need?"可回复「已接单」「待补发」「已补发」（请提供面单）或「已完结」。":"请回复「已接单」或「已处理」。仅通知，无需补发。");
  return lines.join("\n");
}

function replyPlan(t, input, route) {
  requireTrue(input.chat===route.chat && input.chatType==="group" && input.sender===route.sender &&
    input.direction==="friend" && (!route.senderKey || route.senderKey===input.senderKey),"回复人或群聊无法核实",403);
  requireTrue(typeof input.messageId==="string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(input.messageId));
  const code=replyCode(t), raw=String(input.text||"").trim();
  const quote=String(input.quote||"").trim();
  const validQuote=quote && quote.split(/\r?\n/)[1]==="售后单 "+code &&
    (warehouseText(t).startsWith(quote) || quote.startsWith(warehouseText(t)+"\n原文件 ")) && (quote.split("\n原文件 ")[0].match(/AS-\d{8}-\d+/g)||[]).length===1;
  const prefix=code+" ";
  const status=raw.startsWith(prefix) && !quote ? raw.slice(prefix.length).trim() : validQuote ? raw : "";
  const pending=t.status==="pending_warehouse";
  const started=t.status==="processing";
  const begin=pending?["accept"]:[];
  if (["已接单","已受理","处理中"].includes(status) && pending) return begin;
  if (["已处理","已完结","处理完成"].includes(status) && ((!t.needsReissue && (pending||started)) || t.status==="shipped")) return [...begin,"complete"];
  if (t.needsReissue && ["待补发","已安排补发"].includes(status) && (pending||started)) return ["await_reshipment"];
  if (t.needsReissue && ["已补发","补发已发出"].includes(status) && (pending||started||t.status==="awaiting_reshipment")) {
    if(!t.labelUploads?.length) return "missing_label";
    return [...begin,"shipped"];
  }
  return null;
}

export function createAfterSalesBot({service,config,warehouses,now=Date.now,transport,automatic=true,onChange=()=>{}}) {
  const settings=config ? validate(config) : null;
  const enabled=!!settings?.enabled;
  const routes=new Map(settings?.routes.map(r=>[r.id,r]));
  function routeFor(t) {
    const r=routes.get(t.warehouseId);
    return r && r.name===t.warehouseName && warehouses().some(w=>w.id===r.id && w.name===r.name) ? r : null;
  }
  let running=false, timer, lastCheck=now(), lastWorker=0, lastCode=0, current;
  const db=service.bindWechatDispatch((t,revised=false)=>{
    if(!enabled||t.silentBackfill||!routeFor(t))return;
    if(automatic) setImmediate(()=>void tick());
    return { id:randomUUID(), revision:settings.revision, revised, created:now(), state:"queued", attempts:0 };
  });
  const eligible=t=>enabled && t?.wechatDispatch?.revision===settings.revision && !t.silentBackfill &&
    active.has(t.status) && !!routeFor(t) && !["stopped","failed"].includes(t.wechatDispatch.state);
  const tasks=()=>db.list().filter(eligible);
  const update=(t,patch,notice,actions=[],by=actor)=>db.commit(t.id,t.wechatDispatch.id,patch,actions,by,notice);
  function flag(t,reason) {
    return update(t,{state:"review",problem:reason},["微信发送待核实",reason]);
  }
  async function tick() {
    if (!enabled || running) return;
    running=true;
    try {
      const open=tasks();
      for(const t of open) {
        const j=t.wechatDispatch;
        if(j.state==="sending" && now()-j.claimed>20*minute) flag(t,"未取得完整发送回执，已停止自动重发");
        else if(["queued","accepted"].includes(j.state) && (now()-j.created>=maxAge || t.status!=="pending_warehouse")) {
          flag(t,"超过发送时限或仓库已处理，请人工核对");
        }
      }
      const pending=tasks().filter(t=>t.wechatDispatch.state==="queued" && (t.wechatDispatch.next||0)<=now());
      const t=pending.at(-1),j=t?.wechatDispatch;
      const inspect=!t && now()-lastCheck>=inspectInterval && tasks().some(row=>["accepted","sent"].includes(row.wechatDispatch.state));
      if(!t && !inspect)return;
      const id=j?.id || randomUUID();
      const payload={type:inspect?"after_sales.inspect":j.revised?"after_sales.resubmitted":"after_sales.created",
        occurredAt:new Date(j?.created||now()).toISOString(),
        data:inspect?{inspect:true}:{id:t.id,deliveryId:id,warehouse:t.warehouseName,
          action:t.needsReissue?"补发":"通知，无需补发",fileCount:t.evidence.length}};
      lastCheck=now();
      current=new AbortController();
      const code=await postOpenBot(settings,payload,id,current,{now,transport});
      lastCode=code;
      if(!t)return;
      const fresh=db.get(t.id);
      if(!eligible(fresh)||fresh.wechatDispatch.id!==id||fresh.wechatDispatch.state!=="queued")return;
      const attempts=j.attempts+1;
      if(code===200||code===202)update(fresh,{state:"accepted",attempts,code},["OpenBot 已接收","等待团团微信发送回执"]);
      else if((code===0||code===408||code===429||code>=500)&&attempts<=12)
        update(fresh,{attempts,code,next:now()+Math.min(60,2**(attempts-1))*minute});
      else flag(fresh,"OpenBot 未接收，请核对工作流（"+code+"）");
    } catch { console.warn("[after-sales] OpenBot 队列检查失败"); }
    finally { running=false;current=undefined; }
  }
  if(automatic&&enabled) {
    timer=setInterval(()=>void tick(),30000); timer.unref();setImmediate(()=>void tick());
  }

  function fileGrant(t,index,expires) {
    const j=t.wechatDispatch;
    const text=[t.id,index,expires].join(".");
    const proof=signature(settings.workerKey,JSON.stringify(["file/v1",text,j.id,j.revision,t.warehouseId,t.evidence[index].id]));
    return text+"."+proof;
  }
  function download(token) {
    requireTrue(enabled && typeof token==="string" && /^AS-\d{8}-\d{4,}\.\d{1,4}\.\d{13}\.[0-9a-f]{64}$/.test(token),"文件链接无效",404);
    const [id,pos,time]=token.split(".");
    const t=db.get(id),j=t?.wechatDispatch,index=Number(pos),expires=Number(time),a=t?.evidence?.[index];
    requireTrue(j && j.revision===settings.revision && routeFor(t) && ["sending","sent","review"].includes(j.state)
      && !["cancelled","rejected"].includes(t.status) && a?.kind==="evidence" && !a.mimeType.startsWith("image/")
      && expires===j.claimed+maxAge && expires>now(),"文件链接已失效",404);
    const expected=fileGrant(t,index,expires);
    requireTrue(expected.length===token.length && timingSafeEqual(Buffer.from(token),Buffer.from(expected)),"文件链接无效",404);
    const item=db.uploadPath(a.id);
    requireTrue(item && item.upload.size===a.size,"附件不可用",404);
    return {path:item.path,size:a.size,name:id+"-"+(index+1)+"."+a.id.split(".").at(-1)};
  }

  const seen=new Map();
  function verify(input,auth) {
    requireTrue(enabled && typeof input?.timestamp==="number" && Math.abs(input.timestamp-now())<=120000 &&
      /^[a-f0-9-]{36}$/.test(input.nonce) && /^[a-f0-9]{64}$/.test(auth||""),"签名无效",401);
    const expected=signature(settings.workerKey,JSON.stringify(input));
    requireTrue(timingSafeEqual(Buffer.from(expected),Buffer.from(auth)),"签名无效",401);
    for(const [k,end] of seen)if(end<now())seen.delete(k);
    requireTrue(!seen.has(input.nonce),"重复请求");seen.set(input.nonce,now()+250000);
  }
  function call(input,auth) {
    verify(input,auth);lastWorker=now();
    const {op,id,deliveryId}=input;
    if(op==="list") {
      return {ok:true,records:tasks().filter(t=>["queued","accepted","sent"].includes(t.wechatDispatch.state)).map(t=>{
        const j=t.wechatDispatch,r=routeFor(t);
        return {id:t.id,deliveryId:j.id,code:replyCode(t),warehouse:t.warehouseName,warehouseId:r.id,chat:r.chat,sender:r.sender,
          task:j.state==="sent"?"inspect":"deliver",sentAt:j.sentAt,status:t.status,needsReissue:t.needsReissue};
      })};
    }
    const t=db.get(id);
    requireTrue(eligible(t) && t.wechatDispatch.id===deliveryId,"该售后单已停用、已处理或已重新提交",404);
    const j=t.wechatDispatch,r=routeFor(t);
    requireTrue(input.chat===r.chat && input.chatType==="group","群聊不匹配",403);
    if(op==="claim") {
      requireTrue(["queued","accepted"].includes(j.state)&&now()-j.created<maxAge && t.status==="pending_warehouse","请勿重复发送");
      const claimed=now(),links=[];
      const files=t.evidence.map((a,index)=>{
        const item=db.uploadPath(a.id);
        requireTrue(item && a.kind==="evidence" && item.upload.size===a.size && item.upload.mimeType===a.mimeType,"凭证不可用");
        if(!a.mimeType.startsWith("image/")) {
          links.push("原文件 "+(index+1)+"（"+a.id.split(".").at(-1).toUpperCase()+"，24小时内下载，请勿转发）\nhttps://gyl.tongzhoukuajing.com/api/after-sales/openbot/attachment#"+fileGrant(t,index,claimed+maxAge));
          return null;
        }
        return {index,mime:a.mimeType,bytes:a.size,name:t.id+"-"+(index+1)+"."+a.id.split(".").at(-1)};
      }).filter(Boolean);
      const message=[warehouseText(t),...links].join("\n");
      requireTrue(message.length<=3800,"消息过长，需人工处理");
      update(t,{state:"sending",claimed,count:files.length,linkCount:links.length});
      return {ok:true,message,files,deliveryId,chat:r.chat};
    }
    if(op==="file") {
      requireTrue(j.state==="sending" && now()-j.claimed<20*minute && Number.isInteger(input.index));
      const a=t.evidence[input.index];
      const item=a && a.kind==="evidence" && a.mimeType.startsWith("image/") && db.uploadPath(a.id);
      requireTrue(item && item.upload.size===a.size,"附件不可用",404);
      return {file:item};
    }
    if(op==="ack") {
      requireTrue(j.state==="sending","本次发送已记录或未领取");
      const parts=input.receipts;
      const ok=Array.isArray(parts)&&parts.length===j.count+1&&new Set(parts.map(p=>p?.key)).size===parts.length && new Set(parts.map(p=>p?.job)).size===parts.length&&
        parts.every((p,i)=>p?.key===deliveryId+":"+i&&p.confirmed===true&&typeof p.job==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(p.job||""));
      if(!ok)flag(t,"文字或附件回执不完整，禁止整单重发");
      else update(t,{state:"sent",sentAt:now(),receipts:parts.map(p=>p.job)},["团团微信已发送","文字、"+j.count+" 张原图、"+j.linkCount+" 份文件链接已核对，等待仓库回复"]);
      return {ok:true,state:ok?"sent":"review"};
    }
    requireTrue(op==="reply" && j.state==="sent","尚未确认送达");
    const result=replyPlan(t,input,r);
    const receipt=signature(settings.workerKey,JSON.stringify([r.id,input.messageId]));
    if(j.replies?.includes(receipt))return {ok:true,result:"duplicate"};
    requireTrue(Number.isFinite(input.at)&&input.at>=j.claimed&&input.at<=now()+60000&&input.at>=(j.lastReply||0),"回复时间无法核实");
    if(result===null)return {ok:true,result:"unmatched"};
    const patch={lastReply:input.at,replies:[...(j.replies||[]),receipt],problem:""};
    const by={...actor,displayName:"团团微信 · "+r.sender};
    const noLabel=result==="missing_label";
    const actions=noLabel ? (t.status==="awaiting_reshipment"?[]:["await_reshipment"]) : result;
    if(noLabel)patch.problem="仓库回复已补发，缺少面单，待核实";
    const updated=update(t,patch,noLabel?["补发面单待核实",patch.problem]:null,
      actions.map(action=>({action,note:"已核对本单微信回复 · "+r.sender})),by);
    onChange(updated,actions.at(-1),receipt.slice(0,12),by);
    return {ok:true,result:noLabel?"missing_label":"updated",status:updated.status};
  }
  function status(){
    const counts={};
    for(const t of tasks()){const s=t.wechatDispatch.state;counts[s]=(counts[s]||0)+1;}
    return {enabled,counts,lastWorker,lastCheck,lastCode};
  }
  return {call,tick,status,download,stop:()=>{clearInterval(timer);current?.abort();}};
}
