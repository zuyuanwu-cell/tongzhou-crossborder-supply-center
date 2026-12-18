import React from "react";
import { Plus, RefreshCw, CheckCircle2, Warehouse, ArrowUpRight } from "lucide-react";
import { requestJson } from "./api";
import "./ru-warehouse-monthly.css";

type Customer = {
  id:string; name:string; revision:string; starts:string; orders:number|null;
  payment:"paid"|"unpaid"|"unknown"; received:string|null; evidence?:string; actor?:string;
};
type Report = {
  month:string; asOf:string; permissions:{manage:boolean;finance:boolean};
  own:{name:string;orders:number|null;complete:boolean}[];
  customers:Customer[]; selfOrders:number; customerOrders:number;total:number|null; missing:number; paid:number;
};
const path="/api/ru-warehouse-monthly";
const titles = { add:"登记客户仓", orders:"登记实发单量", paid:"确认收到仓储费", unpaid:"登记仓储费未结", stop:"停用客户仓" };
const fmt = (v:number|null) => v==null?"待补齐":v.toLocaleString("zh-CN");
const payment = { paid:"已收款",unpaid:"未结清",unknown:"待核实" };
const localDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);

export function RuWarehouseMonthly() {
  const [month,setMonth]=React.useState(localDay().slice(0,7));
  const [report,setReport]=React.useState<Report|null>(null);
  const [form,setForm]=React.useState<{kind:keyof typeof titles;customer?:Customer}|null>(null);
  const [pending,setPending]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const [writing,setWriting]=React.useState(false);
  const [reload,setReload]=React.useState(0);
  const dialog=React.useRef<HTMLDialogElement>(null);
  const busy=React.useRef(false);
  React.useEffect(()=>{
    const controller=new AbortController();
    setReport(null);setPending(true);setMessage("");
    requestJson<Report>(path+"?month="+encodeURIComponent(month),{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setReport(data);})
      .catch(e=>{if(!controller.signal.aborted)setMessage(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setPending(false);});
    return ()=>controller.abort();
  },[month,reload]);
  React.useEffect(()=>{if(form) dialog.current?.showModal();},[form]);
  const open=(kind:keyof typeof titles,customer?:Customer)=>{setMessage("");setForm({kind,customer});};
  const close=()=>{if(!busy.current){setForm(null);setMessage("");}};
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!form || busy.current || report?.month!==month) return;
    const values=new FormData(e.currentTarget);
    const count=String(values.get("orders")??"").trim();
    if(form.kind==="orders" && !/^\d{1,8}$/.test(count)){setMessage("请填写 0 到 99999999 之间的整数。");return;}
    busy.current=true;setWriting(true);setMessage("");
    try {
      const body={kind:form.kind,month,id:form.customer?.id,revision:form.customer?.revision,
        name:values.get("name"),received:values.get("received"),evidence:values.get("evidence"),
        orders:form.kind==="orders"?Number(count):undefined};
      await requestJson(path,{method:"POST",body:JSON.stringify(body)});
      setForm(null);setReport(null);setReload(x=>x+1);
    } catch(e) {setMessage(e instanceof Error?e.message:"保存失败，请刷新后核对。");}
    finally { busy.current=false; setWriting(false); }
  }
  const data=report?.month===month?report:null;
  return <section className="ru-month" aria-label="俄罗斯仓月结">
    <header><div><h2>俄罗斯仓月结</h2><p>按实际出库月份统计，每仓同一出库单只计一次。</p></div>
      <div className="ru-tools"><input aria-label="统计月份" type="month" min="2000-01" max={localDay().slice(0,7)} value={month}
        onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/>
        <button disabled={pending} onClick={()=>setReload(x=>x+1)}><RefreshCw size={15}/>刷新</button></div></header>
    {message && !form && <p className="ru-warning" role="alert">{message}</p>}
    {pending && <p role="status">正在核对各仓实发单量和收款记录…</p>}
    {data && <>
      <div className="ru-stats">
        <article><span>俄罗斯合计实发单量</span><strong>{fmt(data.total)}</strong>
          <small>{data.total===null?"存在缺失，暂不出合计":month===localDay().slice(0,7)?"本月累计 · 单":"自然月合计 · 单"}</small></article>
        <article><span>自营仓实发</span><strong>{fmt(data.selfOrders)}</strong>
          <small>{data.own.map(w=>w.name.replace("俄罗斯","")+" "+fmt(w.orders)+(w.complete?"":"（待核）")).join("　")}</small></article>
        <article><span>客户仓实发</span><strong>{data.missing?"待补齐":fmt(data.customerOrders)}</strong>
          <small>{data.missing?data.missing+" 个仓未填，已登记 "+fmt(data.customerOrders)+" 单":data.customers.length+" 个客户仓"}</small></article>
        <article><span>客户仓储费已收款</span><strong>{data.customers.length?data.paid+" / "+data.customers.length:"—"}</strong>
          <small>{data.customers.length?"按财务确认记录统计":"本月无客户仓需要确认"}</small></article>
      </div>
      {data.own.some(w=>!w.complete) && <p className="ru-warning">自营仓存在同步异常或历史覆盖不足。自营单量仅展示可核对记录，合计暂缺。</p>}
      <section className="ru-sheet">
        <header><div><h3>客户仓单量与收款</h3><p>只登记客户仓的月度单量和仓储费收款，不进入自营库存、销售和备货。</p></div>
        {data.permissions.manage && <button className="ru-main" onClick={()=>open("add")}><Plus size={16}/>登记客户仓</button>}</header>
        {data.customers.length===0?<div className="ru-empty"><Warehouse size={27}/><strong>本月没有在用的客户仓</strong>
          <p>合计单量仅包含俄罗斯 1 仓和 2 仓。已停用仓的历史记录单独保留。</p></div>:
          <div className="ru-scroll"><table><thead><tr><th>客户仓</th><th>实发单量</th><th>月结仓储费</th><th>收款日期与依据</th><th>操作</th></tr></thead>
          <tbody>{data.customers.map(w=><tr key={w.id}><td><b>{w.name}</b></td><td>{w.orders===null?"待登记":fmt(w.orders)}</td>
            <td><span className={"ru-state "+w.payment}>{w.payment==="paid" && <CheckCircle2 size={14}/>}{payment[w.payment]}</span></td>
            <td>{w.received||"—"}{w.evidence && <small>{w.evidence}</small>}{w.actor && <small>{w.actor}</small>}</td>
            <td><div className="ru-actions">
              {data.permissions.manage && <button onClick={()=>open("orders",w)}>填单量</button>}
              {data.permissions.finance && <><button onClick={()=>open("paid",w)}>{w.payment==="paid"?"更正收款":"确认收款"}</button>
              {w.payment!=="unpaid" && <button onClick={()=>open("unpaid",w)}>标为未结</button>}</>}
              {data.permissions.manage && <button onClick={()=>open("stop",w)}>停用</button>}
              {!data.permissions.manage && !data.permissions.finance && "只读"}
            </div></td></tr>)}</tbody></table></div>}
      </section>
      <footer>自营单量更新于 {data.asOf?new Date(data.asOf).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"待同步"}（北京时间）。客户仓未登记的单量不会按零计算。</footer>
    </>}
    {form && <dialog ref={dialog} aria-label={titles[form.kind]} onCancel={e=>{e.preventDefault();close();}}>
      <form onSubmit={submit}><h3>{titles[form.kind]}</h3>
        <p>{month}　{form.customer?.name || "从本月开始计入客户仓"}</p>
        {form.kind==="add" && <label>客户仓名称<input required name="name" maxLength={60} autoFocus placeholder="填写对账使用的仓库名称"/></label>}
        {form.kind==="orders" && <label>本月实发订单数<input required name="orders" type="number" min={0} max={99999999} step={1} autoFocus defaultValue={form.customer?.orders??""} placeholder="无出库请填 0"/></label>}
        {form.kind==="paid" && <label>实际收款日期<input required type="date" name="received" max={localDay()} defaultValue={form.customer?.received||""}/></label>}
        {(form.kind==="paid" || form.kind==="unpaid") && <label>{form.kind==="paid"?"收款凭据编号":"未结原因或更正说明"}<input name="evidence" required maxLength={100} placeholder="仅填对账依据，请勿录入银行账号"/></label>}
        {form.kind==="stop" && <p>所选月份起不再统计此仓。此前的单量及收款记录会保留。请确认所选月及以后没有已登记的业务。</p>}
        {message && <p className="ru-warning" role="alert">{message}</p>}
        <div className="ru-tools"><button type="button" disabled={writing} onClick={close}>取消</button><button className="ru-main" disabled={writing}>{writing?"保存中…":titles[form.kind]}<ArrowUpRight size={15}/></button></div>
      </form></dialog>}
  </section>;
}
