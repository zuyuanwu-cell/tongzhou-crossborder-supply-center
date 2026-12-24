import { check, digest } from "./ozon-quality-store.js";

export const dictionary = {
  types: { DECLARATION: "符合性声明", CERTIFICATE_OF_CONFORMITY: "合格证书", CERTIFICATE_OF_REGISTRATION: "国家注册证书",
    REGISTRATION_CERTIFICATE: "注册证书", REFUSED_LETTER: "拒绝信", SAFETY_DATA_SHEET: "安全数据表", VETERINARY_COVER_DOCUMENT: "兽医随附文件" },
  standards: { NATIONAL: "国家", EAEU: "欧亚经济联盟", CHEMICAL_PRODUCTS: "化学产品安全护照", SAFETY_DATA_SHEET: "安全数据表（SDS）", REJECTION_LETTER: "拒绝信" },
  products: { PRODUCTS_SUBJECT_TO_REGISTRATION: "须强制注册的商品" },
};
const isoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const region = new Intl.DisplayNames(["zh-CN"], { type: "region", fallback: "none" });
export const day = () => new Date(Date.now()+28800000).toISOString().slice(0,10);
export function fields(input) {
  const result = {};
  for (const key of ["number","name","certificate_country","certificate_type","accordance_type","product_type","link_to_registry","issue_date","expiry"]) {
    const value = input?.[key] ?? "";
    check(typeof value === "string" && !/[\x00-\x1F]/.test(value) && value.length <= (key === "link_to_registry" ? 1000 : 256), "请检查证书字段格式和长度");
    result[key] = value.trim();
  }
  result.infinite = input?.infinite === true;
  result.certificate_country = result.certificate_country.toUpperCase();
  const country = result.certificate_country;
  check(!country || (/^[A-Z]{2}$/.test(country) && !["ZZ","XX"].includes(country) && region.of(country)), "请填写有效的两位签发国家代码");
  for (const [key, list] of [["certificate_type","types"],["accordance_type","standards"],["product_type","products"]]) {
    check(!result[key] || Object.keys(dictionary[list]).includes(result[key]), "请使用列表中的类型和标准");
  }
  check(!result.link_to_registry || /^https:\/\/[^/\s@]+(?:\/\S*)?$/.test(result.link_to_registry), "登记网址须为 HTTPS 链接");
  check(!(result.infinite && result.expiry), "长期有效与到期日期只能选一项");
  check((!result.issue_date || isoDate(result.issue_date)) && (!result.expiry || isoDate(result.expiry)), "请核实日期");
  check(!result.expiry || result.expiry >= result.issue_date, "到期日期不能早于签发日期");
  return result;
}
export function issues(record) {
  const f = record.fields;
  const missing = [];
  for (const [key,label] of [["number","证书编号"],["name","名称"],["certificate_type","证书类型"],["issue_date","签发日"]]) {
    if (!f[key]) missing.push(label);
  }
  if (Object.keys(dictionary.types).slice(0,4).includes(f.certificate_type)) {
    if (!f.certificate_country) missing.push("签发国");
    if (!f.accordance_type) missing.push("认证标准");
  }
  if (f.certificate_type === "CERTIFICATE_OF_REGISTRATION" && !f.product_type) missing.push("商品类型");
  if (!f.expiry && !f.infinite) missing.push("有效期");
  if (!record.files.length) missing.push("原件");
  return [missing.length ? "待补充 " + missing.join("、") : "", f.issue_date > day() && "签发日在未来",
    f.expiry && f.expiry < day() && "证书已过期"].filter(Boolean).join("，");
}
export function materialize(record, readFile) {
  const {expiry,infinite,issue_date,...rest} = record.fields;
  const [year,month,day] = expiry.split("-").map(Number);
  return { params: {
    ...Object.fromEntries(Object.entries(rest).filter(([,v])=>v)),
    issue_date: issue_date + "T00:00:00Z", expired_date: infinite ? { infinite:true } : { date:{ year,month,day } },
    files:record.files.map(file=>({name:file.name, file_content:readFile(file).toString("base64")})), skus:[]
  }};
}
export function requirements(response, params) {
  check(Array.isArray(response?.params) && response.params.length > 0, "平台必填项不完整");
  for (const field of response.params) {
    check(typeof field?.name === "string" && typeof field.required === "boolean", "平台必填项格式异常");
    const key = field.name.toLowerCase().replace(/^params\./,"");
    const value = key === "infinite" ? !!params.expired_date.infinite : key.split(".").reduce((v,k)=>v && Object.prototype.hasOwnProperty.call(v,k) ? v[k] : undefined,params);
    const supplied = value != null && value !== "" && (!Array.isArray(value) || value.length);
    check(!field.required || supplied, "平台另有必填项，请在卖家后台核实");
    if (!supplied || field.variants == null) continue;
    check(Array.isArray(field.variants), "平台选项格式异常");
    if (field.variants.length) {
      const choices = field.variants.map(v=>v?.value).filter(v=>typeof v === "string" && v && v.toLowerCase() !== "unknown");
      // Seller API returns the country code under name, with literal "unknown" in value.
      if(key==="certificate_country" && !choices.length) {
        const codes=field.variants.map(v=>v?.name).filter(v=>["RU","AM","KZ","BY","KG","NotEAEU"].includes(v));
        check(codes.includes(value),"平台未返回可用的签发国选项");
        continue;
      }
      check(choices.includes(value) || (key === "certificate_country" && choices.includes("NotEAEU") && !["RU","KZ","AM","KG","BY"].includes(value)), "平台未提供对应选项，请转人工办理");
    }
  }
}

export const validId = id => /^[1-9]\d{0,19}$/.test(String(id)) && (typeof id === "string" || Number.isSafeInteger(id));
export async function approved(call) {
  const found = new Map(), seen = new Set();
  let pages;
  for (let page=1; page<=1000; page++) {
    const {result} = await call({page,page_size:100,status:"approved"});
    const count = result?.page_count, list = result?.certificates;
    pages ??= count;
    check(Number.isInteger(count) && count === pages && count >= 0 && count <= 1000 && Array.isArray(list) && list.length <= 100 &&
      (count > 0 || !list.length) && (list.length || (page === 1 && count <= 1)), "证书清单分页不完整");
    for (const cert of list) {
      const id = String(cert?.certificate_id);
      check(validId(cert?.certificate_id) && !seen.has(id) && cert.status_code === "approved" &&
        typeof cert.certificate_number === "string" && cert.certificate_number.trim(), "平台编号、状态或证书 ID 异常");
      seen.add(id);
      const number = cert.certificate_number.trim();
      if (!found.has(number)) found.set(number, []);
      found.get(number).push(id);
    }
    if (page >= pages) return found;
  }
  throw new Error("page limit");
}

export function sourceOf(row) {
  const fallback = row.id === row.sku + "-" + row.qualificationName;
  const source = digest(JSON.stringify(fallback ? ["derived",row.productRecordId || row.sku,row.qualificationCategory] : ["id",row.id]));
  // Ignore rotation of signed URLs, include file identity and business metadata.
  const fingerprint = digest(JSON.stringify([row.productRecordId,row.sku,row.qualificationName,row.market,row.qualificationCategory,row.certificateNumber,row.dateCheck,row.termType,row.effectiveDate,row.expiryDate,
    row.files.map(f=>[f.name,f.fileId || String(f.url || "").split("?")[0]])]));
  return { source, fingerprint };
}
export async function original(file, fetcher = globalThis.fetch) {
  check(!file.previewOnly, "不能使用预览图，请上传原件");
  const template = process.env.JIANYUN_FILE_DOWNLOAD_TEMPLATE;
  const fromId = !file.url && file.fileId && template?.includes("{fileId}");
  const url = new URL(fromId ? template.replace("{fileId}",encodeURIComponent(file.fileId)) : file.url || "https://invalid.invalid");
  check(url.protocol === "https:" && !url.username && !url.password && !url.port &&
    (fromId || url.hostname === "files.jiandaoyun.com") && !/thumbnail|imageView|imageMogr|x-oss-process|preview/i.test(url.pathname+url.search),
    "原件来源不支持或只有预览图，请上传原文件");
  const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),30000);
  try {
    const response = await fetcher(url, { signal:controller.signal, redirect:"error", headers: fromId && process.env.JIANYUN_API_KEY ? {Authorization:"Bearer "+process.env.JIANYUN_API_KEY} : {} });
    check(response.status === 200 && response.body, "无法获取原件，请同步资质库或重新上传");
    const chunks = [];
    let size = 0;
    for await (const part of response.body) {
      size += part.length;
      check(size <= 20971520, "原件超过 20 MB");
      chunks.push(part);
    }
    return Buffer.concat(chunks);
  } finally {clearTimeout(timer);controller.abort();}
}
