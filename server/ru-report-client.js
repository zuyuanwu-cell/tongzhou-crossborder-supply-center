// Read-only platform reports. No dependency on the Ozon fulfillment client or the WMS.
const ozon = "https://api-seller.ozon.ru";
const wbStats = "https://statistics-api.wildberries.ru";
const wbAnalytics = "https://seller-analytics-api.wildberries.ru";
const dayMs = 86400000;
const maxPages = 250;
const maxRows = 100000;
const maxResponse = 32 * 1024 * 1024;

class ReportError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function check(ok, message = "平台响应不完整，未更新本次数据。") {
  if (!ok) throw new ReportError("incomplete", message);
}
const text = (value) => (typeof value === "string" ? value.trim() : "");
function id(value) {
  if (value == null) return "";
  const result = Number.isSafeInteger(value) ? String(value) : text(value);
  check(result.length <= 256 && !/[\u0000-\u001f\u007f]/.test(result));
  return result;
}
function number(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (!/^-?\d+(?:\.\d+)?$/.test(text(value))) return null;
  return Number.isFinite(Number(value)) ? Number(value) : null;
}
function count(value) {
  const amount = number(value);
  check(Number.isSafeInteger(amount) && amount > 0);
  return amount;
}
function currency(value) {
  const code = text(value).toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "";
}
function status(value) {
  return /^[\w-]{1,80}$/.test(text(value)) ? text(value).toLowerCase() : "unknown";
}
function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

// Both platforms report Russian activity. Unzoned WB timestamps are Moscow local time.
function moscow(value, from, to) {
  const raw = text(value);
  check(validDate(raw.slice(0, 10)));
  let key = raw;
  if (raw.length > 10) {
    const hasOffset = /(?:Z|[+-]\d\d:?\d\d)$/i.test(raw);
    const stamp = Date.parse(hasOffset ? raw : raw + "+03:00");
    check(Number.isFinite(stamp));
    key = new Date(stamp + 3 * 3600000).toISOString().slice(0, 10);
  }
  check(key >= from && key <= to, "平台返回日期超出查询范围，未覆盖原记录。");
  return key;
}
function dates(dateFrom, dateTo) {
  if (!validDate(dateFrom) || !validDate(dateTo) || dateFrom > dateTo || Date.parse(dateTo) - Date.parse(dateFrom) >= 7 * dayMs) {
    throw new ReportError("invalid", "请填写连续 1 至 7 天的有效日期。");
  }
  const result = [];
  for (let t = Date.parse(dateFrom); t <= Date.parse(dateTo); t += dayMs) result.push(new Date(t).toISOString().slice(0, 10));
  return result;
}
function once(seen, value) {
  check(value && !seen.has(value), "平台返回重复或缺失的标识，未更新本次数据。");
  check(seen.size < maxRows, "本次数据过多，请缩短查询周期。");
  seen.add(value);
}

// Preserve int64 identifiers before JS number conversion, including on Node 20.
// Consume entire quoted strings first so digits inside a string are never rewritten.
function parsePayload(raw) {
  if (!/\d{16}/.test(raw)) return JSON.parse(raw);
  const precise = raw.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (part) =>
    /^-?\d{16,}$/.test(part) ? '"' + part + '"' : part,
  );
  return JSON.parse(precise);
}
async function readResponse(response) {
  check(Number(response.headers.get("content-length") || 0) <= maxResponse && response.body);
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    check(length <= maxResponse, "平台返回数据过大，请缩短日期范围。");
    chunks.push(chunk);
  }
  try {
    return parsePayload(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ReportError("incomplete", "平台返回内容无法解析，未更新本次数据。");
  }
}

function makeRequest({ fetchImpl, beforeRequest, clientId, apiKey, token }) {
  return async (origin, path, body, date) => {
    const credentials = origin === ozon ? { "Client-Id": clientId, "Api-Key": apiKey } : { Authorization: token };
    const options = body
      ? {
          method: "POST",
          headers: { ...credentials, "Content-Type": "application/json" },
          // last_id is an integer in the Ozon request schema. Never round the cursor via Number().
          body: JSON.stringify(body).replace(/"last_id":"(\d+)"/, '"last_id":$1'),
        }
      : { method: "GET", headers: credentials };
    const url = origin + path + (date ? "?dateFrom=" + date + "&flag=1" : "");
    // Scheduling and account revocation checks apply to every page, not just the first.
    await beforeRequest(path);
    try {
      const response = await fetchImpl(url, { ...options, redirect: "error", signal: AbortSignal.timeout(30000) });
      if (!response.ok || response.redirected || response.status !== 200) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 401) throw new ReportError("unauthorized", "平台凭据无效或已过期，请重新验权。");
        if (response.status === 403) throw new ReportError("forbidden", "平台报表权限或订阅不足。");
        if (response.status === 429) throw new ReportError("rate_limit", "平台限流，请等待下一轮同步。");
        if ([400, 422].includes(response.status)) throw new ReportError("invalid", "平台拒绝了查询参数或日期范围。");
        throw new ReportError("unavailable", "平台报表服务暂不可用。");
      }
      const data = await readResponse(response);
      check(data && typeof data === "object" && !data.error);
      return data;
    } catch (error) {
      if (error instanceof ReportError) throw error;
      throw new ReportError("unavailable", "请求平台报表失败，请稍后再试。");
    }
  };
}

function ozonWindow(days) {
  return {
    since: new Date(days[0] + "T00:00:00+03:00").toISOString(),
    to: new Date(days.at(-1) + "T23:59:59.999+03:00").toISOString(),
  };
}

async function ozonDaily({ days, request, warnings, money, traffic }) {
  const metrics = ["revenue", "ordered_units"];
  if (traffic) metrics.push("hits_view", "session_view", "hits_view_pdp", "hits_tocart", "cancellations", "returns");
  else warnings.add("按基础权限读取下单金额和件数，未请求高级流量指标。");
  const response = await request(ozon, "/v1/analytics/data", {
    date_from: days[0],
    date_to: days.at(-1),
    dimension: ["day"],
    metrics,
    limit: 1000,
    offset: 0,
  });
  // The only dimension is day. At most seven values can be returned, well below the page limit.
  const rows = response.result?.data;
  check(Array.isArray(rows) && rows.length <= days.length);
  const seen = new Set();
  const daily = rows.map((row) => {
    const date = text(row?.dimensions?.[0]?.id);
    check(days.includes(date) && Array.isArray(row.metrics) && row.metrics.length === metrics.length);
    once(seen, date);
    const values = row.metrics.map(number);
    check(values.some((v) => v !== null));
    if (values.includes(null)) warnings.add("部分日报指标缺失，已保留为空。");
    const [
      orderedAmount,
      orderedUnits,
      impressions = null,
      visitors = null,
      opens = null,
      cart = null,
      cancellations = null,
      returns = null,
    ] = values;
    return { date, currency: money, orderedAmount, orderedUnits, impressions, visitors, opens, cart, cancellations, returns };
  });
  if (daily.length < days.length) warnings.add("部分日期未返回日报，不按零处理。");
  if (!money) warnings.add("Ozon 日报未标明币种，金额仅供单店核对。");
  return { daily };
}

function postingItem(product, warnings) {
  const sku = id(product?.sku);
  const offerId = id(product?.offer_id);
  const quantity = count(product?.quantity);
  check(sku || offerId);
  const unit = number(product.price?.amount ?? product.price);
  const code = currency(product.price?.currency ?? product.currency_code);
  const valid = unit !== null && unit >= 0 && code && Number.isFinite(unit * quantity);
  if (!valid) warnings.add("部分包裹缺少明确单价或币种，金额留空。");
  return { sku, offerId, quantity, amount: valid ? Number((unit * quantity).toFixed(6)) : null, currency: code };
}

async function ozonDetails({ days, request, module, warnings }) {
  const fbo = module === "fbo";
  const returns = module === "returns";
  const path = returns ? "/v1/returns/list" : fbo ? "/v3/posting/fbo/list" : "/v4/posting/fbs/list";
  const { since, to } = ozonWindow(days);
  const seen = new Set(),
    cursors = new Set(),
    rows = [];
  let cursor = "";
  for (let page = 0; page < maxPages; page++) {
    const response = await request(
      ozon,
      path,
      returns
        ? {
            filter: { logistic_return_date: { time_from: since, time_to: to } },
            limit: 500,
            last_id: cursor || 0,
          }
        : { filter: { since, to }, cursor, sort_dir: "ASC", limit: 100 },
    );
    const batch = returns ? response.returns : response.postings;
    check(Array.isArray(batch) && batch.length <= (returns ? 500 : 100) && typeof response.has_next === "boolean");
    for (const row of batch) {
      const orderId = id(row?.order_id),
        orderNo = id(row?.order_number),
        postingNo = id(row?.posting_number);
      if (returns) {
        const key = id(row?.id);
        once(seen, key);
        const date = moscow(row.logistic?.return_date, days[0], days.at(-1));
        const sku = id(row.product?.sku);
        check(sku && (orderId || orderNo || postingNo));
        rows.push({
          id: key,
          date,
          kind: "return",
          orderId,
          orderNo,
          postingNo,
          sku,
          quantity: count(row.product.quantity),
          amount: null,
          currency: currency(row.product.price?.currency_code),
          status: status(row.visual?.status?.sys_name),
        });
      } else {
        once(seen, postingNo);
        check((orderId || orderNo) && Array.isArray(row.products) && row.products.length);
        const state = status(row.status);
        check(state !== "unknown");
        const date = moscow(fbo ? row.created_at : row.in_process_at, days[0], days.at(-1));
        rows.push({
          date,
          orderId,
          orderNo,
          postingNo,
          parentPostingNo: id(row.parent_posting_number),
          fulfillment: fbo ? "FBO" : "FBS",
          status: state,
          cancelled: state === "cancelled" || state === "cancelled_from_split_pending",
          platformWarehouse: fbo,
          items: row.products.map((item) => postingItem(item, warnings)),
        });
      }
    }
    if (!response.has_next) {
      if (returns) warnings.add("按实际退货日记录退货件数，商品原价不能代表退款金额。");
      else warnings.add((fbo ? "FBO 按包裹创建日" : "FBS 按开始处理日") + "归集，包裹商品金额不代表结算收入。");
      return returns ? { events: rows } : { orders: rows };
    }
    check(batch.length);
    cursor = returns ? id(batch.at(-1).id) : text(response.cursor);
    check(returns ? /^[1-9]\d{0,18}$/.test(cursor) : cursor.length <= 4096);
    once(cursors, cursor);
  }
  throw new ReportError("incomplete", "平台分页超过上限，请缩短查询周期。");
}

async function wbDaily({ days, request, warnings }) {
  const daily = [];
  for (const date of days) {
    const seen = new Set();
    const metrics = {
      orderSum: 0,
      orderCount: 0,
      openCount: 0,
      cartCount: 0,
      buyoutCount: 0,
      cancelCount: 0,
    };
    const limit = 1000;
    let code = "";
    for (let offset = 0; ; offset += limit) {
      check(offset <= maxRows, "WB 商品分页超过上限。");
      const { data } = await request(wbAnalytics, "/api/analytics/v3/sales-funnel/products", {
        selectedPeriod: { start: date, end: date },
        skipDeletedNm: false,
        limit,
        offset,
      });
      check(Array.isArray(data?.products) && data.products.length <= limit);
      const pageCurrency = currency(data.currency);
      if (offset) check(code === pageCurrency, "WB 统计分页币种不一致。");
      code = pageCurrency;
      for (const product of data.products) {
        once(seen, id(product?.product?.nmId));
        const stats = product?.statistic?.selected;
        check(stats && (!stats.period || (stats.period.start === date && stats.period.end === date)));
        check(Object.keys(metrics).some((key) => number(stats[key]) !== null));
        for (const key of Object.keys(metrics)) {
          const value = number(stats[key]);
          if (value === null) {
            warnings.add("部分商品缺少漏斗指标，对应汇总值留空。");
            metrics[key] = null;
          } else if (metrics[key] !== null) {
            metrics[key] += value;
            check(Number.isFinite(metrics[key]));
          }
        }
      }
      if (data.products.length < limit) break;
    }
    if (!seen.size) {
      warnings.add("部分日期未返回商品漏斗，不按零处理。");
      continue;
    }
    if (!code) warnings.add("WB 漏斗未标明币种，金额仅供单店核对。");
    daily.push({
      date,
      currency: code,
      orderedAmount: metrics.orderSum === null ? null : Number(metrics.orderSum.toFixed(6)),
      orderedUnits: metrics.orderCount,
      impressions: null,
      visitors: null,
      opens: metrics.openCount,
      cart: metrics.cartCount,
      buyouts: metrics.buyoutCount,
      cancellations: null,
      returns: null,
      cancellationsAndReturns: metrics.cancelCount,
    });
  }
  warnings.add("WB 漏斗按下单日归集，取消和退货为合计，后续可能回补。");
  return { daily };
}

async function wbDetails({ days, request, module, warnings, money }) {
  const sales = module === "sales";
  const path = sales ? "/api/v1/supplier/sales" : "/api/v1/supplier/orders";
  const seen = new Set(),
    rows = [];
  for (const date of days) {
    // flag=1 selects an event date. flag=0 is a last-change feed with different pagination.
    const batch = await request(wbStats, path, null, date);
    check(Array.isArray(batch) && batch.length <= maxRows - rows.length);
    for (const row of batch) {
      moscow(row?.date, date, date);
      const orderId = id(row.srid);
      const sku = id(row.nmId);
      check(orderId && sku);
      const unit = number(row.priceWithDisc);
      // WB may deliver temporary zeros for unfinalized payments.
      const amount = unit === null || unit === 0 ? null : Math.abs(unit);
      if (amount === null) warnings.add("部分折后价未回传或暂为零，金额留空。");
      if (sales) {
        const saleId = id(row.saleID);
        once(seen, saleId);
        check(/^[SR].+/.test(saleId), "WB 销退标识无法识别。");
        const kind = saleId.startsWith("R") ? "return" : "sale";
        rows.push({
          id: saleId,
          date,
          kind,
          orderId,
          orderNo: "",
          postingNo: "",
          sku,
          quantity: 1,
          amount,
          currency: money,
          status: kind,
        });
      } else {
        once(seen, orderId);
        check(typeof row.isCancel === "boolean");
        const warehouse = text(row.warehouseType);
        const fulfillment = warehouse === "Склад WB" ? "FBW" : warehouse === "Склад продавца" ? "FBS" : "其他";
        if (fulfillment === "其他") warnings.add("部分 WB 订单未识别仓库类型。");
        rows.push({
          date,
          orderId,
          orderNo: "",
          postingNo: "",
          basketId: id(row.gNumber),
          fulfillment,
          platformWarehouse: fulfillment === "FBW",
          cancelled: row.isCancel,
          status: row.isCancel ? "cancelled" : "ordered",
          items: [{ sku, offerId: id(row.supplierArticle), quantity: 1, amount, currency: money }],
        });
      }
    }
  }
  if (!money) warnings.add("WB 明细未标明币种，金额仅供单店核对。");
  warnings.add("采用卖方折后价，非买家支付或最终结算金额，平台数据可能延后修订。");
  if (sales) warnings.add("按销退事件日归集，退货金额以正数列示。");
  return sales ? { events: rows } : { orders: rows };
}

export async function fetchRuReport({
  platform,
  module,
  dateFrom,
  dateTo,
  clientId,
  apiKey,
  token,
  traffic = false,
  currency: reportCurrency = "",
  fetchImpl = globalThis.fetch,
  beforeRequest = async () => {},
} = {}) {
  const days = dates(text(dateFrom), text(dateTo));
  const isOzon = platform === "ozon";
  const allowed = isOzon ? ["daily", "fbs", "fbo", "returns"] : ["daily", "orders", "sales"];
  if (!["ozon", "wb"].includes(platform) || !allowed.includes(module) || (reportCurrency && !currency(reportCurrency))) {
    throw new ReportError("invalid", "不支持该平台、报表类型或币种。");
  }
  const auth = isOzon ? [clientId, apiKey] : [token];
  if (auth.some((part) => !text(part) || /[\u0000-\u001f\u007f]/.test(part))) {
    throw new ReportError("invalid", "请先配置有效的平台报表凭据。");
  }
  const request = makeRequest({ fetchImpl, beforeRequest, clientId: text(clientId), apiKey: text(apiKey), token: text(token) });
  const warnings = new Set();
  const load = isOzon ? (module === "daily" ? ozonDaily : ozonDetails) : module === "daily" ? wbDaily : wbDetails;
  const result = await load({ days, request, module, warnings, money: currency(reportCurrency), traffic: traffic === true });
  // Reject unexpected echoes even inside a whitelisted upstream identifier.
  const secret = text(isOzon ? apiKey : token);
  for (const row of result.orders || result.events || []) {
    for (const record of [row, ...(row.items || [])]) {
      check(!Object.values(record).some((field) => typeof field === "string" && field.includes(secret)));
    }
  }
  if (warnings.size) result.warning = [...warnings].join("");
  return result;
}
