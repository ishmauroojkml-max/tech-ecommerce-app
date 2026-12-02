/*
# Create wishlist_items table for persistent saved products

## Purpose
Adds a per-user wishlist so signed-in customers can heart/save products and see
them on any device. Mirrors the cart_items pattern.

## 1. New Tables
- `wishlist_items`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to signed-in user, references auth.users)
  - `product_id` (bigint, not null, references products)
  - `created_at` (timestamptz, default now())
  - Unique on (user_id, product_id): one wishlist row per product per user

## 2. Security
- Enable RLS; grant CRUD to `authenticated` only.
- Owner-scoped: users can only access their own wishlist rows.
*/
CREATE TABLE IF NOT EXISTS wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS wishlist_items_user_product_key
  ON wishlist_items (user_id, product_id);

ALTER TABLE wishlist_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON wishlist_items TO authenticated;

DROP POLICY IF EXISTS "select_own_wishlist" ON wishlist_items;
CREATE POLICY "select_own_wishlist"
  ON wishlist_items FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_wishlist" ON wishlist_items;
CREATE POLICY "insert_own_wishlist"
  ON wishlist_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_wishlist" ON wishlist_items;
CREATE POLICY "delete_own_wishlist"
  ON wishlist_items FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
