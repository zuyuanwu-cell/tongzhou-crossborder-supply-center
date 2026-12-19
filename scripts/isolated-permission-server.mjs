import assert from "node:assert/strict";
import { setupTestAdmin } from "./support/setup-test-admin.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fetch } from "undici";
import { randomUUID } from "node:crypto";

export function isolatedPermissionServer() {
  const password = randomUUID();
  const cacheDir = mkdtempSync(join(tmpdir(), "tongzhou-isolation-"));
  const port = 19787 + Math.floor(Math.random() * 1000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const admin = randomUUID();
  let adminToken;
  let child = null;

  function startServer({ preload } = {}) {
    const args = preload ? ["--import", preload] : [];
    child = spawn(process.execPath, [...args, "server/server.js"], {
      cwd: process.cwd(),
      env: {
        PATH: process.env.PATH,
        AUTO_SYNC_INTERVAL_MS: "0",
        PERFORMANCE_FX_AUTO_SYNC: "false",
        API_PORT: String(port),
        CACHE_DIR: cacheDir,
        AUTH_SESSION_SECRET: randomUUID(),
        NODE_ENV: "development",
        SKIP_ENV_FILE: "true",
        JIANYUN_API_KEY: "",
        SYNC_SCHEDULER_ENABLED: "false",
        BACKGROUND_JOBS_ENABLED: "false",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  async function waitForServer() {
    const startedAt = Date.now();
    while (Date.now() - startedAt < 20_000) {
      if (child?.exitCode !== null)
        throw new Error("Permission API test server exited before becoming ready.");
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        if (response.ok) break;
      } catch {
        // Server is still starting.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const login = await jsonRequest("/api/login", {method:"POST",body:{username:"test-admin",password:"synthetic-admin-test-password"}});
    adminToken = login.payload.token || (await setupTestAdmin(baseUrl)).token;
  }

  async function stopServer() {
    if (!child || child.exitCode !== null) return;
    child.kill();
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 3000);
      child.once("exit", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  async function jsonRequest(path, { token = "", method = "GET", body } = {}) {
    if (token === admin) token = adminToken;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    return { response, payload };
  }

  async function call(token, path, method = "GET", body, status = 200) {
    const { response, payload } = await jsonRequest(path, { token, method, body });
    assert.ok(
      (path === "/api/users" && status === 201 && response.status === 202) || response.status === status,
      response.status + " " + method + " " + path + " " + (payload.message || ""),
    );
    return payload;
  }
  async function account(username, permissions, dataScopes = {}, type = "direct") {
    const { role } = await call(
      admin,
      "/api/roles",
      "POST",
      { name: "测试" + username, type, permissions },
      201,
    );
    const credentials = { username, password };
    const { user } = await call(
      admin,
      "/api/users",
      "POST",
      { ...credentials, displayName: username, role: type, roleId: role.id, dataScopes },
      201,
    );
    return { id: user.id, token: (await call("", "/api/login", "POST", credentials)).token };
  }
  return { admin, cacheDir, password, baseUrl, startServer, waitForServer, stopServer, account, call };
}
