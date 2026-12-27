import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
const { baseUrl, admin, cacheDir, call, account, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const path = "/api/agent/mcp";
const rpc = (token, method, params = {}, status = 200) =>
  call(token, path, "POST", { jsonrpc: "2.0", id: 0, method, params }, status);
try {
  startServer();
  await waitForServer();
  const denied = await account("nomcpuser", ["product_view"]);
  await call(denied.token, "/api/agent-keys", "GET", undefined, 401);
  await call(denied.token, "/api/agent-keys", "POST", { name: "denied" }, 401);
  const { token } = await account("mcpuser", ["api_access"]);
  const { apiKey, key } = await call(
    token,
    "/api/agent-keys",
    "POST",
    { name: "Cursor", expiresInDays: 90 },
    201,
  );
  for (const bad of ["", token, admin]) await rpc(bad, "tools/list", {}, 401);
  assert.equal(
    (await rpc(apiKey, "initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion,
    "2025-06-18",
  );
  const notify = (headers = {}) =>
    fetch(baseUrl + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
  assert.equal((await notify()).status, 202);
  assert.equal((await notify({ Origin: "https://example.org" })).status, 403);
  assert.equal((await notify({ "MCP-Protocol-Version": "unknown" })).status, 400);
  assert.equal((await fetch(baseUrl + path)).status, 405);
  const tools = (await rpc(apiKey, "tools/list")).result.tools;
  assert.deepEqual(
    tools.map((t) => t.name),
    ["tongzhou_search"],
  );
  const { mcpResources } = await call(token, "/api/agent-keys");
  assert.deepEqual(
    tools[0].inputSchema.properties.type.enum,
    mcpResources.map((r) => r.type),
  );
  const query = (type, limit = 1, name = "tongzhou_search") =>
    rpc(apiKey, "tools/call", { name, arguments: { q: "test", type, limit } });
  assert.ok(Array.isArray(JSON.parse((await query("product_catalog")).result.content[0].text)));
  for (const type of ["repo_document", "inventory_position", "domestic_inventory_balance", "constructor"])
    assert.equal((await query(type)).error.code, -32602);
  assert.equal((await query("product_catalog", 11)).error.code, -32602);
  assert.equal((await query("product_catalog", 1, "stockup_request_draft_create")).error.code, -32602);
  await call(token, "/api/agent-keys/" + key.id, "DELETE");
  await rpc(apiKey, "tools/list", {}, 401);
  console.log("MCP checks passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
