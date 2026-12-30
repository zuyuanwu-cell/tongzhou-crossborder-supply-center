import { lazy, Suspense, useMemo, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Copy, RefreshCw, Search, Store, X } from "lucide-react";
import { fetchShopIdentities, type ShopIdentity } from "./api";
import { AuthOverview, authState, authUrl, useShopAuth } from "./ShopAuthOverview";
import "./shop-center.css";
import "./shop-governance.css";
const ShopAuthPage = lazy(() => import("./ShopAuthPage"));
const ShopSafety = lazy(() => import("./ShopSafety").then((m) => ({ default: m.ShopSafety })));
const ShopObservationPage = lazy(() =>
  import("./ShopObservation").then((m) => ({ default: m.ShopObservationPage })),
);
const ShopGovernance = lazy(() => import("./ShopGovernance").then((m) => ({ default: m.ShopGovernance })));

const statuses = {
  manual: "人工绑定",
  auto: "自动匹配",
  excluded: "明确不关联",
  stale: "绑定已失效",
  pending: "待确认",
  history: "仅历史记录",
  restricted: "受限",
};
const linked = (s: ShopIdentity) => ["manual", "auto"].includes(s.status);
const check = (s: ShopIdentity) => ["pending", "stale"].includes(s.status);
function Detail({ row, close }: { row: ShopIdentity; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("已复制");
    } catch {
      setMessage("请选中文本手动复制");
    }
  }
  const pair = (label: string, value?: string) => (
    <div>
      <dt>{label}</dt>
      <dd>{value || "—"}</dd>
    </div>
  );
  const identity = (label: string, value: string) => (
    <div>
      <dt>{label}</dt>
      <dd>
        <code>{value}</code>
        <button aria-label={"复制" + label} onClick={() => void copy(value)}>
          <Copy size={14} />
        </button>
      </dd>
    </div>
  );
  return (
    <dialog
      ref={dialog}
      className="sc-detail"
      aria-labelledby="sc-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <article>
        <header>
          <b>店铺详情</b>
          <button aria-label="关闭档案" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <h2 id="sc-title">{row.name}</h2>
        <p>{[row.platform, row.country].filter(Boolean).join(" · ")}</p>
        <dl>
          {identity("店铺编号", row.code)}
          {pair("其他名称", row.names.filter((n) => n !== row.name).join("、"))}
        </dl>
        <small role="status">{message}</small>
        {row.status === "history" && <p>这份店铺档案仅存在于历史记录，未合并到其他店铺。</p>}
        {row.collector && (
          <>
            <h3>紫鸟采集关联</h3>
            <dl>
              {pair("已验证环境", String(row.collector.count))}
              {pair("核验依据", row.collector.platformId ? "平台店铺 ID" : "页面店名与目录")}
              {pair("关联更新", new Date(row.collector.verifiedAt).toLocaleString("zh-CN"))}
            </dl>
          </>
        )}
        {row.authReminder && <p data-tone="warning">{row.authReminder}</p>}
        <h3>组织归属</h3>
        <dl>
          {pair("项目组", row.project)}
          {row.status !== "restricted" && pair("负责人", row.owner)}
        </dl>
        {row.status !== "restricted" && (
          <>
            <h3>妙手关联</h3>
            <dl>
              {pair("目录状态", statuses[row.status])}
              {pair("目录店铺", row.erpName)}
            </dl>
            {row.status === "stale" && <p>原人工绑定已失效。若有自动匹配结果，请在店铺归属中核对。</p>}
          </>
        )}
        {row.status !== "restricted" && row.status !== "history" && (
          <p>
            <a href={"#performance?tab=shops&shop=" + encodeURIComponent(row.key)}>查看店铺归属 ↗</a>
          </p>
        )}
        <details>
          <summary>技术详情与历史编号</summary>
          <dl>
            {identity("永久 ID", row.id)}
            {identity("原店铺 Key", row.key)}
            {pair("档案来源", row.sources.join(" · ") || "历史留存")}
          </dl>

          {row.status !== "restricted" && (
            <dl>
              {pair("妙手店铺 ID", row.erpId)}
              {row.manualId !== undefined && pair("人工设置", row.manualId || "明确不关联")}
            </dl>
          )}
        </details>
      </article>
    </dialog>
  );
}

function route() {
  const params = new URLSearchParams(location.hash.split("?")[1]);
  return { tab: params.get("tab") || "", key: params.get("key") || "", filter: params.get("filter") || "" };
}
export function ShopCenter() {
  const [view, navigate] = useState(route);
  const [tool, open] = useState("");
  const [changed, mark] = useState(false);
  useEffect(() => {
    function sync() {
      navigate(route());
      open("");
      select(undefined);
    }
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchShopIdentities>>>();
  const [reload, refresh] = useState(0);
  const [error, setError] = useState("");
  const [query, search] = useState("");
  const [tab, choose] = useState("当前店铺");
  const [filters, filter] = useState<Record<string, string>>({});
  const [page, go] = useState(0);
  const [selected, select] = useState<ShopIdentity>();
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError("");
    select(undefined);
    fetchShopIdentities(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || "读取店铺档案失败");
      });
    return () => controller.abort();
  }, [reload]);
  const rows = data?.rows || [];
  const full = !!data?.showHistory;
  const manageAuth = data?.canManageAuth === true;
  const reminders = manageAuth ? [] : rows.filter((r) => r.authReminder);
  const authTab = manageAuth && view.tab === "auth";
  const auth = useShopAuth(manageAuth, reload);
  const byShop = useMemo(
    () => new Map(auth.data?.rows.filter((r) => r.shopCode).map((r) => [r.shopCode, authState(r)])),
    [auth.data],
  );
  const pending = !data?.external && (view.tab === "tasks" || view.tab === "mapping");
  const history = full && view.tab === "history";
  const inbox = full && (pending || history);
  useEffect(() => {
    if (!inbox && changed) {
      mark(false);
      refresh((n) => n + 1);
    }
  }, [changed, inbox]);
  useEffect(() => {
    go(0);
    search("");
    filter({});
    choose("当前店铺");
  }, [view]);
  const categories: [string, (s: ShopIdentity) => boolean][] = [["当前店铺", (s) => s.status !== "history"]];
  if (!data?.external)
    categories.push(
      ["妙手已关联", linked],
      ["待确认", (s) => s.status === "pending"],
      ["关联失效", (s) => s.status === "stale"],
      ["明确不关联", (s) => s.status === "excluded"],
    );
  if (full) categories.push(["历史档案", (s) => s.status === "history"]);
  const choices = useMemo(
    () =>
      ["country", "platform", "project"].map((f) =>
        [...new Set(data?.rows.map((r) => r[f as "country" | "platform" | "project"]).filter(Boolean))].sort(),
      ),
    [data],
  );
  if (full && tool)
    return (
      <Suspense fallback={<p>正在加载工具…</p>}>
        {tool === "safety" ? (
          <ShopSafety back={() => open("")} />
        ) : (
          <ShopObservationPage back={() => open("")} />
        )}
      </Suspense>
    );
  const fields = ["country", "platform", "project"] as const;
  const options = { country: "全部国家", platform: "全部平台", project: "全部项目组" };
  const reset = () => {
    filter({});
    search("");
    choose("当前店铺");
    go(0);
  };
  const keyword = query.toLowerCase().trim();
  const matches = rows.filter(
    (row) =>
      fields.every((f) => !filters[f] || filters[f] === row[f]) &&
      (!keyword ||
        [row.code, row.id, row.name, row.key, row.owner, row.erpName, row.erpId, row.manualId, ...row.names]
          .join(" ")
          .toLowerCase()
          .includes(keyword)),
  );
  const counts = categories.map(([name, match]) => ({ name, count: matches.filter(match).length }));
  const result =
    pending && !full
      ? matches.filter(check)
      : matches.filter((categories.find(([label]) => label === tab) || categories[0])[1]);
  const pages = Math.max(1, Math.ceil(result.length / 20));
  const index = Math.min(page, pages - 1);
  return (
    <main className="sc-page sm">
      <header>
        <nav aria-label="店铺管理">
          <a href="#shop-center" aria-current={!pending && !history && !authTab ? "page" : undefined}>
            全部店铺
          </a>
          {manageAuth && (
            <a href={authUrl} aria-current={authTab ? "page" : undefined}>
              平台授权
            </a>
          )}
          {data && !data.external && (
            <a href="#shop-center?tab=tasks" aria-current={pending ? "page" : undefined}>
              待处理
            </a>
          )}
          {full && (
            <a href="#shop-center?tab=history" aria-current={history ? "page" : undefined}>
              操作记录
            </a>
          )}
        </nav>
        <div>
          {data && !data.external && (
            <a href="#performance?tab=shops" className="ghost-button">
              店铺归属 <ArrowUpRight size={15} />
            </a>
          )}
          {full && (
            <details className="sm-more">
              <summary>更多工具</summary>
              <div>
                <button onClick={() => open("observe")}>查看身份核验</button>
                <button onClick={() => open("safety")}>安全控制中心（模拟）</button>
              </div>
            </details>
          )}
          {!inbox && (
            <button className="ghost-button" onClick={() => refresh(reload + 1)} disabled={!data && !error}>
              <RefreshCw size={15} />
              刷新
            </button>
          )}
        </div>
      </header>
      {!pending && !history && reminders.length > 0 && (
        <div className="sa-reminders">
          <b>平台授权提醒 · {reminders.length} 家</b>
          {reminders.slice(0, 2).map((r) => (
            <p key={r.id}>
              {r.name} · {r.authReminder}
            </p>
          ))}
          {reminders.length > 2 && (
            <details>
              <summary>查看其他 {reminders.length - 2} 家</summary>
              {reminders.slice(2).map((r) => (
                <p key={r.id}>
                  {r.name} · {r.authReminder}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      {manageAuth && auth.error && (
        <p className="notice danger" role="alert">
          {auth.error}{" "}
          <button className="ghost-button" onClick={() => refresh(reload + 1)}>
            重试
          </button>
        </p>
      )}
      {manageAuth && auth.data && !authTab && (
        <AuthOverview rows={auth.data.rows} tasks={pending} history={history} />
      )}
      {error ? (
        <p className="notice danger" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p role="status">正在读取店铺档案…</p>
      ) : authTab ? (
        auth.data ? (
          <Suspense fallback={<p>正在加载授权管理…</p>}>
            <ShopAuthPage
              key={JSON.stringify(view)}
              data={auth.data}
              shops={rows}
              view={view}
              update={auth.update}
            />
          </Suspense>
        ) : (
          !auth.error && <p role="status">正在读取平台授权…</p>
        )
      ) : inbox ? (
        <Suspense fallback={<p>正在加载…</p>}>
          <ShopGovernance
            key={JSON.stringify(view)}
            history={history}
            mapping={view.tab === "mapping"}
            focusKey={view.key}
            changed={() => mark(true)}
          />
        </Suspense>
      ) : (
        <>
          {pending && !full && (
            <p className="sm-info">
              当前权限仅显示可见店铺的妙手关联状态。采集环境或绑定异常请联系管理员核查。
            </p>
          )}
          {!pending && (
            <section className="sc-cards">
              {counts.slice(0, 4).map(({ name: label, count }) => (
                <button
                  key={label}
                  aria-pressed={tab === label}
                  onClick={() => {
                    choose(label);
                    go(0);
                  }}
                >
                  <span>{label}</span>
                  <strong>{count}</strong>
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
                  aria-label="搜索店铺"
                  placeholder="搜索店名、编号或负责人"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    go(0);
                  }}
                />
              </label>
              {!pending && !data.external && (
                <select
                  aria-label="档案状态"
                  value={tab}
                  onChange={(e) => {
                    choose(e.target.value);
                    go(0);
                  }}
                >
                  {counts.map(({ name, count }) => (
                    <option key={name} value={name}>
                      {name}
                      {name === "当前店铺" ? "" : " (" + count + ")"}
                    </option>
                  ))}
                </select>
              )}
              {fields.map((f, n) => (
                <select
                  key={f}
                  value={filters[f] || ""}
                  aria-label={options[f]}
                  onChange={(e) => {
                    filter({ ...filters, [f]: e.target.value });
                    go(0);
                  }}
                >
                  <option value="">{options[f]}</option>
                  {choices[n].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ))}
              <button className="ghost-button" onClick={reset}>
                重置
              </button>
            </div>
            <div className="sc-grid">
              <table>
                <thead>
                  <tr>
                    <th>店铺 / 编号</th>
                    <th>平台 / 国家</th>
                    <th>项目组{!data.external && " / 负责人"}</th>
                    {!data.external && <th>妙手关联</th>}
                    {full && <th>紫鸟关联</th>}
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {result.slice(index * 20, index * 20 + 20).map((row) => (
                    <tr key={row.id} onClick={() => select(row)}>
                      <td>
                        <div className="sc-name">
                          <Store size={18} />
                          <div>
                            <b>{row.name}</b>
                            <small>{row.code}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        {row.platform || "—"}
                        <small>{row.country || "—"}</small>
                        {row.authReminder && <small data-tone="warning">{row.authReminder}</small>}
                        {byShop.has(row.code) && (
                          <a
                            className="sa-link"
                            data-tone={byShop.get(row.code)?.tone}
                            href={authUrl + "&key=" + encodeURIComponent(row.code)}
                            onClick={(e) => e.stopPropagation()}
                          >
                            授权 · {byShop.get(row.code)?.label}
                          </a>
                        )}
                      </td>
                      <td>
                        {row.project || "—"}
                        {!data.external && <small>{row.owner || "—"}</small>}
                      </td>
                      {!data.external && (
                        <td>
                          <span className={"sc-tag " + (linked(row) ? "linked" : check(row) ? "check" : "")}>
                            {statuses[row.status]}
                          </span>
                        </td>
                      )}
                      {full && (
                        <td>
                          {row.collector ? (
                            <>
                              已核验 · {row.collector.count} 个环境
                              <small>{new Date(row.collector.verifiedAt).toLocaleDateString("zh-CN")}</small>
                            </>
                          ) : (
                            "暂无核验记录"
                          )}
                        </td>
                      )}
                      <td>
                        <button aria-label={"查看档案 " + row.name} className="sc-open">
                          详情
                          <ChevronRight size={14} />
                        </button>
                        {full && check(row) && (
                          <a
                            className="sm-link"
                            onClick={(e) => e.stopPropagation()}
                            href={"#shop-center?tab=tasks&key=" + encodeURIComponent(row.key)}
                          >
                            处理
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!result.length && (
              <p className="sc-empty">{rows.length ? "没有符合筛选条件的档案" : "当前范围内暂无店铺档案"}</p>
            )}
            <footer>
              <span>共 {result.length} 份档案</span>
              <button className="ghost-button" disabled={!index} onClick={() => go(index - 1)}>
                上一页
              </button>
              {index + 1} / {pages}
              <button className="ghost-button" disabled={index + 1 >= pages} onClick={() => go(index + 1)}>
                下一页
              </button>
            </footer>
          </section>
        </>
      )}
      {selected && <Detail row={selected} close={() => select(undefined)} />}
    </main>
  );
}
