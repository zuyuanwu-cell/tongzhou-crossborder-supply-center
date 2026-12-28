import React from "react";
import { fetchAfterSales, fetchAfterSalesSummary } from "./api";
import type { AfterSalesPayload, AfterSalesTicket } from "./api";

type Feed = {
  owner: string;
  mode: "summary" | "list";
  summary?: AfterSalesPayload["summary"];
  tickets?: AfterSalesTicket[];
  loadedAt: number;
  pending: boolean;
  slow: boolean;
  error: string;
};

// Each tab has a separate server-authorized scope. Only the visible list needs ticket data.
export function useAfterSalesList(owner: string, mine: boolean, enabled: boolean, showList: boolean, revision: number) {
  const mode = showList ? "list" : "summary";
  const [feed, setFeed] = React.useState<Feed>();
  React.useEffect(() => {
    if (!enabled) {
      setFeed(undefined);
      return;
    }
    let stopped = false;
    let inFlight: AbortController | undefined;
    let retry: number | undefined;
    const empty: Feed = { owner, mode, loadedAt: 0, pending: true, slow: false, error: "" };
    async function load() {
      if (stopped || inFlight) return;
      window.clearTimeout(retry);
      const request = new AbortController();
      inFlight = request;
      setFeed(previous => previous?.owner === owner && previous.mode === mode
        ? { ...previous, pending: true, slow: false, error: "" } : empty);
      const slow = window.setTimeout(() => {
        if (!stopped) setFeed(previous => previous && { ...previous, slow: true });
      }, 900);
      const timeout = window.setTimeout(() => request.abort(), 30_000);
      try {
        const result: Pick<AfterSalesPayload, "summary"> & { tickets?: AfterSalesTicket[] } = showList
          ? await fetchAfterSales({ mine, status: "all" }, request.signal)
          : await fetchAfterSalesSummary(mine, request.signal);
        if (stopped) return;
        const { tickets } = result;
        if (showList && (!Array.isArray(tickets) || tickets.length !== result.summary.total)) {
          throw new Error("售后列表未完整返回，请重新读取。");
        }
        setFeed({ ...empty, summary: result.summary, tickets, loadedAt: Date.now(), pending: false });
      } catch (reason) {
        if (stopped) return;
        const denied = [401, 403].includes((reason as { status?: number })?.status ?? 0);
        const message = request.signal.aborted ? "售后数据读取超时，正在自动重试。"
          : reason instanceof Error ? reason.message : "读取售后单失败。";
        setFeed(previous => ({
          ...(denied ? empty : previous || empty), pending: false, slow: false, error: message,
        }));
        if (request.signal.aborted) retry = window.setTimeout(load, 2500);
      } finally {
        window.clearTimeout(timeout);
        window.clearTimeout(slow);
        inFlight = undefined;
      }
    }
    void load();
    const refreshVisible = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(refreshVisible, 30_000);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      stopped = true;
      inFlight?.abort();
      window.clearInterval(timer);
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [owner, mine, enabled, mode, showList, revision]);
  return enabled && feed?.owner === owner && feed.mode === mode ? feed : undefined;
}

// Search the same full snapshot that the default list renders. Changing a filter
// must never select an earlier independently cached server response.
export function visibleAfterSalesTickets(tickets: AfterSalesTicket[], status: string, keyword: string) {
  const query = keyword.trim().toLowerCase();
  return tickets.filter(ticket =>
    (status === "all" || ticket.status === status) &&
    (!query || [ticket.id, ticket.originalOrderNumber, ticket.shopAlias, ticket.platformShopName,
      ticket.primaryReason, ticket.secondaryReason].some(value => value?.toLowerCase().includes(query)))
  ).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
}
