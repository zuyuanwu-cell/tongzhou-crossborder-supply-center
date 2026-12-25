import { createHash } from "node:crypto";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const norm = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}_]+/gu, "");
const shopee = store => norm(store.platform) === "shopee";
const linked = s => s.enabled && s.matched && !!s.shopKey;
const same = (s, t) => s.storeId === t.storeId || (s.shopKey && s.shopKey === t.shopKey) ||
  (s.shopeeShopId && s.shopeeShopId === t.shopeeShopId);
const conflict = message => Object.assign(Error(message), { statusCode: 409 });

// Only transfer towards the configured managed node. A missing heartbeat never elects a new owner.
export function createCollectorHandover({ center, bindings, primaryNodeId, master, now = Date.now }) {
  const starts = new Map();
  const configured = () => bindings.protects(primaryNodeId);
  const nodes = () => center.listNodes().map(n => center.getNode(n.id));
  const windows = list => list.filter(n => !n.disabled && n.id !== primaryNodeId)
    .flatMap(node => node.stores.filter(shopee).map(store => ({ node, store })));
  const bound = s => bindings.byStore.get(s.storeId) || bindings.byKey.get(s.shopKey) ||
    (s.shopeeShopId && [...bindings.byStore.values()].find(b => b.id === s.shopeeShopId));

  function routing(nodeId, list = nodes()) {
    if (!configured()) return null;
    const primary = primaryNodeId === nodeId;
    const blockedStoreIds = [], blockedShopKeys = [], blockedShopIds = [];
    if (!primary) {
      const all = windows(list);
      for (const {node, store} of all) {
        if (node.id !== nodeId) continue;
        if (bound(store) || all.some(other => other.store !== store && linked(other.store) && same(store,other.store))) {
          blockedStoreIds.push(store.storeId);
          if (store.shopKey) blockedShopKeys.push(store.shopKey);
          if (store.shopeeShopId) blockedShopIds.push(store.shopeeShopId);
        }
      }
    }
    const policy = {primary, blockedStoreIds, blockedShopKeys, blockedShopIds};
    return {...policy, revision: digest([bindings.revision, nodeId, policy])};
  }

  function check(nodeId, {storeId, shopKey, preview} = {}) {
    if (!configured()) return {allowed: bindings.byStore.size === 0};
    if (nodeId === primaryNodeId) return {allowed: bindings.byStore.get(storeId)?.shopKey === shopKey && !!shopKey};
    const list = nodes();
    const entries = windows(list);
    const matches = entries.filter(x => x.node.id === nodeId && x.store.storeId === storeId);
    const s = matches[0]?.store;
    // A manual, read-only preview may discover an unmapped shop's identity.
    // Never grant it for a window already present on the primary computer.
    const discover = preview === true && s?.enabled && !s.matched && !shopKey && !s.shopKey &&
      !list.find(n => n.id === primaryNodeId)?.stores.some(t => shopee(t) && same(s,t));
    if (matches.length !== 1 || !matches[0].node.online || (!linked(s) && !discover) || s.shopKey !== shopKey || bound(s) ||
        entries.some(x => x.store !== s && linked(x.store) && same(s, x.store))) {
      return {allowed:false, message:"店铺已由主电脑负责、映射不唯一或名单已变化，请刷新店铺。"};
    }
    // Bridge the time between launch permission and the next running heartbeat.
    for (const [key, expiry] of starts) if (expiry <= now()) starts.delete(key);
    starts.set(storeId, now() + 180000);
    return {allowed:true};
  }

  function board() {
    const list = nodes(), target = list.find(n => n.id === primaryNodeId);
    const entries = windows(list), candidates = [], history = [], shops = master();
    const owners = [...bindings.byStore.values()];
    const ack = n => !!(n?.online && n.shopeeRouting && n.routeRevision && n.routeRevision === routing(n.id, list)?.revision);
    const describe = n => ({id:n.id, name:n.name, online:n.online, running:n.running, disabled:n.disabled,
      synced:ack(n), storeListAt:n.storeListAt, upgraded:n.shopeeRouting});
    const devices = new Map(list.map(n => [n.id, describe(n)]));
    const targets = target?.stores.filter(shopee) || [];
    const shared = entries.filter(e => e.store.enabled && targets.some(t => t.enabled && t.storeId === e.store.storeId));
    const overlap = shared.filter(e => linked(e.store) && targets.some(t => t.storeId === e.store.storeId && linked(t)));
    const duplicates = overlap.map(({node,store}) => {
      const pin = bound(store);
      const aligned = !!pin && pin.storeId === store.storeId && bindings.byKey.get(store.shopKey) === pin &&
        (!store.shopeeShopId || !pin.id || store.shopeeShopId === pin.id) &&
        targets.some(t => t.storeId === store.storeId && t.shopKey === pin.shopKey && linked(t));
      return {fromName:node.name, fromId:node.id, storeId:store.storeId, shopName:store.shopName, aligned,
        suppressed:!!pin && devices.get(node.id).synced};
    });
    const reasonsFor = n => {
      if (!n || n.disabled || !n.online) return ["电脑离线或已停用"];
      const reasons = [];
      if (!n.shopeeRouting) reasons.push("需升级同舟智数");
      else if (!devices.get(n.id).synced) reasons.push("等待同步采集规则");
      if (n.running || center.activeCommands(n.id).length) reasons.push("采集或指令执行中");
      if (n.health?.uploadPendingSince) reasons.push("有待上传数据");
      const probeAge = now() - Date.parse(n.health?.checkedAt);
      if (!n.health?.ziniaoCli || n.health.bridge !== "ok" || !(probeAge >= -60000 && probeAge <= 1800000)) {
        reasons.push("请刷新店铺以确认紫鸟连接");
      }
      if (n.health?.nodeFailure) reasons.push("电脑有未恢复的采集故障");
      const age = now() - Date.parse(n.storeListAt);
      if (!(age >= -60000 && age <= 1800000)) reasons.push("请刷新紫鸟店铺列表");
      return reasons;
    };
    const readiness = new Map(list.map(n => [n.id, reasonsFor(n)]));
    for (const {node,store:s} of entries) {
      if (!linked(s)) continue;
      const pin = bound(s);
      if (pin && pin.storeId === s.storeId && bindings.byKey.get(s.shopKey) === pin &&
          (!s.shopeeShopId || !pin.id || pin.id === s.shopeeShopId)) continue;
      const reasons = [];
      if (!configured() || !target) reasons.push("请先配置已绑定的主采集电脑");
      if (pin) reasons.push("该窗口或店铺已有其他绑定");
      if (entries.some(e => e.store !== s && linked(e.store) && same(s, e.store))) reasons.push("多个办公窗口指向同一家店，请先核实");
      const hits = shops.filter(m => m.platform === "shopee" && m.site === s.site &&
        s.shopKey === m.site + "|shopee|" + norm(m.platformShopName));
      const erp = hits.length === 1 ? hits[0] : null;
      if (!erp?.shopId || erp.status !== "normal" || !erp.shopNick || !norm(erp.platformShopName)) reasons.push("妙手授权失效或店铺匹配不唯一");
      if (erp && owners.some(b => String(b.miaoshouShopId) === String(erp.shopId))) reasons.push("妙手店铺已绑定其他窗口");
      const suffix = erp?.shopNick?.match(/SP\d+-(\d{6})\b/i)?.[1];
      if (!/^\d{7,20}$/.test(s.shopeeShopId) || !s.shopeeName || !s.shopeeRegion) reasons.push("来源缺少 Shopee 身份，请先在原电脑核实");
      if (s.shopeeRegion && s.shopeeRegion !== s.site || s.shopeeName && erp && norm(s.shopeeName) !== norm(erp.platformShopName))
        reasons.push("来源站点或平台店名与妙手不符");
      if (!suffix) reasons.push("无法核对妙手编号尾号");
      else if (s.shopeeShopId && !s.shopeeShopId.endsWith(suffix)) reasons.push("Shopee ID 与妙手尾号 " + suffix + " 不符");
      const matches = targets.filter(t => t.storeId === s.storeId);
      const t = matches[0];
      if (!s.storeId || matches.length !== 1) reasons.push("目标电脑未找到唯一同编号紫鸟窗口，请授权后刷新");
      else if (!t.enabled) reasons.push("目标电脑未启用该窗口");
      else if (t.site !== s.site || (t.matched && t.shopKey && t.shopKey !== s.shopKey) ||
        (t.shopeeShopId && t.shopeeShopId !== s.shopeeShopId) || (t.shopeeRegion && t.shopeeRegion !== s.site) ||
        (t.shopeeName && norm(t.shopeeName) !== norm(s.shopeeName))) reasons.push("目标窗口身份不一致");
      if (targets.some(x => x !== t && same(s,x))) reasons.push("目标电脑存在冲突窗口");
      if (starts.get(s.storeId) > now()) reasons.push("本店刚获准采集，请稍后重试");
      for (const n of [node,target]) if (n) {
        const issues = readiness.get(n.id);
        if (issues.length) reasons.push(n.name + " · " + issues.join("、"));
      }
      const row = {fromId:node.id, fromName:node.name, storeId:s.storeId, storeName:s.storeName,
        site:s.site, shopKey:s.shopKey, shopName:erp?.shopNick || s.shopName, platformShopName:erp?.platformShopName || "",
        shopeeShopId:s.shopeeShopId, miaoshouShopId:String(erp?.shopId || ""), targetStoreName:t?.storeName || ""};
      candidates.push({...row, reasons, token:reasons.length ? "" : digest([bindings.revision,primaryNodeId,row])});
    }
    for (const b of owners.filter(b => b.handover)) {
      const source = devices.get(b.handover.from);
      const ready = !!devices.get(primaryNodeId)?.synced && targets.some(t => linked(t) && t.storeId === b.storeId && t.shopKey === b.shopKey);
      history.push({...b.handover, storeId:b.storeId, shopName:b.shopName, sourceSynced:!!source?.synced, targetSynced:ready});
    }
    return {primary:devices.get(primaryNodeId) || null, configured:configured(), candidates, history:history.reverse(),
      sources:[...devices.values()].filter(n => entries.some(x => x.node.id === n.id)),
      shared:shared.length, overlap:overlap.length, duplicates,
      suppressed:duplicates.filter(e => e.suppressed).length};
  }

  function transfer(input, by, directory) {
    if (!input?.token || input.confirmed !== true) throw conflict("请核对店铺后确认交接");
    const row = board().candidates.find(r => r.token === input.token);
    if (!row || row.reasons.length) throw conflict("名单、身份或任务状态已变化，请刷新后重新核对");
    const {storeId,site,shopKey,shopName,miaoshouShopId,platformShopName,shopeeShopId} = row;
    const matches = directory.filter(s => s.key === shopKey);
    if (matches.length !== 1 || matches[0].miaoshouShopId !== miaoshouShopId ||
        matches[0].site !== site || norm(matches[0].platform) !== "shopee") {
      throw conflict("中台日报目录与妙手授权不一致，请同步店铺资料后重试");
    }
    const handover = {from:row.fromId, fromName:row.fromName, at:new Date(now()).toISOString(), by};
    bindings.append({storeId, storeName:row.targetStoreName, site, shopKey, shopName, miaoshouShopId, platformShopName,
      shopeeShopId, aliases:[], handover});
    return {storeId,shopName,from:row.fromId,to:primaryNodeId,at:handover.at};
  }
  return {board, transfer, routing, check};
}
