import { Unzip, UnzipInflate, strToU8, zipSync } from "fflate";
import { decodeShopDirectoryCsv, parseShopDirectoryCsv } from "./shop-directory-file.js";
import { parseXlsx } from "./xlsx-lite.js";

const MAX_BYTES = 1024 * 1024;
const MAX_ROWS = 50;
const common = [
  ["code", "店铺编号", "必填。保留运营使用的编号，每店一行，最多 50 行。", "运营编号", "内部编号"],
  ["name", "自定义名称", "选填。平台名称由授权验证取得。", "店铺名称", "自定义店铺名称"],
  ["shopCode", "中台店铺编号", "选填。关联已有档案请填 TZ-SHOP- 开头的编号。", "中台编号"],
];
const ozon = [
  ["clientId", "卖家 Client ID", "必填。请填写卖家账号的 Client ID。", "卖家ID", "Ozon Client ID"],
  ["apiKey", "卖家 API Key", "必填。只填写卖家密钥。文件含敏感数据，请勿转发。", "Ozon API Key"],
  ["adClientId", "广告 Client ID", "选填。广告的编号、密钥须一起填写。"],
  ["adSecret", "广告 Client Secret", "选填。填写 Performance API 密钥，请勿转发。", "广告 API 密钥", "广告密钥"],
];
const wb = [
  ["tokenType", "令牌类型", "必填。个人、服务或基础，请按实际签发类型填写。", "Token 类型", "授权类型"],
  ["token", "WB Token", "必填。使用只读令牌，请勿将文件发送给他人。", "令牌", "API Key", "WB API Key"],
];
const tokenTypes = new Map([
  ["个人", "personal"], ["personal", "personal"],
  ["服务", "service"], ["service", "service"],
  ["基础", "basic"], ["basic", "basic"],
]);

export class FileError extends Error {
  statusCode = 400;
}
function fail(message) {
  throw new FileError(message);
}

function columns(platform) {
  if (platform !== "ozon" && platform !== "wb") fail("请选择 Ozon 或 WB 平台。");
  return [...common, ...(platform === "ozon" ? ozon : wb)];
}

// Only static labels go into this workbook. Excel input prompts stay outside the data grid.
export function authTemplate(platform) {
  const fields = columns(platform);
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const col = (i) => String.fromCharCode(65 + i);
  const headers = fields.map(([, label], i) =>
    `<c r="${col(i)}1" s="2" t="inlineStr"><is><t>${label}</t></is></c>`).join("");
  const prompts = fields.map(([, label, prompt], i) =>
    `<dataValidation type="none" allowBlank="1" showInputMessage="1" promptTitle="${label}" prompt="${prompt}" sqref="${col(i)}2:${col(i)}${MAX_ROWS + 1}"/>`).join("");
  const sheet = `<worksheet xmlns="${ns}">
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols><col min="1" max="${fields.length}" width="26" style="1" customWidth="1"/></cols>
    <sheetData><row r="1" ht="24" customHeight="1">${headers}</row></sheetData>
    <dataValidations count="${fields.length}">${prompts}</dataValidations>
  </worksheet>`;
  return Buffer.from(zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
    </Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="${platform.toUpperCase()}授权" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="${pkg}">
      <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/>
    </Relationships>`),
    "xl/styles.xml": strToU8(`<styleSheet xmlns="${ns}">
      <fonts count="2"><font><sz val="11"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF164A86"/></patternFill></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="3"><xf xfId="0"/><xf xfId="0" numFmtId="49" applyNumberFormat="1"/><xf xfId="0" fontId="1" fillId="2" applyFill="1" applyFont="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(sheet),
  }));
}

// Unzip incrementally. Never pass user-supplied ZIP sizes or sparse coordinates to xlsx-lite.
function workbookRows(bytes) {
  let total = 0;
  let entries = 0;
  const clean = {};
  const sheet = "xl/worksheets/sheet1.xml";
  const strings = "xl/sharedStrings.xml";
  const unzip = new Unzip((part) => {
    if (++entries > 100 || total + part.originalSize > 4 * MAX_BYTES) fail("工作簿解压后过大，请只保留授权模板。");
    if (/^xl\/worksheets\/[^/]+\.xml$/i.test(part.name) && part.name !== sheet) fail("请只保留模板中的一张授权工作表。");
    const keep = part.name === sheet || part.name === strings;
    const chunks = [];
    part.ondata = (error, chunk, done) => {
      if (error) throw error;
      total += chunk.length;
      if (total > 4 * MAX_BYTES) fail("工作簿解压后过大，请只保留授权模板。");
      if (!keep) return;
      chunks.push(chunk);
      if (!done) return;
      if (clean[part.name]) fail("工作簿存在重复数据，请使用原始模板。");
      const xml = new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks));
      if (/<(?:[\w.-]+:)?f[\s/>]/i.test(xml)) fail("不支持公式，请粘贴为纯文本。");
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail("请使用原始 Excel 模板。");
      let cells = 0;
      for (const [, tag, attrs] of xml.matchAll(/<(row|c|si)\b([^>]*)>/g)) {
        const refs = [...attrs.matchAll(/\sr="([^"]*)"/g)];
        const pattern = tag === "row" ? /^[1-9]\d{0,2}$/ : /^[A-Z][1-9]\d{0,2}$/;
        if (++cells > 1500 || refs.length > 1 || (refs.length && !pattern.test(refs[0][1]))) {
          fail("工作表范围过大，请使用原始模板并删除无关行列。");
        }
      }
      // Explicit empty cells prevent a self-closing tag from consuming the next value.
      clean[part.name] = strToU8(xml.replace(/<(c|row|si)\b([^>]*)\/>/g, "<$1$2></$1>"));
    };
    part.start();
  });
  unzip.register(UnzipInflate);
  for (let start = 0; start < bytes.length; start += 2048) {
    unzip.push(bytes.subarray(start, start + 2048), start + 2048 >= bytes.length);
  }
  if (!clean[sheet]) fail("未找到授权工作表，请使用原始 Excel 模板。");
  return parseXlsx(zipSync(clean, { level: 0 }));
}

const key = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s_*]/g, "");
function readRows(grid, fields, platform) {
  const aliases = new Map();
  for (const [id, label, , ...extra] of fields) {
    for (const name of [id, label, ...extra]) aliases.set(key(name), id);
  }
  const [header = [], ...data] = grid;
  const ids = header.map((label) => aliases.get(key(label)));
  const required = platform === "ozon" ? ["code", "clientId", "apiKey"] : ["code", "tokenType", "token"];
  if (ids.includes(undefined) || new Set(ids).size !== ids.length || required.some(id => !ids.includes(id))) {
    fail("表头缺失、重复或与平台不符，请使用对应平台的授权模板。");
  }
  const rows = [];
  const codes = new Set();
  for (const [i, cells] of data.entries()) {
    if (!cells.some(value => value.trim())) continue;
    if (rows.length >= MAX_ROWS) fail("每次最多导入 50 家店铺，请拆分上传。");
    const line = `第 ${i + 2} 行`;
    if (cells.slice(ids.length).some(Boolean)) fail(`${line}有多余列，请核对模板。`);
    const row = { platform };
    for (const [index, id] of ids.entries()) {
      const value = cells[index]?.trim();
      if (!value) continue;
      if (/^[=+@-]/.test(value)) fail(`${line}不支持公式，请粘贴为纯文本。`);
      if (value.length > 8192 || /[\x00-\x1f\x7f]/.test(value)) fail(`${line}含超长或无效内容。`);
      row[id] = value;
    }
    if (required.some(id => !row[id])) fail(`${line}缺少店铺编号或必填授权信息。`);
    const code = row.code.normalize("NFKC").toLowerCase();
    if (codes.has(code)) fail(`${line}的店铺编号重复。`);
    codes.add(code);
    if (row.shopCode && !/^TZ-SHOP-[A-Z0-9]+$/i.test(row.shopCode)) fail(`${line}的中台店铺编号格式不正确。`);
    if (platform === "wb") {
      row.tokenType = tokenTypes.get(key(row.tokenType).replace(/(令牌|token)$/, ""));
      if (!row.tokenType) fail(`${line}的令牌类型须为个人、服务或基础。`);
    } else if (Boolean(row.adClientId) !== Boolean(row.adSecret)) {
      fail(`${line}的广告 Client ID 和密钥须同时填写或同时留空。`);
    }
    rows.push(row);
  }
  if (!rows.length) fail("没有可导入的店铺，请从表头下方开始填写。");
  return rows;
}

export function parseAuthFile(input) {
  try {
    const { fileName, base64, platform } = input ?? {};
    const fields = columns(platform);
    if (typeof fileName !== "string" || !/\.(csv|xlsx)$/i.test(fileName)) fail("仅支持 .xlsx 或 .csv 文件。");
    if (!base64 || typeof base64 !== "string" || base64.length > 4 * Math.ceil(MAX_BYTES / 3)) fail("请上传不超过 1 MB 的非空文件。");
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length > MAX_BYTES || bytes.toString("base64") !== base64) fail("文件内容无效或超过 1 MB。");
    if (/\.csv$/i.test(fileName)) {
      const csv = decodeShopDirectoryCsv(bytes);
      if (csv.split(/\r\n?|\n/, 1001).length > 1000) fail("请删除无关空行，每次最多导入 50 家店铺。");
      return readRows(parseShopDirectoryCsv(csv), fields, platform);
    }
    return readRows(workbookRows(bytes), fields, platform);
  } catch (error) {
    if (error instanceof FileError) throw error;
    fail("文件无法读取，请使用原始模板，检查编码及格式后重试。");
  }
}
