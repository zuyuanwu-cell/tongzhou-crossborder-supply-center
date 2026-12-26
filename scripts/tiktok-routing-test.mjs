import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createTikTokRouting} from "../server/tiktok-routing.js";
import {initShopDailyReportStore} from "../server/shop-daily-report-db.js";
const pin={storeId:"101",site:"ID",sellerId:"7000000000000999999",miaoshouShopId:"42",shopKey:"ID|tiktok|a"};
const directory=[{key:pin.shopKey,platform:"tiktok",miaoshouShopId:"42"}];
const master=()=>[{shopId:"42",site:"ID",platform:"tiktok",status:"normal",shopNick:"shop-IDTK1234-999999"}];
const store={storeId:"101",platform:"TikTok Shop",site:"ID",enabled:true,deviceState:"ready",storeName:"A"};
async function fixture({product=[pin],initial=[],db}={}) {
  let clock=Date.now(), state={owners:{},history:[]};
  const now=()=>clock;
  const nodes=["office","cloud","test"].map(id=>({id,name:id,online:true,tikTokRouting:true,
    stores:id==="cloud"?[]:[{...store}],schedule:{enabled:id!=="test",times:["14:30"]},
    health:{checkedAt:new Date(clock).toISOString(),bridge:"ok",ziniaoCli:true},storeListAt:new Date(clock).toISOString()}));
  const center={listNodes:()=>nodes,getNode:id=>nodes.find(n=>n.id===id),activeCommands:()=>[]};
  const daily=db || {tikTokAssignments:()=>structuredClone(state),saveTikTokAssignments:v=>{state=v;},tikTokPins:()=>initial};
  const reviews={bindings:async()=>product,save:async()=>({written:1})};
  const opt={center,daily,master,reviews,policy:{productionNodeIds:["office","cloud"],testNodeIds:["test"]},now};
  const service=createTikTokRouting(opt);
  await service.ready();service.initialize();
  const sync=()=>{for(const n of nodes)n.tikTokRevision=service.route(n.id).revision;};
  const addCloud=()=>{nodes[1].stores=[{...store}];service.initialize();sync();};
  const candidate=()=>service.board(directory).rows[0].targets[0];
  const proof=nodeId=>({...pin,nodeId,issuedAt:clock});
  sync();
  return {service,nodes,addCloud,sync,candidate,proof,opt,reviews,advance:ms=>clock+=ms};
}
test("商品验证与日报共享身份，测试机只能试采，未授权电脑不可写",async()=>{
  const {service:s,nodes,proof}=await fixture();
  const r=s.board(directory).rows[0];
  assert.equal(r.verified,true);assert.equal(r.ownerId,"office");assert.equal(r.copies.length,2);
  assert.equal(s.decorate(nodes[2]).unmatchedStoreCount,0);
  assert.equal(s.check("test",store).allowed,false);
  assert.equal(s.check("test",{...store,preview:true}).allowed,true);
  s.guard("test",proof("test"),true);
  assert.throws(()=>s.guard("test",proof("test")),/测试电脑/);
  await assert.rejects(s.saveReport("test",{proof:proof("test")}),/测试电脑/);
  assert.equal(s.check("unknown",store).allowed,false);
  assert.equal(s.check("office",{...store,shopKey:"ID|tiktok|wrong"}).allowed,false);
  assert.throws(()=>s.guard("office",{...proof("office"),sellerId:"8000000000000000001"}),/冲突/);
  assert.equal(s.check("office",store).allowed,true);
});
test("交接双向切换、旧回执、重启与重复提交",async()=>{
  const path=join(mkdtempSync(join(tmpdir(),"tk-assignment-")),"daily.sqlite");
  const db=await initShopDailyReportStore(path);
  const {service:s,addCloud,proof,candidate,sync,advance,opt}=await fixture({db});
  addCloud();const old=proof("office"), token=candidate().token;
  assert.ok(token);assert.throws(()=>s.transfer({token},"a",directory),/确认/);
  advance(10);s.transfer({confirmed:true,token},"admin",directory);
  assert.equal(s.check("office",store).allowed,false);
  assert.throws(()=>s.guard("office",old));
  assert.throws(()=>s.transfer({confirmed:true,token},"a",directory));
  assert.equal(candidate().token,"");sync();
  advance(10);s.guard("cloud",proof("cloud"));
  await db.close();
  const reopened=await initShopDailyReportStore(path);
  const restarted=createTikTokRouting({...opt,daily:reopened});await restarted.ready();restarted.initialize();
  assert.equal(restarted.board(directory).rows[0].ownerId,"cloud");
  assert.equal(restarted.board(directory).history[0].by,"admin");
  restarted.transfer({confirmed:true,token:restarted.board(directory).rows[0].targets[0].token},"admin",directory);
  assert.throws(()=>restarted.guard("office",old));advance(1);restarted.guard("office",proof("office"));await reopened.close();
});
test("开窗保护、任务、设备、失联、授权异常均阻止交接，离线不换主机",async()=>{
  const {service:s,nodes,addCloud,candidate,advance,sync}=await fixture();
  addCloud();const token=candidate().token;
  s.check("office",store);assert.throws(()=>s.transfer({confirmed:true,token},"a",directory));
  advance(180001);assert.ok(candidate().token);
  for(const patch of [{running:true},{tikTokPending:true},{online:false},{storeListAt:""},{health:{}},{tikTokRouting:false},
      {stores:[{...store,deviceState:"missing"}]},{stores:[{...store,site:"MY"}]},{stores:[{...store,shopKey:"wrong"}]}]){
    const prev=nodes[1];nodes[1]={...prev,...patch};sync();assert.equal(candidate().token,"");nodes[1]=prev;
  }
  sync();assert.throws(()=>s.transfer({confirmed:true,token},"a",[]));
  nodes[0].online=false;s.initialize();assert.equal(s.check("cloud",store).allowed,false);
  nodes[0].stores=[];s.initialize();assert.equal(s.check("cloud",store).allowed,false);
});
test("首次成功入库才共享绑定，写入途中不可并发改绑",async()=>{
  const {service:s,proof,reviews,addCloud,candidate}=await fixture({product:[]});
  assert.equal(s.board(directory).rows[0].verified,false);
  reviews.save=async()=>{throw Error("rollback");};
  await assert.rejects(s.saveReport("office",{proof:proof("office")}),/rollback/);
  assert.equal(s.board(directory).rows[0].verified,false);
  addCloud();assert.equal(candidate().token,"");
  let release;reviews.save=()=>new Promise(r=>release=r);
  const job=s.saveReport("office",{proof:proof("office")});
  assert.throws(()=>s.guard("office",{...proof("office"),shopKey:"wrong"}));
  assert.equal(candidate().token,"");release({written:1});await job;
  assert.equal(s.board(directory).rows[0].verified,true);
});
test("测试机独有窗口不自动接管，多台正式机同时出现要明确分配",async()=>{
  const {service:s,nodes,sync}=await fixture();
  const other={...store,storeId:"102",storeName:"other"};
  nodes[2].stores.push(other);s.initialize();
  assert.equal(s.board(directory).rows[1].ownerId,"");
  nodes[0].stores.push(other);nodes[1].stores.push(other);s.initialize();sync();
  const row=s.board(directory).rows[1];
  assert.equal(row.ownerId,"");assert.equal(row.targets.length,2);
  assert.equal(s.check("cloud",other).allowed,false);
  s.transfer({confirmed:true,token:row.targets[0].token},"admin",directory);
  assert.equal(s.check("office",other).allowed,true);
});
test("日报与商品报表有历史冲突时停止该店",async()=>{
  const {service:s}=await fixture({initial:[{...pin,sellerId:"7100000000000999999"}]});
  assert.equal(s.check("office",store).allowed,false);assert.equal(s.board(directory).rows[0].state,"身份冲突");
});
