import React from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  Check,
  Clipboard,
  Copy,
  Download,
  FileText,
  ImageOff,
  LoaderCircle,
  PackageCheck,
  PackageSearch,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
  Video,
  X,
  ZoomIn,
} from "lucide-react";
import {
  AfterSalesAttachment,
  AfterSalesCustomer,
  AfterSalesDraft,
  AfterSalesItem,
  AfterSalesOrderSyncPayload,
  AfterSalesPayload,
  AfterSalesProductOption,
  AfterSalesReissueItem,
  AfterSalesTicket,
  AuthUser,
  NotificationDeliveryOutcome,
  WarehouseNotificationTeamsPayload,
  attachAfterSalesLabels,
  createAfterSalesTicket,
  deleteAfterSalesDraft,
  downloadAfterSalesAttachment,
  fetchAfterSales,
  fetchAfterSalesDrafts,
  fetchAfterSalesTicket,
  fetchWarehouseNotificationTeams,
  resolveApiUrl,
  remindAfterSalesTicket,
  resubmitAfterSalesTicket,
  searchAfterSalesProducts,
  saveAfterSalesDraft,
  syncAfterSalesOrder,
  updateAfterSalesWarehouse,
  uploadAfterSalesFile,
} from "./api";
import { WarehouseReturnQuery } from "./WarehouseReturnQuery";

import { AfterSalesImport } from "./AfterSalesImport";
import { primaryReasonOptions, secondaryReasonOptions } from "./after-sales-import-schema.json";
import { reasonCode, responsibilityFor } from "./after-sales-import";
import "./after-sales-import.css";

const primaryReasons = primaryReasonOptions.map((item) => item.label);
const secondaryReasons = secondaryReasonOptions.map((item) => item.label);

const statusMeta: Record<string, { label: string; tone: string }> = {
  pending_warehouse: { label: "待仓库接单", tone: "warning" },
  processing: { label: "仓库已受理", tone: "info" },
  awaiting_reshipment: { label: "待补发", tone: "danger" },
  rejected: { label: "仓库已驳回，待运营修改", tone: "danger" },
  shipped: { label: "补发已发出", tone: "good" },
  completed: { label: "已完结", tone: "muted" },
  cancelled: { label: "已作废", tone: "muted" },
};

type AfterSalesListFilters = { status?: string; keyword?: string; mine?: boolean };
type AfterSalesCacheEntry = { payload: AfterSalesPayload; cachedAt: number };
type AfterSalesMediaPreview = { src: string; title: string; description?: string; kind: "image" | "video" };

const AFTER_SALES_CACHE_MAX_AGE_MS = 15 * 60 * 1000;
const AFTER_SALES_REQUEST_TIMEOUT_MS = 30 * 1000;
const AFTER_SALES_RETRY_DELAY_MS = 2500;
const AFTER_SALES_AUTO_REFRESH_MS = 30 * 1000;
const REMINDER_COOLDOWN_MS = 30 * 60 * 1000;
const AFTER_SALES_STORAGE_PREFIX = "tongzhou_after_sales_list_v1:";
const AFTER_SALES_DOCUMENT_MAX_BYTES = 8 * 1024 * 1024;
const AFTER_SALES_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const afterSalesListCache = new Map<string, AfterSalesCacheEntry>();

function afterSalesOwnerKey(user: AuthUser) {
  return String(user.id || user.username || user.role || "guest");
}

function reminderRemainingMinutes(timeline: AfterSalesTicket["timeline"], now: number) {
  const reminder = [...timeline].reverse().find((item) => item.type === "reminder_sent");
  const remindedAt = reminder ? Date.parse(reminder.createdAt) : Number.NaN;
  if (!Number.isFinite(remindedAt)) return 0;
  return Math.max(0, Math.ceil((remindedAt + REMINDER_COOLDOWN_MS - now) / 60_000));
}

function afterSalesQueryKey(ownerKey: string, filters: AfterSalesListFilters) {
  return [ownerKey, filters.mine ? "mine" : "all", filters.status || "all", (filters.keyword || "").trim().toLowerCase()].join("|");
}

function readAfterSalesCache(ownerKey: string, filters: AfterSalesListFilters) {
  const key = afterSalesQueryKey(ownerKey, filters);
  let cached = afterSalesListCache.get(key) || null;
  if (!cached) {
    try {
      const stored = sessionStorage.getItem(`${AFTER_SALES_STORAGE_PREFIX}${key}`);
      const parsed = stored ? JSON.parse(stored) as AfterSalesCacheEntry : null;
      if (parsed?.payload?.tickets && Number.isFinite(parsed.cachedAt)) {
        cached = parsed;
        afterSalesListCache.set(key, parsed);
      }
    } catch {
      // Session cache is an optional speed-up; a storage failure must not block the live request.
    }
  }
  if (!cached) return null;
  if (Date.now() - cached.cachedAt > AFTER_SALES_CACHE_MAX_AGE_MS) {
    afterSalesListCache.delete(key);
    try { sessionStorage.removeItem(`${AFTER_SALES_STORAGE_PREFIX}${key}`); } catch { /* no-op */ }
    return null;
  }
  return cached;
}

function writeAfterSalesCache(key: string, entry: AfterSalesCacheEntry) {
  afterSalesListCache.set(key, entry);
  try { sessionStorage.setItem(`${AFTER_SALES_STORAGE_PREFIX}${key}`, JSON.stringify(entry)); } catch { /* no-op */ }
}

function clearAfterSalesCache(ownerKey: string) {
  for (const key of afterSalesListCache.keys()) {
    if (key.startsWith(`${ownerKey}|`)) afterSalesListCache.delete(key);
  }
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const storageKey = sessionStorage.key(index) || "";
      if (storageKey.startsWith(`${AFTER_SALES_STORAGE_PREFIX}${ownerKey}|`)) sessionStorage.removeItem(storageKey);
    }
  } catch {
    // The live refresh still invalidates the in-memory cache when storage is unavailable.
  }
}

const blankCustomer: AfterSalesCustomer = {
  name: "",
  phone: "",
  country: "",
  province: "",
  city: "",
  district: "",
  address: "",
  postalCode: "",
  recipientInfo: "",
};

function hasPermission(user: AuthUser, permission: string) {
  return Boolean(user.permissions?.includes(permission));
}

function money(value: number) {
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(Number(value || 0));
}

function dateTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
}

function notificationMessage(prefix: string, outcome?: NotificationDeliveryOutcome) {
  if (outcome?.status === "sent") return `${prefix}，企业微信已推送至 ${outcome.robotCount} 个接收群${outcome.routeLabel ? `（${outcome.routeLabel}）` : ""}。`;
  if (outcome?.status === "failed") return `${prefix}，但企业微信推送失败：${outcome.message || "请检查机器人配置"}`;
  return `${prefix}，但企业微信场景未启用或未配置接收群。`;
}

function fileSize(value: number) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function isVideoFile(file: Pick<File, "name" | "type">) {
  return file.type.startsWith("video/") || /\.(?:mp4|mov|webm)$/i.test(file.name);
}

function validateAfterSalesFile(file: File, kind: "evidence" | "label") {
  const video = isVideoFile(file);
  const allowed = video || file.type === "application/pdf" || file.type.startsWith("image/") || /\.(?:png|jpe?g|webp|gif|pdf)$/i.test(file.name);
  if (!allowed) throw new Error("仅支持 PNG、JPG、WEBP、GIF、PDF、MP4、MOV 或 WebM 文件。");
  if (kind === "label" && video) throw new Error("补发面单仅支持图片或 PDF，视频请上传到售后问题凭证。");
  const limit = video ? AFTER_SALES_VIDEO_MAX_BYTES : AFTER_SALES_DOCUMENT_MAX_BYTES;
  if (file.size > limit) throw new Error(video ? "单个视频不能超过 50MB。" : "单个图片或 PDF 不能超过 8MB。");
}


function customerText(customer?: AfterSalesCustomer) {
  if (!customer) return "";
  if (customer.recipientInfo?.trim()) return customer.recipientInfo.trim();
  const address = [customer.country, customer.province, customer.city, customer.district, customer.address].filter(Boolean).join(" ");
  return [customer.name, customer.phone, address, customer.postalCode ? `邮编：${customer.postalCode}` : ""].filter(Boolean).join("\n");
}

function reissueText(items: AfterSalesReissueItem[]) {
  return items.map((item) => `${item.sku}  ${item.productName}  × ${item.quantity}`).join("\n");
}

function isImageAttachment(attachment: AfterSalesAttachment) {
  return /^image\/(?:png|jpeg|webp|gif)$/i.test(attachment.mimeType);
}

function isVideoAttachment(attachment: AfterSalesAttachment) {
  return attachment.mimeType.startsWith("video/") || /\.(?:mp4|mov|webm)$/i.test(attachment.fileName);
}

function ProductThumbnail({ imageUrl, title, description, onPreview }: {
  imageUrl?: string;
  title: string;
  description?: string;
  onPreview: (image: AfterSalesMediaPreview) => void;
}) {
  const source = resolveApiUrl(imageUrl || "");
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => setFailed(false), [source]);

  if (!source || failed) {
    return <span className="as-product-thumb is-empty" aria-label={source ? "产品图片加载失败" : "暂无产品图片"}><ImageOff size={20} /></span>;
  }

  return (
    <button type="button" className="as-product-thumb" onClick={() => onPreview({ src: source, title, description, kind: "image" })} aria-label={`放大查看 ${title} 产品图片`}>
      <img src={source} alt={`${title} 产品缩略图`} loading="lazy" onError={() => setFailed(true)} />
      <span><ZoomIn size={15} /></span>
    </button>
  );
}

function AttachmentPreviewCard({ attachment, onDownload, onPreview, onError }: {
  attachment: AfterSalesAttachment;
  onDownload: (attachment: AfterSalesAttachment) => void;
  onPreview: (media: AfterSalesMediaPreview) => void;
  onError: (message: string) => void;
}) {
  const imageAttachment = isImageAttachment(attachment);
  const videoAttachment = isVideoAttachment(attachment);
  const [previewUrl, setPreviewUrl] = React.useState("");
  const [loadingPreview, setLoadingPreview] = React.useState(imageAttachment);
  const [previewFailed, setPreviewFailed] = React.useState(false);

  React.useEffect(() => {
    if (!imageAttachment) return undefined;
    let active = true;
    setLoadingPreview(true);
    setPreviewFailed(false);
    setPreviewUrl("");
    void downloadAfterSalesAttachment(attachment)
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        if (active) setPreviewUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((loadError) => {
        if (!active) return;
        setPreviewFailed(true);
        onError(loadError instanceof Error ? loadError.message : "面单图片预览失败，可尝试直接下载。");
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [attachment.id, attachment.url, imageAttachment, onError]);

  React.useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function previewVideo() {
    if (previewUrl) {
      onPreview({ src: previewUrl, title: attachment.fileName, description: `售后反馈视频 · ${fileSize(attachment.size)}`, kind: "video" });
      return;
    }
    setLoadingPreview(true);
    setPreviewFailed(false);
    try {
      const blob = await downloadAfterSalesAttachment(attachment);
      const objectUrl = URL.createObjectURL(blob);
      setPreviewUrl(objectUrl);
      onPreview({ src: objectUrl, title: attachment.fileName, description: `售后反馈视频 · ${fileSize(attachment.size)}`, kind: "video" });
    } catch (loadError) {
      setPreviewFailed(true);
      onError(loadError instanceof Error ? loadError.message : "视频加载失败，可尝试直接下载查看。");
    } finally {
      setLoadingPreview(false);
    }
  }

  if (videoAttachment) {
    return (
      <article className="as-attachment-card is-video">
        <button type="button" className="as-attachment-thumb as-attachment-video" disabled={loadingPreview} onClick={() => void previewVideo()} aria-label={`在线播放视频 ${attachment.fileName}`}>
          <span>{loadingPreview ? <LoaderCircle className="spinning" size={26} /> : <Video size={30} />}{loadingPreview ? "正在加载视频" : previewFailed ? "重新加载视频" : "点击在线播放"}</span>
          <i><Play size={16} />播放视频</i>
        </button>
        <div className="as-attachment-meta">
          <span><strong>{attachment.fileName}</strong><small>视频文件 · {fileSize(attachment.size)}</small></span>
          <button type="button" onClick={() => onDownload(attachment)} aria-label={`下载 ${attachment.fileName}`}><Download size={15} /></button>
        </div>
      </article>
    );
  }

  if (!imageAttachment) {
    return (
      <button type="button" className="as-attachment-file" onClick={() => onDownload(attachment)}>
        <FileText size={22} />
        <span><strong>{attachment.fileName}</strong><small>PDF 文件 · {fileSize(attachment.size)}</small></span>
        <Download size={16} />
      </button>
    );
  }

  return (
    <article className="as-attachment-card">
      <button
        type="button"
        className="as-attachment-thumb"
        disabled={!previewUrl}
        onClick={() => previewUrl && onPreview({ src: previewUrl, title: attachment.fileName, description: `售后图片 · ${fileSize(attachment.size)}`, kind: "image" })}
        aria-label={`放大查看面单 ${attachment.fileName}`}
      >
        {previewUrl ? <img src={previewUrl} alt={`${attachment.fileName} 缩略图`} /> : previewFailed ? <span><ImageOff size={22} />预览失败</span> : <span><LoaderCircle className="spinning" size={22} />正在加载</span>}
        {previewUrl ? <i><ZoomIn size={16} />点击放大</i> : null}
      </button>
      <div className="as-attachment-meta">
        <span><strong>{attachment.fileName}</strong><small>{loadingPreview ? "正在读取" : fileSize(attachment.size)}</small></span>
        <button type="button" onClick={() => onDownload(attachment)} aria-label={`下载 ${attachment.fileName}`}><Download size={15} /></button>
      </div>
    </article>
  );
}

function AttachmentList({ attachments, onDownload, onPreview, onError }: {
  attachments: AfterSalesAttachment[];
  onDownload: (attachment: AfterSalesAttachment) => void;
  onPreview: (media: AfterSalesMediaPreview) => void;
  onError: (message: string) => void;
}) {
  if (!attachments.length) return <span className="as-empty-inline">暂无附件</span>;
  return (
    <div className="as-attachment-gallery">
      {attachments.map((attachment) => (
        <AttachmentPreviewCard key={attachment.id} attachment={attachment} onDownload={onDownload} onPreview={onPreview} onError={onError} />
      ))}
    </div>
  );
}

export function AfterSalesCenter({
  currentUser,
  embedded = false,
  initialTicketId = "",
  initialView = "",
}: {
  currentUser: AuthUser;
  embedded?: boolean;
  initialTicketId?: string;
  initialView?: "create" | "mine" | "warehouse" | "returns" | "";
}) {
  const canReport = hasPermission(currentUser, "after_sales_report");
  const canWarehouse = hasPermission(currentUser, "after_sales_warehouse");
  const canReturnQuery = hasPermission(currentUser, "warehouse_return_query");
  const canAdmin = hasPermission(currentUser, "operations");
  const ownerKey = afterSalesOwnerKey(currentUser);
  const initialTab = initialView === "returns" && canReturnQuery ? "returns" : canReport ? "report" : canWarehouse ? "warehouse" : "returns";
  const initialFilters: AfterSalesListFilters = { status: "all", keyword: "", mine: false };
  const initialCache = readAfterSalesCache(ownerKey, initialFilters);
  const [tab, setTab] = React.useState<"report" | "drafts" | "mine" | "warehouse" | "returns">(initialTab);
  const [payload, setPayload] = React.useState<AfterSalesPayload | null>(initialCache?.payload || null);
  const [loading, setLoading] = React.useState(!initialCache);
  const [refreshing, setRefreshing] = React.useState(false);
  const [slowLoading, setSlowLoading] = React.useState(false);
  const [lastLoadedAt, setLastLoadedAt] = React.useState(initialCache?.cachedAt || 0);
  const [busy, setBusy] = React.useState("");
  const [reminderNow, setReminderNow] = React.useState(Date.now());
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [orderNumber, setOrderNumber] = React.useState("");
  const [syncedOrder, setSyncedOrder] = React.useState<AfterSalesOrderSyncPayload["order"] | null>(null);
  const [customer, setCustomer] = React.useState<AfterSalesCustomer>(blankCustomer);
  const [warehouseId, setWarehouseId] = React.useState("");
  const [notificationTeams, setNotificationTeams] = React.useState<WarehouseNotificationTeamsPayload | null>(null);
  const [notificationTeamId, setNotificationTeamId] = React.useState(currentUser.notificationTeamId || "__global__");
  const [items, setItems] = React.useState<AfterSalesItem[]>([]);
  const [primaryReason, setPrimaryReason] = React.useState("");
  const [secondaryReason, setSecondaryReason] = React.useState("");
  const [drafts, setDrafts] = React.useState<AfterSalesDraft[]>([]);
  const [draftsLoading, setDraftsLoading] = React.useState(false);
  const [activeDraftId, setActiveDraftId] = React.useState("");
  const [needsReissue, setNeedsReissue] = React.useState(false);
  const [reissueItems, setReissueItems] = React.useState<AfterSalesReissueItem[]>([]);
  const [evidence, setEvidence] = React.useState<AfterSalesAttachment[]>([]);
  const [operatorRemark, setOperatorRemark] = React.useState("");
  const [additionalLiability, setAdditionalLiability] = React.useState(0);
  const [customerRecovery, setCustomerRecovery] = React.useState(0);
  const [adjustmentReason, setAdjustmentReason] = React.useState("");
  const [keyword, setKeyword] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [selectedTicket, setSelectedTicket] = React.useState<AfterSalesTicket | null>(null);
  const [previewImage, setPreviewImage] = React.useState<AfterSalesMediaPreview | null>(null);
  const [warehouseRemark, setWarehouseRemark] = React.useState("");
  const [labelUploads, setLabelUploads] = React.useState<AfterSalesAttachment[]>([]);
  const [correctionPrimaryReason, setCorrectionPrimaryReason] = React.useState("");
  const [correctionSecondaryReason, setCorrectionSecondaryReason] = React.useState("");
  const [correctionNote, setCorrectionNote] = React.useState("");
  const [correctionProof, setCorrectionProof] = React.useState<AfterSalesAttachment[]>([]);
  const [importOpen, setImportOpen] = React.useState(false);
  const evidenceRef = React.useRef<HTMLLabelElement>(null);
  const [productPickerOpen, setProductPickerOpen] = React.useState(false);
  const [productQuery, setProductQuery] = React.useState("");
  const [productOptions, setProductOptions] = React.useState<AfterSalesProductOption[]>([]);
  const [productLoading, setProductLoading] = React.useState(false);
  const openedDeepLinkRef = React.useRef("");
  const payloadRef = React.useRef<AfterSalesPayload | null>(initialCache?.payload || null);
  const primaryReasonSelectRef = React.useRef<HTMLSelectElement | null>(null);
  const secondaryReasonSelectRef = React.useRef<HTMLSelectElement | null>(null);

  React.useEffect(() => {
    if (!selectedTicket) return undefined;
    setReminderNow(Date.now());
    const timer = window.setInterval(() => setReminderNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [selectedTicket?.id]);
  const activeFiltersRef = React.useRef<AfterSalesListFilters>(initialFilters);
  const activeQueryKeyRef = React.useRef(afterSalesQueryKey(ownerKey, initialFilters));
  const requestIdRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const retryTimerRef = React.useRef<number | null>(null);

  const responsibility = responsibilityFor(primaryReason, secondaryReason);
  const affectedCost = responsibility.party === "warehouse"
    ? items.reduce((sum, item) => sum + Number(item.unitCostCny || 0) * Number(item.affectedQty || 0), 0)
    : 0;
  const warehouseFee = syncedOrder?.operationFee;
  const feeWarning = responsibility.party === "warehouse" && warehouseFee &&
    (warehouseFee.status !== "confirmed" || warehouseFee.warehouseId !== warehouseId)
    ? warehouseFee.reason || "操作费与处理仓库不匹配，请重新同步原单" : "";
  const packagingFee = responsibility.party === "warehouse" ? Number(syncedOrder?.packagingFeeCny || 0) : 0;
  const liabilityTotal = Math.max(0, affectedCost + packagingFee + Number(additionalLiability || 0) - Number(customerRecovery || 0));
  const missingCosts = responsibility.party === "warehouse"
    ? items.filter((item) => item.affectedQty > 0 && item.unitCostCny <= 0).map((item) => item.sku)
    : [];
  const effectiveNeedsReissue = secondaryReason === "补发且留错品" || needsReissue;

  const refresh = React.useCallback(async (filters: AfterSalesListFilters = {}) => {
    const normalizedFilters = {
      status: filters.status || "all",
      keyword: (filters.keyword || "").trim(),
      mine: Boolean(filters.mine),
    };
    const queryKey = afterSalesQueryKey(ownerKey, normalizedFilters);
    const cached = readAfterSalesCache(ownerKey, normalizedFilters);
    const sameQuery = activeQueryKeyRef.current === queryKey;
    const visiblePayload = sameQuery ? payloadRef.current : cached?.payload || null;

    activeFiltersRef.current = normalizedFilters;
    activeQueryKeyRef.current = queryKey;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (!sameQuery) {
      payloadRef.current = visiblePayload;
      setPayload(visiblePayload);
      setLastLoadedAt(cached?.cachedAt || 0);
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    let timedOut = false;
    setLoading(!visiblePayload);
    setRefreshing(Boolean(visiblePayload));
    setSlowLoading(false);
    setError("");
    const slowTimer = window.setTimeout(() => {
      if (requestIdRef.current === requestId) setSlowLoading(true);
    }, 900);
    const timeoutTimer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, AFTER_SALES_REQUEST_TIMEOUT_MS);
    try {
      const nextPayload = await fetchAfterSales(normalizedFilters, controller.signal);
      if (requestIdRef.current !== requestId) return;
      const cachedAt = Date.now();
      payloadRef.current = nextPayload;
      writeAfterSalesCache(queryKey, { payload: nextPayload, cachedAt });
      setPayload(nextPayload);
      setLastLoadedAt(cachedAt);
    } catch (refreshError) {
      if (requestIdRef.current !== requestId || (controller.signal.aborted && !timedOut)) return;
      if (timedOut) {
        // Keep the last trusted snapshot visible and recover automatically when
        // a background sync briefly occupies the API process.
        setError(visiblePayload ? "" : "后台同步任务较忙，售后数据正在自动重试；填报功能仍可继续使用。");
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          void refresh(activeFiltersRef.current);
        }, AFTER_SALES_RETRY_DELAY_MS);
      } else {
        setError(refreshError instanceof Error ? refreshError.message : "读取售后单失败。");
      }
    } finally {
      window.clearTimeout(slowTimer);
      window.clearTimeout(timeoutTimer);
      if (requestIdRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
        setSlowLoading(false);
        abortRef.current = null;
      }
    }
  }, [ownerKey]);

  const loadDrafts = React.useCallback(async () => {
    if (!canReport) return;
    setDraftsLoading(true);
    try {
      const result = await fetchAfterSalesDrafts();
      setDrafts(result.drafts || []);
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : "读取售后草稿失败。");
    } finally {
      setDraftsLoading(false);
    }
  }, [canReport]);

  React.useEffect(() => {
    if (tab === "returns" || tab === "drafts") return;
    if (tab === "report" && payloadRef.current) return;
    void refresh({
      status: tab === "report" ? "all" : status,
      keyword: tab === "report" ? "" : keyword,
      mine: tab === "mine",
    });
  }, [refresh, tab]);

  React.useEffect(() => {
    const refreshVisibleList = () => {
      if (tab !== "report" && tab !== "drafts" && tab !== "returns" && document.visibilityState === "visible") void refresh(activeFiltersRef.current);
    };
    const timer = window.setInterval(refreshVisibleList, AFTER_SALES_AUTO_REFRESH_MS);
    document.addEventListener("visibilitychange", refreshVisibleList);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisibleList);
      abortRef.current?.abort();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [refresh, tab]);

  React.useEffect(() => {
    if (!canReport) return;
    void loadDrafts();
  }, [canReport, loadDrafts]);

  React.useEffect(() => {
    if (!canReport) return;
    void fetchWarehouseNotificationTeams().then((result) => {
      setNotificationTeams(result);
      setNotificationTeamId((current) => current || result.defaultTeamId || "__global__");
    }).catch(() => setNotificationTeams(null));
  }, [canReport]);

  React.useEffect(() => {
    if (secondaryReason === "补发且留错品") setNeedsReissue(true);
  }, [secondaryReason]);

  React.useEffect(() => {
    if (!previewImage) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewImage(null);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [previewImage]);

  React.useEffect(() => {
    if (initialView === "create" && canReport) {
      setTab("report");
      return;
    }
    if (initialView === "returns" && canReturnQuery) {
      setTab("returns");
      return;
    }
    const ticketId = initialTicketId.trim();
    if (!ticketId || openedDeepLinkRef.current === ticketId) return;
    openedDeepLinkRef.current = ticketId;
    const targetTab = initialView === "warehouse" && canWarehouse ? "warehouse" : canReport ? "mine" : "warehouse";
    setTab(targetTab);
    void openTicket({ id: ticketId });
  }, [initialTicketId, initialView, canReport, canWarehouse, canReturnQuery]);

  async function handleSyncOrder() {
    const normalized = orderNumber.trim();
    if (!normalized) {
      setError("请输入平台后台订单号。");
      return;
    }
    setBusy("sync");
    setError("");
    setMessage("");
    try {
      const result = await syncAfterSalesOrder(normalized);
      setSyncedOrder(result.order);
      setCustomer({ ...blankCustomer, ...result.order.customer });
      setWarehouseId(result.order.warehouseId || "");
      setItems(result.order.items.map((item) => ({ ...item })));
      setReissueItems([]);
      const sourceMessage = result.source === "miaoshou_live"
        ? "已从妙手实时同步原订单。"
        : result.source === "local_cache"
          ? "已从本地妙手缓存读取原订单。"
          : result.source === "warehouse_wms_cache"
            ? "妙手未命中，已从当前授权仓库的 WMS 缓存读取原订单。"
            : result.source === "warehouse_wms_live"
              ? "妙手未命中，已从当前授权仓库的 WMS 实时同步原订单。"
              : "已同步原订单。";
      setMessage(result.warning ? `${sourceMessage} ${result.warning}` : sourceMessage);
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : "同步原订单失败。");
    } finally {
      setBusy("");
    }
  }

  function updateItem(sku: string, patch: Partial<AfterSalesItem>) {
    setItems((current) => current.map((item) => item.sku === sku ? { ...item, ...patch } : item));
  }

  function toggleReissue(source: AfterSalesItem) {
    setReissueItems((current) => {
      if (current.some((item) => item.sku === source.sku)) return current.filter((item) => item.sku !== source.sku);
      return [...current, {
        sku: source.sku,
        productName: source.productName,
        imageUrl: source.imageUrl,
        quantity: Math.max(1, source.affectedQty || 1),
        unitCostCny: source.unitCostCny,
        costSource: source.costSource,
        costMissing: source.costMissing,
      }];
    });
  }

  function addManualReissueItem() {
    setReissueItems((current) => [...current, {
      sku: `待填写-${Date.now()}`,
      productName: "",
      imageUrl: "",
      quantity: 1,
      unitCostCny: 0,
      costSource: "运营人工维护",
      costMissing: true,
    }]);
  }

  async function loadProductOptions(keyword = productQuery) {
    setProductLoading(true);
    setError("");
    try {
      const result = await searchAfterSalesProducts({
        keyword: keyword.trim(),
        country: syncedOrder?.site || customer.country,
        effectiveDate: syncedOrder?.orderStartedAt?.slice(0, 10),
        limit: 40,
      });
      setProductOptions(result.products);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "读取产品库失败。");
    } finally {
      setProductLoading(false);
    }
  }

  function openProductPicker() {
    setProductPickerOpen(true);
    setProductQuery("");
    void loadProductOptions("");
  }

  function chooseReissueProduct(product: AfterSalesProductOption) {
    setReissueItems((current) => {
      const existingIndex = current.findIndex((item) => item.sku === product.sku);
      if (existingIndex < 0) return [...current, { ...product, quantity: 1 }];
      return current.map((item, index) => index === existingIndex ? { ...item, ...product, quantity: item.quantity + 1 } : item);
    });
    setMessage(`${product.sku} ${product.productName} 已加入补发清单。`);
  }

  async function handleEvidenceUpload(files: FileList | File[] | null, correction = false) {
    const selected = Array.from(files || []);
    if (!selected.length) return;
    setBusy("evidence");
    setError("");
    try {
      const uploads: AfterSalesAttachment[] = [];
      for (const file of selected.slice(0, 8)) {
        validateAfterSalesFile(file, "evidence");
        uploads.push((await uploadAfterSalesFile(file, "evidence")).upload);
      }
      const append = correction ? setCorrectionProof : setEvidence;
      append((current) => [...current, ...uploads]);
      setMessage(`已上传 ${uploads.length} 个售后凭证。`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "上传售后凭证失败。");
    } finally {
      setBusy("");
    }
  }

  function handleEvidencePaste(event: React.ClipboardEvent<HTMLElement>) {
    const pastedFiles = Array.from(event.clipboardData.files || []);
    const files = pastedFiles.length
      ? pastedFiles
      : Array.from(event.clipboardData.items || [])
        .filter((item) => item.kind === "file")
        .map((item) => item.getAsFile())
        .filter((file): file is File => Boolean(file));
    if (!files.length) return;
    event.preventDefault();
    if (busy === "evidence") {
      setMessage("当前凭证仍在上传，请稍候再粘贴。");
      return;
    }
    void handleEvidenceUpload(files);
  }

  function resetReport() {
    setActiveDraftId("");
    setOrderNumber("");
    setSyncedOrder(null);
    setCustomer(blankCustomer);
    setWarehouseId("");
    setNotificationTeamId(notificationTeams?.defaultTeamId || currentUser.notificationTeamId || "__global__");
    setItems([]);
    setPrimaryReason("");
    setSecondaryReason("");
    setNeedsReissue(false);
    setReissueItems([]);
    setEvidence([]);
    setOperatorRemark("");
    setAdditionalLiability(0);
    setCustomerRecovery(0);
    setAdjustmentReason("");
  }

  async function handleSaveDraft() {
    const normalizedOrderNumber = (syncedOrder?.orderNumber || orderNumber).trim();
    if (!normalizedOrderNumber) return setError("请至少填写平台后台订单号后再暂存草稿。");
    const selectedPrimaryReason = primaryReasonSelectRef.current?.value || primaryReason;
    const selectedSecondaryReason = secondaryReasonSelectRef.current?.value || secondaryReason;
    setBusy("draft");
    setError("");
    try {
      const result = await saveAfterSalesDraft({
        id: activeDraftId || undefined,
        orderNumber: normalizedOrderNumber,
        order: syncedOrder,
        customer,
        warehouseId,
        warehouseName: (syncedOrder?.warehouseOptions || []).find((item) => item.id === warehouseId)?.name || syncedOrder?.warehouseName || "",
        notificationTeamId,
        originalItems: items,
        reissueItems,
        primaryReason: selectedPrimaryReason,
        primaryReasonCode: reasonCode(primaryReasonOptions, selectedPrimaryReason),
        secondaryReason: selectedSecondaryReason,
        secondaryReasonCode: reasonCode(secondaryReasonOptions, selectedSecondaryReason),
        needsReissue: selectedSecondaryReason === "补发且留错品" || needsReissue,
        evidenceIds: evidence.map((item) => item.id),
        operatorRemark,
        additionalLiabilityCny: additionalLiability,
        customerRecoveryCny: customerRecovery,
        adjustmentReason,
      });
      setActiveDraftId(result.draft.id);
      setDrafts((current) => [result.draft, ...current.filter((draft) => draft.id !== result.draft.id)]);
      setMessage(`草稿 ${result.draft.id} 已保存，不会通知仓库。`);
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : "保存售后草稿失败。");
    } finally {
      setBusy("");
    }
  }

  function continueDraft(draft: AfterSalesDraft) {
    setActiveDraftId(draft.id);
    setOrderNumber(draft.orderNumber || draft.order?.orderNumber || "");
    setSyncedOrder(draft.order || null);
    setCustomer({ ...blankCustomer, ...(draft.customer || {}) });
    setWarehouseId(draft.warehouseId || draft.order?.warehouseId || "");
    setNotificationTeamId(draft.notificationTeamId || notificationTeams?.defaultTeamId || currentUser.notificationTeamId || "__global__");
    setItems((draft.originalItems || []).map((item) => ({ ...item })));
    setPrimaryReason(draft.primaryReason || "");
    setSecondaryReason(draft.secondaryReason || "");
    setNeedsReissue(Boolean(draft.needsReissue));
    setReissueItems((draft.reissueItems || []).map((item) => ({ ...item })));
    setEvidence(draft.evidence || []);
    setOperatorRemark(draft.operatorRemark || "");
    setAdditionalLiability(Number(draft.additionalLiabilityCny || 0));
    setCustomerRecovery(Number(draft.customerRecoveryCny || 0));
    setAdjustmentReason(draft.adjustmentReason || "");
    setError("");
    setMessage(`已载入草稿 ${draft.id}，确认处理方案后可提交给仓库。`);
    setTab("report");
  }

  async function handleDeleteDraft(draft: AfterSalesDraft) {
    if (!window.confirm(`确认删除订单 ${draft.orderNumber || "未填写订单号"} 的售后草稿？`)) return;
    setBusy(`delete-draft:${draft.id}`);
    setError("");
    try {
      await deleteAfterSalesDraft(draft.id);
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
      if (activeDraftId === draft.id) resetReport();
      setMessage("售后草稿已删除。");
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : "删除售后草稿失败。");
    } finally {
      setBusy("");
    }
  }

  async function handleSubmit() {
    if (!syncedOrder) return setError("请先同步原订单。");
    const selectedPrimaryReason = primaryReasonSelectRef.current?.value || primaryReason;
    const selectedSecondaryReason = secondaryReasonSelectRef.current?.value || secondaryReason;
    if (!selectedPrimaryReason) return setError("请选择售后一级分类。");
    if (!selectedSecondaryReason) return setError("请选择售后二级分类。");
    if (!items.some((item) => item.affectedQty > 0)) return setError("请填写至少一个受影响商品数量。");
    if (!warehouseId) return setError("请选择负责处理该售后单的仓库。");
    if (feeWarning) return setError(feeWarning);
    if (missingCosts.length) return setError(`请补录商品成本：${missingCosts.join("、")}`);
    if (effectiveNeedsReissue && !reissueItems.some((item) => item.sku && item.quantity > 0)) return setError("请选择补发商品和数量。");
    if (effectiveNeedsReissue && !customer.recipientInfo.trim()) return setError("需要补发时，请填写完整收件信息（收件人、电话和详细地址）。");
    if ((additionalLiability > 0 || customerRecovery > 0) && !adjustmentReason.trim()) return setError("有额外承担或客户补回金额时，请填写调整说明。");
    if (!evidence.some(isImageAttachment)) {
      setError("提交前请至少上传一张图片凭证，视频和 PDF 只能作为补充。");
      evidenceRef.current?.focus();
      evidenceRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setBusy("submit");
    setError("");
    try {
      const result = await createAfterSalesTicket({
        draftId: activeDraftId || undefined,
        order: syncedOrder,
        customer,
        warehouseId,
        warehouseName: (syncedOrder.warehouseOptions || []).find((item) => item.id === warehouseId)?.name || syncedOrder.warehouseName || "",
        notificationTeamId,
        originalItems: items,
        reissueItems: effectiveNeedsReissue ? reissueItems.map((item) => ({ ...item, sku: item.sku.replace(/^待填写-\d+$/, "") })) : [],
        primaryReason: selectedPrimaryReason,
        primaryReasonCode: reasonCode(primaryReasonOptions, selectedPrimaryReason),
        secondaryReason: selectedSecondaryReason,
        secondaryReasonCode: reasonCode(secondaryReasonOptions, selectedSecondaryReason),
        needsReissue: effectiveNeedsReissue,
        evidenceIds: evidence.map((item) => item.id),
        operatorRemark,
        additionalLiabilityCny: additionalLiability,
        customerRecoveryCny: customerRecovery,
        adjustmentReason,
      });
      setMessage(notificationMessage(`售后单 ${result.ticket.id} 已提交，等待仓库接单`, result.notification));
      resetReport();
      void loadDrafts();
      clearAfterSalesCache(ownerKey);
      setTab("mine");
      await refresh({ mine: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "提交售后单失败。");
    } finally {
      setBusy("");
    }
  }

  async function openTicket(ticket: Pick<AfterSalesTicket, "id">) {
    setBusy(`detail:${ticket.id}`);
    setError("");
    try {
      const result = await fetchAfterSalesTicket(ticket.id);
      setSelectedTicket(result.ticket);
      setWarehouseRemark(result.ticket.warehouseRemark || "");
      setCorrectionPrimaryReason(result.ticket.primaryReason || "");
      setCorrectionSecondaryReason(result.ticket.secondaryReason || "");
      setCorrectionNote("");
      setCorrectionProof([]);
      setLabelUploads([]);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : "读取售后详情失败。");
    } finally {
      setBusy("");
    }
  }

  async function copyText(value: string, label: string) {
    if (!value) return setError(`${label}暂未维护。`);
    await navigator.clipboard.writeText(value);
    setMessage(`${label}已复制。`);
  }

  async function handleLabelUpload(files: FileList | null) {
    const selected = Array.from(files || []);
    if (!selected.length) return;
    setBusy("label");
    setError("");
    try {
      const uploads: AfterSalesAttachment[] = [];
      for (const file of selected.slice(0, 4)) {
        validateAfterSalesFile(file, "label");
        uploads.push((await uploadAfterSalesFile(file, "label")).upload);
      }
      setLabelUploads((current) => [...current, ...uploads]);
      if (!selectedTicket) throw new Error("请先打开需要上传面单的售后单。");
      const result = await attachAfterSalesLabels(selectedTicket.id, {
        labelUploadIds: uploads.map((upload) => upload.id),
        note: warehouseRemark,
      });
      setSelectedTicket(result.ticket);
      setLabelUploads([]);
      setMessage(notificationMessage(`已上传并归档 ${uploads.length} 张补发面单`, result.notification));
      clearAfterSalesCache(ownerKey);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "上传面单失败。");
    } finally {
      setBusy("");
    }
  }

  async function warehouseAction(action: "accept" | "await_reshipment" | "shipped" | "complete" | "reject" | "cancel" | "reopen" | "activate") {
    if (!selectedTicket) return;
    if (action === "activate" && !window.confirm(`确认激活售后单 ${selectedTicket.id}？\n\n系统会恢复到作废前的处理状态，并通知对应处理方继续跟进。`)) return;
    setBusy(action);
    setError("");
    const actionNote = action === "activate" ? warehouseRemark.trim() || "管理员恢复误作废售后单。" : warehouseRemark;
    try {
      const result = await updateAfterSalesWarehouse(selectedTicket.id, {
        action,
        warehouseRemark,
        rejectionReason: action === "reject" ? warehouseRemark : undefined,
        note: actionNote,
        labelUploadIds: labelUploads.map((upload) => upload.id),
      });
      setSelectedTicket(result.ticket);
      setLabelUploads([]);
      setMessage(notificationMessage(`${result.ticket.id} 已更新为“${statusMeta[result.ticket.status]?.label || result.ticket.status}”`, result.notification));
      clearAfterSalesCache(ownerKey);
      await refresh({ status, keyword, mine: tab === "mine" });
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "更新售后单失败。");
    } finally {
      setBusy("");
    }
  }

  async function handleResubmit() {
    if (!selectedTicket) return;
    if (!correctionNote.trim()) return setError("请填写本次修改说明，方便仓库重新核查。");
    if (![...selectedTicket.evidence, ...correctionProof].some(isImageAttachment)) return setError("请先补充至少一张图片凭证。");
    setBusy("resubmit");
    setError("");
    try {
      const result = await resubmitAfterSalesTicket(selectedTicket.id, {
        primaryReason: correctionPrimaryReason,
        primaryReasonCode: reasonCode(primaryReasonOptions, correctionPrimaryReason),
        secondaryReason: correctionSecondaryReason,
        secondaryReasonCode: reasonCode(secondaryReasonOptions, correctionSecondaryReason),
        correctionNote,
        evidenceIds: correctionProof.map((file) => file.id),
        operatorRemark: selectedTicket.operatorRemark,
        originalItems: selectedTicket.originalItems,
        reissueItems: selectedTicket.reissueItems,
        needsReissue: selectedTicket.needsReissue,
        customer: selectedTicket.customer,
      });
      setSelectedTicket(result.ticket);
      setCorrectionNote("");
      setMessage(notificationMessage(`${result.ticket.id} 已修改并重新提交仓库`, result.notification));
      clearAfterSalesCache(ownerKey);
      await refresh({ status, keyword, mine: true });
    } catch (resubmitError) {
      setError(resubmitError instanceof Error ? resubmitError.message : "重新提交售后单失败。");
    } finally {
      setBusy("");
    }
  }

  async function handleReminder() {
    if (!selectedTicket) return;
    setBusy("remind");
    setError("");
    setMessage("");
    try {
      const result = await remindAfterSalesTicket(selectedTicket.id);
      setSelectedTicket(result.ticket);
      setReminderNow(Date.now());
      setMessage(notificationMessage(`已催办仓库处理售后单 ${result.ticket.id}`, result.notification));
      clearAfterSalesCache(ownerKey);
      await refresh({ status, keyword, mine: tab === "mine" });
    } catch (reminderError) {
      setError(reminderError instanceof Error ? reminderError.message : "催办仓库失败。");
    } finally {
      setBusy("");
    }
  }

  async function handleDownload(attachment: AfterSalesAttachment) {
    try {
      const blob = await downloadAfterSalesAttachment(attachment);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "下载附件失败。");
    }
  }

  function closeTicket() {
    setPreviewImage(null);
    setSelectedTicket(null);
  }

  function renderTicketList(myTickets = false) {
    return (
      <section className="after-sales-warehouse">
        {myTickets ? <div className="as-progress-intro"><BadgeCheck size={20} /><div><strong>我填报的售后进度</strong><span>仓库接单、补发和完结后会更新到这里；启用企业微信场景通知后，进度也会同步到运营群。</span></div></div> : null}
        <div className="as-warehouse-toolbar">
          <div className="as-filter-search"><Search size={17} /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索售后单号、原订单号、店铺别名" /></div>
          <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">全部状态</option>{Object.entries(statusMeta).map(([value, meta]) => <option value={value} key={value}>{meta.label}</option>)}</select>
          <button type="button" disabled={loading || refreshing} onClick={() => void refresh({ status, keyword, mine: myTickets })}><RefreshCw className={loading || refreshing ? "spinning" : ""} size={16} />{loading ? "读取中" : refreshing ? "刷新中" : "查询"}</button>
        </div>
        <div className="as-ticket-table">
          <div className="head"><span>售后单 / 原订单</span><span>问题与处理</span><span>处理仓库</span><span>补发</span><span>仓库承担</span><span>状态</span><span></span></div>
          {loading && !payload ? <div className="as-table-loading" role="status" aria-live="polite"><LoaderCircle className="spinning" size={24} /><div><strong>正在同步{myTickets ? "你的" : "仓库"}售后单</strong><span>{slowLoading ? "网络响应较慢，仍在读取；完成前不会显示为“没有售后单”。" : "已优先读取售后数据，请稍候…"}</span></div></div> : null}
          {!loading && !payload ? <div className="as-table-load-error"><AlertTriangle size={22} /><div><strong>售后单暂未加载成功</strong><span>这不代表没有售后单，请重新读取。</span></div><button type="button" onClick={() => void refresh(activeFiltersRef.current)}>重新读取</button></div> : null}
          {!loading && payload && !payload.tickets.length ? <div className="as-table-empty"><PackageCheck size={24} />{myTickets ? "你还没有填报符合当前筛选条件的售后单" : "当前筛选下没有售后单"}</div> : null}
          {(payload?.tickets || []).map((ticket) => (
            <button type="button" className="row" key={ticket.id} onClick={() => void openTicket(ticket)}>
              <span><strong>{ticket.id}</strong><small>{ticket.originalOrderNumber}</small><small>{ticket.shopAlias || ticket.platformShopName || "未配置店铺别名"}</small></span>
              <span><strong>{ticket.primaryReason}</strong><small>{ticket.secondaryReason}</small></span>
              <span><strong>{ticket.warehouseName || "待分配"}</strong><small>{ticket.responsibility.label}</small></span>
              <span><strong>{ticket.needsReissue ? `${ticket.reissueItems.reduce((sum, item) => sum + item.quantity, 0)} 件` : "无需补发"}</strong><small>{ticket.needsReissue ? `${ticket.reissueItems.length} 个 SKU` : "仅记录 / 赔付"}</small></span>
              <span><strong>{money(ticket.money.totalWarehouseLiabilityCny)}</strong></span>
              <span className={`as-status ${statusMeta[ticket.status]?.tone || "muted"}`}>{statusMeta[ticket.status]?.label || ticket.status}</span>
              <span>{busy === `detail:${ticket.id}` ? <LoaderCircle className="spinning" size={17} /> : "查看进度"}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  function renderDraftList() {
    return (
      <section className="as-draft-panel">
        <header>
          <div><span>DRAFT BOX</span><h2>售后草稿箱</h2><p>草稿仅自己可见，不会进入仓库队列，也不会触发企业微信通知。</p></div>
          <button type="button" disabled={draftsLoading} onClick={() => void loadDrafts()}><RefreshCw className={draftsLoading ? "spinning" : ""} size={16} />刷新</button>
        </header>
        {draftsLoading && !drafts.length ? <div className="as-table-loading"><LoaderCircle className="spinning" size={22} />正在读取草稿…</div> : null}
        {!draftsLoading && !drafts.length ? <div className="as-draft-empty"><FileText size={28} /><strong>目前没有售后草稿</strong><span>填报过程中点击“暂存草稿”，之后可从这里继续。</span><button type="button" onClick={() => setTab("report")}>去填报售后</button></div> : null}
        <div className="as-draft-list">
          {drafts.map((draft) => <article key={draft.id}>
            <div className="as-draft-main"><span>{draft.id}</span><strong>{draft.orderNumber || "未填写订单号"}</strong><small>{draft.order?.shopAlias || draft.order?.platformShopName || "订单尚未同步"}{draft.warehouseName ? ` · ${draft.warehouseName}` : ""}</small></div>
            <div><span>处理方案</span><strong>{draft.primaryReason || "待确定原因"}</strong><small>{draft.secondaryReason || "待确定处理方式"}</small></div>
            <div><span>暂存内容</span><strong>{draft.originalItems?.length || 0} 个原单 SKU · {draft.evidence?.length || 0} 个凭证</strong><small>{!draft.evidence?.some(isImageAttachment) && <b className="as-proof-needed">待补图片 · </b>}更新于 {dateTime(draft.updatedAt)}</small></div>
            <div className="as-draft-actions"><button type="button" className="primary" onClick={() => continueDraft(draft)}>继续编辑</button><button type="button" className="danger" disabled={busy === `delete-draft:${draft.id}`} onClick={() => void handleDeleteDraft(draft)}>{busy === `delete-draft:${draft.id}` ? <LoaderCircle className="spinning" size={15} /> : <Trash2 size={15} />}删除</button></div>
          </article>)}
        </div>
      </section>
    );
  }

  const selectedReminderMinutes = selectedTicket ? reminderRemainingMinutes(selectedTicket.timeline, reminderNow) : 0;
  const canRemindSelected = Boolean(
    selectedTicket
    && (canReport || canAdmin)
    && (canAdmin || selectedTicket.createdById === currentUser.id)
    && ["pending_warehouse", "processing", "awaiting_reshipment", "shipped"].includes(selectedTicket.status),
  );

  return (
    <div className="after-sales-page">
      {!embedded ? <section className="after-sales-hero">
        <div>
          <p className="eyebrow">AFTER-SALES COMMAND CENTER</p>
          <h2>售后协同中心</h2>
          <span>原单同步、责任判定、金额核算与仓库补发，一张工单走完全流程。</span>
        </div>
        <div className="after-sales-hero-badge"><ShieldCheck size={22} /><span><strong>规则自动判责</strong><small>成本快照全程可追溯</small></span></div>
      </section> : null}

      {tab !== "returns" && tab !== "drafts" ? <section className="after-sales-kpis">
        <article><span>{tab === "mine" ? "我的待接单" : "待仓库接单"}</span><strong>{payload ? payload.summary.pendingWarehouse : "—"}</strong><small>{payload ? "需要仓库确认处理" : "数据读取中，不展示为 0"}</small></article>
        <article><span>处理中</span><strong>{payload ? payload.summary.processing : "—"}</strong><small>{payload ? "含待补发工单" : "数据读取中，不展示为 0"}</small></article>
        <article><span>待补发</span><strong>{payload ? payload.summary.awaitingReshipment : "—"}</strong><small>{payload ? "等待面单与发出" : "数据读取中，不展示为 0"}</small></article>
        <article className="liability"><span>待核销仓库承担</span><strong>{payload ? money(payload.summary.warehouseLiabilityCny) : "—"}</strong><small>{payload ? `已核销 ${money(payload.summary.writtenOffCny)}；核销后余额自动减少` : "数据读取中，不展示为 0"}</small></article>
      </section> : null}

      <div className="after-sales-tabs" role="tablist">
        {canReport ? <button className={tab === "report" ? "active" : ""} onClick={() => setTab("report")}><Clipboard size={17} />运营填报</button> : null}
        {canReport ? <button className={tab === "drafts" ? "active" : ""} onClick={() => setTab("drafts")}><FileText size={17} />草稿箱 <span>{draftsLoading ? "…" : drafts.length}</span></button> : null}
        {canReport ? <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}><BadgeCheck size={17} />我的售后 {tab === "mine" ? <span>{payload ? payload.summary.open : "…"}</span> : null}</button> : null}
        {canWarehouse ? <button className={tab === "warehouse" ? "active" : ""} onClick={() => setTab("warehouse")}><Truck size={17} />仓库处理 <span>{payload ? payload.summary.pendingWarehouse : "…"}</span></button> : null}
        {canReturnQuery ? <button className={tab === "returns" ? "active" : ""} onClick={() => setTab("returns")}><PackageSearch size={17} />退货查询</button> : null}
        <div className="as-data-freshness" role="status" aria-live="polite">
          {tab === "returns" ? <><ShieldCheck size={14} />仅在查询时直连 WMS，不保存结果</> : tab === "drafts" ? <><ShieldCheck size={14} />草稿仅本人可见，不通知仓库</> : refreshing ? <><RefreshCw className="spinning" size={14} />正在后台更新，当前列表可继续使用</> : lastLoadedAt ? <><BadgeCheck size={14} />数据更新于 {new Date(lastLoadedAt).toLocaleTimeString("zh-CN", { hour12: false })}</> : <><LoaderCircle className="spinning" size={14} />正在首次读取</>}
        </div>
      </div>

      {tab !== "returns" && error ? <div className="as-notice error"><AlertTriangle size={17} />{error}<button onClick={() => setError("")}><X size={15} /></button></div> : null}
      {tab !== "returns" && message ? <div className="as-notice success"><Check size={17} />{message}<button onClick={() => setMessage("")}><X size={15} /></button></div> : null}

      {importOpen && canReport && <AfterSalesImport key={ownerKey} teamId={currentUser.notificationTeamId || notificationTeams?.defaultTeamId || "__global__"}
        onClose={() => setImportOpen(false)}
        onChanged={() => { clearAfterSalesCache(ownerKey); void loadDrafts(); void refresh(activeFiltersRef.current); }} />}

      {tab === "report" && canReport ? (
        <div className="after-sales-report-layout">
          <main className="after-sales-form-flow" onPaste={handleEvidencePaste}>
            {activeDraftId ? <div className="as-editing-draft"><FileText size={18} /><div><strong>正在编辑草稿 {activeDraftId}</strong><span>继续暂存不会通知仓库；点击“提交给仓库”后才会正式进入处理队列。</span></div></div> : null}
            <section className="as-step-card">
              <div className="as-step-heading"><span>01</span><div><p>同步原单</p><h2>输入平台后台订单号</h2></div>
                <button type="button" className="as-import-open" disabled={Boolean(busy)} onClick={() => setImportOpen(true)}><Upload size={16} />批量导入</button>
              </div>
              <div className="as-order-search">
                <input value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void handleSyncOrder()} placeholder="例如：576239876543210987" />
                <button type="button" onClick={() => void handleSyncOrder()} disabled={busy === "sync"}>{busy === "sync" ? <LoaderCircle className="spinning" size={18} /> : <RefreshCw size={18} />}{busy === "sync" ? "正在查询订单" : "同步原订单"}</button>
              </div>
              <p className="as-helper">严格按平台后台订单号精确匹配；妙手优先，妙手未绑定或无记录时，仅在当前账号授权的仓库 WMS 中补查。</p>

              {syncedOrder ? (
                <div className="as-synced-order">
                  <header><div><span>{syncedOrder.platform || "平台订单"} · {syncedOrder.site}</span><strong>{syncedOrder.orderNumber}</strong></div><div><span>店铺 / WMS来源</span><strong>{syncedOrder.shopAlias || "未配置"}</strong></div><div><span>下单时间</span><strong>{dateTime(syncedOrder.orderStartedAt)}</strong></div></header>
                  {syncedOrder.existingTickets.length ? <div className="as-duplicate-warning"><AlertTriangle size={16} />该原订单已有 {syncedOrder.existingTickets.length} 张售后单，请确认不是重复填报。</div> : null}
                  <div className="as-routing-grid">
                    <label><span>处理仓库</span><select value={warehouseId} disabled={warehouseFee?.status === "confirmed" && warehouseFee.warehouseId === warehouseId && responsibility.party === "warehouse"} onChange={(event) => setWarehouseId(event.target.value)}><option value="">请选择处理仓库</option>{(syncedOrder.warehouseOptions || []).map((warehouse) => <option value={warehouse.id} key={warehouse.id}>{warehouse.name} · {warehouse.country}</option>)}</select><small>{syncedOrder.warehouseOptions?.length === 1 ? "已按订单国家自动匹配" : "请确认实际负责补发或处理的仓库"}</small></label>
                    <label><span>处理进度通知到</span><select value={notificationTeamId} onChange={(event) => setNotificationTeamId(event.target.value)}><option value="__global__">{notificationTeams?.fallbackLabel || "全局运营群（兜底）"}</option>{(notificationTeams?.teams || []).map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select><small>默认取你的项目团队；本次选择会随售后单冻结。</small></label>
                    <label className="as-recipient-field"><span>完整收件信息</span><textarea value={customer.recipientInfo} onChange={(event) => setCustomer((current) => ({ ...current, recipientInfo: event.target.value }))} placeholder={'请完整填写并核对：\n收件人：张三\n电话：0812xxxxxx\n地址：国家 / 省市区 / 街道门牌号\n邮编：如有请填写'} /><small>无需拆分填写。仓库端会整段显示，并可一键复制。</small></label>
                  </div>
                  <div className="as-item-table">
                    <div className="head"><span>原单商品</span><span>下单数量</span><span>受影响数量</span><span>直营成本 / 件</span><span>补发</span></div>
                    {items.map((item) => (
                      <div className="row" key={item.sku}>
                        <div className="product">{item.imageUrl ? <img src={resolveApiUrl(item.imageUrl)} alt="" /> : <span><PackageCheck size={20} /></span>}<div><strong>{item.sku}</strong><small>{item.productName}</small></div></div>
                        <strong>{item.orderedQty}</strong>
                        <input type="number" min="0" max={item.orderedQty} value={item.affectedQty} onChange={(event) => updateItem(item.sku, { affectedQty: Math.min(item.orderedQty, Math.max(0, Number(event.target.value))) })} />
                        <label className={item.unitCostCny <= 0 ? "cost-missing" : ""}><input type="number" min="0" step="0.01" value={item.unitCostCny || ""} placeholder="补录成本" onChange={(event) => updateItem(item.sku, { unitCostCny: Math.max(0, Number(event.target.value)), costMissing: false, costSource: "运营人工成本" })} /><small>{item.costSource}</small></label>
                        <button type="button" className={reissueItems.some((candidate) => candidate.sku === item.sku) ? "selected" : ""} onClick={() => toggleReissue(item)}>{reissueItems.some((candidate) => candidate.sku === item.sku) ? <Check size={15} /> : <Plus size={15} />}</button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            <section className="as-step-card">
              <div className="as-step-heading"><span>02</span><div><p>原因与凭证</p><h2>系统自动判断责任归属</h2></div></div>
              <div className="as-reason-grid">
                <label><span>售后一级分类</span><select ref={primaryReasonSelectRef} value={primaryReason} onChange={(event) => { setPrimaryReason(event.target.value); setError(""); }}><option value="">请选择问题原因</option>{primaryReasonOptions.map((reason) => <option key={reason.code} value={reason.label}>{reason.label}</option>)}</select></label>
                <label><span>售后二级分类</span><select ref={secondaryReasonSelectRef} value={secondaryReason} onChange={(event) => { setSecondaryReason(event.target.value); setError(""); }}><option value="">请选择处理方式</option>{secondaryReasonOptions.map((reason) => <option key={reason.code} value={reason.label}>{reason.label}</option>)}</select></label>
              </div>
              <div className={`as-responsibility ${responsibility.party}`}><ShieldCheck size={20} /><div><span>自动责任归属</span><strong>{responsibility.label}</strong><small>{responsibility.explanation}</small></div></div>
              <div className="as-evidence-zone">
                <label ref={evidenceRef} tabIndex={-1}><Upload size={22} />
                  <strong><b className="as-proof-needed">* </b>{busy === "evidence" ? "正在上传…" : evidence.some(isImageAttachment) ? "已有图片凭证，点击补充" : "请上传至少一张图片凭证"}</strong>
                  <span>点击选择或 Ctrl+V 粘贴。图片 / PDF ≤ 8 MB，视频 ≤ 50 MB，每次最多 8 个。视频和 PDF 仅作补充。</span>
                  <input type="file" disabled={Boolean(busy)} aria-label="上传图片凭证或补充附件" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,video/mp4,video/quicktime,video/webm,.mov" multiple hidden onChange={(event) => { void handleEvidenceUpload(event.target.files); event.currentTarget.value = ""; }} />
                </label>
                <AttachmentList attachments={evidence} onDownload={handleDownload} onPreview={setPreviewImage} onError={setError} />
              </div>
              <label className="as-textarea"><span>运营备注</span><textarea value={operatorRemark} onChange={(event) => setOperatorRemark(event.target.value)} placeholder="说明客户反馈、沟通结果、退款情况及需要仓库注意的事项。" /></label>
            </section>

            <section className="as-step-card">
              <div className="as-step-heading"><span>03</span><div><p>补发与结算</p><h2>确认仓库动作和承担金额</h2></div></div>
              <label className="as-switch-row"><input type="checkbox" checked={effectiveNeedsReissue} disabled={secondaryReason === "补发且留错品"} onChange={(event) => setNeedsReissue(event.target.checked)} /><span><strong>需要仓库补发</strong><small>开启后必须维护补发商品与数量，并由仓库上传面单。</small></span></label>
              {effectiveNeedsReissue ? (
                <div className="as-reissue-editor">
                  <header>
                    <div><strong>补发商品清单</strong><small>优先从产品库选择，自动带入产品名称、图片与直营成本。</small></div>
                    <span><button type="button" className="primary" onClick={openProductPicker}><Search size={15} />从产品库选择</button><button type="button" onClick={addManualReissueItem}><Plus size={15} />手工补录</button></span>
                  </header>
                  {reissueItems.length ? reissueItems.map((item, index) => (
                    <div className="as-reissue-row" key={`${item.sku}-${index}`}>
                      {item.imageUrl ? <img src={resolveApiUrl(item.imageUrl)} alt="" /> : <span className="as-reissue-image-empty"><ImageOff size={18} /></span>}
                      <label><span>SKU</span><input value={item.sku.replace(/^待填写-\d+$/, "")} placeholder="SKU" onChange={(event) => setReissueItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, sku: event.target.value } : row))} /></label>
                      <label><span>产品名称</span><input value={item.productName} placeholder="产品名称" onChange={(event) => setReissueItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, productName: event.target.value } : row))} /></label>
                      <label><span>直营成本 / 件</span><input type="number" min="0" step="0.01" value={item.unitCostCny || ""} placeholder="待维护" onChange={(event) => setReissueItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, unitCostCny: Math.max(0, Number(event.target.value)), costMissing: Number(event.target.value) <= 0, costSource: "运营人工维护" } : row))} /><small>{item.costSource}</small></label>
                      <label><span>补发数量</span>
                      <input type="number" min="1" value={item.quantity} onChange={(event) => setReissueItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: Math.max(1, Number(event.target.value)) } : row))} />
                      </label>
                      <button type="button" onClick={() => setReissueItems((current) => current.filter((_, rowIndex) => rowIndex !== index))}><X size={16} /></button>
                    </div>
                  )) : <div className="as-empty-inline">可在原单商品右侧点击“+”，或从产品库搜索选择补发商品。</div>}
                </div>
              ) : null}
              <div className="as-adjustment-grid">
                <label><span>额外承担（元）</span><input type="number" min="0" step="0.01" value={additionalLiability || ""} placeholder="如平台赔付、补发运费" onChange={(event) => setAdditionalLiability(Math.max(0, Number(event.target.value)))} /></label>
                <label><span>客户补回（元）</span><input type="number" min="0" step="0.01" value={customerRecovery || ""} placeholder="如客户补差价" onChange={(event) => setCustomerRecovery(Math.max(0, Number(event.target.value)))} /></label>
                <label className="wide"><span>金额调整说明</span><input value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} placeholder="填写额外承担或客户补回时必填" /></label>
              </div>
            </section>
          </main>

          <aside className="as-settlement-card">
            <div className="as-settlement-head"><span>责任结算预览</span><BadgeCheck size={21} /></div>
            <div className="as-settlement-responsibility"><small>默认责任方</small><strong>{responsibility.label}</strong></div>
            <dl><div><dt>受影响产品成本</dt><dd>{money(affectedCost)}</dd></div><div><dt>{warehouseFee ? "仓库操作费" : "打包费减免"}</dt><dd>{feeWarning ? "待核实" : money(packagingFee)}</dd></div><div><dt>额外承担</dt><dd>{money(additionalLiability)}</dd></div><div className="minus"><dt>客户补回</dt><dd>- {money(customerRecovery)}</dd></div></dl>
            <div className="as-settlement-total"><span>仓库需承担</span><strong>{feeWarning ? "待核实" : money(liabilityTotal)}</strong><small>创建后冻结本次成本与规则快照</small></div>
            {feeWarning ? <div className="as-cost-warning"><AlertTriangle size={16} />{feeWarning}，可暂存草稿。</div>
             : warehouseFee?.status === "confirmed" ? <p>实收操作费按仓库出库单 {warehouseFee.orderNo} 核对。</p> : null}
            {missingCosts.length ? <div className="as-cost-warning"><AlertTriangle size={16} />缺少成本：{missingCosts.join("、")}</div> : null}
            <div className="as-submit-actions"><button type="button" className="as-save-draft" disabled={Boolean(busy)} onClick={() => void handleSaveDraft()}>{busy === "draft" ? <LoaderCircle className="spinning" size={18} /> : <FileText size={18} />}{busy === "draft" ? "正在保存" : activeDraftId ? "更新草稿" : "暂存草稿"}</button><button type="button" className="as-submit" disabled={Boolean(busy) || !syncedOrder || Boolean(feeWarning)} onClick={() => void handleSubmit()}>{busy === "submit" ? <LoaderCircle className="spinning" size={18} /> : <Send size={18} />}{busy === "submit" ? "正在提交" : "提交给仓库"}</button></div>
            <p>草稿不会通知仓库；正式提交后才进入仓库处理队列。系统会提示同一订单已有的售后单，避免重复计责。</p>
          </aside>
        </div>
      ) : null}

      {tab === "mine" && canReport ? renderTicketList(true) : null}
      {tab === "drafts" && canReport ? renderDraftList() : null}
      {tab === "warehouse" && canWarehouse ? renderTicketList(false) : null}
      {tab === "returns" && canReturnQuery ? <WarehouseReturnQuery currentUser={currentUser} /> : null}

      {productPickerOpen ? (
        <div className="as-product-picker-backdrop" onMouseDown={(event) => event.currentTarget === event.target && setProductPickerOpen(false)}>
          <section className="as-product-picker" role="dialog" aria-modal="true" aria-label="从产品库选择补发商品">
            <header><div><p className="eyebrow">PRODUCT PICKER</p><h2>从产品库选择补发商品</h2><span>已按原订单国家优先匹配直营成本；产品库无成本时仍可回到清单手工维护。</span></div><button type="button" onClick={() => setProductPickerOpen(false)} aria-label="关闭产品选择"><X size={19} /></button></header>
            <form className="as-product-picker-search" onSubmit={(event) => { event.preventDefault(); void loadProductOptions(); }}><Search size={18} /><input autoFocus value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="搜索 SKU、产品名称、品牌或分类" /><button type="submit" disabled={productLoading}>{productLoading ? <LoaderCircle className="spinning" size={17} /> : null}搜索</button></form>
            <div className="as-product-picker-results">
              {productLoading ? <div className="as-empty-inline"><LoaderCircle className="spinning" size={18} />正在读取产品库…</div> : null}
              {!productLoading && !productOptions.length ? <div className="as-empty-inline">没有匹配的产品，请更换关键词或使用手工补录。</div> : null}
              {!productLoading ? productOptions.map((product) => {
                const selected = reissueItems.find((item) => item.sku === product.sku);
                return <article key={product.sku}>
                  {product.imageUrl ? <img src={resolveApiUrl(product.imageUrl)} alt="" /> : <span className="as-reissue-image-empty"><ImageOff size={22} /></span>}
                  <div><strong>{product.productName || product.sku}</strong><span>{product.sku}{product.brand ? ` · ${product.brand}` : ""}</span><small className={product.costMissing ? "missing" : ""}>{product.costMissing ? "直营成本待维护" : `直营成本 ¥${product.unitCostCny.toFixed(2)} / 件`} · {product.costSource}</small></div>
                  <button type="button" onClick={() => chooseReissueProduct(product)}>{selected ? `已选 ${selected.quantity} 件，继续添加` : "加入补发清单"}</button>
                </article>;
              }) : null}
            </div>
            <footer><span>已选择 {reissueItems.length} 个 SKU</span><button type="button" className="primary" onClick={() => setProductPickerOpen(false)}>完成选择</button></footer>
          </section>
        </div>
      ) : null}

      {selectedTicket ? (
        <div className="as-drawer-backdrop" onMouseDown={(event) => event.currentTarget === event.target && closeTicket()}>
          <aside className="as-ticket-drawer" aria-label={`售后单 ${selectedTicket.id} 详情`}>
            <header><div><p className="eyebrow">AFTER-SALES TICKET</p><h2>{selectedTicket.id}</h2><span>原订单 {selectedTicket.originalOrderNumber}</span></div><button type="button" onClick={closeTicket} aria-label="关闭售后详情"><X size={19} /></button></header>
            <div className="as-drawer-scroll">
              <section className="as-ticket-summary"><span className={`as-status ${statusMeta[selectedTicket.status]?.tone || "muted"}`}>{statusMeta[selectedTicket.status]?.label || selectedTicket.status}</span><div><small>处理仓库</small><strong>{selectedTicket.warehouseName || "待分配"}</strong></div><div><small>责任归属</small><strong>{selectedTicket.responsibility.label}</strong></div><div><small>仓库承担</small><strong>{money(selectedTicket.money.totalWarehouseLiabilityCny)}</strong></div><div><small>进度通知群</small><strong>{selectedTicket.notificationRoute?.teamName || "全局运营群"}</strong></div></section>
              <section className="as-drawer-section"><header><div><small>{selectedTicket.wrongItems?.length ? "应发商品 · 仅作原单核对" : "售后产品"}</small><strong>{selectedTicket.originalItems.reduce((sum, item) => sum + item.affectedQty, 0)} 件受影响</strong></div><span className="as-preview-hint"><ZoomIn size={13} />点击缩略图可放大</span></header><div className="as-drawer-items as-drawer-product-items">{selectedTicket.originalItems.filter((item) => item.affectedQty > 0).map((item) => <div key={item.sku}><ProductThumbnail imageUrl={item.imageUrl} title={item.productName || item.sku} description={`${item.sku} · 受影响 ${item.affectedQty} 件`} onPreview={setPreviewImage} /><span className="as-drawer-item-copy"><span>{item.sku}</span><strong>{item.productName}</strong><small>原单数量：{item.orderedQty}</small></span><b>× {item.affectedQty}</b></div>)}</div></section>
              <section className="as-drawer-section"><header><div><small>完整收件信息</small><strong>仓库可整段复制</strong></div><button type="button" onClick={() => void copyText(customerText(selectedTicket.customer), "收件信息")}><Copy size={15} />复制收件信息</button></header><pre>{customerText(selectedTicket.customer) || "运营暂未维护收件人、电话和详细地址。"}</pre></section>
              <section className="as-drawer-section"><header><div><small>补发清单</small><strong>{selectedTicket.needsReissue ? `${selectedTicket.reissueItems.length} 个 SKU` : "无需补发"}</strong></div>{selectedTicket.needsReissue ? <button type="button" onClick={() => void copyText(reissueText(selectedTicket.reissueItems), "补发产品信息")}><Copy size={15} />复制补发清单</button> : null}</header>{selectedTicket.needsReissue ? <div className="as-drawer-items as-drawer-product-items">{selectedTicket.reissueItems.map((item) => <div key={item.sku}><ProductThumbnail imageUrl={item.imageUrl} title={item.productName || item.sku} description={`${item.sku} · 补发 ${item.quantity} 件`} onPreview={setPreviewImage} /><span className="as-drawer-item-copy"><span>{item.sku}</span><strong>{item.productName}</strong></span><b>× {item.quantity}</b></div>)}</div> : <div className="as-empty-inline">该售后单无需仓库补发。</div>}</section>
              {selectedTicket.operationFee?.status === "confirmed" && <section className="as-drawer-section">
                <header><div><small>{selectedTicket.silentBackfill ? "历史补录 · 仅追责" : "仓库出库明细"}</small><strong>实收操作费 {money(selectedTicket.operationFee.amountCny ?? 0)}</strong></div></header>
                <p>仓库单号 {selectedTicket.operationFee.orderNo} · 按出库单计一次</p>
                {selectedTicket.wrongItems?.map(item => <p key={item.sku}>错发商品　{item.sku} · {item.productName}　{money(item.unitCostCny)} × {item.affectedQty} 件</p>)}
              </section>}
              <section className="as-drawer-section"><header><div><small>问题说明</small><strong>{selectedTicket.primaryReason} / {selectedTicket.secondaryReason}</strong></div></header><p>{selectedTicket.operatorRemark || "运营未填写补充备注。"}</p><AttachmentList attachments={selectedTicket.evidence || []} onDownload={handleDownload} onPreview={setPreviewImage} onError={setError} /></section>
              {selectedTicket.status === "rejected" ? <section className="as-drawer-section as-rejection-card"><header><div><small>仓库驳回原因</small><strong>请运营核实并修正后重新提交</strong></div></header><p>{selectedTicket.rejectionReason || selectedTicket.warehouseRemark || "仓库未填写驳回原因。"}</p></section> : null}
              {selectedTicket.status === "rejected" && canReport && (canAdmin || selectedTicket.createdById === currentUser.id) ? <section className="as-drawer-section as-correction-form"><header><div><small>运营修改</small><strong>修正分类并重新提交</strong></div></header><div className="as-reason-grid"><label><span>售后一级分类</span><select value={correctionPrimaryReason} onChange={(event) => setCorrectionPrimaryReason(event.target.value)}>{primaryReasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label><label><span>售后二级分类</span><select value={correctionSecondaryReason} disabled={selectedTicket.silentBackfill} onChange={(event) => setCorrectionSecondaryReason(event.target.value)}>{(selectedTicket.silentBackfill ? [selectedTicket.secondaryReason] : secondaryReasons).map((reason) => <option key={reason}>{reason}</option>)}</select></label></div>
                <label><span>图片凭证 *　{selectedTicket.evidence.some(isImageAttachment) ? "沿用原单图片，可补充" : "请至少补充一张图片"}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={Boolean(busy)}
                    onChange={(e) => { void handleEvidenceUpload(e.target.files, true); e.currentTarget.value = ""; }} />
                </label>
                {correctionProof.length > 0 && <AttachmentList attachments={correctionProof} onDownload={handleDownload} onPreview={setPreviewImage} onError={setError} />}
                {error && <p className="as-proof-needed" role="alert">{error}</p>}
                <label className="as-textarea"><span>修改说明 *</span><textarea value={correctionNote} onChange={(event) => setCorrectionNote(event.target.value)} placeholder="说明已核实的事实和本次修改内容，仓库会重新收到通知。" /></label><button className="as-resubmit-button" type="button" disabled={Boolean(busy)} onClick={() => void handleResubmit()}>{busy === "resubmit" ? <LoaderCircle className="spinning" size={17} /> : <Send size={17} />}修改后重新提交</button></section> : null}
              {selectedTicket.needsReissue ? <section className="as-drawer-section"><header><div><small>补发面单</small><strong>{canWarehouse ? "上传后立即归档并通知运营" : "仓库上传后可在此查看"}</strong></div><span className="as-preview-hint"><ZoomIn size={13} />图片可放大</span></header>{canWarehouse ? <label className="as-label-upload"><Upload size={18} /><span>{busy === "label" ? "正在上传并通知…" : "选择图片或 PDF 面单"}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf" multiple hidden onChange={(event) => void handleLabelUpload(event.target.files)} /></label> : null}<AttachmentList attachments={[...(selectedTicket.labelUploads || []), ...(canWarehouse ? labelUploads : [])]} onDownload={handleDownload} onPreview={setPreviewImage} onError={setError} /></section> : null}
              {canWarehouse ? <section className="as-drawer-section"><label className="as-textarea"><span>仓库处理备注</span><textarea value={warehouseRemark} onChange={(event) => setWarehouseRemark(event.target.value)} placeholder="填写核查结果、补发物流单号或完结说明。" /></label></section> : selectedTicket.warehouseRemark ? <section className="as-drawer-section"><header><div><small>仓库处理说明</small><strong>最近更新</strong></div></header><p>{selectedTicket.warehouseRemark}</p></section> : null}
              {selectedTicket.notifications?.length ? <section className="as-drawer-section as-notification-state"><header><div><small>企业微信通知</small><strong>最近一次：{selectedTicket.notifications.at(-1)?.status === "sent" ? "已发送" : selectedTicket.notifications.at(-1)?.status === "failed" ? "发送失败" : "未配置"}</strong></div></header><span>{selectedTicket.notifications.at(-1)?.routeLabel || "默认通知路由"}{selectedTicket.notifications.at(-1)?.fallback ? " · 已使用兜底群" : ""}{selectedTicket.notifications.at(-1)?.mentionedCount ? ` · 已提醒 ${selectedTicket.notifications.at(-1)?.mentionedCount} 人` : ""} · {dateTime(selectedTicket.notifications.at(-1)?.createdAt)}{selectedTicket.notifications.at(-1)?.message ? ` · ${selectedTicket.notifications.at(-1)?.message}` : ""}</span></section> : null}
              <section className="as-drawer-section as-timeline"><header><div><small>处理时间线</small><strong>共 {selectedTicket.timeline.length} 个节点</strong></div></header>{[...selectedTicket.timeline].reverse().map((item, index) => <div className="as-timeline-item" key={item.id}><i className={index === 0 ? "active" : ""} /><div><strong>{item.label}</strong><span>{item.actor} · {dateTime(item.createdAt)}</span>{item.note ? <p>{item.note}</p> : null}</div></div>)}</section>
            </div>
            {canWarehouse || canAdmin || canRemindSelected ? <footer>
              {canRemindSelected ? <button className="remind" onClick={() => void handleReminder()} disabled={Boolean(busy) || selectedReminderMinutes > 0} title={selectedReminderMinutes > 0 ? `为避免重复打扰，${selectedReminderMinutes} 分钟后可再次催办` : "向该仓库的企业微信群发送催办提醒"}>{busy === "remind" ? <LoaderCircle className="spinning" size={16} /> : <BellRing size={16} />}{busy === "remind" ? "正在催办" : selectedReminderMinutes > 0 ? `${selectedReminderMinutes} 分钟后可再催` : "催办仓库"}</button> : null}
              {selectedTicket.status === "pending_warehouse" ? <button className="primary" onClick={() => void warehouseAction("accept")} disabled={Boolean(busy)}>确认接单</button> : null}
              {["pending_warehouse", "processing", "awaiting_reshipment"].includes(selectedTicket.status) ? <button className="danger" onClick={() => void warehouseAction("reject")} disabled={Boolean(busy) || !warehouseRemark.trim()} title={!warehouseRemark.trim() ? "请先填写驳回原因" : "退回运营修改"}>驳回给运营</button> : null}
              {["pending_warehouse", "processing"].includes(selectedTicket.status) && selectedTicket.needsReissue ? <button className="primary" onClick={() => void warehouseAction("await_reshipment")} disabled={Boolean(busy)}>进入待补发</button> : null}
              {["processing", "awaiting_reshipment"].includes(selectedTicket.status) && selectedTicket.needsReissue ? <button className="primary" onClick={() => void warehouseAction("shipped")} disabled={Boolean(busy)}>标记补发已发出</button> : null}
              {selectedTicket.status === "processing" && !selectedTicket.needsReissue ? <button className="primary" onClick={() => void warehouseAction("complete")} disabled={Boolean(busy)}>确认完结</button> : null}
              {selectedTicket.status === "shipped" ? <button className="primary" onClick={() => void warehouseAction("complete")} disabled={Boolean(busy)}>确认售后完结</button> : null}
              {canAdmin && !["completed", "cancelled"].includes(selectedTicket.status) ? <button className="danger" onClick={() => void warehouseAction("cancel")} disabled={Boolean(busy)}>作废</button> : null}
              {canAdmin && selectedTicket.status === "cancelled" ? <button className="primary" onClick={() => void warehouseAction("activate")} disabled={Boolean(busy)}>{busy === "activate" ? "正在激活" : "激活售后单"}</button> : null}
              {canAdmin && selectedTicket.status === "completed" ? <button onClick={() => void warehouseAction("reopen")} disabled={Boolean(busy)}>重新打开</button> : null}
            </footer> : null}
          </aside>
        </div>
      ) : null}

      {previewImage ? (
        <div className="as-image-lightbox" role="dialog" aria-modal="true" aria-label="售后附件预览" onMouseDown={(event) => event.currentTarget === event.target && setPreviewImage(null)}>
          <figure>
            <button type="button" className="as-lightbox-close" onClick={() => setPreviewImage(null)} aria-label="关闭附件预览"><X size={20} /></button>
            {previewImage.kind === "video" ? <video src={previewImage.src} controls autoPlay playsInline /> : <img src={previewImage.src} alt={previewImage.title} />}
            <figcaption><strong>{previewImage.title}</strong>{previewImage.description ? <span>{previewImage.description}</span> : null}</figcaption>
          </figure>
        </div>
      ) : null}
    </div>
  );
}
