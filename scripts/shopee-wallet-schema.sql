-- Execute as the deployment owner on tz_daily. Isolated from shop daily metrics.
BEGIN;
SET LOCAL ROLE tz_daily_owner;
SET LOCAL search_path TO public;
CREATE TABLE IF NOT EXISTS shop_wallet_snapshots(
  node_id text NOT NULL, run_id text NOT NULL, store_id text NOT NULL, shop_key text NOT NULL,
  shop_id text NOT NULL, site text NOT NULL, currency text NOT NULL, at timestamptz NOT NULL,
  code text NOT NULL, amount numeric(15,2), duration_ms int NOT NULL, trigger_type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(node_id,run_id,store_id),
  CHECK ((code='ok')=(amount IS NOT NULL)), CHECK(amount>=0),
  CHECK((site='ID' AND currency='IDR' AND amount=trunc(amount)) OR (site='MY' AND currency='MYR')));
CREATE INDEX IF NOT EXISTS shop_wallet_time ON shop_wallet_snapshots(shop_id,at DESC);
CREATE TABLE IF NOT EXISTS shop_wallet_rules(
  rule_key text PRIMARY KEY,currency text NOT NULL,threshold numeric(15,2) CHECK(threshold>0),
  updated_by text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON shop_wallet_snapshots,shop_wallet_rules FROM PUBLIC;
GRANT SELECT, INSERT ON shop_wallet_snapshots TO tz_daily_runtime;
GRANT SELECT, INSERT, UPDATE ON shop_wallet_rules TO tz_daily_runtime;
COMMIT;
