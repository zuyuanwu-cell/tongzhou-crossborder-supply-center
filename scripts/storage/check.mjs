// Independent of the API event loop. No outbound notifications.
import { execFileSync } from "node:child_process";
import { statSync, readdirSync, existsSync, writeFileSync, renameSync, appendFileSync, readFileSync } from "node:fs";
const now=Date.now();
const cache="/www/wwwroot/gyl.tongzhoukuajing.com/.cache";
const dir="/var/lib/tz-supply-storage";
const result={checkedAt:new Date().toISOString(),alerts:[]};
const alert=note=>result.alerts.push(note);
const cmd=(file,args)=>execFileSync(file,args,{encoding:"utf8",timeout:12000,stdio:["ignore","pipe","pipe"]}).trim();
function age(p) { return existsSync(p) ? Math.round((now-statSync(p).mtimeMs)/1000) : null; }
for (const [key,path,label] of [["system","/","系统盘"],["backup","/data","备份盘"]]) {
  try {
    if (key==="backup") cmd("mountpoint",["-q",path]);
    const f=cmd("df",["-Pk",path]).split("\n").pop().split(/\s+/);
    const freeGiB=Number((Number(f[3])/1048576).toFixed(1)), used=Number(f[4].slice(0,-1));
    result[key]={freeGiB,used};
    if (freeGiB<4 || used>=92) alert(`香港${label}余量 ${freeGiB} GB，已使用 ${used}%`);
  } catch { alert("香港"+label+"状态读取失败"); }
}
try {
  const enabled=JSON.parse(readFileSync("/etc/tz-supply-storage/active.json","utf8"));
  if (enabled.records) {
    const status=JSON.parse(cmd("docker",["exec","tongzhou-analytics-analytics-postgres-1","sh","-c",
      'exec psql -XqAt -U "$POSTGRES_USER" -d tz_records -c "$1"',"--",
      "SELECT json_build_object('age',extract(epoch from now()-last_ok)::int,'documents',file_count,'errors',failures,'sources',(select count(*) from jdy_versions where current_version),'failedSources',(select count(*) from jdy_failures)) FROM record_checks WHERE name='capture'"]));
    result.records=status;
    if(status.age===null||status.age>120||status.errors||!status.documents)alert("业务文件入库异常，请核对上次成功时间");
    if(status.sources!==7||status.failedSources)alert("简道云数据未完整更新，正在使用上次成功版本");
  } else if(existsSync(cache+"/.records-active"))alert("业务数据库配置缺失");
  const keys=["hermes","ledger","chain","bridge","performance","daily","audit"].filter(k=>enabled[k]);
  const sql=`SELECT json_build_object('connections',count(*) FILTER(WHERE backend_type='client backend'),
    'capacity',current_setting('max_connections')::int,
    'slow',count(*) FILTER(WHERE state='active' AND now()-query_start>interval '30 seconds' AND datname IN ('tz_hermes','tz_ledger','tz_chain','tz_audit','tz_bridge','tz_performance','tz_daily','tongzhou_analytics') AND backend_type='client backend' AND application_name NOT IN ('pg_dump','pg_restore')),
    'blocked',count(*) FILTER(WHERE wait_event_type='Lock' AND now()-query_start>interval '10 seconds'),
    'writers',count(DISTINCT datname) FILTER(WHERE datname IN (${keys.map(k=>"'tz_"+k+"'").join(',')}) AND application_name='supply-' || substr(datname,4)))
    FROM pg_stat_activity`;
  const pg=result.postgres=JSON.parse(cmd("docker",["exec","tongzhou-analytics-analytics-postgres-1","sh","-c",
    'exec psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"',"--",sql]));
  if (pg.connections>=pg.capacity*0.8) alert("PostgreSQL 连接使用量已达 80%");
  if (pg.slow || pg.blocked) alert(`PostgreSQL 长查询 ${pg.slow} 条，锁等待 ${pg.blocked} 条`);
  if (existsSync("/etc/tz-supply-storage/active.json") && pg.writers<keys.length) alert("业务数据库连接不完整");
} catch { alert("香港 PostgreSQL 连接检查失败"); }
for (const [name,label] of [["local","本地"],["offsite","广州异地"]]) {
  const seconds=age("/data/tongzhou-backup/tongzhou-supply/pg-nightly/"+name+"-ok");
  result[name+"AgeSeconds"]=seconds;
  if (seconds===null || seconds>32*3600) alert(label+"备份尚无记录或已超过 32 小时");
}
for (const name of ["hermes-integration","inventory-ledger","business-chain","audit","collaboration-bridge","performance-analytics","shop-daily-report"]) {
  const path=cache+"/"+name+".sqlite.pg-log";
  if (!existsSync(path)) continue;
  try {
    const files=readdirSync(path).filter(n=>n.endsWith(".json")).sort();
    if (files.length && age(path+"/"+files[0])>120) alert(name+" 增量记录等待入库超过 2 分钟");
  } catch { alert(name+" 增量目录读取异常"); }
}
try { cmd("curl",["-fsS","--max-time","10","http://127.0.0.1:8787/api/health"]); }
catch { alert("香港中台健康检查超时或失败"); }
const file=dir+"/health.json";
let last=[];
try { last=JSON.parse(readFileSync(file)).alerts; } catch {}
writeFileSync(file+".tmp",JSON.stringify(result),{mode:0o600});
renameSync(file+".tmp",file);
if (JSON.stringify(last)!==JSON.stringify(result.alerts)) appendFileSync(dir+"/events.jsonl",JSON.stringify(result)+"\n",{mode:0o600});
console.log(JSON.stringify(result));
