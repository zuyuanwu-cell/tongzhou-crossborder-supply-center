import { createHash, randomUUID } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Response } from "undici";
import { hasPermission } from "./access-control.js";
import { createFeedbackOpenBot, OpenBotError } from "./feedback-openbot.js";

const rules = JSON.parse(readFileSync(new URL("../config/feedback-files.json", import.meta.url)));
const MB = 1024 * 1024;
const maxBytes = rules.maxTotalMB * MB;
const uid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const statuses = ["待处理", "处理中", "已解决"];
class FeedbackError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const invalid = (message, status) => { throw new FeedbackError(message, status); };
const missing = () => invalid("未找到反馈或附件。", 404);
const canManage = auth => auth.role === "admin" && hasPermission(auth, "users");
const lockName = value => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "") : "";

function typeOf(ext, bytes) {
  const starts = s => bytes.subarray(0, s.length).toString("latin1") === s;
  const hex = s => bytes.subarray(0, s.length / 2).toString("hex") === s;
  const at4 = bytes.subarray(4, 8).toString("ascii");
  switch (ext) {
    case "png": return hex("89504e470d0a1a0a");
    case "jpg": case "jpeg": return hex("ffd8ff");
    case "gif": return starts("GIF87a") || starts("GIF89a");
    case "webp": return starts("RIFF") && bytes.subarray(8,12).toString() === "WEBP";
    case "bmp": return starts("BM");
    case "mp4": case "mov": case "m4v": return ["ftyp","moov","mdat"].includes(at4);
    case "webm": return hex("1a45dfa3");
    case "pdf": return starts("%PDF-");
    case "doc": case "xls": case "ppt": return hex("d0cf11e0a1b11ae1");
    case "docx": case "xlsx": case "pptx": case "zip": return hex("504b0304") || hex("504b0506");
    case "csv": case "txt": return !bytes.includes(0) && !starts("MZ") || hex("fffe") || hex("feff");
    default: return false;
  }
}

// One multipart transaction. No public upload URLs or unattached files on failure.
async function parseSubmission(req) {
  const type = req.headers["content-type"] || "";
  if (!/^multipart\/form-data;/i.test(type)) invalid("请使用反馈表单上传。");
  const limit = maxBytes + 65536;
  if (Number(req.headers["content-length"]) > limit) invalid("附件合计不能超过 49 MB。", 413);
  let size = 0;
  async function* bounded() {
    for await (const part of req) {
      size += part.length;
      if (size > limit) invalid("附件合计不能超过 49 MB。", 413);
      yield part;
    }
  }
  let form, meta;
  try {
    form = await new Response(bounded(), {headers:{"content-type":type}}).formData();
    meta = JSON.parse(form.get("meta"));
  } catch {
    invalid("反馈内容或附件传输不完整，请重试。");
  }
  if (!meta || typeof meta.id !== "string" || !uid.test(meta.id) || !Array.isArray(meta.names)) invalid("反馈格式不正确。");
  const message = typeof meta.message === "string" ? meta.message.trim() : "";
  const page = lockName(meta.page);
  const files = form.getAll("files");
  if (!message && !files.length) invalid("请填写反馈内容或添加附件。");
  if (message.length > 2000 || message.includes("\0")) invalid("反馈正文不能超过 2000 字，且不能含空字符。");
  if (page.length > 60 || /[#?&=:/\\]/.test(page)) invalid("页面名称无效。");
  if (files.length > rules.maxCount || meta.names.length !== files.length ||
      [...form.keys()].length !== files.length + 1) invalid("请核对附件数量，最多 8 个。");
  let bytes = 0;
  const attachments = files.map((file, i) => {
    const name = lockName(meta.names[i]);
    if (!name || name.length > 150 || /[\\/:*?"<>|]/.test(name) || !name.includes(".")) invalid("请检查附件名称。");
    const ext = name.split(".").pop().toLowerCase();
    const kind = rules.images.includes(ext) ? "image" : rules.videos.includes(ext) ? "video" : "document";
    if (kind === "document" && !rules.documents.includes(ext)) invalid("不支持该附件格式。");
    const max = kind === "video" ? rules.videoMB : rules.fileMB;
    if (!file?.size || file.size > max * MB) invalid("附件不能为空，单个视频不超过 49 MB，其他文件不超过 10 MB。");
    bytes += file.size;
    return { name, size:file.size, kind, ext };
  });
  if (bytes > maxBytes) invalid("附件合计不能超过 49 MB。", 413);
  return { id:meta.id, message, page, attachments, files, bytes };
}

export function createFeedbackHandler({ cacheDir, getAuth, sendJson, parseRequestBody, appendActionLog, cors = {}, openbot = {} }) {
  const root = join(cacheDir, "user-feedback");
  const bot = createFeedbackOpenBot({...openbot,root});
  let loaded;
  const busy = new Set();
  let reserved = 0;
  // Only read small metadata documents, never attachment contents, when opening the inbox.
  async function load() {
    await mkdir(root, {recursive:true, mode:0o700});
    const items = new Map();
    for (const entry of await readdir(root, {withFileTypes:true})) {
      if (!entry.isDirectory() || !uid.test(entry.name)) continue;
      const data = JSON.parse(await readFile(join(root, entry.name, "record.json"), "utf8"));
      if (data.id !== entry.name) throw new Error("Invalid feedback id");
      items.set(data.id, data);
    }
    await bot.start(items);
    return items;
  }
  const getRecords = () => loaded ??= load().catch(error => { loaded = null; throw error; });
  void bot.initial.then(()=>{if(bot.notice().enabled)return getRecords();})
    .catch(()=>console.warn("[feedback] OpenBot recovery pending"));
  const expose = ({ owner, author, digests, dispatch, ...item }, auth) => ({
    ...item, mine:owner === auth.user.id, ...(canManage(auth) ? {author,delivery:bot.describe({...item,dispatch})} : {}),
  });
  async function download(res,record,index,privateHeaders) {
    const file = record.attachments[Number(index)];
    if (!file || String(Number(index)) !== index) missing();
    const stream = createReadStream(join(root, record.id, index+".bin"));
    res.writeHead(200, {...privateHeaders, "X-Content-Type-Options":"nosniff","Content-Type":"application/octet-stream",
      "Content-Length":file.size,"Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/'/g,"%27")});
    await pipeline(stream,res);
  }
  return async function handle(req, res, url) {
    const auth = getAuth(req);
    res.setHeader("Cache-Control", "private, no-store");
    const reply = (status, data) => sendJson(res, status, data);
    try {
      await bot.initial;
      if(req.method==="GET" && url.pathname==="/api/feedback/openbot/file"){
        if(!bot.notice().includeFiles)missing();
        const record=(await getRecords()).get(url.searchParams.get("id"));
        if(!bot.authorize(url,record))missing();
        await download(res,record,url.searchParams.get("index"),{
          "Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive","Content-Security-Policy":"default-src 'none'; sandbox",
        });
        return;
      }
      if (!auth.user?.id) invalid("请先登录中台。", 401);
      const manager = canManage(auth);
      if(req.method==="GET" && url.pathname==="/api/feedback/openbot/notice")
        return reply(200,{ok:true,...bot.notice()});
      if(url.pathname.startsWith("/api/feedback/openbot")){
        if(!manager)invalid("仅管理员可管理 OpenBot 推送。",403);
        const action=url.pathname.slice("/api/feedback/openbot".length);
        if(!action && req.method==="GET")return reply(200,{ok:true,settings:bot.adminSettings()});
        if(!["PUT","POST"].includes(req.method))missing();
        const body=await parseRequestBody(req,4096).catch(()=>invalid("请检查推送配置格式。"));
        if(!action && req.method==="PUT"){
          const settings=await bot.configure(body);
          appendActionLog(auth,"修改反馈推送","user_feedback","OpenBot",{enabled:settings.enabled,configured:settings.configured,includeFiles:settings.includeFiles,includeAuthor:settings.includeAuthor});
          return reply(200,{ok:true,settings});
        }
        if(action==="/test" && req.method==="POST"){
          appendActionLog(auth,"测试反馈推送","user_feedback","OpenBot",{});
          return reply(200,{ok:true,code:await bot.test(body?.revision)});
        }
        if(action==="/retry" && req.method==="POST"){
          const record=(await getRecords()).get(body?.id);
          await bot.retry(record);
          appendActionLog(auth,"重试反馈推送","user_feedback",record.id,{});
          return reply(200,{ok:true});
        }
        missing();
      }
      const match = /^\/api\/feedback(?:\/([a-f0-9-]+)(?:\/files\/(\d+))?)?$/.exec(url.pathname);
      if (!match) missing();
      const [, id, index] = match;
      const records = await getRecords();
      if (req.method === "GET" && !id) {
        const scope = url.searchParams.get("scope");
        if (scope === "all" && !manager) invalid("仅管理员可查看全部反馈。", 403);
        const status = url.searchParams.get("status");
        const page = Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1);
        const items = [...records.values()].filter(r => (scope === "all" && manager || r.owner === auth.user.id) &&
          (!status || status === r.status)).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
        return reply(200, {ok:true, total:items.length, items:items.slice((page-1)*15, page*15).map(r=>expose(r,auth))});
      }
      if (req.method === "POST" && !id) {
        const owner = auth.user.id;
        if (busy.size >= 3 || busy.has(owner)) invalid("正在提交反馈，请稍后再试。", 429);
        busy.add(owner);
        let temp, reservation = 0;
        try {
          const input = await parseSubmission(req);
          const prior = records.get(input.id);
          if (prior) {
            if (prior.owner !== owner || prior.message !== input.message || prior.page !== input.page ||
              JSON.stringify(prior.attachments) !== JSON.stringify(input.attachments)) invalid("反馈编号冲突，请重新提交。",409);
            for (const [i,file] of input.files.entries()) {
              if(createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex") !== prior.digests[i])
                invalid("附件内容与上次提交不一致，请重新选择附件。",409);
            }
            return reply(200, {ok:true, item:expose(prior,auth)});
          }
          const recent = [...records.values()].filter(r=>r.owner===owner && Date.parse(r.createdAt)>Date.now()-86400000);
          if (recent.length >= 50 || recent.reduce((n,r)=>n+r.bytes,input.bytes)>150*MB)
            invalid("今天提交的反馈或附件较多，请稍后再试。",429);
          // Leave space for normal operations and the encrypted business mirror.
          if (input.bytes && [...records.values()].reduce((n,r)=>n+r.bytes,input.bytes+reserved)>1024*MB) invalid("反馈附件空间已满，请联系管理员。",507);
          reservation = input.bytes;
          reserved += reservation;
          const record = {id:input.id, owner, author:auth.user.displayName || auth.user.username,
            page:input.page, message:input.message, attachments:input.attachments, bytes:input.bytes,
            createdAt:new Date().toISOString(), status:statuses[0], digests:[]};
          temp = join(root, "."+randomUUID());
          await mkdir(temp, {mode:0o700});
          for (const [i, file] of input.files.entries()) {
            const bytes = Buffer.from(await file.arrayBuffer());
            if (!typeOf(input.attachments[i].ext, bytes)) invalid("附件内容与文件类型不符，请检查第 "+(i+1)+" 个附件。");
            record.digests.push(createHash("sha256").update(bytes).digest("hex"));
            await writeFile(join(temp, i+".bin"), bytes, {flag:"wx",mode:0o600});
          }
          record.dispatch=bot.marker();
          await writeFile(join(temp,"record.json"), JSON.stringify(record), {mode:0o600});
          await rename(temp,join(root,record.id));
          temp = undefined;
          records.set(record.id,record);
          if(record.dispatch)bot.schedule();
          appendActionLog(auth,"提交意见反馈","user_feedback",record.id,{attachmentCount:record.attachments.length});
          return reply(201,{ok:true,item:expose(record,auth)});
        } finally {
          busy.delete(owner);
          reserved -= reservation;
          if (temp) await rm(temp,{recursive:true,force:true});
        }
      }
      const record = records.get(id);
      if (!record || (!manager && auth.user.id !== record.owner)) missing();
      if (req.method === "GET" && index !== undefined) {
        await download(res,record,index,cors);
        return;
      }
      if (req.method === "PATCH" && index === undefined) {
        if (!manager) invalid("仅管理员可更新处理进度。",403);
        const {status} = await parseRequestBody(req,1024).catch(()=>invalid("处理进度格式无效。")) || {};
        if (!statuses.includes(status)) invalid("处理进度无效。");
        const next = {...record,status,updatedAt:new Date().toISOString()};
        const tmp = join(root,id,"."+randomUUID()+".tmp");
        await writeFile(tmp,JSON.stringify(next),{mode:0o600});
        await rename(tmp,join(root,id,"record.json"));
        records.set(id,next);
        appendActionLog(auth,"更新反馈进度","user_feedback",id,{status});
        return reply(200,{ok:true,item:expose(next,auth)});
      }
      missing();
    } catch (error) {
      if (!req.complete) req.resume();
      if (res.headersSent) return res.destroy();
      if (error instanceof FeedbackError || error instanceof OpenBotError) return reply(error.status,{ok:false,message:error.message});
      console.warn("[feedback] request failed",error?.code || error?.name);
      return reply(500,{ok:false,message:"反馈服务暂时不可用，请稍后重试。"});
    }
  };
}
