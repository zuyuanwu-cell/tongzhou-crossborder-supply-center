import React from "react";
import type { StockupRequest } from "./types";

export function matchesRequest(request: StockupRequest, query: string) {
  const term = query.trim().toLowerCase();
  const matches = (value?: string) => value?.toLowerCase().includes(term);
  return (
    !term ||
    [
      request.requestNo,
      request.project,
      request.requesterName,
      request.assigneeName,
      request.destinationWarehouseName,
      request.destinationCountry,
    ].some(matches) ||
    request.lines.some((line) => matches(line.sku) || matches(line.productName))
  );
}

type Props = {
  query: string;
  onQuery: (text: string) => void;
  count: number;
  loaded: number;
  total: number;
  onReset?: () => void;
};

export function RequestSearch({ query, onQuery, count, loaded, total, onReset }: Props) {
  return (
    <div className="supply-filters">
      <input
        type="search"
        aria-label="搜索已加载需求"
        placeholder="单号、SKU、产品、人员或仓库"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <span aria-live="polite">
        显示 {count} 单{total > loaded && ` · 仅筛选已加载的 ${loaded} / ${total} 单`}
      </span>
      {(query || onReset) && (
        <button
          type="button"
          onClick={() => {
            onQuery("");
            onReset?.();
          }}
        >
          清除筛选
        </button>
      )}
    </div>
  );
}
