-- Run with the API stopped, under the ledger owner role. Customer history is retained
-- in the same database and backups. The application role cannot read these archives.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF NOT pg_try_advisory_xact_lock(171996,1) THEN RAISE EXCEPTION 'ledger writer active'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS ru_ops.retired_orders (LIKE public.warehouse_orders INCLUDING ALL);
CREATE TABLE IF NOT EXISTS ru_ops.retired_ledger (LIKE public.inventory_daily_ledger INCLUDING ALL);
CREATE TABLE IF NOT EXISTS ru_ops.retired_metadata (id text PRIMARY KEY, data jsonb NOT NULL);
REVOKE ALL ON ru_ops.retired_orders,ru_ops.retired_ledger,ru_ops.retired_metadata FROM PUBLIC,tz_ledger_runtime;
WITH moved AS (DELETE FROM public.warehouse_orders WHERE warehouse_id='俄罗斯国投仓库-mrliiml0' RETURNING *)
  INSERT INTO ru_ops.retired_orders SELECT * FROM moved;
WITH moved AS (DELETE FROM public.inventory_daily_ledger WHERE warehouse_id='俄罗斯国投仓库-mrliiml0' RETURNING *)
  INSERT INTO ru_ops.retired_ledger SELECT * FROM moved;
INSERT INTO ru_ops.retired_metadata SELECT key,value::jsonb FROM public.inventory_ledger_meta
  WHERE key='orderSyncMetadata' ON CONFLICT DO NOTHING;
UPDATE public.inventory_ledger_meta SET value=jsonb_set(value::jsonb,'{results}',coalesce(
  (SELECT jsonb_agg(x ORDER BY ord) FROM jsonb_array_elements(value::jsonb->'results') WITH ORDINALITY a(x,ord)
   WHERE (x->>'warehouseId') IS DISTINCT FROM '俄罗斯国投仓库-mrliiml0'),'[]'::jsonb))::text
WHERE key='orderSyncMetadata';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ru_ops.retired_orders WHERE warehouse_id <> '俄罗斯国投仓库-mrliiml0') OR
     EXISTS (SELECT 1 FROM ru_ops.retired_ledger WHERE warehouse_id <> '俄罗斯国投仓库-mrliiml0') THEN
    RAISE EXCEPTION 'unexpected warehouse in archive';
  END IF;
END $$;
COMMIT;
