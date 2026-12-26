import React from "react";
import { Activity, ShieldCheck } from "lucide-react";
import { type CollectorNodeDetail, type CollectorResourcePoint, sendCollectorCommand, updateCollectorNode } from "../api";
import "./node-health.css";

const states = {active:"正在采集", waiting:"等待验证", operator:"员工已接管", protected:"受保护", residue:"待安全回收"};
const status = {normal:"正常",slow:"降速运行",paused:"资源暂停"};
const time = (at:number) => at ? new Date(at).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}) : "—";
const minutes = (ms:number) => Math.max(0,Math.floor(ms/60000));
const hour = 3600000;

function LoadHistory({points}:{points:CollectorResourcePoint[]}) {
  const now=Date.now();
  const x=(at:number)=>Math.max(0,1000-(now-at)*1000/(24*hour));
  const path=(metric:"cpu"|"memory")=>points.map((p,i)=>
    (i && p.at-points[i-1].at<600000?"L":"M")+x(p.at).toFixed(2)+" "+(100-p[metric])).join(" ");
  return <div className="nh-plot">
    <div><b>过去24小时</b> · 5分钟内上报峰值　<span>CPU</span>　<em>内存</em>　暂停时段标橙色</div>
    {points.length<2 ? <p>正在积累负载记录</p> : <>
      <svg role="img" aria-label="过去24小时 CPU 和内存占用，断线区间没有上报" viewBox="0 0 1000 100" preserveAspectRatio="none">
        {[0,50,100].map(y=><line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="#dfe7f1"/>)}
        {points.map((p,i)=>p.state==="paused" && <rect key={i} x={x(p.at)} width={Math.max(1,Math.min(6,x(points[i+1]?.at||now)-x(p.at)))} height="100" fill="#fed7aa"/>)}
        <path d={path("cpu")} stroke="#235cca"/><path d={path("memory")} stroke="#047f70"/>
      </svg>
      <div className="nh-axis">{[24,18,12,6,0].map(h=><small key={h}>{h?time(now-h*hour).slice(0,5):"现在"}</small>)}</div>
    </>}
  </div>;
}

type Props = {
  node:CollectorNodeDetail; stale:boolean; editable:boolean;
  act:(key:string,fn:()=>Promise<string|void>)=>Promise<void>;
};
export function NodeHealth({node,stale,editable,act}:Props) {
  const r=node.health?.resources,w=node.health?.windows, now=Date.now();
  const inactive=stale||!node.online||node.disabled;
  const lookup=new Map(node.stores.map(s=>[s.storeId,s.storeName]));
  const name=(id:string)=>lookup.get(id)||"未识别店铺";
  const policy=node.windowPolicy || {enabled:false,limit:1};
  const enabled=node.autoClosePendingWindow===true;
  const pending=node.commands.find(c=>c.type==="cleanup-windows");
  const pendingNow=pending && ["pending","delivered","running"].includes(pending.status) && now-Date.parse(pending.createdAt)<1800000;
  function change(on:boolean,limit:1|2) {
    void act("windows",async()=>{
      await updateCollectorNode(node.id,{autoClosePendingWindow:on,windowPolicy:{enabled:on,limit}});
      return "已保存本机策略，下次心跳生效。人工打开、已接管和归属不明的窗口受保护。";
    });
  }
  const run=()=>void act("cleanup",async()=>{
    await sendCollectorCommand(node.id,{type:"cleanup-windows"});
    return "已请求一次安全巡检。节点空闲后检查，30 分钟内有效。";
  });
  return <section className="nh" aria-label="运行健康">
    <div className="nh-row"><strong><Activity size={15}/> 运行健康</strong>
      <span>{inactive?"上次记录":r?status[r.state]:"等待资源上报"} · {time(r?.at||0)}</span>
      {editable && <div className="nh-controls">
        <label><input type="checkbox" checked={enabled} disabled={inactive} onChange={e=>change(e.target.checked,policy.limit)}/> 自动回收</label>
        <label>等待验证 <select aria-label="等待验证窗口上限" value={policy.limit} disabled={!enabled||inactive}
          onChange={e=>change(true,e.target.value==="2"?2:1)}><option value="1">最多 1 个</option><option value="2">最多 2 个</option></select></label>
        <button className="cc-btn small" type="button" disabled={inactive||!enabled||!w||!!pendingNow} onClick={run}><ShieldCheck size={14}/>{pendingNow?"等待巡检":"安全回收闲置窗口"}</button>
      </div>}
    </div>
    {r && <div className="nh-metrics">
      <span>CPU <b>{r.cpu}%</b></span><span>内存 <b>{r.memory}%</b></span>
      <span>紫鸟窗口 <b>{w?.total??"—"}</b> <small>{w?.checkedAt?time(w.checkedAt):"未巡检"}</small></span>
      <span>今日回收 <b>{w?.recovered??"—"}</b></span><span>待验证 <b>{w?.pending.length??"—"}</b></span>
    </div>}
    {!inactive && r?.state==="paused" && <p role="status" className="nh-warning">
      {r.alert===2?"请检查高占用程序 · ":r.alert===1?"暂停已超过10分钟 · ":""}暂停开新店 {minutes(now-r.pausedSince)} 分钟，保留心跳和补传。负载稳定后复检紫鸟并续采。
    </p>}
    {!inactive && r?.state==="slow" && <p role="status">优先采集日报，余额及历史补采暂缓。</p>}
    {!inactive && !!r?.recoveredAt && now-r.recoveredAt<1800000 && r.state!=="paused" &&
      <p role="status">{time(r.recoveredAt)} 负载恢复，暂停了 {minutes(r.recoveredAt-r.highSince)} 分钟。</p>}
    {!!w?.pending.length && <p className="nh-warning" role="status">需人工验证 · {w.pending.map(name).join("、")}</p>}
    {pending?.message && <p>最近一次安全巡检 · {pending.message}</p>}
    <details><summary>查看负载趋势、窗口及回收记录</summary>
      <LoadHistory points={node.resourceHistory || []}/>
      {r && r.ownCpu!==null && <p>同舟智数 CPU 抽样 {r.ownCpu}%</p>}
      {!!r?.processes.length && <p>{time(r.inspectedAt)} 高负载进程抽样 · {r.processes.map(p=>p.name+" × "+p.count+" 个进程 "+p.cpu+"%").join("　")}</p>}
      <p>只回收由采集端打开且归属明确的窗口。验证窗口默认保留15分钟，可在采集电脑延长或接管。</p>
      {w?.items.map(i=><div className="nh-item" key={i.id}><b>{name(i.id)}</b><span>{states[i.state]}</span>
        <span>{i.since?"已打开约 "+minutes((inactive?Date.parse(node.lastSeenAt):now)-i.since)+" 分钟":"—"}</span>
        <span>{i.expiresAt?(i.expiresAt>now?time(i.expiresAt)+" 后可回收":"等待安全回收"):""}</span></div>)}
      <h5>最近24小时回收记录 · 最近20条</h5>
      {w?.events.length ? w.events.slice().reverse().map((e,i)=><p key={i}>{time(e.at)}　{name(e.id)}　{e.result==="closed"?"已确认关闭":"关闭未确认，稍后重查"}</p>) : <p>暂无回收记录</p>}
    </details>
  </section>;
}
