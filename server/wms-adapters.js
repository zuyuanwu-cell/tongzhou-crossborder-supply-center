import crypto from "node:crypto";
import { selfIds } from "./ru-warehouse-scope.js";
import { readYunOperationFee } from "./after-sales-operation-fee.js";
import { isSecondRussianWarehouse } from "./ru-order-window.js";
import { fetch as undiciFetch } from "undici";
import { addBusinessDays, dateKeyInTimezone } from "./date-time.js";
import { decodeYunDailyRentWorkbook } from "./yun-warehouse-rent-detail.js";

if (!globalThis.fetch) globalThis.fetch = undiciFetch;

function md5(input) {
  return crypto.createHash("md5").update(input, "utf8").digest("hex");
}

function compactObject(value) {
  return JSON.stringify(value ?? {});
}

function getEnv(name) {
  return process.env[name] || "";
}

function wmsTimeoutMs() {
  const value = Number(process.env.WMS_REQUEST_TIMEOUT_MS || 25000);
  return Number.isFinite(value) && value > 1000 ? value : 25000;
}

function wmsOrderMaxPages() {
  const value = Number(process.env.WMS_ORDER_MAX_PAGES || 200);
  return Number.isFinite(value) && value > 0 ? Math.min(200, Math.floor(value)) : 200;
}

function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || "").replace(/\/$/, "");
}

function normalizeYunEndpoint(baseUrl) {
  const normalized = normalizeBaseUrl(baseUrl);
  if (/\/default\/svc\/wsdl$/i.test(normalized)) return normalized.replace(/\/wsdl$/i, "/web-service");
  if (/\/default\/svc\/web-service$/i.test(normalized)) return normalized;
  try {
    const url = new URL(normalized);
    if (!url.pathname || url.pathname === "/" || /^\/api-doc(?:\/index\.php)?\/?$/i.test(url.pathname)) {
      return `${url.origin}/default/svc/web-service`;
    }
  } catch {
    // Keep the configured value when it is not a full URL; the request layer will surface the real error.
  }
  return normalized;
}

async function postJson(url, body, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), wmsTimeoutMs());
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: compactObject(body),
    signal: controller.signal,
  });
  let text = "";
  try {
    text = await response.text();
  } finally {
    clearTimeout(timer);
  }
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(`WMS request failed ${response.status}: ${text.slice(0, 180)}`);
  }
  return payload;
}

async function postText(url, body, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), wmsTimeoutMs());
  let response;
  let text;
  try {
    response = await fetch(url, { method: "POST", headers, body, signal: controller.signal });
    text = await response.text();
  } catch (error) {
    if (controller.signal.aborted) {
      throw Object.assign(new Error("仓库接口请求超时", { cause: error }), { code: "WMS_READ_TIMEOUT" });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new Error(`WMS request failed ${response.status}: ${text.slice(0, 180)}`);
  }
  return text;
}

function listFromPayload(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.list)) return payload.data.list;
  if (Array.isArray(payload?.data?.records)) return payload.data.records;
  if (Array.isArray(payload?.data?.rows)) return payload.data.rows;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.result)) return payload.result;
  if (Array.isArray(payload?.result?.list)) return payload.result.list;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

function isSuccessfulPayload(payload) {
  const result = String(payload?.result || "").toLowerCase();
  const code = String(payload?.code || "").toLowerCase();
  return !result || result === "success" || code === "success";
}

function payloadMessage(payload) {
  return firstText(payload?.message, payload?.reason, payload?.msg, payload?.error) || "WMS returned an unsuccessful response";
}

function firstText(...values) {
  return values.find((value) => typeof value === "string" && value.trim())?.trim() || "";
}

const TRACKING_NUMBER_PLACEHOLDERS = new Set(["-", "--", "—", "暂无", "待补", "待填写", "n/a", "na", "null", "undefined"]);

function meaningfulTrackingNumber(value) {
  const trackingNumber = firstText(value);
  return TRACKING_NUMBER_PLACEHOLDERS.has(trackingNumber.toLowerCase()) ? "" : trackingNumber;
}

function fallbackYunTrackingNumber(referenceNo, retryNumber = 0) {
  const suffix = retryNumber > 0 ? `-R${retryNumber + 1}` : "";
  const prefix = "TZ-";
  const available = Math.max(1, 50 - prefix.length - suffix.length);
  return `${prefix}${firstText(referenceNo).slice(0, available)}${suffix}`;
}

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xmlUnescape(value) {
  return String(value ?? "")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function firstNumber(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function firstPositiveNumber(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
  }
  return 0;
}

function roundMoney(value, digits = 6) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function allocateOrderSalesAmount(items = [], orderAmount = 0) {
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) return [];
  const total = Math.max(0, Number(orderAmount) || 0);
  const explicitWeights = safeItems.map((item) => {
    const explicitLineTotal = firstPositiveNumber(
      item.order_sale_amount,
      item.line_sale_amount,
      item.line_amount,
      item.product_total_amount,
      item.total_price,
      item.sale_amount,
    );
    if (explicitLineTotal > 0) return explicitLineTotal;
    const quantity = firstNumber(item.quantity, item.qty, item.product_quantity);
    const unitPrice = firstPositiveNumber(item.unit_price, item.product_price, item.sale_price, item.price);
    return quantity > 0 && unitPrice > 0 ? quantity * unitPrice : 0;
  });
  const explicitTotal = explicitWeights.reduce((sum, value) => sum + value, 0);
  const quantityWeights = safeItems.map((item) => Math.max(0, firstNumber(item.quantity, item.qty, item.product_quantity)));
  const quantityTotal = quantityWeights.reduce((sum, value) => sum + value, 0);
  const weights = explicitTotal > 0 ? explicitWeights : quantityWeights;
  const weightTotal = explicitTotal > 0 ? explicitTotal : quantityTotal;

  // A missing order total must never fall back to item/unit prices. Several WMS
  // payloads expose catalogue or declared prices on the item, which are not the
  // amount actually paid by the customer. Keep those values as weights only.
  if (total <= 0) return safeItems.map(() => 0);
  if (weightTotal <= 0) {
    const evenShare = total / safeItems.length;
    return safeItems.map((_, index) => index === safeItems.length - 1
      ? roundMoney(total - roundMoney(evenShare) * (safeItems.length - 1))
      : roundMoney(evenShare));
  }

  let allocated = 0;
  return weights.map((weight, index) => {
    if (index === safeItems.length - 1) return roundMoney(total - allocated);
    const value = roundMoney(total * (weight / weightTotal));
    allocated = roundMoney(allocated + value);
    return value;
  });
}

function isoDateDaysAgo(days, timezone = "Asia/Shanghai") {
  return addBusinessDays(dateKeyInTimezone(new Date(), timezone), -Math.max(0, Number(days) || 0));
}

function formatDateTimeForWms(date) {
  return `${date} 00:00:00`;
}

function normalizeDateOnly(date) {
  if (!date) return dateKeyInTimezone(new Date(), "Asia/Shanghai");
  if (date instanceof Date) return dateKeyInTimezone(date, "Asia/Shanghai");
  return String(date).slice(0, 10);
}

function skuSuffix(sku) {
  const value = firstText(sku);
  const match = value.match(/^[A-Z]{2,5}-(.+)$/i);
  return match ? match[1] : value;
}

function normalizeCountryName(country) {
  const value = firstText(country);
  if (value === "俄罗斯") return "俄罗斯联邦";
  if (value === "印尼") return "印度尼西亚";
  return value;
}

function seaHeaders(body, appKey, appSecret) {
  const bodyMd5 = md5(compactObject(body));
  return {
    AppKey: appKey,
    Signature: md5(`${bodyMd5}${appSecret}`),
  };
}

function seaBody(body = {}) {
  return {
    requestTimestamp: Math.floor(Date.now() / 1000),
    ...body,
  };
}

function seaCredentials(connection) {
  const prefix = `WMS_${connection.id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
  return {
    baseUrl: normalizeBaseUrl(getEnv(`${prefix}_BASE_URL`) || connection.baseUrl),
    appKey: getEnv(`${prefix}_APP_KEY`) || connection.credentials?.appKey || connection.credentials?.clientId || getEnv("WMS_SEA_APP_KEY"),
    appSecret: getEnv(`${prefix}_APP_SECRET`) || connection.credentials?.appSecret || connection.credentials?.clientSecret || getEnv("WMS_SEA_APP_SECRET"),
    warehouseCode: getEnv(`${prefix}_WAREHOUSE_CODE`) || connection.warehouseCode || connection.warehouseId || connection.resolvedWarehouseId,
    warehouseId: getEnv(`${prefix}_WAREHOUSE_ID`) || connection.warehouseId || connection.warehouseCode,
  };
}

function hasSeaCredentials(credentials) {
  return Boolean(credentials.baseUrl && credentials.appKey && credentials.appSecret);
}

export function yunCredentials(connection) {
  const prefix = `WMS_${connection.id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
  return {
    baseUrl: normalizeYunEndpoint(getEnv(`${prefix}_BASE_URL`) || connection.baseUrl),
    appKey: getEnv(`${prefix}_APP_KEY`) || connection.credentials?.appKey || connection.credentials?.clientId,
    appToken: getEnv(`${prefix}_APP_TOKEN`) || connection.credentials?.token || connection.credentials?.appSecret || connection.credentials?.clientSecret,
    warehouseCode: getEnv(`${prefix}_WAREHOUSE_CODE`) || connection.warehouseCode,
  };
}

function hasYunCredentials(credentials) {
  return Boolean(credentials.baseUrl && credentials.appKey && credentials.appToken);
}

function configuredText(value) {
  const normalized = firstText(value);
  return normalized && !/^(待配置|待授权|未配置|undefined|null)$/i.test(normalized) ? normalized : "";
}

export function warehouseStockupCreateCapability(connection) {
  if (connection?.providerId === "sea_wms") {
    const credentials = seaCredentials(connection);
    const configured = hasSeaCredentials(credentials) && Boolean(configuredText(credentials.warehouseId || credentials.warehouseCode));
    return {
      supported: true,
      configured,
      documentType: "stockup",
      documentLabel: "备货单",
      createMode: "草稿备货单",
      message: configured ? "确认后将在 SEA WMS 创建草稿备货单。" : "需要先配置 SEA WMS 授权及仓库 ID。",
    };
  }
  if (connection?.providerId === "yunwms_ru") {
    const credentials = yunCredentials(connection);
    const configured = hasYunCredentials(credentials);
    return {
      supported: true,
      configured,
      documentType: "inbound",
      documentLabel: "入库单",
      createMode: "未审核入库单",
      message: configured ? "确认后将在 YunWMS 创建未审核入库单。" : "需要先配置 YunWMS 授权。",
    };
  }
  return {
    supported: false,
    configured: false,
    documentType: "",
    documentLabel: "仓库单据",
    createMode: "",
    message: `当前 WMS 类型 ${connection?.providerId || "未知"} 尚未接入创建接口。`,
  };
}

export function warehouseProductCreateCapability(connection) {
  if (connection?.providerId === "sea_wms") {
    const configured = hasSeaCredentials(seaCredentials(connection));
    return {
      supported: true,
      configured,
      createMode: "商品 SKU",
      message: configured ? "可在 SEA WMS 保存商品 SKU。" : "需要先配置 SEA WMS 授权。",
      requiredFields: ["sku", "productName"],
    };
  }
  if (connection?.providerId === "yunwms_ru") {
    const configured = hasYunCredentials(yunCredentials(connection));
    return {
      supported: true,
      configured,
      createMode: "草稿产品",
      message: configured ? "可在 YunWMS 创建草稿产品。" : "需要先配置 YunWMS 授权。",
      requiredFields: ["sku", "productName", "weightKg", "lengthCm", "widthCm", "heightCm", "declaredValueUsd", "declaredNameEn"],
    };
  }
  return {
    supported: false,
    configured: false,
    createMode: "",
    message: `当前 WMS 类型 ${connection?.providerId || "未知"} 尚未接入商品建档接口。`,
    requiredFields: [],
  };
}

export function warehouseProductPriceSyncCapability(connection) {
  if (connection?.providerId === "sea_wms") {
    const configured = hasSeaCredentials(seaCredentials(connection));
    return {
      supported: true,
      configured,
      priceField: "purchasePrice",
      priceLabel: "采购价",
      message: configured
        ? "可将产品库直营供货价同步到 SEA WMS 采购价。"
        : "需要先配置 SEA WMS 授权。",
    };
  }
  if (connection?.providerId === "yunwms_ru") {
    return {
      supported: false,
      configured: hasYunCredentials(yunCredentials(connection)),
      priceField: "",
      priceLabel: "采购价",
      message: "当前 YunWMS 开放接口尚未确认采购价更新服务；本功能不会用申报价值代替采购价。",
    };
  }
  return {
    supported: false,
    configured: false,
    priceField: "",
    priceLabel: "采购价",
    message: `当前 WMS 类型 ${connection?.providerId || "未知"} 尚未接入采购价同步。`,
  };
}

export async function updateWarehouseProductPurchasePrice(connection, input) {
  const capability = warehouseProductPriceSyncCapability(connection);
  if (!capability.supported || !capability.configured) throw new Error(capability.message);
  if (connection.providerId !== "sea_wms") throw new Error(capability.message);

  const credentials = seaCredentials(connection);
  const goodsSkuId = firstText(input?.goodsSkuId);
  const sku = firstText(input?.sku).toUpperCase();
  const productName = firstText(input?.productName, sku);
  const purchasePrice = firstNumber(input?.purchasePrice);
  const purchasePriceCurrency = firstText(input?.purchasePriceCurrency).toUpperCase();
  if (!goodsSkuId) throw new Error("WMS 商品缺少 goodsSkuId，不能安全更新采购价。");
  if (!sku) throw new Error("WMS 商品缺少 SKU，不能安全更新采购价。");
  if (!(purchasePrice > 0)) throw new Error("采购价必须大于 0。");
  if (!/^[A-Z]{3}$/.test(purchasePriceCurrency)) throw new Error("采购价币种必须是 3 位币种代码。");

  // Deliberately keep this payload minimal. In particular, never send
  // productPrice (declared value), dimensions, weight, stock, or images.
  const payload = await postSea(credentials, "/goods/save_single_sku_goods", {
    goodsSkuId,
    goodsSkuOuterId: sku,
    goodsName: productName,
    purchasePrice,
    purchasePriceCurrency,
  });
  if (!isSuccessfulPayload(payload) || payload?.success === false) {
    throw new Error(`SEA WMS 更新采购价失败：${payloadMessage(payload)}`);
  }
  return {
    ok: true,
    providerId: connection.providerId,
    connectionId: connection.id,
    goodsSkuId,
    sku,
    purchasePrice,
    purchasePriceCurrency,
  };
}

function validateWarehouseProductInput(input, providerId) {
  const product = {
    sku: firstText(input?.sku).toUpperCase(),
    productName: firstText(input?.productName),
    productNameEn: firstText(input?.productNameEn),
    barcode: firstText(input?.barcode),
    specification: firstText(input?.specification),
    brand: firstText(input?.brand),
    imageUrl: firstText(input?.imageUrl),
    purchasePrice: Math.max(0, firstNumber(input?.purchasePrice)),
    purchasePriceCurrency: firstText(input?.purchasePriceCurrency, "CNY").toUpperCase(),
    weightKg: Math.max(0, firstNumber(input?.weightKg)),
    lengthCm: Math.max(0, firstNumber(input?.lengthCm)),
    widthCm: Math.max(0, firstNumber(input?.widthCm)),
    heightCm: Math.max(0, firstNumber(input?.heightCm)),
    hsCode: firstText(input?.hsCode),
    declaredValueUsd: Math.max(0, firstNumber(input?.declaredValueUsd)),
    declaredNameEn: firstText(input?.declaredNameEn, input?.productNameEn),
    material: firstText(input?.material),
    purposeEn: firstText(input?.purposeEn),
    origin: firstText(input?.origin),
    warningQty: Math.max(0, Math.floor(firstNumber(input?.warningQty))),
    cartonSpecification: firstText(input?.cartonSpecification),
  };
  const missing = [];
  if (!product.sku) missing.push("SKU");
  if (!product.productName) missing.push("产品名称");
  if (providerId === "yunwms_ru") {
    if (!product.weightKg) missing.push("重量");
    if (!product.lengthCm) missing.push("长度");
    if (!product.widthCm) missing.push("宽度");
    if (!product.heightCm) missing.push("高度");
    if (!product.declaredValueUsd) missing.push("申报价值(USD)");
    if (!product.declaredNameEn) missing.push("英文申报名称");
  }
  if (missing.length) throw new Error(`WMS 商品建档缺少：${missing.join("、")}。`);
  return product;
}

function compactFields(value) {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== "" && field !== undefined && field !== null));
}

async function createSeaWarehouseProduct(connection, input) {
  const credentials = seaCredentials(connection);
  if (!hasSeaCredentials(credentials)) throw new Error("缺少 SEA WMS baseUrl / AppKey / AppSecret，不能创建商品档案。");
  const product = validateWarehouseProductInput(input, connection.providerId);
  const payload = await postSea(credentials, "/goods/save_single_sku_goods", compactFields({
    goodsName: product.productName,
    foreignGoodsName: product.productNameEn,
    goodsSkuOuterId: product.sku,
    goodsSkuCustomCode: product.barcode || product.sku,
    goodsSkuSubName: product.specification,
    logoUrl: product.imageUrl,
    ...(product.purchasePrice > 0 ? { purchasePrice: product.purchasePrice, purchasePriceCurrency: product.purchasePriceCurrency } : {}),
    ...(product.weightKg > 0 ? { weight: product.weightKg, productWeight: product.weightKg } : {}),
    ...(product.lengthCm > 0 ? { length: product.lengthCm } : {}),
    ...(product.widthCm > 0 ? { width: product.widthCm } : {}),
    ...(product.heightCm > 0 ? { height: product.heightCm } : {}),
    hsCode: product.hsCode,
    productChineseName: product.productName,
    productEnglishName: product.declaredNameEn || product.productNameEn,
    ...(product.declaredValueUsd > 0 ? { productPrice: product.declaredValueUsd } : {}),
    productMaterial: product.material,
    productPurpose: product.purposeEn,
  }));
  if (!isSuccessfulPayload(payload) || payload?.success === false) throw new Error(`SEA WMS 保存商品 SKU 失败：${payloadMessage(payload)}`);
  return {
    ok: true,
    providerId: connection.providerId,
    connectionId: connection.id,
    sku: product.sku,
    externalId: firstText(payload?.data?.goodsSkuId, payload?.data?.id, payload?.goodsSkuId, product.sku),
    createMode: "upsert",
    raw: payload,
  };
}

async function createYunWarehouseProduct(connection, input) {
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) throw new Error("缺少 YunWMS baseUrl / appKey / appToken，不能创建商品档案。");
  const product = validateWarehouseProductInput(input, connection.providerId);
  const params = compactFields({
    product_sku: product.sku,
    reference_no: product.barcode || product.sku,
    product_title: product.productName,
    product_title_en: product.productNameEn || product.declaredNameEn,
    product_weight: product.weightKg,
    product_length: product.lengthCm,
    product_width: product.widthCm,
    product_height: product.heightCm,
    contain_battery: 0,
    product_declared_value: product.declaredValueUsd,
    product_declared_name: product.declaredNameEn,
    product_declared_name_zh: product.productName,
    hs_code: product.hsCode,
    verify: 0,
    warning_qty: product.warningQty,
    product_brand: product.brand,
    product_origin: product.origin,
    product_material: product.material,
    product_use_en: product.purposeEn,
    product_material_en: product.material,
    is_serialized: 0,
    shared_product: 0,
    product_carton_specification: product.cartonSpecification,
  });
  const payload = await postYun(credentials, "createProduct", params);
  if (String(payload?.ask || "").toLowerCase() !== "success") {
    throw new Error(`YunWMS 创建草稿产品失败：${firstText(payload?.message, payload?.Error?.errMessage, payload?.error) || "未知错误"}`);
  }
  return {
    ok: true,
    providerId: connection.providerId,
    connectionId: connection.id,
    sku: product.sku,
    externalId: firstText(payload?.product_sku, payload?.data?.product_sku, product.sku),
    createMode: "draft",
    raw: payload,
  };
}

export async function createWarehouseProduct(connection, input) {
  const capability = warehouseProductCreateCapability(connection);
  if (!capability.supported || !capability.configured) throw new Error(capability.message);
  if (connection.providerId === "sea_wms") return createSeaWarehouseProduct(connection, input);
  if (connection.providerId === "yunwms_ru") return createYunWarehouseProduct(connection, input);
  throw new Error(capability.message);
}

export function yunEnvelope(credentials, service, params = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns1="http://www.example.org/Ec/">
  <SOAP-ENV:Body>
    <ns1:callService>
      <paramsJson>${xmlEscape(JSON.stringify(params))}</paramsJson>
      <appToken>${xmlEscape(credentials.appToken)}</appToken>
      <appKey>${xmlEscape(credentials.appKey)}</appKey>
      <service>${xmlEscape(service)}</service>
      <language>zh_CN</language>
    </ns1:callService>
  </SOAP-ENV:Body>
</SOAP-ENV:Envelope>`;
}

async function postYun(credentials, service, params = {}) {
  const xml = await postText(credentials.baseUrl, yunEnvelope(credentials, service, params), {
    "Content-Type": "text/xml; charset=utf-8",
    SOAPAction: "callService",
  });
  return parseYunResponse(xml, service);
}

export function parseYunResponse(xml, service) {
  const match = xml.match(/<response[^>]*>([\s\S]*?)<\/response>/i);
  if (!match) throw new Error(`YunWMS ${service} 响应缺少 response 节点`);
  const responseText = xmlUnescape(match[1]).trim();
  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`YunWMS ${service} response 不是 JSON：${responseText.slice(0, 180)}`);
  }
}

function yunWebOrigin(credentials) {
  try {
    return new URL(credentials.baseUrl).origin;
  } catch {
    throw new Error("YunWMS 地址无效，不能连接平台订单模块。");
  }
}

function splitSetCookieHeader(value) {
  return String(value || "")
    .split(/,(?=\s*[^;,=\s]+=[^;,]*)/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function responseSetCookies(headers) {
  if (typeof headers?.getSetCookie === "function") return headers.getSetCookie();
  return splitSetCookieHeader(headers?.get?.("set-cookie"));
}

function absorbCookies(jar, headers) {
  for (const header of responseSetCookies(headers)) {
    const pair = header.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator <= 0) continue;
    jar.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
  }
}

function cookieHeader(jar) {
  return Array.from(jar.entries()).map(([name, value]) => `${name}=${value}`).join("; ");
}

async function requestYunWeb(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), wmsTimeoutMs());
  try {
    const response = await fetch(url, { redirect: "manual", ...options, signal: controller.signal });
    const text = await response.text();
    return { response, text };
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("YunWMS 平台订单请求超时，请稍后重试。");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function nestedYunData(payload) {
  return payload?.data?.data && typeof payload.data.data === "object" ? payload.data.data
    : payload?.data && typeof payload.data === "object" ? payload.data : {};
}

async function createYunWebSession(credentials, accounts = false) {
  const account = await postYun(credentials, "getAccount", {});
  const companyCode = firstText(account?.data?.company_code, account?.data?.companyCode);
  if (!companyCode) throw new Error("YunWMS 未返回公司代码，不能进入平台订单模块。");

  const sso = await postYun(credentials, "getSsoToken", { company_code: companyCode });
  const ssoData = nestedYunData(sso);
  const userCode = firstText(ssoData.userCode, ssoData.user_code);
  const token = firstText(ssoData.token);
  if (!userCode || !token) throw new Error("YunWMS 未返回一次性登录凭证，不能处理待生成订单。");

  const origin = yunWebOrigin(credentials);
  const jar = new Map();
  let openedAccounts=false;
  let target = new URL("/default/index/quick-login", origin);
  target.searchParams.set("userCode", userCode);
  target.searchParams.set("token", token);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (target.origin !== origin) throw new Error("YunWMS 登录跳转到了其他域名，已停止处理。");
    const { response, text } = await requestYunWeb(target, {
      headers: cookieHeader(jar) ? { Cookie: cookieHeader(jar) } : {},
    });
    absorbCookies(jar, response.headers);
    if (![301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.ok) throw new Error(`YunWMS 一次性登录失败（HTTP ${response.status}）。`);
      if (accounts) {
        // Only traverse the signed account-management menu link for this authenticated tenant.
        const match=text.match(/"name"\s*:\s*"平台账号管理"\s*,\s*"url"\s*:\s*("[^"]+")/);
        if (!match) throw Error("东达账号管理入口不可用");
        const page=new URL(JSON.parse(match[1]),origin);
        if (page.origin!==origin || page.pathname!=="/platform/platform-user/list") throw Error("东达账号入口不匹配");
        const opened=await requestYunWeb(page,{headers:{Referer:origin+"/",Cookie:cookieHeader(jar)}});
        absorbCookies(jar,opened.response.headers);
        if (!opened.response.ok || !opened.text.includes("check-auth")) throw Error("东达账号管理登录失败");
        openedAccounts=true;
      }
      break;
    }
    const location = response.headers.get("location");
    if (!location) throw new Error("YunWMS 一次性登录缺少跳转地址。");
    target = new URL(location, target);
  }
  if (accounts&&!openedAccounts) throw Error("东达账号管理未就绪");
  if (!jar.size) throw new Error("YunWMS 一次性登录未建立会话，请检查接口授权范围。");
  return { origin, cookies: cookieHeader(jar) };
}

function parseYunWebJson(text, label) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`YunWMS ${label}返回了非 JSON 内容，请稍后重试。`);
  }
}

async function postYunWeb(session, pathname, params = {}) {
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => body.append(name, String(item ?? "")));
    else body.append(name, String(value ?? ""));
  }
  const url = new URL(pathname, session.origin);
  if (url.origin !== session.origin) throw new Error("YunWMS 请求地址越界，已停止处理。");
  const { response, text } = await requestYunWeb(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Referer: `${session.origin}/platform/order/list`,
      Cookie: session.cookies,
    },
    body: body.toString(),
  });
  if (!response.ok) throw new Error(`YunWMS 平台订单接口失败（HTTP ${response.status}）。`);
  return parseYunWebJson(text, "平台订单接口");
}


/** Only DD001's two read operations. Never give the monitoring layer the session or raw credentials. */
export async function openDongdaChecks(connection) {
  if (!connection || connection.id!==selfIds[1] || connection.providerId!=="yunwms_ru" ||
      connection.warehouseCode!=="DD001" || ["disabled","inactive"].includes(connection.status)) throw Error("东达自营仓不可用");
  const credentials=yunCredentials(connection);
  const root="https://fsdd.yunwms.com";
  if (!hasYunCredentials(credentials) || !/^https?:\/\/fsdd\.yunwms\.com\/default\/svc\/web-service$/.test(credentials.baseUrl))
    throw Error("东达接口配置不匹配");
  const session=await createYunWebSession({...credentials,baseUrl:root+"/default/svc/web-service"},true);
  async function post(path,params) {
    const {response,text}=await requestYunWeb(root+path,{
      method:"POST",headers:{"X-Requested-With":"XMLHttpRequest",Accept:"application/json",
      "Content-Type":"application/x-www-form-urlencoded; charset=UTF-8",Referer:root+"/platform/platform-user/list",Cookie:session.cookies},
      body:new URLSearchParams(params).toString()
    });
    if (response.status!==200 || !text.trimStart().startsWith("{")) throw Error("东达会话或网络异常");
    return parseYunWebJson(text,"授权检测");
  }
  return {
    async list(page) {
      if(!Number.isInteger(page)||page<1||page>50) throw Error("东达分页错误");
      const result=await post("/platform/platform-user/list/page/"+page+"/pageSize/100",{platform:"",status:"",user_account:"",E4:""});
      if(String(result.state)!=="1"||!Array.isArray(result.data)) throw Error("东达账号列表不可用");
      return {total:Number(result.total),rows:result.data.map(({pu_id,platform,user_account,short_name,status,expires_in,is_expire,auth_site})=>({
        id:String(pu_id||""),platform:String(platform||"").toLowerCase(),account:String(user_account||"").trim(),
        alias:String(short_name||"").trim(),enabled:status==="启用"?true:status==="禁用"?false:null,
        expiration:String(expires_in||""),expired:String(is_expire)==="1",canCheck:String(auth_site)==="1"
      }))};
    },
    async check(id) {
      if(!/^\d+$/.test(id)) throw Error("东达账号标识错误");
      const {state,message}=await post("/platform/platform-user/check-auth",{paramId:id});
      return {state:String(state),message:String(message||"")};
    }
  };
}

function yunPlatformRows(payload) {
  if (!payload?.data || typeof payload.data !== "object" || Array.isArray(payload.data)) return [];
  const ids = Array.isArray(payload.orderIdArr) ? payload.orderIdArr.map(String) : Object.keys(payload.data);
  return ids.map((id) => payload.data[id]).filter((row) => row && typeof row === "object");
}

function normalizeYunPlatformReference(row = {}) {
  return firstText(row.refrence_no, row.reference_no, row.refrence_no_platform, row.third_part_order_no);
}

function comparableWmsShop(value) {
  return firstText(value).replace(/[\s-]+/g, "_").toUpperCase();
}

async function findYunPendingPlatformOrder(session, referenceNo, expectedShop = "") {
  const payload = await postYunWeb(session, "/platform/order/list/page/1/pageSize/20", {
    status: "2",
    refrenceNo: referenceNo,
  });
  if (Number(payload?.state) !== 1) {
    const message = firstText(payload?.message);
    if (/no\s*data|not\s*found|不存在|未找到|查询不到|无数据/i.test(message)) return { found: false, payload };
    throw new Error(`YunWMS 待生成订单查询失败：${message || "未知错误"}`);
  }
  const matches = yunPlatformRows(payload).filter((row) => normalizeYunPlatformReference(row) === referenceNo);
  if (!matches.length) return { found: false, payload };
  if (matches.length > 1) throw new Error("YunWMS 返回多张相同参考号的待生成订单，已停止自动处理，请联系管理员核对。");
  const row = matches[0];
  if (firstText(row.platform).toUpperCase() !== "OZON") {
    throw new Error(`YunWMS 待生成订单的平台为 ${firstText(row.platform) || "未知"}，与 Ozon 不一致。`);
  }
  const actualShop = firstText(row.user_account, row.platform_user_name);
  if (expectedShop && actualShop && comparableWmsShop(actualShop) !== comparableWmsShop(expectedShop)) {
    throw new Error(`YunWMS 待生成订单店铺 ${actualShop} 与路由店铺 ${expectedShop} 不一致，已停止处理。`);
  }
  return { found: true, row, payload };
}

function htmlAttribute(tag, name) {
  const match = String(tag || "").match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i"));
  return firstText(match?.[1]);
}

function decodeHtmlLabel(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function yunWarehouseOptionsFromHtml(html) {
  const select = String(html || "").match(/<select[^>]*name=["']order_allot\[warehouse_id\]["'][^>]*>([\s\S]*?)<\/select>/i);
  if (!select) return [];
  return Array.from(select[1].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)).map((match) => ({
    value: htmlAttribute(match[1], "value"),
    label: decodeHtmlLabel(match[2]),
    selected: /\bselected(?:\s*=|\s|$)/i.test(match[1]),
    raw: match[1],
  })).filter((option) => option.value && option.value !== "0");
}

async function resolveYunWebWarehouseId(session, input = {}) {
  const explicit = firstText(input.webWarehouseId, input.connection?.webWarehouseId, input.connection?.credentials?.webWarehouseId);
  if (explicit) return explicit;
  const { response, text } = await requestYunWeb(new URL("/platform/order/list", session.origin), {
    headers: { Cookie: session.cookies },
  });
  if (!response.ok) throw new Error(`YunWMS 仓库选项读取失败（HTTP ${response.status}）。`);
  const options = yunWarehouseOptionsFromHtml(text);
  const warehouseCode = firstText(input.warehouseCode).toUpperCase();
  const warehouseName = firstText(input.connection?.name).toUpperCase();
  const exact = options.find((option) => warehouseCode && `${option.raw} ${option.label}`.toUpperCase().includes(warehouseCode))
    || options.find((option) => warehouseName && option.label.toUpperCase().includes(warehouseName));
  if (exact) return exact.value;
  const selected = options.filter((option) => option.selected);
  if (selected.length === 1) return selected[0].value;
  if (options.length === 1) return options[0].value;
  throw new Error("YunWMS 有多个可用仓库，无法自动确定平台订单的处理仓库；请先完善仓库路由代码。");
}

async function resolveYunWebShippingMethod(session, warehouseId, input = {}, pendingRow = {}) {
  const explicit = firstText(input.shippingMethod, pendingRow.shipping_method);
  if (explicit) return explicit;
  const payload = await postYunWeb(session, "/order/order/get-courier", {
    warehouse_id: warehouseId,
    country_id: "",
    source: 2,
  });
  const couriers = (Array.isArray(payload) ? payload : []).map((item) => ({
    code: firstText(item?.sm_code, item?.code),
    name: firstText(item?.sm_name_cn, item?.name),
  })).filter((item) => item.code);
  const exact = couriers.find((item) => item.code.toUpperCase() === "OZON_FBS");
  if (exact) return exact.code;
  const ozon = couriers.filter((item) => /ozon/i.test(`${item.code} ${item.name}`));
  if (ozon.length === 1) return ozon[0].code;
  throw new Error("未能从 YunWMS 自动识别 Ozon 尾程物流代码，请在 Ozon 仓库路由中配置物流方式。");
}

function yunVerifyFailureMessage(payload) {
  const failures = Array.isArray(payload?.failArr) ? payload.failArr : [];
  return failures.map((item) => firstText(item?.message, item?.msg, item?.rs?.message)).filter(Boolean).join("；")
    || firstText(payload?.message, payload?.msg) || "未知错误";
}

async function generateYunPendingPlatformOrder(connection, credentials, input = {}) {
  const referenceNo = firstText(input.referenceNo);
  const session = await createYunWebSession(credentials);
  const pending = await findYunPendingPlatformOrder(session, referenceNo, firstText(input.platformShop));
  if (!pending.found) return { found: false, platformPending: false, generationRequested: false };
  const warehouseId = await resolveYunWebWarehouseId(session, {
    connection,
    warehouseCode: firstText(input.warehouseCode, connection?.warehouseCode, connection?.resolvedWarehouseId),
    webWarehouseId: input.webWarehouseId,
  });
  const shippingMethod = await resolveYunWebShippingMethod(session, warehouseId, input, pending.row);
  // YunWMS renders this exact value into the selected row's `ref_id`
  // attribute. The endpoint does not accept the Ozon posting/reference
  // number here; sending it produces the misleading "current OMS data"
  // authorization error even though the order belongs to this account.
  const platformReferenceId = firstText(pending.row?.refrence_no_platform);
  if (!platformReferenceId) throw new Error("YunWMS 待生成订单缺少平台单号，已停止自动审单。请在 WMS 核对订单数据。");
  const payload = await postYunWeb(session, "/platform/order-op/verify?type=D&order_type=0", {
    "order_allot[warehouse_id]": warehouseId,
    "order_allot[shipping_method]": shippingMethod,
    "order_allot[tail_method]": "",
    "ref_id[]": platformReferenceId,
  });
  const successCount = firstNumber(payload?.success_count, payload?.successCount);
  const failCount = firstNumber(payload?.fail_count, payload?.failCount);
  if (successCount !== 1 || failCount > 0) {
    throw new Error(`YunWMS 生成正式出库单失败：${yunVerifyFailureMessage(payload)}`);
  }
  return {
    found: true,
    platformPending: true,
    generationRequested: true,
    platformOrderId: firstText(pending.row?.order_id),
    platformReferenceId,
    platformShop: firstText(pending.row?.user_account, pending.row?.platform_user_name),
    warehouseId,
    warehouseCode: firstText(input.warehouseCode, connection?.warehouseCode, connection?.resolvedWarehouseId),
    shippingMethod,
  };
}

async function fetchYunPageList(credentials, service, params = {}, pageSize = 200, maxPages = 20, requireComplete = false) {
  const items = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const payload = await postYun(credentials, service, { pageSize, page, ...params });
    if (String(payload.ask || "").toLowerCase() !== "success") {
      throw new Error(`YunWMS ${service} 返回异常：${payload.message || "Unknown error"}`);
    }
    items.push(...(Array.isArray(payload.data) ? payload.data : []));
    if (String(payload.nextPage || "").toLowerCase() !== "true") break;
    if (requireComplete && page === maxPages) throw new Error("YunWMS " + service + " 返回的列表未完整读取。");
  }
  return items;
}

function normalizeSeaProduct(item, connection) {
  const sku = firstText(item.goodsSkuOuterId, item.sku, item.skuCode, item.goodsSkuCode, item.goodsCode, item.customSku);
  return {
    warehouseId: connection.id,
    goodsSkuId: firstText(item.goodsSkuId, item.id),
    country: connection.country,
    sku,
    countrySku: firstText(item.customCode, item.countrySku, `${connection.country}-${sku}`),
    name: firstText(item.goodsName, item.skuName, item.productName, item.name),
    purchasePrice: firstNumber(item.purchasePrice, item.purchase_price, item.costPrice, item.cost_price),
    purchasePriceCurrency: firstText(item.purchasePriceCurrency, item.purchase_price_currency, item.currencyCode, item.currency).toUpperCase(),
    imageUrl: firstText(item.logoUrl, item.imageUrl, item.picUrl, item.pictureUrl, item.mainImageUrl),
    imageSource: "wms",
    rawProvider: connection.providerId,
  };
}

export function normalizeSeaInventory(item, connection) {
  const sku = firstText(item.goodsSkuOuterId, item.sku, item.skuCode, item.goodsSkuCode, item.goodsCode, item.customSku);
  const availableQty = firstNumber(item.availableStockNum, item.availableQty, item.available, item.canSaleQty);
  const lockedQty = firstNumber(item.lockedStockNum, item.lockedQty, item.locked);
  const waitInQty = firstNumber(item.waitInStorageNum, item.waitInQty);
  const inTransitQty = firstNumber(item.onWayNum, item.inTransitQty, item.inTransit);
  const faultyQty = firstNumber(item.faultyStockNum, item.faultyQty);
  const temporaryQty = firstNumber(item.temporaryStockNum, item.temporaryQty);
  const explicitTotalQty = firstNumber(item.stockNum, item.totalQty, item.totalStock, item.qty);
  return {
    warehouseId: connection.id,
    goodsSkuId: firstText(item.goodsSkuId, item.id),
    warehouseName: connection.name,
    country: connection.country,
    sku,
    countrySku: firstText(item.customCode, item.countrySku, `${connection.country}-${sku}`),
    availableQty,
    lockedQty,
    waitInQty,
    inTransitQty,
    faultyQty,
    temporaryQty,
    totalQty: availableQty + lockedQty,
    syncedAt: new Date().toISOString(),
  };
}

async function postSea(credentials, endpoint, body) {
  const requestBody = seaBody(body);
  return postJson(
    `${credentials.baseUrl}${endpoint}`,
    requestBody,
    seaHeaders(requestBody, credentials.appKey, credentials.appSecret),
  );
}

async function fetchSeaPageList(credentials, endpoint, body, maxPages = 20) {
  return (await fetchSeaPageListWithMeta(credentials, endpoint, body, maxPages)).items;
}

async function fetchSeaPageListWithMeta(credentials, endpoint, body, maxPages = 20) {
  const items = [];
  let cursor = "";
  let pagesRead = 0;
  let apiTotal = 0;
  let pageSize = firstNumber(body?.pageSize);
  let reachedPageLimit = false;
  for (let page = 0; page < maxPages; page += 1) {
    const payload = await postSea(credentials, endpoint, cursor ? { ...body, cursor } : body);
    if (!isSuccessfulPayload(payload) || payload?.success === false) {
      throw new Error(`SEA WMS 接口返回异常：${payloadMessage(payload)}`);
    }
    const rows = listFromPayload(payload);
    items.push(...rows);
    pagesRead = page + 1;
    apiTotal = Math.max(apiTotal, firstNumber(payload?.data?.total, payload?.data?.totalCount, payload?.total));
    pageSize = firstNumber(payload?.data?.pageSize, payload?.pageSize, pageSize);
    const nextCursor = firstText(payload?.data?.cursor);
    if (!nextCursor || nextCursor === cursor || !rows.length) break;
    if (page === maxPages - 1) {
      reachedPageLimit = true;
      cursor = nextCursor;
      break;
    }
    cursor = nextCursor;
  }
  return {
    items,
    apiTotal,
    pageSize,
    pagesRead,
    pageLimit: maxPages,
    reachedPageLimit,
    cursor,
  };
}

async function resolveSeaWarehouseId(credentials, connection) {
  if (connection.warehouseId && connection.warehouseId !== connection.warehouseCode) return connection.warehouseId;

  const payload = await postSea(credentials, "/warehouse/get_list", {});
  if (!isSuccessfulPayload(payload)) return credentials.warehouseId;

  const warehouses = listFromPayload(payload);
  const matched = warehouses.find((warehouse) => {
    const code = firstText(warehouse.warehouseCode, warehouse.code);
    const id = firstText(warehouse.warehouseId, warehouse.id);
    const name = firstText(warehouse.warehouseName, warehouse.name);
    return (
      code === connection.warehouseCode ||
      id === connection.warehouseCode ||
      name === connection.name ||
      id === connection.warehouseId
    );
  });

  return firstText(matched?.warehouseId, matched?.id, credentials.warehouseId);
}

function alignInventorySkuWithProducts(inventory, products, connection) {
  const productByGoodsSkuId = new Map(products.filter((item) => item.goodsSkuId).map((item) => [item.goodsSkuId, item]));
  const productBySuffix = new Map(products.filter((item) => item.sku).map((item) => [skuSuffix(item.sku), item]));
  return inventory.map((item) => {
    const product = productByGoodsSkuId.get(item.goodsSkuId) || productBySuffix.get(skuSuffix(item.sku));
    if (!product) return item;
    return {
      ...item,
      sku: product.sku || item.sku,
      countrySku: product.countrySku || `${connection.country}-${product.sku || item.sku}`,
    };
  });
}

export function normalizeSeaOrderRows(order, connection, productByGoodsSkuId = new Map()) {
  const status = firstText(order.stage, order.status);
  const shippedAt = firstText(order.gmtOutStorage);
  if (!shippedAt && status !== "has_out_storage") return [];
  const createdAt = firstText(order.gmtSubmit, order.gmtCreate, order.gmtOrderStart);
  const orderNo = firstText(order.platformOrderSn, order.appPackageNo, order.orderId);
  const platform = firstText(order.platform, order.platformCode, order.platformName);
  const shopName = firstText(order.shopName, order.storeName, order.platformShop, order.platform_shop, order.shopCode, order.shopId);
  const projectGroup = /^TZ/i.test(firstText(shopName, orderNo)) ? "同舟跨境项目" : "深六项目";
  const rawItems = Array.isArray(order.items) ? order.items : [];
  const orderSalesAmount = firstPositiveNumber(
    order.orderAmount,
    order.actualPayAmount,
    order.paidAmount,
    order.paymentAmount,
    order.totalAmount,
  );
  const allocatedSalesAmounts = allocateOrderSalesAmount(
    rawItems.map((item) => ({
      ...item,
      // SEA WMS discountedPrice is a reported line amount for affected stores;
      // multiplying it by quantity was the source of the overstatement.
      line_sale_amount: firstPositiveNumber(
        item.lineAmount,
        item.lineTotal,
        item.totalPrice,
        item.discountedPrice,
      ),
    })),
    orderSalesAmount,
  );
  const allocatedTotal = allocatedSalesAmounts.reduce((sum, value) => sum + value, 0);
  const allocationResidual = roundMoney(orderSalesAmount - allocatedTotal);
  const currency = firstText(order.currency);
  const salesAmountValid = orderSalesAmount > 0 && Boolean(currency) && Math.abs(allocationResidual) <= 0.01;

  return rawItems
    .map((item, index) => {
      const productSku = productByGoodsSkuId.get(firstText(item.goodsSkuId));
      const sku = firstText(item.goodsSkuOuterId, productSku, item.sku, item.goodsSkuCode);
      const quantity = firstNumber(item.quantity, item.qty);
      return {
        orderId: firstText(order.orderId, orderNo),
        orderNo,
        lineId: firstText(item.id, item.orderItemId, item.goodsSkuId, `${orderNo}-${sku}-${index}`),
        goodsSkuId: firstText(item.goodsSkuId),
        providerId: connection.providerId,
        warehouseId: connection.id,
        warehouseName: connection.name,
        country: connection.country,
        status,
        shippedAt,
        verifiedShippedAt: shippedAt,
        platformOrderSn: firstText(order.platformOrderSn),
        outboundType: firstText(order.outboundType, order.orderType),
        createdAt,
        platform,
        shopName,
        shopCode: shopName,
        projectGroup,
        sku,
        productName: firstText(item.goodsName, item.skuName, item.productName, sku),
        quantity,
        salesAmount: salesAmountValid ? allocatedSalesAmounts[index] || 0 : 0,
        salesAmountScope: salesAmountValid ? "order_allocated" : "missing_order_amount",
        salesAmountSource: salesAmountValid ? "order.orderAmount" : "",
        salesAmountOrderTotal: orderSalesAmount,
        salesAmountAllocationResidual: allocationResidual,
        salesAmountValid,
        currency: salesAmountValid ? currency : "",
        rawProvider: connection.providerId,
      };
    })
    .filter((item) => item.quantity > 0);
}

export function monthlyStockupReceiptRows(order, connection, productByGoodsSkuId = new Map()) {
  const validTime = (value) => /^20\d{2}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(firstText(value));
  const mapItem = (item, sku, quantity, receivedAt, wmsOrderNo, orderNo) => {
    if (!sku || !wmsOrderNo || !validTime(receivedAt) || !Number.isSafeInteger(quantity) || quantity <= 0) return [];
    return [{ warehouseId: connection.id, sku, productName: firstText(item.goodsName, item.productName, sku), quantity, receivedAt, wmsOrderNo, orderNo }];
  };
  if (connection.providerId === "sea_wms") {
    if (order.tab === "discard" || order.status === "discard") return [];
    const logs = (order.inStorageLogList || []).map((item) => firstText(item.gmtCreate)).filter(validTime).sort();
    const receivedAt = firstText(order.gmtInStorageEnd, order.tab === "had_in_storage" ? logs.at(-1) : "");
    const wmsOrderNo = firstText(order.warehouseStockOrderId, order.warehouseStockOrderNo);
    return (order.goodsSkuList || []).flatMap((item) => mapItem(item,
      firstText(item.goodsSkuOuterId, productByGoodsSkuId.get(firstText(item.goodsSkuId))),
      Number(item.inStorageGoodQuantity), receivedAt, wmsOrderNo, firstText(order.thirdOrderSn)));
  }
  if (String(order.receiving_status).toUpperCase() !== "E" || !validTime(order.warehouse_shelf_time)) return [];
  const details = order.shelf_inventory_records || [];
  return details.length
    ? details.filter((item) => String(item.ib_type) === "0").flatMap((item) => mapItem(item, firstText(item.product_sku), Number(item.sku_quantity),
      firstText(item.warehouse_shelf_time, order.warehouse_shelf_time), firstText(order.receiving_code), firstText(order.reference_no)))
    : (order.items || []).flatMap((item) => mapItem(item, firstText(item.product_sku), Number(item.putaway_quantity),
      order.warehouse_shelf_time, firstText(order.receiving_code), firstText(order.reference_no)));
}

function normalizeSeaStockupRows(order, connection, productByGoodsSkuId = new Map()) {
  const orderNo = firstText(order.warehouseStockOrderNo, order.stockOrderNo, order.orderNo, order.warehouseStockOrderId, order.id);
  const status = firstText(order.status, order.stage, order.orderStatus);
  const expectedArrivalAt = firstText(order.gmtEstimatedArrival, order.estimatedArrivalAt, order.expectedArrivalAt);
  const createdAt = firstText(order.gmtCreate, order.createdAt);
  const updatedAt = firstText(order.gmtModified, order.updatedAt);
  const rawItems = Array.isArray(order.goodsSkuList)
    ? order.goodsSkuList
    : Array.isArray(order.items)
      ? order.items
      : Array.isArray(order.skuList)
        ? order.skuList
        : [];

  return rawItems
    .map((item, index) => {
      const goodsSkuId = firstText(item.goodsSkuId, item.id);
      const productSku = productByGoodsSkuId.get(goodsSkuId);
      const sku = firstText(item.goodsSkuOuterId, item.sku, item.goodsSkuCode, productSku);
      const quantity = firstNumber(item.quantity, item.planQuantity, item.signQuantity, item.inStorageQuantity, item.waitInStorageNum);
      return {
        id: firstText(item.id, `${connection.id}-${orderNo}-${sku}-${index}`),
        orderNo,
        providerId: connection.providerId,
        warehouseId: connection.id,
        warehouseName: connection.name,
        country: connection.country,
        sku,
        productName: firstText(item.goodsName, item.skuName, item.productName, sku),
        quantity,
        status,
        expectedArrivalAt,
        createdAt,
        updatedAt,
        rawProvider: connection.providerId,
      };
    })
    .filter((item) => item.sku && item.quantity > 0);
}

function normalizedWarehouseMatchText(value) {
  return firstText(value).toLowerCase().replace(/[\s|/\\()（）·_\-]+/g, "");
}

export function resolveYunWarehouseCodeFromList(connection, warehouses = []) {
  const codeCandidates = [connection?.warehouseCode, connection?.warehouseId, connection?.resolvedWarehouseId]
    .map((value) => firstText(value))
    .filter(Boolean);
  const targetName = normalizedWarehouseMatchText(connection?.name);
  const normalized = warehouses.map((warehouse) => ({
    code: firstText(warehouse.warehouse_code, warehouse.warehouseCode),
    name: normalizedWarehouseMatchText(firstText(warehouse.warehouse_name, warehouse.warehouse_desc, warehouse.name)),
  })).filter((item) => item.code);

  const exact = normalized.find((item) => (
    codeCandidates.some((candidate) => candidate.toLowerCase() === item.code.toLowerCase()) ||
    (targetName && item.name && (item.name === targetName || item.name.includes(targetName) || targetName.includes(item.name)))
  ));
  if (exact) return exact.code;
  return "";
}

function yunRowWarehouseCode(row) {
  return firstText(row?.warehouse_code, row?.warehouseCode).toUpperCase();
}

export function validateYunWarehouseRows(rows, expectedWarehouseCode, resource = "row") {
  const expected = configuredText(expectedWarehouseCode).toUpperCase();
  if (!expected) throw new Error(`YunWMS ${resource} sync requires an explicit warehouse_code.`);
  const safeRows = Array.isArray(rows) ? rows : [];
  for (const row of safeRows) {
    if (!yunRowWarehouseCode(row)) {
      throw new Error(`YunWMS ${resource} row is missing warehouse_code; account-wide data was rejected.`);
    }
  }
  return safeRows.filter((row) => yunRowWarehouseCode(row) === expected);
}

async function resolveYunWarehouseCode(credentials, connection) {
  const warehouseCode = configuredText(credentials.warehouseCode);
  if (!warehouseCode) throw new Error(`YunWMS ${firstText(connection?.name, connection?.id)} sync requires an explicit warehouse_code.`);
  return warehouseCode;
}

function validateCreateLines(input, { requirePackaging = true } = {}) {
  const lines = Array.isArray(input?.lines) ? input.lines : [];
  if (!lines.length) throw new Error("WMS 建单至少需要一条 SKU 明细。");
  return lines.map((line, index) => {
    const sku = firstText(line.sku);
    const quantity = firstNumber(line.quantity);
    if (!sku) throw new Error(`WMS 建单第 ${index + 1} 行缺少 SKU。`);
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error(`${sku} 的 WMS 入库数量必须是大于 0 的整数。`);
    if (!requirePackaging) {
      return {
        sku,
        quantity,
        productName: firstText(line.productName),
        offerId: firstText(line.offerId),
        unitPrice: Math.max(0, firstNumber(line.unitPrice)),
        purchasePrice: Math.max(0, firstNumber(line.purchasePrice)),
        purchasePriceCurrency: firstText(line.purchasePriceCurrency, "CNY") || "CNY",
        boxSequence: Math.max(1, Math.floor(firstNumber(line.boxSequence, index + 1))),
        cartonCount: 0,
        unitsPerCarton: 0,
        packagingGroups: [],
      };
    }
    const rawPackagingGroups = Array.isArray(line.packagingGroups) && line.packagingGroups.length
      ? line.packagingGroups
      : [{ kind: "standard", cartonCount: line.cartonCount, unitsPerCarton: line.unitsPerCarton }];
    const packagingGroups = rawPackagingGroups.map((group, groupIndex) => ({
      id: firstText(group?.id, `${sku}-package-${groupIndex + 1}`),
      kind: group?.kind === "remainder" ? "remainder" : "standard",
      cartonCount: firstNumber(group?.cartonCount),
      unitsPerCarton: firstNumber(group?.unitsPerCarton),
    }));
    for (const group of packagingGroups) {
      if (!Number.isInteger(group.cartonCount) || group.cartonCount <= 0) throw new Error(`${sku} 的${group.kind === "remainder" ? "尾数箱" : "标准箱"}箱数必须是大于 0 的整数。`);
      if (!Number.isInteger(group.unitsPerCarton) || group.unitsPerCarton <= 0) throw new Error(`${sku} 的${group.kind === "remainder" ? "尾数箱" : "标准箱"}件/箱必须是大于 0 的整数。`);
    }
    const packedQuantity = packagingGroups.reduce((sum, group) => sum + group.cartonCount * group.unitsPerCarton, 0);
    if (packedQuantity !== quantity) throw new Error(`${sku} 的标准箱与尾数箱合计 ${packedQuantity} 件，但发运数量为 ${quantity} 件。`);
    return {
      sku,
      quantity,
      productName: firstText(line.productName),
      offerId: firstText(line.offerId),
      unitPrice: Math.max(0, firstNumber(line.unitPrice)),
      purchasePrice: Math.max(0, firstNumber(line.purchasePrice)),
      purchasePriceCurrency: firstText(line.purchasePriceCurrency, "CNY") || "CNY",
      boxSequence: Math.max(1, Math.floor(firstNumber(line.boxSequence, index + 1))),
      cartonCount: packagingGroups.reduce((sum, group) => sum + group.cartonCount, 0),
      unitsPerCarton: (packagingGroups.find((group) => group.kind === "standard") || packagingGroups[0]).unitsPerCarton,
      packagingGroups,
    };
  });
}

export function buildYunAsnItems(input) {
  const lines = validateCreateLines(input);
  const items = [];
  let nextBoxNumber = 1;
  for (const line of lines) {
    for (const group of line.packagingGroups) {
      for (let cartonIndex = 0; cartonIndex < group.cartonCount; cartonIndex += 1) {
        items.push({
          product_sku: line.sku,
          quantity: group.unitsPerCarton,
          box_no: String(nextBoxNumber),
          product_price: line.purchasePrice,
          currency_code: line.purchasePriceCurrency,
        });
        nextBoxNumber += 1;
      }
    }
  }
  return items;
}

export function buildSeaStockupItems(input) {
  const lines = validateCreateLines(input);
  const items = [];
  let nextBoxNumber = 1;
  for (const line of lines) {
    for (const group of line.packagingGroups) {
      for (let cartonIndex = 0; cartonIndex < group.cartonCount; cartonIndex += 1) {
        items.push({
          goodsSkuOuterId: line.sku,
          boxSn: nextBoxNumber,
          quantity: group.unitsPerCarton,
          purchasePrice: line.purchasePrice,
          purchasePriceCurrency: line.purchasePriceCurrency,
        });
        nextBoxNumber += 1;
      }
    }
  }
  return items;
}

export function buildYunAsnPayload(input, warehouseCode, receivingCode = "") {
  const eta = firstText(input?.eta);
  const transportMode = firstText(input?.transportMode);
  const referenceNo = firstText(input?.referenceNo).slice(0, 50);
  const trackingNumber = meaningfulTrackingNumber(input?.trackingNo) || fallbackYunTrackingNumber(referenceNo);
  const receivingShippingType = /快递/.test(transportMode) ? "2"
    : /海运/.test(transportMode) ? "5"
      : /铁运|铁路|陆运/.test(transportMode) ? "7"
        : "0";
  const payload = {
    reference_no: referenceNo,
    transit_type: 1,
    warehouse_code: firstText(warehouseCode),
    transit_warehouse_code: firstText(warehouseCode),
    receiving_shipping_type: receivingShippingType,
    verify: input?.verify ? 1 : 0,
    income_type: 0,
    receiving_type: "D",
    ...(firstText(receivingCode) ? { receiving_code: firstText(receivingCode) } : {}),
    ...(eta ? { eta_date: eta.slice(0, 10) } : {}),
    tracking_number: trackingNumber,
    ...(firstText(input?.carrier) ? { shipping_method: firstText(input.carrier) } : {}),
    ...(firstText(input?.customerNote) ? { receiving_desc: firstText(input.customerNote).slice(0, 200) } : {}),
    items: buildYunAsnItems(input),
  };
  if (!payload.reference_no) throw new Error("缺少外部参考号，不能安全创建或修改 YunWMS 入库单。");
  if (!payload.warehouse_code) throw new Error("缺少 YunWMS 仓库编码，不能安全创建或修改入库单。");
  return payload;
}

function yunAsnRowsMatch(row, expectedItems) {
  const actualItems = Array.isArray(row?.items) ? row.items : [];
  const expected = new Map(expectedItems.map((item) => [`${item.product_sku}\u0000${item.box_no}`, Number(item.quantity)]));
  const actual = new Map(actualItems.map((item) => [`${firstText(item.product_sku)}\u0000${firstText(item.box_no)}`, firstNumber(item.quantity)]));
  if (expected.size !== expectedItems.length || actual.size !== actualItems.length || expected.size !== actual.size) return false;
  for (const [key, quantity] of expected) {
    if (actual.get(key) !== quantity) return false;
  }
  const expectedQuantity = expectedItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  return firstNumber(row?.box_total) === new Set(expectedItems.map((item) => item.box_no)).size
    && firstNumber(row?.sku_total) === expectedQuantity;
}

async function getYunAsnByReceivingCode(credentials, receivingCode) {
  const rows = await fetchYunPageList(credentials, "getAsnList", { receiving_code: receivingCode }, 20, 2);
  const exact = rows.filter((row) => firstText(row?.receiving_code) === receivingCode);
  if (exact.length !== 1) throw new Error(`YunWMS 入库单 ${receivingCode} 无法被唯一定位，已停止自动修正。`);
  return exact[0];
}

async function getYunAsnRowsByReference(credentials, referenceNo) {
  try {
    const rows = await fetchYunPageList(credentials, "getAsnList", { reference_no: referenceNo }, 50, 4, true);
    return rows.filter((row) => firstText(row?.reference_no) === referenceNo);
  } catch (error) {
    if (/没有数据|no data/i.test(String(error?.message || ""))) return [];
    throw error;
  }
}

function yunPackingProgress(row, checkedAt) {
  const status = firstText(row.receiving_status).toUpperCase();
  const timestamp = (value) => {
    const source = firstText(value);
    if (!source || /^0000-/.test(source)) return "";
    const date = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(source) ? source.replace(" ", "T") + "+08:00" : source);
    return Number.isFinite(date.getTime()) ? date.toISOString() : "";
  };
  const receivingAt = timestamp(row.warehouse_receiving_time);
  const receivedAt = timestamp(row.warehouse_shelf_time);
  const phase = status === "X" ? "cancelled" : status === "C" ? "draft"
    : receivedAt ? "received" : receivingAt ? "receiving" : status === "W" ? "in_transit" : "unknown";
  return {
    referenceNo: firstText(row.reference_no), orderNo: firstText(row.receiving_code),
    phase, providerStatus: status, checkedAt, createdAt: timestamp(row.receiving_add_time), receivingAt, receivedAt,
    cancelledAt: status === "X" ? timestamp(row.receiving_modify_time) : "",
  };
}

export async function lookupYunPackingStockupProgress(connection, { referenceNo, wmsOrderNo, lines }) {
  const credentials = yunCredentials(connection);
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  const row = await getYunAsnByReceivingCode(credentials, wmsOrderNo);
  if (firstText(row.reference_no) !== referenceNo || firstText(row.warehouse_code) !== warehouseCode) {
    throw new Error("YunWMS 入库单的参考号或仓库与中台草稿不一致。");
  }
  if (firstText(row.receiving_status).toUpperCase() !== "X" && !yunAsnRowsMatch(row, buildYunAsnItems({ lines }))) {
    throw new Error("YunWMS 入库单逐箱数量与中台草稿不一致。");
  }
  return yunPackingProgress(row, new Date().toISOString());
}

export async function checkYunPackingStockup(connection, { referenceNo, lines }) {
  const credentials = yunCredentials(connection);
  const rows = (await getYunAsnRowsByReference(credentials, referenceNo))
    .filter((row) => firstText(row.receiving_status).toUpperCase() !== "X");
  if (rows.length > 1) throw new Error("YunWMS 按参考号查询到多个有效入库单。");
  if (rows.length === 1) {
    const orderNo = firstText(rows[0].receiving_code);
    if (!orderNo) throw new Error("YunWMS 已有同参考号单据，但未返回入库单号。");
    const wmsProgress = await lookupYunPackingStockupProgress(connection, { referenceNo, wmsOrderNo: orderNo, lines });
    return { orderNo, wmsProgress, missingSkus: [] };
  }
  const products = await fetchYunPageList(credentials, "getProductList", {}, 200, 30, true);
  const available = new Set(products.map((row) => firstText(row.product_sku).toUpperCase()));
  return { orderNo: "", missingSkus: lines.map((line) => line.sku).filter((sku) => !available.has(sku)) };
}

function yunAsnSummary(row) {
  return {
    receivingCode: firstText(row?.receiving_code),
    referenceNo: firstText(row?.reference_no),
    status: firstText(row?.receiving_status),
    warehouseCode: firstText(row?.warehouse_code),
    boxTotal: firstNumber(row?.box_total),
    skuTotal: firstNumber(row?.sku_total),
    itemCount: Array.isArray(row?.items) ? row.items.length : 0,
  };
}

export async function repairYunAsnCartons(connection, input, { apply = false } = {}) {
  if (connection?.providerId !== "yunwms_ru") throw new Error("仅 YunWMS 入库单支持逐箱原单修正。");
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) throw new Error("缺少 YunWMS baseUrl / appKey / appToken，不能修正入库单。");
  const receivingCode = firstText(input?.receivingCode);
  if (!receivingCode) throw new Error("缺少 YunWMS 入库单号，不能执行原单修正。");
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  if (!configuredText(warehouseCode)) throw new Error("未解析到 YunWMS 仓库编码，不能修正入库单。");
  const payload = buildYunAsnPayload(input, warehouseCode, receivingCode);
  const before = await getYunAsnByReceivingCode(credentials, receivingCode);
  if (firstText(before.reference_no) !== payload.reference_no) throw new Error("YunWMS 入库单参考号与中台发运单号不一致，已停止自动修正。");
  if (firstText(before.warehouse_code) !== warehouseCode) throw new Error("YunWMS 入库单仓库与中台目标仓不一致，已停止自动修正。");
  if (yunAsnRowsMatch(before, payload.items)) {
    return { ok: true, applied: false, alreadyCorrect: true, before: yunAsnSummary(before), after: yunAsnSummary(before) };
  }
  if (firstText(before.receiving_status).toUpperCase() !== "C") {
    throw new Error(`YunWMS 入库单状态为 ${firstText(before.receiving_status) || "未知"}，仅“新建(C)”状态允许自动修正。`);
  }
  if (!apply) {
    return {
      ok: true,
      applied: false,
      alreadyCorrect: false,
      before: yunAsnSummary(before),
      expected: {
        boxTotal: new Set(payload.items.map((item) => item.box_no)).size,
        skuTotal: payload.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
        itemCount: payload.items.length,
      },
    };
  }
  const result = await postYun(credentials, "modifyAsn", payload);
  if (String(result?.ask || "").toLowerCase() !== "success") {
    throw new Error(`YunWMS 原单修正失败：${firstText(result?.message, result?.error) || "未知错误"}`);
  }
  const after = await getYunAsnByReceivingCode(credentials, receivingCode);
  if (!yunAsnRowsMatch(after, payload.items)) {
    throw new Error("YunWMS 已接受修改请求，但回读的箱数、箱号或每箱件数不一致，请立即在 WMS 人工核对。");
  }
  return { ok: true, applied: true, alreadyCorrect: false, before: yunAsnSummary(before), after: yunAsnSummary(after) };
}

export async function previewWarehouseStockupOrder(connection, input) {
  const capability = warehouseStockupCreateCapability(connection);
  if (!capability.supported || !capability.configured) throw new Error(capability.message);
  const lines = validateCreateLines(input);
  if (connection.providerId === "yunwms_ru") {
    const credentials = yunCredentials(connection);
    const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
    if (!configuredText(warehouseCode)) throw new Error("未解析到 YunWMS 仓库编码，不能预览入库单。");
    const payload = buildYunAsnPayload(input, warehouseCode);
    const items = payload.items;
    return {
      ok: true,
      providerId: connection.providerId,
      documentLabel: capability.documentLabel,
      createMode: capability.createMode,
      canVerify: true,
      warehouseCode,
      referenceNo: firstText(input.referenceNo),
      eta: firstText(input.eta),
      carrier: firstText(input.carrier),
      trackingNo: payload.tracking_number,
      trackingNoGenerated: !meaningfulTrackingNumber(input.trackingNo),
      totalBoxes: new Set(items.map((item) => item.box_no)).size,
      totalQuantity: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
      itemCount: items.length,
      lines: lines.map((line) => ({
        sku: line.sku,
        productName: line.productName,
        imageUrl: firstText(input.lines?.find((item) => firstText(item?.sku) === line.sku)?.imageUrl),
        quantity: line.quantity,
         cartonCount: line.cartonCount,
         unitsPerCarton: line.unitsPerCarton,
         packagingGroups: line.packagingGroups,
      })),
    };
  }
  const items = buildSeaStockupItems(input);
  return {
    ok: true,
    providerId: connection.providerId,
    documentLabel: capability.documentLabel,
    createMode: capability.createMode,
    canVerify: false,
    warehouseCode: firstText(connection.warehouseId, connection.warehouseCode),
    referenceNo: firstText(input.referenceNo),
    eta: firstText(input.eta),
    carrier: firstText(input.carrier),
    trackingNo: firstText(input.trackingNo),
    totalBoxes: new Set(items.map((item) => item.boxSn)).size,
    totalQuantity: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    itemCount: items.length,
    lines: lines.map((line) => ({
      sku: line.sku,
      productName: line.productName,
      imageUrl: firstText(input.lines?.find((item) => firstText(item?.sku) === line.sku)?.imageUrl),
      quantity: line.quantity,
       cartonCount: line.cartonCount,
       unitsPerCarton: line.unitsPerCarton,
       packagingGroups: line.packagingGroups,
    })),
  };
}

export async function cancelWarehouseStockupOrder(connection, input) {
  if (connection?.providerId === "sea_wms") {
    const credentials = seaCredentials(connection);
    if (!hasSeaCredentials(credentials)) throw new Error("缺少 SEA WMS 授权，不能取消备货单。");
    const warehouseStockOrderId = firstText(input?.receivingCode, input?.warehouseStockOrderId);
    const referenceNo = firstText(input?.referenceNo);
    if (!warehouseStockOrderId || !referenceNo) throw new Error("缺少备货单号或发运参考号，不能安全取消备货单。");
    const warehouseId = await resolveSeaWarehouseId(credentials, connection);
    const findExactOrder = async () => {
      const rows = await fetchSeaPageList(credentials, "/warehouse_stock_order/search_page", {
        pageSize: 100,
        warehouseId,
        warehouseStockOrderId,
      }, 100);
      return rows.find((row) => firstText(
        row?.warehouseStockOrderId,
        row?.warehouseStockOrderNo,
        row?.stockOrderNo,
        row?.orderNo,
        row?.id,
      ) === warehouseStockOrderId) || null;
    };
    const summarize = (row) => ({
      warehouseStockOrderId,
      referenceNo: firstText(row?.thirdOrderSn, row?.referenceNo),
      status: firstText(row?.status, row?.stage, row?.orderStatus),
      boxTotal: new Set((Array.isArray(row?.goodsSkuList) ? row.goodsSkuList : []).map((item) => firstNumber(item?.boxSn))).size,
      quantityTotal: (Array.isArray(row?.goodsSkuList) ? row.goodsSkuList : []).reduce((sum, item) => sum + firstNumber(item?.quantity), 0),
    });
    const isCancelled = (status) => /cancel|discard|void|invalid/i.test(firstText(status));
    const beforeRow = await findExactOrder();
    if (!beforeRow) throw new Error(`SEA WMS 备货单 ${warehouseStockOrderId} 无法被唯一定位，已停止取消。`);
    const before = summarize(beforeRow);
    if (before.referenceNo !== referenceNo) throw new Error("SEA WMS 备货单参考号与中台发运单号不一致，已停止取消。");
    if (isCancelled(before.status)) return { ok: true, alreadyCancelled: true, before, after: before };
    const payload = await postSea(credentials, "/warehouse_stock_order/discard", {
      warehouseStockOrderId,
      customerNote: `同舟中台撤回错误备货单 ${referenceNo}`.slice(0, 200),
    });
    if (!isSuccessfulPayload(payload) || payload?.success === false) {
      throw new Error(`SEA WMS 取消备货单失败：${payloadMessage(payload)}`);
    }
    const returnedOrderId = firstText(payload?.data?.warehouseStockOrderId, payload?.warehouseStockOrderId);
    if (returnedOrderId && returnedOrderId !== warehouseStockOrderId) {
      throw new Error("SEA WMS 返回的备货单号与取消目标不一致，请立即人工核对。");
    }
    const afterRow = await findExactOrder();
    const after = afterRow ? summarize(afterRow) : { ...before, status: "cancelled", noLongerVisible: true };
    if (afterRow && !isCancelled(after.status)) {
      throw new Error(`SEA WMS 已接收取消请求，但回读状态仍为 ${after.status || "未知"}，中台未更新状态。`);
    }
    return { ok: true, alreadyCancelled: false, before, after };
  }
  if (connection?.providerId !== "yunwms_ru") throw new Error("当前仓库系统暂不支持从中台撤回或作废该单据。");
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) throw new Error("缺少 YunWMS 授权，不能撤回入库单。");
  const receivingCode = firstText(input?.receivingCode);
  const referenceNo = firstText(input?.referenceNo);
  if (!receivingCode || !referenceNo) throw new Error("缺少入库单号或发运参考号，不能安全作废。");
  const before = await getYunAsnByReceivingCode(credentials, receivingCode);
  if (firstText(before.reference_no) !== referenceNo) throw new Error("YunWMS 入库单参考号与中台发运单号不一致，已停止作废。");
  const beforeStatus = firstText(before.receiving_status).toUpperCase();
  if (beforeStatus === "X") return { ok: true, alreadyCancelled: true, before: yunAsnSummary(before), after: yunAsnSummary(before) };
  if (!new Set(["C", "W"]).has(beforeStatus)) {
    throw new Error(`YunWMS 入库单状态为 ${beforeStatus || "未知"}，不能直接撤回；请先在 WMS 按当前流程拦截或处理。`);
  }
  const result = await postYun(credentials, "cancelAsn", { receiving_code: receivingCode, reference_no: referenceNo });
  if (String(result?.ask || "").toLowerCase() !== "success") {
    throw new Error(`YunWMS 作废入库单失败：${firstText(result?.message, result?.error?.errMessage) || "未知错误"}`);
  }
  let after = await getYunAsnByReceivingCode(credentials, receivingCode);
  if (firstText(after.receiving_status).toUpperCase() !== "X") {
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    after = await getYunAsnByReceivingCode(credentials, receivingCode);
  }
  if (firstText(after.receiving_status).toUpperCase() !== "X") {
    throw new Error("YunWMS 已接受作废请求，但回读状态尚未变为废弃(X)，请立即到 WMS 核对。");
  }
  return { ok: true, alreadyCancelled: false, before: yunAsnSummary(before), after: yunAsnSummary(after) };
}


function seaPackingOrderNo(row) {
  return firstText(row.warehouseStockOrderNo, row.stockOrderNo, configuredText(String(row.warehouseStockOrderId ?? "")), row.orderNo);
}

function seaPackingTimestamp(value) {
  const source = firstText(value);
  if (!source) return "";
  // SEA WMS returns unqualified date-times in its UTC+8 service time zone.
  const timestamp = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(source)
    ? source.replace(" ", "T") + "+08:00" : source;
  const instant = Date.parse(timestamp);
  return Number.isFinite(instant) ? new Date(instant).toISOString() : "";
}

function seaPackingProgress(row, checkedAt) {
  const referenceNo = firstText(row.thirdOrderSn, row.referenceNo);
  const providerStatus = firstText(row.tab, row.status, row.orderStatus).toLowerCase();
  const createdAt = seaPackingTimestamp(row.gmtCreate);
  const submittedAt = seaPackingTimestamp(row.gmtApply);
  const signingAt = seaPackingTimestamp(row.gmtSignStart);
  const signedAt = seaPackingTimestamp(row.gmtSignEnd);
  const receivingAt = seaPackingTimestamp(row.gmtInStorageStart);
  const receivedAt = seaPackingTimestamp(row.gmtInStorageEnd);
  const cancelledAt = seaPackingTimestamp(row.gmtDiscard);
  const signals = [row.tab, row.status, row.orderStatus].map((value) => firstText(value).toLowerCase());
  const has = (...states) => states.some((state) => signals.includes(state));
  const phase = cancelledAt || has("discard", "discarded", "cancelled", "canceled", "voided") ? "cancelled"
    : receivedAt || has("had_in_storage") ? "received"
    : receivingAt || has("in_storage") ? "receiving"
    : signedAt || has("wait_in_storage", "wait_for_in_storage", "signed") ? "signed"
    : signingAt || has("signing") ? "signing"
    : submittedAt || has("on_way") ? "in_transit"
    : has("draft") ? "draft" : "unknown";

  return {
    referenceNo, orderNo: seaPackingOrderNo(row), phase, providerStatus, checkedAt,
    createdAt, submittedAt, signingAt, signedAt, receivingAt, receivedAt, cancelledAt,
  };
}

export async function lookupSeaPackingStockupProgress(connection, { referenceNo, wmsOrderNo }) {
  const credentials = seaCredentials(connection);
  if (connection.providerId !== "sea_wms" || !hasSeaCredentials(credentials)) throw new Error("SEA WMS 连接未配置。");
  const warehouseId = await resolveSeaWarehouseId(credentials, connection);
  if (!configuredText(warehouseId)) throw new Error("未解析到 SEA WMS 仓库 ID。");
  const checkedAt = new Date().toISOString();
  const exact = await fetchSeaPageListWithMeta(credentials, "/warehouse_stock_order/search_page", { warehouseId, thirdOrderSn: referenceNo, pageSize: 100 }, 20);
  const matching = exact.items.filter((row) => firstText(row.thirdOrderSn, row.referenceNo) === referenceNo && seaPackingOrderNo(row) === wmsOrderNo);
  if (exact.reachedPageLimit || matching.length !== 1) throw new Error("WMS 未返回唯一的对应备货单，请核对 WMS 单号。");
  return seaPackingProgress(matching[0], checkedAt);
}

export async function checkSeaPackingStockup(connection, { referenceNo, lines = [] }) {
  const credentials = seaCredentials(connection);
  if (connection.providerId !== "sea_wms" || !hasSeaCredentials(credentials)) throw new Error("SEA WMS 建单连接未配置。");
  const warehouseId = await resolveSeaWarehouseId(credentials, connection);
  if (!configuredText(warehouseId)) throw new Error("未解析到 SEA WMS 仓库 ID。");

  const checkedAt = new Date().toISOString();
  const query = { warehouseId, pageSize: 100 };
  const exact = await fetchSeaPageListWithMeta(credentials, "/warehouse_stock_order/search_page", { ...query, thirdOrderSn: referenceNo }, 3);
  const matchReference = (row) => firstText(row.thirdOrderSn, row.referenceNo) === referenceNo
    && !/cancel|discard|void|invalid|作废|取消/i.test(firstText(row.status, row.tab, row.orderStatus));
  let matches = exact.items.filter(matchReference);
  let complete = !exact.reachedPageLimit;
  if (!matches.length || !complete) {
    const broad = await fetchSeaPageListWithMeta(credentials, "/warehouse_stock_order/search_page", query, 35);
    matches = broad.items.filter(matchReference);
    complete = !broad.reachedPageLimit;
  }
  if (!complete || matches.length > 1) throw new Error("WMS 编号查询未完整返回唯一结果，请按中台参考单号核对。");

  const products = await fetchSeaPageListWithMeta(credentials, "/goods/search_goods_sku_page", { pageSize: 100 }, 35);
  const productCodes = new Map(products.items.map((row) => [String(row.goodsSkuId ?? row.id ?? ""), firstText(row.goodsSkuOuterId, row.sku, row.skuCode, row.goodsSkuCode, row.goodsCode, row.customSku).toUpperCase()]));
  const available = new Set(productCodes.values());
  const missingSkus = [...new Set(lines.map((line) => firstText(line.sku).toUpperCase()))].filter((sku) => !available.has(sku));
  if (products.reachedPageLimit && missingSkus.length) throw new Error("WMS 商品目录未完整返回，无法确认全部 SKU。");

  const row = matches[0];
  if (!row) return { orderNo: "", missingSkus };
  const orderNo = seaPackingOrderNo(row);
  const actual = Array.isArray(row.goodsSkuList) ? row.goodsSkuList : [];
  const expected = buildSeaStockupItems({ lines });
  const normalize = ({ goodsSkuOuterId, sku, goodsSkuId, boxSn, quantity }) => [
    firstText(goodsSkuOuterId, sku, productCodes.get(String(goodsSkuId ?? ""))).toUpperCase(),
    Number(boxSn),
    Number(quantity),
  ];
  const sorted = (items) => items.map(normalize).map((item) => JSON.stringify(item)).sort();
  if (!orderNo || JSON.stringify(sorted(actual)) !== JSON.stringify(sorted(expected))) {
    throw new Error("WMS 已出现相同参考单号，逐箱数据尚未核对一致，请检查后处理。");
  }
  return { orderNo, missingSkus: [], wmsProgress: seaPackingProgress(row, checkedAt) };
}

async function createSeaStockupOrder(connection, input) {
  const credentials = seaCredentials(connection);
  if (!hasSeaCredentials(credentials)) throw new Error("缺少 SEA WMS baseUrl / AppKey / AppSecret，不能创建备货单。");
  const warehouseId = await resolveSeaWarehouseId(credentials, connection);
  if (!configuredText(warehouseId)) throw new Error("未解析到 SEA WMS 仓库 ID，不能创建备货单。");
  const lines = buildSeaStockupItems(input);
  const carrier = firstText(input.carrier);
  const trackingNo = firstText(input.trackingNo);
  const payload = await postSea(credentials, "/warehouse_stock_order/add", {
    warehouseId,
    isDraft: 1,
    thirdOrderSn: firstText(input.referenceNo).slice(0, 50),
    customerNote: firstText(input.customerNote).slice(0, 200),
    ...(carrier && trackingNo ? { logisticsCompany: carrier, trackingNo } : {}),
    goodsSkuList: lines,
  });
  if (!isSuccessfulPayload(payload) || payload?.success === false) {
    throw new Error(`SEA WMS 创建草稿备货单失败：${payloadMessage(payload)}`);
  }
  const orderNo = firstText(
    payload?.data?.warehouseStockOrderNo,
    configuredText(String(payload?.data?.warehouseStockOrderId ?? "")),
    payload?.warehouseStockOrderNo,
    configuredText(String(payload?.warehouseStockOrderId ?? "")),
  );
  if (!orderNo) throw new Error("SEA WMS 返回成功但缺少备货单 ID，请在 WMS 核实后再重试，避免重复建单。");
  return {
    ok: true,
    providerId: connection.providerId,
    createMode: "draft",
    warehouseId,
    orderNo,
    raw: payload,
  };
}

function readableYunAsnCreateFailure(payload) {
  const message = firstText(payload?.message, payload?.error) || "未知错误";
  const missingSkus = [];
  const seen = new Set();
  const matcher = /SKU\s*[:：]\s*([^,，;；\s]+)\s*不存在/gi;
  for (const match of message.matchAll(matcher)) {
    const sku = firstText(match[1]).toUpperCase();
    if (!sku || seen.has(sku)) continue;
    seen.add(sku);
    missingSkus.push(sku);
  }
  if (missingSkus.length) {
    return `YunWMS 尚未建档 ${missingSkus.length} 个 SKU：${missingSkus.join("、")}。请先完成商品建档后重试，本次未创建入库单，也未扣减库存。`;
  }
  return `YunWMS 创建未审核入库单失败：${message}`;
}

async function createYunAsn(connection, input) {
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) throw new Error("缺少 YunWMS baseUrl / appKey / appToken，不能创建入库单。");
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  if (!configuredText(warehouseCode)) throw new Error("未解析到 YunWMS 仓库编码，不能创建入库单。");
  const referenceNo = firstText(input?.referenceNo).slice(0, 50);
  const previousRows = await getYunAsnRowsByReference(credentials, referenceNo);
  const activeRows = previousRows.filter((row) => firstText(row?.receiving_status).toUpperCase() !== "X");
  if (activeRows.length > 1) {
    throw new Error(`YunWMS 中存在多个参考号为 ${referenceNo} 的有效入库单，请先人工核对，已停止重复建单。`);
  }
  if (activeRows.length === 1) {
    const receivingCode = firstText(activeRows[0]?.receiving_code);
    const existing = receivingCode ? await getYunAsnByReceivingCode(credentials, receivingCode) : activeRows[0];
    const expected = buildYunAsnPayload(input, warehouseCode);
    if (firstText(existing?.warehouse_code) !== warehouseCode || !yunAsnRowsMatch(existing, expected.items)) {
      throw new Error(`YunWMS 已存在参考号为 ${referenceNo} 的入库单，但仓库或商品明细与本次发运不一致，请人工核对。`);
    }
    return {
      ok: true,
      providerId: connection.providerId,
      createMode: input?.verify ? "verified" : "unverified",
      warehouseId: warehouseCode,
      orderNo: receivingCode,
      alreadyCreated: true,
      raw: existing,
    };
  }
  const trackingNumber = meaningfulTrackingNumber(input?.trackingNo)
    || fallbackYunTrackingNumber(referenceNo, previousRows.length);
  const requestPayload = buildYunAsnPayload({ ...input, trackingNo: trackingNumber }, warehouseCode);
  const payload = await postYun(credentials, "createAsn", requestPayload);
  if (String(payload?.ask || "").toLowerCase() !== "success") {
    throw new Error(readableYunAsnCreateFailure(payload));
  }
  const orderNo = firstText(payload?.data?.receiving_code, payload?.data?.receivingCode, payload?.receiving_code);
  if (!orderNo) throw new Error("YunWMS 返回成功但缺少入库单号，请在 WMS 核实后再重试，避免重复建单。");
  return {
    ok: true,
    providerId: connection.providerId,
    createMode: input?.verify ? "verified" : "unverified",
    warehouseId: warehouseCode,
    orderNo,
    raw: payload,
  };
}

export async function createWarehouseStockupOrder(connection, input) {
  const capability = warehouseStockupCreateCapability(connection);
  if (!capability.supported) throw new Error(capability.message);
  if (!capability.configured) throw new Error(capability.message);
  if (!firstText(input?.referenceNo)) throw new Error("缺少外部参考号，不能安全创建 WMS 单据。");
  if (connection.providerId === "sea_wms") return createSeaStockupOrder(connection, input);
  if (connection.providerId === "yunwms_ru") return createYunAsn(connection, input);
  throw new Error(capability.message);
}

export function warehouseOutboundCreateCapability(connection) {
  if (connection?.providerId !== "yunwms_ru") {
    return {
      supported: false,
      configured: false,
      message: "当前仅俄罗斯 YunWMS 支持平台订单推单。",
    };
  }
  const credentials = yunCredentials(connection);
  const configured = hasYunCredentials(credentials) && Boolean(configuredText(credentials.warehouseCode));
  return {
    supported: true,
    configured,
    message: configured ? "可创建并审核俄罗斯 YunWMS 出库单。" : "请先完成俄罗斯 YunWMS 授权及仓库代码配置。",
  };
}

function normalizeYunOutboundOrder(payload, connection, normalizedReferenceNo) {
  const order = payload?.data && typeof payload.data === "object" ? payload.data : {};
  const orderNo = firstText(order.order_code, payload?.order_code);
  const message = firstText(payload?.message, payload?.Error?.errMessage, payload?.error);
  const success = String(payload?.ask || "").toLowerCase() === "success";
  const clearlyNotFound = /not\s*found|does\s*not\s*exist|no\s*data|不存在|未找到|查询不到|无此/i.test(message);
  if (!success && !orderNo && !clearlyNotFound) {
    throw new Error(`YunWMS 查询订单失败：${message || "未知错误"}`);
  }
  const items = Array.isArray(order.items) ? order.items
    : Array.isArray(order.item) ? order.item
      : Array.isArray(order.products) ? order.products : [];
  return {
    summary: {
      ok: true,
      found: Boolean(orderNo),
      providerId: connection.providerId,
      referenceNo: normalizedReferenceNo,
      actualReferenceNo: firstText(order.reference_no, order.refrence_no),
      operationFeeCny: success ? readYunOperationFee(order) : null,
      orderNo,
      status: firstText(order.order_status, order.status).toUpperCase(),
      platform: firstText(order.platform),
      platformShop: firstText(order.platform_shop, order.platformShop),
      warehouseCode: firstText(order.warehouse_code, order.warehouseCode),
      shippingMethod: firstText(order.shipping_method, order.shippingMethod),
      createdAt: firstText(order.date_create, order.created_at),
      releasedAt: firstText(order.date_release, order.released_at),
      shippedAt: firstText(order.date_shipping, order.shipped_at),
      items: items.map((item) => ({
        sku: firstText(item.product_sku, item.sku, item.reference_no).toUpperCase(),
        quantity: Math.max(0, firstNumber(item.quantity, item.qty, item.product_quantity)),
      })).filter((item) => item.sku),
    },
    order,
  };
}

async function queryYunOutboundOrder(connection, referenceNo) {
  if (connection?.providerId !== "yunwms_ru") {
    throw new Error("当前仅俄罗斯 YunWMS 支持 Ozon 订单查询。");
  }
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) {
    throw new Error("缺少 YunWMS baseUrl / appKey / appToken，不能查询 Ozon 订单。");
  }
  const normalizedReferenceNo = firstText(referenceNo);
  if (!normalizedReferenceNo) throw new Error("缺少 Ozon 发货单号，不能查询 WMS。");

  const payload = await postYun(credentials, "getOrderByRefCode", { reference_no: normalizedReferenceNo });
  return { credentials, ...normalizeYunOutboundOrder(payload, connection, normalizedReferenceNo) };
}

export async function findWarehouseOutboundOrder(connection, referenceNo) {
  const result = await queryYunOutboundOrder(connection, referenceNo);
  return result.summary;
}

function outboundLineMap(items = []) {
  const result = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const sku = firstText(item?.sku, item?.product_sku).toUpperCase();
    const quantity = Math.max(0, firstNumber(item?.quantity, item?.qty, item?.product_quantity));
    if (!sku || quantity <= 0) continue;
    result.set(sku, (result.get(sku) || 0) + quantity);
  }
  return result;
}

function outboundLinesMatch(actualItems, expectedItems) {
  const actual = outboundLineMap(actualItems);
  const expected = outboundLineMap(expectedItems);
  if (!actual.size || actual.size !== expected.size) return false;
  return Array.from(expected).every(([sku, quantity]) => actual.get(sku) === quantity);
}

function yunOrderRecipient(order = {}, fallback = {}) {
  return {
    countryCode: firstText(order.country_code, order.consignee_country_code, fallback.countryCode, "RU").toUpperCase(),
    province: firstText(order.province, order.consignee_state, fallback.province),
    city: firstText(order.city, order.consignee_city, fallback.city),
    district: firstText(order.district, order.consignee_district, fallback.district),
    address1: firstText(order.address1, order.consignee_address1, fallback.address1),
    address2: firstText(order.address2, order.consignee_address2, fallback.address2),
    address3: firstText(order.address3, order.consignee_address3, fallback.address3),
    zipcode: firstText(order.zipcode, order.consigne_zipcode, order.consignee_zipcode, fallback.zipcode),
    doorplate: firstText(order.doorplate, order.consignee_doorplate, fallback.doorplate),
    company: firstText(order.company, order.consignee_company, fallback.company),
    name: firstText(order.name, order.consignee_name, fallback.name),
    phone: firstText(order.phone, order.consignee_phone, fallback.phone),
    cellPhone: firstText(order.cell_phone, order.consignee_cell_phone),
    phoneExtension: firstText(order.phone_extension),
    email: firstText(order.email, order.consignee_email, fallback.email),
  };
}

/**
 * Replaces the line items of an existing, unverified YunWMS order and submits
 * it for warehouse fulfillment. This intentionally never creates a new order:
 * the Ozon store integration remains the single source of WMS order creation.
 */
export async function updateAndVerifyWarehouseOutboundOrder(connection, input = {}) {
  const referenceNo = firstText(input.referenceNo);
  if (!referenceNo) throw new Error("缺少 Ozon 发货单号，不能设定 SKU 并审单。");
  const lines = validateCreateLines(input, { requirePackaging: false });
  let queried = await queryYunOutboundOrder(connection, referenceNo);
  let current = queried.summary;
  let generatedFromPlatformOrder = false;
  let generatedDetails = null;
  if (!current.found || !current.orderNo) {
    const generated = await generateYunPendingPlatformOrder(connection, queried.credentials, input);
    if (!generated.found) {
      return {
        ...current,
        platformPending: false,
        generationRequested: false,
        updated: false,
        verified: false,
      };
    }
    generatedDetails = generated;
    generatedFromPlatformOrder = true;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 250));
      queried = await queryYunOutboundOrder(connection, referenceNo);
      current = queried.summary;
      if (current.found && current.orderNo) break;
    }
    if (!current.found || !current.orderNo) {
      return {
        ...current,
        platformPending: true,
        generationRequested: true,
        pendingConfirmation: true,
        updated: false,
        verified: false,
        platformShop: firstText(generatedDetails?.platformShop),
        warehouseCode: firstText(generatedDetails?.warehouseCode),
        shippingMethod: firstText(generatedDetails?.shippingMethod),
      };
    }
  }

  const platform = firstText(current.platform).toUpperCase();
  if (platform && platform !== "OZON") {
    throw new Error(`WMS 返回的平台为 ${current.platform}，与 Ozon 不一致，已停止审单。`);
  }
  const expectedShop = firstText(input.platformShop);
  if (expectedShop && current.platformShop && expectedShop !== current.platformShop) {
    throw new Error(`WMS 店铺 ${current.platformShop} 与路由店铺 ${expectedShop} 不一致，已停止审单。`);
  }
  const expectedWarehouseCode = firstText(input.warehouseCode, connection?.warehouseCode, connection?.resolvedWarehouseId);
  if (expectedWarehouseCode && current.warehouseCode && expectedWarehouseCode !== current.warehouseCode) {
    throw new Error(`WMS 仓库 ${current.warehouseCode} 与路由仓库 ${expectedWarehouseCode} 不一致，已停止审单。`);
  }

  const status = firstText(current.status).toUpperCase();
  const alreadyReleased = ["W", "D"].includes(status);
  if (alreadyReleased) {
    if (!outboundLinesMatch(current.items, lines)) {
      throw new Error(`WMS 订单已${status === "D" ? "发货" : "审核到待发货"}，但 SKU / 数量与中台不一致，不能再自动修改。`);
    }
    return { ...current, updated: false, verified: true, alreadyVerified: true, generatedFromPlatformOrder };
  }
  if (status !== "C") {
    const label = { H: "暂存", N: "异常订单", P: "问题件", X: "已作废" }[status] || status || "未知";
    throw new Error(`WMS 订单当前状态为“${label}”，仅“待审核”订单允许自动设定 SKU 并审单。`);
  }

  const recipient = yunOrderRecipient(queried.order, input.recipient);
  const missing = [
    [recipient.countryCode, "国家"],
    [recipient.address1, "详细地址"],
    [recipient.zipcode, "邮编"],
    [recipient.name, "收件人"],
  ].filter(([value]) => !value).map(([, label]) => label);
  if (missing.length) {
    throw new Error(`WMS 原订单缺少${missing.join("、")}，无法安全覆盖商品明细，请先检查店铺自动拉单数据。`);
  }
  const shippingMethod = firstText(input.shippingMethod, current.shippingMethod);
  if (!expectedWarehouseCode) throw new Error("未识别俄罗斯仓库代码，已停止审单。");
  if (!shippingMethod) throw new Error("未配置 WMS 物流方式代码，已停止审单。");

  const payload = await postYun(queried.credentials, "modifyOrder", {
    order_code: current.orderNo,
    reference_no: referenceNo,
    platform: firstText(current.platform, "OZON"),
    warehouse_code: expectedWarehouseCode,
    shipping_method: shippingMethod,
    country_code: recipient.countryCode,
    province: recipient.province,
    city: recipient.city,
    district: recipient.district,
    address1: recipient.address1,
    address2: recipient.address2,
    address3: recipient.address3,
    zipcode: recipient.zipcode,
    doorplate: recipient.doorplate,
    company: recipient.company,
    name: recipient.name,
    phone: recipient.phone,
    cell_phone: recipient.cellPhone,
    phone_extension: recipient.phoneExtension,
    email: recipient.email,
    platform_shop: firstText(current.platformShop, expectedShop),
    order_desc: firstText(queried.order.order_desc, input.description, `Ozon ${referenceNo}`).slice(0, 500),
    remark: firstText(queried.order.remark, input.remark, "同舟中台设定 SKU 并审单").slice(0, 500),
    verify: 1,
    forceVerify: 0,
    async: 0,
    items: lines.map((line) => ({
      product_sku: line.sku,
      quantity: line.quantity,
      product_name: firstText(line.productName),
      product_name_en: firstText(line.productName),
      product_declared_value: firstNumber(line.unitPrice),
      reference_no: firstText(line.offerId),
    })),
  });
  if (String(payload?.ask || "").toLowerCase() !== "success") {
    throw new Error(`YunWMS 设定 SKU 并审单失败：${firstText(payload?.message, payload?.Error?.errMessage, payload?.error) || "未知错误"}`);
  }

  let confirmed = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 200));
    const next = await queryYunOutboundOrder(connection, referenceNo);
    confirmed = next.summary;
    if (["W", "D"].includes(firstText(confirmed.status).toUpperCase())) break;
  }
  if (!confirmed?.found || confirmed.orderNo !== current.orderNo) {
    throw new Error("WMS 已接收审单请求，但回查未找到同一张订单；系统已停止继续操作，请勿重复点击。");
  }
  const linesConfirmed = outboundLinesMatch(confirmed.items, lines);
  const verified = ["W", "D"].includes(firstText(confirmed.status).toUpperCase());
  if (verified && !linesConfirmed) {
    throw new Error("WMS 已完成审单，但回查的 SKU / 数量与中台不一致，请勿重复点击并联系管理员核对。");
  }
  return {
    ...confirmed,
    updated: true,
    verified: verified && linesConfirmed,
    pendingConfirmation: !verified || !linesConfirmed,
    generatedFromPlatformOrder,
  };
}

function normalizeOutboundRecipient(value = {}) {
  return {
    countryCode: firstText(value.countryCode, "RU").toUpperCase(),
    province: firstText(value.province),
    city: firstText(value.city),
    district: firstText(value.district),
    address1: firstText(value.address1),
    address2: firstText(value.address2),
    address3: firstText(value.address3),
    zipcode: firstText(value.zipcode),
    doorplate: firstText(value.doorplate),
    company: firstText(value.company),
    name: firstText(value.name),
    phone: firstText(value.phone),
    email: firstText(value.email),
  };
}

export async function createWarehouseOutboundOrder(connection, input) {
  const capability = warehouseOutboundCreateCapability(connection);
  if (!capability.supported || !capability.configured) throw new Error(capability.message);

  const referenceNo = firstText(input?.referenceNo);
  const shippingMethod = firstText(input?.shippingMethod);
  if (!referenceNo) throw new Error("缺少平台发货单号，不能安全推单。");
  if (!shippingMethod) throw new Error("请先配置该 Ozon 仓对应的 YunWMS 物流方式代码。");

  const lines = validateCreateLines(input, { requirePackaging: false });
  const recipient = normalizeOutboundRecipient(input?.recipient);
  const requiredRecipient = [
    [recipient.address1, "详细地址"],
    [recipient.zipcode, "邮编"],
    [recipient.name, "收件人"],
    [recipient.phone, "联系电话"],
  ].filter(([value]) => !value).map(([, label]) => label);
  if (requiredRecipient.length) throw new Error(`推单缺少${requiredRecipient.join("、")}；请补充 Ozon 仓路由的默认收件信息。`);

  const credentials = yunCredentials(connection);
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  if (!warehouseCode) throw new Error("未能识别俄罗斯 YunWMS 仓库代码，已停止推单。");

  // YunWMS reference_no is our idempotency key. Querying first prevents a retry
  // after a network timeout from creating a second outbound order.
  const existing = await postYun(credentials, "getOrderByRefCode", { reference_no: referenceNo });
  const existingOrderNo = firstText(existing?.data?.order_code, existing?.order_code);
  if (String(existing?.ask || "").toLowerCase() === "success" && existingOrderNo) {
    return {
      ok: true,
      duplicate: true,
      providerId: connection.providerId,
      warehouseId: warehouseCode,
      orderNo: existingOrderNo,
      referenceNo,
    };
  }

  const payload = await postYun(credentials, "createOrder", {
    platform: "OTHER",
    warehouse_code: warehouseCode,
    shipping_method: shippingMethod,
    reference_no: referenceNo,
    ...(firstText(input?.orderNumber) ? { aliexpress_order_no: firstText(input.orderNumber) } : {}),
    country_code: recipient.countryCode || "RU",
    province: recipient.province,
    city: recipient.city,
    district: recipient.district,
    address1: recipient.address1,
    address2: recipient.address2,
    address3: recipient.address3,
    zipcode: recipient.zipcode,
    doorplate: recipient.doorplate,
    company: recipient.company,
    name: recipient.name,
    phone: recipient.phone,
    email: recipient.email,
    platform_shop: firstText(input?.shopName),
    order_desc: firstText(input?.description, `Ozon ${referenceNo}`).slice(0, 500),
    remark: firstText(input?.remark, "同舟中台审核推单").slice(0, 500),
    order_sale_amount: firstNumber(input?.saleAmount),
    order_sale_currency: firstText(input?.currency, "RUB"),
    verify: input?.verify === false ? 0 : 1,
    forceVerify: 0,
    async: 0,
    items: lines.map((line) => ({
      product_sku: line.sku,
      quantity: line.quantity,
      product_name: firstText(line.productName),
      product_name_en: firstText(line.productName),
      product_declared_value: firstNumber(line.unitPrice),
      reference_no: firstText(line.offerId),
    })),
  });
  if (String(payload?.ask || "").toLowerCase() !== "success") {
    throw new Error(`YunWMS 创建订单失败：${firstText(payload?.message, payload?.Error?.errMessage, payload?.error) || "未知错误"}`);
  }
  const orderNo = firstText(payload?.order_code, payload?.data?.order_code);
  if (!orderNo) throw new Error("YunWMS 返回成功但缺少订单号；请先在 WMS 核对，避免重复推单。");
  return {
    ok: true,
    duplicate: false,
    providerId: connection.providerId,
    warehouseId: warehouseCode,
    orderNo,
    referenceNo,
  };
}

function normalizeYunProduct(item, connection) {
  const sku = firstText(item.product_sku, item.reference_no, item.product_barcode);
  const imageUrl = firstText(item.product_img, Array.isArray(item.product_img_list) ? item.product_img_list[0] : "");
  return {
    warehouseId: connection.id,
    goodsSkuId: firstText(item.product_id),
    country: connection.country,
    sku,
    countrySku: `${connection.country}-${sku}`,
    name: firstText(item.product_title, item.product_title_en, sku),
    purchasePrice: firstNumber(item.purchase_price, item.purchasePrice, item.cost_price, item.costPrice),
    purchasePriceCurrency: firstText(item.purchase_price_currency, item.purchasePriceCurrency, item.currency).toUpperCase(),
    imageUrl,
    imageSource: imageUrl ? "wms" : "",
    rawProvider: connection.providerId,
  };
}

export function normalizeYunInventory(item, connection) {
  const sku = firstText(item.product_sku, item.reference_no, item.product_barcode);
  const availableQty = firstNumber(item.sellable);
  const lockedQty = firstNumber(item.reserved);
  const waitInQty = firstNumber(item.pending);
  const inTransitQty = firstNumber(item.onway);
  const faultyQty = firstNumber(item.unsellable);
  const warehouseCode = firstText(item.warehouse_code, item.warehouseCode);
  const rawWarehouseName = firstText(item.warehouse_desc, item.warehouse_name);
  return {
    warehouseId: connection.id,
    warehouseName: firstText(connection.name, rawWarehouseName, warehouseCode),
    providerWarehouseCode: warehouseCode,
    providerWarehouseName: rawWarehouseName,
    country: connection.country,
    sku,
    countrySku: `${connection.country}-${sku}`,
    availableQty,
    lockedQty,
    waitInQty,
    inTransitQty,
    faultyQty,
    temporaryQty: 0,
    totalQty: availableQty + lockedQty,
    syncedAt: new Date().toISOString(),
  };
}

export function normalizeYunOrderRows(order, connection) {
  const shippedAt = firstText(order.date_shipping, order.ship_date, order.shipping_date, order.date_release, order.date_create);
  const status = firstText(order.order_status, order.status);
  const orderNo = firstText(order.order_code, order.reference_no, order.order_id);
  const platform = firstText(order.platform);
  const shopName = firstText(order.platform_shop, order.shop_name, order.store_name);
  const sourceAccount = firstText(order.sw_order_number);
  const externalOrderNo = firstText(order.reference_no);
  const salesAmount = firstNumber(order.order_sale_amount);
  const currency = firstText(order.order_sale_currency, order.currency);
  const projectGroup = /^TZ/i.test(firstText(shopName, sourceAccount, orderNo, externalOrderNo)) ? "同舟跨境项目" : "深六项目";
  const rawItems = Array.isArray(order.items) && order.items.length
    ? order.items
    : Array.isArray(order.order_pack_box)
      ? order.order_pack_box.flatMap((box) => Array.isArray(box.product_details) ? box.product_details : [])
      : [];
  const allocatedSalesAmounts = allocateOrderSalesAmount(rawItems, salesAmount);
  const allocatedTotal = allocatedSalesAmounts.reduce((sum, value) => sum + value, 0);
  const allocationResidual = roundMoney(salesAmount - allocatedTotal);
  const salesAmountValid = salesAmount > 0 && Boolean(currency) && Math.abs(allocationResidual) <= 0.01;

  return rawItems
    .map((item, index) => ({
      orderId: firstText(order.order_id, orderNo),
      orderNo,
      lineId: firstText(item.order_item_id, item.product_id, item.product_sku, `${orderNo}-${index}`),
      providerId: connection.providerId,
      warehouseId: connection.id,
      warehouseName: firstText(order.warehouse_desc, order.warehouse_name, connection.name),
      country: connection.country,
      status,
      shippedAt,
      verifiedShippedAt: firstText(order.date_shipping, order.ship_date, order.shipping_date),
      outboundType: firstText(order.outbound_type, order.order_type),
      createdAt: firstText(order.date_create, order.created_at),
      platform,
      shopName,
      shopCode: shopName,
      sourceAccount,
      externalOrderNo,
      projectGroup,
      sku: firstText(item.product_sku, item.sku, item.product_barcode),
      productName: firstText(item.product_title, item.product_name, item.name, item.product_sku, item.sku, item.product_barcode),
      quantity: firstNumber(item.quantity, item.qty, item.product_quantity),
      salesAmount: salesAmountValid ? allocatedSalesAmounts[index] || 0 : 0,
      salesAmountScope: salesAmountValid ? "order_allocated" : "missing_order_amount",
      salesAmountSource: salesAmountValid ? "order.order_sale_amount" : "",
      salesAmountOrderTotal: salesAmount,
      salesAmountAllocationResidual: allocationResidual,
      salesAmountValid,
      currency: salesAmountValid ? currency : "",
      rawProvider: connection.providerId,
    }))
    .filter((item) => item.quantity > 0);
}

export async function syncYunWmsOrdersRange(connection, dateFrom, dateTo) {
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) {
    return {
      warehouseId: connection.id,
      ok: false,
      skipped: true,
      message: "缺少 YunWMS baseUrl / appKey / appToken，已跳过订单同步。",
      orders: [],
    };
  }

  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  const start = normalizeDateOnly(dateFrom);
  const end = normalizeDateOnly(dateTo);
  const params = {
    ship_date_from: formatDateTimeForWms(start),
    ship_date_to: `${end} 23:59:59`,
    ...(warehouseCode ? { warehouse_code: warehouseCode } : {}),
  };
  const rows = validateYunWarehouseRows(
    await fetchYunPageList(credentials, "getOrderList", params, 500, wmsOrderMaxPages(), isSecondRussianWarehouse(connection)),
    warehouseCode,
    "order",
  );
  const orders = rows.flatMap((order) => normalizeYunOrderRows(order, connection));

  return {
    warehouseId: connection.id,
    ok: true,
    skipped: false,
    message: orders.length === 0 ? "YunWMS 订单接口成功但没有返回近 90 天已发货 SKU 明细。" : "",
    resolvedWarehouseId: warehouseCode,
    orders,
  };
}

export async function syncYunWmsOrders(connection, days = 90) {
  const timezone = firstText(connection?.timezone) || "Europe/Moscow";
  const end = dateKeyInTimezone(new Date(), timezone);
  return syncYunWmsOrdersRange(connection, isoDateDaysAgo(days, timezone), end);
}

export async function syncSeaOrders(connection) {
  return {
    warehouseId: connection.id,
    ok: false,
    skipped: true,
    message: "SEA WMS 出库单列表字段待确认，暂未同步订单。请补充出库单列表 OpenAPI 后即可接入。",
    orders: [],
  };
}

async function syncSeaOrdersFromApiRange(connection, dateFrom, dateTo) {
  const credentials = seaCredentials(connection);
  if (!hasSeaCredentials(credentials)) {
    return {
      warehouseId: connection.id,
      ok: false,
      skipped: true,
      message: "缺少 SEA WMS baseUrl / AppKey / AppSecret，已跳过订单同步。",
      orders: [],
    };
  }

  const resolvedWarehouseId = await resolveSeaWarehouseId(credentials, connection);
  const start = normalizeDateOnly(dateFrom);
  const end = normalizeDateOnly(dateTo);
  const productRows = await fetchSeaPageList(credentials, "/goods/search_goods_sku_page", { pageSize: 100 });
  const productByGoodsSkuId = new Map(
    productRows
      .map((item) => [
        firstText(item.goodsSkuId, item.id),
        firstText(item.goodsSkuOuterId, item.sku, item.skuCode, item.goodsSkuCode, item.goodsCode, item.customSku),
      ])
      .filter(([goodsSkuId, sku]) => goodsSkuId && sku),
  );

  const orderPage = await fetchSeaPageListWithMeta(credentials, "/order/search_order_page", {
    pageSize: 100,
    warehouseId: resolvedWarehouseId,
    stage: "has_out_storage",
    gmtModifiedFrom: formatDateTimeForWms(start),
    gmtModifiedTo: `${end} 23:59:59`,
  }, wmsOrderMaxPages());
  const orderRows = orderPage.items;
  const orders = orderRows.flatMap((order) => normalizeSeaOrderRows(order, connection, productByGoodsSkuId));
  const orderApiComplete = !orderPage.reachedPageLimit
    && (orderPage.apiTotal <= 0 || orderRows.length >= orderPage.apiTotal);
  const paginationMessage = `SEA WMS 已出库订单读取：接口 total=${orderPage.apiTotal || "未知"}，已读包裹=${orderRows.length}，SKU行=${orders.length}，页数=${orderPage.pagesRead}/${orderPage.pageLimit}${orderPage.reachedPageLimit ? "，已达到页数上限，可能仍有未读取订单" : ""}`;

  return {
    warehouseId: connection.id,
    ok: true,
    skipped: false,
    message: orders.length === 0 ? `SEA WMS 出库单接口成功但没有返回 SKU 明细。${paginationMessage}` : paginationMessage,
    resolvedWarehouseId,
    orderApiTotal: orderPage.apiTotal,
    orderApiReadRows: orderRows.length,
    orderApiReadSkuRows: orders.length,
    orderApiPagesRead: orderPage.pagesRead,
    orderApiPageLimit: orderPage.pageLimit,
    orderApiReachedPageLimit: orderPage.reachedPageLimit,
    orderApiComplete,
    orders,
  };
}

async function syncSeaOrdersFromApi(connection, days = 90) {
  const timezone = firstText(connection?.timezone) || "Asia/Shanghai";
  const end = dateKeyInTimezone(new Date(), timezone);
  return syncSeaOrdersFromApiRange(connection, isoDateDaysAgo(days, timezone), end);
}

async function syncSeaStockupOrdersFromApi(connection) {
  const credentials = seaCredentials(connection);
  if (!hasSeaCredentials(credentials)) {
    return {
      warehouseId: connection.id,
      warehouseName: connection.name,
      providerId: connection.providerId,
      ok: false,
      skipped: true,
      message: "缺少 SEA WMS baseUrl / AppKey / AppSecret，已跳过备货单同步。",
      docUrl: "https://s.apifox.cn/422721aa-3e4e-48b3-89dd-eae8192f22ac/api-218738345",
      orders: [],
    };
  }

  const resolvedWarehouseId = await resolveSeaWarehouseId(credentials, connection);
  const productRows = await fetchSeaPageList(credentials, "/goods/search_goods_sku_page", { pageSize: 100 });
  const productByGoodsSkuId = new Map(
    productRows
      .map((item) => [
        firstText(item.goodsSkuId, item.id),
        firstText(item.goodsSkuOuterId, item.sku, item.skuCode, item.goodsSkuCode, item.goodsCode, item.customSku),
      ])
      .filter(([goodsSkuId, sku]) => goodsSkuId && sku),
  );

  const checkedAt = new Date().toISOString();
  const page = await fetchSeaPageListWithMeta(credentials, "/warehouse_stock_order/search_page", {
    pageSize: 100,
    warehouseId: resolvedWarehouseId,
  }, 50);
  const rows = page.items;
  const orders = rows.flatMap((order) => normalizeSeaStockupRows(order, connection, productByGoodsSkuId));
  const completeReceiptOrders = [...new Map(rows.map((row) => [firstText(row.warehouseStockOrderId, row.warehouseStockOrderNo), row])).values()];
  const monthlyReceipts = completeReceiptOrders.flatMap((row) => monthlyStockupReceiptRows(row, connection, productByGoodsSkuId));
  const monthlyReceiptsComplete = !page.reachedPageLimit && rows.length >= page.apiTotal && monthlyReceipts.length === completeReceiptOrders
    .filter((row) => row.tab !== "discard" && row.status !== "discard")
    .reduce((count, row) => count + (row.goodsSkuList || []).filter((item) => Number(item.inStorageGoodQuantity) > 0).length, 0);
  const packingProgress = rows
    .map((order) => seaPackingProgress(order, checkedAt))
    .filter((order) => order.referenceNo.startsWith("TZPK-"));

  return {
    warehouseId: connection.id,
    warehouseName: connection.name,
    providerId: connection.providerId,
    ok: true,
    skipped: false,
    message: orders.length === 0 ? "SEA WMS 备货单接口同步成功，但没有返回 SKU 明细。" : "",
    docUrl: "https://s.apifox.cn/422721aa-3e4e-48b3-89dd-eae8192f22ac/api-218738345",
    resolvedWarehouseId,
    orders,
    monthlyReceiptsComplete,
    monthlyReceipts,
    packingProgress,
  };
}

async function readSeaRecentFirstInbound(credentials, warehouseId, today) {
  if (!new URL(credentials.baseUrl).hostname.endsWith(".topwms.com") || !warehouseId) return { from: "", skus: new Set() };
  // Keep a one-day boundary buffer between the report and the WMS query clocks.
  const from = addBusinessDays(today, -28);
  const rows = await fetchSeaPageList(credentials, "/goods_sku_warehouse/search_page", {
    warehouseId, pageSize: 100, isShowAllStock: 1,
    searchTimeField: "gmtFirstInStorage",
    searchTimeStart: formatDateTimeForWms(from),
    searchTimeEnd: `${today} 23:59:59`,
  }, 3);
  const skus = new Set(rows.filter((row) => firstText(row.warehouseId) === String(warehouseId))
    .map((row) => firstText(row.goodsSkuWarehouseId)).filter(Boolean));
  return { from, skus };
}

export async function syncSeaWarehouse(connection) {
  const credentials = seaCredentials(connection);
  if (!hasSeaCredentials(credentials)) {
    return {
      warehouseId: connection.id,
      ok: false,
      skipped: true,
      message: "缺少 SEA WMS baseUrl / AppKey / AppSecret，已跳过真实同步。",
      products: [],
      inventory: [],
    };
  }

  const resolvedWarehouseId = await resolveSeaWarehouseId(credentials, connection);
  const productRows = await fetchSeaPageList(credentials, "/goods/search_goods_sku_page", { pageSize: 100 });
  const inventoryRows = await fetchSeaPageList(credentials, "/goods_sku_warehouse/search_page", {
    pageSize: 100,
    warehouseId: resolvedWarehouseId,
    isShowAllStock: 1,
  });

  const products = productRows.map((item) => normalizeSeaProduct(item, connection)).filter((item) => item.sku);
  const today = dateKeyInTimezone(new Date(), "Asia/Shanghai");
  const recent = inventoryRows.length ? await readSeaRecentFirstInbound(credentials, resolvedWarehouseId, today)
    .catch(() => null) : null;
  const rawInventory = inventoryRows.map((item) => ({
    ...normalizeSeaInventory(item, connection),
    ...(recent?.skus.has(firstText(item.goodsSkuWarehouseId)) ? { firstInboundNotBefore: recent.from } : {}),
  })).filter((item) => item.sku);
  const inventory = alignInventorySkuWithProducts(rawInventory, products, connection);

  return {
    warehouseId: connection.id,
    ok: true,
    skipped: false,
    message: inventory.length === 0 ? `库存接口成功但返回 0 条；请确认 ${resolvedWarehouseId} 是否为库存接口 warehouseId。` : "",
    resolvedWarehouseId,
    products,
    inventory,
  };
}

export async function syncYunWmsWarehouse(connection) {
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) {
    return {
      warehouseId: connection.id,
      ok: false,
      skipped: true,
      message: "缺少 YunWMS baseUrl / appKey / appToken，已跳过真实同步。",
      products: [],
      inventory: [],
    };
  }

  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  const products = (await fetchYunPageList(credentials, "getProductList", {}, 200))
    .map((item) => normalizeYunProduct(item, connection))
    .filter((item) => item.sku);
  const inventoryParams = { warehouse_code: warehouseCode };
  const inventory = validateYunWarehouseRows(
    await fetchYunPageList(credentials, "getProductInventory", inventoryParams, 200),
    warehouseCode,
    "inventory",
  )
    .map((item) => normalizeYunInventory(item, connection))
    .filter((item) => item.sku);

  return {
    warehouseId: connection.id,
    ok: true,
    skipped: false,
    message: inventory.length === 0 ? `YunWMS 库存接口成功但返回 0 条；请确认仓库代码 ${warehouseCode || "(空)"}。` : "",
    resolvedWarehouseId: warehouseCode,
    products,
    inventory,
  };
}


export async function readYunWarehouseRentBills(connection, from, to) {
  const credentials = yunCredentials(connection);
  if (!hasYunCredentials(credentials)) throw new Error("未配置云仓 API 授权。");
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  const warehouses = await postYun(credentials, "getWarehouse", {});
  if (String(warehouses.ask).toLowerCase() !== "success" || !Array.isArray(warehouses.data)) {
    throw new Error("云仓仓库档案读取失败，无法确认仓租属于哪个仓库。");
  }
  const target = warehouses.data.filter((row) => firstText(row.warehouse_code).toUpperCase() === warehouseCode.toUpperCase());
  const warehouseId = target.length === 1 ? Number(target[0].warehouse_id) : 0;
  if (!Number.isSafeInteger(warehouseId) || warehouseId <= 0) throw new Error("云仓仓库代码无法唯一匹配账单仓库 ID。");
  const entries = new Map();
  let complete = false;
  for (let page = 1; page <= 10; page += 1) {
    const payload = await postYun(credentials, "getStorageCosts", { warehouseId, dateFor: from, dateTo: to, page, pageSize: 100 });
    if (String(payload.ask).toLowerCase() !== "success" || !Array.isArray(payload.data)) {
      throw new Error("云仓仓租列表返回异常，请核对账号的仓租查询授权。");
    }
    for (const row of payload.data) {
      const sourceId = String(row.wis_id ?? "").trim();
      const scopeId = Number(row.ow_id_charge);
      if (!Number.isSafeInteger(scopeId) || scopeId <= 0) throw new Error("云仓仓租账单缺少仓库 ID。");
      if (scopeId !== warehouseId) throw new Error("云仓仓租账单返回了其他仓库的数据。");
      const billNo = firstText(row.wis_code);
      const currency = firstText(row.customer_currency_code).toUpperCase().replace(/^RMB$/, "CNY");
      const chargeOn = firstText(row.is_date).slice(0, 10);
      const amount = String(row.is_amount ?? "").trim() ? Number(row.is_amount) : NaN;
      const status = firstText(row.finish_flag).toLowerCase();
      if (!sourceId || !billNo || !/^[A-Z]{3}$/.test(currency) || !/^\d{4}-\d{2}-\d{2}$/.test(chargeOn)
        || chargeOn < from || chargeOn > to || !Number.isFinite(amount) || !["y", "n"].includes(status)) {
        throw new Error("云仓仓租账单缺少可核实的日期、原币金额或扣费状态。");
      }
      const key = JSON.stringify([billNo, currency]);
      if (entries.has(key)) throw new Error("云仓仓租列表出现重复账单，无法核实分页完整性。");
      entries.set(key, {
        billNo, currency, amount: Math.round(amount * 1e6) / 1e6, chargeOn, confirmed: status === "y",
        source: "wms", sourceId, customerCode: firstText(row.customer_code), settlementCycle: firstText(row.wp_settlement_cycle),
      });
    }
    const total = String(payload.total ?? "").trim() ? Number(payload.total) : NaN;
    if (Number.isFinite(total) ? entries.size === total : payload.data.length < 100) {
      complete = true;
      break;
    }
    if (!payload.data.length || (Number.isFinite(total) && entries.size > total)) break;
  }
  if (!complete) throw Object.assign(new Error("云仓仓租列表未完整读取，需缩短查询区间。"), { code: "rent_page_limit" });
  return { bills: [...entries.values()] };
}

export async function openYunWarehouseRentDetails(connection) {
  let session;
  try {
    session = await createYunWebSession(yunCredentials(connection));
  } catch {
    throw new Error("当前云仓授权未能建立仓租明细会话。");
  }
  const directory = new URL("/fee/wh-inventory-storage/", session.origin);
  const endpoint = new URL("download-detail", directory);
  return async (bill) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), wmsTimeoutMs());
    try {
      const response = await fetch(endpoint, {
        method: "POST", redirect: "manual", signal: controller.signal,
        headers: { Cookie: session.cookies, Referer: directory.href, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code: bill.billNo }),
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("spreadsheetml")) {
        throw new Error("云仓没有返回授权的仓租明细文件。");
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > 10 * 1024 * 1024) throw new Error("云仓日账单明细超过读取限制。");
        chunks.push(chunk);
      }
      return decodeYunDailyRentWorkbook(Buffer.concat(chunks, size), bill);
    } finally {
      clearTimeout(timer);
    }
  };
}

async function readYunProductRentLots(credentials, warehouseCode, sku, observedOn) {
  const payload = await postYun(credentials, "getProductInventory", { warehouse_code: warehouseCode, product_sku: sku, page: 1, pageSize: 30 });
  if (String(payload.ask).toLowerCase() !== "success" || !Array.isArray(payload.data)) return null;
  const products = payload.data.filter((row) => firstText(row.product_sku).toUpperCase() === sku);
  if (products.length !== 1 || !Array.isArray(products[0].batch_info)) return null;
  const [product] = validateYunWarehouseRows(products, warehouseCode, "rent inventory");
  const entries = new Map();
  for (const row of product.batch_info) {
    if (String(row.ib_status) !== "1" || String(row.ib_type) !== "0") continue;
    const id = firstText(row.receiving_code);
    const shelvedOn = firstText(row.ib_fifo_time).slice(0, 10);
    const qty = Number(row.ib_quantity);
    const available = Number(row.sellable_quantity);
    const reserved = Number(row.reserved_quantity);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(shelvedOn) || shelvedOn > observedOn
        || ![qty, available, reserved].every((value) => Number.isSafeInteger(value) && value >= 0) || available + reserved !== qty) {
      throw new Error("云仓商品库存中的批次日期或数量无效。");
    }
    if (!qty) continue;
    const prior = entries.get(id);
    if (prior && prior.shelvedOn !== shelvedOn) throw new Error("云仓同一入库批次有多个上架日。");
    entries.set(id, { id, sku, shelvedOn, observedOn, qty: (prior?.qty || 0) + qty,
      availableQty: (prior?.availableQty || 0) + available, source: "wms" });
  }
  const lots = [...entries.values()];
  if (lots.reduce((sum, lot) => sum + lot.availableQty, 0) !== Number(product.sellable)
      || lots.reduce((sum, lot) => sum + lot.qty - lot.availableQty, 0) !== Number(product.reserved)) {
    throw new Error("云仓同次响应的明细批次与商品可售/锁定汇总不一致。");
  }
  return lots;
}

export async function readYunRentInventoryLots(connection, { customerCode, sku, from, to }) {
  const credentials = yunCredentials(connection);
  const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
  // The legacy batch API can repeat one location's total for every outbound reservation.
  // The product inventory response contains the actual batch quantities and its control totals together.
  const inventoryLots = await readYunProductRentLots(credentials, warehouseCode, sku, to);
  if (inventoryLots !== null) return inventoryLots;
  const entries = new Map();
  for (let page = 1; page <= 10; page += 1) {
    const payload = await postYun(credentials, "getInventoryBatch", {
      warehouseDesc: warehouseCode, customer_code: customerCode, productSku: sku,
      startDate: from, endDate: to, page_size: 20, page_no: page,
    });
    if (String(payload.ask).toLowerCase() !== "success" || !Array.isArray(payload.data)) throw new Error("云仓批次库存接口不可用。");
    for (const row of payload.data) {
      const returnedSku = firstText(row.productSku).toUpperCase();
      const sameSku = returnedSku === sku || returnedSku === customerCode.toUpperCase() + "-" + sku;
      if (firstText(row.warehouseDesc).toUpperCase() !== warehouseCode.toUpperCase()
        || firstText(row.customer_code) !== customerCode || !sameSku) {
        throw new Error("云仓批次库存返回范围与请求不一致。");
      }
      if (String(row.status) !== "1" || String(row.type) !== "0") continue;
      const id = firstText(row.roCode);
      const shelvedOn = firstText(row.fifoTime).slice(0, 10);
      const qty = Number(row.inUsed);
      const pending = Number(row.outQuantity);
      const hold = firstText(row.holdStatus);
      if (!qty) continue;
      if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(shelvedOn) || !Number.isInteger(qty) || !Number.isInteger(pending)
        || qty < 0 || pending < 0 || pending > qty || !["0", "1", "2"].includes(hold)) {
        throw new Error("云仓批次库存缺少可核实的数量或上架日。");
      }
      const prior = entries.get(id);
      if (prior && prior.shelvedOn !== shelvedOn) throw new Error("云仓同一入库批次有多个上架日。");
      const availableQty = hold === "0" ? qty - pending : 0;
      entries.set(id, {
        id, sku, shelvedOn, observedOn: to, qty: (prior?.qty || 0) + qty,
        availableQty: (prior?.availableQty || 0) + availableQty, source: "wms",
      });
    }
    if (String(payload.nextPage).toLowerCase() === "false" || (payload.nextPage == null && payload.data.length < 20)) {
      return [...entries.values()];
    }
  }
  throw new Error("云仓批次库存分页未完整读取。");
}

export async function syncWarehouseConnection(connection) {
  if (connection.providerId === "sea_wms") return syncSeaWarehouse(connection);
  if (connection.providerId === "yunwms_ru") return syncYunWmsWarehouse(connection);
  return {
    warehouseId: connection.id,
    ok: false,
    skipped: true,
    message: `未知 WMS provider: ${connection.providerId}`,
    products: [],
    inventory: [],
  };
}

export async function syncWarehouseOrders(connection, days = 90) {
  if (connection.providerId === "yunwms_ru") return syncYunWmsOrders(connection, days);
  if (connection.providerId === "sea_wms") return syncSeaOrdersFromApi(connection, days);
  return {
    warehouseId: connection.id,
    ok: false,
    skipped: true,
    message: `未知 WMS provider: ${connection.providerId}`,
    orders: [],
  };
}

export async function syncWarehouseOrdersRange(connection, dateFrom, dateTo) {
  if (connection.providerId === "yunwms_ru") return syncYunWmsOrdersRange(connection, dateFrom, dateTo);
  if (connection.providerId === "sea_wms") return syncSeaOrdersFromApiRange(connection, dateFrom, dateTo);
  return {
    warehouseId: connection.id,
    ok: false,
    skipped: true,
    message: `鏈煡 WMS provider: ${connection.providerId}`,
    orders: [],
  };
}

export async function syncWarehouseStockupOrders(connection) {
  if (connection.providerId === "sea_wms") return syncSeaStockupOrdersFromApi(connection);
  if (connection.providerId === "yunwms_ru") {
    const credentials = yunCredentials(connection);
    if (hasYunCredentials(credentials)) {
      const warehouseCode = await resolveYunWarehouseCode(credentials, connection);
      const rows = await fetchYunPageList(credentials, "getAsnList", { warehouse_code: warehouseCode }, 100, 50, true);
      const matched = validateYunWarehouseRows(rows, warehouseCode, "stockup receipt");
      const unique = [...new Map(matched.map((row) => [firstText(row.receiving_code), row])).values()];
      return { warehouseId: connection.id, warehouseName: connection.name, providerId: connection.providerId,
        ok: true, orders: [], monthlyReceiptsComplete: true, monthlyReceipts: unique.flatMap((row) => monthlyStockupReceiptRows(row, connection)),
        message: "已同步云途入库单的实际上架记录。" };
    }
  }

  const docUrl = connection.providerId === "yunwms_ru"
    ? "https://fsdd.yunwms.com/api-doc/index.php"
    : "https://s.apifox.cn/422721aa-3e4e-48b3-89dd-eae8192f22ac/api-218738345";

  return {
    warehouseId: connection.id,
    warehouseName: connection.name,
    providerId: connection.providerId,
    ok: false,
    skipped: true,
    message: connection.providerId === "yunwms_ru"
      ? "俄罗斯 YunWMS 入库单缺少授权。"
      : "备货单 / 入库单明细接口已预留，请补充该 WMS 的鉴权参数、请求路径和字段映射后启用真实同步。",
    docUrl,
    orders: [],
  };
}

export function mergeWarehouseDataIntoProducts(productPayload, warehousePayload) {
  const imageBySku = new Map();
  const inventoryBySku = new Map();

  for (const item of warehousePayload.products || []) {
    if (item.sku && item.imageUrl && !imageBySku.has(item.sku)) imageBySku.set(item.sku, item);
    if (item.countrySku && item.imageUrl && !imageBySku.has(item.countrySku)) imageBySku.set(item.countrySku, item);
  }

  const productKeys = new Set();
  for (const product of productPayload.catalog || []) {
    const country = normalizeCountryName(product.country);
    const sku = firstText(product.sku);
    const countrySku = firstText(product.countrySku, country && sku ? `${country}-${sku}` : "");
    [countrySku, country && sku ? `${country}-${sku}` : "", country && sku ? `${country}-TZKJ-${skuSuffix(sku)}` : ""]
      .filter(Boolean)
      .forEach((key) => productKeys.add(key));
  }

  const warehouseOnlyInventory = [];

  for (const item of warehousePayload.inventory || []) {
    const country = normalizeCountryName(item.country);
    const sku = firstText(item.sku);
    const countrySku = firstText(item.countrySku);
    const normalizedCountrySku = countrySku.includes("-") ? `${country}-${countrySku.split("-").slice(1).join("-")}` : "";
    const aliasSku = country && sku && !sku.startsWith("TZKJ-") ? `${country}-TZKJ-${skuSuffix(sku)}` : "";
    const keys = [...new Set([
      normalizedCountrySku || (country && sku ? `${country}-${sku}` : ""),
      country && sku ? `${country}-${sku}` : "",
      aliasSku,
      !country ? sku : "",
    ].filter(Boolean))];

    if (!keys.some((key) => productKeys.has(key))) {
      warehouseOnlyInventory.push({
        ...item,
        country,
        countrySku: normalizedCountrySku || item.countrySku,
      });
    }

    for (const key of keys) {
      const detail = {
        warehouseId: item.warehouseId,
        warehouseName: item.warehouseName,
        availableQty: item.availableQty,
        lockedQty: item.lockedQty,
        inTransitQty: item.inTransitQty,
        totalQty: item.totalQty,
      };
      const existing = inventoryBySku.get(key) || { ...item, country, availableQty: 0, lockedQty: 0, inTransitQty: 0, totalQty: 0, warehouseBreakdown: [] };
      const warehouseBreakdown = [...(existing.warehouseBreakdown || [])];
      const detailIndex = warehouseBreakdown.findIndex((row) => row.warehouseId === detail.warehouseId && row.warehouseName === detail.warehouseName);
      if (detailIndex >= 0) {
        warehouseBreakdown[detailIndex] = {
          ...warehouseBreakdown[detailIndex],
          availableQty: warehouseBreakdown[detailIndex].availableQty + detail.availableQty,
          lockedQty: warehouseBreakdown[detailIndex].lockedQty + detail.lockedQty,
          inTransitQty: warehouseBreakdown[detailIndex].inTransitQty + detail.inTransitQty,
          totalQty: warehouseBreakdown[detailIndex].totalQty + detail.totalQty,
        };
      } else {
        warehouseBreakdown.push(detail);
      }
      inventoryBySku.set(key, {
        ...existing,
        availableQty: existing.availableQty + item.availableQty,
        lockedQty: existing.lockedQty + item.lockedQty,
        inTransitQty: existing.inTransitQty + item.inTransitQty,
        totalQty: existing.totalQty + item.totalQty,
        warehouseBreakdown,
        syncedAt: item.syncedAt,
      });
    }
  }

  const catalog = productPayload.catalog.map((product) => {
    const country = normalizeCountryName(product.country);
    const sku = firstText(product.sku);
    const countrySku = firstText(product.countrySku, country && sku ? `${country}-${sku}` : "");
    const imageFallback = imageBySku.get(product.countrySku) || imageBySku.get(product.sku);
    const inventory = inventoryBySku.get(countrySku) || inventoryBySku.get(country && sku ? `${country}-${sku}` : "") || inventoryBySku.get(country && sku ? `${country}-TZKJ-${skuSuffix(sku)}` : "");
    return {
      ...product,
      imageUrl: product.imageUrl || imageFallback?.imageUrl || "",
      imageSource: product.imageUrl ? product.imageSource : imageFallback?.imageSource || product.imageSource || "",
      stockQty: inventory ? inventory.availableQty : product.stockQty,
      lockedQty: inventory ? inventory.lockedQty : product.lockedQty || 0,
      inTransitQty: inventory ? inventory.inTransitQty : product.inTransitQty || 0,
      warehouseTotalQty: inventory ? inventory.totalQty : product.warehouseTotalQty || product.stockQty || 0,
      warehouseBreakdown: inventory?.warehouseBreakdown || product.warehouseBreakdown || [],
      dataGap: inventory ? "" : "warehouse_missing",
      warehouseSyncedAt: inventory?.syncedAt || product.warehouseSyncedAt || "",
      status: inventory ? "库存已同步" : product.status,
    };
  });

  return {
    ...productPayload,
    catalog,
    counts: {
      ...productPayload.counts,
      warehouseImages: catalog.filter((product) => product.imageSource === "wms").length,
      stockSynced: catalog.filter((product) => product.warehouseSyncedAt).length,
      warehouseOnlyInventory: warehouseOnlyInventory.length,
      productMissingWarehouse: catalog.filter((product) => product.dataGap === "warehouse_missing").length,
    },
    warehouseOnlyInventory,
  };
}

export function warehouseProductAttributeAccount(connection) {
  const provider = connection.providerId;
  const credentials = provider === "sea_wms" ? seaCredentials(connection)
    : provider === "yunwms_ru" ? yunCredentials(connection) : null;
  const configured = credentials && (provider === "sea_wms" ? hasSeaCredentials(credentials) : hasYunCredentials(credentials));
  const supported = Boolean(credentials);
  const enabled = !/(停用|禁用|disabled|inactive)/i.test(firstText(connection.status));
  return {
    id: supported && credentials.baseUrl && credentials.appKey
      ? crypto.createHash("sha256").update(JSON.stringify([provider, credentials.baseUrl.toLowerCase(), credentials.appKey])).digest("hex")
      : crypto.createHash("sha256").update(String(connection.id)).digest("hex"),
    supported, configured: Boolean(configured), enabled,
  };
}

export async function readWarehouseProductAttributes(connection) {
  let rows;
  const sea = connection.providerId === "sea_wms";
  if (sea) {
    const result = await fetchSeaPageListWithMeta(seaCredentials(connection), "/goods/search_goods_sku_page", { pageSize: 100 }, 35);
    if (result.reachedPageLimit || (result.apiTotal && result.items.length < result.apiTotal)) throw new Error("SEA WMS 商品目录读取不完整。");
    rows = result.items;
  } else if (connection.providerId === "yunwms_ru") {
    rows = await fetchYunPageList(yunCredentials(connection), "getProductList", {}, 200, 30, true);
  } else {
    throw new Error("该 WMS 暂不支持商品资料读取。");
  }
  return rows.map((row) => ({
    id: String((sea ? row.goodsSkuId : row.product_sku) ?? "").trim(),
    sku: firstText(sea ? row.goodsSkuOuterId : row.product_sku),
    name: firstText(sea ? row.goodsName : row.product_title),
    status: sea ? "" : firstText(row.product_status).toUpperCase(),
    length: firstNumber(sea ? row.length : row.product_length),
    width: firstNumber(sea ? row.width : row.product_width),
    height: firstNumber(sea ? row.height : row.product_height),
    weight: firstNumber(sea ? row.weight : row.product_weight),
    image: sea ? firstText(row.logoUrl) : "",
    raw: row,
  }));
}

export async function writeWarehouseProductAttributes(connection, item, changes) {
  const dimensions = ["length", "width", "height", "weight"];
  const patch = Object.fromEntries(dimensions.filter((field) => Object.hasOwn(changes, field)).map((field) => {
    const value = changes[field];
    if (!Number.isFinite(value) || value <= 0) throw new Error("商品尺寸或重量无效。");
    return [field, value];
  }));
  if (!item.id || !item.sku || !item.name) throw new Error("缺少 WMS 商品标识或品名。");

  if (connection.providerId === "sea_wms") {
    const payload = await postSea(seaCredentials(connection), "/goods/save_single_sku_goods", {
      goodsSkuId: item.id, goodsSkuOuterId: item.sku, goodsName: item.name,
      ...patch, ...(changes.image ? { logoUrl: changes.image } : {}),
    });
    if (!isSuccessfulPayload(payload) || payload?.success === false) {
      throw new Error("SEA WMS 商品资料更新失败：" + payloadMessage(payload));
    }
    return;
  }
  if (connection.providerId !== "yunwms_ru" || item.status !== "D" || changes.image) {
    throw new Error("该 WMS 当前商品状态不允许更新所选资料。");
  }

  // modifyProduct requires a complete set of dimensions and declaration fields.
  const row = item.raw || {};
  const preserve = [
    "reference_no", "product_title_en", "contain_battery", "battery_type", "product_declared_value",
    "product_declared_name", "product_declared_name_zh", "hs_code", "product_brand", "product_model",
    "product_origin", "product_material", "product_use_en", "product_material_en", "product_desc_url",
    "cat_lang", "cat_id_level0", "cat_id_level1", "cat_id_level2", "warning_days", "product_color",
    "shared_product", "shared_unit_price", "is_box_more_sku", "fragile_property", "product_size_type",
  ];
  const payload = compactFields({
    ...Object.fromEntries(preserve.map((field) => [field, row[field]])),
    product_sku: item.sku, product_title: item.name, verify: 0,
    product_length: patch.length ?? item.length, product_width: patch.width ?? item.width,
    product_height: patch.height ?? item.height, product_weight: patch.weight ?? item.weight,
  });
  if (![payload.product_length, payload.product_width, payload.product_height, payload.product_weight, Number(payload.product_declared_value)]
    .every((value) => Number.isFinite(value) && value > 0) || !payload.product_declared_name || !payload.product_declared_name_zh) {
    throw new Error("YunWMS 原商品资料不完整，请在仓库补齐后重新预览。");
  }
  const result = await postYun(yunCredentials(connection), "modifyProduct", payload);
  if (String(result?.ask || "").toLowerCase() !== "success") {
    throw new Error("YunWMS 商品资料更新失败：" + (firstText(result?.message, result?.error?.errMessage) || "未知错误"));
  }
}
