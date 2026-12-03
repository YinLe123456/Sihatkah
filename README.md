<<<<<<< HEAD
<<<<<<< HEAD
# Sihatkah — Frontend-Only Snapshot

This repository branch (`main`) contains a **frontend-only snapshot** of the
Sihatkah health-tracking application. It includes the complete user interface
— all pages, components, navigation, illustrations, responsive layouts and
styling — packaged so it can run standalone in **demonstration mode**.

> **Note:** This is a demo snapshot. The full working application, including
> the Supabase backend, database services, Edge Functions and AI integration,
> is preserved separately on the `full-app` branch of this repository.

## What is included

- Every UI page: Welcome, Login, Register, Onboarding, Dashboard, Health
  Diary, Food Diary, Food Scan, Medication, Routine, Insights, Reports,
  Notifications, Profile and more.
- All shared components, bottom sheets, illustrations and responsive styling.
- A local (localStorage-backed) mock of the data layer, so records,
  medications, routines, onboarding and notifications all work in the browser
  without a server.

## What is intentionally excluded

- **Supabase backend integration** — authentication and database calls are
  replaced by a local in-browser mock (`src/lib/supabase.ts`).
- **AI API integration** — food photo analysis, device-screen analysis, voice
  transcription and AI-generated health summaries are server-side features in
  the full app. In this snapshot those flows are disabled and politely direct
  the user to manual entry. No AI provider keys exist anywhere in this branch.
- **Secrets and personal data** — no `.env` files, API keys or user data are
  committed. Everything entered in demo mode stays in your browser's
  localStorage and can be cleared by signing out / clearing site data.

## Running the demo

```bash
npm install
npm run dev
```

Then open the displayed local URL. On the login screen, any email and password
will sign you into the demo account — no real account is created.

To create a production build:

```bash
npm run build
```

No environment variables are required for the frontend-only snapshot.

## Full application

The complete implementation — Supabase schema migrations, Edge Functions
(analyse-food, analyse-device, transcribe-record, generate-health-summary),
the AI integration and deployment configuration — lives on the `full-app`
branch. It will be committed to `main` separately.
=======
# React + TypeScript + Vite
=======
# Sihatkah — Frontend-Only Snapshot
>>>>>>> 0795743 (Frontend snapshot: Sihatkah UI and responsive design)

This repository branch (`main`) contains a **frontend-only snapshot** of the
Sihatkah health-tracking application. It includes the complete user interface
— all pages, components, navigation, illustrations, responsive layouts and
styling — packaged so it can run standalone in **demonstration mode**.

> **Note:** This is a demo snapshot. The full working application, including
> the Supabase backend, database services, Edge Functions and AI integration,
> is preserved separately on the `full-app` branch of this repository.

## What is included

- Every UI page: Welcome, Login, Register, Onboarding, Dashboard, Health
  Diary, Food Diary, Food Scan, Medication, Routine, Insights, Reports,
  Notifications, Profile and more.
- All shared components, bottom sheets, illustrations and responsive styling.
- A local (localStorage-backed) mock of the data layer, so records,
  medications, routines, onboarding and notifications all work in the browser
  without a server.

## What is intentionally excluded

- **Supabase backend integration** — authentication and database calls are
  replaced by a local in-browser mock (`src/lib/supabase.ts`).
- **AI API integration** — food photo analysis, device-screen analysis, voice
  transcription and AI-generated health summaries are server-side features in
  the full app. In this snapshot those flows are disabled and politely direct
  the user to manual entry. No AI provider keys exist anywhere in this branch.
- **Secrets and personal data** — no `.env` files, API keys or user data are
  committed. Everything entered in demo mode stays in your browser's
  localStorage and can be cleared by signing out / clearing site data.

## Running the demo

```bash
npm install
npm run dev
```

<<<<<<< HEAD
See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
>>>>>>> 508d846 (Full application backup: Sihatkah frontend, Supabase backend and AI integration)
=======
Then open the displayed local URL. On the login screen, any email and password
will sign you into the demo account — no real account is created.

To create a production build:

```bash
npm run build
```

No environment variables are required for the frontend-only snapshot.

## Full application

The complete implementation — Supabase schema migrations, Edge Functions
(analyse-food, analyse-device, transcribe-record, generate-health-summary),
the AI integration and deployment configuration — lives on the `full-app`
branch. It will be committed to `main` separately.
>>>>>>> 0795743 (Frontend snapshot: Sihatkah UI and responsive design)
