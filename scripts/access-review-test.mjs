import assert from "node:assert/strict";
import { previewRole, checkReviewedRole, inspectAccess } from "../server/access-review.js";
import { createDefaultRoles, createUserRole } from "../server/user-roles.js";
import { publicUser } from "../server/user-auth.js";

const roles = createDefaultRoles();
const role = createUserRole(roles, { name: "复核", type: "direct", permissions: ["dashboard"] });
roles.push(role);
const base = { role: "direct", roleId: role.id, displayName: "同名", status: "active" };
const users = [
  { ...base, id: "a", username: "first", permissionOverrides: { deny: ["movement"], allow: [] } },
  { ...base, id: "b", username: "second", permissionOverrides: { allow: ["dashboard"], deny: [] } },
  { ...base, id: "c", username: "former", status: "disabled" },
];
const cache = { roles, users };
const saved = JSON.stringify(cache);
const input = { baseUpdatedAt: role.updatedAt, permissions: ["movement", "users"] };
const preview = previewRole(cache, role.id, input);
assert.deepEqual(preview.added, ["movement"]);
assert.deepEqual(preview.members[0].added, []);
assert.deepEqual(preview.members[1].removed, []);
assert.equal(preview.members[2].status, "disabled");
const checked = { ...input, reviewToken: preview.reviewToken };
checkReviewedRole(cache, role.id, checked);
assert.equal(JSON.stringify(cache), saved);
assert.throws(() => checkReviewedRole({ ...cache, users: users.slice(1) }, role.id, checked), { statusCode: 409 });
assert.throws(
  () =>
    checkReviewedRole(
      { ...cache, users: users.map((u) => ({ ...u, dataScopes: { countries: ["PH"] } })) },
      role.id,
      checked,
    ),
  { statusCode: 409 },
);
const create = { type: "direct", name: "协作人", permissions: ["movement"] };
const next = previewRole(cache, "", create);
checkReviewedRole(cache, "", { ...create, reviewToken: next.reviewToken });
assert.equal(next.members.length, 0);
const settings = {
  shopAssignments: {
    A: { ownerId: "a" },
    B: { viewerIds: ["b"] },
    C: { projectGroup: "项目组" },
    D: { ownerName: "同名" },
  },
  projectGroupTeams: [{ name: "项目组", leaderIds: ["a"] }],
};
const result = inspectAccess(publicUser(users[0], roles), settings, {});
assert.deepEqual(
  result.shops.map((s) => s.matches),
  [true, false, true, true],
);
assert.match(result.shops.at(-1).reason, /姓名/);
assert.equal(JSON.stringify(cache), saved);
console.log("access review passed");
