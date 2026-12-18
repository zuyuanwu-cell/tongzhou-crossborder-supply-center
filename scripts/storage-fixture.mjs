import { mkdirSync, writeFileSync } from "node:fs";
import init from "sql.js";
import { storeSchemas } from "../server/storage-schemas.js";
import { join } from "node:path";
const root=process.argv[2];
mkdirSync(root,{recursive:true});
const SQL = await init();
for (const [key,s] of Object.entries(storeSchemas)) {
  const d=new SQL.Database();
  d.run(s.sql);
  if (key==="hermes") {
    d.run("INSERT INTO agent_exception_cases (id,rule_code,resource_type,resource_id,fingerprint,title,summary,severity,status,evidence_hash,first_seen_at,last_seen_at,created_at,updated_at) VALUES ('a','a','a','a','a','中文','s','high','open','hash','a','a','a','a')");
    d.run("INSERT INTO agent_case_events (id,case_id,event_type,created_at) VALUES ('old','a','test','a')");
  }
  if (key==="ledger") d.run("INSERT INTO warehouse_orders VALUES ('k','w','s','2026',0.500123456789,NULL,NULL,'{}','a')");
  if (key==="chain") d.run("INSERT INTO bc_sync_state(form_key,source_form_id,label,status,updated_at) VALUES ('a','b','c','d','e')");
  writeFileSync(join(root,key+".sqlite"),d.export());
  d.close();
}
