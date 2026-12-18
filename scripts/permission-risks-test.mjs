import assert from "node:assert/strict";
import { permissionRisks } from "../server/permission-risks.js";
import { createDefaultRoles, createUserRole } from "../server/user-roles.js";
const now = Date.parse("2030-04-01T00:00:00Z");
const date = (d) => new Date(now + 86400000 * d).toISOString();
const roles = createDefaultRoles();
const role = createUserRole(roles, {
  type: "direct",
  name: "运营",
  permissions: ["performance_analysis", "performance_revenue"],
});
roles.push(role);
const users = ["lead", "old", "disabled", "member", "guest"].map((id) => ({
  id,
  roleId: role.id,
  username: id,
  displayName: id + "昵称",
  role: "direct",
  status: id === "disabled" ? "disabled" : "active",
  passwordHash: "private-hash",
}));
const org = {
  nodes: [
    {
      id: "a",
      name: "甲组",
      leaderId: "lead",
      kind: "project",
      status: "active",
      memberIds: ["lead", "member", "disabled"],
      sourceKeys: ["shop:A"],
    },
    {
      id: "b",
      name: "乙组",
      leaderId: "missing",
      kind: "project",
      status: "vacant",
      memberIds: [],
      sourceKeys: [],
    },
  ],
};
const settings = {
  projectGroups: ["A"],
  projectGroupTeams: [{ name: "A", leaderIds: ["old"], memberIds: ["guest"], inheritUnassignedShops: true }],
  shopAssignments: {
    s1: { projectGroup: "A", ownerId: "guest", viewerIds: ["disabled"] },
    s2: { projectGroup: "A", ownerName: "member昵称" },
    s3: { projectGroup: "A", ownerId: "lead" },
    s4: { projectGroup: "A" },
    s5: { projectGroup: "A", viewerNames: ["MEMBER昵称"] },
  },
};
const base = {
  id: "p",
  actor: "lead",
  member: "小王",
  userId: "member",
  projectName: "甲组",
  roleName: "运营",
  number: 1,
  status: "试算中",
  actions: ["view", "cost"],
  keys: ["s1"],
  rows: [],
  at: date(-31),
  expiresAt: date(7),
};
const row = { key: "s1", existing: ["view", "profit"], planned: ["view", "edit"], blocked: ["cost"] };
const plans = [
  { ...base, rows: [row] },
  { ...base, id: "q", status: "待审批", canReview: true, rows: [row] },
  { ...base, id: "r", status: "待审批", canReview: false },
  { ...base, id: "s", expiresAt: date(10) },
  { ...base, id: "t", expiresAt: date(10), reviewedAt: date(-2) },
  { ...base, id: "v", status: "模板待复核" },
  ...["已撤销", "已到期", "已驳回", "已撤回"].map((status) => ({ ...base, id: "ended", status })),
];
const ctx = { now, cache: { roles, users }, settings, org, plans, daily: () => ({ view: true }) };
const before = JSON.stringify(ctx);
const result = permissionRisks(ctx);
const { items } = result;
assert.equal(result.reminders, 3);
assert.deepEqual(permissionRisks({ ...ctx, brief: true, plans: plans.map(({ rows, ...p }) => p) }), {
  reminders: 3,
});
assert.deepEqual(
  items.filter((i) => i.kind === "审批").map((i) => i.planId),
  ["q"],
);
assert.deepEqual(
  items.filter((i) => i.kind === "到期").map((i) => i.planId),
  ["p", "s"],
);
assert.equal(items.filter((i) => i.kind === "差异").length, 2);
assert.match(items.find((i) => i.kind === "差异").detail, /拟新增 编辑日报。未覆盖 利润/);
assert.ok(items.some((i) => i.title.includes("重复覆盖")));
assert.ok(items.some((i) => i.title.includes("个人禁止")));
assert.ok(items.some((i) => i.title === "模板待复核"));
assert.ok(!items.some((i) => i.planId === "ended"));
assert.ok(items.some((i) => i.title.includes("空缺")));
for (const [userId, part] of [
  ["old", "原团队负责人"],
  ["guest", "无对应项目"],
  ["member", "姓名"],
  ["disabled", "保留店铺"],
])
  assert.ok(
    items.some((i) => i.userId === userId && i.title.includes(part)),
    part,
  );
assert.ok(!items.some((i) => i.userId === "lead"));
assert.ok(!JSON.stringify(result).includes("private-hash"));
assert.equal(JSON.stringify(ctx), before);
assert.ok(items.some((i) => i.userId === "guest" && i.keys.includes("s4") && i.detail.includes("团队继承")));
assert.ok(items.some((i) => i.userId === "member" && i.keys.includes("s5") && i.detail.includes("姓名")));
assert.ok(!items.some((i) => i.userId === "guest" && i.keys.includes("s3")));
console.log("permission risk tests passed");
