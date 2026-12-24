import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Send, ShieldCheck, Unplug } from "lucide-react";
import { requestJson } from "./api";

type Settings = {
  enabled:boolean; configured:boolean; revision:string; unavailable:boolean;
  destination:string; mode:"signed"|"keyed"|""; includeFiles:boolean; includeAuthor:boolean;
};
type Notice = Pick<Settings,"enabled"|"includeFiles"|"includeAuthor">;
export type Delivery = {state:"待发送"|"待重试"|"失败"|"已停止"|"已接收"; reason?:string; nextAt?:string; attempts?:number};
const endpoint = "/api/feedback/openbot";
const errorText = (e:unknown)=>e instanceof Error?e.message:"操作失败，请重试。";

export function FeedbackNotice(){
  const [notice,setNotice]=useState<Notice>();
  useEffect(()=>{
    const c=new AbortController();
    requestJson<Notice>(endpoint+"/notice",{signal:c.signal}).then(setNotice).catch(()=>{});
    return ()=>c.abort();
  },[]);
  return <small>{notice?.enabled
    ? "反馈内容"+(notice.includeFiles?"和附件":"")+(notice.includeAuthor?"及显示名":"")+"将转交 OpenBot。"
    : notice?"仅本人和管理员可见。":"管理员可启用 OpenBot 转交。"}请先遮挡敏感信息。</small>;
}

export function OpenBotDelivery({delivery,id,onChange}:{delivery:Delivery;id:string;onChange:()=>void}){
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function retry(){
    setBusy(true);setError("");
    try {
      await requestJson(endpoint+"/retry",{method:"POST",body:JSON.stringify({id})});
      onChange();
    } catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  return <div className="fb-delivery">
    <strong data-result={delivery.state}>OpenBot · {delivery.state}</strong>
    {delivery.reason && <span>{delivery.reason}</span>}
    {delivery.nextAt && <span>下次尝试 {new Date(delivery.nextAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false})}</span>}
    {delivery.state==="失败" && <button type="button" disabled={busy} onClick={()=>void retry()}>重新推送</button>}
    {error && <span role="alert">{error}</span>}
  </div>;
}

export function FeedbackOpenBot({back}:{back:()=>void}){
  const [settings,setSettings]=useState<Settings>();
  const [edit,setEdit]=useState<Settings>();
  const [url,setUrl]=useState("");
  const [secret,setSecret]=useState("");
  const [error,setError]=useState("");
  const [result,setResult]=useState("");
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState<"test"|"clear"|null>(null);
  const [reload,setReload]=useState(0);
  function reset(saved:Settings){
    setSettings(saved);setEdit(saved);setUrl("");setSecret("");setConfirm(null);
  }
  useEffect(()=>{
    const c=new AbortController();
    setError("");
    requestJson<{settings:Settings}>(endpoint,{signal:c.signal}).then(data=>reset(data.settings))
      .catch(e=>{if(!c.signal.aborted)setError(errorText(e));});
    return ()=>c.abort();
  },[reload]);
  const changed=!!url.trim() || !!secret.trim() || settings?.includeFiles!==edit?.includeFiles ||
    settings?.includeAuthor!==edit?.includeAuthor || settings?.enabled!==edit?.enabled;
  const keyed=/\/v1\/webhooks\/[^/]+\/[^/]+$/.test(url.trim());
  function touch(){setResult("");setConfirm(null);setError("");}
  async function save(clear=false){
    if(!edit || busy)return;
    setBusy(true);touch();
    const {revision,enabled,includeAuthor,includeFiles}=edit;
    try{
      const data=await requestJson<{settings:Settings}>(endpoint,{method:"PUT",body:JSON.stringify(clear?{clear:true,revision}:
        {revision,enabled,includeAuthor,includeFiles,url:url.trim(),secret:keyed?"":secret.trim()})});
      reset(data.settings);
      setResult(clear?"配置已清除，原有链接已失效。":data.settings.enabled?"已启用，将自动推送新反馈。":"配置已保存，自动推送已关闭。");
    }catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  async function test(){
    if(!settings || busy)return;
    setBusy(true);touch();
    try{
      await requestJson(endpoint+"/test",{method:"POST",body:JSON.stringify({revision:settings.revision})});
      setResult("OpenBot 已接收测试事件。请在运行记录里确认工作流是否执行。");
    }catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  return <div className="fb-body fb-bot">
    <div className="fb-bot-heading">
      <button type="button" disabled={busy} onClick={back} aria-label="返回全部反馈"><ArrowLeft size={17}/></button>
      <strong>OpenBot 推送</strong>
      {settings && <span data-on={settings.enabled}>{settings.enabled?"已启用":settings.configured?"已关闭":"未配置"}</span>}
    </div>
    {!settings && !error && <p>正在读取配置…</p>}
    {settings?.unavailable && <p role="alert">暂时无法安全读取推送配置，请联系系统管理员检查集成密钥。</p>}
    {settings && edit && !settings.unavailable && <>
      <p>仅推送启用后新提交的反馈。工作流接收事件 <code>feedback.created</code>，不会自动补发历史记录。</p>
      <fieldset disabled={busy}>
        <label htmlFor="fb-hook">Webhook 地址</label>
        <input id="fb-hook" type="password" autoComplete="new-password" spellCheck={false} value={url} maxLength={512}
          placeholder={settings.configured?settings.destination+" · 留空保留当前配置":"粘贴 OpenBot 地址或带密钥的 URL"}
          onChange={e=>{touch();setUrl(e.target.value);setSecret("");}}/>
        {!keyed && (!settings.configured || url.trim()) && <>
          <label htmlFor="fb-secret">签名密钥（Secret）</label>
          <input id="fb-secret" type="password" autoComplete="new-password" spellCheck={false}
            placeholder="粘贴以 whsec_ 开头的密钥" maxLength={160} value={secret}
            onChange={e=>{touch();setSecret(e.target.value);}}/>
        </>}
        <small><ShieldCheck size={14}/>{keyed?"已识别带密钥的 URL，无需再填密钥。":settings.configured&&!url.trim()
          ? (settings.mode==="signed"?"当前使用签名校验。":"当前使用带密钥的 URL。")+"更换时请粘贴完整地址。"
          :"推荐使用普通地址和签名密钥。保存后不会回显密钥。"}</small>
        <div className="fb-bot-options">
          <label><input type="checkbox" checked={edit.enabled} onChange={e=>{touch();setEdit({...edit,enabled:e.target.checked});}}/>自动推送新反馈</label>
          <label><input type="checkbox" checked={edit.includeFiles} onChange={e=>{touch();setEdit({...edit,includeFiles:e.target.checked});}}/>附带图片、视频和文件的临时链接</label>
          <label><input type="checkbox" checked={edit.includeAuthor} onChange={e=>{touch();setEdit({...edit,includeAuthor:e.target.checked});}}/>附带反馈人的显示名</label>
        </div>
      </fieldset>
      <small>持有链接者可在 24 小时内下载对应附件。停用或修改配置会撤销旧链接，并停止旧任务重试。</small>
      {confirm ? <div className="fb-bot-confirm">
        <div>{confirm==="test"?"将发送一条不含真实反馈和附件的 feedback.test 事件，可能触发工作流。":"清除后将停止推送，需重新填写地址和密钥才能恢复。"}</div>
        <button type="button" onClick={()=>setConfirm(null)}>取消</button>
        <button type="button" className="fb-primary" onClick={()=>confirm==="test"?void test():void save(true)}>{confirm==="test"?"确认发送测试":"确认清除"}</button>
      </div> : <div className="fb-bot-actions">
        {settings.configured && <button type="button" className="fb-clear" disabled={busy} onClick={()=>{touch();setConfirm("clear");}}><Unplug size={14}/>清除配置</button>}
        <button type="button" className="fb-try" disabled={busy||!settings.configured||changed} onClick={()=>{touch();setConfirm("test");}}><Send size={14}/>发送测试</button>
        <button type="button" className="fb-primary" disabled={busy || !changed || (!settings.configured&&!url.trim())} onClick={()=>void save()}>保存配置</button>
      </div>}
    </>}
    {error && <p role="alert">{error} {!settings && <button type="button" onClick={()=>setReload(reload+1)}>重新加载</button>}</p>}
    {result && <p role="status"><CheckCircle2 size={16}/>{result}</p>}
  </div>;
}
