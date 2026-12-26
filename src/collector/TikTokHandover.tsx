import React from "react";
import { RefreshCw, Search } from "lucide-react";
import {fetchTikTokHandover,transferTikTokShop,sendCollectorCommand,type TikTokHandoverBoard} from "../api";

const time=(at:string)=>at?new Date(at).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"尚未刷新";
const message=(error:unknown)=>error instanceof Error ? error.message : "读取失败，请刷新";
export function TikTokHandover({canEdit}:{canEdit:boolean}) {
  const [data,setData]=React.useState<TikTokHandoverBoard>();
  const [error,setError]=React.useState(""),[notice,setNotice]=React.useState("");
  const [status,setStatus]=React.useState(""),[device,setDevice]=React.useState(""),[query,setQuery]=React.useState("");
  const [pending,setPending]=React.useState(""),[busy,setBusy]=React.useState(false),[rev,reload]=React.useReducer(v=>v+1,0);
  const manage=canEdit && data?.canManage;
  React.useEffect(()=>{
    const c=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next=await fetchTikTokHandover(c.signal);
        if(c.signal.aborted)return;
        setData(next); setError("");
        setPending(v=>next.rows.some(r=>r.targets.some(t=>t.token===v))?v:"");
      } catch(e){if(!c.signal.aborted){setError(message(e));setPending("");}}
      finally{if(!c.signal.aborted)timer=setTimeout(load,20000);}
    }
    void load();
    return ()=>{c.abort();clearTimeout(timer);};
  },[rev]);
  async function act(task:()=>Promise<unknown>,success:string) {
    if(!manage||busy||error)return;
    setBusy(true);setNotice("");
    try{await task();setNotice(success);}
    catch(e){setNotice(message(e));}
    finally{setPending("");setBusy(false);reload();}
  }
  const all=data?.rows || [];
  const scope=all.filter(r=>!device || r.copies.some(c=>c.nodeId===device));
  const rows=scope.filter(r=>(!status || (status==="重复窗口" ? r.copies.length>1 : status==="待授权" ?
    !r.ownerId && !r.targets.length : status==="可交接" ? r.targets.some(t=>t.token) : r.state===status)) &&
    [r.storeName,r.storeId,r.shopName,r.ownerName,r.site].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="cc-transfer">
    <div className="cc-transfer-line">
      <strong>TikTok 采集归属</strong>
      <span>同一紫鸟窗口只计一次。测试电脑仅支持手动单店预览。</span>
      <button className="cc-btn small" disabled={busy} onClick={reload}><RefreshCw size={13}/>刷新状态</button>
    </div>
    {error && <div role="alert" className="cc-notice bad">{error}</div>}
    {notice && <div role="status" className="cc-notice">{notice}</div>}
    {!data && !error && <div className="cc-empty">正在核对店铺身份…</div>}
    {data && <>
      <div className="cc-tk-devices">{data.devices.map(n=><div className="cc-transfer-device" key={n.id}>
        <div><strong>{n.name}</strong> · {n.role==="test"?"测试":n.role==="production"?"正式":"未分配角色"}
          <span className={"cc-tag "+(n.synced?"good":"warning")}>{!n.online?"离线":!n.upgraded?"待升级":n.running?"采集中":n.synced?"已同步":"同步中"}</span></div>
        <small>定时 {n.schedule || "关闭"} · 主采 {all.filter(r=>r.ownerId===n.id).length} 家</small>
        <small>名单 {time(n.storeListAt)}</small>
        {manage && <button className="cc-btn small" disabled={busy||!!error||!n.online||n.running}
          onClick={()=>act(()=>sendCollectorCommand(n.id,{type:"refresh-stores"}),"已请"+n.name+"刷新，等待名单更新。")}>刷新店铺</button>}
      </div>)}</div>
      <div className="cc-transfer-line cc-tk-filters">
        <select aria-label="所在电脑" value={device} onChange={e=>{setDevice(e.target.value);setPending("");}}>
          <option value="">全部电脑</option>{data.devices.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        <select aria-label="核验状态" value={status} onChange={e=>{setStatus(e.target.value);setPending("");}}>
          <option value="">全部状态</option>{["已验证","待验证","设备异常","身份冲突","待分配","待授权","重复窗口","可交接"].map(s=><option key={s}>{s}</option>)}
        </select>
        <label><Search size={14}/><input type="search" aria-label="搜索店铺" placeholder="店铺、站点或紫鸟编号" value={query} onChange={e=>{setQuery(e.target.value);setPending("");}}/></label>
        <span>显示 {rows.length} / {scope.length} 家 · 已有绑定 {scope.filter(r=>r.verified).length} · 待授权 {scope.filter(r=>!r.ownerId&&!r.targets.length).length}</span>
      </div>
      <div className="cc-table-wrap cc-tk-rows"><table className="cc-table">
        <thead><tr><th>紫鸟窗口 / 编号</th><th>中台店铺</th><th>主采集电脑</th><th>核验状态</th><th>交接</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.storeId}>
          <td><strong>{r.storeName}</strong><small>{r.site} · {r.storeId}</small></td>
          <td>{r.shopName || "—"}<small>{r.copies.map(c=>c.name).join("、")}</small></td>
          <td>{r.ownerName || "待分配"}</td>
          <td><span className={"cc-tag "+(r.state==="已验证"?"good":"warning")}>{r.state}</span>
            {r.hint && <small>{r.hint}</small>}</td>
          <td>{!r.targets.length ? r.ownerId?"暂无其他正式窗口":"待授权" : r.targets.map(t=><div key={t.id}>
            {!manage ? "仅查看" : !t.token ? <small>{t.name} · {t.reasons.join("、")}</small> : pending!==t.token ?
              <button className="cc-btn small" disabled={busy||!!error} onClick={()=>setPending(t.token)}>{r.ownerId?"交接给":"分配给"}{t.name}</button> :
              <div className="cc-transfer-confirm"><strong>{r.ownerName || "待分配"} → {t.name}</strong>
                <small>按接手电脑的计划采集。原电脑停止采集此店，历史数据保留。</small>
                <div><button className="cc-btn small primary" disabled={busy||!!error} onClick={()=>act(()=>transferTikTokShop(t.token),"已保存，请等待两台电脑同步。")}>确认交接</button>
                <button className="cc-btn small" disabled={busy} onClick={()=>setPending("")}>取消</button></div></div>}
          </div>)}</td>
        </tr>)}</tbody></table>{!rows.length && <div className="cc-empty">没有符合条件的窗口</div>}</div>
      <small>交接前请刷新两台电脑的店铺，确保窗口编号相同、设备可用、没有任务或待上传数据。主电脑离线时保留归属。</small>
      <details><summary>交接记录 · 最近 {data.history.length} 条</summary>
        {data.history.map(h=><p key={h.storeId+h.at}>{time(h.at)} · {h.shopName} · {h.fromName || "待分配"} → {h.toName} · {h.by}</p>)}</details>
    </>}
  </section>;
}
