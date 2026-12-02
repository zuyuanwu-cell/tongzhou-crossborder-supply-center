import { strFromU8, unzipSync } from "fflate";

const text = (value) => String(value ?? "");

function decodeXmlEntities(value) {
  return text(value)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function textOf(xml) {
  const cleaned = text(xml).replace(/<rPh[\s\S]*?<\/rPh>/g, "");
  return [...cleaned.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => decodeXmlEntities(match[1]))
    .join("");
}

function columnIndex(reference) {
  const letters = /^([A-Z]+)/.exec(text(reference).toUpperCase())?.[1] || "";
  let value = 0;
  for (const letter of letters) value = value * 26 + letter.charCodeAt(0) - 64;
  return value - 1;
}


function checkWorkbookSize(data, limit) {
  const zip = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  let end = zip.length - 22;
  for (; end >= Math.max(0, zip.length - 65_557); end -= 1) {
    if (zip.readUInt32LE(end) === 0x06054b50 && end + 22 + zip.readUInt16LE(end + 20) === zip.length) break;
  }
  if (end < Math.max(0, zip.length - 65_557)) throw new Error("Excel 文件不完整。");
  const count = zip.readUInt16LE(end + 10);
  const directorySize = zip.readUInt32LE(end + 12);
  let offset = zip.readUInt32LE(end + 16);
  if (!count || count > 200 || offset + directorySize > end) throw new Error("Excel 文件结构超过导入限制。");
  let expanded = 0;
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > end || zip.readUInt32LE(offset) !== 0x02014b50) throw new Error("Excel 文件目录有误。");
    expanded += zip.readUInt32LE(offset + 24);
    if (expanded > limit) throw new Error("Excel 解压内容太大，请拆分文件。");
    offset += 46 + zip.readUInt16LE(offset + 28) + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
  }
}

export function parseXlsx(buffer, { maxUncompressedBytes, maxRows = Infinity, maxColumns = Infinity } = {}) {

  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (maxUncompressedBytes) checkWorkbookSize(data, maxUncompressedBytes);
  let archive;
  try {

    archive = unzipSync(data);
  } catch {
    throw new Error("文件不是有效的 xlsx（可能已损坏或被加密），请用 Excel 另存为 .xlsx 后重试。");
  }
  const sheetPath = Object.keys(archive).find((path) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(path));
  if (!sheetPath) throw new Error("这个 xlsx 里没有可读的工作表，请确认文件内容。");

  const sharedStrings = [];
  const sharedPath = Object.keys(archive).find((path) => /^xl\/sharedStrings\.xml$/i.test(path));
  if (sharedPath) {
    const sharedXml = strFromU8(archive[sharedPath]);
    for (const match of sharedXml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) sharedStrings.push(textOf(match[1]));
  }

  const grid = [];
  const sheetXml = strFromU8(archive[sheetPath]);
  for (const rowMatch of sheetXml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
    const rowAttributes = rowMatch[0].slice(0, rowMatch[0].indexOf(">"));
    const declaredRow = Number(/\sr="(\d+)"/.exec(rowAttributes)?.[1] || 0);
    const row = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c(\s[^>]*)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = cellMatch[1] || "";
      const body = cellMatch[2] || "";
      const reference = /\sr="([A-Z]+[0-9]+)"/i.exec(attributes)?.[1] || "";
      const targetColumn = reference ? columnIndex(reference) : row.length;
      if (targetColumn >= maxColumns) throw new Error("Excel 列数超过导入限制。");
      const type = /\st="([^"]+)"/.exec(attributes)?.[1] || "";
      const rawValue = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = "";
      if (type === "s") {
        const sharedIndex = Number(rawValue);
        value = Number.isInteger(sharedIndex) && sharedStrings[sharedIndex] !== undefined ? sharedStrings[sharedIndex] : "";
      } else if (type === "inlineStr") value = textOf(body);
      else if (type === "b") value = text(rawValue) === "1" ? "TRUE" : "FALSE";
      else if (rawValue !== undefined) value = decodeXmlEntities(rawValue).trim();
      while (row.length < targetColumn) row.push("");
      row[targetColumn] = value;
    }
    const targetRow = declaredRow > 0 ? declaredRow - 1 : grid.length;
    if (targetRow >= maxRows) throw new Error("Excel 行数超过导入限制。");
    while (grid.length < targetRow) grid.push([]);
    grid[targetRow] = row;
  }
  return grid.map((row) => row.map((cell) => text(cell)));
}
