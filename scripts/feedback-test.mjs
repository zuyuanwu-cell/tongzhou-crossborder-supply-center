import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetch, File, FormData } from "undici";
import { createFeedbackHandler } from "../server/feedback.js";
import { publicNotes, readReleaseNotes } from "../server/release-notes.js";
import { indexRows, listSources } from "../server/business-records.js";

const cacheDir=await mkdtemp(join(tmpdir(),"feedback-test-"));
const logs=[];
const makeHandler=()=>createFeedbackHandler({
  cacheDir,appendActionLog:(...args)=>logs.push(args),
  getAuth(req){
    const id=req.headers.actor;
    const role=id==="manager"?"admin":"direct";
    return {role,user:id?{role,id,displayName:"Test "+id}:null};
  },
  sendJson(res,status,data){res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(data));},
  async parseRequestBody(req){let s="";for await(const chunk of req)s+=chunk;return JSON.parse(s);}
});
let handle=makeHandler();
const server=createServer((req,res)=>handle(req,res,new URL(req.url,"http://localhost")));
try {
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const path="http://127.0.0.1:"+server.address().port+"/api/feedback";
  const call=async(actor,tail="",method="GET",body=undefined,status=200)=>{
    const res=await fetch(path+tail,{headers:actor?{actor}:{},method,body});
    assert.equal(res.status,status,method+" "+tail+" "+actor+" -> "+res.status);
    assert.match(res.headers.get("cache-control"),/no-store/);
    if(res.headers.get("content-type").includes("json"))return res.json();
    assert.equal(res.headers.get("x-content-type-options"),"nosniff");
    assert.match(res.headers.get("content-disposition"),/^attachment;/);
    return Buffer.from(await res.arrayBuffer());
  };
  const notes=await readReleaseNotes(true);
  assert(notes.length>1 && notes[0].date>notes[1].date);
  for(const text of ["联系 test@example.org","http://example.org","卡号 99999999","金额 100 元","1.2.3.4","账号：测试","key=private","<b>文本</b>"]){
    const data=[{date:"2026-01-01",items:[{type:"优化",text,area:"后台"}]}];
    assert.deepEqual(publicNotes(data),[]);
    assert.throws(()=>publicNotes(data,true));
  }
  const id=randomUUID();
  const message="私有内容 & <em>测试</em>";
  const files=[["截图.png",Buffer.from("89504e470d0a1a0a010203","hex")],["文件.txt","私有文档"],["录屏.mp4","ABCDftypisom"]];
  const form=(list=files,text=message,key=id)=>{
    const f=new FormData();
    f.set("meta",JSON.stringify({id:key,message:text,names:list.map(x=>x[0]),page:"经营工作台"}));
    list.forEach(([,bytes],i)=>f.append("files",new File([bytes],"attachment-"+i)));
    return f;
  };
  await call("", "", "GET",undefined,401);
  await call("a","","POST",form([],""),400);
  for(const bad of [[["../x.txt","test"]],[["x.png","test"]],[["x.exe","xx"]],[["x.txt",""]],Array(9).fill(["x.txt","ok"])]){
    await call("a","","POST",form(bad),400);
  }
  await call("a","","POST",form([["x.pdf",Buffer.alloc(10*1024*1024+1)]]),400);
  assert.deepEqual(await readdir(join(cacheDir,"user-feedback")),[]);
  const first=await call("a","","POST",form(),201);
  assert.equal(first.item.message,message);
  assert(!("owner" in first.item) && !("author" in first.item));
  assert.equal((await call("a","","POST",form())).item.id,id);
  assert(!("digests" in first.item));
  await call("a","","POST",form([files[0],["文件.txt","其他文档"],files[2]]),409);
  await call("a","","POST",form([],"different"),409);
  await call("b","","POST",form(),409);
  assert.equal(logs.length,1);
  const target="/"+id;
  assert.equal((await call("b")).total,0);
  await call("a","?scope=all","GET",undefined,403);
  await call("b",target+"/files/0","GET",undefined,404);
  await call("a",target+"/files/3","GET",undefined,404);
  await call("a",target,"PATCH",'{"status":"已解决"}',403);
  await call("manager",target,"PATCH",'{"status":"其他"}',400);
  for(const [i,file] of files.entries()){
    assert.deepEqual(await call("manager",target+"/files/"+i),Buffer.from(file[1]));
    assert.deepEqual(await call("a",target+"/files/"+i),Buffer.from(file[1]));
  }
  assert.equal((await call("manager","?scope=all")).items[0].author,"Test a");
  await call("manager",target,"PATCH",'{"status":"已解决"}');
  handle=makeHandler();
  assert.equal((await call("a")).items[0].status,"已解决");
  assert.equal((await call("a","?status="+encodeURIComponent("待处理"))).total,0);
  assert.equal((await call("a","?page=2")).items.length,0);
  const key="user-feedback/"+id+"/record.json";
  const sources=listSources(cacheDir);
  assert.equal(sources.size,4);assert(sources.has(key));
  const rows=indexRows(key,"user-feedback",JSON.parse(await readFile(join(cacheDir,key),"utf8")));
  assert.equal(rows.length,1);
  assert.equal(JSON.parse(rows[0].item).status,"已解决");
  assert.doesNotMatch(JSON.stringify([rows,logs]),/私有|截图.png|文件.txt/);
  await call("a","","POST",form([],"只发文字",randomUUID()),201);
  await call("b","","POST",form(files,"",randomUUID()),201);
  assert.equal((await call("manager","?scope=all")).total,3);
  console.log("PASS private feedback, uploads, validation, retry, admin workflow, restart, encrypted source indexing, release notes");
} finally {
  server.close();
  server.closeAllConnections?.();
  await rm(cacheDir,{recursive:true,force:true});
}
