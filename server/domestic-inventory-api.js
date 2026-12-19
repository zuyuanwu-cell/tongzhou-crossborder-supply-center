import { configuredCorsOrigin } from "./http-response.js";
import { hasPermission } from "./access-control.js";

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": configuredCorsOrigin(),
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,Idempotency-Key",
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) reject(Object.assign(new Error("请求内容不能超过 2MB。"), { statusCode: 413 }));
    });
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(Object.assign(new Error("请求 JSON 格式不正确。"), { statusCode: 400 })); }
    });
    req.on("error", reject);
  });
}

function requireIdempotencyKey(req) {
  const key = String(req.headers["idempotency-key"] || "").trim();
  if (!key) {
    throw Object.assign(new Error("写操作必须提供 Idempotency-Key，重试时请复用同一个值。"), {
      statusCode: 428,
      code: "idempotency_key_required",
    });
  }
  if (key.length > 160) {
    throw Object.assign(new Error("Idempotency-Key 不能超过 160 个字符。"), {
      statusCode: 400,
      code: "idempotency_key_too_long",
    });
  }
  return key;
}

export function domesticInventoryContextForAuth(auth) {
  const scopes = auth?.user?.dataScopes || {};
  return {
    auth,
    warehouseIds: Array.isArray(scopes.warehouseIds) ? scopes.warehouseIds.map(String).filter(Boolean) : [],
    countries: Array.isArray(scopes.countries) ? scopes.countries.map(String).filter(Boolean) : [],
    skus: Array.isArray(scopes.skus) ? scopes.skus.map((value) => String(value).replace(/\s+/g, "").toUpperCase()).filter(Boolean) : [],
  };
}

function normalizeProductSku(value) {
  return String(value ?? "").replace(/\s+/g, "").toUpperCase();
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "") ?? "";
}

export function domesticInventoryProductOptions(products = {}, context = {}, filters = {}) {
  const keyword = String(filters.keyword || "").trim().toLowerCase();
  const limit = Math.max(1, Math.min(10000, Math.floor(Number(filters.limit) || 5000)));
  const offset = Math.max(0, Math.floor(Number(filters.offset) || 0));
  const scopedSkus = new Set((context.skus || []).map(normalizeProductSku).filter(Boolean));
  const bySku = new Map();
  const candidates = [...(products.productBase || []), ...(products.catalog || [])];

  for (const product of candidates) {
    const sku = normalizeProductSku(product?.sku || product?.skuNo || product?.countrySku);
    if (!sku || (scopedSkus.size && !scopedSkus.has(sku))) continue;
    const current = bySku.get(sku) || {};
    const includeCosts = context.includeCosts === true;
    bySku.set(sku, {
      id: firstValue(current.id, product?.id, sku),
      sku,
      skuNo: firstValue(current.skuNo, product?.skuNo, product?.sku, sku),
      name: firstValue(current.name, product?.name, product?.productName, product?.nameEn, sku),
      nameEn: firstValue(current.nameEn, product?.nameEn),
      imageUrl: firstValue(current.imageUrl, product?.imageUrl, product?.qualificationImageUrl),
      specification: firstValue(current.specification, product?.specification),
      unit: firstValue(current.unit, product?.unit, "件"),
      barcode: firstValue(current.barcode, product?.barcode),
      brand: firstValue(current.brand, product?.brand),
      category: firstValue(current.category, product?.category),
      ...(includeCosts ? {
        directCostPrice: Number(firstValue(current.directCostPrice, product?.directCostPrice, product?.directPrice, 0)) || 0,
        directPrice: Number(firstValue(current.directPrice, product?.directPrice, 0)) || 0,
      } : {}),
    });
  }

  const matched = [...bySku.values()]
    .filter((product) => !keyword || [product.sku, product.skuNo, product.name, product.nameEn, product.barcode, product.brand, product.category]
      .some((value) => String(value || "").toLowerCase().includes(keyword)))
    .sort((left, right) => left.sku.localeCompare(right.sku, "zh-CN", { numeric: true }));

  return {
    ok: true,
    total: matched.length,
    limit,
    offset,
    products: matched.slice(offset, offset + limit),
  };
}

function requireAnyPermission(auth, permissions, message) {
  if (!permissions.some((permission) => hasPermission(auth, permission))) throw Object.assign(new Error(message), { statusCode: 403, code: "forbidden" });
}

export function domesticInventoryOpenApi() {
  const json = { type: "object", additionalProperties: true };
  const response = (description) => ({ description, content: { "application/json": { schema: json } } });
  return {
    openapi: "3.1.0",
    info: { title: "同舟国内仓进销存 API", version: "1.0.0", description: "登录会话下的国内仓库存、批次、箱规和备货可用量接口。所有接口继续应用角色权限、仓库范围和 SKU 范围。" },
    servers: [{ url: "/", description: "当前同舟供应链服务" }],
    security: [{ sessionBearer: [] }],
    tags: [{ name: "Inventory", description: "库存汇总与仓库" }, { name: "Movements", description: "入库、出库和调整" }, { name: "Transfers", description: "两段式仓间调拨" }, { name: "Lots", description: "批次、条码、生产日期和箱规" }, { name: "Stockup", description: "供海外仓备货调用的国内库存可用量" }],
    paths: {
      "/api/domestic-inventory": { get: { tags: ["Inventory"], operationId: "listDomesticInventory", responses: { 200: response("库存汇总") } } },
      "/api/domestic-inventory/products": { get: { tags: ["Inventory"], operationId: "listDomesticInventoryProducts", parameters: [{ name: "keyword", in: "query", schema: { type: "string" } }, { name: "limit", in: "query", schema: { type: "integer", maximum: 10000 } }, { name: "offset", in: "query", schema: { type: "integer", minimum: 0 } }], responses: { 200: response("可用于国内仓进销存的同舟 SKU 列表") } } },
      "/api/domestic-inventory/warehouses": {
        get: { tags: ["Inventory"], operationId: "listDomesticWarehouses", responses: { 200: response("仓库列表") } },
        post: { tags: ["Inventory"], operationId: "createDomesticWarehouse", responses: { 201: response("已创建仓库"), 403: response("无档案管理权限") } },
      },
      "/api/domestic-inventory/warehouses/{id}": { patch: { tags: ["Inventory"], operationId: "updateDomesticWarehouse", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("已更新仓库"), 403: response("无档案管理权限") } } },
      "/api/domestic-inventory/movements": {
        get: { tags: ["Movements"], operationId: "listDomesticInventoryMovements", responses: { 200: response("库存流水") } },
        post: { tags: ["Movements"], operationId: "createDomesticInventoryMovement", parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } }], requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/MovementInput" } } } }, responses: { 201: response("已创建库存单据"), 409: response("库存不足或幂等冲突") } },
      },
      "/api/domestic-inventory/movements/{id}": { get: { tags: ["Movements"], operationId: "getDomesticInventoryMovement", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("库存单据详情"), 404: response("不存在或不可见") } } },
      "/api/domestic-inventory/transfers": {
        get: { tags: ["Transfers"], operationId: "listDomesticInventoryTransfers", responses: { 200: response("调拨单列表") } },
        post: { tags: ["Transfers"], operationId: "createDomesticInventoryTransfer", parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } }], responses: { 201: response("调拨单已发出"), 409: response("可用库存不足") } },
      },
      "/api/domestic-inventory/transfers/{id}": { get: { tags: ["Transfers"], operationId: "getDomesticInventoryTransfer", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("调拨单详情"), 404: response("不存在或不可见") } } },
      "/api/domestic-inventory/transfers/{id}/receive": { post: { tags: ["Transfers"], operationId: "receiveDomesticInventoryTransfer", responses: { 200: response("调入仓已确认收货"), 409: response("状态已变化") } } },
      "/api/domestic-inventory/transfers/{id}/cancel": { post: { tags: ["Transfers"], operationId: "cancelDomesticInventoryTransfer", responses: { 200: response("调拨已取消并恢复原批次") } } },
      "/api/domestic-inventory/lots": { get: { tags: ["Lots"], operationId: "listDomesticInventoryLots", parameters: ["warehouseId", "sku", "barcode", "lotNo", "keyword", "incompleteOnly"].map((name) => ({ name, in: "query", schema: { type: "string" } })), responses: { 200: response("批次列表") } } },
      "/api/domestic-inventory/lots/{id}": { patch: { tags: ["Lots"], operationId: "updateDomesticInventoryLot", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("已更新批次追溯字段"), 403: response("无入库维护权限") } } },
      "/api/domestic-inventory/lots/{id}/split": { post: { tags: ["Lots"], operationId: "splitDomesticInventoryLot", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("已按实际生产批次拆分库存批次"), 409: response("批次已发生出库，不能安全拆分") } } },
      "/api/domestic-inventory/stockup-availability": { get: { tags: ["Stockup"], operationId: "getDomesticStockupAvailability", parameters: [{ name: "warehouseId", in: "query", required: true, schema: { type: "string" } }, { name: "skus", in: "query", required: true, schema: { type: "string", description: "逗号分隔，最多 100 个" } }], responses: { 200: response("SKU 可用量、批次和可用整箱数") } } },
      "/api/domestic-inventory/opening-import": { post: { tags: ["Movements"], operationId: "importDomesticOpeningInventory", parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string" } }], responses: { 201: response("期初库存已导入"), 403: response("无档案管理权限") } } },
      "/api/domestic-inventory/balances/{warehouseId}/{sku}": { patch: { tags: ["Inventory"], operationId: "updateDomesticSafetyStock", parameters: [{ name: "warehouseId", in: "path", required: true, schema: { type: "string" } }, { name: "sku", in: "path", required: true, schema: { type: "string" } }], responses: { 200: response("已更新安全库存"), 403: response("无档案管理权限") } } },
    },
    components: {
      securitySchemes: { sessionBearer: { type: "http", scheme: "bearer", bearerFormat: "同舟登录令牌" } },
      schemas: {
        MovementInput: { type: "object", required: ["warehouseId", "type", "lines"], properties: { warehouseId: { type: "string" }, type: { type: "string", enum: ["inbound", "outbound", "adjustment"] }, referenceNo: { type: "string" }, occurredAt: { type: "string", format: "date-time" }, note: { type: "string" }, lines: { type: "array", items: { $ref: "#/components/schemas/MovementLineInput" } } } },
        MovementLineInput: { type: "object", required: ["sku", "productName"], properties: { sku: { type: "string" }, productName: { type: "string" }, quantity: { type: "number" }, deltaQty: { type: "number" }, unitCostCny: { type: "number" }, packagingMode: { type: "string", enum: ["piece", "carton"] }, cartonCount: { type: "integer" }, unitsPerCarton: { type: "integer" }, looseQuantity: { type: "integer" }, cartonLengthCm: { type: "number" }, cartonWidthCm: { type: "number" }, cartonHeightCm: { type: "number" }, cartonWeightKg: { type: "number" }, lotNo: { type: "string" }, barcode: { type: "string" }, productionDate: { type: "string", format: "date" }, expiryDate: { type: "string", format: "date" } } },
      },
    },
  };
}

export function createDomesticInventoryApi({ service, getAuth, getProducts = () => ({}), appendActionLog = () => {}, onTransferReceived = async () => ({ ok: true, skipped: true }) }) {
  return async function handleDomesticInventoryApi(req, res, url) {
    if (url.pathname !== "/api/domestic-inventory" && !url.pathname.startsWith("/api/domestic-inventory/")) return false;
    const auth = getAuth(req);
    try {
      if (!hasPermission(auth, "domestic_inventory_view")) throw Object.assign(new Error("当前账号没有国内仓库存查看权限。"), { statusCode: 403, code: "forbidden" });
      const context = domesticInventoryContextForAuth(auth);
      const suffix = url.pathname.replace("/api/domestic-inventory", "") || "/";
      let match;
      if (suffix === "/openapi.json" && req.method === "GET") {
        sendJson(res, 200, domesticInventoryOpenApi());
        return true;
      }
      if (suffix === "/" && req.method === "GET") {
        sendJson(res, 200, service.list(Object.fromEntries(url.searchParams.entries()), context));
        return true;
      }
      if (suffix === "/products" && req.method === "GET") {
        sendJson(res, 200, domesticInventoryProductOptions(getProducts(), {
          ...context,
          includeCosts: hasPermission(auth, "direct_price"),
        }, Object.fromEntries(url.searchParams.entries())));
        return true;
      }
      if (suffix === "/movements" && req.method === "GET") {
        sendJson(res, 200, service.listMovements(Object.fromEntries(url.searchParams.entries()), context));
        return true;
      }
      if ((match = suffix.match(/^\/movements\/([^/]+)$/)) && req.method === "GET") {
        sendJson(res, 200, service.getMovement(decodeURIComponent(match[1]), context));
        return true;
      }
      if (suffix === "/transfers" && req.method === "GET") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有库存调拨查看权限。");
        sendJson(res, 200, service.listTransfers(Object.fromEntries(url.searchParams.entries()), context));
        return true;
      }
      if (suffix === "/transfer-targets" && req.method === "GET") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有库存调拨权限。");
        sendJson(res, 200, service.listTransferTargets(url.searchParams.get("sourceWarehouseId") || "", context));
        return true;
      }
      if ((match = suffix.match(/^\/transfers\/([^/]+)$/)) && req.method === "GET") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有库存调拨查看权限。");
        sendJson(res, 200, service.getTransfer(decodeURIComponent(match[1]), context));
        return true;
      }
      if ((match = suffix.match(/^\/transfers\/([^/]+)\/receive$/)) && req.method === "POST") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有调拨收货权限。");
        const result = service.receiveTransfer(decodeURIComponent(match[1]), context);
        if (!result.idempotentReplay) appendActionLog(auth, "确认国内仓调拨收货", "domestic_inventory_transfer", result.transfer.transferNo, { transferId: result.transfer.id, targetWarehouseId: result.transfer.targetWarehouseId, movementId: result.movementId });
        let collaborationReconciliation;
        try {
          collaborationReconciliation = await onTransferReceived(result.transfer, { actorName: auth.user?.displayName || auth.username || "供应链中台" });
        } catch (error) {
          collaborationReconciliation = { ok: false, queued: false, code: error.code || "collaboration_reconcile_failed", message: String(error.message || error) };
        }
        sendJson(res, 200, { ...result, collaborationReconciliation });
        return true;
      }
      if ((match = suffix.match(/^\/transfers\/([^/]+)\/cancel$/)) && req.method === "POST") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有调拨取消权限。");
        const result = service.cancelTransfer(decodeURIComponent(match[1]), context);
        if (!result.idempotentReplay) appendActionLog(auth, "取消国内仓库存调拨", "domestic_inventory_transfer", result.transfer.transferNo, { transferId: result.transfer.id, sourceWarehouseId: result.transfer.sourceWarehouseId, movementId: result.movementId });
        sendJson(res, 200, result);
        return true;
      }
      if (suffix === "/warehouses" && req.method === "GET") {
        sendJson(res, 200, service.listWarehouses(context));
        return true;
      }
      if ((match = suffix.match(/^\/warehouses\/([^/]+)\/disable-impact$/)) && req.method === "GET") {
        if (!hasPermission(auth, "domestic_inventory_manage")) throw Object.assign(new Error("当前账号没有仓库档案维护权限。"), { statusCode: 403 });
        sendJson(res, 200, service.warehouseDisableImpact(decodeURIComponent(match[1]), context));
        return true;
      }
      if (suffix === "/lots" && req.method === "GET") {
        sendJson(res, 200, service.listLots(Object.fromEntries(url.searchParams.entries()), context));
        return true;
      }
      if ((match = suffix.match(/^\/lots\/([^/]+)$/)) && req.method === "PATCH") {
        requireAnyPermission(auth, ["domestic_inventory_receive", "domestic_inventory_manage"], "当前账号没有入库批次维护权限。");
        const result = service.updateLot(decodeURIComponent(match[1]), await readBody(req), context);
        appendActionLog(auth, "更新国内仓库存批次", "domestic_inventory_lot", result.lot.sku, { lotId: result.lot.id, warehouseId: result.lot.warehouseId });
        sendJson(res, 200, result);
        return true;
      }
      if ((match = suffix.match(/^\/lots\/([^/]+)\/split$/)) && req.method === "POST") {
        requireAnyPermission(auth, ["domestic_inventory_receive", "domestic_inventory_manage"], "当前账号没有库存批次拆分权限。");
        const result = service.splitLot(decodeURIComponent(match[1]), await readBody(req), context);
        appendActionLog(auth, "拆分国内仓库存批次", "domestic_inventory_lot", result.sku, { originalLotId: result.originalLotId, warehouseId: result.warehouseId, splitCount: result.lots.length });
        sendJson(res, 200, result);
        return true;
      }
      if (suffix === "/stockup-availability" && req.method === "GET") {
        sendJson(res, 200, service.stockupAvailability(Object.fromEntries(url.searchParams.entries()), context));
        return true;
      }
      if (suffix === "/warehouses" && req.method === "POST") {
        if (!hasPermission(auth, "domestic_inventory_manage")) throw Object.assign(new Error("当前账号没有仓库档案维护权限。"), { statusCode: 403 });
        const result = service.createWarehouse(await readBody(req), context);
        appendActionLog(auth, "新增国内仓库", "domestic_inventory_warehouse", result.warehouse.name, { warehouseId: result.warehouse.id });
        sendJson(res, 201, result);
        return true;
      }
      if ((match = suffix.match(/^\/warehouses\/([^/]+)$/)) && req.method === "PATCH") {
        if (!hasPermission(auth, "domestic_inventory_manage")) throw Object.assign(new Error("当前账号没有仓库档案维护权限。"), { statusCode: 403 });
        const result = service.updateWarehouse(decodeURIComponent(match[1]), await readBody(req), context);
        appendActionLog(auth, "更新国内仓库", "domestic_inventory_warehouse", result.warehouse.name, { warehouseId: result.warehouse.id });
        sendJson(res, 200, result);
        return true;
      }
      if (suffix === "/movements" && req.method === "POST") {
        const body = await readBody(req);
        const requiredPermission = body.type === "inbound" ? "domestic_inventory_receive" : body.type === "outbound" ? "domestic_inventory_issue" : "domestic_inventory_adjust";
        requireAnyPermission(auth, [requiredPermission, "domestic_inventory_manage"], "当前账号没有对应的库存流水登记权限。");
        const result = service.createMovement(body, context, requireIdempotencyKey(req));
        appendActionLog(auth, "登记国内仓库存流水", "domestic_inventory_movement", result.movementNo, { movementId: result.movementId, type: result.type, warehouseId: result.warehouseId });
        sendJson(res, 201, result);
        return true;
      }
      if (suffix === "/transfers" && req.method === "POST") {
        requireAnyPermission(auth, ["domestic_inventory_transfer", "domestic_inventory_manage"], "当前账号没有库存调拨权限。");
        const result = service.createTransfer(await readBody(req), context, requireIdempotencyKey(req));
        if (!result.idempotentReplay) appendActionLog(auth, "发起国内仓库存调拨", "domestic_inventory_transfer", result.transferNo, { transferId: result.transferId, sourceWarehouseId: result.sourceWarehouseId, targetWarehouseId: result.targetWarehouseId });
        sendJson(res, 201, result);
        return true;
      }
      if (suffix === "/opening-import" && req.method === "POST") {
        if (!hasPermission(auth, "domestic_inventory_manage")) throw Object.assign(new Error("当前账号没有期初库存导入权限。"), { statusCode: 403 });
        const result = service.importOpeningBalances(await readBody(req), context, requireIdempotencyKey(req));
        appendActionLog(auth, "导入国内仓期初库存", "domestic_inventory_movement", result.movementNo, { movementId: result.movementId, warehouseId: result.warehouseId });
        sendJson(res, 201, result);
        return true;
      }
      if ((match = suffix.match(/^\/balances\/([^/]+)\/([^/]+)$/)) && req.method === "PATCH") {
        if (!hasPermission(auth, "domestic_inventory_manage")) throw Object.assign(new Error("当前账号没有库存参数维护权限。"), { statusCode: 403 });
        const result = service.updateSafetyStock(decodeURIComponent(match[1]), decodeURIComponent(match[2]), await readBody(req), context);
        appendActionLog(auth, "更新国内仓安全库存", "domestic_inventory_balance", result.sku, { warehouseId: result.warehouseId, safetyStockQty: result.safetyStockQty });
        sendJson(res, 200, result);
        return true;
      }
      sendJson(res, 404, { ok: false, code: "not_found", message: "国内仓库存接口不存在。" });
      return true;
    } catch (error) {
      sendJson(res, Number(error?.statusCode || 400), { ok: false, code: error?.code || "domestic_inventory_error", message: error?.message || "国内仓库存操作失败。", ...(error?.details ? { details: error.details } : {}) });
      return true;
    }
  };
}
