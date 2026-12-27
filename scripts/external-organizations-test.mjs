import assert from "node:assert/strict";
import { mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

import { externalOrganizations } from "../server/external-organizations.js";
import { jdyUserRecordData } from "../server/user-auth.js";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";

const { cacheDir, baseUrl, admin, password, call, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
const file = (name) => join(cacheDir, name + ".json");
const api = "/api/external-organizations";
const login = (username, status = 200) => call("", "/api/login", "POST", { username, password }, status);
const me = async (token) => (await call(token, "/api/me")).user;
const draft = {
  name: "海港分销",
  kind: "分销商",
  role: "distributor",
  owner: "",
  contact: "示例联系人",
  note: "测试",
  start: "",
  end: "",
  members: [],
  countries: ["印尼"],
  warehouseIds: [],
  skus: ["A"],
  denied: ["distribution_price"],
};
try {
  assert.ok(
    !JSON.stringify(jdyUserRecordData({ id: "x", username: "internal", role: "direct" }, password)).includes(
      password,
    ),
  );
  const w = [
    { id: "wh1", country: "印尼", name: "雅加达仓" },
    { id: "wh2", country: "越南", name: "河内仓" },
  ];
  writeFileSync(file("warehouse-connections"), JSON.stringify(w));
  writeFileSync(
    file("orders-sync"),
    JSON.stringify({
      orders: [
        {
          shopName: "雅加达示例店",
          platform: "TikTok",
          country: "印尼",
          warehouseId: "wh1",
          projectGroup: "东南亚组",
        },
      ],
      results: [],
    }),
  );
  startServer();
  await waitForServer();
  const reviewer = (
    await call(admin, "/api/users", "POST", { role: "admin", username: "reviewer", password }, 201)
  ).user;
  const token = (await login("reviewer")).token;
  const create = async (username, role = "distributor") => {
    const result = await call(
      admin,
      "/api/users",
      "POST",
      {
        role,
        username,
        password,
        displayName: username,
        dataScopes: role === "warehouse" ? { warehouseIds: ["wh1"] } : {},
      },
      201,
    );
    assert.equal(result.warning, "");
    assert.equal(result.user.jdySyncedAt, "");
    return { ...result.user, token: (await login(username)).token };
  };
  const a = await create("leadpartner"),
    b = await create("memberpartner"),
    other = await create("otherpartner"),
    warehouse = await create("warehouseone", "warehouse");
  draft.owner = reviewer.id;
  draft.leader = a.id;
  draft.members = [a.id, b.id];
  const baseline = readFileSync(file("users"), "utf8");
  const original = await me(a.token);
  assert.ok(original.permissions.includes("distribution_price"));
  let data = await call(admin, api);
  assert.equal(data.orgs.length, 0);
  const post = async (who, action, extra = {}, status = 200) => {
    const next = await call(
      who,
      api,
      "POST",
      { action, id: data.orgs[0]?.id, reason: "验收", revision: data.revision, ...extra },
      status,
    );
    if (status === 200) data = await call(admin, api);
    return next;
  };
  await post(admin, "save", { draft: { ...draft, members: [reviewer.id] } }, 400);
  await post(admin, "save", { draft });
  const id = data.orgs[0].id;
  assert.equal(readFileSync(file("users"), "utf8"), baseline);
  assert.equal((await me(a.token)).externalOrg.leader, true);
  assert.ok(!(await me(a.token)).permissions.includes("distribution_price"));
  assert.deepEqual((await me(a.token)).dataScopes.skus, ["A"]);
  assert.deepEqual(await me(other.token), await me((await login("otherpartner")).token));
  await call(b.token, api, "GET", undefined, 403);
  const own = await call(a.token, api);
  assert.equal(own.people.length, 2);
  assert.equal(own.people[0].lastLogin, undefined);
  assert.ok(!JSON.stringify(own).includes("示例联系人"));
  await post(admin, "save", { draft, revision: 0 }, 409);
  await post(admin, "save", { id: "", draft: { ...draft, name: "另一家" } }, 409);
  await post(a.token, "freezeMember", { member: other.id }, 400);
  await post(a.token, "suspend", {}, 403);
  await post(a.token, "freezeMember", { member: b.id });
  await login(b.username, 401);
  assert.equal((await me(b.token)).role, "guest");
  await post(a.token, "unfreezeMember", { member: b.id }, 403);
  await post(admin, "unfreezeMember", { member: b.id });
  assert.equal((await me(b.token)).role, "guest");
  const fresh = (await login(b.username)).token;
  await call(admin, "/api/users/" + a.id, "DELETE", undefined, 409);
  await call(admin, "/api/users/" + a.id + "/role", "PATCH", { roleId: "role-direct" }, 409);
  await call(admin, "/api/users/" + b.id + "/status", "PATCH", { status: "disabled" }, 200);
  await post(admin, "suspend");
  await login(a.username, 401);
  assert.equal((await me(a.token)).role, "guest");
  assert.equal((await me(other.token)).role, "distributor");
  await post(admin, "save", { draft }, 409);
  await post(admin, "request", { end: "2099-01-01" });
  await post(admin, "approve", {}, 403);
  await call("", "/api/login", "POST", { code: admin }, 401);
  const alias = (await call("", "/api/login", "POST", {
    username: "test-admin", password: "synthetic-admin-test-password",
  })).token;
  await post(alias, "approve", {}, 403);
  assert.match((await call(admin, "/api/users")).users.find((u) => u.id === a.id).partnerStatus, /已冻结/);
  await post(token, "approve");
  assert.equal((await me(a.token)).role, "guest");
  assert.equal((await me(fresh)).role, "guest");
  await login(b.username, 401);
  const lead = (await login(a.username)).token;
  const whDraft = {
    ...draft,
    role: "warehouse",
    kind: "仓储服务商",
    name: "印尼仓储",
    leader: warehouse.id,
    members: [warehouse.id],
    skus: [],
    denied: [],
    countries: [],
    warehouseIds: ["wh2"],
  };
  await post(admin, "save", { id: "", draft: whDraft }, 400);
  await post(admin, "save", { id: "", draft: { ...whDraft, warehouseIds: ["wh1"] } });
  await post(lead, "suspend", {}, 403);
  await post(admin, "suspend");
  await login(warehouse.username, 401);
  await post(admin, "request", { end: "2099-06-01" });
  await post(token, "reject");
  await login(warehouse.username, 401);
  assert.equal((await me(lead)).role, "distributor");
  if (process.argv.includes("--ui")) {
    const browser = spawn(process.platform === "win32" ? "python" : "python3", ["scripts/external-organizations-ui.py"], {
      stdio: ["pipe", "inherit", "inherit"],
    });
    browser.stdin.end(JSON.stringify({ baseUrl, token, lead }));
    await new Promise((resolve, reject) => {
      browser.once("error", reject);
      browser.once("exit", (code) => (code ? reject(new Error("UI failed")) : resolve()));
    });
  }
  const sub = join(cacheDir, "time");
  mkdirSync(sub);
  let time = Date.parse("2027-04-01T15:59:59Z");
  const orgs = externalOrganizations(sub, () => time);
  const actor = { role: "admin", user: reviewer };
  const members = [a, b, other, reviewer];
  const snapshot = orgs.run(actor, members, w, {
    action: "save",
    draft: { ...draft, end: "2027-04-01" },
    revision: 0,
    reason: "到期测试",
  });
  assert.equal(snapshot.orgs[0].days, 0);
  assert.ok(orgs.access(a));
  time += 1000;
  assert.equal(orgs.access(a), null);
  assert.ok(orgs.access(other));
  assert.equal(externalOrganizations(sub, () => time).access(a), null);
  writeFileSync(join(sub, "external-organizations.json"), "{");
  const damaged = externalOrganizations(sub);
  assert.equal(damaged.access(a), null);
  assert.ok(damaged.access(reviewer));
  assert.throws(() => damaged.run(actor, members, w), { statusCode: 503 });
  console.log(
    "External organizations: accounts, limits, isolation, expiry, freeze, recovery and JDY checks passed",
  );
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
