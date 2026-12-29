"use strict";

// 节点代理：让同舟智数作为「采集节点」接受中台采集中心管理。
// - 每分钟心跳：上报状态（在线、紫鸟、店铺、正在采集），领取中台的采集计划和命令；
// - 采集开始 / 结束时上报运行记录；日志批量回传；
// - 中台下发的「立即采集 / 重试」排队执行，不与正在进行的采集冲突。
// 中台连不上时照本地缓存的计划继续采集，恢复后补报运行记录。

const os = require("node:os");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 下一次定时采集时间（本机时区）。 */
function nextRunAt(schedule, now = new Date()) {
  if (!schedule?.enabled || !Array.isArray(schedule.times) || !schedule.times.length) return "";
  const candidates = [];
  for (const time of schedule.times) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(time));
    if (!match) continue;
    for (const offset of [0, 1]) {
      const at = new Date(now);
      at.setDate(at.getDate() + offset);
      at.setHours(Number(match[1]), Number(match[2]), 0, 0);
      if (at > now) candidates.push(at);
    }
  }
  candidates.sort((a, b) => a - b);
  return candidates[0] ? candidates[0].toISOString() : "";
}

class NodeAgent {
  constructor({ store, collector, cli, clientFactory, log = () => {}, runCollect, version = "", intervalMs = 60000, logFlushMs = 15000, miaoshou = null, updater = null }) {
    this.store = store;
    this.collector = collector;
    this.cli = cli;
    this.clientFactory = clientFactory;
    this.log = log;
    this.runCollect = runCollect;
    this.version = version;
    this.miaoshou = miaoshou;
    this.updater = updater;
    this.onMiaoshouPlanChanged = null;
    this.intervalMs = intervalMs;
    this.logFlushMs = logFlushMs;
    this.logQueue = [];
    this.pendingRuns = new Map();
    this.flushingRuns = null;
    this.timers = [];
    this.lastHeartbeat = null;
    this.lastError = "";
    this.progress = "";
    this.activity = {};
    this.probe = {};
    this.managed = this.store.get()?.node?.managed === true;
    this.onUnauthorized = null;
    this.onScheduleChanged = null;
  }

  enabled() {
    const config = this.store.get();
    return Boolean(config.node?.id && this.clientFactory().token);
  }

  start() {
    this.stop();
    const tick = () => {
      if (this.heartbeating) return;
      this.heartbeating = true;
      void this.heartbeat().catch(() => {}).finally(() => { this.heartbeating = false; });
    };
    this.timers.push(setInterval(tick, this.intervalMs));
    this.timers.push(setInterval(() => this.flushLogs().catch(() => {}), this.logFlushMs));
    setTimeout(tick, 3000);
  }

  stop() {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
  }

  /** main.js 的 log() 调用：缓存日志，定期批量上传。 */
  queueLog(line) {
    if (line.level === "debug") return;
    this.logQueue.push({ at: line.at, level: line.level, message: String(line.message).slice(0, 1000) });
    if (this.logQueue.length > 2000) this.logQueue.splice(0, this.logQueue.length - 2000);
  }

  setProgress(message, event = {}) {
    const next = String(message || "").slice(0, 200);
    const phase = event.phase === "order-report-cooldown" ? "rate_limit" : event.phase;
    const at = Date.now();
    const old = this.activity;
    const changed = old.phase !== phase || next !== this.progress || old.storeId !== event.storeId;
    this.activity = {
      sequence: (old.sequence || 0) + Number(changed), phase, storeId: event.storeId,
      at: changed ? at : old.at || at, waitUntil: event.waitUntil || "",
      storeStartedAt: !event.storeId ? 0 : old.storeId !== event.storeId || old.phase === "rate_limit" ? at : old.storeStartedAt || at,
      completed: event.index ?? old.completed ?? 0, total: event.total ?? old.total ?? 0,
    };
    this.progress = next;
  }

  storesForReport() {
    return this.collector.storeOverview().map((store) => {
      const target = store.targets[0] || {};
      return {
        storeId: store.storeId,
        storeName: store.storeName,
        platform: store.platform,
        site: store.site,
        enabled: store.enabled,
        shopName: target.shopName || "",
        shopKey: target.shopKey || "",
        matched: (!this.managed || store.targets.length === 1) && (!target.auto || Boolean(target.matched)),
        recovered: Boolean(target.recovered),
        lastStatus: store.last?.status || "",
        lastMessage: store.last?.message || "",
        failureCategory: store.last?.failureCategory || "",
      };
    });
  }

  commandInbox() {
    const config = this.store.get();
    return config.node?.id && config.commandInbox?.nodeId === config.node.id ? config.commandInbox.items || [] : [];
  }

  updateCommands(change) {
    const nodeId = this.store.get().node?.id;
    if (!nodeId) return;
    const items = this.commandInbox();
    this.store.update((config) => {
      const updated = change(items);
      const active = updated.filter((item) => ["accepted", "running"].includes(item.status));
      const done = updated.filter((item) => !["accepted", "running"].includes(item.status));
      config.commandInbox = { nodeId, items: [...active, ...done.slice(Math.max(0, done.length - Math.max(0, 100 - active.length)))] };
    });
  }

  status() {
    const config = this.store.get();
    const stores = this.storesForReport();
    const running = this.collector.running;
    return {
      version: this.version,
      commandProtocol: 1,
      managed: this.managed,
      scopedShopCommands: true,
      shopeeRebateHistory: true,
      commandReceipts: this.commandInbox().map(({ id, status, runId, message }) => ({ id, status, runId, message })),
      hostname: os.hostname(),
      platforms: [...new Set(stores.map((store) => store.platform).filter(Boolean))],
      running: Boolean(running),
      currentRun: running ? { ...this.activity, id: running.id, commandId: running.commandId, startedAt: running.startedAt, progress: this.progress } : null,
      health: {
        ...this.probe,
        recovery: this.recovery || "",
        scheduledAt: config.scheduledAt || "",
        uploadPendingSince: this.store.uploadOutbox?.()[0]?.createdAt || "",
        ziniaoCli: this.probe.bridge ? this.probe.bridge === "ok" : Boolean(this.cli.path) && !this.collector.nodeFailure,
        ziniaoMessage: this.probe.message || this.collector.nodeFailure?.message || (this.cli.path ? "" : "没有找到紫鸟 CLI"),
        nodeFailure: this.collector.nodeFailure,
        zhongtai: true,
      },
      stores,
      localSchedule: config.schedule,
      nextRunAt: nextRunAt(config.schedule),
      miaoshou: this.miaoshou ? this.miaoshou.report() : null,
      update: this.updater ? this.updater.status() : null,
    };
  }

  async heartbeat() {
    if (!this.enabled()) return null;
    const client = this.clientFactory();
    let response;
    let status;
    try {
      status = this.status();
      response = await client.agent("heartbeat", status);
      this.lastHeartbeat = new Date().toISOString();
      this.lastError = "";
    } catch (error) {
      this.lastError = error.message;
      if (error.status === 401 && this.onUnauthorized) this.onUnauthorized();
      return null;
    }
    this.managed = response.managed === true;
    if (this.store.get().node && Boolean(this.store.get().node.managed) !== this.managed) {
      this.store.update(config => { config.node.managed = this.managed; });
    }
    this.onManaged?.(this.managed);
    this.applyWindowRecovery(response.node);
    void this.collector.refreshMissingMappings?.(client, status.stores);
    this.applySchedule(response.schedule);
    this.applyQuality(response.quality);
    this.applyMiaoshou(response.miaoshou);
    if (response.miaoshouReviewSync) this.onMiaoshouReviewSync?.(client);
    if (this.updater) {
      // 能连上中台说明这个版本可用；随后看中台有没有给这台电脑安排新版本。
      this.updater.confirm();
      this.updater.consider(response.update || null).catch(() => {});
    }
    this.enqueueCommands(response.commands || []);
    await this.flushRuns();
    void this.drain().catch((error) => this.log("error", `采集队列恢复失败：${error.message}`));
    await this.flushLogs();
    void this.flushFailureEvidence(client);
    return response;
  }

  async flushFailureEvidence(client) {
    if (this.collector.running || this.flushingFailureEvidence || !this.store.failureEvidenceQueue) return;
    this.flushingFailureEvidence = true;
    try {
      const nodeId = this.store.get().node?.id;
      for (const item of this.store.failureEvidenceQueue().slice(0, 3)) {
        if (this.collector.running) break;
        if (item.nodeId === nodeId && Date.now() - item.at < 7 * 86_400_000) {
          try {
            await client.agent("evidence/failure-screenshot", item);
          } catch (error) {
            if (![400, 404, 413].includes(error.status)) break;
            this.log("warn", `采集失败截图未归档：${error.message}`);
          }
        }
        this.store.removeFailureEvidence(item.id);
      }
    } catch (error) {
      this.log("warn", `采集失败截图稍后补传：${error.message}`);
    } finally {
      this.flushingFailureEvidence = false;
    }
  }

  applyWindowRecovery(serverNode) {
    const node = this.store.get().node;
    if (!node?.id || serverNode?.id !== node.id) return;
    const enabled = serverNode.autoClosePendingWindow === true;
    if (Boolean(node.autoClosePendingWindow) === enabled) return;
    this.store.update((config) => { config.node.autoClosePendingWindow = enabled; });
    this.log("info", `中台${enabled ? "已启用" : "已关闭"}专用节点残留窗口自动关闭`);
  }

  applySchedule(schedule) {
    if (!schedule) return;
    const current = this.store.get().schedule;
    const next = { ...current, enabled: Boolean(schedule.enabled), times: schedule.times || current.times, lookbackDays: schedule.lookbackDays || current.lookbackDays, autoUpload: true, managed: true };
    const changed = JSON.stringify([current.enabled, current.times, current.lookbackDays, current.managed]) !== JSON.stringify([next.enabled, next.times, next.lookbackDays, true]);
    if (!changed) return;
    this.store.update((config) => {
      config.schedule = next;
    });
    this.log("info", `中台采集计划已更新：${next.enabled ? `每天 ${next.times.join("、")}，采集最近 ${next.lookbackDays} 天` : "已关闭定时采集"}`);
    if (this.onScheduleChanged) this.onScheduleChanged(next);
  }

  /** 中台下发的数据质量设置（页面核对、截图留证）。 */
  applyQuality(quality) {
    if (!quality || typeof quality !== "object") return;
    const current = this.store.get().quality || {};
    const next = { ...current, pageCheck: quality.pageCheck !== false, screenshot: quality.screenshot !== false };
    if (current.pageCheck === next.pageCheck && current.screenshot === next.screenshot) return;
    this.store.update((config) => {
      config.quality = next;
    });
  }

  /** 中台下发的妙手排单时间表：缓存到本地，变化时立即对齐一次。 */
  applyMiaoshou(plan) {
    if (!plan || typeof plan !== "object") return;
    const next = {
      assigned: Boolean(plan.assigned),
      checkSeconds: Number(plan.checkSeconds) || 120,
      rules: Array.isArray(plan.rules) ? plan.rules.map((rule) => ({
        ruleId: String(rule.ruleId || ""),
        name: String(rule.name || ""),
        onTime: String(rule.onTime || ""),
        offTime: String(rule.offTime || ""),
        override: rule.override && typeof rule.override === "object" ? { state: String(rule.override.state || ""), until: String(rule.override.until || "") } : null,
      })).filter((rule) => rule.ruleId) : [],
    };
    const current = this.store.get().miaoshou?.plan || null;
    if (JSON.stringify(current) === JSON.stringify(next)) return;
    this.store.update((config) => {
      config.miaoshou.plan = next;
    });
    if (next.assigned) this.log("info", `中台妙手排单时间表已更新：${next.rules.map((rule) => `${rule.name} ${rule.onTime}–${rule.offTime}${rule.override ? `（手动${rule.override.state === "on" ? "开启" : "关闭"}中）` : ""}`).join("；") || "没有托管规则"}`);
    else if (current?.assigned) this.log("info", "这台电脑不再负责妙手排单定时");
    if (this.onMiaoshouPlanChanged) this.onMiaoshouPlanChanged(next);
  }

  enqueueCommands(commands) {
    const known = new Set(this.commandInbox().map((item) => item.id));
    const fresh = [];
    for (const command of commands) {
      if (!command?.id || known.has(command.id)) continue;
      known.add(command.id);
      fresh.push(command);
    }
    if (!fresh.length) return;
    this.updateCommands((items) => [...items, ...fresh.map((command) => ({ ...command, status: "accepted" }))]);
    for (const command of fresh) {
      const kind = command.targetShopKey ? "店铺日报补采" : command.source === "quality" ? "数据质量自动补采" : command.fromRunId ? "重试失败店铺" : command.type === "collect" ? "立即采集" : "刷新店铺";
      this.log("info", `收到中台命令 ${command.id}：${kind}${command.storeIds ? `（${command.storeIds.length} 个店铺）` : ""}`);
    }
  }

  async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      while (true) {
        const command = this.commandInbox().find((item) => ["accepted", "running"].includes(item.status));
        if (!command) break;
        if (this.managed && this.probe.bridge !== "ok" && command.type !== "refresh-stores") break;
        if (this.shouldYield?.()) break;
        while (this.collector.running) await sleep(5000);
        if (this.shouldYield?.()) break;
        this.updateCommands((items) => items.map((item) => item.id === command.id ? { ...item, status: "running" } : item));
        await this.execute(command);
      }
    } finally {
      this.draining = false;
    }
  }

  async execute(command) {
    const client = this.clientFactory();
    const ack = async (status, extra = {}) => {
      if (status !== "running") this.updateCommands((items) => items.map((item) => item.id === command.id ? { ...item, status, ...extra } : item));
      return client.agent(`commands/${encodeURIComponent(command.id)}/ack`, { status, ...extra }).catch(() => null);
    };
    try {
      if (command.type === "refresh-stores") {
        const list = await this.collector.refreshStores();
        await ack("done", { message: `读取到 ${list.length} 个紫鸟店铺` });
        return;
      }
      if (command.type === "collect" || command.type === "collect-rebates") {
        if (this.managed && command.source === "quality" && !command.targetShopKey) {
          const prior = this.store.history().find(item => item.commandId === command.id);
          if (prior && !prior.finishedAt && !prior.incremental && prior.rowCount) {
            await this.collector.salvage(prior);
          }
          if (!command.createdAt || Date.now() - Date.parse(command.createdAt) > 86400000) {
            await ack("rejected", { message: "旧补采任务已失效，等待中台重新核对缺口" });
            return;
          }
          if (command.autoRepair) {
            const binding = this.storesForReport().find(s => s.storeId === command.storeIds?.[0] && s.enabled && s.matched);
            if (!binding?.shopKey || command.storeIds.length !== 1) {
              await ack("rejected", { message: "绑定已变化，等待重新核对" });
              return;
            }
            const checked = await client.agent("repair-check", { commandId: command.id, storeId: binding.storeId, shopKey: binding.shopKey });
            command = { ...command, dates: command.dates.filter(date => checked.dates.includes(date)) };
            if (!command.dates.length) {
              await ack("done", { message: "数据已完整或命令已失效，跳过" });
              return;
            }
          }
        }
        await ack("running");
        const result = await this.runCollect({
          storeIds: command.storeIds || null, dates: command.dates || null, mode: command.mode || "upload",
          refresh: command.refresh === true, repair: command.source === "quality",
          rebateHistory: command.type === "collect-rebates",
          trigger: command.type === "collect-rebates" ? "rebate_history" : command.source === "quality" && !command.targetShopKey ? "auto" : "command",
          commandId: command.id, targetShopKey: command.targetShopKey || "",
        });
        const completed = ["ok", "partial"].includes(result.status);
        await ack(completed ? "done" : "failed", {
          runId: result.id,
          message: result.upload?.ok === false ? result.upload.message : (result.nodeFailure?.message || `${result.rowCount} 行`),
        });
        return;
      }
      await ack("rejected", { message: "不支持的命令" });
    } catch (error) {
      this.log("error", `执行中台命令失败：${error.message}`);
      await ack("failed", { message: error.message });
    }
  }

  /** 采集开始 / 结束时调用；失败的上报会在下次心跳重试。 */
  reportRun(entry) {
    if (!this.enabled()) return;
    const { rows, ...run } = entry;
    this.pendingRuns.set(run.id, run);
    this.flushRuns().catch(() => {});
  }

  async flushRuns() {
    if (!this.enabled()) return;
    if (this.flushingRuns) {
      await this.flushingRuns;
      // A final run snapshot can arrive after the active flusher observed an
      // empty queue but before its promise is cleared.  Re-check after joining
      // so a caller never returns while that newer snapshot is still pending.
      if (this.pendingRuns.size && !this.reportFailed) return this.flushRuns();
      return;
    }
    if (!this.pendingRuns.size) return;
    this.reportFailed = false;
    this.flushingRuns = (async () => {
      const client = this.clientFactory();
      while (this.pendingRuns.size) {
        const batch = [...this.pendingRuns.entries()];
        for (const [id, run] of batch) {
          try {
            await client.agent("runs", { run });
            // 同一运行在请求途中可能由“进行中”更新为“已完成”；只删除实际已发送的版本。
            if (this.pendingRuns.get(id) === run) this.pendingRuns.delete(id);
          } catch {
            this.reportFailed = true;
            // 保留未上报版本，下次心跳继续补报。
            return;
          }
        }
      }
    })();
    try {
      await this.flushingRuns;
    } finally {
      this.flushingRuns = null;
    }
    if (this.pendingRuns.size && !this.reportFailed) return this.flushRuns();
  }

  async flushLogs() {
    if (!this.enabled() || !this.logQueue.length || this.flushingLogs) return;
    this.flushingLogs = true;
    const batch = this.logQueue.splice(0, 500);
    try {
      await this.clientFactory().agent("logs", { lines: batch });
    } catch {
      this.logQueue.unshift(...batch);
    } finally {
      this.flushingLogs = false;
    }
  }
}

module.exports = { NodeAgent, nextRunAt };
