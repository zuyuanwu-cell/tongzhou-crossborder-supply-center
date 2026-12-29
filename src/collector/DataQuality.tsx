import React from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Image as ImageIcon, PlayCircle, RefreshCw, RotateCcw, ShieldCheck, Wrench, X } from "lucide-react";
import {
  fetchCollectorEvidence,
  fetchCollectorQuality,
  fetchCollectorScreenshot,
  recollectShopData,
  runCollectorQuality,
  updateCollectorQualitySettings,
  type CollectorEvidence,
  type CollectorQualityPayload,
  type QualityCell,
  type QualityField,
  type QualityManualItem,
  type QualityRow,
  type QualityStatus,
} from "../api";

// 店铺日报数据质量：每个店铺最近几天的数据是否可信，中台自动补采，处理不了的列为人工事项。

const STATUS: Record<QualityStatus, { label: string; short: string; tone: string; hint: string }> = {
  verified: { label: "已核验", short: "✓", tone: "verified", hint: "与 Shopee 后台页面逐项核对一致" },
  ok: { label: "已采集", short: "●", tone: "ok", hint: "已采集，未做页面核对（较早日期只在当天核对一次）" },
  warning: { label: "需留意", short: "!", tone: "warning", hint: "数据可用，但有需要留意的地方" },
  refresh: { label: "旧口径", short: "旧", tone: "refresh", hint: "访客数是旧口径，会自动按新口径补采" },
  pending: { label: "等出数", short: "…", tone: "pending", hint: "Shopee 还没生成这一天的部分数据，会自动补采" },
  incomplete: { label: "缺字段", short: "缺", tone: "bad", hint: "部分字段没取到，会自动补采" },
  error: { label: "有误", short: "✕", tone: "bad", hint: "与后台页面不一致或数据矛盾，会自动补采" },
  missing: { label: "缺失", short: "—", tone: "bad", hint: "没有这一天的数据，会自动补采" },
};

const FIELDS: { key: QualityField; label: string; money?: boolean }[] = [
  { key: "payAmount", label: "支付金额", money: true },
  { key: "orderCount", label: "订单数" },
  { key: "visitors", label: "访客数" },
  { key: "impressions", label: "曝光" },
  { key: "addToCart", label: "加购" },
  { key: "adOnsite", label: "站内广告费", money: true },
  { key: "productClicks", label: "商品卡点击数" },
  { key: "confirmedOrderCount", label: "已确认订单数" },
  { key: "cancelledOrderCount", label: "取消订单数" },
];

function formatNumber(value: number | null | undefined, money = false) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("zh-CN", { maximumFractionDigits: money ? 2 : 0 });
}

function formatTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function shortDate(date: string) {
  const [, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}`;
}

const ACTION_LABEL: Record<string, string> = {
  backfill: "自动补采",
  manual_backfill: "手动补采",
  backfill_failed: "补采下发失败",
};

type Selected = { row: QualityRow; date: string };

export function DataQuality({ canEdit = true }: { canEdit?: boolean }) {
  const [data, setData] = React.useState<CollectorQualityPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [filter, setFilter] = React.useState<"attention" | "all">("all");
  const [matrixQuery, setMatrixQuery] = React.useState("");
  const [manualTitle, setManualTitle] = React.useState<string | null>(null);
  const { groups, mappingCount, otherGroups } = React.useMemo(() => {
    const mappingTitles = new Set<string>();
    let mappingCount = 0;
    const counts = new Map<string, number>();
    for (const item of data?.manual || []) {
      counts.set(item.title, (counts.get(item.title) || 0) + 1);
      if (item.code === "shop_mapping") {
        mappingCount++;
        mappingTitles.add(item.title);
      }
    }
    const groups = [...counts].sort((a,b) => b[1] - a[1]);
    return { groups, mappingCount, otherGroups: groups.filter(([name]) => !mappingTitles.has(name)) };
  }, [data?.manual]);
  React.useEffect(() => {
    if (!data?.manual.length) setManualTitle(null);
  }, [data?.manual.length]);
  const [selected, setSelected] = React.useState<Selected | null>(null);
  const pendingManualCycle = React.useRef("");
  const loadSequence = React.useRef(0);

  const load = React.useCallback(async (refresh = false) => {
    const sequence = ++loadSequence.current;
    try {
      const result = await fetchCollectorQuality(refresh);
      if (sequence !== loadSequence.current) return;
      setData(result);
      setError("");
      if (pendingManualCycle.current && !result.cycle?.running) {
        const cycle = result.lastCycle;
        if (result.cycle?.error || (cycle && cycle.at >= pendingManualCycle.current)) {
          pendingManualCycle.current = "";
          setNotice(result.cycle?.error || (cycle?.actions
            ? `巡检完成，已向 ${cycle.actions} 个节点下发补采。`
            : "巡检完成，本轮没有新增补采任务。"));
        }
      }
    } catch (loadError) {
      if (sequence === loadSequence.current) setError(loadError instanceof Error ? loadError.message : "读取数据质量失败");
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const running = Boolean(data?.cycle?.running);
  React.useEffect(() => {
    const timer = window.setInterval(() => void load(), running ? 3_000 : 60_000);
    return () => window.clearInterval(timer);
  }, [load, running]);

  async function act(key: string, fn: () => Promise<string | void>) {
    setBusy(key);
    setNotice("");
    try {
      const message = await fn();
      if (message) setNotice(message);
    } catch (actError) {
      setNotice(actError instanceof Error ? actError.message : "操作失败");
    } finally {
      setBusy("");
    }
  }

  const runNow = () => act("run", async () => {
    const result = await runCollectorQuality();
    loadSequence.current += 1;
    setLoading(false);
    setData(result);
    setError("");
    pendingManualCycle.current = result.cycle?.startedAt || "";
    return "已开始巡检，完成后会更新本页。";
  });

  const toggleAuto = () => act("auto", async () => {
    if (!data) return;
    const { settings } = await updateCollectorQualitySettings({ autoBackfill: !data.settings.autoBackfill });
    setData((current) => current ? { ...current, settings } : current);
    return settings.autoBackfill ? "已开启自动补采。" : "已关闭自动补采（只检查、不下发）。";
  });

  const rows = data?.rows || [];
  const dates = React.useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) for (const date of row.dates) set.add(date);
    return [...set].sort().reverse().slice(0, data?.settings.windowDays || 7);
  }, [rows, data?.settings.windowDays]);
  const attention = (row: QualityRow) => Object.values(row.cells).some((cell) => !["verified", "ok", "refresh", "pending"].includes(cell.status));
  const needle = matrixQuery.trim().toLowerCase();
  const visibleRows = rows.filter(row => {
    if (filter === "attention" && !attention(row)) return false;
    return !needle || [row.shopName, row.site, ...row.owners.flatMap(owner => [owner.nodeName, owner.storeName])]
      .some(value => value?.toLowerCase().includes(needle));
  });
  const recentActions = data?.actions.slice(0, 12) || [];
  const failedActions = recentActions.filter(item => item.type === "backfill_failed").length;
  const yesterday = data?.stats?.yesterday || {};
  const latestTotal = Object.values(yesterday).reduce((sum, value) => sum + (value || 0), 0);
  const needFix = (yesterday.missing || 0) + (yesterday.error || 0) + (yesterday.incomplete || 0);
  const hasSnapshot = Boolean(data?.evaluatedAt && data.stats);
  const count = (value: number) => hasSnapshot ? value : "—";

  return (
    <div className="dq">
      <div className="dq-summary">
        <div className="dq-card verified"><strong>{count(yesterday.verified || 0)}</strong><span>昨天 已核验</span><small>与 Shopee 后台页面一致</small></div>
        <div className="dq-card ok"><strong>{count((yesterday.ok || 0) + (yesterday.warning || 0))}</strong><span>昨天 已采集</span><small>未核对或有提示</small></div>
        <div className="dq-card pending"><strong>{count((yesterday.pending || 0) + (yesterday.refresh || 0))}</strong><span>自动处理中</span><small>等出数 / 旧口径补采</small></div>
        <div className={`dq-card ${needFix ? "bad" : ""}`}><strong>{count(needFix)}</strong><span>昨天 缺失/有误</span><small>{latestTotal ? `共 ${latestTotal} 个店铺` : "—"}</small></div>
        <button type="button" className={`dq-card dq-queue-card ${data?.manual.length ? "bad" : "verified"}`}
          disabled={!data?.manual.length} aria-haspopup="dialog" onClick={() => setManualTitle("")}>
          <strong>{count(data?.manual.length || 0)}</strong><span>需要人工处理</span>
          <small>{groups.length ? `${groups.length} 类问题 · 查看明细 →` : hasSnapshot ? "暂无待处理事项" : "等待巡检结果"}</small>
        </button>
      </div>

      <div className="dq-toolbar">
        <span className="cc-muted">
          最近检查：{formatTime(data?.evaluatedAt)}{data?.lastCycle ? ` · 上次完成 ${formatTime(data.lastCycle.at)}（下发 ${data.lastCycle.actions} 次补采）` : ""} · 每 20 分钟自动检查一次
          {data?.stats?.legacyCells ? ` · 另有 ${data.stats.legacyCells} 天的历史数据是旧口径访客，正在自动重采` : ""}
        </span>
        <div className="dq-toolbar-actions">
          {canEdit && data ? (
            <button type="button" className={`cc-btn ${data.settings.autoBackfill ? "" : "danger"}`} onClick={toggleAuto} disabled={busy === "auto"}>
              <ShieldCheck size={14} />自动补采：{data.settings.autoBackfill ? "开" : "关"}
            </button>
          ) : null}
          {canEdit ? <button type="button" className="cc-btn primary" onClick={runNow} disabled={busy === "run" || running}><PlayCircle size={14} />{busy === "run" || running ? "巡检中…" : "立即检查并补采"}</button> : null}
          <button type="button" className="cc-btn" onClick={() => load(true)}><RefreshCw size={14} />刷新质量</button>
        </div>
      </div>

      {error || data?.cycle?.error ? <div className="cc-notice bad"><AlertTriangle size={15} />{error || data?.cycle?.error}</div> : null}
      {running ? <div className="cc-notice" role="status">{hasSnapshot ? "巡检正在后台运行，当前展示上次结果。" : "正在生成首份巡检结果。"}</div> : null}
      {data?.lastCycle?.comparison === "unavailable" ? <div className="cc-notice" role="status">本轮已完成采集数据检查，妙手订单对账暂不可用。</div> : null}
      {notice ? <div className="cc-notice"><CheckCircle2 size={15} />{notice}<button type="button" onClick={() => setNotice("")}><X size={13} /></button></div> : null}

      {data?.manual.length ? (
        <section className="dq-queue-strip" aria-label="人工处理摘要">
          <Wrench size={15} />
          {mappingCount > 0 && (
            <a className="cc-btn" href="#shop-center?tab=mapping">店铺关联待核对 {mappingCount} 项 · 去店铺关联治理 →</a>
          )}
          {otherGroups.slice(0, mappingCount ? 2 : 3).map(([title, count]) => (
            <button key={title} type="button" aria-haspopup="dialog" onClick={() => setManualTitle(title)}>
              <span title={title}>{title}</span><b>{count}</b>
            </button>
          ))}
          <button type="button" aria-haspopup="dialog" onClick={() => setManualTitle("")}>全部 {data.manual.length} 项 →</button>
          {manualTitle !== null && <ManualDrawer items={data.manual} groups={groups} initialTitle={manualTitle} onClose={() => setManualTitle(null)} />}
        </section>
      ) : hasSnapshot && !loading ? (
        <div className="dq-allgood"><CheckCircle2 size={16} />没有需要人工处理的事项，缺失和异常的数据会自动补采。</div>
      ) : null}

      <div className="dq-matrix-tools">
        <strong>店铺核验</strong>
        <span className="cc-muted" aria-live="polite">{visibleRows.length} / {rows.length} 家</span>
        <input type="search" aria-label="筛选核验表" placeholder="搜索店铺、站点或采集节点"
          value={matrixQuery} onChange={event => setMatrixQuery(event.target.value)} />
          <label className="cc-check"><input type="checkbox" checked={filter === "attention"} onChange={(event) => setFilter(event.target.checked ? "attention" : "all")} />只看有问题的店铺</label>
      </div>
      <div className="cc-table-wrap">
        <table className="dq-matrix">
          <thead>
            <tr>
              <th>店铺</th>
              <th>采集节点</th>
              {dates.map((date) => <th key={date} className="dq-date">{shortDate(date)}</th>)}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const owner = row.owners.find((item) => item.online) || row.owners[0];
              return (
                <tr key={row.shopKey}>
                  <td className="dq-shop"><b>{row.shopName}</b><small>{row.site}</small></td>
                  <td className="dq-owner">{owner ? <>{owner.nodeName}<small className={owner.online ? "" : "bad"}>{owner.online ? owner.storeName : "离线"}</small></> : <span className="bad">无</span>}</td>
                  {dates.map((date) => {
                    const cell: QualityCell | undefined = row.cells[date];
                    if (!cell) return <td key={date} className="dq-cell empty" />;
                    const meta = STATUS[cell.status];
                    return (
                      <td key={date} className="dq-cell">
                        <button type="button" className={`dq-chip ${meta.tone}`} title={[meta.hint, ...cell.issues.map((issue) => issue.message)].join("\n")} onClick={() => setSelected({ row, date })}>
                          {meta.short}<span>{meta.label}</span>{cell.hasScreenshot ? <ImageIcon size={10} /> : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {!visibleRows.length ? <tr><td colSpan={dates.length + 2} className="cc-muted">{loading ? "读取中…" : !hasSnapshot ? "暂未取得巡检结果。" : needle ? "当前条件下没有匹配的店铺。" : filter === "attention" ? "所有店铺最近几天的数据都正常。" : "还没有采集数据。在采集电脑上登录同舟智数后会出现在这里。"}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="dq-legend">
        {(Object.keys(STATUS) as QualityStatus[]).reverse().map((status) => <span key={status}><i className={`dq-chip ${STATUS[status].tone}`}>{STATUS[status].short}</i>{STATUS[status].label}</span>)}
      </div>

      {data?.actions.length ? (
        <details className="dq-actions">
          <summary>最近的自动处理（{recentActions.length} 条）{failedActions > 0 && <b className="bad"> · 补采失败 {failedActions} 条</b>}</summary>
          <ul>
            {recentActions.map((item, index) => (
              <li key={index}>
                <span>{formatTime(item.at)}</span>
                <b className={item.type === "backfill_failed" ? "bad" : ""}>{ACTION_LABEL[item.type] || item.type}</b>
                <span>{item.nodeName}{item.storeIds ? ` · ${item.storeIds.length} 店` : ""}{item.dates?.length ? ` · ${item.dates.length > 1 ? `${shortDate(item.dates[0])}~${shortDate(item.dates[item.dates.length - 1])}` : shortDate(item.dates[0])}` : ""}</span>
                <small className="cc-muted">{item.note}</small>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {selected ? <EvidenceDrawer selected={selected} canEdit={canEdit} onClose={() => setSelected(null)} onRecollected={(message) => { setNotice(message); load(); }} /> : null}
    </div>
  );
}

function ManualDrawer({ items, groups, initialTitle, onClose }: {
  items: QualityManualItem[];
  groups: [string, number][];
  initialTitle: string;
  onClose: () => void;
}) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [title, setTitle] = React.useState(initialTitle);
  const [query, setQuery] = React.useState("");
  const current = groups.some(([name]) => name === title) ? title : "";
  const keyword = query.trim().toLowerCase();
  const matches = items.filter(item =>
    (!current || item.title === current) &&
    (!keyword || [item.shopName, item.storeName, item.nodeName, item.title, item.message, item.action, item.code]
      .join(" ").toLowerCase().includes(keyword))
  );

  React.useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog ref={dialog} className="dq-queue" aria-labelledby="dq-queue-title"
      onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <header>
        <div>
          <h4 id="dq-queue-title">需要人工处理 <small>{matches.length} / {items.length} 项</small></h4>
          <button type="button" className="cc-btn" aria-label="关闭人工处理面板" onClick={onClose}><X size={16} /></button>
        </div>
        <select value={current} aria-label="问题类型" onChange={event => setTitle(event.target.value)}>
          <option value="">全部问题（{items.length}）</option>
          {groups.map(([name, count]) => <option value={name} key={name}>{name}（{count}）</option>)}
        </select>
        <input type="search" value={query} aria-label="搜索人工事项" placeholder="搜索店铺、节点或报错内容" onChange={event => setQuery(event.target.value)} />
      </header>
      <ul key={JSON.stringify([current, keyword])}>
        {matches.map((item, index) => (
          <li key={JSON.stringify([item.code, item.shopKey, item.storeName, item.nodeName, index])}>
            <strong>{[item.shopName, item.storeName, item.nodeName].filter((name, i, all) => name && all.indexOf(name) === i).join(" · ") || item.shopKey || item.title}</strong>
            <b>{item.title}</b>
            <p>{item.action}</p>
            {item.dates.length || item.message ? (
              <details>
                <summary>{[item.dates.length ? '涉及 ' + item.dates.length + ' 天' : '', item.message && '报错原文'].filter(Boolean).join(' · ')}</summary>
                {item.dates.length ? <p>{item.dates.map(shortDate).join("、")}</p> : null}
                {item.message && <p>{item.message}</p>}
              </details>
            ) : null}
          </li>
        ))}
        {!matches.length && <li>没有匹配的事项。<button type="button" className="cc-btn" onClick={() => { setTitle(""); setQuery(""); }}>清除筛选</button></li>}
      </ul>
    </dialog>
  );
}

function EvidenceDrawer({ selected, canEdit, onClose, onRecollected }: { selected: Selected; canEdit: boolean; onClose: () => void; onRecollected: (message: string) => void }) {
  const { row, date } = selected;
  const cell = row.cells[date];
  const meta = STATUS[cell.status];
  const [evidence, setEvidence] = React.useState<CollectorEvidence | null>(null);
  const [evidenceError, setEvidenceError] = React.useState("");
  const [image, setImage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    let objectUrl = "";
    setEvidence(null);
    setEvidenceError("");
    setImage("");
    if (cell.hasEvidence) {
      fetchCollectorEvidence(row.shopKey, date).then((result) => alive && setEvidence(result)).catch((error) => alive && setEvidenceError(error instanceof Error ? error.message : "读取证据失败"));
    }
    if (cell.hasScreenshot) {
      fetchCollectorScreenshot(row.shopKey, date).then((url) => {
        objectUrl = url;
        if (alive) setImage(url);
        else URL.revokeObjectURL(url);
      }).catch(() => undefined);
    }
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [row.shopKey, date, cell.hasEvidence, cell.hasScreenshot]);

  const recollect = async (dates: string[]) => {
    setBusy(true);
    try {
      const result = await recollectShopData(row.shopKey, dates);
      onRecollected(`已让「${result.nodeName}」补采 ${result.storeName} 的 ${dates.length} 天数据，1 分钟内开始。`);
      onClose();
    } catch (error) {
      onRecollected(error instanceof Error ? error.message : "下发补采失败");
    } finally {
      setBusy(false);
    }
  };

  const page = evidence?.summary.pageCheck || null;
  const failedCapture = evidence?.summary.kind === "failure";
  return (
    <div className="dq-drawer-backdrop" onClick={onClose}>
      <aside className="dq-drawer" onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <h4>{row.shopName}<span>{date}</span></h4>
            <span className={`dq-chip ${meta.tone}`}>{meta.short}<span>{meta.label}</span></span>
            <small className="cc-muted">{meta.hint}</small>
          </div>
          <button type="button" className="cc-btn" onClick={onClose}><X size={14} /></button>
        </header>

        {cell.issues.length ? (
          <ul className="dq-issues">
            {cell.issues.map((issue, index) => <li key={index} className={issue.level}>{issue.message}</li>)}
          </ul>
        ) : null}

        <table className="cc-table dq-values">
          <thead><tr><th>指标</th><th className="num">日报数值</th><th className="num">Shopee 后台页面</th><th /></tr></thead>
          <tbody>
            {FIELDS.map((field) => {
              const check = page?.fields?.[field.key];
              return (
                <tr key={field.key}>
                  <td>{field.label}</td>
                  <td className="num">{formatNumber(cell.values?.[field.key], field.money)}</td>
                  <td className="num">{check ? check.pageText || formatNumber(check.page, field.money) : <span className="cc-muted">—</span>}</td>
                  <td>{check ? (check.match ? <span className="cc-tag good">一致</span> : <span className="cc-tag bad">不一致</span>) : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {page ? (
          <p className="cc-muted">
            页面核对：{page.message}{page.orderType ? `（订单口径：${page.orderType}）` : ""} · {formatTime(page.at)}{page.carried ? " · 之后的补采数字未变，沿用核对结果" : ""}
          </p>
        ) : cell.hasEvidence ? <p className="cc-muted">这一天没有做页面核对（只核对每个店铺的「昨天」）。</p> : null}

        {canEdit ? (
          <div className="dq-drawer-actions">
            <button type="button" className="cc-btn primary" disabled={busy || !row.owners.length} onClick={() => recollect([date])}><RotateCcw size={14} />立即补采这一天</button>
            <button type="button" className="cc-btn" disabled={busy || !row.owners.length} onClick={() => recollect(row.dates)}><RotateCcw size={14} />补采最近 {row.dates.length} 天</button>
            {!row.owners.length ? <small className="bad">没有采集节点负责这个店铺</small> : null}
          </div>
        ) : null}

        {image ? (
          <figure className="dq-shot">
            <figcaption>{failedCapture ? "采集失败现场截图" : "Shopee 后台截图"}<a href={image} target="_blank" rel="noreferrer"><ExternalLink size={12} />打开原图</a></figcaption>
            <img src={image} alt={`${row.shopName} ${date} Shopee 后台截图`} />
          </figure>
        ) : null}

        <section className="dq-evidence">
          <h5>采集证据</h5>
          {!cell.hasEvidence ? <p className="cc-muted">这一天的数据是旧版本采集的，没有留证；补采后会有。</p> : null}
          {evidenceError ? <p className="bad">{evidenceError}</p> : null}
          {evidence ? (
            <>
              <p className="cc-muted">{evidence.summary.storeName} · {formatTime(evidence.summary.collectedAt)}{evidence.summary.templateVersion ? ` · 模板版本 v${evidence.summary.templateVersion}` : ""}</p>
              {failedCapture ? evidence.notes.map((note, index) => <p className="cc-muted" key={index}>{note}</p>) : null}
              {Object.entries(evidence.endpoints).map(([id, endpoint]) => (
                <details key={id}>
                  <summary>{endpoint.label} <span className={endpoint.error ? "bad" : "cc-muted"}>{endpoint.error || `HTTP ${endpoint.status} · ${endpoint.ms}ms`}</span></summary>
                  <pre>{JSON.stringify(endpoint.data, null, 2)}</pre>
                </details>
              ))}
            </>
          ) : null}
        </section>
      </aside>
    </div>
  );
}
