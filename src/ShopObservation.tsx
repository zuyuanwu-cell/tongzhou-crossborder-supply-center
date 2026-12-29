import { useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { readShopObservation, type ObservationGrade, type ShopObservation } from "./api";
import "./shop-observation.css";

const labels = { A: "可自动处理", B: "继续观察", C: "人工确认", D: "风险拦截" };
const stamp = (time: number) => new Date(time).toLocaleString("zh-CN", { hour12: false });
export function ShopObservationPage({ back }: { back: () => void }) {
  const [data, show] = useState<ShopObservation>();
  const [error, fail] = useState("");
  const [revision, refresh] = useState(0);
  const [query, search] = useState("");
  const [grade, choose] = useState<ObservationGrade | "all">("all");
  const [page, go] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    show(undefined);
    fail("");
    readShopObservation(controller.signal)
      .then((r) => {
        if (!controller.signal.aborted) show(r);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [revision]);
  const items = data?.items || [],
    filtered = items.filter(
      (i) =>
        (grade === "all" || i.grade === grade) &&
        [i.key, i.source, i.title, ...i.reasons].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  return (
    <main className="sgc-page sg so">
      <header>
        <div>
          <b>店铺自动化观察</b>
          <p>按核验环境和治理问题分别计数，同一家店可能有多条结果。</p>
        </div>
        <div>
          <button className="ghost-button" onClick={back}>
            <ArrowLeft size={15} />
            店铺管理
          </button>
          <button
            className="ghost-button"
            onClick={() => {
              refresh(revision + 1);
              go(0);
            }}
          >
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </header>
      <div className="so-notice">
        <ShieldCheck size={18} />
        <strong>仅模拟</strong> 不修改绑定、权限或日报，不触发采集。
        {data && (
          <small>
            规则 {data.version} · {stamp(data.at)}
          </small>
        )}
      </div>
      {error ? (
        <p className="notice danger" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p role="status">正在核验身份…</p>
      ) : (
        <>
          <section className="sgc-cards">
            {(["all", "A", "B", "C", "D"] as const).map((g) => (
              <button
                key={g}
                aria-pressed={grade === g}
                onClick={() => {
                  choose(g);
                  go(0);
                }}
              >
                {g === "all" ? "全部模拟项" : g + " · " + labels[g]}
                <strong>{g === "all" ? items.length : items.filter((i) => i.grade === g).length}</strong>
              </button>
            ))}
          </section>
          <section className="panel so-info">
            <details>
              <summary>核验规则与风险评分</summary>
              <p>
                风险分 0–100，越高越需关注。以 100 分为起点，同源证据只减一次。平台 ID 与历史一致减 60
                分，妙手与历史一致减 20 分，已验证环境减 5 分。目录或页面名称仅辅助判断。分数不是错误概率。
              </p>
              <p>
                A 级需要平台 ID 和独立妙手身份佐证，至少连续 3 次且跨度满 24
                小时。相同证据每小时最多计一次，超过 48 小时需重新核验。B、C 的风险分下限分别为
                25、50。硬冲突或明确排除直接列为 D，风险分 100。
              </p>
              <p>刷新仅重新计算，不计作新样本。A 级不自动生效，D 级也不会暂停现有采集任务。</p>
            </details>
            <details>
              <summary>近 14 天核验记录 · 北京时间</summary>
              {!data.daily.length ? (
                <p>暂无真实页面核验样本。仅在已配对采集器发起身份核验时记录。</p>
              ) : (
                data.daily.map((d) => (
                  <p key={d.date}>
                    {d.date}　样本 {d.samples}　匹配 {d.resolved}　冲突 {d.conflicts}　未确认{" "}
                    {d.samples - d.resolved - d.conflicts}
                  </p>
                ))
              )}
              <small>最多保留最近 10,000 次去重核验。匹配表示找到候选，不代表独立验证正确。</small>
            </details>
          </section>
          <section className="panel sgc-list">
            <div className="sgc-tools">
              <label>
                <Search size={15} />
                <input
                  type="search"
                  aria-label="搜索观察结果"
                  placeholder="搜索店铺、Key、采集电脑或原因"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    go(0);
                  }}
                />
              </label>
            </div>
            {!filtered.length && <p className="sgc-empty">当前条件下暂无模拟项</p>}
            {filtered.slice(page * 20, page * 20 + 20).map((item, n) => (
              <article key={[revision, grade, page, n, item.title].join("-")}>
                <div>
                  <span data-grade={item.grade}>
                    {item.grade} · {labels[item.grade]}
                  </span>
                  <strong>{item.title}</strong>
                  <p>
                    {item.source} {item.key && " · " + item.key}
                  </p>
                  <p>{item.reasons[0]}</p>
                  <details>
                    <summary>
                      风险 {item.risk} 分 · {item.last ? "连续核验 " + item.count + " 次" : "目录快照"} ·
                      查看依据
                    </summary>
                    {item.evidence.map((e, j) => (
                      <p key={j}>
                        {e.name}　−{e.points} 分
                      </p>
                    ))}
                    {item.reasons.slice(1).map((r, j) => (
                      <p key={j}>{r}</p>
                    ))}
                    {item.last && item.first && (
                      <small>
                        本轮首次 {stamp(item.first)} · 最近 {stamp(item.last)}
                      </small>
                    )}
                  </details>
                </div>
              </article>
            ))}
            <footer>
              共 {filtered.length} 项
              <button className="ghost-button" disabled={!page} onClick={() => go(page - 1)}>
                上一页
              </button>
              {page + 1} / {pages}
              <button className="ghost-button" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>
                下一页
              </button>
            </footer>
          </section>
        </>
      )}
    </main>
  );
}
