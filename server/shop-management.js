import { randomUUID } from "node:crypto";
import { selfIds } from "./ru-warehouse-scope.js";

const clean = v => String(v ?? "").trim();
const codePattern = /(?:^|[^A-Z0-9])([A-Z]{2}(TK|SP|WB|OZ|SH|LZ)[638](\d{3,}))(?![A-Z0-9])/i;
const readCode = v => (clean(v).match(codePattern)?.[1] || "").toUpperCase();
const platform = v => {
  const p = clean(v).toLowerCase();
  return Object.entries({tiktok:"TK",shopee:"SP",ozon:"OZ",wildberries:"WB",wb:"WB",shein:"SH",lazada:"LZ"})
    .find(([name, code]) => p.includes(name) || p === code.toLowerCase())?.[1] || "";
};
const site = v => ({"印尼":"ID","印度尼西亚":"ID","菲律宾":"PH","马来西亚":"MY","马来":"MY","越南":"VN","俄罗斯":"RU","中国":"CN","泰国":"TH","新加坡":"SG","墨西哥":"MX","哈萨克斯坦":"KZ","台湾":"TW"})[v] || clean(v).toUpperCase();
const required = (ok, message) => { if (!ok) throw new Error(message); };
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const rulesBase = {channels:{},types:{},markets:{},platforms:{}};
const dateMs = v => {
  const s = clean(v);
  if (!s) return NaN;
  return Date.parse(/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d)?$/.test(s) ? s.replace(" ","T")+"+08:00" : s);
};

export function authorizationState({state, expiresAt, checkedAt, kind}, now = Date.now()) {
  if (state === "manual") return "手工店铺";
  if (state === "invalid") return "已失效";
  if (state === "unbound") return "未绑定";
  const end = dateMs(expiresAt), check = dateMs(checkedAt);
  if (end <= now) return kind === "ms" ? "日期已过待核实" : "登记已到期";
  if (Number.isFinite(end) && end-now <= 14*86400000) return "即将到期";
  if (!Number.isFinite(check)) return "待核实";
  if (now-check > (kind === "ms" ? 2 : 14)*86400000) return "需复核";
  if (state !== "active") return "待核实";
  return kind === "ms" ? "妙手已返回" : "人工已核验";
}

export function centerData(settings) {
  const s = settings.shopCenter || {};
  return {
    profiles:{...s.profiles}, checks:{...s.checks}, resolutions:{...s.resolutions},
    history:[...(s.history || [])], series:{...s.series},
  };
}
function person(a = {}) {
  return {ownerId:clean(a.ownerId),ownerName:clean(a.ownerName),projectGroup:clean(a.projectGroup)};
}
export function aliasFor(p, owner) {
  if (!p?.code || !p.channel || !p.identity || !clean(owner)) return "";
  const suffix = ["TK","SP"].includes(p.code.slice(2,4)) ? p.identity.slice(-6) : p.identity;
  return [p.channel, "运营", clean(owner), p.code, suffix].join("-");
}

// All assignment writers, including user access and spreadsheet imports, share one atomic save.
export function recordTransfers(previous, next, at, fallback, actor) {
  const center = centerData(next);
  for (const key of new Set([...Object.keys(previous.shopAssignments),...Object.keys(next.shopAssignments)])) {
    const before = person(previous.shopAssignments[key]), after = person(next.shopAssignments[key]);
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    const inferred = fallback?.(key) || "";
    before.projectGroup ||= inferred;
    after.projectGroup ||= inferred;
    const p = center.profiles[key];
    const oldAlias = previous.shopCenter?.profiles?.[key]?.alias || "";
    if (p) center.profiles[key] = {...p,alias:aliasFor(p,after.ownerName)};
    center.history.push({key,at,before,after,oldAlias,alias:center.profiles[key]?.alias || "",
      actor:actor || next.shopAssignments[key]?.updatedBy || "管理操作"});
  }
  next.shopCenter = center;
}
export function ownerAt(history, key, when) {
  if (!/T\d{2}:\d{2}.*(?:Z|[+-]\d\d:\d\d)$/.test(when || "") || !Number.isFinite(Date.parse(when))) return null;
  const changes = history.filter(x=>x.key===key);
  const last = changes.slice().reverse().find(x=>Date.parse(x.at) <= Date.parse(when));
  return last?.after || changes[0]?.before || null;
}

export function buildCenter({directory, settings, master, warehouses, register, admin, now=Date.now()}) {
  const center = centerData(settings);
  const byId = new Map(master.map(m=>[clean(m.shopId),m]));
  const used = new Set(directory.shops.map(s=>s.miaoshouShopId));
  const links = new Map(warehouses.map(w=>[w.id,w]));
  const codes = register?.codes || {};
  const series = {...register?.series};
  const reserve = v => {
    const code = readCode(v);
    if (code) series[code.slice(2,4)] = Math.max(series[code.slice(2,4)]||0,Number(code.slice(5)));
  };
  const records = directory.shops.map(s=>({...s}));
  if (directory.canManage) {
    for (const m of master) {
      const id = clean(m.shopId);
      if (!id || used.has(id)) continue;
      const key = "ms:"+id, a = settings.shopAssignments[key] || {};
      records.push({key,virtual:true,rawName:"",displayName:m.shopNick||m.platformShopName||id,
        platform:m.platform,country:m.site||m.siteName,warehouseIds:[],orderLines:0,
        miaoshouShopId:id,miaoshouAlias:m.shopNick||"",miaoshouShopName:m.platformShopName||"",
        miaoshouMatched:true,miaoshouBindingStale:m.connectionStatus==="invalid",...person(a)});
    }
  }
  const codeCount = new Map(), msCount = new Map();
  for (const s of records) {
    const p = center.profiles[s.key];
    const names = [s.rawName,s.miaoshouAlias,s.displayName,p?.code];
    const found = [...new Set(names.map(readCode).filter(Boolean))];
    s.code = p?.code || found[0] || "";
    s.issues = [];
    if (found.length>1) s.issues.push("多个编码");
    if (s.code) codeCount.set(s.code,(codeCount.get(s.code)||0)+1);
    if (s.miaoshouShopId) msCount.set(s.miaoshouShopId,(msCount.get(s.miaoshouShopId)||0)+1);
    if (s.miaoshouBindingStale) s.issues.push("妙手绑定失效");
    if (s.miaoshouShopId && !s.virtual && center.profiles["ms:"+s.miaoshouShopId]) s.issues.push("有首单前档案待关联");
    if (directory.canManage) names.forEach(reserve);
  }
  if (directory.canManage) {
    [...Object.keys(codes),...(register?.reserved||[]),...Object.values(center.profiles).map(x=>x.code),
      ...master.map(x=>x.shopNick)].forEach(reserve);
    for (const [p,n] of Object.entries(center.series)) series[p]=Math.max(series[p]||0,n);
  }
  const grants=[];
  for (const s of records) {
    const p = center.profiles[s.key], code=s.code;
    const m = byId.get(s.miaoshouShopId);
    const parsed = clean(s.miaoshouAlias||s.displayName).match(/^([A-Z0-9]+)-运营-(.+?)-([A-Z]{4}[638]\d{3,})-([^\s]+)$/i);
    s.market = site(s.country || m?.site); s.platformCode=platform(s.platform);
    if (code && (codeCount.get(code)>1 || codes[code]?.length>1)) s.issues.push("编码重复");
    if (code && s.platformCode && code.slice(2,4)!==s.platformCode) s.issues.push("平台不符");
    if (code && s.market.length===2 && code.slice(0,2)!==s.market) s.issues.push("站点不符");
    if (s.miaoshouShopId && msCount.get(s.miaoshouShopId)>1) s.issues.push("多条档案关联同一妙手店");
    if (register?.review?.[code]) s.issues.push(register.review[code]);
    if (codes[code]?.some(r=>r.incomplete)) s.issues.push("登记信息缺失");
    s.fingerprint=JSON.stringify([s.issues,code,s.miaoshouShopId,s.miaoshouAlias,s.rawName]);
    s.confirmed=Boolean(p?.verified && p.fingerprint===s.fingerprint);
    if (s.confirmed) s.issues=[];
    if (s.market.length!==2) s.market=p?.market||s.code.slice(0,2);
    s.standard=p?.alias || "";
    if (s.standard) s.displayName=s.standard;
    s.channel=p?.channel || parsed?.[1] || "";
    s.kind=code[4] || "";
    s.sync = !s.standard ? "待完善" : !m ? "仅中台" : s.standard===m.shopNick ? "已一致" : "待外部改名";
    if (directory.canManage) {
      s.identity=p?.identity || "";
      s.id=p?.id || "";
      s.suffix=parsed?.[3]===s.code ? parsed[4] : "";
    }
    if (m) {
      grants.push({key:s.key,kind:"ms",name:"妙手 ERP",alias:m.shopNick||"",reference:clean(m.shopId),
        state:m.connectionStatus==="invalid"?"invalid":["normal","active"].includes(clean(m.status).toLowerCase())?"active":"unknown",
        expiresAt:m.gmtExpire||"",checkedAt:m.lastSeenAt||directory.miaoshouSyncedAt||"",lastAuth:m.gmtLastAuth||""});
    }
    for (const id of s.warehouseIds) {
      const wh=links.get(id);
      const kind=id===selfIds[1]?"dd":wh?.providerId==="sea_wms" && /神牛|shenniu/i.test([wh.name,wh.baseUrl,id].join(" "))?"sn":"warehouse";
      const check=center.checks[JSON.stringify([s.key,id])]||{};
      grants.push({key:s.key,id,kind,name:kind==="dd"?"俄罗斯 2 仓 · 东达":wh?.name||id,
        alias:s.rawName,state:"unknown",checkedAt:"",expiresAt:"",...check});
    }
  }
  const visible=new Set(records.map(s=>s.key));
  const reviews=[];
  if (admin) for (const [code,list] of Object.entries(codes)) {
    const issue=[list.length>1?"跨表重码":"",register.review?.[code],list.some(x=>x.incomplete)?"资料不全":""].filter(Boolean).join(" · ");
    if (issue) reviews.push({code,issue,sources:list.map(x=>x.sheet+" 第"+x.row+"行"),decision:center.resolutions[code]});
  }
  return {records, grants:grants.map(g=>({...g,label:authorizationState(g,now)})),reviews,admin,
    rules:directory.canManage ? register?.rules || rulesBase : rulesBase,
    ready:Boolean(register?.rules && Object.keys(codes).length),series:directory.canManage?series:{},
    history:directory.canManage ? center.history.filter(h=>visible.has(h.key)).reverse():[],
    version:JSON.stringify([settings.updatedAt,directory.miaoshouSyncedAt])};
}

// Executed synchronously after the request body is read, against a fresh directory.
// No network call or await between validation, allocation and atomic persistence.
export function changeCenter({data,settings,body,user,accounts,now=new Date().toISOString()}) {
  required(data.version===body.version,"档案或妙手数据已更新，请刷新后重新确认。");
  const actor=user.displayName || user.username;
  const center=centerData(settings);
  const out={...settings,shopCenter:center,shopAssignments:{...settings.shopAssignments}};
  const note=clean(body.note);
  required(!/(?:bearer |api[-_ ]?key|token|password|[\w-]{35,})/i.test(note),"请勿填写密钥、密码或令牌。");
  required(note.length<=200,"核对说明最多 200 字。");
  if (body.action==="review") {
    required(data.admin && note && data.reviews.some(r=>r.code===body.code),"需要管理员核对原登记记录并填写说明。");
    required(["两店保留原码","资料已核实","重新核实"].includes(body.decision),"请选择处理意见。");
    center.resolutions[body.code]={at:now,actor,note,decision:body.decision};
    return out;
  }
  const row=data.records.find(s=>s.key===body.key);
  required(row,"该店铺已不在当前档案，请刷新。");
  const key=row.key;
  if (body.action==="check") {
    const g=data.grants.find(x=>x.key===key && x.id===body.id && x.kind!=="ms");
    required(g,"当前店铺不存在这条仓库连接。");
    required(g.kind!=="dd"||(!g.automatic&&g.label!=="未匹配账号"),"东达连接由后台自动检测，无需人工核验。");
    const state=clean(body.state);
    required(["active","invalid","unbound","unknown",...(g.kind==="sn"?["manual"]:[])].includes(state),"授权状态无效。");
    const expiresAt=["active","invalid"].includes(state)?clean(body.expiresAt):"";
    required(!expiresAt || (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(expiresAt) && Number.isFinite(dateMs(expiresAt))),"请填写正确的北京时间。");
    required(state!=="active" || !expiresAt || dateMs(expiresAt)>Date.parse(now),"有效期已过，请核查状态。");
    required(!note || !/(?:bearer |api[-_ ]?key|token|password|[\w-]{35,})/i.test(note),"请勿填写密钥、密码或令牌。");
    center.checks[JSON.stringify([key,g.id])]={state,expiresAt,checkedAt:now,actor,note};
    return out;
  }
  required(body.action==="profile" && data.ready,"编码登记基线未就绪，已暂停发号。");
  const old=center.profiles[key];
  const pending=!row.virtual && row.miaoshouShopId ? center.profiles["ms:"+row.miaoshouShopId] : null;
  const m=clean(body.market).toUpperCase(), pl=row.platformCode, type=clean(body.kind);
  const owner=accounts.find(u=>u.id===body.ownerId && u.status!=="disabled" && u.role==="direct");
  required(owner,"请选择有效的直营运营负责人。");
  const channel=clean(body.channel), identity=clean(body.identity);
  required(has(data.rules.channels,channel),"请选择已登记的主渠道。");
  required(/^[\p{L}\p{N}_.-]{1,80}$/u.test(identity),"请核实平台完整标识或执照缩写。");
  if (["TK","SP"].includes(pl)) required(/^\d{6,32}$/.test(identity),"请填写完整数字店铺 ID，至少六位并保留前导零。");
  required(!old || old.identity===identity,"已核验的平台身份已锁定，请勿直接更换身份。");
  required(!pending || (pending.identity===identity && (!row.code || row.code===pending.code)),"首单前档案的店铺 ID 或原码不一致，请先核对绑定。");
  required(!Object.entries(center.profiles).some(([k,v])=>k!==key && v!==pending && v.platform===pl && v.market===m && v.identity===identity),"平台身份已建档，请先核实绑定，不能重复发号。");
  required(row.fingerprint===body.fingerprint,"店铺来源发生变化，请重新打开。");
  if (row.issues.length) required(data.admin && body.confirmed && note,"冲突档案需要管理员核实并填写依据。");
  required(!row.issues.includes("多条档案关联同一妙手店"),"请先在档案中修正重复的妙手关联。");
  let code=row.code || pending?.code;
  if (!code) {
    required(body.newShop===true && row.miaoshouShopId && !row.miaoshouBindingStale,"必须先核实为新授权店铺并绑定妙手 ID，老店请保留原码。");
    required(has(data.rules.markets,m) && has(data.rules.platforms,pl) && has(data.rules.types,type),"请核对市场、平台和店型。");
    required(!/^[A-Z]{2}$/.test(row.market) || row.market===m,"所选市场与店铺站点不一致。");
    const n=(data.series[pl]||0)+1;
    required(n<=999,"当前三位流水已用完，需先调整规则。");
    code=m+pl+type+String(n).padStart(3,"0");
    center.series[pl]=n;
  }
  if (body.previewCode && !pending) required(body.previewCode===code,"候选号已变化，请刷新重试。");
  const profile={id:old?.id||pending?.id||randomUUID(),code,market:m,platform:pl,identity,channel,verified:true,
    fingerprint:row.fingerprint,actor,at:now,note};
  const ownerName=owner.displayName||owner.username;
  profile.alias=aliasFor(profile,ownerName);
  if (pending) {
    required(row.miaoshouMatchSource==="manual","请先手动确认档案与妙手的关联。");
    const prior="ms:"+row.miaoshouShopId;
    delete center.profiles[prior];
    delete out.shopAssignments[prior];
    center.history=center.history.map(x=>x.key===prior?{...x,key}:x);
  }
  center.profiles[key]=profile;
  const existing=out.shopAssignments[key]||{};
  const group=clean(body.projectGroup);
  required(group.length<=80,"项目组名称最长 80 字。");
  out.shopAssignments[key]={...existing,projectGroup:group,ownerId:owner.id,ownerName,updatedAt:now,updatedBy:actor};
  if (group) out.projectGroups=[...new Set([...out.projectGroups,group])];
  return out;
}
