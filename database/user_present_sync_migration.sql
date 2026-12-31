-- ============================================================================
-- INCREMENTAL MIGRATION: TWO-WAY SYNC FOR public.user_present
-- Run once in Supabase SQL Editor to make deletions & edits in user_present
-- automatically propagate to operator_profiles & login_credentials.
-- ============================================================================

-- 1. One-time cleanup: remove users already deleted from public.user_present
--    (e.g. ONGC-208114 and ONGC-900012) so their IDs/emails are free immediately.
DELETE FROM public.operator_profiles op
WHERE NOT EXISTS (
  SELECT 1
  FROM public.user_present up
  WHERE UPPER(TRIM(up.employee_id)) = UPPER(TRIM(op.employee_id))
);

DELETE FROM public.login_credentials lc
WHERE NOT EXISTS (
  SELECT 1
  FROM public.user_present up
  WHERE UPPER(TRIM(up.employee_id)) = UPPER(TRIM(lc.employee_id))
);

-- 2. Guard operator_profiles -> user_present trigger against recursive ping-pong
CREATE OR REPLACE FUNCTION public.fn_sync_user_present_from_operator_profiles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(NEW.employee_id, '')));
BEGIN
  IF pg_trigger_depth() > 1 OR v_emp_id = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_present (
    employee_id, full_name, email, role, shift, asset_scope,
    employment_status, session_status, is_currently_present,
    joined_at, last_login_at
  )
  VALUES (
    v_emp_id,
    COALESCE(NULLIF(TRIM(NEW.full_name), ''), 'Operator'),
    NULLIF(LOWER(TRIM(COALESCE(NEW.email, ''))), ''),
    NEW.role,
    NEW.shift,
    COALESCE(NULLIF(TRIM(NEW.asset_scope), ''), 'Mumbai Offshore & Mehsana'),
    'ACTIVE',
    'LOGGED_OUT',
    false,
    COALESCE(NEW.last_login_at, now()),
    NEW.last_login_at
  )
  ON CONFLICT (employee_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = COALESCE(EXCLUDED.email, public.user_present.email),
    role = EXCLUDED.role,
    shift = EXCLUDED.shift,
    asset_scope = EXCLUDED.asset_scope,
    last_login_at = COALESCE(EXCLUDED.last_login_at, public.user_present.last_login_at);

  RETURN NEW;
END;
$$;

-- 3. Reverse sync: deleting a row in user_present removes it from
--    operator_profiles & login_credentials so the ID/email can sign up fresh.
CREATE OR REPLACE FUNCTION public.fn_sync_delete_from_user_present()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(OLD.employee_id, '')));
BEGIN
  IF v_emp_id = '' THEN
    RETURN OLD;
  END IF;

  DELETE FROM public.operator_profiles
  WHERE UPPER(TRIM(employee_id)) = v_emp_id;

  DELETE FROM public.login_credentials
  WHERE UPPER(TRIM(employee_id)) = v_emp_id;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_delete_from_user_present ON public.user_present;
CREATE TRIGGER trg_sync_delete_from_user_present
  AFTER DELETE ON public.user_present
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_delete_from_user_present();

-- 4. Reverse sync: editing identity fields in user_present updates operator_profiles.
CREATE OR REPLACE FUNCTION public.fn_sync_update_from_user_present()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  UPDATE public.operator_profiles
  SET
    full_name = NEW.full_name,
    email = NEW.email,
    role = NEW.role,
    shift = NEW.shift,
    asset_scope = NEW.asset_scope
  WHERE UPPER(TRIM(employee_id)) = UPPER(TRIM(NEW.employee_id));

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_update_from_user_present ON public.user_present;
CREATE TRIGGER trg_sync_update_from_user_present
  AFTER UPDATE OF full_name, email, role, shift, asset_scope ON public.user_present
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_update_from_user_present();
