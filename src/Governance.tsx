import React, { useState, useEffect } from "react";
import { governanceReport, handleRisk, type RiskItem, type GovernanceReport } from "./api";
const time = (at: string) => new Date(at).toLocaleString("zh-CN", { hour12: false });

export function RiskDecision({ item, refresh }: { item: RiskItem; refresh: () => void }) {
  const [status, choose] = useState("");
  const [note, edit] = useState("");
  const [checked, mark] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  if (!item.key) return null;
  const options =
    item.kind === "到期"
      ? ["已复核", "待整改"]
      : item.kind === "交接"
        ? ["交接完成", "待整改"]
        : ["已核实", "合理授权", "待整改"];
  async function save() {
    if (busy) return;
    wait(true);
    try {
      await handleRisk(item, status, note, checked);
      refresh();
    } catch (e) {
      report(e instanceof Error ? e.message : "提交失败");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {item.last && (
        <p>
          <strong>{item.status}</strong>　{item.last.actor} · {time(item.last.at)}　{item.last.note}
        </p>
      )}
      {item.canHandle ? (
        <details className="risk-decision">
          <summary>
            {item.checks ? "交接清单" : item.kind === "到期" ? "敏感权限复核" : "记录处理结论"}
          </summary>
          <p>仅记录核查结果。权限变更、撤销或交接操作须在原管理页面执行。</p>
          {item.checks?.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                disabled={busy}
                checked={checked.includes(c)}
                onChange={(e) => mark(e.target.checked ? [...checked, c] : checked.filter((k) => k !== c))}
              />
              {c}
            </label>
          ))}
          <select
            aria-label="处理结论"
            disabled={busy}
            value={status}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">请选择处理结论</option>
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <textarea
            aria-label="核查意见"
            placeholder="填写核查依据或整改要求，最多 300 字"
            maxLength={300}
            disabled={busy}
            value={note}
            onChange={(e) => edit(e.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          <button
            className="primary"
            disabled={
              !status ||
              !note.trim() ||
              busy ||
              (status === "交接完成" && checked.length !== item.checks?.length)
            }
            onClick={save}
          >
            保存核查记录
          </button>
        </details>
      ) : (
        <p>请由申请人和受益人以外的用户管理员复核。</p>
      )}
    </>
  );
}

export function GovernanceList({ view, revision }: { view: "audit" | "assessment"; revision: number }) {
  const [data, set] = useState<GovernanceReport>();
  const [query, search] = useState("");
  const [filter, choose] = useState("");
  const [page, go] = useState(0);
  const [error, report] = useState("");
  const audit = view === "audit";
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    report("");
    go(0);
    governanceReport(view, c.signal)
      .then((v) => {
        if (!c.signal.aborted) set(v);
      })
      .catch((e) => {
        if (!c.signal.aborted) report(e.message || "加载失败");
      });
    return () => c.abort();
  }, [view, revision]);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">正在读取…</p>;
  const term = query.trim().toLowerCase();
  const list = data.entries.filter(
    (r) =>
      (!filter || filter === (audit ? r.source : r.action)) &&
      (!term ||
        [r.action, r.actor, r.target, r.detail, ...(r.keys || [])].some((s) =>
          s?.toLowerCase().includes(term),
        )),
  );
  const groups = [...new Set(data.entries.map((r) => (audit ? r.source : r.action)))];
  return (
    <>
      {audit ? (
        <p>
          汇总现存操作日志、模板版本、组织变动、项目申请和治理记录。同一操作可能有多个来源，早期记录可能缺少具体差异。
        </p>
      ) : (
        <>
          <div className="risk-inbox">
            <b>启用直营账号 {data.people}</b> <span>显式店铺 {data.shops}</span>
            <span>涉及账号与店铺组合 {data.compared}</span>
            <span>一致 {data.same}</span>
            <strong>需核对 {Number(data.compared) - Number(data.same)}</strong>
          </div>
          <p>
            按账号与店铺对照现有日报配置和有效试算，合并同一账号下结果相同的店铺。双方都没有权限的组合不计入。无试算覆盖不代表收权。未校验订单推断、国家、仓库或
            SKU 行级限制。
          </p>
        </>
      )}
      <input
        type="search"
        placeholder={audit ? "搜索操作人、对象或变更内容" : "搜索账号、店铺或动作"}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          go(0);
        }}
      />
      <div className="risk-filters">
        {["", ...groups].map((k) => (
          <button
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              choose(k);
              go(0);
            }}
          >
            {k || "全部"}
          </button>
        ))}
      </div>
      <p>
        共 {list.length} {audit ? "条记录" : "组结果"}
      </p>
      {list.slice(page * 15, page * 15 + 15).map((r, i) => (
        <article className="risk-line" key={[filter, query, page, i].join("-")}>
          <span>{audit ? r.source : r.action}</span>
          <div>
            <strong>
              {audit ? r.action + " · " : ""}
              {r.target}
            </strong>
            <p>
              {r.actor}　{r.at && time(r.at)}
            </p>
            <p>{r.detail}</p>
            {r.keys && (
              <details>
                <summary>查看 {r.keys.length} 家店铺</summary>
                {r.keys.join("、")}
              </details>
            )}
          </div>
        </article>
      ))}
      {list.length > 15 && (
        <div className="org-actions">
          <button disabled={!page} onClick={() => go(page - 1)}>
            上一页
          </button>{" "}
          {page + 1} / {Math.ceil(list.length / 15)}{" "}
          <button disabled={(page + 1) * 15 >= list.length} onClick={() => go(page + 1)}>
            下一页
          </button>
        </div>
      )}
    </>
  );
}
