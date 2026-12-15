import { reviewKey, taskStatus, withTask } from "./review-tasks.js";
// Keep the review index out of the legacy movement response and its paginated copies.
const indexes = new WeakMap();

export function collectIssue(groups, kind, row, sku, country, quantity, day = "", candidates) {
  if (!groups) return;
  const warehouseId = String(row.warehouseId ?? "").trim();
  const warehouse = String(row.warehouseName ?? "").trim() || warehouseId;
  const key = JSON.stringify([kind, warehouseId || warehouse, country, sku]);
  let group = groups.get(key);
  if (!group) {
    group = {
      kind, sku, country, warehouse, warehouseId,
      lines: 0, quantity: 0, latest: "",
      sample: kind === "date" ? String(row.shippedAt || row.createdAt || "").slice(0, 80) : "",
      markets: candidates ? [...new Set([...candidates.values()].map(item => item.country).filter(Boolean))].sort() : [],
    };
    groups.set(key, group);
  }
  group.lines++;
  group.quantity += quantity;
  if (day > group.latest) group.latest = day;
}

export function attachReview(payload, groups) {
  if (groups) {
    const groupsArray = Array.from(groups.values());
    payload.reviewCount = groupsArray.length;
    indexes.set(payload, { groups: groupsArray });
  }
  return payload;
}

function filterIssues(groups, keyword, kind) {
  const counts = { all: 0, conflict: 0, missing: 0, unmatched: 0, date: 0, catalog: 0 };
  const rows = [];
  for (const group of groups) {
    if (keyword && ![group.sku, group.country, group.warehouse, group.warehouseId, ...group.markets]
      .some(value => value.toLowerCase().includes(keyword))) continue;
    counts.all++;
    counts[group.kind]++;
    if (kind === "all" || group.kind === kind) rows.push(group);
  }
  rows.sort((a, b) => Math.abs(b.quantity) - Math.abs(a.quantity) || b.lines - a.lines);
  return { keyword, kind, rows, counts };
}

export function reviewIndex(payload) {
  const index = indexes.get(payload);
  if (!index) throw new Error("校对数据不可用，请刷新清单。");
  if (!index.byKey) {
    index.byKey = new Map();
    for (const row of index.groups) {
      row.key = reviewKey(row);
      index.byKey.set(row.key, row);
    }
  }
  return index.byKey;
}

export function reviewPage(payload, query, records, team) {
  const index = indexes.get(payload);
  if (!index) throw new Error("校对数据不可用，请刷新清单。");
  const keyword = (query.keyword || "").trim().toLowerCase();
  const kind = query.kind || "all";
  if (index.last?.keyword !== keyword || index.last?.kind !== kind) {
    index.last = filterIssues(index.groups, keyword, kind);
  }
  let { rows, counts } = index.last;
  let progress;
  if (records) {
    reviewIndex(payload);
    const filter = query.progress || "all";
    const me = filter === "mine" ? team.me : "";
    const last = index.last;
    if (last.records !== records || last.filter !== filter || last.me !== me) {
      progress = { all: rows.length, pending: 0, working: 0, done: 0, changed: 0, mine: 0 };
      const matches = rows.filter(row => {
        const record = records.get(row.key);
        const status = taskStatus(row, record);
        progress[status]++;
        const mine = record?.owner?.id === team.me;
        if (mine) progress.mine++;
        return filter === "all" || filter === status || (filter === "mine" && mine);
      });
      Object.assign(last, { records, filter, me, progress, matches });
    }
    rows = last.matches;
    progress = last.progress;
  }
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page)) || 1));
  const exporting = query.mode === "review-export";
  const selected = exporting ? rows : rows.slice((page - 1) * 25, page * 25);
  return {
    team, progress,
    ok: true, snapshotId: payload.snapshotId, counts, total: rows.length, pages, page,
    rows: records ? selected.map(row => withTask(row, records.get(row.key), !exporting)) : selected,
  };
}
