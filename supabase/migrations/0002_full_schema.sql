-- ============================================================================
-- Sihatkah (Vitalens) — COMPLETE Supabase migration (v2, self-contained)
--
-- ▶ COPY THIS ENTIRE FILE into Supabase Dashboard → SQL Editor → Run.
-- It supersedes 0001_init.sql (which is included here) and is idempotent:
-- safe to run on a project where 0001 was already executed.
--
-- Contains:
--   1. Tables: profiles + onboarding, health/food records, nutrition targets,
--      medications + intakes, routines + completions, notification prefs/states,
--      AI processing consent
--   2. Indexes, validation constraints, updated-at triggers
--   3. Row Level Security on every table (owner-only)
--   4. Auto-provisioning of profiles for NEW users, upsert-friendly for
--      EXISTING registered users (they create their profile after login)
--   5. Private Storage buckets for food & medical-device images with
--      user-specific access policies
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1A. User profiles & onboarding (1:1 with auth.users)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  preferred_name text not null default '',
  language text not null default 'en' check (language in ('en', 'zh', 'ms')),
  -- Full onboarding payload (conditions, trackers, sex/height/weight,
  -- activity level, meal reminders, target overrides...) mirroring the
  -- frontend OnboardingProfile shape 1:1.
  onboarding jsonb not null default '{}'::jsonb,
  onboarding_completed boolean not null default false,
  nutrition_alerts boolean not null default true,
  -- AI processing consent (separate from nutrition alert preference).
  ai_processing_consent boolean not null default false,
  -- Notification preferences (nutrition alerts, meal/medication reminders).
  notification_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 1B. Health & food diary records (structured values only — no media rows)
-- ---------------------------------------------------------------------------

create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in (
    'glucose', 'bloodPressure', 'medication', 'meal',
    'sleep', 'weight', 'activity', 'symptoms', 'note'
  )),
  title text not null,
  recorded_date date not null,
  recorded_time time not null,
  value text,
  unit text,
  description text not null default '',
  context text,
  method text not null default 'manual' check (method in ('voice', 'manual', 'ai')),
  nutrition jsonb, -- meal records: {kcal, carbs, sugar, protein, fat, fibre, sodium}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 1C. Nutrition targets (per-user, per-nutrient)
-- ---------------------------------------------------------------------------

create table if not exists public.nutrition_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nutrient_key text not null check (nutrient_key in (
    'calories', 'carbs', 'sugar', 'sodium', 'protein', 'fat', 'satfat', 'fibre'
  )),
  value numeric check (value is null or value >= 0),
  unit text not null,
  source text not null default 'user-defined' check (source in (
    'calculated-estimate', 'general-reference', 'user-defined', 'professional', 'not-configured'
  )),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint nutrition_targets_unique unique (user_id, nutrient_key)
);

-- ---------------------------------------------------------------------------
-- 1D. Medication schedules & intake logs
-- ---------------------------------------------------------------------------

create table if not exists public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null default 'Tablet',
  dosage text not null default '',
  unit text not null default 'mg',
  frequency text not null default 'Once daily',
  times text[] not null default '{}',
  days text[] not null default '{}',
  start_date date not null default current_date,
  end_date date,
  meal_instruction text not null default '',
  reminders boolean not null default true,
  reminder_timing text not null default 'On time',
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medications_dates_check check (end_date is null or end_date >= start_date)
);

create table if not exists public.medication_intakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  medication_id uuid not null references public.medications (id) on delete cascade,
  intake_date date not null,
  scheduled_time time not null,
  actual_time time,
  status text not null check (status in ('taken', 'missed')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_intakes_unique unique (medication_id, intake_date, scheduled_time)
);

-- ---------------------------------------------------------------------------
-- 1E. Daily routine schedules & completion logs
-- ---------------------------------------------------------------------------

create table if not exists public.routine_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null check (type in (
    'meal', 'glucose', 'bloodPressure', 'medication', 'exercise', 'sleep', 'custom'
  )),
  time time not null,
  days text[] not null default '{}',
  start_date date not null default current_date,
  end_date date,
  notes text,
  reminders boolean not null default true,
  reminder_timing text not null default 'On time',
  paused boolean not null default false,
  medication_schedule_id uuid references public.medications (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.routine_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_id uuid not null references public.routine_activities (id) on delete cascade,
  completion_date date not null,
  completed boolean not null default true,
  created_at timestamptz not null default now(),
  constraint routine_completions_unique unique (activity_id, completion_date)
);

-- ---------------------------------------------------------------------------
-- 1F. Notification states (alerts themselves stay derived client-side;
--     only read/dismissed markers are persisted to avoid duplicate alerts)
-- ---------------------------------------------------------------------------

create table if not exists public.notification_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  alert_key text not null,
  state text not null check (state in ('read', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint notification_states_unique unique (user_id, alert_key)
);

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

create index if not exists health_records_user_date_idx
  on public.health_records (user_id, recorded_date desc, recorded_time desc);
create index if not exists health_records_user_category_idx
  on public.health_records (user_id, category, recorded_date desc);
create index if not exists medications_user_idx
  on public.medications (user_id) where archived = false;
create index if not exists medication_intakes_user_date_idx
  on public.medication_intakes (user_id, intake_date desc);
create index if not exists routine_activities_user_idx
  on public.routine_activities (user_id);
create index if not exists routine_completions_user_date_idx
  on public.routine_completions (user_id, completion_date desc);
create index if not exists nutrition_targets_user_idx
  on public.nutrition_targets (user_id);
create index if not exists notification_states_user_idx
  on public.notification_states (user_id);

-- ---------------------------------------------------------------------------
-- 3. updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'health_records', 'nutrition_targets', 'medications',
    'medication_intakes', 'routine_activities'
  ] loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I;
       create trigger set_updated_at before update on public.%I
       for each row execute function public.set_updated_at();', t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Row Level Security — owner-only access on every table
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.health_records enable row level security;
alter table public.nutrition_targets enable row level security;
alter table public.medications enable row level security;
alter table public.medication_intakes enable row level security;
alter table public.routine_activities enable row level security;
alter table public.routine_completions enable row level security;
alter table public.notification_states enable row level security;

-- profiles: keyed by id == auth.uid()
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- user_id-scoped tables (generic owner policies)
do $$
declare t text;
begin
  foreach t in array array[
    'health_records', 'nutrition_targets', 'medications', 'medication_intakes',
    'routine_activities', 'routine_completions', 'notification_states'
  ] loop
    execute format(
      'drop policy if exists "%1$s_select_own" on public.%1$s;
       create policy "%1$s_select_own" on public.%1$s
         for select using (auth.uid() = user_id);
       drop policy if exists "%1$s_insert_own" on public.%1$s;
       create policy "%1$s_insert_own" on public.%1$s
         for insert with check (auth.uid() = user_id);
       drop policy if exists "%1$s_update_own" on public.%1$s;
       create policy "%1$s_update_own" on public.%1$s
         for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
       drop policy if exists "%1$s_delete_own" on public.%1$s;
       create policy "%1$s_delete_own" on public.%1$s
         for delete using (auth.uid() = user_id);', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Auto-provision profiles for NEW sign-ups
--    (existing users who registered before this migration simply get their
--    profile created by the app's upsert after login — see OnboardingContext)
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, preferred_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 6. Private Storage buckets for food & medical-device images (Free plan:
--    1 GB total, 5 MB per-file limit enforced here) + user-scoped policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('food-images', 'food-images', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('device-images', 'device-images', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Owner-only access: users may read/write ONLY objects inside their own
-- top-level folder (named with their auth uid) or owned by them.
drop policy if exists "food_images_owner_select" on storage.objects;
create policy "food_images_owner_select" on storage.objects
  for select using (
    bucket_id = 'food-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );
drop policy if exists "food_images_owner_insert" on storage.objects;
create policy "food_images_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'food-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );
drop policy if exists "food_images_owner_delete" on storage.objects;
create policy "food_images_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'food-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );

drop policy if exists "device_images_owner_select" on storage.objects;
create policy "device_images_owner_select" on storage.objects
  for select using (
    bucket_id = 'device-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );
drop policy if exists "device_images_owner_insert" on storage.objects;
create policy "device_images_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'device-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );
drop policy if exists "device_images_owner_delete" on storage.objects;
create policy "device_images_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'device-images'
    and (owner = auth.uid() or owner_id = auth.uid()::text)
  );

-- ---------------------------------------------------------------------------
-- 7. Realtime (optional, free) — keep diary views in sync across tabs
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  alter publication supabase_realtime add table public.health_records;
exception
  when duplicate_object then null;
end $$;
