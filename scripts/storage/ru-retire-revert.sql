-- Roll back the isolated move only with the API stopped and no intervening writes.
BEGIN;
DO $$
BEGIN
  IF NOT pg_try_advisory_xact_lock(171996,1) THEN RAISE EXCEPTION 'ledger writer active'; END IF;
END $$;
WITH moved AS (DELETE FROM ru_ops.retired_orders WHERE warehouse_id='俄罗斯国投仓库-mrliiml0' RETURNING *)
  INSERT INTO public.warehouse_orders SELECT * FROM moved;
WITH moved AS (DELETE FROM ru_ops.retired_ledger WHERE warehouse_id='俄罗斯国投仓库-mrliiml0' RETURNING *)
  INSERT INTO public.inventory_daily_ledger SELECT * FROM moved;
WITH moved AS (DELETE FROM ru_ops.retired_metadata WHERE id='orderSyncMetadata' RETURNING *)
  UPDATE public.inventory_ledger_meta AS m SET value=moved.data::text FROM moved WHERE m.key=moved.id;
COMMIT;
