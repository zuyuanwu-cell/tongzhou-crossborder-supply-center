// Windows helper for the dedicated OpenBot workflow. No generic URL, key or status-change input.
import { createHash, createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, readdirSync, unlinkSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";
const home=dirname(fileURLToPath(import.meta.url));
const endpoint="https://gyl.tongzhoukuajing.com/api/after-sales/openbot/worker";
const dir=join(home,"outgoing");
const fail=message=>{throw Object.assign(new Error("stopped"),{safe:message});};
const hex=data=>createHash("sha256").update(data).digest("hex");
const getKey=()=>execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",
  "[Console]::Write((Import-Clixml -LiteralPath './dispatch.xml').GetNetworkCredential().Password)"],
  {cwd:home,windowsHide:true,timeout:10000,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const key=getKey();
if(!/^[a-f0-9]{64}$/.test(key))fail("本机未配对");
async function call(op,args={}) {
  const body=JSON.stringify({op,...args,timestamp:Date.now(),nonce:randomUUID()});
  const mac=createHmac("sha256",key).update(body).digest("hex");
  const res=await fetch(endpoint,{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(65000),
    headers:{"content-type":"application/json","x-tongzhou-signature":mac}});
  if(!res.ok) fail(op+" 请求未获确认 · HTTP "+res.status);
  if(op==="file")return Buffer.from(await res.arrayBuffer());
  const value=await res.json();
  if(!value.ok)fail("请求未确认");
  return value;
}
function cleanCopies() {
  if(!existsSync(dir))return;
  for(const x of readdirSync(dir,{withFileTypes:true})) {
    if(!x.isDirectory()||!uuid.test(x.name))continue;
    const p=join(dir,x.name);
    for(const f of readdirSync(p,{withFileTypes:true})) {
      if(!f.isFile()||!/^AS-\d{8}-\d{4,}-\d+\.(png|jpe?g|webp|gif|pdf|mp4|mov|webm)$/i.test(f.name))continue;
      const file=join(p,f.name);
      if(Date.now()-statSync(file).mtimeMs>86400000)unlinkSync(file);
    }
    if(!readdirSync(p).length)rmdirSync(p);
  }
}
async function main(){
  const [op,deliveryId,...params]=process.argv.slice(2);
  if(!["list","claim","ack","report","inspect"].includes(op))fail("不支持的任务");
  cleanCopies();
  if(op==="list")return call("list");
  if(!uuid.test(deliveryId))fail("任务编号格式错误");
  const file=join(home,"routes.json");
  const routes=JSON.parse(readFileSync(file,"utf8"));
  const [ticket,group]=params;
  const route=routes.find(r=>r.id===group);
  if(!route||!/^AS-\d{8}-\d{4,}$/.test(ticket))fail("任务与群无法核对");
  const base={id:ticket,deliveryId,chat:route.chat,chatType:"group"};
  if(op==="claim") {
    const x=await call("claim",base),folder=join(dir,deliveryId);
    if(x.chat!==base.chat||x.deliveryId!==deliveryId)fail("目标群不一致");
    mkdirSync(folder,{recursive:true});
    const files=[];
    try {
      for(const f of x.files){
        if(!/^AS-\d{8}-\d{4,}-\d+\.(png|jpe?g|webp|gif|pdf|mp4|mov|webm)$/i.test(f.name))fail("不支持的凭证");
        const data=await call("file",{...base,index:f.index});
        if(data.length!==f.bytes)fail("附件长度不符");
        const path=join(folder,f.name);
        writeFileSync(path,data,{flag:"wx",mode:0o600});
        files.push({...f,path,sha256:hex(data),key:deliveryId+":"+(files.length+1)});
      }
      return {id:ticket,chat:x.chat,message:x.message,textKey:deliveryId+":0",files};
    } catch(e) {
      await call("ack",{...base,receipts:[]}).catch(()=>{});
      throw e;
    }
  }
  if(op==="report")return call("ack",{...base,receipts:[]});
  const input=JSON.parse(readFileSync(0,"utf8").replace(/^\uFEFF/,""));
  if(input.chat!==route.chat||input.chat_type!=="group")fail("群身份核验失败");
  if(op==="ack") {
    if(!Array.isArray(input.jobs))fail("缺少回执");
    const receipts=input.jobs.map((job,i)=>({
      key:job.key,job:job.id,confirmed:job.state==="succeeded" && job.confirmed_by==="chat_history" &&
        (i===0 ? job.operation==="send_text" : job.operation==="send_files" && job.attachment==="visible"),
    }));
    return call("ack",{...base,receipts});
  }
  const row=(await call("list")).records.find(x=>x.deliveryId===deliveryId && x.task==="inspect");
  if(!row||row.chat!==route.chat||row.id!==ticket||row.sender!==route.sender)fail("任务已处理或范围变化");
  const results=[];
  if(!Array.isArray(input.messages)||input.messages.length>100)fail("请提供原群消息");
  for(const m of input.messages){
    if(m.attr!=="friend" || m.sender!==row.sender||!["text","quote"].includes(m.type))continue;
    const text=String(m.content||"").trim(),quote=String(m.quote||"").trim();
    if(!text.includes(row.code)&&!quote.includes(row.code))continue;
    const stamp=Number(m.wechat_time || m.captured_at || 0);
    const at=stamp<1e12?stamp*1000:stamp;
    if(!Number.isFinite(at)||!at||!m.id||at<row.sentAt-120000){results.push("review");continue;}
    const value=await call("reply",{...base,sender:m.sender,senderKey:m.sender_key||"",direction:m.attr,
      messageId:String(m.id),at,text,quote});
    results.push(value.result);
    if(value.status==="completed")break;
  }
  return {ok:true,results};
}
main().then(value=>console.log(JSON.stringify(value))).catch(e=>{console.error(e.safe||"本次请求未确认，请核查，不能自动重发。");process.exitCode=1;});
