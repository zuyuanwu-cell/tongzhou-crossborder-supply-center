#!/usr/bin/python3
"""Single-purpose, append-only SSH receiver. No shell or caller-selected paths."""
import datetime, fcntl, hashlib, os, pathlib, re, shutil, sys, tempfile
os.umask(0o077)
root = pathlib.Path("/var/lib/tzvault/sealed")
command = os.getenv("SSH_ORIGINAL_COMMAND", "")
if command == "status":
    print("ready", len(list(root.glob("supply-*.gcm"))))
    sys.exit(0)
match = re.fullmatch(r"receive ([0-9a-f]{64}) ([0-9]{1,10})", command)
if not match:
    sys.exit(10)
expected, size = match.group(1), int(match.group(2))
lock = (root / ".lock").open("a")
fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
if not (32 <= size <= 1500*1024**2) or shutil.disk_usage(root).free - size < 6*1024**3:
    sys.exit(11)
now = datetime.datetime.now(datetime.timezone.utc)
name = root / ("supply-" + now.strftime("%Y%m%d-%H%M%S") + "-" + expected[:12] + ".gcm")
if name.exists():
    sys.exit(12)
h = hashlib.sha256()
with tempfile.NamedTemporaryFile(dir=root, prefix=".pending-",delete=False) as tmp:
    path = pathlib.Path(tmp.name)
    try:
        left = size
        while left:
            data = sys.stdin.buffer.read(min(left, 1024**2))
            if not data:
                raise IOError("Incomplete upload")
            h.update(data)
            tmp.write(data)
            left -= len(data)
        tmp.flush()
        os.fsync(tmp.fileno())
        if h.hexdigest() != expected or sys.stdin.buffer.read(1):
            raise IOError("Invalid digest")
        os.link(path, name)
    finally:
        path.unlink(missing_ok=True)
# Never prune on a failed upload. Keep at least three successful nights.
seen = set()
for item in sorted(root.glob("supply-*.gcm"), reverse=True):
    if not re.fullmatch(r"supply-[0-9]{8}-[0-9]{6}-[0-9a-f]{12}\.gcm",item.name):
        continue
    day = item.name[7:15]
    seen.add(day)
    if len(seen)>3 and now.timestamp()-item.stat().st_mtime > 72*3600:
        item.unlink()
print(expected)
