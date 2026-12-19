import React from "react";
import { ArrowUpRight, X, Search, RefreshCw } from "lucide-react";
import { requestJson } from "./api";

type CurrencyTotals=Record<string,number>;
type Summary={count:number;skuCount:number;pieces:number;unknown:number;unpriced:number;operation:CurrencyTotals};
type Rent={days:number;through:string;pending:number;amounts:CurrencyTotals};
export type MonthWarehouse={
  id:string;name:string;orders:number|null;autoOrders?:number|null;
  summary?:Summary & {rent?:Rent;rentError?:string};state?:string;message?:string;
  needsSync?:boolean;interimRent?:Rent;
  stale?:boolean;complete?:boolean;changed?:boolean;detailAt?:string;asOf?:string;syncedAt?:string;
};
type Detail={
  id:string;name:string;available:boolean;summary:Summary;settled:number|null;total:number;page:number;rent?:Rent;rentError?:string;
  ranking:{sku:string;orders:number;qty:number}[];
  orders:{no:string;reference:string;date:string;items:{sku:string;qty:number}[];unknown:boolean;fee:{amount:number;unit:string}|null}[];
};
const fmt=(n?:number|null)=>n==null?"—":n.toLocaleString("zh-CN");
const time=(v?:string)=>v?new Date(v).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Shanghai"}):"";
function money(totals?:CurrencyTotals){
  return Object.entries(totals||{}).map(([unit,value])=>value.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:6})+" "+unit).join(" / ")||"—";
}
function sum(rows:(CurrencyTotals|undefined)[]){
  const result:CurrencyTotals={};
  for(const row of rows)for(const [key,value] of Object.entries(row||{}))result[key]=(result[key]||0)+value;
  return money(result);
}
export function WarehouseBreakdown({own,customers,month,manage,onSync}:{own:MonthWarehouse[];customers:MonthWarehouse[];month:string;manage:boolean;onSync:()=>void}){
  const [show,setShow]=React.useState<{id:string;rank:boolean}|null>(null);
  const rows=[...own,...customers];
  const selected=rows.find(w=>w.id===show?.id);
  const working=own.some(w=>w.state==="pending"||w.state==="running");
  const partial=rows.some(w=>!w.summary||w.summary.unknown||w.changed||w.summary.unpriced||w.summary.rentError||!w.summary.rent?.days||w.state==="error");
  return <section className="ru-sheet ru-breakdown">
    <header><div><h3>各仓出库与费用</h3><p>点击仓库查看订单，点击 SKU 种类查看排行。仓储费按账单日、订单操作费按实际出库日统计。</p></div>
      {manage && <button onClick={onSync} disabled={working}><RefreshCw size={14}/>{working?"正在核对自营仓":"重新核对自营仓"}</button>}
    </header>
    <div className="ru-scroll"><table><thead><tr><th>仓库</th><th>出库单量</th><th>SKU 种类</th><th>出库件数</th><th>仓储费</th><th>订单操作费</th><th>数据更新</th></tr></thead>
      <tbody>{rows.map((w,i)=>{
        const s=w.summary,internal=i<own.length;
        const count=internal?w.orders:w.autoOrders;
        const busy=w.state==="pending"||w.state==="running";
        const rent=s?.rent??w.interimRent;
        const status=w.state==="pending"?"排队中":w.state==="running"?"核对中":w.needsSync?"准备取数":"";
        return <tr key={w.id}>
          <td><button className="ru-link" onClick={()=>setShow({id:w.id,rank:false})}>{w.name}<ArrowUpRight size={14}/></button><small>{internal?"自营仓":"客户仓"}</small></td>
          <td><button className="ru-link" onClick={()=>setShow({id:w.id,rank:false})}>{fmt(count)}</button>
            {w.complete===false && <small>覆盖不足</small>}{!internal && w.orders!==w.autoOrders && <small>月结 {fmt(w.orders)}</small>}</td>
          <td><button className="ru-link" onClick={()=>setShow({id:w.id,rank:true})}>{w.changed?"查看排行":fmt(s?.skuCount)}</button></td>
          <td>{fmt(w.changed?null:s?.pieces)}{!!s?.unknown && <small>部分 SKU 缺失</small>}</td>
          <td>{!rent && status?status:money(rent?.amounts)}<small className={s?.rentError?"ru-failed":""}>{s?.rentError?(rent?"上次账单 · 更新失败":"账单更新失败"):rent?.through?"截至 "+rent.through.slice(5)+" · "+rent.days+" 天":rent?"暂无账单":""}</small></td>
          <td>{!s && status?status:money(s?.operation)}{!!s?.unpriced && <small>{s.unpriced} 单费用待核</small>}{(w.changed || (busy && s && internal)) && <small>截至 {time(w.detailAt)}</small>}</td>
          <td>{status||time(w.asOf||w.syncedAt)||"待同步"}<small className={(!busy&&w.stale)||w.state==="error"?"ru-failed":""}>
            {w.message|| (status?"":w.stale?"上次成功数据":w.changed?"单量已更新，请复核费用":!s && internal?(manage?"请重新核对自营仓":"待管理人员核对"):"")}</small></td>
        </tr>
      })}</tbody>
      <tfoot><tr><th>已取数合计</th><td>{fmt(rows.reduce((t,w,i)=>t+((i<own.length?w.orders:w.autoOrders)??0),0))}</td><td>按仓统计</td>
        <td>{fmt(rows.filter(w=>!w.changed&&w.summary).reduce((t,w)=>t+(w.summary?.pieces||0),0))}</td>
        <td>{sum(rows.map(w=>(w.summary?.rent??w.interimRent)?.amounts))}</td><td>{sum(rows.map(w=>w.summary?.operation))}</td><td>{partial?"部分数据待核":"已核对"}</td></tr></tfoot>
    </table></div>
    {show && <Details month={month} id={show.id} rank={show.rank} close={()=>setShow(null)}
      version={[selected?.state,selected?.detailAt,selected?.syncedAt,selected?.interimRent?.through].join("/")}/>}
  </section>;
}

function Details({id,month,rank,close,version}:{id:string;month:string;rank:boolean;close:()=>void;version:string}){
  const dialog=React.useRef<HTMLDialogElement>(null);
  const [tab,setTab]=React.useState(rank?"rank":"orders");
  const [filters,setFilters]=React.useState({q:"",sku:"",page:1});
  const [data,setData]=React.useState<Detail|null>(null);
  const [pending,setPending]=React.useState(true);
  const [message,setMessage]=React.useState("");
  const [rankQuery,setRankQuery]=React.useState("");
  const [input,setInput]=React.useState("");
  React.useEffect(()=>{dialog.current?.showModal();},[]);
  React.useEffect(()=>{
    const controller=new AbortController();
    const query=new URLSearchParams({month,warehouse:id,q:filters.q,sku:filters.sku,page:String(filters.page)});
    setPending(true);setMessage("");
    requestJson<Detail>("/api/ru-warehouse-monthly?"+query,{signal:controller.signal})
      .then(r=>{if(!controller.signal.aborted)setData(r);})
      .catch(e=>{if(!controller.signal.aborted)setMessage(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setPending(false);});
    return ()=>controller.abort();
  },[id,month,filters,version]);
  function selectSku(sku:string){setInput("");setFilters({sku,q:"",page:1});setTab("orders");}
  const s=data?.summary;
  return <dialog className="ru-detail" ref={dialog} aria-label="仓库出库明细" onCancel={close}>
    <header><div><h3>{data?.name||"仓库出库明细"}</h3><p>{month} · 出库明细</p></div><button aria-label="关闭明细" onClick={close}><X size={18}/></button></header>
    {message && <p role="alert" className="ru-warning">{message}</p>}
    {pending && <p role="status">正在核对明细…</p>}
    {data && !message && (data.available && s?<><div className="ru-detail-numbers">
      <div>出库订单<b>{fmt(s.count)}</b></div><div>SKU 种类<b>{fmt(s.skuCount)}</b></div><div>出库件数<b>{fmt(s.pieces)}</b></div>
      <div>仓储费<b>{money(data.rent?.amounts)}</b></div><div>订单操作费<b>{money(s.operation)}</b></div>
    </div>
    {data.settled!==s.count && <p className="ru-warning">月结采用 {fmt(data.settled)} 单，以下为仓库实际返回的 {fmt(s.count)} 单。</p>}
    {!!(s.unpriced||s.unknown||data.rentError) && <p className="ru-warning">{s.unpriced?s.unpriced+" 单操作费待核。":""}{s.unknown?s.unknown+" 单商品资料不完整。":""}{data.rentError}</p>}
    <div className="ru-detail-nav"><div className="ru-tools"><button className={tab==="orders"?"ru-main":""} onClick={()=>setTab("orders")}>订单明细</button>
      <button className={tab==="rank"?"ru-main":""} onClick={()=>setTab("rank")}>SKU 出库排行</button></div>
      {tab==="orders"?<form onSubmit={e=>{e.preventDefault();setFilters({...filters,q:input.trim(),page:1});}}>
        {filters.sku && <button type="button" onClick={()=>selectSku("")}>{filters.sku} ×</button>}
        <input aria-label="搜索订单" placeholder="出库单号、参考号或 SKU" value={input} onChange={e=>setInput(e.target.value)}/>
        <button disabled={pending}><Search size={15}/>查询</button></form>:<input aria-label="搜索排行" placeholder="搜索 SKU" value={rankQuery} onChange={e=>setRankQuery(e.target.value)}/>}
    </div>
    {tab==="rank"?<div className="ru-scroll"><table><thead><tr><th>排名</th><th>SKU</th><th>出库件数</th><th>关联订单</th><th>件数占比</th></tr></thead>
      <tbody>{data.ranking.map((r,i)=>r.sku.toLowerCase().includes(rankQuery.trim().toLowerCase())?<tr key={r.sku}>
        <td>{i+1}</td><td><button className="ru-link" onClick={()=>selectSku(r.sku)}>{r.sku}<ArrowUpRight size={14}/></button></td><td>{fmt(r.qty)}</td><td>{fmt(r.orders)}</td>
        <td><meter value={r.qty} max={s.pieces||1}/> {(r.qty*100/(s.pieces||1)).toFixed(1)}%</td></tr>:null)}</tbody></table>
      {!data.ranking.some(r=>r.sku.toLowerCase().includes(rankQuery.trim().toLowerCase())) && <p>没有匹配的 SKU。</p>}</div>:
      !pending && <><div className="ru-scroll"><table><thead><tr><th>出库日期</th><th>出库单号 / 参考号</th><th>SKU × 件数</th><th>合计件数</th><th>操作费</th></tr></thead>
        <tbody>{data.orders.map(o=><tr key={o.no}><td>{o.date}</td><td>{o.no}<small>{o.reference}</small></td>
          <td>{o.items.map(i=><div key={i.sku}>{i.sku} × {i.qty}</div>)}{o.unknown && <small>明细待核</small>}</td>
          <td>{fmt(o.items.reduce((t,i)=>t+i.qty,0))}</td><td>{o.fee?money({[o.fee.unit]:o.fee.amount}):"待核"}</td></tr>)}</tbody></table>
        {!data.total && <p>没有匹配的出库单。</p>}</div>
        <div className="ru-pager">共 {fmt(data.total)} 单 · 第 {data.page} / {Math.max(1,Math.ceil(data.total/30))} 页
          <button disabled={data.page<=1} onClick={()=>setFilters({...filters,page:data.page-1})}>上一页</button>
          <button disabled={data.page*30>=data.total} onClick={()=>setFilters({...filters,page:data.page+1})}>下一页</button></div></>}
    </>:<p>{data.rent && <>仓储费 {money(data.rent.amounts)}。 </>}暂时没有出库明细，核对完成后会自动显示。</p>)}
  </dialog>;
}
