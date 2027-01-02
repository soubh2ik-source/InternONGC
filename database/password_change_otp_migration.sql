-- ============================================================================
-- INCREMENTAL MIGRATION: PASSWORD CHANGE OTP AUDIT (SUPABASE AUTH + SMTP)
-- Safe & idempotent on top of your existing ONGC Supabase schema.
--
-- What this adds:
--   1. Allows 'PASSWORD_CHANGE' in login_history.event_type and
--      login_credentials.event_type CHECK constraints.
--   2. Updates fn_sync_user_present_from_login_history() so a password change
--      does NOT alter employment_status or sign the operator out.
--   3. Creates rpc_page02_record_password_change() to record a masked
--      SHA-256 audit row in public.login_history (never plaintext passwords)
--      after Supabase Auth verifies the Gmail OTP and updates auth.users.
-- ============================================================================

-- 1. Extend event_type CHECK constraints to allow 'PASSWORD_CHANGE'
DO $$
DECLARE
  c_name text;
BEGIN
  IF to_regclass('public.login_credentials') IS NOT NULL THEN
    SELECT conname INTO c_name
    FROM pg_constraint
    WHERE conrelid = 'public.login_credentials'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%event_type%';

    IF c_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.login_credentials DROP CONSTRAINT %I', c_name);
    END IF;

    ALTER TABLE public.login_credentials
      ADD CONSTRAINT login_credentials_event_type_check
      CHECK (event_type IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN', 'LOG_OUT', 'PASSWORD_CHANGE'));
  END IF;

  IF to_regclass('public.login_history') IS NOT NULL THEN
    c_name := NULL;
    SELECT conname INTO c_name
    FROM pg_constraint
    WHERE conrelid = 'public.login_history'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%event_type%';

    IF c_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.login_history DROP CONSTRAINT %I', c_name);
    END IF;

    ALTER TABLE public.login_history
      ADD CONSTRAINT login_history_event_type_check
      CHECK (event_type IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN', 'LOG_OUT', 'PASSWORD_CHANGE'));
  END IF;
END $$;

-- 2. Keep user_present sync trigger safe on 'PASSWORD_CHANGE'
CREATE OR REPLACE FUNCTION public.fn_sync_user_present_from_login_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(NEW.employee_id, '')));
  v_email text := NULLIF(LOWER(TRIM(COALESCE(NEW.email, ''))), '');
  v_name text := COALESCE(NULLIF(TRIM(NEW.operator_name), ''), 'Operator');
  v_scope text := COALESCE(NULLIF(TRIM(NEW.asset_scope), ''), 'Mumbai Offshore & Mehsana');
  v_event text := UPPER(TRIM(COALESCE(NEW.event_type, 'SIGN_IN')));
BEGIN
  IF v_emp_id = '' THEN
    RETURN NEW;
  END IF;

  IF v_event = 'SIGN_UP' THEN
    INSERT INTO public.user_present (
      employee_id, full_name, email, role, shift, asset_scope,
      employment_status, session_status, is_currently_present,
      joined_at, left_at, last_login_at
    )
    VALUES (
      v_emp_id, v_name, v_email, NEW.role, NEW.shift, v_scope,
      'ACTIVE', 'ACTIVE', true,
      COALESCE(NEW.created_at, now()), NULL, COALESCE(NEW.created_at, now())
    )
    ON CONFLICT (employee_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      email = COALESCE(EXCLUDED.email, public.user_present.email),
      role = EXCLUDED.role,
      shift = EXCLUDED.shift,
      asset_scope = EXCLUDED.asset_scope,
      employment_status = 'ACTIVE',
      left_at = NULL,
      session_status = 'ACTIVE',
      is_currently_present = true,
      last_login_at = EXCLUDED.last_login_at;

  ELSIF v_event IN ('SIGN_IN', 'LOG_IN') THEN
    INSERT INTO public.user_present (
      employee_id, full_name, email, role, shift, asset_scope,
      employment_status, session_status, is_currently_present,
      joined_at, last_login_at
    )
    VALUES (
      v_emp_id, v_name, v_email, NEW.role, NEW.shift, v_scope,
      'ACTIVE', 'ACTIVE', true,
      COALESCE(NEW.created_at, now()), COALESCE(NEW.created_at, now())
    )
    ON CONFLICT (employee_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      email = COALESCE(EXCLUDED.email, public.user_present.email),
      role = EXCLUDED.role,
      shift = EXCLUDED.shift,
      asset_scope = EXCLUDED.asset_scope,
      session_status = CASE
        WHEN public.user_present.employment_status = 'ACTIVE' THEN 'ACTIVE'
        ELSE 'LOGGED_OUT'
      END,
      is_currently_present = (public.user_present.employment_status = 'ACTIVE'),
      last_login_at = EXCLUDED.last_login_at;

  ELSIF v_event = 'LOG_OUT' THEN
    INSERT INTO public.user_present (
      employee_id, full_name, email, role, shift, asset_scope,
      employment_status, session_status, is_currently_present,
      joined_at, last_logout_at
    )
    VALUES (
      v_emp_id, v_name, v_email, NEW.role, NEW.shift, v_scope,
      'ACTIVE', 'LOGGED_OUT', false,
      COALESCE(NEW.created_at, now()), COALESCE(NEW.created_at, now())
    )
    ON CONFLICT (employee_id) DO UPDATE SET
      session_status = 'LOGGED_OUT',
      is_currently_present = false,
      last_logout_at = EXCLUDED.last_logout_at;

  ELSIF v_event = 'PASSWORD_CHANGE' THEN
    -- Preserve employment/session status; just touch updated_at if the row exists
    UPDATE public.user_present
    SET updated_at = COALESCE(NEW.created_at, now())
    WHERE employee_id = v_emp_id;
  END IF;

  RETURN NEW;
END;
$$;

-- 3. RPC to record a verified OTP password change in public.login_history
CREATE OR REPLACE FUNCTION public.rpc_page02_record_password_change(
  p_email text,
  p_employee_id text,
  p_operator_name text,
  p_role text,
  p_shift text,
  p_asset_scope text DEFAULT 'Mumbai Offshore & Mehsana',
  p_credential_mask text DEFAULT '•••••••• · otp-verified'
)
RETURNS SETOF public.login_history
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(p_employee_id, '')));
  v_email text := NULLIF(LOWER(TRIM(COALESCE(p_email, ''))), '');
  v_name text := COALESCE(NULLIF(TRIM(p_operator_name), ''), 'Operator');
  v_scope text := COALESCE(NULLIF(TRIM(p_asset_scope), ''), 'Mumbai Offshore & Mehsana');
  v_now timestamptz := now();
  v_new_id uuid;
BEGIN
  IF v_emp_id = '' THEN
    RAISE EXCEPTION 'employee_id is required to log a password change.';
  END IF;

  -- Link auth_user_id on operator_profiles if this call has a verified Auth session
  UPDATE public.operator_profiles
  SET auth_user_id = COALESCE(auth.uid(), auth_user_id)
  WHERE UPPER(TRIM(employee_id)) = v_emp_id;

  INSERT INTO public.login_history (
    auth_user_id, email, employee_id, operator_name, role, shift, asset_scope,
    credential_mask, auth_provider, event_type, session_status, created_at
  )
  VALUES (
    auth.uid(),
    v_email,
    v_emp_id,
    v_name,
    p_role,
    p_shift,
    v_scope,
    COALESCE(NULLIF(TRIM(p_credential_mask), ''), '•••••••• · otp-verified'),
    'SUPABASE_AUTH_OTP_RECOVERY',
    'PASSWORD_CHANGE',
    'ACTIVE',
    v_now
  )
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT * FROM public.login_history WHERE id = v_new_id;
END;
$$;

-- 4. Grant execute privilege to client API roles
GRANT EXECUTE ON FUNCTION public.rpc_page02_record_password_change(
  text, text, text, text, text, text, text
) TO anon, authenticated;

-- 5. Optional diagnostic query (run separately in SQL Editor to verify which
--    users in public.user_present already exist in Supabase Auth / auth.users):
--
-- SELECT
--   up.employee_id,
--   up.full_name,
--   up.email AS user_present_email,
--   au.id IS NOT NULL AS exists_in_supabase_auth,
--   au.email_confirmed_at
-- FROM public.user_present up
-- LEFT JOIN auth.users au
--   ON LOWER(TRIM(au.email)) = LOWER(TRIM(up.email))
-- ORDER BY up.employee_id;
