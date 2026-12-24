import { randomUUID } from "node:crypto";
import { candidate, documentKey, kindOf, sourceProblem, validateDocument } from "./ozon-certificate-source.js";
import { check, digest, QualityError } from "./ozon-quality-store.js";
import { approved, dictionary, fields, issues, materialize, original, requirements, sourceOf, validId } from "./ozon-quality-fields.js";

const now = () => new Date().toISOString();
const actorName = user => user.displayName || user.username || user.id;
const generic = (e, fallback) => e instanceof QualityError ? e.message : [401,403].includes(e?.http) ? "请检查店铺的证书接口授权" : fallback;
const unresolved = ["submitted","needs_review","failed","unknown"];
const uniqueIds = ids => Array.isArray(ids) && ids.length && ids.length <= 100 && ids.every(x=>typeof x === "string" && x) && new Set(ids).size === ids.length;
const publicRow = ({account,source,fingerprint,signature,locked,related,...row}) => row;
function publicReport(data, rows) {
  return { id:data.id, at:data.at, state:data.state, author:data.author, expires:data.expires, rows:rows.map(publicRow) };
}

export function qualityService({db, ozon, actorFor, recordsFor, allowed, mayWrite, fetchOriginal = original, schedule = setImmediate}) {
  const latest = key => db.one("SELECT data FROM versions WHERE source=? ORDER BY version DESC LIMIT 1",key);
  const items = id => db.all("SELECT data FROM items WHERE batch=? ORDER BY rowid",id);
  const batch = id => db.one("SELECT data FROM batches WHERE id=?",id);
  const active = row => db.one("SELECT data FROM items WHERE account=? AND number=? AND locked=1",row.account,row.number);
  function access(uid, action="view") {
    const user = actorFor(uid);
    check(user?.id && !["guest","distributor"].includes(user.role) && allowed(user,"qualifications") && allowed(user,"ozon_quality_view") &&
      allowed(user,"ozon_quality_"+action), "没有对应的资质或证书权限",403);
    return user;
  }
  function scope(uid, action) {
    const user = access(uid,action);
    const stores = ozon.qualityStores(user);
    const records = recordsFor(user).filter(kindOf).map(row=>({...row,...sourceOf(row)}));
    function source(id) {
      const matches = records.filter(r=>r.id === id);
      check(matches.length === 1 && records.filter(r=>r.source === matches[0].source).length === 1, "资质不可访问或来源不唯一",403);
      return matches[0];
    }
    function shop(id, account) {
      const store = stores.find(s=>s.id === id);
      check(store && (!account || store.account === account), "店铺授权已失效或账号有变，请重新核对",403);
      return store;
    }
    function visible(row) {
      return stores.some(s=>s.id === row.storeId && s.account === row.account) &&
        [row,...(row.related || [])].every(ref=>records.some(r=>r.source === ref.source));
    }
    return {user,records,stores,source,shop,visible};
  }
  function verify(ctx, row) {
    const src = ctx.source(row.recordId);
    const record = latest(row.source);
    check(src.source === row.source && src.fingerprint === row.fingerprint && (record?.version || 0) === row.version,
      "资料版本或来源已变更，请重新预检",409);
    ctx.shop(row.storeId,row.account);
    for (const ref of row.related || []) verify(ctx,{...ref,storeId:row.storeId,account:row.account});
    return record;
  }
  function checkWrite(uid, row) {
    const ctx = scope(uid,"submit");
    const record = verify(ctx,row);
    check(mayWrite(row.storeId,row.account), "此店铺仅开放预检，未启用正式提交",403);
    check(record && !issues(record) && record.fingerprint === row.fingerprint, "资料需重新核实");
    validateDocument(ctx.source(row.recordId),record.fields);
    return {record,user:ctx.user};
  }
  function project(src,r) {
    const stale=r && r.fingerprint!==src.fingerprint;
    const useSource=!r || (stale && r.automatic);
    const d=useSource ? candidate(src) : r;
    const problem=sourceProblem(src) || (useSource ? d.problem : stale ? "来源已变，请复核并重新保存" : issues(r));
    return {id:src.id,kind:kindOf(src),version:r?.version||0,fields:d.fields,files:d.files,problem,
      sourceTag:src.fingerprint,automatic:useSource || r.automatic,prepare:!!useSource && !problem};
  }
  function info(uid) {
    const ctx=scope(uid);
    const records=ctx.records.map(src=>project(src,latest(src.source)));
    const stores=ctx.stores.map(({id,name,account})=>({id,name,enabled:mayWrite(id,account)}));
    return {stores,records,dictionary,submit:allowed(ctx.user,"ozon_quality_submit"),review:allowed(ctx.user,"ozon_quality_review")};
  }
  async function prepare(uid,id,input) {
    const src=scope(uid,"submit").source(id);
    const d=project(src,latest(src.source));
    check(input.sourceTag===src.fingerprint,"简道云资质已变化，请刷新页面",409);
    if (!d.prepare && !d.problem && d.automatic) return d;
    check(input.version===d.version && d.prepare && !d.problem,d.problem || "已有人编辑资料，请重新打开",409);
    return save(uid,id,d,true);
  }
  async function save(uid, id, input, automatic=false) {
    const ctx = scope(uid,"submit"), src = ctx.source(id);
    const previous = latest(src.source);
    check((previous?.version || 0) === input.version, "其他人已修改这份资料，请重新打开",409);
    const data = fields(input.fields);
    validateDocument(src,data);
    const files = [], selection = input.files;
    check(Array.isArray(selection) && selection.length <= 10, "每份证书最多 10 个原件");
    let total=0;
    for (const selected of selection) {
      let file;
      if (Number.isInteger(selected?.index)) {
        const source = src.files[selected.index];
        check(source && source.name === selected.name, "资质附件已变更，请重新打开");
        let bytes;
        try { bytes = await fetchOriginal(source); }
        catch (e) {throw new QualityError(generic(e,"无法读取原件，请同步资质库或上传本地原件"));}
        file = db.putFile(source.name,bytes);
      } else if (selected?.sha) {
        file = previous?.files.find(f=>f.sha === selected.sha);
        check(file,"原件与当前资质不匹配",403);
        db.readFile(file);
      } else {
        check(typeof selected?.content === "string" && selected.content.length <= 27962028 && /^[A-Za-z0-9+/]+={0,2}$/.test(selected.content), "上传原件无效");
        file = db.putFile(selected.name,Buffer.from(selected.content,"base64"));
      }
      check(!files.some(f=>f.sha === file.sha || f.name === file.name),"请移除重复的原件或文件名");
      total+=file.size;
      check(total <= 40*1024*1024,"每份证书原件合计不得超过 40 MB");
      files.push(file);
    }
    const fresh = scope(uid,"submit").source(id);
    check(fresh.source === src.source && fresh.fingerprint === src.fingerprint && (latest(src.source)?.version || 0) === input.version, "资料已变化，请重新打开",409);
    const r = {source:src.source, id, productRecordId:src.productRecordId, fingerprint:src.fingerprint, fields:data, files, version:input.version+1, actor:uid, at:now(),
      automatic, signature:digest(JSON.stringify([data,files])) };
    db.transaction(()=>{
      db.run("INSERT INTO versions VALUES (?,?,?)",r.source,r.version,JSON.stringify(r));
      db.event(uid,"save",r.source,{version:r.version});
    });
    return project(src,r);
  }
  async function list(uid,store,action) {
    return approved(body=>{
      const user=access(uid,action);
      check(ozon.qualityStores(user).some(s=>s.id === store.id && s.account === store.account),"店铺授权发生变化");
      return ozon.qualityRequest(user,store.id,"list",body);
    });
  }
  function verdict(row, ids) {
    const last = active(row);
    if (last && !(last.approval === "approved" && ids?.includes(last.platformId))) return {state:last.signature !== row.signature ? "conflict" : "pending", message:"同号已有记录，请核对原批次", platformId:ids?.join("、") || last.platformId || ""};
    if (ids?.length) {
      const previous = db.all("SELECT data FROM items WHERE account=? AND number=? ORDER BY rowid DESC",row.account,row.number)
        .find(r=>r.signature && (r.approval === "approved" || r.state === "submitted") && ids.includes(r.platformId));
      const conflict = ids.length > 1 || (previous && previous.signature !== row.signature);
      return { state:conflict ? "conflict":"skipped_approved", message:conflict ? "同号多证或资料有变化，需人工比对" : "平台已批准同号，未比对原件", platformId:ids.join("、") };
    }
    return null;
  }
  async function preview(uid, input) {
    const ctx=scope(uid);
    check(uniqueIds(input.recordIds) && uniqueIds(input.storeIds) && input.recordIds.length*input.storeIds.length<=500, "请选择不重复的资质和店铺，每次最多核对 500 个组合");
    const stores = input.storeIds.map(id=>ctx.shop(id));
    check(new Set(stores.map(s=>s.account)).size === stores.length, "多个配置指向同一店铺账号，请只选一个");
    const drafts = [];
    const groups=new Map();
    for(const id of input.recordIds) {
      const src=ctx.source(id), r=latest(src.source);
      check((r?.version || 0) === input.versions?.[id], "资质版本已变化，请重新打开",409);
      const d=project(src,r);
      let problem=d.problem || (d.prepare ? "原件未保存，请检查原件后重新预检" : "");
      if (!problem) try {
        validateDocument(src,r.fields);
        for (const f of r.files) db.readFile(f);
      } catch (e) { problem=generic(e,"原件校验失败，请重新保存"); }
      const data={recordId:id,source:src.source,fingerprint:src.fingerprint,name:d.fields.name || src.qualificationName,signature:r?.signature || "",
        number:d.fields.number || "",version:d.version,problem,bytes:r?.files.reduce((n,f)=>n+f.size,0) || 0,
        kind:d.kind, country:d.fields.certificate_country,issueDate:d.fields.issue_date,expiry:d.fields.infinite?"长期有效":d.fields.expiry,
        skus:[src.sku],related:[]};
      const group=data.number && groups.get(data.number);
      if(group) {
        const match=!problem && !group.row.problem && src.certificateNumber && group.key && group.key===documentKey(r);
        if(match && !group.row.conflict) {
          group.row.related.push({source:data.source,version:data.version,recordId:id,fingerprint:data.fingerprint});
          group.row.skus.push(src.sku);
          continue;
        }
        group.row.conflict=data.conflict=true;
      } else if(data.number) {
        groups.set(data.number,{row:data,key:src.certificateNumber && documentKey(r)});
      }
      drafts.push(data);
    }
    const rows=[];
    for (const store of stores) {
      let approvedMap, error;
      if (drafts.some(d=>d.number)) {
        try { approvedMap=await list(uid,store,"view"); }
        catch(e){error=generic(e,"清单读取失败，请重新预检");}
      }
      for (const draft of drafts) {
        const {problem,...data}=draft;
        const row={ ...data, storeId:store.id,store:store.name,account:store.account,checkedAt:now(),writable:mayWrite(store.id,store.account) };
        const result = !row.number ? {state:"missing",message:problem} :
          row.conflict ? {state:"conflict",message:"同号资料、有效期或原件不一致，请核对后只选一份"} :
          error ? {state:"check_failed",message:error} : verdict(row,approvedMap.get(row.number)) ||
          (problem ? {state:"missing",message:problem} : {state:"ready",message:"本地资料齐全，创建前仍需平台校验"});
        rows.push({...row,...result});
      }
    }
    const fresh=scope(uid);
    for (const row of rows) verify(fresh,row);
    const p={id:randomUUID(),actor:uid,author:actorName(ctx.user),at:now(),expires:Date.now()+1800000,rows,state:"preview",schema:2};
    db.transaction(()=>{
      db.run("DELETE FROM previews WHERE expires<?",Date.now()-7*86400000);
      db.run("INSERT INTO previews VALUES (?,?,?)",p.id,p.expires,JSON.stringify(p));
      db.event(uid,"preview",p.id,{count:rows.length});
    });
    return publicReport(p,rows);
  }

  const queue=[];
  let working=false;
  function history(uid, offset=0) {
    const ctx=scope(uid);
    const reports = db.all("SELECT data FROM (SELECT data FROM batches UNION ALL SELECT data FROM previews WHERE json_extract(data,'$.actor')=? AND expires>?) ORDER BY json_extract(data,'$.at') DESC",uid,Date.now()-7*86400000);
    return reports.flatMap(b=>{
      const rows=(b.rows || items(b.id)).filter(ctx.visible);
      return rows.length ? [{id:b.id,at:b.at,state:b.state,author:b.author,count:rows.length}] : [];
    }).slice(offset,offset+50);
  }
  function detail(uid,id) {
    const ctx=scope(uid);
    const b=batch(id) || db.one("SELECT data FROM previews WHERE id=?",id);
    check(b && (!b.rows || b.actor===uid),"无权访问该记录",403);
    const all=b.rows || items(id), rows=all.filter(ctx.visible);
    check(rows.length,"无权访问该店铺或资质",403);
    return {...publicReport(b,rows),partial:all.length !== rows.length,own:b.actor===uid};
  }
  function confirm(uid,input) {
    const ctx=scope(uid,"submit");
    check(typeof input.previewId === "string","缺少预检编号");
    const p=db.one("SELECT data FROM previews WHERE id=?",input.previewId);
    const prior=db.one("SELECT data FROM batches WHERE preview=?",input.previewId);
    if (prior && prior.actor===uid) return detail(uid,prior.id);
    check(p && p.schema===2 && p.actor===uid && p.expires>Date.now(),"预检已过期或不属于当前账号，请重新预检",409);
    const planned=p.rows.filter(r=>r.state==="ready" && r.writable);
    check(planned.length && input.count === planned.length && input.confirmed === true,"请确认实际份数、历史待审记录及原件外发范围");
    // Files are encoded and dispatched one certificate at a time. Keep a bounded total transfer budget.
    check(planned.reduce((n,r)=>n+Math.ceil(r.bytes/3)*4,0)<=200*1024*1024,"本批原件编码后超过 200 MB，请分批处理");
    for (const row of p.rows) verify(ctx,row);
    for (const row of planned) {
      const {record}=checkWrite(uid,row);
      for (const file of record.files) db.readFile(file);
      check(!active(row),"同号已有待核对记录，请重新预检",409);
    }
    const b={id:randomUUID(),actor:uid,author:actorName(ctx.user),preview:p.id,state:"queued",at:now()};
    db.transaction(()=>{
      db.run("INSERT INTO batches VALUES (?,?,?)",b.id,p.id,JSON.stringify(b));
      for (const row of p.rows) {
        const queued=planned.includes(row);
        db.saveItem({...row,id:randomUUID(),batch:b.id,locked:queued,state:queued?"queued":row.state==="ready"?"readonly":row.state,
          message:queued?"等待逐店复查":row.state==="ready"?"店铺未启用提交":row.message,approval:row.state==="skipped_approved"?"approved":"unverified",binding:"not_bound"});
      }
      db.event(uid,"confirmed",b.id,{count:planned.length,preview:p.id,inventoryChecked:true});
    });
    queue.push(b.id);
    schedule(drain);
    return detail(uid,b.id);
  }
  function status(b,state) {
    b.state=state;
    db.run("UPDATE batches SET data=? WHERE id=?",JSON.stringify(b),b.id);
  }
  function update(row,state,message,extra={}) {
    const next={...row,state,message,locked:state==="sending" || unresolved.includes(state),...extra};
    db.saveItem(next);
    db.event("worker",state,row.id);
  }
  function transition(row,state,message,extra) {
    const current=db.one("SELECT data FROM items WHERE id=?",row.id);
    if (!["queued","sending"].includes(current.state)) return false;
    db.transaction(()=>update(current,state,message,extra));
    return true;
  }
  function recover(b) {
    db.transaction(()=>{
      for (const row of items(b.id)) {
        if(row.state==="sending") update(row,"unknown","服务中断，请先核实是否已送达");
        if(row.state==="queued") update(row,"interrupted","未创建，请重新预检");
      }
      status(b,"interrupted");
    });
  }
  for (const b of db.all("SELECT data FROM batches WHERE json_extract(data,'$.state') IN ('queued','running')")) recover(b);

  async function execute(b) {
    db.transaction(()=>status(b,"running"));
    const groups=new Map();
    for (const row of items(b.id)) if (row.state==="queued") {
      if (!groups.has(row.storeId)) groups.set(row.storeId,[]);
      groups.get(row.storeId).push(row);
    }
    const waiting=row=>db.one("SELECT data FROM items WHERE id=?",row.id).state==="queued";
    for (const [id,rows] of groups) {
      let map;
      if (!rows.some(waiting)) continue;
      try {
        map=await list(b.actor,{id,account:rows[0].account},"submit");
      } catch(e) {
        for (const row of rows) transition(row,"check_failed",generic(e,"清单读取失败，未创建"));
        continue;
      }
      for (const row of rows) {
        if (!waiting(row)) continue;
        const ids=map.get(row.number);
        if (ids) {
          transition(row,ids.length>1?"conflict":"skipped_approved","复查发现已批准同号，未创建",
            {platformId:ids.join("、"),approval:"approved",checkedAt:now()});
          continue;
        }
        let payload, user;
        try {
          const checked=checkWrite(b.actor,row);
          payload=materialize(checked.record,db.readFile);
          const result=await ozon.qualityRequest(checked.user,id,"params",payload);
          if (!waiting(row)) continue;
          requirements(result,payload.params);
          user=checkWrite(b.actor,row).user;
        } catch(e) {
          transition(row,"blocked",generic(e,"平台校验失败，未创建"));
          continue;
        }
        // No await between live authorization, durable sending state and the only POST.
        if (!transition(row,"sending","正在发送，请勿重复操作",{checkedAt:now()})) continue;
        let receipt;
        try { receipt=await ozon.qualityRequest(user,id,"create",payload); }
        catch(e) {
          const failed=[400,401,403,404,405,413,415,422,429].includes(e?.http);
          transition(row,failed?"failed":"unknown",failed?"平台拒绝请求，请核对后处理":"无法确认送达，请在卖家后台核实");
          continue;
        }
        const platformId=validId(receipt?.certificate_id)?String(receipt.certificate_id):"";
        const ok=platformId && receipt?.status==="COMPLETED";
        transition(row,ok?"submitted":"needs_review",ok?"已受理，待平台审核":"回执不完整，请人工核对",{platformId});
      }
    }
    db.transaction(()=>status(b,items(b.id).some(r=>r.state==="cancelled")?"cancelled":"finished"));
  }
  async function drain() {
    if (working) return;
    working=true;
    try {
      while (queue.length) {
        const b=batch(queue.shift());
        if (b.state !== "queued") continue;
        try { await execute(b); } catch { recover(b); }
      }
    } catch { console.error("Ozon 证书任务暂停，请检查持久化存储"); }
    finally { working=false; }
  }
  function cancel(uid,id) {
    const ctx=scope(uid,"submit"), b=batch(id);
    check(b && (b.actor===uid || ctx.user.role==="admin") && items(id).every(ctx.visible),"没有停止该批次的权限",403);
    db.transaction(()=>{
      for (const row of items(id)) if (row.state==="queued") update(row,"cancelled","已停止，未创建");
      if(b.state==="queued") status(b,"cancelled");
      db.event(uid,"cancel",id);
    });
    return detail(uid,id);
  }
  function reconcile(uid,id,input) {
    const ctx=scope(uid,"review"), row=db.one("SELECT data FROM items WHERE id=?",id);
    check(row && ctx.visible(row),"无法核对该记录",403);
    check(row.locked && row.approval!=="approved" && unresolved.includes(row.state),"当前记录无须解除或已处理",409);
    const {approval,reason,platformId}=input;
    check(["approved","rejected","not_received","pending"].includes(approval) && typeof reason==="string" &&
      reason.trim().length>=4 && reason.length<=300,"请选择核对结论并填写核对依据（4–300 字）");
    check((approval==="not_received" && !platformId && !row.platformId && row.state!=="submitted") ||
      (approval!=="not_received" && validId(platformId) && (!row.platformId || row.platformId===String(platformId))),"请核实平台证书 ID 和处理结论");
    const review={approval,platformId:String(platformId||""),reason:reason.trim(),reviewer:actorName(ctx.user),reviewedAt:now()};
    db.transaction(()=>{
      db.saveItem({...row,...review,locked:["pending","approved"].includes(approval)});
      db.event(uid,"reconcile",id,{before:{state:row.state,approval:row.approval,platformId:row.platformId},...review});
    });
    return detail(uid,row.batch);
  }
  async function probe(uid,id) {
    const store=scope(uid).shop(id);
    let map;
    try { map=await list(uid,store,"view"); }
    catch (e) { throw new QualityError(generic(e,"证书清单读取失败，请核对授权及平台分页"),502); }
    scope(uid).shop(id,store.account);
    return {id, count:map.size,checkedAt:now()};
  }
  function download(uid,id,version,sha) {
    const src = scope(uid).source(id);
    const r = db.one("SELECT data FROM versions WHERE source=? AND version=?",src.source,version);
    const file=r?.files.find(f=>f.sha===sha);
    check(file,"无法访问这份原件",403);
    const bytes=db.readFile(file);
    db.transaction(()=>db.event(uid,"download",src.source,{version,sha}));
    return {name:file.name,bytes};
  }
  return {access,info,save,prepare,preview,history,detail,confirm,cancel,reconcile,drain,probe,download};
}
