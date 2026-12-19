-- Apply as ledger owner. Keep credentials and minimal settlement data separate from operational orders.
BEGIN;
SET LOCAL lock_timeout='4s';
CREATE SCHEMA IF NOT EXISTS ru_ops;
REVOKE ALL ON SCHEMA ru_ops FROM PUBLIC;
CREATE TABLE IF NOT EXISTS ru_ops.customers (
  id uuid PRIMARY KEY, name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 60),
  starts text NOT NULL CHECK(starts ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ru_customer_name ON ru_ops.customers(lower(regexp_replace(name,'[[:space:]]','','g')));
CREATE TABLE IF NOT EXISTS ru_ops.changes (
  version bigserial PRIMARY KEY, customer uuid NOT NULL REFERENCES ru_ops.customers,
  month text NOT NULL CHECK(month ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  kind text NOT NULL CHECK(kind IN ('orders','paid','unpaid','stop')),
  orders integer CHECK(orders BETWEEN 0 AND 99999999), received_on date,
  evidence text NOT NULL DEFAULT '' CHECK(length(evidence)<=100),
  actor text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
  CHECK((kind='orders')=(orders IS NOT NULL)),
  CHECK((kind='paid')=(received_on IS NOT NULL)),
  CHECK(kind NOT IN ('paid','unpaid') OR length(trim(evidence))>0)
);
CREATE INDEX IF NOT EXISTS ru_customer_month ON ru_ops.changes(customer,month,version DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ru_customer_stop ON ru_ops.changes(customer) WHERE kind='stop';
GRANT USAGE ON SCHEMA ru_ops TO tz_ledger_runtime;
GRANT SELECT,INSERT ON ru_ops.customers,ru_ops.changes TO tz_ledger_runtime;
GRANT USAGE ON SEQUENCE ru_ops.changes_version_seq TO tz_ledger_runtime;
ALTER TABLE ru_ops.changes DROP CONSTRAINT IF EXISTS changes_kind_check;
ALTER TABLE ru_ops.changes ADD CONSTRAINT changes_kind_check
  CHECK(kind IN ('orders','paid','unpaid','stop','bind','unbind','recount','automatic','rename'));
GRANT UPDATE(name) ON ru_ops.customers TO tz_ledger_runtime;
CREATE TABLE IF NOT EXISTS ru_ops.bindings (
  customer uuid PRIMARY KEY REFERENCES ru_ops.customers,
  origin text NOT NULL, company text NOT NULL, warehouse text NOT NULL,
  starts text NOT NULL CHECK(starts ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  sealed bytea, changed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(origin,company,warehouse)
);
CREATE TABLE IF NOT EXISTS ru_ops.monthly_sync (
  customer uuid NOT NULL REFERENCES ru_ops.bindings,
  month text NOT NULL CHECK(month ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  orders integer CHECK(orders BETWEEN 0 AND 99999999),
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','running','ok','error','cancelled')),
  message text NOT NULL DEFAULT '', synced_at timestamptz,
  queued_at timestamptz NOT NULL DEFAULT now(), run_id uuid, started_at timestamptz,
  PRIMARY KEY(customer,month)
);
GRANT SELECT,INSERT ON ru_ops.bindings,ru_ops.monthly_sync TO tz_ledger_runtime;
GRANT UPDATE(sealed,changed_at) ON ru_ops.bindings TO tz_ledger_runtime;
GRANT UPDATE(state,message,orders,synced_at,queued_at,run_id,started_at) ON ru_ops.monthly_sync TO tz_ledger_runtime;
CREATE TABLE IF NOT EXISTS ru_ops.sheets (
  warehouse text NOT NULL, month text NOT NULL CHECK(month ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  summary jsonb NOT NULL, shipments jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(warehouse,month)
);
CREATE TABLE IF NOT EXISTS ru_ops.self_sync (
  warehouse text NOT NULL, month text NOT NULL CHECK(month ~ '^20[0-9]{2}-(0[1-9]|1[012])$'),
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','running','ok','error')),
  message text NOT NULL DEFAULT '', queued_at timestamptz NOT NULL DEFAULT now(),
  run_id uuid, started_at timestamptz, PRIMARY KEY(warehouse,month)
);
-- A validated rent bill can be shown before the final page of outbound orders arrives.
ALTER TABLE ru_ops.self_sync ADD COLUMN IF NOT EXISTS interim_rent jsonb;
ALTER TABLE ru_ops.self_sync ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz;
GRANT SELECT,INSERT ON ru_ops.sheets,ru_ops.self_sync TO tz_ledger_runtime;
GRANT UPDATE(interim_rent,heartbeat_at) ON ru_ops.self_sync TO tz_ledger_runtime;
GRANT UPDATE(summary,shipments,updated_at) ON ru_ops.sheets TO tz_ledger_runtime;
GRANT UPDATE(state,message,queued_at,run_id,started_at) ON ru_ops.self_sync TO tz_ledger_runtime;
-- Existing successful counts stay visible while the first detailed snapshots are built.
UPDATE ru_ops.monthly_sync s SET state='pending',queued_at=now(),message=''
  FROM ru_ops.bindings b WHERE b.customer=s.customer AND b.sealed IS NOT NULL AND s.state='ok'
    AND NOT EXISTS(SELECT FROM ru_ops.sheets d WHERE d.warehouse=s.customer::text AND d.month=s.month);
COMMIT;
