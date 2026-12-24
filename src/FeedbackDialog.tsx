import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, Film, History, Image as ImageIcon, Inbox, LoaderCircle, MessageSquarePlus, Paperclip, RefreshCw, Search, Send, UploadCloud, X } from "lucide-react";
import { downloadFeedbackFile, requestJson } from "./api";
import rules from "../config/feedback-files.json";
import { Settings2 } from "lucide-react";
import { FeedbackNotice, FeedbackOpenBot, OpenBotDelivery, type Delivery } from "./FeedbackOpenBot";

type Tab = "new" | "mine" | "all";
type Note = {date:string; items:{type:string;area:string;text:string}[]};
type Attachment = {name:string;size:number;ext:string;kind:"video"|"document"|"image"};
type Post = { id:string; page:string; author?:string; message:string; createdAt:string; status:string; attachments:Attachment[]; delivery?:Delivery };
const statuses = ["待处理","处理中","已解决"];
const formats = [...rules.images,...rules.videos,...rules.documents];
const accept = formats.map(s=>"."+s).join(",");
const mb = 1024*1024;
const sizeLabel = (n:number) => n<mb ? Math.max(1,Math.ceil(n/1024))+" KB" : (n/mb).toFixed(1)+" MB";
const extension = (name:string)=>name.split(".").pop()?.toLowerCase() || "";
const formatTime = (iso:string) => new Date(iso).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"2-digit",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
const errorText = (err:unknown) => err instanceof Error ? err.message : "操作未完成，请重试。";
const makeId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),(b,i)=>
  ([4,6,8,10].includes(i)?"-":"")+b.toString(16).padStart(2,"0")).join("");

function Updates() {
  const [notes,setNotes] = useState<Note[]>();
  const [search,setSearch] = useState("");
  const [error,setError] = useState("");
  const [reload,setReload] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    setError("");
    requestJson<{notes:Note[]}>("/api/release-notes",{signal:controller.signal})
      .then(data=>setNotes(data.notes)).catch(e=>{if(!controller.signal.aborted)setError(errorText(e));});
    return ()=>controller.abort();
  },[reload]);
  const needle = search.trim().toLowerCase();
  const visible = notes?.map(note=>({...note,items:note.items.filter(i=>
    [note.date,i.type,i.area,i.text].join(" ").toLowerCase().includes(needle))})).filter(n=>n.items.length);
  return <>
    <label className="fb-search"><Search size={16}/><input type="search" placeholder="搜索日期、模块或更新内容" aria-label="搜索更新日志" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <div className="fb-body fb-timeline" key={needle}>
      {error ? <p role="alert">{error} <button type="button" onClick={()=>setReload(v=>v+1)}>重试</button></p>
        : !visible ? <div className="fb-empty">正在读取更新记录…</div>
        : !visible.length ? <div className="fb-empty">没有找到相符的更新</div>
        : visible.map(note=><section className="fb-version" key={note.date}>
            <h3><time dateTime={note.date}>{note.date.replaceAll("-",".")}</time>{notes?.[0].date===note.date && <span>最新</span>}</h3>
            {note.items.map((item,index)=><div className="fb-change" key={index}>
              <span className="fb-tag" data-label={item.type}>{item.type}</span>
              <div><strong>{item.area}</strong><p>{item.text}</p></div>
            </div>)}
          </section>)}
    </div>
  </>;
}

function Thumbnail({file}:{file:File}) {
  const [url,setUrl] = useState("");
  const ext = extension(file.name);
  useEffect(()=>{
    if(!rules.images.includes(extension(file.name)))return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  return url ? <img src={url} alt=""/> : rules.videos.includes(ext) ? <Film size={21}/> : <FileText size={21}/>;
}

function SavedFile({id,index,file}:{id:string;index:number;file:Attachment}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [url,setUrl] = useState("");
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  async function open(){
    setBusy(true);setError("");
    try {
      const data = await downloadFeedbackFile(id,index);
      if(file.kind==="document") {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(data);
        link.download = file.name;
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      } else {
        const mime = file.kind==="image" ? "image/"+(file.ext==="jpg"?"jpeg":file.ext)
          : file.ext==="webm"?"video/webm":file.ext==="mov"?"video/quicktime":"video/mp4";
        setUrl(URL.createObjectURL(data.slice(0,data.size,mime)));
      }
    } catch(e){setError(errorText(e));} finally {setBusy(false);}
  }
  const Icon = file.kind==="image"?ImageIcon:file.kind==="video"?Film:Download;
  return <div className="fb-saved">
    <button type="button" disabled={busy} onClick={()=>url?setUrl(""):void open()}>
      {busy?<LoaderCircle className="spinning" size={15}/>:<Icon size={15}/>}<span>{file.name}</span><small>{sizeLabel(file.size)}</small>
    </button>
    {url && <><a href={url} download={file.name}><Download size={14}/> 下载</a>
      {file.kind==="image"?<img alt={file.name} src={url}/>:<video controls src={url} preload="metadata"/>}</>}
    {error && <small role="alert">{error}</small>}
  </div>;
}

function InboxList({scope}:{scope:"mine"|"all"}) {
  const [configure,setConfigure]=useState(false);
  const [status,setStatus] = useState("");
  const [page,setPage] = useState(1);
  const [refresh,setRefresh] = useState(0);
  const [data,setData] = useState<{items:Post[];total:number}>();
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  useEffect(()=>{
    const c = new AbortController();
    setData(undefined);setError("");
    const query = new URLSearchParams({scope,status,page:String(page)});
    requestJson<{items:Post[];total:number}>("/api/feedback?"+query,{signal:c.signal}).then(result=>{
      if(!result.items.length && page>1)setPage(v=>v-1);
      else setData(result);
    }).catch(e=>{if(!c.signal.aborted)setError(errorText(e));});
    return ()=>c.abort();
  },[page,scope,status,refresh]);
  async function update(id:string,next:string){
    setSaving(true);setError("");
    try {
      const {item} = await requestJson<{item:Post}>("/api/feedback/"+id,{method:"PATCH",body:JSON.stringify({status:next})});
      if(status)setRefresh(v=>v+1);
      else setData(prev=>prev && {...prev,items:prev.items.map(row=>row.id===id?item:row)});
    } catch(e){setError(errorText(e));} finally {setSaving(false);}
  }
  if(configure && scope==="all")return <FeedbackOpenBot back={()=>{setConfigure(false);setRefresh(v=>v+1);}}/>;
  return <>
    <div className="fb-filters">
      <select aria-label="筛选处理进度" value={status} disabled={saving} onChange={e=>{setStatus(e.target.value);setPage(1);}}>
        <option value="">全部进度</option>{statuses.map(s=><option key={s}>{s}</option>)}
      </select>
      <button type="button" title="刷新" aria-label="刷新反馈" onClick={()=>setRefresh(v=>v+1)} disabled={saving}><RefreshCw size={15}/></button>
      {data && <small>共 {data.total} 条</small>}
      {scope==="all" && <button type="button" className="fb-bot-entry" onClick={()=>setConfigure(true)}><Settings2 size={15}/>OpenBot 推送</button>}
      {data && data.total>15 && <div><button type="button" aria-label="上一页" disabled={saving || page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>{page} / {Math.ceil(data.total/15)}
        <button type="button" aria-label="下一页" disabled={saving || page*15>=data.total} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button></div>}
    </div>
    <div className="fb-body fb-inbox" key={page+status}>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <div className="fb-empty">正在加载反馈…</div>}
      {data && !data.items.length && <div className="fb-empty"><Inbox size={32}/>暂无{status}反馈</div>}
      {data?.items.map(post=><article key={post.id}>
        <header><div><strong>{post.page || "中台"}</strong><small>{scope==="all" && post.author && post.author+" · "}{formatTime(post.createdAt)}</small></div>
        {scope==="all" ? <select aria-label="处理进度" value={post.status} disabled={saving} onChange={e=>void update(post.id,e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select>
          : <span className="fb-tag" data-label={post.status}>{post.status}</span>}</header>
        {post.message && <p>{post.message}</p>}
        {post.attachments.map((file,i)=><SavedFile key={i} id={post.id} index={i} file={file}/>)}
        {scope==="all" && post.delivery && <OpenBotDelivery id={post.id} delivery={post.delivery} onChange={()=>setRefresh(v=>v+1)}/>}
      </article>)}
    </div>
  </>;
}

export function FeedbackDialog({mode,page,manager,close}:{mode:"feedback"|"notes";page:string;manager:boolean;close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [tab,setTab] = useState<Tab>("new");
  const [message,setMessage] = useState("");
  const [files,setFiles] = useState<File[]>([]);
  const [error,setError] = useState("");
  const [sent,setSent] = useState(false);
  const [sending,setSending] = useState(false);
  const [confirm,setConfirm] = useState(false);
  const [drag,setDrag] = useState(false);
  const submission = useRef("");
  const notes = mode==="notes";
  const source = page.replace(/[#?&=:/\\]/g,"·").slice(0,60);
  const total = files.reduce((n,f)=>n+f.size,0);
  useEffect(()=>{
    const modal = dialog.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modal.showModal();
    modal.querySelector<HTMLElement>("textarea,input")?.focus();
    return ()=>{modal.close();document.body.style.overflow=old;};
  },[]);
  function dismiss(){
    if(sending)return;
    if(message.trim()||files.length)setConfirm(true);
    else close();
  }
  function edit(){submission.current="";setError("");setConfirm(false);}
  function add(incoming:File[]){
    if(sending || !incoming.length)return;
    setError("");
    if(files.length+incoming.length>rules.maxCount)return setError("每次最多上传 8 个附件。");
    for(const f of incoming){
      const ext=extension(f.name);
      if(!formats.includes(ext)||!f.name.includes("."))return setError(f.name+" 格式不支持，请选择图片、常用文档、压缩包或视频。");
      if(f.name.length>150 || /[\\/:*?"<>|]/.test(f.name))return setError("请缩短附件名称并去掉特殊字符。");
      const limit=rules.videos.includes(ext)?rules.videoMB:rules.fileMB;
      if(!f.size||f.size>limit*mb)return setError(f.name+" 为空或超过 "+limit+" MB。");
    }
    if(total+incoming.reduce((n,f)=>n+f.size,0)>rules.maxTotalMB*mb)return setError("附件合计不能超过 49 MB。");
    edit();setFiles([...files,...incoming]);
  }
  async function send(){
    if(sending || (!message.trim() && !files.length))return;
    setSending(true);setError("");
    try{
      const form=new FormData();
      submission.current ||= makeId();
      form.append("meta",JSON.stringify({id:submission.current,page:source,message:message.trim(),names:files.map(f=>f.name)}));
      files.forEach((f,i)=>form.append("files",f,"attachment-"+i));
      await requestJson("/api/feedback",{method:"POST",body:form});
      submission.current="";setMessage("");setFiles([]);setTab("mine");setSent(true);
    } catch(e){setError(errorText(e));} finally {setSending(false);}
  }
  return createPortal(<dialog className={"fb-dialog"+(notes?" fb-notes":"")} ref={dialog} aria-labelledby="fb-title"
    onCancel={e=>{e.preventDefault();dismiss();}}
    onKeyDown={e=>e.stopPropagation()}
    onPasteCapture={e=>{
      if(notes || tab!=="new" || sending || confirm)return;
      const pasted=Array.from(e.clipboardData.files);
      if(!pasted.length)for(const item of Array.from(e.clipboardData.items)){
        const file=item.kind==="file" && item.getAsFile();
        if(file)pasted.push(file);
      }
      if(pasted.length){e.preventDefault();e.stopPropagation();add(pasted);}
    }}
    onDragOver={e=>{e.preventDefault();if(!notes && tab==="new" && !confirm)setDrag(true);}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false);}}
    onDrop={e=>{e.preventDefault();setDrag(false);if(!notes && tab==="new" && !confirm)add(Array.from(e.dataTransfer.files));}}>
    <header className="fb-heading"><span>{notes?<History size={20}/>:<MessageSquarePlus size={20}/>}</span>
      <h2 id="fb-title">{notes?"更新日志":"意见反馈"}</h2>
      <button type="button" aria-label="关闭" disabled={sending} onClick={dismiss}><X size={19}/></button>
    </header>
    {notes ? <Updates/> : confirm ? <div className="fb-body fb-confirm"><strong>要放弃尚未提交的反馈吗？</strong>
      <p>关闭后，已填写的内容和附件将被清除。</p><div><button type="button" onClick={close}>放弃并关闭</button>
      <button className="fb-primary" type="button" onClick={()=>{setConfirm(false);setTab("new");}}>继续填写</button></div></div> : <>
      <nav className="fb-tabs" aria-label="反馈分类">{(["new","mine",...(manager?["all"]:[])] as Tab[]).map(key=>
        <button key={key} type="button" disabled={sending} aria-pressed={tab===key} onClick={()=>{setTab(key);setSent(false);}}>
          {key==="new"?"提交反馈":key==="mine"?"我的反馈":"全部反馈"}</button>)}</nav>
      {sent && <div className="fb-success" role="status"><CheckCircle2 size={16}/>反馈已提交，可在这里查看处理进度。</div>}
      {tab==="new" ? <>
        <div className="fb-body fb-form">
          <div className="fb-label"><label htmlFor="fb-message">反馈内容</label><span>当前页面 · {source}</span></div>
          <div className="fb-text"><textarea id="fb-message" disabled={sending} placeholder="遇到了什么问题？也可以告诉我们你的改进建议。" value={message} maxLength={2000}
            onChange={e=>{edit();setMessage(e.target.value);}}/><small>{message.length} / 2000</small></div>
          <div className="fb-label"><strong><Paperclip size={15}/>附件</strong><small>{files.length} / {rules.maxCount}{total>0 && " · "+sizeLabel(total)}</small></div>
          <input ref={input} hidden type="file" multiple accept={accept} aria-label="选择反馈附件" onChange={e=>{add(Array.from(e.target.files||[]));e.target.value="";}}/>
          <button type="button" disabled={sending} className={"fb-drop"+(drag?" is-drag":"")} onClick={()=>input.current?.click()}>
            <UploadCloud size={24}/><span><b>选择文件</b>，拖到这里或按 <kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴</span>
            <small>截图、文档、ZIP 每个 ≤ 10 MB，视频 ≤ 49 MB，合计 ≤ 49 MB</small>
          </button>
          {files.length>0 && <div className="fb-files">{files.map((file,i)=><div key={i+file.name+file.lastModified}>
            <Thumbnail file={file}/><div><span title={file.name}>{file.name}</span><small>{sizeLabel(file.size)}</small></div>
            <button type="button" disabled={sending} aria-label={"移除 "+file.name} onClick={()=>{edit();setFiles(files.filter((_,j)=>j!==i));}}><X size={16}/></button>
          </div>)}</div>}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="fb-footer"><FeedbackNotice/>
          <button type="button" className="fb-primary" disabled={sending || (!message.trim()&&!files.length)} onClick={()=>void send()}>
            {sending?<LoaderCircle className="spinning" size={16}/>:<Send size={16}/>}{sending?"提交中…":"提交反馈"}</button></footer>
      </> : <InboxList key={tab} scope={tab}/>}
    </>}
  </dialog>,document.body);
}
