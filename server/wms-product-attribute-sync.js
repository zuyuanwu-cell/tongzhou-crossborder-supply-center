
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const productAttributeFields = ["length", "width", "height", "weight", "image"];
const previewLifetime = 10 * 60 * 1000;
const active = new Set(["queued", "running"]);
const skuKey = (value) => String(value ?? "").trim().toUpperCase();
const number = (value) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const measurement = (value, precision) => Number(number(value).toFixed(precision));
const equal = (left, right) => typeof left === "number" && typeof right === "number" ? Math.abs(left - right) < 1e-8 : left === right;
const message = (error) => String(error?.message || "WMS 请求失败。").replace(/https?:\/\/\S+/g, "[链接]").slice(0, 240);

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function groupedBySku(items) {
  const index = new Map();
  for (const item of items) {
    const sku = skuKey(item.sku);
    if (!index.has(sku)) index.set(sku, []);
    index.get(sku).push(item);
  }
  return index;
}

function imageAddress(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin + url.pathname : "";
  } catch { return ""; }
}

function sourceFields(product, images) {
  const grams = number(product.grossWeightG);
  const kilograms = number(product.grossWeightKg);
  const weightConflict = Boolean(grams && kilograms && Math.abs(grams - kilograms * 1000) > 0.5);
  return {
    values: {
      length: measurement(product.packageLengthCm ?? product.length, 2),
      width: measurement(product.packageWidthCm ?? product.width, 2),
      height: measurement(product.packageHeightCm ?? product.height, 2),
      weight: weightConflict ? 0 : measurement(kilograms || grams / 1000 || product.weight, 3),
      image: images.sourceKey(product.imageUrl),
    },
    weightConflict,
  };
}

export function createProductAttributeJobStore(directory) {
  const fileFor = (job) => resolve(directory, job.id + ".json");
  return {
    load: () => ({
      jobs: existsSync(directory) ? readdirSync(directory).flatMap((name) => {
        if (!/^[a-f0-9-]{36}\.json$/.test(name)) return [];
        try {
          const job = JSON.parse(readFileSync(resolve(directory, name), "utf8"));
          return job.id + ".json" === name && Array.isArray(job.rows) ? [job] : [];
        } catch { return []; }
      }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : [],
    }),
    persist: (job) => {
      mkdirSync(directory, { recursive: true });
      const path = fileFor(job);
      const temp = path + ".tmp";
      writeFileSync(temp, JSON.stringify(job), { encoding: "utf8", mode: 0o600 });
      renameSync(temp, path);
    },
    forget: (job) => rmSync(fileFor(job), { force: true }),
  };
}

export function createWmsProductAttributeSync({ listConnections, accountFor, listProducts, canSeeSku, canUseWarehouse,
  resolveActor, readCatalog, writeProduct, images, load, persist, forget = () => {}, now = Date.now, audit = () => {} }) {
  const previews = new Map();
  const jobs = load()?.jobs || [];
  let draining = false;
  for (const job of jobs.filter((item) => active.has(item.status))) {
    job.status = "interrupted";
    for (const row of job.rows) {
      for (const field of row.fields) {
        if (field.status === "writing") Object.assign(field, { status: "unverified", reason: "服务中断，请重新预览核对写入结果。" });
        if (field.status === "pending") Object.assign(field, { status: "skipped", reason: "服务中断，此字段尚未写入。" });
      }
    }
    job.finishedAt = new Date(now()).toISOString();
    try { persist(job); }
    catch (error) { console.error("[wms-product-attributes]", message(error)); }
  }

  function groups() {
    const grouped = new Map();
    for (const connection of listConnections()) {
      const capability = accountFor(connection);
      const group = grouped.get(capability.id) || {
        id: capability.id, providerId: connection.providerId, supported: capability.supported, connections: [],
      };
      group.connections.push({ connection, capability });
      grouped.set(group.id, group);
    }
    return grouped;
  }

  function canUseGroup(group, actor) {
    return group.connections.every(({ connection }) => canUseWarehouse(actor, connection));
  }

  function writable(group) {
    return group.connections.find(({ capability }) => capability.enabled && capability.configured)?.connection;
  }

  function options(actor) {
    return { ok: true, targets: [...groups().values()].filter((group) => canUseGroup(group, actor)).map((group) => ({
      id: group.id,
      providerId: group.providerId,
      supported: Boolean(group.supported && writable(group)),
      warehouseNames: group.connections.map(({ connection }) => connection.name),
      fields: group.providerId === "sea_wms" ? productAttributeFields : group.providerId === "yunwms_ru" ? productAttributeFields.slice(0, 4) : [],
      reason: group.supported && writable(group) ? "" : "仓库连接暂不可写入商品资料。",
    })) };
  }

  function validateAccess(actor, ids, skus) {
    if (!actor || skus.some((sku) => !canSeeSku(actor, sku))) fail(403, "商品权限已变化或所选 SKU 不在当前账号范围内。");
    const current = groups();
    for (const id of ids) {
      const group = current.get(id);
      if (!group || !writable(group)) fail(409, "WMS 商品档案连接已变化，请重新预览。");
      if (!canUseGroup(group, actor)) fail(403, "所选 WMS 商品档案包含当前账号范围外的仓库。");
    }
    return current;
  }

  function publicResult(result) {
    const { actorId, actorName, key, sourceFields: _sources, ...rest } = result;
    return { ok: true, ...rest };
  }

  async function preview(actor, { targetIds, skus } = {}) {
    const ids = [...new Set(Array.isArray(targetIds) ? targetIds.map(String) : [])];
    const selected = [...new Set(Array.isArray(skus) ? skus.map(skuKey).filter(Boolean) : [])];
    if (!ids.length || !selected.length || selected.length > 100) fail(400, "请选择目标仓库和 1–100 个 SKU。");
    const targets = validateAccess(actor, ids, selected);
    const source = groupedBySku(listProducts());
    const rows = [];
    const sources = {};
    for (const id of ids) {
      const group = targets.get(id);
      const connection = writable(group);
      let result;
      try { result = groupedBySku(await readCatalog(connection)); }
      catch (error) {
        for (const sku of selected) rows.push(makeRow(group, sku, "", "", "failed", message(error)));
        continue;
      }
      for (const sku of selected) {
        const local = source.get(sku) || [];
        const found = result.get(sku) || [];
        const row = makeRow(group, sku, local[0]?.name || found[0]?.name || sku, found[0]?.id || "");
        if (local.length !== 1) {
          row.fields = makeFields(local.length ? "conflict" : "missing_source", local.length ? "产品库有重复 SKU。" : "产品基础档案缺失。");
        } else if (found.length !== 1 || !found[0].id) {
          row.fields = makeFields(found.length > 1 ? "conflict" : "missing_target",
            found.length > 1 ? "WMS 存在重复 SKU。" : "目标仓缺少可匹配的商品档案，请先补建。");
        } else {
          const item = found[0];
          const localData = sourceFields(local[0], images);
          sources[sku] = localData.values;
          row.fields = productAttributeFields.map((field) => {
            const sourceValue = localData.values[field];
            const oldValue = field === "image" ? imageAddress(item.image) : item[field];
            const newValue = field === "image" ? (sourceValue ? "产品库主图" : "") : sourceValue;
            const cell = { field, oldValue, newValue, status: "pending", reason: "" };
            if (group.providerId === "yunwms_ru" && field === "image") return { ...cell, status: "unsupported", reason: "YunWMS 暂未开放主图更新。" };
            if (!sourceValue) return { ...cell, status: "missing_source",
              reason: field === "weight" && localData.weightConflict ? "产品库克重与千克重量不一致。" : "产品库未维护有效值。" };
            const replacement = field === "image" ? images.existing(sourceValue) : sourceValue;
            if (replacement && equal(oldValue, replacement)) return { ...cell, status: "unchanged", reason: "资料已一致。" };
            if (group.providerId === "yunwms_ru" && item.status !== "D") return { ...cell, status: "locked", reason: "仅 YunWMS 草稿商品可更新尺寸和重量。" };
            return cell;
          });
        }
        rows.push(row);
      }
    }
    const createdAt = new Date(now()).toISOString();
    const data = { id: randomUUID(), actorId: actor.id, createdAt, expiresAt: new Date(now() + previewLifetime).toISOString(),
      targetIds: ids, skus: selected, sourceFields: sources, rows };
    for (const [id, saved] of previews) if (Date.parse(saved.expiresAt) <= now()) previews.delete(id);
    while (previews.size >= 40) previews.delete(previews.keys().next().value);
    previews.set(data.id, data);
    return {
      ...publicResult(data),
      rows: rows.map((row) => ({
        ...row,
        fields: row.fields.map((cell) => cell.field === "image" && cell.status === "pending"
          ? { ...cell, newValue: images.previewUrl(source.get(row.sku)?.[0]?.imageUrl) || cell.newValue }
          : cell),
      })),
    };
  }

  function makeFields(status, reason) {
    return productAttributeFields.map((field) => ({ field, oldValue: "", newValue: "", status, reason }));
  }

  function makeRow(group, sku, name, targetProductId, status = "", reason = "") {
    return {
      targetId: group.id, warehouseNames: group.connections.map(({ connection }) => connection.name),
      providerId: group.providerId, sku, productName: name || sku, targetProductId,
      fields: status ? makeFields(status, reason) : [],
    };
  }

  function enqueue(actor, { previewId, key = "" }) {
    if (!key || key.length > 128) fail(400, "确认同步需要有效的 Idempotency-Key。");
    const prior = jobs.find((job) => job.actorId === actor.id && job.key === key)
      || jobs.find((job) => job.actorId === actor.id && job.previewId === previewId);
    if (prior) {
      validateAccess(actor, prior.targetIds, prior.skus);
      if (prior.previewId !== previewId) fail(409, "该幂等键已用于其他预览。");
      return publicResult(prior);
    }
    const saved = previews.get(previewId);
    if (!saved || now() >= Date.parse(saved.expiresAt)) fail(409, "预览已过期，请重新读取商品资料。");
    if (saved.actorId !== actor.id) fail(403, "只能确认自己创建的预览。");
    validateAccess(actor, saved.targetIds, saved.skus);
    if (!saved.rows.some((row) => row.fields.some((cell) => cell.status === "pending"))) fail(400, "本次预览没有可同步的字段。");
    const job = { ...JSON.parse(JSON.stringify(saved)), id: randomUUID(), previewId, key, actorName: actor.name, status: "queued", finishedAt: "" };
    jobs.unshift(job);
    try { persist(job); }
    catch (error) { jobs.splice(jobs.indexOf(job), 1); throw error; }
    const completed = jobs.filter((item) => !active.has(item.status));
    for (const item of completed.slice(100)) {
      try {
        forget(item);
        jobs.splice(jobs.indexOf(item), 1);
      } catch (error) { console.error("[wms-product-attributes]", message(error)); }
    }
    setImmediate(() => { void drain().catch((error) => console.error("[wms-product-attributes]", message(error))); });
    return publicResult(job);
  }

  function getJob(actor, id) {
    const result = jobs.find((job) => job.id === id && job.actorId === actor.id);
    if (!result) fail(404, "同步任务不存在。");
    validateAccess(actor, result.targetIds, result.skus);
    return publicResult(result);
  }

  function mark(fields, status, reason) {
    for (const cell of fields) Object.assign(cell, { status, reason });
  }

  async function run(job) {
    for (const id of job.targetIds) {
      const selected = job.rows.filter((row) => row.targetId === id && row.fields.some((cell) => cell.status === "pending"));
      if (!selected.length) continue;
      let connection, current;
      try {
        const targets = validateAccess(resolveActor(job.actorId), job.targetIds, job.skus);
        connection = writable(targets.get(id));
        current = groupedBySku(await readCatalog(connection));
      } catch (error) {
        for (const row of selected) mark(row.fields.filter((field) => field.status === "pending"), "failed", message(error));
        continue;
      }

      const wrote = [];
      for (const row of selected) {
        const pending = row.fields.filter((cell) => cell.status === "pending");
        try {
          validateAccess(resolveActor(job.actorId), job.targetIds, job.skus);
          const local = listProducts().filter((item) => skuKey(item.sku) === row.sku);
          const found = current.get(row.sku) || [];
          const item = found[0];
          if (local.length !== 1 || found.length !== 1 || item.id !== row.targetProductId ||
              (row.providerId === "yunwms_ru" && item.status !== "D") ||
              pending.some((cell) => !equal(cell.oldValue, cell.field === "image" ? imageAddress(item.image) : item[cell.field]))) {
            mark(pending, "stale", "商品资料或 WMS 状态已变化，请重新预览。");
            continue;
          }
          const { values } = sourceFields(local[0], images);
          if (pending.some((cell) => !equal(values[cell.field], job.sourceFields[row.sku]?.[cell.field]))) {
            mark(pending, "stale", "产品库数据已变化，请重新预览。");
            continue;
          }
          const changes = {};
          for (const cell of pending) {
            try {
              changes[cell.field] = cell.field === "image" ? await images.publish(local[0].imageUrl) : values[cell.field];
              cell.newValue = changes[cell.field];
              cell.status = "writing";
            } catch (error) { mark([cell], "failed", message(error)); }
          }
          const sent = pending.filter((cell) => cell.status === "writing");
          if (!sent.length) continue;
          validateAccess(resolveActor(job.actorId), job.targetIds, job.skus);
          persist(job);
          const attempted = { row, fields: sent, error: "" };
          wrote.push(attempted);
          try { await writeProduct(connection, item, changes); }
          catch (error) { attempted.error = message(error); }
        } catch (error) { mark(pending.filter((cell) => ["pending", "writing"].includes(cell.status)), "failed", message(error)); }
      }

      if (!wrote.length) continue;
      let checked;
      try { checked = groupedBySku(await readCatalog(connection)); }
      catch (error) {
        for (const { fields } of wrote) mark(fields, "unverified", "无法回读 WMS：" + message(error));
        continue;
      }
      for (const { row, fields, error } of wrote) {
        const matches = checked.get(row.sku) || [];
        const after = matches.length === 1 && matches[0].id === row.targetProductId ? matches[0] : null;
        for (const cell of fields) {
          const observed = after && (cell.field === "image" ? imageAddress(after.image) : after[cell.field]);
          if (after && equal(observed, cell.newValue)) mark([cell], "verified", "WMS 回读一致。");
          else mark([cell], error ? "failed" : "unverified", error || "WMS 回读尚未确认新值。");
        }
      }
      persist(job);
    }
  }

  async function drain() {
    if (draining) return;
    draining = true;
    try {
      let job;
      while ((job = jobs.filter((entry) => entry.status === "queued").at(-1))) {
        job.status = "running";
        try {
          persist(job);
          await run(job);
        } catch (error) {
          for (const row of job.rows) {
            mark(row.fields.filter((cell) => cell.status === "writing"), "unverified", message(error));
            mark(row.fields.filter((cell) => cell.status === "pending"), "failed", message(error));
          }
        }
        job.status = "finished";
        job.finishedAt = new Date(now()).toISOString();
        try { persist(job); }
        catch (error) { console.error("[wms-product-attributes]", message(error)); }
        try { audit(job); }
        catch (error) { console.error("[wms-product-attributes]", message(error)); }
      }
    } finally { draining = false; }
  }

  return { options, preview, enqueue, getJob };
}
