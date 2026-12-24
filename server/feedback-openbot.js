import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fetch } from "undici";
import { decode, encode } from "./business-records.js";

// The relay is fixed. Neither incoming Host headers nor user text select an outbound destination.
const route = /^https:\/\/signal\.openbot\.run\/v1\/webhooks\/([a-zA-Z0-9_-]{8,128})(?:\/([a-zA-Z0-9_-]{16,256}={0,2}))?$/;
const credentialFile = "openbot.bin";
const lifetime = 24 * 3600000;
const delays = [30,120,600,1800,3600,7200,14400,21600,21600];
const filePath = "/api/feedback/openbot/file";
const resultPath = "openbot-delivery.json";
const mac = (key,value) => createHmac("sha256",key).update(value).digest();
const empty = () => ({enabled:false,revision:"",includeFiles:true,includeAuthor:false,url:"",secret:""});

export class OpenBotError extends Error {
  constructor(message,status=400) { super(message);this.status=status; }
}
async function atomic(path,content) {
  const tmp=path+"."+randomUUID()+".tmp";
  try {
    await writeFile(tmp,content,{flag:"wx",mode:0o600});
    await rename(tmp,path);
  } finally {await rm(tmp,{force:true}).catch(()=>{});}
}
function credentials(input) {
  let url=String(input.url||"").trim();
  if(url.startsWith("signal.openbot.run/"))url="https://"+url;
  const parts=route.exec(url);
  if(!parts)throw new OpenBotError("请粘贴 OpenBot 提供的完整 Webhook 地址，检查域名和路径。");
  const secret=String(input.secret||"").trim();
  if(parts[2] && secret)throw new OpenBotError("带密钥的 URL 无需再填签名密钥。");
  if(!parts[2] && !/^whsec_[a-zA-Z0-9+/_-]{32,128}={0,2}$/.test(secret))
    throw new OpenBotError("普通地址需要配套的签名密钥，请从 OpenBot 重新复制。");
  return {url,secret};
}
function statusText(code){
  return ({
    0:"连接超时或网络异常",400:"事件格式不符",401:"签名或时间校验失败",403:"请求被拒绝",
    404:"地址不存在或工作流已删除",413:"消息超过接收限制",415:"消息类型不支持",
    429:"请求过于频繁",503:"OpenBot 离线或繁忙",
  })[code] || "接收端返回 HTTP "+code;
}

export function createFeedbackOpenBot({root,encryptionSecret,origin,transport=fetch,now=Date.now,automatic=true}){
  const key=encryptionSecret && mac(encryptionSecret,"feedback/openbot/config/v1");
  const signingKey=encryptionSecret && mac(encryptionSecret,"feedback/openbot/download/v1");
  const configPath=join(root,credentialFile);
  const base=String(origin||"").trim().replace(/\/+$/,"");
  const outcomes=new Map();
  let settings=empty(),fault=false,saving=false,testing=false,working=false,timer,records;
  let currentRequest;
  const initial=(async()=>{
    if(!key)return;
    try {
      const saved=JSON.parse(decode(await readFile(configPath),key,credentialFile).toString("utf8"));
      if(saved.url)credentials(saved);
      settings=saved;
    } catch(e) {
      if(e.code!=="ENOENT"){fault=true;console.warn("[feedback] OpenBot settings unavailable, delivery suspended");}
    }
  })();
  const notice=()=>({enabled:settings.enabled,includeFiles:settings.enabled && settings.includeFiles,includeAuthor:settings.enabled && settings.includeAuthor});
  function adminSettings(){
    const {url,secret,enabled,includeFiles,includeAuthor,revision}=settings;
    return {configured:!!url,enabled,includeFiles,includeAuthor,revision,
      mode:url?(secret?"signed":"keyed"):"",destination:url?"signal.openbot.run · …"+route.exec(url)[1].slice(-4):"",
      unavailable:!key || fault};
  }
  async function configure(body){
    if(!key || fault)throw new OpenBotError("配置加密服务不可用，请检查集成密钥。",503);
    if(saving || body?.revision!==settings.revision)throw new OpenBotError("配置已变动，请重新打开后再保存。",409);
    let next;
    if(body.clear===true)next=empty();
    else {
      if(!["enabled","includeFiles","includeAuthor"].every(k=>typeof body[k]==="boolean"))throw new OpenBotError("请检查推送选项。");
      const creds=body.url || body.secret ? credentials(body) : credentials(settings);
      if(body.includeFiles && !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(base))
        throw new OpenBotError("请先配置中台对外 HTTPS 地址。");
      next={...creds,enabled:body.enabled,includeFiles:body.includeFiles,includeAuthor:body.includeAuthor};
      if(Object.keys(next).every(k=>settings[k]===next[k]))return adminSettings();
    }
    saving=true;
    try {
      next.revision=randomUUID();
      await mkdir(root,{recursive:true,mode:0o700});
      await atomic(configPath,encode(Buffer.from(JSON.stringify(next)),key,credentialFile));
      settings=next;
      currentRequest?.abort();
      schedule();
      return adminSettings();
    } finally {saving=false;}
  }

  // Persist the outbox marker in the same atomic publish as the feedback itself.
  // Only new submissions get a marker. Changing destinations invalidates old grants and jobs.
  function marker(){
    return settings.enabled ? {revision:settings.revision,deliveryId:randomUUID(),expires:now()+lifetime} : undefined;
  }
  function valid(record){
    return settings.enabled && record?.dispatch?.revision===settings.revision && record.dispatch.expires>now();
  }
  function ticket(record,index) {
    const {id,dispatch}=record;
    return mac(signingKey,JSON.stringify([id,index,dispatch.deliveryId,dispatch.revision,dispatch.expires])).toString("base64url");
  }
  function authorize(url,record) {
    const index=url.searchParams.get("index");
    if(!valid(record)||!settings.includeFiles||!/^\d$/.test(index)||!record.attachments[Number(index)])return false;
    const candidate=Buffer.from(url.searchParams.get("ticket")||"");
    const expected=Buffer.from(ticket(record,Number(index)));
    return candidate.length===expected.length && timingSafeEqual(candidate,expected);
  }
  function event(record){
    const {id,message,author,page,createdAt,attachments,dispatch}=record;
    const files=settings.includeFiles?attachments.map((file,index)=>({
      ...file,url:base+filePath+"?"+new URLSearchParams({id,index:String(index),ticket:ticket(record,index)}),
      expiresAt:new Date(dispatch.expires).toISOString(),
    })):[];
    return {type:"feedback.created",occurredAt:createdAt,data:{
      id,page,message,...(settings.includeAuthor?{author}:{}),attachments:files,test:false
    }};
  }
  async function post(config,payload,deliveryId,controller){
    const body=JSON.stringify(payload);
    if(Buffer.byteLength(body)>65536)return 413;
    const timestamp=String(Math.floor(now()/1000));
    const headers={"Content-Type":"application/json","X-OpenBot-Delivery-Id":deliveryId,"X-OpenBot-Timestamp":timestamp};
    if(config.secret)headers["X-OpenBot-Signature"]="sha256="+mac(config.secret,timestamp+"."+deliveryId+"."+body).toString("hex");
    const timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await transport(config.url,{method:"POST",headers,body,redirect:"error",signal:controller.signal});
      await response.body?.cancel().catch(()=>{});
      return response.status;
    } catch {return 0;}
    finally {clearTimeout(timeout);}
  }
  async function test(revision){
    if(!settings.url||revision!==settings.revision)throw new OpenBotError("请先保存配置并重新确认。",409);
    if(testing)throw new OpenBotError("正在测试，请稍候。",429);
    testing=true;
    try {
      const id=randomUUID();
      const code=await post(settings,{type:"feedback.test",occurredAt:new Date(now()).toISOString(),
        data:{test:true,id,page:"意见反馈",message:"同舟中台连接测试，无需处理。",attachments:[]}},id,new AbortController());
      if(![200,202].includes(code))throw new OpenBotError(statusText(code)+"，请检查配置和 OpenBot 运行状态。",502);
      return code;
    } finally {testing=false;}
  }

  function describe(record) {
    if(!record.dispatch)return null;
    const result=outcomes.get(record.id);
    if(result?.accepted)return {state:"已接收",attempts:result.attempts};
    if(!valid(record))return {state:"已停止",reason:record.dispatch.expires<=now()?"已超过重试期限":"原推送配置已变更"};
    return {state:result?.failed?"失败":result?.attempts?"待重试":"待发送",
      attempts:result?.attempts||0,reason:result?.attempts?statusText(result.code):"",
      nextAt:result?.nextAt?new Date(result.nextAt).toISOString():undefined};
  }
  function nextJob(){
    if(!records || !settings.enabled)return;
    let candidate;
    for(const record of records.values()){
      if(!record.dispatch || !valid(record))continue;
      const result=outcomes.get(record.id);
      if(result?.accepted || result?.failed)continue;
      const due=result?.nextAt||0;
      if(!candidate||due<candidate.due)candidate={record,due};
    }
    return candidate;
  }
  function schedule(delay=0){
    if(!automatic || working)return;
    clearTimeout(timer);
    const job=nextJob();
    if(job)timer=setTimeout(()=>void run(),Math.max(delay,job.due-now())).unref();
  }
  const saveOutcome=async(record,result)=>{
    await atomic(join(root,record.id,resultPath),JSON.stringify(result));
    outcomes.set(record.id,result);
  };
  async function run(){
    if(working)return;
    const job=nextJob();
    if(!job||job.due>now()){schedule();return;}
    working=true;
    const {record}=job;
    let pause=250;
    try {
      currentRequest=new AbortController();
      const code=await post(settings,event(record),record.dispatch.deliveryId,currentRequest);
      const attempts=(outcomes.get(record.id)?.attempts||0)+1;
      const accepted=code===200 || code===202;
      const later=delays[attempts-1];
      const retry=!accepted && (code===0||code===408||code===429||code>=500) && !!later && now()+later*1000<record.dispatch.expires;
      await saveOutcome(record,{attempts,code,accepted,failed:!accepted&&!retry,nextAt:retry?now()+later*1000:0});
    } catch {
      pause=60000;
      console.warn("[feedback] could not persist OpenBot delivery state");
    } finally {working=false;currentRequest=undefined;schedule(pause);}
  }
  async function retry(record){
    if(!record || describe(record)?.state!=="失败")throw new OpenBotError("只可重试有效期内的失败反馈。",409);
    await saveOutcome(record,{attempts:0,nextAt:0});
    schedule();
  }
  async function start(all){
    await initial;
    for(const record of all.values()){
      if(!record.dispatch)continue;
      try {outcomes.set(record.id,JSON.parse(await readFile(join(root,record.id,resultPath),"utf8")));}
      catch(e){if(e.code!=="ENOENT")outcomes.set(record.id,{failed:true,code:0,attempts:1});}
    }
    records=all;
    schedule();
  }
  return {initial,start,notice,adminSettings,configure,test,marker,describe,schedule,run,retry,authorize};
}
