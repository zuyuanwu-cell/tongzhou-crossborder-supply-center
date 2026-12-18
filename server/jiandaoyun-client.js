import { JIANYUN_FORMS } from "./field-mapping.js";

const DEFAULT_HOST = "https://api.jiandaoyun.com";

function getEnv(name, fallback = "") {
  return process.env[name] || fallback;
}

function extractRecords(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.data)) return payload.data.data;
  if (Array.isArray(payload?.data?.list)) return payload.data.list;
  if (Array.isArray(payload?.data_list)) return payload.data_list;
  if (Array.isArray(payload?.list)) return payload.list;
  throw new Error("简道云列表响应缺少有效数据");
}

function getLastDataId(records) {
  const last = records[records.length - 1];
  return last?.data_id || last?._id || last?.id || "";
}

export function hasJdyCredentials() {
  return Boolean(getEnv("JIANYUN_API_KEY"));
}

export async function fetchJdyFormFields(formConfig) {
  const apiKey = getEnv("JIANYUN_API_KEY");
  if (!apiKey) {
    throw new Error("缺少系统同步 API Key，当前无法读取简道云表单字段。");
  }

  const host = getEnv("JIANYUN_API_HOST", DEFAULT_HOST).replace(/\/$/, "");
  const endpoint = `${host}/api/v5/app/entry/widget/list`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ app_id: formConfig.appId, entry_id: formConfig.entryId }),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(`简道云表单字段读取失败 ${response.status}: ${text.slice(0, 240)}`);
  }

  if (Array.isArray(payload?.widgets)) return payload.widgets;
  if (Array.isArray(payload?.data?.widgets)) return payload.data.widgets;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

export async function fetchJdyDataList(formConfig, options = {}) {
  const apiKey = getEnv("JIANYUN_API_KEY");
  if (!apiKey) {
    throw new Error("缺少系统同步 API Key，当前无法请求同舟供应链数智化系统真实数据。");
  }

  const host = getEnv("JIANYUN_API_HOST", DEFAULT_HOST).replace(/\/$/, "");
  const limit = Math.min(Number(options.limit || 100), 100);
  // Historical page budgets are too small for several full forms. Never publish a truncated page set.
  const maxPages = Math.max(200, Number(options.maxPages || 20));
  const cursors = new Set();
  const deadline = Date.now() + 180000;
  const endpoint = `${host}/api/v5/app/entry/data/list`;
  const allRecords = [];
  let dataId = "";

  for (let page = 0; page < maxPages; page += 1) {
    const body = {
      app_id: formConfig.appId,
      entry_id: formConfig.entryId,
      limit,
      ...(options.filter ? { filter: options.filter } : {}),
      ...(dataId ? { data_id: dataId } : {}),
    };

    const controller = new AbortController();
    if (Date.now() >= deadline) throw new Error("简道云读取超时");
    const timer = setTimeout(() => controller.abort(), Math.min(25000, deadline-Date.now()));
    try {
      const response = await fetch(endpoint, {
        method:"POST", signal:controller.signal,
        headers: { Authorization: "Bearer "+apiKey, "Content-Type":"application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error("简道云读取失败 HTTP "+response.status);
      const payload = JSON.parse(await response.text());
      if (payload?.code != null && ![0,200].includes(Number(payload.code))) throw new Error("简道云返回错误状态");
      const records = extractRecords(payload);
      if (records.some(row=>!row || typeof row!=="object" || Array.isArray(row))) throw new Error("简道云记录格式异常");
      allRecords.push(...records);
      const more = payload.has_more ?? payload.data?.has_more;
      if (more===false || (records.length<limit && more!==true)) {
        const total = payload.total ?? payload.data?.total;
        if (Number(total)>allRecords.length) throw new Error("简道云分页数量不完整");
        return allRecords;
      }
      const nextDataId = getLastDataId(records);
      if (!nextDataId || cursors.has(nextDataId)) throw new Error("简道云分页游标异常");
      cursors.add(nextDataId);
      dataId=nextDataId;
    } finally { clearTimeout(timer); }
  }
  throw new Error("简道云分页尚未结束");
}

function uniqueTextValues(values) {
  return [...new Set((values || []).map((value) => String(value || "").trim()).filter(Boolean))];
}

function mergeJdyRecords(records) {
  const merged = new Map();
  for (const record of records) {
    const id = record?._id || record?.data_id || record?.id || JSON.stringify(record);
    merged.set(id, record);
  }
  return [...merged.values()];
}

export async function fetchJdyDataByValues(formConfig, field, values, options = {}) {
  const uniqueValues = uniqueTextValues(values);
  if (!field || uniqueValues.length === 0) return [];
  const chunkSize = Math.min(Math.max(Number(options.chunkSize || 20), 1), 20);
  const records = [];

  for (let index = 0; index < uniqueValues.length; index += chunkSize) {
    const chunk = uniqueValues.slice(index, index + chunkSize);
    const filter = {
      rel: "and",
      cond: [{ field, method: chunk.length === 1 ? "eq" : "in", value: chunk }],
    };
    records.push(...await fetchJdyDataList(formConfig, {
      filter,
      maxPages: Number(options.maxPages || 20),
    }));
  }

  return mergeJdyRecords(records);
}

export async function createJdyData(formConfig, data) {
  const apiKey = getEnv("JIANYUN_API_KEY");
  if (!apiKey) {
    throw new Error("缺少系统同步 API Key，无法同步到同舟供应链数智化系统。");
  }

  const host = getEnv("JIANYUN_API_HOST", DEFAULT_HOST).replace(/\/$/, "");
  const endpoint = `${host}/api/v5/app/entry/data/create`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: formConfig.appId,
      entry_id: formConfig.entryId,
      data,
    }),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    throw new Error(`同舟供应链数智化系统创建数据失败 ${response.status}: ${text.slice(0, 240)}`);
  }

  return payload;
}

export async function updateJdyData(formConfig, dataId, data) {
  const apiKey = getEnv("JIANYUN_API_KEY");
  if (!apiKey) {
    throw new Error("缺少系统同步 API Key，无法同步更新到同舟供应链数智化系统。");
  }
  if (!dataId) {
    throw new Error("缺少系统数据 ID，无法更新同舟供应链数智化系统记录。");
  }

  const host = getEnv("JIANYUN_API_HOST", DEFAULT_HOST).replace(/\/$/, "");
  const endpoint = `${host}/api/v5/app/entry/data/update`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: formConfig.appId,
      entry_id: formConfig.entryId,
      data_id: dataId,
      data,
    }),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    throw new Error(`同舟供应链数智化系统更新数据失败 ${response.status}: ${text.slice(0, 240)}`);
  }

  return payload;
}

export async function deleteJdyData(formConfig, dataId) {
  const apiKey = getEnv("JIANYUN_API_KEY");
  if (!apiKey) {
    throw new Error("缺少系统同步 API Key，无法同步删除同舟供应链数智化系统记录。");
  }
  if (!dataId) {
    throw new Error("缺少系统数据 ID，无法删除同舟供应链数智化系统记录。");
  }

  const host = getEnv("JIANYUN_API_HOST", DEFAULT_HOST).replace(/\/$/, "");
  const endpoint = `${host}/api/v5/app/entry/data/delete`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: formConfig.appId,
      entry_id: formConfig.entryId,
      data_id: dataId,
    }),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    throw new Error(`同舟供应链数智化系统删除数据失败 ${response.status}: ${text.slice(0, 240)}`);
  }

  return payload;
}

export async function fetchAllJdyProducts() {
  const [baseRecords, catalogRecords, russiaSecondWarehouseCostRecords] = await Promise.all([
    fetchJdyDataList(JIANYUN_FORMS.productBase),
    fetchJdyDataList(JIANYUN_FORMS.productCatalog),
    fetchJdyDataList(JIANYUN_FORMS.russiaSecondWarehouseCosts),
  ]);

  return { baseRecords, catalogRecords, russiaSecondWarehouseCostRecords };
}

export async function fetchAllJdyQualifications() {
  return fetchJdyDataList(JIANYUN_FORMS.qualifications);
}

export async function fetchAllJdyAssets() {
  return fetchJdyDataList(JIANYUN_FORMS.assets);
}

export async function fetchAllJdyWarehouseInfo() {
  return fetchJdyDataList(JIANYUN_FORMS.warehouseInfo);
}

export async function fetchAllJdyUserAccounts() {
  return fetchJdyDataList(JIANYUN_FORMS.userAccounts, { maxPages: 10 });
}

export async function fetchAllJdyOutsourcingOrders() {
  const inProductionFilter = {
    rel: "and",
    cond: [
      {
        field: JIANYUN_FORMS.outsourcingOrders.fields.status,
        method: "eq",
        value: ["进行中"],
      },
    ],
  };
  const [defaultRecords, inProductionRecords] = await Promise.all([
    fetchJdyDataList(JIANYUN_FORMS.outsourcingOrders),
    fetchJdyDataList(JIANYUN_FORMS.outsourcingOrders, { filter: inProductionFilter, maxPages: 10 }),
  ]);
  return mergeJdyRecords([...defaultRecords, ...inProductionRecords]);
}

export async function fetchJdyOutsourcingOrdersByFactoryId(factoryId) {
  const value = String(factoryId || "").trim();
  if (!value) return [];
  return fetchJdyDataList(JIANYUN_FORMS.outsourcingOrders, {
    filter: {
      rel: "and",
      cond: [{ field: JIANYUN_FORMS.outsourcingOrders.fields.factoryId, method: "eq", value: [value] }],
    },
    maxPages: 20,
  });
}

export async function fetchAllJdyProductionMaterials(outsourcingOrderNos = []) {
  const purchaseRecords = await fetchJdyDataByValues(
    JIANYUN_FORMS.purchaseOrders,
    JIANYUN_FORMS.purchaseOrders.fields.outsourcingOrderNo,
    outsourcingOrderNos,
    { chunkSize: 20, maxPages: 20 },
  );
  const purchaseOrderNos = purchaseRecords.map((record) => {
    const field = record?.[JIANYUN_FORMS.purchaseOrders.fields.orderNo];
    return field && typeof field === "object" && "value" in field ? field.value : field;
  });
  const inboundRecords = await fetchJdyDataByValues(
    JIANYUN_FORMS.purchaseInboundOrders,
    JIANYUN_FORMS.purchaseInboundOrders.fields.purchaseOrderNo,
    purchaseOrderNos,
    { chunkSize: 20, maxPages: 20 },
  );
  return { purchaseRecords, inboundRecords };
}
