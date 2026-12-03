/*
# End-to-end checkout & order history upgrades

1. Modified tables
- `orders`: add `shipping_name` (text, recipient name), `shipping_address` (text, street address),
  `shipping_city` (text), `shipping_zip` (text), `payment_method` (text: 'card' | 'cod'),
  and `display_id` (text, human-friendly order number like "ORD-2026-8492", unique).
  Existing rows keep working: display_id defaults to '' and any legacy row missing one
  gets a generated value from its uuid.
- `orders.status` check constraint: allow 'Cancelled' to be set by the customer and add
  'Delivered' as the final lifecycle state. New orders start at 'Processing' (the previous
  default was 'Paid').

2. New functions
- `advance_order_statuses()`: demo lifecycle automation. Every order older than 2 minutes
  that is still 'Processing' becomes 'Shipped'; every 'Shipped' order older than 5 minutes
  becomes 'Delivered'. SECURITY DEFINER so the anon-key frontend can trigger it, restricted
  to EXECUTE by authenticated only.
- `cancel_order(p_order_id uuid)`: lets the signed-in customer cancel their OWN order while
  it is still 'Processing'. Restocks every item back into `products.stock`. SECURITY DEFINER,
  authenticated-only EXECUTE. Returns true on success.

3. Security
- No new tables; all changes stay inside the existing orders/products RLS model.
- `advance_order_statuses` and `cancel_order` are revoked from PUBLIC/anon and granted to
  authenticated only. `cancel_order` verifies `auth.uid() = user_id` before doing anything.
- `GRANT INSERT (shipping_name, shipping_address, shipping_city, shipping_zip, payment_method, display_id)`
  on orders to authenticated so the checkout page can write delivery details while RLS still
  enforces ownership (user_id comes from the session, never from the client).
- Backfill: unique generated display ids for any orders that already exist.

4. Notes
- Stock deduction itself already happens inside `create_order` and is unchanged.
- The status timeline (Processing -> Shipped -> Delivered) is simulated on short timers so a
  demo portfolio shows the full lifecycle without waiting days.
*/

-- 1. Column additions (idempotent)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_name text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_city text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_zip text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'card';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS display_id text;

-- 2. Status constraint: widen to include Delivered and keep Cancelled
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status = ANY (ARRAY['Paid'::text, 'Processing'::text, 'Shipped'::text, 'Delivered'::text, 'Cancelled'::text]));
ALTER TABLE public.orders ALTER COLUMN status SET DEFAULT 'Processing';

-- 3. Unique display ids: backfill legacy rows, then enforce uniqueness
UPDATE public.orders SET display_id = 'ORD-' || to_char(created_at, 'YYYY') || '-' || lpad((floor(random() * 9000) + 1000)::text, 4, '0')
WHERE display_id IS NULL OR display_id = '';

-- Give any hypothetical duplicates unique suffixes before adding the constraint
UPDATE public.orders o SET display_id = o.display_id || '-' || substr(o.id::text, 1, 4)
WHERE (SELECT count(*) FROM public.orders d WHERE d.display_id = o.display_id) > 1;

ALTER TABLE public.orders ALTER COLUMN display_id SET NOT NULL;
DROP INDEX IF EXISTS orders_display_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS orders_display_id_key ON public.orders (display_id);

-- 4. Grants: checkout page writes delivery columns; RLS still owner-scopes every row
GRANT SELECT, INSERT (user_id, email, items, total, status, shipping_name, shipping_address, shipping_city, shipping_zip, payment_method, display_id), UPDATE (status) ON public.orders TO authenticated;

-- 5. Lifecycle automation (demo: Processing -> Shipped after 2 min, -> Delivered after 5 min)
CREATE OR REPLACE FUNCTION public.advance_order_statuses()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
UPDATE public.orders SET status = 'Shipped' WHERE status = 'Processing' AND created_at < now() - interval '2 minutes';
UPDATE public.orders SET status = 'Delivered' WHERE status = 'Shipped' AND created_at < now() - interval '5 minutes';
$function$;

REVOKE EXECUTE ON FUNCTION public.advance_order_statuses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_order_statuses() TO authenticated;

-- 6. Customer cancel: only own orders, only while still Processing, restocks items
CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  item jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id = p_order_id AND user_id = auth.uid() AND status = 'Processing'
  ) THEN
    RAISE EXCEPTION 'Order cannot be cancelled';
  END IF;

  UPDATE public.orders SET status = 'Cancelled' WHERE id = p_order_id;

  SELECT items INTO item FROM public.orders WHERE id = p_order_id;
  -- items is a jsonb array of snapshots: [{id, name, price, quantity, image}, ...]
  UPDATE public.products SET stock = stock + (product_item->>'quantity')::integer
  FROM jsonb_array_elements(item) AS product_item
  WHERE products.id = (product_item->>'id')::bigint;

  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.cancel_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order(uuid) TO authenticated;
