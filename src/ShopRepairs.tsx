import { useState, useEffect } from "react";
import { ArrowLeft, Search, RefreshCw } from "lucide-react";
import { readRepairs, applyRepairs, type RepairList, type RepairTarget, type RepairAction } from "./api";

const labels = { erp: "妙手店铺", purple: "紫鸟环境", rename: "改名或别名", history: "历史重复" };
const actions = { confirm: "确认关联", undo: "撤销关联", restore: "恢复关联" };
const tabs = ["可确认", "待辨别", "改名与历史", "修复记录"];
const size = 20;
export function ShopRepairs({ back }: { back: () => void }) {
  const [data, setData] = useState<RepairList>();
  const [tab, choose] = useState(0);
  const [query, search] = useState("");
  const [page, go] = useState(0);
  const [selected, select] = useState<string[]>([]);
  const [pending, preview] = useState<{ action: RepairAction; rows: RepairTarget[] }>();
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [busy, save] = useState(false);
  const [revision, load] = useState(0);
  function clear() {
    preview(undefined);
    select([]);
    notify("");
  }
  function reload() {
    setData(undefined);
    go(0);
    clear();
    load((r) => r + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    fail("");
    readRepairs(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [revision]);
  const groups = [
    data?.proposals.filter((i) => i.level !== "线索") || [],
    data?.proposals.filter((i) => i.level === "线索" && ["erp", "purple"].includes(i.kind)) || [],
    data?.proposals.filter((i) => ["rename", "history"].includes(i.kind)) || [],
    data?.history || [],
  ];
  const filtered = groups[tab].filter((i) =>
    [i.key, i.subject, i.target, labels[i.kind], "level" in i ? i.reasons.join(" ") : i.actor]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const rows = filtered.slice(page * size, page * size + size);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const batchRows = (item: RepairList["history"][number]) =>
    data?.history.filter((other) => other.batch === item.batch && other.next === item.next) || [];
  const locked = !!pending || busy;
  async function commit() {
    if (!pending || busy) return;
    save(true);
    try {
      const result = await applyRepairs(
        pending.action,
        pending.rows.map((i) => i.id),
      );
      reload();
      notify("已完成" + result.count + "项" + actions[pending.action] + "，可在修复记录中查看。");
    } catch (e) {
      clear();
      setData(undefined);
      fail(e instanceof Error ? e.message : "操作失败，请刷新");
    } finally {
      save(false);
    }
  }
  return (
    <main className="sc-page sg sr">
      <header>
        <div>
          <b>智能关联修复</b>
          <p>仅推荐同平台、同站点的候选。可信度按证据分级，确认前不会改动关联。</p>
        </div>
        <div>
          <button className="ghost-button" onClick={back} disabled={locked}>
            <ArrowLeft size={15} />
            关联治理
          </button>
          <button className="ghost-button" onClick={reload} disabled={locked}>
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </header>
      <nav>
        {tabs.map((name, n) => (
          <button
            key={name}
            disabled={locked}
            aria-pressed={n === tab}
            onClick={() => {
              choose(n);
              clear();
              go(0);
              search("");
            }}
          >
            {name} {groups[n].length}
          </button>
        ))}
      </nav>
      <section className="panel sc-list">
        {pending ? (
          <div className="sr-confirm">
            <strong>
              {actions[pending.action]} · {pending.rows.length} 项
            </strong>
            <p>
              {pending.action === "undo"
                ? "撤销所选设置，恢复原匹配规则。已写入的日报不会回滚。"
                : "妙手关联将写入人工绑定，紫鸟关联仍需卖家页面核验。不会合并档案或改写历史日报。"}
            </p>
            {pending.rows.map((i) => (
              <p key={i.id}>
                {labels[i.kind]} · {i.subject} → {i.target}（{i.key}）
              </p>
            ))}
            <button className="ghost-button" disabled={busy} onClick={() => preview(undefined)}>
              取消
            </button>
            <button className="ghost-button sr-action" disabled={busy} onClick={commit}>
              {busy
                ? "提交中…"
                : pending.action === "confirm"
                  ? "确认写入"
                  : "确定" + actions[pending.action]}
            </button>
          </div>
        ) : (
          <>
            <div className="sc-tools">
              <label>
                <Search size={16} />
                <input
                  type="search"
                  value={query}
                  placeholder="搜索店名、Key、店铺 ID 或依据"
                  aria-label="搜索修复建议"
                  onChange={(e) => {
                    search(e.target.value);
                    go(0);
                    clear();
                  }}
                />
              </label>
              {tab === 0 && rows.length > 0 && (
                <>
                  <button
                    className="ghost-button"
                    onClick={() =>
                      select(rows.filter((i) => "level" in i && i.level === "高").map((i) => i.id))
                    }
                  >
                    选中本页高可信
                  </button>
                  <button
                    className="ghost-button sr-action"
                    disabled={!selected.length}
                    onClick={() =>
                      preview({ action: "confirm", rows: rows.filter((i) => selected.includes(i.id)) })
                    }
                  >
                    预览关联（{selected.length}）
                  </button>
                </>
              )}
            </div>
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
              <p className="sc-empty">正在比对店铺…</p>
            ) : !rows.length ? (
              <p className="sc-empty">
                {tab === 0 && !query
                  ? "暂无可直接确认的建议，可查看待辨别及历史线索。"
                  : "暂无符合条件的记录"}
              </p>
            ) : (
              rows.map((i) => (
                <article key={i.id}>
                  {tab === 0 && (
                    <input
                      type="checkbox"
                      aria-label={"选择" + i.subject}
                      checked={selected.includes(i.id)}
                      onChange={(e) =>
                        select(e.target.checked ? [...selected, i.id] : selected.filter((id) => id !== i.id))
                      }
                    />
                  )}
                  <div>
                    <span data-kind={i.kind === "purple" ? "migration" : i.kind}>{labels[i.kind]}</span>
                    <strong>
                      {i.subject} → {i.target}
                    </strong>
                    <p>{i.key}</p>
                    {"level" in i ? (
                      <>
                        <small>
                          {i.scope} · {i.level === "线索" ? "仅供核对" : i.level + "可信度"}
                        </small>
                        <p>{i.reasons.join(" · ")}</p>
                      </>
                    ) : (
                      <>
                        <small>
                          {actions[i.action]} · {i.actor} · {new Date(i.at).toLocaleString("zh-CN")}
                        </small>
                        {i.next ? (
                          <p>
                            <button
                              className="ghost-button"
                              onClick={() => preview({ action: i.next!, rows: [i] })}
                            >
                              {actions[i.next]}
                            </button>
                            {batchRows(i).length > 1 && (
                              <button
                                className="ghost-button"
                                onClick={() => preview({ action: i.next!, rows: batchRows(i) })}
                              >
                                {i.next === "undo" ? "撤销同批" : "恢复同批"}（{batchRows(i).length}）
                              </button>
                            )}
                          </p>
                        ) : (
                          <p>已有后续变更或依据已变化，不可直接操作</p>
                        )}
                      </>
                    )}
                  </div>
                </article>
              ))
            )}
            {data && (
              <footer>
                共 {filtered.length} 项
                <button
                  className="ghost-button"
                  disabled={!page}
                  onClick={() => {
                    clear();
                    go(page - 1);
                  }}
                >
                  上一页
                </button>
                {page + 1} / {pages}
                <button
                  className="ghost-button"
                  disabled={page + 1 >= pages}
                  onClick={() => {
                    clear();
                    go(page + 1);
                  }}
                >
                  下一页
                </button>
              </footer>
            )}
          </>
        )}
      </section>
    </main>
  );
}
