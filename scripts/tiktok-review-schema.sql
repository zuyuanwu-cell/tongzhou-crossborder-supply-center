-- Use the existing daily database. No dependency on or changes to booked daily metrics.
BEGIN;
SET LOCAL ROLE tz_daily_owner;
CREATE TABLE IF NOT EXISTS public.tiktok_review_shops (
  shop_key text PRIMARY KEY, site text NOT NULL CHECK(site IN ('ID','MY','VN')),
  seller_id text NOT NULL UNIQUE, shop_id text NOT NULL UNIQUE, store_id text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS public.tiktok_review_periods (
  shop_key text NOT NULL REFERENCES public.tiktok_review_shops(shop_key),
  day_from date NOT NULL, day_to date NOT NULL, collected_at timestamptz NOT NULL,
  node_id text NOT NULL, summary jsonb NOT NULL, payload jsonb NOT NULL,
  PRIMARY KEY(shop_key,day_from,day_to), CHECK(day_to-day_from BETWEEN 0 AND 6)
);
CREATE INDEX IF NOT EXISTS tiktok_review_dates ON public.tiktok_review_periods(day_from,day_to);
CREATE TABLE IF NOT EXISTS public.tiktok_review_notes (
  shop_key text NOT NULL, day_from date NOT NULL, day_to date NOT NULL,
  product_id text NOT NULL, author_id text NOT NULL, comment text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(shop_key,day_from,day_to,product_id,author_id),
  FOREIGN KEY(shop_key,day_from,day_to) REFERENCES public.tiktok_review_periods(shop_key,day_from,day_to)
);
-- PostgreSQL requires UPDATE on one column for SELECT ... FOR UPDATE.
-- Keep identity columns immutable to the application role.
ALTER TABLE public.tiktok_review_shops ADD COLUMN IF NOT EXISTS checked_at timestamptz;
GRANT UPDATE(checked_at) ON public.tiktok_review_shops TO tz_daily_runtime;
GRANT SELECT,INSERT ON public.tiktok_review_shops TO tz_daily_runtime;
GRANT SELECT,INSERT,UPDATE ON public.tiktok_review_periods,public.tiktok_review_notes TO tz_daily_runtime;
COMMIT;
