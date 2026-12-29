import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { spawnSync } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
const { admin, password, cacheDir, baseUrl, call, account, startServer, waitForServer, stopServer } =
  isolatedPermissionServer();
try {
  writeFileSync(
    cacheDir + "/warehouse-connections.json",
    JSON.stringify([{ id: "wh1", country: "印尼", name: "雅加达仓" }]),
  );
  startServer();
  await waitForServer();
  const tokens = {};
  for (const role of ["admin", "warehouse", "direct", "distributor"]) {
    const username = "demo" + role;
    await call(
      admin,
      "/api/users",
      "POST",
      {
        username,
        password,
        role,
        displayName: { admin: "管理测试", warehouse: "仓库测试", direct: "运营测试", distributor: "分销测试" }[
          role
        ],
        dataScopes: role === "warehouse" ? { warehouseIds: ["wh1"] } : {},
      },
      201,
    );
    tokens[role] = (await call("", "/api/login", "POST", { username, password })).token;
  }
  tokens.onlyAfter = (await account("opsafter", ["after_sales_report"])).token;
  tokens.onlyTicket = (await account("opsticket", ["warehouse_ticket_report"])).token;
  tokens.sales = (
    await account("opsdaily", ["performance_analysis", "performance_revenue", "product_view", "order_analysis"])
  ).token;
  assert.deepEqual(await call(tokens.admin, "/api/external-organizations/reminders"), {
    ok: true,
    pending: 0,
    soon: 0,
  });
  for (const k of ["direct", "distributor", "warehouse"])
    await call(tokens[k], "/api/external-organizations/reminders", "GET", undefined, 403);
  const counts = "/api/stockup/collaboration/";
  assert.deepEqual(await call(tokens.warehouse, counts + "shipments?status=shipped&mode=workbench-counts"), {
    ok: true,
    total: 0,
  });
  assert.deepEqual((await call(tokens.warehouse, counts + "requests?mode=workbench-counts")).items, []);
  assert.equal((await call(tokens.warehouse, "/api/after-sales?mode=workbench-counts")).tickets, undefined);
  await call(tokens.distributor, counts + "shipments?mode=workbench-counts", "GET", undefined, 403);
  const suite = ["catalog", "logistics", "supply", "analysis", "reports", "modules"].find(name => process.argv.includes("--" + name));
  const script = suite === "reports" ? "report" : suite || "launchpad";
  if (suite === "logistics") {
    tokens.costReader = (await account("costreader", ["stockup_cost_report_view"])).token;
    for (const path of ["reports/monthly-cost?month=2026-12", "reports/monthly-cost-periods?lifecycle=active"]) {
      await call(tokens.costReader, counts + path);
      for (const name of ["sales", "warehouse", "distributor"]) await call(tokens[name], counts + path, "GET", undefined, 403);
    }
    for (const action of ["archive", "activate", "delete", "restore"]) {
      await call(tokens.costReader, counts + "reports/monthly-cost-periods/2026-12/" + action, "POST", {}, 403);
    }
  }
  const ui = spawnSync(process.platform === "win32" ? "python" : "python3", [`scripts/${script}-ui.py`], {
    input: JSON.stringify({ baseUrl, tokens, password }),
    stdio: ["pipe", "inherit", "inherit"],
  });
  assert.equal(ui.status, 0);
} finally {
  await stopServer();
  rmSync(cacheDir, { recursive: true, force: true });
}
