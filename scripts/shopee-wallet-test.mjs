import assert from "node:assert/strict";
import {walletRow,walletPlan,validateSample,walletRequest,walletPermissions,createWalletStore} from "../server/shopee-wallet.js";
import pg from "pg";

const b={shopKey:"ID|shopee|a",shopName:"A",site:"ID",storeId:"123",id:"12345678"};
const bindings={byStore:new Map([["123",b]]),protects:id=>id==="node1"};
const node={id:"node1",online:true,shopeeWallet:true,status:{stores:[{storeId:"123",site:"ID",shopKey:b.shopKey,platform:"Shopee",enabled:true,matched:true}]}};
node.stores=node.status.stores;
const now=Date.now(),event={...walletPlan(bindings,node)[0],at:new Date(now).toISOString(),code:"ok",amount:"0",runId:"test-123",durationMs:12000,currency:"IDR",trigger:"manual"};
assert.equal(walletPlan(bindings,{...node,id:"node2"}).length,0);
assert.equal(validateSample(bindings,node,event)[9],"0");
assert.throws(()=>validateSample(bindings,{...node,id:"node2"},event));
for(const bad of [{amount:null},{amount:0},{amount:"4.00"},{amount:"9e2"},{shopId:"345678"},{storeId:"124"},{site:"MY"},{shopKey:"other"},{currency:"MYR"},{code:"timeout"},{at:""},{code:"arbitrary"}])
  assert.throws(()=>validateSample(bindings,node,{...event,...bad}));
const rates=[{currency:"IDR",effectiveDate:"2020-01-01",rateToCny:.01},{currency:"IDR",effectiveDate:"2099-01-01",rateToCny:1}];
const rules=new Map([["IDR",200],[b.shopKey,150]]);
const row={...event,amount:"150"};
const r=walletRow(b,row,row,{amount:"110"},rules,rates,now);
assert.deepEqual([r.advice,r.cny,r.delta],["ready",1.5,40]);
assert.equal(walletRow(b,row,row,null,new Map(),[],now).advice,"unset");
assert.equal(walletRow(b,row,row,null,rules,[],now).cny,null);
assert.equal(walletRow(b,event,event,null,rules,rates,now).advice,"below");
assert.equal(walletRow(b,row,row,null,rules,rates,now+86400001).valid,false);
assert.equal(walletRow(b,{code:"timeout"},row,null,rules,rates,now).advice,"hold");
const auth={user:{role:"admin",id:"demo",rolePermissions:[]}};
const finance={user:{role:"direct",permissionOverrides:{allow:["shop_wallet_manage","shop_wallet_view"]}}};
assert(walletPermissions(auth).manage&&walletPermissions(finance).view);
for(const role of ["guest","distributor","warehouse","direct"]){
  assert.equal(walletPermissions({user:{role,rolePermissions:["shop_daily_view","performance_manage"]}}).view,false);
}
const args={auth:finance,shops:[b],node,method:"POST",input:{key:"other",keys:["other"]},fullScope:false};
for(const action of ["rule","refresh","export","history"])await assert.rejects(walletRequest({...args,action,method:action==="history"?"GET":"POST"}),{walletStatus:403});
await assert.rejects(walletRequest({...args,action:"rule",input:{key:"IDR",value:"10"}}),{walletStatus:403});
const refresh=await walletRequest({...args,action:"refresh",input:{keys:[b.shopKey]},center:{activeCommands:()=>[],createCommand:(id,args)=>{assert.deepEqual(args.storeIds,[b.storeId]);return {id:"test"}}},audit:()=>{}});
assert.equal(refresh.queued,1);
console.log("WALLET_ACCESS_AND_VALIDATION_PASS");
if(process.env.WALLET_TEST_DATABASE){
  const url=process.env.WALLET_TEST_DATABASE;
  const schema=process.env.WALLET_TEST_SCHEMA;
  assert(/^wallet_test_[a-f0-9]{32}$/.test(schema));
  let store;
  try{
    const scoped=new URL(url);
    scoped.searchParams.set("options","-c search_path="+schema);
    const check=new pg.Client({connectionString:scoped.href});
    await check.connect();
    try{
      assert.equal((await check.query("select current_schema() as s")).rows[0].s,schema);
      assert.equal((await check.query("select count(*) from shop_wallet_snapshots")).rows[0].count,"0");
    }finally{await check.end()}
    store=createWalletStore(scoped.href);
    const values=validateSample(bindings,node,row);
    assert.equal((await store.save(values)).written,1);
    assert.equal((await store.save(values)).written,0);
    await assert.rejects(store.save(validateSample(bindings,node,event)),{walletStatus:409});
    await store.setRule("IDR","IDR","150","actor");
    assert.equal((await store.list([b],rates)).rows[0].advice,"ready");
    await store.save(validateSample(bindings,node,{...event,runId:"test-failed",code:"login",at:new Date(now+1000).toISOString(),amount:undefined}));
    const [last]=(await store.list([b],rates)).rows;
    assert.deepEqual([last.advice,last.status,last.amount],["hold","login",150]);
    const date=new Date(now+28800000).toISOString().slice(0,10);
    assert.equal((await store.history(b,date,date)).length,2);
    await store.setRule("IDR","IDR",null,"actor");
    assert.equal((await store.list([b],rates)).rows[0].threshold,null);
    await store.save(validateSample(bindings,node,{...event,runId:"test-cycle",trigger:"schedule"}));
    assert.equal((await store.cycles([b]))[0].successes,1);
    console.log("WALLET_PG_PASS");
  }finally{
    await store?.close();
    // The provisioning script owns the isolated test schema and removes it after this process exits.
  }
}
