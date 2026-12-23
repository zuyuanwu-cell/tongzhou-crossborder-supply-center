import { inflateSync } from "fflate";
import { headers, maxRows } from "./after-sales-import-schema.json";

export type ImportRow = { line: number; cells: string[]; error?: string };

// Only inflate the four XML parts we actually read. Size checks precede allocation.
function workbookParts(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const invalid = "无法读取工作簿，请用 Excel 或 WPS 另存为未加密的 .xlsx 文件。";
  let end = buffer.byteLength - 22;
  while (end >= 0 && end >= buffer.byteLength - 65557 &&
    !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === buffer.byteLength)) end--;
  if (end < 0 || end < buffer.byteLength - 65557 || u16(end + 10) > 250) throw new Error(invalid);
  let offset = u32(end + 16);
  const entries = new Map<string, () => string>();
  let total = 0;
  for (let i = 0; i < u16(end + 10); i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50 || (u16(offset + 8) & 1)) throw new Error(invalid);
    const length = u16(offset + 28);
    const local = u32(offset + 42);
    const compressed = u32(offset + 20);
    const size = u32(offset + 24);
    const method = u16(offset + 10);
    if (offset + 46 + length > end || local + 30 > end || u32(local) !== 0x04034b50) throw new Error(invalid);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, length));
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    if (start + compressed > end || entries.has(name) || ![0, 8].includes(method)) throw new Error(invalid);
    total += size;
    if (total > 16 * 1024 * 1024) throw new Error("解压后的工作簿超过 16 MB，请拆分数据并移除内嵌图片。");
    entries.set(name, () => {
      const data = new Uint8Array(buffer, start, compressed);
      const bytes = method === 8 ? inflateSync(data, new Uint8Array(size + 1)) : data;
      if (bytes.length !== size) throw new Error(invalid);
      return decoder.decode(bytes);
    });
    offset += 46 + length + u16(offset + 30) + u16(offset + 32);
  }
  return (path: string) => {
    const source = entries.get(path)?.();
    if (!source || /<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error(invalid);
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.getElementsByTagNameNS("*", "parsererror").length) throw new Error(invalid);
    return doc;
  };
}

function tags(element: Document | Element, tag: string) {
  return Array.from(element.getElementsByTagNameNS("*", tag));
}
function richText(element: Element) {
  return tags(element, "t").filter((node) => node.parentElement?.localName !== "rPh").map((node) => node.textContent).join("");
}

export async function readAfterSalesWorkbook(file: File): Promise<ImportRow[]> {
  if (!/\.xlsx$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024) throw new Error("请选择不超过 5 MB 的 .xlsx 模板文件。");
  const xml = workbookParts(await file.arrayBuffer());
  const sheets = tags(xml("xl/workbook.xml"), "sheet").filter((sheet) => sheet.getAttribute("name") === "售后导入");
  if (sheets.length !== 1) throw new Error("需要一个名为「售后导入」的工作表，请下载标准模板。");
  const id = Array.from(sheets[0].attributes).find((attr) => attr.localName === "id")?.value;
  const rel = tags(xml("xl/_rels/workbook.xml.rels"), "Relationship").find((entry) => entry.getAttribute("Id") === id);
  const path = rel?.getAttribute("Target")?.replace(/^\/xl\//, "") || "";
  if (!/^worksheets\/[\w.-]+\.xml$/.test(path)) throw new Error("无法定位售后导入表，请重新下载模板。");
  const sheet = xml("xl/" + path);
  if (tags(sheet, "mergeCell").length) throw new Error("请取消合并单元格，并在每一行填写平台后台订单号。");
  let strings: string[] | undefined;
  const rows: ImportRow[] = [];
  let last = 0;
  for (const row of tags(sheet, "row")) {
    const line = Number(row.getAttribute("r"));
    if (!Number.isInteger(line) || line <= last) throw new Error("工作表行号异常，请将数据粘贴到新模板。");
    last = line;
    const cells = headers.map(() => "");
    const seen = new Set<string>();
    let error = "";
    for (const c of tags(row, "c")) {
      const ref = c.getAttribute("r") || "";
      const col = /^([A-Z]+)(\d+)$/.exec(ref);
      if (!col || Number(col[2]) !== line || seen.has(ref)) throw new Error("单元格坐标错误，请将数据粘贴到新模板。");
      seen.add(ref);
      const index = col[1].charCodeAt(0) - 65;
      const type = c.getAttribute("t") || "n";
      const raw = tags(c, "v")[0]?.textContent || "";
      if (tags(c, "f").length) throw new Error(ref + " 含公式，请先复制并粘贴为值，核对订单号后再导入。");
      let value = type === "inlineStr" ? richText(c) : raw;
      if (type === "s" && raw) {
        strings ??= tags(xml("xl/sharedStrings.xml"), "si").map(richText);
        if (strings[Number(raw)] == null) throw new Error(ref + " 文本索引异常，请检查原表。");
        value = strings[Number(raw)];
      }
      value = value.trim();
      if (!value) continue;
      if (col[1].length > 1 || index >= cells.length) throw new Error(ref + " 超出模板列范围，请保留标准表头。");
      if (value.length > 2000) throw new Error(ref + " 内容过长，请缩短到 2000 字以内。");
      if (!["inlineStr", "s", "str", "n"].includes(type)) error = ref + " 的单元格类型有误，请检查原值。";
      if ([0, 4].includes(index) && (type === "n" || /^[+-]?\d+(\.\d+)?E[+-]?\d+$/i.test(value))) {
        error = ref + " 须用文本格式，请从原始数据重新复制完整单号或 SKU，避免丢位。";
      }
      cells[index] = value;
    }
    if (!cells.some(Boolean)) continue;
    if (line === 1) {
      const mismatch = headers.findIndex((title, i) => title !== cells[i]);
      if (mismatch !== -1) throw new Error("表头不符，第 " + (mismatch + 1) + " 列应为「" + headers[mismatch] + "」。");
    }
    rows.push({ line, cells, error });
    if (rows.length > maxRows + 1) throw new Error("每批最多 " + maxRows + " 行，请分批导入。");
  }
  if (rows[0]?.line !== 1) throw new Error("请保留模板首行表头。");
  if (rows.length === 1) throw new Error("「售后导入」没有数据。请在该表第 2 行起填写，示例页不会导入。");
  return rows.slice(1);
}
