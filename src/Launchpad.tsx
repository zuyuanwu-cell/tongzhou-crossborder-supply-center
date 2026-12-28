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
import { type AuthUser, homeCounts, fetchPartnerReminders } from "./api";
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
  "#movement": "缺货 滞销 库存预警 断货",
  "#inventory": "同步",
  "#movement-analysis": "动销分析 销量走势",
  "#domestic-inventory": "收货 调拨 盘点 入库 出库",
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
  return base.flatMap((item) => [
    item,
    ...(item.hash === "#after-sales"
      ? forms.filter((form) => user.permissions.includes(form.permission)).map((form) => ({ ...item, ...form }))
      : []),
    ...(tabs[item.hash] || [])
      .filter(([key]) => key !== "daily" || (user.permissions.includes("performance_revenue") && !base.some(entry=>entry.name==="店铺日报" || entry.hash==="#performance?tab=daily")))
      .map(([key, name]) => ({ ...item, hash: item.hash + "?tab=" + key, name, old: name })),
  ]);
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
  const entries = (key: string) => read(user, key).flatMap((h) => items.filter((i) => i.hash === h));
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
            (marked ? stars.filter((x) => x !== i) : [i, ...stars]).map((x) => x.hash),
          )
        }
      >
        <Star size={16} fill={marked ? "currentColor" : "none"} />
      </button>
    );
  }
  return { stars, recent, pin };
}
export function MenuFinder({ items, user, onPick }: Props & { onPick: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    field = useRef<HTMLInputElement>(null);
  const [q, query] = useState(""),
    [index, select] = useState(0);
  const { stars, recent, pin } = usePrefs({ items, user });
  const [shown, setShown] = useState(false);
  function open() {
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const { t } = useI18n();
  const needle = q.trim().toLowerCase();
  const rank = (i: Entry) =>
    i.name.toLowerCase() === needle
      ? 0
      : i.name.toLowerCase().includes(needle)
        ? 1
        : (i.old + " " + t(i.name) + " " + t(i.group) + " " + (aliases[i.hash] || ""))
              .toLowerCase()
              .includes(needle)
          ? 2
          : i.group.includes(needle)
            ? 3
            : 4;
  const results = !shown
    ? []
    : Array.from(new Set([...stars, ...recent, ...items]))
        .filter((i) => !needle || rank(i) < 4)
        .sort((a, b) => (needle ? rank(a) - rank(b) : 0));
  function go(i: Entry) {
    dialog.current?.close();
    onPick();
    location.hash = i.hash;
    window.dispatchEvent(new Event("tz-open-route"));
  }
  useEffect(() => {
    dialog.current?.querySelector(".chosen")?.scrollIntoView({ block: "nearest" });
  }, [index, q]);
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
  运营: [daily, "#order-analysis", "#movement", "#after-sales", "#products", "#performance?tab=quality"],
  仓库: ["#stockup-logistics", "#domestic-inventory", "#after-sales", "#stockup", "#products"],
  分销: ["#products", "#assets", "#qualifications", "#warehouse-info", "#qualification-coverage"],
  管理: ["#dashboard", partner, "#users?tab=risks", "#users?tab=projects", "#users", "#action-log"],
  项目经营: [
    "#performance",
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
        tasks.map((t) => (
          <a className="lp-task" key={t.label} href={t.hash}>
            {t.label}
            <b>{t.count}</b>
            <ChevronRight size={15} />
          </a>
        ))
      ) : (
        <p>当前账号没有已接入的跟进事项。</p>
      )}
      <small>按当前可见范围统计，点击进入对应业务页面。</small>
    </section>
  );
}
export function Launchpad({ user, items, searchProduct }: Props & { searchProduct: (s: string) => void }) {
  const { stars, recent, pin } = usePrefs({ items, user });
  const defaultView = { warehouse: "仓库", distributor: "分销", direct: "运营", admin: "管理", guest: "运营" }[
    user.role
  ];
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
  const shortcuts = (preferred.length ? preferred : items.filter((i) => i.hash !== "#home")).slice(0, 6);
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
          <div className="lp-modes">
            {modes.map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => save(user, "view", [m])}>
                {m}
              </button>
            ))}
          </div>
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
              <span>{mode}</span>常用入口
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
            {!shortcuts.length && <p>暂无可访问的业务页面，请联系管理员。</p>}
          </section>
          <section>
            <h3>
              我的收藏
              <button onClick={() => document.querySelector<HTMLButtonElement>(".lp-trigger")?.click()}>
                ＋ 添加功能
              </button>
            </h3>
            {stars.length ? grid(stars) : <p>点击入口旁的星标，把常用功能固定在这里。</p>}
          </section>
        </div>
        <div>
          <Tasks user={user} items={items} />
          <section>
            <h3>
              <Clock3 size={16} />
              最近访问
            </h3>
            {recent.map((i) => (
              <a className="lp-task" href={i.hash} key={i.hash}>
                {i.name}
                <ArrowUpRight size={15} />
              </a>
            ))}
            {!recent.length && <p>访问过的业务页面会显示在这里。</p>}
          </section>
        </div>
      </div>
    </main>
  );
}
