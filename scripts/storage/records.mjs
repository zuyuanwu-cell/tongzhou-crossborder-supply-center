import fs from "node:fs";
import {resolve,join} from "node:path";
import {setTimeout as wait} from "node:timers/promises";
import {capture,recordKey,recoverRecords} from "../../server/business-records.js";
import {forms,readSources,commitSource,localSource,hash} from "../../server/jdy-store.js";
import {connect} from "../../server/storage-postgres.js";
const mode=process.argv[2],root=resolve(process.env.CACHE_DIR||".cache");
const cfg=process.env.RECORDS_DIR||"/etc/tz-supply-storage";
const credentials=JSON.parse(fs.readFileSync(join(cfg,"records.json"),"utf8"));
const key=recordKey(fs.readFileSync(join(cfg,"seal.key")));
const source=mode==="seed"||mode==="read";
if(!["seed","read","verify","capture","watch","recover"].includes(mode))throw Error("Unknown mode");
const db=await connect(source?credentials.records:credentials.writer,"documents");
try{
  if(source){
    if(mode==="seed"){
      const docs=Object.fromEntries(Object.keys(forms).map(n=>[n,localSource(root,n)]));
      await commitSource(db,docs,true);
    }
    const all=await readSources(db);
    for(const [name,value] of Object.entries(all)){
      if(mode==="seed" && hash(JSON.stringify(value))!==hash(JSON.stringify(localSource(root,name))))throw Error("Source changed "+name);
      console.log(name,value.syncedAt,forms[name].map(n=>Object.keys(value[n]).length).join(","));
    }
  }else if(mode==="recover"||mode==="verify"){
    if(mode==="recover"&&!process.argv[3])throw Error("Provide a new, isolated restore directory");
    const n=await recoverRecords(db,key,mode==="recover"?resolve(process.argv[3]):null);
    if(!n)throw Error("No documents found");
    console.log("VERIFIED_DOCUMENTS",n);
  }else{
    if(!(await db.query("SELECT pg_try_advisory_lock(171997, 12) AS held")).rows[0].held)throw Error("Another document writer is running");
    do{
      try {
        const r=await capture(db,root,key,{verify:mode==="capture"});
        if(mode!=="watch"||r.changed)console.log(new Date().toISOString(),JSON.stringify(r));
      }catch(e){
        await db.query("INSERT INTO record_checks(name,last_error,failures) VALUES('capture',now(),1) ON CONFLICT(name) DO UPDATE SET last_error=now(),failures=record_checks.failures+1").catch(()=>{});
        if(mode!=="watch"||db.lost)throw e;
        console.error("capture incomplete",e.code||e.name);
      }
      if(mode==="watch")await wait(20000);
    }while(mode==="watch");
  }
}finally{await db.end();}
