import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fetch } from "undici";

const cacheDir = mkdtempSync(join(tmpdir(), "jdy-directory-"));
const port = 21987 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
const accessCode = "custom-role-api-test";
let child = null;

function startServer() {
  child = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      API_PORT: String(port),
      CACHE_DIR: cacheDir,
      INTERNAL_ACCESS_CODE: accessCode,
      AUTH_SESSION_SECRET: "custom-role-api-session",
      NODE_ENV: "development",
      SKIP_ENV_FILE: "true",
      JIANYUN_API_KEY: "",
      JIANYUN_API_HOST: "http://127.0.0.1:" + mock.address().port,
      JDY_DIRECTORY_KEY: "fake",
      JDY_DIRECTORY_DEPT: "1",
      JDY_STAFF_APP: "app",
      JDY_STAFF_ENTRY: "form",
      JDY_STAFF_USERNAME: "username",
      JDY_STAFF_STATUS: "employment",
      JDY_AUTO_LOCK: String(automatic),
      SYNC_SCHEDULER_ENABLED: "false",
      BACKGROUND_JOBS_ENABLED: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitForServer() {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 20_000) {
    if (child?.exitCode !== null) throw new Error("Role API test server exited before becoming ready.");
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Role API test server did not become ready in time.");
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

import http from "node:http";
let value = "在职",
  mode = "ok",
  rowId = "r1";
const mock = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.headers.authorization !== "Bearer fake" || mode === "fail") {
    res.writeHead(403);
    res.end("{}");
    return;
  }
  const row = { _id: rowId, username: "a", employment: value };
  const users = [{ username: "b", name: "同名", status: 1 }];
  if (mode !== "missing") users.push({ username: "a", name: "同名", status: 1, departments: [1] });
  if (req.url === "/api/v5/corp/department/user/list") res.end(JSON.stringify({ users }));
  else if (req.url === "/api/v5/app/entry/data/list")
    res.end(
      JSON.stringify({
        data: mode === "missing" ? [] : mode === "duplicate" ? [row, { ...row, _id: "r2" }] : [row],
      }),
    );
  else {
    res.writeHead(404);
    res.end("{}");
  }
});
await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
let automatic = false;
try {
  startServer();
  await waitForServer();
  const token = (await jsonRequest("/api/login", { method: "POST", body: { code: accessCode } })).payload.token;
  const request = (path, body, method = "POST") => jsonRequest(path, { token, method, body });
  async function add(username, role = "direct") {
    const result = await request("/api/users", { username, displayName: "同名", role, password: "seat12345" });
    return result.payload.user.id;
  }
  const admin = await add("localadmin", "admin");
  const userId = await add("staff01"),
    second = await add("staff02");
  const login = () =>
    jsonRequest("/api/login", { method: "POST", body: { username: "staff01", password: "seat12345" } });
  const old = (await login()).payload.token;
  const path = "/api/jdy-directory";
  assert.equal((await jsonRequest(path)).response.status, 401);
  assert.equal((await jsonRequest(path, { token: old })).response.status, 403);
  let data;
  async function run(action, input = {}, expected = 200) {
    const result = await request(path, { action, revision: data?.revision, userId, memberId: "a", ...input });
    assert.equal(result.response.status, expected, result.payload.message);
    if (expected === 200) data = result.payload;
  }
  const file = join(cacheDir, "users.json");
  const before = readFileSync(file, "utf8");
  await run("sync");
  await run("bind", { userId: admin, auto: true }, 400);
  await run("bind", { auto: true });
  await run("bind", { userId: second }, 409);
  await run("unlink", { revision: "stale" }, 409);
  value = "离职";
  await run("sync");
  assert.equal(data.bindings[0].candidate, true);
  assert.equal(readFileSync(file, "utf8"), before);
  await stopServer();
  automatic = true;
  startServer();
  await waitForServer();
  for (mode of ["missing", "duplicate", "fail"]) {
    await run("sync");
    assert.equal(data.bindings[0].candidate, false);
    assert.equal((await login()).response.status, 200);
  }
  mode = "ok";
  rowId = "different";
  await run("sync");
  assert.equal(data.bindings[0].status, "unknown");
  assert.equal(readFileSync(file, "utf8"), before);
  rowId = "r1";
  await run("sync");
  assert.equal(data.bindings[0].locked, true);
  assert.equal((await login()).response.status, 401);
  assert.equal((await jsonRequest(path, { token: old })).response.status, 401);
  await run("unlock", {}, 400);
  assert.equal(
    (await request("/api/users/" + userId + "/status", { status: "active" }, "PATCH")).response.status,
    409,
  );
  await stopServer();
  startServer();
  await waitForServer();
  value = "在职";
  await run("sync");
  assert.equal((await login()).response.status, 401);
  await run("unlock");
  assert.equal((await login()).response.status, 200);
  assert.equal((await jsonRequest(path, { token: old })).response.status, 401);
  const original = JSON.parse(before).users.find((u) => u.id === userId);
  const current = JSON.parse(readFileSync(file, "utf8")).users.find((u) => u.id === userId);
  for (const field of ["roleId", "passwordHash", "permissionOverrides", "dataScopes"])
    assert.deepEqual(current[field], original[field]);
  console.log("JDY directory integration passed");
} finally {
  await stopServer();
  mock.close();
  rmSync(cacheDir, { recursive: true, force: true });
}
