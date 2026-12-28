import { useState, useEffect } from "react";
import { ArrowLeft, History, RefreshCw, Search } from "lucide-react";
import { shopGovernance, type ShopIssue, type ShopReview } from "./api";
import "./shop-governance.css";
import { ShopRepairs } from "./ShopRepairs";

const labels = {
  all: "全部问题",
  missing: "未匹配店铺",
  duplicate: "疑似重复",
  stale: "失效绑定",
  migration: "电脑迁移",
};
const date = (v: string) => new Date(v).toLocaleString("zh-CN", { hour12: false });
const size = 20;
export function ShopGovernance({ back }: { back: () => void }) {
  const [repair, openRepairs] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof shopGovernance>>>();
  const [history, logs] = useState(false);
  const [done, reviewed] = useState(false);
  const [type, tab] = useState<keyof typeof labels>("all");
  const [query, search] = useState("");
  const [page, go] = useState(0);
  const [selected, select] = useState<string[]>([]);
  const [note, edit] = useState("");
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [busy, saving] = useState(false);
  const [revision, load] = useState(0);
  const offset = history ? page * size : 0,
    filter = history ? query.trim() : "";
  function clear() {
    select([]);
    edit("");
    notify("");
  }
  function reset() {
    clear();
    go(0);
  }
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    fail("");
    const timer = setTimeout(
      () =>
        shopGovernance(offset, filter, controller.signal)
          .then((result) => {
            if (!controller.signal.aborted) setData(result);
          })
          .catch((e) => {
            if (!controller.signal.aborted) fail(e.message);
          }),
      filter ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [revision, offset, filter]);
  const issues = data?.issues || [];
  const matches = (i: ShopIssue) =>
    [i.title, i.reason, ...i.details, i.review?.note, i.review?.actor]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const pool = issues.filter((i) => Boolean(i.review?.done) === done && matches(i));
  const rows = pool.filter((i) => type === "all" || i.type === type);
  const visible = rows.slice(page * size, page * size + size);
  const total = history ? data?.total || 0 : rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const all = visible.length > 0 && selected.length === visible.length;
  async function submit() {
    const items = visible.filter((i) => selected.includes(i.id)).map(({ id, version }) => ({ id, version }));
    if (!items.length || busy) return;
    const action: ShopReview["action"] = done ? "reopen" : "review";
    saving(true);
    try {
      const result = await shopGovernance(0, "", undefined, { items, action, note });
      setData(result);
      reset();
      notify("已" + (done ? "重新打开" : "核对") + " " + items.length + " 项，原有绑定和采集计划保持不变。");
    } catch (e) {
      setData(undefined);
      clear();
      fail(e instanceof Error ? e.message : "核对失败，请刷新。");
    } finally {
      saving(false);
    }
  }
  if (repair) return <ShopRepairs back={() => {openRepairs(false);reset();load(revision+1)}} />;
  return (
    <main className="sc-page sg">
      <header>
        <div>
          <b>店铺关联治理中心</b>
          <p>核对只记录处理结果。绑定变更请前往店铺归属，节点管理请前往采集中心。</p>
        </div>
        <div>
          <button className="ghost-button" disabled={busy} onClick={()=>openRepairs(true)}>智能修复</button>
          <button className="ghost-button" disabled={busy} onClick={back}>
            <ArrowLeft size={15} />
            店铺档案
          </button>
          <button
            className="ghost-button"
            disabled={busy}
            onClick={() => {
              reset();
              load(revision + 1);
            }}
          >
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </header>
      <nav aria-label="核对状态">
        {["待核对", "已核对", "变更记录"].map((name, index) => (
          <button
            key={name}
            disabled={busy}
            aria-pressed={history ? index === 2 : index === Number(done)}
            onClick={() => {
              reset();
              search("");
              tab("all");
              logs(index === 2);
              reviewed(index === 1);
            }}
          >
            {index === 2 && <History size={15} />}
            {name}{" "}
            {data && index !== 2 && issues.filter((i) => Boolean(i.review?.done) === Boolean(index)).length}
          </button>
        ))}
      </nav>
      {!history && (
        <section className="sc-cards">
          {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
            <button
              key={k}
              disabled={busy}
              aria-pressed={type === k}
              onClick={() => {
                reset();
                tab(k);
              }}
            >
              {labels[k]}
              <strong>{data ? pool.filter((i) => k === "all" || i.type === k).length : "—"}</strong>
            </button>
          ))}
        </section>
      )}
      <section className="panel sc-list">
        <div className="sc-tools">
          <label>
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索治理清单"
              maxLength={120}
              disabled={busy}
              value={query}
              onChange={(e) => {
                reset();
                search(e.target.value);
              }}
              placeholder={history ? "搜索操作人、店铺 Key 或备注" : "搜索店名、Key、电脑或妙手 ID"}
            />
          </label>
          <a className="ghost-button" href="#performance?tab=shops">
            店铺归属 ↗
          </a>
          <a className="ghost-button" href="#collectors">
            采集中心 ↗
          </a>
        </div>
        {!history && data && visible.length > 0 && (
          <div className="sg-batch">
            <label>
              <input
                type="checkbox"
                checked={all}
                disabled={busy}
                onChange={() => select(all ? [] : visible.map((i) => i.id))}
              />{" "}
              本页全选
            </label>
            <input
              type="text"
              placeholder="核对备注（选填）"
              aria-label="核对备注"
              maxLength={240}
              disabled={busy}
              value={note}
              onChange={(e) => edit(e.target.value)}
            />
            <button className="ghost-button" disabled={!selected.length || busy} onClick={submit}>
              {done ? "重新打开" : "确认核对"}（{selected.length}）
            </button>
          </div>
        )}
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
        {error ? (
          <p role="alert" className="notice danger">
            {error}
          </p>
        ) : !data ? (
          <p className="sc-empty" role="status">
            正在读取治理清单…
          </p>
        ) : !total ? (
          <p className="sc-empty">当前条件下没有记录</p>
        ) : history ? (
          data.events.map((e) => (
            <article key={e.id}>
              <div>
                <strong>{e.action}</strong> · {e.subject}
                <p>
                  {e.before} → {e.after}
                </p>
                <small>
                  {date(e.at)} · {e.actor} {e.note && " · " + e.note}
                </small>
              </div>
            </article>
          ))
        ) : (
          visible.map((i) => (
            <article key={i.id}>
              <input
                type="checkbox"
                disabled={busy}
                aria-label={"选择" + i.title}
                checked={selected.includes(i.id)}
                onChange={(e) =>
                  select(e.target.checked ? [...selected, i.id] : selected.filter((id) => id !== i.id))
                }
              />
              <div>
                <span data-kind={i.type}>{labels[i.type]}</span> <strong>{i.title}</strong>
                <p>{i.reason}</p>
                {i.details.length > 2 ? (
                  <details>
                    <summary>{i.details[0]} · 查看依据</summary>
                    {i.details.slice(1).map((d, j) => (
                      <p key={j}>{d}</p>
                    ))}
                  </details>
                ) : (
                  i.details.map((d, j) => <p key={j}>{d}</p>)
                )}
                {i.review && (
                  <small>
                    {date(i.review.at)} · {i.review.actor} {i.review.note && " · " + i.review.note}
                  </small>
                )}
              </div>
            </article>
          ))
        )}
        {data && (
          <footer>
            共 {total} 项
            <button
              className="ghost-button"
              disabled={busy || page === 0}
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
              disabled={busy || page + 1 >= pages}
              onClick={() => {
                clear();
                go(page + 1);
              }}
            >
              下一页
            </button>
          </footer>
        )}
      </section>
    </main>
  );
}
