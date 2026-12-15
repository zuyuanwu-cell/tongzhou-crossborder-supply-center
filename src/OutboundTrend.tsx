import { useState } from "react";
import type { DashboardSummaryPayload } from "./api";

const format = new Intl.NumberFormat("zh-CN");
type Activity = NonNullable<DashboardSummaryPayload["activity"]>;

export function OutboundTrend({ activity, synced, complete }: { activity: Activity; synced: boolean; complete: boolean }) {
  const [windowDays, setWindowDays] = useState(7);
  const [metric, setMetric] = useState<"lines" | "units">("lines");
  const [selected, setSelected] = useState("");
  const unit = metric === "lines" ? "行" : "件";
  const series = activity.daily.slice(-windowDays).map(day => {
    const missing = !synced || (!complete && !day.lines) || (metric === "units" && day.unknownUnits > 0);
    return { ...day, value: missing ? null : day[metric] };
  });
  const peak = Math.max(1, ...series.map(day => Math.abs(day.value ?? 0)));
  const active = series.find(day => day.date === selected) ?? series.at(-1);
  const known = series.filter(day => day.value !== null);
  const total = known.reduce((sum, day) => sum + (day.value ?? 0), 0);
  const unknownUnits = series.reduce((sum, day) => sum + day.unknownUnits, 0);
  return <section className="panel outbound-trend" aria-label="出库趋势">
    <header>
      <h2>出库趋势</h2>
      <div role="group" aria-label="统计指标">
        <button aria-pressed={metric === "lines"} onClick={() => setMetric("lines")}>明细行数</button>
        <button aria-pressed={metric === "units"} onClick={() => setMetric("units")}>出库件数</button>
      </div>
      <div role="group" aria-label="趋势周期">
        {[7, 30].map(days => <button key={days} aria-pressed={windowDays === days}
          onClick={() => { setWindowDays(days); setSelected(""); }}>{days} 天</button>)}
      </div>
    </header>
    {!synced ? <p role="status">尚未同步订单，暂无可用趋势。</p> : <>
      <div className="outbound-plot">
        <div className="outbound-details">
          <span>近 {windowDays} 天 · {complete && !unknownUnits ? "累计" : "已知合计"}</span>
          <strong>{known.length ? format.format(total) + " " + unit : "—"}</strong>
          <output>{active?.date} · {active?.value == null ? "暂无完整数据" : format.format(active.value) + " " + unit}</output>
        </div>
        <div className="outbound-bars">
          {series.map((day, i) => <button key={day.date} aria-pressed={day === active}
            aria-label={day.date + " " + (day.value === null ? "暂无完整数据" : format.format(day.value) + unit)}
            onFocus={() => setSelected(day.date)} onClick={() => setSelected(day.date)}
            onPointerEnter={e => { if (e.pointerType === "mouse") setSelected(day.date); }}>
            <span><i className={day.value == null ? "absent" : day.value < 0 ? "negative" : ""}
              style={{ height: Math.abs(day.value ?? 0) * 100 / peak + "%" }} /></span>
            <small>{windowDays === 7 || i % 6 === 0 || i === series.length - 1 ? day.date.slice(5).replace("-", "/") : ""}</small>
          </button>)}
        </div>
      </div>
      {(!complete || (metric === "units" && unknownUnits > 0)) && <p>
        {!complete && "当前仅统计已同步明细，虚线表示数据不足。"}
        {metric === "units" && unknownUnits > 0 && `有 ${unknownUnits} 行缺少件数，相关日期未计入合计。`}
      </p>}
    </>}
  </section>;
}
