-- ============================================================================
-- Sihatkah — 0003: backfill profile rows for users who registered BEFORE the
-- tables existed (the on_auth_user_created trigger only fires for new users).
--
-- ▶ COPY THIS ENTIRE FILE into Supabase Dashboard → SQL Editor → Run.
-- Idempotent: safe to run any number of times.
-- ============================================================================

-- Create a profile row for every auth user that doesn't have one yet.
-- profiles.id == auth.users.id as required.
insert into public.profiles (id, email, full_name, preferred_name)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', ''),
  coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

-- Sanity check: run this afterwards if you want to verify.
-- select count(*) as auth_users from auth.users;
-- select count(*) as profiles from public.profiles;
