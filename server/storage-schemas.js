// The checked-in schema is shared by local projections and the migration tool.
export const storeSchemas = {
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
