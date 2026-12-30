import { createHmac, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { encryptOzonApiKey, decryptOzonApiKey } from "./ozon-integration-db.js";
import { probeShopAuth, ProbeError } from "./shop-auth-probe.js";

const day = 86400000;
const batchLifetime = 15 * 60000;
const text = (value) => (typeof value === "string" ? value.trim() : "");
const fold = (value) => text(value).normalize("NFKC").toLowerCase();
const key = (row) => row.platform + ":" + fold(row.code);
export class AuthError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}
function check(ok, message, status) {
  if (!ok) throw new AuthError(message, status);
}
function current(ok) {
  check(ok, "授权或关联档案已变化，请刷新后重新核验。", 409);
}
function message(error) {
  return error instanceof AuthError ? error.message : "验证未完成，请稍后重试。";
}
function platformOf(value) {
  const token = fold(value).replace(/[\s_-]/g, "");
  return token === "wildberries" || token === "wb" ? "wb" : token === "ozon" ? "ozon" : "";
}
function daysLeft(expiresAt, now) {
  const diff = Date.parse(expiresAt) - now;
  return Number.isFinite(diff) ? Math.max(0, Math.ceil(diff / day)) : null;
}
export function expiryNotice(days) {
  if (days === null || days > 30) return "";
  if (days <= 0) return "平台授权已过期";
  if (days === 1) return "平台授权将在 24 小时内到期";
  return "平台授权剩 " + days + " 天";
}

function inputRow(raw) {
  check(["wb", "ozon"].includes(raw?.platform), "请选择 Ozon 或 WB。");
  const row = { platform: raw.platform, registerOnly: raw.registerOnly === true };
  for (const field of [
    "code",
    "name",
    "shopCode",
    "clientId",
    "apiKey",
    "adClientId",
    "adSecret",
    "legacyId",
    "tokenType",
    "token",
  ]) {
    const max = { token: 8192, apiKey: 4096, adSecret: 4096, code: 80 }[field] || 160;
    check(raw[field] == null || typeof raw[field] === "string", "字段格式不正确。");
    row[field] = text(raw[field]);
    check(row[field].length <= max && !/[\u0000-\u001f\u007f]/u.test(row[field]), "字段过长或包含换行，请检查。");
  }
  check(row.code, "请填写店铺编号。");
  row.shopCode = row.shopCode.toUpperCase();
  const wb = row.token || row.tokenType;
  const ozon = row.apiKey || row.legacyId || row.clientId || row.adSecret || row.adClientId;
  check(row.platform === "wb" ? !ozon : !wb, "请使用对应平台的授权字段。");
  check(!row.registerOnly || (!wb && !ozon), "仅登记时请勿提交凭据。");
  check(!row.legacyId || !(row.apiKey || row.clientId), "引用原连接时请勿同时填写卖家凭据。");
  check(Boolean(row.adSecret) === Boolean(row.adClientId), "请同时填写广告 Client ID 和 Client Secret。");
  check(Boolean(row.apiKey) === Boolean(row.clientId), "请同时填写卖家 Client ID 和 API Key。");
  if (row.token) check(["personal", "basic", "service"].includes(row.tokenType), "请选择 WB 令牌类型。");
  return row;
}

// The permanent key for an authorization is an internal ID. Its seller, historical
// shop identity and advertising account cannot be silently reassigned by import.
function conflicts(row, other) {
  if (row.shopCode && row.shopCode === other.shopCode) return "该中台档案已被其他记录关联。";
  if (row.platform !== other.platform) return "";
  if (key(row) === key(other)) return "同一批次或已有记录中存在重复编号。";
  const sellerKey = (id) => fold(id).replace(/^0+(?=\d+$)/, "");
  if (row.sellerId && sellerKey(row.sellerId) === sellerKey(other.sellerId)) return "该卖家身份已被其他记录使用。";
  if (row.adClientId && fold(row.adClientId) === fold(other.adClientId)) return "广告账号已被其他记录使用。";
  return "";
}
function unique(row, rows) {
  for (const other of rows)
    if (other.id !== row.id) {
      const error = conflicts(row, other);
      check(!error, error, 409);
    }
}

export function createShopAuthorizations({ path, secret, legacyStores, probe = probeShopAuth, clock = Date.now }) {
  check(text(secret).length >= 16, "缺少集成密钥。");
  const storageKey = createHmac("sha256", secret).update("shop-authorizations/v1").digest("hex");
  const pending = new Map();
  const verifying = new Set();
  const now = () => new Date(clock()).toISOString();
  let state;
  // Single API writer, like the shop registry. The complete snapshot, including
  // the audit trail, is authenticated. A damaged snapshot must not be overwritten.
  function load() {
    if (!state) {
      const data = existsSync(path)
        ? JSON.parse(decryptOzonApiKey(JSON.parse(readFileSync(path, "utf8")), storageKey))
        : { version: 1, rows: [], events: [] };
      check(data.version === 1 && Array.isArray(data.rows) && Array.isArray(data.events), "平台授权存储异常。", 503);
      state = data;
    }
    return state;
  }
  function save(changes, actor) {
    const next = new Map(load().rows.map((r) => [r.id, r]));
    const events = changes.map(({ row, action }) => {
      next.set(row.id, row);
      return { actor: actor.name, actorId: actor.id, at: now(), action, platform: row.platform, code: row.code };
    });
    const data = { version: 1, rows: [...next.values()], events: [...events, ...state.events] };
    const tmp = path + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(tmp, JSON.stringify(encryptOzonApiKey(JSON.stringify(data), storageKey)), {
        mode: 0o600,
        flag: "wx",
      });
      renameSync(tmp, path);
      state = data;
    } finally {
      if (existsSync(tmp)) unlinkSync(tmp);
    }
  }
  const fingerprint = (store) =>
    createHmac("sha256", storageKey)
      .update(JSON.stringify([store.id, store.clientId, store.apiKey]))
      .digest("hex");
  function legacy(row) {
    const store = legacyStores().find((s) => s.id === row.legacyId);
    check(store?.apiKey && store.clientId && store.enabled !== false, "原 Ozon 连接不存在或已停用，请核对履约连接。");
    check(!row.sellerId || row.sellerId === store.clientId, "原 Ozon 卖家身份已变化，请核对店铺。");
    return store;
  }
  function project(r) {
    const {
      id,
      version,
      platform,
      code,
      name,
      shopCode,
      legacyId,
      sellerId,
      sellerName,
      adClientId,
      tokenType,
      status,
      expiresAt,
      checkedAt,
      adCheckedAt,
      capabilities,
      warning,
      error,
      adError,
    } = r;
    const result = {
      id,
      version,
      platform,
      code,
      name,
      shopCode,
      legacyId,
      sellerId,
      sellerName,
      adClientId,
      tokenType,
      status,
      expiresAt,
      checkedAt,
      adCheckedAt,
      capabilities,
      warning,
      error,
      adError,
      daysLeft: daysLeft(expiresAt, clock()),
    };
    if (legacyId && status === "active") {
      try {
        if (fingerprint(legacy(r)) !== r.legacyStamp) throw new AuthError("原连接已换钥，请重新验证。");
      } catch (e) {
        result.error = message(e);
        result.daysLeft = null;
        result.expiresAt = "";
        result.capabilities = [];
        result.checkedAt = "";
      }
    }
    return result;
  }
  function list() {
    const { rows, events } = load();
    return {
      ok: true,
      rows: rows.map(project),
      events: events.slice(0, 500),
      legacy: legacyStores().map(({ id, name, clientId, enabled }) => ({
        id,
        name,
        clientId,
        enabled: enabled !== false,
      })),
    };
  }
  function reminders(allowed) {
    const notices = [];
    for (const row of load().rows) {
      if (row.status !== "active" || !allowed(row.shopKey, row.shopCode)) continue;
      const { daysLeft: days, error, adError } = project(row);
      const notice = [error || adError ? "平台授权需要复核" : "", expiryNotice(days)].filter(Boolean).join("，");
      if (notice) notices.push({ shopCode: row.shopCode, shopKey: row.shopKey, days, notice });
    }
    return notices;
  }
  async function verifyPart(row, advertising, rechecking = false) {
    try {
      if (advertising) {
        const { ad } = await probe(
          { platform: "ozon", adClientId: row.adClientId, adSecret: row.creds.adSecret },
          { now: clock() },
        );
        check(ad?.id && ad.id === row.adClientId, "广告账户核验失败。");
        return { adCheckedAt: now(), adError: "" };
      }
      const store = row.legacyId ? legacy(row) : null;
      const legacyStamp = store ? fingerprint(store) : "";
      const { seller } = await probe(
        row.platform === "wb"
          ? { platform: "wb", token: row.creds.token, tokenType: row.tokenType }
          : { platform: "ozon", clientId: store?.clientId || row.sellerId, apiKey: store?.apiKey || row.creds.apiKey },
        { now: clock() },
      );
      check(
        seller?.id && (!row.sellerId || fold(row.sellerId) === fold(seller.id)),
        "卖家身份与原记录不一致，已阻止覆盖。",
      );
      if (store) current(legacyStamp === fingerprint(legacy(row)));
      const previousExpiry = rechecking && row.legacyStamp === legacyStamp && !seller.expiresAt && row.expiresAt;
      return {
        sellerId: seller.id,
        sellerName: seller.name,
        expiresAt: seller.expiresAt || previousExpiry || "",
        checkedAt: now(),
        capabilities: seller.capabilities,
        warning: (seller.warning || "") + (previousExpiry ? "显示上次取得的到期时间。" : ""),
        error: "",
        legacyStamp,
      };
    } catch (error) {
      if (error instanceof AuthError) throw error;
      if (error instanceof ProbeError) throw new AuthError(error.message);
      const errors = {
        unauthorized: "授权无效或已过期。",
        forbidden: "缺少读取权限。",
        rate_limit: "平台限流，请稍后重试。",
        unavailable: "平台暂时无法访问，请稍后重试。",
        invalid: "凭据、类型或返回身份无效。",
      };
      throw new AuthError(
        (advertising ? "广告" : "卖家") +
          (Object.hasOwn(errors, error?.code) ? errors[error.code] : "核验失败，请检查配置。"),
      );
    }
  }
  function checkLink(row, directory) {
    if (!row.shopCode) return;
    const shop = directory.get(row.shopCode);
    check(
      shop && shop.status !== "history" && platformOf(shop.platform) === row.platform,
      "未找到同平台的当前店铺档案，请核对中台编号。",
    );
    current(!row.shopKey || row.shopKey === shop.key);
    row.shopKey = shop.key;
  }
  function plan(raw, batch, directory) {
    const r = inputRow(raw);
    const old = load().rows.find((s) => key(s) === key(r));
    if (raw.id || raw.version !== undefined) current(old && old.id === raw.id && old.version === raw.version);
    check(!old || !r.registerOnly, "编号已存在，仅登记不会更新原记录。");
    check(!old?.shopCode || !r.shopCode || old.shopCode === r.shopCode, "已有店铺关联不能通过导入更换。");
    check(!old?.sellerId || !r.clientId || old.sellerId === r.clientId, "无法更换卖家身份，请核对编号。");
    check(!old?.adClientId || !r.adClientId || old.adClientId === r.adClientId, "无法更换已绑定的广告身份。");
    const row = old
      ? { ...old, creds: { ...old.creds } }
      : {
          id: randomUUID(),
          version: 0,
          code: r.code,
          platform: r.platform,
          name: "",
          shopCode: "",
          shopKey: "",
          sellerId: "",
          sellerName: "",
          adClientId: "",
          legacyId: "",
          status: "registered",
          creds: {},
          expiresAt: "",
          checkedAt: "",
          adCheckedAt: "",
          capabilities: [],
          warning: "",
          error: "",
          adError: "",
        };
    row.name = r.name || row.name || r.code;
    row.shopCode = r.shopCode || row.shopCode;
    checkLink(row, directory);
    const sellerChanged = Boolean(r.token || r.apiKey || r.legacyId);
    if (r.tokenType) check(r.token, "请填写完整 WB 令牌。");
    const adChanged = Boolean(r.adSecret);
    const linking = Boolean(row.shopCode && (!old?.shopCode || (!old.sellerId && sellerChanged)));
    if (!r.registerOnly) {
      check(sellerChanged || (old && ["active", "paused"].includes(old.status)), "请填写完整卖家凭据或选择原连接。");
      if (r.token) {
        check(batch.wbConfirmed === true, "请确认 WB 令牌类型及适用主体。");
        row.tokenType = r.tokenType;
        row.creds.token = r.token;
      }
      if (r.legacyId || r.apiKey) {
        row.legacyId = r.legacyId;
        row.sellerId = r.clientId || legacy(row).clientId;
        row.creds.apiKey = r.apiKey;
      }
      if (adChanged) {
        row.creds.adSecret = r.adSecret;
        row.adClientId = r.adClientId;
      }
      if (row.status !== "paused") row.status = "active";
    }
    unique(row, state.rows);
    row.version++;
    return {
      row,
      sellerChanged,
      adChanged,
      linking,
      action: r.registerOnly ? "仅登记" : old ? "更新授权" : "新增授权",
    };
  }

  function rejectDuplicates(items) {
    const valid = items.filter((i) => i.row && !i.error);
    for (let i = 0; i < valid.length; i++)
      for (let j = i + 1; j < valid.length; j++) {
        const error = conflicts(valid[i].row, valid[j].row);
        if (error) valid[i].error = valid[j].error = error;
      }
  }
  function snapshot(job) {
    return {
      ticket: job.ticket,
      done: job.done,
      rows: job.items.map(({ index, row, pending, error, action, adChanged, linking }) => {
        const { code, name, platform, shopCode, sellerId, sellerName, adClientId, expiresAt, warning } = row || {};
        const hints = [
          warning,
          adChanged && "广告密钥可用不代表归属已确认，请核对广告账号。",
          row?.status === "paused" && "保留停用状态。",
          row?.legacyId && "只引用履约授权，不修改原连接。",
        ];
        return {
          index,
          linking: !!linking,
          code: code || "",
          name: name || "",
          platform: platform || job.platform,
          shopCode: shopCode || "",
          sellerId: sellerId || "",
          sellerName: sellerName || "",
          adClientId: adClientId || "",
          expiresAt: expiresAt || "",
          warning: hints.filter(Boolean).join(" "),
          error,
          pending,
          action: action || "核对",
        };
      }),
    };
  }

  function discard(job) {
    clearTimeout(job.timer);
    pending.delete(job.ticket);
    job.items = [];
  }
  // One bounded queue per importer. Never write preview credentials to a file.
  async function run(job, authorized) {
    for (const item of job.items) {
      if (!pending.has(job.ticket)) return;
      if (!authorized()) return discard(job);
      if (item.error) continue;
      try {
        if (item.sellerChanged) {
          Object.assign(item.row, await verifyPart(item.row, false));
          if (!pending.has(job.ticket) || !authorized()) return discard(job);
        }
        if (item.adChanged) {
          Object.assign(item.row, await verifyPart(item.row, true));
          if (!pending.has(job.ticket) || !authorized()) return discard(job);
        }
        unique(item.row, load().rows);
      } catch (e) {
        item.error = message(e);
      }
      item.pending = false;
    }
    if (!pending.has(job.ticket) || !authorized()) return discard(job);
    rejectDuplicates(job.items);
    job.done = true;
  }
  function preview(batch, actor, directory, authorized) {
    check(Array.isArray(batch.rows) && batch.rows.length && batch.rows.length <= 50, "每次请提交 1 至 50 家店铺。");
    check(
      pending.size < 32 && [...pending.values()].filter((j) => j.owner === actor.id).length < 4,
      "预览过多，请先关闭旧预览或稍后再试。",
      429,
    );
    const items = batch.rows.map((raw, index) => {
      try {
        return { index, ...plan(raw, batch, directory), pending: true, error: "" };
      } catch (e) {
        const platform = raw?.platform === "wb" ? "wb" : "ozon";
        const code = text(raw?.code).slice(0, 80);
        return { index, row: { platform, code }, error: message(e), pending: false };
      }
    });
    rejectDuplicates(items);
    for (const item of items) if (item.error) item.pending = false;
    const job = {
      ticket: randomUUID(),
      owner: actor.id,
      platform: batch.rows[0]?.platform === "wb" ? "wb" : "ozon",
      items,
      done: false,
    };
    job.timer = setTimeout(() => discard(job), batchLifetime).unref();
    pending.set(job.ticket, job);
    void run(job, authorized).catch(() => discard(job));
    return snapshot(job);
  }

  function ticket(command, actor) {
    const job = pending.get(command.ticket);
    check(job && job.owner === actor.id, "预览不存在或已失效，请重新核验。", 409);
    if (command.action === "cancel") {
      discard(job);
      return { ok: true };
    }
    if (command.action === "poll") return snapshot(job);
    return job;
  }
  function confirm(command, actor, directory) {
    const job = ticket(command, actor);
    const indexes = command.indexes;
    check(job.done, "验证尚未结束。", 409);
    check(
      Array.isArray(indexes) && indexes.length && indexes.length <= 50 && new Set(indexes).size === indexes.length,
      "请选择已验证的店铺，每行仅可选择一次。",
    );
    const changes = indexes.map((index) => {
      const item = Number.isInteger(index) && job.items[index];
      check(item && !item.error && !item.pending, "请勿选择未通过核验的记录。");
      const { row, action } = item;
      check(!item.linking || command.linkConfirmed === true, "请核对卖家与中台店铺档案。");
      check(!row.adClientId || command.adConfirmed === true, "请核对广告账户归属后确认。");
      const old = load().rows.find((r) => r.id === row.id);
      current((old?.version || 0) + 1 === row.version);
      unique(row, state.rows);
      checkLink(row, directory);
      if (row.legacyId) current(row.legacyStamp === fingerprint(legacy(row)));
      if (item.sellerChanged && row.expiresAt) check(Date.parse(row.expiresAt) > clock(), "预览期间凭据已过期。", 409);
      return { row, action: action + (item.linking ? " · 关联 " + row.shopCode : "") };
    });
    save(changes, actor);
    discard(job);
    return list();
  }
  async function change({ id, version, action }, actor, authorized) {
    const old = load().rows.find((r) => r.id === id);
    current(old && old.version === version);
    const row = { ...old, version: version + 1 };
    const labels = {
      unlink: "解除档案关联",
      removeAd: "撤销广告授权",
      pause: "暂停授权",
      resume: "恢复授权",
      verify: "重新核验",
      revoke: "撤销授权",
    };
    check(Object.hasOwn(labels, action), "未知操作。");
    if (action === "unlink") {
      check(row.shopCode, "未关联中台档案。", 409);
      labels.unlink += " · " + row.shopCode;
      row.shopKey = "";
      row.shopCode = "";
    } else if (action === "removeAd") {
      check(row.adClientId, "未配置广告授权。", 409);
      row.creds = { ...old.creds };
      delete row.creds.adSecret;
      Object.assign(row, { adClientId: "", adError: "", adCheckedAt: "" });
    } else {
      check(
        row.status === "active"
          ? action !== "resume"
          : row.status === "paused" && ["resume", "revoke"].includes(action),
        "当前状态不支持此操作。",
        409,
      );
    }
    if (action === "revoke") {
      // Preserve the seller identity lock and history. No calls to Ozon deleteStore.
      Object.assign(row, {
        status: "revoked",
        creds: {},
        legacyId: "",
        legacyStamp: "",
        adClientId: "",
        adCheckedAt: "",
        expiresAt: "",
        checkedAt: "",
        tokenType: "",
        capabilities: [],
        warning: "",
        error: "",
        adError: "",
      });
    } else if (action === "pause") {
      row.status = "paused";
    } else if (action === "verify" || action === "resume") {
      check(!verifying.has(id), "正在核验，请勿重复操作。", 409);
      verifying.add(id);
      try {
        try {
          Object.assign(row, await verifyPart(row, false, true));
        } catch (e) {
          row.error = message(e);
        }
        current(authorized() && state.rows.includes(old));
        if (row.adClientId) {
          try {
            Object.assign(row, await verifyPart(row, true));
          } catch (e) {
            row.adError = message(e);
          }
        }
        current(authorized() && state.rows.includes(old));
        if (row.legacyId && !row.error) current(row.legacyStamp === fingerprint(legacy(row)));
        if (action === "resume") {
          check(!row.error && !row.adError, row.error || row.adError);
          check(!row.expiresAt || Date.parse(row.expiresAt) > clock(), "凭据已过期，请重新授权。", 409);
          row.status = "active";
        }
      } finally {
        verifying.delete(id);
      }
    }
    save(
      [{ row, action: labels[action] + (action === "verify" && (row.error || row.adError) ? "未通过" : "") }],
      actor,
    );
    return list();
  }
  // Private server capability. Bind jobs to one verified seller and one version.
  // Never send this object, or provider credentials, through an HTTP projection.
  function reportLinks() {
    const result = [];
    for (const row of load().rows) {
      if (!row.shopCode || !row.shopKey || !row.sellerId || row.status !== "active") continue;
      const { checkedAt, error, daysLeft } = project(row);
      if (!checkedAt || error || daysLeft === 0) continue;
      const { id, platform, sellerId, shopCode, shopKey, version, tokenType } = row;
      const scope = JSON.stringify([id, platform, sellerId, shopCode, shopKey]);
      result.push({ scope, platform, sellerId, shopCode, shopKey, version, tokenType });
    }
    return result;
  }

  function reportCredentials(scope, version) {
    const active = reportLinks().find(link => link.scope === scope && link.version === version);
    if (!active) return null;
    const [id] = JSON.parse(scope);
    const row = load().rows.find(r => r.id === id);
    if (!row || row.version !== version) return null;
    return row.platform === "wb"
      ? { token: row.creds.token }
      : { clientId: row.sellerId, apiKey: row.legacyId ? legacy(row).apiKey : row.creds.apiKey };
  }

  return { list, reminders, preview, ticket, confirm, change, reportLinks, reportCredentials };
}
