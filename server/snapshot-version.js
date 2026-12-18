import { createHash } from "node:crypto";
const ARRAY_CONTENT_VOLATILE_KEYS = new Set(["syncedAt", "fetchedAt", "capturedAt"]);

export function contentDigest(rows) {
  const lines = rows.map((row) => JSON.stringify(row, (key, value) => (ARRAY_CONTENT_VOLATILE_KEYS.has(key) ? undefined : value)) || "");
  lines.sort();
  const hash = createHash("sha1");
  hash.update(String(rows.length));
  for (const line of lines) {
    hash.update(line);
    hash.update("\n");
  }
  const version = hash.digest("hex").slice(0, 16);
  return version;
}
