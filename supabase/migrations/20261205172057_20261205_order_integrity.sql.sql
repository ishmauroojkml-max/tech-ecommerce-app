/*
# Order integrity: dedupe line items, cap order total, unique order numbers

1. Summary
   Hardens the order pipeline against business-logic abuse that survives the
   client-side fixes:

   - **Duplicate line items**: a crafted API call could pass the same product
     twice as separate line items. Each line passed the stock check
     individually, so combined purchases could exceed available stock. The
     function now aggregates quantities per product before validation and
     deduction.
   - **Unbounded order total**: no server cap existed on total order value.
     Added a sanity cap of 250,000 per order to limit the blast radius of any
     future pricing or logic bug.
   - **Order number space**: 4-digit order numbers collide often as orders
     grow; widened to 6 digits.

2. Changed functions
   - `create_order(jsonb, text, text, text, text, text)`: aggregating line-item
     merge step, total cap, wider order-number space. Signature, grants, and
     security posture unchanged.

3. Data safety
   - No tables, columns, or policies are altered. Orders keep their existing
     rows; new orders simply take the hardened code path.
*/

CREATE OR REPLACE FUNCTION public.create_order(
  p_items jsonb, p_shipping_name text DEFAULT '', p_shipping_address text DEFAULT '',
  p_shipping_city text DEFAULT '', p_shipping_zip text DEFAULT '', p_payment_method text DEFAULT 'card'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  item jsonb;
  product_row public.products%ROWTYPE;
  quantity integer;
  order_id uuid;
  calculated_total numeric(12,2) := 0;
  snapshots jsonb := '[]'::jsonb;
  customer_email text;
  new_display_id text;
  merged_items jsonb;
  product_key text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one product';
  END IF;

  -- Aggregate duplicate line items for the same product (sum quantities)
  merged_items := '{}'::jsonb;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    IF item ? 'id' AND jsonb_typeof(item->'id') = 'number' AND item ? 'quantity' AND jsonb_typeof(item->'quantity') = 'number' THEN
      quantity := (item->>'quantity')::integer;
    ELSE
      RAISE EXCEPTION 'Invalid order item';
    END IF;
    IF quantity < 1 OR quantity > 100 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;
    quantity := COALESCE((merged_items ->> (item->>'id'))::integer, 0) + quantity;
    IF quantity > 100 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;
    merged_items := merged_items || jsonb_build_object(item->>'id', quantity);
  END LOOP;

  SELECT email INTO customer_email FROM auth.users WHERE id = auth.uid();

  FOR product_key IN SELECT jsonb_object_keys(merged_items) LOOP
    SELECT * INTO product_row FROM public.products WHERE id = product_key::bigint AND active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product unavailable';
    END IF;
    quantity := (merged_items ->> product_key)::integer;
    IF product_row.stock < quantity THEN
      RAISE EXCEPTION 'Insufficient stock for product %', product_row.name;
    END IF;
    calculated_total := calculated_total + (product_row.price * quantity);
    snapshots := snapshots || jsonb_build_array(jsonb_build_object(
      'id', product_row.id, 'name', product_row.name, 'price', product_row.price,
      'quantity', quantity, 'image', product_row.image
    ));
  END LOOP;

  IF calculated_total > 250000 THEN
    RAISE EXCEPTION 'Order total exceeds the maximum allowed';
  END IF;

  -- Generate a friendly, unique order number: ORD-YYYY-NNNNNN
  LOOP
    new_display_id := 'ORD-' || to_char(now(), 'YYYY') || '-' || lpad((floor(random() * 900000) + 100000)::text, 6, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE display_id = new_display_id);
  END LOOP;

  INSERT INTO public.orders (
    user_id, email, items, total, status, display_id,
    shipping_name, shipping_address, shipping_city, shipping_zip, payment_method
  )
  VALUES (
    auth.uid(), COALESCE(customer_email, ''), snapshots, calculated_total, 'Processing', new_display_id,
    left(COALESCE(p_shipping_name, ''), 120), left(COALESCE(p_shipping_address, ''), 240),
    left(COALESCE(p_shipping_city, ''), 120), left(COALESCE(p_shipping_zip, ''), 20),
    CASE WHEN COALESCE(p_payment_method, 'card') IN ('card', 'cod') THEN p_payment_method ELSE 'card' END
  )
  RETURNING id INTO order_id;

  -- Deduct stock using the same aggregated quantities
  FOR product_key IN SELECT jsonb_object_keys(merged_items) LOOP
    UPDATE public.products
    SET stock = stock - (merged_items ->> product_key)::integer
    WHERE id = product_key::bigint;
  END LOOP;

  RETURN new_display_id;
END;
$function$;
