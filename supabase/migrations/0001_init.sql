-- ============================================================================
-- Sihatkah (Vitalens) — Supabase migration v1
-- Run in: Supabase Dashboard → SQL Editor → New query → paste → Run
-- Safe to re-run: uses IF NOT EXISTS / DO blocks everywhere.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

-- User preferences extended beyond auth.users (1:1 with auth.users).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  preferred_name text not null default '',
  language text not null default 'en'
    check (language in ('en', 'zh', 'ms')),
  -- Full onboarding payload (conditions, trackers, targets, reminders, ...)
  -- stored as JSON to mirror the frontend OnboardingProfile shape 1:1.
  onboarding jsonb not null default '{}'::jsonb,
  onboarding_completed boolean not null default false,
  nutrition_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Health diary records (glucose, BP, meals, sleep, weight, symptoms, notes).
-- Structured values only — no images or audio are stored (Supabase Free).
create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null
    check (category in (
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
  method text not null default 'manual'
    check (method in ('voice', 'manual', 'ai')),
  nutrition jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Medication schedules.
create table if not exists public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null default 'Tablet',
  dosage text not null default '',
  unit text not null default 'mg',
  frequency text not null default 'Once daily',
  times text[] not null default '{}'
    check (array_length(times, 1) is null or array_length(times, 1) > 0),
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

-- Medication intakes (one row per schedule + date + scheduled time).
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
  -- Prevent duplicate intakes for the same dose.
  constraint medication_intakes_unique
    unique (medication_id, intake_date, scheduled_time)
);

-- Routine activities (recurring daily schedule templates).
create table if not exists public.routine_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null
    check (type in ('meal', 'glucose', 'bloodPressure', 'medication', 'exercise', 'sleep', 'custom')),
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

-- Routine completions (one row per activity + date).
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
-- 2. Indexes (all queries are user-scoped; date-ordered access dominates)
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

-- ---------------------------------------------------------------------------
-- 3. Updated-at triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'health_records', 'medications', 'medication_intakes', 'routine_activities']
  loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I;
       create trigger set_updated_at before update on public.%I
       for each row execute function public.set_updated_at();', t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Row Level Security — every table is private to its owner.
--    auth.uid() is evaluated per-row; ownership comes from user_id (or id).
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.health_records enable row level security;
alter table public.medications enable row level security;
alter table public.medication_intakes enable row level security;
alter table public.routine_activities enable row level security;
alter table public.routine_completions enable row level security;

-- profiles: select/insert/update by owner; update is blocked from changing id.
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

-- Generic ownership policies for the four user_id-scoped tables.
do $$
declare t text;
begin
  foreach t in array array['health_records', 'medications', 'medication_intakes', 'routine_activities', 'routine_completions']
  loop
    execute format(
      'drop policy if exists "%1$s_select_own" on public.%1$s;
       create policy "%1$s_select_own" on public.%1$s
         for select using (auth.uid() = user_id);
       drop policy if exists "%1$s_insert_own" on public.%1$s;
       create policy "%1$s_insert_own" on public.%1$s
         for insert with check (auth.uid() = user_id);
       drop policy if exists "%1$s_update_own" on public.%1$s
       ;
       create policy "%1$s_update_own" on public.%1$s
         for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
       drop policy if exists "%1$s_delete_own" on public.%1$s;
       create policy "%1$s_delete_own" on public.%1$s
         for delete using (auth.uid() = user_id);', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Auto-provision a profile row for every new auth user
--    (covers email sign-ups; fires before the client's first insert).
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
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
-- 6. Realtime (optional but cheap): lets the UI stay in sync across tabs.
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  alter publication supabase_realtime add table public.health_records;
exception
  when duplicate_object then null; -- table already in publication
end $$;
