import pg from "pg";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createRuMonthly} from "../server/ru-warehouse-monthly.js";
import {selfIds} from "../server/ru-warehouse-scope.js";

const port=Number(process.argv[2]);assert(port>10000&&port<65536);
const url="postgres://postgres@127.0.0.1:"+port+"/ru_monthly_test";
const db=new pg.Client({connectionString:url});await db.connect();
const month=new Date(Date.now()+28800000).toISOString().slice(0,7);
const user={role:"admin",user:{id:"t",role:"admin"}},reader={role:"direct",user:{id:"v",role:"direct",rolePermissions:["ru_monthly"]}};
const baseUrl="https://fsdd.yunwms.com";
const own=selfIds.map((id,i)=>({id,providerId:"yunwms_ru",baseUrl,warehouseCode:["MX001","DD001"][i],credentials:{appKey:"own"+i,token:"t"+i}}));
let fail=false,failRent=false;
const history=new Date(Date.parse(month+"-01")-86400000).toISOString().slice(0,7);
let unblock,started;
const blocked=new Promise(r=>{unblock=r;}), fetching=new Promise(r=>{started=r;});
let historyCalls=0;
const transport=async(c,k,p)=>{
  const company=c.appKey.toUpperCase(),wh=c.warehouseCode||"DD001";
  const page=data=>({ask:"Success",data,count:data.length,nextPage:"false"});
  if(k==="getAccount")return {ask:"Success",data:{company_code:company}};
  if(k==="getWarehouse")return page([{warehouse_code:wh,warehouse_id:"1",warehouse_status:"1"}]);
  if(k==="getStorageCosts"){
    if(failRent)return {ask:"Failure"};
    const bill={customer_code:company,wis_id:"bill",ow_id_charge:"1",is_date:p.dateFor,is_amount:"5.125",customer_currency_code:"RMB",finish_flag:"y"};
    return {ask:"Success",total:2,data:[bill,{...bill,wis_id:"refund",is_amount:"-1.125"}]};
  }
  assert.equal(k,"getOrderList");
  if(fail)return {ask:"Failure"};
  const period=p.ship_date_from.slice(0,7);
  const row={order_code:"AAA",order_status:"D",date_shipping:period+"-02 13:22:00",company_code:company,warehouse_code:wh,
    recipient:"never-show",items:[{product_sku:"Z",quantity:1},{product_sku:"Z",quantity:3},{product_sku:"K",quantity:2}],
    fee_details:{OPF:"5.000",totalFee:"15"},fee_items:[{ft_code:"OPF",currency_code:"RMB",amount:"5"},{ft_code:"SHIPPING",currency_code:"RMB",amount:"10"}]};
  if(period===history && company==="OWN1"){
    historyCalls++;
    if(p.page===1)return {...page([row]),count:2,nextPage:"true"};
    started();await blocked;
    return {...page([{...row,order_code:"CCC"}]),count:2};
  }
  return page([row,row,{...row,order_code:"BBB",fee_details:{OPF:"0"},fee_items:[{ft_code:"shipping",amount:"1",currency_code:"RMB"}],items:[{product_sku:"K",quantity:8}]}]);
};
const app=createRuMonthly(url.replace("postgres@","tz_ledger_runtime@"),{getSelf:()=>own,syncSelf:true,secret:"test-key-for-ru-monthly",transport});
const read=(id,params={},auth=reader)=>app.read(auth,month,new URLSearchParams({warehouse:id,...params}));
try{
  assert.equal((await db.query("SELECT current_database()")).rows[0].current_database,"ru_monthly_test");
  await db.query("ALTER TABLE warehouse_orders ADD COLUMN IF NOT EXISTS payload_json jsonb");
  const name="客户"+randomUUID().slice(0,6);
  const {details:{customerId:id}}=await app.change(user,{kind:"bind",name,month,baseUrl,appKey:"clientdetail",appToken:"fake",warehouseCode:"DD001",company:"CLIENTDETAIL",confirmedOrigin:baseUrl,confirmedWarehouse:"DD001"});
  const getRow=async()=>(await app.read(user,month)).customers.find(w=>w.id===id);
  const op={id,month,kind:"rename",revision:(await getRow()).revision,name:name+"完整"};
  await assert.rejects(app.change(reader,op),{statusCode:403});
  await app.change(user,op);await assert.rejects(app.change(user,op),{statusCode:409});
  assert.equal((await getRow()).name,op.name);assert((await getRow()).bound);
  const ensure={kind:"ensureSelf",month:history};
  await assert.rejects(app.change(reader,ensure),{statusCode:403});
  const historyRows=async()=> (await app.read(user,history)).own;
  assert((await historyRows()).every(w=>w.needsSync));
  assert((await app.read(reader,history)).own.every(w=>!w.needsSync));
  const results=await Promise.all([app.change(user,ensure),app.change(user,ensure)]);
  assert.equal(results.filter(r=>r.action).length,1);
  const beforeDaily=new Date(month+"-10T03:00:00+08:00");
  const syncing=app.sync(beforeDaily);
  try{
    await Promise.race([fetching,new Promise((_,reject)=>setTimeout(()=>reject(Error("blocked warehouse never started")),4000).unref())]);
    let rows;
    for(let i=0;i<50;i++){
      rows=await historyRows();if(rows[0].state==="ok")break;
      await new Promise(r=>setTimeout(r,30));
    }
    assert.equal(rows[0].summary.operation.CNY,5);assert.equal(rows[1].state,"running");
    assert.equal(rows[1].interimRent.amounts.CNY,4);assert.equal(rows[1].summary,undefined);
    assert.match(rows[1].message,/已核对 1 单/);
    assert.equal((await app.change(user,ensure)).action,undefined);
  }finally{unblock();await syncing;}
  assert.equal((await historyRows())[1].summary.operation.CNY,10);
  assert.equal((await historyRows())[1].summary.rent.amounts.CNY,4);
  assert.equal((await app.change(user,ensure)).action,undefined);
  assert.equal(historyCalls,2);
  await app.change(user,{kind:"self",month});await app.sync(beforeDaily);
  for(const key of [...selfIds,id]){
    const r=await read(key);assert.equal(r.total,2);assert.equal(r.summary.count,2);assert.equal(r.summary.pieces,14);
    assert.equal(r.summary.operation.CNY,5);assert.equal(r.rent.amounts.CNY,4);
    assert.deepEqual(r.ranking,[{sku:"K",orders:2,qty:10},{sku:"Z",orders:1,qty:4}]);
    assert.equal((await read(key,{sku:"Z"})).total,1);assert.equal((await read(key,{q:"bb"})).total,1);
    assert(!JSON.stringify(r).includes("never-show"));
  }
  await assert.rejects(read("outside"),{statusCode:404});
  await assert.rejects(read(id,{}, {...reader,user:{...reader.user,dataScopes:{countries:["俄罗斯"]}}}),{statusCode:403});
  const previous=(await app.read(user,month)).total;assert(previous>=6);
  failRent=true;await app.change(user,{kind:"recount",month,id,revision:(await getRow()).revision});await app.sync(beforeDaily);
  assert.equal((await read(id)).rent.amounts.CNY,4);assert((await read(id)).rentError);
  fail=true;await app.change(user,{kind:"self",month});await app.sync(beforeDaily);
  assert.equal((await app.read(user,month)).total,previous);
  const older=new Date(Date.parse(history+"-01")-86400000).toISOString().slice(0,7);
  failRent=false;
  await app.change(user,{kind:"ensureSelf",month:older});await app.sync(beforeDaily);
  const billOnly=(await app.read(user,older)).own;
  assert(billOnly.every(w=>w.state==="error" && !w.needsSync && !w.summary && w.interimRent.amounts.CNY===4));
  failRent=true;fail=false;
  await app.change(user,{kind:"self",month:older});await app.sync(beforeDaily);
  assert((await app.read(user,older)).own.every(w=>w.summary.operation.CNY===5 && w.summary.rentError && w.interimRent.amounts.CNY===4));
  const day=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const meta={syncedAt:new Date().toISOString(),results:selfIds.map(warehouseId=>({warehouseId,ok:false,usingPreviousSuccessfulData:true,lastSuccessfulAt:new Date(Date.now()+5000).toISOString(),coverageWindows:[{from:month+"-01",to:day}]}))};
  await db.query("UPDATE inventory_ledger_meta SET value=$1 WHERE key='orderSyncMetadata'",[JSON.stringify(meta)]);
  await db.query("INSERT INTO warehouse_orders VALUES ($1,'AAA',$2,'detail-test',$3)",[selfIds[0],day,{sku:"SELF",quantity:9}]);
  const report=await app.read(user,month);assert.equal(report.own[0].orders,1);assert(report.own[0].complete&&report.own[0].stale);
  assert.equal(report.total,report.customerOrders+1);assert.equal((await read(selfIds[0])).ranking[0].qty,9);
  console.log("PASS: concurrent historic accounts, idempotent queue, rent before last page, atomic OPF, rename, SKU drilldown, isolation and self totals");
}finally{await app.close();await db.end();}
