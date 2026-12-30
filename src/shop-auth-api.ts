import { requestJson } from "./api";

export type Platform = "ozon" | "wb";
export type AuthInput = {
  id?: string;
  version?: number;
  platform: Platform;
  code: string; // 运营编号；同平台+编号更新
  name?: string;
  shopCode?: string; // 档案编号 TZ-SHOP-…
  legacyId?: string; // 只引用现有 Ozon 履约连接
  clientId?: string;
  apiKey?: string;
  adClientId?: string;
  adSecret?: string;
  tokenType?: "personal" | "service" | "basic";
  token?: string;
  registerOnly?: boolean;
};
export type AuthRow = {
  id: string;
  version: number;
  platform: Platform;
  code: string;
  name: string;
  shopCode: string;
  legacyId: string;
  sellerId: string;
  sellerName: string;
  adClientId: string;
  tokenType?: AuthInput["tokenType"];
  status: "active" | "paused" | "revoked" | "registered";
  expiresAt: string;
  daysLeft: number | null;
  checkedAt: string;
  adCheckedAt: string;
  capabilities: string[];
  warning: string;
  error: string;
  adError: string;
};
export type AuthList = {
  rows: AuthRow[];
  legacy: { id: string; name: string; clientId: string; enabled: boolean }[];
  events: { at: string; code: string; platform: Platform; actor: string; action: string }[];
};
export type AuthPreview = {
  ticket: string;
  done: boolean;
  rows: {
    index: number;
    linking: boolean;
    code: string;
    name: string;
    shopCode: string;
    platform: Platform;
    action: string;
    sellerId: string;
    sellerName: string;
    adClientId: string;
    expiresAt: string;
    warning: string;
    error: string;
    pending: boolean;
  }[];
};
export type AuthBatch = {
  rows?: AuthInput[];
  file?: { platform: Platform; fileName: string; base64: string };
  wbConfirmed?: boolean; // WB 令牌适用主体与部署方式已确认
};
const path = "/api/shop-authorizations";
function post<T>(data: object) {
  return requestJson<T>(path, { method: "POST", body: JSON.stringify(data) });
}
export const shopAuth = {
  list: (signal?: AbortSignal) => requestJson<AuthList>(path, { signal }),
  template: (platform: Platform) => post<{ base64: string }>({ action: "template", platform }),
  preview: (batch: AuthBatch) => post<AuthPreview>({ action: "preview", ...batch }),
  poll: (ticket: string) => post<AuthPreview>({ action: "poll", ticket }),
  cancel: (ticket: string) => post<unknown>({ action: "cancel", ticket }),
  confirm: (ticket: string, indexes: number[], adConfirmed: boolean, linkConfirmed: boolean) =>
    post<AuthList>({ action: "confirm", ticket, indexes, adConfirmed, linkConfirmed }),
  change: (row: AuthRow, action: "pause" | "resume" | "revoke" | "verify" | "unlink" | "removeAd") =>
    post<AuthList>({ action, id: row.id, version: row.version }),
};
