import { useState, useRef, useEffect, type Dispatch, type SetStateAction } from "react";
import {
  ArrowUpRight,
  ClipboardPlus,
  PackagePlus,
  Search,
  Star,
  Clock3,
  RefreshCw,
  ChevronRight,
  Home,
  type LucideIcon,
} from "lucide-react";
import { type AuthUser, homeCounts, fetchPartnerReminders, requestJson } from "./api";
import "./launchpad.css";
import { useI18n } from "./i18n";
type Entry = { hash: string; name: string; old: string; group: string; icon: LucideIcon };
type Props = { user: AuthUser; items: Entry[] };
const forms = [
  {
    hash: "#after-sales?module=after_sales&view=create",
    permission: "after_sales_report",
    name: "提交售后单",
    old: "运营填报 补发 售后订单",
    icon: ClipboardPlus,
  },
  {
    hash: "#after-sales?module=tickets&view=create",
    permission: "warehouse_ticket_report",
    name: "提交仓库工单",
    old: "催单 入库 库存异常",
    icon: PackagePlus,
  },
];
const aliases: Record<string, string> = {
  "#movement": "缺货 滞销 库存预警 断货 安全库存 库存风险",
  "#shop-center": "店铺关联 店铺绑定 新店 店铺改名 紫鸟 妙手 店铺匹配 Ozon WB Wildberries 平台授权 到期提醒",
  "#stockup": "申请备货 新建备货单 补货",
  "#stockup-recommendations": "补货建议 补货计划",
  "#collectors": "采集异常 采集节点 补采",
  "#users?tab=roles": "角色管理 角色权限",
  "#users?tab=org": "项目组 部门 负责人",
  "#users?tab=inspect": "查权限 权限管理",
  "#api-access": "MCP API AI连接 密钥",
  "#performance": "经营分析 货盘经营贡献",
  "#performance?tab=quality": "数据校验 数据核对",
  "#inventory": "同步",
  "#movement-analysis": "动销分析 销量走势",
  "#domestic-inventory": "仓库收货 调拨 盘点 入库 出库",
  "#after-sales": "售后 工单 退件",
  "#stockup-logistics": "到仓 签收 物流 收货",
  "#quick-nav": "外链 导航 网址",
  "#products": "商品 SKU 货号",
  "#warehouses": "WMS 仓库授权",
  "#performance?tab=daily": "销售日报 昨日销售 日报",
  "#users?tab=partners": "分销商 合作方 到期 冻结 仓库账号",
};
export function destinations(base: Entry[], user: AuthUser) {
  const tabs: Record<string, string[][]> = {
    "#performance": [
      ["daily", "店铺日报"],
      ["shops", "店铺归属"],
      ["quality", "数据校对中心"],
    ],
    "#users": [
      ["roles", "角色模板"],
      ["org", "组织架构"],
      ["inspect", "权限查询"],
      ["projects", "项目权限"],
      ["partners", "外部组织"],
      ["risks", "权限风险中心"],
      ["directory", "简道云成员"],
    ],
  };
  return unique(
    base.flatMap((item) => [
      item,
      ...(item.hash === "#after-sales"
        ? forms
            .filter((form) => user.permissions.includes(form.permission))
            .map((form) => ({ ...item, ...form }))
        : []),
      ...(tabs[item.hash] || [])
        .filter(
          ([key]) =>
            key !== "daily" ||
            (user.permissions.includes("performance_revenue") &&
              !base.some((entry) => entry.name === "店铺日报" || entry.hash === "#performance?tab=daily")),
        )
        .map(([key, name]) => ({ ...item, hash: item.hash + "?tab=" + key, name, old: name })),
    ]),
  );
}
export function useRouteTab<T extends string>(path: string, allowed: T[], set: Dispatch<SetStateAction<T>>) {
  const list = allowed.join("|");
  useEffect(() => {
    function sync(event?: Event) {
      const [route, query] = location.hash.split("?");
      if (route !== path) return;
      const tab = new URLSearchParams(query).get("tab") as T;
      if (allowed.includes(tab)) set(tab);
      else if (tab || event) set(allowed[0]);
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("tz-open-route", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("tz-open-route", sync);
    };
  }, [path, list, set]);
}
function read(u: AuthUser, key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem("tz.menu.v1." + u.id + "." + key) || "[]");
    return u.id && Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function save(u: AuthUser, key: string, value: string[]) {
  if (!u.id) return;
  try {
    localStorage.setItem("tz.menu.v1." + u.id + "." + key, JSON.stringify(value));
    window.dispatchEvent(new Event("tz-prefs"));
  } catch {}
}
export function remember(u: AuthUser, url: string) {
  if (url !== "#home") save(u, "recent", [url, ...read(u, "recent").filter((h) => h !== url)].slice(0, 6));
}
export function landing<T extends { hash: string }>(u: AuthUser, items: T[]) {
  const start = read(u, "start")[0];
  return items.find((i) => i.hash === start) || items[0];
}
function usePrefs({ user, items }: Props) {
  const [, tick] = useState(0);
  useEffect(() => {
    const update = () => tick((x) => x + 1);
    window.addEventListener("tz-prefs", update);
    return () => window.removeEventListener("tz-prefs", update);
  }, []);
  const entries = (key: string) =>
    [...new Set(read(user, key))].flatMap((h) => items.filter((i) => i.hash === h));
  const stars = entries("stars"),
    recent = entries("recent");
  function pin(i: Entry) {
    const marked = stars.includes(i);
    return (
      <button
        className={"lp-pin " + (marked ? "marked" : "")}
        aria-label={(marked ? "取消收藏" : "收藏") + i.name}
        aria-pressed={marked}
        onClick={() =>
          save(
            user,
            "stars",
            marked ? read(user, "stars").filter((h) => h !== i.hash) : [i.hash, ...read(user, "stars")],
          )
        }
      >
        <Star size={16} fill={marked ? "currentColor" : "none"} />
      </button>
    );
  }
  return { stars, recent, pin };
}
function unique(items: Entry[]) {
  return Array.from(new Map(items.map((i) => [i.hash, i])).values());
}
function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().trim();
}
function matchScore(i: Entry, needle: string, translate: (s: string) => string) {
  const names = [i.name, translate(i.name)].map(normalize);
  const terms = [...names, normalize(i.old), normalize(aliases[i.hash] || "")];
  const group = normalize(i.group + " " + translate(i.group));
  const tokens = needle.split(/\s+/);
  if (names.includes(needle)) return 0;
  if (names.some((n) => n.includes(needle))) return 1;
  if (tokens.every((token) => names.some((n) => n.includes(token)))) return 2;
  if (tokens.every((token) => terms.some((term) => term.includes(token)))) return 3;
  return tokens.every((token) => group.includes(token) || terms.some((term) => term.includes(token)))
    ? 4
    : Infinity;
}
export function MenuFinder({ items, user, onPick }: Props & { onPick: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    field = useRef<HTMLInputElement>(null);
  const [q, query] = useState(""),
    [index, select] = useState(0);
  const { stars, recent, pin } = usePrefs({ items, user });
  const [shown, setShown] = useState(false);
  const [all, setAll] = useState(false);
  function open() {
    setAll(false);
    query("");
    select(0);
    setShown(true);
  }
  useEffect(() => {
    if (!shown) return;
    dialog.current?.showModal();
    field.current?.focus();
  }, [shown]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const { t } = useI18n();
  const needle = normalize(q);
  const candidates = shown
    ? unique([...stars, ...recent, ...roleLinks({ items, user }).preferred, ...items])
    : [];
  const results = needle
    ? candidates
        .map((i) => ({ i, score: matchScore(i, needle, t) }))
        .filter((x) => Number.isFinite(x.score))
        .sort((a, b) => a.score - b.score)
        .map((x) => x.i)
    : all
      ? candidates
      : candidates.slice(0, 8);
  function go(i: Entry) {
    dialog.current?.close();
    onPick();
    location.hash = i.hash;
    window.dispatchEvent(new Event("tz-open-route"));
  }
  useEffect(() => {
    dialog.current?.querySelector(".chosen")?.scrollIntoView({ block: "nearest" });
  }, [index, q, all]);
  return (
    <>
      <button className="lp-trigger" onClick={open} aria-label="搜索功能">
        <Search size={16} />
        <span>找功能</span>
        <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
      </button>
      {shown && (
        <dialog
          onClose={() => setShown(false)}
          className="lp-dialog"
          ref={dialog}
          aria-label="搜索功能"
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div className="lp-find">
            <Search size={20} />
            <input
              ref={field}
              aria-label="功能关键词"
              placeholder="搜索菜单、旧名称或任务，如「收货」"
              value={q}
              onChange={(e) => {
                query(e.target.value);
                select(0);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || !results.length) return;
                if (e.key === "Enter") go(results[index] || results[0]);
                if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  select((index + (e.key === "ArrowUp" ? -1 : 1) + results.length) % results.length);
                }
              }}
            />
            <button onClick={() => dialog.current?.close()}>关闭</button>
          </div>
          <div className="lp-result-title">
            <span>{needle ? `匹配 ${results.length} 项` : all ? "全部功能" : "常用与最近访问"}</span>
            {!needle && candidates.length > 8 && (
              <button
                onClick={() => {
                  setAll(!all);
                  select(0);
                  field.current?.focus();
                }}
              >
                {all ? "返回常用" : `全部功能（${candidates.length}）`}
              </button>
            )}
          </div>
          <div className="lp-list">
            {results.map((i, j) => (
              <div key={i.hash} className={j === index ? "chosen" : ""}>
                <button onClick={() => go(i)}>
                  <i.icon size={17} />
                  {i.name}
                  <small>{i.group}</small>
                </button>
                {pin(i)}
              </div>
            ))}
            {!results.length && <p>没有匹配的可用功能，请换个关键词或联系管理员。</p>}
          </div>
          <div className="lp-help">↑ ↓ 选择　 Enter 打开　 Esc 关闭　 ☆ 收藏到工作台</div>
        </dialog>
      )}
    </>
  );
}
const daily = "#performance?tab=daily",
  partner = "#users?tab=partners";
const profiles: Record<string, string[]> = {
  运营: [
    daily,
    "#order-analysis",
    "#shop-center",
    "#movement",
    "#after-sales",
    "#products",
    "#performance?tab=quality",
  ],
  仓库: ["#stockup-logistics", "#domestic-inventory", "#after-sales", "#stockup", "#products"],
  分销: ["#products", "#assets", "#qualifications", "#warehouse-info", "#qualification-coverage"],
  管理: ["#dashboard", partner, "#users?tab=risks", "#users?tab=projects", "#users", "#action-log"],
  项目经营: [
    "#performance",
    "#shop-center",
    "#performance?tab=shops",
    daily,
    "#review-center",
    "#order-analysis",
    "#dashboard",
  ],
  备货: ["#stockup-recommendations", "#stockup", "#movement", "#stockup-logistics"],
  生产跟单: ["#stockup-execution", "#production", "#container-loading", "#stockup-logistics"],
  成本: ["#stockup-cost", "#stockup-cost-report", "#inventory-value", "#performance"],
  商品: ["#product-launch", "#products", "#qualifications", "#qualification-coverage", "#assets"],
};
type Task = { label: string; hash: string; count: string };
function taskLink(t: Task) {
  return (
    <a className="lp-task" key={t.label} href={t.hash}>
      {t.label}
      <b>{t.count}</b>
      <ChevronRight size={15} />
    </a>
  );
}
function Tasks({ items, user }: Props) {
  useEffect(() => {
    const go = () => {
      if (location.hash === "#home?tab=tasks")
        document.getElementById("lp-tasks")?.scrollIntoView({ block: "start" });
    };
    const frame = requestAnimationFrame(go);
    window.addEventListener("hashchange", go);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", go);
    };
  }, []);
  const [tasks, set] = useState<Task[]>([]),
    [refresh, reload] = useState(0),
    [busy, wait] = useState(true);
  useEffect(() => {
    let live = true;
    const jobs: Promise<Task[]>[] = [];
    const has = (hash: string) => items.some((i) => i.hash === hash);
    const fail = (hash: string, label: string) => [{ hash, label, count: "读取失败" }];
    if (has("#shop-center") && !user.externalOrg && ["admin", "direct"].includes(user.role) &&
        user.id && !["system", "legacy-internal"].includes(user.id)) {
      jobs.push(
        requestJson<{ canManage: boolean; expired: number; urgent: number; week: number; month: number; failed: number }>(
          "/api/shop-authorization-reminders",
        ).then((r) => {
          const alert = (count: number, label: string, filter: string) => ({
            hash: r.canManage ? "#shop-center?tab=auth&filter=" + filter : "#shop-center",
            label: "店铺授权" + label, count: String(count),
          });
          return [
            alert(r.expired, "已过期", "expired"),
            alert(r.urgent, "将在 24 小时内到期", "expiring"),
            alert(r.week, "将在 2–7 天内到期", "expiring"),
            alert(r.month, "将在 8–30 天内到期", "expiring"),
            alert(r.failed, "需复核", "attention"),
          ].filter(task => task.count !== "0");
        }).catch(() => fail("#shop-center", "店铺授权提醒")),
      );
    }
    if (has(partner) && user.role === "admin")
      jobs.push(
        fetchPartnerReminders()
          .then((r) => [
            { hash: partner, label: "合作恢复待审核", count: String(r.pending) },
            { hash: partner, label: "合作将在 30 天内到期", count: String(r.soon) },
          ])
          .catch(() => fail(partner, "合作提醒")),
      );
    if (has("#stockup-logistics") && user.permissions.includes("stockup_receipt_confirm"))
      jobs.push(
        homeCounts
          .shipments()
          .then((r) => [
            {
              hash: "#stockup-logistics",
              label: "已发运，跟进到仓",
              count: String(r.total),
            },
          ])
          .catch(() => fail("#stockup-logistics", "到仓跟进")),
      );
    if (has("#stockup"))
      jobs.push(
        homeCounts
          .requests()
          .then(({ counts }) => [
            { hash: "#stockup", label: "备货异常", count: String(counts.exceptions) },
            { hash: "#stockup", label: "备货待受理", count: String(counts.pendingAcceptance) },
          ])
          .catch(() => fail("#stockup", "备货跟进")),
      );
    if (
      has("#after-sales") &&
      user.permissions.some((p) => ["after_sales_report", "after_sales_warehouse"].includes(p))
    )
      jobs.push(
        homeCounts
          .afterSales()
          .then((r) => [
            { hash: "#after-sales", label: "售后待仓库接单", count: String(r.summary.pendingWarehouse) },
          ])
          .catch(() => fail("#after-sales", "售后处理")),
      );
    wait(true);
    Promise.all(jobs).then((r) => {
      if (live) {
        set(r.flat().sort((a, b) => Number(a.count === "0") - Number(b.count === "0")));
        wait(false);
      }
    });
    return () => {
      live = false;
    };
  }, [refresh]);
  return (
    <section id="lp-tasks">
      <h3>
        待办与跟进
        <button aria-label="刷新待办" disabled={busy} onClick={() => reload((x) => x + 1)}>
          <RefreshCw size={15} />
        </button>
      </h3>
      {busy ? (
        <p>正在读取可见范围内的事项…</p>
      ) : tasks.length ? (
        <>
          {tasks.filter((t) => t.count !== "0").map(taskLink)}
          {tasks.some((t) => t.count === "0") && (
            <details>
              <summary>{tasks.every((t) => t.count === "0") ? "暂无待处理事项" : "查看无待办的事项"}</summary>
              {tasks.filter((t) => t.count === "0").map(taskLink)}
            </details>
          )}
        </>
      ) : (
        <p>当前账号没有已接入的跟进事项。</p>
      )}
      <small>按当前可见范围统计，点击进入对应业务页面。</small>
    </section>
  );
}
function roleLinks({ items, user }: Props) {
  const defaultView = {
    warehouse: "仓库",
    distributor: "分销",
    direct: "运营",
    admin: "管理",
    guest: "运营",
  }[user.role];
  const has = (hash: string) => items.some((i) => i.hash === hash);
  const modes = [
    defaultView,
    ...Object.keys(profiles).filter(
      (k) => !["仓库", "分销", "运营", "管理"].includes(k) && profiles[k].slice(0, 2).some(has),
    ),
  ];
  const preferredMode = read(user, "view")[0];
  const mode = modes.find((k) => k === preferredMode) || defaultView;
  const actions = items.filter((i) => forms.some((form) => form.hash === i.hash));
  const preferred = profiles[mode].flatMap((h) => items.filter((i) => i.hash === h));
  return { has, modes, mode, actions, preferred };
}
export function Launchpad({ user, items, searchProduct }: Props & { searchProduct: (s: string) => void }) {
  const { stars, recent, pin } = usePrefs({ items, user });
  const { has, modes, mode, actions, preferred } = roleLinks({ user, items });
  const links = unique([
    ...stars,
    ...(preferred.length ? preferred : items.filter((i) => i.hash !== "#home").slice(0, 6)),
  ]).filter((i) => !actions.includes(i) && i.hash !== "#home");
  const [expanded, expand] = useState(false);
  const shortcuts = expanded ? links : links.slice(0, 6);
  const history = recent.filter((i) => !actions.includes(i) && !shortcuts.includes(i));
  const [sku, input] = useState("");
  const grid = (links: Entry[]) => (
    <div className="lp-grid">
      {links.map((i) => (
        <div key={i.hash}>
          <a href={i.hash}>
            <i.icon size={20} />
            <span>
              {i.name}
              <small>{i.group}</small>
            </span>
          </a>
          {pin(i)}
        </div>
      ))}
    </div>
  );
  return (
    <main className="lp">
      <div className="lp-banner">
        <div>
          <small>同舟供应链　 /　 {user.externalOrg?.name || user.roleLabel}</small>
          <h2>
            <span>你好，</span>
            {user.displayName || user.username || user.roleLabel}
          </h2>
        </div>
        <label>
          <Home size={15} /> 登录首页
          <select value={landing(user, items)?.hash} onChange={(e) => save(user, "start", [e.target.value])}>
            {items
              .filter((i) => !i.hash.includes("?"))
              .map((i) => (
                <option key={i.hash} value={i.hash}>
                  {i.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="lp-layout">
        <div>
          <section>
            <h3>
              常用功能
              {modes.length > 1 && (
                <select
                  aria-label="角色推荐"
                  value={mode}
                  onChange={(e) => {
                    expand(false);
                    save(user, "view", [e.target.value]);
                  }}
                >
                  {modes.map((m) => (
                    <option key={m} value={m}>
                      {m}推荐
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => document.querySelector<HTMLButtonElement>(".lp-trigger")?.click()}>
                ＋ 收藏功能
              </button>
            </h3>
            {actions.length > 0 && (
              <div className="lp-forms">
                {actions.map((action) => (
                  <a key={action.hash} href={action.hash}>
                    <action.icon size={20} />
                    <strong>{action.name}</strong>
                    <ArrowUpRight size={16} />
                  </a>
                ))}
              </div>
            )}
            {has("#products") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (sku.trim()) searchProduct(sku.trim());
                }}
              >
                <Search size={17} />
                <input
                  aria-label="工作台商品搜索"
                  placeholder="输入商品名称或 SKU"
                  value={sku}
                  onChange={(e) => input(e.target.value)}
                />
                <button>查商品</button>
              </form>
            )}
            {grid(shortcuts)}
            {links.length > 6 && (
              <button className="lp-expand" aria-expanded={expanded} onClick={() => expand(!expanded)}>
                {expanded ? "收起" : `查看更多（${links.length - 6}）`}
              </button>
            )}
            {!shortcuts.length && !actions.length && <p>暂无可访问的业务页面，请联系管理员。</p>}
          </section>
        </div>
        <div>
          <Tasks user={user} items={items} />
          {history.length > 0 && (
            <section>
              <h3>
                <Clock3 size={16} />
                最近访问
              </h3>
              {history.map((i) => (
                <a className="lp-task" href={i.hash} key={i.hash}>
                  {i.name}
                  <ArrowUpRight size={15} />
                </a>
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
