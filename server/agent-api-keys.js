import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const KEY_PREFIX = "tzai_";
export const MAX_ACTIVE_KEYS_PER_USER = 5;
const DEFAULT_EXPIRY_DAYS = 90;
const MAX_EXPIRY_DAYS = 365;
const LAST_USED_WRITE_INTERVAL_MS = 60 * 1000;
export const STOCKUP_PACKING_DRAFT_SCOPE = "stockup_packing_draft_write";
export const WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE = "warehouse_liability_settlement_write";
export const MCP_READ_SCOPE = "mcp:read";
export const AGENT_API_KEY_SCOPES = ["agent:read", "stockup_request_draft_create", STOCKUP_PACKING_DRAFT_SCOPE, WAREHOUSE_LIABILITY_SETTLEMENT_SCOPE];
const ALLOWED_SCOPES = new Set(AGENT_API_KEY_SCOPES);

function hashKey(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function mcpSecretContext(record) {
  return Buffer.from(JSON.stringify([record.id, record.userId, MCP_READ_SCOPE]));
}

function encryptMcpSecret(secret, key, record) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(mcpSecretContext(record));
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

function decryptMcpSecret(key, record) {
  const { iv, tag, data } = record.encryptedMcpSecret;
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAAD(mcpSecretContext(record));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

function readStore(path) {
  if (!existsSync(path)) return { version: 1, updatedAt: "", keys: [] };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return {
      version: 1,
      updatedAt: String(parsed.updatedAt || ""),
      keys: Array.isArray(parsed.keys) ? parsed.keys : [],
    };
  } catch {
    return { version: 1, updatedAt: "", keys: [] };
  }
}

function writeStore(path, store) {
  mkdirSync(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify(store, null, 2), "utf8");
  renameSync(temporaryPath, path);
}

function statusFor(record, now = Date.now()) {
  if (record.revokedAt) return "revoked";
  if (new Date(record.expiresAt).getTime() <= now) return "expired";
  return "active";
}

function publicKey(record, now = Date.now()) {
  const scopes = Array.isArray(record.scopes) ? record.scopes : String(record.scope || "agent:read").split(/[ ,]+/).filter(Boolean);
  const status = statusFor(record, now);
  return {
    id: record.id,
    name: record.name,
    keyPrefix: record.keyPrefix,
    scope: scopes.join(" "),
    scopes,
    status,
    canReveal: status === "active" && scopes.length === 1 && scopes[0] === MCP_READ_SCOPE && Boolean(record.encryptedMcpSecret),
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    lastUsedAt: record.lastUsedAt || "",
    revokedAt: record.revokedAt || "",
  };
}

export function createAgentApiKeyStore({
  cacheDir,
  mcpEncryptionSecret,
  now = () => new Date(),
} = {}) {
  const storePath = resolve(cacheDir, "agent-api-keys.json");
  const encryptionKey = mcpEncryptionSecret
    ? createHmac("sha256", mcpEncryptionSecret).update("tongzhou:mcp:credential:v1").digest() : null;
  let store = readStore(storePath);

  function save() {
    store.updatedAt = now().toISOString();
    writeStore(storePath, store);
  }

  function listForUser(userId) {
    return store.keys
      .filter((record) => record.userId === userId)
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .map((record) => publicKey(record, now().getTime()));
  }

  function create({ userId, name, expiresInDays = DEFAULT_EXPIRY_DAYS, scopes = ["agent:read"], unlimited = false }) {
    const safeUserId = String(userId || "").trim();
    if (!safeUserId) throw new Error("创建 Agent API Key 缺少用户标识。");
    const createdAt = now();
    if (!unlimited && store.keys.filter((record) =>
      record.userId === safeUserId && statusFor(record, createdAt.getTime()) === "active").length >= MAX_ACTIVE_KEYS_PER_USER) {
      throw new Error(`每个用户最多保留 ${MAX_ACTIVE_KEYS_PER_USER} 个有效 Agent API Key。`);
    }

    const safeName = String(name || "Agent API Key").trim().slice(0, 60) || "Agent API Key";
    const safeExpiryDays = Math.max(
      1,
      Math.min(MAX_EXPIRY_DAYS, Math.floor(Number(expiresInDays) || DEFAULT_EXPIRY_DAYS)),
    );
    const requestedScopes = Array.isArray(scopes) ? scopes : [];
    const isMcp = requestedScopes.includes(MCP_READ_SCOPE);
    if (isMcp && requestedScopes.some((scope) => scope !== MCP_READ_SCOPE)) {
      throw new Error("MCP 专用密钥只能授予 mcp:read。");
    }
    const safeScopes = isMcp ? [MCP_READ_SCOPE]
      : [...new Set(["agent:read", ...requestedScopes.filter((scope) => ALLOWED_SCOPES.has(scope))])];
    const secret = `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
    const record = {
      id: `ak_${randomBytes(12).toString("base64url")}`,
      userId: safeUserId,
      name: safeName,
      keyHash: hashKey(secret),
      keyPrefix: `${secret.slice(0, 13)}…`,
      scope: safeScopes.join(" "),
      scopes: safeScopes,
      createdAt: createdAt.toISOString(),
      expiresAt: new Date(createdAt.getTime() + safeExpiryDays * 86400000).toISOString(),
      lastUsedAt: "",
      revokedAt: "",
    };
    if (isMcp && encryptionKey) record.encryptedMcpSecret = encryptMcpSecret(secret, encryptionKey, record);
    store.keys.unshift(record);
    save();
    return {
      apiKey: secret,
      key: publicKey(record, createdAt.getTime()),
    };
  }

  function accessMcpSecret({ userId, id, existingApiKey }) {
    const record = store.keys.find((entry) => entry.id === id && entry.userId === userId);
    if (!record || publicKey(record).scope !== MCP_READ_SCOPE) return { status: "not_found" };
    if (statusFor(record, now().getTime()) !== "active") return { status: "inactive" };
    if (!encryptionKey) return { status: "unavailable" };
    if (existingApiKey !== undefined) {
      if (typeof existingApiKey !== "string" || !/^tzai_[A-Za-z0-9_-]{43}$/.test(existingApiKey) || hashKey(existingApiKey) !== record.keyHash) {
        return { status: "mismatch" };
      }
      record.encryptedMcpSecret = encryptMcpSecret(existingApiKey, encryptionKey, record);
      save();
      return { status: "ok", apiKey: existingApiKey, key: publicKey(record, now().getTime()) };
    }
    if (!record.encryptedMcpSecret) return { status: "legacy" };
    try {
      return { status: "ok", apiKey: decryptMcpSecret(encryptionKey, record), key: publicKey(record, now().getTime()) };
    } catch {
      return { status: "unavailable" };
    }
  }

  function authenticate(secret) {
    const value = String(secret || "");
    if (!value.startsWith(KEY_PREFIX) || value.length < 32) return null;
    const keyHash = hashKey(value);
    const record = store.keys.find((entry) => entry.keyHash === keyHash);
    if (!record || statusFor(record, now().getTime()) !== "active") return null;

    const lastUsedAt = record.lastUsedAt ? new Date(record.lastUsedAt).getTime() : 0;
    if (!lastUsedAt || now().getTime() - lastUsedAt >= LAST_USED_WRITE_INTERVAL_MS) {
      record.lastUsedAt = now().toISOString();
      save();
    }
    return {
      id: record.id,
      userId: record.userId,
      createdAt: record.createdAt,
      scope: (Array.isArray(record.scopes) ? record.scopes : String(record.scope || "agent:read").split(/[ ,]+/).filter(Boolean)).join(" "),
      scopes: Array.isArray(record.scopes) ? record.scopes : String(record.scope || "agent:read").split(/[ ,]+/).filter(Boolean),
    };
  }

  function revoke({ userId, id }) {
    const record = store.keys.find((entry) => entry.id === id && entry.userId === userId);
    if (!record) return null;
    if (!record.revokedAt) {
      record.revokedAt = now().toISOString();
      delete record.encryptedMcpSecret;
      save();
    }
    return publicKey(record);
  }

  function revokeAllForUser(userId) {
    let changed = false;
    const revokedAt = now().toISOString();
    for (const record of store.keys) {
      if (record.userId !== userId || record.revokedAt) continue;
      record.revokedAt = revokedAt;
      delete record.encryptedMcpSecret;
      changed = true;
    }
    if (changed) save();
  }

  return {
    authenticate,
    accessMcpSecret,
    create,
    listForUser,
    revoke,
    revokeAllForUser,
  };
}
