import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fetch } from "undici";

const cacheDir = mkdtempSync(join(tmpdir(), "tongzhou-organization-"));
const port = 21987 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
import { setupTestAdmin } from "./support/setup-test-admin.mjs";
let child = null;

function startServer() {
  child = spawn(process.execPath, ["server/server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      API_PORT: String(port),
      CACHE_DIR: cacheDir,
      AUTH_SESSION_SECRET: "custom-role-api-session",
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

try {
  const shopPath = join(cacheDir, "order-analysis-settings.json");
  const messagePath = join(cacheDir, "wecom-notifications.json");
  writeFileSync(
    shopPath,
    JSON.stringify({
      projectGroups: ["A组", "旧组"],
      shopAssignments: { store: { projectGroup: "A组", ownerId: "legacy" } },
      projectGroupTeams: [{ name: "A组", leaderIds: ["legacy", "someone"], memberIds: ["other"] }],
    }),
  );
  writeFileSync(messagePath, JSON.stringify({ projectTeams: [{ name: "A组", id: "alpha", enabled: true }] }));
  startServer();
  await waitForServer();
  const token = (await setupTestAdmin(baseUrl)).token;
  const request = (path, body, method = "POST") => jsonRequest(path, { token, method, body });
  const endpoint = "/api/organization";
  assert.equal((await jsonRequest(endpoint)).response.status, 401);
  async function add(username, role = "direct") {
    const result = await request("/api/users", { username, displayName: "同名", role, password: "seat12345" });
    assert.ok(result.payload.user, result.payload.message);
    return result.payload.user.id;
  }
  await add("localadmin", "admin");
  const one = await add("owner01"),
    two = await add("owner02"),
    vendor = await add("vendor01", "distributor");
  const staff = (
    await jsonRequest("/api/login", { method: "POST", body: { username: "owner01", password: "seat12345" } })
  ).payload.token;
  assert.ok(staff);
  const read = async () => (await jsonRequest(endpoint, { token })).payload;
  let data = await read();
  assert.equal(data.sources.filter((s) => s.name === "A组").length, 2);
  assert.equal(
    data.people.some((p) => p.id === vendor),
    false,
  );
  assert.equal(data.nodes.length, 0);
  const legacyFiles = [shopPath, messagePath, join(cacheDir, "users.json")];
  const before = legacyFiles.map((file) => readFileSync(file, "utf8"));
  const base = {
    id: "",
    kind: "department",
    name: "运营",
    parentId: "",
    status: "active",
    leaderId: "",
    deputyIds: [],
    memberIds: [],
    sourceKeys: [],
  };
  async function save(input, status = 200) {
    const result = await request(endpoint, { version: data.version, ...input });
    assert.equal(result.response.status, status, result.payload.message);
    if (status !== 200) return;
    data = result.payload;
    return data.nodes.find((n) => n.id === data.savedId);
  }
  const v = data.version;
  const dept = await save({ ...base, memberIds: [one] });
  // A legacy snapshot has departments but no explicit company.
  assert.equal(data.roots[0].name, "同舟供应链");
  assert.equal(JSON.parse(readFileSync(join(cacheDir, "organization.json"), "utf8")).roots, undefined);
  const root = { operation: "saveRoot", id: "default", name: " 同舟总部 " };
  const oldVersion = data.version;
  await save(root);
  assert.equal(data.roots[0].name, "同舟总部");
  assert.equal(data.history[0].previous.name, "同舟供应链");
  assert.deepEqual(data.nodes[0], dept);
  await save({ ...root, version: oldVersion }, 409);
  await save({ ...root, id: "", name: "   " }, 400);
  await save({ ...root, id: "", name: "超".repeat(81) }, 400);
  await save({ ...root, id: "" }, 409);
  await save({ ...root, id: dept.id }, 404);
  await save({ ...root, id: "", name: "海外分公司" });
  const company = data.savedId;
  assert.equal(data.roots.length, 2);
  await save({ ...root, id: company }, 409);
  await save({ ...base, parentId: "unknown" }, 400);
  const second = await save({ ...base, parentId: company });
  await save({ ...base, parentId: company }, 409);
  await save({ ...base, parentId: company, name: "项目", kind: "project", status: "draft" }, 400);
  const groupUnderSecond = await save({ ...base, parentId: second.id, name: "项目", kind: "project", status: "draft" });
  await save({ ...root, id: company, name: "海外事业部" });
  assert.equal(data.nodes.find((n) => n.id === second.id).parentId, company);
  assert.equal(data.nodes.find((n) => n.id === groupUnderSecond.id).parentId, second.id);
  assert.equal((await jsonRequest(endpoint, { token: staff, method: "POST", body: { ...root, version: data.version } })).response.status, 403);
  await save({ ...base, version: v, name: "旧版本" }, 409);
  await save({ ...base, name: "另一部门", memberIds: [one] }, 409);
  const childDept = await save({ ...base, parentId: dept.id, name: "子部门" });
  await save({ ...dept, parentId: childDept.id }, 400);
  await save({ ...dept, status: "archived", reason: "测试" }, 400);
  const group = {
    ...base,
    name: "A项目",
    kind: "project",
    parentId: dept.id,
    sourceKeys: ["shop:A组", "wecom:alpha"],
  };
  await save(group, 400);
  await save({ ...group, leaderId: vendor }, 400);
  await save({ ...group, leaderId: one, deputyIds: [one] }, 400);
  const draft = await save({ ...group, status: "draft" });
  const active = await save({ ...draft, status: "active", leaderId: one, deputyIds: [two], reason: "核对完成" });
  assert.deepEqual(active.memberIds.sort(), [one, two].sort());
  await save({ ...group, leaderId: one, name: "重复关联" }, 409);
  const other = await save({ ...group, leaderId: one, name: "跨组任职", sourceKeys: [] });
  await save({ ...active, leaderId: two, deputyIds: [] }, 400);
  const next = await save({ ...active, leaderId: two, deputyIds: [], reason: "接任" });
  assert.equal(data.history[0].previous.leaderId, one);
  assert.equal(data.history[0].current.leaderId, two);
  assert.notEqual(data.history[0].previous.leaderName, data.history[0].current.leaderName);
  for (const method of ["GET", "POST"]) {
    const denied = await jsonRequest(endpoint, {
      method,
      token: staff,
      body: method === "POST" ? { ...next, version: data.version } : undefined,
    });
    assert.equal(denied.response.status, 403);
  }
  const move = {
    operation: "transfer",
    userId: one,
    reason: "调岗",
    addIds: [childDept.id],
    removeIds: [dept.id],
    successors: {},
  };
  await save({ ...move, reason: "" }, 400);
  await save({ ...move, removeIds: [] }, 409);
  await save({ ...move, userId: vendor, removeIds: [] }, 400);
  await save({ ...move, removeIds: [next.id], userId: two, successors: { [next.id]: vendor } }, 400);
  await save(move);
  assert.deepEqual(data.nodes.find((n) => n.id === dept.id).memberIds, []);
  assert.deepEqual(data.nodes.find((n) => n.id === childDept.id).memberIds, [one]);
  assert.equal(data.nodes.find((n) => n.id === other.id).leaderId, one);
  const exit = { ...move, operation: "offboard", removeIds: [], addIds: [] };
  await save(exit, 400);
  await save({ ...exit, successors: { [other.id]: one } }, 400);
  assert.equal((await read()).version, data.version);
  await save({ ...exit, successors: { [other.id]: two } });
  assert.equal(
    data.nodes.some((n) => n.memberIds.includes(one)),
    false,
  );
  assert.equal(data.nodes.find((n) => n.id === other.id).leaderId, two);
  assert.equal(data.history[0].subjectId, one);
  assert.equal(
    data.people.some((p) => p.id === one),
    true,
  );
  assert.deepEqual(
    legacyFiles.map((file) => readFileSync(file, "utf8")),
    before,
  );
  await stopServer();
  startServer();
  await waitForServer();
  assert.equal((await read()).nodes.find((n) => n.id === next.id).leaderId, two);
  assert.deepEqual((await read()).roots.map((r) => r.name), ["同舟总部", "海外事业部"]);
  const login = () => jsonRequest("/api/login", {
    method: "POST",
    body: { username: "owner02", password: "seat12345" },
  });
  const session = (await login()).payload.token;
  assert.ok(session);
  assert.equal((await jsonRequest(endpoint, { token: session })).response.status, 403);
  const disabled = await request("/api/users/" + two + "/status", { status: "disabled" }, "PATCH");
  assert.ok([200, 202].includes(disabled.response.status), disabled.payload.message);
  assert.equal((await login()).response.status, 401);
  assert.equal((await jsonRequest(endpoint, { token: session })).response.status, 401);
  await save({ ...next, reason: "过期" }, 409);
  data = await read();
  assert.equal(data.nodes.find((n) => n.id === next.id).status, "vacant");
  await save(next, 400);
  const takeover = await save({ ...next, leaderId: one, memberIds: [one], reason: "接管" });
  assert.equal(takeover.status, "active");
  assert.equal((await save({ ...takeover, status: "archived", reason: "结项" })).status, "archived");
  await save({ ...exit, userId: two, successors: { [other.id]: one } });
  assert.equal(data.nodes.find((n) => n.id === other.id).leaderId, one);
  assert.equal(data.nodes.find((n) => n.id === next.id).status, "archived");
  const me = async () => (await jsonRequest("/api/me", { token: staff })).payload.user;
  const original = await me();
  assert.deepEqual(original.leaderGroups, []);
  const teams = "/api/shop-directory/project-group-teams";
  assert.equal((await request(teams, { teams: [
    { name: "负责项目", leaderIds: [one] }, { name: "参与项目", memberIds: [one] },
  ] })).response.status, 200);
  const leader = await me();
  assert.deepEqual(leader.leaderGroups, ["负责项目"]);
  assert.deepEqual(leader.permissions, original.permissions);
  const fresh = await jsonRequest("/api/login", { method: "POST", body: { username: "owner01", password: "seat12345" } });
  assert.deepEqual(fresh.payload.user.leaderGroups, leader.leaderGroups);
  await request(teams, { teams: [] });
  assert.deepEqual((await me()).leaderGroups, []);
  console.log("organization API tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
