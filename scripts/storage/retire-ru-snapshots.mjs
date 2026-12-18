import { copyFileSync,readFileSync,renameSync,writeFileSync,constants,mkdirSync } from "node:fs";
import { resolve,join } from "node:path";
import { createHash } from "node:crypto";
import { retiredId,selfIds,businessJobs,withoutWarehouseRows } from "../../server/ru-warehouse-scope.js";

const [cacheArg,vaultArg,mode] = process.argv.slice(2);
if(!cacheArg || !vaultArg || !["check","stage","apply","revert"].includes(mode)) throw Error("Expected cache, protected archive and check/stage/apply/revert");
const cache=resolve(cacheArg),vault=resolve(vaultArg),manifest=join(vault,"manifest.json");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const excluded=new Set([retiredId]);
const mapping={
  "warehouse-connections.json":data=>{
    if(data.filter(w=>w.id===retiredId).length!==1 || !selfIds.every(id=>data.some(w=>w.id===id))) throw Error("Unexpected Russian warehouse list");
    return data.filter(w=>w.id!==retiredId);
  },
  "warehouse-sync.json":data=>withoutWarehouseRows(data,excluded,["inventory","products","results"]),
  "orders-sync.json":data=>({...withoutWarehouseRows(data,excluded,["orders","results"]),dataRevisionAt:new Date().toISOString()}),
  "order-sync-jobs.json":data=>{
    if(mode!=="check" && data.jobs.some(j=>["queued","running"].includes(j.status))) throw Error("Order job in progress");
    return businessJobs(data,excluded);
  },
  "stockup-sync.json":data=>withoutWarehouseRows(data,excluded,["orders","results","monthlyReceipts"]),
};
if(mode==="check" || mode==="stage"){
  const entries=[];
  if(mode==="stage") mkdirSync(vault,{mode:0o700});
  for(const [name,convert] of Object.entries(mapping)){
    const file=join(cache,name);
    const src=readFileSync(file), original=JSON.parse(src), result=convert(original);
    const out=Buffer.from(JSON.stringify(result));
    if(out.includes(retiredId)) throw Error("Retired warehouse still present in "+name);
    if(name==="orders-sync.json"){
      if(!original.orders.some(w=>w.warehouseId===retiredId))throw Error("No archived history");
      console.log("orders",original.orders.length,result.orders.length,original.orders.length-result.orders.length);
    }
    if(mode==="stage"){
      copyFileSync(file,join(vault,name),constants.COPYFILE_EXCL);
      if(hash(readFileSync(join(vault,name)))!==hash(src)) throw Error("Snapshot backup mismatch");
      writeFileSync(join(vault,name+".next"),out,{mode:0o600,flag:"wx"});
    }
    entries.push({name,before:hash(src),after:hash(out)});
  }
  if(mode==="stage")writeFileSync(manifest,JSON.stringify(entries),{mode:0o600,flag:"wx"});
}else{
  const entries=JSON.parse(readFileSync(manifest));
  if(entries.length!==Object.keys(mapping).length || entries.some(e=>!Object.hasOwn(mapping,e.name))) throw Error("Unexpected manifest");
  for(const {name,before,after} of entries){
    const live=hash(readFileSync(join(cache,name)));
    if(live!==before && (mode==="apply" || live!==after)) throw Error("Source changed since staging "+name);
  }
  for(const {name,before,after} of entries){
    const live=join(cache,name);
    const src=join(vault,name+(mode==="apply"?".next":""));
    if(hash(readFileSync(src))!==(mode==="apply"?after:before))throw Error("Staging file changed");
    const tmp=live+".scope-"+process.pid;
    copyFileSync(src,tmp,constants.COPYFILE_EXCL);
    renameSync(tmp,live);
  }
}
console.log("Snapshot scope",mode,"OK");
