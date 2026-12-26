-- Current seller covers are independent of immutable sales facts and warehouse SKUs.
BEGIN;
SET LOCAL ROLE tz_daily_owner;
CREATE TABLE IF NOT EXISTS public.tiktok_listing_images (
  shop_key text NOT NULL REFERENCES public.tiktok_review_shops(shop_key),
  channel text NOT NULL CHECK(channel IN ('tiktok','tokopedia')),
  product_id text NOT NULL CHECK(product_id ~ '^[0-9]{16,22}$'),
  image_url text NOT NULL CHECK(length(image_url) BETWEEN 1 AND 2048),
  collected_at timestamptz NOT NULL,
  PRIMARY KEY(shop_key,channel,product_id)
);
GRANT SELECT,INSERT,UPDATE(image_url,collected_at) ON public.tiktok_listing_images TO tz_daily_runtime;
COMMIT;
