# Sihatkah — fresh-account, preferred-name and nutrition synchronisation repair

This version is based on `hackathon.zip` → `hackathon/vitalens`, not the older nested `sihatkah.zip`.

## Installation

1. Back up the current ILMUcode project and import/replace its source with the files in this ZIP. Preserve the existing Supabase URL and publishable key in the environment (see `.env.example`). This archive deliberately does not include `.env`, `node_modules` or an old production build.
2. Install dependencies for the actual environment (`npm install`); run `npm run build` and `npm run dev`. If the Windows-origin lockfile prevents installation of platform-specific dependencies, regenerate it in the target environment after backing it up.
3. If not applied already, run `supabase/migrations/0009_free_sugar_target.sql` in the existing Supabase SQL Editor. It enables the existing `freeSugar` target key; no new personal records are inserted. Do not rerun unrelated seed imports or reset the database.
4. Deploy/update `supabase/functions/transcribe-record/index.ts` in the Supabase dashboard under the exact name `transcribe-record`. The frontend now actually records microphone audio and calls this function after consent. Keep JWT authentication and existing ILMU secrets. The function's inherited ILMU multimodal audio request still requires live verification against supported ILMU models; a provider error is displayed instead of simulated data. Other existing functions are unchanged by this repair.
5. Test a brand-new account: complete onboarding with a preferred name different from the registration name; confirm the greeting and profile use the preferred name; compare the onboarding energy reference with Home and Nutrition Preferences; log out and in again. Health/food diaries, medication, routines and measured health readings should start empty. A blank reading means not measured, not a numeric zero. Recorded intake starts at zero, while the onboarding reference can be nonzero. Test real voice recording with microphone permission, and verify the saved record in Supabase.
6. Existing accounts: real records (including any previously saved test/demo records) are preserved. If a 200 kcal target was explicitly stored as user-defined, use Nutrition Preferences → Recalculate Estimate and confirm resetting the custom energy target; professionally supplied targets are preserved. If preferred name was never persisted, edit it in Profile.

## Changes
- Preferred name hydration from onboarding JSON, then preferred_name, then registration metadata; await final profile and target writes before completing onboarding.
- Shared current-profile nutrition references. Obsolete automatic target values are recalculated rather than treated as permanent overrides. Custom/professional/disabled settings remain respected.
- Removed fixed voice transcript, fixed voice nutrients, fake dashboard health readings, demo medication and routine schedules, placeholder notification, and artificial zero-valued chart observations. Removed sample LCD numbers from scanner illustration. Shared reference catalogue and input placeholder examples are retained, since neither is a personal record.
- Voice uses microphone capture and the existing transcribe-record endpoint, with consent, error feedback, editable extracted record selection, and microphone cleanup on cancel/unmount. No nutrition is fabricated from voice. Multiple extracted items may be selected for individual review; the flow currently saves one reviewed item per submission. Live transcription remains unverified.
- User-scoped providers prevent state from one signed-in account being displayed in the next; data hydration resets personal lists. New medication/routine IDs persist rather than remaining temporary. Medication date/day filtering corrected.
- Missing chart days are null. Daily diary/dashboard recorded intake starts at zero for a day with no meal records; missing values for existing meals remain unknown. Shared energy target is displayed in Nutrition Preferences and onboarding. Free-sugar target label no longer crashes the preferences screen.
- Device scans remount each time, require confirmation, support explicit glucose unit selection; thermometer records are stored in the existing note category to remain compatible with the current database constraint. Glucose charts/reports convert mg/dL to mmol/L.

## Validation and limitations
- Frontend and node TypeScript checks passed using the available TypeScript 5.8.3 compiler.
- Pure calculation checks passed for current-profile energy, stale calculated target, profile changes, custom/professional settings, disabled settings, and incomplete profiles. Static checks confirmed known demo providers removed and real voice-service calls wired.
- Production bundling could not run in this Linux environment with the supplied Windows-native Rolldown dependencies. Install platform-appropriate dependencies in ILMUcode and rerun build.
- No live credentials were used, no database records were modified, and live authentication, voice, device scanning, food API calls and full end-to-end tests remain to be performed. Clinical rules need professional review. This is a targeted repair of the reported issues, not a guarantee that every feature is bug-free.
