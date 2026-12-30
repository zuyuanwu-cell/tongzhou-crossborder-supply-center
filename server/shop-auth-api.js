import { hasPermission, normalizeDataScopes } from "./access-control.js";
import { FileError, authTemplate, parseAuthFile } from "./shop-auth-file.js";
import { AuthError, createShopAuthorizations } from "./shop-authorizations.js";

function internal(auth) {
  const user = auth?.user;
  return (
    user?.id &&
    ["admin", "direct"].includes(auth.role) &&
    !["system", "legacy-internal"].includes(user.id) &&
    !user.externalOrg &&
    hasPermission(auth, "performance_analysis")
  );
}

function unrestricted(auth) {
  return !Object.values(normalizeDataScopes(auth.user.dataScopes)).some((scope) => scope.length);
}

function canManage(auth) {
  return !!(
    internal(auth) &&
    auth.role === "admin" &&
    unrestricted(auth) &&
    ["performance_manage", "performance_revenue", "ozon_config"].every((p) => hasPermission(auth, p))
  );
}

export function createShopAuthApi({ getAuth, sendJson, parseRequestBody, getDirectory, assignments, ...options }) {
  const service = createShopAuthorizations(options);
  function notices(auth, visible) {
    if (!internal(auth)) return [];
    if (canManage(auth)) return service.reminders(() => true);
    const owners = assignments();
    return service.reminders((key, code) =>
      Boolean(key && owners[key]?.ownerId === auth.user.id && (!visible || visible.get(code) === key)),
    );
  }

  function decorate(directory, auth) {
    if (!internal(auth)) return;
    if (canManage(auth)) {
      directory.canManageAuth = true;
      return;
    }
    const visible = new Map(directory.rows.filter((r) => r.status !== "history").map((r) => [r.code, r.key]));
    try {
      const alerts = new Map(notices(auth, visible).map((r) => [r.shopCode, r.notice]));
      for (const row of directory.rows)
        if (alerts.has(row.code)) row.authReminder = alerts.get(row.code) + "，请联系管理员。";
    } catch {
      // A damaged credential file must not block ordinary shop management.
      console.error("[shop-auth] 读取授权提醒失败");
    }
  }

  async function handle(req, res, reminders) {
    res.setHeader("Cache-Control", "no-store");
    const send = (status, body) => sendJson(res, status, body);
    const denied = () => send(403, { ok: false, message: "当前账号无权访问店铺授权。" });
    const auth = getAuth(req);
    try {
      if (reminders) {
        if (!internal(auth)) return denied();
        if (req.method !== "GET") return send(405, { ok: false });
        const counts = { expired: 0, urgent: 0, week: 0, month: 0, failed: 0 };
        // Only compute a filtered directory when this owner has actual due items.
        let alerts = notices(auth);
        if (!canManage(auth) && alerts.length) {
          const visible = new Map((await getDirectory(auth)).map((row) => [row.code, row.key]));
          const live = getAuth(req);
          if (
            !internal(live) ||
            live.user.id !== auth.user.id ||
            JSON.stringify(live.user.dataScopes) !== JSON.stringify(auth.user.dataScopes) ||
            canManage(live)
          )
            return denied();
          alerts = notices(live, visible);
        }
        for (const { days } of alerts) {
          const bucket =
            days === null || days > 30
              ? "failed"
              : days <= 0
                ? "expired"
                : days <= 1
                  ? "urgent"
                  : days <= 7
                    ? "week"
                    : "month";
          counts[bucket]++;
        }
        return send(200, { ok: true, canManage: canManage(auth), ...counts });
      }
      if (!canManage(auth)) return denied();
      if (req.method === "GET") return send(200, service.list());
      if (req.method !== "POST") return send(405, { ok: false });
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
        return send(415, { ok: false, message: "需要 JSON 请求。" });
      const actor = { id: auth.user.id, name: auth.user.displayName || auth.user.username };
      const authorized = () => {
        const live = getAuth(req);
        return canManage(live) && live.user.id === actor.id;
      };
      let command;
      try {
        req.setEncoding("utf8");
        command = await parseRequestBody(req, 1536 * 1024);
      } catch (e) {
        return send(e.statusCode === 413 ? 413 : 400, { ok: false, message: "请求格式不正确或文件过大。" });
      }
      if (!authorized()) return denied();
      switch (command?.action) {
        case "template":
          return send(200, { base64: authTemplate(command.platform).toString("base64") });
        case "cancel":
        case "poll":
          return send(200, service.ticket(command, actor));
        case "preview":
        case "confirm": {
          if (command.action === "preview" && command.file) {
            if (command.rows) throw new AuthError("请勿同时提交文件和表单。");
            command.rows = parseAuthFile(command.file);
          }
          const rows = await getDirectory(auth);
          if (!authorized()) return denied();
          const directory = new Map(rows.map((row) => [row.code, row]));
          return send(
            200,
            command.action === "preview"
              ? service.preview(command, actor, directory, authorized)
              : service.confirm(command, actor, directory),
          );
        }
        case "unlink":
        case "removeAd":
        case "verify":
        case "pause":
        case "resume":
        case "revoke":
          return send(200, await service.change(command, actor, authorized));
        default:
          throw new AuthError("不支持的授权操作。");
      }
    } catch (e) {
      if (e instanceof AuthError || e instanceof FileError)
        return send(e.statusCode, { ok: false, message: e.message });
      return send(503, { ok: false, message: "授权服务不可用，请检查存储和加密配置。" });
    }
  }
  return { handle, decorate, canManage, reportLinks: service.reportLinks, reportCredentials: service.reportCredentials };
}
