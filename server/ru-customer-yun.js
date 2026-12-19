import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { parseYunResponse, yunCredentials, yunEnvelope } from "./wms-adapters.js";
import { selfIds } from "./ru-warehouse-scope.js";
import { shipment, summarize, readRent } from "./ru-monthly-sheet.js";

export class CustomerWmsError extends Error {
  constructor(message) { super(message); this.statusCode = 422; }
}
function check(value, message) {
  if (!value) throw new CustomerWmsError(message);
}
const clean = v => typeof v === "string" ? v.trim() : "";
const code = v => clean(v).toUpperCase();

export function yunOrigin(value) {
  let url;
  try { url = new URL(clean(value)); } catch {}
  check(url && ["https:", "http:"].includes(url.protocol) && !url.port && !url.username && !url.password &&
    !url.search && !url.hash && /^(?:[a-z0-9-]+\.)+yunwms\.com$/.test(url.hostname) &&
    /^\/(?:(?:default\/svc\/(?:wsdl|web-service)|api-doc(?:\/index\.php)?)\/?)?$/.test(url.pathname),
    "请输入 YunWMS 官方接口域名，例如 https://fsdd.yunwms.com。");
  return "https://" + url.hostname;
}

// A dedicated key and authenticated identity keep ciphertext bound to a single customer.
export function customerVault(secret) {
  const key = () => {
    check(typeof secret==="string" && secret.length>=16,"客户仓授权加密配置不可用。");
    return Buffer.from(hkdfSync("sha256", Buffer.from(secret), Buffer.alloc(0),"ru-monthly-yun-v1",32));
  };
  const aad = row => Buffer.from(JSON.stringify([row.customer,row.origin,row.company,row.warehouse]));
  return {
    seal(row,credentials) {
      const iv=randomBytes(12), cipher=createCipheriv("aes-256-gcm",key(),iv);
      cipher.setAAD(aad(row));
      const body=Buffer.concat([cipher.update(JSON.stringify(credentials),"utf8"),cipher.final()]);
      return Buffer.concat([iv,cipher.getAuthTag(),body]);
    },
    open(row) {
      const data=row.sealed;
      const decipher=createDecipheriv("aes-256-gcm",key(),data.subarray(0,12));
      decipher.setAuthTag(data.subarray(12,28));
      decipher.setAAD(aad(row));
      return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
    },
  };
}

async function request(credentials, service, params, self=false) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),20000);
  try {
    const response = await fetch(self?credentials.baseUrl:yunOrigin(credentials.baseUrl)+"/default/svc/web-service",{
      method:"POST", redirect:"error", signal:controller.signal,
      headers:{"Content-Type":"text/xml; charset=utf-8", SOAPAction:"callService"},
      body:yunEnvelope(credentials,service,params),
    });
    if (!response.ok) throw Error();
    return parseYunResponse(await response.text(),service);
  } catch (error) {
    // Never propagate provider payloads, account balances or transport exceptions.
    if (/CERT|SELF_SIGNED|ISSUER/.test(error.cause?.code || "")) {
      throw new CustomerWmsError("该域名的 HTTPS 证书未通过校验。请向仓库索取有效的 HTTPS 接口地址。");
    }
    throw new CustomerWmsError("YunWMS 连接或响应异常，请检查接口地址后重试。");
  } finally { clearTimeout(timer); }
}

async function* pages(call, service, params, sample=false, size=200) {
  let fetched=0, expected;
  const seen = new Set();
  for (let page=1;page<=2000;page++) {
    const data=await call(service,{...params,page,pageSize:sample?1:size});
    const more=String(data.nextPage).toLowerCase();
    const rows=data.data;
    const error="YunWMS 分页不完整或数据已变化，请重新统计。";
    check(Array.isArray(rows) && ["true","false"].includes(more),error);
    if(data.pagination?.page!=null) check(Number(data.pagination.page)===page,error);
    if(data.count!=null){
      check(/^\d+$/.test(String(data.count)),error);
      expected ??= Number(data.count);
      check(expected===Number(data.count),error);
    }
    fetched+=rows.length;
    if (rows.length) {
      const signature=JSON.stringify(rows.map(r=>[r?.warehouse_code,r?.order_code,r?.order_id]));
      check(!seen.has(signature),error);
      seen.add(signature);
    }
    check(more==="false" || rows.length>0,error);
    if(more==="false" && expected!==undefined) check(fetched===expected,error);
    yield rows;
    if(more==="false" || sample)return;
  }
  throw new CustomerWmsError("YunWMS 返回页数过多，本月未完成统计。");
}

const orderParams=(month,warehouse)=>({
  warehouse_code:warehouse,order_status:"D",ship_date_from:month+"-01 00:00:00",
  ship_date_to:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10)+" 23:59:59",
});

export function createCustomerYun({getSelf=()=>[],transport=request}={}) {
  const api=(credentials,self=false)=>async(service,params={})=>{
    let result;
    for(let i=0;i<3;i++){
      try{result=await transport(credentials,service,params,self);break;}
      catch(error){
        if(i===2 || !(error instanceof CustomerWmsError) || !error.message.includes("连接或响应异常"))throw error;
        await new Promise(resolve=>setTimeout(resolve,1000*(i+1)));
      }
    }
    check(String(result?.ask).toLowerCase()==="success",
      "YunWMS "+service+" 调用失败，请检查密钥和接口权限。");
    return result;
  };
  async function verifyAccount(credentials) {
    const own=getSelf().filter(w=>selfIds.includes(w.id)).map(yunCredentials);
    const origin=yunOrigin(credentials.baseUrl);
    check(!own.some(w=>w.appKey===credentials.appKey || w.appToken===credentials.appToken),
      "不能使用自营仓的授权，请使用客户独立账号。");
    const account=(await api(credentials)("getAccount")).data;
    const company=code(account?.company_code);
    check(company,"未能核实客户公司代码。");
    for(const w of own){
      if(yunOrigin(w.baseUrl)!==origin)continue;
      check(w.appKey && w.appToken,"无法核对同域名自营账号，请先检查自营授权。");
      const other=code((await api(w)("getAccount")).data?.company_code);
      check(other && other!==company,"该公司与自营账号重复或无法核实，请使用客户独立账号。");
    }
    return {company,companyName:clean(account.company_name).slice(0,100)};
  }
  async function verifyWarehouse(call,warehouse) {
    let match;
    for await(const rows of pages(call,"getWarehouse",{})) {
      match ||= rows.find(r=>code(r?.warehouse_code)===warehouse);
    }
    check(match && String(match.warehouse_status??"1")==="1","该账号下没有对应的启用仓库，请核对仓库编码。");
    return match;
  }
  async function inspect(input) {
    const origin=yunOrigin(input.baseUrl), warehouse=code(input.warehouseCode);
    const credentials={baseUrl:origin,appKey:clean(input.appKey),appToken:clean(input.appToken)};
    check(warehouse && warehouse.length<=80 && credentials.appKey && credentials.appToken,"请填写仓库编码、AppKey 和 AppToken。");
    const identity=await verifyAccount(credentials);
    const call=api(credentials);
    const match=await verifyWarehouse(call,warehouse);
    for await (const rows of pages(call,"getOrderList",orderParams(input.month,warehouse),true)) {
      for (const row of rows) check(code(row?.company_code)===identity.company && code(row.warehouse_code),
        "订单归属不明确，请核对客户账号。");
    }
    return {credentials,info:{origin,warehouse,...identity,warehouseName:clean(match.warehouse_desc||match.warehouse_name).slice(0,100)}};
  }
  async function sheet(row,credentials,progress) {
    const self=selfIds.includes(row.warehouseId);
    if(self){
      const w=getSelf().find(x=>x.id===row.warehouseId);
      check(w && w.providerId==="yunwms_ru" && w.status!=="已停用","自营仓授权不可用。");
      credentials=yunCredentials(w);
      const warehouse=code(credentials.warehouseCode);
      check(warehouse===["MX001","DD001"][selfIds.indexOf(w.id)],"自营仓编码不匹配。");
      const account=await api(credentials,true)("getAccount");
      row={...row,warehouse,company:code(account.data?.company_code)};
      check(row.company,"未能核对自营仓公司。");
    }else{
      check(yunOrigin(credentials.baseUrl)===row.origin && (await verifyAccount(credentials)).company===row.company,
        "客户公司代码已变更，已暂停本次统计。");
    }
    const call=api(credentials,self);
    const numbers=new Map();
    const warehouse=await verifyWarehouse(call,row.warehouse);
    const bill={};
    async function fetchRent(){
      try{bill.rent=await readRent(call,Number(warehouse.warehouse_id),row.month,row.company);}
      catch{bill.rentError="仓租账单未能完整核实，请重新统计。";}
    }
    if(self){
      await fetchRent();
      await progress?.(bill.rentError?"仓租暂未核实，正在取订单":"正在取订单",bill.rent);
    }
    const params=orderParams(row.month,row.warehouse);
    for await(const rows of pages(call,"getOrderList",params,false,self?500:200)){
      for(const order of rows){
        check(code(order?.company_code)===row.company && code(order.warehouse_code),"订单归属缺失或客户不匹配。");
        if(code(order.warehouse_code)!==row.warehouse)continue;
        const status=code(order.order_status);
        if(["W","X","C","N","P","H"].includes(status))continue;
        const date=clean(order.date_shipping).slice(0,10);
        check(status==="D" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          date>=params.ship_date_from.slice(0,10) && date<=params.ship_date_to.slice(0,10) &&
          clean(order.order_code),"实发订单状态、出库日期或单号不完整，请核对后重试。");
        const item=shipment(order);
        if(!numbers.has(item.no))numbers.set(item.no,item);
      }
      if(self)await progress?.("已核对 "+numbers.size.toLocaleString("zh-CN")+" 单");
    }
    const shipments=[...numbers.values()];
    const {summary}=summarize(shipments);
    if(!self)await fetchRent();
    return {shipments,summary:{...summary,...bill}};
  }
  return {inspect,sheet,selfIds:()=>getSelf().filter(w=>selfIds.includes(w.id)&&w.status!=="已停用").map(w=>w.id)};
}
