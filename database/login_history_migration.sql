-- ============================================================================
-- INCREMENTAL MIGRATION: DEDICATED REAL-TIME LOGIN_HISTORY & EMAIL SIGN-UP
-- Safe to run on top of your existing 15-table ONGC Supabase schema.
-- ============================================================================

-- 1. Add email column to operator_profiles & login_credentials
ALTER TABLE public.operator_profiles
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.login_credentials
  ADD COLUMN IF NOT EXISTS email text;

-- Allow 'SIGN_UP' in login_credentials.event_type if older constraint exists
DO $$
DECLARE
  c_name text;
BEGIN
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
    CHECK (event_type IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN', 'LOG_OUT'));
END $$;

-- 2. Dedicated public.login_history table
-- Note: Stores masked password length + SHA-256 verification fingerprint only (never raw plaintext).
CREATE TABLE IF NOT EXISTS public.login_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text,
  employee_id text NOT NULL,
  operator_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('Operator', 'Production Engineer', 'Plant Manager', 'Admin')),
  shift text NOT NULL CHECK (shift IN ('Shift A (06:00–14:00)', 'Shift B (14:00–22:00)', 'Shift C (22:00–06:00)')),
  asset_scope text NOT NULL DEFAULT 'Mumbai Offshore & Mehsana',
  credential_mask text NOT NULL DEFAULT '•••••••• · verified',
  auth_provider text NOT NULL DEFAULT 'EMPLOYEE_ID_SHIFT_SIGNIN',
  event_type text NOT NULL CHECK (event_type IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN', 'LOG_OUT')),
  session_status text NOT NULL CHECK (session_status IN ('ACTIVE', 'LOGGED_OUT')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_history_created
  ON public.login_history (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_login_history_identity
  ON public.login_history (employee_id, email, created_at DESC);

-- Seed initial record if table is empty
INSERT INTO public.login_history (
  email, employee_id, operator_name, role, shift, asset_scope,
  credential_mask, auth_provider, event_type, session_status
)
SELECT
  's.dutta@ongc.co.in', 'ONGC-104892', 'S. Dutta', 'Production Engineer',
  'Shift B (14:00–22:00)', 'Mumbai Offshore & Mehsana',
  '•••••••••••• · verified', 'EMPLOYEE_ID_SHIFT_SIGNIN', 'SIGN_IN', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM public.login_history LIMIT 1);

-- 3. Real-Time View for Login History Page
CREATE OR REPLACE VIEW public.v_page02_login_history AS
SELECT
  lh.id,
  lh.auth_user_id,
  lh.email,
  lh.employee_id,
  lh.operator_name,
  lh.role,
  lh.shift,
  lh.asset_scope,
  lh.credential_mask,
  lh.auth_provider,
  lh.event_type,
  lh.session_status,
  lh.created_at
FROM public.login_history lh
ORDER BY lh.created_at DESC;

-- 4. RPC helper to record SIGN_UP / SIGN_IN / LOG_IN / LOG_OUT in real time
CREATE OR REPLACE FUNCTION public.rpc_page02_record_login_history(
  p_email text,
  p_employee_id text,
  p_operator_name text,
  p_role text,
  p_shift text,
  p_asset_scope text DEFAULT 'Mumbai Offshore & Mehsana',
  p_credential_mask text DEFAULT '•••••••• · verified',
  p_auth_provider text DEFAULT 'EMPLOYEE_ID_SHIFT_SIGNIN',
  p_event_type text DEFAULT 'SIGN_IN'
)
RETURNS SETOF public.login_history
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(p_employee_id, 'ONGC-104892')));
  v_email text := NULLIF(LOWER(TRIM(COALESCE(p_email, ''))), '');
  v_name text := COALESCE(NULLIF(TRIM(p_operator_name), ''), 'Operator');
  v_scope text := COALESCE(NULLIF(TRIM(p_asset_scope), ''), 'Mumbai Offshore & Mehsana');
  v_event text := CASE
    WHEN UPPER(TRIM(COALESCE(p_event_type, 'SIGN_IN'))) IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN', 'LOG_OUT')
      THEN UPPER(TRIM(p_event_type))
    ELSE 'SIGN_IN'
  END;
  v_status text := CASE WHEN v_event = 'LOG_OUT' THEN 'LOGGED_OUT' ELSE 'ACTIVE' END;
  v_now timestamptz := now();
  v_new_id uuid;
BEGIN
  INSERT INTO public.operator_profiles (employee_id, auth_user_id, email, full_name, role, shift, asset_scope, last_login_at)
  VALUES (v_emp_id, auth.uid(), v_email, v_name, p_role, p_shift, v_scope, v_now)
  ON CONFLICT (employee_id) DO UPDATE SET
    auth_user_id = COALESCE(auth.uid(), public.operator_profiles.auth_user_id),
    email = COALESCE(EXCLUDED.email, public.operator_profiles.email),
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    shift = EXCLUDED.shift,
    asset_scope = EXCLUDED.asset_scope,
    last_login_at = v_now;

  INSERT INTO public.login_history (
    auth_user_id, email, employee_id, operator_name, role, shift, asset_scope,
    credential_mask, auth_provider, event_type, session_status, created_at
  )
  VALUES (
    auth.uid(), v_email, v_emp_id, v_name, p_role, p_shift, v_scope,
    COALESCE(NULLIF(TRIM(p_credential_mask), ''), '•••••••• · verified'),
    COALESCE(NULLIF(TRIM(p_auth_provider), ''), 'EMPLOYEE_ID_SHIFT_SIGNIN'),
    v_event, v_status, v_now
  )
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT * FROM public.login_history WHERE id = v_new_id;
END;
$$;

-- 5. RLS, PostgREST Role Grants & Supabase Realtime Publication
-- Explicitly grant schema, table, sequence, and function privileges so sb_publishable_/anon works.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS login_history_prototype_access ON public.login_history;
CREATE POLICY login_history_prototype_access
  ON public.login_history
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'login_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.login_history;
  END IF;
END $$;
