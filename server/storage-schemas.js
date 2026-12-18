// The checked-in schema is shared by local projections and the migration tool.
export const storeSchemas = {
  bridge: { name: "collaboration-bridge", sql: `
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS collaboration_outbox (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempt_count INTEGER NOT NULL DEFAULT 0,
      next_attempt_at TEXT NOT NULL,
      last_error TEXT,
      created_at TEXT NOT NULL,
      processed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_collaboration_outbox_ready
      ON collaboration_outbox(status, next_attempt_at, created_at);

    CREATE TABLE IF NOT EXISTS collaboration_command_inbox (
      command_id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      remote_status TEXT NOT NULL,
      local_status TEXT NOT NULL,
      result_json TEXT,
      last_error TEXT,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      next_attempt_at TEXT,
      submitted_at TEXT NOT NULL,
      received_at TEXT NOT NULL,
      processed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_collaboration_commands_status
      ON collaboration_command_inbox(local_status, submitted_at);

    CREATE TABLE IF NOT EXISTS collaboration_bridge_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  ` },
  performance: { name: "performance-analytics", sql: `
    CREATE TABLE IF NOT EXISTS performance_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS performance_sales_facts (
      id TEXT PRIMARY KEY,
      source_system TEXT NOT NULL,
      source_order_id TEXT,
      source_line_id TEXT,
      order_no TEXT,
      order_date TEXT,
      shipped_at TEXT,
      created_at TEXT,
      warehouse_id TEXT,
      warehouse_name TEXT,
      country TEXT,
      status TEXT,
      platform TEXT,
      shop_name TEXT,
      shop_code TEXT,
      project_group TEXT,
      sku TEXT,
      product_name TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      sales_amount REAL NOT NULL DEFAULT 0,
      currency TEXT,
      sales_amount_scope TEXT,
      sales_amount_source TEXT,
      sales_amount_order_total REAL NOT NULL DEFAULT 0,
      sales_amount_allocation_residual REAL NOT NULL DEFAULT 0,
      sales_amount_valid INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_performance_fact_date ON performance_sales_facts (order_date);
    CREATE INDEX IF NOT EXISTS idx_performance_fact_sku ON performance_sales_facts (sku);
    CREATE INDEX IF NOT EXISTS idx_performance_fact_scope ON performance_sales_facts (country, warehouse_id, platform, shop_name);
    CREATE TABLE IF NOT EXISTS performance_exchange_rates (
      currency TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      rate_to_cny REAL NOT NULL,
      source TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (currency, effective_date)
    );
    CREATE TABLE IF NOT EXISTS performance_supplemental_costs (
      sku TEXT NOT NULL,
      country_key TEXT NOT NULL,
      country_name TEXT NOT NULL,
      product_name TEXT,
      unit_cost_cny REAL NOT NULL,
      effective_date TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      note TEXT,
      source TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT,
      PRIMARY KEY (sku, country_key, effective_date)
    );
    CREATE INDEX IF NOT EXISTS idx_performance_supplemental_cost_lookup
      ON performance_supplemental_costs (sku, country_key, enabled, effective_date);
    CREATE TABLE IF NOT EXISTS miaoshou_performance_orders (
      identity TEXT PRIMARY KEY,
      op_order_id TEXT,
      platform TEXT,
      shop_id TEXT,
      platform_order_sn TEXT,
      site TEXT,
      currency TEXT,
      product_amount REAL NOT NULL DEFAULT 0,
      order_amount REAL NOT NULL DEFAULT 0,
      pay_amount REAL NOT NULL DEFAULT 0,
      estimated_shipping_fee REAL NOT NULL DEFAULT 0,
      actual_shipping_cost REAL NOT NULL DEFAULT 0,
      commission_fee REAL NOT NULL DEFAULT 0,
      escrow_amount REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      exchange_rate REAL NOT NULL DEFAULT 0,
      payment_method TEXT,
      platform_order_status TEXT,
      app_order_status TEXT,
      app_order_status_text TEXT,
      order_started_at TEXT,
      order_modified_at TEXT,
      paid_at TEXT,
      delivered_at TEXT,
      refunded_at TEXT,
      settled_at TEXT,
      finished_at TEXT,
      updated_at TEXT NOT NULL,
      fee_mask INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_miaoshou_performance_order_no
      ON miaoshou_performance_orders (platform, shop_id, platform_order_sn);
    CREATE INDEX IF NOT EXISTS idx_miaoshou_performance_platform_order_sn
      ON miaoshou_performance_orders (platform_order_sn);
    CREATE INDEX IF NOT EXISTS idx_miaoshou_performance_order_date
      ON miaoshou_performance_orders (order_started_at, order_modified_at);
    CREATE TABLE IF NOT EXISTS miaoshou_performance_items (
      identity TEXT PRIMARY KEY,
      order_identity TEXT NOT NULL,
      op_order_item_id TEXT,
      op_order_package_item_id TEXT,
      platform_sku_id TEXT,
      platform_outer_sku_id TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      original_price REAL NOT NULL DEFAULT 0,
      discounted_price REAL NOT NULL DEFAULT 0,
      gift INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_miaoshou_performance_item_order
      ON miaoshou_performance_items (order_identity);
    CREATE TABLE IF NOT EXISTS miaoshou_performance_returns (
      identity TEXT PRIMARY KEY,
      order_identity TEXT NOT NULL,
      op_order_id TEXT,
      platform TEXT,
      shop_id TEXT,
      platform_order_sn TEXT,
      platform_return_sn TEXT,
      currency TEXT,
      refund_amount REAL NOT NULL DEFAULT 0,
      status TEXT,
      platform_return_status TEXT,
      app_return_status TEXT,
      app_return_status_text TEXT,
      reverse_type TEXT,
      created_at TEXT,
      modified_at TEXT,
      finished_at TEXT,
      finalized INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_miaoshou_performance_return_order
      ON miaoshou_performance_returns (order_identity);
    CREATE TABLE IF NOT EXISTS miaoshou_performance_cancellations (
      identity TEXT PRIMARY KEY,
      order_identity TEXT NOT NULL,
      op_order_id TEXT,
      platform TEXT,
      shop_id TEXT,
      platform_order_sn TEXT,
      status TEXT,
      app_cancel_status TEXT,
      app_cancel_status_text TEXT,
      reason TEXT,
      created_at TEXT,
      modified_at TEXT,
      finalized INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_miaoshou_performance_cancel_order
      ON miaoshou_performance_cancellations (order_identity);
  ` },
  daily: { name: "shop-daily-report", sql: `
    CREATE TABLE IF NOT EXISTS shop_daily_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shop_daily_metrics (
      shop_key TEXT NOT NULL,
      metric_date TEXT NOT NULL,
      shop_name TEXT,
      country TEXT,
      platform TEXT,
      currency TEXT,
      pay_amount REAL,
      order_count REAL,
      impressions REAL,
      visitors REAL,
      add_to_cart REAL,
      review_amount REAL,
      review_received REAL,
      review_count REAL,
      ad_onsite REAL,
      ad_offsite REAL,
      product_cost_cny REAL,
      operation_fee_cny REAL,
      source TEXT,
      field_sources TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT,
      product_clicks REAL, confirmed_order_count REAL, cancelled_order_count REAL, ad_rebate REAL,
      PRIMARY KEY (shop_key, metric_date)
    );
    CREATE INDEX IF NOT EXISTS idx_shop_daily_metrics_date ON shop_daily_metrics (metric_date);
    CREATE TABLE IF NOT EXISTS shop_daily_channel_metrics (
      shop_key TEXT NOT NULL,
      metric_date TEXT NOT NULL,
      sales_channel TEXT NOT NULL,
      shop_name TEXT,
      country TEXT,
      platform TEXT,
      currency TEXT,
      purchase_channel TEXT,
      timezone TEXT,
      definition_version TEXT,
      data_status TEXT,
      missing_modules TEXT,
      values_json TEXT NOT NULL,
      source TEXT,
      field_sources TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT,
      PRIMARY KEY (shop_key, metric_date, sales_channel)
    );
    CREATE INDEX IF NOT EXISTS idx_shop_daily_channel_metrics_date ON shop_daily_channel_metrics (metric_date);
    CREATE TABLE IF NOT EXISTS shop_review_orders (
      id TEXT PRIMARY KEY,
      shop_key TEXT NOT NULL,
      shop_name TEXT,
      order_date TEXT NOT NULL,
      order_no TEXT,
      amount REAL,
      received_amount REAL,
      quantity REAL NOT NULL DEFAULT 1,
      note TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT,
      updated_at TEXT NOT NULL,
      miaoshou_observed_at TEXT, miaoshou_active INTEGER NOT NULL DEFAULT 1, miaoshou_shopee_sku INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_shop_review_orders_date ON shop_review_orders (order_date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_shop_review_orders_no ON shop_review_orders (shop_key, order_no) WHERE order_no IS NOT NULL AND order_no <> '';
    CREATE TABLE IF NOT EXISTS shop_daily_import_log (
      id TEXT PRIMARY KEY,
      source TEXT,
      row_count INTEGER NOT NULL DEFAULT 0,
      date_from TEXT,
      date_to TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );
  ` },
  audit: { name: "audit", sql: `
    CREATE TABLE IF NOT EXISTS login_events (
      id TEXT PRIMARY KEY, at REAL NOT NULL, channel TEXT NOT NULL, method TEXT NOT NULL,
      username TEXT NOT NULL, userid TEXT NOT NULL, displayname TEXT NOT NULL, role TEXT NOT NULL,
      outcome TEXT NOT NULL, reason TEXT NOT NULL, httpstatus INTEGER NOT NULL,
      clientip TEXT NOT NULL, peerip TEXT NOT NULL, useragent TEXT NOT NULL, origin TEXT NOT NULL, durationms INTEGER
    );
    CREATE INDEX IF NOT EXISTS login_events_recent ON login_events(at DESC,id DESC);
    CREATE INDEX IF NOT EXISTS login_events_by_outcome ON login_events(outcome,at DESC);
    CREATE INDEX IF NOT EXISTS login_events_by_channel ON login_events(channel,at DESC);
    CREATE TABLE IF NOT EXISTS login_audit_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS login_event_collector_nodes (
      eventid TEXT PRIMARY KEY, nodeid TEXT NOT NULL, nodename TEXT NOT NULL, nodehostname TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS action_events (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, ordinal INTEGER NOT NULL UNIQUE,
      action TEXT NOT NULL, target_type TEXT NOT NULL, target_name TEXT NOT NULL,
      actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, actor_role TEXT NOT NULL,
      client_ip TEXT NOT NULL, details_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS action_recent ON action_events(created_at DESC,ordinal DESC);
    CREATE INDEX IF NOT EXISTS action_by_actor ON action_events(actor_id,created_at DESC);
    CREATE INDEX IF NOT EXISTS action_by_target ON action_events(target_type,created_at DESC);
  ` },
  hermes: { name: "hermes-integration", sql: `
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS hermes_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      hermes_session_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      page_context_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hermes_conversations_user ON hermes_conversations(user_id, updated_at);

    CREATE TABLE IF NOT EXISTS hermes_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      run_id TEXT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      evidence_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY(conversation_id) REFERENCES hermes_conversations(id)
    );
    CREATE INDEX IF NOT EXISTS idx_hermes_messages_conversation ON hermes_messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS hermes_runs (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      hermes_run_id TEXT UNIQUE,
      request_idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      model TEXT NOT NULL,
      provider TEXT,
      usage_json TEXT NOT NULL DEFAULT '{}',
      tool_count INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      input_text TEXT NOT NULL DEFAULT '',
      parent_run_id TEXT,
      plan_json TEXT NOT NULL DEFAULT '{"steps":[]}',
      checkpoint_json TEXT,
      stage_no INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY(conversation_id) REFERENCES hermes_conversations(id)
    );
    CREATE INDEX IF NOT EXISTS idx_hermes_runs_user_status ON hermes_runs(user_id, status, updated_at);

    CREATE TABLE IF NOT EXISTS hermes_tool_events (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      sequence_no INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      tool_call_id TEXT,
      tool_name TEXT,
      summary TEXT,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      UNIQUE(run_id, sequence_no),
      FOREIGN KEY(run_id) REFERENCES hermes_runs(id)
    );

    CREATE TABLE IF NOT EXISTS hermes_action_proposals (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      tool_call_id TEXT NOT NULL UNIQUE,
      tool_name TEXT NOT NULL,
      arguments_hash TEXT NOT NULL DEFAULT '',
      arguments_summary_json TEXT NOT NULL DEFAULT '{}',
      preview_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL,
      hermes_request_id TEXT,
      execution_generation INTEGER,
      approval_choice TEXT,
      approved_by TEXT,
      approved_at TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      result_json TEXT NOT NULL DEFAULT '{}',
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(run_id) REFERENCES hermes_runs(id)
    );
    CREATE INDEX IF NOT EXISTS idx_hermes_proposals_run ON hermes_action_proposals(run_id, created_at);

    CREATE TABLE IF NOT EXISTS agent_exception_cases (
      id TEXT PRIMARY KEY,
      rule_code TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL UNIQUE,
      warehouse_id TEXT,
      project TEXT,
      country TEXT,
      sku TEXT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      assignee_id TEXT,
      assignee_name TEXT,
      evidence_json TEXT NOT NULL DEFAULT '[]',
      evidence_hash TEXT NOT NULL,
      href TEXT,
      source_updated_at TEXT,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      last_scan_id TEXT,
      missing_scan_count INTEGER NOT NULL DEFAULT 0,
      resolved_at TEXT,
      resolution TEXT,
      last_notified_at TEXT,
      last_notified_severity TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      change_summary_json TEXT NOT NULL DEFAULT '{"changed":false,"summary":"暂无变化记录","added":[],"updated":[],"removed":[]}'
    );
    CREATE INDEX IF NOT EXISTS idx_agent_cases_status ON agent_exception_cases(status, severity, last_seen_at);
    CREATE INDEX IF NOT EXISTS idx_agent_cases_scope ON agent_exception_cases(warehouse_id, sku, status);

    CREATE TABLE IF NOT EXISTS agent_case_events (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY(case_id) REFERENCES agent_exception_cases(id)
    );
    CREATE INDEX IF NOT EXISTS idx_agent_case_events_case ON agent_case_events(case_id, created_at);

    CREATE TABLE IF NOT EXISTS hermes_request_nonces (
      nonce TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hermes_integration_state (
      state_key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hermes_manual_actions (
      user_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      result_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      PRIMARY KEY(user_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS agent_playbooks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      rule_codes_json TEXT NOT NULL DEFAULT '[]', steps_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'approved', approved_by TEXT, approved_at TEXT,
      version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agent_playbooks_status ON agent_playbooks(status, updated_at);
  ` },
  ledger: { name: "inventory-ledger", sql: `
    PRAGMA user_version = 1;
    CREATE TABLE IF NOT EXISTS inventory_ledger_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS warehouse_orders (
      order_key TEXT PRIMARY KEY,
      warehouse_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      ship_date TEXT NOT NULL,
      quantity REAL NOT NULL,
      order_no TEXT,
      line_id TEXT,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_warehouse_orders_range ON warehouse_orders (warehouse_id, sku, ship_date);
    CREATE INDEX IF NOT EXISTS idx_warehouse_orders_date ON warehouse_orders (ship_date, warehouse_id);
    CREATE TABLE IF NOT EXISTS inventory_daily_ledger (
      biz_date TEXT NOT NULL,
      timezone TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      warehouse_name TEXT,
      sku TEXT NOT NULL,
      product_name TEXT,
      opening_qty REAL NOT NULL DEFAULT 0,
      inbound_qty REAL NOT NULL DEFAULT 0,
      return_restock_qty REAL NOT NULL DEFAULT 0,
      transfer_in_qty REAL NOT NULL DEFAULT 0,
      transfer_out_qty REAL NOT NULL DEFAULT 0,
      order_outbound_qty REAL NOT NULL DEFAULT 0,
      other_outbound_qty REAL NOT NULL DEFAULT 0,
      adjust_qty REAL NOT NULL DEFAULT 0,
      closing_qty REAL NOT NULL DEFAULT 0,
      faulty_qty REAL NOT NULL DEFAULT 0,
      temporary_qty REAL NOT NULL DEFAULT 0,
      in_transit_qty REAL NOT NULL DEFAULT 0,
      variance_qty REAL NOT NULL DEFAULT 0,
      unit_cost_cny REAL,
      inventory_value_cny REAL NOT NULL DEFAULT 0,
      cost_basis TEXT,
      cost_effective_date TEXT,
      rate_effective_date TEXT,
      data_flags_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (biz_date, timezone, warehouse_id, sku)
    );
    CREATE INDEX IF NOT EXISTS idx_inventory_daily_ledger_range ON inventory_daily_ledger (biz_date, warehouse_id, sku);
    CREATE INDEX IF NOT EXISTS idx_inventory_daily_ledger_warehouse_date ON inventory_daily_ledger (warehouse_id, biz_date);
  ` },
  chain: { name: "business-chain", sql: `
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS bc_documents (
      id TEXT PRIMARY KEY,
      form_key TEXT NOT NULL,
      source_form_id TEXT NOT NULL,
      source_data_id TEXT NOT NULL,
      document_type TEXT NOT NULL,
      document_type_label TEXT NOT NULL,
      chain_id TEXT,
      document_no TEXT,
      contract_no TEXT,
      contract_line_no TEXT,
      upstream_nos_json TEXT NOT NULL DEFAULT '[]',
      linked_record_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT,
      customer_id TEXT,
      customer_name TEXT,
      supplier_id TEXT,
      supplier_name TEXT,
      currency TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      payable_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      occurred_at TEXT,
      updated_at TEXT,
      is_internal INTEGER NOT NULL DEFAULT 0,
      internal_inferred INTEGER NOT NULL DEFAULT 0,
      raw_json TEXT NOT NULL DEFAULT '{}',
      indexed_at TEXT NOT NULL,
      UNIQUE(source_form_id, source_data_id)
    );
    CREATE INDEX IF NOT EXISTS idx_bc_documents_type ON bc_documents(document_type, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_bc_documents_chain ON bc_documents(chain_id, document_type);
    CREATE INDEX IF NOT EXISTS idx_bc_documents_no ON bc_documents(document_no);
    CREATE INDEX IF NOT EXISTS idx_bc_documents_contract ON bc_documents(contract_no);
    CREATE INDEX IF NOT EXISTS idx_bc_documents_supplier ON bc_documents(supplier_id, supplier_name);
    CREATE TABLE IF NOT EXISTS bc_unlinked_document_lines (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      line_uuid TEXT,
      sku TEXT,
      name TEXT,
      unit TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      reference_no TEXT,
      contract_no TEXT,
      contract_line_no TEXT,
      linked_record_ids_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS bc_document_lines (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      line_uuid TEXT,
      sku TEXT,
      name TEXT,
      unit TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      reference_no TEXT,
      contract_no TEXT,
      contract_line_no TEXT,
      linked_record_ids_json TEXT NOT NULL DEFAULT '[]',
      line_position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(document_id) REFERENCES bc_documents(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_bc_lines_document ON bc_document_lines(document_id);
    CREATE INDEX IF NOT EXISTS idx_bc_lines_sku ON bc_document_lines(sku);
    CREATE INDEX IF NOT EXISTS idx_bc_lines_uuid ON bc_document_lines(line_uuid);
    CREATE TABLE IF NOT EXISTS bc_relations (
      id TEXT PRIMARY KEY,
      from_document_id TEXT NOT NULL,
      to_document_id TEXT NOT NULL,
      relation_type TEXT NOT NULL,
      match_method TEXT NOT NULL,
      confidence REAL NOT NULL,
      UNIQUE(from_document_id, to_document_id, relation_type)
    );
    CREATE INDEX IF NOT EXISTS idx_bc_relations_from ON bc_relations(from_document_id);
    CREATE INDEX IF NOT EXISTS idx_bc_relations_to ON bc_relations(to_document_id);
    CREATE TABLE IF NOT EXISTS bc_sync_state (
      form_key TEXT PRIMARY KEY,
      source_form_id TEXT NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL,
      last_started_at TEXT,
      last_success_at TEXT,
      last_full_sync_at TEXT,
      last_error TEXT,
      record_count INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  ` },
};

// Old sql.js snapshots could contain lines whose parent had already been removed.
// Never modify the source file. Preserve the complete original rows in a separate table.
export function prepareChain(db, expectedUnlinked) {
  const before=db.exec("SELECT count(*) FROM bc_document_lines")[0].values[0][0];
  const cols=db.exec("PRAGMA table_info(bc_document_lines)")[0].values.map(c=>c[1]);
  if (!cols.includes("line_position")) {
    db.run("ALTER TABLE bc_document_lines ADD COLUMN line_position INTEGER NOT NULL DEFAULT 0");
    db.run("UPDATE bc_document_lines SET line_position=rowid");
  }
  if (expectedUnlinked==null) return;
  const orphan="NOT EXISTS (SELECT 1 FROM bc_documents d WHERE d.id=bc_document_lines.document_id)";
  const count=db.exec("SELECT count(*) FROM bc_document_lines WHERE "+orphan)[0].values[0][0];
  if (count!==expectedUnlinked) throw Error("Unexpected unlinked line count: "+count);
  if (!count) return;
  const fields=db.exec("PRAGMA table_info(bc_unlinked_document_lines)")[0].values.map(r=>r[1]).join(",");
  db.run("BEGIN");
  try {
    db.run("INSERT INTO bc_unlinked_document_lines SELECT "+fields+" FROM bc_document_lines WHERE "+orphan);
    if (db.getRowsModified()!==count) throw Error("Unlinked line copy mismatch");
    db.run("DELETE FROM bc_document_lines WHERE "+orphan);
    if (db.getRowsModified()!==count || db.exec("SELECT count(*) FROM bc_document_lines")[0].values[0][0]+count!==before)
      throw Error("Line count mismatch");
    db.run("COMMIT");
  } catch (error) { db.run("ROLLBACK"); throw error; }
}
