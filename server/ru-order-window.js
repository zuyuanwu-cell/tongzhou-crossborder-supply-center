import { addBusinessDays, dateKeyInTimezone } from "./date-time.js";
import { selfIds } from "./ru-warehouse-scope.js";
import { isTransientIntegrationError } from "./transient-retry.js";

export function isSecondRussianWarehouse(connection) {
  return connection?.providerId === "yunwms_ru" && connection.id === selfIds[1]
    && connection.businessScope !== "customer" && connection.status !== "已停用";
}

// Keep the existing trigger interval. At 06:00 Beijing (01:00 Moscow) the
// next pass also reconciles the previous seven complete shipping dates.
// Store completion with the published snapshot, not the rolling 20-job log.
export function planRussianOrders(connection, job, previous = {}) {
  if (!isSecondRussianWarehouse(connection) || !job.incremental || job.reason !== "scheduled_incremental") return null;
  const start = Date.parse(job.createdAt);
  const today = dateKeyInTimezone(start, "Europe/Moscow");
  const due = dateKeyInTimezone(start - 3600000, "Europe/Moscow");
  const last = previous?.reviewedThrough || "";
  const dueThrough = addBusinessDays(due, -1);
  const review = last < dueThrough && !(Date.parse(previous?.nextReviewAttemptAt) > start);
  const from = review ? addBusinessDays(due, -7) : addBusinessDays(today, -1);
  const chunks = [];
  for (let date = from; date <= today; date = addBusinessDays(date, 1)) {
    chunks.push({ from: date, to: date, label: date });
  }
  return { chunks, reviewThrough: review ? dueThrough : "" };
}

// If a review failed, let a short refresh run while waiting for the next try.
export function reviewProgress(previous, plan, published, now = Date.now()) {
  if (!plan?.reviewThrough) return previous;
  if (!published) return { ...previous, nextReviewAttemptAt: new Date(now + 30 * 60000).toISOString() };
  return { reviewedThrough: plan.reviewThrough };
}

// This predicate is only used for idempotent, read-only RU2 order chunks.
// Intentional aborts, permission changes and validation failures do not retry.
export function retryRussianOrderRead(error) {
  if (error?.code === "sync_access_changed") return false;
  if (error?.code === "WMS_READ_TIMEOUT") return true;
  if (error?.name === "AbortError") return false;
  if (error?.name === "TypeError" && error.message === "fetch failed") {
    const reason = error.cause?.code || "";
    return !reason || /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|EPIPE|ENETUNREACH|UND_ERR_(CONNECT_TIMEOUT|HEADERS_TIMEOUT|BODY_TIMEOUT|SOCKET))$/.test(reason);
  }
  return isTransientIntegrationError(error);
}
