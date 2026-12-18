import React from "react";
import { getStoredUser, requestJson } from "./api";

type Draft<T> = { body: T | null; version: string };
type Pending<T> = { body: T | null; base?: string };
function local(key: string) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

// Only unsent changes live on this device. A base version prevents a reconnect
// from overwriting another device's newer draft, including a submitted draft.
export function useAccountDraft<T extends object>(
  kind: "launch" | "demand", initial: T, normalize: (raw: unknown) => T | null,
  legacyKey: string, enabled = true,
) {
  const [userId] = React.useState(() => enabled ? getStoredUser().id : undefined);
  const key = legacyKey + ":pending:" + userId;
  const endpoint = "/api/me/drafts/" + kind;
  const [legacy, setLegacy] = React.useState(() => {
    const raw = userId && local(legacyKey);
    return raw && normalize(kind === "launch" ? raw.draft : raw);
  });
  const [session] = React.useState(() => {
    const raw = userId && local(key);
    const pending: Pending<T> | undefined = raw && (raw.body === null || normalize(raw.body))
      ? { body: normalize(raw.body), base: raw.base } : undefined;
    return { pending, version: undefined as string | undefined, busy: false, mounted: false,
      conflict: undefined as Draft<T> | undefined, timer: 0, saved: !!pending };
  });
  const [value, display] = React.useState<T>(session.pending?.body ?? initial);
  const current = React.useRef(value);
  const [status, message] = React.useState(userId ? "正在读取账号草稿…" : "当前未登录，草稿未同步");
  const [choice, setChoice] = React.useState(false);

  function persist() {
    try {
      if (session.pending) localStorage.setItem(key, JSON.stringify(session.pending));
      else localStorage.removeItem(key);
      session.saved = true;
    } catch { session.saved = false; }
  }
  function restore(body: T | null) {
    current.current = body ?? initial;
    if (session.mounted) display(current.current);
  }
  async function sync() {
    window.clearTimeout(session.timer);
    if (!userId || session.busy || session.conflict || userId !== getStoredUser().id) return;
    session.busy = true;
    try {
      if (session.version === undefined) {
        const remote = await requestJson<Draft<T>>(endpoint, { cache: "no-store" });
        if (userId !== getStoredUser().id) return;
        session.version = remote.version;
        const pending = session.pending;
        if (!pending) {
          restore(normalize(remote.body));
          message(remote.body ? "已恢复账号草稿" : "填写后自动保存到当前账号");
        } else if ((pending.base ?? "0") !== remote.version) {
          session.conflict = remote;
          setChoice(true);
          message("其他设备已更新草稿，请选择要保留的版本");
          return;
        }
      }
      while (session.pending && userId === getStoredUser().id) {
        const job = session.pending;
        const result: Pick<Draft<T>, "version"> = await requestJson(endpoint, { method: "PUT",
          body: JSON.stringify({ userId, version: session.version, body: job.body }) });
        session.version = result.version;
        if (session.pending === job) session.pending = undefined;
        else session.pending.base = session.version;
        persist();
        message(job.body ? "草稿已保存到当前账号" : "账号草稿已清空");
      }
    } catch (err) {
      if ((err as {status?: number}).status === 409) session.version = undefined;
      message(session.pending ? (session.saved ? "草稿已暂存本机，等待同步" : "草稿未保存，请勿关闭页面") : "暂时无法读取账号草稿，稍后重试");
      if (session.mounted) session.timer = window.setTimeout(sync, 15000);
    } finally { session.busy = false; }
  }
  React.useEffect(() => {
    if (!userId) return;
    session.mounted = true;
    void sync();
    window.addEventListener("online", sync);
    return () => {
      session.mounted = false;
      window.removeEventListener("online", sync);
      window.clearTimeout(session.timer);
      if (session.pending) void sync();
    };
  }, [userId]);

  function change(body: T | null, shown: T) {
    restore(shown);
    if (!userId || userId !== getStoredUser().id) return;
    session.pending = { body, base: session.pending?.base ?? session.version };
    persist();
    if (session.conflict) return;
    message("正在保存草稿…");
    window.clearTimeout(session.timer);
    if (body === null) void sync();
    else session.timer = window.setTimeout(sync, 600);
  }
  function setValue(next: React.SetStateAction<T>) {
    const body = typeof next === "function" ? (next as (prev: T) => T)(current.current) : next;
    change(body, body);
  }
  function resolve(useRemote: boolean) {
    const remote = session.conflict;
    if (!remote) return;
    session.conflict = undefined;
    setChoice(false);
    if (useRemote) {
      session.pending = undefined;
      persist();
      restore(normalize(remote.body));
      message(remote.body ? "已恢复账号草稿" : "账号草稿已清空");
    } else {
      if (session.pending) session.pending.base = session.version;
      persist();
      void sync();
    }
  }
  function importLegacy() {
    if (!legacy || !userId || userId !== getStoredUser().id) return;
    setValue(legacy);
    if (session.saved) {
      try { localStorage.removeItem(legacyKey); } catch { /* legacy copy retained */ }
      setLegacy(null);
    }
  }
  return { value, setValue, clear: (empty: T) => change(null, empty), status, choice, resolve,
    hasLegacy: !!legacy, importLegacy };
}
