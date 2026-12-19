import React from "react";
import { Plus, RefreshCw, CheckCircle2, Warehouse, ArrowUpRight } from "lucide-react";
import { requestJson } from "./api";
import { WarehouseBreakdown, type MonthWarehouse } from "./RuOutboundDetails";
import "./ru-warehouse-monthly.css";

type Customer = {
  id:string; name:string; revision:string; starts:string; stops?:string; orders:number|null;
  bound:boolean; syncStarts?:string; origin?:string; company?:string; warehouse?:string;
  autoOrders:number|null; manualOrders:number|null; reason?:string; manualActor?:string; manualAt?:string;
  state?:"pending"|"running"|"ok"|"error"|"cancelled"; message?:string; syncedAt?:string;
  payment:"paid"|"unpaid"|"unknown"; received:string|null; evidence?:string; actor?:string;
};
type Report = {
  month:string; asOf:string; permissions:{manage:boolean;finance:boolean;authorize:boolean};
  own:MonthWarehouse[]; knownTotal:number;
  customers:Customer[]; selfOrders:number; customerOrders:number;total:number|null; missing:number; paid:number;
};
const path="/api/ru-warehouse-monthly";
const titles = { rename:"修改仓库名称",self:"重新核对自营仓",add:"登记客户仓", orders:"登记实发单量", paid:"确认收到仓储费", unpaid:"登记仓储费未结", stop:"停用客户仓",
  bind:"授权客户仓",unbind:"解除授权",recount:"重新统计",automatic:"恢复自动单量" };
type Identity = {origin:string;company:string;companyName:string;warehouse:string;warehouseName:string};
const stateLabel={pending:"待同步",running:"统计中",ok:"已同步",error:"同步失败",cancelled:"已取消"};
const localTime=(date:string)=>new Date(date).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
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
  const [identity,setIdentity]=React.useState<Identity|null>(null);
  const [reload,setReload]=React.useState(0);
  const dialog=React.useRef<HTMLDialogElement>(null);
  const busy=React.useRef(false);
  React.useEffect(()=>{
    const controller=new AbortController();
    setPending(true);setMessage("");
    requestJson<Report>(path+"?month="+encodeURIComponent(month),{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setReport(data);})
      .catch(e=>{if(!controller.signal.aborted)setMessage(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setPending(false);});
    return ()=>controller.abort();
  },[month,reload]);
  React.useEffect(()=>{if(form) dialog.current?.showModal();},[form]);
  React.useEffect(()=>{
    if(form || pending || report?.month!==month || !report.permissions.manage || !report.own.some(w=>w.needsSync))return;
    // Let the month picker settle. The server also deduplicates requests from other tabs.
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      requestJson(path,{method:"POST",body:JSON.stringify({kind:"ensureSelf",month}),signal:controller.signal})
        .then(()=>{if(!controller.signal.aborted)setReload(x=>x+1);})
        .catch(e=>{if(!controller.signal.aborted)setMessage(e.message);});
    },500);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[month,report,pending,form]);
  React.useEffect(()=>{
    if(form || pending || !report || ![...report.own,...report.customers].some(w=>w.state==="pending" || w.state==="running"))return;
    const timer=setTimeout(()=>setReload(x=>x+1),5000);
    return ()=>clearTimeout(timer);
  },[form,pending,report]);
  const open=(kind:keyof typeof titles,customer?:Customer)=>{setMessage("");setIdentity(null);setForm({kind,customer});};
  const close=()=>{if(!busy.current){setForm(null);setMessage("");}};
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!form || busy.current || report?.month!==month) return;
    const values=new FormData(e.currentTarget);
    const count=String(values.get("orders")??"").trim();
    if(form.kind==="orders" && !/^\d{1,8}$/.test(count)){setMessage("请填写 0 到 99999999 之间的整数。");return;}
    busy.current=true;setWriting(true);setMessage("");
    try {
      const binding=form.kind==="bind";
      const testing=binding && !identity;
      const body={kind:testing?"test":form.kind,month:binding?String(values.get("month")):month,id:form.customer?.id,revision:form.customer?.revision,
        ...(binding?{baseUrl:values.get("baseUrl"),warehouseCode:values.get("warehouseCode"),
          appKey:values.get("appKey"),appToken:values.get("appToken"),company:identity?.company,
          confirmedOrigin:identity?.origin,confirmedWarehouse:identity?.warehouse}:{}),
        name:values.get("name"),received:values.get("received"),evidence:values.get("evidence"),
        orders:form.kind==="orders"?Number(count):undefined};
      const result=await requestJson<{info:Identity}>(path,{method:"POST",body:JSON.stringify(body)});
      if(testing){setIdentity(result.info);return;}
      if(binding && !form.customer)setMonth(body.month);
      setForm(null);setReport(null);setReload(x=>x+1);
    } catch(e) {setMessage(e instanceof Error?e.message:"保存失败，请刷新后核对。");}
    finally { busy.current=false; setWriting(false); }
  }
  const data=report?.month===month?report:null;
  const syncing=(w:MonthWarehouse)=>w.state==="pending" || w.state==="running" || (w.needsSync && !message);
  const updating=data?.own.filter(syncing)??[];
  const uncovered=data?.own.filter(w=>!w.complete && !syncing(w))??[];
  const previous=data?.own.filter(w=>w.stale && w.complete && !syncing(w))??[];
  const selected=form?.customer;
  const linked=Boolean(selected?.syncStarts && selected.syncStarts<=month);
  const title=form?.kind==="orders" && linked?"核定实发单量":form?.kind==="bind" && selected?.bound?"更换授权密钥":form?titles[form.kind]:"";
  return <section className="ru-month" aria-label="俄罗斯仓月结">
    <header><p>按实际出库月份统计，每仓同一出库单只计一次。</p>
      <div className="ru-tools"><input aria-label="统计月份" type="month" min="2000-01" max={localDay().slice(0,7)} value={month}
        onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/>
        <button disabled={pending} onClick={()=>setReload(x=>x+1)}><RefreshCw size={15}/>刷新</button></div></header>
    {message && !form && <p className="ru-warning" role="alert">{message}</p>}
    {pending && !data && <p role="status">正在核对各仓实发单量和收款记录…</p>}
    {data && <>
      <div className="ru-stats">
        <article><span>{data.total===null?"俄罗斯已取数小计":"俄罗斯合计实发单量"}</span><strong>{fmt(data.total??data.knownTotal)}</strong>
          <small>{data.total===null?"部分仓库待核，暂列小计":data.own.some(w=>w.stale)?"含上次成功数据":month===localDay().slice(0,7)?"本月累计 · 单":"自然月合计 · 单"}</small></article>
        <article><span>自营仓实发</span><strong>{fmt(data.selfOrders)}</strong>
          <small>{data.own.map(w=>w.name.replace("俄罗斯","")+" "+fmt(w.orders)+(w.complete?"":"（待核）")).join("　")}</small></article>
        <article><span>客户仓实发</span><strong>{fmt(data.customerOrders)}</strong>
          <small>{data.missing?data.missing+" 个仓待登记或复核":data.customers.length+" 个客户仓"}</small></article>
        <article><span>客户仓储费已收款</span><strong>{data.customers.length?data.paid+" / "+data.customers.length:"—"}</strong>
          <small>{data.customers.length?"按财务确认记录统计":"本月无客户仓需要确认"}</small></article>
      </div>
      {updating.length>0 && <p role="status" className="ru-progress">{updating.map(w=>w.name).join("、")} 正在核对费用。仓储费按账单显示，订单操作费在该仓全部订单核对完后自动更新。无需重复提交。</p>}
      {uncovered.length>0 && <p className="ru-warning">{uncovered.map(w=>w.name).join("、")} 尚未覆盖整段出库日期。{data.permissions.manage?(updating.length?"请等当前任务结束后重新核对。":"可通过「重新核对自营仓」按月补取订单和费用。"):"请联系月结管理人员补取订单和费用。"}</p>}
      {previous.length>0 && <p className="ru-warning">{previous.map(w=>w.name+"（"+(w.asOf?localTime(w.asOf):"时间待核")+"）").join("、")} 本次同步异常，已沿用上次成功数据。</p>}
      <WarehouseBreakdown key={month} own={data.own} customers={data.customers} month={month} manage={data.permissions.manage} onSync={()=>open("self")}/>
      <section className="ru-sheet">
        <header><div><h3>客户仓单量与收款</h3><p>每天 05:00 更新实发单量，月初前三天复核上月。客户仓数据仅用于月结。</p></div>
        <div className="ru-tools">
        {data.permissions.manage && <button onClick={()=>open("add")}><Plus size={16}/>登记客户仓</button>}
        {data.permissions.authorize && <button className="ru-main" onClick={()=>open("bind")}><Warehouse size={16}/>授权客户仓</button>}
        </div></header>
        {data.customers.length===0?<div className="ru-empty"><Warehouse size={27}/><strong>本月没有在用的客户仓</strong>
          <p>合计单量仅包含俄罗斯 1 仓和 2 仓。已停用仓的历史记录单独保留。</p></div>:
          <div className="ru-scroll"><table><thead><tr><th>客户仓</th><th>自动单量</th><th>核定单量</th><th>月结单量</th><th>同步状态</th><th>收款状态</th><th>收款日期与依据</th><th>操作</th></tr></thead>
          <tbody>{data.customers.map(w=><tr key={w.id}><td><b>{w.name}</b><small>{w.bound?"已授权":w.syncStarts?"已解除授权":"手动登记"}</small>
            {w.company && <small>{w.company} · {w.warehouse}</small>}</td>
            <td>{w.autoOrders==null?"—":fmt(w.autoOrders)}</td>
            <td>{w.manualOrders==null?"—":fmt(w.manualOrders)}{w.reason && <small>{w.reason}</small>}{w.manualActor && w.manualAt && <small>{w.manualActor} · {localTime(w.manualAt)}</small>}</td>
            <td><strong>{w.orders===null?"待登记":fmt(w.orders)}</strong>{w.state==="error" && w.manualOrders==null && <small>待复核</small>}</td>
            <td><span className={w.state==="error"?"ru-failed":""}>{w.state?stateLabel[w.state]:"—"}</span>
              {w.syncedAt && <small>上次成功 {localTime(w.syncedAt)}</small>}{w.message && <small className="ru-failed">{w.message}</small>}</td>
            <td><span className={"ru-state "+w.payment}>{w.payment==="paid" && <CheckCircle2 size={14}/>}{payment[w.payment]}</span></td>
            <td>{w.received||"—"}{w.evidence && <small>{w.evidence}</small>}{w.actor && <small>{w.actor}</small>}</td>
            <td><div className="ru-actions">
              {data.permissions.authorize && !w.stops && <button onClick={()=>open("rename",w)}>改名</button>}
              {data.permissions.manage && <button onClick={()=>open("orders",w)}>{w.syncStarts && w.syncStarts<=month?"核定单量":"填单量"}</button>}
              {data.permissions.manage && w.autoOrders!=null && w.manualOrders!=null && <button onClick={()=>open("automatic",w)}>恢复自动</button>}
              {data.permissions.manage && w.bound && w.syncStarts && w.syncStarts<=month && <button disabled={w.state==="pending" || w.state==="running"} onClick={()=>open("recount",w)}>重新统计</button>}
              {data.permissions.finance && <><button onClick={()=>open("paid",w)}>{w.payment==="paid"?"更正收款":"确认收款"}</button>
              {w.payment!=="unpaid" && <button onClick={()=>open("unpaid",w)}>标为未结</button>}</>}
              {data.permissions.authorize && !w.stops && <button onClick={()=>open("bind",w)}>{w.bound?"更换密钥":"绑定授权"}</button>}
              {data.permissions.authorize && w.bound && <button onClick={()=>open("unbind",w)}>解除授权</button>}
              {data.permissions.manage && !w.stops && (!w.bound || data.permissions.authorize) && <button onClick={()=>open("stop",w)}>停用</button>}
              {!data.permissions.manage && !data.permissions.finance && "只读"}
            </div></td></tr>)}</tbody></table></div>}
      </section>
      <footer>自营单量更新于 {data.asOf?new Date(data.asOf).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"待同步"}（北京时间）。客户仓未登记的单量不会按零计算。</footer>
    </>}
    {form && <dialog ref={dialog} aria-label={title} onCancel={e=>{e.preventDefault();close();}}>
      <form onSubmit={submit} autoComplete="off"><h3>{title}</h3>
        {form.kind!=="bind" && form.kind!=="self" && <p>{month}　{form.customer?.name || "从本月开始计入客户仓"}</p>}
        {form.kind==="rename" && <><label>仓库名称<input required name="name" autoFocus maxLength={60} defaultValue={selected?.name}/></label><p>所有月份统一显示新名称，仓库编码、授权、核定单量和收款记录保持不变。</p></>}
        {form.kind==="self" && <p>从自营 1 仓和 2 仓重新读取 {month} 的出库单、SKU 和费用。后台核对期间保留已有数据，仅更新本页。</p>}
        {form.kind==="bind" && <fieldset disabled={writing} onChange={()=>{setIdentity(null);setMessage("");}}>
          <p>使用客户独立的 YunWMS 账号，仅汇总实发单量。密钥加密保存，授权后不再显示。</p>
          {selected?<b>{selected.name}</b>:<label>客户仓名称<input name="name" autoFocus required maxLength={60} placeholder="填写对账使用的名称"/></label>}
          <label>开始统计月份<input name="month" type="month" required min={selected?.starts||"2000-01"} max={localDay().slice(0,7)} defaultValue={selected?.syncStarts||month} readOnly={!!selected?.syncStarts}/></label>
          <label>YunWMS 接口地址<input name="baseUrl" type="url" required defaultValue={selected?.origin} readOnly={!!selected?.origin} placeholder="https://fsdd.yunwms.com"/></label>
          <label>仓库编码<input name="warehouseCode" required maxLength={80} defaultValue={selected?.warehouse} readOnly={!!selected?.warehouse}/></label>
          <label>AppKey<input type="password" autoComplete="new-password" name="appKey" required maxLength={256}/></label>
          <label>AppToken<input type="password" autoComplete="new-password" name="appToken" required maxLength={256}/></label>
          {identity && <div className="ru-tested" role="status"><b>连接成功，请核对账号和仓库</b><div>{identity.companyName}（{identity.company}）</div><div>{identity.warehouseName}（{identity.warehouse}）</div></div>}
        </fieldset>}
        {form.kind==="unbind" && <p>将删除保存的密钥并停止自动同步，保留历史单量和收款记录。仍可手工登记。</p>}
        {form.kind==="recount" && <p>重新读取所选月份的实发订单，已核定的单量不会被覆盖。</p>}
        {form.kind==="automatic" && <p>本月将改用自动统计的 {fmt(selected?.autoOrders??null)} 单，保留历次核定记录。</p>}
        {form.kind==="add" && <label>客户仓名称<input required name="name" maxLength={60} autoFocus placeholder="填写对账使用的仓库名称"/></label>}
        {form.kind==="orders" && <label>本月实发订单数<input required name="orders" type="number" min={0} max={99999999} step={1} autoFocus defaultValue={form.customer?.orders??""} placeholder="无出库请填 0"/></label>}
        {form.kind==="orders" && linked && <label>核定原因<input required name="evidence" maxLength={100} placeholder="例如客户已确认的对账差异"/></label>}
        {form.kind==="paid" && <label>实际收款日期<input required type="date" name="received" max={localDay()} defaultValue={form.customer?.received||""}/></label>}
        {(form.kind==="paid" || form.kind==="unpaid") && <label>{form.kind==="paid"?"收款凭据编号":"未结原因或更正说明"}<input name="evidence" required maxLength={100} placeholder="仅填对账依据，请勿录入银行账号"/></label>}
        {form.kind==="stop" && <p>所选月份起不再统计此仓。{selected?.bound?"停用后将同时解除授权并删除密钥。":""}此前的单量及收款记录会保留。请确认所选月及以后没有已登记的业务。</p>}
        {message && <p className="ru-warning" role="alert">{message}</p>}
        <div className="ru-tools"><button type="button" disabled={writing} onClick={close}>取消</button><button className="ru-main" disabled={writing}>{writing?"处理中…":form.kind==="bind"?(identity?"确认授权":"测试连接"):title}<ArrowUpRight size={15}/></button></div>
      </form></dialog>}
  </section>;
}
