import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAfterSalesService } from "../server/after-sales.js";
import { createAfterSalesBot, loadAfterSalesConfig, protectAfterSalesConfig } from "../server/after-sales-openbot.js";
const dir=mkdtempSync(join(tmpdir(),"tz-after-sales-test-"));
const make=()=>createAfterSalesService({cachePath:join(dir,"orders.json"),uploadDir:join(dir,"files")});
let s=make(),now=Date.now(),response=202,bot;
const actor={id:"ops",displayName:"运营"};
const r={id:"w1",name:"示例一仓",chat:"一仓售后群",sender:"仓管甲"};
const routes=[r,{id:"w2",name:"示例二仓",chat:"二仓售后群",sender:"仓管乙"}];
const config={secret:"whsec_"+"x".repeat(43),url:"https://signal.openbot.run/v1/webhooks/abcdefgh-test",
  workerKey:randomBytes(32).toString("hex"),revision:randomUUID(),enabled:true,routes};
const events=[],changes=[];
const attach=()=>createAfterSalesBot({service:s,config,warehouses:()=>routes,now:()=>now,automatic:false,
  onChange:(t,action)=>changes.push([t.id,action,t.status]),
  transport:async (url,opts)=>{assert.equal(url,config.url);assert.equal(opts.redirect,"error");const h=opts.headers;
    assert.equal(h["X-OpenBot-Signature"],"sha256="+createHmac("sha256",config.secret)
      .update([h["X-OpenBot-Timestamp"],h["X-OpenBot-Delivery-Id"],opts.body].join(".")).digest("hex"));
    events.push(JSON.parse(opts.body));return {status:response};}});
const auth=q=>createHmac("sha256",config.workerKey).update(JSON.stringify(q)).digest("hex");
const request=(params)=>({timestamp:now,nonce:randomUUID(),...params});
const call=(op,params={})=>{const q=request({op,...params});return bot.call(q,auth(q));};
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
const file=(fileName,kind,bytes)=>s.saveUploadBytes({fileName,kind,bytes},actor).id;
const evidenceIds=[file("test.png","evidence",png), file("test.pdf","evidence",Buffer.from("%PDF-1.4"))];
const create=(need=false,route=r)=>s.create({
  order:{orderNumber:randomUUID(),site:"RU",items:[{sku:"test-sku",orderedQty:2,affectedQty:1,unitCostCny:9}]},
  warehouseId:route.id,warehouseName:route.name,customer:{recipientInfo:"address-private"},
  primaryReason:"仓库错发",secondaryReason:"客户退全款且退货",needsReissue:need,
  reissueItems:need?[{sku:"GOOD-1",quantity:2,unitCostCny:12}]:[],evidenceIds,
},actor).ticket;
const args=t=>({id:t.id,deliveryId:t.wechatDispatch.id,chat:r.chat,chatType:"group"});
const sent=t=>call("ack",{...args(t),receipts:[0,1].map(i=>({key:t.wechatDispatch.id+":"+i,confirmed:true,job:randomUUID()}))});
const reply=(t,text,extra={})=>call("reply",{...args(t),messageId:randomUUID(),sender:r.sender,direction:"friend",text,at:now,...extra});
try {
  const path=join(dir,"secret.bin"),secret=randomBytes(32).toString("hex");
  writeFileSync(path,protectAfterSalesConfig(config,secret));
  assert(!readFileSync(path).includes(config.workerKey));
  assert.deepEqual(loadAfterSalesConfig(path,secret),config);
  assert.throws(()=>protectAfterSalesConfig({...config,routes:[r,r]},secret));
  const old=create();bot=attach();
  assert(!old.wechatDispatch);
  assert(!create(false,{id:"indonesia",name:"神牛印尼仓"}).wechatDispatch);
  assert(!create(false,{id:r.id,name:"冒名"}).wechatDispatch);
  assert.equal(call("list").records.length,0);
  const q=request({op:"list"});assert.throws(()=>bot.call(q,"0".repeat(64)));
  bot.call(q,auth(q));assert.throws(()=>bot.call(q,auth(q)),/重复/);
  const first=create();response=503;await bot.tick();response=202;now+=61000;await bot.tick();
  assert.equal(events.length,2);assert.deepEqual(events[0],events[1]);assert(!JSON.stringify(events).includes("address-private"));
  assert.equal(s.get(first.id).wechatDispatch.state,"accepted");
  s=make();bot=attach();await bot.tick();assert.equal(events.length,2);
  const record=call("list").records[0];
  assert.throws(()=>call("claim",{...args(first),chat:routes[1].chat}));
  const a=call("claim",args(first));assert.match(a.message,/无需补发/);
  assert(!a.message.includes("address-private"));assert.equal(a.files.length,1);
  const grant=a.message.split("attachment#")[1];
  assert.equal(readFileSync(bot.download(grant).path).toString(),"%PDF-1.4");
  assert.throws(()=>bot.download(grant.replace(".1.",".0.")));
  assert.throws(()=>bot.download(grant.slice(0,-1)+(grant.endsWith("0")?"1":"0")));
  assert.throws(()=>call("file",{...args(first),index:1}));
  assert.deepEqual(readFileSync(call("file",{...args(first),index:0}).file.path),png);
  assert.throws(()=>call("file",{...args(first),index:2}));assert.throws(()=>call("claim",args(first)));
  sent(first);assert.throws(()=>call("file",{...args(first),index:0}));
  now+=601000;await bot.tick();assert.equal(events.at(-1).type,"after_sales.inspect");
  const exact=record.code+" 已处理";
  for(const invalid of [{sender:"他人"},{direction:"self"},{chat:"别的群"},{chatType:"friend"},{at:now-9999999}])
    assert.throws(()=>reply(first,exact,invalid));
  for(const text of ["收到","已处理",record.code+" 可能已补发",record.code+" 已处理？",record.code+" 已补发"])
    assert.equal(reply(first,text).result,"unmatched");
  const mid=randomUUID();
  assert.equal(reply(first,"已接单",{quote:a.message,messageId:mid}).status,"processing");
  assert.equal(reply(first,"已接单",{quote:a.message,messageId:mid}).result,"duplicate");
  assert.equal(reply(first,exact).status,"completed");
  assert.equal(s.get(first.id).timeline.at(-1).actor,"团团微信 · 仓管甲");
  assert.throws(()=>reply(first,exact));
  const ship=create(true);const b=call("claim",args(ship));assert.match(b.message,/请安排补发/);assert.match(b.message,/GOOD-1 × 2/);
  assert.match(b.message,/address-private/);sent(ship);
  assert.equal(reply(ship,"已处理",{quote:b.message}).result,"unmatched");
  assert.equal(reply(ship,"已补发",{quote:b.message}).result,"missing_label");
  assert.equal(s.get(ship.id).status,"awaiting_reshipment");
  const label=file("waybill.png","label",png);
  s.updateWarehouse(ship.id,{action:"shipped",labelUploadIds:[label]},actor);
  assert.equal(reply(ship,"已完结",{quote:b.message}).status,"completed");
  const rem=create();call("claim",args(rem));sent(rem);
  s.updateWarehouse(rem.id,{action:"reject",note:"补充说明"},actor);
  const revised=s.resubmit(rem.id,{correctionNote:"已核对"},actor).ticket;
  assert.notEqual(revised.wechatDispatch.id,rem.wechatDispatch.id);
  assert.throws(()=>reply(rem,exact));
  const c=call("claim",args(revised));assert.match(c.message,/重新提交/);
  assert.equal(call("ack",{...args(revised),receipts:[]}).state,"review");
  assert.throws(()=>call("claim",args(revised)));
  const cancel=create();s.updateWarehouse(cancel.id,{action:"cancel"},actor);
  s.updateWarehouse(cancel.id,{action:"activate"},actor);assert.throws(()=>call("claim",args(cancel)));
  assert.equal(call("list").records.length,0);
  assert.equal(changes.length,4);
  assert(bot.download(grant).size>0);now+=86400000;assert.throws(()=>bot.download(grant));
  console.log("PASS 微信派单、签名、附件、仅新单、断点恢复、回执、面单、跨群拦截和重复保护");
} finally {bot?.stop();rmSync(dir,{recursive:true,force:true});}
