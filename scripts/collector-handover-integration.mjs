// Run with the companion desktop/tongzhou-zhishu directory as the first argument.
// Uses temporary configs and real heartbeat/plan code. No network, Electron or Ziniao process.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { createCollectorCenter } from "../server/collector-center.js";
import { createCollectorHandover } from "../server/collector-handover.js";
import { loadShopeeBindings } from "../server/shopee-bindings.js";

const require = createRequire(resolve(process.argv[2] || "desktop/tongzhou-zhishu", "package.json"));
const { Collector } = require("./core/collector.js");
const { ConfigStore } = require("./core/config.js");
const { NodeAgent } = require("./core/agent.js");
const dir = mkdtempSync(join(tmpdir(),"handover-integration-"));
const center = createCollectorCenter({filePath:join(dir,"nodes.json")});
try {
  const pair = name => center.pairNode({name,hostname:name,platforms:["Shopee"]}).node.id;
  const primary = pair("cloud"), office = pair("office");
  const shops = ["First","Second"].map((name,i) => ({
    shopName:"IDSP1234-10000"+i, rawName:name, shopKey:"ID|shopee|"+name.toLowerCase(),
    countryCode:"ID", platform:"shopee", miaoshouShopId:String(40+i),
  }));
  const master = shops.map(s=>({shopNick:s.shopName,platformShopName:s.rawName,shopId:s.miaoshouShopId,
    platform:"shopee",site:"ID",status:"normal"}));
  writeFileSync(join(dir,"shopee-store-bindings.json"),JSON.stringify({version:1,nodeId:primary,
    stores:[{...shops[0],storeId:"10",site:"ID",platformShopName:"First",shopeeShopId:"900100000"}]}));
  const bindings = loadShopeeBindings(dir);
  const service = createCollectorHandover({center,bindings,primaryNodeId:primary,master:()=>master});
  const device = id => {
    const store = new ConfigStore(join(dir,id));
    store.update(c=>{
      c.node={id};
      c.zhongtaiShops=bindings.directory(id,shops);
      c.storeCacheAt=new Date().toISOString();
      c.storeCacheLastProbeStatus="ok";
      c.storeCache = shops.map((s,i)=>({storeId:String(10+i),platformName:"Shopee-印尼-本土",storeName:"window "+i}));
      if(id === office) for(const [i,s] of shops.entries()) {
        c.stores[String(10+i)]={identity:{shopId:"90010000"+i,region:"ID",shopName:s.rawName}};
      }
    });
    const cli = {path:"test"};
    const client = {token:"mock",listShops:async()=>bindings.directory(id,shops),agent:async(path,payload)=>{
      if(path==="shopee-check") return service.check(id,payload);
      assert.equal(path,"heartbeat");
      assert.equal(payload.shopeeRouting,1);
      return {...center.heartbeat(id,payload), managed:id===primary, shopeeRoute:service.routing(id)};
    }};
    const collector = new Collector({cli,store,zhongtaiFactory:()=>client});
    const agent = new NodeAgent({store,collector,cli,clientFactory:()=>client});
    agent.onManaged = managed=>{collector.managed=managed;};
    agent.probe={bridge:"ok",checkedAt:new Date().toISOString()};
    return {agent,collector,store,ids:()=>collector.plan({requireShopeeMapping:true}).plan.map(s=>s.store.storeId)};
  };
  const cloud=device(primary), desk=device(office);
  const tick=async()=>{await cloud.agent.heartbeat();await desk.agent.heartbeat();};
  await tick(); await tick();
  assert.deepEqual(cloud.ids(),["10"]);
  assert.equal(cloud.collector.plan({storeIds:["11"]}).plan.length,0, "manual collection cannot anticipate a handover");
  assert.deepEqual(desk.ids(),["11"]);
  const original=desk.collector.plan().plan[0];
  const [row]=service.board().candidates;
  assert.deepEqual(row.reasons,[]);
  service.transfer({confirmed:true,token:row.token},"test",shops.map(s=>({...s,key:s.shopKey,site:s.countryCode})));
  // The old computer has not yet polled for the updated assignment.
  assert.ok(await desk.collector.shopeeStartBlock(original));
  await tick(); await tick();
  assert.deepEqual(cloud.ids(),["10","11"]);
  assert.equal(cloud.collector.plan({storeIds:["11"]}).plan.length,1);
  assert.deepEqual(desk.ids(),[]);
  assert.equal(service.board().candidates.length,0);
  assert.ok(service.board().history[0].sourceSynced && service.board().history[0].targetSynced);
  assert.equal(service.board().suppressed,2);
  assert.equal(desk.store.get().stores["11"].identity.shopName,"Second");
  console.log("HANDOVER_INTEGRATION_PASS: office [11] -> [], cloud [10] -> [10,11], both acknowledged");
} finally {
  center.flush();
  rmSync(dir,{recursive:true,force:true});
}
