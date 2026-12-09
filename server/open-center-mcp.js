export const MCP_PATH = "/api/agent/mcp";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const resourceTypes = [
  "product_catalog", "warehouse_info", "inventory_position",
  "domestic_inventory_balance", "domestic_inventory_lot", "domestic_inventory_movement",
  "stockup_order", "stockup_recommendation",
];
const string = (maxLength, description) => ({ type: "string", minLength: 1, maxLength, description });
const resourceType = { type: "string", enum: resourceTypes, description: "通过 list_business_resource_types 查看可查询类型。" };
const pageSize = { type: "integer", minimum: 1, maximum: 25 };
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function tool(name, description, properties = {}, required = []) {
  return {
    name,
    description,
    inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  };
}

const tools = [
  tool("list_business_resource_types", "列出当前管理员可通过 MCP 查询的业务资源类型。"),
  tool("search_business_resources", "在指定类型中按 SKU、品名或关键词查找业务记录，返回可用于查详情的 ID。",
    { type: resourceType, query: string(150, "搜索关键词"), limit: pageSize }, ["type", "query"]),
  tool("get_business_resource", "按类型和搜索结果返回的记录 ID 获取同舟业务详情。",
    { type: resourceType, id: string(400, "搜索结果中的 id") }, ["type", "id"]),
  tool("get_overseas_warehouse_monthly_report", "按自然月查询海外仓期初期末、实发、退货和数据覆盖。指定 SKU 时返回对应明细。",
    { month: { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$", description: "自然月 YYYY-MM" },
      warehouseId: string(150, "同舟仓库 ID，可省略"), sku: string(150, "SKU 或商品关键词，可省略"), limit: pageSize }, ["month"]),
];

function validArguments(args, schema) {
  if (!isObject(args) || schema.required.some((key) => !Object.hasOwn(args, key))) return false;
  return Object.entries(args).every(([key, value]) => {
    if (!Object.hasOwn(schema.properties, key)) return false;
    const property = schema.properties[key];
    if (property.type === "integer") return Number.isInteger(value) && value >= property.minimum && value <= property.maximum;
    if (typeof value !== "string" || !value.trim()) return false;
    if (property.enum) return property.enum.includes(value);
    if (property.pattern) return new RegExp(property.pattern).test(value);
    return value.length <= property.maxLength;
  });
}

function toolResult(data, isError = false) {
  return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError };
}

export function createOpenCenterMcp({ authenticate, sendJson, parseBody, allowedOrigin, agentIndex, monthlyReport, audit }) {
  const requestWindows = new Map();
  function consumeRequest(userId) {
    const now = Date.now();
    for (const [id, window] of requestWindows) if (window.expiresAt <= now) requestWindows.delete(id);
    const window = requestWindows.get(userId) || { count: 0, expiresAt: now + 60_000 };
    window.count += 1;
    requestWindows.set(userId, window);
    return window.count <= 60 ? 0 : Math.ceil((window.expiresAt - now) / 1000);
  }

  function execute(name, args, auth) {
    if (name === "list_business_resource_types") {
      const resources = agentIndex.manifest(auth).resources
        .filter(({ type, accessible }) => accessible && resourceTypes.includes(type))
        .map(({ type, label }) => ({ type, label }));
      return { resources };
    }
    if (name === "search_business_resources") {
      const { records, sources } = agentIndex.queryResources({ types: [args.type], q: args.query, limit: args.limit ?? 10 }, auth);
      if (!sources.length) return null;
      return { sources, records: records.map(({ id, title, type, updated_at, source_id }) => ({ id, title, type, updated_at, source_id })) };
    }
    if (name === "get_business_resource") {
      const record = agentIndex.getResource(args.type, args.id, auth);
      return record ? { record } : null;
    }
    return monthlyReport(auth, args);
  }

  return async function handleMcp(req, res) {
    const reply = (id, result) => sendJson(res, 200, { jsonrpc: "2.0", id, result });
    const fail = (status, code, message, id = null) => sendJson(res, status, { jsonrpc: "2.0", id, error: { code, message } });
    res.setHeader("Cache-Control", "no-store, max-age=0");
    const origin = req.headers.origin;
    if (origin !== undefined && (!allowedOrigin || allowedOrigin === "*" || origin !== allowedOrigin)) {
      return fail(403, -32003, "不允许此请求来源。");
    }
    const access = authenticate(req);
    if (!access) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="Tongzhou MCP"');
      return fail(401, -32001, "需要有效的 MCP 专用密钥。");
    }
    if (access.forbidden) return fail(403, -32003, "MCP 仅开放给启用的管理员。");
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return fail(405, -32600, "MCP 支持通过 POST 接收请求。");
    }
    const retryAfter = consumeRequest(access.user.id);
    if (retryAfter) {
      res.setHeader("Retry-After", String(retryAfter));
      return fail(429, -32000, "调用频率过高，请稍后重试。");
    }
    if (req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return fail(415, -32600, "请求格式应为 application/json。");
    }
    const version = req.headers["mcp-protocol-version"];
    if (version !== undefined && !versions.includes(version)) {
      return fail(400, -32600, "不支持请求指定的 MCP 协议版本。");
    }

    let body;
    try {
      body = await parseBody(req, 16_384);
    } catch (error) {
      return error.statusCode === 413
        ? fail(413, -32600, "请求内容过大。") : fail(400, -32700, "无效的 JSON。");
    }
    const hasId = isObject(body) && Object.hasOwn(body, "id");
    const id = hasId && (typeof body.id === "string" || Number.isFinite(body.id)) ? body.id : null;
    if (!isObject(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string" || (hasId && id === null)) {
      return fail(400, -32600, "无效的 JSON-RPC 消息。");
    }
    if (!hasId) {
      if (!body.method.startsWith("notifications/")) return fail(400, -32600, "请求缺少 ID。");
      res.writeHead(202);
      return res.end();
    }
    if (body.params !== undefined && !isObject(body.params)) return fail(200, -32602, "请求参数应为对象。", id);
    switch (body.method) {
      case "initialize": {
        const requested = body.params?.protocolVersion;
        if (typeof requested !== "string") return fail(200, -32602, "缺少协议版本。", id);
        return reply(id, {
          protocolVersion: versions.includes(requested) ? requested : versions[0],
          capabilities: { tools: {} },
          serverInfo: { name: "tongzhou-supply-center", version: "1.0.0" },
        });
      }
      case "ping":
        return reply(id, {});
      case "tools/list":
        return reply(id, { tools });
      case "tools/call": {
        const selected = tools.find(({ name }) => name === body.params?.name);
        const args = body.params?.arguments === undefined ? {} : body.params.arguments;
        if (!selected) return fail(200, -32602, "工具不存在。", id);
        if (!validArguments(args, selected.inputSchema)) return fail(200, -32602, "工具参数不符合定义。", id);
        let result;
        try {
          const data = await execute(selected.name, args, access);
          result = data ? toolResult(data) : toolResult({ message: "记录不存在或不在当前权限范围内。" }, true);
        } catch (error) {
          if (error.status !== 401 && error.status !== 404) console.error("[open-center-mcp] tool failed", selected.name, error.name);
          result = toolResult({ message: "查询失败，请检查权限、参数或稍后重试。" }, true);
        }
        audit(access, selected.name, result.isError ? "failed" : "success");
        return reply(id, result);
      }
      default:
        return fail(200, -32601, "方法不存在。", id);
    }
  };
}
