import { useState } from 'react'
import {
  Candy,
  Check,
  ChevronLeft,
  Droplet,
  Drumstick,
  Flame,
  Leaf,
  Pencil,
  Wheat,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import {
  estimatedEnergy,
  generalReferences,
  useOnboarding,
} from '../state/OnboardingContext'
import type { NutritionTarget, TargetSource } from '../state/OnboardingContext'

const targetIcons: Record<string, LucideIcon> = {
  calories: Flame,
  carbs: Wheat,
  sugar: Candy,
  sodium: Droplet,
  protein: Drumstick,
  fat: Droplet,
  satfat: Droplet,
  fibre: Leaf,
  freeSugar: Candy,
}

const sourceLabels: Record<TargetSource, string> = {
  'calculated-estimate': 'Calculated estimate',
  'general-reference': 'General reference (WHO / MOH)',
  'user-defined': 'Your target',
  professional: 'Doctor / dietitian',
  'not-configured': 'Not configured',
}

/** Which nutrients are minimum goals vs upper limits (for labelling only). */
const limitTypes: Record<string, { kind: string; direction: 'upper' | 'lower' | 'none' }> = {
  calories: { kind: 'Energy guide', direction: 'none' },
  carbs: { kind: 'Energy share guide', direction: 'none' },
  sugar: { kind: 'Total sugar (distinct from free sugar)', direction: 'upper' },
  sodium: { kind: 'Upper limit', direction: 'upper' },
  protein: { kind: 'Minimum goal', direction: 'lower' },
  fat: { kind: 'Energy share guide', direction: 'none' },
  satfat: { kind: 'Upper limit', direction: 'upper' },
  fibre: { kind: 'Minimum goal', direction: 'lower' },
  freeSugar: {kind: 'Free sugar upper reference', direction: 'upper'},
}

export default function NutritionPreferencesPage() {
  const { profile, update, targets } = useOnboarding()
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [saved, setSaved] = useState(false)
  const [nutritionAlerts, setNutritionAlerts] = useState(profile.nutritionAlerts ?? true)

  const energy = estimatedEnergy(profile)
  const activeEnergy = targets.find(t=>t.key==='calories')
  const professionalKcal = activeEnergy?.source === 'professional' ? activeEnergy.value : null

  const base = generalReferences(profile)

  function saveOverride(key: string) {
    const overrides: Record<string, { value: number | null; source: TargetSource }> = {
      ...(profile.targetOverrides ?? {}),
    }
    if (editValue.trim() === '') {
      overrides[key] = { value: null, source: 'not-configured' }
    } else {
      const num = Number(editValue)
      overrides[key] = {
        value: Number.isFinite(num) && num > 0 ? num : null,
        source: Number.isFinite(num) && num > 0 ? 'user-defined' : 'not-configured',
      }
    }
    update({ targetOverrides: overrides })
    setEditingKey(null)
    setEditValue('')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  function toggleEnabled(t: NutritionTarget) {
    const overrides: Record<string, { value: number | null; source: TargetSource }> = {
      ...(profile.targetOverrides ?? {}),
    }
    if (t.source === 'not-configured') {
      // Re-enable with the last known/general value.
      const original = base.find((b) => b.key === t.key)
      overrides[t.key] = {
        value: original?.value ?? null,
        source: original?.value ? original.source : 'user-defined',
      }
    } else {
      overrides[t.key] = { value: null, source: 'not-configured' }
    }
    update({ targetOverrides: overrides })
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  function recalculateEstimate() {
    // Recomputes the calculated estimate from the health profile. Preserves professional targets and asks before resetting a custom energy target.
    if (profile.targetMode !== 'professional') {
      const overrides = {...profile.targetOverrides}
      if (overrides.calories?.source !== 'professional') delete overrides.calories
      if (window.confirm('Use the calculated energy estimate instead of any custom energy target? Other custom targets will stay unchanged.')) update({ targetMode:'estimated', targetOverrides:overrides })
    }
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <Link
            to="/dashboard"
            aria-label="Back to Home"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Logo size="sm" showWordmark={false} />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">Nutrition Preferences</h1>
          <p className="mt-1 text-sm text-ink-soft">Your personal nutrition targets.</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Estimated energy card */}
        <section aria-label="Estimated daily energy">
          <div className="rounded-card bg-peach-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <h2 className="text-lg font-extrabold text-ink">Estimated daily energy</h2>
                <p className="mt-1 text-3xl font-extrabold text-ink">
                  {activeEnergy?.value?.toLocaleString() ?? '—'}
                  <span className="text-base font-bold text-ink-soft"> kcal/day</span>
                </p>
                <p className="mt-1 text-xs font-bold text-ink-soft">
                  {professionalKcal
                    ? 'Provided by your doctor or dietitian — takes priority.'
                    : activeEnergy?.source === 'user-defined' ? 'Your configured energy target.' : activeEnergy?.value != null && energy
                      ? `Mifflin–St Jeor estimate · BMR ${energy.bmr} kcal. An estimate, not a prescribed target.`
                      : 'Complete your health profile to calculate an estimate.'}
                </p>
              </div>
              <Flame size={40} strokeWidth={1.8} className="shrink-0 text-peach-600" aria-hidden="true" />
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <Link
                to="/onboarding"
                className="flex min-h-11 items-center justify-center rounded-xl bg-white text-sm font-bold text-ocean-600"
              >
                Update Health Profile
              </Link>
              <button
                type="button"
                onClick={recalculateEstimate}
                className="flex min-h-11 items-center justify-center rounded-xl bg-ocean-600 text-sm font-bold text-white"
              >
                Recalculate Estimate
              </button>
            </div>
          </div>
        </section>

        {saved && (
          <div role="status" className="rounded-card bg-ocean-50 px-4 py-3 text-sm font-bold text-ocean-600">
            ✓ Preferences saved — Home, Food Diary, Smart Food Scan and Insights now use them.
          </div>
        )}

        {/* Target cards */}
        <section aria-label="Nutrient targets">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Nutrient targets</h2>
          <div className="flex flex-col gap-3">
            {targets.map((t) => {
              const Icon = targetIcons[t.key] ?? Flame
              const isEditing = editingKey === t.key
              const limit = limitTypes[t.key] ?? {kind: "Reference",direction:"none"}
              const enabled = t.source !== 'not-configured'
              return (
                <div
                  key={t.key}
                  className={`rounded-card p-4 shadow-card ${enabled ? 'bg-white' : 'bg-white/70'}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${enabled ? 'bg-peach-50 text-peach-600' : 'bg-hairline text-ink-soft'}`}
                      aria-hidden="true"
                    >
                      <Icon size={20} strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-ink">{t.label}</p>
                          <p className="text-[11px] font-bold text-ink-soft">{limit.kind}</p>
                        </div>
                        <label className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-ink-soft">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => toggleEnabled(t)}
                            aria-label={`${enabled ? 'Disable' : 'Enable'} ${t.label} target`}
                            className="h-5 w-5 accent-ocean-600"
                          />
                          {enabled ? 'On' : 'Off'}
                        </label>
                      </div>
                      {isEditing ? (
                        <div className="mt-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            value={editValue}
                            aria-label={`Edit ${t.label} target`}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="min-h-11 w-full rounded-xl border-2 border-hairline px-3 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveOverride(t.key)}
                            className="mt-1.5 inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-ocean-600 text-sm font-bold text-white"
                          >
                            <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                            Save Target
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="mt-1 text-xl font-extrabold text-ink">
                            {t.value === null ? 'Not configured' : t.value.toLocaleString()}
                            {t.value !== null && (
                              <span className="text-xs font-bold text-ink-soft"> {t.unit}</span>
                            )}
                          </p>
                          <p className="text-[11px] font-bold leading-tight text-ink-soft">
                            {sourceLabels[t.source]}
                            {limit.direction === 'upper' && ' · upper limit'}
                            {limit.direction === 'lower' && ' · minimum goal'}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKey(t.key)
                              setEditValue(t.value === null ? '' : String(t.value))
                            }}
                            className="mt-1.5 inline-flex min-h-9 items-center gap-1 text-xs font-bold text-ocean-600"
                          >
                            <Pencil size={13} strokeWidth={2.2} aria-hidden="true" />
                            {t.value === null ? 'Set target' : 'Edit'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Notifications */}
        <section aria-label="Nutrition notification preferences">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Notifications</h2>
          <div className="rounded-card bg-white p-4 shadow-card">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-ink">
                Nutrition awareness notifications
                <span className="mt-0.5 block text-xs font-bold text-ink-soft">
                  Alerts when intake approaches your targets
                </span>
              </span>
              <input
                type="checkbox"
                checked={nutritionAlerts}
                onChange={(e) => {
                  setNutritionAlerts(e.target.checked)
                  update({ nutritionAlerts: e.target.checked })
                }}
                className="h-7 w-7 accent-ocean-600"
              />
            </label>
          </div>
        </section>

        <p className="text-xs leading-relaxed text-ink-soft">
          General references are based on WHO guidance and Malaysian Ministry of Health (RNI 2017 /
          MKG 2021) for adults. Total sugar is distinct from free sugar — free-sugar guidance is not
          applied to estimated total sugar from food photos. No restrictive targets are prescribed
          based on health conditions; professional-provided targets are never overwritten by
          recalculation.
        </p>
      </main>
    </div>
  )
}
