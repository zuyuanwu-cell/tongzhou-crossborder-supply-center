import { setupTestAdmin } from "./support/setup-test-admin.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetch as undiciFetch } from "undici";
import { once } from "node:events";
import { BUILTIN_ROLE_IDS } from "../server/user-roles.js";

if (!globalThis.fetch) globalThis.fetch = undiciFetch;

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const testCacheDir = mkdtempSync(join(tmpdir(), "tongzhou-open-center-mcp-"));
const port = String(32000 + Math.floor(Math.random() * 10000));
const baseUrl = `http://127.0.0.1:${port}`;
// Node.js 16 on the production host has a noticeably slower cold start,
// especially while the SQLite-backed analytics module is warming up.
// Keep one overall timeout, but leave enough room for the full integration
// suite instead of turning a healthy cold start into a false failure.
const timeoutMs = 120000;
const child = spawn(process.execPath, ["server/server.js"], {
  cwd: repoRoot,
  env: {
    ...process.env,
    API_PORT: port,
    NODE_ENV: "development",
    AUTH_SESSION_SECRET: "agent-index-test-session-secret",
    AUTO_SYNC_INTERVAL_MS: "0",
    ORDER_SYNC_TIMEOUT_MS: "1000",
    WAREHOUSE_TEST_TIMEOUT_MS: "1000",
    WMS_REQUEST_TIMEOUT_MS: "1000",
    CACHE_DIR: testCacheDir,
    MOVEMENT_HISTORY_DB_PATH: resolve(testCacheDir, "movement-history.sqlite"),
    SKIP_ENV_FILE: "true",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let childOutput = "";
child.stdout.on("data", (chunk) => {
  childOutput += chunk.toString();
});
child.stderr.on("data", (chunk) => {
  childOutput += chunk.toString();
});

const timer = setTimeout(() => {
  child.kill();
  console.error(`MCP test timed out after ${timeoutMs}ms.`);
  if (childOutput.trim()) console.error(childOutput.trim());
  process.exit(1);
}, timeoutMs);

async function waitForHealth() {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`API server exited early with code ${child.exitCode}.\n${childOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error("API server did not become healthy in time.");
}

async function request(path, { token = "", expectedStatus = 200, ...options } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${path} returned non-JSON response: ${text.slice(0, 200)}`);
  }
  assert.equal(
    response.status,
    expectedStatus,
    `${path} expected HTTP ${expectedStatus}, got ${response.status}: ${JSON.stringify(data).slice(0, 500)}`,
  );
  return data;
}


async function main() {
  await waitForHealth();
  const { token } = await setupTestAdmin(baseUrl);
  const firstPage = await request("/api/agent/resources/product_catalog?limit=1", { token });
  assert.equal(firstPage.items.length, 1);
  const createdKey = await request("/api/agent-keys", {
    token, method: "POST", body: JSON.stringify({ name: "Agent API baseline" }), expectedStatus: 201,
  });
  const keyList = await request("/api/agent-keys", { token });

  const mcpPath = "/api/agent/mcp";
  function rpc(credential, method, params, expectedStatus = 200, headers = {}) {
    return request(mcpPath, {
      token: credential, method: "POST", expectedStatus,
      headers: { Accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  }
  assert.ok(keyList.availableScopes.includes("mcp:read"));
  await rpc("", "tools/list", {}, 401);
  await rpc(token, "tools/list", {}, 401);
  await rpc(createdKey.apiKey, "tools/list", {}, 401);
  await request("/api/agent-keys", {
    token, method: "POST", body: JSON.stringify({ scopes: ["mcp:read", "agent:read"] }), expectedStatus: 400,
  });
  const mcpKey = await request("/api/agent-keys", {
    token, method: "POST", body: JSON.stringify({ name: "MCP integration", scopes: ["mcp:read"] }), expectedStatus: 201,
  });
  assert.deepEqual(mcpKey.key.scopes, ["mcp:read"]);
  const authKey = mcpKey.apiKey;
  await request("/api/agent/resources/qualification", { token: authKey, expectedStatus: 401 });
  await rpc(authKey, "tools/list", {}, 403, { Origin: "https://untrusted.example" });
  await request(mcpPath, { token: authKey, expectedStatus: 405 });
  const mcpInit = await rpc(authKey, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(mcpInit.result.protocolVersion, "2025-11-25");
  await request(mcpPath, {
    token: authKey, method: "POST", body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }), expectedStatus: 202,
  });
  const mcpTools = await rpc(authKey, "tools/list", {}, 200, { "MCP-Protocol-Version": "2025-11-25" });
  assert.equal(mcpTools.result.tools.length, 4);
  assert.ok(mcpTools.result.tools.every(({ annotations }) => annotations.readOnlyHint));
  const mcpTypes = await rpc(authKey, "tools/call", { name: "list_business_resource_types" });
  assert.ok(mcpTypes.result.structuredContent.resources.some(({ type }) => type === "product_catalog"));
  assert.ok(!mcpTypes.result.structuredContent.resources.some(({ type }) => type === "user"));
  const mcpSearch = await rpc(authKey, "tools/call", {
    name: "search_business_resources", arguments: { type: "product_catalog", query: firstPage.items[0].source_id },
  });
  assert.ok(mcpSearch.result.structuredContent.records.some(({ id }) => id === firstPage.items[0].id));
  const mcpItem = await rpc(authKey, "tools/call", {
    name: "get_business_resource", arguments: { type: "product_catalog", id: firstPage.items[0].id },
  });
  assert.equal(mcpItem.result.structuredContent.record.id, firstPage.items[0].id);
  const mcpMonthly = await rpc(authKey, "tools/call", {
    name: "get_overseas_warehouse_monthly_report", arguments: { month: "2026-11" },
  });
  assert.equal(mcpMonthly.result.structuredContent.period.month, "2026-11");
  const deniedMcpTool = await rpc(authKey, "tools/call", { name: "create_stockup_draft" });
  assert.equal(deniedMcpTool.error.code, -32602);
  const actionLog = await request("/api/action-log", { token });
  assert.ok(actionLog.entries.some((entry) => entry.targetType === "mcp_tool" && entry.targetName === "get_business_resource"));
  assert.ok(!JSON.stringify(actionLog).includes(authKey));
  await request("/api/agent-keys/" + mcpKey.key.id, { token, method: "DELETE" });
  await rpc(authKey, "tools/list", {}, 401);
  console.log("[ok] admin-only MCP connection, read-only tool calls, audit and revocation");


  const password = "Synthetic-MCP-account-password123";
  await request("/api/users", { token, method: "POST", expectedStatus: 202,
    body: JSON.stringify({ username: "mcp-distributor", password, displayName: "MCP distributor", role: "distributor" }) });
  const userLogin = await request("/api/login", { method: "POST", body: JSON.stringify({ username: "mcp-distributor", password }) });
  const nonAdminKeys = await request("/api/agent-keys", { token: userLogin.token });
  assert.ok(!nonAdminKeys.availableScopes.includes("mcp:read"));


  await request("/api/agent-keys", {
    token: userLogin.token, method: "POST", body: JSON.stringify({ scopes: ["mcp:read"] }), expectedStatus: 403,
  });
  const second = await request("/api/users", { token, method: "POST", expectedStatus: 202,
    body: JSON.stringify({ username: "mcp-admin", password, displayName: "MCP admin", role: "admin" }) });
  const secondLogin = await request("/api/login", { method: "POST", body: JSON.stringify({ username: "mcp-admin", password }) });
  const demotedKey = await request("/api/agent-keys", {
    token: secondLogin.token, method: "POST", expectedStatus: 201, body: JSON.stringify({ scopes: ["mcp:read"] }),
  });
  await rpc(demotedKey.apiKey, "tools/list", {});
  await request("/api/users/" + second.user.id + "/role", {
    token, method: "PATCH", body: JSON.stringify({ roleId: BUILTIN_ROLE_IDS.distributor }),
  });
  await rpc(demotedKey.apiKey, "tools/list", {}, 403);
  console.log("[ok] role demotion immediately blocks MCP");
}
try {
  await main();
} finally {
  clearTimeout(timer);
  if (child.exitCode === null) {
    const stopped = once(child, "exit");
    child.kill();
    await stopped;
  }
  rmSync(testCacheDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
}
