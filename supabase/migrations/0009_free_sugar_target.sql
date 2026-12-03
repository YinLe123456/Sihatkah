-- Sihatkah — 0009: allow the freeSugar nutrition target key (WHO <10% energy).
-- ▶ Run in Supabase SQL Editor after 0002. Non-destructive, idempotent.

ALTER TABLE public.nutrition_targets
  DROP CONSTRAINT IF EXISTS nutrition_targets_nutrient_key_check;
ALTER TABLE public.nutrition_targets
  ADD CONSTRAINT nutrition_targets_nutrient_key_check
  CHECK (nutrient_key IN (
    'calories','carbs','sugar','freeSugar','sodium','protein','fat','satfat','fibre'
  ));

-- Diagnostics: existing keys per user
SELECT DISTINCT nutrient_key FROM public.nutrition_targets ORDER BY 1;
