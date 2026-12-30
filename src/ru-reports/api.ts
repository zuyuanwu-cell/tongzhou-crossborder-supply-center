import { useEffect, useState } from "react";
import { requestJson, watchReportSession } from "../api";

export const endpoint = "/api/ru-reports";
export const labels = { ozon: "Ozon", wb: "WB" };
export const moduleNames = {
  daily: "经营日报",
  fbs: "FBS 订单",
  fbo: "FBO 订单",
  returns: "退货",
  orders: "订单",
  sales: "销售与退货",
};
export const stateNames = {
  idle: "待采集",
  queued: "排队中",
  running: "采集中",
  success: "已完成",
  failed: "失败",
};
type Module = {
  module: keyof typeof moduleNames;
  state: keyof typeof stateNames;
  message: string;
  lastSuccessAt: string;
  dateFrom: string;
  dateTo: string;
};
export type Shop = {
  shopKey: string;
  shopCode: string;
  platform: keyof typeof labels;
  name: string;
  rawName: string;
  enabled: boolean;
  modules: Module[];
};
export type Access = { canOrder: boolean; canManage: boolean; enabled: boolean; today: string; shops: Shop[] };
export type Range = { dateFrom: string; dateTo: string };
type Value = number | null;
export type Day = {
  date: string;
  official: null | {
    date: string;
    currency: string;
    orderedAmount: Value;
    orderedUnits: Value;
    impressions: Value;
    visitors: Value;
    opens: Value;
    cart: Value;
    buyouts?: Value;
    cancellationsAndReturns?: Value;
    cancellations?: Value;
    returns?: Value;
  };
  current: null | {
    payLocal: Value;
    currency: string;
    orderCount: Value;
    paySource: string;
    systemOrderCount: Value;
  };
  warning: string;
  updatedAt: string;
};
export type Movement = {
  id: string;
  date: string;
  kind: "sale" | "return";
  orderId: string;
  orderNo: string;
  postingNo: string;
  sku: string;
  quantity: Value;
  amount: Value;
  currency: string;
  status: string;
  orderDate?: string;
  reason?: string;
};
export type Match = "matched" | "review" | "exempt";
export type Order = {
  date: string;
  orderId: string;
  orderNo: string;
  basketId?: string;
  postings: string[];
  fulfillment: string;
  status: string;
  match: Match;
  reason: string;
  items: { sku: string; offerId: string; quantity: Value; amount: Value; currency: string }[];
  wms: string[];
  miaoshou: string[];
  events: Movement[];
  refunds: { id: string; date: string; amount: number; currency: string }[];
};
export type Orders = {
  rows: Order[];
  summary: Record<Match | "total" | "units" | "baskets" | "postings" | "returns", Value>;
  page: number;
  pageSize: number;
  total: number;
  warnings: string[];
  ordersComplete: boolean;
  returnsComplete: boolean;
  periodEvents: Movement[];
  eventCount: number;
};

// Changing shop, period, permissions or session must never leave old rows visible.
export function useReport<T>(query: string, version = 0): { data?: T; error?: string } {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const [session, change] = useState(0);
  useEffect(() => watchReportSession(() => change((value) => value + 1)), []);
  const key = JSON.stringify([query, version, session]);
  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    requestJson<T>(endpoint + query, { signal: controller.signal, cache: "no-store" })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, error: error.message || "无法读取平台核对数据" });
      });
    return () => controller.abort();
  }, [key, query]);
  return result?.key === key ? result : {};
}

export function shift(date: string, n: number) {
  const ms = Date.parse(date);
  return Number.isFinite(ms) ? new Date(ms + n * 86400000).toISOString().slice(0, 10) : "";
}
export function validPeriod({ dateFrom, dateTo }: Range, today: string, limit: number) {
  if (!dateFrom || !dateTo) return "请选择开始和结束日期。";
  if (dateFrom > dateTo) return "结束日期不能早于开始日期。";
  if (dateTo > today) return "不能选择莫斯科时间的未来日期。";
  if (dateFrom < shift(dateTo, 1 - limit)) return "每次最多选择 " + limit + " 天。";
  return "";
}
export function stamp(iso: string) {
  return iso
    ? new Date(iso).toLocaleString("zh-CN", {
        timeZone: "Europe/Moscow",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";
}
