import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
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
    projectPermissions({ cacheDir, cache, org, settings, daily, actor: "manager", now, command });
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
  const save = (d) => run({ ...d, action: "save", token: run(d).token });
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
  console.log("project permissions tests passed");
} finally {
  rmSync(cacheDir, { recursive: true, force: true });
}
