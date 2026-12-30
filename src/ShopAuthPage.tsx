import { useEffect, useRef, useState } from "react";
import { ChevronDown, History, Plus, Search, ShieldCheck, Upload } from "lucide-react";
import type { ShopIdentity } from "./api";
import { shopAuth, type AuthRow, type AuthList } from "./shop-auth-api";
import { authState, authUrl, expiring, needsAttention, platformLabel, unknownExpiry } from "./ShopAuthOverview";
import ShopAuthDialog, { type Editor } from "./ShopAuthDialog";

type Props = {
  data: AuthList;
  view: { key: string; filter: string };
  shops: ShopIdentity[];
  update: (data: AuthList) => void;
};

const filters: [string, string, (row: AuthRow) => boolean][] = [
  ["", "全部", () => true],
  ["attention", "待处理", needsAttention],
  ["expired", "已过期", (r) => r.status === "active" && r.daysLeft !== null && r.daysLeft <= 0],
  ["expiring", "30 天内到期", expiring],
  ["unknown", "期限未知", unknownExpiry],
  ["registered", "仅登记", (r) => r.status === "registered"],
  ["off", "停用 / 撤销", (r) => ["paused", "revoked"].includes(r.status)],
];

function when(iso: string) {
  return iso ? new Date(iso).toLocaleString("zh-CN", { hour12: false }) : "—";
}
function sellerLabel(row: AuthRow) {
  if (row.status !== "active") return authState(row).label;
  if (row.error) return "验证失败";
  if (!row.checkedAt) return "待验证";
  if (row.daysLeft === null) return "期限未知";
  if (row.daysLeft === 1) return "24 小时内到期";
  return row.daysLeft > 0 ? `剩余 ${row.daysLeft} 天` : "已过期";
}

function AuthDetails({ row }: { row: AuthRow }) {
  return (
    <details className="sa-details">
      <summary>
        验证详情 <ChevronDown size={13} />
      </summary>
      <small>卖家上次通过 · {when(row.checkedAt)}</small>
      {row.tokenType && <small>WB 令牌 · {{ personal: "个人", service: "服务", basic: "基础" }[row.tokenType]}</small>}
      {row.legacyId && <small>引用 Ozon 订单的履约连接</small>}
      <small>已识别权限 · {row.capabilities.join("、") || "未获取"}</small>
      {row.adClientId && (
        <>
          <small>广告 Client ID · {row.adClientId}</small>
          <small>广告上次通过 · {when(row.adCheckedAt)}</small>
          <small>仅验证短期令牌签发，广告密钥有效期未知。</small>
        </>
      )}
    </details>
  );
}

function priority(row: AuthRow) {
  return ["danger", "warning", "good", "quiet"].indexOf(authState(row).tone);
}

const changeLabel = {
  unlink: "解除档案关联",
  removeAd: "撤销广告授权",
  pause: "停用",
  resume: "恢复并验证",
  revoke: "撤销授权",
};
type Change = keyof typeof changeLabel;
const limit = 50;
const pageSize = limit;
export default function ShopAuthPage({ data, view, shops, update }: Props) {
  const history = view.filter === "history";
  const [filter, setFilter] = useState(view.filter);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("");
  const [page, setPage] = useState(0);
  const [editor, edit] = useState<Editor>();
  const [notice, say] = useState("");
  const [error, fail] = useState("");
  const [busy, working] = useState(false);
  const [selected, choose] = useState(new Set<string>());
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const keyword = query.toLowerCase().trim();
  const matches = (fields: string[]) => fields.join(" ").toLowerCase().includes(keyword);
  const rows = data.rows.filter(
    (row) =>
      (!view.key || row.shopCode === view.key) &&
      (!platform || platform === row.platform) &&
      matches([row.code, row.name, row.shopCode, row.sellerId, row.sellerName, row.adClientId, row.platform]),
  );
  const events = data.events.filter(
    (event) =>
      (!platform || platform === event.platform) && matches([event.actor, event.action, event.platform, event.code]),
  );
  const filtered = rows
    .filter((filters.find(([id]) => id === filter) || filters[0])[2])
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) ||
        a.code.localeCompare(b.code),
    );
  const count = history ? events.length : filtered.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const index = Math.min(page, pages - 1),
    start = index * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  const eligible = visible.filter((r) => r.status === "active");
  const checked = eligible.filter((r) => selected.has(r.id));
  function reset() {
    setPage(0);
    choose(new Set());
  }
  async function change(row: AuthRow, action: Change) {
    const scope =
      action === "unlink"
        ? "只解除本页授权与 " + row.shopCode + " 的关联，负责人将不再收到这条提醒。原店铺归属、妙手和履约绑定不变。"
        : action === "removeAd"
          ? "仅删除此处保存的广告凭据，卖家授权不变。"
          : action === "revoke"
            ? "本中台将移除该授权的凭据或引用，保留记录。重新接入需再次授权。平台密钥及原 Ozon 履约连接不受影响。"
            : action === "pause"
              ? "仅停用此处的授权，保留凭据。原 Ozon 履约不受影响。"
              : "将重新核验平台身份。";
    if (!window.confirm(`确认${changeLabel[action]}「${row.code}」？\n${scope}`)) return;
    fail("");
    say("");
    working(true);
    try {
      const fresh = await shopAuth.change(row, action);
      if (!live.current) return;
      update(fresh);
      choose(new Set());
      const result = fresh.rows.find((r) => r.id === row.id);
      if (action === "resume" && (result?.error || result?.adError)) fail(result.error || result.adError);
      else say(`${row.code} · 已${changeLabel[action]}`);
    } catch (e) {
      fail(e instanceof Error ? e.message : "操作失败，请刷新后重试");
    } finally {
      working(false);
    }
  }
  async function verify(batch: AuthRow[]) {
    if (!batch.length || batch.length > limit || busy) return;
    working(true);
    fail("");
    const issues: string[] = [];
    try {
      for (const row of batch) {
        if (!live.current) return;
        say(`正在验证 ${row.code} · ${batch.indexOf(row) + 1} / ${batch.length}`);
        try {
          const fresh = await shopAuth.change(row, "verify");
          if (!live.current) return;
          update(fresh);
          const result = fresh.rows.find((r) => r.id === row.id);
          if (!result || result.error || result.adError) issues.push(row.code);
        } catch (e) {
          issues.push(row.code);
          if (e instanceof Error) fail(e.message);
        }
      }
      choose(new Set());
      say(
        `已检查 ${batch.length} 家，验证通过 ${batch.length - issues.length} 家${issues.length ? "，未通过 · " + issues.join("、") : ""}`,
      );
    } finally {
      working(false);
    }
  }

  return (
    <section className="sa-page">
      <div className="sa-row">
        <div className="sa-title">
          <h2>{history ? "授权变更记录" : "Ozon / WB 店铺授权"}</h2>
          {history ? (
            <small>显示最近 500 条授权操作。</small>
          ) : (
            <small>仅核验平台身份和权限，不拉取报表，不处理订单。</small>
          )}
        </div>
        {history ? (
          <a href={authUrl} className="ghost-button">
            返回授权管理
          </a>
        ) : (
          <>
            <a className="sa-more" href={authUrl + "&filter=history"}>
              <History size={15} />
              变更记录
            </a>
            <button className="ghost-button" disabled={busy} onClick={() => edit({ type: "bulk" })}>
              <Upload size={15} />
              批量导入
            </button>
            <button className="sa-primary" disabled={busy} onClick={() => edit({ type: "single" })}>
              <Plus size={16} />
              新增授权
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="notice danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="sm-info">
          {notice}
        </p>
      )}
      <div className="panel sc-list">
        <div className="sc-tools">
          <label>
            <Search size={15} />
            <input
              type="search"
              placeholder={history ? "搜索编号、操作人或动作" : "搜索店名、编号、卖家 ID 或广告 ID"}
              aria-label={history ? "搜索授权记录" : "搜索店铺授权"}
              value={query}
              disabled={busy}
              onChange={(e) => {
                setQuery(e.target.value);
                reset();
              }}
            />
          </label>
          <select
            aria-label="授权平台"
            disabled={busy}
            value={platform}
            onChange={(e) => {
              setPlatform(e.target.value);
              reset();
            }}
          >
            <option value="">全部平台</option>
            <option value="ozon">Ozon</option>
            <option value="wb">WB</option>
          </select>
          {view.key && (
            <a href={authUrl} className="sa-more">
              {view.key} · 清除定位
            </a>
          )}
          {!history && (
            <button className="ghost-button" disabled={!checked.length || busy} onClick={() => void verify(checked)}>
              <ShieldCheck size={15} />
              验证所选{checked.length ? `（${checked.length}）` : ""}
            </button>
          )}
        </div>
        {!history && (
          <div className="sa-filters">
            {filters.map(([id, label, test]) => (
              <button
                key={id}
                disabled={busy}
                aria-pressed={id === filter}
                onClick={() => {
                  setFilter(id);
                  reset();
                }}
              >
                {label} <b>{rows.filter(test).length}</b>
              </button>
            ))}
          </div>
        )}
        {history ? (
          <div className="sa-table">
            <table>
              <thead>
                <tr>
                  <th>时间（本地）</th>
                  <th>店铺编号</th>
                  <th>操作</th>
                  <th>操作人</th>
                </tr>
              </thead>
              <tbody>
                {events.slice(start, start + pageSize).map((e, i) => (
                  <tr key={i}>
                    <td>{when(e.at)}</td>
                    <td>
                      {platformLabel[e.platform]} · {e.code}
                    </td>
                    <td>{e.action}</td>
                    <td>{e.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="sa-table sa-list">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="选择本页可验证店铺"
                      checked={!!eligible.length && checked.length === eligible.length}
                      disabled={!eligible.length || busy}
                      ref={(el) => {
                        if (el) el.indeterminate = !!checked.length && checked.length !== eligible.length;
                      }}
                      onChange={(e) => choose(new Set(e.target.checked ? eligible.map((r) => r.id) : []))}
                    />
                  </th>
                  <th>店铺 / 卖家 ID</th>
                  <th>卖家授权</th>
                  <th>Ozon 广告</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const status = authState(row);
                  const active = row.status === "active";
                  return (
                    <tr key={row.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"选择 " + row.code}
                          disabled={!active || busy}
                          checked={selected.has(row.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(row.id);
                            else next.delete(row.id);
                            choose(next);
                          }}
                        />
                      </td>
                      <td>
                        <b className={"sa-platform " + row.platform}>{platformLabel[row.platform]}</b> <b>{row.code}</b>
                        <small>
                          {[...new Set([row.name, row.sellerName])].filter((n) => n && n !== row.code).join(" · ")}
                        </small>
                        <small>
                          {row.sellerId ? "ID " + row.sellerId : "未验证身份"} · {row.shopCode || "未关联档案"}
                        </small>
                      </td>
                      <td data-label="卖家">
                        <span
                          className="sa-tag"
                          data-tone={
                            row.adError && !row.error && active ? (expiring(row) ? "warning" : "quiet") : status.tone
                          }
                        >
                          {sellerLabel(row)}
                        </span>
                        {active && row.expiresAt && <small>到期 {when(row.expiresAt)}</small>}
                        {active && row.error && <small data-tone="danger">{row.error}</small>}
                        {active && row.warning && <small data-tone="warning">{row.warning}</small>}
                        {active && <AuthDetails row={row} />}
                      </td>
                      <td data-label="广告">
                        {row.platform !== "ozon" ? (
                          "不适用"
                        ) : !row.adClientId ? (
                          "未配置"
                        ) : !active ? (
                          status.label
                        ) : row.adError ? (
                          <small data-tone="danger">验证失败 · {row.adError}</small>
                        ) : row.adCheckedAt ? (
                          <>
                            <span data-tone="good">可签发令牌</span>
                            <small>归属已人工确认</small>
                          </>
                        ) : (
                          "待验证"
                        )}
                      </td>
                      <td>
                        <div className="sa-actions">
                          <button disabled={busy} onClick={() => edit({ type: "single", row })}>
                            {row.status === "revoked" ? "重新授权" : "配置授权"}
                          </button>
                          {active && (
                            <button disabled={busy} onClick={() => void verify([row])}>
                              验证
                            </button>
                          )}
                          {(active || row.status === "paused") && (
                            <>
                              <button disabled={busy} onClick={() => void change(row, active ? "pause" : "resume")}>
                                {active ? "停用" : "恢复"}
                              </button>
                            </>
                          )}
                          {(row.shopCode || active || row.status === "paused") && (
                            <details className="sa-extra">
                              <summary>更多</summary>
                              {row.shopCode && (
                                <button disabled={busy} onClick={() => void change(row, "unlink")}>
                                  解除档案关联
                                </button>
                              )}
                              {row.adClientId && (
                                <button disabled={busy} onClick={() => void change(row, "removeAd")}>
                                  撤销广告授权
                                </button>
                              )}
                              {(active || row.status === "paused") && (
                                <button disabled={busy} data-tone="danger" onClick={() => void change(row, "revoke")}>
                                  撤销整店授权
                                </button>
                              )}
                            </details>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!count && (
          <div className="sc-empty">
            {history
              ? "暂无匹配的授权变更记录"
              : data.rows.length
                ? "没有符合当前条件的店铺"
                : "还没有平台授权。新增授权时，也可以先登记店铺编号，稍后再配置密钥。"}
          </div>
        )}
        <footer>
          <span>共 {count} 条</span>
          <button className="ghost-button" disabled={!index || busy} onClick={() => setPage(index - 1)}>
            上一页
          </button>
          {index + 1} / {pages}
          <button className="ghost-button" disabled={index + 1 >= pages || busy} onClick={() => setPage(index + 1)}>
            下一页
          </button>
        </footer>
      </div>
      {editor && (
        <ShopAuthDialog
          editor={editor}
          shops={shops}
          data={data}
          close={() => edit(undefined)}
          save={(fresh) => {
            update(fresh);
            edit(undefined);
            fail("");
            say("已保存，可在变更记录中核对。");
            reset();
            setQuery("");
            setPlatform("");
            setFilter("");
          }}
        />
      )}
    </section>
  );
}
