import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { governance, permissionChanges } from "../server/permission-governance.js";
import { createDefaultRoles, createUserRole } from "../server/user-roles.js";
const cacheDir = mkdtempSync(join(tmpdir(), "governance-"));
try {
  const roles = createDefaultRoles();
  const role = createUserRole(roles, {
    name: "专员",
    type: "direct",
    permissions: ["performance_analysis", "performance_revenue"],
  });
  roles.push(role);
  const users = ["lin", "wu"].map((id) => ({
    id,
    username: id,
    role: "direct",
    roleId: role.id,
    status: "active",
    passwordHash: "private-value",
  }));
  const now = Date.parse("2030-03-01T00:00:00Z");
  const date = (n) => new Date(now + 86400000 * n).toISOString();
  const node = {
    id: "a",
    name: "甲",
    kind: "project",
    memberIds: ["wu"],
    leaderId: "wu",
    leaderName: "吴",
    status: "active",
    sourceKeys: ["shop:A"],
    updatedAt: date(-1),
  };
  const history = [
    {
      action: "离职交接",
      actor: "admin",
      nodeId: "a",
      at: date(-1),
      current: node,
      previous: { ...node, leaderId: "lin", leaderName: "林", memberIds: ["lin", "wu"] },
    },
  ];
  const settings = {
    shopAssignments: { a: { projectGroup: "A", ownerId: "lin" }, b: { ownerId: "wu" }, c: { ownerId: "wu" } },
  };
  const plan = {
    id: "p",
    projectName: "甲",
    userId: "wu",
    actorId: "applicant",
    actor: "applicant",
    member: "吴",
    status: "试算中",
    keys: ["b"],
    actions: ["view", "cost"],
    reviewedAt: date(-31),
    at: date(-32),
    expiresAt: date(65),
    rows: [{ key: "b", existing: ["view"], planned: ["view", "cost"], blocked: [] }],
  };
  const ctx = {
    cacheDir,
    cache: { roles, users },
    actor: { id: "manager", username: "治理员" },
    now,
    plans: [plan],
    daily: () => ({ view: true }),
    org: { nodes: [node], history },
    settings,
  };
  const before = JSON.stringify(ctx);
  const read = (patch = {}) => governance({ ...ctx, ...patch });
  const find = (kind, patch) => read(patch).items.find((i) => i.kind === kind);
  const save = (item, status, patch = {}, extra = {}) =>
    read({
      ...extra,
      command: { key: item.key, version: item.version, status, note: "核实", actor: "fake", ...patch },
    });
  const handover = find("交接");
  assert.equal(handover.title, "离职交接");
  assert.deepEqual(readdirSync(cacheDir), []);
  assert.throws(() => save(handover, "交接完成"));
  save(handover, "交接完成", { checked: handover.checks });
  assert.equal(find("交接").status, "交接完成");
  assert.throws(() => save(handover, "待整改"), { statusCode: 409 });
  const review = find("到期");
  assert.throws(() => save(review, "已复核", { note: " " }));
  for (const id of ["applicant", "wu"])
    assert.throws(() => save(review, "已复核", {}, { actor: { id } }), { statusCode: 403 });
  save(review, "已复核");
  assert.equal(read().reminders, 0);
  assert.equal(read({ brief: true }).reminders, 0);
  assert.equal(read({ brief: true, now: now + 30 * 86400000 }).reminders, 1);
  assert.equal(find("到期", { now: now + 30 * 86400000 }).status, "待复核");
  assert.equal(find("到期", { now: now + 60 * 86400000 }).status, undefined);
  const item = find("范围");
  save(item, "待整改");
  save(find("范围"), "合理授权");
  assert.equal(find("范围").status, "合理授权");
  const audit = read({
    view: "audit",
    logs: [{ targetType: "user", action: "登录系统", details: { password: "hide" } }],
  });
  assert.equal(audit.entries.filter((e) => e.source === "治理" && e.actor === "治理员").length, 4);
  assert.doesNotMatch(JSON.stringify(audit), /private-value|fake|hide/);
  const summary = read({ view: "assessment" });
  assert.equal(summary.compared, 3);
  assert.equal(summary.entries.filter((i) => i.action === "无试算覆盖").length, 2);
  assert.equal(summary.entries.filter((i) => i.action === "拟新增").length, 1);
  assert.match(
    permissionChanges({ permissions: ["dashboard"] }, { permissions: [], dataScopes: { countries: ["CN"] } }),
    /移除.*国家新增 CN/,
  );
  assert.equal(JSON.stringify(ctx), before);
  users[0].dataScopes = { countries: ["TH"] };
  assert.equal(find("范围").status, undefined);
  assert.deepEqual(readdirSync(cacheDir), ["permission-governance.json"]);
  const path = join(cacheDir, "permission-governance.json");
  writeFileSync(path, "invalid");
  assert.throws(() => read(), { statusCode: 500 });
  assert.equal(readFileSync(path, "utf8"), "invalid");
  console.log("permission governance passed");
} finally {
  rmSync(cacheDir, { recursive: true, force: true });
}
