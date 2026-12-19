import { selfIds } from "./ru-warehouse-scope.js";

const clean = v => String(v??"").trim();
const currency = value => clean(value).toUpperCase().replace(/^RMB$/,"CNY");
const money = v => /^-?\d+(?:\.\d{1,6})?$/.test(clean(v)) ? Math.round(Number(v)*1e6) : null;
const validCode = c => /^[A-Z]{3}$/.test(c);
const add = (totals,c,n) => { totals[c]=(totals[c]||0)+n; };
const amounts = map => Object.fromEntries(Object.entries(map).map(([k,v])=>[k,v/1e6]));

// Retain only fulfillment fields. Do not copy recipients, addresses, account balances or order payloads.
export function shipment(order) {
  const items=new Map();
  const lines=order.items?.length?order.items:(order.order_pack_box||[]).flatMap(x=>x.product_details||[]);
  let unknown=!lines.length;
  for(const line of lines){
    const sku=clean(line.product_sku||line.sku||line.product_barcode);
    const qty=Number(line.quantity??line.qty??line.product_quantity);
    if(!sku || !Number.isSafeInteger(qty) || qty<=0){unknown=true;continue;}
    items.set(sku,(items.get(sku)||0)+qty);
  }
  const fees=Array.isArray(order.fee_items)?order.fee_items:[];
  const opf=fees.filter(x=>clean(x.ft_code).toUpperCase()==="OPF");
  const currencies=new Set((opf.length?opf:fees).map(x=>currency(x.currency_code)).filter(Boolean));
  const unit=currencies.size===1?[...currencies][0]:currency(order.fee_details?.currency_code);
  let fee=money(order.fee_details?.OPF);
  if(opf.length){
    const parts=opf.map(x=>money(x.amount));
    const sum=parts.reduce((s,n)=>s+n,0);
    if(parts.includes(null)||currencies.size!==1||(fee!==null && fee!==sum))fee=null;
    else fee=sum;
  }
  return {no:clean(order.order_code),date:clean(order.date_shipping),reference:clean(order.reference_no),
    items:[...items].map(([sku,qty])=>({sku,qty})),unknown,
    fee:fee!==null && validCode(unit)?{unit,amount:fee/1e6}:null};
}

export function summarize(orders) {
  const skus=new Map(),operation={};
  let pieces=0,unknown=0,unpriced=0;
  for(const o of orders){
    if(o.unknown)unknown++;
    if(o.fee)add(operation,o.fee.unit,Math.round(o.fee.amount*1e6));else unpriced++;
    for(const {sku,qty} of o.items){
      const entry=skus.get(sku)||{sku,qty:0,orders:0};
      pieces+=qty;entry.qty+=qty;entry.orders++;skus.set(sku,entry);
    }
  }
  return {summary:{count:orders.length,skuCount:skus.size,pieces,unknown,unpriced,operation:amounts(operation)},
    ranking:[...skus.values()].sort((a,b)=>b.qty-a.qty||b.orders-a.orders||a.sku.localeCompare(b.sku))};
}

export async function readRent(call,warehouseId,month,company) {
  if(!Number.isSafeInteger(warehouseId)||warehouseId<1)throw Error("warehouse");
  const to=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
  const days=new Set(),seen=new Set(),totals={};
  let pending=0,total;
  for(let page=1;page<=50;page++){
    const r=await call("getStorageCosts",{warehouseId,dateFor:month+"-01",dateTo:to,page,pageSize:100});
    if(!Array.isArray(r.data)||!/^\d+$/.test(clean(r.total)))throw Error("incomplete");
    total??=Number(r.total);
    if(total!==Number(r.total))throw Error("changed");
    for(const x of r.data){
      const id=clean(x.wis_id),day=clean(x.is_date).slice(0,10);
      const unit=currency(x.customer_currency_code),n=money(x.is_amount);
      if(!id || seen.has(id) || +x.ow_id_charge!==warehouseId || (x.customer_code && clean(x.customer_code).toUpperCase()!==company)
        || day<month+"-01" || day>to || !validCode(unit) || n===null || !/^[yn]$/i.test(x.finish_flag))throw Error("rent");
      seen.add(id);days.add(day);add(totals,unit,n);
      if(x.finish_flag.toLowerCase()==="n")pending++;
    }
    if(seen.size===total)return {amounts:amounts(totals),days:days.size,through:[...days].sort().at(-1)||"",pending};
    if(!r.data.length||seen.size>total)break;
  }
  throw Error("incomplete");
}

// Ledger is authoritative when newer. Join fees by order number only within the same warehouse and month.
export async function loadDetails(db,report,id,params) {
  const own=report.own.find(x=>x.id===id);
  const row=own||report.customers.find(x=>x.id===id);
  if(!row)throw Object.assign(Error("所选月份无此仓库。"),{statusCode:404});
  const {month}=report;
  const sheet=(await db.query("SELECT shipments,summary,updated_at FROM ru_ops.sheets WHERE warehouse=$1 AND month=$2",[id,month])).rows[0];
  let orders=sheet?.shipments||[];
  if(own && selfIds.includes(id) && own.source==="ledger"){
    const charges=new Map(orders.map(o=>[o.no,o.fee]));
    const lines=(await db.query(`SELECT order_no AS no,min(ship_date) AS day,coalesce(payload_json::jsonb->>'sku','') AS sku,
      sum((payload_json::jsonb->>'quantity')::numeric) AS qty,
      max(payload_json::jsonb->>'externalOrderNo') AS reference
      FROM warehouse_orders WHERE warehouse_id=$1 AND ship_date>=$2 AND ship_date<$3 AND coalesce(order_no,'')<>''
      GROUP BY order_no,payload_json::jsonb->>'sku'`,[id,month+"-01",nextMonth(month)+"-01"])).rows;
    const grouped=new Map();
    for(const x of lines){
      const entry=grouped.get(x.no)||{no:x.no,date:x.day,reference:x.reference,items:[],fee:charges.get(x.no)||null};
      if(x.sku && +x.qty>0)entry.items.push({sku:x.sku,qty:+x.qty});else entry.unknown=true;
      grouped.set(x.no,entry);
    }
    orders=[...grouped.values()];
  }
  const {ranking,summary}=summarize(orders);
  const query=clean(params.get("q")).toLowerCase().slice(0,100);
  const sku=clean(params.get("sku"));
  const matches=orders.filter(o=>(!sku||o.items.some(x=>x.sku===sku))&&(!query||
    [o.no,o.reference,...o.items.map(x=>x.sku)].some(t=>clean(t).toLowerCase().includes(query))));
  matches.sort((a,b)=>b.date.localeCompare(a.date)||a.no.localeCompare(b.no));
  const page=Math.min(Math.max(1,Math.ceil(matches.length/30)),Math.max(1,Math.floor(+params.get("page")||1)));
  return {ok:true,month,id,name:row.name,summary,ranking,orders:matches.slice((page-1)*30,page*30),
    page,total:matches.length,available:Boolean(sheet||own?.source==="ledger"),settled:row.orders,
    rent:sheet?.summary.rent??own?.interimRent,rentError:sheet?.summary.rentError,asOf:row.asOf||sheet?.updated_at};
}

export function nextMonth(month){
  return new Date(Date.parse(month+"-01")+32*86400000).toISOString().slice(0,7);
}
