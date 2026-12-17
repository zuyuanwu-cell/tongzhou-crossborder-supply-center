"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ConfigStore } = require("../core/config");
const { Collector } = require("../core/collector");
const { NodeAgent } = require("../core/agent");
const { Scheduler } = require("../core/scheduler");
const { stalled, recordRestart } = require("../core/guardian");
const { orderReportBody } = require("../core/page-scripts");
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zhishu-case-"));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  return new ConfigStore(dir);
}
test("busy slot persists, retries across restart and starts once", async () => {
  let saved, calls = 0;
  const when = new Date(2026,11,17,14,30);
  const opts = { getSchedule:()=>({enabled:true,times:["14:30"], managed:true}), saveState:s=>{saved=s;},
    run:async()=>{calls++;return calls === 1 ? {deferred:true} : {status:"ok"};} };
  await new Scheduler(opts).tick(when);
  assert.equal(saved.pending.length,1);
  assert.equal(saved.done.length,0);
  const next = new Scheduler({...opts,state:saved});
  const late = new Date(2026,11,17,18,31);
  await Promise.all([next.tick(late),next.tick(late)]);
  await next.tick(late);
  assert.equal(calls,2);
  assert.equal(saved.done.length,1);
});
test("watchdog respects rate limits and restart budget", t => {
  const store = setup(t);
  const now = Date.now();
  const state = {at:now-610000, storeId:"s",runId:"r"};
  assert.equal(stalled(state,now),true);
  assert.equal(stalled({...state,phase:"rate_limit",waitUntil:new Date(now+1800000).toISOString()},now),false);
  assert.deepEqual([0,1,2,3,1800001].map(i=>recordRestart(store.dir,"test",state,now+i)),[true,true,true,false,true]);
});
test("store results committed before next store, retry only failed shard", async t => {
  const store = setup(t);
  const received = [];
  let offline = true;
  const collector = new Collector({store,cli:{probeBridge:async()=>{}},zhongtaiFactory:()=>({
    ingest:async(rows,{runId})=>{
      received.push([rows[0].shopKey,runId]);
      if(rows[0].shopKey==="a" && offline) throw new Error("network");
      return {rowCount:rows.length,written:rows.length};
    },
  })});
  collector.managed = true;
  collector.plan = ()=>({skipped:[],plan:["a","b"].map(id=>({store:{storeId:id,storeName:id},targets:[{country:"ID"}]}))});
  collector.collectStore = async ({store:s})=>{
    if(s.storeId==="b") assert.equal(received.length,1);
    return {rows:[{shopKey:s.storeId,_storeId:s.storeId,_checkpointKey:s.storeId,date:"2026-12-16",orderCount:1}],issues:[]};
  };
  const run = await collector.collect({mode:"upload",trigger:"schedule",commandId:"schedule-1"});
  assert.equal(run.status,"upload_failed");
  assert.equal(store.uploadOutbox().length,1);
  assert.equal(store.hasCollectionCheckpoint("a"),false);
  assert.equal(store.hasCollectionCheckpoint("b"),true);
  offline=false;
  await collector.flushUploadOutbox({force:true});
  assert.deepEqual(received.map(r=>r[0]),["a","b","a"]);
  assert.equal(received[0][1],received[2][1]);
  assert.equal(store.history()[0].upload.ok,true);
  assert.equal(store.uploadOutbox().length,0);
  await collector.collect({mode:"upload",trigger:"schedule",commandId:"schedule-1"});
  assert.equal(received.length,3);
});
test("revalidate command before opening shop, skip obsolete repair",async t=>{
  const store = setup(t);
  store.update(c=>{c.node={id:"n"};});
  let calls=0;
  const agent=new NodeAgent({store,cli:{},collector:{storeOverview:()=>[{storeId:"s",enabled:true,targets:[{shopKey:"k"}]}]},
    runCollect:async()=>{calls++;},clientFactory:()=>({agent:async()=>({dates:[]})}),log:()=>{}});
  agent.managed=true;
  const cmd={id:"a",type:"collect",source:"quality",storeIds:["s"],dates:["2026-12-05"],autoRepair:true,createdAt:new Date().toISOString()};
  agent.enqueueCommands([cmd]);
  await agent.execute(cmd);
  assert.equal(calls,0);
  assert.equal(agent.commandInbox()[0].status,"done");
});
test("report ticket resumes without creating a second export",async()=>{
  const AsyncFunction = Object.getPrototypeOf(async()=>{}).constructor;
  const code=orderReportBody({startDate:"2026-12-01",endDate:"2026-12-02",resumeId:"saved-42"});
  const urls=[];
  const fetch=async url=>{
    urls.push(url);
    return {ok:true,status:200,json:async()=>({data:{status:2}}),headers:{get:()=>""},arrayBuffer:async()=>Buffer.from("xlsx")};
  };
  const result=await new AsyncFunction("location","performance","fetch",code)(
    new URL("https://example.com/?SPC_CDS=test"),{getEntriesByType:()=>[]},fetch);
  assert.equal(result.reportId,"saved-42");
  assert.equal(urls.length,2);
  assert.ok(urls.every(url=>url.includes("report_id=saved-42")));
});

test("managed preflight isolates uncertain windows and never closes an unrelated process", async t => {
  const store = setup(t);
  const collector = new Collector({ store, cli: {
    probeBridge: async () => {},
    windowIsOpen: async () => "open:999:20261217195500",
    closeStore: async () => assert.fail("foreign window"),
  }});
  collector.managed = true;
  collector.setPendingWindow({storeId:"stuck",storeName:"A",instance:"open:998:20261217195500"});
  await collector.preflightBatch();
  assert.equal(store.get().pendingCollectionWindow,null);
  assert.equal(store.get().isolatedWindows.stuck.storeName,"A");
  collector.cli.windowIsOpen=async()=>{throw new Error("timeout");};
  collector.setPendingWindow({storeId:"other",storeName:"B"});
  await collector.preflightBatch();
  assert.equal(Object.keys(store.get().isolatedWindows).length,2);
  collector.cli.probeBridge=async()=>{throw new Error("offline");};
  collector.waits.bridgeRetry=0;
  await assert.rejects(collector.preflightBatch(), {code:"BRIDGE_UNAVAILABLE"});
});

test("saved Shopee sign-in can use a single Masuk button but not an ambiguous or verification page", () => {
  const recover = new Function("location","document",require("../core/page-scripts").loginRecoveryBody());
  const signin = "https://seller.shopee.co.id/account/signin";
  function read(labels,text="",href=signin) {
    const buttons=labels.map(innerText=>({innerText,offsetParent:{},getAttribute:()=>null,setAttribute:()=>{},tagName:"BUTTON"}));
    return recover({href},{body:{innerText:text},querySelectorAll:selector=>selector.startsWith("button,") ? buttons : []});
  }
  assert.equal(read(["Masuk"]).method,"login-button");
  assert.equal(read(["Masuk"],"Kode verifikasi").requiresManual,true);
  assert.equal(read(["Masuk","Masuk"]).attempted,false);
  assert.equal(read(["Masuk"],"",signin.replace(".id/",".id.example/")).attempted,false);
  assert.equal(read(["Masuk"],"","https://seller.shopee.co.id/portal").attempted,false);
});

test("managed retry opens the exact seller URL only on a confirmed new store window", async t => {
  const store=setup(t), opened=[], visits=[];
  const collector=new Collector({ store, cli:{
    openStore: async args=>{opened.push(args);return {reused:false};},
    windowIsOpen: async ()=>"open:1:20261217123456",
    visit: async args=>visits.push(args),
  }});
  collector.managed=true;
  collector.waits.fresh=0;
  const url="https://seller.shopee.co.id/portal";
  await collector.openCollectedWindow({storeId:"123",storeName:"A",wasOpen:false},url,{directStart:true});
  assert.equal(opened[0].url,url);
  assert.equal(opened[0].expectedName,"A");
  assert.equal(visits.length,0);
  await collector.openCollectedWindow({storeId:"456",storeName:"B",wasOpen:false},url);
  assert.equal(opened[1].url,undefined);
  assert.equal(visits[0].storeId,"456");
  collector.cli.openStore=async()=>({reused:true});
  await assert.rejects(collector.openCollectedWindow({storeId:"789",storeName:"C",wasOpen:false},url,{directStart:true}),{code:"STORE_ALREADY_OPEN"});
  assert.equal(visits.length,1);
});
test("second attempt uses direct navigation for a broken browser during window open",async t=>{
  const store=setup(t), attempts=[];
  const collector=new Collector({store,cli:{probeBridge:async()=>{}}});
  collector.managed=true;
  collector.waits.retry=0;
  collector.plan=()=>({skipped:[],plan:[{store:{storeId:"123",storeName:"A"},targets:[{country:"ID"}]}]});
  collector.collectStore=async (_,opts)=>{
    attempts.push(opts.directStart);
    if(attempts.length===1) throw Object.assign(new Error("CDP_ERROR"),{stage:"window_open",code:"CDP_ERROR"});
    return {rows:[],issues:[]};
  };
  await collector.collect({mode:"local"});
  assert.deepEqual(attempts,[false,true]);
});

test("first managed backfill validates confirmed cancellations for every historical day, never guesses zero",async t=>{
  const store=setup(t);
  const shopee=require("../core/platforms/shopee");
  const {placeholderValues}=require("../core/recipe");
  const days=["2026-12-10","2026-12-11","2026-12-12"];
  const collector=new Collector({store,cli:{windowIsOpen:async()=>false}});
  collector.managed=true;
  collector.openCollectedWindow=async()=>{};
  collector.ensurePage=async()=>{};
  collector.pageCheck=async()=>{};
  collector.collectShopeeOrderReport=async()=>({days:Object.fromEntries(days.map(d=>[d,{payAmount:1200,orderCount:1}]))});
  collector.runReplayBatches=async({requests})=>{
    const calls=requests.filter(x=>x.key.endsWith("|orderPerformance"));
    assert.equal(calls.length,3);
    assert.ok(calls.every(x=>x.url.includes("order_type=confirmed")));
    const results={};
    days.forEach((date,n)=>{
      const start=Number(placeholderValues({date,site:"ID"}).startTs);
      const points=Array.from({length:24},(_,i)=>({timestamp:start+i*3600,value:i===0?1:0}));
      if(n===1) points[0].timestamp-=86400;
      if(n===2) points.pop();
      results["a|"+date+"|km"]={status:200,json:{result:{confirmed_orders:{value:3}}}};
      results["a|"+date+"|orderPerformance"]={status:200,json:{result:{cancelled_orders:{value:1,points}}}};
    });
    return {results};
  };
  const result=await collector.collectStore({store:{storeId:"123",storeName:"A"},
    targets:[{id:"a",country:"ID",shopKey:"ID|shop",shopName:"A"}],origin:shopee.originFor("ID"),
    template:{builtin:true,version:4,endpoints:[{id:"km",url:"{origin}/km",method:"GET"}],
      metrics:{confirmedOrderCount:{endpoint:"km",path:"result.confirmed_orders.value"}}},platform:shopee},
    {dates:{ID:days},mode:"upload",repair:true});
  assert.deepEqual(result.rows.map(x=>x.cancelledOrderCount),[1,undefined,undefined]);
  assert.equal(result.rows[0].evidence.values.cancelledOrderCount,1);
  assert.ok(result.rows[1].evidence.missing.includes("cancelledOrderCount"));
  assert.equal(result.rows[0].payAmount,1200);
});

test("managed open probes a broken Bridge before one retry and respects isolation and later stages", async t => {
  for (const kind of ["transient", "offline", "unknown-window", "twice", "order_report", "no-retry"]) {
    const store = setup(t), calls = [];
    if (kind === "no-retry") store.update(c => { c.ziniao.retryPerStore = 0; });
    let probes = 0;
    const collector = new Collector({ store, waits: { bridgeRetry: 0, bridgeSettle: 0 }, cli: {
      probeBridge: async () => {
        if (++probes > 1 && kind === "offline") throw new Error("offline");
      },
      windowIsOpen: async () => "open:7:20261217110000",
    }});
    collector.managed = true;
    collector.plan = () => ({ skipped: [], plan: ["A", "B"].map(storeId =>
      ({ store: { storeId, storeName: storeId }, targets: [{ country: "ID" }] })) });
    collector.collectStore = async ({ store: item }, { directStart }) => {
      assert.equal(directStart, item.storeId === "A" && calls.length === 1);
      calls.push(item.storeId);
      if (item.storeId === "A" && (calls.length === 1 || kind === "twice")) {
        if (kind === "unknown-window") {
          collector.setPendingWindow(item);
          collector.windowBlock = new Error("unknown ownership");
        }
        throw Object.assign(new Error("Bridge"), { code: "BRIDGE_UNAVAILABLE",
          stage: kind === "order_report" ? "order_report" : "window_open" });
      }
      return { rows: [], issues: [] };
    };
    const result = await collector.collect({ mode: "local" });
    if (kind === "transient") assert.deepEqual(calls, ["A", "A", "B"]);
    if (kind === "twice") assert.deepEqual(calls, ["A", "A"]);
    if (kind === "unknown-window" || kind === "no-retry") assert.deepEqual(calls, ["A", "B"]);
    if (kind === "unknown-window") {
      assert.ok(collector.config().isolatedWindows.A);
      assert.equal(result.stores[0].failureCategory, "preopened");
    }
    if (kind === "offline" || kind === "order_report") assert.deepEqual(calls, ["A"]);
    assert.equal(probes, kind === "offline" ? 3 : kind === "order_report" ? 1 : 2);
  }
});

test("managed login probe reattaches before reopening and never clicks after a challenge or lease change", async t => {
  const shopee = require("../core/platforms/shopee");
  for (const mode of ["login", "captcha", "replaced", "redirect", "wrong-site"]) {
    const store = setup(t);
    let reads = 0, checks = 0, clicks = 0;
    const url = "https://seller.shopee.co.id/portal";
    const collector = new Collector({ store, waits: { pageReadyRetry: 0, shopeeLogin: 0 }, cli: {
      windowIsOpen: async () => mode === "replaced" ? "other" : "owned",
      clickElement: async () => { clicks++; },
      runInPage: async (_, body) => {
        if (body.includes("TZ_SHOPEE_LOGIN_RECOVERY")) {
          if (++checks === 1) throw Object.assign(new Error("Browser automation failed"), { code: "CDP_ERROR" });
          return { attempted: true, method: "login-button", nativeSelector: "#login" };
        }
        reads++;
        if (reads > 1 && mode === "wrong-site") return { href: "https://seller.shopee.sg/portal", text: "Orders" };
        if (clicks || (reads > 1 && mode === "redirect")) return { href: url, text: "Orders" };
        return { href: "https://seller.shopee.co.id/account/signin", text: "Login",
          hasLoginControl: true, hasCaptcha: mode === "captcha" && reads > 1 };
      },
    }});
    collector.managed = true;
    collector.windowLease = { storeId: "123", owned: true, instance: "owned", wasOpen: false };
    const result = collector.ensurePage("123", shopee, url);
    if (mode === "captcha" || mode === "replaced") {
      await assert.rejects(result, { code: mode === "captcha" ? "CAPTCHA" : "WINDOW_UNCONFIRMED" });
    } else if (mode === "wrong-site") await assert.rejects(result, { code: "NOT_LOGGED_IN" });
    else assert.equal((await result).href, url);
    assert.equal(clicks, mode === "login" ? 1 : 0);
    assert.equal(checks, mode === "login" ? 2 : 1);
  }
});

test("preflight selects one enabled saved-login button without reading inputs or confusing QR sign-in", () => {
  const page = new Function("document", "location", require("../core/page-scripts").pageInfoBody());
  function read({filled=true, extra="", text="", disabled=false, site="seller.shopee.com.my", path="/account/signin"} = {}) {
    const field = { type: "password", offsetParent: {}, matches: () => filled,
      get value() { throw new Error("never read the password"); } };
    const button = innerText => ({ innerText, offsetParent:{}, tagName:"BUTTON", disabled, getAttribute:()=>null });
    const login = button("LOG IN");
    const visible = [login,button("Log in with QR"),button("Facebook"),button("Google")];
    if (extra) visible.push(button(extra));
    const doc = { title:"Seller Centre",readyState:"complete",body:{innerText:"Log In " + text},documentElement:{},
      querySelectorAll: s => s==="input" ? [field] : s.startsWith("button,") ? visible :
        s==='button[type="submit"]' ? [login] : [] };
    return page(doc,{href:"https://"+site+path+"?next=portal"});
  }
  assert.equal(read().savedLoginSelector,'button[type="submit"]');
  assert.equal(read({site:"accounts.shopee.com.my",path:"/seller/login"}).savedLoginSelector,'button[type="submit"]');
  for (const args of [{filled:false},{extra:"Log in"},{extra:"Continue"},{text:"Security verification"},
    {site:"seller.shopee.com.my.example"},{disabled:true},{text:"Incorrect password"}]) {
    assert.equal(read(args).savedLoginSelector,"",JSON.stringify(args));
  }
});

test("managed MY saved login needs no second button probe, including a lost native click receipt", async t => {
  const shopee = require("../core/platforms/shopee");
  for (const mode of ["ok","receipt","challenge","wrong-site","another-window","unsafe-control"]) {
    let clicks=0, reads=0;
    const path="https://seller.shopee.com.my/portal";
    const c=new Collector({store:setup(t),waits:{shopeeLogin:0,shopeeAutofillPollAttempts:1},cli:{
      runInPage: async (_,body) => {
        if (body.includes("TZ_SHOPEE_LOGIN_RECOVERY")) {
          if (mode==="ok" || mode==="receipt") assert.fail("second connection not needed");
          return { attempted:false, reason:"not eligible" };
        }
        if (++reads>1) return {href:path,ready:"complete",text:"Orders"};
        return { href:"https://seller.shopee."+(mode==="wrong-site"?"sg":"com.my")+"/account/signin",
          text:"Log In",hasPassword:true,hasLoginControl:true,hasCaptcha:mode==="challenge",
          savedLoginSelector:mode==="unsafe-control"?"button":'button[type="submit"]' };
      },
      clickElement: async action => {
        assert.equal(action.selector,'button[type="submit"]');
        clicks++;
        if(mode==="receipt") throw Object.assign(new Error("CDP_ERROR"),{code:"CDP_ERROR"});
      },
    }});
    c.managed=true;
    c.windowLease={storeId:mode==="another-window"?"456":"123",owned:true};
    const run=c.ensurePage("123",shopee,path);
    if(mode==="ok" || mode==="receipt") {
      assert.equal((await run).href,path);
      assert.equal(clicks,1);
    } else {
      await assert.rejects(run,{code:mode==="challenge"?"CAPTCHA":"NOT_LOGGED_IN"});
      assert.equal(clicks,0);
    }
  }
});

test("managed sign-in waits for delayed autofill and checks the lease again before clicking", async t => {
  const shopee=require("../core/platforms/shopee");
  for (const mode of ["autofill","captcha","replaced","changed-site"]) {
    let reads=0, clicks=0;
    const path="https://seller.shopee.com.my/portal";
    const c=new Collector({store:setup(t),waits:{shopeeLogin:0,shopeeAutofillPollRetry:0},cli:{
      windowIsOpen:async()=>mode==="replaced"?"new":"session",
      runInPage:async(_,body)=>{
        assert.ok(body.includes("TZ_PAGE_PREFLIGHT"));
        if (clicks) return {href:path,text:"Orders",ready:"complete"};
        reads++;
        return {href:"https://seller.shopee."+(reads>1 && mode==="changed-site"?"sg":"com.my")+"/account/signin",
          hasPassword:true,hasLoginControl:true,text:"Log In",ready:"complete",
          hasCaptcha:mode==="captcha" && reads>1,savedLoginSelector:reads===3?'button[type="submit"]':""};
      },
      clickElement:async()=>{clicks++;},
    }});
    c.managed=true;
    c.windowLease={storeId:"my",instance:"session",owned:true};
    const run=c.ensurePage("my",shopee,path);
    if (mode==="autofill") {
      assert.equal((await run).href,path);
      assert.equal(reads,3);
      assert.equal(clicks,1);
    } else {
      await assert.rejects(run,{code:mode==="captcha"?"CAPTCHA":mode==="replaced"?"WINDOW_UNCONFIRMED":"NOT_LOGGED_IN"});
      assert.equal(clicks,0);
    }
  }
});

test("account sign-in stays on the configured region, then must return to the seller origin", async t => {
  const shopee=require("../core/platforms/shopee");
  const seller="https://seller.shopee.com.my/portal";
  for(const [url,allowed] of [
    ["https://accounts.shopee.com.my/seller/login?next=portal",true],
    ["https://accounts.shopee.sg/seller/login",false],
    ["https://accounts.shopee.com.my.example/seller/login",false],
    ["https://accounts.shopee.com.my/customer/login",false],
    ["https://accounts.shopee.com.my:8080/seller/login",false],
    ["http://accounts.shopee.com.my/seller/login",false],
  ]) {
    let clicks=0;
    const c=new Collector({store:setup(t), waits:{shopeeLogin:0},cli:{
      runInPage:async(_,body)=>{
        assert.ok(body.includes("TZ_PAGE_PREFLIGHT"));
        return clicks ? {href:seller,text:"Orders"} : {href:url,ready:"complete",text:"Log In",
          hasPassword:true,hasLoginControl:true,savedLoginSelector:'button[type="submit"]'};
      },clickElement:async()=>{clicks++;},
    }});
    c.managed=true;
    c.windowLease={storeId:"my",owned:true};
    const work=c.ensurePage("my",shopee,seller);
    if(allowed)assert.equal((await work).href,seller);
    else await assert.rejects(work,{code:"NOT_LOGGED_IN"});
    assert.equal(clicks,allowed ? 1 : 0);
  }
});
