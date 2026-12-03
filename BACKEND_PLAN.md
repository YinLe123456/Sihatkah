# Vitalens (Sihatkah) — Backend & AI Integration Plan (Supabase)

> Status: **Phase 1 implemented** — Supabase Auth (real register/login/logout, session persistence, protected routes) and onboarding persistence are wired. Records/medications/routines persistence and AI integration are next stages.
> Stack: React 19 + Vite + TypeScript frontend; Supabase PostgreSQL, Supabase Auth, `@supabase/supabase-js`, Row Level Security, Edge Functions for future ILMU AI.
> No Express, no Prisma, no SQLite, no custom JWT. No paid services.

---

## 1. Supabase configuration

- Project URL: `https://nqyqeeezaaehwyrswsmr.supabase.co`
- Client: `src/lib/supabase.ts` reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `.env` (see `.env.example`). Only the **publishable key** is used in the browser; secret/service keys stay in Edge Function secrets.
- Auth config: session persisted in localStorage (`persistSession`, `autoRefreshToken`, `detectSessionInUrl`).

### Executing the SQL migration
1. Open the Supabase Dashboard → your project → **SQL Editor** → **New query**.
2. Paste the entire contents of `supabase/migrations/0001_init.sql`.
3. Click **Run**. It is idempotent (safe to re-run).
4. Verify in **Table Editor** that `public.profiles`, `public.health_records`, `public.medications`, `public.medication_intakes`, `public.routine_activities`, `public.routine_completions` exist, and in **Authentication → Policies** that each table has owner-only policies.
5. Email confirmation: **Authentication → Providers → Email**. If "Confirm email" is ON, new sign-ups must click the emailed link before signing in (the app handles both modes).

## 2. Database schema (implemented in `0001_init.sql`)

| Table | Purpose | Key columns |
|---|---|---|
| `profiles` | 1:1 with `auth.users`; mirrors the frontend `OnboardingProfile` | `onboarding jsonb` (full profile payload), `onboarding_completed bool`, `preferred_name`, `language`, `nutrition_alerts` |
| `health_records` | Diary records (glucose/BP/meal/sleep/weight/activity/symptoms/note) | `category` (checked), `recorded_date date`, `recorded_time time`, `value`, `unit`, `description`, `context`, `method` (voice/manual/ai), `nutrition jsonb` |
| `medications` | Schedules | `name`, `dosage`, `unit`, `times text[]`, `days text[]`, `start_date`/`end_date` (checked), `meal_instruction`, `archived` |
| `medication_intakes` | One row per dose | unique `(medication_id, intake_date, scheduled_time)`, `status taken/missed`, `actual_time`, `note` |
| `routine_activities` | Recurring routine templates | `type` (checked), `time`, `days text[]`, `paused`, optional `medication_schedule_id` |
| `routine_completions` | One row per activity+date | unique `(activity_id, completion_date)`, `completed` |

Constraints & indexes: CHECK constraints on enums and date ranges, unique constraints preventing duplicate doses/completions, FKs with `on delete cascade` to `auth.users`, composite indexes `(user_id, recorded_date desc, ...)`, partial index for non-archived medications, `set_updated_at` triggers.

**RLS:** enabled on all six tables; every policy is `auth.uid() = user_id` (or `= id` for profiles) across select/insert/update/delete — each user's data is fully private. A `security definer` trigger (`handle_new_user`) auto-creates the `profiles` row on sign-up. `health_records` is added to the `supabase_realtime` publication for optional cross-tab sync.

**Free-tier optimisations:** structured values only (no image/audio storage — no Storage buckets needed); debounced writes (600 ms) from `OnboardingContext`; client-side calculations (BMR/TDEE, nutrition totals, dose status, insights) are preserved untouched.

## 3. Implemented frontend wiring

- `src/lib/supabase.ts` — singleton client from env vars (publishable key only).
- `src/state/AuthContext.tsx` — `AuthProvider`: session bootstrap via `getSession()` + `onAuthStateChange`; `signIn`, `signUp` (passes `full_name` in user metadata), `signOutUser`.
- `src/App.tsx` — `AuthProvider` wraps the tree; `RequireAuth` guards every app route (redirects to `/login`); `RedirectIfAuthed` sends signed-in users from `/login`/`/register` to `/dashboard`; a neutral `Loading…` shell while the session resolves.
- `LoginPage` — real `signInWithPassword`; invalid credentials map to a friendly inline error; success dialog routes to `/dashboard`.
- `RegisterPage` — real `signUp`; duplicate-email errors surfaced inline; success routes to `/onboarding` with the name carried into the profile.
- `OnboardingContext` — loads `onboarding`/`onboarding_completed`/`preferred_name` from `profiles` on session, debounced-save on every change (same context API, all pages unchanged).
- `ProfilePage` — shows the real account email; logout calls `supabase.auth.signOut()`; Delete Account signs out and routes home (server rows remain until full cascade deletion is exposed in a later stage).

## 4. Remaining stages

**Stage 2 — Data persistence (same patterns as onboarding):** swap `RecordsContext`, `MedicationContext`, `RoutineContext` initial state for Supabase fetch + mutations (`upsert` for intakes/completions), keep all client-side calculation/grouping logic; delete the `mockRecords`/seed data.

**Stage 3 — ILMU AI via Edge Functions (keys server-side only):**
- `POST /functions/v1/ai-food-analysis` — vision model over uploaded images; store **structured nutrition only** in `health_records.nutrition` (no image retention).
- `ai-voice-extract` (audio → transcript → structured record), `ai-device-extract` (OCR → values), `ai-summary` (LLM over aggregated metrics for Insights).
- Edge Functions verify the user JWT, enforce `aiConsent`, hold AI provider keys as secrets; CORS restricted to the app origin. Client `foodAnalysis.ts` is the drop-in integration point (same response shape).
- Rate-limit AI invocations per user; cache summaries to stay within free-tier quotas.

**Security notes carried forward:** publishable key in the browser is by design (RLS is the security boundary); never `dangerouslySetInnerHTML` with AI output; add upload size/type checks client-side before sending to Edge Functions.
