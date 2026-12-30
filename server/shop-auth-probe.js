// Only these identity endpoints are called. Never use the fulfillment client or follow redirects.
const OZON_INFO = "https://api-seller.ozon.ru/v1/seller/info";
const OZON_ROLES = "https://api-seller.ozon.ru/v1/roles";
const OZON_TOKEN = "https://api-performance.ozon.ru/api/client/token";
const WB_INFO = "https://common-api.wildberries.ru/api/v1/seller-info";

const text = (value) => typeof value === "string" ? value.trim() : "";

export class ProbeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function request(fetchImpl, url, label, headers, body) {
  const response = await fetchImpl(url, {
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    method: body ? "POST" : "GET",
    headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok || response.redirected) {
    // Never forward an upstream diagnostic body, which may echo the submitted key.
    await response.body?.cancel().catch(() => {});
    if (response.status === 401) throw new ProbeError("unauthorized", label + "凭据无效或已过期，请更新授权。");
    if (response.status === 403) throw new ProbeError("forbidden", label + "权限不足，请检查授权范围。");
    if (response.status === 429) throw new ProbeError("rate_limit", label + "验证次数已达平台限制，请稍后再试。");
    if ([400, 422].includes(response.status)) throw new ProbeError("invalid", label + "授权信息不正确，请检查后重试。");
    throw new ProbeError("unavailable", label + "验证服务暂不可用，请稍后再试。");
  }
  const data = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data) || data.error) {
    throw new ProbeError("unavailable", label + "未返回有效的验证结果。");
  }
  return data;
}

const ozonMethods = [
  ["/v1/analytics/data", "经营分析"],
  ["/v4/posting/fbs/list", "FBS 订单"],
  ["/v3/posting/fbo/list", "FBO 订单"],
  ["/v4/product/info/stocks", "商品库存"],
  ["/v1/returns/list", "退货"],
  ["/v1/finance/accrual/by-day", "每日费用"],
];

async function ozonSeller(fetchImpl, clientId, apiKey, now) {
  const headers = { "Client-Id": clientId, "Api-Key": apiKey };
  const info = await request(fetchImpl, OZON_INFO, "Ozon 卖家", headers, {});
  const company = info.company ?? info.result?.company;
  const name = text(company?.name) || text(company?.legal_name);
  if (!name) throw new ProbeError("unavailable", "Ozon 未返回卖家名称，无法确认店铺身份。");
  const seller = { id: clientId, name, expiresAt: "", capabilities: [] };
  let result;
  try {
    result = await request(fetchImpl, OZON_ROLES, "Ozon 密钥权限", headers, {});
  } catch (error) {
    if (!(error instanceof ProbeError) || error.code !== "forbidden") throw error;
    return { ...seller, warning: "卖家身份已验证，无权查询密钥期限和接口权限。" };
  }
  const { roles, expires_at } = result.result ?? result;
  const expiry = Date.parse(text(expires_at));
  if (Number.isFinite(expiry)) {
    if (expiry <= now) throw new ProbeError("unauthorized", "Ozon 卖家密钥已过期，请更新授权。");
    seller.expiresAt = new Date(expiry).toISOString();
  }
  const methods = new Set();
  for (const role of Array.isArray(roles) ? roles : []) {
    if (Array.isArray(role?.methods)) for (const method of role.methods) methods.add(text(method));
  }
  seller.capabilities = ozonMethods.filter(([path]) => methods.has(path)).map(([, label]) => label);
  if (!seller.expiresAt) seller.warning = "卖家身份已验证，未取得密钥有效期。";
  return seller;
}

async function probeOzon(input, fetchImpl, now) {
  const clientId = text(input.clientId);
  const apiKey = text(input.apiKey);
  const adClientId = text(input.adClientId);
  const adSecret = text(input.adSecret);
  if (Boolean(apiKey) !== Boolean(clientId)) throw new ProbeError("invalid", "请同时填写 Ozon 卖家编号和密钥。");
  if (Boolean(adClientId) !== Boolean(adSecret)) throw new ProbeError("invalid", "请同时填写 Ozon 广告账号和密钥。");
  if (!clientId && !adClientId) throw new ProbeError("invalid", "请填写 Ozon 卖家或广告授权。");
  const result = {};
  if (clientId) result.seller = await ozonSeller(fetchImpl, clientId, apiKey, now);
  if (adClientId) {
    const auth = await request(fetchImpl, OZON_TOKEN, "Ozon 广告", {}, {
      client_id: adClientId, client_secret: adSecret, grant_type: "client_credentials",
    });
    if (!text(auth.access_token)) throw new ProbeError("unauthorized", "Ozon 广告授权未通过，请检查广告账号和密钥。");
    // expires_in is the short-lived access token's TTL, not the secret's lifetime.
    result.ad = { id: adClientId };
  }
  return result;
}

const wbTypes = new Map([[1, "basic"], [3, "personal"], [4, "service"]]);
const wbCategories = [
  [1, "商品内容"], [2, "分析"], [3, "价格与折扣"], [4, "订单履约"], [5, "统计"], [6, "广告推广"],
  [7, "问答与评价"], [9, "买家聊天"], [10, "供货"], [11, "买家退货"], [12, "文档"], [13, "财务"],
  [16, "用户管理"], [30, "只读"],
];

function wbClaims(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error();
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!text(claims.sid) || !Number.isSafeInteger(claims.exp) || !Number.isFinite(new Date(claims.exp * 1000).getTime())) {
      throw new Error();
    }
    return claims;
  } catch {
    throw new ProbeError("invalid", "WB 令牌格式、卖家标识或有效期不正确。");
  }
}

async function probeWb(input, fetchImpl, now) {
  const token = text(input.token);
  const claims = wbClaims(token);
  if (claims.exp * 1000 <= now) throw new ProbeError("unauthorized", "WB 令牌已过期，请更新授权。");
  if (claims.t === true || claims.acc === 2) throw new ProbeError("invalid", "请使用正式 WB 令牌，不能使用测试令牌。");
  const type = wbTypes.get(claims.acc);
  if (input.tokenType && (!["personal", "service", "basic"].includes(input.tokenType) || (type && type !== input.tokenType))) {
    throw new ProbeError("invalid", "WB 令牌类型与所选类型不符，请核对。");
  }
  // Unverified claims may reject an input early. They never establish seller identity on their own.
  const info = await request(fetchImpl, WB_INFO, "WB 卖家", { Authorization: token });
  const id = text(info.sid).toLowerCase();
  const name = text(info.name) || text(info.tradeMark);
  if (!id || !name) throw new ProbeError("unavailable", "WB 未返回完整的卖家身份。");
  if (id !== text(claims.sid).toLowerCase()) throw new ProbeError("invalid", "WB 返回的卖家与令牌不一致，请核对。");
  const mask = Number.isSafeInteger(claims.s) && claims.s >= 0 ? claims.s : 0;
  const capabilities = wbCategories.filter(([bit]) => mask & (1 << bit)).map(([, label]) => label);
  const seller = { id, name, expiresAt: new Date(claims.exp * 1000).toISOString(), capabilities };
  if (!(mask & (1 << 30))) seller.warning = "未检测到只读标记，建议使用权限最小的 WB 只读令牌。";
  return { seller };
}

export async function probeShopAuth(input, { fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  try {
    let result;
    if (input?.platform === "ozon") result = await probeOzon(input, fetchImpl, now);
    else if (input?.platform === "wb") result = await probeWb(input, fetchImpl, now);
    else throw new ProbeError("invalid", "不支持该店铺平台。");
    const fields = [result.seller?.name, result.seller?.id, result.ad?.id].filter(Boolean);
    const secrets = [input.apiKey, input.token, input.adSecret].map(text).filter(Boolean);
    if (fields.some((value) => secrets.some((secret) => value.includes(secret)))) {
      throw new ProbeError("invalid", "店铺身份信息异常，请检查授权配置。");
    }
    return result;
  } catch (error) {
    if (error instanceof ProbeError) throw error;
    throw new ProbeError("unavailable", "无法完成平台验证，请检查网络或稍后重试。");
  }
}
