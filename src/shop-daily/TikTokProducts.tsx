import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Image as ImageIcon, RefreshCw, Search, X } from "lucide-react";
import { requestJson } from "../api";
import { allShops, blank, chooseReportShop, compare, csvCell, latestDaily, metric, reportDates, reportWindow, shopChoices, summarize } from "./tiktok-products";
import type { Directory, Entry, Measure, Report, ShopFilters, Summary, Value } from "./tiktok-products";
import "./tiktok-products.css";

const base = "/api/shop-daily-report/tiktok-links";
const sites:Record<string,string>={ID:"印度尼西亚",MY:"马来西亚",VN:"越南"};
const format=(v:Value,digits=0)=>v==null?"—":v.toLocaleString("zh-CN",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const display=(v:Value,k:Measure)=>{
  if(v==null)return "—";
  if(k==="ctr"||k==="cvr")return format(v*100,2)+"%";
  if(["gmvCny","costCny","cpm"].includes(k))return "¥"+format(v,2);
  return format(v,["roi","roas","cost","adRevenue","gmv","videoGMV","creatorGMV","liveGMV","cardGMV","refunds"].includes(k)?2:0);
};
function Delta({a,b,k}:{a:Value;b:Value;k:Measure}){
  if(a==null||b==null)return null;
  const pct=k==="ctr"||k==="cvr",d=a-b;
  const text=pct?format(d*100,2)+" 个百分点":b?format(d/b*100,1)+"%":a?"上期为 0":"持平";
  return <small className={d>0?"tk-up":d<0?"tk-down":""}>{d>0&&(pct||b) ? "+" : ""}{text}</small>;
}
type Column = [Measure,string,string?];
function columns(toko:boolean,meta:Directory,report:Summary):Column[]{
  const out:Column[]=toko?[["orders","订单"],["impressions","展示次数"],["views","浏览次数"]]:[
    ["skuOrders","SKU 订单","同一笔订单可能涉及多个 SKU，和店铺去重订单分开统计。"],
    ["uniqueImpressions","去重曝光","每个链接按所选时段去重。不同链接的访问者可能重复。"],["uniqueClicks","去重点击"],
    ["ctr","点击率","去重点击 ÷ 去重曝光"],["cvr","成交转化率","SKU 订单 ÷ 去重点击"]];
  if(meta.revenue)out.push(["gmvCny","成交额 ¥"],["gmv","成交额 "+report.currency]);
  if(!toko&&meta.cost){
    out.push(["costCny","广告费 ¥"],["cost","花费 "+report.adCurrency]);
    if(meta.revenue)out.push(["roi","商品 ROI","商品总成交额 ÷ 商品广告费，统一折算人民币。"],["roas","广告 ROAS","广告归因成交 ÷ 广告费。"]);
    out.push(["cpm","千次触达成本 ¥","广告费 ÷ 去重曝光 × 1,000"],["adOrders","广告归因单"]);
    if(meta.revenue)out.push(["adRevenue","归因成交 "+report.adCurrency]);
  }
  if(!toko)out.push(["orders","链接订单"],["cartUsers","加购人数"],["impressions","曝光次数"],["clicks","点击次数"]);
  out.push(["units","售出件数"]);
  if(!toko&&meta.revenue)out.push(["videoGMV","自营视频"],["liveGMV","自营直播"],["creatorGMV","达人"],["cardGMV","商品卡"],["refunds","退款金额"]);
  return report.native?out:out.filter(([k])=>!["uniqueImpressions","uniqueClicks","ctr","cvr","cpm"].includes(k));
}
function exportRows(rows:Entry[],cols:Column[],shop:string,period:string,last:string,channel:string,currency:string,mode:string){
  const data:unknown[][]=[["店铺","渠道","本期","上期","维度","商品 ID","标题","中台 SKU","品类","本币","本期状态",...cols.flatMap(([,name])=>[name,"上期"+name])]];
  for(const r of rows)data.push([shop,channel,period,last,mode,r.ids.join(" / "),r.title,r.products.map(x=>x.sku).join(" / "),r.category,currency,
    !r.present?"仅上期出现":r.adOnly?"仅有广告明细":"已采",...cols.flatMap(([k])=>[metric(r.now,k),metric(r.prev,k)])]);
  const url=URL.createObjectURL(new Blob(["\uFEFF"+data.map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=channel+"-"+mode+"-"+period+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
type Photo={src:string;label:string;caption:string};
type Viewer={current:Photo;photos:Photo[]};
function ItemPhotos({row,showSku,open}:{row:Entry;showSku:boolean;open:(viewer:Viewer)=>void}){
  const [failed,setFailed]=useState<string[]>([]);
  const cover=row.listingImage&&!failed.includes(row.listingImage)?
    {src:row.listingImage,label:"链接原图",caption:"链接原图 · "+row.ids[0]+" · "+row.title}:null;
  const skus=row.products.map(p=>({src:p.image,label:p.sku,caption:"仓库 SKU 图 · "+p.sku+" · "+p.name}));
  const available=skus.filter(p=>p.src&&!failed.includes(p.src));
  const photos=cover?[cover,...available]:available;
  const fallback=!showSku&&!cover&&available.length>0;
  const visible=!showSku&&cover?[cover]:skus;
  const missing=showSku?"暂无仓库 SKU 图":"暂无链接原图或仓库 SKU 图";
  return <div className="tk-pictures">
    <div className="tk-images">
      {!visible.length&&<span className="tk-placeholder" role="img" aria-label={missing} title={missing}><ImageIcon size={18}/></span>}
      {visible.map(p=>p.src&&!failed.includes(p.src)?
        <button type="button" className="tk-photo" key={p.label} title={p.caption} aria-label={"放大"+p.caption} onClick={()=>open({current:p,photos})}>
          <img src={p.src} alt={p.label} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(old=>[...old,p.src])}/>
        </button>:
        <span className="tk-placeholder" key={p.label} title={p.label+" 暂无仓库图"}><ImageIcon size={17}/></span>)}
    </div>
    {fallback&&<span className="tk-photo-source" title="链接原图暂不可用，已显示仓库 SKU 图">SKU 图</span>}
  </div>;
}

function PhotoViewer({viewer,close}:{viewer:Viewer;close:()=>void}){
  const [current,setCurrent]=useState(viewer.current);
  const [failed,setFailed]=useState(false);
  return <div className="tk-lightbox" role="dialog" aria-modal="true" aria-label="商品大图" onClick={close}>
    <figure onClick={e=>e.stopPropagation()}>
      <button className="tk-close" autoFocus aria-label="关闭大图" onClick={close}><X size={20}/></button>
      {failed?<p role="status">图片暂不可用</p>:<img key={current.src} alt={current.label} src={current.src} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>}
      <figcaption>{current.caption}</figcaption>
      {viewer.photos.length>1&&<div className="tk-switch" role="group" aria-label="切换大图">
        {viewer.photos.map(p=><button key={p.label} aria-pressed={p===current} onClick={()=>{setFailed(false);setCurrent(p)}}>{p.label}</button>)}
      </div>}
    </figure>
  </div>;
}

function Breakdown({now,prev,last,toko,meta}:{now:Summary;prev:Summary;last:string;toko:boolean;meta:Directory}){
  const keys:Column[]=toko?[["orders","链接订单"],["impressions","展示次数"],["views","浏览次数"]]:
    [["skuOrders","SKU 订单"],...(now.native?
      [["uniqueImpressions","去重曝光"],["uniqueClicks","去重点击"],["ctr","点击率"],["cvr","成交转化率"]] as Column[]:
      [["impressions","曝光次数"],["clicks","点击次数"]] as Column[])];
  if(meta.revenue)keys.push(["gmvCny","成交额"]);
  if(!toko&&meta.cost)keys.push(["costCny","商品广告费"]);
  if(!toko&&meta.cost&&meta.revenue)keys.push(["roi","商品 ROI"]);
  const comparable=prev.complete&&now.complete;
  const channels:Column[]=[["cardGMV","商品卡"],["videoGMV","自营视频"],["liveGMV","自营直播"],["creatorGMV","达人"]];
  return <>
    <div className="tk-kpis">{keys.map(([key,label])=>{
      const a=metric(now.totals,key),b=comparable?metric(prev.totals,key):null;
      return <div key={key}><span>{label}</span><strong>{display(a,key)}</strong><div>{last} {display(b,key)} <Delta a={a} b={b} k={key}/></div></div>;
    })}</div>
    {!toko&&meta.revenue&&<div className="tk-sources">
      <strong>成交来源 <small>{now.currency}</small></strong>
      {channels.map(([k,name])=>{
        const amount=metric(now.totals,k),v=now.totals.gmv;
        const percent=amount!=null&&v?Math.min(100,100*amount/v):null;
        return <div key={k}><span>{name} <b>{display(amount,k)}</b> <small>{percent==null?"—":format(percent,1)+"%"}</small></span>
          <i><i style={{width:(percent||0)+"%"}}/></i></div>;
      })}
    </div>}
    {!toko&&meta.cost&&<div className="tk-ads">
      <b>广告账户 {now.adCurrency}</b>
      <span>账户花费 {format(now.costTotal,2)}</span>
      <span>商品明细 {format(now.costSum,2)}</span>
      <span className={now.gap?"tk-flag":""}>差额 {format(now.gap,2)}</span>
      <small>差额不分摊，广告归因成交不重复计入销售额。</small>
    </div>}
  </>;
}

export default function TikTokProducts({shopKey,day}:{shopKey:string;day:string}){
  const [meta,setMeta]=useState<Directory>();
  const [selected,setSelected]=useState(shopKey),[scope,setScope]=useState(allShops);
  const [weekly,setWeekly]=useState(!day),[date,setDate]=useState(day);
  const [toko,setToko]=useState(false),[mode,setMode]=useState("链接");
  const bySku=mode==="产品",byCategory=mode==="品类";
  const [q,setQ]=useState(""),[cat,setCat]=useState(""),[filter,setFilter]=useState("all");
  const [sort,setSort]=useState<Measure>("skuOrders"),[asc,setAsc]=useState(false);
  const [photo,setPhoto]=useState<Viewer>(),[reload,setReload]=useState(0);
  const [showSku,setShowSku]=useState(false);
  const [error,setError]=useState(""),[directoryError,setDirectoryError]=useState("");
  const [data,setData]=useState<{tag:string;now:Report;prev:Report;warning:string}>();
  const {shops,countries,groups,operators,filters:active,caption}=useMemo(()=>shopChoices(meta,scope),[meta,scope]);
  const shop=shops.find(s=>s.key===selected);
  const {yesterday,lastSunday}=reportDates(shop?.site);
  const latest=useMemo(()=>latestDaily(meta?.periods||[],selected,toko,yesterday),[meta,selected,toko,yesterday]);
  const {start,end,days,from,to,previous,next,partial}=reportWindow(weekly,date,yesterday);
  const comparison=partial?"上周同期":weekly?"上周":"前日";
  const tag=[selected,start,end,from,to,reload].join(":");
  const period=weekly?start+" ~ "+end:end,last=weekly?from+" ~ "+to:to;
  function resetList(){setFilter("all");setCat("");setQ("");setPhoto(undefined)}
  function choose(key:string){
    if(key===selected)return;
    const keepToko=toko&&meta?.shops.find(s=>s.key===key)?.site==="ID";
    setSelected(key);setToko(keepToko);setSort(keepToko?"orders":"skuOrders");setAsc(false);resetList();
  }
  function narrow(change:Partial<ShopFilters>){
    if(!meta)return;
    const next=shopChoices(meta,{...active,...change});
    setScope(next.filters);
    choose(chooseReportShop(next.shops,selected,meta.periods,start,end));
  }
  useEffect(()=>{
    const c=new AbortController();
    setDirectoryError("");
    requestJson<Directory>(base,{signal:c.signal}).then(m=>{
      if(c.signal.aborted)return;
      const target=day||yesterday;
      const ranked=m.periods.filter(p=>p.start===p.end&&p.end<=target)
        .sort((a,b)=>b.end.localeCompare(a.end)||Number(!!b.summary.ads)-Number(!!a.summary.ads)||b.summary.tt-a.summary.tt);
      const first=ranked[0]?.key||m.periods[0]?.key||m.shops[0]?.key||"";
      setScope(old=>shopChoices(m,old).filters);
      setSelected(old=>old||first);setMeta(m);
    }).catch(e=>{if(!c.signal.aborted)setDirectoryError(e.message)});
    return ()=>c.abort();
  },[reload,day,yesterday]);
  useEffect(()=>{
    if(!shop||!meta)return;
    const c=new AbortController();setError("");
    function read(start:string,end:string){
      if(!meta!.periods.some(p=>p.key===selected&&p.start>=start&&p.end<=end))return Promise.resolve(blank());
      return requestJson<Report>(base+"?"+new URLSearchParams({key:selected,start,end,report:"1"}),{signal:c.signal});
    }
    let warning="";
    Promise.all([read(start,end),read(from,to).catch(()=>{warning="上期暂不可用，已隐藏环比。";return blank()})])
      .then(([now,prev])=>{if(!c.signal.aborted)setData({tag,now,prev,warning})})
      .catch(e=>{if(!c.signal.aborted)setError(e.message)});
    return ()=>c.abort();
  },[meta,shop,tag,selected,start,end,from,to,date]);
  useEffect(()=>{
    function close(e:KeyboardEvent){if(e.key==="Escape")setPhoto(undefined)}
    window.addEventListener("keydown",close);return ()=>window.removeEventListener("keydown",close);
  },[]);
  const ready=shop&&data?.tag===tag?data:undefined;
  const now=useMemo(()=>summarize(ready?.now||blank(),toko,days),[ready,toko,days]);
  const prev=useMemo(()=>summarize(ready?.prev||blank(),toko,days),[ready,toko,days]);
  const entries=useMemo(()=>compare(now,prev,{...ready?.prev.products,...ready?.now.products},bySku,toko,byCategory),[now,prev,ready,bySku,toko,byCategory]);
  const categories=[...new Set(entries.map(r=>r.category))].sort();
  const search=q.trim().toLowerCase();
  const found=entries.filter(r=>(!cat||r.category===cat)&&(!search||[r.title,...r.ids,...r.products.flatMap(p=>[p.name,p.sku])].join(" ").toLowerCase().includes(search)));
  const filters:[string,string,(r:Entry)=>boolean][]=[
    ["all","本期"+mode,r=>r.present&&!r.adOnly],["up","订单增长",r=>Number(r.diff)>0],["down","订单下降",r=>Number(r.diff)<0]];
  if(!toko){
    if(meta?.cost)filters.push(["cost","花费未出单",r=>Number(r.now.cost)>0&&r.now.skuOrders===0],["ads","仅有广告",r=>r.adOnly]);
    filters.push(["click","有点击未出单",r=>Number(r.now.uniqueClicks??r.now.clicks)>0&&r.now.skuOrders===0]);
  }
  if(prev.complete&&now.complete)filters.push(["new","上期未出现",r=>r.present&&!r.past],["missing","仅上期出现",r=>!r.present]);
  const pick=filters.find(([k])=>k===filter)||filters[0];
  const rows=found.filter(pick[2]).sort((a,b)=>{
    if((pick[0]==="up"||pick[0]==="down")&&sort===(toko?"orders":"skuOrders")&&!asc){
      return Math.abs(Number(b.diff))-Math.abs(Number(a.diff));
    }
    const av=metric(pick[0]==="missing"?a.prev:a.now,sort),bv=metric(pick[0]==="missing"?b.prev:b.now,sort);
    if(av==null||bv==null)return Number(av==null)-Number(bv==null);
    return (asc?av-bv:bv-av)||Number(b.now.gmv)-Number(a.now.gmv)||a.key.localeCompare(b.key);
  });
  const cols=meta?columns(toko,meta,now):[];
  const channel=toko?"Tokopedia":"TikTok";
  const hasData=!!ready&&now.covered>0;
  const notices=now.issues.filter(x=>x!=="广告账户总额和商品明细存在差额");
  function move(value:string){setDate(value===yesterday?"":value);resetList()}
  function changeMode(next:boolean){if(next===weekly)return;setWeekly(next);move(next?end:latest||yesterday)}
  const dailyShortcut=latest&&(weekly||end!==latest)&&<button className="tk-latest" title={channel+" 最新商品日报 · "+latest} onClick={()=>{setWeekly(false);move(latest)}}>
    最新日报 {latest.slice(5).replace("-","/")} →
  </button>;
  const issue=directoryError||error;
  const max=yesterday;
  return <section className="tk-products" aria-label="TikTok 商品报表">
    <div className="tk-toolbar">
      <div className="tk-switch">{[true,false].map(w=><button key={String(w)} aria-pressed={weekly===w} onClick={()=>changeMode(w)}>{w?"周报":"日报"}</button>)}</div>
      <div className="tk-date">
        <button aria-label="上一期" onClick={()=>move(previous)}><ChevronLeft size={16}/></button>
        <label>{period}<input type="date" aria-label="选择日期" max={max} value={end} onChange={e=>{const v=e.target.value;if(v&&v<=max)move(v)}}/></label>
        <button aria-label="下一期" disabled={next===end} onClick={()=>move(next)}><ChevronRight size={16}/></button>
      </div>
      <div className="tk-scope" role="group" aria-label="店铺筛选">
        <select value={active.country} aria-label="国家" onChange={e=>narrow({country:e.target.value})}>
          <option value="">全部国家</option>{countries.map(s=><option key={s} value={s}>{sites[s]||s}</option>)}
        </select>
        <select aria-label="项目组" value={active.group} disabled={!meta?.access} onChange={e=>narrow({group:e.target.value})}>
          <option value="">全部项目组</option>{groups.map(g=><option key={g.id} value={g.id} disabled={!g.count}>{g.label}（{g.count}）</option>)}
        </select>
        <select aria-label="运营" value={active.operator} disabled={!meta?.access} onChange={e=>narrow({operator:e.target.value})}>
          <option value="">全部运营</option>{operators.map(o=><option key={o.id} value={o.id}>{o.label}（{o.count}）</option>)}
        </select>
        <select className="tk-shop" aria-label="店铺" value={selected} title={shop?.name} onChange={e=>choose(e.target.value)}>
          {!shop&&<option value={selected}>请选择店铺</option>}
          {shops.map(s=><option key={s.key} value={s.key}>{sites[s.site]} · {s.name}{s.alias&&s.alias!==s.name?" · "+s.alias:""}{meta?.periods.some(p=>p.key===s.key&&p.start>=start&&p.end<=end)?"":"（本期待补）"}</option>)}
        </select>
        <span className="tk-shop-count" aria-live="polite">{shops.length} 家</span>
        {(active.country||active.group||active.operator)&&<button className="tk-reset" type="button" onClick={()=>narrow(allShops)}>清除筛选</button>}
      </div>
      {shop?.site==="ID"&&<div className="tk-switch">{[false,true].map(t=><button key={String(t)} aria-pressed={toko===t} onClick={()=>{
        setToko(t);setSort(t?"orders":"skuOrders");setAsc(false);resetList();
      }}>{t?"Tokopedia":"TikTok"}</button>)}</div>}
      <button aria-label="刷新商品报表" title="刷新" onClick={()=>setReload(x=>x+1)}><RefreshCw size={15}/></button>
      <button className="tk-export" aria-label="导出 CSV" title="导出 CSV" disabled={!rows.length||!shop||!hasData||!!issue} onClick={()=>exportRows(rows,cols,shop!.name,period,last,channel,now.currency,mode)}><Download size={15}/> 导出 CSV</button>
    </div>
    {issue?<div className="tk-empty" role="alert">{issue} <button onClick={()=>setReload(x=>x+1)}>重试</button></div>:
      !meta?<div className="tk-empty">正在读取可见店铺…</div>:!shop?<div className="tk-empty">{shops.length?"当前店铺不可用，请选择有权限的店铺。":"没有符合条件的可见店铺。"}</div>:
      !ready?<div className="tk-empty">正在读取本期和上期数据…</div>:!hasData?<div className="tk-empty">
        {shop.name} 在 {period} 暂无 {channel} 商品数据，未计为零。{dailyShortcut}
        {partial&&<button onClick={()=>move(previous)}>查看上周</button>}
        {toko&&<button onClick={()=>{setToko(false);setSort("skuOrders");resetList()}}>看 TikTok</button>}
      </div>:<>
      <div className="tk-caption">
        <strong>{channel} · {now.items.filter(r=>r.listing).length} 条商品链接</strong>
        {meta.access&&<span>{caption(shop)}</span>}
        <span>{partial?"本周累计 · 截至当地昨日 · 已采 "+now.covered+"/"+days+" 天":weekly?(now.native?"平台原始周报":"按日汇总 · 已采 "+now.covered+"/7 天"):"平台原始日报 · 仅统计当地已结束的日期"}</span>
        {weekly&&end<yesterday&&yesterday>lastSunday&&<button className="tk-latest" onClick={()=>move(yesterday)}>回到本周</button>}
        {dailyShortcut}
        <span>{partial?"上周同期":"对比"} {last}{!prev.covered?"（暂无数据）":!prev.complete?"（数据不全）":""}</span>
        {now.updated&&<span>采集于 {new Date(now.updated).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false})} 北京时间</span>}
        <a href={"#shop-daily?"+new URLSearchParams({shopKey:selected,platform:"tiktok",day:end})}>查看店铺日报{weekly?" "+end.slice(5).replace("-","/"):""} ↗</a>
      </div>
      {(ready.warning||(!toko&&!now.native)||notices.length>0||!now.complete)&&<div className="tk-note">
        {ready.warning} {!toko&&!now.native&&"按日累计无法跨天去重，暂不展示去重指标和对应比率。 "}
        {!now.complete&&"仅列已采天数，暂停环比。 "}{notices.join(" · ")}
      </div>}
      <Breakdown now={now} prev={prev} last={comparison} toko={toko} meta={meta}/>
      <div className="tk-panel">
        <div className="tk-options">
          <div className="tk-switch">{["链接","产品","品类"].map(s=><button key={s} aria-pressed={mode===s} onClick={()=>{setMode(s);resetList()}}>按{s}</button>)}</div>
          {mode==="链接"&&<div className="tk-switch tk-photo-mode" role="group" aria-label="商品图片来源">
            <button aria-pressed={!showSku} onClick={()=>setShowSku(false)}>链接原图</button>
            <button aria-pressed={showSku} onClick={()=>setShowSku(true)}>仓库 SKU 图</button>
          </div>}
          <label className="tk-search"><Search size={15}/><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={byCategory?"品类、商品 ID":"商品 ID、名称、SKU"} aria-label="搜索商品"/></label>
          <select aria-label="品类" value={cat} onChange={e=>setCat(e.target.value)}><option value="">全部品类</option>{categories.map(c=><option key={c}>{c}</option>)}</select>
          <small>{byCategory?"点击品类可查看对应链接。":bySku?"只合并单一 SKU 的链接。多规格和未匹配的链接各计一次。":"点击表头排序，商品图可放大。"} 上方汇总为整店 {channel} 数据。</small>
        </div>
        <div className="tk-filters">{filters.map(([id,label,match])=><button key={id} aria-pressed={id===pick[0]} onClick={()=>{
          setFilter(id);setAsc(false);setSort(id==="cost"||id==="ads"?"cost":id==="click"?now.native?"uniqueClicks":"clicks":toko?"orders":"skuOrders");
        }}>{label} <b>{found.filter(match).length}</b></button>)}</div>
        {pick[0]==="ads"&&<div className="tk-foot">以下链接仅出现在广告明细中，未计入本期商品链接数。缺少商品成交记录，无法判断是否出单。</div>}
        <div className="tk-grid" tabIndex={0}>
          <table><thead><tr><th>{byCategory?"品类 / 对应链接":bySku?"产品 / 对应链接":"商品 / 链接 ID"} <small>本期 · {comparison}</small></th>
            {cols.map(([k,label,hint])=><th key={k} aria-sort={sort===k?asc?"ascending":"descending":"none"}>
              <button title={hint||label} onClick={()=>{setAsc(sort===k?!asc:false);setSort(k)}}>{label}{sort===k?asc?" ↑":" ↓":""}</button>
            </th>)}</tr></thead>
            <tbody>{rows.map(r=><tr key={r.key}>
              <td><div className="tk-item">
                {!byCategory&&<ItemPhotos key={tag+channel} row={r} showSku={bySku||showSku} open={setPhoto}/>}
                <div>{byCategory?<button onClick={()=>{resetList();setCat(r.category);setMode("链接")}}>{r.category} ↗</button>:<strong title={r.title}>{bySku&&r.key.startsWith("sku:")?r.products[0].name:r.title||"商品标题待补"}</strong>}
                {r.ids.length===1?<small>{r.ids[0]}</small>:<details><summary>两期共 {r.ids.length} 条链接</summary>{r.ids.map(id=><small key={id}>{id}</small>)}</details>}
                {r.products.length>0&&<small className="tk-skus">{r.products.map(p=>p.sku).join(" / ")} · {r.category}</small>}
                <div className="tk-tags">
                  {r.adOnly?<em>仅有广告</em>:!r.present?<em>仅上期出现</em>:!r.past&&prev.complete&&now.complete?<em>上期未出现</em>:null}
                  {r.products.length>1&&<em>多 SKU</em>}
                  {r.products[0]?.partial&&<em>部分匹配</em>}
                  {Number(r.now.cost)>0&&r.now.skuOrders===0&&<em>花费未出单</em>}
                </div></div>
              </div></td>
              {cols.map(([k])=>{
                const a=metric(r.now,k),b=metric(r.prev,k);
                return <td key={k}><b>{display(a,k)}</b><small>{display(b,k)}</small>
                  {now.complete&&prev.complete&&<Delta a={a} b={b} k={k}/>}</td>;
              })}
            </tr>)}</tbody>
          </table>
          {!rows.length&&<div className="tk-empty">没有符合当前条件的商品。<button onClick={resetList}>清除筛选</button></div>}
        </div>
        <div className="tk-foot">显示 {rows.length} 行 · 每格上方为本期，下方为上期。— 表示缺项或不适用。{mode==="链接"&&!showSku&&"链接原图取自该渠道最近采集的商品主图。原图不可用时，仓库图会标注「SKU 图」。"}</div>
        <details className="tk-info"><summary>统计口径和数据来源</summary>
          <p>周报按店铺当地时间统计。本周从周一累计至昨天，与上周相同星期范围对比。周一当天尚无已结束的本周日期，默认显示上周。历史周优先使用平台原始周报。商品指标按链接相加，同一人看过多个链接会分别计算。店铺去重订单请看店铺日报。</p>
          {!toko&&<p>点击率 = 去重点击 ÷ 去重曝光。成交转化率 = SKU 订单 ÷ 去重点击。商品 ROI = 商品总成交额 ÷ 商品广告费。广告 ROAS = 广告归因成交额 ÷ 广告费。汇总比率用合计值重算，分母为零时留空。人民币按中台对应数据期末汇率换算，按日汇总时逐日换算。成交来源和退款按本币展示。</p>}
          <p>单个 SKU 可以对应多条链接。仓库 SKU 图仅使用该店铺在妙手有记录且当前账号可查看的中台商品。组合装无法确定各款占比时整条链接单列，未匹配的商品保留原始标题和 ID。</p>
        </details>
      </div>
    </>}
    {photo&&<PhotoViewer viewer={photo} close={()=>setPhoto(undefined)}/>}
  </section>;
}
