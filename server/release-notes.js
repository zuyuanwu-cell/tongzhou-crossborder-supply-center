import { readFile } from "node:fs/promises";

// Publish only reviewed product copy. Never derive this response from Git, user feedback or audit logs.
const sensitive = /(?:https?:|www\.|[\w.-]+\.[a-z]{2,}\b|[@\\]|[a-z]:\/|(?:\d{1,3}\.){3}\d|[a-f0-9]{7,}|\d{4,}|[¥￥$€₽]|(?:\d+[\d,.]*\s*(?:元|万|单|件|家|人))|(?:密钥|口令|密码|令牌|账号|姓名|地址|手机|单号|客户名)\s*[:：=]|bearer|webhook|(?:key|token|secret)\s*[=:]|[a-z0-9_-]{16,})/iu;
const clean = (value, max) => typeof value === "string" && value.trim() && value.length <= max &&
  !sensitive.test(value.normalize("NFKC")) && !/[\x00-\x1f<>]/.test(value);

export function publicNotes(data, strict = false) {
  const notes = [];
  for (const release of data) {
    const date = release?.date;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Array.isArray(release.items) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) {
      if (strict) throw Error("更新日志日期或格式无效");
      continue;
    }
    const items = [];
    for (const item of release.items) {
      if (["新增","优化","修复","调整"].includes(item?.type) && clean(item.area, 24) && clean(item.text, 180)) {
        items.push({type:item.type,area:item.area,text:item.text});
      } else if (strict) throw Error(date+" 的更新说明需检查敏感信息或字段格式");
    }
    if (items.length) notes.push({date,items});
    else if (strict) throw Error("更新日志内容不能为空");
  }
  return notes.sort((a,b)=>b.date.localeCompare(a.date));
}

export async function readReleaseNotes(strict = false) {
  const source = await readFile(new URL("../config/release-notes.json", import.meta.url),"utf8");
  return publicNotes(JSON.parse(source),strict);
}
