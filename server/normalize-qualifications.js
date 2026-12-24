import { JIANYUN_FORMS } from "./field-mapping.js";

function valueOf(record, fieldId) {
  if (!fieldId) return undefined;
  const field = record?.[fieldId];
  if (field && typeof field === "object" && "value" in field) return field.value;
  return field;
}

function text(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(value)) return value.map((item) => text(item)).filter(Boolean).join(",");
  if (typeof value === "object") {
    return text(value.name || value.filename || value.fileName || value.title || value.value, fallback);
  }
  return String(value).trim() || fallback;
}

function normalizeDate(value) {
  const raw = text(value);
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toISOString();
}

function normalizeFile(item, index) {
  if (!item) return null;
  if (typeof item === "string") {
    const trimmed = item.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) {
      return {
        id: trimmed,
        name: `资质附件 ${index + 1}`,
        url: trimmed,
        fileId: "",
      };
    }
    return {
      id: trimmed,
      name: `资质附件 ${index + 1}`,
      url: "",
      fileId: trimmed,
    };
  }

  if (typeof item === "object") {
    const candidateUrl = item.url || item.downloadUrl || item.fileUrl || item.previewUrl || item.thumbnailUrl;
    const fileId = item.fileId || item.file_id || item.id || item._id || item.uuid || "";
    return {
      id: String(fileId || candidateUrl || index),
      name: text(item.name || item.filename || item.fileName || item.title, `资质附件 ${index + 1}`),
      url: typeof candidateUrl === "string" && /^https?:\/\//i.test(candidateUrl) ? candidateUrl : "",
      fileId: text(fileId),
      previewOnly: !!candidateUrl && !(item.url || item.downloadUrl || item.fileUrl),
    };
  }

  return null;
}

function normalizeFiles(value) {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  return items.map(normalizeFile).filter(Boolean);
}

// The previous projection labelled the certificate number as issuer, and the factory as market.
// Upgrade the last successful snapshot in place conceptually, without triggering a network refresh.
function certificateMetadata(row, raw = {}) {
  const fields = JIANYUN_FORMS.qualifications.fields;
  const factory = text(valueOf(raw, fields.factory), row.factory ?? row.market ?? "");
  const certificateNumber = text(valueOf(raw, fields.certificateNumber), row.certificateNumber ?? row.issuer ?? "");
  const market = ["俄罗斯","印尼","马来","越南"].find(prefix=>row.qualificationCategory?.startsWith(prefix));
  return {
    factory, certificateNumber, issuer: "",
    market: ({印尼:"印度尼西亚",马来:"马来西亚"})[market] || market || "未配置市场",
    dateCheck: text(valueOf(raw, fields.dateCheck), row.dateCheck ?? ""),
    termType: text(valueOf(raw, fields.termType), row.termType ?? ""),
  };
}

export function projectQualificationSnapshot(payload) {
  return {...payload,qualifications:payload.qualifications.map(row=>({...row,...certificateMetadata(row,row.raw)}))};
}

export function normalizeQualifications(records) {
  const fields = JIANYUN_FORMS.qualifications.fields;
  return records.map((record) => {
    const sku = text(valueOf(record, fields.sku));
    const files = normalizeFiles(valueOf(record, fields.files));
    const productName = text(valueOf(record, fields.productName));
    const qualificationCategory = text(valueOf(record, fields.qualificationCategory), "未分类");
    const qualificationName = [productName, qualificationCategory].filter(Boolean).join(" ");
    return {
      id: record.data_id || record._id || record.id || `${sku}-${qualificationName}`,
      productRecordId: text(valueOf(record, fields.productRecordId)),
      sku,
      productName,
      qualificationCategory,
      ...certificateMetadata({qualificationCategory}, record),
      qualificationName: qualificationName || "未命名资质",
      effectiveDate: normalizeDate(valueOf(record, fields.effectiveDate)),
      expiryDate: normalizeDate(valueOf(record, fields.expiryDate)),
      files,
      remark: text(valueOf(record, fields.remark)),
      raw: record,
    };
  });
}

export function buildQualificationPayload(records, source) {
  const qualifications = normalizeQualifications(records);
  return {
    ok: true,
    source,
    syncedAt: new Date().toISOString(),
    counts: {
      qualifications: qualifications.length,
      withFiles: qualifications.filter((item) => item.files.length > 0).length,
      expired: qualifications.filter((item) => item.expiryDate && new Date(item.expiryDate).getTime() < Date.now()).length,
    },
    qualifications,
  };
}
