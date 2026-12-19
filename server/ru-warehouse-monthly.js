import pg from "pg";
import { randomUUID } from "node:crypto";
import { selfIds } from "./ru-warehouse-scope.js";
import { hasPermission, normalizeDataScopes } from "./access-control.js";
import { createCustomerYun, customerVault } from "./ru-customer-yun.js";
import { bindCustomer, unbindCustomer, recountCustomer, createCustomerSync, queueSelf, queueMissingSelf } from "./ru-customer-sync.js";
import { loadDetails, nextMonth } from "./ru-monthly-sheet.js";

function requireValue(condition, message, statusCode = 400) {
  if (!condition) throw Object.assign(Error(message), { statusCode });
}
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);
const validMonth = value => typeof value === "string" && /^20\d\d-(0[1-9]|1[012])$/.test(value) && value <= today().slice(0,7);
const actions = { ensureSelf:"补取自营仓月结费用",rename:"修改客户仓名称",self:"重新核对自营仓",add:"登记俄罗斯客户仓", orders:"登记客户仓出库单量", paid:"确认仓储费收款", unpaid:"登记仓储费未结", stop:"停用客户仓",
  test:"测试客户仓连接",bind:"授权俄罗斯客户仓",unbind:"解除客户仓授权",recount:"重新统计客户仓",automatic:"恢复自动单量" };
const permission = auth => {
  const scopes = normalizeDataScopes(auth?.user?.dataScopes);
  requireValue(auth?.user?.id && ["admin","direct"].includes(auth.role) &&
    !scopes.skus.length && !scopes.warehouseIds.length && !scopes.countries.length &&
    hasPermission(auth, "ru_monthly"), "需要俄罗斯仓月结权限和完整数据范围。", 403);
  return { manage:hasPermission(auth,"ru_monthly_manage"), finance:hasPermission(auth,"ru_monthly_receive"),
    authorize:auth.role==="admin" && auth.user.role==="admin" };
};
const currentRows = `
SELECT c.id,c.name,c.starts,
  (SELECT month FROM ru_ops.changes WHERE customer=c.id AND kind='stop') AS stops,
  (SELECT max(version) FROM ru_ops.changes WHERE customer=c.id)::text AS revision,
  manual.orders AS "manualOrders", manual.evidence AS reason, manual.actor AS "manualActor", manual.recorded_at AS "manualAt",
  b.sealed IS NOT NULL AS bound,b.starts AS "syncStarts",b.origin,b.company,b.warehouse,
  s.orders AS "autoOrders",s.state,s.message,s.synced_at AS "syncedAt",
  p.kind AS payment, p.received_on::text AS received, p.evidence, p.actor, p.recorded_at AS confirmed
FROM ru_ops.customers c
LEFT JOIN ru_ops.bindings b ON b.customer=c.id
LEFT JOIN ru_ops.monthly_sync s ON s.customer=c.id AND s.month=$1
LEFT JOIN LATERAL (
  SELECT * FROM ru_ops.changes WHERE customer=c.id AND month=$1 AND kind IN ('orders','automatic')
  ORDER BY version DESC LIMIT 1
) manual ON true LEFT JOIN LATERAL (
  SELECT * FROM ru_ops.changes WHERE customer=c.id AND month=$1 AND kind IN ('paid','unpaid')
  ORDER BY version DESC LIMIT 1
) p ON true WHERE c.starts <= $1 ORDER BY c.name`;

export function createRuMonthly(url,options={}) {
  const pool = url && new pg.Pool({ connectionString:url, max:2, idleTimeoutMillis:20000,
    connectionTimeoutMillis:5000, statement_timeout:12000, application_name:"supply-ru-monthly" });
  pool?.on("error", () => console.warn("[ru-monthly] idle connection lost"));
  const yun=createCustomerYun(options);
  const vault=customerVault(options.secret);
  const sync=createCustomerSync(pool,yun,vault,options.syncSelf);
  async function read(auth, month,params=null) {
    const permissions = permission(auth);
    requireValue(validMonth(month), "请选择有效的当月或历史月份。");
    requireValue(pool,"俄罗斯仓月结数据库未启用。",503);
    const db = await pool.connect();
    try {
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const {rows} = await db.query(currentRows,[month]);
      const sheets=new Map((await db.query(`SELECT warehouse,summary,updated_at FROM ru_ops.sheets WHERE month=$1`,[month])).rows.map(r=>[r.warehouse,r]));
      const jobs=(await db.query("SELECT warehouse,state,message,interim_rent FROM ru_ops.self_sync WHERE month=$1",[month])).rows;
      const customers = rows.filter(r=>!r.stops || month<r.stops).map(r=>({
        ...r, revision:r.revision || "0", payment:r.payment || "unknown",
        summary:sheets.get(r.id)?.summary,
        orders:r.manualOrders??r.autoOrders,
        ...(!permissions.authorize ? {origin:undefined,company:undefined,warehouse:undefined} : {}),
        ...(!permissions.manage ? {reason:undefined,manualActor:undefined} : {}),
        ...(!permissions.finance ? { evidence:undefined,actor:undefined } : {}),
      }));
      // One shipped order can have several SKU rows. Keep the tenant in the distinct key.
      const totals = await db.query(`SELECT warehouse_id, min(ship_date) AS first_day,
        count(DISTINCT NULLIF(order_no,'')) FILTER (WHERE ship_date >= $1 AND ship_date < $2) AS n,
        count(*) FILTER (WHERE ship_date >= $1 AND ship_date < $2 AND coalesce(order_no,'')='') AS missing
        FROM warehouse_orders WHERE warehouse_id=ANY($3::text[]) GROUP BY warehouse_id`,
        [month+"-01",new Date(Date.parse(month+"-01")+32*86400000).toISOString().slice(0,7)+"-01",selfIds]);
      const state = (await db.query("SELECT value FROM inventory_ledger_meta WHERE key='orderSyncMetadata'")).rows[0];
      const meta = JSON.parse(state?.value || "{}");
      const enabled=options.syncSelf && permissions.manage ? yun.selfIds() : [];
      const own = selfIds.map((id,i)=>{
        const row = totals.rows.find(r=>r.warehouse_id===id);
        const result = (meta.results||[]).find(r=>r.warehouseId===id);
        const sheet=sheets.get(id);
        const job=jobs.find(j=>j.warehouse===id);
        const fresh=result?.ok && !result.skipped && result.orderApiComplete!==false &&
          !result.orderApiReachedPageLimit && !result.usingPreviousSuccessfulData;
        const stamp=result?.lastSuccessfulAt || (fresh?meta.syncedAt:null);
        const asDay=Number.isFinite(Date.parse(stamp))?new Date(Date.parse(stamp)+28800000).toISOString().slice(0,10):"";
        const end=month===today().slice(0,7)?today():new Date(Date.parse(nextMonth(month)+"-01")-86400000).toISOString().slice(0,10);
        const windows=result?.coverageWindows||[];
        const covered=windows.length?windows.some(w=>w.from<=month+"-01" && w.to>=end):
          Boolean(fresh && row?.first_day && row.first_day<=month+"-01");
        // Self sync publishes each warehouse atomically. A failed chunk retains the last committed coverage.
        const ledgerOk=Boolean(covered && asDay.slice(0,7)>=month && !Number(row?.missing) &&
          (fresh || (result?.usingPreviousSuccessfulData && result?.lastSuccessfulAt)));
        const useSheet=Boolean(sheet && (!ledgerOk || +sheet.updated_at>=Date.parse(stamp)));
        const count=useSheet?sheet.summary.count:row?Number(row.n):ledgerOk?0:null;
        return {id,name:"俄罗斯"+(i+1)+"仓",orders:count,complete:useSheet||ledgerOk,
          source:useSheet?"sheet":"ledger",asOf:useSheet?sheet.updated_at:stamp,
          stale:(!fresh&&!useSheet)||job?.state==="error",state:job?.state,message:job?.message,
          needsSync:!sheet && !job && enabled.includes(id),
          interimRent:!sheet?.summary.rent ? job?.interim_rent : undefined,
          summary:sheet?.summary,detailAt:sheet?.updated_at,changed:!!sheet && !useSheet && sheet.summary.count!==count};
      });
      if(params?.has("warehouse")){
        const details=await loadDetails(db,{own,customers,month},params.get("warehouse"),params);
        await db.query("COMMIT");
        return details;
      }
      await db.query("COMMIT");
      const selfOrders = own.reduce((s,w)=>s+(w.orders||0),0);
      const customerOrders = customers.reduce((s,w)=>s+(w.orders||0),0);
      const missing = customers.filter(c=>c.orders===null || (c.manualOrders===null && c.state==="error")).length;
      return { ok:true,month,asOf:meta.syncedAt || "",permissions,own,customers,selfOrders,customerOrders,missing,
        knownTotal:selfOrders+customerOrders,total:missing || own.some(w=>!w.complete) ? null : selfOrders+customerOrders,
        paid:customers.filter(c=>c.payment==="paid").length };
    } catch(e) { await db.query("ROLLBACK").catch(()=>{});throw e; }
    finally { db.release(); }
  }

  async function change(auth,input) {
    const perms = permission(auth);
    const { month,kind } = input || {};
    requireValue(typeof kind==="string" && Object.hasOwn(actions,kind) && validMonth(month),"月份或操作无效。");
    const authorized=["test","bind","unbind","rename"].includes(kind)?perms.authorize:
      ["paid","unpaid"].includes(kind)?perms.finance:perms.manage;
    requireValue(authorized,"没有执行此操作的权限。",403);
    requireValue(pool,"俄罗斯仓月结数据库未启用。",503);
    if(kind==="self" || kind==="ensureSelf"){
      const ids=yun.selfIds().filter(id=>!input.id || id===input.id);
      requireValue(options.syncSelf && ids.length,"没有可用的俄罗斯自营仓。");
      if(kind==="ensureSelf"){
        const result=await queueMissingSelf(pool,ids,month);
        if(!result.rowCount)return {};
      }else await queueSelf(pool,ids,[month]);
      return {action:actions[kind],details:{kind,month}};
    }
    const verified=["test","bind"].includes(kind)?await yun.inspect(input):null;
    if(kind==="test")return {info:verified.info};
    if(kind==="bind")requireValue(input.company===verified.info.company && input.confirmedOrigin===verified.info.origin &&
      input.confirmedWarehouse===verified.info.warehouse,"账号或仓库已变化，请重新测试连接。",409);
    const actor = String(auth.user.displayName || auth.user.username || "内部用户")+" ["+auth.user.id+"]";
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SET LOCAL lock_timeout='3s'");
      let id, name;
      if (kind==="add" || kind==="rename" || (kind==="bind" && !input.id)) {
        name = typeof input.name==="string" ? input.name.normalize("NFKC").trim() : "";
        requireValue(name && name.length<=60 && !/[\u0000-\u001f]/.test(name) &&
          !/^(俄罗斯)?(1仓|2仓|一仓|二仓|国投仓库?)$/.test(name.replace(/\s/g,"")),"请填写独立的客户仓名称，不能使用自营仓或已停用的国投仓。");
      }
      if (kind==="add" || (kind==="bind" && !input.id)) {
        id = randomUUID();
        await db.query("INSERT INTO ru_ops.customers(id,name,starts,actor) VALUES($1,$2,$3,$4)",[id,name,month,actor]);
        if(kind==="bind"){
          await bindCustomer(db,id,month,today().slice(0,7),verified,vault);
          await db.query("INSERT INTO ru_ops.changes(customer,month,kind,actor) VALUES($1,$2,'bind',$3)",[id,month,actor]);
        }
      } else {
        id=input.id;
        requireValue(typeof id==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),"客户仓编号无效。");
        // Serialize one customer's changes without granting UPDATE on the append-only tables.
        await db.query("SELECT pg_advisory_xact_lock(172004,hashtext($1))",[id]);
        const c = (await db.query("SELECT * FROM ru_ops.customers WHERE id=$1",[id])).rows[0];
        requireValue(c && month>=c.starts,"该月未登记此客户仓。",404);
        if(kind!=="rename")name=c.name;
        const state = (await db.query(`SELECT max(version)::text AS revision, max(month) FILTER (WHERE kind='stop') AS stops,
          max(month) FILTER (WHERE kind IN ('orders','paid','unpaid')) AS last_entry FROM ru_ops.changes WHERE customer=$1`,[id])).rows[0];
        requireValue(input.revision===(state.revision||"0"),"数据已变化，请刷新后再操作。",409);
        requireValue(!state.stops || month<state.stops,"该月份客户仓已停用。",409);
        if(kind==="rename"){
          requireValue(!state.stops,"已停用仓库不能改名。",409);
          await db.query("UPDATE ru_ops.customers SET name=$2 WHERE id=$1",[id,name]);
        }
        if(kind==="stop") requireValue(!state.stops && (!state.last_entry || state.last_entry<month),
          "所选月份或以后已有记录，请从无业务记录的月份开始停用。",409);
        if(kind==="bind"){
          requireValue(!state.stops,"已停用的客户仓不能重新授权。",409);
          await bindCustomer(db,id,month,today().slice(0,7),verified,vault);
        }
        if(kind==="unbind")requireValue(await unbindCustomer(db,id),"该仓已解除授权。",409);
        if(kind==="stop"){
          if(await unbindCustomer(db,id))requireValue(perms.authorize,"已授权仓库须由管理员解除授权后才能停用。",403);
          const future=await db.query("SELECT 1 FROM ru_ops.monthly_sync WHERE customer=$1 AND month>=$2 AND orders>0",[id,month]);
          requireValue(!future.rowCount,"所选月份或以后有实发记录，不能停用。",409);
        }
        if(kind==="recount")await recountCustomer(db,id,month);
        if(kind==="automatic"){
          const row=await db.query("SELECT 1 FROM ru_ops.monthly_sync WHERE customer=$1 AND month=$2 AND orders IS NOT NULL",[id,month]);
          requireValue(row.rowCount,"该月尚无自动单量。",409);
        }
        const receipt = kind==="paid"?input.received:null;
        if(kind==="paid") requireValue(typeof receipt==="string" && /^20\d\d-\d\d-\d\d$/.test(receipt) &&
          Number.isFinite(Date.parse(receipt)) && new Date(receipt).toISOString().slice(0,10)===receipt && receipt<=today(),"请填写真实有效的收款日期。");
        const evidence = kind==="rename"?c.name:["paid","unpaid","orders"].includes(kind) && typeof input.evidence==="string" ? input.evidence.trim():"";
        if(["paid","unpaid"].includes(kind)) requireValue(evidence.length>0 && evidence.length<=100,"请填写收款凭据编号或未结原因。");
        if(kind==="orders"){
          requireValue(Number.isInteger(input.orders) && input.orders>=0 && input.orders<=99999999,"单量必须是非负整数。");
          const linked=await db.query("SELECT 1 FROM ru_ops.bindings WHERE customer=$1 AND starts<=$2",[id,month]);
          requireValue(!linked.rowCount || (evidence.length>0 && evidence.length<=100),"请填写核定原因（最多 100 字）。");
        }
        await db.query("INSERT INTO ru_ops.changes(customer,month,kind,orders,received_on,evidence,actor) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [id,month,kind,kind==="orders"?input.orders:null,receipt,evidence,actor]);
      }
      await db.query("COMMIT");
      return { action:actions[kind],name,details:{customerId:id,month,kind,...(kind==="orders"?{orders:input.orders}:{})} };
    } catch(e) {
      await db.query("ROLLBACK").catch(()=>{});
      if(e.code==="23505") requireValue(false,"客户仓名称或账号与仓库编码已登记，请在原仓管理授权。",409);
      throw e;
    } finally { db.release(); }
  }
  return { read,change,sync,close:()=>pool?.end() };
}
