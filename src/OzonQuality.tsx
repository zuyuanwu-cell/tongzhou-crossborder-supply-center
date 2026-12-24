import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileCheck2, X, ArrowLeft, Search } from "lucide-react";
import { downloadOzonOriginal, requestJson, type QualificationRecord } from "./api";
import "./ozon-quality.css";

type Fields = { name:string; number:string; certificate_type:string; certificate_country:string; accordance_type:string; issue_date:string; expiry:string; infinite:boolean; product_type:string; link_to_registry:string };
type FileRef = { name:string; sha?:string; index?:number; size?:number; content?:string };
type Draft = { id:string; version:number; fields:Fields; files:FileRef[]; problem:string; kind:string; automatic:boolean; prepare:boolean; sourceTag:string };
type Info = { records:Draft[]; stores:{id:string;name:string;enabled:boolean}[]; submit:boolean; review:boolean; dictionary:Record<string,Record<string,string>> };
type Row = { id?:string; store:string; storeId:string; name:string; number:string; version:number; state:string; writable:boolean; message:string; platformId?:string; approval?:string; reviewer?:string; reviewedAt?:string; reason?:string; checkedAt?:string; kind?:string; country?:string; issueDate?:string; expiry?:string; skus?:string[] };
type Entry = { id:string; state:string; author:string; at:string; count:number };
type Report = Entry & { rows:Row[]; own?:boolean; partial?:boolean; expires?:number };
const labels:Record<string,string> = {preview:"只读预检",ready:"资料齐全",readonly:"仅预检",submitted:"已受理",needs_review:"待核对",pending:"待核对",unknown:"结果未知",conflict:"同号冲突",missing:"资料不全",check_failed:"核对失败",skipped_approved:"已批准，跳过",queued:"排队中",running:"处理中",sending:"发送中",cancelled:"已停止",finished:"处理结束",interrupted:"已中断",failed:"提交失败",blocked:"未创建",approved:"已批准",rejected:"已驳回",not_received:"确认未送达",unverified:"未核实"};
const call = <T,>(path:string,data?:unknown,method="POST") => requestJson<T>("/api/ozon/quality/"+path, data ? { method, body: JSON.stringify(data) } : undefined);
const toggle = (ids:string[],id:string) => ids.includes(id) ? ids.filter(x=>x!==id) : [...ids,id];
const time = (v:string) => new Date(v).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
const textDate = (v:string) => v && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)+28800000).toISOString().slice(0,10) : "未填写";
const errorText = (e:unknown) => e instanceof Error ? e.message : "操作失败，请稍后重试";

export function OzonQuality({records}:{records:QualificationRecord[]}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="ghost-button oq-launch" onClick={()=>setOpen(true)}><FileCheck2 size={16}/>上传到 Ozon</button>
    {open && createPortal(<Workspace records={records} close={()=>setOpen(false)}/>,document.body)}
  </>;
}
function Workspace({records,close}:{records:QualificationRecord[];close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [info,setInfo]=useState<Info>();
  const [selected,select]=useState<string[]>([]), [shops,setShops]=useState<string[]>([]);
  const [query,search]=useState(""),[shopQuery,searchShop]=useState("");
  const [editing,edit]=useState<Draft>(), [report,show]=useState<Report>(), [history,list]=useState<Entry[]>();
  const [busy,setBusy]=useState(false), [error,warn]=useState(""), [notice,notify]=useState("");
  const [confirmed,ack]=useState(false), [review,setReview]=useState<Row>();
  const [checks,setChecks]=useState<Record<string,string>>({});
  const [only,setOnly]=useState(false);
  const [kind,filterKind]=useState("");
  const [more,setMore]=useState(true);
  const pending=useRef(false);
  async function run(task:()=>Promise<void>) {
    if(pending.current) return;
    pending.current=true; setBusy(true); warn(""); notify("");
    try { await task(); } catch(e){warn(errorText(e));} finally {pending.current=false;setBusy(false);}
  }
  const draft=(id:string)=>info?.records.find(r=>r.id===id);
  const reload=async()=>{const next=await call<Info>("stores");setInfo(next);if(next.stores.length===1)setShops([next.stores[0].id]);};
  useEffect(()=>{const d=dialog.current!;d.showModal(); void run(reload);return ()=>d.close();},[]);
  useEffect(()=>{
    if(!report || !["running","queued"].includes(report.state)) return;
    let ignore=false;
    const handle=setInterval(async()=>{
      if(pending.current)return;
      try {const r=await call<Report>("batches/"+report.id);if(!ignore && !pending.current)show(r);}
      catch(e){if(!ignore)warn(errorText(e));}
    },4000);
    return ()=>{ignore=true;clearInterval(handle);};
  },[report?.id,report?.state]);
  const src=records.find(r=>r.id===editing?.id);
  const editRow=(r:QualificationRecord)=>{
    warn("");notify("");
    edit(draft(r.id));
  };
  const reset=()=>{show(undefined);list(undefined);edit(undefined);ack(false);setReview(undefined);warn("");notify("");};
  const back=()=>{if(review)setReview(undefined);else if(report && history){show(undefined);ack(false);}else reset();warn("");notify("");};
  const grouped=new Map<string,QualificationRecord[]>();
  for(const r of records) {
    const d=draft(r.id);
    if (!d?.kind)continue;
    const key=d.fields.number || "#"+r.id;
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key)!.push(r);
  }
  const groups=[...grouped.values()].map(items=>{
    const first=draft(items[0].id)!;
    const problem=items.map(r=>draft(r.id)?.problem).find(Boolean);
    return {items,first,problem,ids:items.map(r=>r.id)};
  });
  const rows=groups.filter(({items,first,ids,problem})=>(!only || ids.some(id=>selected.includes(id))) &&
    (!kind || (kind==="problem" ? !!problem : first.kind===kind)) &&
    [first.fields.number,...items.flatMap(r=>[r.qualificationName,r.productName,r.sku])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const selectedCount=groups.filter(g=>g.ids.some(id=>selected.includes(id))).length;
  const usable=rows.filter(g=>!g.problem).flatMap(g=>g.ids);
  const chosen=usable.length>0 && usable.every(id=>selected.includes(id));
  const ready=report?.rows.filter(r=>r.state==="ready" && r.writable) || [];
  const skipped=report?.rows.filter(r=>r.state==="skipped_approved").length || 0;
  const preview=async()=>{
    if(!info)return;
    const current=new Map(info.records.map(d=>[d.id,d]));
    const queue=selected.map(id=>current.get(id)!).filter(d=>d?.prepare && info.submit);
    const total=queue.length, failures:string[]=[];
    let finished=0;
    const prepareNext=async()=>{
      for(let d=queue.shift();d;d=queue.shift()){
        try {
          const result=await call<Draft>("records/"+encodeURIComponent(d.id)+"/prepare",{version:d.version,sourceTag:d.sourceTag});
          current.set(d.id,result);
        }catch(e){failures.push(d.fields.number+" · "+errorText(e));}
        notify("正在准备简道云原件 "+(++finished)+" / "+total);
      }
    };
    if(total)notify("正在准备简道云原件 0 / "+total);
    await Promise.all([prepareNext(),prepareNext()]);
    setInfo({...info,records:[...current.values()]});
    notify("正在逐店比对已批准证书…");
    const versions=Object.fromEntries(selected.map(id=>[id,current.get(id)?.version || 0]));
    try {
      const result=await call<Report>("previews",{recordIds:selected,storeIds:shops,versions});
      show(result);ack(false);
      if(failures.length)warn(failures.length+" 份原件未就绪，"+failures[0]);
    }finally{notify("");}
  };
  const save=async()=>{
    if(!editing || !info)return;
    const result=await call<Draft>("records/"+encodeURIComponent(editing.id),editing,"PUT");
    setInfo({...info,records:[result,...info.records.filter(r=>r.id!==result.id)]});
    const ids=groups.find(g=>g.ids.includes(result.id))?.ids || [result.id];
    select([...new Set([...selected,...ids])]);
    edit(undefined);notify("已保存第 "+result.version+" 版并选中该资质。"+(result.problem||""));
  };
  const change=(patch:Partial<Fields>)=>editing && edit({...editing,fields:{...editing.fields,...patch}});
  const keyInput=(label:string,key:Exclude<keyof Fields,"infinite">,type="text",hint="")=>
    <label>{label}<input type={type} value={editing!.fields[key]} placeholder={hint} disabled={key==="expiry" && editing!.fields.infinite} onChange={e=>change({[key]:e.target.value})}/></label>;
  const choice=(label:string,key:"certificate_type"|"accordance_type"|"product_type",dict:string)=>
    <label>{label}<select value={editing!.fields[key]} onChange={e=>change({[key]:e.target.value})}><option value="">请选择</option>{Object.entries(info!.dictionary[dict]).filter(([key])=>dict==="types" ? (editing?.kind==="EAC"?["DECLARATION","CERTIFICATE_OF_CONFORMITY"]:["CERTIFICATE_OF_REGISTRATION"]).includes(key) : dict!=="standards" || key==="EAEU").map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>;
  const pick=async(files:File[])=>{
    if(!editing || !files.length)return;
    if(files.reduce((n,f)=>n+f.size,0)>20971520)throw Error("一次上传的本地原件合计最多 20 MB");
    const added=await Promise.all(files.map(file=>new Promise<FileRef>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(Error("读取文件失败"));
      reader.onload=()=>resolve({name:file.name,size:file.size,content:String(reader.result).split(",")[1]});
      reader.readAsDataURL(file);
    })));
    edit({...editing,files:[...editing.files,...added]});
  };
  return <dialog ref={dialog} className="oq" aria-label="Ozon 质量文件" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><div><h2><FileCheck2 size={21}/>Ozon 质量文件</h2><span>证书创建与核对 · 不关联商品</span></div>
      <button aria-label="关闭" disabled={busy} onClick={close}><X size={19}/></button></header>
    <nav>
      {(report || editing) ? <button disabled={busy} onClick={back}><ArrowLeft size={15}/>返回{review?"批次":history?"记录":"选择"}</button> :
      <><button aria-pressed={!history} disabled={busy} onClick={reset}>准备资料</button>
        <button aria-pressed={!!history} disabled={busy} onClick={()=>run(async()=>{list(await call<Entry[]>("batches"));setMore(true);})}>核对与提交记录</button></>}
      {info && <small>{info.submit && info.stores.some(s=>s.enabled)?"仅指定店铺可提交":"仅开放资料准备和预检"} · 预检不发送原件</small>}
    </nav>
    {error && <div role="alert" className="oq-error">{error}</div>}
    {notice && <div role="status" className="oq-notice">{notice}</div>}
    {!info ? <div className="oq-pad">{busy?"读取资质和授权店铺…":<button onClick={()=>run(reload)}>重新加载</button>}</div> :
    editing && src ? <>
      <fieldset disabled={busy} className="oq-body oq-edit">
        <fieldset className="oq-fields" disabled={!info.submit}>
        <h3>{src.sku} · {src.qualificationName}</h3>
        <p>简道云发证日 {textDate(src.effectiveDate)}，到期日 {textDate(src.expiryDate)}。{editing.problem || "已自动填入，返回选择即可预检，无需另存。"} 保存只更新中台资料。</p>
        <div className="oq-grid">
          {keyInput("证书名称","name")}{keyInput("证书编号","number","text","保留前导零、符号和大小写")}{choice("证书类型","certificate_type","types")}
          {keyInput("签发国","certificate_country","text","如 RU、KG")}{choice("认证标准","accordance_type","standards")}{editing.kind==="国家注册证书" && choice("商品类型","product_type","products")}
          {keyInput("签发日期","issue_date","date")}{keyInput("到期日期","expiry","date")}
          <label className="oq-check"><input type="checkbox" checked={editing.fields.infinite} onChange={e=>change({infinite:e.target.checked,expiry:""})}/>长期有效</label>
        </div>
        {editing.fields.link_to_registry && keyInput("登记网址（按需）","link_to_registry","url","https://")}
        <h3>证书原件</h3>
        <p>可选用当前资质下的原件，或上传本地 PDF、JPG、PNG。单件最多 20 MB。保存后按文件内容固定版本。</p>
        {src.files.map((f,index)=><label className="oq-check" key={index}><input type="checkbox" checked={editing.files.some(a=>a.index===index)} onChange={e=>edit({...editing,files:e.target.checked?[...editing.files,{index,name:f.name}]:editing.files.filter(a=>a.index!==index)})}/>{f.name} · 资质库</label>)}
        </fieldset>
        {editing.files.map((f,i)=>f.index==null && <div key={i} className="oq-file">{f.name} · {f.sha?"已保存 · "+f.sha.slice(0,10):"待上传"}
          {f.sha && <button onClick={()=>run(async()=>{
            const blob=await downloadOzonOriginal(editing.id,editing.version,f.sha!);
            const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=f.name;link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),30000);
          })}>下载原件</button>}
          {info.submit && <button onClick={()=>edit({...editing,files:editing.files.filter((_,j)=>j!==i)})}>移除</button>}</div>)}
        {info.submit && <input type="file" aria-label="上传本地原件" multiple accept=".pdf,.png,.jpg,.jpeg" onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value="";void run(()=>pick(files));}}/>}
      </fieldset>
      <footer><span>{editing.version ? "第 "+editing.version+" 版" : "简道云"} · 已选 {editing.files.length} 份原件</span>{info.submit && <button className="oq-primary" disabled={busy} onClick={()=>run(save)}>{busy?"正在处理…":"保存并选中"}</button>}</footer>
    </> : review && report ? <form className="oq-pad" onSubmit={e=>{
      e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
      void run(async()=>{show(await call<Report>("items/"+review.id+"/reconcile",data));setReview(undefined);});
    }}>
      <h3>{review.store} · {review.number}</h3><p>仅凭已批准清单中未出现该编号，不能判定未送达。确认驳回或未送达后可以重新预检，系统不会自动重发。</p>
      <label>平台核对结论<select name="approval" required defaultValue=""><option value="">请选择</option><option value="pending">审核中</option><option value="approved">已批准</option><option value="rejected">已驳回，允许重新预检</option>{!review.platformId && <option value="not_received">已证实未送达，允许重新预检</option>}</select></label>
      <label>平台证书 ID<input name="platformId" defaultValue={review.platformId} readOnly={!!review.platformId}/></label>
      <label>核对依据<textarea name="reason" required minLength={4} maxLength={300} placeholder="核对时间、后台结果或平台工单编号，请勿填写密钥"/></label>
      <button className="oq-primary" disabled={busy}>登记核对结果</button>
    </form> : report ? <>
      <section className="oq-body">
        <h3>{labels[report.state]} · {report.author} · {time(report.at)}</h3>
        {report.state==="preview" ? <p>共 {report.rows.length} 份 · 可提交 {ready.length} 份 · 已批准跳过 {skipped} 份 · 暂缓 {report.rows.length-ready.length-skipped} 份。预检有效期 30 分钟。</p> : <p>已受理仅代表收到申请。审核结果以 Ozon 后台为准。停止只取消尚未发出的申请。</p>}
        <div className="oq-table"><table><thead><tr><th>店铺</th><th>证书与版本</th><th>本次结果</th><th>平台证书 ID</th><th>说明与核对</th></tr></thead>
          <tbody>{report.rows.map((r,i)=><tr key={i}>
            <td>{r.store}</td><td>{r.number || "无编号"}{r.version>0?" · 第 "+r.version+" 版":""}<small>{r.name}</small>
              {r.kind && <small>{r.kind} · {r.country} · {r.issueDate} 至 {r.expiry}</small>}
              {!!r.skus?.length && <small>{r.skus.join("、")}</small>}</td>
            <td><b className={"oq-tag "+r.state}>{labels[r.state]}</b>{r.state==="ready" && !r.writable && <small>仅预检</small>}{r.approval && <small>审核 · {r.approval==="pending"?"审核中":labels[r.approval]}</small>}</td>
            <td>{r.platformId || "—"}</td><td>{r.message}{r.checkedAt && <small>{time(r.checkedAt)}</small>}{r.reviewer && <small>{r.reviewer} · {time(r.reviewedAt!)} · {r.reason}</small>}
            {info.review && ["submitted","unknown","needs_review","failed"].includes(r.state) && ["unverified","pending"].includes(r.approval||"") && <button disabled={busy} onClick={()=>setReview(r)}>登记核对</button>}</td>
          </tr>)}</tbody></table></div>
      </section>
      <footer>
        {report.state==="preview" && info.submit && !history && !!ready.length ? <>
          <label className="oq-check"><input type="checkbox" checked={confirmed} onChange={e=>ack(e.target.checked)}/>已核实无历史待审同号，同意向所列店铺发送原件校验并创建证书</label>
          <button className="oq-primary" disabled={busy || !confirmed || (report.expires||0)<Date.now()} onClick={()=>run(async()=>{show(await call<Report>("batches",{previewId:report.id,confirmed:true,count:ready.length}));ack(false);})}>确认向 {new Set(ready.map(r=>r.storeId)).size} 家店提交 {ready.length} 份</button>
        </> : <><span>只显示当前有权访问的资料和店铺</span>
          {["running","queued"].includes(report.state) && report.own && !report.partial && info.submit && <button disabled={busy} onClick={()=>run(async()=>show(await call<Report>("batches/"+report.id+"/cancel",{})))}>停止后续提交</button>}
          {report.state==="preview" && !history && <button disabled={busy} onClick={()=>run(preview)}>重新预检</button>}</>}
      </footer>
    </> : history ? <section className="oq-body">
      <p>保留最近 7 天的个人预检及有权查看的提交批次。时间为北京时间。</p>
      {!history.length && <p>暂无核对或提交记录</p>}
      {history.length >= 50 && more && <button disabled={busy} onClick={()=>run(async()=>{
        const next=await call<Entry[]>("batches?offset="+history.length);
        list([...history,...next]);setMore(next.length===50);
      })}>加载更早记录</button>}
      {history.map(b=><button key={b.id} className="oq-item" disabled={busy} onClick={()=>run(async()=>show(await call<Report>("batches/"+b.id)))}><strong>{labels[b.state]}</strong> {time(b.at)} · {b.author} · {b.count} 份 <span>查看明细 →</span></button>)}
    </section> : <>
      <div className="oq-split" aria-busy={busy}>
        <section>
          <h3>俄罗斯资质 <small>按编号合并 · {rows.length} 份证书</small></h3>
          <div className="oq-search"><Search size={16}/><input aria-label="搜索资质" placeholder="SKU、产品或证书编号" value={query} onChange={e=>search(e.target.value)}/><button aria-pressed={only} onClick={()=>setOnly(!only)}>已选 {selectedCount}</button></div>
          <div className="oq-filters"><select aria-label="筛选证书" value={kind} onChange={e=>filterKind(e.target.value)}>
            <option value="">全部证书</option><option value="EAC">EAC</option><option value="国家注册证书">国家注册证书</option><option value="problem">待处理</option>
          </select><button disabled={busy || !usable.length} onClick={()=>select(chosen?selected.filter(id=>!usable.includes(id)):[...new Set([...selected,...usable])])}>{chosen?"取消全选":"全选可预检"} · {rows.filter(g=>!g.problem).length}</button></div>
          <div className="oq-scroll">
          {rows.map(({items,first,problem,ids})=>{
            const checked=ids.every(id=>selected.includes(id));
            return <div key={first.id} className="oq-item">
              <label><input type="checkbox" disabled={busy} checked={checked} onChange={()=>select(checked ? selected.filter(id=>!ids.includes(id)) : [...new Set([...selected,...ids])])}/>
                <span><strong>{first.kind} · {first.fields.number || "未登记编号"}</strong>
                <small>{items[0].productName} · {items.map(r=>r.sku).join("、")}</small>
                <small className={problem?"oq-warn":"oq-ok"}>{problem || [first.fields.certificate_country,first.fields.issue_date+" 至 "+(first.fields.expiry||"长期有效"),first.prepare?"简道云原件":("第 "+first.version+" 版")].join(" · ")}</small></span></label>
              <button disabled={busy} onClick={()=>editRow(items.find(r=>draft(r.id)?.problem) || items[0])}>{problem && info.submit?"核实":"详情"}</button>
            </div>;
          })}
          {!rows.length && <p>没有匹配的资质，请调整筛选条件。</p>}</div>
        </section>
        <section><h3>目标店铺 <small>{info.stores.length} 家可用</small></h3>
          <input aria-label="搜索授权店铺" placeholder="搜索授权店铺" value={shopQuery} onChange={e=>searchShop(e.target.value)}/>
          <div className="oq-scroll">{info.stores.filter(s=>s.name.toLowerCase().includes(shopQuery.trim().toLowerCase())).map(s=>
            <div className="oq-shop" key={s.id}><label className="oq-check"><input type="checkbox" disabled={busy} checked={shops.includes(s.id)} onChange={()=>setShops(toggle(shops,s.id))}/>{s.name}</label>
            <div><small>{checks[s.id] || (s.enabled?"已开放提交":"仅预检")}</small><button disabled={busy} onClick={()=>run(async()=>{
              const v=await call<{count:number}>("stores/"+encodeURIComponent(s.id)+"/check");
              setChecks({...checks,[s.id]:"已批准 "+v.count+" 个编号"});
            })}>检查授权</button></div></div>)}
          {!info.stores.length && <p>没有可用店铺，请联系管理员检查店铺启用状态和协作权限。</p>}
          <p>编号、签发国、有效期和原件自动从简道云带入。多个 SKU 共用一张证时，核对原件一致后每店只提交一次。</p>
          <p>只查询已批准清单，待审申请需在卖家后台确认。预检后由你确认提交范围。</p></div>
        </section>
      </div>
      <footer><span>已选 {selectedCount} 份证书 × {shops.length} 家店铺</span><button className="oq-primary" disabled={busy || !selected.length || !shops.length} onClick={()=>run(preview)}>{busy?"正在核对…":"逐店预检"}</button></footer>
    </>}
  </dialog>;
}
