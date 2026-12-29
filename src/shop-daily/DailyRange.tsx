import React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import {
  localDateKey,
  matchingShopDailyPreset,
  SHOP_DAILY_DATE_PRESETS,
  shopDailyDateRange,
} from "./date-ranges";
import "./daily-range.css";

type Range = { dateFrom: string; dateTo: string };
const display = (key: string) => key.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日");
const parse = (key: string) => new Date(key + "T12:00:00");
const shift = (date: Date, months: number) => new Date(date.getFullYear(), date.getMonth() + months, 1, 12);
function previous(range: Range) {
  const days = 1 + (Date.parse(range.dateTo) - Date.parse(range.dateFrom)) / 86400000;
  const end = parse(range.dateFrom);
  end.setDate(end.getDate() - 1);
  const dateTo = localDateKey(end);
  end.setDate(end.getDate() - days + 1);
  return { dateFrom: localDateKey(end), dateTo };
}
function describe(r: Range) {
  return r.dateFrom === r.dateTo ? display(r.dateFrom) : display(r.dateFrom) + " 至 " + display(r.dateTo);
}
export function DailyRange({ value, onApply }: { value: Range; onApply: (range: Range) => void }) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [month, setMonth] = React.useState(() => shift(parse(value.dateFrom), 0));
  const [draft, setDraft] = React.useState(value);
  const [anchor, setAnchor] = React.useState("");
  const [hover, setHover] = React.useState("");
  const today = localDateKey(new Date());
  const valid = Boolean(
    draft.dateFrom && draft.dateTo && draft.dateFrom <= draft.dateTo && draft.dateTo <= today,
  );
  const active = matchingShopDailyPreset(draft.dateFrom, draft.dateTo);
  const applied = matchingShopDailyPreset(value.dateFrom, value.dateTo);
  const preset = SHOP_DAILY_DATE_PRESETS.find((p) => p.value === applied);
  const prior = previous(value);
  function reset(range: Range) {
    setDraft(range);
    setAnchor("");
    setHover("");
    setMonth(shift(parse(range.dateFrom), 0));
  }
  function choose(day: string) {
    if (!anchor) {
      setAnchor(day);
      setDraft({ dateFrom: day, dateTo: day });
    } else {
      setDraft({ dateFrom: day < anchor ? day : anchor, dateTo: day < anchor ? anchor : day });
      setAnchor("");
    }
    setHover("");
  }
  function calendar(offset: number) {
    const first = shift(month, offset);
    const skip = (first.getDay() + 6) % 7;
    const [start, end] = anchor && hover ? [anchor, hover].sort() : [draft.dateFrom, draft.dateTo];
    return (
      <div className="dr-month" onMouseLeave={() => setHover("")}>
        <strong>
          {first.getFullYear()}年{first.getMonth() + 1}月
        </strong>
        <div className="dr-days">
          {Array.from("一二三四五六日", (w) => (
            <span key={w}>周{w}</span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const date = new Date(first.getFullYear(), first.getMonth(), i + 1 - skip, 12);
            const key = localDateKey(date);
            if (date.getMonth() !== first.getMonth())
              return (
                <span key={key} aria-hidden="true">
                  {date.getDate()}
                </span>
              );
            return (
              <button
                key={key}
                type="button"
                disabled={key > today}
                aria-label={display(key)}
                aria-current={key === today ? "date" : undefined}
                aria-pressed={key >= start && key <= end}
                className={key === start || key === end ? "dr-edge" : ""}
                onMouseEnter={() => {
                  if (anchor && key <= today) setHover(key);
                }}
                onClick={() => choose(key)}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  const move = (n: number, label: string, Icon: typeof ChevronLeft) => (
    <button type="button" aria-label={label} onClick={() => setMonth((m) => shift(m, n))}>
      <Icon size={17} />
    </button>
  );
  return (
    <div className="dr" lang="zh-CN">
      <button
        type="button"
        className="dr-trigger"
        aria-haspopup="dialog"
        onClick={() => {
          reset(value);
          dialog.current?.showModal();
        }}
      >
        <CalendarDays size={16} />
        <b>{preset?.label || "自定义"}</b>
        {describe(value)}
      </button>
      <button
        className="dr-prior"
        type="button"
        title="切换日报至前一个等长周期"
        onClick={() => onApply(prior)}
      >
        查看上一周期 · {describe(prior)}
      </button>
      <dialog
        ref={dialog}
        aria-label="选择日报日期"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="dr-body">
          <aside>
            {SHOP_DAILY_DATE_PRESETS.map((p) => (
              <button
                type="button"
                key={p.value}
                aria-pressed={!anchor && active === p.value}
                onClick={() => reset(shopDailyDateRange(p.value))}
              >
                {p.label}
              </button>
            ))}
          </aside>
          <div className="dr-content">
            <div className="dr-inputs">
              <b>自定义</b>
              {(["dateFrom", "dateTo"] as const).map((k) => (
                <label key={k}>
                  {k === "dateFrom" ? "开始" : "结束"}
                  <span className="dr-field">
                    <input
                      aria-label={k === "dateFrom" ? "开始日期" : "结束日期"}
                      type="date"
                      max={today}
                      value={draft[k]}
                      onChange={(e) => {
                        const key = e.target.value;
                        setDraft({ ...draft, [k]: key });
                        setAnchor("");
                        setHover("");
                        if (key && key <= today) setMonth(shift(parse(key), 0));
                      }}
                    />
                    <span aria-hidden="true">{display(draft[k]) || "选择日期"}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="dr-calendar">
              <div className="dr-nav">
                {move(-12, "上一年", ChevronsLeft)}
                {move(-1, "上个月", ChevronLeft)}
                {move(1, "下个月", ChevronRight)}
                {move(12, "下一年", ChevronsRight)}
              </div>
              {calendar(0)}
              {calendar(1)}
            </div>
            <div className="dr-footer">
              <span role="status">
                {!valid
                  ? "请填写有效日期，结束日不能晚于今天"
                  : anchor
                    ? "请选择结束日，或直接应用单日"
                    : draft.dateTo === today
                      ? "含今天，数据可能尚未完整"
                      : "可跨月选择起止日期"}
              </span>
              <button type="button" onClick={() => dialog.current?.close()}>
                取消
              </button>
              <button
                type="button"
                disabled={!valid}
                className="dr-apply"
                onClick={() => {
                  dialog.current?.close();
                  onApply(draft);
                }}
              >
                应用
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
