import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw, ChevronDown } from "lucide-react";
import { requestJson } from "../api";
import {
  endpoint,
  labels,
  moduleNames,
  stateNames,
  shift,
  stamp,
  useReport,
  validPeriod,
  type Access,
  type Shop,
} from "./api";
import "./ru-reports.css";

type Mode = "all" | "issues" | "apply" | "";
type ModuleName = keyof typeof moduleNames | "all";
export default function PlatformJobs() {
  const [version, refresh] = useState(0);
  const { data, error } = useReport<Access>("", version);
  const [mode, open] = useState<Mode>("");
  const [notice, message] = useState("");
  const [page, go] = useState(0);
  const [selected, select] = useState<{ shop: Shop; module: ModuleName }>();
  const [posting, setPosting] = useState(false);
  const jobs = data?.shops.flatMap((shop) => shop.modules.map((job) => ({ shop, job }))) || [];
  const pending = jobs.filter(({ job }) => job.state === "queued" || job.state === "running").length;
  useEffect(() => {
    if (!pending || posting || mode === "apply") return;
    const timer = setInterval(() => {
      if (!document.hidden) refresh((n) => n + 1);
    }, 15000);
    return () => clearInterval(timer);
  }, [pending, version, mode, posting]);
  if (error)
    return (
      <div className="ru-jobs">
        <div className="ru-inline">
          <b>Ozon / WB</b>
          <span>{error}</span>
          <button type="button" onClick={() => refresh((n) => n + 1)}>
            重试
          </button>
        </div>
      </div>
    );
  if (!data || !data.shops.length) return null;
  const allowed = data.shops.filter((s) => s.enabled && data.enabled);
  const canApply = data.canManage && !!allowed.length;
  const issues = jobs.filter(({ job }) => job.state === "failed");
  const visible = mode === "issues" ? issues : jobs;
  const size = 10,
    pages = Math.max(1, Math.ceil(visible.length / size)),
    index = Math.min(page, pages - 1);
  const toggle = (value: Mode) => {
    go(0);
    select(undefined);
    open(mode === value ? "" : value);
    message("");
  };
  return (
    <section className="ru-jobs" aria-label="Ozon / WB 采集状态">
      <div className="ru-inline">
        <b>Ozon / WB</b>
        <span>
          {data.shops.length} 家{allowed.length ? " · 已启用 " + allowed.length + " 家" : " · 采集未开启"}
        </span>
        <span>执行及排队 {pending}</span>
        <button
          type="button"
          className={issues.length ? "ru-problem" : "ru-link"}
          disabled={posting}
          aria-expanded={mode === "issues"}
          onClick={() => toggle("issues")}
        >
          异常 {issues.length}
          <ChevronDown size={13} />
        </button>
        <button
          type="button"
          className="ru-link"
          disabled={posting}
          aria-expanded={mode === "all"}
          onClick={() => toggle("all")}
        >
          任务状态
          <ChevronDown size={13} />
        </button>
        {canApply && (
          <button type="button" aria-expanded={mode === "apply"} disabled={posting} onClick={() => toggle("apply")}>
            申请补采
          </button>
        )}
        <button
          type="button"
          title="刷新平台任务"
          aria-label="刷新平台任务"
          disabled={posting || mode === "apply"}
          onClick={() => refresh((n) => n + 1)}
        >
          <RefreshCw size={14} />
        </button>
      </div>
      {notice && (
        <p className="ru-note" role="status">
          {notice}
        </p>
      )}
      {mode === "apply" && canApply && (
        <Apply
          shops={allowed}
          today={data.today}
          initial={selected}
          busy={posting}
          working={setPosting}
          done={(queued) => {
            open("");
            message(
              queued ? `已提交 ${queued} 项后台任务，稍后可在任务状态中核对结果。` : "未新建任务，请核对是否已在排队。",
            );
            refresh((n) => n + 1);
          }}
        />
      )}
      {(mode === "issues" || mode === "all") && (
        <div className="ru-job-list">
          {!visible.length ? (
            <p>当前没有异常任务。</p>
          ) : (
            <>
              <small>各模块最近任务 · 莫斯科时间</small>
              {visible.slice(index * size, (index + 1) * size).map(({ shop, job }) => (
                <div className="ru-task" key={shop.shopKey + job.module}>
                  <div>
                    <b>
                      {labels[shop.platform]} · {shop.name}
                    </b>
                    <small>
                      {shop.shopCode} · {moduleNames[job.module]}
                    </small>
                  </div>
                  <div>
                    <strong className={job.state === "failed" ? "ru-error" : ""}>{stateNames[job.state]}</strong>{" "}
                    {job.dateFrom}
                    {job.dateTo && job.dateTo !== job.dateFrom ? " 至 " + job.dateTo : ""}
                    <small>{job.message || (!shop.enabled || !data.enabled ? "采集未开启" : "")}</small>
                  </div>
                  <small>最近成功 {stamp(job.lastSuccessAt)}</small>
                  {canApply && shop.enabled && (
                    <button
                      type="button"
                      className="ru-link"
                      aria-label={shop.name + " " + moduleNames[job.module] + " 补采"}
                      disabled={job.state === "running" || job.state === "queued"}
                      onClick={() => {
                        select({ shop, module: job.module });
                        open("apply");
                      }}
                    >
                      补采
                    </button>
                  )}
                </div>
              ))}
              {pages > 1 && (
                <div className="ru-inline">
                  <button type="button" disabled={!index} onClick={() => go(index - 1)}>
                    上一页
                  </button>
                  {index + 1} / {pages}
                  <button type="button" disabled={index + 1 >= pages} onClick={() => go(index + 1)}>
                    下一页
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Apply({
  shops,
  today,
  initial,
  busy,
  working,
  done,
}: {
  shops: Shop[];
  today: string;
  initial?: { shop: Shop; module: ModuleName };
  busy: boolean;
  working: (value: boolean) => void;
  done: (queued: number) => void;
}) {
  const [shopKey, select] = useState(initial?.shop.shopKey || (shops.length === 1 ? shops[0].shopKey : ""));
  const [module, setModule] = useState<ModuleName>(initial?.module || "daily");
  const [range, change] = useState(() => {
    const last = initial?.shop.modules.find((m) => m.module === initial.module);
    return last?.dateFrom && last.dateTo
      ? { dateFrom: last.dateFrom, dateTo: last.dateTo }
      : { dateFrom: shift(today, -1), dateTo: shift(today, -1) };
  });
  const [error, fail] = useState("");
  const shop = shops.find((s) => s.shopKey === shopKey);
  const short = shop?.platform === "wb" && (module === "all" || module === "daily");
  const min = shift(today, short ? -6 : -89);
  const problem = validPeriod(range, today, 7) || (range.dateFrom < min ? "最早可补采 " + min + " 的数据。" : "");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!shop || busy || problem) return;
    working(true);
    fail("");
    try {
      const result = await requestJson<{ queued: number }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ shopKey, module, ...range }),
      });
      done(result.queued);
    } catch (e) {
      fail(e instanceof Error ? e.message : "补采申请失败，请重试");
    } finally {
      working(false);
    }
  }
  return (
    <form className="ru-apply" onSubmit={submit}>
      <div className="ru-tools">
        <label>
          补采店铺
          <select
            value={shopKey}
            required
            disabled={busy}
            onChange={(e) => {
              select(e.target.value);
              setModule("daily");
              fail("");
            }}
          >
            <option value="">请选择已启用的店铺</option>
            {shops.map((s) => (
              <option key={s.shopKey} value={s.shopKey}>
                {labels[s.platform]} · {s.name} · {s.shopCode}
              </option>
            ))}
          </select>
        </label>
        <label>
          补采模块
          <select
            disabled={!shop || busy}
            value={module}
            onChange={(e) => {
              setModule(e.target.value as ModuleName);
              fail("");
            }}
          >
            {shop?.modules.map((m) => (
              <option value={m.module} key={m.module}>
                {moduleNames[m.module]}
              </option>
            ))}
            <option value="all">全部模块</option>
          </select>
        </label>
        <label>
          开始日期
          <input
            type="date"
            required
            value={range.dateFrom}
            min={min}
            max={today}
            disabled={busy}
            onChange={(e) => {
              change({ ...range, dateFrom: e.target.value });
              fail("");
            }}
          />
        </label>
        <label>
          结束日期
          <input
            type="date"
            required
            value={range.dateTo}
            min={min}
            max={today}
            disabled={busy}
            onChange={(e) => {
              change({ ...range, dateTo: e.target.value });
              fail("");
            }}
          />
        </label>
        <button type="submit" disabled={!shop || !!problem || busy}>
          {busy ? "提交中…" : "提交补采"}
        </button>
      </div>
      <small>
        按莫斯科时间，每次最多 7 天。{short ? "WB 日报仅可选含今天的最近 7 天。" : "可选最近 90 天。"}
        仅更新平台核对数据。
      </small>
      {(problem || error) && (
        <p className="ru-error" role="alert">
          {problem || error}
        </p>
      )}
    </form>
  );
}
