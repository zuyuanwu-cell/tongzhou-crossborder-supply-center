#!/usr/bin/python3
"""Check the actual Guangzhou proxy when the primary host cannot report a failure."""
import datetime, json, os, pathlib, shutil, subprocess, time
os.umask(0o077)
now = time.time()
home = pathlib.Path("/var/lib/tz-storage-monitor")
state = home / "health.json"
try:
    last = json.loads(state.read_text())
except (OSError, ValueError):
    last = {}
alerts = []
try:
    reply = subprocess.run(["/usr/bin/curl", "-fsS", "--max-time", "12",
        "--resolve", "gyl-cn.tongzhoukuajing.com:443:127.0.0.1",
        "https://gyl-cn.tongzhoukuajing.com/api/health"],
        check=True, capture_output=True, timeout=15)
    ok = json.loads(reply.stdout).get("ok") is True
except (OSError, ValueError, subprocess.SubprocessError):
    ok = False
failures = 0 if ok else last.get("failures", 0) + 1
if failures >= 2:
    alerts.append("Guangzhou proxy cannot reach the primary API")
vault = pathlib.Path("/var/lib/tzvault/sealed")
newest = max((f.stat().st_mtime for f in vault.glob("supply-*.gcm") if not f.is_symlink()), default=0)
free = round(shutil.disk_usage(vault).free / 1024**3, 2)
if free < 7:
    alerts.append("Less than 7 GiB free on the receiving volume")
if now - newest > 32*3600:
    alerts.append("No encrypted backup for more than 32 hours")
current = dict(checkedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),
               ok=ok, failures=failures, alerts=alerts, freeGiB=free,
               ageSeconds=int(now-newest) if newest else None)
line = json.dumps(current)
temp = home / "health.tmp"
temp.write_text(line)
temp.replace(state)
if last.get("alerts") != alerts:
    with (home / "events.jsonl").open("a") as events:
        events.write(line+"\n")
print(line)
