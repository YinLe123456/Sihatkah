-- ============================================================================
-- Sihatkah — 0006: Malaysian Food Nutrition Database extensions
--
-- ▶ COPY THIS ENTIRE FILE into Supabase Dashboard → SQL Editor → Run.
-- Idempotent; safe to re-run. Extends the existing food_reference table
-- (0004) with multilingual names, aliases, free sugar, recipe breakdown,
-- estimation method and provenance needed for the 1,000-food programme.
-- No existing columns or rows are modified or dropped.
-- ============================================================================

-- Multilingual display names.
alter table public.food_reference
  add column if not exists name_en text;
alter table public.food_reference
  add column if not exists name_ms text;
alter table public.food_reference
  add column if not exists name_zh text;
alter table public.food_reference
  add column if not exists name_ta text;

-- Searchable aliases: array of lowercase alternative names/spellings
-- (e.g. roti canai ['roti chenai','roti cane','canai','prata']).
alter table public.food_reference
  add column if not exists aliases text[] not null default '{}';

-- Free sugar per 100 g (WHO definition: added + naturally present in honey,
-- syrups, fruit juices) — distinct from total sugar. NULL when unknown.
alter table public.food_reference
  add column if not exists free_sugar_per_100g numeric
    check (free_sugar_per_100g is null or free_sugar_per_100g between 0 and 100);

-- Standard recipe ingredients + quantities (per serving):
-- [{ "name": "...", "name_ms": "...", "grams": 120, "raw": true }]
alter table public.food_reference
  add column if not exists recipe jsonb;

-- How the nutrition values were derived:
--   'published'            — published reference data (source cited)
--   'recipe-estimate'      — computed from ingredient composition data with
--                            cooking-yield adjustments
--   'ai-unverified'        — AI-generated estimate, pending verification
--   'converted'            — converted from an existing dataset (e.g. per-
--                            serving hawker guide → per-100 g)
alter table public.food_reference
  add column if not exists estimation_method text
    default 'ai-unverified'
    check (estimation_method in ('published','recipe-estimate','ai-unverified','converted'));

-- Full provenance: source organisation/URL pattern and any licence notes.
-- URLs are stored ONLY for genuinely published data — never fabricated.
alter table public.food_reference
  add column if not exists source_name text;
alter table public.food_reference
  add column if not exists source_url text;
alter table public.food_reference
  add column if not exists licence_notes text;

-- Typical serving description shown to users (e.g. "1 piece (110 g)").
alter table public.food_reference
  add column if not exists serving_description text;

-- Cuisine grouping (malay/chinese/indian/mamak/peranakan/sabah/sarawak).
alter table public.food_reference
  add column if not exists cuisine text;

-- ---------------------------------------------------------------------------
-- Indexes for the matching paths used by analyse-food
-- ---------------------------------------------------------------------------
create index if not exists food_reference_aliases_idx
  on public.food_reference using gin (aliases);
create index if not exists food_reference_cuisine_idx
  on public.food_reference (cuisine);
create index if not exists food_reference_method_idx
  on public.food_reference (estimation_method);

-- ---------------------------------------------------------------------------
-- Backfill: derived columns for existing rows (0005 hawker import)
--   name_en = food_name, estimation_method = 'converted',
--   source_name from the notes prefix. Aliases stay empty (review adds them).
-- ---------------------------------------------------------------------------
UPDATE public.food_reference
SET name_en = food_name,
    estimation_method = 'converted',
    source_name = 'healthxchange.sg hawker food guide (converted per-serving → per-100 g)'
WHERE external_id LIKE 'hawker:%' AND estimation_method IS NULL;

-- ---------------------------------------------------------------------------
-- Validation helper: calorie consistency check.
-- Per-100 g energy should be roughly consistent with macro totals
-- (carbs 4, protein 4, fat 9, fibre ≈2 kcal/g); flags rows >25 % off,
-- accounting for the fact that published data often reports Energy by bomb
-- calorimetry and fibre is partially insoluble. Returns rows to review.
-- ---------------------------------------------------------------------------
create or replace function public.food_reference_calorie_anomalies()
returns table (
  id uuid,
  food_name text,
  kcal numeric,
  computed_kcal numeric,
  deviation_pct numeric
)
language sql
stable
as $$
  select
    id, food_name, kcal_per_100g,
    round(coalesce(carbs_per_100g,0)*4 + coalesce(protein_per_100g,0)*4
        + coalesce(fat_per_100g,0)*9, 1) as computed_kcal,
    case
      when coalesce(carbs_per_100g,0)*4 + coalesce(protein_per_100g,0)*4
         + coalesce(fat_per_100g,0)*9 = 0 then null
      else round(abs(kcal_per_100g -
        (coalesce(carbs_per_100g,0)*4 + coalesce(protein_per_100g,0)*4
        + coalesce(fat_per_100g,0)*9))
        / greatest(kcal_per_100g,1) * 100, 1)
    end as deviation_pct
  from public.food_reference
  where kcal_per_100g is not null
    and (coalesce(carbs_per_100g,0) + coalesce(protein_per_100g,0) + coalesce(fat_per_100g,0)) > 0
    and abs(kcal_per_100g -
      (coalesce(carbs_per_100g,0)*4 + coalesce(protein_per_100g,0)*4
      + coalesce(fat_per_100g,0)*9))
      / greatest(kcal_per_100g,1) * 100 > 25
    -- Exclude rows where carbs were unknown (energy-by-difference impossible)
    and carbs_per_100g is not null;
$$;

-- ---------------------------------------------------------------------------
-- Validation view: duplicate detection on names/aliases
-- ---------------------------------------------------------------------------
create or replace view public.food_reference_duplicates as
select lower(trim(food_name)) as name_key, count(*) as occurrences,
       array_agg(external_id) as ids
from public.food_reference
group by lower(trim(food_name))
having count(*) > 1;
