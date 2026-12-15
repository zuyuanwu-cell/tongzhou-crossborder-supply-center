import { useEffect, useRef, useState } from "react";
import { ChevronDown, ClipboardCheck, Download } from "lucide-react";
import { fetchReview, saveReviewTasks, type ReviewKind, type ReviewPage, type ReviewRow } from "./api";

const reasons = {
  conflict: ["国家冲突", "对照发货仓与产品档案，确认销售国家。"],
  missing: ["缺少 SKU", "查原始订单商品行，补齐 SKU 后重新同步。"],
  unmatched: ["未匹配", "核对 SKU、别名及国家，确认唯一对应的产品。"],
  date: ["日期无效", "检查出库时间和创建时间，修正后重新同步。"],
  catalog: ["仓库未建档", "核对仓库编码和产品库，确认别名或补建档案。"],
};
const kinds = ["all", "conflict", "missing", "unmatched", "date", "catalog"] as const;
const rowId = (r: ReviewRow) => r.key;
const states = { pending: "待处理", working: "处理中", changed: "待复核", done: "已核对" };
const progressTabs = { all: "全部任务", ...states, mine: "我负责的" };
const format = new Intl.NumberFormat("zh-CN");
function csv(rows: ReviewRow[]) {
  const header = ["问题", "SKU", "国家", "仓库", "仓库 ID", "候选国家", "来源行数", "订单件数", "可售库存",
    "最近业务日期", "异常日期示例", "核对建议", "负责人", "处理结果", "任务状态", "最后更新"];
  const body = rows.map(r => [reasons[r.kind][0], r.sku, r.country, r.warehouse, r.warehouseId, r.markets.join("、"),
    r.lines, r.kind === "catalog" ? "" : r.quantity, r.kind === "catalog" ? r.quantity : "",
    r.latest, r.sample, reasons[r.kind][1], r.task.owner?.name ?? "", r.task.note ?? "", states[r.task.status], r.task.at ?? ""]);
  return [header, ...body].map(row => row.map(value => {
    const prefix = typeof value === "string" && /^\s*[=+@-]/.test(value) ? "'" : "";
    return '"' + prefix + String(value).replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

type Props = {
  snapshotId: string; count: number; canExport: boolean; disabled: boolean;
  refresh: () => void; download: (name: string, content: string, mime: string) => void;
};
export function MovementReview({ count, disabled, ...props }: Props) {
  const [open, setOpen] = useState(false);
  return <section className="panel review-box">
    <button className="review-toggle" type="button" aria-expanded={open} disabled={disabled}
      onClick={() => setOpen(!open)}>
      <ClipboardCheck size={20} /><strong>数据校对</strong>
      <span>{count ? format.format(count) + " 组异常" : "暂无待核对项"}</span>
      <ChevronDown size={18} />
    </button>
    {open && !disabled && <ReviewList {...props} />}
  </section>;
}

function ReviewHistory({ row }: { row: ReviewRow }) {
  const { task } = row;
  const previous = task.evidence;
  return <div className="review-record">
    <span className={"review-state " + task.status}>{states[task.status]}</span>
    <span>{task.owner?.name || "未分派"}</span>
    {task.note && <span>{task.note}</span>}
    {task.status === "changed" && previous && <strong>
      上次核对至今 · {previous.quantity} → {row.quantity} 件 · {previous.lines} → {row.lines} 行
      {previous.latest !== row.latest && ` · ${previous.latest || "空"} → ${row.latest || "空"}`}
      {previous.sample !== row.sample && ` · 日期示例 ${previous.sample || "空"} → ${row.sample || "空"}`}
      {previous.markets.join() !== row.markets.join() && ` · 候选国家 ${previous.markets.join("、") || "空"} → ${row.markets.join("、") || "空"}`}
    </strong>}
    {task.history.length > 0 && <details>
      <summary>变更记录（最近 {task.history.length} 次）</summary>
      <ol>{task.history.map(change => <li key={change.at}>
        {new Date(change.at).toLocaleString("zh-CN")} · {change.by.name} · {states[change.status]} · {change.owner?.name || "未分派"}
        <small>{change.evidence.quantity} 件 · {change.evidence.lines} 行 · {change.note || "无备注"}</small>
      </li>)}</ol>
    </details>}
  </div>;
}

function ReviewList({ snapshotId, refresh, download, canExport }: Omit<Props, "count" | "disabled">) {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState({ kind: "all", keyword: "", page: "1", progress: "all" });
  const [data, setData] = useState<ReviewPage>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(new Map<string, ReviewRow>());
  const [owner, setOwner] = useState<string>();
  const [status, setStatus] = useState("working");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const editor = useRef<HTMLFormElement>(null);
  const exporting = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setData(undefined);
    setBusy(false);
    fetchReview(snapshotId, query, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => { controller.abort(); exporting.current?.abort(); };
  }, [snapshotId, query]);

  function resetSelection() {
    setSelected(new Map());
    setOwner(undefined);
    setNote("");
    setStatus("working");
  }
  function jumpToEditor() {
    editor.current?.scrollIntoView({ block: "center" });
    editor.current?.querySelector("select")?.focus({ preventScroll: true });
  }
  async function submitTasks() {
    if (!data || saving || !selected.size) return;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const result = await saveReviewTasks(snapshotId, [...selected.values()], owner ?? data.team.me, status, note);
      resetSelection();
      setNotice(`已保存 ${result.updated} 组任务，原始订单和库存保持不变。`);
      setQuery({ ...query });
    } catch (err) {
      setError(err instanceof Error ? err.message : "任务保存失败");
    } finally {
      setSaving(false);
    }
  }
  function select(rows: ReviewRow[], checked: boolean) {
    setNotice("");
    const next = new Map(selected);
    for (const row of rows) {
      if (checked) next.set(rowId(row), row);
      else next.delete(rowId(row));
    }
    if (next.size) setSelected(next);
    else resetSelection();
  }
  function save(rows: ReviewRow[]) {
    download("数据校对-" + snapshotId.slice(0, 8) + ".csv", csv(rows), "text/csv;charset=utf-8");
  }
  async function exportAll() {
    const controller = new AbortController();
    exporting.current = controller;
    setBusy(true);
    setError("");
    try {
      const result = await fetchReview(snapshotId, query, controller.signal, true);
      if (controller.signal.aborted) return;
      if (result.rows.length !== data?.total) throw new Error("数据已更新，请刷新后重新导出。");
      save(result.rows);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "导出失败");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <div className="review-content">
    <p>按仓库、国家、SKU 和问题类型分组。未匹配订单限近 90 天，日期无效的订单不限时间。仓库未建档显示可售库存。此处筛选独立于风险清单。</p>
    <fieldset disabled={saving}>
    <form onSubmit={e => { e.preventDefault(); setQuery({ ...query, keyword: keyword.trim(), page: "1" }); }}>
      <input type="search" aria-label="搜索校对记录" placeholder="搜索 SKU、仓库或国家" value={keyword}
        onChange={e => setKeyword(e.target.value)} />
      <button type="submit">搜索</button>
      <button type="button" onClick={() => { setKeyword(""); setQuery({ kind: "all", keyword: "", page: "1", progress: "all" }); }}>重置</button>
    </form>
    <div className="review-actions">{kinds.map(kind =>
      <button key={kind} aria-pressed={query.kind === kind} onClick={() => setQuery({ ...query, kind, page: "1" })}>
        {kind === "all" ? "全部" : reasons[kind][0]} {data ? format.format(data.counts[kind]) : ""}
      </button>)}</div>
    {error && <div role="alert">{error} <button onClick={() => { refresh(); resetSelection(); setQuery({ ...query }); }}>刷新清单</button></div>}
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p role="status">正在读取校对清单…</p>}
    {data && <>
      <div className="review-progress">
        <div><strong>核对进度</strong><span>{data.progress.done} / {data.progress.all} 组</span></div>
        <progress value={data.progress.done} max={data.progress.all || 1} aria-label="核对进度" />
        <div className="review-actions">
          {(Object.keys(progressTabs) as Array<keyof typeof progressTabs>).map(key =>
            <button key={key} aria-pressed={query.progress === key} onClick={() => setQuery({ ...query, progress: key, page: "1" })}>
              {progressTabs[key]} {data.progress[key]}
            </button>)}
        </div>
      </div>
      <div className="review-actions">
        {!selected.size && <button onClick={() => { setNotice(""); setQuery({ ...query }); }}>刷新进度</button>}
        <label><input type="checkbox" disabled={!data.rows.length}
          checked={!!data.rows.length && data.rows.every(row => selected.has(rowId(row)))}
          onChange={e => select(data.rows, e.target.checked)} />本页全选</label>
        {canExport && <button disabled={!selected.size} onClick={() => save([...selected.values()])}>导出已选（跨筛选 {selected.size}）</button>}
        {!!selected.size && <button onClick={resetSelection}>清空已选</button>}
        {canExport && <button className="review-download" disabled={!data.total || busy} onClick={exportAll}>
          <Download size={15}/>{busy ? "正在导出…" : "导出筛选结果 " + format.format(data.total)}
        </button>}
      </div>
      {selected.size > 0 && <form ref={editor} className="review-edit" onSubmit={e => { e.preventDefault(); void submitTasks(); }}>
        <strong>已选 {selected.size} 组（含跨页和跨筛选）</strong>
        <label>负责人
          <select aria-label="负责人" value={owner ?? data.team.me} onChange={e => setOwner(e.target.value)}>
            {data.team.members.map(member => <option key={member.id} value={member.id}>{member.name}{member.id === data.team.me ? "（我）" : ""}</option>)}
            {data.team.admin && status === "pending" && <option value="">取消分派</option>}
          </select>
        </label>
        <label>任务状态
          <select aria-label="任务状态" value={status} onChange={e => { setStatus(e.target.value); if (owner === "") setOwner(undefined); }}>
            <option value="pending">待处理</option><option value="working">处理中</option><option value="done">已核对</option>
          </select>
        </label>
        <input aria-label="核对备注" type="text" maxLength={300} placeholder={status === "done" ? "填写核对结果（必填）" : "添加备注（选填）"}
          value={note} onChange={e => setNote(e.target.value)} />
        <button type="submit" disabled={busy || selected.size > 200 || (status === "done" && !note.trim())}>
          {saving ? "正在保存…" : "保存任务"}
        </button>
        <small>{selected.size > 200 ? "每次最多保存 200 组，请减少选择。" :
          data.team.admin ? "可分派给同数据范围的校对成员。保存后仅更新任务记录。" : "可认领未分派任务，或更新自己负责的任务。"}</small>
      </form>}
      {!data.rows.length && <p role="status">没有符合条件的校对记录</p>}
      {data.rows.map(row => <article key={rowId(row)}>
        <label><input type="checkbox" checked={selected.has(rowId(row))}
          onChange={e => select([row], e.target.checked)} /><strong>{row.sku || "缺少 SKU"}</strong></label>
        <div><b>{reasons[row.kind][0]}</b> · {row.country || "国家未知"}
          <small>{row.warehouse || "仓库未知"}{row.warehouseId && row.warehouse !== row.warehouseId && " · " + row.warehouseId}</small>
        </div>
        <div>{row.kind === "catalog" ? "可售 " : "订单 "}{format.format(row.quantity)} 件
          <small>{row.lines} 行 {row.latest && "· 最近 " + row.latest}</small></div>
        <div>{reasons[row.kind][1]}
          {!!row.markets.length && <small>候选国家 · {row.markets.join("、")}</small>}
          {row.kind === "date" && <small>原始日期示例 · {row.sample || "空值"}</small>}
        </div>
        <ReviewHistory row={row} />
      </article>)}
      {selected.size > 0 && <button className="review-jump" type="button" onClick={jumpToEditor}>
        处理已选的 {selected.size} 组 ↑
      </button>}
      {data.pages > 1 && <nav className="risk-pages" aria-label="校对清单分页">
        <span aria-live="polite">第 {data.page} / {data.pages} 页 · 共 {data.total} 组</span>
        <button disabled={data.page === 1} onClick={() => setQuery({ ...query, page: String(data.page - 1) })}>上一页</button>
        <button disabled={data.page === data.pages} onClick={() => setQuery({ ...query, page: String(data.page + 1) })}>下一页</button>
      </nav>}
    </>}
    </fieldset>
  </div>;
}
