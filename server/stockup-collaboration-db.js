import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import initSqlJs from "sql.js";

function rows(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const output = [];
    while (statement.step()) output.push(statement.getAsObject());
    return output;
  } finally {
    statement.free();
  }
}
export async function initStockupCollaborationStore(dbPath) {
  const SQL = await initSqlJs();
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = existsSync(dbPath) ? new SQL.Database(readFileSync(dbPath)) : new SQL.Database();
  db.run(`
    PRAGMA foreign_keys = ON;
    PRAGMA user_version = 1;
    CREATE TABLE IF NOT EXISTS stockup_packing_drafts (
      request_id TEXT PRIMARY KEY REFERENCES stockup_requests(id),
      request_version INTEGER NOT NULL,
      version INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('draft','pushing','pushed','needs_manual_check')),
      reference_no TEXT NOT NULL UNIQUE,
      packing_json TEXT NOT NULL,
      wms_order_no TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stockup_requests (
      id TEXT PRIMARY KEY,
      request_no TEXT NOT NULL UNIQUE,
      project TEXT NOT NULL,
      destination_country TEXT NOT NULL,
      destination_warehouse_id TEXT,
      destination_warehouse_name TEXT NOT NULL,
      expected_arrival_at TEXT NOT NULL,
      priority TEXT NOT NULL,
      reason TEXT NOT NULL,
      platform TEXT,
      note TEXT,
      status TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      assignee_id TEXT,
      assignee_name TEXT,
      exception_count INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_requests_status ON stockup_requests(status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_stockup_requests_requester ON stockup_requests(requester_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_stockup_requests_destination ON stockup_requests(destination_warehouse_id, expected_arrival_at);

    CREATE TABLE IF NOT EXISTS stockup_request_lines (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      product_id TEXT,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      image_url TEXT,
      specification TEXT,
      method TEXT NOT NULL,
      requested_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      target_unit_cost_cny REAL,
      expected_arrival_at TEXT,
      note TEXT,
      status TEXT NOT NULL,
      fulfilled_qty REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_lines_request ON stockup_request_lines(request_id);
    CREATE INDEX IF NOT EXISTS idx_stockup_lines_sku ON stockup_request_lines(sku, status);

    CREATE TABLE IF NOT EXISTS stockup_execution_tasks (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      line_id TEXT NOT NULL,
      task_no TEXT NOT NULL UNIQUE,
      method TEXT NOT NULL,
      assignee_id TEXT,
      assignee_name TEXT,
      supplier_name TEXT,
      planned_qty REAL NOT NULL,
      ordered_qty REAL NOT NULL DEFAULT 0,
      completed_qty REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      expected_order_at TEXT,
      expected_completed_at TEXT,
      actual_ordered_at TEXT,
      actual_completed_at TEXT,
      exception_type TEXT,
      exception_note TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id),
      FOREIGN KEY(line_id) REFERENCES stockup_request_lines(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_tasks_status ON stockup_execution_tasks(status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_stockup_tasks_request ON stockup_execution_tasks(request_id, line_id);

    CREATE TABLE IF NOT EXISTS stockup_progress_events (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      line_id TEXT,
      task_id TEXT,
      shipment_id TEXT,
      receipt_id TEXT,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      visibility TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_events_request ON stockup_progress_events(request_id, occurred_at);

    CREATE TABLE IF NOT EXISTS stockup_shipments (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      shipment_no TEXT NOT NULL UNIQUE,
      origin_warehouse TEXT,
      origin_warehouse_id TEXT,
      origin_address TEXT,
      destination_warehouse_id TEXT,
      destination_warehouse_name TEXT NOT NULL,
      destination_country TEXT NOT NULL,
      destination_address TEXT,
      destination_contact_name TEXT,
      destination_contact_phone TEXT,
      carrier TEXT,
      transport_mode TEXT,
      tracking_no TEXT,
      etd TEXT,
      eta TEXT,
      actual_shipped_at TEXT,
      status TEXT NOT NULL,
      packages REAL NOT NULL DEFAULT 0,
      total_weight_kg REAL NOT NULL DEFAULT 0,
      total_volume_m3 REAL NOT NULL DEFAULT 0,
      chargeable_weight_kg REAL NOT NULL DEFAULT 0,
      billing_method TEXT NOT NULL DEFAULT 'weight',
      carrier_packages REAL NOT NULL DEFAULT 0,
      carrier_actual_weight_kg REAL NOT NULL DEFAULT 0,
      chargeable_volume_m3 REAL NOT NULL DEFAULT 0,
      billing_unit_price_cny REAL NOT NULL DEFAULT 0,
      billing_extra_fee_cny REAL NOT NULL DEFAULT 0,
      quoted_freight_cny REAL NOT NULL DEFAULT 0,
      note TEXT,
      box_mark TEXT,
      inventory_movement_id TEXT,
      wms_provider_id TEXT,
      wms_document_type TEXT,
      wms_push_status TEXT NOT NULL DEFAULT 'not_created',
      wms_order_no TEXT,
      wms_push_error TEXT,
      wms_push_attempts INTEGER NOT NULL DEFAULT 0,
      wms_pushed_at TEXT,
      wms_pushed_by TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_shipments_status ON stockup_shipments(status, eta);
    CREATE TABLE IF NOT EXISTS stockup_shipment_lines (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL,
      request_id TEXT,
      task_id TEXT NOT NULL,
      line_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      image_url TEXT,
      shipped_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      base_unit_cost_cny REAL NOT NULL DEFAULT 0,
      weight_kg REAL NOT NULL DEFAULT 0,
      volume_m3 REAL NOT NULL DEFAULT 0
      ,carton_count REAL NOT NULL DEFAULT 0
      ,units_per_carton REAL NOT NULL DEFAULT 0
      ,carton_length_cm REAL NOT NULL DEFAULT 0
      ,carton_width_cm REAL NOT NULL DEFAULT 0
       ,carton_height_cm REAL NOT NULL DEFAULT 0
       ,carton_weight_kg REAL NOT NULL DEFAULT 0
       ,packaging_groups_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS stockup_shipment_request_links (
      shipment_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(shipment_id, request_id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_shipment_links_request ON stockup_shipment_request_links(request_id, shipment_id);

    CREATE TABLE IF NOT EXISTS stockup_receipts (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      shipment_id TEXT NOT NULL,
      receipt_no TEXT NOT NULL UNIQUE,
      warehouse_id TEXT,
      warehouse_name TEXT NOT NULL,
      wms_inbound_no TEXT,
      arrived_at TEXT NOT NULL,
      shelved_at TEXT,
      status TEXT NOT NULL,
      note TEXT,
      lifecycle_status TEXT NOT NULL DEFAULT 'active',
      archived_at TEXT,
      archived_by TEXT,
      deleted_at TEXT,
      deleted_by TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_receipts_arrival ON stockup_receipts(arrived_at, warehouse_id);
    CREATE TABLE IF NOT EXISTS stockup_receipt_lines (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL,
      shipment_line_id TEXT NOT NULL,
      line_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      expected_qty REAL NOT NULL,
      received_qty REAL NOT NULL,
      good_qty REAL NOT NULL,
      damaged_qty REAL NOT NULL,
      shortage_qty REAL NOT NULL,
      pending_qty REAL NOT NULL,
      shelved_qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      exception_note TEXT
    );

    CREATE TABLE IF NOT EXISTS stockup_cost_items (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      shipment_id TEXT,
      receipt_id TEXT,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      stage TEXT NOT NULL,
      vendor TEXT,
      invoice_no TEXT,
      occurred_at TEXT NOT NULL,
      original_amount REAL NOT NULL,
      currency TEXT NOT NULL,
      exchange_rate REAL NOT NULL,
      amount_cny REAL NOT NULL,
      included INTEGER NOT NULL,
      allocation_method TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_cost_items_receipt ON stockup_cost_items(receipt_id, status);
    CREATE TABLE IF NOT EXISTS stockup_cost_allocations (
      id TEXT PRIMARY KEY,
      cost_item_id TEXT NOT NULL,
      receipt_line_id TEXT NOT NULL,
      allocated_amount_cny REAL NOT NULL,
      allocation_basis REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS stockup_cost_versions (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      version_type TEXT NOT NULL,
      status TEXT NOT NULL,
      costing_qty REAL NOT NULL,
      goods_cost_cny REAL NOT NULL,
      allocated_cost_cny REAL NOT NULL,
      total_cost_cny REAL NOT NULL,
      unit_cost_cny REAL NOT NULL,
      snapshot_json TEXT NOT NULL,
      note TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      locked_by TEXT,
      locked_at TEXT,
      UNIQUE(receipt_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_cost_versions_locked ON stockup_cost_versions(status, locked_at);

    CREATE TABLE IF NOT EXISTS stockup_monthly_cost_periods (
      month TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'active',
      archived_at TEXT,
      archived_by TEXT,
      deleted_at TEXT,
      deleted_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stockup_notifications (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      read_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_notifications_recipient ON stockup_notifications(recipient_id, read_at, created_at);
    CREATE TABLE IF NOT EXISTS stockup_idempotency (
      key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stockup_warehouse_work_orders (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      work_order_no TEXT NOT NULL UNIQUE,
      organization_code TEXT NOT NULL,
      domestic_warehouse_id TEXT NOT NULL,
      domestic_warehouse_name TEXT NOT NULL,
      expected_arrival_at TEXT,
      sender_name TEXT,
      sender_contact TEXT,
      inbound_carrier TEXT,
      inbound_tracking_no TEXT,
      instructions TEXT,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL,
      collaboration_event_id TEXT,
      collaboration_core_ref_id TEXT,
      published_at TEXT,
      published_by TEXT,
      accepted_at TEXT,
      completed_at TEXT,
      exception_count INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_orders_status ON stockup_warehouse_work_orders(status, expected_arrival_at, updated_at);
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_orders_request ON stockup_warehouse_work_orders(request_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_orders_warehouse ON stockup_warehouse_work_orders(domestic_warehouse_id, status);

    CREATE TABLE IF NOT EXISTS stockup_warehouse_work_order_lines (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      request_line_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      image_url TEXT,
      expected_qty REAL NOT NULL,
      received_qty REAL NOT NULL DEFAULT 0,
      good_qty REAL NOT NULL DEFAULT 0,
      damaged_qty REAL NOT NULL DEFAULT 0,
      shortage_qty REAL NOT NULL DEFAULT 0,
      pending_qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      requires_repack INTEGER NOT NULL DEFAULT 0,
      replacement_carton_count REAL NOT NULL DEFAULT 0,
      lot_no TEXT,
      barcode TEXT,
      carton_count REAL NOT NULL DEFAULT 0,
      units_per_carton REAL NOT NULL DEFAULT 0,
      carton_length_cm REAL NOT NULL DEFAULT 0,
      carton_width_cm REAL NOT NULL DEFAULT 0,
      carton_height_cm REAL NOT NULL DEFAULT 0,
      carton_weight_kg REAL NOT NULL DEFAULT 0,
      inspection_note TEXT,
      status TEXT NOT NULL DEFAULT 'waiting_receipt',
      updated_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id),
      FOREIGN KEY(request_line_id) REFERENCES stockup_request_lines(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_order_lines_order ON stockup_warehouse_work_order_lines(work_order_id, sku);
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_order_lines_request_line ON stockup_warehouse_work_order_lines(request_line_id, work_order_id);

    CREATE TABLE IF NOT EXISTS stockup_warehouse_expenses (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      amount_cny REAL NOT NULL,
      occurred_at TEXT NOT NULL,
      vendor TEXT,
      invoice_no TEXT,
      voucher_url TEXT,
      note TEXT,
      review_status TEXT NOT NULL DEFAULT 'pending_review',
      included_in_cost INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_expenses_order ON stockup_warehouse_expenses(work_order_id, review_status);

    CREATE TABLE IF NOT EXISTS stockup_warehouse_routes (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      route_no TEXT NOT NULL UNIQUE,
      route_type TEXT NOT NULL,
      destination_id TEXT,
      destination_name TEXT NOT NULL,
      destination_country TEXT,
      destination_address TEXT,
      contact_name TEXT,
      contact_phone TEXT,
      carrier TEXT,
      transport_mode TEXT,
      tracking_no TEXT,
      freight_forwarder TEXT,
      status TEXT NOT NULL,
      planned_pickup_at TEXT,
      dispatched_at TEXT,
      delivered_at TEXT,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_routes_order ON stockup_warehouse_routes(work_order_id, status);
    CREATE TABLE IF NOT EXISTS stockup_warehouse_route_lines (
      id TEXT PRIMARY KEY,
      route_id TEXT NOT NULL,
      work_order_line_id TEXT NOT NULL,
      quantity REAL NOT NULL,
      FOREIGN KEY(route_id) REFERENCES stockup_warehouse_routes(id),
      FOREIGN KEY(work_order_line_id) REFERENCES stockup_warehouse_work_order_lines(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_route_lines_route ON stockup_warehouse_route_lines(route_id);
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_route_lines_order_line ON stockup_warehouse_route_lines(work_order_line_id);

    CREATE TABLE IF NOT EXISTS stockup_warehouse_work_order_events (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      payload_json TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_warehouse_events_order ON stockup_warehouse_work_order_events(work_order_id, occurred_at);
    CREATE TABLE IF NOT EXISTS stockup_warehouse_command_receipts (
      idempotency_key TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id)
    );
    CREATE TABLE IF NOT EXISTS container_loading_plans (
      id TEXT PRIMARY KEY,
      plan_no TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_shipment_id TEXT,
      source_shipment_no TEXT,
      destination_warehouse_id TEXT,
      destination_warehouse_name TEXT,
      container_type TEXT NOT NULL,
      status TEXT NOT NULL,
      selected_strategy TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      confirmed_version INTEGER,
      confirmed_at TEXT,
      confirmed_by TEXT,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_container_loading_plans_source ON container_loading_plans(source_shipment_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_container_loading_plans_status ON container_loading_plans(status, updated_at);
    CREATE TABLE IF NOT EXISTS container_loading_plan_versions (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      version_type TEXT NOT NULL,
      strategy TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(plan_id, version),
      FOREIGN KEY(plan_id) REFERENCES container_loading_plans(id)
    );
    CREATE INDEX IF NOT EXISTS idx_container_loading_versions_plan ON container_loading_plan_versions(plan_id, version DESC);
    CREATE TABLE IF NOT EXISTS container_packaging_profiles (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL,
      profile_name TEXT NOT NULL,
      units_per_carton INTEGER NOT NULL,
      carton_length_cm REAL NOT NULL,
      carton_width_cm REAL NOT NULL,
      carton_height_cm REAL NOT NULL,
      carton_weight_kg REAL NOT NULL,
      orientation TEXT NOT NULL,
      fragile INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(sku, profile_name)
    );
    CREATE INDEX IF NOT EXISTS idx_container_packaging_profiles_sku ON container_packaging_profiles(sku, enabled);

    CREATE TABLE IF NOT EXISTS stockup_product_refs (
      id TEXT PRIMARY KEY,
      temporary_sku TEXT NOT NULL UNIQUE,
      formal_sku TEXT,
      product_id TEXT,
      product_name TEXT NOT NULL,
      image_url TEXT,
      specification TEXT,
      shelf_life_managed INTEGER NOT NULL DEFAULT 0,
      coding_status TEXT NOT NULL DEFAULT 'temporary',
      coding_error TEXT,
      coded_at TEXT,
      coded_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_stockup_product_refs_formal_sku ON stockup_product_refs(formal_sku) WHERE formal_sku IS NOT NULL AND formal_sku!='';

    CREATE TABLE IF NOT EXISTS stockup_purchase_orders (
      id TEXT PRIMARY KEY,
      purchase_no TEXT NOT NULL UNIQUE,
      supplier_name TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT '1688',
      external_order_no TEXT,
      order_url TEXT,
      paid_total_cny REAL NOT NULL,
      merchandise_total_cny REAL NOT NULL,
      shared_amount_cny REAL NOT NULL,
      allocation_mode TEXT NOT NULL DEFAULT 'merchandise_value',
      allocation_override_reason TEXT,
      status TEXT NOT NULL DEFAULT 'ordered',
      ordered_at TEXT,
      voucher_json TEXT NOT NULL DEFAULT '[]',
      note TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_purchase_orders_status ON stockup_purchase_orders(status,updated_at);
    CREATE TABLE IF NOT EXISTS stockup_purchase_order_lines (
      id TEXT PRIMARY KEY,
      purchase_order_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      request_line_id TEXT NOT NULL,
      product_ref_id TEXT NOT NULL,
      sku_snapshot TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      merchandise_amount_cny REAL NOT NULL,
      shared_allocation_cny REAL NOT NULL,
      allocated_amount_cny REAL NOT NULL,
      estimated_unit_cost_cny REAL NOT NULL,
      received_qty REAL NOT NULL DEFAULT 0,
      cancelled_qty REAL NOT NULL DEFAULT 0,
      refunded_amount_cny REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ordered',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(purchase_order_id) REFERENCES stockup_purchase_orders(id),
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id),
      FOREIGN KEY(request_line_id) REFERENCES stockup_request_lines(id),
      FOREIGN KEY(product_ref_id) REFERENCES stockup_product_refs(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_purchase_lines_sku ON stockup_purchase_order_lines(UPPER(TRIM(sku_snapshot)));
    CREATE INDEX IF NOT EXISTS idx_stockup_purchase_lines_request ON stockup_purchase_order_lines(request_id,request_line_id);
    CREATE INDEX IF NOT EXISTS idx_stockup_purchase_lines_product ON stockup_purchase_order_lines(product_ref_id,status);

    CREATE TABLE IF NOT EXISTS stockup_inspection_lots (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      work_order_line_id TEXT NOT NULL,
      product_ref_id TEXT NOT NULL,
      purchase_order_line_id TEXT,
      quantity REAL NOT NULL,
      lot_no TEXT NOT NULL,
      barcode TEXT NOT NULL,
      production_date TEXT NOT NULL,
      expiry_date TEXT,
      carton_count REAL NOT NULL DEFAULT 0,
      units_per_carton REAL NOT NULL DEFAULT 0,
      loose_quantity REAL NOT NULL DEFAULT 0,
      carton_length_cm REAL NOT NULL DEFAULT 0,
      carton_width_cm REAL NOT NULL DEFAULT 0,
      carton_height_cm REAL NOT NULL DEFAULT 0,
      carton_weight_kg REAL NOT NULL DEFAULT 0,
      inventory_lot_id TEXT,
      inventory_movement_id TEXT,
      status TEXT NOT NULL DEFAULT 'submitted',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id),
      FOREIGN KEY(work_order_line_id) REFERENCES stockup_warehouse_work_order_lines(id),
      FOREIGN KEY(product_ref_id) REFERENCES stockup_product_refs(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_inspection_lots_order ON stockup_inspection_lots(work_order_id,work_order_line_id);

    CREATE TABLE IF NOT EXISTS stockup_inspection_evidence (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      work_order_line_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      attachment_id TEXT NOT NULL,
      file_name TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(work_order_id) REFERENCES stockup_warehouse_work_orders(id),
      FOREIGN KEY(work_order_line_id) REFERENCES stockup_warehouse_work_order_lines(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_inspection_evidence_order ON stockup_inspection_evidence(work_order_id,work_order_line_id);

    CREATE TABLE IF NOT EXISTS stockup_forwarders (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      note TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stockup_forwarder_locations (
      id TEXT PRIMARY KEY,
      forwarder_id TEXT NOT NULL,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      province TEXT,
      city TEXT,
      address TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      routing_requirements TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(forwarder_id) REFERENCES stockup_forwarders(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_forwarder_locations ON stockup_forwarder_locations(forwarder_id,status);

    CREATE TABLE IF NOT EXISTS stockup_inventory_reservations (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL UNIQUE,
      external_reservation_id TEXT,
      domestic_warehouse_id TEXT NOT NULL,
      status TEXT NOT NULL,
      reserved_at TEXT NOT NULL,
      released_at TEXT,
      committed_at TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(shipment_id) REFERENCES stockup_shipments(id)
    );
    CREATE TABLE IF NOT EXISTS stockup_inventory_reservation_lines (
      id TEXT PRIMARY KEY,
      reservation_id TEXT NOT NULL,
      shipment_line_id TEXT NOT NULL,
      inspection_lot_id TEXT NOT NULL,
      product_ref_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      quantity REAL NOT NULL,
      domestic_lot_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(reservation_id) REFERENCES stockup_inventory_reservations(id),
      FOREIGN KEY(shipment_line_id) REFERENCES stockup_shipment_lines(id),
      FOREIGN KEY(inspection_lot_id) REFERENCES stockup_inspection_lots(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_reservation_lines_product ON stockup_inventory_reservation_lines(product_ref_id,reservation_id);

    CREATE TABLE IF NOT EXISTS stockup_fulfillment_reservations (
      id TEXT PRIMARY KEY,
      allocation_id TEXT NOT NULL,
      external_reservation_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      quantity REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'reserved',
      shipment_id TEXT,
      reference_no TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(allocation_id) REFERENCES stockup_fulfillment_allocations(id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_stockup_fulfillment_reservation_external ON stockup_fulfillment_reservations(external_reservation_id);
    CREATE INDEX IF NOT EXISTS idx_stockup_fulfillment_reservation_allocation ON stockup_fulfillment_reservations(allocation_id,status);
    CREATE INDEX IF NOT EXISTS idx_stockup_fulfillment_reservation_shipment ON stockup_fulfillment_reservations(shipment_id,status);

    CREATE TABLE IF NOT EXISTS stockup_dispatch_documents (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      document_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      sha256 TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(shipment_id,version,document_type),
      FOREIGN KEY(shipment_id) REFERENCES stockup_shipments(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_dispatch_documents_shipment ON stockup_dispatch_documents(shipment_id,version DESC);

    CREATE TABLE IF NOT EXISTS stockup_custom_processing_handoffs (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      source_ref TEXT,
      source_snapshot_json TEXT NOT NULL,
      product_name TEXT NOT NULL,
      sku TEXT,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      expected_at TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending_custom_planning',
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_custom_handoffs_status ON stockup_custom_processing_handoffs(status,updated_at);
  `);

  const ensureColumn = (table, definition) => {
    const column = definition.trim().split(/\s+/)[0];
    if (!rows(db, `PRAGMA table_info(${table})`).some((item) => String(item.name) === column)) db.run(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  };
  ensureColumn("stockup_shipments", "origin_warehouse_id TEXT");
  ensureColumn("stockup_shipments", "origin_address TEXT");
  ensureColumn("stockup_shipments", "destination_address TEXT");
  ensureColumn("stockup_shipments", "destination_contact_name TEXT");
  ensureColumn("stockup_shipments", "destination_contact_phone TEXT");
  ensureColumn("stockup_shipments", "box_mark TEXT");
  ensureColumn("stockup_shipments", "inventory_movement_id TEXT");
  ensureColumn("stockup_shipments", "wms_provider_id TEXT");
  ensureColumn("stockup_shipments", "wms_document_type TEXT");
  ensureColumn("stockup_shipments", "wms_push_status TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn("stockup_shipments", "wms_order_no TEXT");
  ensureColumn("stockup_shipments", "wms_push_error TEXT");
  ensureColumn("stockup_shipments", "wms_push_attempts INTEGER NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "wms_pushed_at TEXT");
  ensureColumn("stockup_shipments", "wms_pushed_by TEXT");
  ensureColumn("stockup_shipment_lines", "request_id TEXT");
  ensureColumn("stockup_shipment_lines", "image_url TEXT");
  ensureColumn("stockup_shipment_lines", "carton_count REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "units_per_carton REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "carton_length_cm REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "carton_width_cm REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "carton_height_cm REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "carton_weight_kg REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "packaging_groups_json TEXT NOT NULL DEFAULT '[]'");
  ensureColumn("stockup_receipts", "lifecycle_status TEXT NOT NULL DEFAULT 'active'");
  ensureColumn("stockup_receipts", "archived_at TEXT");
  ensureColumn("stockup_receipts", "archived_by TEXT");
  ensureColumn("stockup_receipts", "deleted_at TEXT");
  ensureColumn("stockup_receipts", "deleted_by TEXT");
  ensureColumn("stockup_requests", "workflow_version INTEGER NOT NULL DEFAULT 1");
  ensureColumn("stockup_requests", "source_type TEXT NOT NULL DEFAULT 'manual'");
  ensureColumn("stockup_requests", "source_ref TEXT");
  ensureColumn("stockup_requests", "source_snapshot_json TEXT NOT NULL DEFAULT '{}'");
  ensureColumn("stockup_requests", "journey_stage TEXT NOT NULL DEFAULT 'awaiting_acceptance'");
  ensureColumn("stockup_requests", "consolidation_warehouse_id TEXT");
  ensureColumn("stockup_requests", "consolidation_warehouse_name TEXT");
  ensureColumn("stockup_requests", "route_plan_version INTEGER NOT NULL DEFAULT 0");
  ensureColumn("stockup_requests", "allow_split_shipment INTEGER NOT NULL DEFAULT 0");
  ensureColumn("stockup_requests", "split_shipment_reason TEXT");
  ensureColumn("stockup_request_lines", "product_ref_id TEXT");
  ensureColumn("stockup_request_lines", "procurement_url TEXT");
  ensureColumn("stockup_request_lines", "shelf_life_managed INTEGER NOT NULL DEFAULT 0");
  ensureColumn("stockup_request_lines", "procurement_closed_reason TEXT");
  ensureColumn("stockup_request_lines", "procurement_closed_at TEXT");
  ensureColumn("stockup_request_lines", "procurement_closed_by TEXT");
  ensureColumn("stockup_request_lines", "domestic_available_qty REAL");
  ensureColumn("stockup_request_lines", "domestic_allocated_qty REAL");
  ensureColumn("stockup_request_lines", "procurement_required_qty REAL");
  ensureColumn("stockup_request_lines", "inventory_snapshot_json TEXT NOT NULL DEFAULT '{}'");
  ensureColumn("stockup_request_lines", "inventory_checked_at TEXT");
  ensureColumn("stockup_request_lines", "default_supply_mode TEXT NOT NULL DEFAULT '待判断'");
  ensureColumn("stockup_request_lines", "effective_supply_mode TEXT NOT NULL DEFAULT '待判断'");
  ensureColumn("stockup_request_lines", "supply_override_reason TEXT");
  ensureColumn("stockup_request_lines", "supply_override_by TEXT");
  ensureColumn("stockup_request_lines", "supply_override_at TEXT");
  ensureColumn("stockup_product_refs", "default_supply_mode TEXT NOT NULL DEFAULT '待判断'");
  db.run("UPDATE stockup_request_lines SET procurement_required_qty=requested_qty WHERE procurement_required_qty IS NULL");
  ensureColumn("stockup_warehouse_work_orders", "workflow_version INTEGER NOT NULL DEFAULT 1");
  ensureColumn("stockup_warehouse_work_orders", "inspection_submitted_at TEXT");
  ensureColumn("stockup_warehouse_work_orders", "inspection_reviewed_at TEXT");
  ensureColumn("stockup_warehouse_work_orders", "inspection_reviewed_by TEXT");
  ensureColumn("stockup_warehouse_work_orders", "inspection_review_note TEXT");
  ensureColumn("stockup_warehouse_work_orders", "inventory_movement_ids_json TEXT NOT NULL DEFAULT '[]'");
  ensureColumn("stockup_warehouse_work_order_lines", "product_ref_id TEXT");
  ensureColumn("stockup_warehouse_work_order_lines", "purchase_order_line_id TEXT");
  ensureColumn("stockup_warehouse_work_order_lines", "fulfillment_allocation_id TEXT");
  ensureColumn("stockup_warehouse_work_order_lines", "production_date TEXT");
  ensureColumn("stockup_warehouse_work_order_lines", "expiry_date TEXT");
  ensureColumn("stockup_warehouse_work_order_lines", "evidence_json TEXT NOT NULL DEFAULT '[]'");
  ensureColumn("stockup_shipments", "workflow_version INTEGER NOT NULL DEFAULT 1");
  ensureColumn("stockup_shipments", "forwarder_location_id TEXT");
  ensureColumn("stockup_shipments", "forwarder_snapshot_json TEXT NOT NULL DEFAULT '{}'");
  ensureColumn("stockup_shipments", "reservation_id TEXT");
  ensureColumn("stockup_shipments", "instruction_published_at TEXT");
  ensureColumn("stockup_shipments", "instruction_published_by TEXT");
  ensureColumn("stockup_shipments", "handed_over_at TEXT");
  ensureColumn("stockup_shipments", "document_version INTEGER NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "billing_method TEXT NOT NULL DEFAULT 'weight'");
  ensureColumn("stockup_shipments", "carrier_packages REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "carrier_actual_weight_kg REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "chargeable_volume_m3 REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "billing_unit_price_cny REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "billing_extra_fee_cny REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipments", "quoted_freight_cny REAL NOT NULL DEFAULT 0");
  ensureColumn("stockup_shipment_lines", "product_ref_id TEXT");
  ensureColumn("stockup_shipment_lines", "purchase_order_line_id TEXT");
  ensureColumn("stockup_shipment_lines", "inspection_lot_id TEXT");
  ensureColumn("stockup_shipment_lines", "fulfillment_allocation_id TEXT");
  ensureColumn("stockup_cost_items", "purchase_order_id TEXT");
  ensureColumn("stockup_cost_items", "purchase_order_line_id TEXT");
  ensureColumn("stockup_cost_items", "warehouse_work_order_id TEXT");
  ensureColumn("stockup_cost_items", "loss_treatment TEXT NOT NULL DEFAULT 'pending'");
  db.run(`
    CREATE TABLE IF NOT EXISTS stockup_fulfillment_allocations (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      request_line_id TEXT NOT NULL,
      plan_version INTEGER NOT NULL,
      source_type TEXT NOT NULL,
      source_warehouse_id TEXT,
      source_warehouse_name TEXT,
      target_warehouse_id TEXT,
      target_warehouse_name TEXT,
      planned_qty REAL NOT NULL,
      reserved_qty REAL NOT NULL DEFAULT 0,
      received_qty REAL NOT NULL DEFAULT 0,
      ready_qty REAL NOT NULL DEFAULT 0,
      shipped_qty REAL NOT NULL DEFAULT 0,
      exception_qty REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      external_reservation_id TEXT,
      reference_type TEXT,
      reference_id TEXT,
      reference_no TEXT,
      expected_ready_at TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id),
      FOREIGN KEY(request_line_id) REFERENCES stockup_request_lines(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_allocations_request ON stockup_fulfillment_allocations(request_id, plan_version, status);
    CREATE INDEX IF NOT EXISTS idx_stockup_allocations_line ON stockup_fulfillment_allocations(request_line_id, source_type, status);
    CREATE INDEX IF NOT EXISTS idx_stockup_allocations_reference ON stockup_fulfillment_allocations(reference_type, reference_id);

    CREATE TABLE IF NOT EXISTS stockup_route_plan_versions (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      plan_version INTEGER NOT NULL,
      plan_status TEXT NOT NULL,
      consolidation_warehouse_id TEXT,
      consolidation_warehouse_name TEXT,
      snapshot_json TEXT NOT NULL,
      reason TEXT,
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(request_id, plan_version),
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id)
    );
    CREATE INDEX IF NOT EXISTS idx_stockup_route_versions_request ON stockup_route_plan_versions(request_id, plan_version DESC);

    CREATE TABLE IF NOT EXISTS stockup_route_command_receipts (
      idempotency_key TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      command_type TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES stockup_requests(id)
    );
  `);
  db.run(`
    UPDATE stockup_shipment_lines
    SET image_url = COALESCE((
      SELECT image_url
      FROM stockup_request_lines
      WHERE stockup_request_lines.id = stockup_shipment_lines.line_id
    ), '')
    WHERE COALESCE(image_url, '') = ''
  `);
  db.run("UPDATE stockup_shipments SET wms_push_status='not_created' WHERE COALESCE(wms_push_status,'')=''");
  db.run("UPDATE stockup_shipments SET wms_push_status='needs_manual_check',wms_push_error=COALESCE(NULLIF(wms_push_error,''),'服务重启前建单结果未知，请到仓库系统核对后再处理。') WHERE wms_push_status='pushing'");
  db.run("UPDATE stockup_packing_drafts SET status='needs_manual_check' WHERE status='pushing'");
  db.run("PRAGMA user_version = 12");

  function persist() {
    writeFileSync(dbPath, Buffer.from(db.export()));
  }

  function run(sql, params = []) {
    db.run(sql, params);
  }

  function all(sql, params = []) {
    return rows(db, sql, params);
  }

  function first(sql, params = []) {
    return rows(db, sql, params)[0] || null;
  }

  function transaction(fn) {
    db.run("BEGIN TRANSACTION");
    try {
      const value = fn();
      db.run("COMMIT");
      persist();
      return value;
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
  }

  persist();
  return { all, dbPath, first, persist, run, transaction };
}
