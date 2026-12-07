import { Resvg } from "@resvg/resvg-js";
import { strToU8, zipSync } from "fflate";
import { openTrustedProductImage } from "./stockup-dispatch-documents.js";

const mainNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const officeRels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRels = "http://schemas.openxmlformats.org/package/2006/relationships";
const mime = "application/vnd.openxmlformats-officedocument";
const px = 9525;
const maxImageBytes = 4 * 1024 * 1024;
const maxWorkbookImageBytes = 48 * 1024 * 1024;

const xml = (value) => String(value ?? "")
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
  .replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]);

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const header = [
  "产品图", "SKU", "产品名称", "规格", "单位", "",
  "实收数量", "良品数量", "破损数量", "短缺数量", "待判断数量", "批号", "生产日期", "有效期至", "实物条码",
  "箱数", "每箱装量", "箱长 cm", "箱宽 cm", "箱高 cm", "单箱毛重 kg", "备注",
];
const widths = [14, 25, 33, 20, 8, 15, 13, 13, 13, 13, 14, 20, 15, 15, 22, 10, 12, 12, 12, 12, 16, 32];

function columnName(index) {
  let result = "";
  for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) {
    result = String.fromCharCode(65 + ((number - 1) % 26)) + result;
  }
  return result;
}

function cell(value, index, row, style) {
  const open = '<c r="' + columnName(index) + row + '" s="' + style + '"';
  if (typeof value === "number" && Number.isFinite(value)) return open + "><v>" + value + "</v></c>";
  return open + ' t="inlineStr"><is><t xml:space="preserve">' + xml(value) + "</t></is></c>";
}

function imageSize(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { extension: "png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let offset = 2; offset + 9 < bytes.length;) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) { offset += 1; continue; }
    if (marker === 0xda || marker === 0xd9) return null;
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8) {
      return { extension: "jpg", width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
    }
    offset += 2 + length;
  }
  return null;
}

function workbookThumbnail(bytes, size) {
  const scale = Math.min(1, 164 / size.width, 130 / size.height);
  if (scale === 1 && bytes.length <= 32 * 1024) return { ...size, bytes };
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  const format = size.extension === "jpg" ? "jpeg" : "png";
  const content = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="${width}" height="${height}" href="data:image/${format};base64,${bytes.toString("base64")}"/></svg>`;
  const rendered = new Resvg(content).render();
  return { extension: "png", width, height, bytes: rendered.asPng() };
}

async function readImage(url, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 4500);
  signal.addEventListener("abort", abort, { once: true });
  try {
    if (signal.aborted) return null;
    const response = await openTrustedProductImage(url, controller.signal);
    if (!response?.ok || !response.body || Number(response.headers.get("content-length")) > maxImageBytes) {
      await response?.body?.cancel();
      return null;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxImageBytes) return null;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

async function collectImages(lines, loadImage) {
  const timeout = AbortSignal.timeout(12_000);
  const cache = new Map();
  const placed = [];
  let row = 0;
  let totalBytes = 0;
  async function worker() {
    while (row < lines.length && !timeout.aborted) {
      const index = row++;
      for (const url of lines[index].imageCandidates || []) {
        if (timeout.aborted) break;
        if (!cache.has(url)) {
          cache.set(url, Promise.resolve().then(() => loadImage(url, timeout)).then((image) => {
            const bytes = image ? Buffer.from(image) : null;
            const size = bytes && bytes.length <= maxImageBytes ? imageSize(bytes) : null;
            if (!size?.width || !size.height || size.width * size.height > 24_000_000) return null;
            const thumbnail = workbookThumbnail(bytes, size);
            if (totalBytes + thumbnail.bytes.length > maxWorkbookImageBytes) return null;
            totalBytes += thumbnail.bytes.length;
            return thumbnail;
          }).catch(() => null));
        }
        const image = await cache.get(url);
        if (image) {
          placed[index] = { url, image };
          break;
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, lines.length) }, worker));
  return placed;
}

const relationships = (body) => declaration + '<Relationships xmlns="' + packageRels + '">' + body + "</Relationships>";
const rel = (id, type, target) => '<Relationship Id="' + id + '" Type="' + officeRels + "/" + type + '" Target="' + target + '"/>';

function drawings(pictures, files) {
  const images = new Map();
  const anchors = [];
  let drawingRels = "";
  pictures.forEach(({ url, image }, row) => {
    if (!images.has(url)) {
      const id = "rId" + (images.size + 1);
      const filename = "product" + (images.size + 1) + "." + image.extension;
      images.set(url, id);
      files["xl/media/" + filename] = image.bytes;
      drawingRels += rel(id, "image", "../media/" + filename);
    }
    const scale = Math.min(82 / image.width, 65 / image.height);
    const w = Math.max(1, Math.round(image.width * scale));
    const h = Math.max(1, Math.round(image.height * scale));
    anchors.push(
      '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>' + Math.round((103 - w) / 2 * px) +
      '</xdr:colOff><xdr:row>' + (row + 4) + '</xdr:row><xdr:rowOff>' + Math.round((80 - h) / 2 * px) +
      '</xdr:rowOff></xdr:from><xdr:ext cx="' + w * px + '" cy="' + h * px +
      '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (row + 1) + '" name="产品图 ' + (row + 1) +
      '"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="' + images.get(url) +
      '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
      '</xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>',
    );
  });
  files["xl/drawings/drawing1.xml"] = strToU8(declaration + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + officeRels + '">' + anchors.join("") + "</xdr:wsDr>");
  files["xl/drawings/_rels/drawing1.xml.rels"] = strToU8(relationships(drawingRels));
  files["xl/worksheets/_rels/sheet1.xml.rels"] = strToU8(relationships(rel("rId1", "drawing", "../drawings/drawing1.xml")));
}

const styles = declaration + '<styleSheet xmlns="' + mainNs + '"><fonts count="3">' +
  '<font><sz val="10"/><name val="Microsoft YaHei"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>' +
  '<font><b/><sz val="14"/><color rgb="FF164A86"/><name val="Microsoft YaHei"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF164A86"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFE9F4FF"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1"/>' +
  '<xf numFmtId="14" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export async function buildStockupInspectionWorkbook(document, { loadImage = readImage } = {}) {
  const { lines, requestNo, workOrderNo, warehouseName } = document;
  const pictures = await collectImages(lines, loadImage);
  const hasPictures = pictures.some(Boolean);
  const lastColumn = columnName(widths.length - 1);
  const lastRow = lines.length + 4;
  const info = [requestNo && "备货单 " + requestNo, workOrderNo && "工单 " + workOrderNo, warehouseName && "国内仓 " + warehouseName].filter(Boolean).join("　");
  const rows = [
    '<row r="1" ht="26" customHeight="1">' + cell("国内仓验收录入表", 0, 1, 2) + "</row>",
    '<row r="2" ht="19" customHeight="1">' + cell(info, 0, 2, 0) + "</row>",
    '<row r="3" ht="19" customHeight="1">' + cell("按实物填写蓝底列。同一 SKU 有多个实物批次时，可另起一行记录。", 0, 3, 0) + "</row>",
    '<row r="4" ht="25" customHeight="1">' + header.map((title, i) => cell(i === 5 ? (workOrderNo ? "预计验收数量" : "备货需求数量") : title, i, 4, 1)).join("") + "</row>",
  ];
  lines.forEach((line, i) => {
    const number = i + 5;
    const values = [pictures[i] ? "" : "暂无可用图片", line.sku, line.productName, line.specification, line.unit, line.quantity];
    const cells = values.map((value, column) => cell(value, column, number, 0));
    for (let column = values.length; column < widths.length; column++) {
      const style = column === 11 || column === 14 ? 4 : column === 12 || column === 13 ? 5 : 3;
      cells.push('<c r="' + columnName(column) + number + '" s="' + style + '"/>');
    }
    rows.push('<row r="' + number + '" ht="60" customHeight="1">' + cells.join("") + "</row>");
  });
  const types = declaration + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="' + mime + '.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + mime + '.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="' + mime + '.spreadsheetml.styles+xml"/>' +
    (hasPictures ? '<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/xl/drawings/drawing1.xml" ContentType="' + mime + '.drawing+xml"/>' : "") + "</Types>";
  const cols = widths.map((value, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + value + '" customWidth="1"/>').join("");
  const merges = [1, 2, 3].map((row) => '<mergeCell ref="A' + row + ':I' + row + '"/>').join("");
  const files = {
    "[Content_Types].xml": strToU8(types),
    "_rels/.rels": strToU8(relationships(rel("rId1", "officeDocument", "xl/workbook.xml"))),
    "xl/workbook.xml": strToU8(declaration + '<workbook xmlns="' + mainNs + '" xmlns:r="' + officeRels + '"><sheets><sheet name="验收录入" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8(relationships(rel("rId1", "worksheet", "worksheets/sheet1.xml") + rel("rId2", "styles", "styles.xml"))),
    "xl/styles.xml": strToU8(styles),
    "xl/worksheets/sheet1.xml": strToU8(declaration + '<worksheet xmlns="' + mainNs + '" xmlns:r="' + officeRels + '">' +
      '<dimension ref="A1:' + lastColumn + lastRow + '"/><sheetViews><sheetView workbookViewId="0">' +
      '<pane xSplit="3" ySplit="4" topLeftCell="D5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' +
      "<cols>" + cols + "</cols><sheetData>" + rows.join("") + '</sheetData><autoFilter ref="A4:' + lastColumn + lastRow +
      '"/><mergeCells count="3">' + merges + "</mergeCells>" + (hasPictures ? '<drawing r:id="rId1"/>' : "") + "</worksheet>"),
  };
  if (hasPictures) drawings(pictures, files);
  return Buffer.from(zipSync(files, { level: 3 }));
}
