import assert from "node:assert/strict";
import { buildCollectorDiagnostic, createCollectorDiagnostics } from "../server/collector-diagnostics.js";

const run = {
  id: "run_example",
  finishedAt: "2026-12-04T01:00:00Z",
  stores: [
    { status: "failed", failureCategory: "selector", stage: "page_ready", message: "merchant@example.com ELEMENT_NOT_INTERACTABLE modal", storeName: "Private shop" },
    { status: "failed", failureCategory: "manual_verification", stage: "login", message: "安全验证" },
  ],
};
assert.deepEqual(buildCollectorDiagnostic(run), { symptoms: [{ category: "selector", stage: "page_ready", hints: ["WINDOW_OVERLAY"], stores: 1 }] });
const logs = [];
let clock = 0;
let unavailable = false;
const diagnose = createCollectorDiagnostics({
  isEnabled: (id) => id === "pilot", cooldownMs: 100,
  now: () => clock,
  append: (_node, line) => logs.push(line),
  requestModel: async (input) => {
    assert.ok(!JSON.stringify(input).includes("merchant@example.com"));
    if (unavailable) throw new Error("network offline");
    return { action: "inspect_popup", confidence: "high" };
  },
});
assert.equal(await diagnose("other", run), false);
assert.equal(await diagnose("pilot", run), true);
assert.equal(await diagnose("pilot", run), false);
assert.match(logs[0].message, /Hermes.*弹窗/);
unavailable = true;
clock += 101;
assert.equal(await diagnose("pilot", run), false);
assert.match(logs[1].message, /采集队列继续/);
console.log("collector diagnostics tests passed");
