import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

export const CONDITION_IDS = ['diabetes', 'hypertension', 'cholesterol', 'other', 'wellness'] as const
export type ConditionId = (typeof CONDITION_IDS)[number]

export const TRACKER_IDS = [
  'glucose',
  'bloodPressure',
  'cholesterol',
  'medication',
  'meals',
  'sleep',
  'activity',
  'symptoms',
  'weight',
] as const
export type TrackerId = (typeof TRACKER_IDS)[number]

export type LanguageId = 'en' | 'zh' | 'ms'

export interface OnboardingProfile {
  conditions: ConditionId[]
  otherConditions: string
  trackers: TrackerId[]
  preferredName: string
  age: string
  language: LanguageId
  checkInTime: string
  goal: string
  clinicianTargets: string
  /* Nutrition-first additions */
  sex?: 'male' | 'female' | 'other'
  heightCm?: string
  weightKg?: string
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'very'
  energyEstimationOptIn?: boolean
  targetMode?: 'estimated' | 'professional' | 'none'
  professionalKcal?: string
  /** Optional LDL target (mmol/L) set by the user's healthcare professional.
   *  Cholesterol treatment targets depend on cardiovascular risk, so only a
   *  professional value is stored — Sihatkah never derives one. */
  professionalLdlTarget?: string
  recordingMethod?: 'voice' | 'manual' | 'ai'
  nutritionAlerts?: boolean
  mealReminders?: { breakfast: string; lunch: string; dinner: string }
  /** User-edited nutrient target overrides, keyed by nutrient key. */
  targetOverrides?: Record<string, { value: number | null; source: TargetSource }>
}

export const initialProfile: OnboardingProfile = {
  conditions: [],
  otherConditions: '',
  trackers: [],
  preferredName: '',
  age: '',
  language: 'en',
  checkInTime: '08:00',
  goal: '',
  clinicianTargets: '',
  sex: undefined,
  heightCm: '',
  weightKg: '',
  activityLevel: undefined,
  energyEstimationOptIn: false,
  targetMode: 'none',
  professionalKcal: '',
  professionalLdlTarget: '',
  recordingMethod: 'voice',
  nutritionAlerts: true,
  mealReminders: { breakfast: '07:30', lunch: '12:30', dinner: '19:00' },
  targetOverrides: {},
}

/**
 * Trackers implied by a selected condition. Only diabetes and hypertension have
 * dedicated monitoring features in this prototype; everything else maps to
 * general trackers only.
 */
export function suggestedTrackers(conditions: ConditionId[]): TrackerId[] {
  const suggested = new Set<TrackerId>()
  if (conditions.includes('diabetes')) suggested.add('glucose')
  if (conditions.includes('hypertension')) suggested.add('bloodPressure')
  if (conditions.includes('cholesterol')) suggested.add('cholesterol')
  if (conditions.length > 0) {
    suggested.add('medication')
    suggested.add('symptoms')
  }
  // Food & nutrition is the core feature — always suggest it.
  suggested.add('meals')
  return [...suggested]
}

/* ---------------- Nutrition target helpers ---------------- */

export type TargetSource =
  | 'calculated-estimate'
  | 'general-reference'
  | 'user-defined'
  | 'professional'
  | 'not-configured'

export interface NutritionTarget {
  key: string
  label: string
  unit: string
  value: number | null
  source: TargetSource
}

const ACTIVITY_MULTIPLIERS: Record<NonNullable<OnboardingProfile['activityLevel']>, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
}

/**
 * Estimated energy requirements (Mifflin–St Jeor). Returns null when the user
 * is not an eligible adult or provided incomplete data. This is an estimate
 * only — never a prescribed dietary target.
 */
export function estimatedEnergy(
  profile: Pick<OnboardingProfile, 'age' | 'sex' | 'heightCm' | 'weightKg' | 'activityLevel'>,
): { bmr: number; tdee: number } | null {
  const age = Number(profile.age)
  const height = Number(profile.heightCm)
  const weight = Number(profile.weightKg)
  if (!profile.activityLevel || !(profile.activityLevel in ACTIVITY_MULTIPLIERS)) return null
  if (!Number.isFinite(age) || !Number.isFinite(height) || !Number.isFinite(weight)) return null
  if (age < 18 || age > 100) return null // Adults only; specialised needs excluded.
  if (height <= 40 || height > 250 || weight <= 20 || weight > 400) return null
  if (profile.sex !== 'male' && profile.sex !== 'female') return null
  const bmr =
    profile.sex === 'male'
      ? 10 * weight + 6.25 * height - 5 * age + 5
      : 10 * weight + 6.25 * height - 5 * age - 161
  const tdee = bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel]
  // Sanity guard: adult maintenance energy outside 1000-5000 kcal means the
  // inputs are wrong or units mismatched — return null instead of displaying
  // a nonsense target (fixes the historical 200 kcal display).
  if (!Number.isFinite(tdee) || tdee < 1000 || tdee > 5000) return null
  return { bmr: Math.round(bmr), tdee: Math.round(tdee) }
}

/**
 * General nutritional references for adults, based on WHO guidance and the
 * Malaysian Ministry of Health (RNI 2017 / MKG 2021) general references.
 * These are general adult references — never personalised prescriptions.
 */
export function generalReferences(profile: OnboardingProfile): NutritionTarget[] {
  const energy = estimatedEnergy(profile)
  const kcal = energy?.tdee ?? null
  return [
    {
      key: 'calories',
      label: 'Calories',
      unit: 'kcal/day',
      value: kcal,
      source: kcal ? 'calculated-estimate' : 'not-configured',
    },
    {
      key: 'carbs',
      label: 'Carbohydrates',
      unit: 'g/day',
      // WHO: 45–65% of energy; shown as the midpoint estimate only.
      value: kcal ? Math.round((kcal * 0.55) / 4) : null,
      source: kcal ? 'calculated-estimate' : 'not-configured',
    },
    {
      key: 'sugar',
      label: 'Total sugar',
      unit: 'g/day',
      // WHO free-sugar guidance (<10% energy) is NOT applied to estimated
      // total sugar from food photos — kept unconfigured by default.
      value: null,
      source: 'not-configured',
    },
    {
      key: 'sodium',
      label: 'Sodium',
      unit: 'mg/day',
      // WHO adult reference: <2000 mg sodium (<5 g salt) per day.
      value: 2000,
      source: 'general-reference',
    },
    {
      key: 'protein',
      label: 'Protein',
      unit: 'g/day',
      // Malaysian RNI 2017: ~0.66 g/kg body weight for adults.
      value: Number(profile.weightKg) > 0 ? Math.round(Number(profile.weightKg) * 0.66) : null,
      source: Number(profile.weightKg) > 0 ? 'general-reference' : 'not-configured',
    },
    {
      key: 'fat',
      label: 'Total fat',
      unit: 'g/day',
      // WHO: 20–35% of energy; midpoint shown as general reference.
      value: kcal ? Math.round((kcal * 0.275) / 9) : null,
      source: kcal ? 'calculated-estimate' : 'not-configured',
    },
    {
      key: 'satfat',
      label: 'Saturated fat',
      unit: 'g/day',
      // WHO/MOH: <10% of energy.
      value: kcal ? Math.round((kcal * 0.1) / 9) : null,
      source: kcal ? 'calculated-estimate' : 'not-configured',
    },
    {
      key: 'freeSugar',
      label: 'Free sugar',
      unit: 'g/day',
      // WHO guideline: <10% of energy from free sugars (stronger
      // recommendation: <5%). Free sugar = added sugars + sugars in honey,
      // syrups and fruit juices — distinct from total sugar.
      value: kcal ? Math.round((kcal * 0.1) / 4) : null,
      source: kcal ? 'general-reference' : 'not-configured',
    },
    {
      key: 'fibre',
      label: 'Fibre',
      unit: 'g/day',
      // WHO/MOH: ≥25 g per day for adults.
      value: 25,
      source: 'general-reference',
    },
  ]
}

export function resolveNutritionTargets(profile: OnboardingProfile): NutritionTarget[] {
  return generalReferences(profile).map(t => {
    const override = profile.targetOverrides?.[t.key]
    if (override && ['user-defined','professional','not-configured'].includes(override.source)) return { ...t, ...override }
    if (t.key === 'calories' && profile.targetMode === 'professional' && Number(profile.professionalKcal) > 0) return { ...t, value: Number(profile.professionalKcal), source: 'professional' as const }
    return t
  })
}

interface OnboardingState {
  profile: OnboardingProfile
  update: (patch: Partial<OnboardingProfile>) => void
  toggleCondition: (id: ConditionId) => void
  toggleTracker: (id: TrackerId) => void
  applyConditionSuggestions: (conditions: ConditionId[]) => void
  registeredName: string
  setRegisteredName: (name: string) => void
  completed: boolean
  complete: () => Promise<void>
  targets: NutritionTarget[]
  targetsLoading: boolean
  profileLoading: boolean
}

const OnboardingContext = createContext<OnboardingState | null>(null)

type ProfileRow = {
  onboarding: Partial<OnboardingProfile> | null
  onboarding_completed: boolean | null
  preferred_name: string | null
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [profile, setProfile] = useState<OnboardingProfile>(initialProfile)
  const [completed, setCompleted] = useState(false)
  const [registeredName, setRegisteredName] = useState('')
  const saveTimer = useRef<number | null>(null)
  const [storedTargets, setStoredTargets] = useState<Record<string, NutritionTarget>>({})
  const [loadedUser, setLoadedUser] = useState<string | undefined>()
  const [targetsLoaded, setTargetsLoaded] = useState(false)

  const userId = user?.id

  /* Hydrate both profile and targets before any write. Never overwrite a
     saved target with an initial/default profile while login is loading. */
  useEffect(() => {
    setLoadedUser(undefined)
    setTargetsLoaded(false)
    setStoredTargets({})
    setProfile(initialProfile)
    setCompleted(false)
    setRegisteredName('')
    if (!userId) return
    let cancelled = false
    void Promise.all([
      supabase.from('profiles').select('onboarding, onboarding_completed, preferred_name').eq('id', userId).maybeSingle(),
      supabase.from('nutrition_targets').select('nutrient_key,value,unit,source,enabled').eq('user_id', userId),
    ]).then(([profileResult, targetResult]) => {
      if (cancelled) return
      if (profileResult.error) { console.error('[onboarding] profile load failed:', profileResult.error.message); return }
      const data = profileResult.data as ProfileRow | null
      const hydrated = { ...initialProfile, ...(data?.onboarding ?? {}) }
      hydrated.preferredName = hydrated.preferredName?.trim() || data?.preferred_name?.trim() || String(user?.user_metadata?.full_name ?? "").trim()
      const rows: Record<string, NutritionTarget> = {}
      if (targetResult.error) console.error('[onboarding] target load failed:', targetResult.error.message)
      else for (const row of targetResult.data ?? []) {
        const meta = generalReferences(hydrated).find(t => t.key === row.nutrient_key)
        if (!meta) continue
        let value = row.enabled && row.value != null ? Number(row.value) : null
        // Implausible system-generated values (e.g. calories=200) are treated
        // as corrupted and regenerated from the profile. Custom ('user-defined')
        // and professional targets are always preserved as-is.
        if (value !== null && row.source === 'calculated-estimate') {
          const implausible =
            (row.nutrient_key === 'calories' && (value < 1000 || value > 5000)) ||
            (row.nutrient_key !== 'calories' && row.nutrient_key !== 'sodium' && value > 150) ||
            (row.nutrient_key === 'sodium' && value > 6000)
          if (implausible || meta.value === null) value = meta.value
        }
        rows[row.nutrient_key] = { ...meta, unit: row.unit, value: row.enabled && value != null ? value : null, source: row.enabled && value != null && value !== null ? row.source as TargetSource : 'not-configured' }
      }
      // Keep older accounts' saved targets even if targetMode was left 'none'.
      if (data?.onboarding_completed && hydrated.targetMode === 'none' && rows.calories?.value != null) hydrated.targetMode = 'estimated'
      // Only explicit custom/professional and disabled settings are overrides.
      // Automatically generated values are recalculated from the saved profile.
      const overrides: NonNullable<OnboardingProfile['targetOverrides']> = {}
      for (const row of Object.values(rows)) {
        if (['user-defined','professional','not-configured'].includes(row.source)) overrides[row.key] = { value: row.value, source: row.source }
      }
      for (const [k,v] of Object.entries(hydrated.targetOverrides ?? {})) {
        if (!rows[k] && ['user-defined','professional','not-configured'].includes(v.source)) overrides[k] = v
      }
      hydrated.targetOverrides = overrides
      setProfile(hydrated)
      setStoredTargets(rows)
      setCompleted(Boolean(data?.onboarding_completed))
      if (data?.preferred_name) setRegisteredName(data.preferred_name)
      setTargetsLoaded(!targetResult.error)
      setLoadedUser(userId)
    })
    return () => { cancelled = true }
  }, [userId])

  const targets = useMemo(() => resolveNutritionTargets(profile), [profile])

  useEffect(() => {
    if (!userId || loadedUser !== userId || !completed || !targetsLoaded) return
    const persist = async () => {
      const { error } = await supabase.from('profiles').upsert({ id:userId, email:user?.email ?? '', onboarding:profile, onboarding_completed:completed, preferred_name:profile.preferredName || registeredName })
      if (error) { console.error('[onboarding] profile save failed:', error.message); return }
      if (!completed || !targetsLoaded) return
      const changed = targets.filter(t => {
        const old = storedTargets[t.key]
        return !old ? t.value !== null || Boolean(profile.targetOverrides?.[t.key]) : old.value !== t.value || old.source !== t.source || old.unit !== t.unit
      })
      if (changed.length) {
        const rows = changed.map(t => ({user_id:userId,nutrient_key:t.key,value:t.value,unit:t.unit,source:t.source,enabled:t.value !== null}))
        const { error: targetError } = await supabase.from('nutrition_targets').upsert(rows,{onConflict:'user_id,nutrient_key'})
        if (targetError) console.error('[onboarding] target save failed:', targetError.message)
        // Keep the latest saved values so a later edit can be reversed safely.
        else if (loadedUser === userId) { setStoredTargets(prev=>({...prev,...Object.fromEntries(changed.map(t=>[t.key,t]))})) }
      }
    }
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { void persist() }, 600)
    return () => { if (saveTimer.current !== null) window.clearTimeout(saveTimer.current) }
  }, [profile, completed, userId, loadedUser, targetsLoaded, targets, storedTargets, registeredName, user?.email])

  const value = useMemo<OnboardingState>(
    () => ({
      profile,
      targets: loadedUser === userId ? targets : [],
      targetsLoading: !!userId && (loadedUser !== userId || !targetsLoaded),
      profileLoading: !!userId && loadedUser !== userId,
      completed,
      registeredName,
      setRegisteredName,
      update: (patch) => setProfile((prev) => ({ ...prev, ...patch })),
      toggleCondition: (id) =>
        setProfile((prev) => {
          const conditions = prev.conditions.includes(id)
            ? prev.conditions.filter((c) => c !== id)
            : [...prev.conditions, id]
          // Trackers suggested by conditions are preselected automatically but
          // stay user-editable: only additions are auto-applied, never removals.
          const suggested = suggestedTrackers(conditions)
          const trackers = [...prev.trackers]
          for (const t of suggested) if (!trackers.includes(t)) trackers.push(t)
          return { ...prev, conditions, trackers }
        }),
      toggleTracker: (id) =>
        setProfile((prev) => ({
          ...prev,
          trackers: prev.trackers.includes(id)
            ? prev.trackers.filter((t) => t !== id)
            : [...prev.trackers, id],
        })),
      applyConditionSuggestions: (conditions) =>
        setProfile((prev) => ({ ...prev, trackers: suggestedTrackers(conditions) })),
      complete: async () => {
        if (!userId || loadedUser !== userId || !targetsLoaded) throw new Error('Your profile is still loading. Please retry.')
        if (saveTimer.current !== null) window.clearTimeout(saveTimer.current)
        const next = { ...profile, preferredName: profile.preferredName.trim() || registeredName, targetMode: profile.targetMode === 'none' ? 'estimated' as const : profile.targetMode }
        const rows = targets.filter(t => t.value !== null || Boolean(next.targetOverrides?.[t.key])).map(t => ({user_id:userId,nutrient_key:t.key,value:t.value,unit:t.unit,source:t.source,enabled:t.value !== null}))
        if (rows.length) {
          const {error} = await supabase.from('nutrition_targets').upsert(rows,{onConflict:'user_id,nutrient_key'})
          if (error) throw new Error(error.message)
        }
        const {error} = await supabase.from('profiles').upsert({id:userId,email:user?.email ?? '',onboarding:next,onboarding_completed:true,preferred_name:next.preferredName})
        if (error) throw new Error(error.message)
        setProfile(next)
        setStoredTargets(Object.fromEntries(targets.map(t=>[t.key,t])))
        setCompleted(true)

      },
    }),
    [profile, completed, userId, user, registeredName, targets, loadedUser, targetsLoaded],
  )

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
}

export function useOnboarding(): OnboardingState {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('useOnboarding must be used inside OnboardingProvider')
  return ctx
}
