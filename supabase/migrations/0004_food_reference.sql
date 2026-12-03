-- ============================================================================
-- Sihatkah — 0004: Malaysian food nutrition reference system (MyFCD)
--
-- ▶ COPY THIS ENTIRE FILE into Supabase Dashboard → SQL Editor → Run.
-- Idempotent; safe to re-run.
--
-- Two tables:
--   food_reference_staging  — raw imported MyFCD entries (UNVERIFIED),
--                             reviewed manually before promotion.
--   food_reference          — VERIFIED, active reference data used by the
--                             analyse-food Edge Function for live nutrition.
-- Only rows in food_reference (verification_status = 'verified') are used in
-- live calculations. USDA FoodData Central remains the primary provider and
-- the fallback when no verified MyFCD row matches.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Staging table: raw imports, kept separate from active references
-- ---------------------------------------------------------------------------

create table if not exists public.food_reference_staging (
  id uuid primary key default gen_random_uuid(),
  -- MyFCD food code, e.g. R101056 (extracted from the scraped file name)
  source_code text unique,
  name text not null,
  category text,
  -- JSON copy of the raw scraped payload for audit/review
  raw_data jsonb not null default '{}'::jsonb,
  import_notes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Active reference table
--    All nutrient values are PER 100 g. Missing values are NULL — never 0.
-- ---------------------------------------------------------------------------

create table if not exists public.food_reference (
  id uuid primary key default gen_random_uuid(),
  -- Stable external identifier: myfcd:R101056 or usda:FDCID
  external_id text unique,
  food_name text not null,
  food_category text,
  -- Typical serving weight in grams (nullable if unknown)
  serving_weight_g numeric check (serving_weight_g is null or serving_weight_g > 0),
  -- Per-100g nutrients
  kcal_per_100g numeric check (kcal_per_100g is null or kcal_per_100g between 0 and 900),
  carbs_per_100g numeric check (carbs_per_100g is null or carbs_per_100g between 0 and 100),
  sugar_per_100g numeric check (sugar_per_100g is null or sugar_per_100g between 0 and 100),
  sodium_per_100g numeric check (sodium_per_100g is null or sodium_per_100g between 0 and 10000),
  protein_per_100g numeric check (protein_per_100g is null or protein_per_100g between 0 and 100),
  fat_per_100g numeric check (fat_per_100g is null or fat_per_100g between 0 and 100),
  satfat_per_100g numeric check (satfat_per_100g is null or satfat_per_100g between 0 and 100),
  fibre_per_100g numeric check (fibre_per_100g is null or fibre_per_100g between 0 and 100),
  -- Provenance: 'myfcd' (Malaysian MOH Food Composition Database) or 'usda'
  data_source text not null check (data_source in ('myfcd', 'usda')),
  -- 'verified' → usable in live calculations; anything else → excluded
  verification_status text not null default 'unverified'
    check (verification_status in ('verified', 'unverified', 'rejected')),
  -- Free-text review notes (e.g. "B12 value implausible, removed")
  verification_notes text,
  verified_by text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes — lookup is by name (ilike search) and external id
-- ---------------------------------------------------------------------------

create index if not exists food_reference_name_idx
  on public.food_reference using gin (to_tsvector('simple', food_name));
create index if not exists food_reference_ext_idx on public.food_reference (external_id);
create index if not exists food_reference_verified_idx
  on public.food_reference (verification_status) where verification_status = 'verified';
create index if not exists food_reference_category_idx on public.food_reference (food_category);
create index if not exists food_ref_staging_code_idx on public.food_reference_staging (source_code);

-- ---------------------------------------------------------------------------
-- 4. RLS
--    Reference data is shared read-only content: verified rows are readable
--    by any authenticated user; only the service role (import/review tools)
--    writes. Staging is service-role only (no client policies at all).
-- ---------------------------------------------------------------------------

alter table public.food_reference enable row level security;
alter table public.food_reference_staging enable row level security;

drop policy if exists "food_reference_read_verified" on public.food_reference;
create policy "food_reference_read_verified" on public.food_reference
  for select to authenticated
  using (verification_status = 'verified');

-- food_reference_staging: no policies → only the service role (Edge Functions
-- with the service key / SQL Editor) can access it. Client code cannot.

-- ---------------------------------------------------------------------------
-- 5. Promotion helper — reviewed staging rows become verified references
--    Run manually per reviewed row, e.g.:
--    select public.promote_food_reference('id-of-staging-row');
--    or promote all reviewed-at-once after fixing values in staging.
-- ---------------------------------------------------------------------------

create or replace function public.promote_food_reference(staging_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  s record;
begin
  select * into s from public.food_reference_staging where id = staging_id;
  if not found then
    raise exception 'Staging row % not found', staging_id;
  end if;

  -- Extract typed nutrients out of the raw JSON payload; missing → NULL.
  insert into public.food_reference (
    external_id, food_name, food_category, serving_weight_g,
    kcal_per_100g, carbs_per_100g, sugar_per_100g, sodium_per_100g,
    protein_per_100g, fat_per_100g, satfat_per_100g, fibre_per_100g,
    data_source, verification_status, verification_notes
  )
  values (
    'myfcd:' || coalesce(s.source_code, gen_random_uuid()::text),
    s.name,
    s.category,
    null, -- serving weight reviewed manually (scraped data stores it as text)
    (s.raw_data ->> 'kcal_per_100g')::numeric,
    (s.raw_data ->> 'carbs_per_100g')::numeric,
    (s.raw_data ->> 'sugar_per_100g')::numeric,
    (s.raw_data ->> 'sodium_per_100g')::numeric,
    (s.raw_data ->> 'protein_per_100g')::numeric,
    (s.raw_data ->> 'fat_per_100g')::numeric,
    (s.raw_data ->> 'satfat_per_100g')::numeric,
    (s.raw_data ->> 'fibre_per_100g')::numeric,
    'myfcd',
    'verified', -- only promoted after human review of the staging row
    s.import_notes
  )
  on conflict (external_id) do update set
    food_name = excluded.food_name,
    food_category = excluded.food_category,
    kcal_per_100g = excluded.kcal_per_100g,
    carbs_per_100g = excluded.carbs_per_100g,
    sugar_per_100g = excluded.sugar_per_100g,
    sodium_per_100g = excluded.sodium_per_100g,
    protein_per_100g = excluded.protein_per_100g,
    fat_per_100g = excluded.fat_per_100g,
    satfat_per_100g = excluded.satfat_per_100g,
    fibre_per_100g = excluded.fibre_per_100g,
    verification_notes = excluded.verification_notes,
    updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. updated_at trigger
-- ---------------------------------------------------------------------------

drop trigger if exists set_updated_at on public.food_reference;
create trigger set_updated_at before update on public.food_reference
  for each row execute function public.set_updated_at();
