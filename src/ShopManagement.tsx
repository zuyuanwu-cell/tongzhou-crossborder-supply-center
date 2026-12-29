import React, { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Copy, RefreshCw, Search, ShieldCheck, Store, X } from "lucide-react";
import { fetchShopDirectoryUserOptions, requestJson, updateShopMiaoshouBinding, type ShopDirectoryPayload, type ShopDirectoryProfile } from "./api";
import ShopAllocation from "./ShopAllocation";
import "./shop-management.css";

type Shop = ShopDirectoryProfile & {
  code:string; virtual?:boolean; issues:string[]; standard:string; identity:string; suffix:string;
  sync:string; market:string; platformCode:string; channel:string; kind:string; fingerprint:string; confirmed:boolean;
};
type Grant={key:string;automatic?:boolean;onlyAccount?:boolean;account?:string;platform?:string;enabled?:boolean; id?:string; kind:string; name:string; label:string; state:string; checkedAt:string; lastAuth?:string;
  expiresAt:string; alias:string; reference?:string; actor?:string; note?:string};
type Assignment={ownerName:string; projectGroup:string};
type Transfer={key:string; at:string; actor:string; before:Assignment; after:Assignment; oldAlias:string; alias:string};
type Review={code:string; issue:string; sources:string[]; decision?:{actor:string; at:string; note:string; decision:string}};
type Center={dongda?:{running:boolean;progress:string;lastSuccess:string;lastError:string;total:number;linked:number;orderNames:number;canStart:boolean};records:Shop[];grants:Grant[];history:Transfer[];reviews:Review[];directory:ShopDirectoryPayload;admin:boolean;
  canProfile:boolean;canSync:boolean;version:string;ready:boolean;rules:Record<string,Record<string,string>>;series:Record<string,number>};
type Editor={shop:Shop;grant?:Grant}|{review:Review};
type User=Awaited<ReturnType<typeof fetchShopDirectoryUserOptions>>["users"][number];
type Trace={at:string;shop:string;current:string;assignment:Assignment|null};
const base="/api/shop-directory/center";
const err=(e:unknown)=>e instanceof Error?e.message:"操作未完成，请重试";
const stamp=(s?:string)=>!s?"—":s.endsWith("Z") && Number.isFinite(Date.parse(s))?
  new Date(Date.parse(s)+28800000).toISOString().slice(0,16).replace("T"," "):s.slice(0,16).replace("T"," ");
const issue=(g:Grant)=>["密钥已过期","已失效","日期已过待核实","登记已到期","即将到期"].includes(g.label);
const risk=(g:Grant)=>issue(g)?0:["需复核","待核实","检测异常","未匹配账号","数据已过时"].includes(g.label)?1:2;
const title=(s:Shop)=>s.standard||s.displayName||s.rawName;
const item=(x:Assignment)=>[x.ownerName||"未分配",x.projectGroup||"未分组"].join(" · ");
const includes=(q:string,...xs:unknown[])=>xs.join(" ").toLowerCase().includes(q.trim().toLowerCase());
const done=(r:Review)=>!!r.decision && r.decision.decision!=="重新核实";
const tabs=["店铺档案","项目组分配","授权监控","待我确认","交接记录","别名同步"];
function Status({value}:{value:string}) {
  const color=/已过期|已失效|已到期|日期已过|冲突/.test(value)?"bad":/即将|待|需复核|缺|未匹配|异常|已过时/.test(value)?"warn":/检测通过|一致|已核验|已确认|已返回/.test(value)?"good":"";
  return <span className={"sc-tag "+color}>{value}</span>;
}
function Grid({heads,children}:{heads:string[];children:React.ReactNode}) {
  return <div className="sc-grid"><table><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{React.Children.count(children)?children:<tr><td colSpan={heads.length} className="sc-empty">当前范围没有记录</td></tr>}</tbody></table></div>;
}
function Notice({text}:{text:string}) {return text?<div role="status" className="sc-notice">{text}</div>:null}
function EditorPanel({editor,data,close,refresh}:{editor:Editor;data:Center;close:()=>void;refresh:()=>Promise<string>}) {
  const shop="shop" in editor?editor.shop:undefined, grant="grant" in editor?editor.grant:undefined, review="review" in editor?editor.review:undefined;
  const [error,setError]=useState(""), [saving,setSaving]=useState(false);
  const [users,setUsers]=useState<User[]>([]);
  const [owner,setOwner]=useState(shop?.ownerId||"");
  const [group,setGroup]=useState(shop?.projectGroup||"");
  const [channel,setChannel]=useState(shop?.channel||"");
  const [market,setMarket]=useState(shop?.market||"");
  const [kind,setKind]=useState(shop?.kind||"");
  const [identity,setIdentity]=useState(shop?.identity||"");
  const [binding,setBinding]=useState(shop?.miaoshouShopId||"");
  const [note,setNote]=useState(""), [confirmed,setConfirmed]=useState(false);
  const [decision,setDecision]=useState("资料已核实");
  const [state,setState]=useState(grant?.state||"unknown"),[expires,setExpires]=useState(grant?.expiresAt?.replace(" ","T").slice(0,16)||"");
  const dlg=React.useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=dlg.current!;d.showModal();return ()=>d.close()},[]);
  useEffect(()=>{if(shop&&!grant&&data.canProfile)fetchShopDirectoryUserOptions().then(x=>setUsers(x.users)).catch(e=>setError(err(e)))},[]);
  const pl=shop?.platformCode||"", op=users.find(x=>x.id===owner);
  const candidate=shop?.code||(pl&&market&&kind?market+pl+kind+String((data.series[pl]||0)+1).padStart(3,"0"):"");
  const suffix=["SP","TK"].includes(pl)?identity.slice(-6):identity;
  const preview=[channel||"渠道","运营",op?.displayName||op?.username||"负责人",candidate||"编码",suffix||"标识"].join("-");
  const options=(dict:string)=>Object.entries(data.rules[dict]||{}).map(([key,label])=><option key={key} value={key}>{label} · {key}</option>);
  async function save(link=false) {
    if(saving)return;
    setSaving(true);setError("");
    try {
      if(link && shop) {
        if(!window.confirm("确认更改此档案的妙手关联？将重新核算关联，不修改远端店铺。"))return;
        await updateShopMiaoshouBinding(shop.key,binding==="auto"?null:binding);
      } else {
        const body=review?{action:"review",code:review.code,decision}:grant?{action:"check",id:grant.id,state,expiresAt:expires}:
          {action:"profile",market,channel,kind,identity,ownerId:owner,projectGroup:group,fingerprint:shop?.fingerprint,
            confirmed,newShop:!shop?.code && confirmed,previewCode:candidate};
        if(shop&&!grant&&!window.confirm("确认保存中台别名「"+preview+"」？负责人和项目组变动会立即生效，历史交接记录保留。"))return;
        await requestJson(base,{method:"POST",body:JSON.stringify({...body,version:data.version,key:shop?.key,note})});
      }
      await refresh(); close();
    }catch(e){setError(err(e))}finally{setSaving(false)}
  }
  const editable=data.canProfile&&(!!grant||!shop?.issues.length||data.admin);
  return <dialog ref={dlg} className="sc-editor" onCancel={e=>{e.preventDefault();if(!saving)close()}}>
    <form onSubmit={e=>{e.preventDefault();void save()}}>
      <header><div><small>{review?"原登记表":grant?.name||shop?.platform}</small><h2>{review?.code|| (shop&&title(shop))}</h2></div>
      <button type="button" aria-label="关闭" disabled={saving} onClick={close}><X size={18}/></button></header>
      {review?<><p>{review.issue} · {review.sources.join(" / ")}</p>
        <p>仅登记核对意见，保留原编码。实际店铺关联需在档案中按完整平台 ID 确认。</p>
        <label>处理意见<select value={decision} onChange={e=>setDecision(e.target.value)}>
          {["资料已核实","两店保留原码","重新核实"].map(v=><option key={v}>{v}</option>)}</select></label></>:grant?<><p>仓库原名　{grant.alias}</p>
        <p>请先在仓库平台核查。此处记录核验结果并计算提醒，不会重绑店铺。</p>
        <div className="sc-fields"><label>核验结果<select value={state} onChange={e=>setState(e.target.value)}>
          <option value="unknown">待核实</option><option value="active">已核验有效</option><option value="invalid">已失效</option>
          <option value="unbound">未绑定</option>{grant.kind==="sn"&&<option value="manual">手工店铺</option>}</select></label>
          <label>有效期至（北京时间）<input type="datetime-local" value={expires} disabled={!["active","invalid"].includes(state)} onChange={e=>setExpires(e.target.value)}/></label></div>
          {grant.checkedAt&&<p>上次核查　{stamp(grant.checkedAt)} · {grant.actor}　{grant.note}</p>}</>:shop?<><div className="sc-context">
        <div>WMS 原名　{shop.rawName||"尚无仓库订单"}</div><div>妙手当前别名　{shop.miaoshouAlias||"未匹配"}</div><div>主负责人　{shop.ownerName||"未分配"}　·　{shop.projectGroup||"未分组"}</div></div>
        {!!shop.issues.length&&<Notice text={shop.issues.join(" · ")+(data.admin?"，请核实后再提交。":"，请联系管理员核实。")}/>}
        {!shop.virtual&&data.canProfile&&<details><summary>核对妙手店铺关联</summary><div className="sc-ops">
          <select aria-label="关联妙手店铺" value={binding} onChange={e=>setBinding(e.target.value)}><option value="">不关联妙手</option><option value="auto">恢复自动匹配</option>
          {data.directory.miaoshouShops?.map(m=><option key={m.shopId} value={m.shopId}>{m.platform} · {m.name} · {m.shopId}</option>)}</select>
          <button disabled={saving} type="button" onClick={()=>void save(true)}>保存关联</button></div></details>}
        {editable&&<><div className="sc-fields">
          <label>市场<select required disabled={!!shop.code} value={market} onChange={e=>setMarket(e.target.value)}><option value="">选择市场</option>{options("markets")}</select></label>
          <label>店型<select required disabled={!!shop.code} value={kind} onChange={e=>setKind(e.target.value)}><option value="">选择店型</option>{options("types")}</select></label>
          <label>主渠道<select required value={channel} onChange={e=>setChannel(e.target.value)}><option value="">请选择</option>{options("channels")}</select></label>
          <label>主负责人<select required value={owner} onChange={e=>setOwner(e.target.value)}><option value="">请选择</option>{users.map(u=><option key={u.id} value={u.id}>{u.displayName} · {u.username}</option>)}</select></label>
          <label>项目组<input list="sc-projects" maxLength={80} value={group} onChange={e=>setGroup(e.target.value)}/><datalist id="sc-projects">{data.directory.projectGroups.map(g=><option key={g}>{g}</option>)}</datalist></label>
          <label>{["TK","SP"].includes(pl)?"完整平台店铺 ID":"卖家标识或执照缩写"}<input required maxLength={80} readOnly={!!shop.identity} value={identity} onChange={e=>setIdentity(e.target.value.trim())} placeholder={shop.suffix?"原末段 "+shop.suffix:"非妙手内部 ID"}/></label>
        </div>
        <div className="sc-context"><small>{shop.code?"保留原编码":"新店候选号"} · 标准别名预览</small><strong>{preview}</strong>仅在中台生效，外部昵称以回读为准。</div>
        {(!shop.code||!!shop.issues.length)&&<label className="sc-accept"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{shop.code?"已核实本店身份与原编码，保留原始记录":"已核实为新授权店铺，未使用过其他编码"}</label>}
        {!shop.code&&!shop.miaoshouShopId&&<Notice text="请先关联妙手店铺。无编码老店请暂缓发号。"/>}</>}
      </>:null}
      {editable&&<label>核对说明<input value={note} maxLength={200} required={!!review||!!shop?.issues.length&&!grant} onChange={e=>setNote(e.target.value)} placeholder="请勿填写密钥、密码或令牌"/></label>}
      <Notice text={error}/><footer><button type="button" disabled={saving} onClick={close}>关闭</button>
      {editable&&<button className="sc-primary" disabled={saving||(!grant&&!review&&(!data.ready||!shop?.code&&!shop?.miaoshouShopId))}>{saving?"保存中…":review?"记录意见":grant?"保存核验":"保存档案并立即生效"}</button>}</footer>
    </form></dialog>;
}
export default function ShopManagement(){
  const [data,setData]=useState<Center>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [tab,setTab]=useState(0),[q,setQ]=useState(()=>new URLSearchParams(location.hash.split("?")[1]).get("shop")||""),[group,setGroup]=useState(""),[src,setSrc]=useState(""),[page,setPage]=useState(0);
  const [edit,setEdit]=useState<Editor>(),[order,setOrder]=useState(""),[trace,setTrace]=useState<Trace[]>();
  async function load(sync=false){
    setError("");setBusy(true);
    try{
      if(sync)await requestJson("/api/shop-directory/refresh",{method:"POST"});
      const response=await requestJson<Center>(base);
      setData(response);return response.version;
    }catch(e){setError(err(e));throw e}finally{setBusy(false)}
  }
  useEffect(()=>{void load().catch(()=>{})},[]);
  useEffect(()=>{
    if(tab!==2||!data?.dongda?.running||busy||edit)return;
    const timer=window.setTimeout(()=>void load().catch(()=>{}),20000);
    return ()=>window.clearTimeout(timer);
  },[tab,data,busy,edit]);
  async function runDongda(){
    setBusy(true);setError("");
    try{
      await requestJson("/api/shop-directory/dongda",{method:"POST"});
      await load();
    }catch(e){setError(err(e))}finally{setBusy(false)}
  }
  function go(i:number,filter="",source=""){setTab(i);setGroup(filter);setSrc(source);setPage(0);setQ("");setError("");setTrace(undefined)}
  if(!data)return <main className="shop-center"><Notice text={error||"正在载入店铺档案…"}/>{error&&<button onClick={()=>void load().catch(()=>{})}>重试</button>}</main>;
  const {records,grants,history,reviews,directory}=data;
  const index=new Map(records.map(x=>[x.key,x]));
  const byShop=(s:Shop)=>includes(q,s.key,s.code,s.rawName,s.displayName,s.standard,s.miaoshouAlias,s.country,s.platform,s.ownerName,s.projectGroup,s.miaoshouShopId,s.identity,
    ...history.filter(h=>h.key===s.key).map(h=>h.oldAlias));
  const shops=records.filter(s=>byShop(s)&&(!src||s.platform===src)&&
    (tab===3?!!s.issues.length:tab===5?!!s.standard&&(!group||s.sync===group):
      !group|| (group==="unassigned"?!s.ownerId:group==="virtual"?s.virtual:group==="noCode"?!s.code:group===s.projectGroup)));
  const dd=data.dongda, ddRows=grants.filter(g=>g.kind==="dd");
  const ddAlerts=ddRows.filter(issue).length;
  const authorizations=grants.filter(g=>(!src||src===g.kind)&&(!group||(group==="issue"?issue(g):group===g.label))&&
    ((index.has(g.key)&&byShop(index.get(g.key)!))||includes(q,g.name,g.label,g.reference,g.account,g.alias,g.platform))).sort((a,b)=>risk(a)-risk(b)||a.expiresAt.localeCompare(b.expiresAt,"zh"));
  const changes=history.filter(h=>byShop(index.get(h.key)!)||includes(q,item(h.before),item(h.after),h.actor));
  const alerts=grants.filter(issue).length,conflicts=records.filter(r=>r.issues.length).length;
  const open=reviews.filter(x=>!done(x)).length;
  const count=tab===2?authorizations.length:tab===4?changes.length:shops.length;
  const size=30, pages=Math.max(1,Math.ceil(count/size)),n=Math.min(pages-1,page);
  function slice<T>(a:T[]){return a.slice(n*size,(n+1)*size)}
  const shopCell=(s:Shop)=><td><button className="sc-name" onClick={()=>setEdit({shop:s})}>{title(s)}</button>
    <small>{s.code||"未核定编码"} · {s.country||"—"} / {s.platform||"—"}</small></td>;
  const select=(label:string,v:string,options:string[][],fn:(v:string)=>void)=><select aria-label={label} value={v} onChange={e=>{fn(e.target.value);setPage(0)}}>
    <option value="">{label}</option>{options.map(([k,t])=><option key={k} value={k}>{t||k}</option>)}</select>;
  async function checkOrder(e:React.FormEvent){e.preventDefault();setError("");setTrace(undefined);
    try{setTrace((await requestJson<{result:Trace[]}>(base+"?order="+encodeURIComponent(order.trim()))).result)}
    catch(e){setError(err(e))}}
  const cards=[
    {name:"可见店铺档案",value:records.length,sub:"其中 "+records.filter(x=>x.virtual).length+" 条仅在妙手",action:()=>go(0)},
    {name:"未分配负责人",value:records.filter(r=>!r.ownerId).length,sub:"查看需要分配的店铺",action:()=>go(0,"unassigned")},
    {name:"到期与失效提醒",value:alerts,sub:"含未来 14 天到期的连接",action:()=>go(2,"issue")},
    {name:"俄罗斯 2 仓",value:dd?.lastSuccess?dd.total:ddRows.length,sub:dd?.lastSuccess?ddAlerts+" 个到期或失效 · "+ddRows.filter(g=>g.label==="检测通过").length+" 个通过":ddRows.filter(g=>risk(g)===1).length+" 条连接待核实",action:()=>go(2,"","dd")}
  ];
  return <main className="shop-center">
    <div className="sc-head"><div><h2><Store size={22}/> 店铺管理</h2><small>妙手每小时巡检 · 上次同步　{stamp(directory.miaoshouSyncedAt)}　·　时间均为北京时间</small></div>
      <div className="sc-ops"><button disabled={busy} onClick={()=>void load().catch(()=>{})}><RefreshCw size={14}/>{busy?"读取中":"刷新"}</button>
      {data.canSync&&<button className="sc-primary" disabled={busy} onClick={()=>void load(true).catch(()=>{})}>同步妙手店铺</button>}</div></div>
    <div className="sc-cards">{cards.map(c=><button key={c.name} onClick={c.action}><span>{c.name}<ArrowUpRight size={15}/></span><b>{c.value}</b><small>{c.sub}</small></button>)}</div>
    <section className="sc-panel">
      <nav aria-label="店铺管理功能">{tabs.map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>go(i)}>{t}{i===3&&conflicts+open>0&&<em>{conflicts+open}</em>}</button>)}</nav>
      <Notice text={error}/>
      {!data.ready&&data.canProfile&&<Notice text="未找到历史编码登记基线，自动发号已锁定。"/>}
      <div hidden={tab!==1}>{tab===1&&<ShopAllocation shopDirectory={directory} version={data.version} reload={load}/>}</div>
      {tab!==1&&<>
      {tab===2&&src!=="dd"&&<p className="sc-help"><ShieldCheck size={16}/>东达、妙手独立检测。其他仓库按订单列出，出过单不代表授权有效。</p>}
      {tab===2&&src==="dd"&&<section className="sc-dd" aria-label="东达授权巡检">
        <div className="sc-ops"><strong>东达账号巡检</strong>
          <span>{dd?.running?"正在检测 "+dd.progress:dd?.lastSuccess?"上次完成 "+stamp(dd.lastSuccess):"每 6 小时自动检测"}</span>
          {dd&&<button disabled={busy||!dd.canStart} onClick={()=>void runDongda()} title="检测全量账号，两次启动至少间隔 15 分钟"><RefreshCw size={14}/>{dd.running?"检测中":"重新检测"}</button>}
        </div>
        {dd?.lastError&&<Notice text={dd.lastError}/>}
        <div className="sc-ops sc-dd-counts">
          {[["","全部",ddRows.length],["issue","到期与失效",ddAlerts],["检测通过","检测通过",ddRows.filter(g=>g.label==="检测通过").length],["已禁用","已禁用",ddRows.filter(g=>g.label==="已禁用").length],["检测异常","检测异常",ddRows.filter(g=>g.label==="检测异常").length]].map(([v,label,n])=>
            <button key={v} aria-pressed={group===v} onClick={()=>{setGroup(String(v));setQ("");setPage(0)}}>{label} <b>{n}</b></button>)}
        </div>
        <small>{dd?.lastSuccess&&("共 "+dd.total+" 个平台账号，关联 "+dd.linked+" / "+dd.orderNames+" 个历史店名。")}每 6 小时检测一次，距到期 14 天内提示。东达未提供日期时按授权检测结果显示，仅中台提醒。</small>
      </section>}
      {tab===5&&<p className="sc-help">展示已生成的中台标准别名。妙手仅通过同步比对，外部系统不会被自动改名。</p>}
      {tab===4&&<><p className="sc-help">按平台下单时间追溯原负责人，交接时刻归新负责人。退款跟随原单。本页不修改原财务报表。</p>
        {data.canProfile&&<form className="sc-ops" onSubmit={checkOrder}><input aria-label="平台订单号" required value={order} onChange={e=>{setOrder(e.target.value);setTrace(undefined)}} placeholder="输入平台订单号"/><button disabled={!order.trim()}>查询订单归属</button></form>}
        {trace&&<Notice text={trace.length?trace.map(t=>[t.shop||"未唯一匹配",stamp(t.at),t.assignment?.ownerName?item(t.assignment):"缺少任期或下单信息，待核实","现负责人 "+(t.current||"未分配")].join(" · ")).join(" / "):"未找到该平台订单，请核对订单号和妙手同步范围。"}/>}</>}
      <div className="sc-filters"><label><Search size={16}/><input placeholder={tab===2?"搜索账号、简称、平台或负责人":"搜索编码、别名、负责人或项目组"} value={q} onChange={e=>{setQ(e.target.value);setPage(0)}}/></label>
        {tab===2?<>{select("全部系统",src,[["dd","俄罗斯 2 仓 · 东达"],["ms","妙手 ERP"],["sn","神牛 WMS"],["warehouse","其他仓库"]],setSrc)}
          {select("全部状态",group,[["issue","到期与失效"],...Array.from(new Set(grants.map(g=>g.label))).map(v=>[v])],setGroup)}</>:
          tab!==4&&select("全部平台",src,Array.from(new Set(records.map(s=>s.platform).filter(Boolean))).sort().map(p=>[p]),setSrc)}
        {tab===0&&select("全部归属",group,[["unassigned","未分配负责人"],["virtual","仅在妙手"],["noCode","未核定编码"],...directory.projectGroups.map(g=>[g])],setGroup)}
        {tab===5&&select("全部状态",group,[["已一致"],["待外部改名"],["仅中台"]],setGroup)}
        {(q||src||group)&&<button onClick={()=>go(tab)}>清空筛选</button>}<small>{count} 条{tab===3?"档案冲突":""}</small></div>
      {tab===3&&data.admin&&<details className="sc-reviews" open><summary>原登记表核对 · {open} 组未处理</summary>
        <Grid heads={["历史编码","冲突原因","来源行","核实结果",""]}>{reviews.filter(r=>includes(q,r.code,r.issue,...r.sources)).map(r=><tr key={r.code}>
          <td><strong>{r.code}</strong></td><td>{r.issue}</td><td>{r.sources.map(x=><small key={x}>{x}</small>)}</td>
          <td>{r.decision?.decision||"待确认"}<small>{r.decision&&r.decision.actor+" · "+r.decision.note}</small></td><td><button onClick={()=>setEdit({review:r})}>核对</button></td></tr>)}</Grid></details>}
      {tab===2?<Grid heads={["店铺 / 编码","系统与原名","核验状态","有效期至","最近核验 / 负责人","操作"]}>{slice(authorizations).map(g=>{
        const s=index.get(g.key);return <tr key={g.key+":"+g.kind+":"+g.id}>{s?shopCell(s):<td><strong>{g.account}</strong><small>{g.platform?.toUpperCase()} · 暂无订单关联</small></td>}<td>{g.name}<small>{g.automatic?g.account+" · "+g.alias:g.alias}</small></td>
        <td><Status value={g.label}/><small>{g.automatic?(g.enabled?"东达授权检测":"东达已停用"):(g.kind==="ms"?"妙手回读":g.checkedAt?"人工核验":"仓库订单线索")}</small></td><td>{g.automatic&&!g.expiresAt?"未提供":stamp(g.expiresAt)}</td>
        <td>{stamp(g.checkedAt)}<small>{s?.ownerName||"未分配"}</small></td><td>
          {g.kind==="ms"?<a href="#miaoshou">查看妙手</a>:<>{data.canProfile&&s&&!g.automatic&&g.label!=="未匹配账号"&&<button onClick={()=>setEdit({shop:s,grant:g})}>核验</button>}
          {["dd","sn"].includes(g.kind)&&<a href={g.kind==="dd"?"https://fsdd.yunwms.com/":"https://shenniu.topwms.com/auth/shop"} target="_blank" rel="noreferrer">仓库后台 ↗</a>}</>}</td></tr>})}</Grid>:
       tab===4?<Grid heads={["生效时间","店铺","原归属","新归属","操作人"]}>{slice(changes).map(h=><tr key={h.key+h.at}><td>{stamp(h.at)}</td>{shopCell(index.get(h.key)!)}
        <td>{item(h.before)}<small>{h.oldAlias}</small></td><td>{item(h.after)}<small>{h.alias}</small></td><td>{h.actor}</td></tr>)}</Grid>:
       tab===5?<Grid heads={["店铺 / 标准别名","妙手昵称","状态","操作"]}>{slice(shops).map(s=><tr key={s.key}>{shopCell(s)}<td>{s.miaoshouAlias||"—"}</td><td><Status value={s.sync}/></td><td><button onClick={()=>navigator.clipboard.writeText(s.standard).then(()=>setError("已复制标准别名")).catch(()=>setError("复制失败，请选中别名复制。"))}><Copy size={14}/>复制</button></td></tr>)}</Grid>:
       <Grid heads={["店铺 / 编码","仓库原名","负责人 / 项目组","妙手关联",tab===3?"待确认事项":"档案状态",""]}>{slice(shops).map(s=><tr key={s.key}>
        {shopCell(s)}<td>{s.rawName||"暂无仓库订单"}<small>{s.virtual?"仅在妙手":s.orderLines.toLocaleString()+" 行 · "+stamp(s.latestOrderAt).slice(0,10)}</small></td>
        <td>{s.ownerName||"未分配"}<small>{s.projectGroup||"未分组"}</small></td><td>{s.miaoshouMatched?"已匹配":"未匹配"}<small>{s.miaoshouAlias}</small></td>
        <td>{s.issues.length?<><Status value="待确认"/><small>{s.issues.join(" · ")}</small></>:<Status value={s.standard?"已确认":s.code?"沿用原码":"待完善"}/>}</td>
        <td><button onClick={()=>setEdit({shop:s})}>{data.canProfile?"维护":"查看"}<ArrowRight size={14}/></button></td></tr>)}</Grid>}
      <div className="sc-pages"><small>每页 {size} 条</small><button aria-label="上一页" disabled={!n} onClick={()=>setPage(n-1)}><ChevronLeft size={15}/></button>{n+1} / {pages}<button aria-label="下一页" disabled={n+1>=pages} onClick={()=>setPage(n+1)}><ChevronRight size={15}/></button></div>
      </>}
    </section>
    {edit&&<EditorPanel editor={edit} data={data} close={()=>setEdit(undefined)} refresh={load}/>}
  </main>
}
