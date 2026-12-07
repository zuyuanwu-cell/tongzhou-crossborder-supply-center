import React, { useState } from "react";
import { Download } from "lucide-react";
import { downloadStockupDocument } from "../api";
import "./stockup-exports.css";

type Format = "request.pdf" | "inspection-template.xlsx";

export function StockupExportActions({ source, id, documentNo, hasLines }: {
  source: "requests" | "warehouse-work-orders";
  id: string;
  documentNo: string;
  hasLines: boolean;
}) {
  const [pending, setPending] = useState<Format | "">("");
  const [error, setError] = useState("");
  const fromRequest = source === "requests";

  async function download(format: Format) {
    setPending(format);
    setError("");
    try {
      await downloadStockupDocument(source, id, format, documentNo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "文件下载失败，请重试。");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="sc-drawer-exports">
      {fromRequest ? (
        <button type="button" className="sc-button sc-button-secondary" disabled={!hasLines || Boolean(pending)}
          onClick={() => void download("request.pdf")}>
          <Download size={16} />{pending === "request.pdf" ? "正在导出 PDF…" : "下载备货单 PDF"}
        </button>
      ) : null}
      <button type="button" className="sc-button sc-button-secondary" disabled={!hasLines || Boolean(pending)}
        title={fromRequest ? "按备货需求数量生成" : "按本工单预计验收数量生成"}
        onClick={() => void download("inspection-template.xlsx")}>
        <Download size={16} />{pending === "inspection-template.xlsx" ? "正在导出 Excel…" : "下载验收 Excel"}
      </button>
      {error ? <span role="alert" className="sc-drawer-export-error">{error}</span> : null}
    </div>
  );
}
