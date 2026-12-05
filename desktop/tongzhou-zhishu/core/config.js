"use strict";

// 本地配置与运行记录（JSON 文件，原子写入）。位置：%APPDATA%\同舟智数\ 下。

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  zhongtai: { baseUrl: "https://gyl.tongzhoukuajing.com", tokenEnc: "", token: "" },
  ziniao: { cliPath: "", headless: false, closeAfter: true, retryPerStore: 1, storeTimeoutSec: 240 },
  schedule: { enabled: false, times: ["09:30"], lookbackDays: 3, includeToday: false, autoUpload: true },
  // 数据质量：采集后与 Shopee 后台页面核对「昨天」的数字，并截图留证（可由中台下发关闭）。
  quality: { pageCheck: true, screenshot: true },
  // 妙手排单定时：active = 这台电脑登录过妙手；plan = 中台下发的时间表（缓存在本地，中台连不上也照常执行）。
  miaoshou: { active: false, plan: null },
  templates: {},
  stores: {},
  storeCache: [],
  storeCacheAt: "",
  zhongtaiShops: [],
  zhongtaiUser: null,
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mergeDefaults(input) {
  const base = clone(DEFAULT_CONFIG);
  if (!input || typeof input !== "object") return base;
  return {
    ...base,
    ...input,
    zhongtai: { ...base.zhongtai, ...(input.zhongtai || {}) },
    ziniao: { ...base.ziniao, ...(input.ziniao || {}) },
    schedule: { ...base.schedule, ...(input.schedule || {}) },
    quality: { ...base.quality, ...(input.quality || {}) },
    miaoshou: { ...base.miaoshou, ...(input.miaoshou || {}) },
    templates: input.templates && typeof input.templates === "object" ? input.templates : {},
    stores: input.stores && typeof input.stores === "object" ? input.stores : {},
    storeCache: Array.isArray(input.storeCache) ? input.storeCache : [],
    zhongtaiShops: Array.isArray(input.zhongtaiShops) ? input.zhongtaiShops : [],
  };
}

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  let handle = null;
  try {
    handle = fs.openSync(temp, "w");
    fs.writeFileSync(handle, data);
    fs.fsyncSync(handle);
    fs.closeSync(handle);
    handle = null;
    fs.renameSync(temp, file);
  } finally {
    if (handle !== null) fs.closeSync(handle);
    try {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    } catch {
      /* best effort cleanup */
    }
  }
}

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`;
}

class ConfigStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, "config.json");
    this.historyFile = path.join(dir, "history.json");
    this.outboxFile = path.join(dir, "upload-outbox.json");
    this.checkpointsFile = path.join(dir, "collection-checkpoints.json");
    this.failureEvidenceFile = path.join(dir, "failure-evidence-outbox.json");
    this.resultsDir = path.join(dir, "results");
    this.data = this.load();
  }

  load() {
    try {
      return mergeDefaults(JSON.parse(fs.readFileSync(this.file, "utf8")));
    } catch {
      return mergeDefaults(null);
    }
  }

  save() {
    writeAtomic(this.file, JSON.stringify(this.data, null, 2));
  }

  get() {
    return this.data;
  }

  update(mutator) {
    const next = clone(this.data);
    mutator(next);
    const merged = mergeDefaults(next);
    writeAtomic(this.file, JSON.stringify(merged, null, 2));
    this.data = merged;
    return this.data;
  }

  upsertTemplate(template) {
    const id = template.id || newId("tpl");
    this.update((config) => {
      config.templates[id] = { ...template, id, updatedAt: new Date().toISOString() };
    });
    return this.data.templates[id];
  }

  deleteTemplate(id) {
    this.update((config) => {
      delete config.templates[id];
      for (const store of Object.values(config.stores)) if (store.templateId === id) store.templateId = "";
    });
  }

  upsertStore(store) {
    this.update((config) => {
      const current = config.stores[store.storeId] || {};
      const targets = (store.targets || current.targets || []).map((target) => ({ ...target, id: target.id || newId("tg") }));
      config.stores[store.storeId] = { ...current, ...store, targets };
    });
    return this.data.stores[store.storeId];
  }

  history() {
    try {
      return JSON.parse(fs.readFileSync(this.historyFile, "utf8"));
    } catch {
      return [];
    }
  }

  appendHistory(entry) {
    const { rows, ...meta } = entry;
    if (rows) this.saveResultRows(entry.id, rows);
    const list = [meta, ...this.history()].slice(0, 200);
    writeAtomic(this.historyFile, JSON.stringify(list, null, 2));
    return list;
  }

  updateHistory(id, patch) {
    const list = this.history().map((item) => (item.id === id ? { ...item, ...patch } : item));
    writeAtomic(this.historyFile, JSON.stringify(list, null, 2));
  }

  resultRows(id) {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.resultsDir, `${id}.json`), "utf8"));
    } catch {
      return [];
    }
  }

  saveResultRows(id, rows) {
    if (!id) throw new Error("result id is required");
    writeAtomic(path.join(this.resultsDir, `${id}.json`), JSON.stringify(Array.isArray(rows) ? rows : []));
  }

  uploadOutbox() {
    try {
      const value = JSON.parse(fs.readFileSync(this.outboxFile, "utf8"));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  upsertUploadJob(job) {
    if (!job?.id || !job?.runId) throw new Error("upload job id and runId are required");
    const now = new Date().toISOString();
    const list = this.uploadOutbox();
    const index = list.findIndex((item) => item.id === job.id);
    const next = {
      ...(index >= 0 ? list[index] : { createdAt: now, attempts: 0 }),
      ...job,
      updatedAt: now,
    };
    if (index >= 0) list[index] = next;
    else list.push(next);
    writeAtomic(this.outboxFile, JSON.stringify(list, null, 2));
    return next;
  }

  removeUploadJob(id) {
    const list = this.uploadOutbox().filter((item) => item.id !== id);
    writeAtomic(this.outboxFile, JSON.stringify(list, null, 2));
    return list;
  }

  failureEvidenceQueue() {
    try {
      const items = JSON.parse(fs.readFileSync(this.failureEvidenceFile, "utf8"));
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }

  queueFailureEvidence(record) {
    const items = this.failureEvidenceQueue().filter((item) => item.id !== record.id);
    writeAtomic(this.failureEvidenceFile, JSON.stringify([...items, record].slice(-20)));
  }

  removeFailureEvidence(id) {
    writeAtomic(this.failureEvidenceFile, JSON.stringify(this.failureEvidenceQueue().filter((item) => item.id !== id)));
  }

  collectionCheckpoints() {
    try {
      const value = JSON.parse(fs.readFileSync(this.checkpointsFile, "utf8"));
      return value && typeof value === "object" && value.items && typeof value.items === "object"
        ? value.items
        : {};
    } catch {
      return {};
    }
  }

  hasCollectionCheckpoint(key, minimumTemplateVersion = 0, { requireAdRebate = false } = {}) {
    const checkpoint = key && this.collectionCheckpoints()[key];
    return Boolean(checkpoint) && Number(checkpoint.templateVersion || 0) >= minimumTemplateVersion
      && (!requireAdRebate || checkpoint.adRebateChecked === true);
  }

  markCollectionCheckpoints(entries) {
    const list = (Array.isArray(entries) ? entries : []).filter((entry) => entry?.key);
    if (!list.length) return this.collectionCheckpoints();
    const now = new Date().toISOString();
    const items = this.collectionCheckpoints();
    for (const entry of list) {
      items[entry.key] = {
        ...(items[entry.key] || {}),
        ...entry,
        uploadedAt: entry.uploadedAt || now,
      };
    }
    writeAtomic(this.checkpointsFile, JSON.stringify({ version: 1, items }, null, 2));
    return items;
  }
}

module.exports = { ConfigStore, DEFAULT_CONFIG, mergeDefaults, newId, writeAtomic };
