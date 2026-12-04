/*
# Security hardening: admin gating, privilege-escalation fixes, input validation

1. Summary
   Fixes four confirmed vulnerabilities found in a security audit of this store:

   - **Anonymous catalog takeover**: `save_product` and `delete_product` were
     SECURITY DEFINER functions with no admin check, and executable by `anon`.
     Anyone with the public anon key could rewrite or wipe the catalog.
   - **Stale duplicate order function**: an old `create_order(p_items jsonb)`
     overload was still executable by `anon`. Dropped so only the shipping-aware
     overload remains.
   - **Privilege escalation via profiles**: the UPDATE policy on `profiles`
     allowed a user to set their own "role" to 'admin'. The role column is no
     longer writable by end users, and a trigger now rejects any attempt to
     change it.
   - **Over-broad EXECUTE grants**: SECURITY DEFINER RPCs that must not be
     callable without signing in were revoked from PUBLIC/anon and re-granted
     only where the app actually needs them.

2. Changed functions
   - `save_product(...)`: added admin check; validates image as http(s) URL,
     price > 0, integer stock >= 0, rating 1-5, reviews >= 0, and caps text
     lengths. Signature unchanged.
   - `delete_product(p_id bigint)`: added admin check.
   - `create_order`: stale anon-callable overload dropped.

3. Security changes
   - Dropped `create_order(p_items jsonb)` anon-callable overload.
   - REVOKE EXECUTE FROM PUBLIC, anon on product/review/order RPCs; granted to
     authenticated (or anon where a public read is intentional).
   - `profiles.role` UPDATE privilege revoked from authenticated; trigger
     `trg_profiles_role_lock` raises if "role" changes in any UPDATE.
*/

-- ========== 1. save_product: admin-only + strict validation ==========
CREATE OR REPLACE FUNCTION public.save_product(
  p_id bigint, p_name text, p_category text, p_price numeric, p_original_price numeric,
  p_image text, p_stock integer DEFAULT 50, p_rating numeric DEFAULT 5,
  p_reviews integer DEFAULT 0, p_badge text DEFAULT 'New'
)
RETURNS TABLE(id bigint, name text, category text, price numeric, original_price numeric, rating numeric, reviews integer, image text, badge text, stock integer, active boolean, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_result_id bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_id) THEN
    RAISE EXCEPTION 'Product not found';
  END IF;
  IF p_name IS NULL OR btrim(p_name) = '' OR length(btrim(p_name)) > 120 THEN
    RAISE EXCEPTION 'Product name is required (max 120 characters)';
  END IF;
  IF p_image IS NULL OR btrim(p_image) !~* '^https?://\S+$' THEN
    RAISE EXCEPTION 'Product image must be a valid http(s) URL';
  END IF;
  IF p_price IS NULL OR p_price <= 0 OR p_price > 999999 THEN
    RAISE EXCEPTION 'Price must be a positive number';
  END IF;
  IF p_original_price IS NULL OR p_original_price < p_price OR p_original_price > 999999 THEN
    RAISE EXCEPTION 'Original price must be >= sale price';
  END IF;
  IF p_stock IS NULL OR p_stock < 0 OR p_stock > 100000 THEN
    RAISE EXCEPTION 'Stock must be between 0 and 100000';
  END IF;
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;
  IF p_reviews IS NULL OR p_reviews < 0 OR p_reviews > 1000000 THEN
    RAISE EXCEPTION 'Review count must be between 0 and 1000000';
  END IF;

  IF p_id IS NOT NULL THEN
    UPDATE public.products
    SET name = left(btrim(p_name), 120),
        category = COALESCE(NULLIF(btrim(p_category), ''), 'Accessories'),
        price = p_price,
        original_price = p_original_price,
        stock = p_stock,
        rating = p_rating,
        reviews = p_reviews,
        image = btrim(p_image),
        badge = left(COALESCE(NULLIF(btrim(p_badge), ''), 'New'), 40)
    WHERE products.id = p_id;
    v_result_id := p_id;
  ELSE
    INSERT INTO public.products (name, category, price, original_price, stock, rating, reviews, image, badge, active)
    VALUES (left(btrim(p_name), 120), COALESCE(NULLIF(btrim(p_category), ''), 'Accessories'), p_price, p_original_price, p_stock, p_rating, p_reviews, btrim(p_image), left(COALESCE(NULLIF(btrim(p_badge), ''), 'New'), 40), true)
    RETURNING products.id INTO v_result_id;
  END IF;

  RETURN QUERY
  SELECT products.id, products.name, products.category, products.price,
         products.original_price, products.rating, products.reviews,
         products.image, products.badge, products.stock, products.active,
         products.created_at
  FROM public.products
  WHERE products.id = v_result_id;
END;
$function$;

-- ========== 2. delete_product: admin-only ==========
CREATE OR REPLACE FUNCTION public.delete_product(p_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Product id is required';
  END IF;
  DELETE FROM public.products WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;
END;
$function$;

-- ========== 3. Drop stale anon-callable create_order overload ==========
DROP FUNCTION IF EXISTS public.create_order(p_items jsonb);

-- ========== 4. EXECUTE grants on SECURITY DEFINER RPCs ==========
REVOKE EXECUTE ON FUNCTION public.save_product(bigint, text, text, numeric, numeric, text, integer, numeric, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product(bigint, text, text, numeric, numeric, text, integer, numeric, integer, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.delete_product(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_product(bigint) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.submit_review(bigint, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_review(bigint, integer, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.cancel_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_order(jsonb, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order(jsonb, text, text, text, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_all_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_all_orders() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.advance_order_statuses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_order_statuses() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- get_product_reviews is a public product-page read; anon allowed intentionally
REVOKE EXECUTE ON FUNCTION public.get_product_reviews(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_reviews(bigint) TO anon, authenticated;

-- update_product_rating is a trigger function; no direct EXECUTE for anyone
REVOKE EXECUTE ON FUNCTION public.update_product_rating() FROM PUBLIC, anon, authenticated;

-- ========== 5. profiles.role: no self-service escalation ==========
REVOKE UPDATE ON TABLE public.profiles FROM authenticated;
GRANT UPDATE (display_name) ON TABLE public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Role changes are not allowed';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_profiles_role_lock ON public.profiles;
CREATE TRIGGER trg_profiles_role_lock
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- ========== 6. Reviews: comment length cap ==========
ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_comment_len;
ALTER TABLE public.reviews ADD CONSTRAINT reviews_comment_len CHECK (char_length(comment) <= 1000);
