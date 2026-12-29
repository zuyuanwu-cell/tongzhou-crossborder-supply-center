"use strict";

// 同舟智数 · Electron 主进程

const { app, BrowserWindow, ipcMain, Tray, Menu, dialog, shell, safeStorage, nativeImage, Notification, powerSaveBlocker } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const { startGuardian, readState, startMissingClient } = require("./core/guardian");
const { ConfigStore, writeAtomic } = require("./core/config");
const { ZiniaoCli, installCli, CLI_VERSION } = require("./core/ziniao");
const { ZhongtaiClient } = require("./core/zhongtai");
const { Collector, defaultDates } = require("./core/collector");
const { Scheduler } = require("./core/scheduler");
const { sampleCollectionResources } = require("./core/collection-resources");
const { describePlatforms, allTemplates } = require("./core/platforms");
const { METRIC_FIELDS, validateTemplate } = require("./core/recipe");
const { SITES } = require("./core/sites");
const { NodeAgent } = require("./core/agent");
const { MiaoshouApi, MiaoshouKeeper } = require("./core/miaoshou");
const { MiaoshouSession } = require("./core/miaoshou-session");
const { MiaoshouReviewSync } = require("./core/miaoshou-review-sync");
const { Updater } = require("./core/updater");

// 启动信息由 bootstrap.js 提供（运行的是安装包自带的程序还是自动更新下载的版本）。直接运行 main.js 时按安装包处理。
const APP_VERSION = require("./package.json").version;
const BOOT = global.__TZZS_BOOT__ || { shellDir: __dirname, shellVersion: APP_VERSION, updatesDir: "", version: APP_VERSION, source: "shell", note: "" };

app.setName("同舟智数");
// 测试或便携使用时可通过环境变量指定数据目录。
if (process.env.TZZS_DATA_DIR) app.setPath("userData", process.env.TZZS_DATA_DIR);
if (process.platform === "win32") app.setAppUserModelId("com.tongzhou.zhishu");

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const dataDir = app.getPath("userData");
const logDir = path.join(dataDir, "logs");
fs.mkdirSync(logDir, { recursive: true });

let mainWindow = null;
let tray = null;
let quitting = false;
const logBuffer = [];
let agent = null;

function log(level, message) {
  const line = { at: new Date().toISOString(), level, message: String(message) };
  if (level !== "debug") {
    logBuffer.push(line);
    if (logBuffer.length > 800) logBuffer.shift();
    mainWindow?.webContents.send("log", line);
    if (agent) agent.queueLog(line);
  }
  try {
    fs.appendFileSync(path.join(logDir, `${line.at.slice(0, 10)}.log`), `${line.at} [${level}] ${line.message}\n`);
  } catch {
    /* ignore */
  }
}

const store = new ConfigStore(dataDir);

// ---------------------------------------------------------------------------
// 令牌加密保存（Windows DPAPI，换电脑/换用户无法解密）
// ---------------------------------------------------------------------------

function readToken() {
  const { tokenEnc, token } = store.get().zhongtai;
  if (tokenEnc && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(tokenEnc, "base64"));
    } catch {
      return "";
    }
  }
  return token || "";
}

function writeToken(value) {
  store.update((config) => {
    if (safeStorage.isEncryptionAvailable()) {
      config.zhongtai.tokenEnc = value ? safeStorage.encryptString(value).toString("base64") : "";
      config.zhongtai.token = "";
    } else {
      config.zhongtai.token = value;
    }
  });
}

const cli = new ZiniaoCli({ cliPath: store.get().ziniao.cliPath, dataDir, log });
const zhongtai = () => new ZhongtaiClient({ baseUrl: store.get().zhongtai.baseUrl, token: readToken() });
/** 截图压缩为宽 1400 的 JPEG（约 100–200KB），读完删除紫鸟的临时截图文件。 */
async function encodeScreenshot(filePath) {
  try {
    let image = nativeImage.createFromPath(filePath);
    if (image.isEmpty()) return null;
    const { width } = image.getSize();
    if (width > 1400) image = image.resize({ width: 1400, quality: "good" });
    const jpeg = image.toJPEG(72);
    return { mime: "image/jpeg", base64: jpeg.toString("base64"), bytes: jpeg.length };
  } catch (error) {
    log("warn", `截图读取失败：${error.message}`);
    return null;
  } finally {
    fs.promises.unlink(filePath).catch(() => {});
  }
}

const collector = new Collector({ cli, store, log, zhongtaiFactory: zhongtai, imageEncoder: encodeScreenshot });
function markUnauthorized() {
  if (!readToken()) return;
  writeToken("");
  store.update((config) => {
    config.zhongtaiUser = null;
  });
  log("warn", "中台登录已失效（节点可能在中台被停用或删除），请重新登录");
  mainWindow?.webContents.send("run-state", { running: Boolean(collector.running) });
}
collector.onUnauthorized = markUnauthorized;

// 妙手排单定时：在独立的妙手登录窗口里按中台时间表开关「自动标记」规则。
const miaoshouSession = new MiaoshouSession({
  BrowserWindow,
  icon: fs.existsSync(iconPath()) ? iconPath() : undefined,
  log,
  // 用户登录完关掉妙手窗口后，马上检查一次登录状态。
  onClosed: () => miaoshouKeeper.tick({ force: true }).catch(() => {}),
});
const miaoshouKeeper = new MiaoshouKeeper({
  api: new MiaoshouApi({ request: (method, pathname, form) => miaoshouSession.request(method, pathname, form) }),
  getPlan: () => store.get().miaoshou.plan,
  isActive: () => Boolean(store.get().miaoshou.active),
  log,
  onChange: () => mainWindow?.webContents.send("miaoshou", miaoshouKeeper.view()),
});
const miaoshouReviews = new MiaoshouReviewSync({
  requestPage: (params) => miaoshouSession.requestReviewOrderPage(params),
  isActive: () => Boolean(store.get().miaoshou.active),
  log,
});

// 自动更新：中台安排新版本后下载、校验签名，空闲时重启生效。
const updater = new Updater({
  updatesDir: BOOT.updatesDir || path.join(dataDir, "updates"),
  currentVersion: APP_VERSION,
  shellVersion: BOOT.shellVersion,
  source: BOOT.source,
  bootNote: BOOT.note,
  electronVersion: process.versions.electron,
  publicKey: (() => {
    try {
      return String(require("./core/update-key.json").publicKey || "");
    } catch {
      return "";
    }
  })(),
  download: (version) => zhongtai().agentDownload(`releases/${encodeURIComponent(version)}/bundle`),
  isIdle: () => !collector.running && !miaoshouKeeper.busy && !miaoshouReviews.busy,
  relaunch: () => relaunchApp(),
  log,
});

function relaunchApp() {
  quitting = true;
  stopGuardian?.();
  miaoshouSession.destroy();
  // 窗口没显示（后台运行）时，重启后也保持在后台。
  const args = process.argv.slice(1).filter((arg) => arg !== "--hidden");
  if (!mainWindow || !mainWindow.isVisible()) args.push("--hidden");
  app.relaunch({ args });
  app.exit(0);
}

// 采集节点代理：向中台采集中心上报状态、领取计划和命令。
agent = new NodeAgent({
  store,
  collector,
  cli,
  clientFactory: zhongtai,
  log,
  version: APP_VERSION,
  runCollect: (options) => startCollect(options),
  miaoshou: miaoshouKeeper,
  updater,
});
agent.onUnauthorized = markUnauthorized;
agent.onMiaoshouPlanChanged = () => miaoshouKeeper.tick({ force: true }).catch(() => {});
agent.onMiaoshouReviewSync = (client) => miaoshouReviews.tick(client);
agent.onScheduleChanged = () => {
  updateTray();
  mainWindow?.webContents.send("run-state", { running: Boolean(collector.running) });
};
collector.onRunUpdate = (entry) => agent.reportRun(entry);

const bootedAt = Date.now();
let stopGuardian;
let probeBusy = false;
let failures = 0;
let lastLaunch = 0;
let protectedUntil = 0;
async function probeBridge() {
  if (probeBusy || !agent.managed) return;
  probeBusy = true;
  try {
    await cli.probeBridge();
    failures = 0;
    agent.probe = { bridge: "ok", checkedAt: new Date().toISOString() };
    if (collector.nodeFailure?.failureCategory === "bridge") collector.nodeFailure = null;
  } catch (error) {
    failures++;
    const bridge = !cli.path ? "missing" : /登录|login/i.test(error.message) ? "login" : failures >= 3 ? "down" : "checking";
    agent.probe = { bridge, checkedAt: new Date().toISOString(), message: bridge === "checking" ? "等待紫鸟连接复检" :
      bridge === "login" ? "请登录紫鸟" : bridge === "missing" ? "未找到紫鸟 CLI" : "紫鸟 Bridge 连续三次不可达" };
    if (bridge === "down" && Date.now() - lastLaunch > 30 * 60000) {
      lastLaunch = Date.now();
      startMissingClient(log);
    }
  } finally { probeBusy = false; }
}

agent.onManaged = managed => {
  collector.managed = managed;
  if (!managed) {
    stopGuardian?.();
    stopGuardian = null;
    return;
  }
  if (!agent.probe.checkedAt) void probeBridge();
  if (stopGuardian || process.platform !== "win32" || !app.isPackaged || Date.now() < protectedUntil) return;
  const state = readState(dataDir);
  collector.guardianState = state;
  if (state.at) agent.recovery = new Date(state.at).toISOString() + " " + state.reason;
  stopGuardian = startGuardian(dataDir, () => collector.running ?
    { ...agent.activity, runId: collector.running.id, commandId: collector.running.commandId } : null, msg => {
      if (msg.abort) {
        log("warn", "采集阶段已超过10分钟无进展，正在中止当前紫鸟调用");
        collector.skipStalled = true;
        cli.interrupt?.();
      }
      if (msg.blocked || msg.failed) {
        protectedUntil = Date.now() + 30 * 60000;
        stopGuardian = null;
        agent.recovery = msg.blocked ? "自动恢复达到上限，请检查云电脑" : "守护进程异常退出，请检查云电脑";
        log("error", agent.recovery);
      }
    });
};
const schedulerStateFile = path.join(dataDir, "scheduler.json");
const scheduler = new Scheduler({
  getSchedule: () => ({ ...store.get().schedule, managed: agent.managed }),
  log,
  state: (() => {
    try {
      const state = JSON.parse(fs.readFileSync(schedulerStateFile, "utf8"));
      // Old versions marked a busy slot done before starting any run.
      const today = new Date();
      const prefix = [today.getFullYear(), String(today.getMonth()+1).padStart(2,"0"), String(today.getDate()).padStart(2,"0")].join("-");
      const history = store.history();
      state.done = (state.done || []).filter(key => !key.startsWith(prefix) ||
        history.some(r => r.trigger === "schedule" && Date.parse(r.startedAt) >= new Date(key.replace(" ", "T")).getTime()));
      return state;
    } catch {
      return { done: [] };
    }
  })(),
  saveState: state => writeAtomic(schedulerStateFile, JSON.stringify(state)),
  run: async keys => {
    if ((!agent.lastHeartbeat && agent.enabled() && !agent.managed && Date.now() - bootedAt < 90000) || collector.running || Date.now() < protectedUntil || (agent.managed && agent.probe.bridge !== "ok")) return { deferred: true };
    const mode = store.get().schedule.autoUpload ? "upload" : "preview";
    const commandId = agent.managed ? "schedule-" + keys[0].replace(/[^0-9]/g, "") : "";
    let ids = null;
    if (agent.managed) {
      const bindings = agent.storesForReport().filter(s => /shopee/i.test(s.platform) && s.enabled && s.matched && s.shopKey);
      ids = bindings.filter(s => bindings.filter(v => v.shopKey === s.shopKey).length === 1).map(s => s.storeId);
      if (!ids.length) return { deferred: true };
    }
    log("info", "定时采集开始 " + keys.join("、"));
    const result = await startCollect({ mode, storeIds: ids, trigger: "schedule", commandId });
    if (result.nodeFailure && !result.rowCount) protectedUntil = Date.now() + 5 * 60000;
    return result;
  },
});

// ---------------------------------------------------------------------------
// 采集
// ---------------------------------------------------------------------------
agent.shouldYield = () => Date.now() < protectedUntil ||
  (agent.managed && store.get().schedule.enabled && scheduler.pending.size > 0);
collector.shouldYield = agent.shouldYield;

async function startCollect({ storeIds = null, dates = null, mode = "upload", refresh = false, repair = false, rebateHistory = false, trigger = "manual", commandId = "", targetShopKey = "" } = {}) {
  if (collector.running) throw new Error("已有采集任务在运行");
  const blocker = powerSaveBlocker.start("prevent-app-suspension");
  const resources = sampleCollectionResources();
  const initialSpawnCount = cli.spawnCount;
  log("info", `开始采集（${trigger === "schedule" ? "定时" : trigger === "command" ? "中台下发" : "手动"}，${mode === "upload" ? "写入中台" : mode === "preview" ? "中台试匹配" : "仅本地"}）`);
  mainWindow?.webContents.send("run-state", { running: true });
  updateTray();
  try {
    agent.activity = { at: Date.now() };
    agent.progress = "";
    if (trigger === "schedule") store.update(config => { config.scheduledAt = new Date().toISOString(); });
    if (mode === "upload" && readToken()) {
      await refreshZhongtaiShops().catch(error => log("warn", "读取中台店铺失败，沿用上次名单，上传时由中台再次校验：" + error.message));
    }
    if (trigger === "schedule" && mode === "upload" && !storeIds && store.get().node?.id) {
      await collector.refreshStores({ attempts: 1 }).catch(() => log("warn", "自动发现紫鸟店铺失败，本轮沿用已有名单。"));
    }
    const result = await collector.collect({
      storeIds,
      dates,
      mode,
      refresh,
      repair,
      rebateHistory,
      trigger,
      commandId,
      targetShopKey,
      isUnderPressure: resources.isUnderPressure,
      onProgress: (event) => {
        if (event.message) agent.setProgress(event.message, event);
        mainWindow?.webContents.send("progress", event);
      },
    });
    const ok = result.stores.filter((item) => item.status === "ok").length;
    const failed = result.stores.filter((item) => item.status === "failed").length;
    const uploaded = result.upload?.ok ? `，中台${result.upload.dryRun ? "可匹配" : "写入"} ${result.upload.dryRun ? result.upload.rowCount : result.upload.written} 行` : result.upload ? `，写入中台失败：${result.upload.message}` : "";
    const summary = `采集完成：成功 ${ok} 店，失败 ${failed} 店，共 ${result.rowCount} 行${uploaded}`;
    log(failed || (result.upload && !result.upload.ok) ? "warn" : "info", summary);
    if (Notification.isSupported() && (trigger === "schedule" || !mainWindow?.isVisible())) new Notification({ title: "同舟智数", body: summary }).show();
    return result;
  } finally {
    const usage = resources.stop();
    if (usage) {
      log("info", `采集资源：CPU 平均 ${usage.averageCpu}% / P95 ${usage.p95Cpu}% / 峰值 ${usage.peakCpu}%，90% 以上 ${usage.highCpuSamples}/${usage.samples} 次，内存峰值 ${usage.peakMemory}%，紫鸟 CLI 启动 ${cli.spawnCount - initialSpawnCount} 次（5 秒采样）`);
    }
    powerSaveBlocker.stop(blocker);
    mainWindow?.webContents.send("run-state", { running: false });
    updateTray();
    // 采集期间下载好的新版本，等采集结束再重启生效。
    setTimeout(() => updater.applyIfIdle(), 3000);
  }
}

// ---------------------------------------------------------------------------
// 界面状态
// ---------------------------------------------------------------------------

function publicConfig() {
  const config = store.get();
  const token = readToken();
  return {
    ...config,
    zhongtai: { baseUrl: config.zhongtai.baseUrl, hasToken: Boolean(token), tokenHint: token ? `${token.slice(0, 4)}…${token.slice(-4)}` : "" },
  };
}

function state() {
  return {
    appVersion: APP_VERSION,
    config: publicConfig(),
    platforms: describePlatforms(),
    metricFields: METRIC_FIELDS,
    sites: Object.entries(SITES).map(([code, info]) => ({ code, ...info })),
    cliPath: cli.path,
    cliVersion: CLI_VERSION,
    running: Boolean(collector.running),
    history: store.history().slice(0, 30),
    logs: logBuffer.slice(-300),
    openAtLogin: app.getLoginItemSettings().openAtLogin,
    defaultDates: defaultDates(store.get().schedule),
    templateProblems: Object.fromEntries(Object.values(store.get().templates).map((template) => [template.id, validateTemplate(template)])),
    builtinTemplates: Object.values(allTemplates({})),
    storeOverview: collector.storeOverview(),
    miaoshou: miaoshouKeeper.view(),
    update: updater.status(),
    node: store.get().node ? { ...store.get().node, lastHeartbeat: agent.lastHeartbeat, lastError: agent.lastError } : null,
  };
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      return { ok: true, data: await fn(payload || {}) };
    } catch (error) {
      log("error", `${channel}：${error.message}`);
      return { ok: false, message: error.message, code: error.code || "", hint: error.hint || "", detail: error.stdout ? String(error.stdout).slice(0, 2000) : "" };
    }
  });
}

handle("state", () => state());

handle("settings:save", ({ zhongtai: zt = {}, ziniao = {}, schedule = {}, openAtLogin }) => {
  if (zt.token !== undefined && zt.token !== "") writeToken(String(zt.token).trim());
  if (zt.clearToken) writeToken("");
  store.update((config) => {
    if (zt.baseUrl !== undefined) config.zhongtai.baseUrl = String(zt.baseUrl).trim().replace(/\/+$/, "");
    Object.assign(config.ziniao, ziniao);
    if (schedule.times) schedule.times = schedule.times.map((time) => String(time).trim()).filter((time) => /^\d{1,2}:\d{2}$/.test(time));
    Object.assign(config.schedule, schedule);
  });
  if (ziniao.cliPath !== undefined) cli.configuredPath = ziniao.cliPath;
  if (openAtLogin !== undefined) app.setLoginItemSettings({ openAtLogin: Boolean(openAtLogin), args: ["--hidden"] });
  updateTray();
  return state();
});

// 令牌失效（例如服务器重新生成了令牌）时自动清除，界面会重新显示登录框。
function dropInvalidToken(error) {
  if (error && error.status === 401) {
    writeToken("");
    store.update((config) => {
      config.zhongtaiUser = null;
    });
    mainWindow?.webContents.send("run-state", { running: Boolean(collector.running) });
    error.message = "中台登录已失效，请在总览重新用中台账号登录。";
  }
  throw error;
}

handle("zhongtai:test", async () => {
  const client = zhongtai();
  await client.ping().catch(dropInvalidToken);
  const shops = await client.listShops();
  return { shops, shopsSupported: shops !== null };
});

async function refreshZhongtaiShops() {
  const shops = await zhongtai().listShops();
  if (Array.isArray(shops) && shops.length) store.update((config) => {
    config.zhongtaiShops = shops;
  });
  return shops || [];
}

handle("zhongtai:shops", () => refreshZhongtaiShops());

// 用中台账号登录一次即可：领取采集令牌后加密保存，密码不保存。
handle("zhongtai:pair", async ({ baseUrl, username, password }) => {
  if (baseUrl) store.update((config) => {
    config.zhongtai.baseUrl = String(baseUrl).trim().replace(/\/+$/, "");
  });
  const client = new ZhongtaiClient({ baseUrl: store.get().zhongtai.baseUrl });
  const hostname = require("node:os").hostname();
  const result = await client.pair({
    username: String(username || "").trim(),
    password: String(password || ""),
    device: hostname,
    nodeId: store.get().node?.id || "",
    name: store.get().node?.name || hostname,
    platforms: [...new Set(collector.storeOverview().map((item) => item.platform))],
    version: APP_VERSION,
  });
  writeToken(result.token);
  store.update((config) => {
    config.zhongtaiUser = { username: result.user?.username || username, displayName: result.user?.displayName || username, at: new Date().toISOString() };
    config.node = result.node ? { id: result.node.id, name: result.node.name } : null;
  });
  agent.heartbeat().catch(() => {});
  await refreshZhongtaiShops().catch((error) => log("warn", `读取中台店铺失败：${error.message}`));
  log("info", `已连接中台（${result.user?.displayName || username}）`);
  return state();
});

handle("zhongtai:unpair", () => {
  writeToken("");
  store.update((config) => {
    config.zhongtaiUser = null;
  });
  return state();
});

handle("cli:diagnose", async () => {
  const pathFound = cli.path;
  if (!pathFound) return { path: "", version: "", doctor: null, message: "没有找到紫鸟 CLI" };
  const version = await cli.version();
  let doctor = null;
  let doctorError = "";
  try {
    doctor = await cli.doctor();
  } catch (error) {
    doctorError = `${error.message}${error.hint ? `（${error.hint}）` : ""}`;
  }
  cli.execStyle = null;
  cli.helpCache.clear();
  const execStyle = await cli.detectExecStyle();
  return { path: pathFound, version, doctor, doctorError, execStyle };
});

handle("cli:install", async () => {
  const target = await installCli({ dataDir, log });
  cli.helpCache.clear();
  cli.execStyle = null;
  return { path: target };
});

handle("cli:pick", async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: "选择 ziniao-cli.exe", properties: ["openFile"], filters: [{ name: "程序", extensions: ["exe"] }, { name: "全部", extensions: ["*"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  store.update((config) => {
    config.ziniao.cliPath = result.filePaths[0];
  });
  cli.configuredPath = result.filePaths[0];
  return result.filePaths[0];
});

handle("stores:refresh", async () => {
  if (readToken()) await refreshZhongtaiShops().catch(error => log("warn", "刷新中台店铺失败：" + error.message));
  return collector.refreshStores();
});

handle("stores:save", (mapping) => {
  if (!mapping.storeId) throw new Error("缺少店铺 ID");
  return store.upsertStore(mapping);
});

handle("stores:remove", ({ storeId }) => {
  store.update((config) => {
    delete config.stores[storeId];
  });
  return true;
});

// 调试转储：校准/试采的原始结果写到程序目录下的 debug\ 文件夹，便于技术人员排查卖家中心改版。
function debugDump(name, data) {
  try {
    const dir = path.join(path.dirname(process.execPath), "debug");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name}.json`), JSON.stringify(data, null, 1));
  } catch {
    /* ignore */
  }
}

handle("calibrate:discover", async (payload) => {
  const result = await collector.discover(payload);
  const raw = collector.discoveries.get(payload.storeId);
  debugDump("discover", { payload, href: raw?.href, requests: (raw?.requests || []).map(({ json, ...rest }) => ({ ...rest, json: JSON.stringify(json).slice(0, 60000) })) });
  return result;
});
handle("calibrate:build", (payload) => collector.buildTemplate(payload));
handle("calibrate:test", async (payload) => {
  const result = await collector.testTemplate(payload);
  debugDump("trial", { payload, result });
  return result;
});

handle("templates:save", (template) => store.upsertTemplate(template));
handle("templates:delete", ({ id }) => {
  store.deleteTemplate(id);
  return true;
});

handle("templates:export", async ({ id }) => {
  const template = store.get().templates[id];
  if (!template) throw new Error("模板不存在");
  const result = await dialog.showSaveDialog(mainWindow, { title: "导出采集模板", defaultPath: `${template.name.replace(/[\\/:*?"<>|]/g, "_")}.tzzs.json`, filters: [{ name: "同舟智数模板", extensions: ["json"] }] });
  if (result.canceled || !result.filePath) return null;
  fs.writeFileSync(result.filePath, JSON.stringify({ kind: "tongzhou-zhishu-template", version: 1, template }, null, 2));
  return result.filePath;
});

handle("templates:import", async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: "导入采集模板", properties: ["openFile"], filters: [{ name: "同舟智数模板", extensions: ["json"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const parsed = JSON.parse(fs.readFileSync(result.filePaths[0], "utf8"));
  const template = parsed.kind === "tongzhou-zhishu-template" ? parsed.template : parsed;
  if (!template || !Array.isArray(template.endpoints)) throw new Error("不是有效的同舟智数模板文件");
  // 只接受 https 接口，防止导入的模板把请求发到奇怪的地方。
  for (const endpoint of template.endpoints) if (!/^https:\/\/[^/]*shopee|^https:\/\/[^/]*tiktok|^https:\/\/[^/]*lazada/i.test(endpoint.url)) throw new Error(`模板里的接口地址不在允许范围：${endpoint.url}`);
  return store.upsertTemplate({ ...template, id: "" });
});

// 妙手：打开登录窗口（用户自己输入妙手账号密码，程序不接触密码）。
handle("miaoshou:login", async () => {
  store.update((config) => {
    config.miaoshou.active = true;
  });
  await miaoshouSession.showLogin();
  return miaoshouKeeper.view();
});
handle("miaoshou:check", async () => {
  miaoshouSession.hide();
  await miaoshouKeeper.tick({ force: true });
  agent.heartbeat().catch(() => {});
  return miaoshouKeeper.view();
});
handle("miaoshou:disable", () => {
  store.update((config) => {
    config.miaoshou.active = false;
  });
  miaoshouSession.hide();
  log("info", "这台电脑已停用妙手排单");
  return miaoshouKeeper.view();
});

handle("collect:start", (payload) => {
  // 不等待完成：进度通过事件推送，结果写入历史。
  startCollect(payload).catch((error) => log("error", `采集失败：${error.message}`));
  return true;
});
handle("collect:cancel", () => {
  collector.cancel();
  log("warn", "已请求取消：当前店铺完成后停止");
  return true;
});
handle("history:list", () => store.history());
handle("history:rows", ({ id }) => store.resultRows(id));
handle("history:reupload", ({ id, dryRun }) => collector.reupload(id, { dryRun }));
handle("open:logs", () => shell.openPath(logDir));
handle("open:data", () => shell.openPath(dataDir));
function splitArgs(text) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = re.exec(String(text || "")))) out.push(match[1] !== undefined ? match[1].replace(/\\"/g, '"') : match[2] !== undefined ? match[2] : match[3]);
  return out;
}

// 调试：直接运行紫鸟 CLI 命令，返回原始输出（用于适配不同 CLI 版本）。
handle("debug:cli", async ({ args }) => {
  const list = Array.isArray(args) ? args : splitArgs(args);
  const started = Date.now();
  const result = await cli.runRaw(list, { timeoutMs: 180000 });
  return { args: list, ms: Date.now() - started, ...result };
});
handle("debug:page", async ({ storeId, body }) => cli.runInPage(storeId, body, { timeoutMs: 120000 }));
handle("app:relaunch", () => {
  relaunchApp();
});

handle("open:url", ({ url }) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url);
  return true;
});

// ---------------------------------------------------------------------------
// 窗口与托盘
// ---------------------------------------------------------------------------

function iconPath() {
  return path.join(__dirname, "build", process.platform === "win32" ? "icon.ico" : "icon.png");
}

function createWindow({ hidden = false } = {}) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    title: "同舟智数",
    icon: fs.existsSync(iconPath()) ? iconPath() : undefined,
    show: !hidden,
    backgroundColor: "#eaf0f8",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.removeMenu();
  if (!hidden) mainWindow.maximize();
  mainWindow.loadFile(path.join(__dirname, "ui", "index.html"));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      mainWindow.hide();
      if (!store.get().trayHintShown && Notification.isSupported()) {
        new Notification({ title: "同舟智数仍在后台运行", body: "定时采集会照常执行。右键托盘图标可退出。" }).show();
        store.update((config) => {
          config.trayHintShown = true;
        });
      }
    }
  });
}

function showWindow() {
  if (!mainWindow) createWindow();
  mainWindow.show();
  mainWindow.focus();
}

function updateTray() {
  if (!tray) return;
  const schedule = store.get().schedule;
  tray.setToolTip(`同舟智数${collector.running ? " · 采集中" : ""}${schedule.enabled ? ` · 每天 ${schedule.times.join("、")}` : ""}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "打开同舟智数", click: showWindow },
    { type: "separator" },
    { label: collector.running ? "采集进行中…" : "立即采集并写入中台", enabled: !collector.running, click: () => startCollect({ mode: "upload" }).catch((error) => log("error", error.message)) },
    { label: "取消采集", enabled: Boolean(collector.running), click: () => collector.cancel() },
    { type: "separator" },
    { label: "退出", click: () => {
      quitting = true;
      app.quit();
    } },
  ]));
}

function createTray() {
  const image = fs.existsSync(path.join(__dirname, "build", "tray.png"))
    ? nativeImage.createFromPath(path.join(__dirname, "build", "tray.png"))
    : nativeImage.createEmpty();
  tray = new Tray(image);
  tray.on("click", showWindow);
  updateTray();
}

app.on("second-instance", showWindow);
app.on("before-quit", () => {
  stopGuardian?.();
  quitting = true;
  miaoshouSession.destroy();
});
app.on("window-all-closed", () => {
  /* 常驻托盘 */
});

app.whenReady().then(() => {
  const hidden = process.argv.includes("--hidden");
  createWindow({ hidden });
  createTray();
  if (agent.managed) agent.onManaged(true);
  setInterval(probeBridge, 60000).unref();
  scheduler.start();
  agent.start();
  miaoshouKeeper.start();
  log("info", `同舟智数 ${APP_VERSION} 已启动，数据目录：${dataDir}`);
  // 采集结果会先落盘再上传。启动后立即恢复未完成补传，并定期重试；
  // 这样即使上次因为断网、关机或中台短暂不可用退出，也不会丢数据。
  collector.flushUploadOutbox().catch((error) => log("warn", `恢复待补传数据失败：${error.message}`));
  const uploadRetryTimer = setInterval(() => {
    if (!collector.running) collector.flushUploadOutbox().catch((error) => log("warn", `自动补传失败：${error.message}`));
  }, 60_000);
  uploadRetryTimer.unref?.();
  // 启动时自动读取紫鸟店铺和中台店铺名单，用户不需要手动点。
  setTimeout(async () => {
    if (cli.path) await collector.refreshStores().then((list) => log("info", `读取到 ${list.length} 个紫鸟店铺`)).catch((error) => log("warn", `读取紫鸟店铺失败：${error.message}`));
    if (readToken()) await refreshZhongtaiShops().catch(() => {});
    mainWindow?.webContents.send("run-state", { running: Boolean(collector.running) });
  }, 1500);
});
