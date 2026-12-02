import React from "react";
import { LoaderCircle, RefreshCw, Warehouse, X } from "lucide-react";
import {
  executeWmsProductAttributeSync, fetchWmsProductAttributeJob, fetchWmsProductAttributeTargets,
  previewWmsProductAttributeSync, type WmsProductAttributeResult, type WmsProductAttributeTarget,
} from "./api";
import "./wms-product-price-sync.css";
import "./wms-product-attribute-sync.css";

const fieldLabels = { length: "长 (cm)", width: "宽 (cm)", height: "高 (cm)", weight: "毛重 (kg)", image: "主图" };
const statusLabels: Record<string, string> = {
  pending: "待同步", writing: "正在写入", unchanged: "已一致", verified: "已同步",
  missing_source: "产品库缺资料", missing_target: "WMS 缺档", conflict: "匹配冲突",
  locked: "WMS 已锁定", unsupported: "暂不支持", failed: "失败", stale: "数据已变化",
  unverified: "待核对", skipped: "已跳过",
};
const running = (job?: WmsProductAttributeResult | null) => job?.status === "queued" || job?.status === "running";

function cellValue(value: string | number, image: boolean) {
  if (!value) return "—";
  if (image && typeof value === "string" && /^https:\/\//.test(value)) {
    return <a href={value} target="_blank" rel="noreferrer">查看主图</a>;
  }
  return value;
}

export function WmsProductAttributeSyncDialog({ skus, onClose }: { skus: string[] | null; onClose: () => void }) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [targets, setTargets] = React.useState<WmsProductAttributeTarget[]>([]);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [preview, setPreview] = React.useState<WmsProductAttributeResult | null>(null);
  const [job, setJob] = React.useState<WmsProductAttributeResult | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const key = React.useRef("");
  const isOpen = Boolean(skus);
  const jobActive = running(job);

  React.useEffect(() => {
    const element = dialog.current;
    if (!isOpen) { element?.close(); return; }
    element?.showModal();
    setError("");
    if (jobActive || (job && skus && job.skus.length === skus.length &&
        skus.every((sku) => job.skus.includes(sku.trim().toUpperCase())))) return;
    setPreview(null);
    setJob(null);
    setSelected([]);
    setTargets([]);
    let mounted = true;
    setBusy(true);
    fetchWmsProductAttributeTargets()
      .then((result) => { if (mounted) setTargets(result.targets); })
      .catch((reason: Error) => { if (mounted) setError(reason.message); })
      .finally(() => { if (mounted) setBusy(false); });
    return () => { mounted = false; };
    // Restore an in-progress job when the dialog is reopened.
  }, [isOpen]);

  React.useEffect(() => {
    if (!job?.id || !jobActive) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const result = await fetchWmsProductAttributeJob(id);
        if (stopped) return;
        setJob(result);
        setError("");
        if (running(result)) timer = setTimeout(() => void poll(id), 1300);
      } catch (reason) {
        if (stopped) return;
        setError(reason instanceof Error ? reason.message : "读取执行结果失败。");
        timer = setTimeout(() => void poll(id), 4500);
      }
    }
    timer = setTimeout(() => void poll(job.id), 900);
    return () => { stopped = true; clearTimeout(timer); };
  }, [job?.id, jobActive]);

  function close() { if (!busy) onClose(); }

  async function readPreview() {
    if (!skus || !selected.length) return;
    setBusy(true);
    setError("");
    try {
      setPreview(await previewWmsProductAttributeSync({ targetIds: selected, skus }));
      key.current = crypto.randomUUID();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "预览失败。");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview || job || !key.current) return;
    setBusy(true);
    setError("");
    try {
      setJob(await executeWmsProductAttributeSync(preview.id, key.current));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "创建同步任务失败。");
    } finally {
      setBusy(false);
    }
  }

  const result = job || preview;
  const fields = result?.rows.flatMap((row) => row.fields) || [];
  const pending = fields.filter((field) => ["pending", "writing"].includes(field.status)).length;
  const verified = fields.filter((field) => field.status === "verified").length;
  const risks = fields.filter((field) => ["failed", "unverified", "stale"].includes(field.status)).length;
  const skipped = fields.length - pending - verified - risks;
  const selectedCount = result?.skus.length ?? skus?.length ?? 0;

  return <dialog ref={dialog} className="wms-price-sync-dialog wms-attribute-dialog" aria-labelledby="wms-attribute-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <header>
      <div className="wms-price-sync-icon"><Warehouse size={23} /></div>
      <div><h2 id="wms-attribute-title">同步商品资料到 WMS</h2><span>{selectedCount} 个 SKU · 单件包装尺寸、毛重和主图</span></div>
      <button className="icon-button" type="button" aria-label="关闭商品资料同步" disabled={busy} onClick={close}><X size={18} /></button>
    </header>
    <div className="wms-price-sync-body">
      {error && <p className="wms-price-sync-error" role="alert">{error}</p>}
      {!result ? <section className="wms-price-sync-step">
        <div className="wms-attribute-section-heading"><strong>选择目标仓库</strong></div>
        {busy ? <div className="wms-price-sync-loading" role="status"><LoaderCircle className="spin" size={19} />{targets.length ? "正在读取仓库商品资料…" : "正在读取仓库…"}</div> :
          <div className="wms-price-sync-warehouses">
            {targets.map((target) => {
              const checked = selected.includes(target.id);
              return <button key={target.id} type="button" aria-pressed={checked} disabled={!target.supported}
                className={checked ? "selected" : ""}
                onClick={() => setSelected((ids) => checked ? ids.filter((id) => id !== target.id) : [...ids, target.id])}>
                <Warehouse size={19} /><span><strong>{target.warehouseNames.join("、")}</strong>
                  <small>{target.reason || (target.providerId === "yunwms_ru" ? "YunWMS 草稿尺寸和重量" : "尺寸、重量和主图")}</small>
                  {target.warehouseNames.length > 1 && <em>共享商品档案，一次更新在这些仓库生效</em>}</span>
              </button>;
            })}
            {!targets.length && <p className="wms-price-sync-empty">当前账号范围内没有可用同步目标。</p>}
          </div>}
      </section> : <section className="wms-price-sync-step" aria-label={job ? "同步结果" : "同步预览"}>
        <div className="wms-attribute-section-heading" role="status">
          <strong>{job ? jobActive ? "正在同步" : "同步结果" : "请核对旧值与新值"}</strong>
          <span>待处理 {pending} · 已同步 {verified} · 跳过 {skipped} · 异常 {risks}</span>
        </div>
        {job?.status === "interrupted" && <p className="wms-price-sync-error">任务中断。可重新预览，核对剩余差异。</p>}
        <div className="wms-price-sync-table-wrap">
          <table>
            <thead><tr><th>商品 / 仓库</th><th>字段</th><th>WMS 原值</th><th>产品库新值</th><th>结果</th></tr></thead>
            <tbody>{result.rows.flatMap((row) => row.fields.map((field, index) => (
              <tr key={row.targetId + row.sku + field.field}>
                {index === 0 && <td rowSpan={row.fields.length}><strong>{row.sku}</strong>
                  <span>{row.productName}</span><span>{row.warehouseNames.join("、")}</span></td>}
                <td>{fieldLabels[field.field]}</td><td>{cellValue(field.oldValue, field.field === "image")}</td>
                <td>{cellValue(field.newValue, field.field === "image")}</td>
                <td><span className={`wms-price-sync-status ${field.status === "verified" ? "succeeded" : field.status}`}>{statusLabels[field.status] || field.status}</span>
                  {field.reason && <small>{field.reason}</small>}</td>
              </tr>
            )))}</tbody>
          </table>
        </div>
      </section>}
    </div>
    <footer>
      <span>{job?.id ? "任务 " + job.id : "来源空白时保留 WMS 原值"}</span>
      <div>
        <button className="ghost-button" type="button" onClick={close} disabled={busy}>{job ? "关闭" : "取消"}</button>
        {!result && <button className="sync-button" type="button" disabled={busy || !selected.length}
          onClick={() => void readPreview()}><RefreshCw size={15} />预览差异</button>}
        {job && !jobActive && <button className="sync-button" type="button"
          onClick={() => { setPreview(null); setJob(null); setError(""); }}>重新预览</button>}
        {preview && !job && <>
          <button className="ghost-button" type="button" disabled={busy} onClick={() => setPreview(null)}>返回选仓</button>
          <button className="sync-button" type="button" disabled={busy || !pending} onClick={() => void confirm()}>确认同步 {pending} 项</button>
        </>}
      </div>
    </footer>
  </dialog>;
}
