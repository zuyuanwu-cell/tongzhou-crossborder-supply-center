// Run with the companion desktop/tongzhou-zhishu directory. No real windows or external services.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdtempSync} from "node:fs";
import {resolve,join} from "node:path";
import {tmpdir} from "node:os";
import {createCollectorCenter} from "../server/collector-center.js";
import {createTikTokRouting} from "../server/tiktok-routing.js";
const require=createRequire(resolve(process.argv[2] || "desktop/tongzhou-zhishu","package.json"));
const {Collector}=require("./core/collector.js"),{ConfigStore}=require("./core/config.js"),{NodeAgent}=require("./core/agent.js");
const dir=mkdtempSync(join(tmpdir(),"tk-crossnode-"));
const center=createCollectorCenter({filePath:join(dir,"nodes.json")});
const pair=name=>center.pairNode({name,hostname:name}).node.id;
const office=pair("office"),test=pair("test"),cloud=pair("cloud");
const pin={storeId:"201",site:"ID",sellerId:"7000000000000999999",miaoshouShopId:"42",shopKey:"ID|tiktok|a"};
const directory=[{key:pin.shopKey,platform:"tiktok",miaoshouShopId:"42"}];
const master=()=>[{shopId:"42",site:"ID",platform:"tiktok",status:"normal",shopNick:"shop-IDTK1234-999999"}];
let state={owners:{},history:[]};
const routing=createTikTokRouting({center,master,reviews:{bindings:async()=>[pin]},
  daily:{tikTokPins:()=>[],tikTokAssignments:()=>structuredClone(state),saveTikTokAssignments:v=>{state=v;}},
  policy:{productionNodeIds:[office,cloud],testNodeIds:[test]}});
await routing.ready();
const storeRow={storeId:"201",storeName:"A",platformName:"TikTok Shop-印尼-本土",ip:"linked"};
function device(id) {
  const store=new ConfigStore(join(dir,id));
  store.update(c=>{c.node={id};c.storeCacheLastProbeStatus="ok";c.storeCacheAt=new Date().toISOString();
    c.storeCache=id===cloud?[]:[storeRow];
    c.zhongtaiShops=[{shopKey:pin.shopKey,shopName:"A",countryCode:"ID",platform:"tiktok",miaoshouShopId:"42"}];});
  const cli={path:"test",windowIsOpen:()=>assert.fail("not allowed to open")};
  const client={token:"test",agent:async(path,body)=>{
    if(path==="tiktok-check")return routing.check(id,body);
    assert.equal(path,"heartbeat");
    const beat=center.heartbeat(id,body);routing.initialize();
    return {...beat,managed:id===cloud,tikTokRoute:routing.route(id)};
  }};
  const collector=new Collector({store,cli,zhongtaiFactory:()=>client});
  const agent=new NodeAgent({store,collector,cli,clientFactory:()=>client});
  agent.probe={bridge:"ok",checkedAt:new Date().toISOString()};
  agent.onManaged=managed=>{collector.managed=managed;};
  return {store,agent,collector,plan:()=>collector.plan().plan};
}
const a=device(office),b=device(cloud),c=device(test);
async function sync(){for(let i=0;i<2;i++)for(const d of [a,b,c])await d.agent.heartbeat();}
await sync();
assert.equal(a.plan().length,1);assert.equal(c.plan().length,0);
assert.equal(c.collector.plan({storeIds:["201"],tkPreview:true}).plan.length,1);
await assert.rejects(c.collector.previewLinks({storeId:"201",start:"2026-01-01",end:"2026-01-01",publish:true}),/测试电脑/);
b.store.update(v=>{v.storeCache=[storeRow];});
await sync();
const row=routing.board(directory).rows[0];
assert.ok(row.targets[0].token,JSON.stringify(row.targets[0].reasons));
const old=a.plan()[0];
routing.transfer({confirmed:true,token:row.targets[0].token},"admin",directory);
await assert.rejects(a.collector.collectStore(old,{mode:"upload",dates:{ID:["2026-01-01"]}}),e=>e.code==="TIKTOK_OWNERSHIP");
await sync();
assert.equal(a.plan().length,0);assert.equal(b.plan().length,1);assert.equal(c.plan().length,0);
assert.ok(routing.board(directory).devices.every(d=>d.synced));
center.flush();
console.log("TK_INTEGRATION_PASS: production [1,0] -> [0,1], test preview only, stale client stopped before open");
