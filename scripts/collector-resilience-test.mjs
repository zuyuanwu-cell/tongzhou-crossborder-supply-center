import assert from "node:assert/strict";
import { assess, advance, deliver, applyNotificationPolicy } from "../server/collector-watch.js";
import { createCollectorQuality, addDays } from "../server/collector-quality.js";
import { createCollectorCenter } from "../server/collector-center.js";

let now = Date.parse("2026-12-17T10:00:00Z");
const iso = () => new Date(now).toISOString();
const quality = createCollectorQuality({ primaryNodeId: "cloud", now: () => now });
const storeIndex = [];
const metrics = [];
const dates = [5,6,7,8].map(d => "2026-12-0" + d);
for (let i = 1; i <= 18; i++) {
  const shopKey = "ID|shopee|current" + i;
  const storeId = "s" + i;
  storeIndex.push({ nodeId:"cloud", storeId, shopKey, platform:"Shopee", site:"ID", matched:true, enabled:true, online:true });
  const ev = {storeId, templateVersion: 4, site:"ID", values:{}};
  quality.recordEvidence("cloud", [{ shopKey:"ID|shopee|old" + i, date:"2026-11-20", evidence:ev }]);
  for (let back = 0; back < 31; back++) {
    const date = addDays("2026-12-16", -back);
    if (i === 18 && dates.includes(date)) continue;
    const row = { shopKey, date, platform:"Shopee", payAmount:1, orderCount:1, visitors:10, impressions:100, addToCart:2,
      adOnsite:3, productClicks:5, confirmedOrderCount:1, cancelledOrderCount:0, fieldSources:{ visitors:"ziniao" } };
    metrics.push(row);
    quality.recordEvidence("cloud", [{ shopKey, date, evidence:ev }]);
  }
}
storeIndex.push({...storeIndex[0], nodeId:"office"});
const evaluation = quality.evaluate({storeIndex, metrics});
assert.equal(evaluation.rows.length, 18);
assert.equal(evaluation.rows[0].owners[0].nodeId, "cloud");
const {actions} = quality.plan(evaluation);
assert.deepEqual(actions.flatMap(a => a.dates).sort(), dates);
assert.deepEqual([...new Set(actions.flatMap(a => a.storeIds))], ["s18"]);
assert.equal(actions.flatMap(a => a.keys).length, 4);
quality.recordEvidence("cloud", [{ shopKey: storeIndex[17].shopKey, date: dates[0], evidence: {storeId:"s18", templateVersion:4, site:"ID", values:{}} }]);
assert.deepEqual(quality.repairDates(storeIndex[17].shopKey, dates, [...metrics, { ...metrics[0], shopKey: storeIndex[17].shopKey, date: dates[0] }]), dates.slice(1));
const command = { id:"test", repairKeys: actions.flatMap(a => a.keys.map(k => ({ ...k, storeId:"s18" }))) };
const run = {dates: dates.slice(1), stores:[{storeId:"s18", status:"failed", failureCategory:"deferred"}]};
quality.confirmAttempt("cloud", command, run);
const count = (date = dates[1]) => quality.evaluate({storeIndex,metrics}).rows.find(r=>r.shopKey===storeIndex[17].shopKey).cells[date].attempts;
assert.equal(count(), 0);
run.stores[0].failureCategory = "browser_session";
quality.confirmAttempt("cloud", command, run);
quality.confirmAttempt("cloud", command, run);
assert.equal(count(), 1);
assert.equal(count(dates[0]), 0, "a date removed by preflight must not consume a retry");
const node = {lastSeenAt:iso(), status:{ stores:storeIndex.slice(0,18), health:{ bridge:"ok" } }};
const snapshot = {lastEvaluation:evaluation, lastCycle:{ at:iso() }};
let state = advance({}, assess(node, snapshot, now), now);
assert.equal(state.coverage.complete,18);
assert.equal(state.coverage.history,4);
assert.equal(state.queue.length,1);
await deliver(state, async () => { throw Error(); }, now, () => {});
assert.equal(state.events[0].ok,false);
now += 180000;
advance(state, assess(node, snapshot, now), now);
advance(state, assess(node, snapshot, now), now);
assert.deepEqual(state.queue.map(i=>i.key),["daily","node"]);
await deliver(state,async()=>{},now,()=>{});
now += 1800000;
advance(state, assess(node,snapshot,now),now);
assert.equal(state.queue.at(-1).kind,"reminder");
node.lastSeenAt = iso();
node.status.currentRun = { progressedAt:new Date(now-11*60000).toISOString(), phase:"order_report" };
advance(state, assess(node,snapshot,now),now);
assert.ok(state.open.stall);
assert.ok(!state.open.node);
assert.ok(state.queue.some(i=>i.kind==="recovered"));
Object.assign(node.status.currentRun,{phase:"rate_limit",waitUntil:new Date(now+3600000).toISOString()});
assert.ok(!assess(node,snapshot,now).issues.stall);
node.status.currentRun.waitUntil = new Date(now-30000).toISOString();
assert.ok(!assess(node,snapshot,now).issues.stall, "give the client a heartbeat to resume after cooldown");
node.status.currentRun.waitUntil = new Date(now-610000).toISOString();
assert.ok(assess(node,snapshot,now).issues.stall);
node.status.health.bridge = "down";
assert.ok(assess(node,snapshot,now).issues.bridge);
const center = createCollectorCenter({ now:()=>now });
const paired = center.pairNode({ hostname:"mock",name:"mock" });
const beat = () => center.heartbeat(paired.node.id, { running:true, currentRun: {id:"r",progress:"same",sequence:1} });
beat();
const at = center.getNode(paired.node.id).currentRun.progressedAt;
now += 60_000;
beat();
assert.equal(center.getNode(paired.node.id).currentRun.progressedAt,at);
console.log("PASS: stale aliases 72 -> 4, coverage, receipts, cooldown, dedup, delivery retry and recovery");

assert.equal(applyNotificationPolicy(state, {notify:false,robotId:"configured",robotName:"demo"},now),false);
assert.equal(state.queue.length,0);
assert.equal(state.events[0].muted, true);
assert.equal(applyNotificationPolicy(state, {notify:true}, now), false);
assert.equal(applyNotificationPolicy(state, {notify:true,robotId:"demo",robotName:"test"}, now),true);
assert.equal(state.queue.length,0,"muted events never replay");

// Yesterday and up to six prior days share one official export. Warnings
// must not starve missing days. Foreign windows do not block other stores.
{
  let clock = Date.parse("2026-12-17T11:00:00Z");
  const q = createCollectorQuality({ primaryNodeId:"cloud", now:()=>clock });
  const stores = ["first","second","third"].map((id,i)=>({ ...storeIndex[i],storeId:id,shopKey:"shop-"+id,managed:true }));
  for (const st of stores) q.recordEvidence("cloud",[{shopKey:st.shopKey,date:"2026-11-16",evidence:{storeId:st.storeId,templateVersion:4}}]);
  const evaluate=()=>q.evaluate({storeIndex:stores,metrics:[]});
  let e=evaluate();
  const a=e.rows.find(r=>r.shopKey==="shop-first");
  a.cells["2026-12-16"]={status:"warning",issues:[{code:"anomaly"}]};
  let result=q.plan(e);
  assert.ok(result.actions[0].storeIds[0]!=="first");
  assert.equal(result.actions.length,3);
  const batch=result.actions.find(x=>x.storeIds[0]==="second");
  assert.equal(batch.dates.length,7);
  assert.equal(batch.dates.at(-1),"2026-12-16");
  q.confirmAttempt("cloud",{id:"open",repairKeys:batch.keys.map(k=>({...k,storeId:"second"}))},
    {dates:batch.dates,stores:[{storeId:"second",status:"skipped",failureCategory:"preopened"}]});
  assert.equal(q.plan(e).actions.length,2);
  clock+=31*60000;
  assert.equal(q.plan(e).actions.length,3);
  const openFailure = {dates:batch.dates,stores:[{storeId:"second",status:"failed",stage:"window_open",failureCategory:"bridge"}]};
  const repair = {id:"offline",repairKeys:batch.keys.map(k=>({...k,storeId:"second"}))};
  q.confirmAttempt("cloud",repair,{...openFailure,nodeFailure:{stage:"bridge_preflight"}});
  assert.equal(q.plan(evaluate()).actions.length,3);
  q.confirmAttempt("cloud",repair,openFailure);
  assert.deepEqual(q.plan(evaluate()).actions.flatMap(a => a.storeIds).sort(),["first","third"]);
  assert.equal(evaluate().rows.find(r=>r.shopKey==="shop-second").cells["2026-12-16"].attempts,0);
  clock+=30*60000;
  assert.equal(q.plan(evaluate()).actions.length,3);
  const readyFailure = {dates:batch.dates, nodeFailure:{stage:"page_ready",failureCategory:"bridge"},
    stores:[{storeId:"second",status:"failed",stage:"page_ready",failureCategory:"bridge"}]};
  q.confirmAttempt("cloud",{...repair,id:"lost-page"},readyFailure);
  clock+=29*60000;
  assert.deepEqual(q.plan(evaluate()).actions.flatMap(a => a.storeIds).sort(),["first","third"]);
  assert.equal(evaluate().rows.find(r=>r.shopKey==="shop-second").cells["2026-12-16"].attempts,0);
  clock+=60000;
  assert.equal(q.plan(evaluate()).actions.length,3);
  Object.assign(stores[1],{failureCategory:"login",lastMessage:"等待登录",lastStatus:"failed"});
  Object.assign(stores[2],{failureCategory:"manual_verification",lastStatus:"failed"});
  assert.equal(q.plan(evaluate()).actions.length,2);
  q.confirmAttempt("cloud",{id:"login",repairKeys:batch.keys.map(k=>({...k,storeId:"second"}))},
    {dates:batch.dates,stores:[{storeId:"second",status:"failed",failureCategory:"login"}]});
  assert.equal(q.plan(evaluate()).actions.length,1);
  clock+=86400000;
  assert.ok(evaluate().rows.find(r=>r.shopKey==="shop-first").dates.includes("2026-11-16"));
  stores[0].storeId="replacement";
  assert.ok(!evaluate().rows.find(r=>r.shopKey==="shop-first").dates.includes("2026-11-16"));
}
console.log("PASS: daily priority, 7-day coalescing, window cooldown, one login retry and date retention");

// A previous Shopee template can have a matching seller page and still be
// missing cancellations. Both the planner and preflight must see that gap.
{
  const q = createCollectorQuality({ primaryNodeId: "cloud", now: () => Date.parse("2026-12-17T11:00:00Z") });
  const shop = { ...storeIndex[0], managed: true };
  const { shopKey, storeId } = shop;
  const date = "2026-12-16";
  const old = { ...metrics[0], date, cancelledOrderCount: null };
  q.recordEvidence("cloud", [{ shopKey, date, evidence: {
    storeId, templateVersion: 3, pageCheck: { date, status: "match", fields: {} }
  } }]);
  const check = (metric, owner = shop) => q.evaluate({ storeIndex: [owner], metrics: [metric] });
  const e = check(old);
  const c = e.rows[0].cells[date];
  assert.equal(c.verified, true);
  assert.equal(c.status, "incomplete");
  assert.deepEqual(c.missingFields, ["cancelledOrderCount"]);
  const [action] = q.plan(e).actions;
  assert.equal(action.refresh, true, "enrich analytics without replacing official order payments");
  assert.deepEqual(action.dates, [date]);
  assert.deepEqual(q.repairDates(shopKey, [date], [old]), [date]);
  const complete = { ...old, cancelledOrderCount: 0 };
  assert.deepEqual(q.repairDates(shopKey, [date], [complete]), []);
  assert.equal(check(complete).rows[0].cells[date].status, "verified");
  assert.equal(check(old, { ...shop, nodeId: "office" }).rows[0].cells[date].status, "verified");
  assert.equal(check({ ...old, platform: "TikTok Shop" }, { ...shop, platform: "TikTok Shop" }).rows[0].cells[date].status, "verified");
}
console.log("PASS: legacy watched Shopee reports require all nine fields at planning and preflight");
