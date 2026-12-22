import React from "react";
import { Ban, RefreshCw, Search } from "lucide-react";
import { requestJson } from "./api";
import "./access-audit.css";

export type Trace = { id: string; username: string; ip: string; at: string };
type Entry = { id:string; at:string; username:string; displayName:string; ip:string; kind:string; status:number; label:string;
  loginId:string; method?:string; path?:string; flags?:string[]; flagged:boolean; count?:number; bytes?:number; duration?:number;
  client?:string; filters?:Record<string,string>; items?:[string,string,number|null][]; subject?:string; sku?:string };
type History = {entries:Entry[]; total:number; flagged:number; blocked:number; page:number; pageSize:number;
  canManageBlocks:boolean; clientIp:string; dropped:number; quarters:number};
type Rule = {id:string;ip:string;reason:string;by:string;at:string};
type Rules = {entries:Rule[];clientIp:string;canManageBlocks:boolean};
const kinds:Record<string,string>={page:"页面访问",product:"商品详情",read:"接口读取",request:"接口操作",click:"附件操作",export:"发起导出",download:"文件请求",blocked:"黑名单拦截"};
const format=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"medium",hour12:false});
const time=(at:string)=>format.format(new Date(at));
const defaults={q:"",ip:"",from:"",to:"",kind:"",loginId:"",page:1};
const errorMessage=(e:unknown)=>e instanceof Error?e.message:"请求失败，请重试。";

export function reportActivity(kind:string,page:string,subject="",sku="") {
  void requestJson("/api/access-audit/event",{method:"POST",keepalive:true,body:JSON.stringify({kind,page,subject,sku})}).catch(()=>{});
}

export function usePageAudit(enabled:boolean,view:string,userId:string) {
  React.useEffect(()=>{
    if(!enabled || !userId) return;
    const pending=window.setTimeout(()=>reportActivity("page",view),0);
    const clicked=(event:MouseEvent)=>{
      const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>("a[download]"):null;
      if(!link) return;
      const label=link.download || link.textContent?.trim() || "文件";
      reportActivity(/\.(?:csv|xlsx?|tsv)$/i.test(label)?"export":"click",view,label,link.dataset.auditSku);
    };
    document.addEventListener("click",clicked,true);
    return ()=>{window.clearTimeout(pending);document.removeEventListener("click",clicked,true)};
  },[enabled,view,userId]);
}

const blockLabel=(ip:string,clientIp:string)=>ip && ip!==clientIp;
function EventDetail({row}:{row:Entry}) {
  const items=row.items || [];
  return <details className="aa-details"><summary>查看明细</summary>
    {row.client && <p>客户端　{row.client}　{row.duration} ms</p>}
    {row.loginId && <p>登录编号　{row.loginId}</p>}
    {row.filters && Object.entries(row.filters).map(([key,value])=><p key={key}>{key}　{value}</p>)}
    {row.subject && <p>{row.sku}　{row.subject}</p>}
    {!row.method && <p>浏览器上报。附件操作和导出事件仅证明触发了界面操作。</p>}
    {items.length>0 && <><p>本次返回的 SKU 和名称{(row.count||0)>items.length?"（仅展示前 500 条）":""}</p>
      <ol>{items.map(([sku,name,files],i)=><li key={i}>{sku}　{name}{typeof files==="number"?" · "+files+" 个附件链接":""}</li>)}</ol></>}
  </details>;
}

export function AccessAuditPanel({trace,onBlock,onTrace}:{trace?:Trace;onBlock:(ip:string)=>void;onTrace:(trace?:Trace)=>void}) {
  const [draft,setDraft]=React.useState({...defaults,loginId:trace?.id||"",ip:trace?.id?"":trace?.ip||""});
  const [filters,setFilters]=React.useState(draft);
  const [result,setResult]=React.useState<History>();
  const [error,setError]=React.useState("");
  const [loading,setLoading]=React.useState(false);
  React.useEffect(()=>{
    const controller=new AbortController();
    const params=new URLSearchParams({...filters,page:String(filters.page)});
    setLoading(true);setError("");setResult(undefined);
    requestJson<History>("/api/access-audit?"+params,{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setResult(data)})
      .catch(e=>{if(!controller.signal.aborted)setError(errorMessage(e))})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[filters]);
  const pages=Math.ceil((result?.total||0)/50)||1;
  const input=(key:"q"|"ip"|"from"|"to",label:string,type="text",hint="")=><label>{label}
    <input type={type} placeholder={hint} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})} /></label>;
  return <section className="panel aa-panel">
    <div className="aa-line"><div><strong>访问记录</strong><small>北京时间 · 服务端记录实际请求，浏览器上报页面与点击。异常标记仅供核查。</small></div>
      <button className="ghost-button" disabled={loading} onClick={()=>setFilters({...filters})}><RefreshCw size={15}/>刷新</button></div>
    {trace?.id && <div className="aa-context">同一会话　{trace.username}　{trace.at ? time(trace.at) : ""}　{trace.ip}
      <button className="ghost-button" onClick={()=>onTrace(undefined)}>退出本次登录</button></div>}
    <form className="aa-form" onSubmit={e=>{e.preventDefault();setFilters({...draft,page:1})}}>
      {input("q","关键词","search","账号、SKU、模块、客户端")}{input("ip","来源 IP","text","精确匹配")}
      <label>事件类型<select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value})}>
        <option value="">全部事件</option><option value="flagged">需核查</option><option value="failed">未成功请求</option><option value="reads">成功读取</option>
        {Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {input("from","开始日期","date")}{input("to","结束日期","date")}
      <button className="sync-button" type="submit"><Search size={15}/>查询</button>
      <button type="button" className="ghost-button" onClick={()=>{setDraft(defaults);setFilters({...defaults});onTrace(undefined)}}>重置</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {loading && <p role="status">正在读取访问记录…</p>}
    {result && <>
      <div className="aa-line aa-stats"><b>共 {result.total} 条　 ·　需核查 {result.flagged} 条　 ·　已拦截 {result.blocked} 次</b>
        <small>保留当前季度和前 {result.quarters} 个完整季度</small></div>
      {!!result.dropped && <p role="alert">本进程中有 {result.dropped} 条记录因写入队列已满未保存。</p>}
      {!result.entries.length?<p className="aa-empty">{trace?.id?"本次登录没有关联记录。上线前签发的会话无法追溯，可改按账号或 IP 查询上线后的记录。":"没有符合条件的访问记录。"}</p>:
      <div className="login-audit-table-wrap"><table className="login-audit-table aa-table"><thead><tr>
        <th>时间</th><th>账号 / IP</th><th>类型</th><th>页面或接口</th><th>结果 / 返回量</th><th>操作</th></tr></thead>
        <tbody>{result.entries.map(row=><tr key={row.id}>
          <td>{time(row.at)}</td><td>{row.username||"未识别账号"} {row.displayName!==row.username?row.displayName:""}<small>{row.ip||"来源未识别"}</small></td>
          <td>{kinds[row.kind]||row.kind}<small>{row.method?"服务端":"浏览器上报"}</small></td>
          <td><b>{row.label}</b><small>{row.method?row.method+" "+row.path:[row.sku,row.subject].filter(Boolean).join(" · ")}</small>
            {row.flagged&&<span className="aa-warning">{row.flags?.join(" · ")}</span>}<EventDetail row={row}/></td>
          <td>{row.method?"HTTP "+row.status:"已上报"}{row.count!==undefined && <small>{row.count} 条</small>}
            {row.bytes!=null&&<small>{row.bytes.toLocaleString()} 字节</small>}</td>
          <td>{row.loginId&&!trace?.id&&<button className="aa-link" onClick={()=>onTrace({id:row.loginId,username:row.username,ip:row.ip,at:""})}>同次访问</button>}
            {result.canManageBlocks&&row.kind!=="blocked"&&blockLabel(row.ip,result.clientIp)&&<button className="aa-link aa-red" onClick={()=>onBlock(row.ip)}>封禁 IP</button>}</td>
        </tr>)}</tbody></table></div>}
      <div className="aa-line aa-paging">第 {result.page} / {pages} 页
        <button className="ghost-button" disabled={result.page<=1} onClick={()=>setFilters({...filters,page:result.page-1})}>上一页</button>
        <button className="ghost-button" disabled={result.page>=pages} onClick={()=>setFilters({...filters,page:result.page+1})}>下一页</button></div>
    </>}
  </section>;
}

export function BlocklistPanel({address,onInspect}:{address:string;onInspect:(ip:string)=>void}) {
  const [data,setData]=React.useState<Rules>();
  const [ip,setIp]=React.useState(address);
  const [reason,setReason]=React.useState("");
  const [error,setError]=React.useState("");
  const [message,setMessage]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const load=React.useCallback(async (body?:object)=>{
    setBusy(true);setError("");setMessage("");
    try {
      const updated=await requestJson<Rules>("/api/ip-blocklist",body?{method:"POST",body:JSON.stringify(body)}:undefined);
      setData(updated);
      if(body){setMessage("黑名单已更新。");setIp("");setReason("")}
    } catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  },[]);
  React.useEffect(()=>{void load()},[load]);
  return <section className="panel aa-panel">
    <div className="aa-line"><div><strong>已封禁 {data?.entries.length??"—"} 个 IP</strong>
      <small>封禁对该 IP 的所有账号和已有会话生效，直至管理员解除。共用网络的同事也会受到影响。</small></div>
      <button className="ghost-button" disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/>刷新</button></div>
    {data?.canManageBlocks&&<form className="aa-form aa-ban" onSubmit={e=>{e.preventDefault();
      if(window.confirm("确认封禁 "+ip.trim()+"？该 IP 下所有账号都将无法访问中台。")) void load({action:"add",ip:ip.trim(),reason:reason.trim()})}}>
      <label>来源 IP<input required autoComplete="off" maxLength={64} value={ip} onChange={e=>setIp(e.target.value)} placeholder="单个 IPv4 或 IPv6 地址"/></label>
      <label>封禁原因<input required maxLength={160} value={reason} onChange={e=>setReason(e.target.value)} placeholder="记录核查依据，便于后续复查"/></label>
      <button type="submit" className="ghost-button aa-red" disabled={busy||!ip.trim()||!reason.trim()||ip.trim()===data.clientIp}><Ban size={15}/>加入黑名单</button>
    </form>}
    {data && <small>当前来源 IP　{data.clientIp||"未识别"}　 ·　{data.canManageBlocks?"请核对地址后再封禁。":"当前账号仅可查看。"}</small>}
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {data && (data.entries.length?<div className="login-audit-table-wrap"><table className="login-audit-table"><thead><tr><th>来源 IP</th><th>封禁原因</th><th>操作人</th><th>封禁时间（北京）</th><th>操作</th></tr></thead>
      <tbody>{data.entries.map(row=><tr key={row.id}><td>{row.ip}</td><td>{row.reason}</td><td>{row.by}</td><td>{time(row.at)}</td>
        <td><button className="aa-link" onClick={()=>onInspect(row.ip)}>访问记录</button>
          {data.canManageBlocks&&<button className="aa-link" disabled={busy} onClick={()=>{if(window.confirm("确认解除对 "+row.ip+" 的封禁？"))void load({action:"remove",id:row.id,ip:row.ip})}}>解除封禁</button>}</td></tr>)}</tbody></table></div>:<p className="aa-empty">当前没有封禁的 IP。</p>)}
  </section>;
}
