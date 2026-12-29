import { useEffect, useRef, useState } from "react";
import { fetchMovement, fetchMovementDiagnostics, fetchRiskExport } from "./api";
import type { MovementPayload, MovementWarehouseDiagnostic, OrderSyncJob } from "./api";
import { movementExport, movementPage, type MovementQuery } from "../shared/movement-page.js";

export function useMovementPage(query: MovementQuery, refresh: number, setPage: (page: number) => void, onJob: (job: OrderSyncJob) => void) {
  const [result, setResult] = useState<{ data: MovementPayload; key: string; legacy?: MovementPayload }>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(true);
  const [slow, setSlow] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [diagnostics, setDiagnostics] = useState<{ id: string; rows: MovementWarehouseDiagnostic[] }>();
  const [diagnosticError, setDiagnosticError] = useState("");
  const exportController = useRef<AbortController | null>(null);
  const key = JSON.stringify(query);
  const lastSnapshot = useRef<string | undefined>(undefined);
  const [snapshotNotice, setSnapshotNotice] = useState(false);
  const snapshotId = result?.data.snapshotId;

  useEffect(() => {
    const controller = new AbortController();
    setPending(true);
    setSlow(false);
    // A slow edge transfer can outlast the old 20 s deadline. Keep the same read in flight.
    const slowTimer = window.setTimeout(() => setSlow(true), 12_000);
    setError("");
    const input = JSON.parse(key);
    const timeout = window.setTimeout(() => {
      controller.abort();
      setPending(false);
      setError("库存风险读取超时，请重试。");
    }, 55_000);
    fetchMovement(input, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      const previous = lastSnapshot.current;
      lastSnapshot.current = data.snapshotId;
      if (Number(input.page) > 1 && previous && previous !== data.snapshotId) {
        setSnapshotNotice(true);
        setPage(1);
        return;
      }
      if (Number(input.page) > 1) setSnapshotNotice(false);
      // During a split deployment the older API may return the full snapshot.
      setResult(data.pagination ? { key, data } : { key, data: movementPage(data, input), legacy: data });
      if (data.orderSyncJob) onJob(data.orderSyncJob);
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.message || "读取风险清单失败");
    }).finally(() => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(timeout);
      if (!controller.signal.aborted) setPending(false);
    });
    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(timeout);
      controller.abort();
      exportController.current?.abort();
    };
  }, [key, refresh, retry, setPage, onJob]);

  useEffect(() => {
    if (!diagnosticsOpen || !snapshotId || result?.legacy) return;
    const controller = new AbortController();
    setDiagnosticError("");
    fetchMovementDiagnostics(snapshotId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setDiagnostics({ id: snapshotId, rows: data.warehouseDiagnostics });
    }).catch((err) => {
      if (!controller.signal.aborted) setDiagnosticError(err.message || "读取诊断失败");
    });
    return () => controller.abort();
  }, [diagnosticsOpen, snapshotId, retry, result?.legacy]);

  const refreshing = Boolean(result?.data && (
    result.data.riskSnapshot?.cached || result.data.syncState?.backgroundRunningWarehouses?.length ||
    ["queued", "running"].includes(result.data.orderSyncJob?.status || "")
  ));
  useEffect(() => {
    if (!refreshing || pending || error) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setRetry((value) => value + 1);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [refreshing, pending, error, result]);

  async function exportRisks() {
    if (result?.legacy) return movementExport(result.legacy, query);
    if (!snapshotId || result?.key !== key) throw new Error("请等待当前清单加载完成。");
    exportController.current?.abort();
    const controller = new AbortController();
    exportController.current = controller;
    const data = await fetchRiskExport(query, snapshotId, controller.signal);
    controller.signal.throwIfAborted();
    if (data.snapshotId !== snapshotId || data.risks.length !== result.data.pagination?.risks) {
      throw new Error("清单已发生变化，请刷新后再导出。");
    }
    return data.risks;
  }

  return {
    data: result?.data, hasCurrentData: result?.key === key, snapshotNotice, dismissNotice: () => setSnapshotNotice(false),
    slow, pending: pending || (result?.key !== key && !error),
    error, retry: () => setRetry((value) => value + 1), exportRisks,
    diagnosticsOpen, setDiagnosticsOpen, diagnosticError,
    diagnostics: result?.legacy?.warehouseDiagnostics ?? (diagnostics?.id === snapshotId ? diagnostics?.rows : undefined),
  };
}
