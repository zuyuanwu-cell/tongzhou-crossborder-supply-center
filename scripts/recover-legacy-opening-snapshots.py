"""Index the earliest retained inventory batch per historical day and warehouse."""
import argparse
import datetime
import json
import math
import os
import sqlite3
from pathlib import Path


def utc_timestamp(value):
    if not isinstance(value, str) or not value.endswith("Z"):
        raise ValueError("Expected a UTC snapshot timestamp")
    raw = value[:-1]
    fmt = "%Y-%m-%dT%H:%M:%S.%f" if "." in raw else "%Y-%m-%dT%H:%M:%S"
    return datetime.datetime.strptime(raw, fmt)


def shanghai_date(instant):
    return (instant + datetime.timedelta(hours=8)).date().isoformat()


def valid_quantity(value):
    return (isinstance(value, (int, float)) and not isinstance(value, bool)
            and math.isfinite(value) and value >= 0)


def candidate_rows(rows, warehouse_ids):
    groups = {}
    for row in rows:
        warehouse = row.get("warehouseId")
        if warehouse in warehouse_ids:
            groups.setdefault(warehouse, []).append(row)
    for warehouse, records in groups.items():
        if any(not (row.get("sku") or row.get("countrySku")) or
               not valid_quantity(row.get("availableQty")) or not valid_quantity(row.get("lockedQty"))
               for row in records):
            continue
        yield warehouse, [{key: row[key] for key in (
            "warehouseId", "warehouseName", "country", "sku", "countrySku",
            "productName", "availableQty", "lockedQty",
        ) if key in row} for row in records]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, required=True)
    parser.add_argument("--warehouse-connections", type=Path, required=True)
    parser.add_argument("--archive", type=Path, action="append", default=[])
    parser.add_argument("--before", required=True, help="First Beijing date covered by the formal cutoff")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    datetime.datetime.strptime(args.before, "%Y-%m-%d")

    connections = json.loads(args.warehouse_connections.read_text(encoding="utf-8"))
    warehouse_ids = {warehouse["id"] for warehouse in connections
                     if warehouse.get("providerId") in {"sea_wms", "yunwms_ru"}}
    inventory = json.loads(args.inventory.read_text(encoding="utf-8"))
    by_key = {}

    def select(day, timestamp, rows, source, synced_at=""):
        if not day or day >= args.before:
            return
        try:
            instant = utc_timestamp(timestamp)
            if shanghai_date(instant) != day:
                return
            if source == "movement_archive":
                synced = utc_timestamp(synced_at)
                if shanghai_date(synced) != day or synced > instant:
                    return
        except ValueError:
            return
        for warehouse, records in candidate_rows(rows, warehouse_ids):
            key = (day, warehouse)
            current = by_key.get(key)
            if current is None or instant < current[0]:
                by_key[key] = (instant, {"warehouseId": warehouse, "capturedAt": timestamp,
                                        "source": source, "rows": records})

    for snapshot in inventory.get("snapshots", []) + inventory.get("versions", []):
        select(snapshot.get("date"), snapshot.get("capturedAt"), snapshot.get("rows") or [], "inventory_snapshot")
    for snapshot in inventory.get("openingSnapshots", []):
        for capture in snapshot.get("warehouseCaptures") or []:
            warehouse_id = capture.get("warehouseId")
            select(snapshot.get("date"), capture.get("capturedAt"),
                   [row for row in snapshot.get("rows") or [] if row.get("warehouseId") == warehouse_id],
                   "inventory_snapshot")

    stock_reasons = {"scheduled_inventory_sync", "warehouse_sync", "daily_eod"}
    for path in args.archive:
        with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as connection:
            dates = connection.execute(
                "SELECT DISTINCT date FROM movement_snapshot_versions "
                "WHERE timezone=? AND date<? ORDER BY date",
                ("Asia/Shanghai", args.before),
            ).fetchall()
            for (day,) in dates:
                seen = set()
                versions = connection.execute(
                    "SELECT captured_at, snapshot_json FROM movement_snapshot_versions "
                    "WHERE date=? AND timezone=? ORDER BY captured_at",
                    (day, "Asia/Shanghai"),
                )
                for timestamp, payload in versions:
                    snapshot = json.loads(payload)
                    if snapshot.get("reason") not in stock_reasons:
                        continue
                    try:
                        at = utc_timestamp(timestamp)
                        source_at = utc_timestamp(snapshot.get("inventorySyncedAt"))
                        if shanghai_date(at) != day or shanghai_date(source_at) != day or source_at > at:
                            continue
                    except ValueError:
                        continue
                    rows = [row for row in snapshot.get("rows") or []
                            if row.get("warehouseId") not in seen and row.get("source") in {"product", "warehouse_only"}]
                    candidates = dict(candidate_rows(rows, warehouse_ids))
                    for warehouse, records in candidates.items():
                        select(day, timestamp, records, "movement_archive", snapshot["inventorySyncedAt"])
                        seen.add(warehouse)
                    if seen == warehouse_ids:
                        break

    by_date = {}
    for (day, _warehouse), (_instant, candidate) in sorted(by_key.items()):
        by_date.setdefault(day, []).append(candidate)
    if not by_date:
        raise SystemExit("No historical inventory snapshots found")
    temp = args.output.with_name(args.output.name + "." + str(os.getpid()) + ".tmp")
    with temp.open("x", encoding="utf-8") as out:
        json.dump({"byDate": by_date}, out, ensure_ascii=False, separators=(",", ":"))
    os.replace(str(temp), str(args.output))
    print(json.dumps({"dates": len(by_date), "first": min(by_date), "latest": max(by_date),
                      "warehouseDays": len(by_key), "archivedWarehouseDays":
                          sum(candidate["source"] == "movement_archive" for _, candidate in by_key.values())}))


if __name__ == "__main__":
    main()
