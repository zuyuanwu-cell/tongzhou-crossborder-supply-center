// Stateless Streamable HTTP. Keep this opt-in list independent of future index additions.
const types = [
  "product_catalog",
  "qualification",
  "asset",
  "warehouse_info",
  "domestic_inventory_balance",
  "domestic_inventory_lot",
  "domestic_inventory_movement",
  "inventory_position",
];
const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
export function mcpResources(index, auth) {
  return index
    .manifest(auth)
    .resources.filter((r) => r.accessible && types.includes(r.type))
    .map(({ type, label }) => ({ type, label }));
}
export async function handleMcp(req, res, { index, authorize, parseRequestBody, sendJson }) {
  res.setHeader("Cache-Control", "no-store");
  let id = null;
  const fail = (status, code, message) =>
    sendJson(res, status, { jsonrpc: "2.0", id, error: { code, message } });
  const ok = (result) => sendJson(res, 200, { jsonrpc: "2.0", id, result });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.writeHead(405);
    res.end();
    return;
  }
  // This endpoint is for native clients; do not accept browser origins.
  if (req.headers.origin !== undefined) return fail(403, -32000, "不允许浏览器跨站调用");
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    return fail(415, -32600, "需要 application/json");
  let body;
  try {
    body = await parseRequestBody(req, 32768);
  } catch (e) {
    return fail(e.statusCode || 400, -32700, "请求过大或 JSON 无效");
  }
  const auth = /^Bearer\s+\S+$/i.test(req.headers.authorization || "") && authorize(req);
  if (auth?.credentialType !== "agent_api_key") {
    res.setHeader("WWW-Authenticate", 'Bearer realm="tongzhou"');
    return fail(401, -32000, "请使用有效的 Agent API Key");
  }
  if (!auth.agentScopes.includes("agent:read")) return fail(403, -32000, "没有读取权限");
  const version = req.headers["mcp-protocol-version"];
  if (version && !versions.includes(version)) return fail(400, -32600, "不支持该协议版本");
  if (body?.jsonrpc !== "2.0" || typeof body.method !== "string") return fail(400, -32600, "无效请求");
  if (body.id === undefined && body.method.startsWith("notifications/")) {
    res.writeHead(202);
    res.end();
    return;
  }
  if (typeof body.id !== "string" && !Number.isSafeInteger(body.id)) return fail(400, -32600, "无效请求编号");
  id = body.id;
  const { method, params } = body;
  if (method === "initialize")
    return ok({
      protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities: { tools: {} },
      serverInfo: { name: "tongzhou", version: "1.0.0" },
    });
  if (method === "ping") return ok({});
  if (method !== "tools/list" && method !== "tools/call") return fail(200, -32601, "不支持此方法");
  const resources = mcpResources(index, auth);
  const allowed = resources.map((r) => r.type);
  if (method === "tools/list")
    return ok({
      tools: allowed.length
        ? [
            {
              name: "tongzhou_search",
              description: "按关键词查询同舟数据。" + resources.map((r) => r.type + "=" + r.label).join("，"),
              annotations: { readOnlyHint: true },
              inputSchema: {
                type: "object",
                properties: {
                  type: { type: "string", enum: allowed },
                  q: { type: "string", minLength: 1, maxLength: 100 },
                  limit: { type: "integer", minimum: 1, maximum: 10, default: 5 },
                },
                required: ["type", "q"],
                additionalProperties: false,
              },
            },
          ]
        : [],
    });
  const { type, q, limit = 5 } = params?.arguments || {};
  if (
    params?.name !== "tongzhou_search" ||
    !allowed.includes(type) ||
    typeof q !== "string" ||
    !q.trim() ||
    q.length > 100 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 10 ||
    Object.keys(params.arguments).some((k) => !["type", "q", "limit"].includes(k))
  )
    return fail(200, -32602, "请核对工具、可用资源和查询条件");
  try {
    const { records } = index.queryResources({ types: [type], q: q.trim(), limit }, auth);
    return ok({ content: [{ type: "text", text: JSON.stringify(records) }] });
  } catch {
    return ok({ isError: true, content: [{ type: "text", text: "查询失败，请稍后重试" }] });
  }
}
