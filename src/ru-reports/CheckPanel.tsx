import { useEffect, useState, useRef } from "react";
import { ChevronRight, RefreshCw, Search, X } from "lucide-react";
import {
  labels,
  shift,
  stamp,
  useReport,
  validPeriod,
  type Access,
  type Day,
  type Match,
  type Movement,
  type Order,
  type Orders,
  type Range,
  type Shop,
} from "./api";
import type { CheckEntry } from "./PlatformCheck";
import "./ru-reports.css";

const num = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const value = (n?: number | null) => (typeof n === "number" && Number.isFinite(n) ? num.format(n) : "—");
const money = (n?: number | null, currency?: string) =>
  value(n) === "—" ? "—" : value(n) + " " + (currency || "（币种待核）");
const sources: Record<string, string> = {
  import: "导入",
  ziniao: "紫鸟",
  system: "中台订单",
  registry: "订单登记",
  none: "未录入",
};
const states = new Map(
  Object.entries({
    delivered: "已送达",
    delivering: "配送中",
    returned: "已退货",
    return: "已退货",
    cancelled: "已取消",
    ordered: "已下单",
    sale: "已销售",
    awaiting_packaging: "待打包",
    awaiting_deliver: "待发货",
    unknown: "状态待核",
  }),
);
function statusText(value: string) {
  return value
    .split(" / ")
    .map((part) => states.get(part) || part)
    .join(" / ");
}
const matches = { all: "全部", review: "待核对", matched: "已匹配", exempt: "免匹配" };

export default function CheckPanel({ initial, close }: { initial: CheckEntry; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revision, refresh] = useState(0);
  const [details, reload] = useState(0);
  const { data, error } = useReport<Access>("", revision);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="ru-sheet"
      ref={dialog}
      aria-labelledby="ru-check-heading"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="ru-content">
        <div className="ru-head">
          <div>
            <h2 id="ru-check-heading">平台核对</h2>
            <small>Ozon / WB · 莫斯科时间 · 仅供核对，不计入正式合计</small>
          </div>
          <button
            type="button"
            aria-label="刷新平台核对"
            title="重新读取已采集数据"
            onClick={() => (data?.shops.length ? reload((n) => n + 1) : refresh((n) => n + 1))}
          >
            <RefreshCw size={16} />
          </button>
          <button type="button" aria-label="关闭平台核对" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {error ? (
          <p className="ru-error" role="alert">
            {error}
          </p>
        ) : !data ? (
          <p role="status">正在读取可核对的店铺…</p>
        ) : !data.shops.length ? (
          <div className="ru-empty">当前没有可核对的店铺。请联系管理员核实平台授权、店铺档案关联和可见范围。</div>
        ) : (
          <Report initial={initial} data={data} version={details} />
        )}
      </div>
    </dialog>
  );
}

function Report({ initial, data, version }: { initial: CheckEntry; data: Access; version: number }) {
  const { today, shops } = data;
  const target = (initial.platform || "")
    .replace(/[\s_-]/g, "")
    .toLowerCase()
    .replace(/^wildberries$/, "wb");
  const candidates = shops.filter(
    (s) =>
      (!target || s.platform === target) &&
      (!initial.shopKey || s.shopKey === initial.shopKey) &&
      (!initial.shopName || s.rawName === initial.shopName),
  );
  const startShop = candidates.length === 1 ? candidates[0] : undefined;
  const last =
    initial.dateTo && initial.dateTo <= today ? initial.dateTo : initial.dateTo ? today : shift(today, -1);
  const first = initial.dateFrom && initial.dateFrom <= last ? initial.dateFrom : shift(last, -6);
  const [range, setRange] = useState({
    dateFrom: first < shift(last, -30) ? shift(last, -30) : first,
    dateTo: last,
  });
  const [adjusted, note] = useState(
    (!!initial.dateFrom && range.dateFrom !== initial.dateFrom) ||
      (!!initial.dateTo && range.dateTo !== initial.dateTo),
  );
  const [shopKey, choose] = useState(startShop?.shopKey || "");
  const [orders, change] = useState(!!initial.orders && data.canOrder);
  const [trace, setTrace] = useState<{ date: string; keyword?: string }>();
  const shop = shops.find((s) => s.shopKey === shopKey);
  const problem = validPeriod(range, today, 31);
  function dates(next: Range) {
    note(false);
    setRange(next);
    setTrace(undefined);
  }
  return (
    <>
      <div className="ru-tools">
        <label>
          平台店铺
          <select
            value={shopKey}
            onChange={(event) => {
              choose(event.target.value);
              setTrace(undefined);
            }}
          >
            <option value="">请选择要核对的店铺</option>
            {shops.map((s) => (
              <option key={s.shopKey} value={s.shopKey}>
                {labels[s.platform]} · {s.name} · {s.shopCode}
              </option>
            ))}
          </select>
        </label>
        <label>
          开始日期
          <input
            type="date"
            value={range.dateFrom}
            max={today}
            onChange={(event) => dates({ ...range, dateFrom: event.target.value })}
          />
        </label>
        <label>
          结束日期
          <input
            type="date"
            value={range.dateTo}
            max={today}
            onChange={(event) => dates({ ...range, dateTo: event.target.value })}
          />
        </label>
        <button type="button" onClick={() => dates({ dateFrom: shift(today, -7), dateTo: shift(today, -1) })}>
          近 7 天
        </button>
      </div>
      {problem ? (
        <p role="alert" className="ru-error">
          {problem}
        </p>
      ) : adjusted ? (
        <small>原筛选超出可查范围，已调整至上述日期。每次可核对最多 31 天。</small>
      ) : null}
      {data.canOrder && (
        <div className="ru-tabs">
          <button
            type="button"
            aria-pressed={!orders}
            onClick={() => {
              change(false);
              setTrace(undefined);
            }}
          >
            经营对照
          </button>
          <button type="button" aria-pressed={orders} onClick={() => change(true)}>
            订单追溯
          </button>
        </div>
      )}
      {!shop ? (
        <div className="ru-empty">
          {initial.shopKey || initial.shopName
            ? "未能唯一定位当前店铺，请手动选择要核对的档案。"
            : "请选择一家已关联的店铺，按店铺和日期核对平台数据。"}
        </div>
      ) : problem ? null : (
        <div key={JSON.stringify([shopKey, range])} className="ru-body">
          {(!data.enabled || !shop.enabled) && <p className="ru-note">该店铺暂未开启采集，仅展示已有记录。</p>}
          {orders && data.canOrder ? (
            <>
              {trace && (
                <div className="ru-inline ru-note">
                  <strong>追溯 {trace.date} 的订单</strong>
                  <button type="button" onClick={() => setTrace(undefined)}>
                    返回所选周期
                  </button>
                </div>
              )}
              <OrderView
                version={version}
                key={JSON.stringify(trace) || "orders"}
                shop={shop}
                range={trace ? { dateFrom: trace.date, dateTo: trace.date } : range}
                initialKeyword={trace?.keyword}
                trace={(date, keyword) => setTrace({ date, keyword })}
              />
            </>
          ) : (
            <DailyView
              version={version}
              shop={shop}
              range={range}
              trace={
                data.canOrder
                  ? (date) => {
                      setTrace({ date });
                      change(true);
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}
    </>
  );
}

function DailyView({
  shop,
  range,
  trace,
  version,
}: {
  shop: Shop;
  version: number;
  range: Range;
  trace?: (date: string) => void;
}) {
  const query = new URLSearchParams({ view: "daily", shopKey: shop.shopKey, ...range });
  const { data, error } = useReport<{ rows: Day[] }>("?" + query, version);
  if (error)
    return (
      <p role="alert" className="ru-error">
        {error}
      </p>
    );
  if (!data) return <p role="status">正在读取经营数据…</p>;
  return (
    <>
      <p className="ru-note">
        平台按下单统计，中台按日报口径展示。下单件数与订单数不可直接相减。“—”表示未取得数据。
      </p>
      {!data.rows.length && <div className="ru-empty">所选周期暂无经营记录。</div>}
      {data.rows.map((day) => {
        const o = day.official,
          c = day.current;
        return (
          <article key={day.date} className="ru-day">
            <div className="ru-inline">
              <b>{day.date}</b>
              {day.updatedAt && <small>采集于 {stamp(day.updatedAt)}</small>}
              {trace && (
                <button type="button" className="ru-link" onClick={() => trace(day.date)}>
                  追溯当日订单
                  <ChevronRight size={13} />
                </button>
              )}
            </div>
            <div className="ru-values">
              <div>
                <small>{labels[shop.platform]} · 下单额</small>
                <strong>{money(o?.orderedAmount, o?.currency)}</strong>
                <span>下单件数 {value(o?.orderedUnits)}</span>
              </div>
              <div>
                <small>
                  中台日报 ·{" "}
                  {c?.paySource && c.paySource !== "none" ? sources[c.paySource] || c.paySource : "无金额来源"}
                </small>
                <strong>{c?.paySource === "none" ? "—" : money(c?.payLocal, c?.currency)}</strong>
                <span>
                  日报订单 {value(c?.orderCount)} · 中台订单 {value(c?.systemOrderCount)}
                </span>
              </div>
            </div>
            {o ? (
              <div className="ru-facts">
                {shop.platform === "ozon" ? (
                  <>
                    <span>
                      展示次数 <b>{value(o.impressions)}</b>
                    </span>
                    <span>
                      独立访客 <b>{value(o.visitors)}</b>
                    </span>
                    {o.opens != null && (
                      <span>
                        商品页访问 <b>{value(o.opens)}</b>
                      </span>
                    )}
                    {o.cancellations != null && (
                      <span>
                        取消 <b>{value(o.cancellations)}</b>
                      </span>
                    )}
                    {o.returns != null && (
                      <span>
                        退货 <b>{value(o.returns)}</b>
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span>
                      商品卡打开次数 <b>{value(o.opens)}</b>
                    </span>
                    <span>
                      买断数 <b>{value(o.buyouts)}</b>
                    </span>
                    <span>
                      取消及退货 <b>{value(o.cancellationsAndReturns)}</b>
                    </span>
                  </>
                )}
                <span>
                  加购次数 <b>{value(o.cart)}</b>
                </span>
              </div>
            ) : null}
            {(day.warning || !o) && <small className="ru-warning">{day.warning || "暂无平台日报"}</small>}
          </article>
        );
      })}
    </>
  );
}

function EventLine({ event, trace }: { event: Movement; trace?: (date: string, keyword: string) => void }) {
  const original = event.orderId || event.orderNo;
  return (
    <div className="ru-event">
      <div className="ru-inline">
        <b>
          {event.date} · {event.kind === "sale" ? "销售" : "退货"}
        </b>
        <span>{statusText(event.status)}</span>
        {trace && original && event.orderDate && (
          <button type="button" className="ru-link" onClick={() => trace(event.orderDate!, original)}>
            查看原单 · {event.orderDate}
          </button>
        )}
      </div>
      {event.reason && <small className="ru-warning">{event.reason}</small>}
      <span>
        {event.sku || "SKU 未知"} × {value(event.quantity || null)} · {money(event.amount, event.currency)}
      </span>
      <small>
        事件 {event.id || "—"} · 订单 {event.orderNo || event.orderId || "未关联"}
        {event.postingNo ? " · 包裹 " + event.postingNo : ""}
      </small>
    </div>
  );
}

function OrderRow({ order }: { order: Order }) {
  return (
    <details className="ru-order">
      <summary>
        <span className={"ru-badge " + order.match}>{matches[order.match]}</span>
        <div>
          <b>{order.orderNo || order.orderId || "订单号未知"}</b>
          <small>{[order.date, order.fulfillment, statusText(order.status)].filter(Boolean).join(" · ")}</small>
        </div>
        <ChevronRight size={16} />
      </summary>
      <div>
        {order.reason && <p className="ru-note">{order.reason}</p>}
        <dl>
          <dt>平台 ID</dt>
          <dd>{order.orderId || "—"}</dd>
          {order.basketId && (
            <>
              <dt>购物篮</dt>
              <dd>{order.basketId}</dd>
            </>
          )}
          <dt>包裹号</dt>
          <dd>{order.postings.join("、") || "—"}</dd>
          <dt>WMS</dt>
          <dd>{order.wms.join("、") || "—"}</dd>
          <dt>妙手</dt>
          <dd>{order.miaoshou.join("、") || "—"}</dd>
        </dl>
        {order.items.map((item, index) => (
          <div className="ru-inline ru-item" key={index}>
            <span>{[item.sku, item.offerId].filter(Boolean).join(" · ") || "SKU 未知"}</span>
            <b>× {value(item.quantity || null)}</b>
            <span>{money(item.amount, item.currency)}</span>
          </div>
        ))}
        {order.refunds.map((refund) => (
          <div key={refund.id} className="ru-event">
            <div className="ru-inline">
              <b>妙手已完成退款</b>
              <strong>{money(refund.amount, refund.currency)}</strong>
            </div>
            <small>
              {refund.date?.slice(0, 10) || "完成日待核"} · 退款单 {refund.id} · 仅追溯，不重复扣减
            </small>
          </div>
        ))}
        {order.events.map((event, index) => (
          <EventLine key={index} event={event} />
        ))}
      </div>
    </details>
  );
}

function OrderView({
  shop,
  range,
  trace,
  version,
  initialKeyword = "",
}: {
  shop: Shop;
  version: number;
  range: Range;
  trace: (date: string, keyword: string) => void;
  initialKeyword?: string;
}) {
  const [keyword, search] = useState(initialKeyword);
  const [match, filter] = useState<Match | "all">("all");
  const [events, setEvents] = useState(false);
  const [page, go] = useState(1);
  const [eventPage, goEvent] = useState(1);
  const query = new URLSearchParams({
    view: "orders",
    shopKey: shop.shopKey,
    ...range,
    match,
    keyword,
    page: String(page),
    eventPage: String(eventPage),
  });
  const { data, error } = useReport<Orders>("?" + query, version);
  const summary = data?.summary;
  const unknownOrders = !data?.ordersComplete && summary?.total === 0;
  const unknownReturns = !data?.returnsComplete && data?.eventCount === 0;
  const count = events ? data?.eventCount : data?.total;
  const pages = count ? Math.ceil(count / (events ? 30 : data!.pageSize)) : 1;
  const index = events ? eventPage : page;
  const jump = events ? goEvent : go;
  return (
    <>
      <div className="ru-inline ru-filter">
        <button type="button" aria-pressed={!events} onClick={() => setEvents(false)}>
          周期订单 {value(unknownOrders ? null : summary?.total)}
        </button>
        <button type="button" aria-pressed={events} onClick={() => setEvents(true)}>
          期间退货 {value(unknownReturns ? null : data?.eventCount)}
        </button>
      </div>
      <div className="ru-note">
        {events
          ? "按退货发生日列出，包含跨期和未匹配原单的退货。退货记录不代表已退款。"
          : shop.platform === "wb"
            ? "按 WB 的 srid 追溯，明细金额为卖方折后价。退货记录不代表已退款。"
            : "按平台订单核对，多个包裹可能属于同一单。退货记录不代表已退款。"}
      </div>
      {data && data.warnings.length > 0 && (
        <details className="ru-warning">
          <summary>核对说明 · {data.warnings.length} 项</summary>
          {data.warnings.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
        </details>
      )}
      {!events && (
        <>
          <div className="ru-facts">
            <span>
              全期件数 <b>{value(unknownOrders ? null : summary?.units)}</b>
            </span>
            {shop.platform === "wb" ? (
              <span>
                购物篮 <b>{value(unknownOrders ? null : summary?.baskets)}</b>
              </span>
            ) : (
              <span>
                包裹 <b>{value(unknownOrders ? null : summary?.postings)}</b>
              </span>
            )}
          </div>
          <div className="ru-inline ru-filter">
            {(Object.keys(matches) as (Match | "all")[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={match === key}
                onClick={() => {
                  go(1);
                  filter(key);
                }}
              >
                {matches[key]} {value(unknownOrders ? null : summary?.[key === "all" ? "total" : key])}
              </button>
            ))}
          </div>
          <form
            className="ru-inline ru-search"
            onSubmit={(event) => {
              event.preventDefault();
              go(1);
              search(String(new FormData(event.currentTarget).get("keyword") || "").trim());
            }}
          >
            <input
              name="keyword"
              maxLength={160}
              type="search"
              defaultValue={keyword}
              aria-label="搜索平台订单"
              placeholder="搜索订单号、包裹号或 SKU"
              onChange={(event) => {
                if (!event.target.value) {
                  go(1);
                  search("");
                }
              }}
            />
            <button type="submit">
              <Search size={15} />
              搜索
            </button>
          </form>
        </>
      )}
      {error ? (
        <p className="ru-error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p role="status">正在读取订单记录…</p>
      ) : !count ? (
        <div className="ru-empty">
          {events ? "当前周期未查到退货记录。" : "未查到匹配的订单，请检查筛选条件与采集状态。"}
        </div>
      ) : events ? (
        data.periodEvents.map((event, i) => <EventLine key={i} event={event} trace={trace} />)
      ) : (
        data.rows.map((row, i) => <OrderRow order={row} key={row.orderId + ":" + i} />)
      )}
      {data && pages > 1 && (
        <div className="ru-inline ru-pagination">
          <span>共 {count} 条</span>
          <button type="button" disabled={index <= 1} onClick={() => jump(index - 1)}>
            上一页
          </button>
          {index} / {pages}
          <button type="button" disabled={index >= pages} onClick={() => jump(index + 1)}>
            下一页
          </button>
        </div>
      )}
    </>
  );
}
