import React, { useEffect, useState } from "react";
import { fetchStockupPackingDraft, pushStockupPackingDraft, refreshStockupPackingWms, type StockupPackingDraft } from "../api";
import type { StockupPackingFlow } from "./types";
import { formatStockupDate, stockupPackingTotals } from "./status";
import "./stockup-packing-draft.css";

const statusLabels: Record<StockupPackingDraft["status"], string> = {
  draft: "待核对",
  pushing: "正在建单",
  pushed: "WMS 已建单 · 状态待核对",
  needs_manual_check: "等待核对 WMS 结果",
};
const quantity = (value: number) => value.toLocaleString("zh-CN");

export function StockupPackingDraftPanel({ requestId, requestVersion, flow, onChanged }: {
  requestId: string;
  requestVersion: number;
  flow?: StockupPackingFlow;
  onChanged: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<StockupPackingDraft | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [latestRequestVersion, setLatestRequestVersion] = useState(requestVersion);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setConfirmed(false);
    fetchStockupPackingDraft(requestId).then(
      (result) => {
        if (!active) return;
        setDraft(result.draft);
        setLatestRequestVersion(result.requestVersion);
      },
      (reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "读取装箱草稿失败。"); },
    ).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestId, requestVersion, refresh]);

  async function push() {
    if (!draft || !confirmed || saving || loading || draft.requestVersion !== latestRequestVersion) return;
    setError("");
    setConfirmed(false);
    setSaving(true);
    try {
      const result = await pushStockupPackingDraft(requestId, draft.version);
      setDraft(result.draft);
      await onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "推送结果未确认，请刷新后核对状态。");
      setRefresh((version) => version + 1);
    } finally {
      setSaving(false);
    }
  }

  async function refreshStatus() {
    setError("");
    if (draft?.status !== "pushed" && draft?.status !== "needs_manual_check") {
      setRefresh((version) => version + 1);
      return;
    }
    setSaving(true);
    try {
      const expectedVersion = draft.status === "needs_manual_check" ? draft.version : undefined;
      const result = await refreshStockupPackingWms(requestId, expectedVersion);
      setDraft(result.draft);
      await onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "读取 WMS 状态失败。");
    } finally {
      setSaving(false);
    }
  }

  const stale = draft?.status === "draft" && draft.requestVersion !== latestRequestVersion;
  return (
    <section className="sc-detail-section sc-packing-draft" aria-label="最终发货装箱明细">
      <header>
        <div>
          <h3>{draft?.status === "pushed" ? "最终发货装箱明细" : "最终发货装箱草稿"}</h3>
          {draft ? <p>{draft.destinationWarehouseName} · {flow?.label || statusLabels[draft.status]}</p> : <p>{loading ? "正在读取草稿…" : "通过 Agent API 导入 Excel 的最终发货数据。"}</p>}
        </div>
        <button type="button" className="sc-button sc-button-secondary" onClick={() => void refreshStatus()} disabled={loading || saving}>
          {draft?.status === "pushed" ? "同步 WMS 状态" : draft?.status === "needs_manual_check" ? "核对 WMS 建单结果" : "刷新草稿"}
        </button>
      </header>
      {error ? <p className="sc-alert sc-alert-danger" role="alert">{error}</p> : null}
      {draft ? <>
        <dl className="sc-packing-meta">
          <div><dt>来源</dt><dd>{[draft.source.file, draft.source.sheet, draft.source.range].filter(Boolean).join(" · ")}</dd></div>
          <div><dt>装箱合计</dt><dd>{stockupPackingTotals(draft.stats)}</dd></div>
          {flow?.checkedAt ? <div><dt>WMS 状态核对时间</dt><dd>{formatStockupDate(flow.checkedAt)}</dd></div> : null}
          <div><dt>中台参考单号</dt><dd>{draft.referenceNo}</dd></div>
          {draft.wmsOrderNo ? <div><dt>WMS 单号</dt><dd>{draft.wmsOrderNo}</dd></div> : null}
          {draft.carrier || draft.trackingNo ? <div><dt>运输</dt><dd>{[draft.transportMode, draft.carrier, draft.trackingNo].filter(Boolean).join(" · ")}</dd></div> : null}
        </dl>
        <div className="sc-packing-table">
          <table>
            <thead><tr><th scope="col">SKU / 商品</th><th scope="col">原需求</th><th scope="col">本批发货</th><th scope="col">装箱明细</th></tr></thead>
            <tbody>
              {draft.lines.map((line) => (
                <tr key={line.sku}>
                  <td><b>{line.sku}</b><small>{line.productName}</small></td>
                  <td>{line.change === "added" ? "新增" : quantity(line.requestQty)}</td>
                  <td>{quantity(line.quantity)} {line.unit}{line.change === "changed" ? <small>数量有调整</small> : null}</td>
                  <td>{line.packagingGroups.map((group, index) => (
                    <div key={index}>
                      {group.kind === "remainder" ? "尾箱 " : ""}{quantity(group.cartonCount)} 箱 × {quantity(group.unitsPerCarton)}
                      {[group.cartonLengthCm && group.cartonWidthCm && group.cartonHeightCm ? [group.cartonLengthCm, group.cartonWidthCm, group.cartonHeightCm].join("×") + " cm" : "", group.cartonWeightKg ? group.cartonWeightKg + " kg/箱" : ""].filter(Boolean).map((value) => <small key={value}>{value}</small>)}
                    </div>
                  ))}</td>
                </tr>
              ))}
              {draft.omitted.map((line) => <tr key={line.sku}>
                <td><b>{line.sku}</b><small>{line.productName}</small></td><td>{quantity(line.requestQty)}</td><td>本批未发</td><td>—</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {stale ? <p className="sc-alert sc-alert-danger">原备货单已更新，请用 Agent 重新预检并保存。</p> : null}
        {draft.status === "pushing" || draft.status === "needs_manual_check" ? <p role="status">请在 WMS 按中台参考单号核对建单结果。</p> : null}
        {draft.status === "draft" && !stale ? <div className="sc-packing-confirm">
          <label><input type="checkbox" checked={confirmed} disabled={loading || saving} onChange={(event) => setConfirmed(event.target.checked)} /> 我已核对现场装箱、目的仓和本批发货数量</label>
          <button type="button" className="sc-button sc-button-primary" onClick={() => void push()} disabled={!confirmed || loading || saving}>{saving ? "正在推送…" : "推送 WMS 草稿备货单"}</button>
        </div> : null}
      </> : null}
    </section>
  );
}
