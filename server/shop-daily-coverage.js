import { addDays, siteOf, siteToday } from "./collector-quality.js";
import { buildShopMatcher } from "./shop-daily-report.js";

const COLLECTOR_FIELDS = new Set(["missing_platform_revenue", "missing_platform_orders", "missing_traffic", "source_partial"]);
const BUSINESS_FIELDS = new Set(["missing_rate", "review_amount_missing", "review_received_missing", "missing_system_orders"]);
const FIELD_LABELS = {
  missing_platform_revenue: "平台支付金额",
  missing_platform_orders: "平台订单数",
  missing_traffic: "曝光、访客或加购",
  tk_ads_missing:"广告账户花费",tk_fx_missing:"广告汇率",tk_channel_missing:"Tokopedia 店铺汇总",
  tk_data_missing:"商品日报",tk_cost_missing:"商品成本或操作费",tk_channel_cost:"渠道成本未拆分",tk_total_conflict:"平台汇总差异",
  tk_review_conflict:"测评金额或单量超过平台值",tk_legacy:"历史口径待复核",
  missing_rate: "汇率",
  review_amount_missing: "测评订单金额",
  review_received_missing: "测评实际收款",
  missing_system_orders: "中台订单关联",
  source_partial: "平台采集模块",
};
const FAILURE_LABELS = {
  bridge: "紫鸟 Bridge 断连",
  window: "店铺窗口未确认关闭",
  preopened: "店铺窗口已打开",
  browser_session: "紫鸟浏览器会话异常",
  manual_verification: "平台要求安全验证",
  login: "卖家中心登录失效",
  device: "紫鸟设备未绑定",
  selector: "卖家中心页面元素不可用",
  mapping: "店铺映射不唯一",
  rate_limit: "平台接口限流",
  upload_network: "日报上传失败",
  report_schema: "平台报表字段异常",
  interrupted: "采集运行中断",
  deferred: "本批暂停后未执行",
};
const CAUSES = {
  no_node: ["未匹配节点", "核对店铺是否已加入紫鸟及完成中台映射"],
  mapping: ["匹配待确认", "到采集中心核对节点店铺并完成映射"],
  disabled: ["采集已停用", "检查该店铺和节点的采集配置"],
  offline: ["节点当前离线", "恢复节点连接后检查所选日期的采集记录"],
  failed: ["采集异常", "按失败原因处理后补采这一天"],
  source_pending: ["等平台出数", "在平台出数后复查"],
  not_collected: ["缺采集记录", "核对所选日期并补采"],
  incomplete: ["采集字段待补", "核对并补回缺失字段"],
  business: ["业务数据待补", "补录对应的业务数据"],
};
const DAY_MS = 86_400_000;

function failureLabel(category, fallback = "采集运行失败") {
  return Object.hasOwn(FAILURE_LABELS, category) ? FAILURE_LABELS[category] : fallback;
}

export function dateTime(date) {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? Date.parse(date) : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms : NaN;
}

function increment(counts, code, count = 1) {
  counts[code] = (counts[code] || 0) + count;
}

function datedFailures(runs, dateFrom, dateTo) {
  const byStore = new Map();
  for (const run of runs) {
    if (!run.finishedAt || run.mode === "preview" || run.mode === "local") continue;
    const dates = (run.dates || []).filter((date) => date >= dateFrom && date <= dateTo);
    if (!dates.length) continue;
    const stores = run.stores || [];
    const resultsByName = new Map();
    for (const result of stores) resultsByName.set(result.storeName, resultsByName.has(result.storeName) ? null : result.storeId);
    const datedIssues = new Map();
    for (const issue of run.issues || []) {
      const storeId = resultsByName.get(issue.storeName);
      if (!storeId || !issue.date || issue.level !== "error") continue;
      datedIssues.set(`${storeId}|${issue.date}`, issue.failureCategory || "unknown");
    }
    for (const result of stores) {
      if (!result.storeId || !["failed", "skipped", "partial", "ok"].includes(result.status)) continue;
      const noRows = !result.rowCount && !result.skippedCheckpoints;
      const allDatesWritten = result.rowCount === (run.dates || []).length && !result.skippedCheckpoints;
      const days = byStore.get(result.storeId) || new Map();
      for (const date of dates) {
        if ((days.get(date)?.at || "") >= run.finishedAt) continue;
        let category = datedIssues.get(`${result.storeId}|${date}`);
        if (!category) {
          if (noRows && (result.status === "failed" || (result.status === "skipped" && result.failureCategory))) {
            category = result.failureCategory || "unknown";
          } else if (allDatesWritten) {
            category = run.upload?.ok === false ? run.upload.failureCategory || "upload_network" : "";
          } else {
            continue;
          }
        }
        const nodeCategory = category === "deferred" ? run.nodeFailure?.failureCategory : "";
        days.set(date, {
          at: run.finishedAt,
          category,
          label: nodeCategory ? `${failureLabel(nodeCategory, "节点异常")}，该店未执行` : failureLabel(category),
        });
      }
      byStore.set(result.storeId, days);
    }
  }
  return byStore;
}

function mappedKey(store, mappedShopKey) {
  return store.shopKey || mappedShopKey(store.nodeId, store.storeId);
}

function canRunScopedCommand(owner, shopKey) {
  return owner.enabled && !owner.disabled && owner.online && owner.scopedShopCommands && owner.shopKey === shopKey;
}

export function selectShopDailyRecollect(storeIndex, shopKey, date, { mappedShopKey, activeCommands }) {
  return selectRecollectOwner(storeIndex.filter((store) => mappedKey(store, mappedShopKey) === shopKey), shopKey, date, activeCommands);
}

function selectRecollectOwner(owners, shopKey, date, activeCommands) {
  let selected;
  for (const owner of owners) {
    const existing = activeCommands(owner.nodeId).find((command) => command.type === "collect" && command.mode === "upload"
      && (!command.targetShopKey || command.targetShopKey === shopKey)
      && (!command.storeIds || command.storeIds.includes(owner.storeId)) && command.dates?.includes(date));
    if (existing) return { owner, existing };
    if (canRunScopedCommand(owner, shopKey) && (!selected || (selected.running && !owner.running))) selected = owner;
  }
  return { owner: selected };
}

function assignment(owners, tentative) {
  if (!owners.length) return tentative.length ? "mapping" : "no_node";
  const enabled = owners.filter((owner) => owner.enabled && !owner.disabled);
  if (!enabled.length) return "disabled";
  return enabled.some((owner) => owner.online) ? "assigned" : "offline";
}

function describeGap({ row, evidence, failure, collection, details }) {
  const flags = row?.incompleteReasons || [];
  let code;
  if (flags.length && flags.every((flag) => BUSINESS_FIELDS.has(flag))) code = "business";
  else if (failure?.category && (!evidence?.collectedAt || failure.at > evidence.collectedAt)) code = "failed";
  else if (evidence?.notReady?.length) code = "source_pending";
  else if (evidence?.collectedAt || row?.sources?.revenue === "ziniao" || row?.sources?.traffic === "ziniao") code = "incomplete";
  else if (collection !== "assigned") code = collection;
  else code = "not_collected";
  const [label, action] = CAUSES[code];
  return {
    code,
    label: code === "failed" ? failure.label : label,
    action,
    ...(details && code === "failed" ? { failedAt: failure.at } : {}),
    missingFields: flags.map((flag) => FIELD_LABELS[flag]).filter(Boolean),
  };
}

export function buildShopDailyCoverage({
  report, directory = [], storeIndex = [], runsForNode = () => [], evidenceFor = () => null,
  failureFor = () => null, mappedShopKey = () => "", activeCommands = () => [], showNodeDetails = false,
  includeDetails = false, allowRecollect = false, allowReviewReceipt = false, now = Date.now(),
} = {}) {
  const { dateFrom, dateTo } = report.filters;
  const start = dateTime(dateFrom);
  const end = dateTime(dateTo);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;

  const roster = new Map(report.shopRoster.map((shop) => [shop.shopKey, shop]));
  const match = buildShopMatcher(directory);
  const owners = new Map();
  const tentative = new Map();
  for (const store of storeIndex) {
    const key = mappedKey(store, mappedShopKey);
    if (roster.has(key)) {
      const matches = owners.get(key) || [];
      matches.push(store);
      owners.set(key, matches);
    } else if (!key && store.site && store.platform) {
      for (const shopName of new Set([store.shopName, store.storeName].filter(Boolean))) {
        const candidate = match({ shopName, country: store.site, platform: store.platform });
        if (candidate.status !== "matched" || !roster.has(candidate.shop.shopKey)) continue;
        const list = tentative.get(candidate.shop.shopKey) || [];
        if (!list.some((item) => item.nodeId === store.nodeId && item.storeId === store.storeId)) list.push(store);
        tentative.set(candidate.shop.shopKey, list);
      }
    }
  }
  const commandsByNode = new Map();
  const commandsFor = (id) => {
    if (!commandsByNode.has(id)) commandsByNode.set(id, activeCommands(id));
    return commandsByNode.get(id);
  };
  const byNode = new Map();
  for (const list of owners.values()) {
    for (const { nodeId } of list) {
      if (!byNode.has(nodeId)) byNode.set(nodeId, datedFailures(runsForNode(nodeId), dateFrom, dateTo));
    }
  }
  const rowsByShop = new Map();
  for (const row of report.rows) {
    const dated = rowsByShop.get(row.shopKey) || new Map();
    dated.set(row.date, row);
    rowsByShop.set(row.shopKey, dated);
  }
  const totals = { completeDays: 0, incompleteDays: 0, missingDays: 0, completeShops: 0, partialShops: 0, noCompleteShops: 0, causes: {} };
  const shops = [];
  const calendar = new Map();
  for (const [key, shop] of roster) {
    const dated = rowsByShop.get(key) || new Map();
    const linked = owners.get(key) || [];
    const possible = tentative.get(key) || [];
    const collection = assignment(linked, possible);
    const today = siteToday(siteOf(shop.country) || siteOf(key.split("|", 1)[0]), now);
    const lastSettled = Math.min(end, dateTime(addDays(today, -1)));
    if (!calendar.has(lastSettled)) {
      const days = [];
      for (let ts = start; ts <= lastSettled; ts += DAY_MS) days.push(new Date(ts).toISOString().slice(0, 10));
      calendar.set(lastSettled, days);
    }
    const considered = new Set([...calendar.get(lastSettled), ...dated.keys()]);
    if (!considered.size) continue;

    const cases = new Map();
    const gaps = [];
    let completeDays = 0;
    let missingDays = 0;
    for (const date of considered) {
      const row = dated.get(date);
      if (row?.dataStatus === "complete") {
        completeDays += 1;
        continue;
      }
      if (!row) missingDays += 1;
      const evidence = evidenceFor(key, date);
      let failure;
      for (const owner of linked) {
        const attempt = byNode.get(owner.nodeId)?.get(owner.storeId)?.get(date);
        if (attempt && (!failure || attempt.at > failure.at)) failure = attempt;
      }
      const recorded = failureFor(key, date);
      if (recorded && (!failure || recorded.collectedAt > failure.at)) {
        failure = { at: recorded.collectedAt, category: recorded.category, label: failureLabel(recorded.category) };
      }
      const cause = describeGap({ row, evidence, failure, collection, details: showNodeDetails });
      const groupKey = JSON.stringify([cause.code, cause.label]);
      const group = cases.get(groupKey) || { code: cause.code, label: cause.label, action: cause.action, count: 0 };
      group.count += 1;
      cases.set(groupKey, group);
      increment(totals.causes, cause.code);
      if (includeDetails) {
        const flags = row?.incompleteReasons || [];
        const collectorGap = date < today && (!row || flags.some((flag) => COLLECTOR_FIELDS.has(flag)));
        const target = allowRecollect && collectorGap ? selectRecollectOwner(linked, key, date, commandsFor) : {};
        gaps.push({
          date, missing: !row, ...cause,
          canRecollect: Boolean(target.owner && !target.existing),
          ...(target.existing ? { recollectStatus: target.existing.status === "running" ? "running" : "queued" } : {}),
          ...(allowRecollect && collectorGap && collection === "assigned" && !target.owner ? {
            recollectBlocked: linked.some((owner) => owner.enabled && !owner.disabled && owner.online && owner.scopedShopCommands)
              ? "mapping" : "update",
          } : {}),
          canFillReviewReceipt: Boolean(allowReviewReceipt && row?.sources?.review === "registry" && flags.includes("review_received_missing")),
        });
      }
    }

    const incompleteDays = considered.size - completeDays - missingDays;
    totals.completeDays += completeDays;
    totals.incompleteDays += incompleteDays;
    totals.missingDays += missingDays;
    if (completeDays === considered.size) totals.completeShops += 1;
    else if (completeDays) totals.partialShops += 1;
    else totals.noCompleteShops += 1;
    shops.push({
      shopKey: key, shopName: shop.shopName, country: shop.country, platform: shop.platform, projectGroup: shop.projectGroup,
      days: considered.size, completeDays, incompleteDays, missingDays, collection,
      nodes: showNodeDetails ? [...new Map([...linked, ...possible].map((owner) => [owner.nodeId, { name: owner.nodeName, online: owner.online, disabled: owner.disabled }])).values()] : [],
      causes: [...cases.values()].sort((a, b) => b.count - a.count),
      ...(includeDetails ? { gaps: gaps.sort((a, b) => b.date.localeCompare(a.date)) } : {}),
    });
  }
  shops.sort((a, b) => (b.incompleteDays + b.missingDays) - (a.incompleteDays + a.missingDays) || a.shopName.localeCompare(b.shopName, "zh-CN"));
  return { totals, shops, labels: Object.fromEntries(Object.entries(CAUSES).map(([code, [label]]) => [code, label])) };
}
