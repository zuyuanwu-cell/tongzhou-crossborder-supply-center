import { randomBytes } from "node:crypto";
import { dateKeyInTimezone } from "./date-time.js";
import { monthlyWarehouseTimezone } from "./overseas-monthly-consumption.js";
import { workbookFromSheets } from "./monthly-consumption-export.js";
import { buildSlowMovingRisk, rentLevels, rentSku } from "./slow-moving-risk.js";
import { decodeWarehouseRentWorksheet, prepareWarehouseRentImport, rentImportHeaders } from "./warehouse-rent-store.js";
import { parseXlsx } from "./xlsx-lite.js";

const base = "/api/inventory/slow-moving-risk";
const text = (value) => String(value ?? "").trim();
const statuses = { pending: "待扣费", confirmed: "已确认" };
const salesLabels = { activity: "已有动销", zero: "确认零出库", unknown: "动销待核对" };
const skuRentLabels = { confirmed: "有已核对 SKU 费用", warehouse_only: "仅有仓级汇总", missing: "缺 SKU 明细", fx_missing: "缺折算汇率" };

function workbookForRisk(warehouses, rows) {
  const billLabels = new Map(warehouses.map((row) => [row.id, row.name]));
  return workbookFromSheets([
    ["仓库优先级", [
      ["仓库", "国家", "期间开始", "期间结束", "建议清仓SKU", "建议处理量", "涉及可售货值CNY", "选定期间已确认账单CNY（按账单日期）", "待确认仓租CNY", "数据待核实", "仓租来源", "在库经营SKU", "已有动销SKU", "动销待核对SKU", "已核对在库批次SKU", "有期间仓租金额SKU", "出库待对账月份"],
      ...warehouses.map((row) => [row.name, row.country, row.window.from, row.window.to, row.clearanceCount,
        row.clearanceQty, row.clearanceValue, row.periodRent, row.pendingRent, row.needsReview ? "是" : "", row.rentSource,
        row.coverage.stockSkus, row.coverage.movingSkus, row.coverage.unknownSalesSkus, row.coverage.batchSkus, row.coverage.periodRentSkus, row.coverage.disputedMonths.join("、")]),
    ]],
    ["SKU 滞销预警", [
      ["仓库", "SKU", "商品", "可售", "锁定", "最老库龄", "最近有效出库", "近30天有效出库", "成本来源", "单件成本CNY", "库存货值CNY",
        "选定期间已确认账单CNY（按账单日期）", "当前库存累计仓租CNY", "累计计租截至", "仓租占货值", "风险", "建议处理量", "建议", "数据待核实原因", "累计仓租计算口径", "动销证据", "30日出库已对账", "期间SKU仓租状态", "近30天首次入库"],
      ...rows.map((row) => [row.warehouseName, row.sku, row.name, row.available, row.locked, row.maxAge, row.lastSale, row.sales30,
        row.costSource, row.unitCost, row.value, row.periodRent, row.activeRent, row.through,
        row.ratio === null ? "" : (row.ratio * 100).toFixed(2) + "%", rentLevels[row.level], row.clearanceQty, row.recommendation, row.reasons.join("；"), row.rentBasis,
        salesLabels[row.salesEvidence], row.salesComplete ? "是" : "待核对", skuRentLabels[row.periodRentStatus], row.recentFirstInbound ? "WMS确认" : ""]),
    ]],
    ["仓租明细", [
      ["仓库", "SKU", "账单号", "明细号", "批次", "计租起日", "计租止日", "原币", "原币金额", "CNY", "汇率", "汇率生效日", "来源", "账单状态"],
      ...warehouses.flatMap((warehouse) => warehouse.bills.map((bill) => [billLabels.get(warehouse.id), "", bill.billNo, "", "", bill.from || "", bill.chargeOn,
        bill.currency, bill.amount, bill.amountCny, bill.rate, bill.rateDate, bill.source === "topwms_reconciliation" ? "WMS 财务对账" : bill.source,
        statuses[bill.confirmed ? "confirmed" : "pending"]])),
      ...rows.flatMap((row) => row.rentLines.map((line) => [row.warehouseName, row.sku, line.billNo, line.lineId, line.lotId, line.from, line.to,
        line.currency, line.amount, line.amountCny, line.rate, line.rateDate, line.source, statuses.confirmed])),
    ]],
  ]);
}

function sendWorkbook(res, bytes, filename, corsOrigin) {
  res.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="' + filename + '"',
    "Content-Length": bytes.byteLength,
    "Cache-Control": "private, no-store, no-transform",
    "Access-Control-Allow-Origin": corsOrigin,
    "X-Content-Type-Options": "nosniff",
  });
  res.end(Buffer.from(bytes));
}

function publicRow(row) {
  const { rentLines, lots, ...summary } = row;
  return summary;
}

async function workbookBytes(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator ? req.iterator({ destroyOnReturn: false }) : req) {
    size += chunk.length;
    if (size > 5 * 1024 * 1024) throw Object.assign(new Error("Excel 文件不能超过 5MB。"), { statusCode: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createSlowMovingRiskApi({ getContext, rentStore, getAuth, hasPermission, sendJson, readJson, appendActionLog, corsOrigin, now = () => new Date() }) {
  const reports = new Map();
  const previews = new Map();
  function report(context, rentMonth, warehouseId) {
    const allKey = JSON.stringify([context.cacheKey, rentMonth]);
    const cacheKey = warehouseId ? JSON.stringify([allKey, warehouseId]) : allKey;
    for (const prior of [reports.get(cacheKey), warehouseId && reports.get(allKey)]) {
      if (prior && prior.revisions === context.revisions && Date.now() - prior.at < 45_000) return prior.value;
    }
    const warehouses = warehouseId ? context.warehouses.filter((warehouse) => warehouse.id === warehouseId) : context.warehouses;
    const value = buildSlowMovingRisk({ ...context, ...context.getData(warehouses.map(({ id }) => id)), rentMonth,
      warehouses: warehouses.map((warehouse) => ({ ...warehouse, facts: rentStore.get(warehouse.id) })) });
    reports.set(cacheKey, { at: Date.now(), revisions: context.revisions, value });
    while (reports.size > 6) reports.delete(reports.keys().next().value);
    return value;
  }

  return async (req, res, url) => {
    if (url.pathname !== base && !url.pathname.startsWith(base + "/")) return false;
    const auth = getAuth(req);
    const path = url.pathname.slice(base.length);
    const isImport = path.startsWith("/import/");
    const denied = (message) => { sendJson(res, 403, { ok: false, message }); return true; };
    if (!hasPermission(auth, "inventory_value")) return denied("当前账号没有仓库货值查看权限。");
    if (isImport && !hasPermission(auth, "inventory_value_manage")) return denied("导入仓租需要仓库货值成本维护权限。");
    const context = getContext(auth);
    const warehouseId = text(url.searchParams.get("warehouseId"));
    const current = context.warehouses.find((row) => row.id === warehouseId);
    if (warehouseId && !current) return denied("当前账号无权查看该仓。");
    const json = (value, status = 200) => { sendJson(res, status, value); return true; };

    try {
      if (isImport) {
        if (!context.allowWarehouseTotals) return denied("导入整张账单需具有该仓全部 SKU 的查看权限。");
        if (path === "/import/template" && req.method === "GET") {
          sendWorkbook(res, await workbookFromSheets([["仓租和批次", [rentImportHeaders]], ["填写说明", [
            ["记录类型", "业务要求"],
            ["账单明细", "每行对应一条正式仓租明细。填写仓库、账单号、明细号、账单日期、计租起止日、SKU、金额、币种、原账单总金额。批次可核实时填写入库批次及计费数量。"],
            ["原账单总金额", "同账单同币种填写原账单总额。每次提交整张账单，退款或冲销按仓库正式负数记录填入。"],
            ["批次库存", "可单独提交仓库原始批次库存。填写仓库、SKU、入库批次、上架日、可售和锁定量及库存采集日。一个 SKU 提交同日全部在库批次。"],
            ["日期及单号", "日期使用 YYYY-MM-DD，单号或 SKU 含前导零时请设成 Excel 文本。"],
          ]]]), "warehouse-rent-template.xlsx", corsOrigin);
          return true;
        }
        if (!current) return json({ ok: false, message: "请先选择导入的仓库。" }, 400);
        const timestamp = Date.now();
        for (const [token, preview] of previews) {
          if (preview.expiresAt <= timestamp) previews.delete(token);
        }
        const actor = text(auth.user?.id || auth.user?.username);
        if (!actor) return denied("请使用登录的账号导入仓租。");
        if (path === "/import/preview" && req.method === "POST") {
          const bytes = await workbookBytes(req);
          const grid = parseXlsx(bytes, { maxUncompressedBytes: 30 * 1024 * 1024, maxRows: 10_001, maxColumns: 40 });
          const source = decodeWarehouseRentWorksheet(grid, current, dateKeyInTimezone(now(), monthlyWarehouseTimezone(current)));
          const state = rentStore.get(current.id);
          const { groups, errors, patch } = prepareWarehouseRentImport(state, source);
          const token = errors.length ? "" : randomBytes(24).toString("hex");
          if (token) previews.set(token, { actor, warehouseId, revision: state.revision, expiresAt: timestamp + 15 * 60_000, patch });
          while (previews.size > 12) previews.delete(previews.keys().next().value);
          return json({
            token, groups: groups.slice(0, 50), errors: errors.slice(0, 100), billCount: groups.length, lineCount: source.lines.length, lotCount: source.lots.length,
            samples: source.lines.slice(0, 20), lotSamples: source.lots.slice(0, 20),
          });
        }
        if (path === "/import/confirm" && req.method === "POST") {
          const input = await readJson(req);
          const token = text(input.token);
          const preview = previews.get(token);
          if (!preview || preview.actor !== actor || preview.warehouseId !== current.id) {
            return json({ ok: false, message: "预览已过期，请重新上传并核对账单。" }, 409);
          }
          const at = now().toISOString();
          rentStore.update(current.id, { ...preview.patch, metadata: { importedAt: at } }, { actor, at, source: "excel" }, preview.revision);
          previews.delete(token);
          reports.clear();
          appendActionLog(auth, "核对并导入海外仓仓租", "warehouse_rent", current.id,
            { bills: preview.patch.bills.length, lines: preview.patch.lines.length, lots: preview.patch.lots.length });
          return json({ ok: true });
        }
      }
      if (req.method !== "GET") return json({ ok: false, message: "未找到该仓租操作。" }, 404);
      const rentMonth = text(url.searchParams.get("rentMonth"));
      if (rentMonth && (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(rentMonth) || rentMonth > dateKeyInTimezone(now()).slice(0, 7))) {
        return json({ ok: false, message: "请选择本月或更早的仓租月份。" }, 400);
      }
      const value = report(context, rentMonth, warehouseId);
      const country = text(url.searchParams.get("country"));
      const keyword = text(url.searchParams.get("keyword")).slice(0, 150).toUpperCase();
      const level = text(url.searchParams.get("level"));
      const rows = value.rows.filter((row) => (!warehouseId || row.warehouseId === warehouseId) && (!country || row.country === country)
        && (!level || row.level === level) && (!keyword || [row.sku, row.name].some((item) => item.toUpperCase().includes(keyword))));
      const warehouses = value.warehouses.filter((row) => (!warehouseId || row.id === warehouseId) && (!country || row.country === country));
      if (path === "/detail") {
        const sku = rentSku(url.searchParams.get("sku"));
        if (!current || !sku) return json({ ok: false, message: "请选择仓库和 SKU。" }, 400);
        const row = rows.find((entry) => entry.sku === sku);
        return row ? json({ row }) : json({ ok: false, message: "该 SKU 在当前数据范围内无滞销数据。" }, 404);
      }
      if (path === "/bills") {
        if (!current) return json({ ok: false, message: "请选择仓库。" }, 400);
        if (!context.allowWarehouseTotals) return denied("当前账号仅可查看授权 SKU 的仓租明细。");
        return json({ bills: warehouses[0]?.bills || [] });
      }
      if (path === "/export") {
        sendWorkbook(res, await workbookForRisk(warehouses, rows), "overseas-warehouse-slow-moving.xlsx", corsOrigin);
        return true;
      }
      if (path) return json({ ok: false, message: "未找到该仓租操作。" }, 404);
      const pageSize = 50;
      const page = Math.max(1, Math.min(Math.ceil(rows.length / pageSize) || 1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1));
      return json({
        generatedAt: value.generatedAt, options: context.warehouses.map(({ id, name, country }) => ({ id, name, country })),
        warehouses: warehouses.map(({ bills, ...summary }) => summary),
        rows: rows.slice((page - 1) * pageSize, page * pageSize).map(publicRow),
        total: rows.length, page, pageSize, canImport: context.allowWarehouseTotals && hasPermission(auth, "inventory_value_manage"),
      });
    } catch (error) {
      return json({ ok: false, message: error?.message || "仓租数据读取失败。" }, error?.statusCode || 400);
    }
  };
}
