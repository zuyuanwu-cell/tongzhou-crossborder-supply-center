import { useEffect, useState } from "react";
import { ChevronRight, KeyRound } from "lucide-react";
import { shopAuth, type AuthList, type AuthRow } from "./shop-auth-api";
import "./shop-auth.css";

export const authUrl = "#shop-center?tab=auth";
export const platformLabel = { ozon: "Ozon", wb: "WB" };

export function authState(row: AuthRow) {
  if (row.status === "paused") return { label: "已停用", tone: "quiet" };
  if (row.status === "revoked") return { label: "已撤销", tone: "quiet" };
  if (row.status === "registered") return { label: "仅登记", tone: "quiet" };
  if (row.daysLeft !== null && row.daysLeft <= 0) return { label: "已过期", tone: "danger" };
  if (row.error) return { label: "卖家验证失败", tone: "danger" };
  if (row.adError) return { label: "广告验证失败", tone: "danger" };
  if (row.daysLeft !== null && row.daysLeft <= 30) return { label: "即将到期", tone: "warning" };
  if (row.warning || !row.checkedAt) return { label: "待核对", tone: "warning" };
  return { label: "已验证", tone: "good" };
}

export const expiring = (r: AuthRow) =>
  r.status === "active" && r.daysLeft !== null && r.daysLeft > 0 && r.daysLeft <= 30;
export const unknownExpiry = (r: AuthRow) => r.status === "active" && r.daysLeft === null;
export const needsAttention = (r: AuthRow) => ["danger", "warning"].includes(authState(r).tone);

export function useShopAuth(allowed: boolean, reload: number) {
  const [data, update] = useState<AuthList>();
  const [error, fail] = useState("");
  useEffect(() => {
    update(undefined);
    fail("");
    if (!allowed) return;
    const controller = new AbortController();
    shopAuth
      .list(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) update(list);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message || "读取平台授权失败");
      });
    return () => controller.abort();
  }, [allowed, reload]);
  return { data: allowed ? data : undefined, error, update };
}

export function AuthOverview({ rows, history, tasks }: { rows: AuthRow[]; history: boolean; tasks: boolean }) {
  const alerts = rows.filter(needsAttention).length;
  const due = rows.filter(expiring).length;
  const expired = rows.filter((r) => r.status === "active" && r.daysLeft !== null && r.daysLeft <= 0).length;
  const unknown = rows.filter(unknownExpiry).length;
  return (
    <div className="sa-overview">
      <KeyRound size={17} />
      <b>Ozon / WB 授权</b>
      <a href={authUrl}>
        全部 <strong>{rows.length}</strong>
      </a>
      <a href={authUrl + "&filter=attention"} data-tone={alerts ? "warning" : undefined}>
        待处理 <strong>{alerts}</strong>
      </a>
      <a href={authUrl + "&filter=expired"} data-tone={expired ? "danger" : undefined}>
        已过期 <strong>{expired}</strong>
      </a>
      <a href={authUrl + "&filter=expiring"} data-tone={due ? "warning" : undefined}>
        30 天内到期 <strong>{due}</strong>
      </a>
      {unknown > 0 && (
        <a href={authUrl + "&filter=unknown"}>
          期限未知 <strong>{unknown}</strong>
        </a>
      )}
      <a className="sa-more" href={authUrl + (history ? "&filter=history" : tasks ? "&filter=attention" : "")}>
        {history ? "授权变更记录" : tasks ? "处理授权异常" : "管理授权"} <ChevronRight size={15} />
      </a>
    </div>
  );
}
