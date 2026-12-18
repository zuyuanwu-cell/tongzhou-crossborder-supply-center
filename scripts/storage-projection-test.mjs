import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { initHermesIntegrationStore } from "../server/hermes-integration-db.js";
import { initBusinessChainStore } from "../server/business-chain-db.js";
import { initInventoryLedgerStore } from "../server/inventory-ledger-db.js";
import { drainStores, storageStatus } from "../server/storage-projection.js";
import { buildExceptionObservations } from "../server/agent-exception-rules.js";
function inventorySnapshot(updatedAt,availableQty) {
  return buildExceptionObservations({inventoryRisk:{updatedAt,items:[{id:"sku",status:"stockout",availableQty}]}}).observations[0];
}
const before=inventorySnapshot("2026-12-17",0), later=inventorySnapshot("2026-12-18",0);
assert.notEqual(before.evidence[0].updatedAt,later.evidence[0].updatedAt);
assert.equal(before.evidenceHash,later.evidenceHash);
assert.notEqual(before.evidenceHash,inventorySnapshot("2026-12-18",1).evidenceHash);
const issue=(evaluatedAt,message)=>buildExceptionObservations({
  shopDataQuality:{evaluatedAt,manual:[{code:"shopee_login",storeKey:"s",dates:["2026-12-15"],message}]}
}).observations[0].evidenceHash;
assert.equal(issue("2026-12-15","invalid"),issue("2026-12-16","invalid"));
assert.notEqual(issue("2026-12-15","invalid"),issue("2026-12-16","expired"));
const root=process.argv[2];
const path=k=>join(root,k+".sqlite");
const cfg=process.env.SUPPLY_STORAGE_CONFIG=join(root,"local.json");
const urls=Object.values(JSON.parse(readFileSync(cfg)));
if (!urls.every(url=>new URL(url).hostname==="127.0.0.1" && /^\/tz_(hermes|chain|ledger)$/.test(new URL(url).pathname))) throw Error("Use isolated local test databases");
if (process.argv[3]==="crash") {
  const h=await initHermesIntegrationStore(path("hermes"));
  h.setState("crash","durable");
  process.exit(0);
}
const child=spawnSync(process.execPath,[process.argv[1],root,"crash"],{stdio:"inherit"});
assert.equal(child.status,0);
assert.equal(readdirSync(path("hermes")+".pg-log").filter(f=>f.endsWith(".json")).length,1);
const h=await initHermesIntegrationStore(path("hermes"));
assert.equal(h.getState("crash"),"durable");
assert.equal((await h.listCaseEvents("a"))[0].id,"old");
h.recordCaseEvent("a","next",{value:"复核"});
assert.equal((await h.listCaseEvents("a")).length,2);
const c=h.createConversation({userId:"u"});
h.addMessage({conversationId:c.id,userId:"u",role:"user",content:"你好"});
assert.equal(h.consumeNonce("n",Date.now()+60000),true);
assert.equal(h.consumeNonce("n",Date.now()+60000),false);
const b=await initBusinessChainStore(path("chain"));
b.markSyncStarted("a",{label:"new",entryId:"b"});
assert.throws(()=>b.transaction(()=>{ b.run("DELETE FROM bc_sync_state"); throw Error("abort"); }));
const l=await initInventoryLedgerStore(path("ledger"));
l.replaceAllOrders([{warehouseId:"w",sku:"sku",shippedAt:"2026-11-15",quantity:2}]);
l.upsertDailyLedger([{bizDate:"2026-10-08",timezone:"Shanghai",warehouseId:"w",sku:"S",unitCostCny:0.5}]);
await drainStores();
assert.ok(storageStatus().every(s=>!s.pending && !s.failed));
await Promise.all([h.close(),b.close(),l.close()]);
const h2=await initHermesIntegrationStore(path("hermes"));
assert.equal(h2.listMessages(c.id,"u")[0].content,"你好");
assert.equal((await h2.listCaseEvents("a")).length,2);
await h2.close();
const b2=await initBusinessChainStore(path("chain"));
assert.equal(b2.syncStates()[0].status,"running");
await b2.close();
const l2=await initInventoryLedgerStore(path("ledger"));
assert.equal(l2.listOrders().length,1);
assert.equal(l2.listDailyLedger().length,1);
await l2.close();
delete process.env.SUPPLY_STORAGE_CONFIG;
await assert.rejects(()=>initHermesIntegrationStore(path("hermes")),/stale/);
assert.ok(existsSync(path("hermes")));
console.log("PG projection, replay after immediate exit, rollback, event history, restart and stale fallback tests passed");
