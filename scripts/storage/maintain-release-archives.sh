#!/usr/bin/env bash
# Nightly, before the separate PostgreSQL backup. Never traverse the active app.
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
store=/data/tongzhou-backup/tongzhou-supply/release-cold-v1
test "$(id -u)" = 0 && mountpoint -q /data || exit 1
test "$(realpath "$store")" = "$store"
test "$(stat -c '%u:%a' "$store")" = 0:700
cd "$store"
exec 8>retention.lock
flock -n 8 || exit 1
exec >>"retention-$(date +%Y%m).log" 2>&1
trap 'rc=$?; echo "$(date -Iseconds) end status=$rc"; if [ "$rc" != 0 ]; then logger -p daemon.err -t supply-retention "release archive failed: $rc"; fi' EXIT
echo "$(date -Iseconds) start"
case "${1:-run}" in
  check)
    bash -n "$0"
    test -x ./archive-releases.py && test -x ./dedup-release-assets.py
    python3 ./archive-releases.py --help >/dev/null
    python3 ./dedup-release-assets.py --help >/dev/null
    ;;
  run)
    # The archive is journaled per package. A timeout leaves unverified sources intact.
    timeout 40m nice -n 19 ionice -c 3 python3 ./archive-releases.py --archive --older-than 30 --limit 6
    timeout 10m nice -n 19 ionice -c 3 python3 ./dedup-release-assets.py --apply --age-days 7
    ;;
  *) exit 2 ;;
esac
