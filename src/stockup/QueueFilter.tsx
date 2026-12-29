import React from "react";

export function includesTerm(query: string, ...fields: unknown[]) {
  const term = query.trim().toLowerCase();
  return (
    !term ||
    fields.some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(term),
    )
  );
}

type Props = {
  label: string;
  hint: string;
  query: string;
  setQuery: (value: string) => void;
  count: number;
  total: number;
  status?: { value: string; set: (value: string) => void; options: Record<string, string> };
};

export function QueueFilter({ label, hint, query, setQuery, count, total, status }: Props) {
  return (
    <div className="queue-filter">
      <input
        type="search"
        aria-label={`搜索${label}`}
        placeholder={hint}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {status && (
        <select aria-label={`${label}状态`} value={status.value} onChange={(event) => status.set(event.target.value)}>
          <option value="">全部状态</option>
          {Object.entries(status.options).map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
      )}
      <small aria-live="polite">
        显示 {count} / {total}
      </small>
      {(query || status?.value) && (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            status?.set("");
          }}
        >
          清除筛选
        </button>
      )}
    </div>
  );
}
