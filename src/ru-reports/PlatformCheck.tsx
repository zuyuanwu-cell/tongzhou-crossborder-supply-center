import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { Columns2 } from "lucide-react";

const CheckPanel = lazy(() => import("./CheckPanel"));
export type CheckEntry = {
  dateFrom?: string;
  dateTo?: string;
  platform?: string;
  shopKey?: string;
  shopName?: string;
  orders?: boolean;
};

export function PlatformCheck({ compact = false, ...context }: CheckEntry & { compact?: boolean }) {
  const [opened, setOpened] = useState<CheckEntry>();
  if (compact && !/^(ozon|wb|wildberries)$/i.test((context.platform || "").replace(/[\s_-]/g, ""))) return null;
  return (
    <>
      <button
        type="button"
        className={compact ? "shop-daily-order-link compact" : context.orders ? "analysis-jump" : "ghost-button"}
        aria-haspopup="dialog"
        title="核对 Ozon / WB 平台数据"
        onClick={(event) => {
          event.stopPropagation();
          setOpened(context);
        }}
      >
        {!context.orders && <Columns2 size={compact ? 13 : 15} />}平台核对
      </button>
      {opened &&
        createPortal(
          <Suspense
            fallback={
              <div role="status" className="notice">
                正在加载平台核对…
              </div>
            }
          >
            <CheckPanel initial={opened} close={() => setOpened(undefined)} />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
