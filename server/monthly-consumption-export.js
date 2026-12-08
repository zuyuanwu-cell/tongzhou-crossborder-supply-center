import { strToU8, zip } from "fflate";

const xml = (value) => String(value ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const schema = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relations = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelations = "http://schemas.openxmlformats.org/package/2006/relationships";

function sheet(rows) {
  return '<worksheet xmlns="' + schema + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetData>'
    + rows.map((row) => "<row>" + row.map((value) => typeof value === "number"
      ? "<c><v>" + value + "</v></c>"
      : '<c t="inlineStr"><is><t xml:space="preserve">' + xml(value) + "</t></is></c>").join("") + "</row>").join("")
    + "</sheetData></worksheet>";
}

const exportPartSize = 64 * 1024;

export function monthlyConsumptionExportPart(bytes, part) {
  const totalParts = Math.ceil(bytes.byteLength / exportPartSize);
  if (!Number.isInteger(part) || part < 0 || part >= totalParts) throw new Error("无效的 Excel 文件分段。");
  const offset = part * exportPartSize;
  const chunk = bytes.subarray(offset, offset + exportPartSize);
  return { part, totalParts, byteLength: bytes.byteLength, data: Buffer.from(chunk).toString("base64") };
}

export function exportMonthlyConsumption(data) {
  const identity = (row) => [row.warehouseName, row.sku, row.productName];
  const metrics = (row) => [row.shipped, row.otherOutbound, row.received, row.restocked, row.awaitingReceipt, row.awaitingDisposition, row.scrapped];
  const balancesComplete = data.mode === "warehouse" ? data.completeness.monthEnd : data.completeness.returns;
  const completed = [data.completeness.shipments, data.completeness.shipments, data.completeness.returns, data.completeness.returns,
    balancesComplete, balancesComplete, data.completeness.returns];
  const metricNames = ["shipped", "otherOutbound", "received", "restocked", "awaitingReceipt", "awaitingDisposition", "scrapped"];
  const summaryValues = (row) => metrics(row).map((value, index) => {
    const field = metricNames[index];
    const checked = row.warehouseId ? data.metricCoverage?.[row.warehouseId]?.[field] : data.metricComplete?.[field];
    const complete = checked === undefined ? completed[index] : checked === "verified" || checked === true;
    return value != null && (value || complete) ? value : "数据不足";
  });
  const label = data.mode === "shipment" ? "按发货月追踪" : "按仓库动作月对账";
  const summaryMetrics = ["订单实际发货", "其他出库", "退货实收", "重新上架", "退货未到仓", "已到仓待处置", "确认报废"];
  const balanceHeaders = ["备货好品上架", "期末实存", "期末试算", "实存－试算", "WMS 日账期末", "WMS 日账差", "期末快照时间", "差异说明"];
  const quantities = (row) => [row.inboundQty, row.closingQty, row.theoreticalQty, row.variance, row.wmsClosingQty, row.wmsVariance]
    .map((value) => value ?? "数据不足");
  const closeValues = (row) => [...quantities(row), row.closingCapturedAt || "", row.balanceNote || row.coverageNote || ""];
  const sheets = [
    ["SKU 月汇总", [
      ["仓库", "SKU", "商品", "月初库存", "期初快照采集时间", ...summaryMetrics, ...(data.balance ? ["本月申请退货件数", ...balanceHeaders] : [])],
      ["合计", "", "", data.openingComplete ? data.openingTotal : "数据不足", "", ...summaryValues(data.summary),
        ...(data.balance ? [data.summary.requested, ...closeValues(data.balance)] : [])],
      ...data.rows.map((row) => [...identity(row), row.openingQty ?? "数据不足", row.openingCapturedAt || "", ...summaryValues(row),
        ...(data.balance ? [row.requested, ...closeValues(row)] : [])]),
    ]],
    ["出库明细", [
      ["发货仓", "SKU", "商品", "发货日", "WMS 出库时间", "原订单号", "WMS 出库单号", "数量", "出库类型"],
      ...data.shipments.map((row) => [...identity(row), row.date, row.shippedAt, row.orderNo, row.wmsOrderNo, row.quantity, row.kind === "shipped" ? "订单出库" : "其他出库"]),
    ]],
    ["退货明细", [
      ["汇总仓库", "SKU", "商品", "发货仓", "退货仓", "订单号", "退货单", "物流单号", "发货日期", "退货发起", "实收时间", "上架时间", "报废时间", "应退", ...summaryMetrics.slice(2), "数据来源", "口径提示"],
      ...data.returns.map((row) => [...identity(row), row.shippingWarehouse, row.receivingWarehouse, row.orderNo, row.returnNo,
        row.trackingNumber, row.shippingDate, row.initiatedAt, row.receivedAt, row.restockedAt, row.scrappedAt, row.expected, ...metrics(row).slice(2), row.source, row.notes]),
    ]],
    ["数据覆盖与异常", [
      ["月份", data.period.month], ["口径", label], ["报表生成时间", data.generatedAt],
      ["SKU 筛选", data.sku], ["出库数据", data.completeness.shipments ? "完整" : "数据不足，汇总为已确认小计"],
      ["退货数据", data.completeness.returns ? "完整" : "数据不足，汇总为已确认小计"],
      ["月末退货未到仓", data.mode === "shipment" ? "使用最新累计结果" : data.completeness.monthEnd ? "可核对" : "数据不足"],
      ["月初期初", data.openingBasis === "earliest_retained"
        ? "历史月份按仓库取月初 1 日最早留存的库存快照，按可售加锁定计算"
        : "取月初 1 日北京时间 03:00 采集窗口内的正式快照"],
      ["仓库", "业务时区", "出库同步时间", "退货同步时间", "期初快照采集时间", "说明"],
      ...data.coverage.map((row) => [row.warehouseName, row.timezone, row.orderSync, row.returnSync, row.openingCapturedAt, row.notes]),
      [],
      ["仓库", "SKU", "商品", "原订单号", "退货单号", "异常原因"],
      ...data.exceptions.map((row) => [...identity(row), row.orderNo, row.returnNo, row.reason]),
    ]],
  ];
  if (data.balance) sheets.splice(1, 0,
    ["仓库月结", [
      ["仓库", "期初实存", ...balanceHeaders, "期初快照时间", "WMS 核对时间"],
      ...(data.warehouseBalances || []).map((row) => [row.warehouseName, row.openingQty ?? "数据不足", ...closeValues(row),
        row.openingCapturedAt, row.verifiedAt]),
    ]],
    ["备货上架凭证", [
      ["仓库", "SKU", "商品", "WMS 入库单", "关联备货单", "实际上架时间", "好品上架件数", "来源"],
      ...(data.inbounds || []).map((row) => [...identity(row), row.wmsOrderNo, row.orderNo, row.receivedAt, row.quantity, row.source]),
    ]],
  );
  if (data.yearReview?.length) sheets.push(["年度逐月核对", [
    ["月份", "仓库", "核对截至", "中台期初", "中台期末", "WMS日账期初", "WMS日账期末", "WMS日账试算差", "出库单数", "出库件数",
      "备货好品上架", "月末退货待处置", "确认报废", "核对说明"],
    ...data.yearReview.map((row) => [row.month, row.warehouseName, row.checkedThrough, row.openingQty ?? "缺快照",
      row.closingQty ?? "缺快照", row.wmsOpeningQty, row.wmsClosingQty, row.wmsVariance, row.outboundDocs, row.outboundQty, row.inboundQty,
      row.pendingQty, row.scrapQty, row.notes]),
  ]]);
  return workbookFromSheets(sheets);
}

export function workbookFromSheets(sheets) {
  const files = {
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + sheets.map((_, index) => '<Override PartName="/xl/worksheets/sheet' + (index + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") + "</Types>",
    "_rels/.rels": '<Relationships xmlns="' + packageRelations + '"><Relationship Id="rId1" Type="' + relations + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="' + schema + '" xmlns:r="' + relations + '"><sheets>' + sheets.map(([name], index) => '<sheet name="' + xml(name) + '" sheetId="' + (index + 1) + '" r:id="rId' + (index + 1) + '"/>').join("") + "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="' + packageRelations + '">' + sheets.map((_, index) => '<Relationship Id="rId' + (index + 1) + '" Type="' + relations + '/worksheet" Target="worksheets/sheet' + (index + 1) + '.xml"/>').join("") + "</Relationships>",
  };
  sheets.forEach(([, rows], index) => { files["xl/worksheets/sheet" + (index + 1) + ".xml"] = sheet(rows); });
  return new Promise((resolve, reject) => zip(Object.fromEntries(Object.entries(files).map(([path, value]) => [path, strToU8(value)])),
    { level: 3 }, (error, result) => error ? reject(error) : resolve(result)));
}
