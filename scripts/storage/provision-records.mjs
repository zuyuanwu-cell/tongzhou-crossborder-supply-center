// Run once as administrator on the existing PostgreSQL host. Do not print credentials.
import fs from "node:fs";
import {randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const dir="/etc/tz-supply-storage";
const file=dir+"/records.json";
function sql(db,query){
  return execFileSync("docker",["exec","-i","tongzhou-analytics-analytics-postgres-1","sh","-c",
    'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"',"--",db],
    {input:query,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
}
try{
  if(!fs.existsSync(file)){
    const config=JSON.parse(fs.readFileSync(dir+"/active.json","utf8"));
    const base=new URL(config.ledger);
    if(!["localhost","127.0.0.1"].includes(base.hostname))throw Error("local only");
    if(sql("postgres","SELECT 1 FROM pg_database WHERE datname='tz_records'; SELECT 1 FROM pg_roles WHERE rolname IN ('tz_records_owner','tz_records_runtime','tz_records_writer');"))throw Error("Already provisioned");
    const creds={};
    for(const [key,user] of Object.entries({records:"tz_records_runtime",writer:"tz_records_writer"})){
      base.username=user;base.password=randomBytes(32).toString("hex");base.pathname="/tz_records";creds[key]=base.href;
    }
    fs.writeFileSync(file,JSON.stringify(creds),{flag:"wx",mode:0o600});
    sql("postgres",`SET password_encryption='scram-sha-256';
      CREATE ROLE tz_records_owner NOLOGIN;
      CREATE ROLE tz_records_runtime LOGIN CONNECTION LIMIT 4 PASSWORD '${new URL(creds.records).password}';
      CREATE ROLE tz_records_writer LOGIN CONNECTION LIMIT 3 PASSWORD '${new URL(creds.writer).password}';
      CREATE DATABASE tz_records OWNER tz_records_owner;
      REVOKE ALL ON DATABASE tz_records FROM PUBLIC;
      GRANT CONNECT ON DATABASE tz_records TO tz_records_runtime,tz_records_writer;
      GRANT TEMPORARY ON DATABASE tz_records TO tz_records_writer;`);
  }
  sql("tz_records","SET ROLE tz_records_owner;\n"+fs.readFileSync(new URL("records.sql",import.meta.url),"utf8"));
  console.log("PROVISION_OK");
}catch(e){console.error("Provision failed, check existing roles and configuration",e.code||e.name);process.exitCode=1;}
