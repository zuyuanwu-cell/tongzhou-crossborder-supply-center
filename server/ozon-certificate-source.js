import { fields, issues } from "./ozon-quality-fields.js";
import { check, digest } from "./ozon-quality-store.js";

const categories = new Map([
  ["俄罗斯EAC","EAC"],["俄罗斯EAC证书","EAC"],
  ["俄罗斯国际认证","国家注册证书"],["俄罗斯国家注册证书","国家注册证书"],["俄罗斯国家证书","国家注册证书"],
]);
export function kindOf(src) {
  return categories.get(String(src.qualificationCategory || "").replace(/\s/g,"").toUpperCase());
}
function date(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t+8*3600000).toISOString().slice(0,10) : "";
}
function identity(kind,number) {
  if(kind==="EAC") {
    const m=/^(?:ЕАЭС|EAEU)\s*(?:N|№)?\s*(RU|KG|AM|BY|KZ)\s+([ДС])[-–][A-Z]{2}\.[^\s]+$/u.exec(number);
    if(m)return {certificate_country:m[1],certificate_type:m[2]==="Д"?"DECLARATION":"CERTIFICATE_OF_CONFORMITY",accordance_type:"EAEU"};
  } else if(kind==="国家注册证书") {
    const m=/^(RU|KG|AM|BY|KZ)\.\d{2}\.[A-ZА-Я0-9]{2}\.\d{2}\.\d{3}\.R\.\d{6}\.\d{2}\.\d{2}$/u.exec(number);
    if(m)return {certificate_country:m[1],certificate_type:"CERTIFICATE_OF_REGISTRATION",accordance_type:"EAEU",product_type:"PRODUCTS_SUBJECT_TO_REGISTRATION"};
  }
  return null;
}
export function sourceProblem(src) {
  if(!kindOf(src))return "仅支持俄罗斯国家注册证书和 EAC";
  const status=String(src.dateCheck || "").trim();
  if ((status && !["已核验","核验通过"].includes(status)) || (src.termType && !["固定期限","长期有效","永久有效","无期限"].includes(src.termType))) {
    return "简道云日期待核实，请先更正原件和核验状态";
  }
  if (["长期有效","永久有效","无期限"].includes(src.termType) && src.expiryDate) return "简道云有效期冲突，请先核实";
  return "";
}
export function candidate(src) {
  const kind=kindOf(src), number=String(src.certificateNumber || "").trim();
  const primary=identity(kind,number);
  const defaults=kind==="EAC" ? {certificate_type:"DECLARATION"} :
    {certificate_type:"CERTIFICATE_OF_REGISTRATION",product_type:"PRODUCTS_SUBJECT_TO_REGISTRATION"};
  const data={name:String(src.productName || src.qualificationName || number).slice(0,256),number,issue_date:date(src.effectiveDate),
    expiry:date(src.expiryDate),infinite:["长期有效","永久有效","无期限"].includes(src.termType),
    accordance_type:"",certificate_country:"",product_type:"",link_to_registry:"",...defaults,...primary};
  const files=src.files.map((file,index)=>({index,name:file.name}));
  let problem=sourceProblem(src);
  if(!problem && number && !primary) problem="编号格式无法确认，请核实类型和签发国";
  if(!problem && files.length>1) problem="有多份附件，请选择证书原件";
  if(!problem && files.length===1 && (src.files[0].previewOnly || !/\.(pdf|png|jpe?g)$/i.test(files[0].name))) problem="缺少可用原件";
  if(!problem) {
    try {problem=issues({fields:fields(data),files});}catch(e){problem=e.message;}
  }
  return {fields:data, files, problem};
}
export function validateDocument(src,data) {
  const kind=kindOf(src);
  check(kind && (kind==="EAC" ? ["DECLARATION","CERTIFICATE_OF_CONFORMITY"].includes(data.certificate_type) :
    data.certificate_type==="CERTIFICATE_OF_REGISTRATION"),"证书类型与简道云资质不一致");
  check(!src.certificateNumber || src.certificateNumber.trim()===data.number,"编号已由简道云提供，修改编号请先更新资质库");
  const rules=identity(kind,data.number);
  if(rules) for(const [key,value] of Object.entries(rules)) check(data[key]===value,"签发国或证书类型与编号不一致");
  check(data.accordance_type==="EAEU" && ["RU","KG","KZ","AM","BY"].includes(data.certificate_country),"请确认欧亚经济联盟签发国和认证标准");
  check(!sourceProblem(src),sourceProblem(src));
}

// A single original may be filed against several SKUs. Names are seller-side labels.
export function documentKey(record) {
  if(!record)return "";
  const {name,...data}=record.fields;
  return digest(JSON.stringify([data,record.files.map(f=>f.sha).sort()]));
}
