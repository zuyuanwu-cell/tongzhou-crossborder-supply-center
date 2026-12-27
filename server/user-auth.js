import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { JIANYUN_FORMS } from "./field-mapping.js";
import { effectivePermissions, normalizeDataScopes, normalizePermissionOverrides, permissionConfiguration, sanitizePermissionUpdate } from "./access-control.js";
import { normalizeWecomUserId } from "./wecom-project-routing.js";
import { BUILTIN_ROLE_IDS, migrateUserRoleAssignment, resolveUserRole } from "./user-roles.js";

function valueOf(record, fieldId) {
  if (!fieldId) return undefined;
  const field = record?.[fieldId];
  if (field && typeof field === "object" && "value" in field) return field.value;
  return field;
}

function text(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(value)) return value.map((item) => text(item)).filter(Boolean).join(",");
  if (typeof value === "object") return text(value.name || value.value || value.title, fallback);
  return String(value).trim() || fallback;
}

function base64Url(input) {
  return Buffer.from(input).toString("base64url");
}

function signPayload(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString("base64url");
  const hash = pbkdf2Sync(String(password), salt, 210000, 32, "sha256").toString("base64url");
  return `pbkdf2_sha256$210000$${salt}$${hash}`;
}

export function verifyPassword(password, encoded) {
  const [algorithm, iterations, salt, hash] = String(encoded || "").split("$");
  if (algorithm !== "pbkdf2_sha256" || !iterations || !salt || !hash) return false;
  const candidate = pbkdf2Sync(String(password), salt, Number(iterations), 32, "sha256").toString("base64url");
  return safeEqual(candidate, hash);
}

export function normalizeRole(value) {
  const role = text(value).toLowerCase();
  if (/admin|管理员|系统管理员|超级管理员|owner|super/.test(role)) return "admin";
  if (/仓库|仓管|warehouse|fulfillment/.test(role)) return "warehouse";
  if (/直营|直营运营|内部运营|direct|operator|operations/.test(role)) return "direct";
  if (/分销|经销|代理|distribution|distributor|dealer/.test(role)) return "distributor";
  return "guest";
}

export function roleLabel(role) {
  if (role === "admin") return "管理员";
  if (role === "direct") return "直营运营";
  if (role === "warehouse") return "仓库操作员";
  if (role === "distributor") return "分销商";
  return "游客";
}

export function normalizeUserAccount(record) {
  const fields = JIANYUN_FORMS.userAccounts.fields;
  const username = text(valueOf(record, fields.username));
  const role = normalizeRole(valueOf(record, fields.role));
  const statusText = text(valueOf(record, fields.status), "active");
  return {
    id: record.data_id || record._id || record.id || text(valueOf(record, fields.serialNo)) || username,
    username,
    password: text(valueOf(record, fields.password)),
    displayName: text(valueOf(record, fields.displayName), username),
    role,
    roleLabel: roleLabel(role),
    status: normalizeUserStatus(statusText),
  };
}

export function normalizeUserStatus(value) {
  const status = text(value).toLowerCase();
  if (/停用|禁用|disabled|inactive|off|0|false/.test(status)) return "disabled";
  return "active";
}

export function userStatusLabel(status) {
  return status === "disabled" ? "停用" : "启用";
}

export function normalizeUiLocale(value) {
  const locale = text(value).toLowerCase().replace("_", "-");
  if (["en", "en-us", "en-gb"].includes(locale)) return "en";
  if (["id", "id-id", "in", "in-id"].includes(locale)) return "id";
  return "zh-CN";
}

export function authenticateLocalUser(users, username, password, roles = []) {
  const normalizedUsername = text(username).toLowerCase();
  if (!normalizedUsername || !password) return null;

  const user = users.find((item) => String(item.username || "").toLowerCase() === normalizedUsername && item.status !== "disabled");
  if (!user || !verifyPassword(password, user.passwordHash)) return null;
  return publicUser(user, roles);
}

function normalizeNotificationTeamId(value) {
  const teamId = text(value).toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,63}$/.test(teamId) ? teamId : "";
}

export function createLocalUser({ username, password, displayName, role, roleId, roles = [], permissionOverrides, dataScopes, notificationTeamId, wecomUserId, mentionOnProgress, locale }) {
  const safeUsername = text(username);
  const safeDisplayName = text(displayName, safeUsername);
  const assignedRole = resolveUserRole({ roleId, role }, roles);
  if (roleId && !assignedRole) throw new Error("选择的角色不存在，请刷新后重试。");
  if (assignedRole?.status === "disabled") throw new Error("选择的角色已停用，不能分配给新用户。");
  const safeRole = assignedRole?.type || normalizeRole(role);
  if (!safeUsername) throw new Error("账号不能为空。");
  if (String(password || "").length < 4) throw new Error("密码至少需要 4 位。");
  if (safeRole === "guest") throw new Error("请选择有效角色。");
  const safeDataScopes = normalizeDataScopes(dataScopes);
  if (safeRole === "warehouse" && !safeDataScopes.warehouseIds.length) {
    throw new Error("仓库操作员必须至少绑定一个仓库，未绑定时不能创建账号。");
  }
  return {
    id: `user-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`,
    username: safeUsername,
    displayName: safeDisplayName,
    role: safeRole,
    roleId: assignedRole?.id || BUILTIN_ROLE_IDS[safeRole],
    roleLabel: assignedRole?.name || roleLabel(safeRole),
    permissionOverrides: sanitizePermissionUpdate(safeRole, permissionOverrides),
    dataScopes: safeDataScopes,
    notificationTeamId: normalizeNotificationTeamId(notificationTeamId),
    wecomUserId: normalizeWecomUserId(wecomUserId),
    mentionOnProgress: mentionOnProgress !== false,
    locale: normalizeUiLocale(locale),
    passwordHash: hashPassword(password),
    status: "active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    jdySyncedAt: "",
    jdyDataId: "",
    jdySyncError: "",
  };
}

export function normalizeStoredUser(user, roles = []) {
  if (!user || typeof user !== "object") return null;
  const migratedUser = migrateUserRoleAssignment(user, roles);
  const assignedRole = resolveUserRole(migratedUser, roles);
  const role = assignedRole?.type || normalizeRole(migratedUser.role);
  return {
    ...migratedUser,
    role,
    roleId: assignedRole?.id || migratedUser.roleId || BUILTIN_ROLE_IDS[role],
    roleLabel: assignedRole?.name || roleLabel(role),
    status: user.status === "disabled" ? "disabled" : "active",
    permissionOverrides: sanitizePermissionUpdate(role, normalizePermissionOverrides(user.permissionOverrides)),
    dataScopes: normalizeDataScopes(user.dataScopes),
    notificationTeamId: normalizeNotificationTeamId(user.notificationTeamId),
    wecomUserId: normalizeWecomUserId(user.wecomUserId),
    mentionOnProgress: user.mentionOnProgress !== false,
    locale: normalizeUiLocale(user.locale),
  };
}

export function publicUser(user, roles = []) {
  if (!user) {
    const guest = { role: "guest", roleLabel: "游客", locale: "zh-CN", permissionOverrides: { allow: [], deny: [] }, dataScopes: normalizeDataScopes() };
    return { ...guest, permissions: effectivePermissions(guest) };
  }
  const assignedRole = resolveUserRole(user, roles);
  const role = assignedRole?.type || normalizeRole(user.role);
  const rolePermissions = assignedRole?.permissions || (Array.isArray(user.rolePermissions) ? user.rolePermissions : undefined);
  const permissionOverrides = sanitizePermissionUpdate(role, user.permissionOverrides);
  const dataScopes = normalizeDataScopes(user.dataScopes);
  const permissions = effectivePermissions({ ...user, role, rolePermissions, permissionOverrides });
  const inheritedPermissions = effectivePermissions({ ...user, role, rolePermissions, permissionOverrides: { allow: [], deny: [] } });
  const inheritedPermissionSet = new Set(inheritedPermissions);
  return {
    ...(user.externalOrg ? { externalOrg: user.externalOrg } : {}),
    id: user.id,
    username: user.username,
    displayName: user.displayName || user.username,
    role,
    roleId: assignedRole?.id || user.roleId || BUILTIN_ROLE_IDS[role],
    roleLabel: assignedRole?.name || user.roleLabel || roleLabel(role),
    roleTypeLabel: assignedRole?.typeLabel || roleLabel(role),
    status: user.status === "disabled" ? "disabled" : "active",
    statusLabel: userStatusLabel(user.status),
    permissions,
    rolePermissions: inheritedPermissions,
    permissionOverrides,
    permissionSources: {
      inherited: permissions.filter((permission) => inheritedPermissionSet.has(permission)),
      added: permissions.filter((permission) => !inheritedPermissionSet.has(permission)),
      denied: permissionOverrides.deny.filter((permission) => !permissions.includes(permission)),
    },
    dataScopes,
    notificationTeamId: normalizeNotificationTeamId(user.notificationTeamId),
    wecomUserId: normalizeWecomUserId(user.wecomUserId),
    mentionOnProgress: user.mentionOnProgress !== false,
    locale: normalizeUiLocale(user.locale),
    jdySyncedAt: user.jdySyncedAt || "",
    jdySyncError: user.jdySyncError || "",
  };
}

export function userPermissionConfiguration() {
  return permissionConfiguration();
}

export function createSessionToken(user, secret, ttlMs = 7 * 24 * 60 * 60 * 1000, roles = [], options = {}) {
  const safeUser = publicUser(user, roles);
  const payload = base64Url(JSON.stringify({
    id: safeUser.id,
    username: safeUser.username,
    displayName: safeUser.displayName,
    role: safeUser.role,
    ...(options.audience ? { aud: text(options.audience, "") } : {}),
    ...(options.collectorLoginEventId ? { collectorLoginEventId: options.collectorLoginEventId } : {}),
    ...(options.loginEventId ? { loginEventId: options.loginEventId } : {}),
    issuedAt: Date.now(),
    exp: Date.now() + ttlMs,
  }));
  return `${payload}.${signPayload(payload, secret)}`;
}

export function verifySessionToken(token, secret, options = {}) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return null;
  if (!safeEqual(signature, signPayload(payload, secret))) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!user.exp || user.exp < Date.now()) return null;
    if (options.audience && user.aud !== text(options.audience, "")) return null;
    const safeUser = publicUser(user);
    if (options.includeCollectorLoginEventId && user.collectorLoginEventId) {
      safeUser.collectorLoginEventId = user.collectorLoginEventId;
    }
    if (options.includeLoginEventId && user.loginEventId) safeUser.loginEventId = user.loginEventId;
    return { ...safeUser, issuedAt: user.issuedAt || 0 };
  } catch {
    return null;
  }
}

export function jdyUserRecordData(user) {
  const fields = JIANYUN_FORMS.userAccounts.fields;
  return {
    [fields.serialNo]: { value: user.id },
    [fields.username]: { value: user.username },
    [fields.displayName]: { value: user.displayName || user.username },
    [fields.role]: { value: roleLabel(user.role) },
    ...(fields.status ? { [fields.status]: { value: userStatusLabel(user.status) } } : {}),
  };
}

export function jdyUserStatusData(user) {
  const fields = JIANYUN_FORMS.userAccounts.fields;
  if (!fields.status) return {};
  return {
    [fields.status]: { value: userStatusLabel(user.status) },
  };
}
