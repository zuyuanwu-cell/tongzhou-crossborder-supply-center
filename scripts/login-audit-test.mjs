import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { initLoginAuditStore, loginRequestMetadata } from "../server/login-audit-db.js";
import { createSessionToken } from "../server/user-auth.js";
import { setupTestAdmin } from "./support/setup-test-admin.mjs";

const work = mkdtempSync(join(tmpdir(), "tongzhou-login-audit-"));
let child;
const getIp = (peer, forwarded) => loginRequestMetadata({
  socket: { remoteAddress: peer }, headers: { "x-forwarded-for": forwarded },
}, new Set(["127.0.0.1", "192.0.2.8"])).clientIp;

try {
  assert.equal(getIp("192.0.2.75", "198.51.100.6"), "192.0.2.75");
  assert.equal(getIp("127.0.0.1", "198.51.100.6, 203.0.113.44, 192.0.2.8"), "203.0.113.44");

  let time = Date.parse("2027-01-01T00:00:00+08:00");
  const file = join(work, "quarter.sqlite");
  const legacy = (id, createdAt) => ({
    id, createdAt, action: "登录系统", targetName: "历史管理员", actorId: "past-user",
    details: { loginMethod: "internal_code", loginIp: "203.0.113.31", userAgent: "Legacy browser" },
  });
  const store = await initLoginAuditStore(file, {
    now: () => time, persistDelayMs: 0, legacyEntries: [
      legacy("removed", "2026-09-30T23:59:59+08:00"),
      legacy("retained", "2026-10-01T00:00:00+08:00"),
    ],
  });
  assert.equal(store.importedIds.length, 2);
  assert.equal(store.list().total, 1);
  assert.equal(store.list().entries[0].method, "legacy_access_code");
  assert.equal(store.list({ from: "2026-10-01", to: "2026-10-01" }).total, 1);
  assert.equal(store.list({ from: "2026-10-02" }).total, 0);
  assert.throws(() => store.list({ from: "2026-02-31" }), error => error.statusCode === 400);
  for (let index = 0; index < 54; index++) {
    store.record({ headers: {}, socket: {} }, {
      channel: "web", username: "synthetic-account", outcome: "failure", reason: "unknown_account", httpStatus: 401,
    });
  }
  assert.equal(store.list({ q: "synthetic", outcome: "failure" }).total, 54);
  assert.equal(store.list({ q: "synthetic", page: 2 }).entries.length, 4);
  const reopened = await initLoginAuditStore(file, { now: () => time, persistDelayMs: 0 });
  assert.equal(reopened.list().total, 55);
  time = Date.parse("2027-04-01T00:01:00+08:00");
  reopened.cleanQuarter();
  assert.equal(reopened.list().total, 54);
  assert.equal(reopened.list({ outcome: "success" }).total, 0);

  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const cacheDir = join(work, "main");
  const secret = "synthetic-login-audit-session-secret";
  const disabledCode = "synthetic-retired-code-value";
  child = spawn(process.execPath, ["server/server.js"], {
    env: {
      ...process.env, SKIP_ENV_FILE: "true", NODE_ENV: "development", API_PORT: String(port), CACHE_DIR: cacheDir,
      BACKGROUND_JOBS_ENABLED: "false", AUTH_SESSION_SECRET: secret, INTERNAL_ACCESS_CODE: disabledCode,
      LOGIN_AUDIT_TRUSTED_PROXIES: "192.0.2.8",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const base = "http://127.0.0.1:" + port;
  for (let retry = 0; ; retry++) {
    const ready = await fetch(base + "/api/health").then(response => response.ok, () => false);
    if (ready) break;
    if (retry >= 450 || child.exitCode !== null) throw new Error("Audit test server failed: " + output.slice(-1800));
    await setTimeout(100);
  }
  const admin = await setupTestAdmin(base);
  async function call(route, { token, body, rawBody, headers = {}, method = body || rawBody ? "POST" : "GET" } = {}) {
    const response = await fetch(base + route, {
      method,
      headers: { ...headers, ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body || rawBody ? { "Content-Type": "application/json" } : {}) },
      body: rawBody ?? (body ? JSON.stringify(body) : undefined),
    });
    return { status: response.status, data: await response.json() };
  }
  assert.equal((await call("/api/login", { body: { code: disabledCode } })).status, 401);
  assert.equal((await call("/api/login-audit", { token: disabledCode })).status, 403);
  const oldWebSession = createSessionToken({ id: "system", username: "system", role: "admin" }, secret);
  assert.equal((await call("/api/login-audit", { token: oldWebSession })).status, 403);
  assert.equal((await call("/api/login-audit")).status, 403);
  assert.equal((await call("/api/login", { rawBody: '{"password":' })).status, 400);
  assert.equal((await call("/api/login", { body: { username: "test-admin", password: "never-include-this-password" } })).status, 401);
  assert.equal((await call("/api/login", { body: { username: "unknown-test-account", password: "not-valid" } })).status, 401);
  const signedIn = await call("/api/login", {
    body: { username: "test-admin", password: "synthetic-admin-test-password" },
    headers: { "X-Forwarded-For": "198.51.100.6, 203.0.113.44, 192.0.2.8", "User-Agent": "Audit QA browser" },
  });
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.data.user.role, "admin");
  const audit = await call("/api/login-audit", { token: admin.token });
  assert.equal(audit.status, 200);
  assert.deepEqual(new Set(audit.data.entries.map(event => event.reason)), new Set([
    "authenticated", "access_code_disabled", "invalid_request", "invalid_credentials", "unknown_account",
  ]));
  const event = audit.data.entries.find(item => item.userAgent === "Audit QA browser");
  assert.equal(event.clientIp, "203.0.113.44");
  assert.equal(event.peerIp, "127.0.0.1");
  assert.equal(event.method, "account_password");
  assert.equal(event.durationMs >= 0, true);
  assert.equal(event.userId, admin.user.id);
  assert.equal(event.httpStatus, 200);
  const filtered = await call("/api/login-audit?outcome=denied&channel=web", { token: admin.token });
  assert.equal(filtered.data.total, 1);
  assert.equal(filtered.data.entries[0].method, "legacy_access_code");
  assert.doesNotMatch(JSON.stringify(audit.data), /synthetic-admin-test-password|never-include-this-password|synthetic-retired-code-value/);
  await setTimeout(1300);
  const database = readFileSync(join(cacheDir, "login-audit.sqlite"));
  assert.equal(database.subarray(0, 15).toString(), "SQLite format 3");
  assert.ok(database.includes("Audit QA browser"));
  assert.ok(!database.includes(disabledCode));
  console.log("Login audit, retention and access-code removal tests passed.");
} finally {
  if (child && child.exitCode === null && !child.killed) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
  rmSync(work, { force: true, recursive: true });
}
