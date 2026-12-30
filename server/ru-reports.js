import { hasPermission, normalizeDataScopes } from "./access-control.js";
import { normalizedCountryKey } from "./performance-analytics.js";
import { shopDirectoryKey } from "./shop-directory.js";
import { compareRuOrders } from "./ru-order-comparison.js";
import { createRuReportStore, dateSpan } from "./ru-report-store.js";
import { checkPeriod, createRuJobs, modules, readPolicy, ReportProblem } from "./ru-report-jobs.js";

const labels = {
  daily: "经营数据",
  orders: "商品订单",
  sales: "销售与退货",
  fbs: "卖家仓订单",
  fbo: "平台仓订单",
  returns: "退货",
};
const platformKey = (value) => {
  const p = String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  return p === "wildberries" ? "wb" : p;
};
const deny = () => {
  throw new ReportProblem("当前账号无权核对该店铺或模块。", 403);
};
const pageNumber = (v) => Math.min(1000000, Math.max(1, Math.trunc(Number(v)) || 1));

function allowed(auth) {
  const user = auth?.user;
  if (
    !user?.id ||
    ["legacy-internal", "system"].includes(user.id) ||
    user.externalOrg ||
    !["direct", "admin"].includes(auth.role) ||
    !hasPermission(auth, "performance_analysis") ||
    !hasPermission(auth, "performance_revenue")
  )
    return false;
  // Platform-level totals include FBO/FBW and unmapped lines. They cannot be safely
  // reconstructed from a subset of warehouse IDs or SKUs.
  const { countries, warehouseIds, skus } = normalizeDataScopes(user.dataScopes);
  return (
    !warehouseIds.length &&
    !skus.length &&
    (!countries.length || countries.some((c) => normalizedCountryKey(c) === "RU"))
  );
}

function matchedSources(link, orders, { performance, ozonState, shipmentSnapshot }) {
  const refs = new Set(orders.flatMap((row) => [row.orderId, row.orderNo, row.postingNo]).filter(Boolean));
  if (!refs.size) return {};
  const miaoshou = link.miaoshouShopId
    ? { orders: performance.findMiaoshouOrdersByPlatformOrderSns([...refs]) }
    : {};
  if (miaoshou.orders) {
    miaoshou.orders = miaoshou.orders.filter(
      (o) => o.shopId === link.miaoshouShopId && platformKey(o.platform) === link.platform,
    );
    miaoshou.returns = performance.findMiaoshouReturnsByOrders(miaoshou.orders);
  }
  let storeId = "",
    postings = [];
  if (link.platform === "ozon") {
    const state = ozonState();
    const stores = state.stores.filter((s) => s.enabled !== false && s.clientId === link.sellerId);
    if (stores.length === 1) {
      storeId = stores[0].id;
      postings = state.orders.filter((p) => p.storeId === storeId && refs.has(p.postingNumber));
      for (const p of postings) if (p.push?.wmsOrderNo) refs.add(p.push.wmsOrderNo);
    }
  }
  const cached = shipmentSnapshot();
  const candidates = cached
    ? cached.filter((o) => refs.has(o.orderNo) || refs.has(o.externalOrderNo) || refs.has(o.referenceNo))
    : performance.findShipmentFacts([...refs]);
  const facts = candidates
    .filter((f) => shopDirectoryKey(f) === link.shopKey)
    .map((f) => ({
      ...f,
      sourceSystem: f.sourceSystem || f.providerId,
      sourceOrderId: f.sourceOrderId || f.orderId,
      sourceLineId: f.sourceLineId || f.lineId,
    }));
  return { facts, postings, storeId, miaoshouShopId: link.miaoshouShopId, miaoshou };
}

function orderReport(store, link, range, params, sources) {
  const { dateFrom, dateTo } = range;
  const records = store.read(link.scope, dateFrom, dateTo, false);
  const orders = records.filter((r) => r.items);
  const events = records.filter((r) => r.kind);
  const { rows, summary, periodEvents, orphanEvents } = compareRuOrders({
    platform: link.platform,
    shopKey: link.shopKey,
    orders,
    events,
    ...range,
    ...matchedSources(link, orders, sources),
  });
  const warnings = new Set();
  let ordersComplete = true,
    returnsComplete = true;
  const coverage = store.coverage(link.scope, dateFrom, dateTo);
  for (const mod of modules(link.platform).filter((m) => m !== "daily")) {
    const covered = coverage.filter((c) => c.module === mod);
    const missing = dateSpan(dateFrom, dateTo).length - covered.length;
    if (missing) warnings.add(labels[mod] + "有 " + missing + " 天未采集，当前仅展示已采集部分。");
    for (const c of covered) if (c.warning) warnings.add(c.warning);
    const failed = store.failedDays(link.scope, mod, dateFrom, dateTo);
    if (failed.size) warnings.add(labels[mod] + "更新失败，已保留上次数据。");
    if (missing || failed.size) {
      if (mod === "returns" || mod === "sales") returnsComplete = false;
      else ordersComplete = false;
    }
  }
  if (orphanEvents.length) warnings.add(orphanEvents.length + " 条销退记录未定位到唯一原单。");
  const match = params.get("match") || "all";
  const keyword = (params.get("keyword") || "").trim().toLowerCase();
  if (!["all", "matched", "review", "exempt"].includes(match) || keyword.length > 160)
    throw new ReportProblem("请检查筛选条件。");
  const page = pageNumber(params.get("page")),
    eventPage = pageNumber(params.get("eventPage")),
    pageSize = 30;
  const filtered = rows.filter(
    (r) =>
      (match === "all" || r.match === match) &&
      (!keyword ||
        [
          r.orderId,
          r.orderNo,
          r.basketId,
          ...r.postings,
          ...r.wms,
          ...r.miaoshou,
          ...r.items.flatMap((i) => [i.sku, i.offerId]),
          ...r.events.map((e) => e.id),
        ].some((id) => id?.toLowerCase().includes(keyword))),
  );
  const returns = periodEvents.filter((e) => e.kind === "return");
  const slice = (list, n) => list.slice((n - 1) * pageSize, n * pageSize);
  return {
    ok: true,
    summary,
    ordersComplete,
    returnsComplete,
    warnings: [...warnings],
    page,
    pageSize,
    total: filtered.length,
    rows: slice(filtered, page),
    periodEvents: slice(returns, eventPage),
    eventCount: returns.length,
  };
}

function dailyReport(store, link, { dateFrom, dateTo }, currentRows) {
  const live = new Map(currentRows.map((r) => [r.date, r]));
  const history = new Map(store.read(link.scope, dateFrom, dateTo, true).map((r) => [r.date, r]));
  const coverage = new Map(
    store
      .coverage(link.scope, dateFrom, dateTo)
      .filter((c) => c.module === "daily")
      .map((c) => [c.day, c]),
  );
  const failed = store.failedDays(link.scope, "daily", dateFrom, dateTo);
  const rows = dateSpan(dateFrom, dateTo)
    .reverse()
    .map((date) => {
      const row = live.get(date);
      const official = history.get(date) || null;
      const stamp = coverage.get(date);
      const source = row?.sources?.revenue;
      const warnings = [];
      if (failed.has(date)) warnings.push("更新失败，保留上次结果。");
      if (!stamp) warnings.push("当日未采集。");
      else if (!official) warnings.push("平台没有返回当日记录。");
      if (stamp?.warning) warnings.push(stamp.warning);
      if (row?.dataStatus === "incomplete") warnings.push("原日报数据不完整。");
      if (row?.currency && official?.currency && row.currency !== official.currency)
        warnings.push("币种不同，请分别核对。");
      const current = row
        ? {
            payLocal: source === "none" ? null : row.payLocal,
            currency: row.currency,
            orderCount: row.orderCount,
            paySource: source,
            systemOrderCount: row.systemOrderCount,
          }
        : null;
      return { date, official, current, updatedAt: stamp?.updated || "", warning: warnings.join("") };
    });
  return { ok: true, rows };
}

export function createRuReports({
  path,
  config,
  autoActor,
  getAuth,
  getAuthForUserId,
  getDirectory,
  readDaily,
  authorizations,
  parseRequestBody,
  sendJson,
  performance,
  ozonState,
  shipmentSnapshot,
}) {
  const policy = readPolicy(config);
  const store = createRuReportStore(path);
  const canManage = (auth) => authorizations.canManage(auth) && hasPermission(auth, "order_analysis");
  async function visible(getUser, manage = false) {
    const auth = getUser();
    if (!allowed(auth) || (manage && !canManage(auth))) deny();
    const links = authorizations.reportLinks();
    if (!links.length) return [];
    const { rows, shops } = await getDirectory(auth);
    const live = getUser();
    if (!allowed(live) || (manage && !canManage(live)) || JSON.stringify(live) !== JSON.stringify(auth)) deny();
    const directory = new Map(rows.map((row) => [row.code, row]));
    const current = new Map(shops.map((s) => [s.key, s]));
    const result = [];
    for (const link of authorizations.reportLinks()) {
      const record = directory.get(link.shopCode);
      if (
        !record ||
        record.key !== link.shopKey ||
        platformKey(record.platform) !== link.platform ||
        normalizedCountryKey(record.country) !== "RU"
      )
        continue;
      const shop = current.get(record.key);
      if (!shop) continue;
      // A name suggestion alone is insufficient to claim an ERP order.
      const manual =
        shop.miaoshouMatchSource === "manual" &&
        !shop.miaoshouBindingStale &&
        shop.miaoshouShopId &&
        shops.filter((s) => s.miaoshouShopId === shop.miaoshouShopId).length === 1;
      result.push({
        ...link,
        name: record.name,
        rawName: shop.rawName,
        miaoshouShopId: manual ? shop.miaoshouShopId : "",
      });
    }
    return result;
  }
  const jobs = createRuJobs({
    store,
    policy,
    autoActor,
    credentials: authorizations.reportCredentials,
    getShops: (id) => visible(() => getAuthForUserId(id), true),
  });
  async function handle(req, res, url) {
    res.setHeader("Cache-Control", "no-store");
    const send = (status, body) => sendJson(res, status, body);
    const getUser = () => getAuth(req);
    try {
      const write = req.method === "POST";
      if (!write && req.method !== "GET") return send(405, { ok: false });
      const auth = getUser();
      if (!allowed(auth) || (write && !canManage(auth))) deny();
      const params = url.searchParams;
      const view = params.get("view") || "";
      const canOrder = hasPermission(auth, "order_analysis");
      if (view === "orders" && !canOrder) deny();
      if (write && (view || !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")))
        throw new ReportProblem("请使用 JSON 提交补采范围。");
      const body = write
        ? await parseRequestBody(req, 4096).catch(() => {
            throw new ReportProblem("请求过大或格式不正确。");
          })
        : null;
      const links = await visible(getUser, write);
      if (JSON.stringify(getUser()) !== JSON.stringify(auth)) deny();
      if (!write && !view) {
        return send(200, {
          ok: true,
          canOrder,
          canManage: canManage(auth),
          today: jobs.today(),
          enabled: links.some(jobs.enabled),
          shops: links.map((link) => ({
            shopKey: link.shopKey,
            shopCode: link.shopCode,
            name: link.name,
            rawName: link.rawName,
            platform: link.platform,
            enabled: jobs.enabled(link),
            modules: modules(link.platform)
              .filter((m) => canOrder || m === "daily")
              .map((m) => store.status(link.scope, m)),
          })),
        });
      }
      const key = write ? body?.shopKey : params.get("shopKey");
      const link = links.find((s) => s.shopKey === key);
      if (!link) deny();
      if (write) return send(202, { ok: true, queued: jobs.queue(link, auth.user.id, body) });
      const range = { dateFrom: params.get("dateFrom"), dateTo: params.get("dateTo") };
      checkPeriod(range.dateFrom, range.dateTo, jobs.today(), 31);
      if (view === "orders")
        return send(200, orderReport(store, link, range, params, { performance, ozonState, shipmentSnapshot }));
      if (view !== "daily") throw new ReportProblem("请选择经营或订单核对。");
      const daily = await readDaily(auth, key, range);
      const fresh = (await visible(getUser)).find((s) => s.scope === link.scope && s.version === link.version);
      if (!fresh || JSON.stringify(getUser()) !== JSON.stringify(auth)) deny();
      return send(200, dailyReport(store, link, range, daily));
    } catch (error) {
      if (error instanceof ReportProblem) return send(error.status, { ok: false, message: error.message });
      return send(503, { ok: false, message: "平台核对暂不可用，请检查报表存储或稍后重试。" });
    }
  }
  return { handle, start: jobs.start };
}
