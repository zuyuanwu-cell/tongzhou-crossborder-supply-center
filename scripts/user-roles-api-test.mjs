import { setupTestAdmin } from "./support/setup-test-admin.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fetch } from "undici";

const cacheDir = mkdtempSync(join(tmpdir(), "tongzhou-user-roles-"));
const port = 19787 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
let child = null;

const teams = [{ id: "team-first", name: "项目一群", enabled: true, robotIds: ["robot-team"] }, { id: "team-retired", name: "已停用项目组", enabled: false, robotIds: ["robot-team"] }];
writeFileSync(join(cacheDir, "wecom-notifications.json"), JSON.stringify({
  projectTeams: teams,
  robots: [{ id: "robot-team", name: "内部机器人", webhookUrl: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=fake-local-only" }],
}));

const applicationCache = join(cacheDir, "distributor-applications.json");
writeFileSync(applicationCache, JSON.stringify({ applications: [{
  id: "legacy-rejected", companyName: "历史申请", contactName: "联系人", status: "rejected",
  createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-02T00:00:00Z",
}] }));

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
  writeFileSync(
    join(cacheDir, "order-analysis-settings.json"),
    JSON.stringify({
      shopAssignments: { A: { ownerName: "分析测试" }, B: { ownerId: "another" } },
    }),
  );
  startServer();
  await waitForServer();
  const token = (await setupTestAdmin(baseUrl)).token;

  const initial = await jsonRequest("/api/users", { token });
  assert.equal(initial.response.status, 200);
  assert.equal(initial.payload.roles.length, 4);
  assert.equal(initial.payload.roles.some((role) => role.id === "role-admin" && role.system), true);
  assert.deepEqual(initial.payload.notificationTeams, teams.map(({ id, name, enabled }) => ({ id, name, enabled })));
  assert(!JSON.stringify(initial.payload).includes("fake-local-only"));

  const created = await jsonRequest("/api/roles", {
    token,
    method: "POST",
    body: {
      name: "经营分析专员",
      description: "只看经营数据",
      type: "direct",
      permissions: ["dashboard", "order_analysis", "performance_analysis"],
    },
  });
  assert.equal(created.response.status, 201);
  const roleId = created.payload.role.id;
  assert.equal(created.payload.role.memberCount, 0);

  const duplicate = await jsonRequest("/api/roles", {
    token,
    method: "POST",
    body: { name: " 经营分析专员 ", type: "direct", permissions: [] },
  });
  assert.equal(duplicate.response.status, 409);

  await jsonRequest("/api/users", {
    token,
    method: "POST",
    body: { username: "firstadmin", password: "sample123", role: "admin" },
  });
  const createdUser = await jsonRequest("/api/users", {
    token,
    method: "POST",
    body: { username: "analyst", password: "test1234", displayName: "分析测试", roleId, role: "direct" },
  });
  assert.equal([201, 202].includes(createdUser.response.status), true);
  assert.equal(createdUser.payload.user.roleId, roleId);
  assert.equal(createdUser.payload.user.permissions.includes("dashboard"), true);
  assert.equal(createdUser.payload.user.permissions.includes("product_view"), false);
  const userId = createdUser.payload.user.id;

  const review = (kind, body, auth = token) =>
    jsonRequest("/api/access-review/" + kind, { token: auth, method: "POST", body });
  const memberToken = (
    await jsonRequest("/api/login", { method: "POST", body: { username: "analyst", password: "test1234" } })
  ).payload.token;
  assert.ok(memberToken);
  const draft = {
    id: roleId,
    baseUpdatedAt: created.payload.role.updatedAt,
    permissions: ["movement", "movement_analysis"],
  };
  const before = readFileSync(join(cacheDir, "users.json"), "utf8");
  for (const kind of ["role", "user"]) {
    assert.equal((await review(kind, { userId }, "")).response.status, 401);
    assert.equal((await review(kind, { userId }, memberToken)).response.status, 403);
  }
  const lookup = await review("user", { userId });
  assert.equal(lookup.response.status, 200);
  assert.equal(lookup.payload.daily.view, false);
  assert.equal(lookup.payload.shops.find((s) => s.key === "A").matches, true);
  assert.match(lookup.payload.shops.find((s) => s.key === "A").reason, /姓名/);
  assert.equal(lookup.payload.shops.find((s) => s.key === "B").matches, false);
  assert.equal(lookup.payload.user.passwordHash, undefined);
  const preview = await review("role", draft);
  assert.equal(preview.response.status, 200, preview.payload.message);
  assert.equal(preview.payload.members.length, 1);
  assert.ok(preview.payload.members[0].added.includes("movement"));
  assert.ok(preview.payload.members[0].removed.includes("dashboard"));
  assert.equal((await review("role", { ...draft, baseUpdatedAt: "stale" })).response.status, 409);
  const reviewed = { ...draft, reviewToken: preview.payload.reviewToken };
  const patch = (body) => jsonRequest("/api/roles/" + roleId, { token, method: "PATCH", body });
  assert.equal((await patch({ ...reviewed, permissions: [] })).response.status, 409);
  assert.equal(readFileSync(join(cacheDir, "users.json"), "utf8"), before);
  const updated = await jsonRequest(`/api/roles/${encodeURIComponent(roleId)}`, {
    token,
    method: "PATCH",
    body: reviewed,
  });
  assert.equal(updated.response.status, 200);
  assert.equal((await patch(reviewed)).response.status, 409);
  const updatedMember = updated.payload.users.find((user) => user.id === userId);
  assert.equal(
    updatedMember.permissions.includes("movement"),
    true,
    "role changes should affect assigned users immediately",
  );
  assert.equal(updatedMember.permissions.includes("dashboard"), false);

  const url = "/api/role-versions?id=" + roleId;
  const projects = "/api/project-permissions";
  for (const path of [url, projects, "/api/permission-risks", "/api/permission-risks?brief=1"]) {
    assert.equal((await jsonRequest(path)).response.status, 401);
    assert.equal((await jsonRequest(path, { token: memberToken })).response.status, 403);
  }
  const getVersions = async () => (await jsonRequest(url, { token })).payload.versions;
  assert.equal((await getVersions()).length, 2);
  const restore = { id: roleId, restoreVersion: 1, baseUpdatedAt: updated.payload.role.updatedAt };
  assert.equal((await patch(restore)).response.status, 409);
  const rollback = await review("role", restore);
  assert.equal(rollback.response.status, 200);
  assert.ok(rollback.payload.members[0].added.includes("dashboard"));
  const restoreRequest = { ...restore, permissions: ["users"], reviewToken: rollback.payload.reviewToken };
  const restored = await patch(restoreRequest);
  assert.equal(restored.response.status, 200, restored.payload.message);
  assert.deepEqual(restored.payload.role.permissions, created.payload.role.permissions);
  assert.deepEqual(
    restored.payload.users.find((u) => u.id === userId).permissionOverrides,
    updatedMember.permissionOverrides,
  );
  assert.equal((await patch(restoreRequest)).response.status, 409);
  await stopServer();
  startServer();
  await waitForServer();
  const versions = await getVersions();
  assert.deepEqual(
    versions.map((v) => v.number),
    [1, 2, 3],
  );
  assert.equal(versions[2].source, 1);
  const beforeRead = readFileSync(join(cacheDir, "users.json"), "utf8");
  assert.equal(
    (await jsonRequest("/api/role-versions?id=role-direct", { token })).payload.versions.length,
    1,
  );
  assert.equal((await jsonRequest(projects, { token })).response.status, 200);
  assert.equal(readFileSync(join(cacheDir, "users.json"), "utf8"), beforeRead);

  // Leadership alone never grants access to organization administration or other teams.
  const capability = () => jsonRequest(projects + "?capability=1", { token: memberToken });
  assert.equal((await capability()).payload.leads, false);
  const appointment = (leaderId) =>
    writeFileSync(
      join(cacheDir, "organization.json"),
      JSON.stringify({
        schema: 1,
        history: [],
        nodes: [
          {
            id: "mine",
            name: "本组",
            kind: "project",
            status: "active",
            leaderId,
            memberIds: [userId],
            sourceKeys: [],
          },
          {
            id: "other",
            name: "他组",
            kind: "project",
            status: "active",
            leaderId: "missing",
            memberIds: [],
            sourceKeys: [],
          },
        ],
      }),
    );
  appointment(userId);
  assert.equal((await capability()).payload.leads, true);
  const limited = (await jsonRequest(projects, { token: memberToken })).payload;
  assert.equal(limited.manager, false);
  assert.deepEqual(
    limited.projects.map((p) => p.id),
    ["mine"],
  );
  for (const path of [url, "/api/users", "/api/organization", "/api/permission-risks"]) {
    assert.equal(
      (await jsonRequest(path, { token: memberToken })).response.status,
      path === "/api/users" ? 401 : 403,
    );
  }
  appointment("missing");
  assert.equal((await jsonRequest(projects, { token: memberToken })).response.status, 403);
  assert.equal(readFileSync(join(cacheDir, "users.json"), "utf8"), beforeRead);

  const report = await jsonRequest("/api/permission-risks", { token });
  assert.equal(report.response.status, 200);
  assert.ok(report.payload.items.some((i) => i.title.includes("空缺")));
  assert.equal(JSON.stringify(report.payload).includes("passwordHash"), false);
  assert.deepEqual((await jsonRequest("/api/permission-risks?brief=1", { token })).payload, { reminders: 0 });
  assert.equal(readFileSync(join(cacheDir, "users.json"), "utf8"), beforeRead);
  const vacancy = report.payload.items.find((i) => i.title.includes("空缺"));
  const record = (auth) =>
    jsonRequest("/api/permission-governance", {
      token: auth,
      method: "POST",
      body: { key: vacancy.key, version: vacancy.version, status: "待整改", note: "核对负责人" },
    });
  assert.equal((await record("")).response.status, 401);
  assert.equal((await record(memberToken)).response.status, 403);
  assert.equal((await record(token)).response.status, 200);
  assert.equal((await record(token)).response.status, 409);
  for (const view of ["audit", "assessment"]) {
    const path = "/api/permission-risks?view=" + view;
    assert.equal((await jsonRequest(path, { token: memberToken })).response.status, 403);
    const res = await jsonRequest(path, { token });
    assert.equal(res.response.status, 200);
    assert.ok(Array.isArray(res.payload.entries));
    if (view === "audit") assert.ok(res.payload.entries.some((e) => e.detail === "核对负责人"));
  }
  assert.equal(readFileSync(join(cacheDir, "users.json"), "utf8"), beforeRead);
  const assignedDelete = await jsonRequest(`/api/roles/${encodeURIComponent(roleId)}`, {
    token,
    method: "DELETE",
  });
  assert.equal(assignedDelete.response.status, 409);

  const reassigned = await jsonRequest(`/api/users/${encodeURIComponent(userId)}/role`, {
    token,
    method: "PATCH",
    body: { roleId: "role-direct" },
  });
  assert.equal(reassigned.response.status, 200);
  assert.equal(reassigned.payload.user.roleId, "role-direct");
  assert.equal(reassigned.payload.user.permissions.includes("product_view"), true);

  const deleted = await jsonRequest(`/api/roles/${encodeURIComponent(roleId)}`, { token, method: "DELETE" });
  assert.equal(deleted.response.status, 200);
  assert.equal(
    deleted.payload.roles.some((role) => role.id === roleId),
    false,
  );

  const protectedDelete = await jsonRequest("/api/roles/role-admin", { token, method: "DELETE" });
  assert.equal(protectedDelete.response.status, 400);

  const second = await jsonRequest("/api/users", { token, method: "POST", body: {
    username: "batch-second", password: "test1234", displayName: "第二位测试用户", roleId: "role-distributor",
    notificationTeamId: "team-first", dataScopes: { countries: ["中国"], skus: ["SCOPE-SKU"] },
  } });
  assert([201, 202].includes(second.response.status));
  const secondId = second.payload.user.id;
  const viewer = await jsonRequest("/api/login", { method: "POST", body: { username: "batch-second", password: "test1234" } });
  const path = "/api/users/batch-role";
  const body = { roleId: "role-distributor", users: [{ id: userId, expectedRoleId: "role-direct" }, { id: secondId, expectedRoleId: "role-distributor" }] };
  assert.equal((await jsonRequest(path, { method: "PATCH", body })).response.status, 401);
  assert.equal((await jsonRequest(path, { token: viewer.payload.token, method: "PATCH", body })).response.status, 403);
  const adminId = initial.payload.users.find(user => user.role === "admin").id;
  const invalid = await jsonRequest(path, { token, method: "PATCH", body: { ...body, users: [...body.users, { id: adminId, expectedRoleId: "role-admin" }] } });
  assert.equal(invalid.response.status, 409);
  assert.equal((await jsonRequest("/api/users", { token })).payload.users.find(user => user.id === userId).roleId, "role-direct");
  const needsWarehouse = await jsonRequest(path, { token, method: "PATCH", body: { ...body, roleId: "role-warehouse" } });
  assert.equal(needsWarehouse.response.status, 409);
  const sameRole = await jsonRequest(path, { token, method: "PATCH", body });
  assert.equal(sameRole.response.status, 200);
  assert.equal(sameRole.payload.updatedCount, 1);
  assert.equal(sameRole.payload.unchangedCount, 1);
  const repeatedBatch = await jsonRequest(path, { token, method: "PATCH", body });
  assert.equal(repeatedBatch.response.status, 200);
  assert.equal(repeatedBatch.payload.updatedCount, 0);
  const both = await jsonRequest(path, { token, method: "PATCH", body: { roleId: "role-direct", users: body.users.map(user => ({ ...user, expectedRoleId: "role-distributor" })) } });
  assert.equal(both.response.status, 200);
  assert.equal(both.payload.updatedCount, 2);
  const persistedUsers = JSON.parse(readFileSync(join(cacheDir, "users.json"), "utf8")).users;
  const savedSecond = persistedUsers.find(user => user.id === secondId);
  assert.equal(savedSecond.roleId, "role-direct");
  assert.deepEqual(savedSecond.dataScopes.skus, ["SCOPE-SKU"]);
  assert.equal(savedSecond.notificationTeamId, "team-first");
  assert.equal(persistedUsers.find(user => user.id === userId).roleId, "role-direct");
  const staleBatch = await jsonRequest(path, { token, method: "PATCH", body: { roleId: "role-admin", users: [{ id: secondId, expectedRoleId: "role-distributor" }] } });
  assert.equal(staleBatch.response.status, 409);
  const invalidTeam = await jsonRequest(`/api/users/${secondId}/notification-profile`, { token, method: "PATCH", body: { notificationTeamId: "team-retired" } });
  assert.equal(invalidTeam.response.status, 400);
  const currentTeam = await jsonRequest(`/api/users/${secondId}/notification-profile`, { token, method: "PATCH", body: { notificationTeamId: "team-first" } });
  assert.equal(currentTeam.response.status, 200);
  assert.equal(currentTeam.payload.user.notificationTeamId, "team-first");

  const base = "/api/distributor-applications";
  const denied = await jsonRequest(`${base}?view=archived`);
  assert.equal(denied.response.status, 401);
  const legacyArchive = await jsonRequest(`${base}?view=archived`, { token });
  assert.deepEqual(legacyArchive.payload.applications.map((application) => application.id), ["legacy-rejected"]);
  assert.equal(legacyArchive.payload.applications[0].updatedAt, "2026-10-02T00:00:00Z");

  const submitted = await jsonRequest(base, {
    method: "POST", body: { companyName: "分销申请测试", contactName: "测试联系人", phone: "13800000000", note: "原始备注" },
  });
  assert.equal(submitted.response.status, 201);
  const applicationId = submitted.payload.application.id;
  const change = `${base}/${applicationId}/status`;
  const activeBefore = await jsonRequest(base, { token });
  assert.deepEqual(activeBefore.payload.applications.map((application) => application.id), [applicationId]);
  const deniedMutation = await jsonRequest(change, { method: "PATCH", body: { status: "rejected" } });
  assert.equal(deniedMutation.response.status, 401);

  const rejected = await jsonRequest(change, { token, method: "PATCH", body: { status: "rejected", expectedStatus: "pending" } });
  assert.equal(rejected.response.status, 200);
  assert.equal(rejected.payload.application.status, "rejected");
  assert.equal(rejected.payload.applications.length, 0);
  assert.equal(rejected.payload.counts.archived, 2);
  const repeated = await jsonRequest(change, { token, method: "PATCH", body: { status: "rejected", expectedStatus: "pending" } });
  assert.equal(repeated.payload.application.updatedAt, rejected.payload.application.updatedAt);
  const stored = JSON.parse(readFileSync(applicationCache, "utf8"));
  const storedApplication = stored.applications.find((application) => application.id === applicationId);
  assert.equal(storedApplication.status, "rejected");
  assert.equal(storedApplication.note, "原始备注");
  const archived = await jsonRequest(`${base}?view=archived`, { token });
  assert.equal(archived.payload.applications[0].id, applicationId);
  const attemptedApproval = await jsonRequest(change, { token, method: "PATCH", body: { status: "approved" } });
  assert.equal(attemptedApproval.response.status, 409);

  const restoredApplication = await jsonRequest(`${change}?view=archived`, { token, method: "PATCH", body: { status: "pending", expectedStatus: "rejected" } });
  assert.equal(restoredApplication.response.status, 200);
  assert.equal(restoredApplication.payload.counts.pending, 1);
  assert.deepEqual(restoredApplication.payload.applications.map((application) => application.id), ["legacy-rejected"]);
  const stale = await jsonRequest(change, { token, method: "PATCH", body: { status: "contacted", expectedStatus: "rejected" } });
  assert.equal(stale.response.status, 409);
  const activeAgain = await jsonRequest(base, { token });
  assert.equal(activeAgain.payload.applications[0].id, applicationId);

  console.log("user roles and distributor application API tests passed");
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
