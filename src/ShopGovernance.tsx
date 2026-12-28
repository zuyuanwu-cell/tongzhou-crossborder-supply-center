import { useState, useEffect, useMemo } from "react";
import { Search, RefreshCw } from "lucide-react";
import {
  applyRepairs,
  shopGovernance,
  type ShopTask,
  type RepairAction,
  type RepairTarget,
  type ShopIssue,
} from "./api";

const labels = { missing: "待关联", stale: "关联失效", migration: "电脑变更", duplicate: "疑似重复" };
const kinds = { erp: "妙手店铺", purple: "紫鸟环境", history: "历史档案", rename: "店铺名称" };
const actions = { confirm: "确认关联", undo: "撤销关联", restore: "恢复关联" };
const date = (v: string) => new Date(v).toLocaleString("zh-CN", { hour12: false });
const size = 20;
type Proposal = ShopTask["suggestions"][number];
type Preview = { action: RepairAction; rows: RepairTarget[] };
function explanation(i: ShopIssue) {
  if (i.env && i.type === "missing") return "紫鸟尚未确认对应的中台店铺";
  if (i.type === "migration") return "采集电脑发生变化，请核对原电脑是否仍在使用";
  return i.reason;
}
const isMapping = (t: ShopTask) =>
  t.issues.some((i) => i.env || i.type === "missing" || i.type === "stale" || i.type === "duplicate") ||
  t.suggestions.some((p) => p.kind === "purple" || p.kind === "erp");
function suggestions(t: ShopTask) {
  return t.suggestions.filter((p) => p.level !== "线索");
}
function label(t: ShopTask) {
  const first = t.issues.find((i) => i.type === "stale" || i.type === "duplicate") || t.issues[0];
  return first ? labels[first.type] : kinds[t.suggestions[0].kind];
}
function title(t: ShopTask) {
  return t.issues.length
    ? [...new Set(t.issues.map(explanation))].join(" · ")
    : t.suggestions.some((i) => i.kind === "rename")
      ? "发现其他店名，请核对是否为曾用名"
      : t.suggestions.some((i) => i.kind === "history")
        ? "发现可能重复的历史档案，保留原记录"
        : "请核对店铺关联";
}

export function ShopGovernance({
  history,
  mapping,
  focusKey,
  changed,
}: {
  history: boolean;
  mapping: boolean;
  focusKey: string;
  changed: () => void;
}) {
  const [data, set] = useState<Awaited<ReturnType<typeof shopGovernance>>>();
  const [revision, reload] = useState(0);
  const [scope, filter] = useState(mapping ? "mapping" : "open");
  const [query, search] = useState("");
  const [page, go] = useState(0);
  const [note, edit] = useState("");
  const [selected, select] = useState<string[]>([]);
  const [preview, show] = useState<Preview>();
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const [message, notify] = useState("");
  const offset = history ? page * size : 0;
  const keyword = history ? query.trim() : "";
  const done = scope === "reviewed";
  function reset(next = 0) {
    go(next);
    select([]);
    edit("");
    notify("");
    show(undefined);
  }
  function refresh() {
    reset();
    set(undefined);
    reload((n) => n + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    fail("");
    set(undefined);
    const timer = setTimeout(
      () => {
        shopGovernance(offset, keyword, controller.signal, undefined, history ? "history" : "tasks")
          .then((r) => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(history ? r.reversible : r.tasks)) {
              fail("店铺管理服务版本不一致，暂时无法显示清单，请联系管理员。");
              return;
            }
            set(r);
          })
          .catch((e) => {
            if (!controller.signal.aborted) fail(e.message);
          });
      },
      keyword ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [offset, keyword, revision, history]);

  const tasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.tasks || []).filter((t) => {
      const reviewed = t.issues.length > 0 && t.issues.every((i) => i.review?.done);
      if (
        focusKey &&
        t.key !== focusKey &&
        !t.issues.some((i) => i.keys.includes(focusKey)) &&
        !t.suggestions.some((p) => p.key === focusKey)
      )
        return false;
      if (scope === "mapping" && !isMapping(t)) return false;
      if (scope === "ready" && !suggestions(t).length) return false;
      if (scope === "clue" && !t.suggestions.some((p) => p.kind === "history" || p.kind === "rename"))
        return false;
      if (scope === "reviewed" && !t.issues.some((i) => i.review?.done)) return false;
      if (scope === "open" && (reviewed || (!t.issues.length && !suggestions(t).length && !focusKey)))
        return false;
      if (!q) return true;
      return [
        t.key,
        t.title,
        title(t),
        ...t.issues.flatMap((i) => [...i.details, i.review?.actor, i.review?.note]),
        ...t.suggestions.flatMap((i) => [i.key, i.subject, i.target, ...i.reasons]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [data, query, scope, focusKey]);
  const visible = tasks.slice(page * size, (page + 1) * size);
  const selectedRows = visible.filter((t) => selected.includes(t.id));
  const reviewable = (t: ShopTask) => t.issues.filter((i) => !!i.review?.done === done);
  const selectable = visible.filter((t) => reviewable(t).length || (!done && suggestions(t).length));
  const checks = selectedRows.flatMap(reviewable);
  const fixes = selectedRows.flatMap(suggestions);
  const total = history ? data?.total || 0 : tasks.length;
  const pages = Math.max(1, Math.ceil(total / size));

  async function submit(items: ShopIssue[], change?: Preview, remark = "") {
    if (busy) return;
    lock(true);
    fail("");
    try {
      let text = "";
      if (change) {
        const r = await applyRepairs(
          change.action,
          change.rows.map((p) => p.id),
        );
        text = actions[change.action] + "完成，共 " + r.count + " 项。可在操作记录查看。";
      } else {
        await shopGovernance(0, "", undefined, {
          action: done ? "reopen" : "review",
          note: remark,
          items: items.map(({ id, version }) => ({ id, version })),
        });
        text = (done ? "已重新打开" : "已标记核对") + " " + items.length + " 项，未修改绑定。";
      }
      changed();
      refresh();
      notify(text);
    } catch (e) {
      reset();
      set(undefined);
      fail(e instanceof Error ? e.message : "操作失败，请刷新后重新核对。");
    } finally {
      lock(false);
    }
  }
  const renderProposal = (p: Proposal) => (
    <div key={p.id} className="sm-proposal">
      <div>
        <b>
          {kinds[p.kind]} · {p.subject} → {p.target}
        </b>
        <p>
          {p.scope} · {p.level === "线索" ? "仅供对比" : p.level + "可信度"} · {p.reasons.join(" · ")}
        </p>
      </div>
      {p.level !== "线索" && (
        <button
          type="button"
          className="ghost-button"
          disabled={busy}
          onClick={() => show({ action: "confirm", rows: [p] })}
        >
          预览关联
        </button>
      )}
    </div>
  );
  return (
    <section className="sg sr panel sc-list">
      {preview ? (
        <div className="sr-confirm">
          <strong>
            {actions[preview.action]} · {preview.rows.length} 项
          </strong>
          <p>
            {preview.action === "undo"
              ? "撤销选中设置，恢复原匹配规则。已写入的日报不会回滚。"
              : "这是实际的人工关联。妙手将写入人工绑定，紫鸟仍需卖家页面核验。不会合并档案或改写历史日报。"}
          </p>
          {preview.rows.map((p) => (
            <p key={p.id}>
              {kinds[p.kind]} · {p.subject} → {p.target}（{p.key}）
            </p>
          ))}
          <button className="ghost-button" disabled={busy} onClick={() => show(undefined)}>
            取消
          </button>
          <button className="ghost-button sr-action" disabled={busy} onClick={() => submit([], preview)}>
            {busy ? "提交中…" : preview.action === "confirm" ? "确认写入" : "确定" + actions[preview.action]}
          </button>
        </div>
      ) : (
        <>
          <div className="sc-tools">
            {!history && (
              <select
                aria-label="处理范围"
                value={scope}
                disabled={busy}
                onChange={(e) => {
                  reset();
                  filter(e.target.value);
                }}
              >
                <option value="open">待处理</option>
                <option value="mapping">关联核查（含已核对）</option>
                <option value="ready">可确认关联</option>
                <option value="reviewed">已核对</option>
                <option value="clue">改名与历史线索</option>
              </select>
            )}
            <label>
              <Search size={15} />
              <input
                type="search"
                aria-label="搜索记录"
                placeholder={history ? "搜索操作人、店名或备注" : "搜索店名、采集电脑或店铺编号"}
                value={query}
                disabled={busy}
                maxLength={120}
                onChange={(e) => {
                  reset();
                  search(e.target.value);
                }}
              />
            </label>
            <button className="ghost-button" disabled={busy} onClick={refresh}>
              <RefreshCw size={15} />
              刷新
            </button>
          </div>
          {focusKey && (
            <div className="sm-info">
              仅查看所选店铺 · <a href="#shop-center?tab=tasks">查看全部待处理</a>
            </div>
          )}
          {scope === "mapping" && (
            <div className="sm-info">
              按店铺或紫鸟环境归并。采集报错与当前关联状态可能不同，请以最新核验为准。
            </div>
          )}
          {!history && selectable.length > 0 && (
            <div className="sg-batch">
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.length === selectable.length}
                  onChange={(e) => select(e.target.checked ? selectable.map((t) => t.id) : [])}
                />
                本页全选
              </label>
              {checks.length > 0 && (
                <>
                  <input
                    type="text"
                    aria-label="核对备注"
                    placeholder="核对备注（选填）"
                    maxLength={240}
                    value={note}
                    onChange={(e) => edit(e.target.value)}
                  />
                  <button
                    className="ghost-button"
                    disabled={busy || checks.length > 100}
                    onClick={() => submit(checks, undefined, note)}
                  >
                    {done ? "重新打开" : "标记已核对"} ({checks.length})
                  </button>
                </>
              )}
              {!done && fixes.length > 0 && (
                <button
                  className="ghost-button"
                  disabled={busy || fixes.length > 100}
                  onClick={() => show({ action: "confirm", rows: fixes })}
                >
                  预览关联 ({fixes.length})
                </button>
              )}
              <small>
                {checks.length > 100 || fixes.length > 100
                  ? "每次最多 100 项，请减少选择。"
                  : "标记已核对只记录进度，不会改动绑定。"}
              </small>
            </div>
          )}
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
          {error ? (
            <p className="notice danger" role="alert">
              {error}
            </p>
          ) : !data ? (
            <p className="sc-empty" role="status">
              正在读取…
            </p>
          ) : !total ? (
            <p className="sc-empty">
              {focusKey ? "没有待处理事项，可切换至已核对或前往店铺归属。" : "当前范围内暂无记录"}
            </p>
          ) : history ? (
            data.events.map((e) => {
              const item = data.reversible?.find((r) => r.id === e.id);
              const batch =
                data.reversible?.filter((r) => r.batch === item?.batch && r.next === item?.next) || [];
              return (
                <article key={e.id}>
                  <div>
                    <strong>{e.action}</strong> · {e.subject}
                    <p>
                      {e.before} → {e.after}
                    </p>
                    <small>
                      {date(e.at)} · {e.actor} {e.note}
                    </small>
                    {item?.next && (
                      <div className="sm-actions">
                        <button
                          className="ghost-button"
                          onClick={() => show({ action: item.next!, rows: [item] })}
                        >
                          {actions[item.next]}
                        </button>
                        {batch.length > 1 && (
                          <button
                            className="ghost-button"
                            onClick={() => show({ action: item.next!, rows: batch })}
                          >
                            同批{actions[item.next]} ({batch.length})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            visible.map((t) => {
              const items = reviewable(t);
              const ready = suggestions(t);
              return (
                <article key={t.id}>
                  {selectable.includes(t) && (
                    <input
                      type="checkbox"
                      disabled={busy}
                      aria-label={"选择" + t.title}
                      checked={selected.includes(t.id)}
                      onChange={(e) =>
                        select(e.target.checked ? [...selected, t.id] : selected.filter((id) => id !== t.id))
                      }
                    />
                  )}
                  <div className="sm-body">
                    <div className="sm-copy">
                      <span data-kind={t.issues[0]?.type}>{label(t)}</span>
                      <strong>{t.title}</strong>
                      <p>{title(t)}</p>
                      {ready.map(renderProposal)}
                      <details>
                        <summary>查看依据与核对记录</summary>
                        {t.issues.map((i) => (
                          <div key={i.id}>
                            <p>
                              <b>{explanation(i)}</b>
                            </p>
                            {i.details.map((d, j) => (
                              <p key={j}>{d}</p>
                            ))}
                            {i.review && (
                              <small>
                                {i.review.done ? "已核对" : "已重新打开"} · {date(i.review.at)} ·{" "}
                                {i.review.actor} {i.review.note}
                              </small>
                            )}
                          </div>
                        ))}
                        {t.suggestions.filter((p) => p.level === "线索").map(renderProposal)}
                      </details>
                    </div>
                    <div className="sm-actions">
                      {items.length > 0 && (
                        <button
                          className="ghost-button"
                          disabled={busy || items.length > 100}
                          onClick={() => submit(items)}
                        >
                          {done ? "重新打开" : "标记已核对"}
                          {items.length > 1 ? " (" + items.length + ")" : ""}
                        </button>
                      )}
                      {t.issues.some((i) => i.env || i.type === "migration") ? (
                        <a href="#collectors">查看采集电脑 ↗</a>
                      ) : null}
                      {(!t.issues.length || t.issues.some((i) => !i.env && i.type !== "migration")) && (
                        <a href={"#performance?tab=shops&shop=" + encodeURIComponent(t.key)}>
                          核对店铺归属 ↗
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
          {data && (
            <footer>
              <span>共 {total} 项</span>
              <button className="ghost-button" disabled={busy || page === 0} onClick={() => reset(page - 1)}>
                上一页
              </button>
              {page + 1} / {pages}
              <button
                className="ghost-button"
                disabled={busy || page + 1 >= pages}
                onClick={() => reset(page + 1)}
              >
                下一页
              </button>
            </footer>
          )}
        </>
      )}
    </section>
  );
}
