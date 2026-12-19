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
export async function queueSelf(db,ids,months,day=null){
  await db.query(`INSERT INTO ru_ops.self_sync AS s(warehouse,month)
    SELECT w,m FROM unnest($1::text[]) w CROSS JOIN unnest($2::text[]) m
    ON CONFLICT(warehouse,month) DO UPDATE SET state='pending',message='',queued_at=now(),run_id=NULL
    WHERE s.state NOT IN ('pending','running') AND ($3::date IS NULL OR
      (s.queued_at AT TIME ZONE 'Asia/Shanghai')::date < $3::date)`,[ids,months,day]);
}

// Opening a month must never restart an existing job or overwrite a previous result.
export async function queueMissingSelf(db,ids,month){
  return db.query(`INSERT INTO ru_ops.self_sync(warehouse,month)
    SELECT w,$2 FROM unnest($1::text[]) w
    WHERE NOT EXISTS (SELECT FROM ru_ops.sheets d WHERE d.warehouse=w AND d.month=$2)
    ON CONFLICT(warehouse,month) DO NOTHING`,[ids,month]);
}

export function createCustomerSync(pool,yun,vault,syncSelf=false) {
  const workers=new Map();
  async function daily(now) {
    const local=new Date(+now+8*3600000);
    if(local.getUTCHours()<5)return;
    const day=local.toISOString().slice(0,10);
    const months=[day.slice(0,7)];
    if(local.getUTCDate()<=3)months.push(new Date(Date.parse(months[0]+"-01")-86400000).toISOString().slice(0,7));
    if(syncSelf)await queueSelf(pool,yun.selfIds(),months,day);
    await pool.query(`INSERT INTO ru_ops.monthly_sync AS s(customer,month)
      SELECT b.customer,m FROM ru_ops.bindings b CROSS JOIN unnest($1::text[]) m
      WHERE b.sealed IS NOT NULL AND b.starts<=m
        AND NOT EXISTS(SELECT FROM ru_ops.changes c WHERE c.customer=b.customer AND kind='stop')
      ON CONFLICT(customer,month) DO UPDATE SET state='pending',message='',queued_at=now(),run_id=NULL
        WHERE s.state NOT IN ('pending','running') AND (s.queued_at AT TIME ZONE 'Asia/Shanghai')::date < $2::date`,[months,day]);
  }
  async function drain(warehouseId) {
    const self=Boolean(warehouseId);
    for(;;){
      const run=randomUUID();
      const {rows:[row]}=await pool.query(self?`WITH next AS (
        SELECT warehouse,month FROM ru_ops.self_sync
        WHERE warehouse=$2 AND (state='pending' OR
          (state='running' AND coalesce(heartbeat_at,started_at)<now()-interval '30 minutes'))
        ORDER BY queued_at,month DESC LIMIT 1 FOR UPDATE SKIP LOCKED
      ) UPDATE ru_ops.self_sync s SET state='running',started_at=now(),heartbeat_at=now(),message='',run_id=$1 FROM next n
        WHERE s.warehouse=n.warehouse AND s.month=n.month RETURNING s.warehouse AS "warehouseId",s.month`:`WITH next AS (
        SELECT s.customer,s.month FROM ru_ops.monthly_sync s JOIN ru_ops.bindings b USING(customer)
        WHERE b.sealed IS NOT NULL AND (s.state='pending' OR (s.state='running' AND s.started_at<now()-interval '30 minutes'))
        ORDER BY s.month DESC,s.queued_at LIMIT 1 FOR UPDATE OF s SKIP LOCKED
      ) UPDATE ru_ops.monthly_sync s SET state='running',started_at=now(),run_id=$1
        FROM next n,ru_ops.bindings b WHERE s.customer=n.customer AND s.month=n.month AND b.customer=s.customer
        RETURNING s.customer,s.month,b.origin,b.company,b.warehouse,b.sealed`,self?[run,warehouseId]:[run]);
      if(!row)return;
      let sheet=null,message="";
      try {
        const progress=async(text,rent)=>{
          const result=await pool.query(`UPDATE ru_ops.self_sync SET message=$4,heartbeat_at=now(),
            interim_rent=coalesce($5::jsonb,interim_rent)
            WHERE warehouse=$1 AND month=$2 AND run_id=$3 AND state='running'`,
            [warehouseId,row.month,run,text,rent??null]);
          if(!result.rowCount)throw new CustomerWmsError("取数任务已变更。");
        };
        sheet=await yun.sheet(row,self?null:vault.open(row),self?progress:undefined);
      } catch(error) {
        message=error instanceof CustomerWmsError?error.message:"仓库统计失败，请检查授权后重新统计。";
      }
      // Unbind, replacement, stop and requeue invalidate any late response.
      const id=self?row.warehouseId:row.customer;
      const db=await pool.connect();
      try{
        await db.query("BEGIN");
        const updated=await db.query(self?`UPDATE ru_ops.self_sync SET state=CASE WHEN $2::integer IS NULL THEN 'error' ELSE 'ok' END,
          message=$3,run_id=NULL,interim_rent=CASE WHEN $2 IS NULL OR $6 THEN interim_rent ELSE NULL END
          WHERE warehouse=$4 AND month=$5 AND run_id=$1`:
          `UPDATE ru_ops.monthly_sync SET state=CASE WHEN $2::integer IS NULL THEN 'error' ELSE 'ok' END,
            orders=coalesce($2,orders),synced_at=CASE WHEN $2 IS NULL THEN synced_at ELSE now() END,message=$3,run_id=NULL
            WHERE customer=$4 AND month=$5 AND run_id=$1`,[run,sheet?.summary.count??null,message,id,row.month,
              ...(self?[Boolean(sheet?.summary.rentError)]:[])]);
        if(sheet && updated.rowCount){
          await db.query(`INSERT INTO ru_ops.sheets AS d(warehouse,month,summary,shipments) VALUES($1,$2,$3,$4)
            ON CONFLICT(warehouse,month) DO UPDATE SET shipments=EXCLUDED.shipments,updated_at=now(),
              summary=CASE WHEN EXCLUDED.summary ? 'rentError' AND d.summary ? 'rent'
                THEN EXCLUDED.summary || jsonb_build_object('rent',d.summary->'rent') ELSE EXCLUDED.summary END`,
            [id,row.month,JSON.stringify(sheet.summary),JSON.stringify(sheet.shipments)]);
        }
        await db.query("COMMIT");
      }catch(e){await db.query("ROLLBACK").catch(()=>{});throw e;}
      finally{db.release();}
    }
  }
  // Separate accounts can progress independently. Serialize months within each account.
  return async (now=new Date())=>{
    if(!pool)return;
    await daily(now);
    const keys=[null,...(syncSelf?new Set(yun.selfIds()):[])];
    await Promise.all(keys.map(key=>{
      if(!workers.has(key))workers.set(key,drain(key).finally(()=>workers.delete(key)));
      return workers.get(key);
    }));
  };
}
