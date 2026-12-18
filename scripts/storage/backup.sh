#!/bin/bash
set -euo pipefail
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
cfg=/etc/tz-supply-storage
live=/www/wwwroot/gyl.tongzhoukuajing.com
pg=tongzhou-analytics-analytics-postgres-1
bin=$(cd "$(dirname "$0")" && pwd)
vault=/data/tongzhou-backup/tongzhou-supply/pg-nightly
mountpoint -q /data
test "$(stat -c %d /)" != "$(stat -c %d /data)"
mkdir -p "$vault"
exec 9>"$vault/.lock"
flock -n 9 || exit 1
test "$(df -Pk /data|awk 'NR==2{print $4}')" -gt 6500000
tmp=$(mktemp -d "$vault/.work-XXXXXXXX")
trap 'if [[ "$tmp" = "$vault"/.work-???????? ]]; then find "$tmp" -depth -delete; fi' EXIT
cd "$tmp"
stores=(tongzhou_analytics tz_hermes tz_ledger tz_chain)
extra=$(node -e 'const cfg=require(process.argv[1]); for(const [k,f] of Object.entries({audit:"audit",bridge:"collaboration-bridge",performance:"performance-analytics",daily:"shop-daily-report"})){
  const marker=require("fs").existsSync(process.argv[2]+"/.cache/"+f+".sqlite.pg-log/generation");
  if (marker!==Boolean(cfg[k])) throw Error("Active config mismatch: "+k);
  if(marker) console.log("tz_"+k);
}' "$cfg/active.json" "$live")
for db in $extra; do stores+=("$db"); done
if node -e 'process.exit(require(process.argv[1]).records ? 0 : 1)' "$cfg/active.json";then
  test -f "$live/.cache/.records-active"
  health=$(docker exec "$pg" sh -c 'exec psql -XqAt -U "$POSTGRES_USER" -d tz_records -c "$1"' -- "SELECT count(*) FROM record_checks WHERE name='capture' AND last_ok>now()-interval '2 minutes' AND failures=0 AND file_count>0 AND (SELECT count(*) FROM jdy_versions WHERE current_version)=7")
  if test "$health" != 1;then echo "WARNING: records capture behind, backing up last committed data" >&2;fi
  stores+=(tz_records)
else
  test ! -e "$live/.cache/.records-active"
fi
for db in "${stores[@]}"; do
  docker exec "$pg" sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$1" --no-acl --no-owner -Fc -Z 3' -- "$db" > "$db.dump"
  docker exec -i "$pg" pg_restore -l < "$db.dump" > "$db.toc"
  grep -q ' TABLE DATA ' "$db.toc"
  if test "$db" = tz_records;then
    for table in business_documents business_records jdy_versions user_drafts;do
      grep -q " TABLE DATA public $table " "$db.toc"
    done
  fi
done
# Provide one coherent file per SQLite dataset. Copy regular files only. Check all
# active non-PG SQLite snapshots before publishing and include the collector reports.
mkdir local
cd "$live"
node --input-type=module - "$tmp/local" <<'JS'
import fs from "node:fs";
import path from "node:path";
import init from "sql.js";
const SQL=await init();
const directory=process.argv[2];
for (const name of fs.readdirSync(".cache").filter(n=>n.endsWith(".sqlite"))) {
  const file=path.join(".cache",name);
  if (fs.existsSync(file+".pg-log/generation")) {
    if (fs.readdirSync(file+".pg-log").some(n=>n.endsWith(".json"))) throw Error("PG outbox pending " +name);
    fs.copyFileSync(file+".pg-log/generation",path.join(directory,name+".generation"));
    continue;
  }
  const src=fs.readFileSync(file);
  const db=new SQL.Database(src);
  if (db.exec("PRAGMA quick_check")[0]?.values[0][0]!=="ok") throw Error("SQLite integrity error " + name);
  db.close();
  fs.writeFileSync(path.join(directory,name),src,{mode:0o600});
}
for(const name of ["action-log.json","collector-center.json","collector-incidents.json","collector-watch.json","shop-daily-ingest-idempotency.json","orders-sync.json"]) {
  const src=fs.readFileSync(path.join(".cache",name));
  JSON.parse(src);
  fs.writeFileSync(path.join(directory,name),src,{mode:0o600});
}
JS
# Screenshots are already encrypted and included in the records dump. Preserve
# the separate legacy archive if the mirror is not enabled or is behind.
if test "${health:-0}" != 1;then
  tar --exclude='*.tmp' -C "$live/.cache" -czf "$tmp/quality.tar.gz" collector-quality
fi
cd "$tmp"
tar czf local.tar.gz local
sha256sum *.dump *.tar.gz > manifest.sha256
stamp=$(date +%Y%m%d-%H%M%S)
archive="$vault/supply-$stamp.gcm"
tar cf - manifest.sha256 *.dump *.tar.gz |node "$bin/seal.mjs" seal "$tmp/sealed" "$cfg/seal.key"
node "$bin/seal.mjs" open "$tmp/sealed" "$cfg/seal.key" > "$tmp/authenticated.tar"
mkdir verified
tar xf "$tmp/authenticated.tar" -C verified
(cd verified && sha256sum -c manifest.sha256)
mv -T "$tmp/sealed" "$archive"
sync -f "$archive" 2>/dev/null || sync
digest=$(sha256sum "$archive"|cut -d' ' -f1)
echo "$digest  $(basename "$archive")" > "$archive.sha256"
touch "$vault/local-ok"
# Keep the last seven days of this program's successful encrypted archives only.
find "$vault" -maxdepth 1 -type f -name 'supply-????????-??????.gcm*' -mtime +6 -delete
result=$(ssh -F "$cfg/vault_ssh" supply-vault "receive $digest $(stat -c %s "$archive")" < "$archive")
test "$result" = "$digest"
touch "$vault/offsite-ok"
echo "$(date -Is) verified $(stat -c %s "$archive") bytes $digest"
