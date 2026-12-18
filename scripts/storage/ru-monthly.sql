-- Apply as ledger owner. Customer warehouse aggregates have no WMS credentials or SKU fields.
BEGIN;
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
COMMIT;
