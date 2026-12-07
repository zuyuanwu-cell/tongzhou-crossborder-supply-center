import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import initSqlJs from "sql.js";

const lifetime = 24 * 60 * 60 * 1000;
const sharePath = "/api/catalog-share/";
const idPattern = /^[a-f0-9-]{36}$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const digest = value => createHash("sha256").update(value).digest("hex");
const skuKey = product => String(product.sku || product.skuNo || "").trim().toUpperCase();

function equal(left, right) {
  return left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

export function createRequestThrottle({ limit, windowMs, now = Date.now, capacity = 10000 }) {
  const entries = new Map();
  let cleanedAt = 0;
  return {
    check(key) {
      const time = now();
      if (time - cleanedAt >= windowMs) {
        for (const [entry, value] of entries) if (value.until <= time) entries.delete(entry);
        cleanedAt = time;
      }
      const state = entries.get(key);
      if (state?.until > time && state.count >= limit) return Math.ceil((state.until - time) / 1000);
      if (!state && entries.size >= capacity) return Math.ceil(windowMs / 1000);
      return 0;
    },
    record(key) {
      const time = now();
      const state = entries.get(key);
      if (state?.until > time) state.count++;
      else if (state || entries.size < capacity) entries.set(key, { count: 1, until: time + windowMs });
    },
    clear(key) { entries.delete(key); },
  };
}

export function catalogPrivateHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

export function namedCookie(req, name) {
  return String(req.headers.cookie || "").split(";").map(part => part.trim()).find(part => part.startsWith(name + "="))?.slice(name.length + 1) || "";
}

export function protectedCookie(name, value, path, maxAge, secure) {
  return name + "=" + value + "; Path=" + path + "; Max-Age=" + maxAge + "; HttpOnly; SameSite=Strict" + (secure ? "; Secure" : "");
}

export function catalogMediaKey(product, field) {
  return digest(JSON.stringify([product.id, skuKey(product), product.country, product.channel, field, product[field]])).slice(0, 32);
}

function eligibleProducts(products) {
  return products.filter(product => product.channel === "分销" && skuKey(product));
}

function itemKey(product) {
  return JSON.stringify([skuKey(product), product.country || "", String(product.id || "")]);
}

function shareProduct(product, share) {
  const { id, sku, skuNo, name, nameEn, brand, category, country, specification, unit, publicDescription, sellingPoints, sellingPointsEn, distributionPrice, distributionCurrency } = product;
  return {
    id, sku: sku || skuNo, name, nameEn, brand, category, country, specification, unit, publicDescription, sellingPoints, sellingPointsEn,
    imageUrl: product.imageUrl ? sharePath + share.id + "/images/" + catalogMediaKey(product, "imageUrl") : "",
    ...(share.showPrice && Number.isFinite(distributionPrice) && distributionPrice > 0 && distributionCurrency
      ? { distributionPrice, distributionCurrency } : {}),
  };
}

export async function createCatalogShareStore({ path, origin, secret, now = Date.now }) {
  const SQL = await initSqlJs();
  let db = existsSync(path) ? new SQL.Database(readFileSync(path)) : new SQL.Database();
  db.run("CREATE TABLE IF NOT EXISTS catalog_links (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, label TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, show_price INTEGER NOT NULL, item_keys TEXT NOT NULL, opens INTEGER NOT NULL DEFAULT 0, last_open INTEGER);");
  db.run("CREATE TABLE IF NOT EXISTS catalog_opens (link_id TEXT NOT NULL, opened_at INTEGER NOT NULL, source TEXT NOT NULL); CREATE INDEX IF NOT EXISTS catalog_opens_link ON catalog_opens(link_id, opened_at);");

  function rows(sql, params = []) {
    const statement = db.prepare(sql, params);
    try {
      const result = [];
      while (statement.step()) result.push(statement.getAsObject());
      return result;
    } finally { statement.free(); }
  }

  function change(write) {
    const backup = db.export();
    try {
      write();
      mkdirSync(dirname(path), { recursive: true });
      const temp = path + "." + process.pid + ".tmp";
      writeFileSync(temp, db.export(), { mode: 0o600 });
      renameSync(temp, path);
    } catch (error) {
      db.close();
      db = new SQL.Database(backup);
      throw error;
    }
  }

  function summary(row, detail = false) {
    return {
      id: row.id, label: row.label, createdBy: row.created_by, createdAt: row.created_at, expiresAt: row.expires_at,
      status: row.revoked_at !== null ? "revoked" : row.expires_at <= now() ? "expired" : "active",
      revokedAt: row.revoked_at, showPrice: Boolean(row.show_price), productCount: JSON.parse(row.item_keys).length,
      opens: row.opens, lastOpenAt: row.last_open,
      ...(detail ? { visits: rows("SELECT opened_at AS openedAt, source FROM catalog_opens WHERE link_id = ? ORDER BY opened_at DESC LIMIT 20", [row.id]) } : {}),
    };
  }

  function record(id) {
    return idPattern.test(id) ? rows("SELECT * FROM catalog_links WHERE id = ?", [id])[0] : undefined;
  }

  function active(row) {
    return row && row.revoked_at === null && row.expires_at > now();
  }

  function create(input, actor, products) {
    if (typeof input?.all !== "boolean" || typeof input.showPrice !== "boolean" || typeof input?.label !== "string" || input.label.length > 120 ||
        !Array.isArray(input.skus) || input.skus.length > 2000 || input.skus.some(sku => typeof sku !== "string" || sku.length > 100)) {
      throw Object.assign(new Error("分享范围或备注格式不正确。"), { statusCode: 400 });
    }
    const wanted = new Set(input.skus.map(sku => sku.trim().toUpperCase()).filter(Boolean));
    const productsToShare = eligibleProducts(products).filter(product => input.all || wanted.has(skuKey(product)));
    if (!productsToShare.length || (!input.all && [...wanted].some(key => !productsToShare.some(product => skuKey(product) === key)))) {
      throw Object.assign(new Error("请选择当前可分享的分销产品。"), { statusCode: 400 });
    }
    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const createdAt = now();
    change(() => db.run("INSERT INTO catalog_links (id, token_hash, label, created_by, created_at, expires_at, show_price, item_keys) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, digest(token), input.label.trim() || "产品库分享", actor, createdAt, createdAt + lifetime, Number(input.showPrice), JSON.stringify([...new Set(productsToShare.map(itemKey))])]));
    return { link: summary(record(id)), url: new URL("/catalog-share/" + id + "#" + token, origin).href };
  }

  function sessionValue(row) {
    return createHmac("sha256", secret).update("catalog-share:" + row.id + ":" + row.expires_at + ":" + row.token_hash).digest("base64url");
  }

  function exchange(id, token, source) {
    const row = record(id);
    if (typeof token !== "string" || !tokenPattern.test(token) || !active(row) || !equal(digest(token), row.token_hash)) return null;
    const openedAt = now();
    change(() => {
      db.run("UPDATE catalog_links SET opens = opens + 1, last_open = ? WHERE id = ?", [openedAt, id]);
      db.run("INSERT INTO catalog_opens VALUES (?, ?, ?)", [id, openedAt, source]);
      db.run("DELETE FROM catalog_opens WHERE link_id = ? AND rowid NOT IN (SELECT rowid FROM catalog_opens WHERE link_id = ? ORDER BY opened_at DESC, rowid DESC LIMIT 20)", [id, id]);
    });
    return { value: sessionValue(row), maxAge: Math.max(1, Math.ceil((row.expires_at - now()) / 1000)) };
  }

  function authorize(id, cookie) {
    const row = record(id);
    if (!active(row) || !tokenPattern.test(cookie) || !equal(sessionValue(row), cookie)) return null;
    return { id: row.id, label: row.label, expiresAt: row.expires_at, showPrice: Boolean(row.show_price), keys: new Set(JSON.parse(row.item_keys)) };
  }

  return {
    create, exchange, authorize,
    list: () => rows("SELECT * FROM catalog_links WHERE (expires_at > ? AND revoked_at IS NULL) OR id IN (SELECT id FROM catalog_links ORDER BY created_at DESC LIMIT 100) ORDER BY created_at DESC", [now()]).map(row => summary(row, true)),
    revoke(id) {
      const row = record(id);
      if (!row) return null;
      if (row.revoked_at === null) change(() => db.run("UPDATE catalog_links SET revoked_at = ? WHERE id = ?", [now(), id]));
      return summary(record(id));
    },
  };
}

export function createCatalogShareApi({ store, getAuth, listProducts, parseBody, sendJson, logAction, clientIp, serveImage, secure }) {
  const verification = createRequestThrottle({ limit: 20, windowMs: 60000 });
  const reading = createRequestThrottle({ limit: 120, windowMs: 60000 });
  const cookieName = secure ? "__Secure-tz_catalog_share" : "tz_catalog_share";
  const adminPath = "/api/admin/catalog-shares";
  const unavailable = { ok: false, message: "分享链接已过期、已撤销或无效，请联系发送人。", code: "share_unavailable" };

  return async function handle(req, res, url) {
    const admin = url.pathname === adminPath || url.pathname.startsWith(adminPath + "/");
    if (!admin && !url.pathname.startsWith(sharePath)) return false;
    catalogPrivateHeaders(res);
    if (admin) {
      const auth = getAuth(req);
      if (!auth.user || auth.role !== "admin") {
        sendJson(res, auth.user ? 403 : 401, { ok: false, message: "创建或管理产品库分享需要管理员权限。" });
        return true;
      }
      if (url.pathname === adminPath && req.method === "GET") sendJson(res, 200, { ok: true, links: store.list() });
      else if (url.pathname === adminPath && req.method === "POST") {
        const result = store.create(await parseBody(req, 128 * 1024), auth.user.displayName || auth.user.username, listProducts());
        logAction(auth, "创建产品库临时分享", "catalog_share", result.link.id, { productCount: result.link.productCount, showPrice: result.link.showPrice });
        sendJson(res, 201, { ok: true, ...result });
      } else if (req.method === "DELETE" && idPattern.test(url.pathname.slice(adminPath.length + 1))) {
        const link = store.revoke(url.pathname.slice(adminPath.length + 1));
        if (link) logAction(auth, "撤销产品库临时分享", "catalog_share", link.id);
        sendJson(res, link ? 200 : 404, link ? { ok: true, link } : { ok: false, message: "未找到该分享。" });
      } else sendJson(res, 404, { ok: false, message: "接口不存在。" });
      return true;
    }

    const [id, resource, media, extra] = url.pathname.slice(sharePath.length).split("/");
    if (!idPattern.test(id) || extra !== undefined) {
      sendJson(res, 404, unavailable);
      return true;
    }
    const exchanging = resource === "session" && media === undefined && req.method === "POST";
    const limiter = exchanging ? verification : reading;
    const source = clientIp(req);
    const key = exchanging ? source : source + ":" + id;
    const wait = limiter.check(key);
    if (wait) {
      res.setHeader("Retry-After", String(wait));
      sendJson(res, 429, { ok: false, message: "请求过于频繁，请稍后再试。" });
      return true;
    }
    limiter.record(key);
    if (exchanging) {
      const body = await parseBody(req, 1024);
      const session = store.exchange(id, body?.token, source);
      if (!session) sendJson(res, 404, unavailable);
      else {
        res.setHeader("Set-Cookie", protectedCookie(cookieName, session.value, sharePath + id + "/", session.maxAge, secure));
        sendJson(res, 200, { ok: true });
      }
      return true;
    }

    const share = store.authorize(id, namedCookie(req, cookieName));
    if (!share) {
      sendJson(res, 404, unavailable);
      return true;
    }
    const permitted = eligibleProducts(listProducts()).filter(product => share.keys.has(itemKey(product)));
    if (resource === "products" && media === undefined && req.method === "GET") {
      const search = String(url.searchParams.get("q") || "").toLowerCase().slice(0, 100).trim();
      const matching = search ? permitted.filter(product => [skuKey(product), product.name, product.nameEn, product.brand].some(value => String(value || "").toLowerCase().includes(search))) : permitted;
      const page = Math.max(1, Math.min(1000, Number.parseInt(url.searchParams.get("page"), 10) || 1));
      sendJson(res, 200, { ok: true, label: share.label, expiresAt: share.expiresAt, showPrice: share.showPrice, total: matching.length, page, pageSize: 24,
        products: matching.slice((page - 1) * 24, page * 24).map(product => shareProduct(product, share)) });
    } else if (resource === "images" && /^[a-f0-9]{32}$/.test(media || "") && ["GET", "HEAD"].includes(req.method)) {
      const product = permitted.find(item => item.imageUrl && catalogMediaKey(item, "imageUrl") === media);
      if (!product || !await serveImage(req, res, product.imageUrl, () => Boolean(store.authorize(id, namedCookie(req, cookieName))))) sendJson(res, 404, unavailable);
    } else sendJson(res, 404, { ok: false, message: "接口不存在。" });
    return true;
  };
}
