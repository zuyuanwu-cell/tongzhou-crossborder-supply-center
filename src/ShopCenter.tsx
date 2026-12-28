import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Copy, RefreshCw, Search, Store, X } from "lucide-react";
import { fetchShopIdentities, type ShopIdentity } from "./api";
import "./shop-center.css";
import { ShopSafety } from "./ShopSafety";
import { ShopObservationPage } from "./ShopObservation";
import { ShopGovernance } from "./ShopGovernance";

const statuses = {
  manual: "人工绑定",
  auto: "自动匹配",
  excluded: "明确不关联",
  stale: "绑定已失效",
  pending: "未匹配",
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
          <b>店铺身份档案</b>
          <button aria-label="关闭档案" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <h2 id="sc-title">{row.name}</h2>
        <p>{[row.platform, row.country].filter(Boolean).join(" · ")}</p>
        <h3>身份与历史 Key 对照</h3>
        <dl>
          {identity("店铺编号", row.code)}
          {identity("永久 ID", row.id)}
          {identity("原店铺 Key", row.key)}
          {pair("档案来源", row.sources.join(" · ") || "历史留存")}
          {pair("其他名称", row.names.filter((n) => n !== row.name).join("、"))}
        </dl>
        <small role="status">{message}</small>
        {row.status === "history" && (
          <p>当前订单目录没有这个 Key。档案保留原始对应关系，尚未与其他店铺合并。</p>
        )}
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
              {pair("目录店铺 ID", row.erpId)}
              {row.manualId !== undefined && pair("人工设置", row.manualId || "明确不关联")}
            </dl>
            {row.status === "stale" && <p>原人工绑定已失效。若有自动匹配结果，请在店铺归属中核对。</p>}
          </>
        )}
      </article>
    </dialog>
  );
}

export function ShopCenter() {
  const [safety,setSafety]=useState(false);
  const [observe,setObserve]=useState(false);
  const [govern, setGovern] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchShopIdentities>>>();
  const [reload, refresh] = useState(0);
  const [error, setError] = useState("");
  const [query, search] = useState("");
  const [tab, choose] = useState("全部档案");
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
  if (safety && data?.showHistory) return <ShopSafety back={()=>setSafety(false)} />;
  if (observe && data?.showHistory) return <ShopObservationPage back={()=>setObserve(false)} />;
  if (govern && data?.showHistory)
    return <ShopGovernance back={() => { setGovern(false); refresh(reload + 1); }} />;
  const rows = data?.rows || [];
  const categories: [string, (s: ShopIdentity) => boolean][] = [["全部档案", () => true]];
  if (!data?.external)
    categories.push(
      ["妙手已关联", linked],
      ["待核对", check],
      ["明确不关联", (s) => s.status === "excluded"],
    );
  if (data?.showHistory) categories.push(["仅历史记录", (s) => s.status === "history"]);
  const fields = ["country", "platform", "project"] as const;
  const options = { country: "全部国家", platform: "全部平台", project: "全部项目组" };
  const reset = () => {
    filter({});
    search("");
    choose("全部档案");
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
  const result = matches.filter((categories.find(([label]) => label === tab) || categories[0])[1]);
  const pages = Math.max(1, Math.ceil(result.length / 20));
  const index = Math.min(page, pages - 1);
  return (
    <main className="sc-page">
      <header>
        <div>
          <b>统一店铺档案</b>
          <p>按现有权限展示店铺。每个原始 Key 对应独立编号，同名店铺分别保留。</p>
        </div>
        <div>
          {data?.showHistory && <button className="ghost-button" onClick={()=>setSafety(true)}>安全控制中心</button>}
          {data?.showHistory && <button className="ghost-button" onClick={()=>setObserve(true)}>自动化观察</button>}
          {data?.showHistory && <button className="ghost-button" onClick={() => setGovern(true)}>关联治理</button>}
          <a href="#performance?tab=shops" className="ghost-button">
            店铺归属 <ArrowUpRight size={15} />
          </a>
          <button
            className="ghost-button"
            onClick={() => {
              reset();
              refresh(reload + 1);
            }}
            disabled={!data && !error}
          >
            <RefreshCw size={15} />
            刷新
          </button>
        </div>
      </header>
      {error ? (
        <p className="notice danger" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p role="status">正在读取店铺档案…</p>
      ) : (
        <>
          <section className="sc-cards">
            {categories.map(([label, predicate]) => (
              <button
                key={label}
                aria-pressed={tab === label}
                onClick={() => {
                  choose(label);
                  go(0);
                }}
              >
                <span>{label}</span>
                <strong>{matches.filter(predicate).length}</strong>
              </button>
            ))}
          </section>
          <section className="panel sc-list">
            <div className="sc-tools">
              <label>
                <Search size={16} />
                <input
                  type="search"
                  aria-label="搜索店铺"
                  placeholder="搜索名称、编号、负责人或旧 Key"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    go(0);
                  }}
                />
              </label>
              {fields.map((f) => (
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
                  {[...new Set(rows.map((row) => row[f]).filter(Boolean))].sort().map((v) => (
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
                    <th>原店铺 Key</th>
                    <th>档案</th>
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
                      <td>
                        <code title={row.key}>{row.key}</code>
                      </td>
                      <td>
                        <button aria-label={"查看档案 " + row.name} className="sc-open">
                          查看
                          <ChevronRight size={14} />
                        </button>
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
