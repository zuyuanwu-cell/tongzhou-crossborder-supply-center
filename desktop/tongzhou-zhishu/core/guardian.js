"use strict";
// Runs separately from Electron. An orderly exit or an update disarms the guardian.
const { spawn, execFile } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { writeAtomic } = require("./config");
const minute = 60_000;

function stalled(activity, now) {
  const until = Date.parse(activity?.waitUntil || "");
  if (activity?.phase === "rate_limit" && until > now && until <= now + 6 * 3600000) return false;
  if (activity?.storeStartedAt && now - activity.storeStartedAt >= 15 * minute && now - activity.at > 60_000) return true;
  return Boolean(activity?.at && now - Math.max(activity.at, Number.isFinite(until) && until <= now ? until : 0) >= 10 * minute);
}

function readState(dir) {
  try { return JSON.parse(readFileSync(path.join(dir, "guardian.json"), "utf8")); }
  catch { return {}; }
}

function recordRestart(dir, reason, activity, now = Date.now()) {
  const previous = readState(dir);
  const starts = (previous.starts || []).filter(at => now - at < 30 * minute);
  const blocked = starts.length >= 3;
  if (!blocked) starts.push(now);
  writeAtomic(path.join(dir, "guardian.json"), JSON.stringify({
    starts, blocked, at: now, reason, storeId: activity?.storeId, runId: activity?.runId,
    commandId: activity?.commandId, stale: reason === "采集无进展",
  }));
  return !blocked;
}

function guard(dir, pid) {
  let pulseAt = Date.now(), activity, closing = false, abortAt = 0;
  function restart(reason, kill = false) {
    if (closing) return;
    closing = true;
    if (!recordRestart(dir, reason, activity)) {
      if (process.connected) process.send({ blocked: true });
      return setTimeout(() => process.exit(), 500);
    }
    // Never send a signal after the IPC channel to this particular instance closed.
    if (kill && process.connected) {
      try { process.kill(pid); } catch { /* already exited */ }
    }
    setTimeout(() => {
      const env = { ...process.env };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.NODE_CHANNEL_FD;
      spawn(process.execPath, ["--hidden"], { detached: true, windowsHide: true, stdio: "ignore", env }).unref();
      process.exit();
    }, 3500);
  }
  process.on("disconnect", () => restart("同舟智数异常退出"));
  process.on("message", msg => {
    if (msg.stop) { closing = true; process.exit(); }
    pulseAt = Date.now();
    activity = msg.activity;
    if (!stalled(activity, pulseAt)) abortAt = 0;
  });
  setInterval(() => {
    const now = Date.now();
    if (closing) return;
    if (now - pulseAt > 90_000) return restart("主进程无响应", true);
    if (!stalled(activity, now)) return;
    if (!abortAt && process.connected) {
      abortAt = now;
      process.send({ abort: true });
    } else if (abortAt && now - abortAt > 45000) restart("采集无进展", true);
  }, 5000);
}

function startGuardian(dir, getActivity, handle) {
  const child = spawn(process.execPath, [__filename, dir, String(process.pid)], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    detached: true, windowsHide: true, stdio: ["ignore","ignore","ignore","ipc"],
  });
  let stopped = false;
  const send = msg => { if (child.connected) child.send(msg, () => {}); };
  const timer = setInterval(() => send({ activity: getActivity() }), 5000);
  child.on("message", handle);
  child.on("error", () => handle({ failed:true }));
  child.on("exit", () => { clearInterval(timer); if (!stopped) handle({ failed:true }); });
  return () => { stopped = true; clearInterval(timer); send({stop:true}); };
}

// Only launch a signed installed client when it is absent. Never kill the browser.
function startMissingClient(log) {
  if (process.platform !== "win32") return;
  const script = `$ErrorActionPreference="Stop"
if (Get-Process -Name ziniao,ziniaobrowser,SuperBrowser -ErrorAction SilentlyContinue) {exit 0}
$keys=@("HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*","HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*","HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*")
$app=Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object {$_.DisplayName -eq "紫鸟"} | Select-Object -First 1
if (!$app) {exit 2}
$exe=($app.DisplayIcon -replace ',[0-9]+$','').Trim('"')
if ((Split-Path $exe -Leaf) -ne 'ziniao.exe' -or (Get-AuthenticodeSignature -LiteralPath $exe).Status -ne 'Valid') {exit 3}
Start-Process -FilePath $exe -WindowStyle Hidden`;
  execFile(path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoProfile","-NonInteractive","-EncodedCommand", Buffer.from(script,"utf16le").toString("base64")],
    {windowsHide:true, timeout:20000}, err => { if (err) log("warn", "未确认可安全启动的紫鸟客户端，请检查登录和安装状态"); });
}

if (require.main === module && process.send && Number(process.argv[3]) === process.ppid) guard(process.argv[2], process.ppid);
module.exports = { startGuardian, readState, recordRestart, stalled, startMissingClient };
