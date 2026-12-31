-- Allow deleting products from Admin Panel without blocking on historical orders.
-- Preserves every order and order_items snapshot (name, sku, price, quantity, variant, image).
-- Only changes order_items.product_id to nullable and its FK delete rule to ON DELETE SET NULL.
--
-- SAFETY GUARANTEES:
--   * No DELETE, TRUNCATE, or row modifications.
--   * All existing orders, invoices, users, and products stay untouched.

BEGIN;

ALTER TABLE "public"."order_items"
  ALTER COLUMN "product_id" DROP NOT NULL;

ALTER TABLE "public"."order_items"
  DROP CONSTRAINT IF EXISTS "order_items_product_id_products_id_fk";

ALTER TABLE "public"."order_items"
  ADD CONSTRAINT "order_items_product_id_products_id_fk"
  FOREIGN KEY ("product_id")
  REFERENCES "public"."products"("id")
  ON DELETE SET NULL
  ON UPDATE NO ACTION;

COMMIT;
