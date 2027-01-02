-- ============================================================================
-- INCREMENTAL MIGRATION: OPERATOR PHOTOS IN user_present + user_withphoto VIEW
-- Safe & idempotent on top of your existing ONGC Supabase schema.
--
-- What this does:
--   1. Adds photo_url and photo_updated_at directly to public.user_present
--      (single source of truth — NO duplicated copy table to drift out of sync).
--   2. Creates public Storage bucket 'operator-photos' (public read) and
--      storage policies so users can upload/update/remove <EMPLOYEE_ID>.jpg.
--   3. Creates live SQL view public.user_withphoto showing ALL user_present
--      columns + photo_url + photo_updated_at + has_photo.
--   4. Creates public.rpc_update_user_present_photo() to atomically update or
--      clear an individual operator's photo URL in public.user_present.
-- ============================================================================

-- 1. Add photo columns to public.user_present
ALTER TABLE public.user_present
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS photo_updated_at timestamptz;

-- 2. Create public Storage bucket 'operator-photos' (5 MB max, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'operator-photos',
  'operator-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Storage policies scoped strictly to the 'operator-photos' bucket
DROP POLICY IF EXISTS "operator_photos_public_read" ON storage.objects;
CREATE POLICY "operator_photos_public_read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'operator-photos');

DROP POLICY IF EXISTS "operator_photos_insert" ON storage.objects;
CREATE POLICY "operator_photos_insert"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'operator-photos');

DROP POLICY IF EXISTS "operator_photos_update" ON storage.objects;
CREATE POLICY "operator_photos_update"
  ON storage.objects
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'operator-photos')
  WITH CHECK (bucket_id = 'operator-photos');

DROP POLICY IF EXISTS "operator_photos_delete" ON storage.objects;
CREATE POLICY "operator_photos_delete"
  ON storage.objects
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'operator-photos');

-- 3. Create live SQL view public.user_withphoto (zero data duplication)
CREATE OR REPLACE VIEW public.user_withphoto AS
SELECT
  up.employee_id,
  up.full_name,
  up.email,
  up.role,
  up.shift,
  up.asset_scope,
  up.employment_status,
  up.session_status,
  up.is_currently_present,
  up.photo_url,
  (up.photo_url IS NOT NULL AND BTRIM(up.photo_url) <> '') AS has_photo,
  up.photo_updated_at,
  up.joined_at,
  up.left_at,
  up.last_login_at,
  up.last_logout_at,
  up.notes,
  up.updated_at
FROM public.user_present up
ORDER BY
  up.is_currently_present DESC,
  up.last_login_at DESC NULLS LAST,
  up.employee_id ASC;

GRANT SELECT ON public.user_withphoto TO anon, authenticated;

-- 4. RPC to update or clear an operator's photo_url inside public.user_present
CREATE OR REPLACE FUNCTION public.rpc_update_user_present_photo(
  p_employee_id text,
  p_photo_url text
)
RETURNS SETOF public.user_present
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(p_employee_id, '')));
  v_url text := NULLIF(TRIM(COALESCE(p_photo_url, '')), '');
BEGIN
  IF v_emp_id = '' THEN
    RAISE EXCEPTION 'employee_id is required to update operator photo.';
  END IF;

  RETURN QUERY
  UPDATE public.user_present
  SET
    photo_url = v_url,
    photo_updated_at = CASE WHEN v_url IS NULL THEN NULL ELSE now() END,
    updated_at = now()
  WHERE UPPER(TRIM(employee_id)) = v_emp_id
  RETURNING *;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_update_user_present_photo(text, text)
  TO anon, authenticated;
