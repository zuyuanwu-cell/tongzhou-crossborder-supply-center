import React from "react";
import { flushSync } from "react-dom";

export function afterSummary(run: () => void) {
  let timer = 0;
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(run, 0);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

const pageSize = 50;
export function ReportRows<T>({ rows, children }: { rows: T[]; children: (item: T, index: number) => React.ReactNode }) {
  const [ready, setReady] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [printing, setPrinting] = React.useState(false);
  React.useEffect(() => {
    const cancel = afterSummary(() => React.startTransition(() => setReady(true)));
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      cancel();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  if (!rows.length) return null;
  if (printing) return <>{rows.map(children)}</>;
  if (!ready) return <div role="status">正在加载明细…</div>;
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  return (
    <>
      {pages > 1 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 0",
            flexWrap: "wrap",
            position: "sticky",
            left: 0,
            width: "fit-content",
          }}
        >
          <span aria-live="polite">
            {page === 0 ? "全部" : `${start + 1}–${Math.min(start + pageSize, rows.length)}`} / {rows.length} 条
          </span>
          {page !== 0 && (
            <>
              <button type="button" className="ghost-button" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                上一页
              </button>
              <select aria-label="明细页码" value={current} onChange={(e) => setPage(Number(e.target.value))}>
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i + 1}>
                    第 {i + 1} 页
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ghost-button"
                disabled={current >= pages}
                onClick={() => setPage(current + 1)}
              >
                下一页
              </button>
            </>
          )}
          <button type="button" className="ghost-button" onClick={() => setPage(page ? 0 : 1)}>
            {page ? "显示全部" : "分页查看"}
          </button>
        </div>
      )}
      {page === 0 ? rows.map(children) : rows.slice(start, start + pageSize).map((item, i) => children(item, start + i))}
    </>
  );
}
