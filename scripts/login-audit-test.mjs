import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import initSqlJs from "sql.js";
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
  assert.equal(getIp("::ffff:127.0.0.1", "2001:0db8:0:0::3, ::ffff:c000:208"), "2001:db8::3");
  assert.equal(getIp("127.0.0.1", "203.0.113.44, invalid, 192.0.2.8"), "");
  assert.equal(getIp("127.0.0.1", "192.0.2.8"), "");
  assert.equal(getIp("127.0.0.1", ""), "");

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
  const Sql = await initSqlJs();
  const previousSchema = new Sql.Database(readFileSync(file));
  assert.equal(previousSchema.exec("PRAGMA table_info(login_events)")[0].values.length, 16, "Legacy positional inserts must remain compatible");
  previousSchema.run("DROP TABLE login_event_collector_nodes");
  writeFileSync(file, Buffer.from(previousSchema.export()));
  previousSchema.close();
  const reopened = await initLoginAuditStore(file, { now: () => time, persistDelayMs: 0 });
  assert.equal(reopened.list({ outcome: "success" }).entries[0].nodeName, "");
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
  assert.equal((await call("/api/login-audit", { token: disabledCode })).status, 401);
  const oldWebSession = createSessionToken({ id: "system", username: "system", role: "admin" }, secret);
  assert.equal((await call("/api/login-audit", { token: oldWebSession })).status, 401);
  assert.equal((await call("/api/login-audit")).status, 401);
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
  const direct = await call("/api/users", {
    token: admin.token,
    body: { username: "report-operator", displayName: "原姓名", password: "local-operator-test-password", role: "direct" },
  });
  assert.equal(direct.data.ok, true);
  const operator = await call("/api/login", {
    body: { username: "report-operator", password: "local-operator-test-password" },
  });
  assert.equal(operator.status, 200);
  const route = `/api/users/${direct.data.user.id}/display-name`;
  assert.equal((await call(route, { token: operator.data.token, method: "PATCH", body: { displayName: "越权" } })).status, 403);
  assert.equal((await call(route, { token: admin.token, method: "PATCH", body: { displayName: " " } })).status, 400);
  const renamed = await call(route, { token: admin.token, method: "PATCH", body: { displayName: "  报表运营  " },
    headers: { "X-Forwarded-For": "198.51.100.6, 203.0.113.44, 192.0.2.8", "X-Real-IP": "198.51.100.3" },
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.user.displayName, "报表运营");
  assert.equal(renamed.data.user.username, "report-operator");
  assert.deepEqual(renamed.data.user.permissions, direct.data.user.permissions);
  assert.equal((await call("/api/me", { token: operator.data.token })).data.user.displayName, "报表运营");
  const renamedLog = (await call("/api/action-log", { token: admin.token })).data.entries.find(item =>
    item.action === "修改用户显示名称" && item.details.previousDisplayName === "原姓名");
  assert.equal(renamedLog?.clientIp, event.clientIp);
  assert.equal((await call("/api/action-log", { token: operator.data.token })).status, 403);

  const watermarkRoute = "/api/settings/report-watermark";
  assert.equal((await call("/api/me", { token: operator.data.token })).data.reportWatermarkEnabled, false);
  assert.equal((await call(watermarkRoute, { token: operator.data.token, method: "PATCH", body: { enabled: true } })).status, 403);
  assert.equal((await call(watermarkRoute, { token: admin.token, method: "PATCH", body: { enabled: "true" } })).status, 400);
  assert.equal((await call(watermarkRoute, { token: admin.token, method: "PATCH", body: { enabled: true } })).data.enabled, true);
  assert.equal((await call("/api/me", { token: operator.data.token })).data.reportWatermarkEnabled, true);
  const watermarkLog = (await call("/api/action-log", { token: admin.token })).data.entries.find(item => item.action === "设置报表水印");
  assert.equal(watermarkLog?.clientIp, "", "A local operation with no forwarded source has no customer IP");
  assert.equal((await call("/api/me")).data.reportWatermarkEnabled, false);
  assert.equal((await call("/api/me/preferences", {
    token: operator.data.token, method: "PATCH", body: { locale: "en-US" },
  })).status, 200);
  assert.equal((await call("/api/me", { token: operator.data.token })).data.reportWatermarkEnabled, true);

  const parallelRequests = [["IP test one", "203.0.113.41"], ["IP test two", "2001:db8::42"]];
  const createdCategories = await Promise.all(parallelRequests.map(([name, clientIp]) => call("/api/quick-nav/categories", {
    token: admin.token, body: { name }, headers: { "X-Forwarded-For": `${clientIp}, 192.0.2.8` },
  })));
  assert(createdCategories.every(item => item.status === 201));
  const actionEntries = (await call("/api/action-log", { token: admin.token })).data.entries;
  for (const [name, ip] of parallelRequests) assert.equal(actionEntries.find(item => item.targetName === name)?.clientIp, ip);
  const persistedActions = JSON.parse(readFileSync(join(cacheDir, "action-log.json"), "utf8"));
  assert.equal(persistedActions.entries.find(item => item.targetName === "IP test two")?.clientIp, "2001:db8::42");

  const credentials = { username: "test-admin", password: "synthetic-admin-test-password" };
  const collectorHeaders = { "X-Client": "tongzhou-zhishu", "X-Forwarded-For": "203.0.113.79" };
  const pairRoute = "/api/collector/nodes/pair";
  const paired = await call(pairRoute, { token: admin.token, body: { hostname: "CLOUD-PC", name: "CLOUD-PC" } });
  assert.equal(paired.status, 200);
  const { id: nodeId } = paired.data.node;
  assert.equal((await call(`/api/collector/nodes/${nodeId}`, {
    method: "PATCH", token: admin.token, body: { alias: "测试云电脑" },
  })).status, 200);
  const oldClient = await call("/api/login", { body: credentials, headers: collectorHeaders });
  assert.equal(oldClient.status, 200);
  assert.equal((await call(pairRoute, { token: oldClient.data.token, body: { nodeId, hostname: "CLOUD-PC" }, headers: collectorHeaders })).status, 200);
  const collectorFailure = await call("/api/login", {
    body: { ...credentials, password: "discard-this", collector: { name: "本机显示名", hostname: "CLOUD-PC", clientIp: "203.0.113.88" } },
    headers: collectorHeaders,
  });
  assert.equal(collectorFailure.status, 401);
  const collectorLogs = await call("/api/login-audit?channel=collector", { token: admin.token });
  assert.equal(collectorLogs.data.total, 3);
  const loginWithNode = collectorLogs.data.entries.find(item => item.reason === "authenticated");
  assert.equal(loginWithNode.nodeId, nodeId);
  assert.equal(loginWithNode.nodeName, "测试云电脑");
  assert.equal(loginWithNode.nodeHostname, "CLOUD-PC");
  assert.equal(loginWithNode.clientIp, "203.0.113.79");
  const rejected = collectorLogs.data.entries.find(item => item.outcome === "failure");
  assert.equal(rejected.nodeId, "");
  assert.equal(rejected.nodeName, "本机显示名");
  assert.equal(rejected.clientIp, "203.0.113.79");
  assert.equal((await call("/api/login-audit?channel=collector&q=" + encodeURIComponent("测试云电脑"), { token: admin.token })).data.total, 1);
  assert.doesNotMatch(JSON.stringify(collectorLogs.data), /discard-this|synthetic-admin-test-password/);
  assert.equal((await call(watermarkRoute, { token: admin.token, method: "PATCH", body: { enabled: false } })).data.enabled, false);
  assert.equal((await call("/api/me", { token: operator.data.token })).data.reportWatermarkEnabled, false);
  await setTimeout(1300);
  const adminReq = { token: signedIn.data.token, headers: { "X-Forwarded-For": "203.0.113.44, 192.0.2.8" } };
  const ordinary = { token: operator.data.token };
  for (const endpoint of ["/api/access-audit", "/api/ip-blocklist"]) {
    assert.equal((await call(endpoint)).status, 401);
    assert.equal((await call(endpoint, ordinary)).status, 403);
  }
  const block = (ip,opts=adminReq) => call("/api/ip-blocklist", { ...opts, body: { action:"add", ip, reason:"安全测试" } });
  assert.equal((await block("192.0.2.98",ordinary)).status,403);
  for(const ip of ["203.0.113.44","::ffff:203.0.113.44","192.0.2.8","::1","127.0.0.9","192.0.2.8/24","foo"]) {
    assert.equal((await block(ip)).status,400,ip);
  }
  assert.equal((await call("/api/access-audit/event",{ ...adminReq,body:{kind:"page",page:"资质库",username:"fake",ip:"fake"} })).status,200);
  assert.equal((await call("/api/qualifications?token=secret-test-value",adminReq)).status,200);
  assert.equal((await call("/api/unknown-secret-test-value",adminReq)).status,404);
  const history=await call("/api/access-audit?loginId="+event.id,adminReq);
  assert.equal(history.status,200);
  assert.ok(history.data.entries.some(r=>r.kind==="page" && r.label==="资质库" && r.ip===event.clientIp && r.username===event.username));
  assert.ok(history.data.entries.some(r=>r.kind==="read" && r.path==="/api/qualifications" && r.count===0));
  assert.ok(history.data.entries.some(r=>r.flagged && r.status===404));
  assert.doesNotMatch(JSON.stringify(history.data),/secret-test-value|fake|Bearer/);
  assert.equal((await call("/api/access-audit?from=2026-02-30",adminReq)).status,400);
  const added=await block("::ffff:198.51.100.92");
  assert.equal(added.status,200);
  assert.equal(added.data.entries[0].ip,"198.51.100.92");
  assert.equal((await block("198.51.100.92")).status,409);
  const otherIp={...ordinary,headers:{"X-Forwarded-For":"198.51.100.100, 198.51.100.92, 192.0.2.8"}};
  for(const route of ["/api/me","/api/products","/api/access-gate","/api/ip-blocklist","/api/login"]) {
    const reply=await call(route,{...otherIp,...(route==="/api/login"?{body:{}}:{})});
    assert.equal(reply.status,403);
    assert.equal(reply.data.code,"ip_blocked");
  }
  assert.equal((await call("/api/access-audit?kind=blocked&ip=198.51.100.92",adminReq)).data.total,5);
  const release=id=>call("/api/ip-blocklist",{...adminReq,body:{action:"remove",ip:"198.51.100.92",id}});
  assert.equal((await release("stale")).status,409);
  assert.equal((await release(added.data.entries[0].id)).status,200);
  assert.equal((await call("/api/me",otherIp)).status,200);
  assert.ok((await call("/api/action-log",adminReq)).data.entries.some(r=>r.targetType==="ip_blocklist"));
  const database = readFileSync(join(cacheDir, "login-audit.sqlite"));
  assert.equal(database.subarray(0, 15).toString(), "SQLite format 3");
  assert.ok(database.includes("Audit QA browser"));
  assert.ok(!database.includes(disabledCode));
  console.log("Login audit, collector attribution, user display names and report watermark policy tests passed.");
} finally {
  if (child && child.exitCode === null && !child.killed) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
  rmSync(work, { force: true, recursive: true });
}
