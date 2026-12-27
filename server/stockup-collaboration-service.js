import { assertNoSubmittedPackingDraft } from "./stockup-packing-drafts.js";
import { assertPackingLifecycleCanClose, assertPackingWarehouseWorkOpen, isPackingWarehouseHistory, packingLifecycleBlocker } from "./stockup-packing-progress.js";
import { randomUUID } from "node:crypto";
import { assertReceiptQuantities, assertRequestTransition, deriveRequestStatus, requestProgress } from "./stockup-status-machine.js";
import { createStockupV2Service } from "./stockup-v2-service.js";
import { createStockupV3Service } from "./stockup-v3-service.js";
import { assertStockupV2Transition } from "./stockup-v2-domain.js";

function nowIso() {
  return new Date().toISOString();
}

function id(prefix) {
  return `${prefix}_${randomUUID()}`;
}

function businessNo(prefix) {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `${prefix}-${stamp}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function number(value, fallback = 0) {
  const output = Number(value);
  return Number.isFinite(output) ? output : fallback;
}

function required(value, label) {
  const output = String(value ?? "").trim();
  if (!output) {
    const error = new Error(`请填写${label}。`);
    error.code = "required";
    error.statusCode = 400;
    throw error;
  }
  return output;
}

function parseJson(value, fallback = {}) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function userOf(context = {}) {
  return {
    id: String(context.auth?.user?.id || "system"),
    name: String(context.auth?.user?.displayName || context.auth?.user?.username || "系统"),
  };
}

function money(value) {
  return Math.round((number(value) + Number.EPSILON) * 100) / 100;
}

function optionalTrackingNumber(value) {
  const trackingNumber = String(value ?? "").trim();
  return ["-", "--", "—", "暂无", "待补", "待填写", "n/a", "na", "null", "undefined"].includes(trackingNumber.toLowerCase()) ? "" : trackingNumber;
}

function normalizeLine(line, now) {
  const qty = number(line.requestedQty);
  if (qty <= 0) {
    const error = new Error(`${line.sku || line.productName || "产品"}的需求数量必须大于 0。`);
    error.code = "invalid_quantity";
    error.statusCode = 400;
    throw error;
  }
  return {
    id: id("srl"),
    productId: String(line.productId || ""),
    sku: required(line.sku, "产品 SKU"),
    productName: required(line.productName, "产品名称"),
    imageUrl: String(line.imageUrl || ""),
    specification: String(line.specification || ""),
    method: required(line.method || "采购", "执行方式"),
    requestedQty: qty,
    unit: String(line.unit || "件").trim() || "件",
    targetUnitCostCny: line.targetUnitCostCny === "" || line.targetUnitCostCny == null ? null : number(line.targetUnitCostCny),
    expectedArrivalAt: String(line.expectedArrivalAt || ""),
    note: String(line.note || ""),
    status: "pending_acceptance",
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeLines(input, now) {
  const lines = Array.isArray(input) ? input.map((line) => normalizeLine(line, now)) : [];
  const seen = new Set();
  for (const line of lines) {
    const sku = line.sku.replace(/\s+/g, "").toUpperCase();
    if (seen.has(sku)) {
      throw Object.assign(new Error(`产品 ${line.sku} 已在清单中，同一个 SKU 只能保留一行。`), { statusCode: 400, code: "duplicate_sku" });
    }
    seen.add(sku);
  }
  return lines;
}

function requestFromRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    requestNo: String(row.request_no),
    project: String(row.project),
    destinationCountry: String(row.destination_country),
    destinationWarehouseId: String(row.destination_warehouse_id || ""),
    destinationWarehouseName: String(row.destination_warehouse_name),
    expectedArrivalAt: String(row.expected_arrival_at),
    priority: String(row.priority),
    reason: String(row.reason),
    platform: String(row.platform || ""),
    note: String(row.note || ""),
    status: String(row.status),
    progress: requestProgress(String(row.status)),
    requesterId: String(row.requester_id),
    requesterName: String(row.requester_name),
    assigneeId: String(row.assignee_id || ""),
    assigneeName: String(row.assignee_name || ""),
    exceptionCount: number(row.exception_count),
    workflowVersion: number(row.workflow_version, 1), sourceType: String(row.source_type || "manual"), sourceRef: String(row.source_ref || ""), sourceSnapshot: parseJson(row.source_snapshot_json, {}),
    journeyStage: String(row.journey_stage || "awaiting_acceptance"),
    consolidationWarehouseId: String(row.consolidation_warehouse_id || ""),
    consolidationWarehouseName: String(row.consolidation_warehouse_name || ""),
    routePlanVersion: number(row.route_plan_version),
    allowSplitShipment: Boolean(row.allow_split_shipment),
    splitShipmentReason: String(row.split_shipment_reason || ""),
    version: number(row.version, 1),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function lineFromRow(row) {
  return {
    id: String(row.id), requestId: String(row.request_id), productId: String(row.product_id || ""), sku: String(row.sku),
    productName: String(row.product_name), imageUrl: String(row.image_url || ""), specification: String(row.specification || ""),
    method: String(row.method), requestedQty: number(row.requested_qty), unit: String(row.unit),
    targetUnitCostCny: row.target_unit_cost_cny == null ? null : number(row.target_unit_cost_cny),
    expectedArrivalAt: String(row.expected_arrival_at || ""), note: String(row.note || ""), status: String(row.status),
    fulfilledQty: number(row.fulfilled_qty),
    domesticAvailableQty: number(row.domestic_available_qty), domesticAllocatedQty: number(row.domestic_allocated_qty),
    procurementRequiredQty: row.procurement_required_qty == null ? number(row.requested_qty) : number(row.procurement_required_qty),
    inventorySnapshot: parseJson(row.inventory_snapshot_json, {}), inventoryCheckedAt: String(row.inventory_checked_at || ""),
    purchaseOrderedQty: number(row.purchase_ordered_qty), purchaseReceivedQty: number(row.purchase_received_qty), purchaseCancelledQty: number(row.purchase_cancelled_qty),
    warehouseExpectedQty: number(row.warehouse_expected_qty), warehouseReceivedQty: number(row.warehouse_received_qty), warehouseGoodQty: number(row.warehouse_good_qty),
    warehouseWorkOrderCount: number(row.warehouse_work_order_count),
    productRefId: String(row.product_ref_id || ""), procurementUrl: String(row.procurement_url || ""), shelfLifeManaged: Boolean(row.shelf_life_managed),
    procurementClosedReason: String(row.procurement_closed_reason || ""), procurementClosedAt: String(row.procurement_closed_at || ""), procurementClosedBy: String(row.procurement_closed_by || ""),
    defaultSupplyMode: String(row.default_supply_mode || "待判断"), effectiveSupplyMode: String(row.effective_supply_mode || row.default_supply_mode || "待判断"),
    supplyOverrideReason: String(row.supply_override_reason || ""), supplyOverrideBy: String(row.supply_override_by || ""), supplyOverrideAt: String(row.supply_override_at || ""),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function taskFromRow(row, revealSupplier = false) {
  return {
    id: String(row.id), requestId: String(row.request_id), lineId: String(row.line_id), taskNo: String(row.task_no), method: String(row.method),
    assigneeId: String(row.assignee_id || ""), assigneeName: String(row.assignee_name || ""),
    supplierName: revealSupplier ? String(row.supplier_name || "") : (row.supplier_name ? "供应方（已脱敏）" : ""),
    plannedQty: number(row.planned_qty), orderedQty: number(row.ordered_qty), completedQty: number(row.completed_qty), status: String(row.status),
    expectedOrderAt: String(row.expected_order_at || ""), expectedCompletedAt: String(row.expected_completed_at || ""),
    actualOrderedAt: String(row.actual_ordered_at || ""), actualCompletedAt: String(row.actual_completed_at || ""),
    exceptionType: String(row.exception_type || ""), exceptionNote: String(row.exception_note || ""), version: number(row.version, 1),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function shipmentFromRow(row) {
  return {
    id: String(row.id), requestId: String(row.request_id), shipmentNo: String(row.shipment_no), originWarehouse: String(row.origin_warehouse || ""),
    originWarehouseId: String(row.origin_warehouse_id || ""), originAddress: String(row.origin_address || ""),
    destinationWarehouseId: String(row.destination_warehouse_id || ""), destinationWarehouseName: String(row.destination_warehouse_name),
    destinationCountry: String(row.destination_country), destinationAddress: String(row.destination_address || ""),
    destinationContactName: String(row.destination_contact_name || ""), destinationContactPhone: String(row.destination_contact_phone || ""),
    carrier: String(row.carrier || ""), transportMode: String(row.transport_mode || ""),
    trackingNo: String(row.tracking_no || ""), etd: String(row.etd || ""), eta: String(row.eta || ""), actualShippedAt: String(row.actual_shipped_at || ""),
    status: String(row.status), packages: number(row.packages), totalWeightKg: number(row.total_weight_kg), totalVolumeM3: number(row.total_volume_m3),
    chargeableWeightKg: number(row.chargeable_weight_kg), billingMethod: String(row.billing_method || "weight"),
    carrierPackages: number(row.carrier_packages), carrierActualWeightKg: number(row.carrier_actual_weight_kg), chargeableVolumeM3: number(row.chargeable_volume_m3),
    billingUnitPriceCny: number(row.billing_unit_price_cny), billingExtraFeeCny: number(row.billing_extra_fee_cny), quotedFreightCny: number(row.quoted_freight_cny),
    note: String(row.note || ""), boxMark: String(row.box_mark || ""), inventoryMovementId: String(row.inventory_movement_id || ""), version: number(row.version, 1),
    wmsProviderId: String(row.wms_provider_id || ""), wmsDocumentType: String(row.wms_document_type || ""),
    wmsPushStatus: String(row.wms_push_status || "not_created"), wmsOrderNo: String(row.wms_order_no || ""),
    wmsPushError: String(row.wms_push_error || ""), wmsPushAttempts: number(row.wms_push_attempts),
    wmsPushedAt: String(row.wms_pushed_at || ""), wmsPushedBy: String(row.wms_pushed_by || ""),
    workflowVersion: number(row.workflow_version, 1), forwarderLocationId: String(row.forwarder_location_id || ""), forwarderSnapshot: parseJson(row.forwarder_snapshot_json, {}), reservationId: String(row.reservation_id || ""),
    instructionPublishedAt: String(row.instruction_published_at || ""), instructionPublishedBy: String(row.instruction_published_by || ""), handedOverAt: String(row.handed_over_at || ""), documentVersion: number(row.document_version),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function receiptFromRow(row) {
  return {
    id: String(row.id), requestId: String(row.request_id), shipmentId: String(row.shipment_id), receiptNo: String(row.receipt_no),
    warehouseId: String(row.warehouse_id || ""), warehouseName: String(row.warehouse_name), wmsInboundNo: String(row.wms_inbound_no || ""),
    arrivedAt: String(row.arrived_at), shelvedAt: String(row.shelved_at || ""), status: String(row.status), note: String(row.note || ""),
    lifecycleStatus: String(row.lifecycle_status || "active"), archivedAt: String(row.archived_at || ""), archivedBy: String(row.archived_by || ""),
    deletedAt: String(row.deleted_at || ""), deletedBy: String(row.deleted_by || ""),
    version: number(row.version, 1), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function eventFromRow(row) {
  return {
    id: String(row.id), requestId: String(row.request_id), lineId: String(row.line_id || ""), taskId: String(row.task_id || ""),
    shipmentId: String(row.shipment_id || ""), receiptId: String(row.receipt_id || ""), eventType: String(row.event_type),
    title: String(row.title), description: String(row.description || ""), visibility: String(row.visibility), actorId: String(row.actor_id),
    actorName: String(row.actor_name), payload: parseJson(row.payload_json, {}), occurredAt: String(row.occurred_at),
  };
}

function costItemFromRow(row) {
  return {
    id: String(row.id), requestId: String(row.request_id), shipmentId: String(row.shipment_id || ""), receiptId: String(row.receipt_id || ""),
    category: String(row.category), name: String(row.name), stage: String(row.stage), vendor: String(row.vendor || ""), invoiceNo: String(row.invoice_no || ""),
    occurredAt: String(row.occurred_at), originalAmount: number(row.original_amount), currency: String(row.currency), exchangeRate: number(row.exchange_rate, 1),
    amountCny: number(row.amount_cny), included: Boolean(row.included), allocationMethod: String(row.allocation_method), note: String(row.note || ""),
    status: String(row.status), createdBy: String(row.created_by), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function requestLineRows(store, requestId) {
  return store.all(`SELECT l.*,
      COALESCE(po.purchase_ordered_qty,0) AS purchase_ordered_qty,
      COALESCE(po.purchase_received_qty,0) AS purchase_received_qty,
      COALESCE(po.purchase_cancelled_qty,0) AS purchase_cancelled_qty,
      COALESCE(wo.warehouse_expected_qty,0) AS warehouse_expected_qty,
      COALESCE(wo.warehouse_received_qty,0) AS warehouse_received_qty,
      COALESCE(wo.warehouse_good_qty,0) AS warehouse_good_qty,
      COALESCE(wo.warehouse_work_order_count,0) AS warehouse_work_order_count
    FROM stockup_request_lines l
    LEFT JOIN (
      SELECT request_line_id,
        SUM(quantity) AS purchase_ordered_qty,
        SUM(received_qty) AS purchase_received_qty,
        SUM(cancelled_qty) AS purchase_cancelled_qty
      FROM stockup_purchase_order_lines
      WHERE status!='cancelled'
      GROUP BY request_line_id
    ) po ON po.request_line_id=l.id
    LEFT JOIN (
      SELECT wl.request_line_id,
        SUM(wl.expected_qty) AS warehouse_expected_qty,
        SUM(wl.received_qty) AS warehouse_received_qty,
        SUM(CASE WHEN wl.status='approved' THEN wl.good_qty ELSE 0 END) AS warehouse_good_qty,
        COUNT(DISTINCT wl.work_order_id) AS warehouse_work_order_count
      FROM stockup_warehouse_work_order_lines wl
      JOIN stockup_warehouse_work_orders w ON w.id=wl.work_order_id
      WHERE w.status!='cancelled'
      GROUP BY wl.request_line_id
    ) wo ON wo.request_line_id=l.id
    WHERE l.request_id=?
    ORDER BY l.created_at`, [requestId]);
}

function warehouseWorkOrderLineFromRow(row) {
  return {
    id: String(row.id), workOrderId: String(row.work_order_id), requestLineId: String(row.request_line_id), sku: String(row.sku),
    productName: String(row.product_name), imageUrl: String(row.image_url || ""), expectedQty: number(row.expected_qty), receivedQty: number(row.received_qty),
    goodQty: number(row.good_qty), damagedQty: number(row.damaged_qty), shortageQty: number(row.shortage_qty), pendingQty: number(row.pending_qty), unit: String(row.unit),
    requiresRepack: Boolean(row.requires_repack), replacementCartonCount: number(row.replacement_carton_count), lotNo: String(row.lot_no || ""), barcode: String(row.barcode || ""),
    cartonCount: number(row.carton_count), unitsPerCarton: number(row.units_per_carton), cartonLengthCm: number(row.carton_length_cm), cartonWidthCm: number(row.carton_width_cm),
    cartonHeightCm: number(row.carton_height_cm), cartonWeightKg: number(row.carton_weight_kg), inspectionNote: String(row.inspection_note || ""),
    productionDate: String(row.production_date || ""), expiryDate: String(row.expiry_date || ""), evidence: parseJson(row.evidence_json, []),
    productRefId: String(row.product_ref_id || ""), purchaseOrderLineId: String(row.purchase_order_line_id || ""), fulfillmentAllocationId: String(row.fulfillment_allocation_id || ""), status: String(row.status), updatedAt: String(row.updated_at),
  };
}

function warehouseExpenseFromRow(row) {
  return {
    id: String(row.id), workOrderId: String(row.work_order_id), category: String(row.category), name: String(row.name), amountCny: number(row.amount_cny),
    occurredAt: String(row.occurred_at), vendor: String(row.vendor || ""), invoiceNo: String(row.invoice_no || ""), voucherUrl: String(row.voucher_url || ""),
    note: String(row.note || ""), reviewStatus: String(row.review_status), includedInCost: Boolean(row.included_in_cost),
    createdBy: String(row.created_by), createdByName: String(row.created_by_name), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function warehouseRouteFromRow(row) {
  return {
    id: String(row.id), workOrderId: String(row.work_order_id), routeNo: String(row.route_no), routeType: String(row.route_type), destinationId: String(row.destination_id || ""),
    destinationName: String(row.destination_name), destinationCountry: String(row.destination_country || ""), destinationAddress: String(row.destination_address || ""),
    contactName: String(row.contact_name || ""), contactPhone: String(row.contact_phone || ""), carrier: String(row.carrier || ""), transportMode: String(row.transport_mode || ""),
    trackingNo: String(row.tracking_no || ""), freightForwarder: String(row.freight_forwarder || ""), status: String(row.status),
    plannedPickupAt: String(row.planned_pickup_at || ""), dispatchedAt: String(row.dispatched_at || ""), deliveredAt: String(row.delivered_at || ""),
    note: String(row.note || ""), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function warehouseWorkOrderFromRow(row) {
  if (!row) return null;
  return {
    id: String(row.id), requestId: String(row.request_id), workOrderNo: String(row.work_order_no), organizationCode: String(row.organization_code),
    domesticWarehouseId: String(row.domestic_warehouse_id), domesticWarehouseName: String(row.domestic_warehouse_name), expectedArrivalAt: String(row.expected_arrival_at || ""),
    senderName: String(row.sender_name || ""), senderContact: String(row.sender_contact || ""), inboundCarrier: String(row.inbound_carrier || ""),
    inboundTrackingNo: String(row.inbound_tracking_no || ""), instructions: String(row.instructions || ""), priority: String(row.priority || "normal"), status: String(row.status),
    collaborationEventId: String(row.collaboration_event_id || ""), collaborationCoreRefId: String(row.collaboration_core_ref_id || ""), publishedAt: String(row.published_at || ""),
    publishedBy: String(row.published_by || ""), acceptedAt: String(row.accepted_at || ""), completedAt: String(row.completed_at || ""),
    exceptionCount: number(row.exception_count), version: number(row.version, 1), createdBy: String(row.created_by), createdByName: String(row.created_by_name),
    workflowVersion: number(row.workflow_version, 1), inspectionSubmittedAt: String(row.inspection_submitted_at || ""), inspectionReviewedAt: String(row.inspection_reviewed_at || ""),
    inspectionReviewedBy: String(row.inspection_reviewed_by || ""), inspectionReviewNote: String(row.inspection_review_note || ""), inventoryMovementIds: parseJson(row.inventory_movement_ids_json, []),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export function createStockupCollaborationService(store, {
  inventoryGateway = {},
  fulfillmentV3Enabled = false,
  fulfillmentV3PilotRequestRefs = [],
  fulfillmentV3AdminOnly = false,
} = {}) {
  function shipmentLineFromRow(line) {
    const storedGroups = parseJson(line.packaging_groups_json, []);
    const packagingGroups = Array.isArray(storedGroups) && storedGroups.length
      ? storedGroups.map((group, index) => ({
        id: String(group?.id || `${line.id}-package-${index + 1}`),
        kind: group?.kind === "remainder" ? "remainder" : "standard",
        cartonCount: number(group?.cartonCount), unitsPerCarton: number(group?.unitsPerCarton),
        cartonLengthCm: number(group?.cartonLengthCm), cartonWidthCm: number(group?.cartonWidthCm), cartonHeightCm: number(group?.cartonHeightCm), cartonWeightKg: number(group?.cartonWeightKg),
      }))
      : number(line.carton_count) > 0 ? [{
        id: `${line.id}-package-1`, kind: "standard", cartonCount: number(line.carton_count), unitsPerCarton: number(line.units_per_carton),
        cartonLengthCm: number(line.carton_length_cm), cartonWidthCm: number(line.carton_width_cm), cartonHeightCm: number(line.carton_height_cm), cartonWeightKg: number(line.carton_weight_kg),
      }] : [];
    return {
      id: String(line.id), shipmentId: String(line.shipment_id), requestId: String(line.request_id || ""), taskId: String(line.task_id), lineId: String(line.line_id), sku: String(line.sku), productName: String(line.product_name), imageUrl: String(line.image_url || ""),
      shippedQty: number(line.shipped_qty), unit: String(line.unit), baseUnitCostCny: number(line.base_unit_cost_cny), weightKg: number(line.weight_kg), volumeM3: number(line.volume_m3),
      cartonCount: number(line.carton_count), unitsPerCarton: number(line.units_per_carton), cartonLengthCm: number(line.carton_length_cm), cartonWidthCm: number(line.carton_width_cm),
      cartonHeightCm: number(line.carton_height_cm), cartonWeightKg: number(line.carton_weight_kg),
      packagingGroups,
      productRefId: String(line.product_ref_id || ""), purchaseOrderLineId: String(line.purchase_order_line_id || ""), inspectionLotId: String(line.inspection_lot_id || ""), fulfillmentAllocationId: String(line.fulfillment_allocation_id || ""),
    };
  }

  function hydrateShipment(row) {
    const shipment = shipmentFromRow(row);
    if (!shipment) return null;
    shipment.lines = store.all("SELECT * FROM stockup_shipment_lines WHERE shipment_id=? ORDER BY sku,id", [shipment.id]).map(shipmentLineFromRow);
    const links = store.all(`SELECT r.id,r.request_no FROM stockup_requests r WHERE r.id=? OR r.id IN (SELECT request_id FROM stockup_shipment_request_links WHERE shipment_id=?) ORDER BY r.request_no`, [shipment.requestId, shipment.id]);
    shipment.requestIds = links.map((item) => String(item.id));
    shipment.requestNos = links.map((item) => String(item.request_no));
    return shipment;
  }
  function ensureVisible(request, context) {
    if (!request) {
      const error = new Error("未找到备货需求。");
      error.statusCode = 404;
      throw error;
    }
    const warehouseAllowed = !context.warehouseIds?.length || context.warehouseIds.includes(request.destinationWarehouseId);
    const countryAllowed = !context.countries?.length || context.countries.includes(request.destinationCountry);
    const skuAllowed = !context.skus?.length || Boolean(store.first(`SELECT 1 AS found FROM stockup_request_lines WHERE request_id=? AND UPPER(sku) IN (${context.skus.map(() => "?").join(",")}) LIMIT 1`, [request.id, ...context.skus]));
    if (warehouseAllowed && countryAllowed && skuAllowed && (context.viewAll || request.requesterId === userOf(context).id)) return request;
    const error = new Error("该备货需求不在当前账号的数据范围内。");
    error.statusCode = 403;
    throw error;
  }

  function ensureLineVisible(lineId, context) {
    if (!context.skus?.length) return;
    const row = store.first("SELECT sku FROM stockup_request_lines WHERE id=?", [String(lineId || "")]);
    if (row && context.skus.includes(String(row.sku || "").toUpperCase())) return;
    throw Object.assign(new Error("该产品不在当前账号的数据范围内。"), { statusCode: 403 });
  }

  function ensureShipmentVisible(shipmentId, context) {
    const shipment = shipmentFromRow(store.first("SELECT * FROM stockup_shipments WHERE id=?", [String(shipmentId || "")]));
    if (!shipment) throw Object.assign(new Error("发运批次不存在。"), { statusCode: 404 });
    ensureVisible(requestFromRow(store.first("SELECT * FROM stockup_requests WHERE id=?", [shipment.requestId])), context);
    if (context.skus?.length) {
      const unauthorized = store.first(`SELECT 1 AS found FROM stockup_shipment_lines WHERE shipment_id=? AND UPPER(sku) NOT IN (${context.skus.map(() => "?").join(",")}) LIMIT 1`, [shipment.id, ...context.skus]);
      if (unauthorized) throw Object.assign(new Error("该发运批次包含当前账号无权处理的产品。"), { statusCode: 403 });
    }
    return shipment;
  }

  function addEvent(requestId, eventType, title, description, context, options = {}) {
    const actor = userOf(context);
    const event = {
      id: id("spe"),
      requestId,
      lineId: String(options.lineId || ""),
      taskId: String(options.taskId || ""),
      shipmentId: String(options.shipmentId || ""),
      receiptId: String(options.receiptId || ""),
      eventType,
      title,
      description: String(description || ""),
      visibility: String(options.visibility || "all"),
      actorId: actor.id,
      actorName: actor.name,
      payload: options.payload || {},
      occurredAt: nowIso(),
    };
    store.run(`INSERT INTO stockup_progress_events
      (id,request_id,line_id,task_id,shipment_id,receipt_id,event_type,title,description,visibility,actor_id,actor_name,payload_json,occurred_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [event.id, requestId, event.lineId, event.taskId, event.shipmentId, event.receiptId, eventType, title, event.description, event.visibility, actor.id, actor.name, JSON.stringify(event.payload), event.occurredAt]);
    const request = requestFromRow(store.first("SELECT * FROM stockup_requests WHERE id = ?", [requestId]));
    if (request && event.visibility === "all") {
      const recipients = new Set([request.requesterId, request.assigneeId].map(String).filter((recipientId) => recipientId && recipientId !== actor.id));
      for (const recipientId of recipients) {
        store.run(`INSERT INTO stockup_notifications (id,recipient_id,request_id,event_id,title,message,created_at,read_at) VALUES (?,?,?,?,?,?,?,NULL)`,
          [id("spn"), recipientId, requestId, event.id, title, event.description, event.occurredAt]);
      }
    }
    return event;
  }

  function getRequest(idValue, context, { includeDetails = true } = {}) {
    const request = ensureVisible(requestFromRow(store.first("SELECT * FROM stockup_requests WHERE id = ?", [String(idValue || "")])), context);
    if (!includeDetails) return request;
    const scopedSkus = context.skus?.length ? new Set(context.skus.map((sku) => String(sku).trim().toUpperCase())) : null;
    request.lines = requestLineRows(store, request.id)
      .map(lineFromRow)
      .filter((line) => !scopedSkus || scopedSkus.has(line.sku.toUpperCase()));
    const scopedLineIds = scopedSkus ? new Set(request.lines.map((line) => line.id)) : null;
    request.tasks = store.all("SELECT * FROM stockup_execution_tasks WHERE request_id = ? ORDER BY created_at", [request.id])
      .map((row) => taskFromRow(row, context.revealSupplier))
      .filter((task) => !scopedLineIds || scopedLineIds.has(task.lineId));
    request.shipments = store.all("SELECT DISTINCT * FROM stockup_shipments WHERE request_id = ? OR id IN (SELECT shipment_id FROM stockup_shipment_request_links WHERE request_id=?) ORDER BY created_at", [request.id, request.id]).map((row) => {
      const shipment = hydrateShipment(row);
      shipment.lines = shipment.lines.filter((line) => !scopedSkus || scopedSkus.has(line.sku.toUpperCase()));
      return shipment;
    });
    request.receipts = store.all("SELECT DISTINCT * FROM stockup_receipts WHERE request_id = ? OR shipment_id IN (SELECT shipment_id FROM stockup_shipment_request_links WHERE request_id=?) ORDER BY arrived_at DESC", [request.id, request.id]).map((row) => {
      const receipt = receiptFromRow(row);
      receipt.lines = store.all("SELECT * FROM stockup_receipt_lines WHERE receipt_id = ? ORDER BY sku", [receipt.id]).map((line) => ({
        id: String(line.id), receiptId: String(line.receipt_id), shipmentLineId: String(line.shipment_line_id), lineId: String(line.line_id), sku: String(line.sku), productName: String(line.product_name),
        expectedQty: number(line.expected_qty), receivedQty: number(line.received_qty), goodQty: number(line.good_qty), damagedQty: number(line.damaged_qty), shortageQty: number(line.shortage_qty),
        pendingQty: number(line.pending_qty), shelvedQty: number(line.shelved_qty), unit: String(line.unit), exceptionNote: String(line.exception_note || ""),
      })).filter((line) => !scopedSkus || scopedSkus.has(line.sku.toUpperCase()));
      return receipt;
    });
    request.costItems = context.viewCost && !scopedSkus ? store.all("SELECT * FROM stockup_cost_items WHERE request_id = ? ORDER BY occurred_at DESC", [request.id]).map(costItemFromRow) : [];
    request.costVersions = context.viewCost && !scopedSkus ? store.all("SELECT * FROM stockup_cost_versions WHERE receipt_id IN (SELECT id FROM stockup_receipts WHERE request_id = ?) ORDER BY created_at DESC", [request.id]).map((row) => ({
      id: String(row.id), receiptId: String(row.receipt_id), version: number(row.version), versionType: String(row.version_type), status: String(row.status),
      costingQty: number(row.costing_qty), goodsCostCny: number(row.goods_cost_cny), allocatedCostCny: number(row.allocated_cost_cny), totalCostCny: number(row.total_cost_cny),
      unitCostCny: number(row.unit_cost_cny), snapshot: parseJson(row.snapshot_json, {}), note: String(row.note || ""), createdBy: String(row.created_by), createdAt: String(row.created_at),
      lockedBy: String(row.locked_by || ""), lockedAt: String(row.locked_at || ""),
    })) : [];
    request.events = store.all("SELECT * FROM stockup_progress_events WHERE request_id = ? AND visibility != 'cost_only' ORDER BY occurred_at DESC, rowid DESC", [request.id])
      .map(eventFromRow)
      .filter((event) => !scopedLineIds || !event.lineId || scopedLineIds.has(event.lineId));
    return request;
  }

  function listRequests(filters = {}, context = {}) {
    const page = Math.max(1, number(filters.page, 1));
    const pageSize = Math.max(1, Math.min(100, number(filters.pageSize, 20)));
    const where = [];
    const params = [];
    if (!context.viewAll) {
      where.push("requester_id = ?");
      params.push(userOf(context).id);
    }
    if (context.warehouseIds?.length) {
      where.push(`destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`);
      params.push(...context.warehouseIds);
    }
    if (context.countries?.length) {
      where.push(`destination_country IN (${context.countries.map(() => "?").join(",")})`);
      params.push(...context.countries);
    }
    if (filters.status) {
      where.push("status = ?");
      params.push(String(filters.status));
    }
    if (context.skus?.length) {
      where.push(`id IN (SELECT request_id FROM stockup_request_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`);
      params.push(...context.skus);
    }
    if (filters.keyword) {
      where.push("(request_no LIKE ? OR project LIKE ? OR destination_warehouse_name LIKE ? OR id IN (SELECT request_id FROM stockup_request_lines WHERE sku LIKE ? OR product_name LIKE ?))");
      const keyword = `%${String(filters.keyword).trim()}%`;
      params.push(keyword, keyword, keyword, keyword, keyword);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = number(store.first(`SELECT COUNT(*) AS count FROM stockup_requests ${clause}`, params)?.count);
    const listRows = filters.mode === "workbench-counts" ? [] : store.all(`SELECT * FROM stockup_requests ${clause} ORDER BY
      CASE priority WHEN '紧急' THEN 0 WHEN '加急' THEN 1 ELSE 2 END,
      CASE WHEN expected_arrival_at < date('now') AND status NOT IN ('completed','cancelled','rejected') THEN 0 ELSE 1 END,
      updated_at DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
    const items = listRows.map(requestFromRow).map((request) => {
      const scopedSkus = context.skus?.length ? new Set(context.skus.map((sku) => String(sku).trim().toUpperCase())) : null;
      request.lines = requestLineRows(store, request.id)
        .map(lineFromRow)
        .filter((line) => !scopedSkus || scopedSkus.has(line.sku.toUpperCase()));
      request.latestEvent = eventFromRow(store.first("SELECT * FROM stockup_progress_events WHERE request_id = ? AND visibility = 'all' ORDER BY occurred_at DESC, rowid DESC LIMIT 1", [request.id]) || {});
      request.isOverdue = !["completed", "cancelled", "rejected"].includes(request.status) && request.expectedArrivalAt && request.expectedArrivalAt < new Date().toISOString().slice(0, 10);
      return request.workflowVersion === 2 ? v3Service.decorateRequest(request, context) : request;
    });
    const visibilityParts = context.viewAll ? ["1=1"] : ["requester_id = ?"];
    const visibilityParams = context.viewAll ? [] : [userOf(context).id];
    if (context.warehouseIds?.length) {
      visibilityParts.push(`destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`);
      visibilityParams.push(...context.warehouseIds);
    }
    if (context.countries?.length) {
      visibilityParts.push(`destination_country IN (${context.countries.map(() => "?").join(",")})`);
      visibilityParams.push(...context.countries);
    }
    if (context.skus?.length) {
      visibilityParts.push(`id IN (SELECT request_id FROM stockup_request_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`);
      visibilityParams.push(...context.skus);
    }
    const visibility = visibilityParts.join(" AND ");
    const grouped = Object.fromEntries(store.all(`SELECT status, COUNT(*) AS count FROM stockup_requests WHERE ${visibility} GROUP BY status`, visibilityParams).map((row) => [String(row.status), number(row.count)]));
    const dueSoon = number(store.first(`SELECT COUNT(*) AS count FROM stockup_requests WHERE ${visibility} AND expected_arrival_at BETWEEN date('now') AND date('now','+7 day') AND status NOT IN ('completed','cancelled','rejected')`, visibilityParams)?.count);
    const overdue = number(store.first(`SELECT COUNT(*) AS count FROM stockup_requests WHERE ${visibility} AND expected_arrival_at < date('now') AND status NOT IN ('completed','cancelled','rejected')`, visibilityParams)?.count);
    return {
      ok: true, page, pageSize, total, items,
      counts: {
        drafts: grouped.draft || 0,
        pendingAcceptance: (grouped.pending_acceptance || 0) + (grouped.submitted || 0),
        inProgress: ["accepted", "in_progress", "waiting_shipment", "shipped", "partially_arrived", "arrived", "costing", "purchasing", "warehouse_inspection", "inspection_review", "inventory_ready", "inventory_reserved", "wms_created", "instruction_issued", "handed_over", "overseas_received"].reduce((sum, key) => sum + (grouped[key] || 0), 0),
        dueSoon,
        exceptions: overdue + number(store.first(`SELECT SUM(exception_count) AS count FROM stockup_requests WHERE ${visibility}`, visibilityParams)?.count),
        completed: (grouped.completed || 0) + (grouped.cost_locked || 0),
      },
    };
  }

  function createRequest(payload, context, idempotencyKey = "") {
    const user = userOf(context);
    if (idempotencyKey) {
      const existing = store.first("SELECT response_json FROM stockup_idempotency WHERE key = ? AND user_id = ?", [idempotencyKey, user.id]);
      if (existing) return parseJson(existing.response_json, {});
    }
    const now = nowIso();
    const lines = normalizeLines(payload.lines, now);
    if (!lines.length) {
      const error = new Error("请至少添加一个产品。" );
      error.statusCode = 400;
      throw error;
    }
    const request = {
      id: id("spr"), requestNo: businessNo("BR"), project: required(payload.project, "项目/团队"),
      destinationCountry: required(payload.destinationCountry, "目的国家"), destinationWarehouseId: String(payload.destinationWarehouseId || ""),
      destinationWarehouseName: required(payload.destinationWarehouseName, "目的仓库"), expectedArrivalAt: required(payload.expectedArrivalAt, "期望到仓日期"),
      priority: String(payload.priority || "常规"), reason: required(payload.reason, "需求原因"), platform: String(payload.platform || ""), note: String(payload.note || ""),
      status: payload.submit ? "pending_acceptance" : "draft", requesterId: user.id, requesterName: user.name, createdAt: now, updatedAt: now,
    };
    const response = store.transaction(() => {
      store.run(`INSERT INTO stockup_requests
        (id,request_no,project,destination_country,destination_warehouse_id,destination_warehouse_name,expected_arrival_at,priority,reason,platform,note,status,requester_id,requester_name,assignee_id,assignee_name,exception_count,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?, '', '',0,1,?,?)`, [request.id, request.requestNo, request.project, request.destinationCountry, request.destinationWarehouseId, request.destinationWarehouseName, request.expectedArrivalAt, request.priority, request.reason, request.platform, request.note, request.status, request.requesterId, request.requesterName, now, now]);
      for (const line of lines) {
        line.status = request.status === "draft" ? "draft" : "pending_acceptance";
        store.run(`INSERT INTO stockup_request_lines
          (id,request_id,product_id,sku,product_name,image_url,specification,method,requested_qty,unit,target_unit_cost_cny,expected_arrival_at,note,status,fulfilled_qty,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`, [line.id, request.id, line.productId, line.sku, line.productName, line.imageUrl, line.specification, line.method, line.requestedQty, line.unit, line.targetUnitCostCny, line.expectedArrivalAt, line.note, line.status, now, now]);
      }
      addEvent(request.id, request.status === "draft" ? "draft_saved" : "request_submitted", request.status === "draft" ? "已保存备货草稿" : "备货需求已提交", `${lines.length} 个产品，共 ${lines.reduce((sum, line) => sum + line.requestedQty, 0)} 件`, context);
      const result = { ok: true, requestId: request.id, requestNo: request.requestNo, status: request.status };
      if (idempotencyKey) store.run("INSERT INTO stockup_idempotency (key,user_id,response_json,created_at) VALUES (?,?,?,?)", [idempotencyKey, user.id, JSON.stringify(result), now]);
      return result;
    });
    return response;
  }

  function updateRequest(requestId, payload, context) {
    const request = getRequest(requestId, context);
    if (request.workflowVersion === 2) return v2Service.updateSpotRequest(requestId, payload, context);
    const user = userOf(context);
    if (request.requesterId !== user.id && !context.viewAll) throw Object.assign(new Error("只能修改本人创建的需求。"), { statusCode: 403 });
    if (!["draft", "needs_changes", "rejected"].includes(request.status)) throw Object.assign(new Error("当前状态不能修改需求内容。"), { statusCode: 409 });
    if (number(payload.version, request.version) !== request.version) throw Object.assign(new Error("需求已被其他用户更新，请刷新后重试。"), { statusCode: 409, code: "version_conflict", latest: request });
    const nextLines = Array.isArray(payload.lines) ? normalizeLines(payload.lines, nowIso()) : request.lines;
    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_requests SET project=?,destination_country=?,destination_warehouse_id=?,destination_warehouse_name=?,expected_arrival_at=?,priority=?,reason=?,platform=?,note=?,version=version+1,updated_at=? WHERE id=?`,
        [required(payload.project ?? request.project, "项目/团队"), required(payload.destinationCountry ?? request.destinationCountry, "目的国家"), String(payload.destinationWarehouseId ?? request.destinationWarehouseId), required(payload.destinationWarehouseName ?? request.destinationWarehouseName, "目的仓库"), required(payload.expectedArrivalAt ?? request.expectedArrivalAt, "期望到仓日期"), String(payload.priority ?? request.priority), required(payload.reason ?? request.reason, "需求原因"), String(payload.platform ?? request.platform), String(payload.note ?? request.note), now, requestId]);
      if (Array.isArray(payload.lines)) {
        store.run("DELETE FROM stockup_request_lines WHERE request_id = ?", [requestId]);
        for (const line of nextLines) store.run(`INSERT INTO stockup_request_lines
          (id,request_id,product_id,sku,product_name,image_url,specification,method,requested_qty,unit,target_unit_cost_cny,expected_arrival_at,note,status,fulfilled_qty,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`, [line.id, requestId, line.productId, line.sku, line.productName, line.imageUrl, line.specification, line.method, line.requestedQty, line.unit, line.targetUnitCostCny, line.expectedArrivalAt, line.note, request.status, now, now]);
      }
      addEvent(requestId, "request_updated", "需求内容已更新", payload.note || "已更新基本信息或产品清单", context);
      return { ok: true, request: getRequest(requestId, context) };
    });
  }

  function setRequestStatus(requestId, targetStatus, payload, context) {
    const request = getRequest(requestId, context);
    const requestedTargetStatus = targetStatus;
    if (targetStatus === "cancelled") required(payload.reason, "作废原因");
    if (targetStatus === "cancelled" || (request.workflowVersion === 2 && targetStatus === "rejected")) {
      assertPackingLifecycleCanClose(store, request.id);
    }
    if (targetStatus === "cancelled") {
      const shipment = store.first(`SELECT DISTINCT s.id,s.shipment_no,s.status FROM stockup_shipments s
        LEFT JOIN stockup_shipment_request_links l ON l.shipment_id=s.id
        WHERE (s.request_id=? OR l.request_id=?) AND s.status NOT IN ('voided','cancelled')
        ORDER BY s.created_at DESC LIMIT 1`, [request.id, request.id]);
      if (shipment) throw Object.assign(new Error(`需求已创建活动发运批次 ${String(shipment.shipment_no || "")}，请先在“物流与到仓”取消出运计划。`), { statusCode: 409, code: "request_cancel_has_active_shipment", details: { shipmentId: String(shipment.id), shipmentNo: String(shipment.shipment_no), shipmentStatus: String(shipment.status) } });
    }
    if (request.workflowVersion === 2) {
      targetStatus = ({ pending_acceptance: "submitted", needs_changes: "draft", rejected: "cancelled", accepted: "submitted" })[targetStatus] || targetStatus;
      const transitionFrom = ({ accepted: "submitted", in_progress: "purchasing" })[request.status] || request.status;
      if (targetStatus !== request.status) assertStockupV2Transition(transitionFrom, targetStatus);
    } else {
      assertRequestTransition(request.status, targetStatus);
    }
    if (request.workflowVersion === 2 && targetStatus === "cancelled" && number(request.routePlanVersion) > 0) {
      const result = v3Service.cancelRoute(requestId, payload, context);
      return { ...result, request: getJourneyRequest(requestId, { ...context, viewAll: true }) };
    }
    if (request.workflowVersion === 2 && request.status === "draft" && targetStatus === "submitted") v2Service.refreshInventoryPlan(requestId, context);
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_requests SET status=?,assignee_id=?,assignee_name=?,version=version+1,updated_at=? WHERE id=?", [targetStatus, payload.assigneeId || request.assigneeId || userOf(context).id, payload.assigneeName || request.assigneeName || userOf(context).name, now, requestId]);
      store.run("UPDATE stockup_request_lines SET status=?,updated_at=? WHERE request_id=?", [targetStatus, now, requestId]);
      const isV2Claim = request.workflowVersion === 2 && requestedTargetStatus === "accepted" && request.status === "submitted";
      const titles = { submitted: "现货备货需求已提交", pending_acceptance: "备货需求已重新提交", accepted: "供应链已受理", needs_changes: "需求需要补充资料", rejected: "需求已驳回", cancelled: "需求已取消", draft: request.workflowVersion === 2 ? "需求已退回草稿修订" : "需求已恢复为草稿" };
      addEvent(requestId, isV2Claim ? "request_claimed" : `request_${targetStatus}`, isV2Claim ? "供应链已认领需求" : (titles[targetStatus] || "需求状态已更新"), payload.note || payload.reason || (isV2Claim ? "后续由认领人登记采购单并跟进到货" : ""), context);
      return { ok: true, request: getRequest(requestId, { ...context, viewAll: true }) };
    });
  }

  function requestLifecycleActions(request) {
    const disabled = (reason) => ({ enabled: false, reason });
    const packingIssue = packingLifecycleBlocker(store, request.id);
    if (packingIssue) return { cancel: disabled(packingIssue), rollback: disabled(packingIssue) };
    const activeShipment = store.first(`SELECT DISTINCT s.id,s.shipment_no,s.status FROM stockup_shipments s
      LEFT JOIN stockup_shipment_request_links l ON l.shipment_id=s.id
      WHERE (s.request_id=? OR l.request_id=?) AND s.status NOT IN ('voided','cancelled')
      ORDER BY s.created_at DESC LIMIT 1`, [request.id, request.id]);
    const finalStatus = ["handed_over", "overseas_received", "cost_locked", "completed", "cancelled", "rejected"].includes(request.status);
    const cancel = finalStatus
      ? disabled(request.status === "cancelled" ? "需求已作废。" : "已交接货代或已完成的需求不能直接作废，请走冲正流程。")
      : activeShipment
        ? disabled(`请先取消活动发运批次 ${String(activeShipment.shipment_no || "")}。`)
        : { enabled: true, reason: "作废后保留完整时间线，并释放尚未交接货代的库存锁定。" };

    if (request.workflowVersion !== 2) return { cancel, rollback: disabled("旧协同流程暂不支持通用回退。") };
    if (activeShipment) return { cancel, rollback: disabled(`请先取消活动发运批次 ${String(activeShipment.shipment_no || "")}。`) };
    if (finalStatus) return { cancel, rollback: disabled("当前阶段不能直接回退。") };
    const currentRoutePlan = number(request.routePlanVersion) > 0
      ? store.first("SELECT plan_status FROM stockup_route_plan_versions WHERE request_id=? AND plan_version=?", [request.id, request.routePlanVersion])
      : null;
    if (number(request.routePlanVersion) > 0) {
      if (String(currentRoutePlan?.plan_status || "") === "confirmed") {
        const linked = store.first(`SELECT reference_type,reference_no,reference_id,status FROM stockup_fulfillment_allocations
          WHERE request_id=? AND plan_version=? AND status NOT IN ('cancelled','superseded')
            AND (shipped_qty>0 OR reference_type IN ('purchase_order_line','outsourcing_order','domestic_transfer'))
          ORDER BY created_at LIMIT 1`, [request.id, request.routePlanVersion]);
        if (linked) {
          const reference = String(linked.reference_no || linked.reference_id || "");
          const label = linked.reference_type === "purchase_order_line" ? "采购单" : linked.reference_type === "outsourcing_order" ? "委外加工单" : linked.reference_type === "domestic_transfer" ? "跨仓调拨" : "已发运数量";
          return { cancel, rollback: disabled(`已关联${label}${reference ? ` ${reference}` : ""}，请先处理对应下游单据。`) };
        }
        return { cancel, rollback: { enabled: true, reason: "释放当前方案库存锁定，并退回到逐 SKU 履约方案确认。" } };
      }
      return { cancel, rollback: disabled("当前履约方案已经退回，请直接重新确认方案；如需调整数量或来源，请在方案确认页修改。") };
    }
    if (request.status === "submitted") return { cancel, rollback: { enabled: true, reason: "退回草稿，供需求提出人修改后重新提交。" } };
    if (["purchasing", "in_progress"].includes(request.status)) {
      const downstream = store.first(`SELECT
        (SELECT COUNT(*) FROM stockup_purchase_order_lines WHERE request_id=? AND status NOT IN ('cancelled','out_of_stock')) AS purchase_count,
        (SELECT COUNT(*) FROM stockup_warehouse_work_orders WHERE request_id=? AND status!='cancelled') AS warehouse_count,
        (SELECT COUNT(*) FROM stockup_execution_tasks WHERE request_id=? AND status!='terminated'
          AND (status NOT IN ('pending_assignment','pending_order') OR ordered_qty>0 OR completed_qty>0)) AS progressed_task_count`, [request.id, request.id, request.id]);
      if (number(downstream?.purchase_count) || number(downstream?.warehouse_count) || number(downstream?.progressed_task_count)) return { cancel, rollback: disabled("已产生采购/生产进度或国内仓工单，请先处理对应下游记录；如业务整体终止，可直接作废需求。") };
      return { cancel, rollback: { enabled: true, reason: "终止未形成外部单据的旧执行任务，并退回履约方案确认。" } };
    }
    if (request.status === "inspection_review") return { cancel, rollback: disabled("请在“国内仓作业”打开对应验收单并执行驳回，避免需求与仓库工单状态不一致。") };
    return { cancel, rollback: disabled("当前阶段不能直接回退；请先处理仓库、发运或外部单据。") };
  }

  function rollbackRequest(requestId, payload, context) {
    const request = getRequest(requestId, context);
    const reason = required(payload.reason, "回退原因");
    const actions = requestLifecycleActions(request);
    if (!actions.rollback.enabled) throw Object.assign(new Error(actions.rollback.reason), { statusCode: 409, code: "request_rollback_blocked" });
    const currentRoutePlan = number(request.routePlanVersion) > 0
      ? store.first("SELECT plan_status FROM stockup_route_plan_versions WHERE request_id=? AND plan_version=?", [request.id, request.routePlanVersion])
      : null;
    if (number(request.workflowVersion) === 2 && number(request.routePlanVersion) > 0 && String(currentRoutePlan?.plan_status || "") === "confirmed") {
      const result = v3Service.rollbackRoute(requestId, { ...payload, reason }, context);
      return { ...result, request: getJourneyRequest(requestId, { ...context, viewAll: true }) };
    }
    if (number(request.workflowVersion) !== 2) throw Object.assign(new Error("旧协同流程暂不支持通用回退。"), { statusCode: 409, code: "request_rollback_unsupported" });

    const targetStatus = request.status === "submitted" ? "draft"
      : ["purchasing", "in_progress"].includes(request.status) ? "submitted" : "";
    if (!targetStatus) throw Object.assign(new Error("当前阶段不能直接回退。"), { statusCode: 409, code: "request_rollback_state" });
    const now = nowIso();
    const taskSnapshot = ["purchasing", "in_progress"].includes(request.status)
      ? store.all("SELECT id,task_no,status,planned_qty,ordered_qty,completed_qty FROM stockup_execution_tasks WHERE request_id=? AND status!='terminated'", [request.id])
      : [];
    return store.transaction(() => {
      if (["purchasing", "in_progress"].includes(request.status)) store.run("UPDATE stockup_execution_tasks SET status='terminated',version=version+1,updated_at=? WHERE request_id=? AND status!='terminated'", [now, request.id]);
      store.run("UPDATE stockup_requests SET status=?,journey_stage=?,version=version+1,updated_at=? WHERE id=?", [targetStatus, targetStatus === "draft" ? "draft" : "route_planning", now, request.id]);
      store.run("UPDATE stockup_request_lines SET status=?,updated_at=? WHERE request_id=?", [targetStatus, now, request.id]);
      addEvent(request.id, "request_rolled_back", targetStatus === "draft" ? "需求已退回草稿修改" : "需求已退回重新规划", reason, context, { payload: { fromStatus: request.status, toStatus: targetStatus, terminatedTasks: taskSnapshot } });
      return { ok: true, request: getJourneyRequest(request.id, { ...context, viewAll: true }) };
    });
  }

  function createTask(payload, context) {
    const request = getRequest(payload.requestId, { ...context, viewAll: true });
    const line = request.lines.find((item) => item.id === String(payload.lineId));
    if (!line) throw Object.assign(new Error("需求产品行不存在。"), { statusCode: 404 });
    const plannedQty = number(payload.plannedQty);
    if (plannedQty <= 0) throw Object.assign(new Error("计划数量必须大于 0。"), { statusCode: 400 });
    const existingQty = request.tasks.filter((task) => task.lineId === line.id && task.status !== "terminated").reduce((sum, task) => sum + task.plannedQty, 0);
    if (existingQty + plannedQty > line.requestedQty) throw Object.assign(new Error("拆分任务的计划数量不能超过需求数量。"), { statusCode: 400 });
    const actor = userOf(context);
    const task = { id: id("spt"), taskNo: businessNo("ZX"), status: "pending_order", createdAt: nowIso() };
    return store.transaction(() => {
      store.run(`INSERT INTO stockup_execution_tasks
        (id,request_id,line_id,task_no,method,assignee_id,assignee_name,supplier_name,planned_qty,ordered_qty,completed_qty,status,expected_order_at,expected_completed_at,actual_ordered_at,actual_completed_at,exception_type,exception_note,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,0,0,?,?,?,?,?,'','',1,?,?)`, [task.id, request.id, line.id, task.taskNo, payload.method || line.method, payload.assigneeId || actor.id, payload.assigneeName || actor.name, String(payload.supplierName || ""), plannedQty, task.status, String(payload.expectedOrderAt || ""), String(payload.expectedCompletedAt || ""), "", "", task.createdAt, task.createdAt]);
      store.run("UPDATE stockup_requests SET status='in_progress',version=version+1,updated_at=? WHERE id=?", [task.createdAt, request.id]);
      store.run("UPDATE stockup_request_lines SET status='in_progress',updated_at=? WHERE id=?", [task.createdAt, line.id]);
      addEvent(request.id, "task_created", "已创建采购/生产任务", `${line.sku} · ${plannedQty} ${line.unit}`, context, { lineId: line.id, taskId: task.id });
      return { ok: true, task: taskFromRow(store.first("SELECT * FROM stockup_execution_tasks WHERE id=?", [task.id]), context.revealSupplier) };
    });
  }

  function updateTask(taskId, payload, context) {
    const raw = store.first("SELECT * FROM stockup_execution_tasks WHERE id=?", [String(taskId)]);
    if (!raw) throw Object.assign(new Error("执行任务不存在。"), { statusCode: 404 });
    const task = taskFromRow(raw, true);
    ensureVisible(requestFromRow(store.first("SELECT * FROM stockup_requests WHERE id=?", [task.requestId])), context);
    ensureLineVisible(task.lineId, context);
    if (number(payload.version, task.version) !== task.version) throw Object.assign(new Error("任务已被其他用户更新，请刷新后重试。"), { statusCode: 409, code: "version_conflict" });
    const orderedQty = payload.orderedQty == null ? task.orderedQty : number(payload.orderedQty);
    const completedQty = payload.completedQty == null ? task.completedQty : number(payload.completedQty);
    if (orderedQty < 0 || completedQty < 0 || orderedQty > task.plannedQty || completedQty > task.plannedQty) throw Object.assign(new Error("下单或完成数量不能为负数，也不能超过计划数量。"), { statusCode: 400 });
    const status = String(payload.status || task.status);
    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_execution_tasks SET ordered_qty=?,completed_qty=?,status=?,assignee_id=?,assignee_name=?,supplier_name=?,expected_order_at=?,expected_completed_at=?,actual_ordered_at=?,actual_completed_at=?,exception_type=?,exception_note=?,version=version+1,updated_at=? WHERE id=?`,
        [orderedQty, completedQty, status, String(payload.assigneeId ?? task.assigneeId), String(payload.assigneeName ?? task.assigneeName), String(payload.supplierName ?? task.supplierName), String(payload.expectedOrderAt ?? task.expectedOrderAt), String(payload.expectedCompletedAt ?? task.expectedCompletedAt), String(payload.actualOrderedAt ?? task.actualOrderedAt), String(payload.actualCompletedAt ?? task.actualCompletedAt), String(payload.exceptionType ?? task.exceptionType), String(payload.exceptionNote ?? task.exceptionNote), now, taskId]);
      if (payload.exceptionType) store.run("UPDATE stockup_requests SET exception_count=exception_count+1,updated_at=? WHERE id=?", [now, task.requestId]);
      addEvent(task.requestId, "task_progress", `执行进度更新：${status}`, payload.note || `${orderedQty} 已下单，${completedQty} 已完成`, context, { lineId: task.lineId, taskId });
      refreshRequestStatus(task.requestId);
      return { ok: true, task: taskFromRow(store.first("SELECT * FROM stockup_execution_tasks WHERE id=?", [taskId]), context.revealSupplier) };
    });
  }

  function refreshRequestStatus(requestId) {
    const row = store.first("SELECT * FROM stockup_requests WHERE id=?", [requestId]);
    if (!row) return;
    const tasks = store.all("SELECT status FROM stockup_execution_tasks WHERE request_id=? AND status!='terminated'", [requestId]);
    const requestedQty = number(store.first("SELECT SUM(requested_qty) AS value FROM stockup_request_lines WHERE request_id=?", [requestId])?.value);
    const shippedQty = number(store.first(`SELECT SUM(sl.shipped_qty) AS value FROM stockup_shipment_lines sl JOIN stockup_shipments s ON s.id=sl.shipment_id WHERE s.status!='voided' AND (sl.request_id=? OR (COALESCE(sl.request_id,'')='' AND s.request_id=?))`, [requestId, requestId])?.value);
    const received = store.first(`SELECT SUM(rl.received_qty) AS received,SUM(rl.good_qty) AS good FROM stockup_receipt_lines rl JOIN stockup_shipment_lines sl ON sl.id=rl.shipment_line_id JOIN stockup_shipments s ON s.id=sl.shipment_id WHERE (sl.request_id=? OR (COALESCE(sl.request_id,'')='' AND s.request_id=?))`, [requestId, requestId]) || {};
    const totalReceipts = number(store.first(`SELECT COUNT(DISTINCT rl.receipt_id) AS count FROM stockup_receipt_lines rl JOIN stockup_shipment_lines sl ON sl.id=rl.shipment_line_id JOIN stockup_shipments s ON s.id=sl.shipment_id WHERE sl.request_id=? OR (COALESCE(sl.request_id,'')='' AND s.request_id=?)`, [requestId, requestId])?.count);
    const lockedReceipts = number(store.first(`SELECT COUNT(DISTINCT cv.receipt_id) AS count FROM stockup_cost_versions cv WHERE cv.status='locked' AND cv.receipt_id IN (SELECT rl.receipt_id FROM stockup_receipt_lines rl JOIN stockup_shipment_lines sl ON sl.id=rl.shipment_line_id JOIN stockup_shipments s ON s.id=sl.shipment_id WHERE sl.request_id=? OR (COALESCE(sl.request_id,'')='' AND s.request_id=?))`, [requestId, requestId])?.count);
    const next = deriveRequestStatus({ currentStatus: String(row.status), taskStatuses: tasks.map((item) => String(item.status)), requestedQty, shippedQty, receivedQty: number(received.received), goodQty: number(received.good), costsLocked: totalReceipts > 0 && lockedReceipts === totalReceipts });
    if (next !== row.status) store.run("UPDATE stockup_requests SET status=?,version=version+1,updated_at=? WHERE id=?", [next, nowIso(), requestId]);
  }

  function listTasks(filters = {}, context = {}) {
    const where = [];
    const params = [];
    if (filters.status) { where.push("t.status=?"); params.push(String(filters.status)); }
    if (!context.viewAll) { where.push("r.requester_id=?"); params.push(userOf(context).id); }
    if (context.warehouseIds?.length) { where.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); params.push(...context.warehouseIds); }
    if (context.countries?.length) { where.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); params.push(...context.countries); }
    if (context.skus?.length) { where.push(`t.line_id IN (SELECT id FROM stockup_request_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); params.push(...context.skus); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    return { ok: true, tasks: store.all(`SELECT t.* FROM stockup_execution_tasks t JOIN stockup_requests r ON r.id=t.request_id ${clause} ORDER BY t.updated_at DESC LIMIT 200`, params).map((row) => taskFromRow(row, context.revealSupplier)) };
  }

  function createShipment(payload, context) {
    const lines = Array.isArray(payload.lines) ? payload.lines : [];
    if (!lines.length) throw Object.assign(new Error("请至少选择一个发运产品。"), { statusCode: 400 });
    const requestIds = [...new Set([...(Array.isArray(payload.requestIds) ? payload.requestIds : []), payload.requestId, ...lines.map((line) => line.requestId)].filter((value) => value != null && String(value).trim()).map(String))];
    const requests = requestIds.map((requestId) => getRequest(requestId, { ...context, viewAll: true }));
    for (const request of requests) assertNoSubmittedPackingDraft(store, request.id);
    if (!requests.length) throw Object.assign(new Error("请选择至少一个备货需求。"), { statusCode: 400 });
    const request = requests[0];
    if (requests.some((item) => item.destinationWarehouseId !== request.destinationWarehouseId || item.destinationCountry !== request.destinationCountry)) throw Object.assign(new Error("合并发运的备货需求必须发往同一个目的仓。"), { statusCode: 400, code: "mixed_destination" });
    const shipmentId = id("sps");
    const now = nowIso();
    return store.transaction(() => {
      store.run(`INSERT INTO stockup_shipments
        (id,request_id,shipment_no,origin_warehouse,origin_warehouse_id,origin_address,destination_warehouse_id,destination_warehouse_name,destination_country,destination_address,destination_contact_name,destination_contact_phone,carrier,transport_mode,tracking_no,etd,eta,actual_shipped_at,status,packages,total_weight_kg,total_volume_m3,chargeable_weight_kg,note,box_mark,inventory_movement_id,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [shipmentId, request.id, businessNo("FY"), String(payload.originWarehouse || ""), String(payload.originWarehouseId || ""), String(payload.originAddress || ""), request.destinationWarehouseId, request.destinationWarehouseName, request.destinationCountry, String(payload.destinationAddress || ""), String(payload.destinationContactName || ""), String(payload.destinationContactPhone || ""), String(payload.carrier || ""), String(payload.transportMode || "海运"), optionalTrackingNumber(payload.trackingNo), String(payload.etd || ""), String(payload.eta || ""), "", "draft", number(payload.packages), number(payload.totalWeightKg), number(payload.totalVolumeM3), number(payload.chargeableWeightKg), String(payload.note || ""), String(payload.boxMark || ""), "", 1, now, now]);
      requests.forEach((item) => store.run("INSERT OR IGNORE INTO stockup_shipment_request_links (shipment_id,request_id,created_at) VALUES (?,?,?)", [shipmentId, item.id, now]));
      for (const input of lines) {
        const taskRow = store.first("SELECT * FROM stockup_execution_tasks WHERE id=?", [String(input.taskId)]);
        const task = taskRow ? taskFromRow(taskRow, true) : null;
        const sourceRequest = requests.find((item) => item.id === task?.requestId);
        const line = sourceRequest?.lines.find((item) => item.id === task?.lineId);
        const qty = number(input.shippedQty);
        if (!task || !line || qty <= 0) throw Object.assign(new Error("发运产品或数量无效。"), { statusCode: 400 });
        const previouslyShipped = number(store.first("SELECT SUM(shipped_qty) AS value FROM stockup_shipment_lines WHERE task_id=? AND shipment_id IN (SELECT id FROM stockup_shipments WHERE status!='voided')", [task.id])?.value);
        if (previouslyShipped + qty > task.completedQty) throw Object.assign(new Error(`${line.sku} 发运数量超过已完成数量。`), { statusCode: 400 });
        store.run(`INSERT INTO stockup_shipment_lines (id,shipment_id,request_id,task_id,line_id,sku,product_name,image_url,shipped_qty,unit,base_unit_cost_cny,weight_kg,volume_m3,carton_count,units_per_carton,carton_length_cm,carton_width_cm,carton_height_cm,carton_weight_kg) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [id("spl"), shipmentId, sourceRequest.id, task.id, line.id, line.sku, line.productName, line.imageUrl, qty, line.unit, number(input.baseUnitCostCny ?? line.targetUnitCostCny), number(input.weightKg), number(input.volumeM3), number(input.cartonCount), number(input.unitsPerCarton), number(input.cartonLengthCm), number(input.cartonWidthCm), number(input.cartonHeightCm), number(input.cartonWeightKg)]);
      }
      requests.forEach((item) => addEvent(item.id, "shipment_created", "已创建合并发运批次", `目的仓：${request.destinationWarehouseName}`, context, { shipmentId }));
      return { ok: true, shipment: hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipmentId])) };
    });
  }

  function dispatchShipment(shipmentId, payload, context) {
    const shipment = ensureShipmentVisible(shipmentId, context);
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_shipments SET carrier=?,transport_mode=?,tracking_no=?,etd=?,eta=?,actual_shipped_at=?,inventory_movement_id=?,status='shipped',version=version+1,updated_at=? WHERE id=?", [required(payload.carrier ?? shipment.carrier, "承运商"), String(payload.transportMode ?? shipment.transportMode), required(payload.trackingNo ?? shipment.trackingNo, "物流单号"), String(payload.etd ?? shipment.etd), required(payload.eta ?? shipment.eta, "预计到仓时间"), String(payload.actualShippedAt || now), String(payload.inventoryMovementId || shipment.inventoryMovementId || ""), now, shipmentId]);
      store.run("UPDATE stockup_execution_tasks SET status='shipped',version=version+1,updated_at=? WHERE id IN (SELECT task_id FROM stockup_shipment_lines WHERE shipment_id=?)", [now, shipmentId]);
      const linkedRequestIds = hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipmentId])).requestIds;
      linkedRequestIds.forEach((requestId) => {
        addEvent(requestId, "shipment_dispatched", "货物已发运", `${payload.transportMode || shipment.transportMode} · ${payload.trackingNo || shipment.trackingNo} · 预计 ${payload.eta || shipment.eta} 到仓`, context, { shipmentId });
        refreshRequestStatus(requestId);
      });
      return { ok: true, shipment: hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipmentId])) };
    });
  }

  function updateShipment(shipmentId, payload, context) {
    const shipment = getShipment(shipmentId, context);
    if (!['draft', 'shipped'].includes(shipment.status)) throw Object.assign(new Error('已到仓或已作废的发运批次不能再修改。'), { statusCode: 409 });
    if (number(payload.version, shipment.version) !== shipment.version) throw Object.assign(new Error('发运批次已被其他用户更新，请刷新后重试。'), { statusCode: 409, code: 'version_conflict', latest: shipment });

    const requestedCarrier = String(payload.carrier ?? shipment.carrier);
    const requestedTransportMode = String(payload.transportMode ?? shipment.transportMode);
    const requestedTrackingNo = String(payload.trackingNo ?? shipment.trackingNo);
    const requestedEtd = String(payload.etd ?? shipment.etd);
    if (shipment.wmsOrderNo && (
      requestedCarrier !== shipment.carrier
      || requestedTransportMode !== shipment.transportMode
      || requestedTrackingNo !== shipment.trackingNo
      || requestedEtd !== shipment.etd
    )) throw Object.assign(new Error('仓库单据已经创建，承运商、运输方式、物流单号和发出时间不能再修改。'), { statusCode: 409, code: 'wms_order_locked' });

    const inputLines = Array.isArray(payload.lines) ? payload.lines : null;
    let totals = {
      packages: shipment.packages,
      totalWeightKg: shipment.totalWeightKg,
      totalVolumeM3: shipment.totalVolumeM3,
      chargeableWeightKg: shipment.chargeableWeightKg,
    };
    const updates = [];
    if (inputLines) {
      if (inputLines.length !== shipment.lines.length) throw Object.assign(new Error('编辑发运时不能新增或删除产品。'), { statusCode: 400 });
      const byId = new Map(shipment.lines.map((line) => [line.id, line]));
      for (const input of inputLines) {
        const source = byId.get(String(input.id || input.shipmentLineId || ''));
        if (!source) throw Object.assign(new Error('发运产品与原批次不一致，请刷新后重试。'), { statusCode: 400 });
        if (input.shippedQty != null && number(input.shippedQty) !== source.shippedQty) throw Object.assign(new Error('已扣减库存的发运数量不能修改。'), { statusCode: 409, code: 'inventory_quantity_locked' });
        const cartonCount = Math.max(0, number(input.cartonCount, source.cartonCount));
        const unitsPerCarton = Math.max(0, number(input.unitsPerCarton, source.unitsPerCarton));
        const cartonLengthCm = Math.max(0, number(input.cartonLengthCm, source.cartonLengthCm));
        const cartonWidthCm = Math.max(0, number(input.cartonWidthCm, source.cartonWidthCm));
        const cartonHeightCm = Math.max(0, number(input.cartonHeightCm, source.cartonHeightCm));
        const cartonWeightKg = Math.max(0, number(input.cartonWeightKg, source.cartonWeightKg));
        const weightKg = cartonCount * cartonWeightKg;
        const volumeM3 = cartonCount * cartonLengthCm * cartonWidthCm * cartonHeightCm / 1_000_000;
        updates.push({ id: source.id, cartonCount, unitsPerCarton, cartonLengthCm, cartonWidthCm, cartonHeightCm, cartonWeightKg, weightKg, volumeM3 });
      }
      totals = {
        packages: updates.reduce((sum, line) => sum + line.cartonCount, 0),
        totalWeightKg: updates.reduce((sum, line) => sum + line.weightKg, 0),
        totalVolumeM3: updates.reduce((sum, line) => sum + line.volumeM3, 0),
        chargeableWeightKg: 0,
      };
      totals.chargeableWeightKg = Math.max(totals.totalWeightKg, totals.totalVolumeM3 * 167);
    }

    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_shipments SET destination_address=?,destination_contact_name=?,destination_contact_phone=?,carrier=?,transport_mode=?,tracking_no=?,etd=?,eta=?,note=?,box_mark=?,packages=?,total_weight_kg=?,total_volume_m3=?,chargeable_weight_kg=?,version=version+1,updated_at=? WHERE id=?`, [
        String(payload.destinationAddress ?? shipment.destinationAddress), String(payload.destinationContactName ?? shipment.destinationContactName), String(payload.destinationContactPhone ?? shipment.destinationContactPhone),
        requestedCarrier, requestedTransportMode, requestedTrackingNo, requestedEtd, String(payload.eta ?? shipment.eta), String(payload.note ?? shipment.note), String(payload.boxMark ?? shipment.boxMark),
        totals.packages, totals.totalWeightKg, totals.totalVolumeM3, totals.chargeableWeightKg, now, shipment.id,
      ]);
      for (const line of updates) store.run(`UPDATE stockup_shipment_lines SET carton_count=?,units_per_carton=?,carton_length_cm=?,carton_width_cm=?,carton_height_cm=?,carton_weight_kg=?,weight_kg=?,volume_m3=? WHERE id=?`, [line.cartonCount, line.unitsPerCarton, line.cartonLengthCm, line.cartonWidthCm, line.cartonHeightCm, line.cartonWeightKg, line.weightKg, line.volumeM3, line.id]);
      for (const requestId of shipment.requestIds || [shipment.requestId]) addEvent(requestId, 'shipment_updated', '发运信息已更新', `${shipment.shipmentNo} · ${shipment.destinationWarehouseName}`, context, { shipmentId: shipment.id });
      return { ok: true, shipment: hydrateShipment(store.first('SELECT * FROM stockup_shipments WHERE id=?', [shipment.id])) };
    });
  }

  function beginShipmentWmsPush(shipmentId, metadata, context) {
    const shipment = getShipment(shipmentId, context);
    if (shipment.workflowVersion === 2) {
      const recovery = shipment.wmsPushStatus === "voided" && ["wms_created", "instruction_issued", "handed_over"].includes(shipment.status);
      if (shipment.status !== "inventory_reserved" && !recovery) throw Object.assign(new Error("只有已锁定国内库存的批次，或已登记外部 WMS 单被删除的批次，才能创建海外仓备货单。"), { statusCode: 409, code: "wms_requires_inventory_reservation" });
      const missingSku = store.first(`SELECT sl.product_name FROM stockup_shipment_lines sl LEFT JOIN stockup_product_refs pr ON pr.id=sl.product_ref_id WHERE sl.shipment_id=? AND (COALESCE(pr.formal_sku,'')='' OR pr.coding_status!='coded') LIMIT 1`, [shipment.id]);
      if (missingSku) throw Object.assign(new Error(`${String(missingSku.product_name || "商品")} 尚未绑定正式 SKU，不能创建海外仓备货单。`), { statusCode: 409, code: "formal_sku_required" });
      const reservation = store.first("SELECT status FROM stockup_inventory_reservations WHERE shipment_id=?", [shipment.id]);
      const requiredReservationStatus = shipment.status === "handed_over" ? "committed" : "reserved";
      if (String(reservation?.status || "") !== requiredReservationStatus) throw Object.assign(new Error(recovery ? "当前出运批次的库存状态与业务状态不一致，已阻止重建 WMS 单。" : "国内库存预约已失效，请重新创建出运计划。"), { statusCode: 409, code: "inventory_reservation_inactive" });
    } else if (shipment.status !== "shipped") throw Object.assign(new Error("只有已发出的批次才能创建仓库单据。"), { statusCode: 409 });
    if (shipment.wmsPushStatus !== "voided" && (shipment.wmsOrderNo || shipment.wmsPushStatus === "pushed")) return { alreadyCreated: true, shipment };
    if (shipment.wmsPushStatus === "pushing") throw Object.assign(new Error("仓库单据正在创建，请勿重复点击。"), { statusCode: 409 });
    if (shipment.wmsPushStatus === "needs_manual_check") throw Object.assign(new Error("上次建单结果不明确，请先到仓库系统按发运单号核对，不能自动重试。"), { statusCode: 409, code: "wms_manual_check_required" });
    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_shipments SET tracking_no=?,wms_provider_id=?,wms_document_type=?,wms_push_status='pushing',wms_order_no=NULL,wms_push_error='',wms_push_attempts=wms_push_attempts+1,version=version+1,updated_at=? WHERE id=?`, [optionalTrackingNumber(shipment.trackingNo), String(metadata.providerId || ""), String(metadata.documentType || ""), now, shipment.id]);
      return { alreadyCreated: false, shipment: hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipment.id])) };
    });
  }

  function completeShipmentWmsPush(shipmentId, result, context) {
    const shipment = getShipment(shipmentId, context);
    const orderNo = required(result.orderNo, '仓库单号');
    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_shipments SET wms_push_status='pushed',wms_order_no=?,wms_push_error='',wms_pushed_at=?,wms_pushed_by=?,status=CASE WHEN workflow_version=2 AND status='inventory_reserved' THEN 'wms_created' ELSE status END,version=version+1,updated_at=? WHERE id=?`, [orderNo, now, userOf(context).name, now, shipment.id]);
      for (const requestId of shipment.requestIds || [shipment.requestId]) {
        if (shipment.workflowVersion === 2 && shipment.status === "inventory_reserved") store.run("UPDATE stockup_requests SET status='wms_created',version=version+1,updated_at=? WHERE id=?", [now, requestId]);
        addEvent(requestId, shipment.status === "inventory_reserved" ? 'wms_order_created' : 'wms_order_rebuilt', `${result.documentLabel || '仓库单据'}${shipment.status === "inventory_reserved" ? "已创建" : "已重建"}`, `${orderNo} · ${shipment.destinationWarehouseName}`, context, { shipmentId: shipment.id, payload: { orderNo, previousOrderNo: shipment.wmsOrderNo || "" } });
      }
      return { ok: true, alreadyCreated: false, shipment: hydrateShipment(store.first('SELECT * FROM stockup_shipments WHERE id=?', [shipment.id])) };
    });
  }

  function failShipmentWmsPush(shipmentId, failure, context) {
    const shipment = getShipment(shipmentId, context);
    const status = failure.ambiguous ? 'needs_manual_check' : 'failed';
    const message = String(failure.message || '仓库建单失败');
    const now = nowIso();
    return store.transaction(() => {
      store.run('UPDATE stockup_shipments SET wms_push_status=?,wms_push_error=?,version=version+1,updated_at=? WHERE id=?', [status, message, now, shipment.id]);
      return { ok: false, shipment: hydrateShipment(store.first('SELECT * FROM stockup_shipments WHERE id=?', [shipment.id])) };
    });
  }

  function voidShipmentWmsOrder(shipmentId, result, context) {
    const shipment = getShipment(shipmentId, context);
    if (!shipment.wmsOrderNo || !["pushed", "voided"].includes(shipment.wmsPushStatus)) {
      throw Object.assign(new Error("当前发运批次没有可撤回的仓库单据。"), { statusCode: 409 });
    }
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_shipments SET wms_push_status='voided',wms_push_error='',status=CASE WHEN workflow_version=2 THEN 'inventory_reserved' ELSE status END,version=version+1,updated_at=? WHERE id=?", [now, shipment.id]);
      for (const requestId of shipment.requestIds || [shipment.requestId]) {
        if (shipment.workflowVersion === 2) store.run("UPDATE stockup_requests SET status='inventory_reserved',version=version+1,updated_at=? WHERE id=?", [now, requestId]);
        addEvent(requestId, "wms_order_voided", `${result.documentLabel || "仓库单据"}已作废`, `${shipment.wmsOrderNo} · ${shipment.destinationWarehouseName}`, context, { shipmentId: shipment.id, payload: { orderNo: shipment.wmsOrderNo } });
      }
      return { ok: true, alreadyCancelled: Boolean(result.alreadyCancelled), shipment: hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipment.id])) };
    });
  }

  function reconcileDeletedShipmentWmsOrder(shipmentId, payload, context) {
    const shipment = getShipment(shipmentId, context);
    if (shipment.workflowVersion !== 2 || !["wms_created", "instruction_issued", "handed_over"].includes(shipment.status)) {
      throw Object.assign(new Error("只有已创建 WMS 单且尚未到仓的 V2 出运批次可以登记外部删除。"), { statusCode: 409, code: "wms_reconcile_state_invalid" });
    }
    if (shipment.wmsPushStatus !== "pushed" || !shipment.wmsOrderNo) {
      throw Object.assign(new Error("当前批次没有可登记为外部删除的 WMS 单。"), { statusCode: 409, code: "wms_reconcile_order_missing" });
    }
    const expectedOrderNo = required(payload?.expectedOrderNo, "原 WMS 单号");
    if (expectedOrderNo !== shipment.wmsOrderNo) {
      throw Object.assign(new Error("WMS 单号已变化，请刷新后重新操作。"), { statusCode: 409, code: "wms_reconcile_order_conflict" });
    }
    const reason = required(payload?.reason, "删除原因");
    const reservation = store.first("SELECT status FROM stockup_inventory_reservations WHERE shipment_id=?", [shipment.id]);
    const requiredReservationStatus = shipment.status === "handed_over" ? "committed" : "reserved";
    if (String(reservation?.status || "") !== requiredReservationStatus) {
      throw Object.assign(new Error("库存状态与出运状态不一致，已阻止重建操作。"), { statusCode: 409, code: "wms_reconcile_inventory_conflict" });
    }
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_shipments SET wms_push_status='voided',wms_push_error=?,version=version+1,updated_at=? WHERE id=?", [`外部 WMS 已删除原单 ${shipment.wmsOrderNo}：${reason}`, now, shipment.id]);
      for (const requestId of shipment.requestIds || [shipment.requestId]) addEvent(requestId, "wms_order_deleted_externally", "外部 WMS 单已删除，等待原状态重建", `${shipment.wmsOrderNo} · ${reason}`, context, { shipmentId: shipment.id, payload: { orderNo: shipment.wmsOrderNo, reason, preservedStatus: shipment.status } });
      return { ok: true, preservedStatus: shipment.status, shipment: hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipment.id])) };
    });
  }

  function listShipments(filters = {}, context = {}) {
    const where = [];
    const params = [];
    if (filters.status) { where.push("s.status=?"); params.push(String(filters.status)); }
    if (!context.viewAll) { where.push("r.requester_id=?"); params.push(userOf(context).id); }
    if (context.warehouseIds?.length) { where.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); params.push(...context.warehouseIds); }
    if (context.countries?.length) { where.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); params.push(...context.countries); }
    if (context.skus?.length) { where.push(`s.id IN (SELECT shipment_id FROM stockup_shipment_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); params.push(...context.skus); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const source = `FROM stockup_shipments s JOIN stockup_requests r ON r.id=s.request_id ${clause}`;
    if (filters.mode === "workbench-counts") {
      return { ok: true, total: number(store.first(`SELECT COUNT(*) AS count ${source}`, params)?.count) };
    }
    const shipments = store.all(`SELECT s.* ${source} ORDER BY s.updated_at DESC LIMIT 200`, params).map(hydrateShipment);
    return { ok: true, shipments };
  }

  function getShipment(shipmentId, context = {}) {
    const shipment = ensureShipmentVisible(shipmentId, context);
    return hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipment.id]));
  }

  function confirmReceipt(payload, context) {
    const shipment = ensureShipmentVisible(payload.shipmentId, context);
    const receivableStatuses = shipment.workflowVersion === 2 ? ["handed_over"] : ["shipped"];
    if (!receivableStatuses.includes(shipment.status)) throw Object.assign(new Error("只有已交接发运的批次可以确认到仓。"), { statusCode: 409 });
    const shipmentLines = store.all("SELECT * FROM stockup_shipment_lines WHERE shipment_id=?", [shipment.id]);
    const inputLines = Array.isArray(payload.lines) ? payload.lines : [];
    const receiptId = id("src");
    const now = nowIso();
    return store.transaction(() => {
      store.run(`INSERT INTO stockup_receipts (id,request_id,shipment_id,receipt_no,warehouse_id,warehouse_name,wms_inbound_no,arrived_at,shelved_at,status,note,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,'received',?,1,?,?)`, [receiptId, shipment.requestId, shipment.id, businessNo("SH"), shipment.destinationWarehouseId, shipment.destinationWarehouseName, String(payload.wmsInboundNo || ""), required(payload.arrivedAt, "实际到仓时间"), String(payload.shelvedAt || ""), String(payload.note || ""), now, now]);
      let hasDifference = false;
      for (const input of inputLines) {
        const source = shipmentLines.find((item) => String(item.id) === String(input.shipmentLineId));
        if (!source) throw Object.assign(new Error("收货明细与发运明细不匹配。"), { statusCode: 400 });
        const expectedQty = number(input.expectedQty, number(source.shipped_qty));
        const values = { expectedQty, receivedQty: number(input.receivedQty), goodQty: number(input.goodQty), damagedQty: number(input.damagedQty), shortageQty: number(input.shortageQty), pendingQty: number(input.pendingQty) };
        assertReceiptQuantities(values);
        hasDifference ||= values.damagedQty > 0 || values.shortageQty > 0 || values.pendingQty > 0;
        store.run(`INSERT INTO stockup_receipt_lines (id,receipt_id,shipment_line_id,line_id,sku,product_name,expected_qty,received_qty,good_qty,damaged_qty,shortage_qty,pending_qty,shelved_qty,unit,exception_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [id("srlc"), receiptId, source.id, source.line_id, source.sku, source.product_name, values.expectedQty, values.receivedQty, values.goodQty, values.damagedQty, values.shortageQty, values.pendingQty, number(input.shelvedQty), source.unit, String(input.exceptionNote || "")]);
        store.run("UPDATE stockup_request_lines SET fulfilled_qty=fulfilled_qty+?,updated_at=? WHERE id=?", [values.goodQty, now, source.line_id]);
      }
      store.run("UPDATE stockup_shipments SET status=CASE WHEN workflow_version=2 THEN 'overseas_received' ELSE 'arrived' END,version=version+1,updated_at=? WHERE id=?", [now, shipment.id]);
      const linkedRequestIds = hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [shipment.id])).requestIds;
      linkedRequestIds.forEach((requestId) => {
        if (hasDifference) store.run("UPDATE stockup_requests SET exception_count=exception_count+1,updated_at=? WHERE id=?", [now, requestId]);
        if (shipment.workflowVersion === 2) store.run("UPDATE stockup_requests SET status='overseas_received',version=version+1,updated_at=? WHERE id=?", [now, requestId]);
        addEvent(requestId, "receipt_confirmed", hasDifference ? "货物已到仓，存在收货差异" : "货物已到仓", `${shipment.destinationWarehouseName} · ${payload.arrivedAt}`, context, { shipmentId: shipment.id, receiptId });
        if (shipment.workflowVersion !== 2) refreshRequestStatus(requestId);
      });
      return { ok: true, receipt: receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [receiptId])), hasDifference };
    });
  }

  function listReceipts(filters = {}, context = {}) {
    const where = [];
    const params = [];
    if (filters.status) { where.push("rc.status=?"); params.push(String(filters.status)); }
    const lifecycle = String(filters.lifecycle || "active");
    if (lifecycle !== "all") { where.push("COALESCE(rc.lifecycle_status,'active')=?"); params.push(lifecycle); }
    if (!context.viewAll) { where.push("r.requester_id=?"); params.push(userOf(context).id); }
    if (context.warehouseIds?.length) { where.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); params.push(...context.warehouseIds); }
    if (context.countries?.length) { where.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); params.push(...context.countries); }
    if (context.skus?.length) { where.push(`rc.id IN (SELECT receipt_id FROM stockup_receipt_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); params.push(...context.skus); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    return { ok: true, receipts: store.all(`SELECT rc.* FROM stockup_receipts rc JOIN stockup_requests r ON r.id=rc.request_id ${clause} ORDER BY rc.arrived_at DESC LIMIT 200`, params).map(receiptFromRow) };
  }

  function reconciliationFacts(filters = {}, context = {}) {
    const receiptWhere = ["COALESCE(rc.lifecycle_status,'active')!='deleted'"];
    const receiptParams = [];
    if (filters.from) { receiptWhere.push("substr(rc.arrived_at,1,10)>=?"); receiptParams.push(String(filters.from)); }
    if (filters.to) { receiptWhere.push("substr(rc.arrived_at,1,10)<=?"); receiptParams.push(String(filters.to)); }
    if (context.warehouseIds?.length) { receiptWhere.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); receiptParams.push(...context.warehouseIds); }
    if (context.countries?.length) { receiptWhere.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); receiptParams.push(...context.countries); }
    if (context.skus?.length) { receiptWhere.push(`UPPER(rl.sku) IN (${context.skus.map(() => "?").join(",")})`); receiptParams.push(...context.skus); }
    const inboundReceipts = store.all(`SELECT rc.id,rc.receipt_no,rc.warehouse_id,rc.warehouse_name,rc.wms_inbound_no,rc.arrived_at,rc.shelved_at,rc.status,
        r.destination_country,rl.sku,rl.product_name,rl.expected_qty,rl.received_qty,rl.good_qty,rl.damaged_qty,rl.shortage_qty,rl.pending_qty,rl.shelved_qty,rl.unit
      FROM stockup_receipts rc
      JOIN stockup_requests r ON r.id=rc.request_id
      JOIN stockup_receipt_lines rl ON rl.receipt_id=rc.id
      WHERE ${receiptWhere.join(" AND ")}
      ORDER BY rc.arrived_at DESC,rc.id,rl.sku`, receiptParams).map((row) => ({
        id: `${String(row.id)}::${String(row.sku)}`,
        receiptId: String(row.id), receiptNo: String(row.receipt_no), warehouseId: String(row.warehouse_id || ""), warehouseName: String(row.warehouse_name || ""),
        country: String(row.destination_country || ""), wmsInboundNo: String(row.wms_inbound_no || ""), arrivedAt: String(row.arrived_at || ""), shelvedAt: String(row.shelved_at || ""),
        status: String(row.status || ""), sku: String(row.sku || ""), productName: String(row.product_name || ""), expectedQty: number(row.expected_qty),
        receivedQty: number(row.received_qty), goodQty: number(row.good_qty), damagedQty: number(row.damaged_qty), shortageQty: number(row.shortage_qty),
        pendingQty: number(row.pending_qty), shelvedQty: number(row.shelved_qty), unit: String(row.unit || "件"),
      }));

    const shipmentWhere = ["s.status='shipped'"];
    const shipmentParams = [];
    if (filters.from) { shipmentWhere.push("substr(s.actual_shipped_at,1,10)>=?"); shipmentParams.push(String(filters.from)); }
    if (filters.to) { shipmentWhere.push("substr(s.actual_shipped_at,1,10)<=?"); shipmentParams.push(String(filters.to)); }
    if (context.warehouseIds?.length) { shipmentWhere.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); shipmentParams.push(...context.warehouseIds); }
    if (context.countries?.length) { shipmentWhere.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); shipmentParams.push(...context.countries); }
    if (context.skus?.length) { shipmentWhere.push(`UPPER(sl.sku) IN (${context.skus.map(() => "?").join(",")})`); shipmentParams.push(...context.skus); }
    const inboundShipments = store.all(`SELECT s.id,s.shipment_no,s.destination_warehouse_id,s.destination_warehouse_name,s.destination_country,s.tracking_no,s.eta,s.actual_shipped_at,
        sl.sku,sl.product_name,sl.shipped_qty,sl.unit
      FROM stockup_shipments s
      JOIN stockup_requests r ON r.id=s.request_id
      JOIN stockup_shipment_lines sl ON sl.shipment_id=s.id
      WHERE ${shipmentWhere.join(" AND ")}
      ORDER BY s.actual_shipped_at DESC,s.id,sl.sku`, shipmentParams).map((row) => ({
        id: `${String(row.id)}::${String(row.sku)}`,
        shipmentId: String(row.id), shipmentNo: String(row.shipment_no), warehouseId: String(row.destination_warehouse_id || ""), warehouseName: String(row.destination_warehouse_name || ""),
        country: String(row.destination_country || ""), trackingNo: String(row.tracking_no || ""), eta: String(row.eta || ""), actualShippedAt: String(row.actual_shipped_at || ""),
        sku: String(row.sku || ""), productName: String(row.product_name || ""), quantity: number(row.shipped_qty), unit: String(row.unit || "件"),
      }));
    return { inboundReceipts, inboundShipments };
  }

  function updateReceiptLifecycle(receiptId, action, context) {
    const receipt = receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [String(receiptId)]));
    if (!receipt) throw Object.assign(new Error("收货批次不存在。"), { statusCode: 404 });
    ensureShipmentVisible(receipt.shipmentId, { ...context, viewAll: true, viewCost: true });
    const transitions = {
      archive: { from: "active", to: "archived" },
      activate: { from: "archived", to: "active" },
      delete: { from: "archived", to: "deleted" },
      restore: { from: "deleted", to: "archived" },
    };
    const transition = transitions[action];
    if (!transition) throw Object.assign(new Error("不支持的批次状态操作。"), { statusCode: 400 });
    if (receipt.lifecycleStatus !== transition.from) throw Object.assign(new Error("当前批次状态不允许执行该操作，请刷新后重试。"), { statusCode: 409 });
    if (action === "archive" && receipt.status !== "costed") throw Object.assign(new Error("只有已完成成本锁定的批次可以归档。"), { statusCode: 409 });
    const now = nowIso();
    const actor = userOf(context).id;
    return store.transaction(() => {
      if (action === "archive") store.run("UPDATE stockup_receipts SET lifecycle_status='archived',archived_at=?,archived_by=?,deleted_at='',deleted_by='',version=version+1,updated_at=? WHERE id=?", [now, actor, now, receipt.id]);
      if (action === "activate") store.run("UPDATE stockup_receipts SET lifecycle_status='active',archived_at='',archived_by='',version=version+1,updated_at=? WHERE id=?", [now, receipt.id]);
      if (action === "delete") store.run("UPDATE stockup_receipts SET lifecycle_status='deleted',deleted_at=?,deleted_by=?,version=version+1,updated_at=? WHERE id=?", [now, actor, now, receipt.id]);
      if (action === "restore") store.run("UPDATE stockup_receipts SET lifecycle_status='archived',deleted_at='',deleted_by='',version=version+1,updated_at=? WHERE id=?", [now, receipt.id]);
      addEvent(receipt.requestId, `cost_${action}`, { archive: "成本批次已归档", activate: "成本批次已取消归档", delete: "成本批次已移入回收站", restore: "成本批次已从回收站恢复" }[action], receipt.receiptNo, context, { receiptId: receipt.id, visibility: "cost_only" });
      return { ok: true, receipt: receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [receipt.id])) };
    });
  }

  function addCostItem(payload, context) {
    const receipt = receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [String(payload.receiptId)]));
    if (!receipt) throw Object.assign(new Error("收货批次不存在。"), { statusCode: 404 });
    if (receipt.lifecycleStatus !== "active") throw Object.assign(new Error("归档或回收站中的成本批次不能新增费用，请先恢复。"), { statusCode: 409 });
    if (receipt.status === "costed") throw Object.assign(new Error("成本已锁定，请先发起调整版后再修改费用。"), { statusCode: 409 });
    ensureShipmentVisible(receipt.shipmentId, context);
    const originalAmount = number(payload.originalAmount);
    const exchangeRate = number(payload.exchangeRate, 1);
    if (!exchangeRate || originalAmount < 0) throw Object.assign(new Error("费用金额或汇率无效。"), { statusCode: 400 });
    const now = nowIso();
    const itemId = id("sci");
    return store.transaction(() => {
      store.run(`INSERT INTO stockup_cost_items (id,request_id,shipment_id,receipt_id,category,name,stage,vendor,invoice_no,occurred_at,original_amount,currency,exchange_rate,amount_cny,included,allocation_method,note,status,created_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'recorded',?,?,?)`, [itemId, receipt.requestId, receipt.shipmentId, receipt.id, required(payload.category, "费用分类"), required(payload.name || payload.category, "费用名称"), String(payload.stage || "实际"), String(payload.vendor || ""), String(payload.invoiceNo || ""), String(payload.occurredAt || now.slice(0, 10)), originalAmount, String(payload.currency || "CNY"), exchangeRate, money(originalAmount * exchangeRate), payload.included === false ? 0 : 1, String(payload.allocationMethod || "quantity"), String(payload.note || ""), userOf(context).id, now, now]);
      store.run("UPDATE stockup_receipts SET status='cost_draft',version=version+1,updated_at=? WHERE id=?", [now, receipt.id]);
      addEvent(receipt.requestId, "cost_item_added", "已登记费用", `${payload.category} · ¥${money(originalAmount * exchangeRate).toFixed(2)}`, context, { receiptId: receipt.id, visibility: "cost_only" });
      return { ok: true, costItem: costItemFromRow(store.first("SELECT * FROM stockup_cost_items WHERE id=?", [itemId])) };
    });
  }

  function updateCostItem(itemId, payload, context) {
    const row = store.first("SELECT ci.*,rc.status AS receipt_status,rc.lifecycle_status AS receipt_lifecycle_status FROM stockup_cost_items ci JOIN stockup_receipts rc ON rc.id=ci.receipt_id WHERE ci.id=?", [String(itemId)]);
    if (!row) throw Object.assign(new Error("费用记录不存在。"), { statusCode: 404 });
    const receipt = receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [String(row.receipt_id)]));
    ensureShipmentVisible(receipt.shipmentId, context);
    if (receipt.lifecycleStatus !== "active") throw Object.assign(new Error("归档或回收站中的成本批次不能修改费用，请先恢复。"), { statusCode: 409 });
    if (receipt.status === "costed") throw Object.assign(new Error("成本已锁定，请先发起调整版后再修改费用。"), { statusCode: 409 });
    if (String(row.status) === "voided") throw Object.assign(new Error("已作废的费用不能修改。"), { statusCode: 409 });
    const originalAmount = number(payload.originalAmount, number(row.original_amount));
    const exchangeRate = number(payload.exchangeRate, number(row.exchange_rate, 1));
    if (!exchangeRate || originalAmount < 0) throw Object.assign(new Error("费用金额或汇率无效。"), { statusCode: 400 });
    const now = nowIso();
    return store.transaction(() => {
      store.run(`UPDATE stockup_cost_items SET category=?,name=?,stage=?,vendor=?,invoice_no=?,occurred_at=?,original_amount=?,currency=?,exchange_rate=?,amount_cny=?,included=?,allocation_method=?,note=?,updated_at=? WHERE id=?`, [
        required(payload.category ?? row.category, "费用分类"), required(payload.name ?? row.name, "费用名称"), String(payload.stage ?? row.stage ?? "实际"),
        String(payload.vendor ?? row.vendor ?? ""), String(payload.invoiceNo ?? row.invoice_no ?? ""), String(payload.occurredAt ?? row.occurred_at ?? now.slice(0, 10)),
        originalAmount, String(payload.currency ?? row.currency ?? "CNY"), exchangeRate, money(originalAmount * exchangeRate), payload.included === undefined ? number(row.included) : payload.included === false ? 0 : 1,
        String(payload.allocationMethod ?? row.allocation_method ?? "quantity"), String(payload.note ?? row.note ?? ""), now, String(itemId),
      ]);
      store.run("UPDATE stockup_receipts SET status='cost_draft',version=version+1,updated_at=? WHERE id=?", [now, receipt.id]);
      addEvent(receipt.requestId, "cost_item_updated", "费用已修改，复核结果已失效", `${payload.name ?? row.name} · ¥${money(originalAmount * exchangeRate).toFixed(2)}`, context, { receiptId: receipt.id, costItemId: String(itemId), visibility: "cost_only" });
      return { ok: true, costItem: costItemFromRow(store.first("SELECT * FROM stockup_cost_items WHERE id=?", [String(itemId)])) };
    });
  }

  function voidCostItem(itemId, context) {
    const row = store.first("SELECT ci.* FROM stockup_cost_items ci WHERE ci.id=?", [String(itemId)]);
    if (!row) throw Object.assign(new Error("费用记录不存在。"), { statusCode: 404 });
    const receipt = receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [String(row.receipt_id)]));
    ensureShipmentVisible(receipt.shipmentId, context);
    if (receipt.lifecycleStatus !== "active") throw Object.assign(new Error("归档或回收站中的成本批次不能作废费用，请先恢复。"), { statusCode: 409 });
    if (receipt.status === "costed") throw Object.assign(new Error("成本已锁定，请先发起调整版后再作废费用。"), { statusCode: 409 });
    if (String(row.status) === "voided") return { ok: true, costItem: costItemFromRow(row) };
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_cost_items SET status='voided',included=0,updated_at=? WHERE id=?", [now, String(itemId)]);
      store.run("UPDATE stockup_receipts SET status='cost_draft',version=version+1,updated_at=? WHERE id=?", [now, receipt.id]);
      addEvent(receipt.requestId, "cost_item_voided", "费用已作废，复核结果已失效", `${row.name} · ¥${money(row.amount_cny).toFixed(2)}`, context, { receiptId: receipt.id, costItemId: String(itemId), visibility: "cost_only" });
      return { ok: true, costItem: costItemFromRow(store.first("SELECT * FROM stockup_cost_items WHERE id=?", [String(itemId)])) };
    });
  }

  function costPreview(receiptId, context) {
    const receipt = receiptFromRow(store.first("SELECT * FROM stockup_receipts WHERE id=?", [String(receiptId)]));
    if (!receipt) throw Object.assign(new Error("收货批次不存在。"), { statusCode: 404 });
    ensureShipmentVisible(receipt.shipmentId, { ...context, viewAll: context.viewAll || context.viewCost });
    const allLines = store.all(`SELECT rl.*,sl.shipped_qty,sl.base_unit_cost_cny,sl.weight_kg,sl.volume_m3,sl.purchase_order_line_id,
      pol.quantity AS purchase_qty,pol.allocated_amount_cny,pol.refunded_amount_cny,
      (SELECT COALESCE(SUM(il.quantity),0) FROM stockup_inspection_lots il WHERE il.purchase_order_line_id=pol.id AND il.status='approved') AS approved_good_qty
      FROM stockup_receipt_lines rl JOIN stockup_shipment_lines sl ON sl.id=rl.shipment_line_id
      LEFT JOIN stockup_purchase_order_lines pol ON pol.id=sl.purchase_order_line_id WHERE rl.receipt_id=? ORDER BY rl.sku`, [receipt.id]).map((row) => {
      const purchaseNetAmountCny = money(number(row.allocated_amount_cny) - number(row.refunded_amount_cny));
      const approvedGoodQty = number(row.approved_good_qty);
      const purchaseUnitCostCny = purchaseNetAmountCny > 0 && approvedGoodQty > 0 ? money(purchaseNetAmountCny / approvedGoodQty) : number(row.base_unit_cost_cny);
      const goodQty = number(row.good_qty);
      const shippedQty = number(row.shipped_qty);
      const receiptRatio = shippedQty > 0 ? Math.min(1, goodQty / shippedQty) : 0;
      const shipmentWeightKg = number(row.weight_kg);
      const shipmentVolumeM3 = number(row.volume_m3);
      const weightKg = Number((shipmentWeightKg * receiptRatio).toFixed(6));
      const volumeM3 = Number((shipmentVolumeM3 * receiptRatio).toFixed(9));
      return {
        receiptLineId: String(row.id), sku: String(row.sku), productName: String(row.product_name), goodQty, shippedQty, receiptRatio, baseUnitCostCny: purchaseUnitCostCny,
        purchaseOrderLineId: String(row.purchase_order_line_id || ""), purchaseNetAmountCny, purchaseQty: number(row.purchase_qty), approvedGoodQty,
        shipmentWeightKg, shipmentVolumeM3, weightKg, volumeM3, goodsCostCny: money(goodQty * purchaseUnitCostCny), allocatedCostCny: 0, allocationBreakdown: [],
        weightFormula: `${shipmentWeightKg.toFixed(4)} kg × (${goodQty} ÷ ${shippedQty || 0}) = ${weightKg.toFixed(4)} kg`,
        volumeFormula: `${shipmentVolumeM3.toFixed(6)} m³ × (${goodQty} ÷ ${shippedQty || 0}) = ${volumeM3.toFixed(6)} m³`,
      };
    });
    const requestIds = hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [receipt.shipmentId]))?.requestIds || [receipt.requestId];
    const requestPlaceholders = requestIds.map(() => "?").join(",");
    const allItems = store.all(`SELECT ci.* FROM stockup_cost_items ci WHERE ci.status!='voided' AND (
      ci.receipt_id=? OR ci.shipment_id=? OR (ci.request_id IN (${requestPlaceholders}) AND COALESCE(ci.receipt_id,'')='' AND COALESCE(ci.shipment_id,'')='')
    ) AND NOT EXISTS (SELECT 1 FROM stockup_cost_allocations ca JOIN stockup_receipt_lines used ON used.id=ca.receipt_line_id WHERE ca.cost_item_id=ci.id AND used.receipt_id!=?)`, [receipt.id, receipt.shipmentId, ...requestIds, receipt.id]).map(costItemFromRow);
    const allocationItems = allItems.filter((item) => item.included && item.category !== "purchase");
    for (const item of allocationItems) {
      const requestedMethod = item.allocationMethod;
      let appliedMethod = requestedMethod;
      let fallbackReason = "";
      let bases = allLines.map((line) => item.allocationMethod === "weight" ? line.weightKg : item.allocationMethod === "volume" ? line.volumeM3 : item.allocationMethod === "value" ? line.goodsCostCny : line.goodQty);
      if (item.allocationMethod === "weight" && bases.reduce((sum, value) => sum + value, 0) <= 0) {
        bases = allLines.map((line) => line.volumeM3);
        appliedMethod = "volume";
        fallbackReason = "重量合计为 0，自动回退为按体积分摊";
      }
      if (bases.reduce((sum, value) => sum + value, 0) <= 0) {
        bases = allLines.map((line) => line.goodQty);
        appliedMethod = "quantity";
        fallbackReason = fallbackReason || "所选分摊依据合计为 0，自动回退为按数量分摊";
      }
      const totalBasis = bases.reduce((sum, value) => sum + value, 0);
      let allocated = 0;
      allLines.forEach((line, index) => {
        const isLast = index === allLines.length - 1;
        const share = isLast ? money(item.amountCny - allocated) : money(item.amountCny * (totalBasis > 0 ? bases[index] / totalBasis : 1 / Math.max(1, allLines.length)));
        line.allocatedCostCny = money(line.allocatedCostCny + share);
        line.allocationBreakdown.push({
          costItemId: item.id, category: item.category, name: item.name, requestedMethod, appliedMethod, fallbackReason,
          originalAmount: item.originalAmount, currency: item.currency, exchangeRate: item.exchangeRate, amountCny: item.amountCny,
          basis: number(bases[index]), totalBasis: number(totalBasis), ratio: totalBasis > 0 ? number(bases[index]) / totalBasis : 1 / Math.max(1, allLines.length),
          allocatedAmountCny: share,
          formula: `¥${item.amountCny.toFixed(2)} × (${number(bases[index]).toFixed(4)} ÷ ${number(totalBasis).toFixed(4)}) = ¥${share.toFixed(2)}`,
        });
        allocated = money(allocated + share);
      });
    }
    const lines = context.skus?.length
      ? allLines.filter((line) => context.skus.includes(line.sku.toUpperCase()))
      : allLines;
    const resultLines = lines.map((line) => ({ ...line, totalCostCny: money(line.goodsCostCny + line.allocatedCostCny), unitCostCny: line.goodQty > 0 ? money((line.goodsCostCny + line.allocatedCostCny) / line.goodQty) : 0 }));
    const totals = resultLines.reduce((acc, line) => ({ costingQty: acc.costingQty + line.goodQty, totalWeightKg: acc.totalWeightKg + line.weightKg, totalVolumeM3: acc.totalVolumeM3 + line.volumeM3, goodsCostCny: money(acc.goodsCostCny + line.goodsCostCny), allocatedCostCny: money(acc.allocatedCostCny + line.allocatedCostCny), totalCostCny: money(acc.totalCostCny + line.totalCostCny) }), { costingQty: 0, totalWeightKg: 0, totalVolumeM3: 0, goodsCostCny: 0, allocatedCostCny: 0, totalCostCny: 0 });
    const skuGroups = new Map();
    for (const line of resultLines) {
      const group = skuGroups.get(line.sku) || {
        sku: line.sku, productName: line.productName, sourceLineCount: 0, goodQty: 0, weightKg: 0, volumeM3: 0,
        goodsCostCny: 0, allocatedCostCny: 0, totalCostCny: 0, unitCostCny: 0,
        calculation: { quantity: [], weight: [], volume: [], goodsCost: [], allocatedCost: [], totalCost: [], unitCost: [] },
        allocationBreakdown: [],
      };
      group.sourceLineCount += 1;
      group.goodQty += line.goodQty;
      group.weightKg += line.weightKg;
      group.volumeM3 += line.volumeM3;
      group.goodsCostCny = money(group.goodsCostCny + line.goodsCostCny);
      group.allocatedCostCny = money(group.allocatedCostCny + line.allocatedCostCny);
      group.totalCostCny = money(group.totalCostCny + line.totalCostCny);
      group.calculation.quantity.push(`批次行 ${line.receiptLineId}: ${line.goodQty}`);
      group.calculation.weight.push(`批次行 ${line.receiptLineId}: ${line.weightFormula}`);
      group.calculation.volume.push(`批次行 ${line.receiptLineId}: ${line.volumeFormula}`);
      group.calculation.goodsCost.push(`${line.goodQty} × ¥${line.baseUnitCostCny.toFixed(6)} = ¥${line.goodsCostCny.toFixed(2)}`);
      for (const allocation of line.allocationBreakdown) {
        group.allocationBreakdown.push(allocation);
        group.calculation.allocatedCost.push(`${allocation.name}: ${allocation.formula}${allocation.fallbackReason ? `（${allocation.fallbackReason}）` : ""}`);
      }
      skuGroups.set(line.sku, group);
    }
    const skuSummary = [...skuGroups.values()].map((group) => {
      group.unitCostCny = group.goodQty > 0 ? money(group.totalCostCny / group.goodQty) : 0;
      group.calculation.totalCost = [`货品成本 ¥${group.goodsCostCny.toFixed(2)} + 分摊费用 ¥${group.allocatedCostCny.toFixed(2)} = ¥${group.totalCostCny.toFixed(2)}`];
      group.calculation.unitCost = [`到仓总成本 ¥${group.totalCostCny.toFixed(2)} ÷ 良品数量 ${group.goodQty} = ¥${group.unitCostCny.toFixed(6)}`];
      return group;
    });
    const totalValues = { ...totals, totalWeightKg: number(totals.totalWeightKg), totalVolumeM3: number(totals.totalVolumeM3), unitCostCny: totals.costingQty > 0 ? money(totals.totalCostCny / totals.costingQty) : 0 };
    const metricExplanations = {
      costingQty: { label: "良品数量", formula: "Σ 各 SKU 良品数量", details: skuSummary.map((row) => `${row.sku}: ${row.goodQty}`) },
      totalWeightKg: { label: "总重量", formula: "Σ 各收货行重量", details: skuSummary.map((row) => `${row.sku}: ${row.weightKg.toFixed(4)} kg`) },
      totalVolumeM3: { label: "总体积", formula: "Σ 各收货行体积", details: skuSummary.map((row) => `${row.sku}: ${row.volumeM3.toFixed(6)} m³`) },
      goodsCostCny: { label: "货品成本", formula: "Σ（良品数量 × 货品单位成本）", details: skuSummary.map((row) => `${row.sku}: ¥${row.goodsCostCny.toFixed(2)}`) },
      allocatedCostCny: { label: "分摊费用", formula: "Σ（费用人民币金额 × SKU 分摊依据 ÷ 全部依据）", details: allocationItems.map((item) => `${item.name}: ${item.originalAmount} ${item.currency} × ${item.exchangeRate} = ¥${item.amountCny.toFixed(2)}`) },
      totalCostCny: { label: "到仓总成本", formula: "货品成本 + 分摊费用", details: [`¥${totalValues.goodsCostCny.toFixed(2)} + ¥${totalValues.allocatedCostCny.toFixed(2)} = ¥${totalValues.totalCostCny.toFixed(2)}`] },
      unitCostCny: { label: "加权单价", formula: "到仓总成本 ÷ 良品总数量", details: [`¥${totalValues.totalCostCny.toFixed(2)} ÷ ${totalValues.costingQty} = ¥${totalValues.unitCostCny.toFixed(6)}`] },
    };
    const versions = context.skus?.length ? [] : store.all("SELECT * FROM stockup_cost_versions WHERE receipt_id=? ORDER BY version DESC", [receipt.id]).map((row) => ({
      id: String(row.id), receiptId: String(row.receipt_id), version: number(row.version), versionType: String(row.version_type), status: String(row.status),
      costingQty: number(row.costing_qty), goodsCostCny: number(row.goods_cost_cny), allocatedCostCny: number(row.allocated_cost_cny), totalCostCny: number(row.total_cost_cny),
      unitCostCny: number(row.unit_cost_cny), note: String(row.note || ""), createdBy: String(row.created_by), createdAt: String(row.created_at), lockedBy: String(row.locked_by || ""), lockedAt: String(row.locked_at || ""),
    }));
    const lossPool = resultLines.filter((line) => line.purchaseOrderLineId).map((line) => ({ purchaseOrderLineId: line.purchaseOrderLineId, sku: line.sku, purchasedQty: line.purchaseQty, approvedGoodQty: line.approvedGoodQty, lossQty: Math.max(0, money(line.purchaseQty - line.approvedGoodQty)), netPurchaseAmountCny: line.purchaseNetAmountCny }));
    return {
      ok: true, receipt, items: context.skus?.length ? [] : allItems, lines: resultLines, skuSummary, lossPool, totals: totalValues,
      metricExplanations, versions, formulaVersion: "landed-cost-v2-2026-11", calculatedAt: nowIso(),
      editable: receipt.lifecycleStatus === "active" && receipt.status !== "costed", adjustmentRequired: receipt.status === "costed",
      canLock: receipt.status !== "costed" && resultLines.length > 0 && resultLines.every((line) => line.goodQty > 0 && line.baseUnitCostCny > 0),
    };
  }

  function saveCostVersion(receiptId, payload, context, lock = false) {
    const preview = costPreview(receiptId, { ...context, viewAll: true, viewCost: true });
    if (preview.receipt.lifecycleStatus !== "active") throw Object.assign(new Error("归档或回收站中的成本批次不能修改，请先恢复。"), { statusCode: 409 });
    const isAdjustment = String(payload.versionType || "") === "adjustment";
    if (isAdjustment && preview.receipt.status !== "costed") throw Object.assign(new Error("当前批次尚未锁定，无需发起调整版，可直接修改并重新提交复核。"), { statusCode: 409 });
    if (!isAdjustment && preview.receipt.status === "costed") throw Object.assign(new Error("成本已锁定，请先发起调整版。"), { statusCode: 409 });
    if (lock && !preview.canLock) throw Object.assign(new Error("存在良品数量或货品成本缺失，不能锁定正式成本。"), { statusCode: 409 });
    const latest = number(store.first("SELECT MAX(version) AS value FROM stockup_cost_versions WHERE receipt_id=?", [receiptId])?.value);
    const version = latest + 1;
    const now = nowIso();
    const versionId = id("scv");
    return store.transaction(() => {
      const versionStatus = lock ? "locked" : isAdjustment ? "adjustment_draft" : "review";
      store.run(`INSERT INTO stockup_cost_versions (id,receipt_id,version,version_type,status,costing_qty,goods_cost_cny,allocated_cost_cny,total_cost_cny,unit_cost_cny,snapshot_json,note,created_by,created_at,locked_by,locked_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [versionId, receiptId, version, String(payload.versionType || (latest ? "adjustment" : "formal")), versionStatus, preview.totals.costingQty, preview.totals.goodsCostCny, preview.totals.allocatedCostCny, preview.totals.totalCostCny, preview.totals.unitCostCny, JSON.stringify(preview), String(payload.note || ""), userOf(context).id, now, lock ? userOf(context).id : "", lock ? now : ""]);
      if (isAdjustment) {
        store.run("UPDATE stockup_receipts SET status='cost_adjusting',version=version+1,updated_at=? WHERE id=?", [now, receiptId]);
        addEvent(preview.receipt.requestId, "cost_adjustment_started", "已发起成本调整版", `版本 ${version} · ${String(payload.note || "未填写调整原因")}`, context, { receiptId, visibility: "cost_only" });
      } else if (lock) {
        store.run("UPDATE stockup_receipts SET status='costed',version=version+1,updated_at=? WHERE id=?", [now, receiptId]);
        store.run("DELETE FROM stockup_cost_allocations WHERE receipt_line_id IN (SELECT id FROM stockup_receipt_lines WHERE receipt_id=?)", [receiptId]);
        for (const item of preview.items.filter((entry) => entry.included && entry.category !== "purchase")) {
          let bases = preview.lines.map((line) => item.allocationMethod === "weight" ? line.weightKg : item.allocationMethod === "volume" ? line.volumeM3 : item.allocationMethod === "value" ? line.goodsCostCny : line.goodQty);
          if (item.allocationMethod === "weight" && bases.reduce((sum, value) => sum + value, 0) <= 0) bases = preview.lines.map((line) => line.volumeM3);
          if (bases.reduce((sum, value) => sum + value, 0) <= 0) bases = preview.lines.map((line) => line.goodQty);
          const totalBasis = bases.reduce((sum, value) => sum + value, 0);
          let allocated = 0;
          preview.lines.forEach((line, index) => {
            const amount = index === preview.lines.length - 1 ? money(item.amountCny - allocated) : money(item.amountCny * (totalBasis > 0 ? bases[index] / totalBasis : 1 / preview.lines.length));
            allocated = money(allocated + amount);
            store.run("INSERT INTO stockup_cost_allocations (id,cost_item_id,receipt_line_id,allocated_amount_cny,allocation_basis) VALUES (?,?,?,?,?)", [id("sca"), item.id, line.receiptLineId, amount, bases[index]]);
          });
        }
        addEvent(preview.receipt.requestId, "cost_locked", "到仓成本已锁定", `版本 ${version} · ¥${preview.totals.unitCostCny.toFixed(2)}/件`, context, { receiptId });
        const shipment = hydrateShipment(store.first("SELECT * FROM stockup_shipments WHERE id=?", [preview.receipt.shipmentId]));
        if (shipment?.workflowVersion === 2) {
          store.run("UPDATE stockup_shipments SET status='cost_locked',version=version+1,updated_at=? WHERE id=?", [now, shipment.id]);
          for (const requestId of shipment.requestIds || [shipment.requestId]) store.run("UPDATE stockup_requests SET status='cost_locked',version=version+1,updated_at=? WHERE id=?", [now, requestId]);
        } else refreshRequestStatus(preview.receipt.requestId);
      } else {
        store.run("UPDATE stockup_receipts SET status='cost_review',version=version+1,updated_at=? WHERE id=?", [now, receiptId]);
        addEvent(preview.receipt.requestId, "cost_review_submitted", "成本已提交复核", `版本 ${version} · ¥${preview.totals.totalCostCny.toFixed(2)}`, context, { receiptId, visibility: "cost_only" });
      }
      return { ok: true, version, status: versionStatus, preview };
    });
  }

  function monthlyCostReport(filters = {}, context = {}) {
    const month = String(filters.month || new Date().toISOString().slice(0, 7));
    const reportWhere = ["cv.status='locked'", "substr(rc.arrived_at,1,7)=?", "COALESCE(rc.lifecycle_status,'active')!='deleted'"];
    const reportParams = [month];
    if (context.warehouseIds?.length) { reportWhere.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); reportParams.push(...context.warehouseIds); }
    if (context.countries?.length) { reportWhere.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); reportParams.push(...context.countries); }
    if (context.skus?.length) { reportWhere.push(`rc.id IN (SELECT receipt_id FROM stockup_receipt_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); reportParams.push(...context.skus); }
    const versions = store.all(`SELECT cv.*,rc.arrived_at,rc.warehouse_id,rc.warehouse_name,r.destination_country
      FROM stockup_cost_versions cv JOIN stockup_receipts rc ON rc.id=cv.receipt_id JOIN stockup_requests r ON r.id=rc.request_id
      WHERE ${reportWhere.join(" AND ")} AND cv.version=(SELECT MAX(v2.version) FROM stockup_cost_versions v2 WHERE v2.receipt_id=cv.receipt_id AND v2.status='locked')`, reportParams);
    const groups = new Map();
    for (const row of versions) {
      const snapshot = parseJson(row.snapshot_json, {});
      for (const line of snapshot.lines || []) {
        if (context.skus?.length && !context.skus.includes(String(line.sku || "").toUpperCase())) continue;
        const key = `${row.destination_country}::${row.warehouse_name}::${line.sku}`;
        const group = groups.get(key) || { month, country: String(row.destination_country), warehouseId: String(row.warehouse_id || ""), warehouseName: String(row.warehouse_name), sku: line.sku, productName: line.productName, receivedQty: 0, batchCount: 0, goodsCostCny: 0, allocatedCostCny: 0, totalCostCny: 0 };
        group.receivedQty += number(line.goodQty);
        group.batchCount += 1;
        group.goodsCostCny = money(group.goodsCostCny + number(line.goodsCostCny));
        group.allocatedCostCny = money(group.allocatedCostCny + number(line.allocatedCostCny));
        group.totalCostCny = money(group.totalCostCny + number(line.totalCostCny));
        groups.set(key, group);
      }
    }
    const items = [...groups.values()].map((group) => ({ ...group, goodsUnitCostCny: group.receivedQty ? money(group.goodsCostCny / group.receivedQty) : 0, allocatedUnitCostCny: group.receivedQty ? money(group.allocatedCostCny / group.receivedQty) : 0, weightedUnitCostCny: group.receivedQty ? money(group.totalCostCny / group.receivedQty) : 0 }));
    const periodRow = store.first("SELECT * FROM stockup_monthly_cost_periods WHERE month=?", [month]);
    const period = { month, status: String(periodRow?.status || "active"), batchCount: versions.length, archivedAt: String(periodRow?.archived_at || ""), archivedBy: String(periodRow?.archived_by || ""), deletedAt: String(periodRow?.deleted_at || ""), deletedBy: String(periodRow?.deleted_by || "") };
    const filteredItems = items.filter((item) => (!filters.country || item.country === filters.country) && (!filters.warehouseId || item.warehouseId === filters.warehouseId) && (!filters.keyword || `${item.sku} ${item.productName}`.toLowerCase().includes(String(filters.keyword).toLowerCase())));
    return { ok: true, month, period, generatedAt: nowIso(), items: filteredItems, totals: { skuCount: filteredItems.length, receivedQty: filteredItems.reduce((sum, item) => sum + item.receivedQty, 0), totalCostCny: money(filteredItems.reduce((sum, item) => sum + item.totalCostCny, 0)) } };
  }

  function listMonthlyCostPeriods(filters = {}, context = {}) {
    const where = ["cv.status='locked'", "COALESCE(rc.lifecycle_status,'active')!='deleted'"];
    const params = [];
    if (context.warehouseIds?.length) { where.push(`r.destination_warehouse_id IN (${context.warehouseIds.map(() => "?").join(",")})`); params.push(...context.warehouseIds); }
    if (context.countries?.length) { where.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); params.push(...context.countries); }
    if (context.skus?.length) { where.push(`rc.id IN (SELECT receipt_id FROM stockup_receipt_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); params.push(...context.skus); }
    const costMonths = store.all(`SELECT substr(rc.arrived_at,1,7) AS month,COUNT(DISTINCT rc.id) AS batch_count
      FROM stockup_cost_versions cv JOIN stockup_receipts rc ON rc.id=cv.receipt_id JOIN stockup_requests r ON r.id=rc.request_id
      WHERE ${where.join(" AND ")} AND cv.version=(SELECT MAX(v2.version) FROM stockup_cost_versions v2 WHERE v2.receipt_id=cv.receipt_id AND v2.status='locked')
      GROUP BY substr(rc.arrived_at,1,7)`, params);
    const periodRows = new Map(store.all("SELECT * FROM stockup_monthly_cost_periods").map((row) => [String(row.month), row]));
    const allMonths = new Set([...costMonths.map((row) => String(row.month)), ...periodRows.keys()]);
    const lifecycle = String(filters.lifecycle || "active");
    const batchCounts = new Map(costMonths.map((row) => [String(row.month), number(row.batch_count)]));
    const periods = [...allMonths].map((month) => {
      const row = periodRows.get(month);
      return { month, status: String(row?.status || "active"), batchCount: batchCounts.get(month) || 0, archivedAt: String(row?.archived_at || ""), archivedBy: String(row?.archived_by || ""), deletedAt: String(row?.deleted_at || ""), deletedBy: String(row?.deleted_by || "") };
    }).filter((period) => lifecycle === "all" || period.status === lifecycle).sort((a, b) => b.month.localeCompare(a.month));
    return { ok: true, periods };
  }

  function updateMonthlyCostPeriod(monthValue, action, context) {
    const month = String(monthValue || "").trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Object.assign(new Error("月份格式不正确。"), { statusCode: 400 });
    const row = store.first("SELECT * FROM stockup_monthly_cost_periods WHERE month=?", [month]);
    const current = String(row?.status || "active");
    const transitions = { archive: { from: "active", to: "archived" }, activate: { from: "archived", to: "active" }, delete: { from: "archived", to: "deleted" }, restore: { from: "deleted", to: "archived" } };
    const transition = transitions[action];
    if (!transition) throw Object.assign(new Error("不支持的月度报表状态操作。"), { statusCode: 400 });
    if (current !== transition.from) throw Object.assign(new Error("当前月度报表状态不允许执行该操作，请刷新后重试。"), { statusCode: 409 });
    if (!row && action === "archive") {
      const hasCosts = store.first("SELECT 1 AS found FROM stockup_cost_versions cv JOIN stockup_receipts rc ON rc.id=cv.receipt_id WHERE cv.status='locked' AND substr(rc.arrived_at,1,7)=? AND COALESCE(rc.lifecycle_status,'active')!='deleted' LIMIT 1", [month]);
      if (!hasCosts) throw Object.assign(new Error("该月份暂无已锁定成本，不能归档。"), { statusCode: 409 });
    }
    const now = nowIso();
    const actor = userOf(context).id;
    return store.transaction(() => {
      const archivedAt = action === "archive" ? now : action === "activate" ? "" : String(row?.archived_at || "");
      const archivedBy = action === "archive" ? actor : action === "activate" ? "" : String(row?.archived_by || "");
      const deletedAt = action === "delete" ? now : action === "restore" ? "" : String(row?.deleted_at || "");
      const deletedBy = action === "delete" ? actor : action === "restore" ? "" : String(row?.deleted_by || "");
      store.run(`INSERT INTO stockup_monthly_cost_periods (month,status,archived_at,archived_by,deleted_at,deleted_by,updated_at) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(month) DO UPDATE SET status=excluded.status,archived_at=excluded.archived_at,archived_by=excluded.archived_by,deleted_at=excluded.deleted_at,deleted_by=excluded.deleted_by,updated_at=excluded.updated_at`, [month, transition.to, archivedAt, archivedBy, deletedAt, deletedBy, now]);
      return { ok: true, period: { month, status: transition.to, archivedAt, archivedBy, deletedAt, deletedBy } };
    });
  }

  function hydrateWarehouseWorkOrder(row, context = {}) {
    const workOrder = warehouseWorkOrderFromRow(row);
    if (!workOrder) return null;
    const request = requestFromRow(store.first("SELECT * FROM stockup_requests WHERE id=?", [workOrder.requestId]));
    if (!request) throw Object.assign(new Error("备货需求不存在。"), { statusCode: 404, code: "stockup_request_not_found" });
    const user = userOf(context);
    const warehouseAllowed = !context.warehouseIds?.length || context.warehouseIds.includes(workOrder.domesticWarehouseId) || context.warehouseIds.includes(request.destinationWarehouseId);
    const countryAllowed = !context.countries?.length || context.countries.includes(request.destinationCountry);
    const ownerAllowed = context.viewAll || request.requesterId === user.id;
    if (!warehouseAllowed || !countryAllowed || !ownerAllowed) throw Object.assign(new Error("该国内仓工单不在当前账号的数据范围内。"), { statusCode: 403, code: "warehouse_work_order_scope_denied" });
    const scopedSkus = context.skus?.length ? new Set(context.skus.map((sku) => String(sku).trim().toUpperCase())) : null;
    workOrder.requestNo = request.requestNo;
    workOrder.packingHistory = isPackingWarehouseHistory(store, request.id);
    workOrder.project = request.project;
    workOrder.destinationCountry = request.destinationCountry;
    workOrder.destinationWarehouseId = request.destinationWarehouseId;
    workOrder.destinationWarehouseName = request.destinationWarehouseName;
    workOrder.lines = store.all("SELECT * FROM stockup_warehouse_work_order_lines WHERE work_order_id=? ORDER BY sku,id", [workOrder.id])
      .map(warehouseWorkOrderLineFromRow)
      .filter((line) => !scopedSkus || scopedSkus.has(line.sku.toUpperCase()));
    if (workOrder.workflowVersion === 2) workOrder.lines = workOrder.lines.map((line) => ({
      ...line,
      lots: store.all("SELECT * FROM stockup_inspection_lots WHERE work_order_line_id=? ORDER BY created_at,id", [line.id]).map((lot) => {
        const allocation = store.first(`SELECT
            COALESCE(SUM(CASE WHEN r.status='reserved' THEN rl.quantity ELSE 0 END),0) AS reserved_qty,
            COALESCE(SUM(CASE WHEN r.status='committed' THEN rl.quantity ELSE 0 END),0) AS shipped_qty
          FROM stockup_inventory_reservation_lines rl
          JOIN stockup_inventory_reservations r ON r.id=rl.reservation_id
          WHERE rl.inspection_lot_id=? AND r.status IN ('reserved','committed')`, [lot.id]);
        const reservedQty = number(allocation?.reserved_qty);
        const shippedQty = number(allocation?.shipped_qty);
        const allocatedQty = reservedQty + shippedQty;
        return {
          id: String(lot.id), workOrderId: String(lot.work_order_id), workOrderLineId: String(lot.work_order_line_id), productRefId: String(lot.product_ref_id || ""), purchaseOrderLineId: String(lot.purchase_order_line_id || ""), quantity: number(lot.quantity), lotNo: String(lot.lot_no), barcode: String(lot.barcode), productionDate: String(lot.production_date), expiryDate: String(lot.expiry_date || ""), cartonCount: number(lot.carton_count), unitsPerCarton: number(lot.units_per_carton), looseQuantity: number(lot.loose_quantity), cartonLengthCm: number(lot.carton_length_cm), cartonWidthCm: number(lot.carton_width_cm), cartonHeightCm: number(lot.carton_height_cm), cartonWeightKg: number(lot.carton_weight_kg), inventoryLotId: String(lot.inventory_lot_id || ""), inventoryMovementId: String(lot.inventory_movement_id || ""), status: String(lot.status),
          reservedQty, shippedQty, allocatedQty, availableQty: Math.max(0, number(lot.quantity) - allocatedQty),
        };
      }),
      evidence: store.all("SELECT * FROM stockup_inspection_evidence WHERE work_order_line_id=? ORDER BY created_at,id", [line.id]).map((item) => ({ id: String(item.id), kind: String(item.kind), attachmentId: String(item.attachment_id), fileName: String(item.file_name || ""), createdAt: String(item.created_at) })),
    }));
    const visibleLineIds = new Set(workOrder.lines.map((line) => line.id));
    const routes = store.all("SELECT * FROM stockup_warehouse_routes WHERE work_order_id=? ORDER BY created_at,id", [workOrder.id]).map(warehouseRouteFromRow);
    workOrder.routes = routes.map((route) => ({
      ...route,
      lines: store.all("SELECT * FROM stockup_warehouse_route_lines WHERE route_id=? ORDER BY id", [route.id])
        .map((line) => ({ id: String(line.id), routeId: String(line.route_id), workOrderLineId: String(line.work_order_line_id), quantity: number(line.quantity) }))
        .filter((line) => visibleLineIds.has(line.workOrderLineId)),
    })).filter((route) => route.lines.length > 0);
    const allocatedByLine = new Map();
    for (const route of workOrder.routes) for (const line of route.lines) allocatedByLine.set(line.workOrderLineId, number(allocatedByLine.get(line.workOrderLineId)) + line.quantity);
    workOrder.lines = workOrder.lines.map((line) => {
      const allocatedQty = workOrder.workflowVersion === 2
        ? (line.lots || []).reduce((sum, lot) => sum + number(lot.allocatedQty), 0)
        : number(allocatedByLine.get(line.id));
      return { ...line, allocatedQty, unallocatedQty: Math.max(0, line.goodQty - allocatedQty) };
    });
    workOrder.expenses = scopedSkus ? [] : store.all("SELECT * FROM stockup_warehouse_expenses WHERE work_order_id=? ORDER BY occurred_at DESC,created_at DESC", [workOrder.id]).map(warehouseExpenseFromRow);
    workOrder.events = store.all("SELECT * FROM stockup_warehouse_work_order_events WHERE work_order_id=? ORDER BY occurred_at DESC", [workOrder.id]).map((event) => ({
      id: String(event.id), workOrderId: String(event.work_order_id), eventType: String(event.event_type), title: String(event.title), description: String(event.description || ""),
      payload: parseJson(event.payload_json, {}), actorId: String(event.actor_id), actorName: String(event.actor_name), occurredAt: String(event.occurred_at),
    }));
    workOrder.expectedQty = workOrder.lines.reduce((sum, line) => sum + line.expectedQty, 0);
    workOrder.receivedQty = workOrder.lines.reduce((sum, line) => sum + line.receivedQty, 0);
    workOrder.goodQty = workOrder.lines.reduce((sum, line) => sum + line.goodQty, 0);
    workOrder.damagedQty = workOrder.lines.reduce((sum, line) => sum + line.damagedQty, 0);
    workOrder.shortageQty = workOrder.lines.reduce((sum, line) => sum + line.shortageQty, 0);
    workOrder.pendingQty = workOrder.lines.reduce((sum, line) => sum + line.pendingQty, 0);
    workOrder.allocatedQty = workOrder.lines.reduce((sum, line) => sum + line.allocatedQty, 0);
    workOrder.expenseTotalCny = money(workOrder.expenses.reduce((sum, expense) => sum + (expense.includedInCost ? expense.amountCny : 0), 0));
    return workOrder;
  }

  function addWarehouseWorkOrderEvent(workOrderId, eventType, title, description, context, payload = {}) {
    const actor = userOf(context);
    const eventId = id("swwe");
    const occurredAt = nowIso();
    store.run(`INSERT INTO stockup_warehouse_work_order_events
      (id,work_order_id,event_type,title,description,payload_json,actor_id,actor_name,occurred_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [eventId, workOrderId, eventType, title, String(description || ""), JSON.stringify(payload || {}), actor.id, actor.name, occurredAt]);
    return eventId;
  }

  function createWarehouseWorkOrder(payload, context, idempotencyKey = "") {
    const actor = userOf(context);
    const storedKey = idempotencyKey ? `warehouse-work-order:create:${actor.id}:${String(idempotencyKey)}` : "";
    if (storedKey) {
      const existing = store.first("SELECT response_json FROM stockup_idempotency WHERE key=?", [storedKey]);
      if (existing) {
        const replay = parseJson(existing.response_json, {});
        return { ok: true, idempotentReplay: true, workOrder: hydrateWarehouseWorkOrder(store.first("SELECT * FROM stockup_warehouse_work_orders WHERE id=?", [replay.workOrderId]), context) };
      }
    }
    const request = getRequest(required(payload.requestId, "备货需求"), context);
    assertPackingWarehouseWorkOpen(store, request.id);
    const organizationCode = required(payload.organizationCode, "仓库伙伴组织");
    const domesticWarehouseId = required(payload.domesticWarehouseId, "国内仓库");
    const domesticWarehouseName = required(payload.domesticWarehouseName, "国内仓库名称");
    const requestedLines = Array.isArray(payload.lines) && payload.lines.length ? payload.lines : request.lines.map((line) => ({ requestLineId: line.id, expectedQty: line.requestedQty }));
    const seen = new Set();
    const lines = requestedLines.map((input) => {
      const requestLine = request.lines.find((line) => line.id === String(input.requestLineId || ""));
      if (!requestLine) throw Object.assign(new Error("国内仓工单包含不属于当前备货需求的商品。"), { statusCode: 400, code: "warehouse_line_not_found" });
      if (seen.has(requestLine.id)) throw Object.assign(new Error(`商品 ${requestLine.sku} 不能重复添加。`), { statusCode: 400, code: "duplicate_warehouse_line" });
      seen.add(requestLine.id);
      const expectedQty = number(input.expectedQty);
      if (expectedQty <= 0) throw Object.assign(new Error(`${requestLine.sku} 的预计到货数量必须大于 0。`), { statusCode: 400, code: "invalid_warehouse_quantity" });
      const alreadyPlanned = number(store.first(`SELECT SUM(l.expected_qty) AS qty FROM stockup_warehouse_work_order_lines l
        JOIN stockup_warehouse_work_orders w ON w.id=l.work_order_id WHERE l.request_line_id=? AND w.status!='cancelled'`, [requestLine.id])?.qty);
      if (money(alreadyPlanned + expectedQty) > requestLine.requestedQty) throw Object.assign(new Error(`${requestLine.sku} 累计推送国内仓数量不能超过备货需求 ${requestLine.requestedQty} ${requestLine.unit}。`), { statusCode: 409, code: "warehouse_quantity_exceeds_request" });
      const requestedPurchaseLineId = String(input.purchaseOrderLineId || "");
      const purchaseCandidates = requestedPurchaseLineId
        ? store.all("SELECT * FROM stockup_purchase_order_lines WHERE id=? AND request_line_id=? AND status!='cancelled'", [requestedPurchaseLineId, requestLine.id])
        : store.all("SELECT * FROM stockup_purchase_order_lines WHERE request_line_id=? AND status!='cancelled' ORDER BY created_at,id", [requestLine.id]);
      const purchaseLine = purchaseCandidates.find((candidate) => {
        const planned = number(store.first(`SELECT SUM(wl.expected_qty) AS qty FROM stockup_warehouse_work_order_lines wl
          JOIN stockup_warehouse_work_orders wo ON wo.id=wl.work_order_id WHERE wl.purchase_order_line_id=? AND wo.status!='cancelled'`, [candidate.id])?.qty);
        return money(number(candidate.quantity) - number(candidate.cancelled_qty) - planned) >= money(expectedQty);
      });
      const requestedAllocationId = String(input.fulfillmentAllocationId || "");
      const allocationCandidates = number(request.routePlanVersion) > 0
        ? store.all(`SELECT a.* FROM stockup_fulfillment_allocations a
            WHERE a.request_line_id=? AND a.plan_version=? AND a.source_type IN ('purchase','outsourced_production')
              AND a.status NOT IN ('cancelled','superseded')
              AND (?='' OR a.id=?)
            ORDER BY a.created_at,a.id`, [requestLine.id, request.routePlanVersion, requestedAllocationId, requestedAllocationId])
        : [];
      const fulfillmentAllocation = allocationCandidates.find((candidate) => {
        const planned = number(store.first(`SELECT SUM(expected_qty) AS qty FROM stockup_warehouse_work_order_lines wl
          JOIN stockup_warehouse_work_orders wo ON wo.id=wl.work_order_id WHERE wl.fulfillment_allocation_id=? AND wo.status!='cancelled'`, [candidate.id])?.qty);
        return money(number(candidate.planned_qty) - planned) >= money(expectedQty);
      });
      if (request.workflowVersion === 2 && !purchaseLine && !fulfillmentAllocation) throw Object.assign(new Error(`${requestLine.sku} 没有可入库的采购或委外生产履约分配。`), { statusCode: 409, code: "warehouse_fulfillment_allocation_required" });
      return { requestLine, expectedQty, purchaseLine, fulfillmentAllocation };
    });
    const now = nowIso();
    const workOrderId = id("swwo");
    const status = payload.submit === false ? "draft" : "waiting_receipt";
    const priority = ["urgent", "high", "normal"].includes(String(payload.priority)) ? String(payload.priority) : request.priority === "加急" || request.priority === "紧急" ? "urgent" : "normal";
    return store.transaction(() => {
      store.run(`INSERT INTO stockup_warehouse_work_orders
        (id,request_id,work_order_no,organization_code,domestic_warehouse_id,domestic_warehouse_name,expected_arrival_at,sender_name,sender_contact,inbound_carrier,inbound_tracking_no,instructions,priority,status,collaboration_event_id,collaboration_core_ref_id,published_at,published_by,accepted_at,completed_at,exception_count,version,created_by,created_by_name,created_at,updated_at,workflow_version)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [workOrderId, request.id, businessNo("DWO"), organizationCode, domesticWarehouseId, domesticWarehouseName,
        String(payload.expectedArrivalAt || ""), String(payload.senderName || ""), String(payload.senderContact || ""), String(payload.inboundCarrier || ""), String(payload.inboundTrackingNo || ""),
        String(payload.instructions || "签收并核对数量；验收质量；登记批号与商品条码；按要求换箱；登记箱数、箱规、长宽高和重量；完成费用及发运登记。"), priority, status,
        "", workOrderId, "", "", "", "", 0, 1, actor.id, actor.name, now, now, request.workflowVersion || 1]);
      for (const line of lines) {
        store.run(`INSERT INTO stockup_warehouse_work_order_lines
          (id,work_order_id,request_line_id,sku,product_name,image_url,expected_qty,received_qty,good_qty,damaged_qty,shortage_qty,pending_qty,unit,requires_repack,replacement_carton_count,lot_no,barcode,carton_count,units_per_carton,carton_length_cm,carton_width_cm,carton_height_cm,carton_weight_kg,inspection_note,status,updated_at,product_ref_id,purchase_order_line_id,fulfillment_allocation_id)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [id("swwl"), workOrderId, line.requestLine.id, line.requestLine.sku, line.requestLine.productName, line.requestLine.imageUrl,
          line.expectedQty, 0, 0, 0, 0, 0, line.requestLine.unit, 0, 0, "", "", 0, 0, 0, 0, 0, 0, "", "waiting_receipt", now, line.requestLine.productRefId || "", line.purchaseLine?.id || "", line.fulfillmentAllocation?.id || ""]);
        if (line.fulfillmentAllocation) store.run("UPDATE stockup_fulfillment_allocations SET status='waiting_inbound',version=version+1,updated_at=? WHERE id=?", [now, line.fulfillmentAllocation.id]);
      }
      if (request.workflowVersion === 2) store.run("UPDATE stockup_requests SET status='warehouse_inspection',version=version+1,updated_at=? WHERE id=?", [now, request.id]);
      addWarehouseWorkOrderEvent(workOrderId, "created", status === "draft" ? "国内仓工单已保存" : "国内仓工单待签收", `${domesticWarehouseName} · ${lines.length} 个 SKU`, context, { requestNo: request.requestNo });
      if (storedKey) store.run("INSERT INTO stockup_idempotency (key,user_id,response_json,created_at) VALUES (?,?,?,?)", [storedKey, actor.id, JSON.stringify({ workOrderId }), now]);
      return { ok: true, idempotentReplay: false, workOrder: hydrateWarehouseWorkOrder(store.first("SELECT * FROM stockup_warehouse_work_orders WHERE id=?", [workOrderId]), context) };
    });
  }

  function listWarehouseWorkOrders(filters = {}, context = {}) {
    const where = [];
    const params = [];
    if (!context.viewAll) { where.push("r.requester_id=?"); params.push(userOf(context).id); }
    if (context.warehouseIds?.length) {
      const placeholders = context.warehouseIds.map(() => "?").join(",");
      where.push(`(w.domestic_warehouse_id IN (${placeholders}) OR r.destination_warehouse_id IN (${placeholders}))`);
      params.push(...context.warehouseIds, ...context.warehouseIds);
    }
    if (context.countries?.length) { where.push(`r.destination_country IN (${context.countries.map(() => "?").join(",")})`); params.push(...context.countries); }
    if (context.skus?.length) { where.push(`w.id IN (SELECT work_order_id FROM stockup_warehouse_work_order_lines WHERE UPPER(sku) IN (${context.skus.map(() => "?").join(",")}))`); params.push(...context.skus); }
    if (filters.requestId) { where.push("w.request_id=?"); params.push(String(filters.requestId)); }
    if (filters.status && filters.status !== "all") { where.push("w.status=?"); params.push(String(filters.status)); }
    if (filters.warehouseId) { where.push("w.domestic_warehouse_id=?"); params.push(String(filters.warehouseId)); }
    if (filters.keyword) {
      const keyword = `%${String(filters.keyword).trim()}%`;
      where.push("(w.work_order_no LIKE ? OR r.request_no LIKE ? OR w.domestic_warehouse_name LIKE ? OR w.id IN (SELECT work_order_id FROM stockup_warehouse_work_order_lines WHERE sku LIKE ? OR product_name LIKE ?))");
      params.push(keyword, keyword, keyword, keyword, keyword);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = number(store.first(`SELECT COUNT(*) AS count FROM stockup_warehouse_work_orders w JOIN stockup_requests r ON r.id=w.request_id ${clause}`, params)?.count);
    const rows = store.all(`SELECT w.* FROM stockup_warehouse_work_orders w JOIN stockup_requests r ON r.id=w.request_id ${clause}
      ORDER BY CASE w.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, CASE WHEN w.expected_arrival_at<datetime('now') AND w.status NOT IN ('inventory_ready','ready_to_ship','partially_shipped','completed','cancelled') THEN 0 ELSE 1 END, w.updated_at DESC LIMIT 300`, params);
    return { ok: true, total, workOrders: rows.map((row) => hydrateWarehouseWorkOrder(row, context)) };
  }

  function getWarehouseWorkOrder(workOrderId, context = {}) {
    const row = store.first("SELECT * FROM stockup_warehouse_work_orders WHERE id=?", [String(workOrderId || "")]);
    if (!row) throw Object.assign(new Error("国内仓工单不存在。"), { statusCode: 404, code: "warehouse_work_order_not_found" });
    return hydrateWarehouseWorkOrder(row, context);
  }

  function warehouseWorkOrderStatus(workOrderId) {
    const lines = store.all("SELECT * FROM stockup_warehouse_work_order_lines WHERE work_order_id=?", [workOrderId]).map(warehouseWorkOrderLineFromRow);
    const routes = store.all("SELECT * FROM stockup_warehouse_routes WHERE work_order_id=?", [workOrderId]).map(warehouseRouteFromRow);
    const routeLines = store.all("SELECT rl.*,r.status,r.route_type FROM stockup_warehouse_route_lines rl JOIN stockup_warehouse_routes r ON r.id=rl.route_id WHERE r.work_order_id=? AND r.status!='cancelled'", [workOrderId]);
    const inspected = lines.length > 0 && lines.every((line) => line.status === "inspected");
    const terminalStatuses = new Set(["dispatched", "in_transit", "delivered", "received", "shelved", "held"]);
    const terminalByLine = new Map();
    for (const line of routeLines) if (terminalStatuses.has(String(line.status))) terminalByLine.set(String(line.work_order_line_id), number(terminalByLine.get(String(line.work_order_line_id))) + number(line.quantity));
    const allHandled = inspected && lines.every((line) => money(number(terminalByLine.get(line.id))) >= money(line.goodQty));
    const anyHandled = [...terminalByLine.values()].some((qty) => qty > 0);
    return { status: allHandled ? "completed" : inspected ? (anyHandled ? "partially_shipped" : "ready_to_ship") : "inspecting", completed: allHandled, routes };
  }

  function replaceWarehouseProcessing(workOrder, payload, context, now) {
    const currentLines = new Map(store.all("SELECT * FROM stockup_warehouse_work_order_lines WHERE work_order_id=?", [workOrder.id]).map((line) => [String(line.id), warehouseWorkOrderLineFromRow(line)]));
    const submittedLines = Array.isArray(payload.lines) ? payload.lines : [];
    if (submittedLines.length !== currentLines.size || submittedLines.some((line) => !currentLines.has(String(line.id || line.workOrderLineId || "")))) {
      throw Object.assign(new Error("请完整填写本工单全部商品的验收结果。"), { statusCode: 400, code: "warehouse_inspection_incomplete" });
    }
    for (const input of submittedLines) {
      const line = currentLines.get(String(input.id || input.workOrderLineId));
      const values = Object.fromEntries(["receivedQty", "goodQty", "damagedQty", "shortageQty", "pendingQty", "replacementCartonCount", "cartonCount", "unitsPerCarton", "cartonLengthCm", "cartonWidthCm", "cartonHeightCm", "cartonWeightKg"].map((key) => [key, number(input[key])]));
      if (Object.values(values).some((value) => value < 0)) throw Object.assign(new Error(`${line.sku} 的验收和包装数据不能为负数。`), { statusCode: 400, code: "invalid_warehouse_inspection" });
      if (money(values.receivedQty) !== money(values.goodQty + values.damagedQty + values.pendingQty)) throw Object.assign(new Error(`${line.sku} 的实收数量必须等于良品、破损和待判数量之和。`), { statusCode: 400, code: "warehouse_receipt_quantity_mismatch" });
      if (money(line.expectedQty) !== money(values.receivedQty + values.shortageQty)) throw Object.assign(new Error(`${line.sku} 的预计数量必须等于实收与短缺数量之和。`), { statusCode: 400, code: "warehouse_expected_quantity_mismatch" });
      if (values.goodQty > 0 && [values.cartonCount, values.unitsPerCarton, values.cartonLengthCm, values.cartonWidthCm, values.cartonHeightCm, values.cartonWeightKg].some((value) => value <= 0)) {
        throw Object.assign(new Error(`${line.sku} 请补齐箱数、箱规、长宽高和单箱重量。`), { statusCode: 400, code: "warehouse_package_required" });
      }
      if (values.goodQty > 0 && (!String(input.lotNo || "").trim() || !String(input.barcode || "").trim())) throw Object.assign(new Error(`${line.sku} 请登记批号和商品条码。`), { statusCode: 400, code: "warehouse_traceability_required" });
      store.run(`UPDATE stockup_warehouse_work_order_lines SET received_qty=?,good_qty=?,damaged_qty=?,shortage_qty=?,pending_qty=?,requires_repack=?,replacement_carton_count=?,lot_no=?,barcode=?,carton_count=?,units_per_carton=?,carton_length_cm=?,carton_width_cm=?,carton_height_cm=?,carton_weight_kg=?,inspection_note=?,status='inspected',updated_at=? WHERE id=?`,
        [values.receivedQty, values.goodQty, values.damagedQty, values.shortageQty, values.pendingQty, input.requiresRepack ? 1 : 0, values.replacementCartonCount,
          String(input.lotNo || ""), String(input.barcode || ""), values.cartonCount, values.unitsPerCarton, values.cartonLengthCm, values.cartonWidthCm, values.cartonHeightCm,
          values.cartonWeightKg, String(input.inspectionNote || ""), now, line.id]);
      currentLines.set(line.id, { ...line, ...values });
    }
    if (Array.isArray(payload.expenses)) {
      store.run("DELETE FROM stockup_warehouse_expenses WHERE work_order_id=?", [workOrder.id]);
      for (const expense of payload.expenses) {
        const amountCny = money(expense.amountCny);
        if (amountCny <= 0) throw Object.assign(new Error("仓内费用金额必须大于 0。"), { statusCode: 400, code: "invalid_warehouse_expense" });
        store.run(`INSERT INTO stockup_warehouse_expenses
          (id,work_order_id,category,name,amount_cny,occurred_at,vendor,invoice_no,voucher_url,note,review_status,included_in_cost,created_by,created_by_name,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [id("swwe"), workOrder.id, required(expense.category, "费用类型"), required(expense.name || expense.category, "费用名称"), amountCny,
          String(expense.occurredAt || now.slice(0, 10)), String(expense.vendor || ""), String(expense.invoiceNo || ""), String(expense.voucherUrl || ""), String(expense.note || ""),
          "pending_review", expense.includedInCost === false ? 0 : 1, userOf(context).id, userOf(context).name, now, now]);
      }
    }
    if (Array.isArray(payload.routes)) {
      const routeTypes = new Set(["overseas_warehouse", "domestic_customer", "hold"]);
      const routeStatuses = new Set(["planned", "ready", "dispatched", "in_transit", "delivered", "received", "shelved", "held", "cancelled"]);
      const totals = new Map();
      for (const route of payload.routes) {
        if (!routeTypes.has(String(route.routeType))) throw Object.assign(new Error("发运去向类型不正确。"), { statusCode: 400, code: "invalid_warehouse_route" });
        if (route.routeType !== "hold" && !String(route.destinationName || "").trim()) throw Object.assign(new Error("请填写发运目的地。"), { statusCode: 400, code: "warehouse_route_destination_required" });
        if (!routeStatuses.has(String(route.status || "planned"))) throw Object.assign(new Error("发运状态不正确。"), { statusCode: 400, code: "invalid_warehouse_route_status" });
        for (const routeLine of Array.isArray(route.lines) ? route.lines : []) {
          const lineId = String(routeLine.workOrderLineId || "");
          if (!currentLines.has(lineId)) throw Object.assign(new Error("发运清单包含不属于本工单的商品。"), { statusCode: 400, code: "warehouse_route_line_not_found" });
          const quantity = number(routeLine.quantity);
          if (quantity <= 0) throw Object.assign(new Error("发运数量必须大于 0。"), { statusCode: 400, code: "invalid_warehouse_route_quantity" });
          totals.set(lineId, number(totals.get(lineId)) + quantity);
        }
      }
      for (const [lineId, allocated] of totals) if (money(allocated) > money(currentLines.get(lineId).goodQty)) throw Object.assign(new Error(`${currentLines.get(lineId).sku} 的累计分配数量不能超过验收良品数量。`), { statusCode: 409, code: "warehouse_route_overallocated" });
      store.run("DELETE FROM stockup_warehouse_route_lines WHERE route_id IN (SELECT id FROM stockup_warehouse_routes WHERE work_order_id=?)", [workOrder.id]);
      store.run("DELETE FROM stockup_warehouse_routes WHERE work_order_id=?", [workOrder.id]);
      for (const route of payload.routes) {
        const routeId = id("swwr");
        const status = String(route.status || (route.routeType === "hold" ? "held" : "planned"));
        store.run(`INSERT INTO stockup_warehouse_routes
          (id,work_order_id,route_no,route_type,destination_id,destination_name,destination_country,destination_address,contact_name,contact_phone,carrier,transport_mode,tracking_no,freight_forwarder,status,planned_pickup_at,dispatched_at,delivered_at,note,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [routeId, workOrder.id, businessNo("DWR"), String(route.routeType), String(route.destinationId || ""),
          String(route.destinationName || (route.routeType === "hold" ? workOrder.domesticWarehouseName : "")), String(route.destinationCountry || ""), String(route.destinationAddress || ""),
          String(route.contactName || ""), String(route.contactPhone || ""), String(route.carrier || ""), String(route.transportMode || ""), String(route.trackingNo || ""),
          String(route.freightForwarder || ""), status, String(route.plannedPickupAt || ""), String(route.dispatchedAt || (status === "dispatched" ? now : "")),
          String(route.deliveredAt || ""), String(route.note || ""), now, now]);
        for (const routeLine of Array.isArray(route.lines) ? route.lines : []) store.run("INSERT INTO stockup_warehouse_route_lines (id,route_id,work_order_line_id,quantity) VALUES (?,?,?,?)", [id("swwrl"), routeId, String(routeLine.workOrderLineId), number(routeLine.quantity)]);
      }
    }
  }

  function applyWarehouseWorkOrderAction(workOrderId, payload, context, idempotencyKey = "") {
    const safeId = String(workOrderId || "");
    if (idempotencyKey) {
      const receipt = store.first("SELECT response_json FROM stockup_warehouse_command_receipts WHERE idempotency_key=?", [String(idempotencyKey)]);
      if (receipt) return { ...parseJson(receipt.response_json, {}), idempotentReplay: true };
    }
    const current = getWarehouseWorkOrder(safeId, context);
    if (payload.expectedVersion !== undefined && number(payload.expectedVersion) !== current.version) throw Object.assign(new Error("国内仓工单已被其他人更新，请刷新后重试。"), { statusCode: 409, code: "warehouse_work_order_version_conflict", latest: current });
    const action = String(payload.action || "");
    if (["accept", "process", "route_status"].includes(action)) assertPackingWarehouseWorkOpen(store, current.requestId);
    const now = nowIso();
    return store.transaction(() => {
      if (action === "accept") {
        if (!["draft", "waiting_receipt"].includes(current.status)) throw Object.assign(new Error("当前工单状态不能接单。"), { statusCode: 409, code: "warehouse_work_order_transition" });
        store.run("UPDATE stockup_warehouse_work_orders SET status='inspecting',accepted_at=?,version=version+1,updated_at=? WHERE id=?", [now, now, safeId]);
        addWarehouseWorkOrderEvent(safeId, "accepted", "国内仓已接单", String(payload.note || "仓库已确认待收货商品"), context);
      } else if (action === "process") {
        if (!["waiting_receipt", "inspecting", "ready_to_ship", "partially_shipped", "completed"].includes(current.status)) throw Object.assign(new Error("当前工单状态不能登记仓库作业。"), { statusCode: 409, code: "warehouse_work_order_transition" });
        replaceWarehouseProcessing(current, payload, context, now);
        const state = warehouseWorkOrderStatus(safeId);
        if (payload.requireComplete && !state.completed) throw Object.assign(new Error("请将全部验收良品发出或明确登记留仓后再完结工单。"), { statusCode: 409, code: "warehouse_work_order_not_fully_handled" });
        const lineRows = store.all("SELECT * FROM stockup_warehouse_work_order_lines WHERE work_order_id=?", [safeId]).map(warehouseWorkOrderLineFromRow);
        const exceptionCount = lineRows.reduce((sum, line) => sum + (line.damagedQty > 0 ? 1 : 0) + (line.shortageQty > 0 ? 1 : 0) + (line.pendingQty > 0 ? 1 : 0), 0);
        store.run("UPDATE stockup_warehouse_work_orders SET status=?,exception_count=?,completed_at=?,version=version+1,updated_at=? WHERE id=?", [state.status, exceptionCount, state.completed ? now : "", now, safeId]);
        addWarehouseWorkOrderEvent(safeId, "processed", state.completed ? "国内仓作业已完结" : "国内仓作业已更新", String(payload.note || "验收、包装、费用与发运数据已登记"), context, { status: state.status, exceptionCount });
      } else if (action === "route_status") {
        const route = store.first("SELECT * FROM stockup_warehouse_routes WHERE id=? AND work_order_id=?", [String(payload.routeId || ""), safeId]);
        const nextStatus = String(payload.status || "");
        if (!route || !["planned", "ready", "dispatched", "in_transit", "delivered", "received", "shelved", "held", "cancelled"].includes(nextStatus)) throw Object.assign(new Error("发运线路或状态不正确。"), { statusCode: 400, code: "invalid_warehouse_route_status" });
        store.run("UPDATE stockup_warehouse_routes SET status=?,tracking_no=COALESCE(NULLIF(?,''),tracking_no),dispatched_at=CASE WHEN ?='dispatched' AND COALESCE(dispatched_at,'')='' THEN ? ELSE dispatched_at END,delivered_at=CASE WHEN ? IN ('delivered','received','shelved') THEN ? ELSE delivered_at END,note=COALESCE(NULLIF(?,''),note),updated_at=? WHERE id=?", [nextStatus, String(payload.trackingNo || ""), nextStatus, now, nextStatus, now, String(payload.note || ""), now, route.id]);
        const state = warehouseWorkOrderStatus(safeId);
        store.run("UPDATE stockup_warehouse_work_orders SET status=?,completed_at=?,version=version+1,updated_at=? WHERE id=?", [state.status, state.completed ? (current.completedAt || now) : "", now, safeId]);
        addWarehouseWorkOrderEvent(safeId, "route_updated", "发运进度已更新", `${route.destination_name} · ${nextStatus}`, context, { routeId: route.id, status: nextStatus });
      } else if (action === "review_expense") {
        const reviewStatus = String(payload.reviewStatus || "");
        if (!["approved", "rejected"].includes(reviewStatus)) throw Object.assign(new Error("费用复核状态不正确。"), { statusCode: 400, code: "invalid_warehouse_expense_review" });
        const expense = store.first("SELECT * FROM stockup_warehouse_expenses WHERE id=? AND work_order_id=?", [String(payload.expenseId || ""), safeId]);
        if (!expense) throw Object.assign(new Error("仓内费用不存在。"), { statusCode: 404, code: "warehouse_expense_not_found" });
        const includedInCost = reviewStatus === "approved" && payload.includedInCost !== false;
        store.run("UPDATE stockup_warehouse_expenses SET review_status=?,included_in_cost=?,note=CASE WHEN ?='' THEN note ELSE ? END,updated_at=? WHERE id=?", [reviewStatus, includedInCost ? 1 : 0, String(payload.note || ""), String(payload.note || ""), now, expense.id]);
        const costItemId = `warehouse-expense:${expense.id}`;
        if (includedInCost) {
          const actor = userOf(context);
          store.run(`INSERT INTO stockup_cost_items
            (id,request_id,shipment_id,receipt_id,category,name,stage,vendor,invoice_no,occurred_at,original_amount,currency,exchange_rate,amount_cny,included,allocation_method,note,status,created_by,created_at,updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET category=excluded.category,name=excluded.name,stage=excluded.stage,vendor=excluded.vendor,invoice_no=excluded.invoice_no,occurred_at=excluded.occurred_at,original_amount=excluded.original_amount,amount_cny=excluded.amount_cny,included=1,note=excluded.note,status='recorded',updated_at=excluded.updated_at`,
          [costItemId, current.requestId, "", "", String(expense.category), String(expense.name), "国内仓", String(expense.vendor || ""), String(expense.invoice_no || ""), String(expense.occurred_at || now.slice(0, 10)), number(expense.amount_cny), "CNY", 1, money(expense.amount_cny), 1, "quantity", `${current.workOrderNo} · ${String(expense.note || "")}`.trim(), "recorded", actor.id, now, now]);
        } else {
          store.run("UPDATE stockup_cost_items SET included=0,status='excluded',updated_at=? WHERE id=?", [now, costItemId]);
        }
        store.run("UPDATE stockup_warehouse_work_orders SET version=version+1,updated_at=? WHERE id=?", [now, safeId]);
        addWarehouseWorkOrderEvent(safeId, "expense_reviewed", reviewStatus === "approved" ? "仓内费用已计入成本" : "仓内费用已驳回", `${expense.category} · ¥${money(expense.amount_cny)}`, context, { expenseId: expense.id, reviewStatus });
      } else if (action === "cancel") {
        if (current.status === "completed") throw Object.assign(new Error("已完结工单不能取消。"), { statusCode: 409, code: "warehouse_work_order_transition" });
        store.run("UPDATE stockup_warehouse_work_orders SET status='cancelled',version=version+1,updated_at=? WHERE id=?", [now, safeId]);
        addWarehouseWorkOrderEvent(safeId, "cancelled", "国内仓工单已取消", String(payload.note || ""), context);
      } else {
        throw Object.assign(new Error("不支持的国内仓工单操作。"), { statusCode: 400, code: "unsupported_warehouse_work_order_action" });
      }
      const response = { ok: true, idempotentReplay: false, workOrder: getWarehouseWorkOrder(safeId, context) };
      if (idempotencyKey) store.run("INSERT INTO stockup_warehouse_command_receipts (idempotency_key,work_order_id,response_json,created_at) VALUES (?,?,?,?)", [String(idempotencyKey), safeId, JSON.stringify(response), now]);
      return response;
    });
  }

  function markWarehouseWorkOrderPublished(workOrderId, result, context) {
    const current = getWarehouseWorkOrder(workOrderId, context);
    const now = nowIso();
    return store.transaction(() => {
      store.run("UPDATE stockup_warehouse_work_orders SET collaboration_event_id=?,collaboration_core_ref_id=?,published_at=?,published_by=?,status=CASE WHEN status='draft' THEN 'waiting_receipt' ELSE status END,version=version+1,updated_at=? WHERE id=?",
        [String(result.eventId || ""), String(result.coreRefId || current.id), now, userOf(context).name, now, current.id]);
      addWarehouseWorkOrderEvent(current.id, "published", "工单已推送国内仓", String(result.deliveryMessage || "伙伴门户已收到任务"), context, { eventId: result.eventId, coreRefId: result.coreRefId });
      return { ok: true, workOrder: getWarehouseWorkOrder(current.id, context) };
    });
  }

  function warehouseWorkOrderDashboard(filters = {}, context = {}) {
    const listed = listWarehouseWorkOrders(filters, context);
    const workOrders = listed.workOrders;
    const currentOrders = workOrders.filter((order) => !order.packingHistory);
    const statuses = ["draft", "waiting_receipt", "inspecting", "inspection_review", "inventory_ready", "ready_to_ship", "partially_shipped", "completed", "exception", "cancelled"];
    const counts = Object.fromEntries(statuses.map((status) => [status, currentOrders.filter((item) => item.status === status).length]));
    const receiptCompletedStatuses = new Set(["inventory_ready", "ready_to_ship", "partially_shipped", "completed", "cancelled"]);
    counts.overdue = currentOrders.filter((item) => !receiptCompletedStatuses.has(item.status) && item.expectedArrivalAt && Date.parse(item.expectedArrivalAt) < Date.now()).length;
    const routeBreakdown = { overseas_warehouse: 0, domestic_customer: 0, hold: 0 };
    const expenseBreakdown = {};
    const waitingProducts = [];
    for (const workOrder of workOrders) {
      for (const route of workOrder.routes) for (const line of route.lines) routeBreakdown[route.routeType] = number(routeBreakdown[route.routeType]) + line.quantity;
      for (const expense of workOrder.expenses) if (expense.includedInCost) expenseBreakdown[expense.category] = money(number(expenseBreakdown[expense.category]) + expense.amountCny);
      if (!workOrder.packingHistory && ["waiting_receipt", "inspecting"].includes(workOrder.status)) for (const line of workOrder.lines) waitingProducts.push({
        workOrderId: workOrder.id, workOrderNo: workOrder.workOrderNo, requestNo: workOrder.requestNo, domesticWarehouseId: workOrder.domesticWarehouseId,
        domesticWarehouseName: workOrder.domesticWarehouseName, expectedArrivalAt: workOrder.expectedArrivalAt, status: workOrder.status, priority: workOrder.priority,
        sku: line.sku, productName: line.productName, imageUrl: line.imageUrl, expectedQty: line.expectedQty, receivedQty: line.receivedQty, unit: line.unit,
      });
    }
    return {
      ok: true,
      generatedAt: nowIso(),
      counts,
      totals: {
        workOrders: workOrders.length,
        expectedQty: workOrders.reduce((sum, item) => sum + item.expectedQty, 0),
        receivedQty: workOrders.reduce((sum, item) => sum + item.receivedQty, 0),
        goodQty: workOrders.reduce((sum, item) => sum + item.goodQty, 0),
        damagedQty: workOrders.reduce((sum, item) => sum + item.damagedQty, 0),
        shortageQty: workOrders.reduce((sum, item) => sum + item.shortageQty, 0),
        expenseCny: money(workOrders.reduce((sum, item) => sum + item.expenseTotalCny, 0)),
      },
      routeBreakdown,
      expenseBreakdown,
      waitingProducts: waitingProducts.sort((left, right) => String(left.expectedArrivalAt).localeCompare(String(right.expectedArrivalAt))).slice(0, 300),
      workOrders,
    };
  }

  function listNotifications(context) {
    const recipientId = userOf(context).id;
    const items = store.all("SELECT * FROM stockup_notifications WHERE recipient_id=? ORDER BY created_at DESC LIMIT 100", [recipientId]).map((row) => ({ id: String(row.id), requestId: String(row.request_id), title: String(row.title), message: String(row.message), createdAt: String(row.created_at), readAt: String(row.read_at || "") }));
    return { ok: true, unread: items.filter((item) => !item.readAt).length, items };
  }

  function markNotificationRead(notificationId, context) {
    store.run("UPDATE stockup_notifications SET read_at=? WHERE id=? AND recipient_id=?", [nowIso(), String(notificationId), userOf(context).id]);
    store.persist();
    return { ok: true };
  }

  const v2Service = createStockupV2Service({ store, inventoryGateway, getRequest, getShipment, addEvent });
  const v3Service = createStockupV3Service({
    store,
    inventoryGateway,
    getRequest,
    addEvent,
    prepareAdditionalLines: v2Service.prepareAdditionalLines,
    enabled: fulfillmentV3Enabled,
    pilotRequestRefs: fulfillmentV3PilotRequestRefs,
    adminOnly: fulfillmentV3AdminOnly,
  });
  function getJourneyRequest(requestId, context = {}) {
    const request = v3Service.decorateRequest(getRequest(requestId, context), context);
    request.lifecycleActions = requestLifecycleActions(request);
    return request;
  }

  return {
    addCostItem, updateCostItem, voidCostItem, beginShipmentWmsPush, completeShipmentWmsPush, confirmReceipt, costPreview, createRequest, createShipment, createTask, dispatchShipment, failShipmentWmsPush, getRequest, getShipment,
    listMonthlyCostPeriods, listNotifications, listReceipts, listRequests, listShipments, listTasks, markNotificationRead, monthlyCostReport, reconciliationFacts, reconcileDeletedShipmentWmsOrder, voidShipmentWmsOrder,
    applyWarehouseWorkOrderAction, createWarehouseWorkOrder, getWarehouseWorkOrder, listWarehouseWorkOrders, markWarehouseWorkOrderPublished, warehouseWorkOrderDashboard,
    rollbackRequest, saveCostVersion, setRequestStatus, updateMonthlyCostPeriod, updateReceiptLifecycle, updateRequest, updateShipment, updateTask,
    getJourneyRequest,
    ...v2Service,
    ...v3Service,
  };
}
