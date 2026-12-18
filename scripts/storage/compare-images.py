"""Compare two private, immutable legacy snapshots before shadow-store refresh."""
import hashlib
import itertools
import json
import pathlib
import sqlite3
import sys

def verified(path, expected):
    file = pathlib.Path(path).resolve(strict=True)
    digest = hashlib.sha256()
    with file.open("rb") as src:
        for part in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(part)
    if digest.hexdigest() != expected:
        raise RuntimeError("staging image changed")
    return sqlite3.connect(file.as_uri() + "?mode=ro", uri=True)

def compare():
    before, after, old_hash, new_hash = sys.argv[1:]
    old = verified(before, old_hash)
    new = verified(after, new_hash)
    changed = []
    for table in json.load(sys.stdin):
        # All identifiers come from the application's schema definitions.
        sql = "SELECT {} FROM {} ORDER BY {}".format(",".join(table["columns"]), table["name"], ",".join(table["pk"]))
        if any(a != b for a, b in itertools.zip_longest(old.execute(sql), new.execute(sql))):
            changed.append(table["name"])
    print(json.dumps(changed))

if __name__ == "__main__":
    compare()
