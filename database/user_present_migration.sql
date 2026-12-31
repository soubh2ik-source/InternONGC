-- ============================================================================
-- INCREMENTAL MIGRATION: public.user_present (LIVE COMPANY ROSTER & PRESENCE)
-- Safe to run on top of your existing ONGC Supabase schema (idempotent).
--
-- What this adds:
--   1. Table public.user_present — editable directly in Supabase Table Editor.
--      Tracks BOTH:
--        • employment_status: 'ACTIVE' | 'ON_LEAVE' | 'LEFT' (company roster)
--        • session_status:    'ACTIVE' | 'LOGGED_OUT'         (live login state)
--        • is_currently_present: true only when ACTIVE + signed in
--   2. View  public.v_current_working_users — only currently active employees.
--   3. Automatic PostgreSQL triggers so public.user_present stays live whenever:
--        • Someone joins (SIGN_UP)        → inserted/re-activated as ACTIVE
--        • Someone signs in (SIGN_IN)     → marked present + last_login_at
--        • Someone signs out (LOG_OUT)    → marked LOGGED_OUT + last_logout_at
--        • Admin edits employment_status  → auto-stamps/clears left_at & flags
--        • Admin edits operator_profiles  → syncs name/email/role/shift/scope
--   4. Automatic backfill of all existing rows in public.operator_profiles.
--   5. RLS, GRANTs, and Supabase Realtime publication.
-- ============================================================================

-- 1. Editable Company Roster & Live Presence Table
CREATE TABLE IF NOT EXISTS public.user_present (
  employee_id text PRIMARY KEY,
  full_name text NOT NULL,
  email text,
  role text NOT NULL DEFAULT 'Operator'
    CHECK (role IN ('Operator', 'Production Engineer', 'Plant Manager', 'Admin')),
  shift text NOT NULL DEFAULT 'Shift B (14:00–22:00)'
    CHECK (shift IN ('Shift A (06:00–14:00)', 'Shift B (14:00–22:00)', 'Shift C (22:00–06:00)')),
  asset_scope text NOT NULL DEFAULT 'Mumbai Offshore & Mehsana',
  employment_status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'LEFT')),
  session_status text NOT NULL DEFAULT 'LOGGED_OUT'
    CHECK (session_status IN ('ACTIVE', 'LOGGED_OUT')),
  is_currently_present boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  last_login_at timestamptz,
  last_logout_at timestamptz,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_present_status
  ON public.user_present (employment_status, is_currently_present DESC, last_login_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_present_email
  ON public.user_present (email);

-- 2. Audit trigger on public.user_present (keeps edits inside Table Editor consistent)
CREATE OR REPLACE FUNCTION public.fn_user_present_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.employee_id := UPPER(TRIM(NEW.employee_id));
  IF NEW.email IS NOT NULL THEN
    NEW.email := NULLIF(LOWER(TRIM(NEW.email)), '');
  END IF;
  NEW.full_name := COALESCE(NULLIF(TRIM(NEW.full_name), ''), 'Operator');
  NEW.updated_at := now();

  IF NEW.employment_status = 'LEFT' THEN
    IF NEW.left_at IS NULL THEN
      IF TG_OP = 'INSERT' THEN
        NEW.left_at := now();
      ELSIF OLD.employment_status <> 'LEFT' THEN
        NEW.left_at := now();
      END IF;
    END IF;
    NEW.session_status := 'LOGGED_OUT';
    NEW.is_currently_present := false;
  ELSIF NEW.employment_status = 'ON_LEAVE' THEN
    NEW.session_status := 'LOGGED_OUT';
    NEW.is_currently_present := false;
  ELSE
    -- ACTIVE employee
    NEW.left_at := NULL;
    NEW.is_currently_present := (NEW.session_status = 'ACTIVE');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_present_audit ON public.user_present;
CREATE TRIGGER trg_user_present_audit
  BEFORE INSERT OR UPDATE ON public.user_present
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_user_present_audit();

-- 3. Auto-sync trigger from public.login_history (joins / sign-ins / sign-outs)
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
    -- New person joining (or re-enrolling): mark ACTIVE + present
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
    -- Returning employee signing in: preserve admin-set LEFT/ON_LEAVE if set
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
    -- Employee signing out: mark offline while keeping them in the company roster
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
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_present_from_login_history ON public.login_history;
CREATE TRIGGER trg_sync_user_present_from_login_history
  AFTER INSERT ON public.login_history
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_user_present_from_login_history();

-- 4. Auto-sync identity edits from public.operator_profiles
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

DROP TRIGGER IF EXISTS trg_sync_user_present_from_operator_profiles ON public.operator_profiles;
CREATE TRIGGER trg_sync_user_present_from_operator_profiles
  AFTER INSERT OR UPDATE ON public.operator_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_user_present_from_operator_profiles();

-- 5. Backfill all existing operators from operator_profiles + login_history
WITH hist_agg AS (
  SELECT
    UPPER(TRIM(employee_id)) AS emp_id,
    MIN(created_at) AS first_seen_at,
    MAX(created_at) FILTER (WHERE event_type IN ('SIGN_UP', 'SIGN_IN', 'LOG_IN')) AS last_login_at,
    MAX(created_at) FILTER (WHERE event_type = 'LOG_OUT') AS last_logout_at,
    (ARRAY_AGG(session_status ORDER BY created_at DESC))[1] AS latest_session_status
  FROM public.login_history
  GROUP BY UPPER(TRIM(employee_id))
)
INSERT INTO public.user_present (
  employee_id,
  full_name,
  email,
  role,
  shift,
  asset_scope,
  employment_status,
  session_status,
  is_currently_present,
  joined_at,
  last_login_at,
  last_logout_at
)
SELECT
  UPPER(TRIM(op.employee_id)),
  COALESCE(NULLIF(TRIM(op.full_name), ''), 'Operator'),
  NULLIF(LOWER(TRIM(COALESCE(op.email, ''))), ''),
  op.role,
  op.shift,
  COALESCE(NULLIF(TRIM(op.asset_scope), ''), 'Mumbai Offshore & Mehsana'),
  'ACTIVE',
  COALESCE(ha.latest_session_status, 'LOGGED_OUT'),
  (COALESCE(ha.latest_session_status, 'LOGGED_OUT') = 'ACTIVE'),
  COALESCE(ha.first_seen_at, op.last_login_at, now()),
  COALESCE(ha.last_login_at, op.last_login_at),
  ha.last_logout_at
FROM public.operator_profiles op
LEFT JOIN hist_agg ha
  ON ha.emp_id = UPPER(TRIM(op.employee_id))
ON CONFLICT (employee_id) DO NOTHING;

-- 6. Convenience View: strictly employees currently working in the company
CREATE OR REPLACE VIEW public.v_current_working_users AS
SELECT
  employee_id,
  full_name,
  email,
  role,
  shift,
  asset_scope,
  employment_status,
  session_status,
  is_currently_present,
  joined_at,
  last_login_at,
  last_logout_at,
  notes,
  updated_at
FROM public.user_present
WHERE employment_status = 'ACTIVE'
ORDER BY is_currently_present DESC, last_login_at DESC NULLS LAST, full_name ASC;

-- 7. RPC helper to update roster status (ACTIVE / ON_LEAVE / LEFT) cleanly
CREATE OR REPLACE FUNCTION public.rpc_update_user_present_status(
  p_employee_id text,
  p_employment_status text,
  p_notes text DEFAULT NULL,
  p_role text DEFAULT NULL,
  p_shift text DEFAULT NULL,
  p_asset_scope text DEFAULT NULL
)
RETURNS SETOF public.user_present
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp_id text := UPPER(TRIM(COALESCE(p_employee_id, '')));
  v_status text := UPPER(TRIM(COALESCE(p_employment_status, 'ACTIVE')));
BEGIN
  IF v_status NOT IN ('ACTIVE', 'ON_LEAVE', 'LEFT') THEN
    RAISE EXCEPTION 'Invalid employment_status: %. Expected ACTIVE, ON_LEAVE, or LEFT.', v_status;
  END IF;

  UPDATE public.user_present
  SET
    employment_status = v_status,
    notes = COALESCE(p_notes, notes),
    role = COALESCE(p_role, role),
    shift = COALESCE(p_shift, shift),
    asset_scope = COALESCE(p_asset_scope, asset_scope)
  WHERE employee_id = v_emp_id;

  RETURN QUERY SELECT * FROM public.user_present WHERE employee_id = v_emp_id;
END;
$$;

-- 8. Permissions, RLS & Realtime Publication (matches login_history_migration.sql)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_present TO anon, authenticated;
GRANT SELECT ON public.v_current_working_users TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_update_user_present_status(text, text, text, text, text, text) TO anon, authenticated;

ALTER TABLE public.user_present ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_present_prototype_access ON public.user_present;
CREATE POLICY user_present_prototype_access
  ON public.user_present
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_present'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_present;
  END IF;
END $$;

-- 9. Reverse sync: deleting or editing in user_present propagates back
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
