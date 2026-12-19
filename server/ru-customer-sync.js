import { randomUUID } from "node:crypto";
import { CustomerWmsError } from "./ru-customer-yun.js";

const queue = `INSERT INTO ru_ops.monthly_sync(customer,month)
  SELECT $1,to_char(m,'YYYY-MM') FROM generate_series(($2||'-01')::date,($3||'-01')::date,'1 month') m
  ON CONFLICT(customer,month) DO UPDATE SET state='pending',message='',queued_at=now(),run_id=NULL`;

export async function bindCustomer(db, id, month, until, verified, vault) {
  const {origin,company,warehouse}=verified.info;
  const sealed=vault.seal({customer:id,origin,company,warehouse},verified.credentials);
  const binding=await db.query(`INSERT INTO ru_ops.bindings AS b(customer,origin,company,warehouse,starts,sealed)
    VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT(customer) DO UPDATE SET sealed=EXCLUDED.sealed,changed_at=now()
    WHERE (b.origin,b.company,b.warehouse)=(EXCLUDED.origin,EXCLUDED.company,EXCLUDED.warehouse)
    RETURNING starts`,[id,origin,company,warehouse,month,sealed]);
  if(!binding.rowCount)throw new CustomerWmsError("不能把历史月结转给其他账号或仓库，请另建客户仓。");
  if(binding.rows[0].starts!==month)throw new CustomerWmsError("已有授权不能更改起算月份，请刷新后重试。");
  await db.query(queue,[id,month,until]);
}

export async function unbindCustomer(db,id) {
  const result=await db.query("UPDATE ru_ops.bindings SET sealed=NULL,changed_at=now() WHERE customer=$1 AND sealed IS NOT NULL",[id]);
  await db.query(`UPDATE ru_ops.monthly_sync SET state='cancelled',message='',run_id=NULL
    WHERE customer=$1 AND state IN ('pending','running')`,[id]);
  return result.rowCount;
}

export async function recountCustomer(db,id,month) {
  const active=await db.query("SELECT 1 FROM ru_ops.bindings WHERE customer=$1 AND sealed IS NOT NULL AND starts<=$2",[id,month]);
  if(!active.rowCount)throw new CustomerWmsError("所选月份没有可用的客户仓授权。");
  await db.query(queue,[id,month,month]);
}

// The database queue survives restarts. Network requests never hold a database transaction.
export function createCustomerSync(pool,yun,vault) {
  let running;
  async function daily(now) {
    const local=new Date(+now+8*3600000);
    if(local.getUTCHours()<5)return;
    const day=local.toISOString().slice(0,10);
    const months=[day.slice(0,7)];
    if(local.getUTCDate()<=3)months.push(new Date(Date.parse(months[0]+"-01")-86400000).toISOString().slice(0,7));
    await pool.query(`INSERT INTO ru_ops.monthly_sync AS s(customer,month)
      SELECT b.customer,m FROM ru_ops.bindings b CROSS JOIN unnest($1::text[]) m
      WHERE b.sealed IS NOT NULL AND b.starts<=m
        AND NOT EXISTS(SELECT FROM ru_ops.changes c WHERE c.customer=b.customer AND kind='stop')
      ON CONFLICT(customer,month) DO UPDATE SET state='pending',message='',queued_at=now(),run_id=NULL
        WHERE s.state NOT IN ('pending','running') AND (s.queued_at AT TIME ZONE 'Asia/Shanghai')::date < $2::date`,[months,day]);
  }
  async function drain(now) {
    if(!pool)return;
    await daily(now);
    for(;;){
      const run=randomUUID();
      const {rows:[row]}=await pool.query(`WITH next AS (
        SELECT s.customer,s.month FROM ru_ops.monthly_sync s JOIN ru_ops.bindings b USING(customer)
        WHERE b.sealed IS NOT NULL AND (s.state='pending' OR (s.state='running' AND s.started_at<now()-interval '30 minutes'))
        ORDER BY s.queued_at,s.month DESC LIMIT 1 FOR UPDATE OF s SKIP LOCKED
      ) UPDATE ru_ops.monthly_sync s SET state='running',started_at=now(),run_id=$1
        FROM next n,ru_ops.bindings b WHERE s.customer=n.customer AND s.month=n.month AND b.customer=s.customer
        RETURNING s.customer,s.month,b.origin,b.company,b.warehouse,b.sealed`,[run]);
      if(!row)return;
      let orders=null,message="";
      try {
        orders=await yun.count(row,vault.open(row));
      } catch(error) {
        message=error instanceof CustomerWmsError?error.message:"客户仓统计失败，请检查授权后重新统计。";
      }
      // Unbind, replacement, stop and requeue invalidate any late response.
      await pool.query(`UPDATE ru_ops.monthly_sync SET state=CASE WHEN $2::integer IS NULL THEN 'error' ELSE 'ok' END,
        orders=coalesce($2,orders),synced_at=CASE WHEN $2 IS NULL THEN synced_at ELSE now() END,message=$3,run_id=NULL
        WHERE customer=$4 AND month=$5 AND run_id=$1`,[run,orders,message,row.customer,row.month]);
    }
  }
  return (now=new Date())=>{
    running ||= drain(now).finally(()=>{running=null;});
    return running;
  };
}
