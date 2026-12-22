-- Associations only. No order numbers, customer details, or changes to financial reports.
BEGIN;
SET LOCAL ROLE tz_daily_owner;
CREATE TABLE IF NOT EXISTS public.tiktok_product_skus (
  shop_id text NOT NULL REFERENCES public.tiktok_review_shops(shop_id),
  product_id text NOT NULL CHECK(product_id ~ '^[0-9]{16,22}$'),
  sku text NOT NULL CHECK(length(sku) BETWEEN 1 AND 250),
  PRIMARY KEY (shop_id,product_id,sku)
);
GRANT SELECT,INSERT ON public.tiktok_product_skus TO tz_daily_runtime;
COMMIT;
