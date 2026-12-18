#!/bin/bash
# Run on an isolated, fully staged (not active) database before cutover.
set -euo pipefail
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
pg=tongzhou-analytics-analytics-postgres-1
root=/data/tongzhou-backup/tongzhou-supply/storage-20261218
mountpoint -q /data
exec 9>"$root/.rehearse.lock"
flock -n 9
for key in "$@"; do
  case "$key" in hermes|chain|ledger|audit|bridge|daily|performance) ;; *) exit 2;; esac
  test "$(df -Pk /|awk 'NR==2{print $4}')" -gt 3660000
  src="tz_$key"
  testname=tz_drill_$(date +%s)_$$
  dump="$root/$src-$(date +%Y%m%d-%H%M%S).dump"
  psql_db(){ docker exec -i "$pg" sh -c 'exec psql -XAtq -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' -- "$1"; }
  test "$(echo 'SELECT activated FROM tz_storage' |psql_db "$src")" = f
  docker exec "$pg" sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$1" --no-owner --no-acl -Fc -Z 2' -- "$src" > "$dump.partial"
  mv "$dump.partial" "$dump"
  sha256sum "$dump" > "$dump.sha256"
  docker exec "$pg" sh -c 'exec createdb -U "$POSTGRES_USER" -T template0 --locale=C -E UTF8 "$1"' -- "$testname"
  cleanup(){ [[ "$testname" =~ ^tz_drill_[0-9]+_[0-9]+$ ]] && docker exec "$pg" sh -c 'exec dropdb -U "$POSTGRES_USER" "$1"' -- "$testname"; }
  trap cleanup EXIT
  docker exec -i "$pg" sh -c 'exec pg_restore -e -O -x -U "$POSTGRES_USER" -d "$1"' -- "$testname" < "$dump"
  echo 'DO $$ DECLARE r record; n bigint; BEGIN
    FOR r IN SELECT key, value FROM tz_storage, jsonb_each(manifest) LOOP
      EXECUTE format($s$select count(*) from %I$s$, r.key) INTO n;
      IF n IS DISTINCT FROM (r.value->>$s$count$s$)::bigint THEN RAISE EXCEPTION $s$Restore mismatch for %$s$,r.key; END IF;
    END LOOP; END $$;
    SELECT name, table_count, pg_size_pretty(pg_database_size(current_database())) FROM tz_storage CROSS JOIN LATERAL (SELECT count(*) AS table_count FROM jsonb_object_keys(manifest)) t;' |psql_db "$testname"
  cleanup
  trap - EXIT
  echo "$(date -Is) $key restored and checked $(stat -c %s "$dump") bytes"
done
