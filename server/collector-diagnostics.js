import { createHash } from "node:crypto";

const CATEGORIES = new Set(["browser_session", "selector", "report_schema", "unknown"]);
const STAGES = new Set(["window_open", "page_ready", "login", "report_replay", "order_report", "build_rows", "collection"]);
const HINTS = {
  WINDOW_OVERLAY: /not[ _]interactable|intercepted|overlay|modal|弹窗|遮挡/i,
  BROWSER_DISCONNECTED: /CDP_ERROR|detached|about:blank|browser.*disconnect|会话.*断开/i,
  DEVICE_NOT_READY: /待绑定设备|未绑定设备|launch data/i,
  SCHEMA_CHANGED: /header|schema|表头|字段.*缺失/i,
  PAGE_TIMEOUT: /timeout|timed out|超时/i,
  SIGN_IN: /sign.in|log.in|登录表单/i,
};
const ACTIONS = Object.freeze({
  inspect_popup: "查看失败页面，确认是否被店铺提示或语言弹窗遮挡",
  inspect_session: "核查该店铺的紫鸟浏览器会话和设备状态",
  inspect_template: "对照卖家中心页面检查采集模板或报表字段",
  inspect_login: "核查 Shopee 登录状态和是否需要人工验证",
  insufficient_evidence: "根据原始采集证据人工复核",
});

export function buildCollectorDiagnostic(run) {
  if (!run?.finishedAt) return null;
  const stores = (run.stores || []).filter((store) =>
    ["failed", "partial"].includes(store.status) && CATEGORIES.has(store.failureCategory));
  if (!stores.length) return null;
  const groups = new Map();
  for (const store of stores) {
    const category = store.failureCategory;
    const stage = STAGES.has(store.stage) ? store.stage : "collection";
    const hints = Object.entries(HINTS).filter(([, pattern]) => pattern.test(store.message || "")).map(([hint]) => hint);
    const key = JSON.stringify([category, stage, hints]);
    const group = groups.get(key) || { category, stage, hints, stores: 0 };
    group.stores += 1;
    groups.set(key, group);
  }
  return { symptoms: [...groups.values()].slice(0, 6) };
}

export function createCollectorDiagnostics({ requestModel, isEnabled, append, now = () => Date.now(), cooldownMs = 60 * 60_000 } = {}) {
  const last = new Map();
  let busy = false;
  return async (nodeId, run) => {
    if (busy || !isEnabled(nodeId)) return false;
    const diagnostic = buildCollectorDiagnostic(run);
    if (!diagnostic) return false;
    const key = createHash("sha256").update(JSON.stringify([nodeId, diagnostic.symptoms.map(({ stores, ...symptom }) => symptom)])).digest("hex");
    const time = now();
    for (const [item, at] of last) if (time - at >= cooldownMs) last.delete(item);
    if (last.has(key)) return false;
    last.set(key, time);
    busy = true;
    try {
      const result = await requestModel(diagnostic);
      const action = Object.hasOwn(ACTIONS, result?.action) ? result.action : "insufficient_evidence";
      const confidence = result?.confidence === "high" && action !== "insufficient_evidence" ? "较高" : "待确认";
      append(nodeId, {
        level: "warn",
        message: `Hermes 采集诊断建议（${run.id}，${confidence}）：${ACTIONS[action]}`,
      });
      return true;
    } catch {
      append(nodeId, { level: "warn", message: `Hermes 暂时无法生成采集诊断（${run.id}），请查看采集证据。采集队列继续按规则运行。` });
      return false;
    } finally {
      busy = false;
    }
  };
}
