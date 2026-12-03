import { addBusinessDays, dateKeyInTimezone } from "./date-time.js";
import { monthlyWarehouseTimezone } from "./overseas-monthly-consumption.js";
import { rentBillKey, rentDay, rentSku } from "./slow-moving-risk.js";
import { openYunWarehouseRentDetails, readYunRentInventoryLots, readYunWarehouseRentBills, syncYunWmsOrdersRange, syncYunWmsWarehouse } from "./wms-adapters.js";

export function createWarehouseRentSync({ getConnections, getInventory, rentStore, enabledIds, historyFrom, now = () => new Date(), readBills = readYunWarehouseRentBills, readLots = readYunRentInventoryLots,
  openDetails = openYunWarehouseRentDetails, readStock = syncYunWmsWarehouse, readShipments = syncYunWmsOrdersRange }) {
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

  async function syncDetails(connection, today, at) {
    const state = rentStore.get(connection.id);
    if (state.detailRetryAt > at) return;
    const fingerprints = (bill) => JSON.stringify([bill.sourceId, bill.chargeOn, bill.amount]);
    const detailObservations = { ...state.detailObservations };
    const detailFailures = { ...state.detailFailures };
    const hasRecentDetails = Object.values(detailObservations).some((entry) => entry.chargeOn >= addBusinessDays(today, -30));
    const candidates = state.bills.filter((bill) => {
      const key = rentBillKey(bill);
      const prior = detailObservations[key];
      return bill.confirmed && bill.source === "wms" && bill.settlementCycle === "0" && bill.chargeOn < today
        && !(detailFailures[key] > at)
        && (!prior || prior.fingerprint !== fingerprints(bill)
          || (bill.chargeOn >= addBusinessDays(today, -14) && prior.at.slice(0, 10) < addBusinessDays(today, -6)));
    }).sort((a, b) => b.chargeOn.localeCompare(a.chargeOn)).slice(0, hasRecentDetails ? 10 : 31);
    if (!candidates.length) return;
    let read;
    try {
      read = await openDetails(connection);
    } catch (error) {
      rentStore.update(connection.id, { metadata: {
        detailError: error.message || "云仓明细授权暂不可用。",
        detailRetryAt: new Date(Date.parse(at) + 4 * 60 * 60_000).toISOString(),
      } }, { source: "wms", at });
      return;
    }
    const lines = [];
    const replaceLineBills = [];
    let detailError = "";
    for (const bill of candidates) {
      const key = rentBillKey(bill);
      try {
        const entries = await read(bill);
        lines.push(...entries);
        replaceLineBills.push(key);
        detailObservations[key] = { fingerprint: fingerprints(bill), chargeOn: bill.chargeOn, at };
        delete detailFailures[key];
      } catch (error) {
        detailFailures[key] = new Date(Date.parse(at) + 60 * 60_000).toISOString();
        detailError = error.message || "云仓日账单明细读取失败。";
      }
    }
    rentStore.update(connection.id, {
      lines, replaceLineBills, metadata: { detailObservations, detailFailures, detailError, detailRetryAt: "" },
    }, { source: "wms", at });
  }

  async function syncAccountFacts(connection, today, at) {
    if (!connection.rentAccountScope) return;
    const state = rentStore.get(connection.id);
    const metadata = {};
    if (state.accountStock?.day !== today) {
      try {
        const result = await readStock(connection);
        if (!result.ok || result.inventory.some((row) => row.warehouseId !== connection.id)) throw new Error("云仓库存与结算账户不符。");
        // A physical warehouse shared by two sellers cannot select the other seller's cost table.
        const names = new Map(result.products.map((row) => [rentSku(row.sku), row.name]));
        const rows = result.inventory.map((row) => ({ ...row, providerWarehouseCode: "", name: names.get(rentSku(row.sku)) }));
        metadata.accountStock = { at, day: today, rows };
        metadata.accountStockError = "";
      } catch (error) {
        metadata.accountStockError = error.message || "云仓结算账户库存读取失败。";
      }
    }
    const to = addBusinessDays(today, -1);
    if (state.accountShipments?.window?.to !== to) {
      const from = addBusinessDays(to, -29);
      try {
        const result = await readShipments(connection, from, to);
        if (!result.ok || result.orders.some((row) => row.warehouseId !== connection.id)) throw new Error("云仓出库与结算账户不符。");
        const rows = result.orders.map(({ warehouseId, providerId, sku, orderNo, orderId, lineId, externalOrderNo,
          status, outboundType, platform, verifiedShippedAt, shippedAt, createdAt, quantity }) => ({
          warehouseId, providerId, sku, orderNo, orderId, lineId, externalOrderNo, status,
          outboundType, platform, verifiedShippedAt, shippedAt, createdAt, quantity,
        }));
        metadata.accountShipments = { at, window: { from, to }, rows };
        metadata.accountShipmentsError = "";
      } catch (error) {
        metadata.accountShipmentsError = error.message || "云仓结算账户出库读取失败。";
      }
    }
    if (Object.entries(metadata).some(([key, value]) => value !== state[key])) {
      rentStore.update(connection.id, { metadata }, { source: "wms", at });
    }
  }

  async function sync(connection) {
    const instant = now();
    const timezone = monthlyWarehouseTimezone(connection);
    const today = dateKeyInTimezone(instant, timezone);
    const localHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(instant));
    const syncDay = localHour >= 9 ? today : addBusinessDays(today, -1);
    const at = instant.toISOString();
    await syncAccountFacts(connection, today, at);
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

    await syncDetails(connection, today, at);
    const latest = rentStore.get(connection.id);
    const customerCodes = Array.from(new Set(latest.bills.map((row) => row.customerCode).filter(Boolean)));
    if (customerCodes.length !== 1) return;
    const inventory = connection.rentAccountScope && latest.accountStock ? latest.accountStock.rows : getInventory();
    const quantities = (rows, available, total) => {
      const bySku = new Map();
      for (const row of rows) {
        const sku = rentSku(row.sku);
        const qty = bySku.get(sku) || { available: 0, total: 0 };
        qty.available += available(row);
        qty.total += total(row);
        bySku.set(sku, qty);
      }
      return bySku;
    };
    const current = quantities(inventory.filter((item) => item.warehouseId === connection.id),
      (row) => Number(row.availableQty || 0), (row) => Number(row.availableQty || 0) + Number(row.lockedQty || 0));
    const counted = quantities(latest.lots.filter((lot) => lot.observedOn >= today), (lot) => lot.availableQty, (lot) => lot.qty);
    const observed = new Set([...counted].filter(([sku, lot]) => lot.available === current.get(sku)?.available
      && lot.total === current.get(sku)?.total).map(([sku]) => sku));
    const retryAt = { ...latest.lotRetryAt };
    const priorities = new Map();
    for (const line of latest.lines) {
      if (!current.get(line.sku)?.total || observed.has(line.sku) || retryAt[line.sku] > at) continue;
      const entry = priorities.get(line.sku) || { sku: line.sku, day: start, rent: 0 };
      entry.rent += line.amount;
      if (line.shelvedOn && line.shelvedOn < entry.day) entry.day = line.shelvedOn;
      priorities.set(line.sku, entry);
    }
    const candidates = [...priorities.values()].sort((a, b) => b.rent - a.rent).slice(0, observed.size ? 12 : 24);
    const lots = [];
    const lotSkus = [];
    for (const { sku, day } of candidates) {
      try {
        const read = await readLots(connection, { customerCode: customerCodes[0], sku, from: day, to: today });
        if (!read.length) throw new Error("云仓未返回在库批次。");
        lots.push(...read);
        lotSkus.push(sku);
        const stock = current.get(sku);
        if (read.reduce((sum, lot) => sum + lot.qty, 0) === stock.total
            && read.reduce((sum, lot) => sum + lot.availableQty, 0) === stock.available) delete retryAt[sku];
        else retryAt[sku] = new Date(Date.parse(at) + 20 * 60_000).toISOString();
      } catch {
        retryAt[sku] = new Date(Date.parse(at) + 20 * 60_000).toISOString();
      }
    }
    if (candidates.length) rentStore.update(connection.id, { lots, lotSkus, metadata: { lotRetryAt: retryAt } }, { source: "wms", at });
  }

  async function run() {
    if (running) return { skipped: true };
    const targets = getConnections().filter((connection) => connection.providerId === "yunwms_ru"
      && enabledIds.has(connection.id) && !["已停用", "disabled", "inactive"].includes(connection.status))
      .sort((left, right) => Number(Boolean(right.rentAccountScope)) - Number(Boolean(left.rentAccountScope)));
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
