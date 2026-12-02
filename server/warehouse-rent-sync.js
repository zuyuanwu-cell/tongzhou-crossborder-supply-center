import { addBusinessDays, dateKeyInTimezone } from "./date-time.js";
import { monthlyWarehouseTimezone } from "./overseas-monthly-consumption.js";
import { rentBillKey, rentDay, rentSku } from "./slow-moving-risk.js";
import { readYunRentInventoryLots, readYunWarehouseRentBills } from "./wms-adapters.js";

export function createWarehouseRentSync({ getConnections, getInventory, rentStore, enabledIds, historyFrom, now = () => new Date(), readBills = readYunWarehouseRentBills, readLots = readYunRentInventoryLots }) {
  let nextWarehouse = 0;
  let running = false;
  async function fetchRange(connection, from, to, depth = 0) {
    try {
      return (await readBills(connection, from, to)).bills;
    } catch (error) {
      if (error.code !== "rent_page_limit" || depth >= 2 || from >= to) throw error;
      const middle = addBusinessDays(from, Math.floor((Date.parse(to) - Date.parse(from)) / 172_800_000));
      return [...await fetchRange(connection, from, middle, depth + 1), ...await fetchRange(connection, addBusinessDays(middle, 1), to, depth + 1)];
    }
  }

  async function sync(connection) {
    const instant = now();
    const timezone = monthlyWarehouseTimezone(connection);
    const today = dateKeyInTimezone(instant, timezone);
    const localHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(instant));
    const syncDay = localHour >= 9 ? today : addBusinessDays(today, -1);
    const at = instant.toISOString();
    const start = rentDay(historyFrom) || addBusinessDays(today, -365);
    const state = rentStore.get(connection.id);
    const refresh = state.lastRecentDay !== syncDay;
    if (refresh || state.backfillNextTo >= start) {
      const to = refresh ? today : state.backfillNextTo;
      const from = [start, addBusinessDays(to, refresh ? -70 : -30)].sort().at(-1);
      try {
        const bills = await fetchRange(connection, from, to);
        const present = new Set(bills.map(rentBillKey));
        const latest = rentStore.get(connection.id);
        for (const prior of latest.bills) {
          if (prior.source === "wms" && prior.chargeOn >= from && prior.chargeOn <= to && !present.has(rentBillKey(prior)) && !prior.withdrawn) {
            bills.push({ ...prior, confirmed: false, withdrawn: true });
          }
        }
        rentStore.update(connection.id, {
          bills, window: { from, to: refresh ? addBusinessDays(syncDay, -1) : to },
          metadata: {
            syncedAt: at, error: "", ...(refresh
              ? { lastRecentDay: syncDay, backfillNextTo: latest.backfillNextTo || addBusinessDays(from, -1) }
              : { backfillNextTo: addBusinessDays(from, -1) }),
          },
        }, { source: "wms", at });
      } catch (error) {
        rentStore.update(connection.id, { metadata: { error: error.message || "云仓仓租读取失败" } }, { source: "wms", at });
        return;
      }
    }

    const latest = rentStore.get(connection.id);
    const customerCodes = Array.from(new Set(latest.bills.map((row) => row.customerCode).filter(Boolean)));
    if (customerCodes.length !== 1) return;
    const current = new Set(getInventory().filter((item) => item.warehouseId === connection.id
      && Number(item.availableQty || 0) + Number(item.lockedQty || 0) > 0).map((item) => rentSku(item.sku)));
    const checked = { ...latest.lotChecked };
    const candidates = Array.from(new Set(latest.lines.map((line) => line.sku)))
      .filter((sku) => current.has(sku) && checked[sku] !== today).slice(0, 3);
    for (const sku of candidates) {
      const earliest = latest.lines.filter((row) => row.sku === sku).reduce((day, row) => row.from < day ? row.from : day, start);
      checked[sku] = today;
      const metadata = { lotChecked: { ...checked } };
      try {
        const lots = await readLots(connection, { customerCode: customerCodes[0], sku, from: earliest, to: today });
        const active = rentStore.get(connection.id).lots.filter((lot) => lot.sku === sku);
        if (active.some((lot) => lot.source === "excel" && lot.observedOn >= today)) {
          rentStore.update(connection.id, { metadata }, { source: "wms", at });
          continue;
        }
        rentStore.update(connection.id, { lots, lotSkus: [sku], metadata }, { source: "wms", at });
      } catch {
        rentStore.update(connection.id, { metadata }, { source: "wms", at });
      }
    }
  }

  async function run() {
    if (running) return { skipped: true };
    const targets = getConnections().filter((connection) => connection.providerId === "yunwms_ru"
      && enabledIds.has(connection.id) && !["已停用", "disabled", "inactive"].includes(connection.status));
    if (!targets.length) return { skipped: true };
    const connection = targets[nextWarehouse % targets.length];
    nextWarehouse += 1;
    running = true;
    try {
      await sync(connection);
      return { warehouseId: connection.id, error: rentStore.get(connection.id).error || "" };
    } finally {
      running = false;
    }
  }
  return { run };
}
