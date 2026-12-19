import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { projectPermissions } from "../server/project-permissions.js";
import { createDefaultRoles, createUserRole } from "../server/user-roles.js";
import { hasPermission } from "../server/access-control.js";
const cacheDir = mkdtempSync(join(tmpdir(), "project-plans-"));
try {
  const roles = createDefaultRoles();
  const role = createUserRole(roles, {
    type: "direct",
    name: "运营",
    permissions: ["performance_analysis", "performance_revenue", "performance_profit"],
  });
  roles.push(role);
  const user = {
    id: "u1",
    username: "lin",
    displayName: "小林",
    role: "direct",
    roleId: role.id,
    status: "active",
    permissionOverrides: { deny: ["performance_profit"], allow: ["performance_cost"] },
  };
  const cache = {
    roles,
    users: [user, { ...user, id: "u2", status: "disabled" }, { ...user, id: "u3", role: "warehouse" }],
  };
  const org = {
    nodes: ["A", "B"].map((id) => ({
      id,
      kind: "project",
      updatedAt: "v1",
      status: "active",
      memberIds: ["u1", "u2", "u3"],
      sourceKeys: ["shop:" + id],
      name: id,
    })),
  };
  const settings = {
    shopAssignments: { a: { projectGroup: "A", ownerId: "u1" }, b: { projectGroup: "B", ownerId: "u4" } },
  };
  const daily = (auth) => ({
    view: hasPermission(auth, "performance_revenue"),
    edit: hasPermission(auth, "performance_revenue"),
    profit: hasPermission(auth, "performance_profit"),
    cost: hasPermission(auth, "performance_cost"),
  });
  let now = Date.now();
  const run = (command) =>
    projectPermissions({
      cacheDir,
      cache,
      org,
      settings,
      daily,
      actor: "manager",
      actorId: "manager",
      manager: true,
      now,
      command,
    });
  const baseline = JSON.stringify({ cache, org, settings });
  const draft = {
    revision: run().revision,
    action: "preview",
    projectId: "A",
    keys: ["a"],
    userId: "u1",
    roleId: role.id,
    reason: "调整",
    expiresAt: new Date(now + 60000).toISOString(),
    actions: ["view", "edit"],
  };
  const as = (actorId, manager, command) =>
    projectPermissions({
      cacheDir,
      cache,
      org,
      settings,
      daily,
      actor: actorId,
      actorId,
      manager,
      now,
      command,
    });
  const decide = (id, actorId = "reviewer", action = "approve", manager = true) =>
    as(actorId, manager, { action, id, reason: "核对", revision: as(actorId, manager).revision });
  const save = (d) => {
    const pending = run({ ...d, action: "save", token: run(d).token });
    assert.equal(pending.plans[0].status, "待审批");
    const id = pending.plans[0].id;
    assert.throws(() => decide(id, "manager"), { statusCode: 403 });
    assert.throws(() => decide(id, d.userId), { statusCode: 403 });
    decide(id);
    assert.throws(() => decide(id), { statusCode: 403 });
    return run();
  };
  assert.throws(() => run({ ...draft, keys: ["b"] }));
  for (const id of ["u2", "u3", "missing"]) assert.throws(() => run({ ...draft, userId: id }));
  const blocked = { ...draft, actions: ["view", "profit", "cost"] };
  assert.deepEqual(run(blocked).rows[0].blocked, ["profit", "cost"]);
  assert.throws(() => save(blocked));
  assert.throws(() => run({ ...draft, action: "save", token: "fake" }));
  const a = save(draft);
  assert.equal(a.plans.length, 1);
  assert.throws(() => run(draft), { statusCode: 409 });
  assert.throws(() => run({ ...draft, revision: a.revision }), { statusCode: 409 });
  const b = save({ ...draft, revision: a.revision, projectId: "B", keys: ["b"], actions: ["view"] });
  assert.deepEqual(b.plans[0].rows[0].planned, ["view"]);
  assert.deepEqual(b.plans[0].rows[0].existing, []);
  assert.deepEqual(b.plans[1].rows[0].planned, ["view", "edit"]);
  assert.equal(JSON.stringify({ cache, org, settings }), baseline);
  const revoke = run({ action: "revoke", id: b.plans[1].id, reason: "复核", revision: b.revision });
  assert.equal(revoke.plans[1].status, "已撤销");
  user.status = "disabled";
  assert.equal(run().plans[0].status, "任职失效");
  user.status = "active";
  org.nodes[1].updatedAt = "v2";
  assert.equal(run().plans[0].status, "项目待复核");
  org.nodes[1].updatedAt = "v1";
  role.updatedAt = "v2";
  assert.equal(run().plans[0].status, "模板待复核");
  now += 61000;
  assert.equal(run().plans[0].status, "已到期");
  const lead = { ...user, id: "lead", username: "lead" };
  cache.users.push(lead);
  org.nodes[0].leaderId = lead.id;
  org.nodes[0].memberIds.push(lead.id);
  const request = (command) => as(lead.id, false, command);
  const submit = (actions = ["view", "edit"]) => {
    const d = {
      ...draft,
      actions,
      expiresAt: new Date(now + 90000).toISOString(),
      revision: request().revision,
    };
    assert.throws(() => request({ ...d, projectId: "B", keys: ["b"] }));
    assert.throws(() => request({ ...d, userId: "lead" }));
    assert.throws(() => request({ ...d, keys: ["b"] }));
    const preview = request(d);
    assert.deepEqual(preview.rows, []);
    return request({ ...d, action: "save", token: preview.token, decision: "approved", manager: true })
      .plans[0];
  };
  assert.throws(() => as("u1", false), { statusCode: 403 });
  assert.deepEqual(
    request().projects.map((p) => p.id),
    ["A"],
  );
  assert.deepEqual(request().plans, []);
  const first = submit();
  assert.equal(first.status, "待审批");
  assert.throws(() => decide(first.id, "lead", "approve", false), { statusCode: 403 });
  assert.throws(() => decide(b.plans[0].id, "lead", "revoke", false), { statusCode: 403 });
  assert.equal(decide(first.id, "lead", "revoke", false).plans[0].status, "已撤回");
  assert.throws(() => decide(first.id));
  const invalid = submit(["view", "profit"]);
  assert.throws(() => decide(invalid.id), /限制/);
  assert.equal(decide(invalid.id, "reviewer", "reject").plans[0].status, "已驳回");
  const second = submit();
  const stale = run().revision;
  org.nodes[0].leaderId = "u1";
  assert.throws(() => request(), { statusCode: 403 });
  assert.throws(() => decide(second.id));
  org.nodes[0].leaderId = lead.id;
  user.permissionOverrides.deny.push("performance_revenue");
  assert.throws(() => run({ action: "approve", id: second.id, reason: "核对", revision: stale }), {
    statusCode: 409,
  });
  assert.throws(() => decide(second.id), /限制/);
  user.permissionOverrides.deny.pop();
  now += 91000;
  assert.throws(() => decide(second.id));
  const third = submit();
  const passed = decide(third.id);
  assert.equal(passed.plans[0].status, "试算中");
  assert.equal(passed.plans[0].reviewedBy, "reviewer");
  assert.deepEqual(request().plans[0].rows, []);
  assert.throws(() => decide(third.id, "lead", "revoke", false));
  const path = join(cacheDir, "project-permission-plans.json");
  const legacy = JSON.parse(readFileSync(path, "utf8"))[0];
  for (const key of [
    "decision",
    "reviewedAt",
    "reviewedBy",
    "reviewerId",
    "reviewReason",
    "actorId",
    "leaderRequest",
  ])
    delete legacy[key];
  writeFileSync(path, JSON.stringify([legacy]));
  assert.equal(run().plans[0].status, "试算中");
  assert.equal(run().plans[0].canReview, false);
  assert.deepEqual(request().plans, []);
  assert.equal(readFileSync(path, "utf8"), JSON.stringify([legacy]));
  console.log("project permissions tests passed");
} finally {
  rmSync(cacheDir, { recursive: true, force: true });
}
