// Presentation only. Never infer shop identity from a display name or a proposed binding.
export function shopInbox(rows, issues, proposals) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = new Map();
  function group(id, title, key = "") {
    if (!groups.has(id))
      groups.set(id, { id, title: byKey.get(key)?.name || title, key, issues: [], suggestions: [] });
    return groups.get(id);
  }
  for (const i of issues) {
    const key = i.keys.length === 1 ? i.keys[0] : "";
    const id = key ? "shop:" + key : i.env ? "env:" + i.env : "issue:" + i.id;
    group(id, i.title, key).issues.push(i);
  }
  for (const p of proposals) {
    const purple = p.kind === "purple";
    const id = purple ? "env:" + p.env : "shop:" + p.key;
    const { id: token, key, kind, level, scope, subject, target, reasons } = p;
    group(id, subject, purple ? "" : key).suggestions.push({
      id: token,
      key,
      kind,
      level,
      scope,
      subject,
      target,
      reasons,
    });
  }
  return [...groups.values()].sort((a, b) => priority(a) - priority(b));
}
function priority(task) {
  if (task.issues.some((i) => i.type === "duplicate" || i.type === "stale")) return 0;
  if (task.suggestions.some((i) => i.level !== "线索")) return 1;
  return task.issues.length ? 2 : 3;
}
