// 采集中心：管理部署在各台（云）电脑上的同舟智数采集节点。
// - 节点用中台账号配对后拿到独立令牌（服务器只保存哈希），可单独停用；
// - 节点每分钟心跳：上报状态、领取采集计划和待执行命令；
// - 节点回传每次采集的运行记录与日志，中台可查看、重试、立即采集。
// 数据量很小（节点个位数~几十），用 JSON 文件持久化，写入做防抖与原子替换。

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { runtimeHealth } from "./collector-health.js";

export const COLLECTOR_ONLINE_WINDOW_MS = 3 * 60 * 1000;
const MAX_RUNS_PER_NODE = 200;
const MAX_LOGS_PER_NODE = 3000;
const MAX_COMMANDS_PER_NODE = 100;
const COMMAND_EXPIRE_MS = 24 * 60 * 60 * 1000;
const COMMAND_RECEIPT_LEASE_MS = 3 * 60 * 1000;
const COMMAND_FINAL_STATUSES = new Set(["done", "failed", "rejected", "expired"]);
const COMMAND_TYPES = new Set(["collect", "refresh-stores", "collect-rebates", "collect-wallet", "cleanup-windows"]);
const NODE_FAILURE_COOLDOWN_MS = 15 * 60 * 1000;

// The CLI can answer one probe between process-list timeouts. Avoid sending
// another automatic batch just because the node still has a heartbeat.
export function recentCollectorOutage(node, nowMs) {
  if (!node?.status?.managed) return null;
  const recent = (node.runs || []).filter(run => run.finishedAt)
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt)).slice(0, 3);
  if (recent.length !== 3) return null;
  const newest = Date.parse(recent[0].finishedAt);
  if (!(newest <= nowMs && nowMs - newest < NODE_FAILURE_COOLDOWN_MS)) return null;
  const stores = new Set();
  for (const run of recent) {
    const elapsed = newest - Date.parse(run.finishedAt);
    if (!(elapsed >= 0 && elapsed < NODE_FAILURE_COOLDOWN_MS) ||
        run.status !== "failed" || run.rowCount || !run.stores?.length) return null;
    for (const store of run.stores) {
      if (!store.storeId || store.rowCount ||
          !(store.stage === "bridge_preflight" && ["deferred", "bridge"].includes(store.failureCategory) ||
            store.stage === "window_open" && ["window", "bridge", "browser_session"].includes(store.failureCategory))) return null;
      stores.add(store.storeId);
    }
  }
  if (stores.size < 2) return null;
  return { at: recent[0].finishedAt, stage: "window_open", failureCategory: "bridge",
    message: "多家店连续三批无法连接紫鸟或打开窗口，暂缓自动补采，请检查云电脑负载和紫鸟连接。" };
}

function text(value, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

function nodeAlias(node) {
  if (typeof node.alias === "string") return node.alias;
  return node.name && node.name !== node.hostname && node.name !== "采集节点" ? node.name : "";
}

function nodeDisplayName(node) {
  return nodeAlias(node) || node.hostname || "采集节点";
}

function hashToken(token) {
  return createHash("sha256").update(String(token || "")).digest("hex");
}

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

export function normalizeSchedule(input = {}, fallback = {}) {
  const base = { enabled: false, times: ["09:30"], lookbackDays: 3, ...fallback };
  const times = Array.isArray(input.times)
    ? input.times.map((time) => text(time, 5)).filter((time) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(time)).map((time) => time.padStart(5, "0"))
    : base.times;
  const lookback = Number(input.lookbackDays ?? base.lookbackDays);
  return {
    enabled: input.enabled === undefined ? Boolean(base.enabled) : Boolean(input.enabled),
    times: [...new Set(times)].sort().slice(0, 12),
    lookbackDays: Number.isFinite(lookback) ? Math.min(31, Math.max(1, Math.round(lookback))) : 3,
  };
}

function sanitizeStores(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 500).map((store) => ({
    storeId: text(store.storeId, 40),
    storeName: text(store.storeName, 120),
    platform: text(store.platform, 40),
    site: text(store.site, 8),
    enabled: store.enabled !== false,
    shopName: text(store.shopName, 160),
    shopKey: text(store.shopKey, 200),
    matched: Boolean(store.matched),
    deviceState: ["missing","disabled","ready"].includes(store.deviceState) ? store.deviceState : "",
    tikTokSeller: /^\d{16,21}$/.test(store.tikTokSeller) ? String(store.tikTokSeller) : "",
    shopeeShopId: /^\d{7,20}$/.test(String(store.shopeeShopId || "")) ? String(store.shopeeShopId) : "",
    shopeeName: text(store.shopeeName, 160),
    shopeeRegion: text(store.shopeeRegion, 8),
    lastStatus: text(store.lastStatus, 20),
    lastMessage: text(store.lastMessage, 300),
    failureCategory: text(store.failureCategory, 40),
  })).filter((store) => store.storeId);
}

function sanitizeFailure(failure) {
  return failure && typeof failure === "object" ? {
    failureCategory: text(failure.failureCategory, 40),
    stage: text(failure.stage, 40),
    message: text(failure.message, 500),
    at: text(failure.at, 40),
  } : null;
}

function commandStatusForRun(run) {
  return ["ok", "partial"].includes(run.status) && run.upload?.ok !== false ? "done" : "failed";
}

function sanitizeRun(run = {}) {
  const stores = Array.isArray(run.stores) ? run.stores.slice(0, 500).map((store) => ({
    storeId: text(store.storeId, 40),
    storeName: text(store.storeName, 120),
    status: text(store.status, 20),
    message: text(store.message, 500),
    rowCount: Number(store.rowCount) || 0,
    failureCategory: text(store.failureCategory, 40),
    stage: text(store.stage, 40),
    skippedCheckpoints: Number(store.skippedCheckpoints) || 0,
  })) : [];
  const issues = Array.isArray(run.issues) ? run.issues.slice(0, 300).map((issue) => ({
    level: issue.level === "error" ? "error" : "warn",
    storeName: text(issue.storeName, 120),
    shopName: text(issue.shopName, 160),
    date: isDate(issue.date) ? issue.date : "",
    message: text(issue.message, 500),
    failureCategory: text(issue.failureCategory, 40),
    stage: text(issue.stage, 40),
  })) : [];
  const upload = run.upload && typeof run.upload === "object" ? {
    ok: Boolean(run.upload.ok),
    dryRun: Boolean(run.upload.dryRun),
    rowCount: Number(run.upload.rowCount) || 0,
    written: Number(run.upload.written) || 0,
    shopCount: Number(run.upload.shopCount) || 0,
    message: text(run.upload.message, 500),
    screenshots: Number(run.upload.screenshots) || 0,
    queued: Boolean(run.upload.queued),
    needsAttention: Boolean(run.upload.needsAttention),
    failureCategory: text(run.upload.failureCategory, 40),
  } : null;
  const pageChecks = Array.isArray(run.pageChecks) ? run.pageChecks.slice(0, 300).map((item) => ({
    storeName: text(item.storeName, 120),
    shopName: text(item.shopName, 160),
    date: isDate(item.date) ? item.date : "",
    status: ["match", "mismatch", "unchecked"].includes(item.status) ? item.status : "unchecked",
    message: text(item.message, 300),
  })) : [];
  return {
    id: text(run.id, 80),
    trigger: text(run.trigger, 20) || "manual",
    mode: text(run.mode, 20) || "upload",
    status: text(run.status, 20) || "running",
    startedAt: text(run.startedAt, 40),
    finishedAt: text(run.finishedAt, 40),
    dates: Array.isArray(run.dates) ? run.dates.filter(isDate).slice(0, 62) : [],
    rowCount: Number(run.rowCount) || 0,
    commandId: text(run.commandId, 80),
    nodeFailure: sanitizeFailure(run.nodeFailure),
    stores,
    issues,
    upload,
    pageChecks,
  };
}

function emptyState() {
  return { version: 1, nodes: {} };
}

export function createCollectorCenter({ filePath, now = () => Date.now(), saveDelayMs = 400 } = {}) {
  let state = emptyState();
  if (filePath && existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8"));
      if (parsed && typeof parsed.nodes === "object") state = { ...emptyState(), ...parsed };
    } catch (error) {
      console.error("[collector-center] failed to read state, starting empty", error);
    }
  }
  let saveTimer = null;

  function saveNow() {
    if (!filePath) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    mkdirSync(dirname(filePath), { recursive: true });
    const temp = `${filePath}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    renameSync(temp, filePath);
  }

  function scheduleSave() {
    if (!filePath || saveTimer) return;
    saveTimer = setTimeout(() => {
      try {
        saveNow();
      } catch (error) {
        console.error("[collector-center] save failed", error);
      }
    }, saveDelayMs);
    saveTimer.unref?.();
  }

  function nodeOrThrow(nodeId) {
    const node = state.nodes[nodeId];
    if (!node) {
      const error = new Error("采集节点不存在。");
      error.statusCode = 404;
      throw error;
    }
    return node;
  }

  function isoNow() {
    return new Date(now()).toISOString();
  }

  function expireCommands(node) {
    const cutoff = now() - COMMAND_EXPIRE_MS;
    for (const command of node.commands) {
      if ((command.status === "pending" || command.status === "delivered" ||
          (command.status === "running" && command.source === "quality" && node.status?.managed &&
           node.status.currentRun?.commandId !== command.id)) && Date.parse(command.createdAt) < cutoff) {
        command.status = "expired";
        command.finishedAt = isoNow();
      }
    }
    let excess = node.commands.length - MAX_COMMANDS_PER_NODE;
    if (excess > 0) {
      node.commands = node.commands.filter((command) => {
        if (!excess || !COMMAND_FINAL_STATUSES.has(command.status)) return true;
        excess -= 1;
        return false;
      });
    }
  }

  function reconcileRunning(node, receivedCommands = new Set()) {
    const current = node.status.currentRun;
    const records = node.runs.filter((run) => !run.finishedAt && run.status === "running");
    const runningCommands = node.commands.filter((command) => command.status === "running");
    const samples = node.missingRunHeartbeats || {};
    const missing = {};
    const isCurrent = (run, command) => Boolean(
      (run && (current?.id === run.id || receivedCommands.has(run.commandId))) ||
      (command && (current?.commandId === command.id || receivedCommands.has(command.id)))
    );
    function interrupted(key, activeAt) {
      const lastActivity = Date.parse(activeAt || "") || 0;
      if (now() - lastActivity < COLLECTOR_ONLINE_WINDOW_MS) return false;
      const previous = samples[key];
      const count = previous && now() - previous.at < 15000 ? previous.count : (previous?.count || 0) + 1;
      missing[key] = { count, at: previous && count === previous.count ? previous.at : now() };
      return count >= 3;
    }
    for (const run of records) {
      if (isCurrent(run) || !interrupted(run.id, run.receivedAt || run.startedAt)) continue;
      run.status = "failed";
      run.finishedAt = isoNow();
      const issue = { message: "采集中断，节点已连续确认该任务停止", failureCategory: "interrupted", stage: "node", at: run.finishedAt };
      run.nodeFailure = issue;
      run.issues = [...(run.issues || []), { level: "error", ...issue }];
      delete missing[run.id];
    }
    for (const command of runningCommands) {
      const run = node.runs.find((item) => item.id === command.runId || item.commandId === command.id);
      if (isCurrent(run, command)) continue;
      if (!run?.finishedAt && !interrupted(command.id, command.runningAt || command.deliveredAt || command.createdAt)) continue;
      if (run && !run.finishedAt) continue;
      command.status = run?.finishedAt ? commandStatusForRun(run) : "failed";
      command.finishedAt = run?.finishedAt || isoNow();
      command.message = run?.upload?.message || run?.nodeFailure?.message || "命令已中断，节点已连续确认任务停止";
      delete missing[command.id];
    }
    node.missingRunHeartbeats = missing;
  }

  function publicNode(node, { detail = false } = {}) {
    const lastSeen = Date.parse(node.lastSeenAt || "") || 0;
    const online = !node.disabled && lastSeen > 0 && now() - lastSeen < COLLECTOR_ONLINE_WINDOW_MS;
    const lastRun = node.runs[node.runs.length - 1] || null;
    const stores = node.status?.stores || [];
    return {
      id: node.id,
      name: nodeDisplayName(node),
      alias: nodeAlias(node),
      hostname: node.hostname,
      platforms: node.platforms,
      version: node.version,
      disabled: Boolean(node.disabled),
      pairedBy: node.pairedBy,
      pairedAt: node.pairedAt,
      lastSeenAt: node.lastSeenAt || "",
      online,
      schedule: node.schedule,
      autoClosePendingWindow: node.autoClosePendingWindow === true,
      windowPolicy: node.windowPolicy || { enabled:false, limit:1 },
      running: Boolean(node.status?.running),
      currentRun: node.status?.currentRun || null,
      health: node.status?.health || null,
      storeCount: stores.length,
      enabledStoreCount: stores.filter((store) => store.enabled).length,
      unmatchedStoreCount: stores.filter((store) => store.enabled && !store.matched).length,
      nextRunAt: node.status?.nextRunAt || "",
      update: node.status?.update || null,
      lastRun: lastRun ? {
        id: lastRun.id,
        status: lastRun.status,
        trigger: lastRun.trigger,
        startedAt: lastRun.startedAt,
        finishedAt: lastRun.finishedAt,
        rowCount: lastRun.rowCount,
        failedStores: lastRun.stores.filter((store) => store.status === "failed").length,
        storeCount: lastRun.stores.length,
        upload: lastRun.upload,
      } : null,
      commandProtocol: node.status?.commandProtocol || 0,
      shopeeRebateHistory: node.status?.shopeeRebateHistory === true,
      shopeeWallet: node.status?.shopeeWallet === true,
      shopeeRouting: node.status?.shopeeRouting === 1,
      tikTokRouting: node.status?.tikTokRouting === 1,
      tikTokRevision: node.status?.tikTokRevision || "",
      tikTokPending: node.status?.tikTokPending === true,
      storeListAt: node.status?.storeListAt || "",
      routeRevision: node.status?.routeRevision || "",
      pendingCommands: node.commands.filter((command) => command.status === "pending" || command.status === "delivered").length,
      ...(detail ? {
        resourceHistory:(node.resourceHistory || []).filter(p=>p.at>now()-86400000),
        stores,
        commands: node.commands.slice(-30).reverse(),
      } : {}),
    };
  }

  return {
    filePath,

    flush() {
      saveNow();
    },

    pairNode({ nodeId = "", name = "", hostname = "", platforms = [], version = "", pairedBy = "" } = {}) {
      const token = `tzcn_${randomBytes(24).toString("hex")}`;
      const existing = nodeId && state.nodes[nodeId] ? state.nodes[nodeId] : null;
      const id = existing ? existing.id : newId("node");
      const node = existing || {
        id,
        name: text(name, 60) || text(hostname, 60) || "采集节点",
        hostname: text(hostname, 120),
        platforms: [],
        version: "",
        schedule: normalizeSchedule({}),
        pairedAt: isoNow(),
        pairedBy: "",
        lastSeenAt: "",
        disabled: false,
        status: null,
        runs: [],
        logs: [],
        logSeq: 0,
        commands: [],
      };
      node.tokenHash = hashToken(token);
      node.alias = nodeAlias(node);
      node.hostname = text(hostname, 120) || node.hostname;
      node.platforms = Array.isArray(platforms) ? platforms.map((item) => text(item, 30)).filter(Boolean).slice(0, 10) : node.platforms;
      node.version = text(version, 30) || node.version;
      node.pairedBy = text(pairedBy, 80);
      node.pairedAt = isoNow();
      node.disabled = false;
      if (!existing && name) node.name = text(name, 60);
      state.nodes[id] = node;
      saveNow();
      return { node: publicNode(node), token };
    },

    authenticate(token) {
      const raw = String(token || "").trim();
      if (!raw.startsWith("tzcn_")) return null;
      const actual = Buffer.from(hashToken(raw));
      for (const node of Object.values(state.nodes)) {
        if (node.disabled || !node.tokenHash) continue;
        const expected = Buffer.from(node.tokenHash);
        if (expected.length === actual.length && timingSafeEqual(expected, actual)) return node;
      }
      return null;
    },

    heartbeat(nodeId, payload = {}) {
      const node = nodeOrThrow(nodeId);
      node.lastSeenAt = isoNow();
      node.version = text(payload.version, 30) || node.version;
      node.alias = nodeAlias(node);
      node.hostname = text(payload.hostname, 120) || node.hostname;
      if (Array.isArray(payload.platforms)) node.platforms = payload.platforms.map((item) => text(item, 30)).filter(Boolean).slice(0, 10);
      const oldRun = node.status?.currentRun;
      const sameProgress = oldRun && oldRun.id === payload.currentRun?.id &&
        oldRun.progress === text(payload.currentRun?.progress, 200) && oldRun.sequence === Number(payload.currentRun?.sequence || 0);
      const stores = sanitizeStores(payload.stores);
      node.status = {
        managed: payload.managed === true,
        commandProtocol: payload.commandProtocol === 1 ? 1 : 0,
        scopedShopCommands: payload.scopedShopCommands === true,
        shopeeRebateHistory: payload.shopeeRebateHistory === true,
        shopeeWallet: payload.shopeeWallet === true,
        shopeeRouting: payload.shopeeRouting === 1 ? 1 : 0,
        tikTokRouting: payload.tikTokRouting === 1 ? 1 : 0,
        tikTokRevision: text(payload.tikTokRevision,64),
        tikTokPending: payload.tikTokPending === true,
        storeListAt: text(payload.storeListAt, 40),
        routeRevision: text(payload.routeRevision, 64),
        running: Boolean(payload.running),
        currentRun: payload.currentRun && typeof payload.currentRun === "object" ? {
          id: text(payload.currentRun.id, 80),
          commandId: text(payload.currentRun.commandId, 80),
          startedAt: text(payload.currentRun.startedAt, 40),
          progress: text(payload.currentRun.progress, 200),
          phase: text(payload.currentRun.phase, 60), storeId: text(payload.currentRun.storeId, 40),
          sequence: Number(payload.currentRun.sequence || 0),
          progressedAt: sameProgress && oldRun.progressedAt || isoNow(),
          completed: Number(payload.currentRun.completed || 0), total: Number(payload.currentRun.total || 0),
          waitUntil: text(payload.currentRun.waitUntil, 40),
        } : null,
        health: payload.health && typeof payload.health === "object" ? {
          ...runtimeHealth(node,payload.health,stores,now()),
          ziniaoCli: Boolean(payload.health.ziniaoCli),
          bridge: text(payload.health.bridge, 30), checkedAt: text(payload.health.checkedAt, 40),
          uploadPendingSince: text(payload.health.uploadPendingSince, 40),
          recovery: text(payload.health.recovery, 180), scheduledAt: text(payload.health.scheduledAt, 40),
          ziniaoMessage: text(payload.health.ziniaoMessage, 300),
          nodeFailure: sanitizeFailure(payload.health.nodeFailure),
          zhongtai: payload.health.zhongtai !== false,
        } : null,
        stores,
        nextRunAt: text(payload.nextRunAt, 40),
        // 自动更新状态（同舟智数 0.5.1 起上报）。
        update: payload.update && typeof payload.update === "object" ? {
          current: text(payload.update.current, 20),
          shell: text(payload.update.shell, 20),
          source: text(payload.update.source, 10),
          enabled: Boolean(payload.update.enabled),
          state: text(payload.update.state, 20),
          target: text(payload.update.target, 20),
          lastError: text(payload.update.lastError, 300),
          lastFailure: payload.update.lastFailure && typeof payload.update.lastFailure === "object" ? { version: text(payload.update.lastFailure.version, 20), reason: text(payload.update.lastFailure.reason, 300), at: text(payload.update.lastFailure.at, 40) } : null,
        } : null,
      };
      // 节点第一次上报时，用它本地的计划初始化中台计划（之后以中台为准）。
      if (!node.scheduleInitialized && payload.localSchedule) {
        node.schedule = normalizeSchedule(payload.localSchedule, node.schedule);
        node.scheduleInitialized = true;
      }
      expireCommands(node);
      const receiptProtocol = payload.commandProtocol === 1;
      const received = new Set();
      if (receiptProtocol && Array.isArray(payload.commandReceipts)) {
        for (const receipt of payload.commandReceipts.slice(0, MAX_COMMANDS_PER_NODE)) {
          const command = node.commands.find((item) => item.id === receipt?.id);
          if (!command || COMMAND_FINAL_STATUSES.has(command.status)) continue;
          if (["accepted", "running"].includes(receipt.status)) {
            command.receivedAt ||= isoNow();
            if (command.status === "pending") {
              command.status = "delivered";
              command.deliveredAt ||= isoNow();
            }
            received.add(command.id);
          } else if (["done", "failed", "rejected"].includes(receipt.status)) {
            this.ackCommand(nodeId, command.id, receipt);
          }
        }
      }
      if (payload.running === false || (payload.running === true && node.status.currentRun?.id)) reconcileRunning(node, received);
      const commands = node.commands.filter((command) => (!command.targetShopKey || node.status.scopedShopCommands) &&
        (command.type !== "collect-wallet" || node.status.shopeeWallet) &&
        (command.type !== "collect-rebates" || node.status.shopeeRebateHistory) && (
        command.status === "pending" || (receiptProtocol && command.status === "delivered" && !received.has(command.id) &&
          now() - (Date.parse(command.deliveredAt || command.createdAt) || 0) >= COMMAND_RECEIPT_LEASE_MS)
      ));
      for (const command of commands) {
        command.status = "delivered";
        command.deliveredAt = isoNow();
      }
      scheduleSave();
      return {
        node: { id: node.id, name: nodeDisplayName(node), autoClosePendingWindow: node.autoClosePendingWindow === true,
          windowPolicy: node.windowPolicy || {enabled:false,limit:1} },
        schedule: node.schedule,
        commands: commands.map(({ id, type, storeIds, dates, mode, refresh, fromRunId, source, note, targetShopKey, createdAt, repairKeys }) => ({
          id, type, storeIds, dates, mode, createdAt, ...(repairKeys ? { autoRepair: true } : {}), ...(refresh === true ? { refresh: true } : {}), fromRunId, source: source || "", note: note || "",
          ...(targetShopKey ? { targetShopKey } : {}),
        })),
        serverTime: isoNow(),
      };
    },

    recordRun(nodeId, run) {
      const node = nodeOrThrow(nodeId);
      const clean = sanitizeRun(run);
      if (!clean.id) {
        const error = new Error("运行记录缺少 id。");
        error.statusCode = 400;
        throw error;
      }
      const index = node.runs.findIndex((item) => item.id === clean.id);
      if (index >= 0 && node.runs[index].finishedAt && !clean.finishedAt) return node.runs[index];
      clean.receivedAt = isoNow();
      if (index >= 0) node.runs[index] = clean;
      else node.runs.push(clean);
      if (node.runs.length > MAX_RUNS_PER_NODE) node.runs = node.runs.slice(-MAX_RUNS_PER_NODE);
      if (clean.commandId) {
        const command = node.commands.find((item) => item.id === clean.commandId);
        if (command && command.status !== "expired") {
          command.runId = clean.id;
          if (clean.finishedAt) {
            command.status = commandStatusForRun(clean);
            command.message = clean.upload?.ok === false ? clean.upload.message : (clean.nodeFailure?.message || `${clean.rowCount} 行`);
            command.finishedAt = clean.finishedAt;
          } else {
            command.status = "running";
            command.runningAt = isoNow();
          }
        }
      }
      scheduleSave();
      return clean;
    },

    appendLogs(nodeId, lines = []) {
      const node = nodeOrThrow(nodeId);
      const list = Array.isArray(lines) ? lines.slice(-500) : [];
      for (const line of list) {
        node.logSeq = (node.logSeq || 0) + 1;
        node.logs.push({
          seq: node.logSeq,
          at: text(line.at, 40) || isoNow(),
          level: ["error", "warn", "info"].includes(line.level) ? line.level : "info",
          message: text(line.message, 1000),
        });
      }
      if (node.logs.length > MAX_LOGS_PER_NODE) node.logs = node.logs.slice(-MAX_LOGS_PER_NODE);
      scheduleSave();
      return { accepted: list.length, lastSeq: node.logSeq };
    },

    ackCommand(nodeId, commandId, { status = "done", message = "", runId = "" } = {}) {
      const node = nodeOrThrow(nodeId);
      const command = node.commands.find((item) => item.id === commandId);
      if (!command) return null;
      // The run receipt can arrive before the acknowledgement and contains the upload outcome.
      const finalRun = node.runs.find((item) => item.commandId === command.id && item.finishedAt);
      if (finalRun || COMMAND_FINAL_STATUSES.has(command.status)) return command;
      command.status = ["running", "done", "failed", "rejected"].includes(status) ? status : "done";
      command.message = text(message, 500);
      if (runId) command.runId = text(runId, 80);
      if (command.status === "running") command.runningAt = isoNow();
      else command.finishedAt = isoNow();
      scheduleSave();
      return command;
    },

    listNodes() {
      return Object.values(state.nodes)
        .map((node) => publicNode(node))
        .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, "zh-CN"));
    },

    getNode(nodeId) {
      return publicNode(nodeOrThrow(nodeId), { detail: true });
    },

    updateNode(nodeId, patch = {}) {
      const node = nodeOrThrow(nodeId);
      if (patch.windowPolicy !== undefined) {
        const p = patch.windowPolicy;
        if (node.status?.health?.windowProtocol!==1 || typeof p?.enabled!=="boolean" || ![1,2].includes(p.limit))
          throw Object.assign(Error("请升级采集端，等待验证窗口上限可设为1或2"),{statusCode:409});
        node.windowPolicy = {enabled:p.enabled,limit:p.limit};
      }
      if (typeof patch.alias === "string") node.alias = text(patch.alias, 60);
      else if (typeof patch.name === "string" && text(patch.name, 60)) node.alias = text(patch.name, 60);
      if (patch.disabled !== undefined) node.disabled = Boolean(patch.disabled);
      if (typeof patch.autoClosePendingWindow === "boolean") node.autoClosePendingWindow = patch.autoClosePendingWindow;
      if (patch.schedule) {
        node.schedule = normalizeSchedule(patch.schedule, node.schedule);
        node.scheduleInitialized = true;
      }
      saveNow();
      return publicNode(node, { detail: true });
    },

    removeNode(nodeId) {
      nodeOrThrow(nodeId);
      delete state.nodes[nodeId];
      saveNow();
      return true;
    },

    createCommand(nodeId, { repairKeys, type = "collect", storeIds = null, dates = null, mode = "upload", refresh = false, fromRunId = "", createdBy = "", source = "", note = "", targetShopKey = "" } = {}) {
      const node = nodeOrThrow(nodeId);
      if (!COMMAND_TYPES.has(type)) {
        const error = new Error("不支持的命令。");
        error.statusCode = 400;
        throw error;
      }
      if (type === "cleanup-windows") {
        if (!publicNode(node).online || node.status?.health?.windowProtocol!==1 ||
            !node.autoClosePendingWindow || !node.status?.health?.windows || storeIds || dates || refresh ||
            targetShopKey || mode!=="upload" || fromRunId || source)
          throw Object.assign(Error("仅支持已在线并启用安全回收的新版节点，不能指定窗口"),{statusCode:409});
        const pending=node.commands.find(c=>c.type===type && !COMMAND_FINAL_STATUSES.has(c.status));
        if (pending && now()-Date.parse(pending.createdAt)<1800000) return pending;
      }
      if (node.disabled) {
        const error = new Error("节点已停用。");
        error.statusCode = 409;
        throw error;
      }
      if (targetShopKey && (!node.status?.scopedShopCommands || type !== "collect" || mode !== "upload" ||
        !Array.isArray(storeIds) || storeIds.length !== 1 || !text(storeIds[0], 40) ||
        !Array.isArray(dates) || dates.length !== 1 || !isDate(dates[0]))) {
        const error = new Error("按日报补采需要支持该操作的采集节点，以及一家明确映射的店铺和一天日期。");
        error.statusCode = 409;
        throw error;
      }
      if (refresh === true && (type !== "collect" || mode !== "upload" || !Array.isArray(storeIds) ||
        storeIds.length !== 1 || !text(storeIds[0], 40) || !Array.isArray(dates) ||
        !dates.length || dates.length > 62 || !dates.every(isDate))) {
        const error = new Error("历史重新采集需要明确指定一家店铺及日期，并使用写入模式。");
        error.statusCode = 400;
        throw error;
      }
      if (type === "collect-wallet" && (source !== "wallet" || !node.status?.shopeeWallet ||
          !Array.isArray(storeIds) || !storeIds.length || storeIds.length > 100 || dates || refresh || targetShopKey || mode !== "upload")) {
        throw Object.assign(new Error("请从店铺余额页面发起采集"), {statusCode:403});
      }
      if (type === "collect-rebates") {
        const supported = new Set((node.status?.stores || [])
          .filter(store => store.enabled && store.matched && store.shopKey && /shopee/i.test(store.platform))
          .map(store => store.storeId));
        if (!node.status?.shopeeRebateHistory || mode !== "upload" || dates !== null || refresh || targetShopKey ||
          !Array.isArray(storeIds) || storeIds.length < 1 || storeIds.length > 12 ||
          new Set(storeIds).size !== storeIds.length || !storeIds.every(id => supported.has(id))) {
          const error = new Error("历史返现需要支持该操作的节点及最多 12 家已绑定的 Shopee 店铺。");
          error.statusCode = 409;
          throw error;
        }
      }
      expireCommands(node);
      if (node.commands.length >= MAX_COMMANDS_PER_NODE && node.commands.every((command) => !COMMAND_FINAL_STATUSES.has(command.status))) {
        const error = new Error("该节点的采集队列已满，请等待现有任务执行后再补采。");
        error.statusCode = 429;
        throw error;
      }
      const command = {
        id: newId("cmd"),
        ...(repairKeys ? { repairKeys } : {}),
        type,
        storeIds: Array.isArray(storeIds) && storeIds.length ? storeIds.map((id) => text(id, 40)).filter(Boolean).slice(0, 500) : null,
        dates: Array.isArray(dates) && dates.length ? dates.filter(isDate).slice(0, 62) : null,
        mode: mode === "preview" ? "preview" : "upload",
        ...(refresh === true ? { refresh: true } : {}),
        ...(targetShopKey ? { targetShopKey: text(targetShopKey, 200) } : {}),
        fromRunId: text(fromRunId, 80),
        createdBy: text(createdBy, 80),
        source: text(source, 20),
        note: text(note, 300),
        createdAt: isoNow(),
        status: "pending",
      };
      node.commands.push(command);
      expireCommands(node);
      saveNow();
      return command;
    },

    /** 重试某次运行里失败（或部分失败）的店铺，日期沿用那次运行。 */
    retryRun(nodeId, runId, { createdBy = "", storeIds = null } = {}) {
      const node = nodeOrThrow(nodeId);
      const run = node.runs.find((item) => item.id === runId);
      if (!run) {
        const error = new Error("运行记录不存在。");
        error.statusCode = 404;
        throw error;
      }
      if (run.upload?.queued && !run.upload.ok) {
        const error = new Error("已有采集结果在待补传队列，请先完成补传，再重试未采集的店铺。");
        error.statusCode = 409;
        throw error;
      }
      const targets = Array.isArray(storeIds) && storeIds.length
        ? storeIds
        : run.stores.filter((store) => store.status === "failed" || store.status === "partial").map((store) => store.storeId);
      if (!targets.length) {
        const error = new Error("这次采集没有失败的店铺。");
        error.statusCode = 400;
        throw error;
      }
      const original = node.commands.find(command => command.id === run.commandId);
      return this.createCommand(nodeId, {
        type: run.trigger === "rebate_history" ? "collect-rebates" : "collect",
        storeIds: targets, dates: run.trigger === "rebate_history" ? null : run.dates,
        mode: run.mode === "preview" ? "preview" : "upload",
        refresh: original?.refresh === true, fromRunId: runId, createdBy,
        targetShopKey: original?.targetShopKey, source: original?.targetShopKey ? original.source : "",
      });
    },

    /** 所有节点上报的紫鸟店铺（带节点在线状态），数据质量用它找「哪个节点负责哪个店铺」。 */
    storeIndex() {
      const list = [];
      for (const node of Object.values(state.nodes)) {
        const summary = publicNode(node);
        const at = now();
        const failure = summary.health?.nodeFailure;
        const nodeFailure = failure && at - Date.parse(failure.at) < NODE_FAILURE_COOLDOWN_MS
          ? failure : recentCollectorOutage(node, at);
        for (const store of node.status?.stores || []) {
          list.push({
            ...store,
            nodeId: node.id,
            nodeName: summary.name,
            online: summary.online,
            disabled: summary.disabled,
            running: summary.running,
            managed: node.status?.managed === true,
            bridgeDown: ["down", "login", "missing", "checking"].includes(summary.health?.bridge),
            scopedShopCommands: node.status?.scopedShopCommands === true,
            nodeFailure,
            lastSeenAt: summary.lastSeenAt,
          });
        }
      }
      return list;
    },

    /** 节点上还没执行完的命令（可按来源过滤，例如数据质量自动补采）。 */
    activeCommands(nodeId, { source = "" } = {}) {
      const node = state.nodes[nodeId];
      if (!node) return [];
      expireCommands(node);
      return node.commands.filter((command) => ["pending", "delivered", "running"].includes(command.status) && (!source || command.source === source));
    },

    getRuns(nodeId, { limit = 50 } = {}) {
      const node = nodeOrThrow(nodeId);
      return node.runs.slice(-Math.min(200, Math.max(1, limit))).reverse();
    },

    getLogs(nodeId, { afterSeq = 0, limit = 500 } = {}) {
      const node = nodeOrThrow(nodeId);
      const after = Number(afterSeq) || 0;
      const lines = node.logs.filter((line) => line.seq > after);
      return { lines: lines.slice(-Math.min(2000, Math.max(1, limit))), lastSeq: node.logSeq || 0 };
    },
  };
}
