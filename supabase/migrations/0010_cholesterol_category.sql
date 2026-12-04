-- ============================================================================
-- Sihatkah — 0010: high cholesterol (dyslipidaemia) support
--
-- Adds the 'cholesterol' record category to health_records so users can save
-- lipid panel results (total cholesterol, LDL, HDL, triglycerides, non-HDL).
--
-- Additive only: no tables are created or dropped, no user data is touched.
-- Lipid values are stored as structured JSON in the existing nutrition jsonb
-- column ({ totalCholesterol, ldl, hdl, triglycerides, nonHdl, fasting,
-- labRanges, notes } — all mmol/L), with the display unit ('mmol/L' or
-- 'mg/dL') in the unit column. This mirrors how meal records already use the
-- nutrition jsonb column.
--
-- ▶ Run in: Supabase Dashboard → SQL Editor → New query → paste → Run.
--   Or: supabase db push
-- Idempotent: safe to re-run.
-- ============================================================================

-- The existing CHECK constraint on category was created inline, so its name
-- is system-generated. Find it dynamically and recreate it with the widened
-- value list.
do $$
declare
  constraint_name text;
begin
  select rc.constraint_name into constraint_name
  from information_schema.table_constraints tc
  join information_schema.check_constraints rc
    on rc.constraint_name = tc.constraint_name
   and rc.constraint_schema = tc.constraint_schema
  where tc.table_schema = 'public'
    and tc.table_name = 'health_records'
    and tc.constraint_type = 'CHECK'
    and rc.check_clause like '%glucose%bloodPressure%';

  if constraint_name is not null then
    execute format('alter table public.health_records drop constraint %I', constraint_name);
  end if;
end $$;

-- Recreate the category check with 'cholesterol' added (all previous
-- categories preserved; existing rows remain valid).
alter table public.health_records drop constraint if exists health_records_category_check;
alter table public.health_records add constraint health_records_category_check
  check (category in (
    'glucose', 'bloodPressure', 'medication', 'meal',
    'sleep', 'weight', 'activity', 'symptoms', 'note',
    'cholesterol'
  ));

-- The existing user+category index (health_records_user_category_idx) already
-- covers cholesterol queries; nothing else to change.
