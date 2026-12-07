import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRightLeft, Boxes, Check, Factory, PackageSearch, RefreshCw, ShoppingCart, Warehouse, X } from "lucide-react";
import { confirmStockupFulfillmentRoute, createStockupIdempotencyKey, fetchStockupCollaborationRequest, fetchStockupDomesticWarehouses, fetchStockupRouteReconciliation, previewStockupFulfillmentRoute, replanStockupFulfillmentRoute } from "../api";
import type { DomesticWarehouse } from "../api";
import type { StockupFulfillmentAllocation, StockupFulfillmentSourceType, StockupRequest, StockupRoutePreview } from "./types";

type Props = {
  request: StockupRequest;
  onClose: () => void;
  onConfirmed: () => Promise<void>;
};

const SOURCE_META: Record<StockupFulfillmentSourceType, { label: string; help: string; icon: typeof Warehouse }> = {
  domestic_stock: { label: "国内现货", help: "目标集货仓现货，确认后立即锁定", icon: Warehouse },
  transfer: { label: "跨仓调拨", help: "先锁定源仓，待仓库确认调拨", icon: ArrowRightLeft },
  purchase: { label: "现货采购", help: "只采购库存未覆盖的数量", icon: ShoppingCart },
  outsourced_production: { label: "委外生产", help: "关联简道云加工单，入库后才可发运", icon: Factory },
  unresolved: { label: "待判断", help: "需要选择缺口供应方式", icon: AlertTriangle },
};

function quantity(value: number) {
  return Number(value || 0).toLocaleString("zh-CN");
}

export function RouteConfirmationPanel({ request, onClose, onConfirmed }: Props) {
  const [currentRequest, setCurrentRequest] = useState(request);
  const initialPlanVersion = useRef(request.routePlanVersion);
  const calculation = useRef<AbortController | null>(null);
  const submission = useRef<{ input: string; key: string } | null>(null);
  const [preview, setPreview] = useState<StockupRoutePreview | null>(null);
  const [warehouses, setWarehouses] = useState<DomesticWarehouse[]>([]);
  const [targetWarehouseId, setTargetWarehouseId] = useState(request.consolidationWarehouseId || "");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [quantityOverrides, setQuantityOverrides] = useState<Record<string, number>>({});
  const [overrideReason, setOverrideReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [alreadyConfirmed, setAlreadyConfirmed] = useState(false);
  const [reconciliation, setReconciliation] = useState<{ requiresAdminReview: boolean; warnings: Array<{ code: string; level: "warning" | "danger"; message: string }>; summary: { purchaseLineCount: number; warehouseLineCount: number; shipmentLineCount: number } } | null>(null);

  const requestLines = useMemo(() => new Map(currentRequest.lines.map((line) => [line.id, line])), [currentRequest.lines]);
  const hasSupplyOverride = currentRequest.lines.some((line) => overrides[line.id] && overrides[line.id] !== line.defaultSupplyMode);
  const hasQuantityOverride = currentRequest.lines.some((line) => (quantityOverrides[line.id] ?? line.requestedQty) !== line.requestedQty);
  const hasOverride = hasSupplyOverride || hasQuantityOverride;

  async function loadPreview({
    warehouseId = targetWarehouseId,
    supplyModes = overrides,
    quantities = quantityOverrides,
    refreshRequest = false,
    reviewChanges = false,
  } = {}) {
    calculation.current?.abort();
    const controller = new AbortController();
    calculation.current = controller;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const latest = refreshRequest
        ? (await fetchStockupCollaborationRequest(request.id, controller.signal)).request
        : currentRequest;
      if (controller.signal.aborted) return;
      if (latest.routePlanVersion !== initialPlanVersion.current) {
        setAlreadyConfirmed(true);
        setPreview(null);
        setNotice(latest.routePlanVersion > 0 ? "这张备货单的执行方案已确认，请查看最新进度。" : "原执行方案已退回调整，请查看最新进度。");
        return;
      }

      if (refreshRequest) {
        const lineIds = new Set(latest.lines.map((line) => line.id));
        supplyModes = Object.fromEntries(Object.entries(supplyModes).filter(([lineId]) => lineIds.has(lineId)));
        quantities = Object.fromEntries(Object.entries(quantities).filter(([lineId]) => lineIds.has(lineId)));
        setCurrentRequest(latest);
        setOverrides(supplyModes);
        setQuantityOverrides(quantities);
        warehouseId ||= latest.consolidationWarehouseId;
      }

      const warehouseName = warehouses.find((item) => item.id === warehouseId)?.name
        || (latest.consolidationWarehouseId === warehouseId ? latest.consolidationWarehouseName : "");
      const result = await previewStockupFulfillmentRoute(request.id, {
        consolidationWarehouseId: warehouseId,
        consolidationWarehouseName: warehouseName,
        supplyModeOverrides: supplyModes,
        quantityOverrides: quantities,
      }, controller.signal);
      if (controller.signal.aborted) return;
      if (result.expectedRequestVersion !== latest.version) {
        if (!refreshRequest) {
          await loadPreview({ warehouseId, supplyModes, quantities, refreshRequest: true, reviewChanges: true });
          return;
        }
        setPreview(null);
        setError("计算期间需求再次更新，请点击「重新计算」读取最新版本。");
        return;
      }
      setPreview(result);
      setTargetWarehouseId(result.consolidationWarehouse.id);
      if (reviewChanges || latest.version !== currentRequest.version) {
        setNotice("方案已按最新需求重新计算，请核对商品、数量和供应方式后确认。");
      }
    } catch (loadError) {
      if (controller.signal.aborted) return;
      setPreview(null);
      setError(loadError instanceof Error ? loadError.message : "执行方案计算失败。");
    } finally {
      if (calculation.current === controller && !controller.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void fetchStockupDomesticWarehouses().then((result) => {
      if (!cancelled) setWarehouses((result.warehouses || []).filter((item) => item.status === "active"));
    }).catch(() => {
      if (!cancelled) setError("集货仓列表读取失败，请关闭后重新打开。");
    });
    void loadPreview({ refreshRequest: true });
    return () => {
      cancelled = true;
      calculation.current?.abort();
    };
  }, [request.id]);

  useEffect(() => {
    if (request.routePlanVersion > 0) return;
    let cancelled = false;
    void fetchStockupRouteReconciliation(request.id).then((result) => {
      if (!cancelled) setReconciliation(result);
    }).catch(() => {
      // Only workflow administrators can inspect legacy reconciliation. A 403
      // does not prevent normal new-request routing.
    });
    return () => { cancelled = true; };
  }, [request.id, request.routePlanVersion]);

  function changeWarehouse(warehouseId: string) {
    setTargetWarehouseId(warehouseId);
    void loadPreview({ warehouseId });
  }

  function changeSupplyMode(lineId: string, mode: string) {
    const next = { ...overrides, [lineId]: mode };
    setOverrides(next);
    void loadPreview({ supplyModes: next });
  }

  function changeQuantity(lineId: string, value: string) {
    calculation.current?.abort();
    setQuantityOverrides((current) => ({ ...current, [lineId]: Number(value) }));
    setLoading(false);
    setPreview(null);
  }

  async function showLatestProgress() {
    setSaving(true);
    try {
      await onConfirmed();
      onClose();
    } catch {
      setError("执行状态已更新，刷新详情失败。请关闭弹窗后重新打开备货单查看。");
    } finally {
      setSaving(false);
    }
  }

  async function confirm() {
    if (!preview?.canConfirm || loading || saving || alreadyConfirmed || reconciliation?.requiresAdminReview) return;
    if (hasOverride && !overrideReason.trim()) {
      setError("修改产品默认供应方式时，请填写本次调整原因。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        expectedVersion: preview.expectedRequestVersion,
        consolidationWarehouseId: preview.consolidationWarehouse.id,
        consolidationWarehouseName: preview.consolidationWarehouse.name,
        supplyModeOverrides: overrides,
        quantityOverrides,
        overrideReason: overrideReason.trim(),
      };
      const input = JSON.stringify(payload);
      if (submission.current?.input !== input) submission.current = { input, key: createStockupIdempotencyKey() };
      const submit = initialPlanVersion.current > 0 ? replanStockupFulfillmentRoute : confirmStockupFulfillmentRoute;
      await submit(request.id, payload, submission.current.key);
      setAlreadyConfirmed(true);
      setNotice("执行方案已确认。");
      await showLatestProgress();
    } catch (saveError) {
      const code = (saveError as { code?: string })?.code;
      if (code === "version_conflict" || code === "active_route_exists") {
        submission.current = null;
        setPreview(null);
        await loadPreview({ refreshRequest: true, reviewChanges: true });
      } else {
        if (code === "route_blocked") setPreview(null);
        setError(saveError instanceof Error ? saveError.message : "确认执行方案失败。");
      }
    } finally {
      setSaving(false);
    }
  }

  const grouped = useMemo(() => {
    const result = new Map<StockupFulfillmentSourceType, StockupFulfillmentAllocation[]>();
    (preview?.allocations || []).forEach((allocation) => {
      const list = result.get(allocation.sourceType) || [];
      list.push(allocation);
      result.set(allocation.sourceType, list);
    });
    return result;
  }, [preview]);

  return (
    <div className="sc-route-backdrop" role="presentation">
      <section className="sc-route-panel" role="dialog" aria-modal="true" aria-label={`确认 ${request.requestNo} 履约方案`}>
        <header className="sc-route-head">
          <div><span className="sc-eyebrow">FULFILLMENT ROUTING V3</span><h2>确认执行方案</h2><p>{request.requestNo} · 系统按 SKU 和数量拆分现货、调拨、采购与委外生产。</p></div>
          <button type="button" className="sc-icon-button" onClick={onClose} aria-label="关闭"><X size={20} /></button>
        </header>

        <div className="sc-route-toolbar">
          <label>目标国内集货仓
            <select disabled={saving || alreadyConfirmed} value={targetWarehouseId} onChange={(event) => changeWarehouse(event.target.value)}>
              <option value="">请选择集货仓</option>
              {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code}</option>)}
            </select>
          </label>
          <div><small>预计齐套依据</small><b>实时国内可用库存 + 产品默认供应方式</b><span>{preview?.queriedAt ? `库存读取 ${new Date(preview.queriedAt).toLocaleString("zh-CN")}` : "正在读取库存"}</span></div>
          <button type="button" className="sc-button sc-button-secondary" disabled={loading || saving || alreadyConfirmed} onClick={() => void loadPreview({ refreshRequest: true })}><RefreshCw className={loading ? "is-spinning" : ""} size={17} />重新计算</button>
        </div>

        {initialPlanVersion.current > 0 && !alreadyConfirmed ? <div className="sc-route-quantity-editor"><div><b>调整需求数量</b><span>修改后点击“重新计算”，系统会释放旧锁定并按新数量重新分配。</span></div><div>{currentRequest.lines.map((line) => <label key={line.id}><span>{line.sku}</span><input disabled={saving} type="number" min="1" step="1" value={quantityOverrides[line.id] ?? line.requestedQty} onChange={(event) => changeQuantity(line.id, event.target.value)} /><small>{line.unit}</small></label>)}</div></div> : null}

        {error ? <div className="sc-alert sc-alert-danger sc-route-alert" role="alert">{error}</div> : null}
        {notice ? <div className="sc-alert sc-route-notice sc-route-alert" role="status">{notice}</div> : null}
        {reconciliation?.requiresAdminReview ? <div className="sc-route-legacy-warning"><AlertTriangle size={18} /><div><b>检测到旧流程单据，已阻止直接锁库</b><span>采购 {reconciliation.summary.purchaseLineCount} 条 · 国内仓 {reconciliation.summary.warehouseLineCount} 条 · 发运 {reconciliation.summary.shipmentLineCount} 条。请先由管理员逐单对账迁移，避免重复采购或重复占用库存。</span>{reconciliation.warnings.map((item) => <small key={item.code}>{item.message}</small>)}</div></div> : null}
        {preview?.blockers?.length ? <div className="sc-route-blockers">{preview.blockers.map((blocker) => <span key={blocker.code}><AlertTriangle size={15} />{blocker.message}</span>)}</div> : null}

        <div className="sc-route-body">
          <div className="sc-route-paths" role="region" aria-label="履约商品明细" tabIndex={0}>
            {loading && !preview ? <div className="sc-loading"><span />正在逐 SKU 计算履约来源…</div> : null}
            {(["domestic_stock", "transfer", "purchase", "outsourced_production", "unresolved"] as StockupFulfillmentSourceType[]).map((sourceType) => {
              const allocations = grouped.get(sourceType) || [];
              if (!allocations.length) return null;
              const meta = SOURCE_META[sourceType];
              const Icon = meta.icon;
              return <section className={`sc-route-path sc-route-${sourceType}`} key={sourceType}>
                <header><span><Icon size={19} /></span><div><h3>{meta.label}</h3><p>{meta.help}</p></div><b>{quantity(allocations.reduce((sum, item) => sum + item.plannedQty, 0))} 件</b></header>
                <div>{allocations.map((allocation) => {
                  const line = requestLines.get(allocation.requestLineId);
                  return <article key={allocation.id}>
                    <span className="sc-product-thumb">{line?.imageUrl ? <img src={line.imageUrl} alt="" /> : <Boxes size={19} />}</span>
                    <div><b>{line?.sku}</b><span>{line?.productName}</span><small>{allocation.sourceWarehouseName ? `${allocation.sourceWarehouseName} → ${allocation.targetWarehouseName}` : `缺口汇入 ${allocation.targetWarehouseName || "待选集货仓"}`}</small></div>
                    <strong>{quantity(allocation.plannedQty)} {line?.unit}</strong>
                    {["purchase", "outsourced_production", "unresolved"].includes(sourceType) ? <label className="sc-route-source-select"><small>缺口供应方式</small><select disabled={saving} value={overrides[line?.id || ""] || line?.effectiveSupplyMode || line?.defaultSupplyMode || "待判断"} onChange={(event) => line && changeSupplyMode(line.id, event.target.value)}><option value="待判断">请选择</option><option value="外采成品">外采成品</option><option value="委外生产">委外生产</option></select></label> : null}
                  </article>;
                })}</div>
              </section>;
            })}
          </div>

          <aside className="sc-route-summary">
            <span className="sc-eyebrow">ROUTING SUMMARY</span>
            <h3>本次如何履约</h3>
            <div className="sc-route-donut"><strong>{preview?.routingSummary.planned ? Math.round(((preview.routingSummary.domesticStock + preview.routingSummary.transfer) / preview.routingSummary.planned) * 100) : 0}%</strong><span>库存覆盖</span></div>
            <dl>
              <div><dt>目标集货仓</dt><dd>{preview?.consolidationWarehouse.name || "待选择"}</dd></div>
              <div><dt>国内现货</dt><dd>{quantity(preview?.routingSummary.domesticStock || 0)}</dd></div>
              <div><dt>跨仓调拨</dt><dd>{quantity(preview?.routingSummary.transfer || 0)}</dd></div>
              <div><dt>采购缺口</dt><dd>{quantity(preview?.routingSummary.purchase || 0)}</dd></div>
              <div><dt>委外缺口</dt><dd>{quantity(preview?.routingSummary.outsourcedProduction || 0)}</dd></div>
            </dl>
            {hasOverride ? <label className="sc-route-reason">调整原因<textarea disabled={saving} value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder="说明本次数量或供应方式调整原因" /></label> : null}
            <div className="sc-route-safe"><Check size={16} /><span>确认后立即锁定真实国内库存；采购和委外只处理剩余缺口。</span></div>
          </aside>
        </div>

        <footer className="sc-route-foot">
          <span><PackageSearch size={17} />{alreadyConfirmed ? "备货单已有更新" : loading ? "正在计算方案…" : error ? "请查看上方提示" : reconciliation?.requiresAdminReview ? "历史单据待管理员对账，暂不创建新锁定" : preview?.canConfirm ? "方案校验通过，可以执行" : "请先处理上方阻塞项"}</span>
          <div>
            <button type="button" className="sc-button sc-button-secondary" onClick={onClose}>{alreadyConfirmed ? "关闭" : "暂不确认"}</button>
            {alreadyConfirmed ? (
              <button type="button" className="sc-button sc-button-primary" disabled={saving} onClick={() => void showLatestProgress()}>查看最新进度</button>
            ) : (
              <button type="button" className="sc-button sc-button-primary" disabled={saving || loading || reconciliation?.requiresAdminReview || !preview?.canConfirm || (hasOverride && !overrideReason.trim())} onClick={() => void confirm()}><Check size={17} />{saving ? "正在提交…" : "确认执行方案"}</button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
