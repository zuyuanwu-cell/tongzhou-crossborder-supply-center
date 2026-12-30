import assert from "node:assert/strict";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { authTemplate, parseAuthFile } from "../server/shop-auth-file.js";
import { parseXlsx } from "../server/xlsx-lite.js";

function parse(bytes, platform = "ozon", fileName = "授权.xlsx") {
  return parseAuthFile({ fileName, platform, base64: Buffer.from(bytes).toString("base64") });
}
function csv(text, platform = "ozon") {
  return parse(text, platform, "授权.CSV");
}
// All credentials below are synthetic placeholders. Check that errors never echo them.
const placeholder = "test-only-private-value";
function rejects(fn, pattern) {
  assert.throws(fn, error => {
    assert.equal(error.statusCode, 400);
    assert.match(error.message, pattern);
    assert.equal(error.message.includes(placeholder), false);
    return true;
  });
}

const path = "xl/worksheets/sheet1.xml";
const fields = ["店铺编号", "自定义名称", "中台店铺编号"];
const headers = {
  ozon: [...fields, "卖家 Client ID", "卖家 API Key", "广告 Client ID", "广告 Client Secret"],
  wb: [...fields, "令牌类型", "WB Token"],
};
for (const platform of ["ozon", "wb"]) {
  const template = authTemplate(platform);
  assert.ok(Buffer.isBuffer(template));
  assert.deepEqual(parseXlsx(template), [headers[platform]]);
  const xml = strFromU8(unzipSync(template)[path]);
  assert.match(xml, /showInputMessage="1"/);
  assert.doesNotMatch(xml, /<f[\s>]/);
  rejects(() => parse(template, platform), /没有可导入/);
  rejects(() => parse(template, platform === "ozon" ? "wb" : "ozon"), /表头/);
}

function workbook(platform, row, extra = {}) {
  const files = unzipSync(authTemplate(platform));
  files[path] = strToU8(strFromU8(files[path]).replace("</sheetData>", row + "</sheetData>"));
  return zipSync({ ...files, ...extra });
}

const ozonRow = `<row r="2">
  <c r="A2" t="s"><v>0</v></c><c r="B2"/><c r="C2"/>
  <c r="D2" t="inlineStr"><is><t>000501</t></is></c>
  <c r="E2" t="inlineStr"><is><t>${placeholder}</t></is></c>
</row>`;
const strings = { "xl/sharedStrings.xml": strToU8("<sst><si><t>TZ-OZON-001</t></si></sst>") };
assert.deepEqual(parse(workbook("ozon", ozonRow, strings)), [
  { platform: "ozon", code: "TZ-OZON-001", clientId: "000501", apiKey: placeholder },
]);
const wbRow = `<row r="2">
  <c r="A2" t="inlineStr"><is><t>TZ-WB-001</t></is></c>
  <c r="D2" t="inlineStr"><is><t>服务</t></is></c>
  <c r="E2" t="inlineStr"><is><t>${placeholder}</t></is></c>
</row>`;
assert.deepEqual(parse(workbook("wb", wbRow), "wb"), [
  { platform: "wb", code: "TZ-WB-001", tokenType: "service", token: placeholder },
]);
assert.deepEqual(csv(`\uFEFF${headers.ozon.join(",")}\r\nOO1,"Store, One",TZ-SHOP-ABCDEF1234,001,${placeholder},adv-id,ad-key\r\n`), [
  { platform: "ozon", code: "OO1", name: "Store, One", shopCode: "TZ-SHOP-ABCDEF1234",
    clientId: "001", apiKey: placeholder, adClientId: "adv-id", adSecret: "ad-key" },
]);
const types = csv("code,tokenType,token\nW1,个人令牌,x\nW2,基础,y\nW3,service,z\nW4,personal,t\nW5,basic,q", "wb");
assert.deepEqual(types.map(r => r.tokenType), ["personal", "basic", "service", "personal", "basic"]);
const many = ["code,clientId,apiKey", ...Array.from({ length: 50 }, (_, i) => `O${i},1,${placeholder}`)].join("\n");
assert.equal(csv(many).length, 50);
rejects(() => csv(many + "\nO51,1,x"), /50/);
rejects(() => csv(many + "\nO51,1,x", "wb"), /表头/);
rejects(() => csv(`code,clientId,apiKey,adClientId\nO1,1,${placeholder},ad`), /广告/);
rejects(() => csv(`code,tokenType,token\nW1,test,${placeholder}`, "wb"), /类型/);
rejects(() => csv(`code,clientId,apiKey\nO1,1,${placeholder}\no1,2,x`), /重复/);
rejects(() => csv(`code,clientId,apiKey\n,1,${placeholder}`), /缺少/);
rejects(() => csv(`code,clientId,apiKey,卖家 API Key\nO1,1,${placeholder},x`), /表头/);
rejects(() => csv(`code,clientId,apiKey\n=O1,1,${placeholder}`), /公式/);
rejects(() => csv(`code,clientId,apiKey\nO1,1,"${placeholder}`), /文件无法读取/);
rejects(() => parse(workbook("wb", wbRow.replace("<is>", "<f>1</f><is>")), "wb"), /公式/);
rejects(() => parse(workbook("wb", wbRow.replace("A2", "XFD99999999")), "wb"), /范围/);
rejects(() => parse(workbook("wb", wbRow, { "xl/worksheets/sheet2.xml": strToU8(wbRow) }), "wb"), /一张/);
rejects(() => parse(workbook("wb", wbRow, { "extra": new Uint8Array(4 * 1024 * 1024) }), "wb"), /解压/);
rejects(() => parse(Buffer.alloc(1024 * 1024 + 1)), /1 MB/);
rejects(() => parse(placeholder, "ozon", "导入.xlsm"), /xlsx/);
rejects(() => parse(placeholder), /工作表|无法读取/);
rejects(() => parseAuthFile({ platform: "wb", fileName: "x.csv", base64: placeholder }), /文件内容/);
rejects(() => authTemplate(placeholder), /平台/);
rejects(() => parseAuthFile(null), /平台/);
console.log("shop authorization file tests passed");
