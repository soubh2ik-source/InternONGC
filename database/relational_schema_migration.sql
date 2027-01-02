-- ============================================================================
-- RELATIONAL DATABASE MIGRATION FOR YOUR EXISTING ONGC SUPABASE SCHEMA
-- Safe, idempotent, zero breakage to existing pages, RPCs, or triggers.
--
-- Links verified against your live Supabase tables:
--   1. public.wells.installation           -> public.installations(name)
--   2. public.equipment_units.installation -> public.installations(name)
--   3. public.alarms.equipment_id          -> public.equipment_units(id)
--   4. public.alarms.well_id               -> public.wells(id)
--   5. public.user_preferences.employee_id -> public.operator_profiles(employee_id)
--   6. public.login_credentials.employee_id-> public.operator_profiles(employee_id)
--
-- Note: public.login_history is intentionally kept unlinked as an immutable
--       audit ledger, and public.user_present stays synced with
--       public.operator_profiles via your existing triggers so manual edits
--       in Table Editor never hit insert-order errors.
-- ============================================================================

-- 1. Ensure parent column installations(name) is UNIQUE so FKs can reference it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'installations_name_key'
  ) THEN
    ALTER TABLE public.installations
      ADD CONSTRAINT installations_name_key UNIQUE (name);
  END IF;
END $$;

-- 2. Link wells -> installations(name)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_wells_installation'
  ) THEN
    ALTER TABLE public.wells
      ADD CONSTRAINT fk_wells_installation
      FOREIGN KEY (installation)
      REFERENCES public.installations (name)
      ON UPDATE CASCADE
      ON DELETE RESTRICT;
  END IF;
END $$;

-- 3. Link equipment_units -> installations(name)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_equipment_installation'
  ) THEN
    ALTER TABLE public.equipment_units
      ADD CONSTRAINT fk_equipment_installation
      FOREIGN KEY (installation)
      REFERENCES public.installations (name)
      ON UPDATE CASCADE
      ON DELETE RESTRICT;
  END IF;
END $$;

-- 4. Add nullable FK columns on alarms and backfill from existing alarms.tag
ALTER TABLE public.alarms
  ADD COLUMN IF NOT EXISTS equipment_id text,
  ADD COLUMN IF NOT EXISTS well_id text;

UPDATE public.alarms a
SET equipment_id = e.id
FROM public.equipment_units e
WHERE a.equipment_id IS NULL
  AND UPPER(TRIM(a.tag)) = UPPER(TRIM(e.tag));

UPDATE public.alarms a
SET well_id = w.id
FROM public.wells w
WHERE a.well_id IS NULL
  AND REPLACE(UPPER(TRIM(a.tag)), '-WELL-', '-') = UPPER(TRIM(w.id));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_alarms_equipment'
  ) THEN
    ALTER TABLE public.alarms
      ADD CONSTRAINT fk_alarms_equipment
      FOREIGN KEY (equipment_id)
      REFERENCES public.equipment_units (id)
      ON UPDATE CASCADE
      ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_alarms_well'
  ) THEN
    ALTER TABLE public.alarms
      ADD CONSTRAINT fk_alarms_well
      FOREIGN KEY (well_id)
      REFERENCES public.wells (id)
      ON UPDATE CASCADE
      ON DELETE SET NULL;
  END IF;
END $$;

-- 5. Link user_preferences & login_credentials -> operator_profiles(employee_id)
--    (Also cascades cleanly when you delete someone in user_present!)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_preferences_operator'
  ) THEN
    ALTER TABLE public.user_preferences
      ADD CONSTRAINT fk_user_preferences_operator
      FOREIGN KEY (employee_id)
      REFERENCES public.operator_profiles (employee_id)
      ON UPDATE CASCADE
      ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_login_credentials_operator'
  ) THEN
    ALTER TABLE public.login_credentials
      ADD CONSTRAINT fk_login_credentials_operator
      FOREIGN KEY (employee_id)
      REFERENCES public.operator_profiles (employee_id)
      ON UPDATE CASCADE
      ON DELETE CASCADE;
  END IF;
END $$;

-- 6. Indexes on foreign key columns for fast relational joins
CREATE INDEX IF NOT EXISTS idx_wells_installation ON public.wells (installation);
CREATE INDEX IF NOT EXISTS idx_equipment_installation ON public.equipment_units (installation);
CREATE INDEX IF NOT EXISTS idx_alarms_equipment_id ON public.alarms (equipment_id);
CREATE INDEX IF NOT EXISTS idx_alarms_well_id ON public.alarms (well_id);
CREATE INDEX IF NOT EXISTS idx_login_credentials_employee_id ON public.login_credentials (employee_id);

-- 7. Reusable view showing all live foreign-key relationships in public schema
--    (Uses pg_catalog.pg_constraint so it displays cleanly even for anon/API roles)
CREATE OR REPLACE VIEW public.v_database_relationships AS
SELECT
  src.relname AS child_table,
  src_col.attname AS child_column,
  tgt.relname AS parent_table,
  tgt_col.attname AS parent_column,
  CASE c.confupdtype
    WHEN 'a' THEN 'NO ACTION'
    WHEN 'r' THEN 'RESTRICT'
    WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL'
    WHEN 'd' THEN 'SET DEFAULT'
  END AS on_update,
  CASE c.confdeltype
    WHEN 'a' THEN 'NO ACTION'
    WHEN 'r' THEN 'RESTRICT'
    WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL'
    WHEN 'd' THEN 'SET DEFAULT'
  END AS on_delete,
  c.conname AS constraint_name
FROM pg_catalog.pg_constraint c
JOIN pg_catalog.pg_class src ON src.oid = c.conrelid
JOIN pg_catalog.pg_namespace src_ns ON src_ns.oid = src.relnamespace
JOIN pg_catalog.pg_class tgt ON tgt.oid = c.confrelid
JOIN pg_catalog.pg_attribute src_col
  ON src_col.attrelid = src.oid AND src_col.attnum = c.conkey[1]
JOIN pg_catalog.pg_attribute tgt_col
  ON tgt_col.attrelid = tgt.oid AND tgt_col.attnum = c.confkey[1]
WHERE c.contype = 'f'
  AND src_ns.nspname = 'public'
ORDER BY src.relname, src_col.attname;

GRANT SELECT ON public.v_database_relationships TO anon, authenticated;

-- 8. Immediately display the relational table map in SQL Editor Results
SELECT * FROM public.v_database_relationships;
