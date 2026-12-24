import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetch, File, FormData } from "undici";
import { createFeedbackHandler } from "../server/feedback.js";
import { createFeedbackOpenBot } from "../server/feedback-openbot.js";

const cacheDir=await mkdtemp(join(tmpdir(),"feedback-bot-"));
let clock=Date.now(),response=503;
const logs=[],requests=[];
const options={
  encryptionSecret:randomBytes(32).toString("hex"),origin:"https://supply.example.org",now:()=>clock,
  transport:async (url,init)=>{requests.push({url,...init});return {status:response};},
};
const init=()=>createFeedbackHandler({
  cacheDir,openbot:options,
  getAuth(req){
    const id=req.headers.actor;
    const role=id==="admin"?"admin":"direct";
    return {role,user:id?{id,role,username:"test",displayName:"反馈人"}:null};
  },
  sendJson(res,code,data){res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(data));},
  appendActionLog:(...args)=>logs.push(args),
  async parseRequestBody(req){let data="";for await (const part of req)data+=part;return JSON.parse(data);}
});
let handler=init();
const server=createServer((req,res)=>handler(req,res,new URL(req.url,"http://localhost")));
const addr="https://signal.openbot.run/v1/webhooks/"+randomUUID();
const secret="whsec_"+randomBytes(32).toString("base64");
const secretUrl=addr+"/"+randomBytes(24).toString("base64url");
const root=join(cacheDir,"user-feedback");
const png=Buffer.from("89504e470d0a1a0a010203","hex");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate){
  for(let i=0;i<200;i++){if(await predicate())return;await wait(15);}
  assert.fail("Timed out");
}
try {
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const local="http://127.0.0.1:"+server.address().port;
  async function call(actor,path,method="GET",body=undefined,expected=200){
    const r=await fetch(local+"/api/feedback"+path,{method,headers:actor?{actor}:{},body:body instanceof FormData?body:JSON.stringify(body)});
    assert.equal(r.status,expected,method+" "+path.split("?")[0]+" status "+r.status);
    if(r.headers.get("content-type")==="application/octet-stream"){
      assert.match(r.headers.get("cache-control"),/no-store/);
      assert.equal(r.headers.get("referrer-policy"),"no-referrer");
      return Buffer.from(await r.arrayBuffer());
    }
    return r.json();
  }
  function submit(id=randomUUID(),status=201) {
    const form=new FormData();
    form.append("meta",JSON.stringify({id,page:"工作台",message:"库存反馈示例",names:["问题截图.png","说明.txt"]}));
    form.append("files",new File([png],"a"));
    form.append("files",new File(["doc"],"b"));
    return call("one","","POST",form,status);
  }
  const cfg="/openbot";
  const initial={enabled:true,includeFiles:true,includeAuthor:false,url:addr,secret,revision:""};
  await call("",cfg,"GET",undefined,401);
  for(const [path,method,b] of [[cfg,"GET"],[cfg,"PUT",initial],[cfg+"/test","POST",{}],[cfg+"/retry","POST",{}]])
    await call("one",path,method,b,403);
  assert.equal((await call("admin",cfg)).settings.enabled,false);
  await submit();
  await wait(60);assert.equal(requests.length,0);
  for(const url of ["http://signal.openbot.run/v1/webhooks/invalidurl",addr+"?extra=1",addr+"#extra",addr.replace("signal.","signal.openbot.run@"),addr.replace("signal.","other."),addr+"/../other","https://example.org/x"]) {
    await call("admin",cfg,"PUT",{...initial,url},400);
  }
  await call("admin",cfg,"PUT",{...initial,secret:""},400);
  let {settings}=await call("admin",cfg,"PUT",initial);
  assert.equal(settings.mode,"signed");assert.equal(settings.enabled,true);
  await call("admin",cfg,"PUT",initial,409);
  const encrypted=await readFile(join(root,"openbot.bin"));
  for(const value of [addr,secret]){assert(!JSON.stringify(settings).includes(value));assert(!encrypted.includes(value));}
  assert.deepEqual(await call("one",cfg+"/notice"),{ok:true,enabled:true,includeFiles:true,includeAuthor:false});
  assert.equal(requests.length,0);
  const {item}=await submit();
  assert(!item.delivery && !item.dispatch);
  const status=async id=>(await call("admin","?scope=all")).items.find(r=>r.id===id)?.delivery;
  await until(async()=> (await status(item.id))?.state==="待重试");
  const sent=requests[0],payload=JSON.parse(sent.body);
  assert.equal(sent.url,addr);assert.equal(sent.redirect,"error");
  assert.equal(payload.type,"feedback.created");
  assert.equal(payload.data.id,item.id);assert.equal(payload.data.message,item.message);
  assert.equal(payload.data.page,"工作台");
  assert.equal(payload.data.author,undefined);
  assert.equal(payload.data.attachments.length,2);
  assert(Buffer.byteLength(sent.body)<65536);
  const verifySignature=s=>{
    const stamp=s.headers["X-OpenBot-Timestamp"],id=s.headers["X-OpenBot-Delivery-Id"];
    assert.equal(s.headers["X-OpenBot-Signature"],"sha256="+createHmac("sha256",secret).update([stamp,id,s.body].join(".")).digest("hex"));
  };
  verifySignature(sent);
  await submit(item.id,200);assert.equal(requests.length,1);
  const link=new URL(payload.data.attachments[0].url);
  assert.equal(link.origin,options.origin);
  const tail=link.pathname.slice("/api/feedback".length)+link.search;
  assert.deepEqual(await call("",tail),png);
  await call("",tail.replace("index=0","index=1"),"GET",undefined,404);
  await call("",tail+"wrong","GET",undefined,404);
  await call("","/"+item.id+"/files/0","GET",undefined,401);
  // Restart with the same encrypted state. The offline delivery resumes without a second submission.
  clock+=31000;response=200;handler=init();
  await until(async()=> (await status(item.id))?.state==="已接收");
  const again=requests[1];verifySignature(again);
  assert.equal(again.body,sent.body);assert.equal(again.headers["X-OpenBot-Delivery-Id"],sent.headers["X-OpenBot-Delivery-Id"]);
  assert.notEqual(again.headers["X-OpenBot-Timestamp"],sent.headers["X-OpenBot-Timestamp"]);
  await call("admin",cfg+"/retry","POST",{id:item.id},409);
  response=401;
  const second=(await submit()).item;
  await until(async()=> (await status(second.id))?.state==="失败");
  response=202;
  await call("admin",cfg+"/retry","POST",{id:second.id});
  await until(async()=> (await status(second.id))?.state==="已接收");
  assert.equal(requests[2].body,requests[3].body);
  await call("admin",cfg+"/test","POST",{revision:settings.revision});
  const simulated=JSON.parse(requests[4].body);
  assert.equal(simulated.type,"feedback.test");assert.deepEqual(simulated.data.attachments,[]);
  assert(!requests[4].body.includes("库存反馈示例"));
  clock+=86400001;
  await call("",tail,"GET",undefined,404);
  const third=(await submit()).item;
  await until(async()=> (await status(third.id))?.state==="已接收");
  const activeLink=new URL(JSON.parse(requests[5].body).data.attachments[0].url);
  const activeTail=activeLink.pathname.slice("/api/feedback".length)+activeLink.search;
  assert.deepEqual(await call("",activeTail),png);
  settings=(await call("admin",cfg,"PUT",{revision:settings.revision,enabled:false,includeFiles:true,includeAuthor:false})).settings;
  assert.equal(settings.enabled,false);
  await call("",activeTail,"GET",undefined,404);
  await submit();assert.equal(requests.length,6);
  settings=(await call("admin",cfg,"PUT",{...initial,revision:settings.revision,url:secretUrl,secret:"",includeFiles:false,includeAuthor:true})).settings;
  assert.equal(settings.mode,"keyed");
  const fourth=(await submit()).item;
  await until(async()=> (await status(fourth.id))?.state==="已接收");
  const keyed=requests[6];
  assert.equal(keyed.url,secretUrl);assert(!keyed.headers["X-OpenBot-Signature"]);
  assert.equal(JSON.parse(keyed.body).data.author,"反馈人");
  assert.deepEqual(JSON.parse(keyed.body).data.attachments,[]);
  for(const value of [addr,secret,secretUrl,"库存反馈示例","ticket="])assert(!JSON.stringify(logs).includes(value));
  await call("admin",cfg,"PUT",{clear:true,revision:settings.revision});
  const config=createFeedbackOpenBot({root,...options,automatic:false});await config.initial;
  assert.equal(config.adminSettings().configured,false);
  console.log("PASS OpenBot signed and keyed modes, permissions, masking, durable retry, idempotency, attachment scopes, expiration, revocation and test events");
} finally {
  server.close();server.closeAllConnections?.();
  await rm(cacheDir,{force:true,recursive:true});
}
