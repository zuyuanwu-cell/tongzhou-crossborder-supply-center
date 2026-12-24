import React from "react";
import { createPortal } from "react-dom";
import "./report-watermark.css";

const protectedViews = new Set([
  "店铺余额",
  "店铺日报", "TikTok 商品日报", "经营贡献", "经营总览", "订单分析", "动销监控", "动销分析",
  "海外仓库存对账", "仓库货值", "滞销预警", "月度成本",
]);

const timeFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function watermarkTile(displayName: string, username: string, at: number) {
  const canvas = document.createElement("canvas");
  const width = 310;
  const height = 170;
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.scale(2, 2);
  context.translate(width / 2, height / 2);
  context.rotate(-Math.PI / 9);
  context.textAlign = "center";
  context.fillStyle = "rgba(29, 56, 91, 0.19)";
  context.font = '600 13px "Microsoft YaHei", system-ui, sans-serif';
  context.fillText(displayName, 0, -6, width - 42);
  context.font = '12px "Microsoft YaHei", system-ui, sans-serif';
  context.fillText(username + " · " + timeFormat.format(at) + " 北京时间", 0, 12, width - 42);
  return canvas.toDataURL();
}

function WatermarkLayer({ username, displayName }: { username: string; displayName: string }) {
  const [at, setAt] = React.useState(Date.now);
  const [container, setContainer] = React.useState(() => document.fullscreenElement || document.body);
  React.useEffect(() => {
    const syncFullscreen = () => setContainer(document.fullscreenElement || document.body);
    document.addEventListener("fullscreenchange", syncFullscreen);
    const timer = window.setInterval(() => setAt(Date.now()), 15_000);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      window.clearInterval(timer);
    };
  }, []);
  const minute = Math.floor(at / 60_000);
  const tile = React.useMemo(() => watermarkTile(displayName, username, minute * 60_000), [displayName, minute, username]);
  return createPortal(
    <div className="report-watermark" aria-hidden="true" style={{ backgroundImage: `url("${tile}")` }} />,
    container,
  );
}

export function ReportWatermark({ view, username, displayName }: { view: string; username: string; displayName?: string }) {
  if (!protectedViews.has(view)) return null;
  return <WatermarkLayer username={username} displayName={displayName || username} />;
}
