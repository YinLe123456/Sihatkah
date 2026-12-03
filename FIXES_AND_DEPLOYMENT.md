# Sihatkah repair — deployment instructions

## What changed
- `analyse-food`: exact names/aliases for approved regional references, including plain roti canai → plain roti prata; correct per-component weights and separate sauces. No automatic oil/moisture adjustments on already prepared foods. USDA structured search, more candidates, safer raw apple matching, total sugar ID mapping, and known-food aliases. No broad keyword matches or unverified-data promotion. Missing data stays null; partial totals and confidence are explicit. Text-only edited-component lookup does not send the photo again.
- `OnboardingContext`: reads the saved nutrition_targets for the signed-in account, uses the saved values across pages, prevents initial profile defaults overwriting saved data during hydration, preserves custom/disabled targets.
- Food Scan projection: previous confirmed meal totals + proposed meal, with correct no-record baseline, partial data labels, target progress, upper-reference warnings only when sufficiently reliable. Total sugar does not inherit WHO free-sugar limits.
- Food scan: editable grams, preserved dish name on recompute, consistent serving multiplier, no duplicate saves per scan, wait for insert result; missing/partial full-meal nutrient totals stored as null, not zero. Food diary, dashboard, insights and report use shared saved records/targets.
- Removed fake demo health records for authenticated users. Profile ensure no longer overwrites an existing preferred name. Database migration grants approved-reference reads with RLS and limits reference writes/review functions.

## Before deployment
1. Back up your original project. Keep the existing Supabase project and existing records.
2. Extract this ZIP. The project is in `vitalens/`. Copy your original local `.env` into that folder (only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`). Do not use a service-role key or AI keys in the frontend.
3. From the `vitalens` folder, run `npm ci` (or `npm install`), then `npm run dev`. If using ILMUcode, import/replace the project source instead. Do not copy the old `dist` or `node_modules` folder into the new source. No `.env` or generated `dist` is included.

## Supabase — required
1. SQL Editor: run `supabase/migrations/0008_food_lookup_access.sql` once, after your existing 0004/0006 food reference migrations. It is non-destructive and does not promote unverified food data. Do not rerun the full schema or import all 100 rows again.
2. Check the diagnostics at the end of the migration. `hawker:53` should be the plain roti prata row; if you have reviewed it and have permission to reuse the reference, it may be marked verified by you. Unverified rows, including the 100 AI/recipe-generated entries, remain excluded by design. A status change alone does not validate nutrition data. Do not bulk-approve them merely to make estimates appear. If the row has not been approved, the function tries USDA; without a suitable source it must show incomplete data.
3. Edge Functions → analyse-food → Code. Replace all code with `supabase/functions/analyse-food/index.ts` from this ZIP; click Deploy updates. Keep authentication on. Do not deploy the Hello World template.
4. Confirm secrets `ILMU_API_KEY` (optional second `ILMU_API_KEY2`) and `USDA_API_KEY` are configured in Supabase. Never put the values in source code. Use your existing project/keys.
5. Log out and back in or refresh. In Profile → Nutrition Preferences, check your existing stored references. No need to repeat onboarding.

## Tests
- `node tests/food-lookup.test.cjs` runs mocked Supabase and USDA tests: apple/raw candidate selection; roti prata alias and separate sauces; unknown portion with reference-serving fallback; unverified record exclusion; invalid session rejection. This does not test real external services or a live database.
- TypeScript frontend check passed using installed TypeScript 5.8.3. The supplied dependencies are Windows builds; the Linux environment cannot run the original Vite native binding, so a production bundle and live browser/API tests were not completed here. Run `npm ci` and `npm run build` in your own environment.
- Live check: scan an apple, then one plain roti with sauces. For a reviewed regional 70 g roti prata reference the bread contribution is about 209 kcal; sauces are separate. Confirm weights, inspect references, save a complete meal, refresh, verify Food Diary and dashboard, then scan another meal and confirm projected energy equals previous recorded energy + proposed meal energy. If one sauce is unmatched the result remains partial; no false full-meal estimate or warnings.
- Historical inaccurate meal records are not automatically altered. Review or delete old failed test meals yourself. The original project has other prototype functionality (e.g. simulated voice); this repair is focused on food analysis and related persistence/target synchronisation, not a complete audit of every feature.
