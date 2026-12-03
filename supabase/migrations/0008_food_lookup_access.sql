-- Apply AFTER 0004_food_reference.sql and 0006_food_db_extensions.sql.
-- Non-destructive; no automatic promotion of unverified food data.
begin;
grant usage on schema public to authenticated;
grant select on public.food_reference to authenticated;
grant select, insert, update, delete on public.nutrition_targets to authenticated;
alter table public.food_reference enable row level security;
drop policy if exists food_reference_read_verified on public.food_reference;
create policy food_reference_read_verified on public.food_reference
  for select to authenticated using (verification_status = 'verified');
-- Fix the earlier backfill which skipped rows with the default ai-unverified method.
update public.food_reference
set estimation_method='converted',
    source_name=coalesce(source_name,'Singapore HealthXchange hawker food guide (per-serving converted to per-100 g)')
where external_id like 'hawker:%' and (estimation_method is null or estimation_method='ai-unverified');
update public.food_reference
set aliases = array(select distinct x from unnest(coalesce(aliases,'{}'::text[]) || array['roti canai','roti canai kosong','roti canai plain','roti prata','roti prata plain','roti prata plain kosong']) as x)
where external_id='hawker:53' and food_name='Roti Prata (Plain/Kosong)';
-- Avoid exposing privileged promotion and review data through broad grants.
revoke insert, update, delete, truncate, references, trigger on public.food_reference from anon, authenticated;
revoke all on public.food_reference_staging from anon, authenticated;
revoke execute on function public.promote_food_reference(uuid) from public, anon, authenticated;
grant execute on function public.promote_food_reference(uuid) to service_role;
commit;
-- Diagnostics: these are the only rows the scanner may read.
select verification_status, count(*) from public.food_reference group by verification_status;
select external_id,food_name,verification_status,serving_weight_g,kcal_per_100g,estimation_method
from public.food_reference where external_id='hawker:53' or food_name ilike '%roti canai%';
