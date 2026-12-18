-- Stop the API first. Preserve regenerated balances separately from the original archive.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF NOT pg_try_advisory_xact_lock(171996,1) THEN RAISE EXCEPTION 'ledger writer active'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS ru_ops.retired_carryover (LIKE public.inventory_daily_ledger INCLUDING ALL);
REVOKE ALL ON ru_ops.retired_carryover FROM PUBLIC,tz_ledger_runtime;
WITH moved AS (
  DELETE FROM public.inventory_daily_ledger WHERE warehouse_id='俄罗斯国投仓库-mrliiml0' RETURNING *
)
INSERT INTO ru_ops.retired_carryover SELECT * FROM moved;
COMMIT;
