import type { MovementPayload, MovementItem } from "../src/api";
export type MovementQuery = Record<string, string>;
export type RiskExportItem = Pick<MovementItem,
  "sku" | "name" | "country" | "status" | "unit" | "source" | "dataGap" | "suggestion" |
  "availableQty" | "inTransitQty" | "sales3" | "sales7" | "sales30" | "sales90" |
  "daysCover" | "leadDays" | "replenishQty">;
export function movementPage(payload: MovementPayload, query: MovementQuery): MovementPayload;
export function movementExport(payload: MovementPayload, query: MovementQuery): RiskExportItem[];
