import React, { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ChartNoAxesCombined, CircleAlert, Coins, RefreshCw, Settings2, X } from "lucide-react";
import { requestJson } from "../api";
import { makeWorkbook } from "../stockup/cost-settlement-export";
import "./shop-wallet.css";

type Currency = "IDR" | "MYR";
type Row = {
  key:string; name:string; site:"ID"|"MY"; currency:Currency; group:string; owner:string;
  status:string; stale:boolean; valid:boolean; available:boolean; advice:string;
  lastAt:string|null; successAt:string|null; amount:number|null; delta:number|null;
  threshold:number|null; override:number|null; cny:number|null; rateDate:string|null; rate:number|null;
};
type Cycle = {started:string; attempts:number; successes:number; blocked:number; seconds:string; minutes:string};
type Summary = {rows:Row[]; cycles:Cycle[]; rules:Record<Currency,number|null>; online:boolean; manage:boolean; canSetGlobal:boolean};
type Entry = {at:string; amount:string|null; code:string; trigger:string; durationMs:number};
const countries = {ID:"印度尼西亚",MY:"马来西亚"};
const states:Record<string,string> = {ok:"采集成功",pending:"待首次采集",identity:"身份待核实",login:"需要登录",verification:"需要安全验证",password:"需选择保存的密码",timeout:"页面超时",window:"窗口不可用",layout:"余额未识别",currency:"币种或金额异常",resource:"负载过高",failed:"采集失败"};
const advice:Record<string,string> = {ready:"建议提款",below:"未达门槛",unset:"未设门槛",hold:"暂不判断"};
const stamp = (s:string|null) => s ? new Date(s).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}) : "—";
const day = (n=0) => new Date(Date.now()+28800000-n*86400000).toISOString().slice(0,10);
const money = (v:number|null,c="CNY")=>v===null?"—":new Intl.NumberFormat("zh-CN",{minimumFractionDigits:c==="IDR"?0:2,maximumFractionDigits:c==="IDR"?0:2}).format(v);
const state = (r:Row)=>r.stale?"余额已过期":states[r.status]||"未更新";
const rank=(a:Row,b:Row)=>Number(b.advice==="ready")-Number(a.advice==="ready") || Number(b.valid)-Number(a.valid) || (b.cny??-1)-(a.cny??-1);
const post=<T,>(action:string,body:object)=>requestJson<T>("/api/shop-wallet/"+action,{method:"POST",body:JSON.stringify(body)});
function total(rows:Row[]){
  const missing=rows.filter(r=>r.cny===null);
  const sum=(items:Row[])=>items.reduce((n,r)=>n+(r.amount??0),0);
  const orig=(items:Row[])=>["IDR","MYR"].flatMap(c=>{const a=items.filter(r=>r.currency===c);return a.length?[money(sum(a),c)+" "+c]:[]}).join(" · ");
  return {cny:rows.length>missing.length?"¥"+money(rows.reduce((n,r)=>n+(r.cny??0),0)):"—",orig:orig(rows),missing:orig(missing)};
}
function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  return <dialog className="sw-modal" ref={ref} aria-label={title} onCancel={close}>
    <header><strong>{title}</strong><button aria-label="关闭" onClick={close}><X size={16}/></button></header>{children}
  </dialog>;
}
function History({row,close}:{row:Row;close:()=>void}){
  const [from,start]=useState(day(29)),[to,end]=useState(day());
  const [items,set]=useState<Entry[]>([]),[message,msg]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    set([]);msg("正在读取历史…");
    requestJson<{items:Entry[]}>("/api/shop-wallet/history?"+new URLSearchParams({key:row.key,from,to}),{signal:controller.signal,cache:"no-store"})
      .then(data=>{if(!controller.signal.aborted){set(data.items);msg(data.items.length?"":"这段时间没有采集记录")}})
      .catch(e=>{if(!controller.signal.aborted)msg(e.message)});
    return ()=>controller.abort();
  },[row.key,from,to]);
  const points=items.filter(i=>i.code==="ok").map(i=>Number(i.amount)).reverse();
  const low=Math.min(...points),high=Math.max(...points);
  const xy=points.map((v,i)=>[points.length===1?320:10+i*620/(points.length-1),high===low?60:108-(v-low)*96/(high-low)]);
  return <Modal title={row.name+" · 余额趋势"} close={close}>
    <div className="sw-bar">{[7,30,90].map(n=><button key={n} className={from===day(n-1)&&to===day()?"sel":""} onClick={()=>{start(day(n-1));end(day())}}>{n} 天</button>)}
      <input aria-label="开始日期" type="date" value={from} max={to} onChange={e=>start(e.target.value)}/> 至
      <input aria-label="结束日期" type="date" value={to} min={from} max={day()} onChange={e=>end(e.target.value)}/></div>
    {points.length>0&&<div className="sw-chart">成功采集 {points.length} 次 · 最低 {money(low,row.currency)}　最高 {money(high,row.currency)} {row.currency}
      <svg viewBox="0 0 640 120" role="img" aria-label="按成功采集顺序显示余额变化"><path d="M0 12H640M0 60H640M0 108H640" stroke="#d8e3f3" fill="none"/>
        <polyline points={xy.map(a=>a.join(",")).join(" ")} stroke="#1763ca" strokeWidth="2.5" fill="none"/>
        {xy.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="#1763ca"><title>{money(points[i],row.currency)}</title></circle>)}</svg>
      仅展示成功采集的余额变化，减少金额可能包含退款、扣费等。</div>}
    <div className="sw-scroll"><table><thead><tr><th>采集时间（北京）</th><th>余额 · {row.currency}</th><th>结果</th><th>来源</th><th>耗时</th></tr></thead>
      <tbody>{items.map((i,k)=><tr key={k}><td>{stamp(i.at)}</td><td>{i.amount===null?"—":money(Number(i.amount),row.currency)}</td><td>{states[i.code]}</td><td>{i.trigger==="manual"?"手动":"定时"}</td><td>{(i.durationMs/1000).toFixed(1)} 秒</td></tr>)}</tbody></table></div>
    {message&&<p>{message}</p>}
  </Modal>;
}
function Rule({row,data,close,saved}:{row?:Row;data:Summary;close:()=>void;saved:()=>void}){
  const [c,choose]=useState<Currency>(row?.currency||"IDR");
  const initial=(cur:Currency)=>String((row?row.override:data.rules[cur])??"");
  const [value,edit]=useState(initial(c)),[error,msg]=useState(""),[busy,wait]=useState(false);
  return <Modal title={row?row.name+" · 单店门槛":"提款提醒设置"} close={close}>
    <form onSubmit={async e=>{e.preventDefault();wait(true);try{await post("rule",{key:row?.key||c,value:value.trim()||null});saved()}catch(e){msg((e as Error).message)}finally{wait(false)}}}>
      {!row&&<div className="sw-bar">{(["IDR","MYR"] as Currency[]).map(cur=><button key={cur} className={c===cur?"sel":""} type="button" onClick={()=>{choose(cur);edit(initial(cur));msg("")}}>{cur==="IDR"?"印尼盾":"马来西亚林吉特"} · {cur}</button>)}</div>}
      <p>{row?"留空后沿用币种门槛，当前为 "+money(data.rules[c],c)+" "+c:"适用于未单独设置门槛的店铺。留空后不提醒。每次保存当前币种。"}</p>
      <label>提醒门槛（{c}） <input inputMode="decimal" value={value} placeholder={c==="IDR"?"输入正整数":"最多两位小数"} onChange={e=>edit(e.target.value)} /></label>
      <p>余额达到门槛时显示建议，不会自动提款。</p>{error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>保存设置</button></form>
  </Modal>;
}
export default function ShopWallet(){
  const [data,set]=useState<Summary>(),[history,show]=useState<Row>(),[rule,configure]=useState<Row|"global">();
  const [filters,filter]=useState<Record<string,string>>({}),[notice,msg]=useState(""),[busy,wait]=useState(false);
  const serial=useRef(0);
  async function load(){
    const n=++serial.current;
    try{const result=await requestJson<Summary>("/api/shop-wallet",{cache:"no-store"});if(n===serial.current)set(result)}
    catch(e){if(n===serial.current){set(undefined);show(undefined);configure(undefined);msg((e as Error).message)}}
  }
  useEffect(()=>{void load();const timer=setInterval(()=>{if(!document.hidden)void load()},60000);return ()=>{clearInterval(timer);serial.current++}},[]);
  if(!data)return <div className="sw-box">{notice||"正在读取店铺余额…"}</div>;
  const dims:Record<string,(r:Row)=>string>={"国家":r=>countries[r.site],"项目组":r=>r.group||"未分组","负责人":r=>r.owner||"未指定","店铺":r=>r.name,"提款提醒":r=>advice[r.advice],"采集状态":state};
  const rows=data.rows.filter(r=>Object.entries(dims).every(([label,get])=>!filters[label]||filters[label]===get(r))).sort(rank);
  const valid=rows.filter(r=>r.valid),ready=valid.filter(r=>r.advice==="ready"),below=valid.filter(r=>r.advice==="below");
  const errors=rows.filter(r=>!r.valid),retry=errors.filter(r=>r.available&&r.status!=="pending"),available=rows.filter(r=>r.available);
  const sum=total(valid);
  async function action(job:()=>Promise<void>){
    wait(true);msg("");try{await job()}catch(e){msg((e as Error).message)}finally{wait(false)}
  }
  const refresh=(list:Row[])=>action(async()=>{
    const result=await post<{queued:number;existing:number}>("refresh",{keys:list.map(r=>r.key)});
    msg("已加入采集队列 "+result.queued+" 家，已有任务 "+result.existing+" 家。页面每分钟更新。");
  });
  const download=()=>action(async()=>{
    const latest=await post<Summary>("export",{keys:rows.map(r=>r.key)});
    const file=makeWorkbook([{name:"店铺余额",rows:[["店铺","国家","项目组","负责人","币种","最近成功余额","参考人民币","较昨日","原币门槛","提款提醒","采集状态","最近尝试（北京时间）","最近成功（北京时间）","汇率日期","计入有效余额"],
      ...latest.rows.sort(rank).map(r=>[r.name,countries[r.site],r.group,r.owner,r.currency,r.amount,r.cny,r.delta,r.threshold,advice[r.advice],state(r),stamp(r.lastAt),stamp(r.successAt),r.rateDate,r.valid?"是":"否"])]}]);
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([new Uint8Array(file)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));a.download="店铺余额-"+day()+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  });
  return <div className="sw-page">
    <div className="sw-bar"><b><Coins size={17}/> Shopee 钱包</b><span className="sw-grow">{data.online?"采集端在线":"采集端离线"}　每天 14:30 随日报采集 · 北京时间</span>
      <button onClick={()=>{msg("");void load()}}><RefreshCw size={14}/>更新页面</button>
      {data.canSetGlobal&&<button onClick={()=>configure("global")}><Settings2 size={15}/>提醒设置</button>}
      <button disabled={busy||!rows.length} onClick={download}><ArrowDownToLine size={15}/>导出 Excel</button></div>
    <div className="sw-cards">
      <article><span>有效余额合计 · 人民币参考</span><strong>{sum.cny}</strong><span>{sum.orig||"暂无有效余额"}</span></article>
      <article><span>建议提款</span><strong>{ready.length} 家</strong><span>{total(ready).cny}　{total(ready).orig}</span></article>
      <article><span>未达门槛</span><strong>{below.length} 家</strong><span>{total(below).cny}　{valid.length-ready.length-below.length} 家未设门槛</span></article>
      <article><span>采集异常</span><strong>{errors.filter(r=>r.status!=="pending").length} 家</strong><span>待首次采集 {errors.filter(r=>r.status==="pending").length} 家 · 过期 {errors.filter(r=>r.stale).length} 家</span></article>
    </div>
    {sum.missing&&<div className="sw-note"><CircleAlert size={15}/> 缺少汇率，以下余额未折算人民币　{sum.missing}</div>}
    <section className="sw-box">
      <div className="sw-filters">{Object.entries(dims).map(([label,get])=><label key={label}>{label}<select value={filters[label]||""} onChange={e=>filter({...filters,[label]:e.target.value})}><option value="">全部{label}</option>{[...new Set(data.rows.map(get))].sort().map(s=><option key={s}>{s}</option>)}</select></label>)}
        <button onClick={()=>filter({})}>重置</button></div>
      <div className="sw-bar"><span className="sw-grow">共 {rows.length} 家 · 有效 {valid.length} 家　按原币判断，仅作提醒</span>
        {data.manage&&<><button disabled={!data.online||busy||!retry.length} onClick={()=>refresh(retry)}>重试异常店铺（{retry.length}）</button>
          <button className="primary" disabled={!data.online||busy||!available.length} onClick={()=>refresh(available)}>采集筛选店铺（{available.length}）</button></>}</div>
      {notice&&<div role="status" className="sw-note">{notice}</div>}
      <div className="sw-scroll"><table><thead><tr>{["店铺 / 国家","钱包余额","折合人民币","较昨日（原币）","提款提醒","采集状态","最近成功（北京）","操作"].map(s=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.key}><td><button className="link" onClick={()=>show(r)}>{r.name}</button><small>{countries[r.site]} · {r.group||"未分组"} · {r.owner||"未指定"}</small></td>
          <td><strong>{money(r.amount,r.currency)}</strong> {r.currency}<small>{!r.valid&&r.amount!==null?"上次成功，未计入合计":""}</small></td>
          <td>{r.cny===null?"—":"¥"+money(r.cny)}<small>{r.amount!==null?(r.rateDate||"缺少汇率"):""}</small></td>
          <td>{r.delta!==null&&r.delta>0?"+":""}{money(r.delta,r.currency)}</td>
          <td><span className={"sw-tag "+r.advice}>{advice[r.advice]}</span><small>{r.threshold!==null?(r.override?"单店 ":"门槛 ")+money(r.threshold,r.currency):""}</small></td>
          <td className={r.valid?"good":"muted"}>{state(r)}<small>{r.stale&&r.status!=="ok"?states[r.status]+" · ":""}{r.lastAt?stamp(r.lastAt):""}</small></td>
          <td>{stamp(r.successAt)}</td>
          <td><div className="sw-actions"><button className="link" onClick={()=>show(r)}><ChartNoAxesCombined size={14}/>趋势</button>{data.manage&&<>
            <button className="link" disabled={!data.online||busy||!r.available} onClick={()=>refresh([r])}>刷新</button>
            <button className="link" onClick={()=>configure(r)}>门槛</button></>}</div></td></tr>)}</tbody>
      </table></div>
      {!rows.length&&<p>{data.rows.length?"暂时没有符合筛选条件的店铺":"暂无授权店铺，请联系管理员检查店铺范围。"}</p>}
      <p>采集失败或超过 24 小时未更新的店铺保留上次余额，暂停提款判断。昨日变化以昨天最后一次成功采集为准。</p>
      {data.cycles?.length>0&&<details style={{marginTop:14}}><summary>最近 3 次定时采集 · 全部授权店铺</summary>
        {data.cycles.map(c=><p key={c.started}>{stamp(c.started)}　已回传 {c.attempts} 家，成功 {c.successes} 家（{Math.round(c.successes*100/c.attempts)}%），登录或验证受阻 {c.blocked} 家，钱包步骤平均 {c.seconds} 秒，合计 {c.minutes} 分钟。</p>)}
      </details>}
    </section>
    {history&&<History row={history} close={()=>show(undefined)}/>}
    {rule&&<Rule data={data} row={rule==="global"?undefined:rule} close={()=>configure(undefined)} saved={()=>{configure(undefined);msg("已保存提醒门槛");void load()}}/>}
  </div>;
}
