-- Standalone operations migration. Run with the database administrator on tz_daily.
-- One writer + two daily readers + three TikTok readers + three wallet
-- connections + one maintenance slot. No grants or global settings change.
-- For rollback after removing the wallet pool, restore the previous cap of 4.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '8s';
DO $wallet_capacity$
DECLARE
  cap integer;
BEGIN
  IF current_database() <> 'tz_daily' OR to_regclass('public.shop_wallet_snapshots') IS NULL THEN
    RAISE EXCEPTION 'Wallet database must already be provisioned';
  END IF;
  SELECT rolconnlimit INTO STRICT cap FROM pg_roles WHERE rolname = 'tz_daily_runtime';
  IF cap = 10 THEN RETURN; END IF;
  IF cap <> 4 OR current_setting('max_connections')::int - (SELECT count(*) FROM pg_stat_activity) < 15 THEN
    RAISE EXCEPTION 'Check current connection limits and headroom before changing the daily pool allowance';
  END IF;
  ALTER ROLE tz_daily_runtime CONNECTION LIMIT 10;
END
$wallet_capacity$;
COMMIT;
