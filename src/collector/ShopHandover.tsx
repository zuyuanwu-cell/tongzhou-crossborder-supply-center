import React from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import {
  fetchHandoverBoard, sendCollectorCommand, transferCollectorShop,
  type HandoverBoard, type HandoverNode, type HandoverShop,
} from "../api";

const time = (at: string) => at && Number.isFinite(Date.parse(at))
  ? new Date(at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }) : "待刷新";
const message = (e: unknown) => e instanceof Error ? e.message : "操作失败，请刷新后重试。";

export function ShopHandover({canEdit}: {canEdit: boolean}) {
  const [data, setData] = React.useState<HandoverBoard>();
  const manage = canEdit && data?.canManage === true;
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [refresh, setRefresh] = React.useState(0);
  const [source, setSource] = React.useState("");
  const [review, setReview] = React.useState("");
  React.useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next = await fetchHandoverBoard(controller.signal);
        if (controller.signal.aborted) return;
        setData(next);
        setError("");
        setReview(token => next.candidates.some(row => row.token === token) ? token : "");
      } catch (e) {
        if (!controller.signal.aborted) { setError(message(e)); setReview(""); }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 15000);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [refresh]);

  async function run(action: () => Promise<unknown>, success: string) {
    if (!manage || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await action();
      setNotice(success);
    } catch (e) {
      setNotice(message(e));
    } finally {
      setReview("");
      setRefresh(value => value + 1);
      setBusy(false);
    }
  }

  const target = data?.primary;
  const rows = data?.candidates.filter(row => !source || row.fromId === source) || [];
  const ready = rows.filter(row => !!row.token).length;
  function device(n: HandoverNode, role: string) {
    const status = !n.online ? "离线" : n.running ? "采集中" : !n.upgraded ? "待升级" : n.synced ? "已同步" : "同步中";
    return <div className="cc-transfer-device" key={n.id}>
      <div><small>{role}</small><strong>{n.name}</strong><span className={"cc-tag " + (n.synced ? "good" : "warning")}>{status}</span></div>
      <small>店铺名单 · {time(n.storeListAt)}</small>
      {manage && <button type="button" className="cc-btn small" disabled={busy || !n.online || n.running || !!error}
        onClick={() => run(() => sendCollectorCommand(n.id, {type:"refresh-stores"}), "已请" + n.name + "刷新紫鸟店铺，请等待名单时间更新。")}>
        <RefreshCw size={12}/>刷新店铺</button>}
    </div>;
  }
  function controls(row: HandoverShop) {
    if (!manage) return <span>仅查看</span>;
    if (!row.token || row.token !== review) return <button type="button" className="cc-btn small"
      disabled={busy || !row.token || !!error} onClick={() => {setNotice(""); setReview(row.token);}}>交接</button>;
    return <div className="cc-transfer-confirm">
      <strong>将此店交给{target?.name}？</strong>
      <small>确认后，原电脑将停止采集这家店。历史日报保留。</small>
      <div><button type="button" className="cc-btn small primary" disabled={busy || !!error}
        onClick={() => run(() => transferCollectorShop(row.token), "已保存交接，请在下方查看两台电脑的同步状态。")}>确认交接</button>
      <button type="button" className="cc-btn small" disabled={busy} onClick={() => setReview("")}>取消</button></div>
    </div>;
  }
  return <section className="cc-transfer">
    <div className="cc-transfer-line">
      <strong>Shopee 采集归属</strong>
      {data && <span>两端均启用 {data.shared} 个窗口 · 两端均已匹配 {data.overlap} 个 · 办公电脑已同步跳过 {data.suppressed} 个</span>}
      <button type="button" className="cc-btn small" disabled={busy} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={13}/>刷新状态</button>
    </div>
    {error && <div role="alert" className="cc-notice bad">{error}</div>}
    {notice && <div role="status" className="cc-notice">{notice}</div>}
    {!data && !error && <div className="cc-empty">正在读取电脑和店铺名单…</div>}
    {data && <>
      {!data.configured || !target ? <div className="cc-notice bad">未找到已绑定的主采集电脑，暂不能交接。</div> : null}
      <div className="cc-transfer-devices">
        <div>{data.sources.map(n => device(n, "来源"))}</div>
        <ArrowRight size={18}/>
        {target && device(target, "接手")}
      </div>
      {data.duplicates.length > 0 && <details>
        <summary>两端均已匹配的窗口 · {data.duplicates.length}</summary>
        <div className="cc-table-wrap"><table className="cc-table">
          <thead><tr><th>店铺</th><th>紫鸟编号</th><th>来源电脑</th><th>采集归属</th><th>来源电脑状态</th></tr></thead>
          <tbody>{data.duplicates.map(d => <tr key={d.fromId + "/" + d.storeId}>
            <td>{d.shopName}</td><td>{d.storeId}</td><td>{d.fromName}</td>
            <td>{d.aligned ? target?.name : "绑定待核实"}</td>
            <td><span className={"cc-tag " + (d.suppressed ? "good" : "warning")}>{d.suppressed ? "已同步跳过" : "尚未确认跳过"}</span></td>
          </tr>)}</tbody>
        </table></div>
      </details>}
      <div className="cc-transfer-line">
        <strong>待交接 {rows.length} 家</strong>
        <span className="cc-tag good">可交接 {ready}</span>
        <span className="cc-tag warning">待处理 {rows.length - ready}</span>
        {data.sources.length > 1 && <select aria-label="来源电脑" value={source} onChange={e => { setSource(e.target.value); setReview(""); }}>
          <option value="">全部来源电脑</option>{data.sources.map(n => <option value={n.id} key={n.id}>{n.name}</option>)}
        </select>}
      </div>
      <small>先在紫鸟为接手电脑授权相同编号的窗口，再刷新两端店铺。仅列出来源电脑已启用且已匹配的店铺。每 15 秒更新状态。</small>
      {rows.length ? <div className="cc-table-wrap"><table className="cc-table">
        <thead><tr><th>店铺 / 妙手编号</th><th>来源电脑 / 紫鸟窗口</th><th>Shopee ID</th><th>核对结果</th><th>操作</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.fromId + "/" + r.storeId}>
          <td><strong>{r.shopName}</strong><small>{r.site} · {r.platformShopName} · {r.miaoshouShopId || "待匹配"}</small></td>
          <td>{r.fromName}<small>{r.storeName} · {r.storeId}</small></td>
          <td>{r.shopeeShopId || "待核实"}</td>
          <td>{r.reasons.length ? <ul>{r.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul> :
            <><span className="cc-tag good">可交接</span><small>接手窗口 · {r.targetStoreName}</small></>}</td>
          <td>{controls(r)}</td>
        </tr>)}</tbody>
      </table></div> : <div className="cc-empty">当前没有待交接的已匹配店铺</div>}
      {!!data.history.length && <>
        <strong>交接记录</strong>
        <div className="cc-table-wrap"><table className="cc-table">
          <thead><tr><th>时间（北京）</th><th>店铺</th><th>交接方向</th><th>操作人</th><th>规则同步</th></tr></thead>
          <tbody>{data.history.map(h => <tr key={h.storeId}>
            <td>{time(h.at)}</td><td>{h.shopName}</td><td>{h.fromName} → {target?.name}</td><td>{h.by}</td>
            <td>{h.sourceSynced ? "原电脑已跳过" : "等待原电脑同步"} · {h.targetSynced ? "接手电脑已匹配" : "等待接手电脑匹配"}</td>
          </tr>)}</tbody>
        </table></div>
        <small>规则同步后由接手电脑按计划采集。实际采集结果请查看「数据质量」。</small>
      </>}
    </>}
  </section>;
}
