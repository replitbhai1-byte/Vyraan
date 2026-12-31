-- Safe, idempotent, additive migration for VYRAAN fashion storefront columns
-- Matches src/db/schema.ts exactly:
--   - public.users.style_preference : TEXT, NULLABLE, no default ('men' | 'women' | null)
--   - public.products.gender        : TEXT, NOT NULL, DEFAULT 'unisex' ('men' | 'women' | 'unisex')
--   - public.products_gender_idx    : btree index on public.products (gender)
--
-- SAFETY GUARANTEES:
--   * No DROP, TRUNCATE, DELETE, or UPDATE statements.
--   * Existing users, products, orders, and all other rows are preserved untouched.
--   * Safe to re-run multiple times (IF NOT EXISTS on every operation).

BEGIN;

ALTER TABLE "public"."users"
  ADD COLUMN IF NOT EXISTS "style_preference" text;

ALTER TABLE "public"."products"
  ADD COLUMN IF NOT EXISTS "gender" text DEFAULT 'unisex' NOT NULL;

CREATE INDEX IF NOT EXISTS "products_gender_idx"
  ON "public"."products" USING btree ("gender");

COMMIT;
