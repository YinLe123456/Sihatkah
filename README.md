# Sihatkah

Sihatkah is a personal health companion web app built with React, TypeScript,
Vite and Tailwind CSS. It helps users record, monitor and understand their
everyday health — meals and nutrition, blood glucose, blood pressure,
medication schedules, daily routines and more.

## Repository layout

| Branch / path | Contents |
|---|---|
| `main` · `src/` | Complete frontend: all UI pages, components, navigation, illustrations, responsive layouts and styling |
| `main` · `supabase/migrations/` | Supabase database schema migrations (tables, row-level security, storage buckets) and user-auth database hooks |
| `full-app` (branch) | Full working application: real Supabase client integration, Edge Functions and AI integration |

## User authentication

Authentication is handled with **Supabase Auth** (email + password):

- **UI** — `src/pages/LoginPage.tsx`, `RegisterPage.tsx`,
  `ForgotPasswordPage.tsx` and `ResetPasswordPage.tsx`.
- **Client state** — `src/state/AuthContext.tsx` implements sign-in,
  sign-up, sign-out, password reset via email link, password update, session
  persistence and account deletion, all through `supabase.auth`.
- **Database hooks** — `supabase/migrations/0002_full_schema.sql` creates the
  `handle_new_user()` trigger (`on_auth_user_created` on `auth.users`) that
  provisions a `public.profiles` row for every new user;
  `0003_backfill_profiles.sql` backfills profiles for users who registered
  before the schema existed.
- **Security** — every user-data table is protected by row-level security
  policies scoped to `auth.uid()`, and storage buckets are owner-only.
- **Configuration** — copy `.env.example` to `.env` and set
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key
  only; secret keys stay server-side in Supabase Edge Function secrets).

The `main` branch currently runs the UI against a local in-browser demo mode
(localStorage mock in `src/lib/supabase.ts`) so it works without a server.
To connect the real Supabase Auth backend, check out the `full-app` branch's
`src/lib/supabase.ts` and `src/state/AuthContext.tsx` (identical auth logic,
real client) and supply the environment variables above.

## Running locally

```bash
npm install
npm run dev
```

In demo mode, any email and password on the login screen signs you into a
local demo account — no real account is created.

```bash
npm run build
```

## Full application

The complete implementation — the real Supabase client integration, Edge
Functions (`analyse-food`, `analyse-device`, `transcribe-record`,
`generate-health-summary`) and AI integration — lives on the `full-app`
branch and will be merged into `main` incrementally.
