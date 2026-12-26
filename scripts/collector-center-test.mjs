import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCollectorCenter, normalizeSchedule } from "../server/collector-center.js";
import { assess } from "../server/collector-watch.js";

let clock = Date.parse("2026-11-09T06:00:00Z");
const dir = mkdtempSync(join(tmpdir(), "collector-center-"));
const file = join(dir, "collector-center.json");
const center = createCollectorCenter({ filePath: file, now: () => clock, saveDelayMs: 1 });

assert.deepEqual(normalizeSchedule({ enabled: true, times: ["9:30", "21:00", "25:00", "09:30"], lookbackDays: 99 }), { enabled: true, times: ["09:30", "21:00"], lookbackDays: 31 });

// 配对：令牌只存哈希，节点可认证
const { node, token } = center.pairNode({ name: "云电脑-Shopee-1", hostname: "CLOUD-01", platforms: ["Shopee"], version: "0.3.0", pairedBy: "管理员" });
assert.match(token, /^tzcn_[0-9a-f]{48}$/);
assert.ok(!readFileSync(file, "utf8").includes(token), "令牌明文不能落盘");
assert.equal(center.authenticate(token)?.id, node.id);
assert.equal(center.authenticate("tzcn_wrong"), null);
assert.equal(center.listNodes()[0].online, false);

// 心跳：首次用节点本地计划初始化；之后以中台为准
let beat = center.heartbeat(node.id, {
  version: "0.3.0",
  running: false,
  health: { ziniaoCli: true },
  localSchedule: { enabled: true, times: ["08:00"], lookbackDays: 2 },
  stores: [
    { storeId: "1", storeName: "店A", platform: "Shopee", site: "ID", enabled: true, matched: true, shopName: "A" },
    { storeId: "2", storeName: "店B", platform: "Shopee", site: "MY", enabled: true, matched: false },
  ],
});
assert.deepEqual(beat.schedule, { enabled: true, times: ["08:00"], lookbackDays: 2 });
assert.deepEqual(beat.commands, []);
let listed = center.listNodes()[0];
assert.equal(listed.online, true);
assert.equal(listed.enabledStoreCount, 2);
assert.equal(listed.unmatchedStoreCount, 1);

center.updateNode(node.id, { schedule: { enabled: true, times: ["09:30", "21:30"], lookbackDays: 3 } });
beat = center.heartbeat(node.id, { localSchedule: { enabled: false, times: ["07:00"] } });
assert.deepEqual(beat.schedule.times, ["09:30", "21:30"], "中台改过计划后，不再被节点本地计划覆盖");

// 立即采集：命令只下发一次
const command = center.createCommand(node.id, { type: "collect", dates: ["2026-11-07", "2026-11-08", "bad"], createdBy: "管理员" });
assert.deepEqual(command.dates, ["2026-11-07", "2026-11-08"]);
beat = center.heartbeat(node.id, {});
assert.equal(beat.commands.length, 1);
assert.equal(beat.commands[0].id, command.id);
assert.equal(center.heartbeat(node.id, {}).commands.length, 0);

// 运行记录：关联命令、可重试失败店铺
center.recordRun(node.id, { id: "run_1", commandId: command.id, status: "running", startedAt: "2026-11-09T06:01:00Z", dates: ["2026-11-07", "2026-11-08"] });
assert.equal(center.getNode(node.id).commands[0].status, "running");
center.recordRun(node.id, {
  id: "run_1",
  commandId: command.id,
  status: "partial",
  trigger: "command",
  startedAt: "2026-11-09T06:01:00Z",
  finishedAt: "2026-11-09T06:05:00Z",
  dates: ["2026-11-07", "2026-11-08"],
  rowCount: 2,
  stores: [
    { storeId: "1", storeName: "店A", status: "ok", rowCount: 2 },
    { storeId: "2", storeName: "店B", status: "failed", message: "未登录" },
  ],
  upload: { ok: true, written: 2, rowCount: 2, shopCount: 1 },
});
assert.equal(center.getRuns(node.id).length, 1);
assert.equal(center.getNode(node.id).commands[0].status, "done");
assert.equal(center.listNodes()[0].lastRun.failedStores, 1);
const retry = center.retryRun(node.id, "run_1", { createdBy: "管理员" });
assert.deepEqual(retry.storeIds, ["2"]);
assert.deepEqual(retry.dates, ["2026-11-07", "2026-11-08"]);
assert.equal(retry.fromRunId, "run_1");

for (const inputs of [
  { storeIds: ["1", "2"], dates: ["2026-11-08"] },
  { storeIds: ["1"], dates: ["bad"] },
  { storeIds: ["1"], dates: ["2026-11-08"], mode: "preview" },
]) {
  assert.throws(() => center.createCommand(node.id, { ...inputs, refresh: true }), /一家店铺及日期/);
}
const refresh = center.createCommand(node.id, { refresh: true, storeIds: ["1"], dates: ["2026-11-08"] });
assert.equal(center.heartbeat(node.id, {}).commands.find(item => item.id === refresh.id)?.refresh, true);
center.ackCommand(node.id, refresh.id, { status: "rejected" });

// 日志：按序号增量读取，超出上限自动截断
center.appendLogs(node.id, [{ level: "info", message: "开始" }, { level: "error", message: "店B 未登录" }]);
const logs = center.getLogs(node.id, { afterSeq: 1 });
assert.equal(logs.lines.length, 1);
assert.equal(logs.lines[0].message, "店B 未登录");
center.appendLogs(node.id, Array.from({ length: 500 }, (_, index) => ({ message: `l${index}` })));
for (let index = 0; index < 7; index += 1) center.appendLogs(node.id, Array.from({ length: 500 }, () => ({ message: "x" })));
assert.equal(center.getLogs(node.id, { limit: 5000 }).lines.length, 2000);

// 离线判断与停用
clock += 4 * 60 * 1000;
assert.equal(center.listNodes()[0].online, false);
center.updateNode(node.id, { disabled: true });
assert.equal(center.authenticate(token), null, "停用后令牌失效");
assert.throws(() => center.createCommand(node.id, { type: "collect" }), /停用/);

// 持久化后重新加载
center.flush();
const reloaded = createCollectorCenter({ filePath: file, now: () => clock });
assert.equal(reloaded.listNodes()[0].name, "云电脑-Shopee-1");
assert.equal(reloaded.getRuns(node.id).length, 1);

// 重新配对：同一节点换新令牌，旧令牌失效
reloaded.updateNode(node.id, { disabled: false });
const again = reloaded.pairNode({ nodeId: node.id, hostname: "CLOUD-01" });
assert.equal(again.node.id, node.id);
assert.equal(reloaded.authenticate(token), null);
assert.equal(reloaded.authenticate(again.token)?.id, node.id);

assert.equal(again.node.alias, "云电脑-Shopee-1");
assert.equal(reloaded.updateNode(node.id, { alias: "  天翼云·逐梦组  " }).name, "天翼云·逐梦组");
const renamedBeat = reloaded.heartbeat(node.id, { hostname: "CLOUD-RENAMED", stores: [{ storeId: "1", storeName: "店A", platform: "Shopee", site: "ID" }] });
assert.equal(renamedBeat.node.name, "天翼云·逐梦组");
assert.equal(reloaded.storeIndex()[0].nodeName, "天翼云·逐梦组");
assert.equal(reloaded.getNode(node.id).hostname, "CLOUD-RENAMED");
reloaded.flush();
const persistedAlias = createCollectorCenter({ filePath: file, now: () => clock });
assert.equal(persistedAlias.getNode(node.id).alias, "天翼云·逐梦组");
assert.equal(reloaded.updateNode(node.id, { alias: "" }).name, "CLOUD-RENAMED");
assert.equal(reloaded.heartbeat(node.id, { hostname: "CLOUD-01" }).node.name, "CLOUD-01");
reloaded.ackCommand(node.id, retry.id, { status: "rejected" });

const interrupted = reloaded.createCommand(node.id, { type: "collect" });
reloaded.heartbeat(node.id, { running: false });
reloaded.recordRun(node.id, { id: "run_interrupted", commandId: interrupted.id, status: "running" });
const stillActive = reloaded.createCommand(node.id, { type: "collect" });
reloaded.heartbeat(node.id, { running: false });
reloaded.recordRun(node.id, { id: "run_active", commandId: stillActive.id, status: "running" });
clock += 3 * 60_000;
for (let index = 0; index < 3; index += 1) {
  reloaded.heartbeat(node.id, { running: true, currentRun: { id: "run_active", commandId: stillActive.id } });
  if (index < 2) assert.equal(reloaded.activeCommands(node.id).length, 2);
  clock += 60_000;
}
assert.deepEqual(reloaded.activeCommands(node.id).map((item) => item.id), [stillActive.id]);
assert.equal(reloaded.getRuns(node.id).find((item) => item.id === "run_interrupted").nodeFailure.failureCategory, "interrupted");
const final = {
  id: "run_interrupted", commandId: interrupted.id, status: "upload_failed", finishedAt: new Date(clock).toISOString(),
  stores: [{ storeId: "1", failureCategory: "selector", stage: "page_ready" }],
  upload: { ok: false, queued: true, message: "中台不可达" },
};
reloaded.recordRun(node.id, final);
reloaded.ackCommand(node.id, interrupted.id, { status: "done" });
assert.equal(reloaded.getRuns(node.id).find((item) => item.id === final.id).stores[0].stage, "page_ready");
assert.equal(reloaded.getNode(node.id).commands.find((item) => item.id === interrupted.id).status, "failed");
reloaded.recordRun(node.id, { ...final, status: "ok", upload: { ok: true, written: 1 } });
assert.equal(reloaded.getNode(node.id).commands.find((item) => item.id === interrupted.id).status, "done");

const protocol = createCollectorCenter({ now: () => clock });
const pilot = protocol.pairNode({ hostname: "PILOT" }).node.id;
const lost = protocol.createCommand(pilot, { type: "collect", storeIds: ["1"] });
const beatWithReceipts = (receipts = []) => protocol.heartbeat(pilot, { running: false, commandProtocol: 1, commandReceipts: receipts });
assert.equal(beatWithReceipts().commands[0].id, lost.id);
assert.equal(beatWithReceipts().commands.length, 0);
clock += 3 * 60_000;
assert.equal(beatWithReceipts().commands[0].id, lost.id, "未收到落盘回执时，补发原命令而非创建新命令");
protocol.recordRun(pilot, { id: "run_resumed", commandId: lost.id, status: "running" });
for (let count = 0; count < 4; count += 1) {
  clock += 60_000;
  assert.equal(beatWithReceipts([{ id: lost.id, status: "running" }]).commands.length, 0);
}
assert.equal(protocol.activeCommands(pilot)[0].status, "running");
beatWithReceipts([{ id: lost.id, status: "done", runId: "run_resumed" }]);
assert.equal(protocol.activeCommands(pilot).length, 0);
beatWithReceipts([{ id: lost.id, status: "running" }]);
assert.equal(protocol.activeCommands(pilot).length, 0, "迟到的执行中回执不能覆盖完成状态");

const shared = protocol.pairNode({ hostname: "SHARED" }).node.id;
{
  const machine = protocol.pairNode({hostname:"health-test"}).node.id;
  protocol.updateNode(machine,{autoClosePendingWindow:true});
  const clean={type:"cleanup-windows"};
  assert.throws(()=>protocol.createCommand(machine,clean),/新版节点/);
  const payload = {version:"0.6.64",stores:[{storeId:"s1",storeName:"A"}],health:{
    windowProtocol:1,ziniaoCli:true,resources:{state:"paused",at:clock,pausedSince:clock-31*60000,cpu:12,memory:87,
      processes:"危险路径/密钥不入库 · ziniaobrowser×12 18.3%",ownCpu:"同舟智数 2 个持续进程合计 3%"},
    windows:{total:3,checkedAt:clock,recovered:2,pending:["s1","unknown"],items:[
      {id:"s1",state:"waiting",instance:"secret",reason:"login",expiresAt:clock+60000},{id:"unknown",state:"active"}],
      events:[{id:"s1",result:"closed",at:clock,secret:"secret"}]}}};
  protocol.heartbeat(machine,payload);
  const first=protocol.getNode(machine);
  assert.equal(first.health.resources.alert,2);
  assert.equal(first.health.resources.ownCpu,3);
  assert.equal(first.health.resources.processes[0].cpu,18.3);
  assert.deepEqual(first.health.windows.pending,["s1"]);
  assert.equal(first.health.windows.items.length,1);
  assert.doesNotMatch(JSON.stringify(first.health),/secret|密钥/);
  assert.ok(!protocol.listNodes().find(x=>x.id===machine).resourceHistory);
  assert.throws(()=>protocol.createCommand(machine,{...clean,storeIds:["s1"]}),/不能指定窗口/);
  const job=protocol.createCommand(machine,clean);
  assert.equal(protocol.createCommand(machine,clean).id,job.id);
  assert.throws(()=>protocol.updateNode(machine,{windowPolicy:{enabled:true,limit:6}}),/上限/);
  protocol.updateNode(machine,{windowPolicy:{enabled:true,limit:1}});
  payload.health.resources.state="normal";
  const response=protocol.heartbeat(machine,payload);
  assert.equal(response.node.windowPolicy.limit,1);
  assert.equal(response.commands[0].type,clean.type);
  assert.equal(protocol.getNode(machine).resourceHistory.length,2);
  protocol.ackCommand(machine,job.id,{status:"done"});
  protocol.heartbeat(machine,{health:{ziniaoCli:true}});
  assert.equal(protocol.getNode(machine).health.windows,undefined);
  assert.throws(()=>protocol.createCommand(machine,clean),/新版节点/);
  protocol.removeNode(machine);
}
assert.equal(protocol.heartbeat(pilot).node.autoClosePendingWindow, false);
protocol.updateNode(pilot, { autoClosePendingWindow: true });
assert.equal(protocol.getNode(pilot).autoClosePendingWindow, true);
assert.equal(protocol.heartbeat(pilot).node.autoClosePendingWindow, true);
assert.equal(protocol.heartbeat(shared).node.autoClosePendingWindow, false);
assert.equal(protocol.updateNode(pilot, { autoClosePendingWindow: false }).autoClosePendingWindow, false);

const scope = { storeIds: ["s1"], dates: ["2026-11-08"], targetShopKey: "shop-a" };
assert.throws(() => protocol.createCommand(pilot, scope), /支持该操作/);
protocol.heartbeat(pilot, { scopedShopCommands: true });
const scoped = protocol.createCommand(pilot, scope);
assert.equal(protocol.heartbeat(pilot).commands.some((command) => command.id === scoped.id), false);
assert.equal(protocol.heartbeat(pilot, { scopedShopCommands: true }).commands.find((command) => command.id === scoped.id)?.targetShopKey, "shop-a");
const adsStores = [
  { storeId: "a", storeName: "Shop A", platform: "Shopee", site: "ID", enabled: true, matched: true, shopKey: "a" },
  { storeId: "b", storeName: "Shop B", platform: "Shopee", site: "ID", enabled: true, matched: false, shopKey: "" },
];
const adsCommand = { type: "collect-rebates", storeIds: ["a"] };
assert.throws(() => protocol.createCommand(shared, adsCommand), /历史返现/);
protocol.heartbeat(shared, { shopeeRebateHistory: true, stores: adsStores });
assert.throws(() => protocol.createCommand(shared, { ...adsCommand, dates: ["2026-11-08"] }), /历史返现/);
assert.throws(() => protocol.createCommand(shared, { ...adsCommand, storeIds: ["b"] }), /历史返现/);
const adsHistory = protocol.createCommand(shared, adsCommand);
assert.equal(protocol.heartbeat(shared, { shopeeRebateHistory: false, stores: adsStores }).commands.length, 0);
assert.equal(protocol.heartbeat(shared, { shopeeRebateHistory: true, stores: adsStores }).commands[0].id, adsHistory.id);
const capacity = createCollectorCenter({ now: () => clock });
const busyNode = capacity.pairNode({ hostname: "BUSY" }).node.id;
const oldest = capacity.createCommand(busyNode);
for (let index = 1; index < 100; index += 1) capacity.createCommand(busyNode);
assert.throws(() => capacity.createCommand(busyNode), /队列已满/);
capacity.ackCommand(busyNode, capacity.activeCommands(busyNode).at(-1).id, { status: "rejected" });
capacity.createCommand(busyNode);
assert.equal(capacity.activeCommands(busyNode)[0].id, oldest.id, "收缩命令历史时保留已排队任务");
{
  const flow = createCollectorCenter({ now: () => clock });
  const id = flow.pairNode({ hostname: "cloud" }).node.id;
  const stores = ["a", "b"].map(storeId => ({ storeId, platform: "shopee", enabled: true }));
  const probe = bridge => flow.heartbeat(id, { managed: true, health: { bridge }, stores });
  probe("checking");
  assert.equal(flow.storeIndex()[0].bridgeDown, true);
  probe("ok");
  const runs = [];
  function sample(storeId, stage = "window_open", failureCategory = "window", status = "failed") {
    clock += 60000;
    const run = { id: "batch-" + clock, status, finishedAt: new Date(clock).toISOString(),
      stores: [{ storeId, stage, failureCategory, status }] };
    runs.push(run);
    flow.recordRun(id, run);
  }
  sample("a"); sample("a"); sample("a");
  assert.equal(flow.storeIndex()[0].nodeFailure, null, "一家店多次异常不暂停其他店");
  sample("b", "bridge_preflight", "deferred");
  assert.ok(flow.storeIndex().every(store => store.nodeFailure?.failureCategory === "bridge"));
  const snapshot = { lastSeenAt: new Date(clock).toISOString(), status: { managed: true, stores }, runs };
  assert.match(assess(snapshot, {}, clock).issues.paused, /云电脑负载/);
  probe("ok");
  assert.ok(flow.storeIndex()[0].nodeFailure, "一次探测成功不足以证明店铺窗口可用");
  clock += 15 * 60000;
  assert.equal(flow.storeIndex()[0].nodeFailure, null);
  sample("a"); sample("a"); sample("b", "page_ready", "manual_verification");
  assert.equal(flow.storeIndex()[0].nodeFailure, null);
  sample("a"); sample("a"); sample("b");
  assert.ok(flow.storeIndex()[0].nodeFailure);
  sample("b", "finished", "", "ok");
  assert.equal(flow.storeIndex()[0].nodeFailure, null);
}
console.log("collector center tests passed");
