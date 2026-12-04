import { useState } from 'react'
import {
  Candy,
  Check,
  Drumstick,
  Droplet,
  Leaf,
  Pencil,
  Stethoscope,
  Wheat,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import TextInput from '../../components/TextInput'
import {
  estimatedEnergy,
  generalReferences,
  useOnboarding,
} from '../../state/OnboardingContext'
import type { NutritionTarget, TargetSource } from '../../state/OnboardingContext'

const targetIcons: Record<string, LucideIcon> = {
  calories: Wheat,
  carbs: Wheat,
  sugar: Candy,
  sodium: Droplet,
  protein: Drumstick,
  fat: Droplet,
  satfat: Droplet,
  fibre: Leaf,
}

const sourceLabels: Record<TargetSource, string> = {
  'calculated-estimate': 'Calculated estimate',
  'general-reference': 'General reference (WHO / MOH)',
  'user-defined': 'Your target',
  professional: 'Doctor / dietitian',
  'not-configured': 'Not configured',
}

const conditionNotes: Record<string, string> = {
  diabetes:
    'Carbohydrates and sugar are prioritised for you. Pairing meals with your glucose readings shows patterns over time.',
  hypertension:
    'Sodium is prioritised for you. Keeping meals and blood pressure records together helps reveal patterns.',
  cholesterol:
    'Saturated fat and fibre are prioritised for you, alongside your cholesterol monitoring.',
}

export default function StepTargets() {
  const { profile, update } = useOnboarding()
  const [overrides, setOverrides] = useState<Record<string, { value: number | null; source: TargetSource }>>({})
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')

  const energy = estimatedEnergy(profile)
  const base = generalReferences(profile)
  const professionalKcal = profile.professionalKcal ? Number(profile.professionalKcal) : null

  function targetFor(t: NutritionTarget): NutritionTarget {
    const override = overrides[t.key]
    if (t.key === 'calories' && profile.targetMode === 'professional' && professionalKcal) {
      return { ...t, value: professionalKcal, source: 'professional' }
    }
    return override ? { ...t, ...override } : t
  }

  const targets = base.map(targetFor)
  const priorityKeys =
    profile.conditions.includes('diabetes')
      ? ['carbs', 'sugar']
      : profile.conditions.includes('hypertension')
        ? ['sodium']
        : profile.conditions.includes('cholesterol')
          ? ['satfat', 'fibre']
          : []

  function saveEdit(key: string) {
    const value = Number(editValue)
    setOverrides((prev) => ({
      ...prev,
      [key]: {
        value: editValue.trim() === '' ? null : Number.isFinite(value) ? value : null,
        source: editValue.trim() === '' ? 'not-configured' : 'user-defined',
      },
    }))
    setEditValue('')
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Target mode selection */}
      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">How would you like to set targets?</legend>
        <div className="flex flex-col gap-3">
          {(
            [
              ['estimated', 'Estimated energy needs', energy ? `≈ ${energy.tdee} kcal/day from your profile` : 'Complete Step 3 with adult details first'],
              ['professional', 'Professional-provided targets', 'Enter targets from your doctor or dietitian'],
              ['none', 'Track without targets', 'Monitor nutrition without limits — configure later in Profile'],
            ] as const
          ).map(([id, label, hint]) => (
            <button
              key={id}
              type="button"
              onClick={() => update({ targetMode: id })}
              aria-pressed={profile.targetMode === id}
              className={`w-full rounded-2xl border-2 px-4 py-3.5 text-left transition-colors min-h-16 ${
                profile.targetMode === id
                  ? 'border-ocean-600 bg-ocean-50'
                  : 'border-hairline bg-white'
              }`}
            >
              <span className="block text-base font-bold text-ink">{label}</span>
              <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {profile.targetMode === 'professional' && (
        <TextInput
          label="Daily energy target from your doctor or dietitian (kcal/day)"
          type="number"
          inputMode="numeric"
          placeholder="e.g. 1800"
          value={profile.professionalKcal}
          onChange={(e) => update({ professionalKcal: e.target.value })}
        />
      )}

      {profile.conditions.includes('cholesterol') && (
        <div className="rounded-card bg-peach-50 p-4">
          <TextInput
            label="LDL target from your doctor (mmol/L) — optional"
            type="number"
            inputMode="decimal"
            placeholder="e.g. 2.6"
            value={profile.professionalLdlTarget ?? ''}
            onChange={(e) => update({ professionalLdlTarget: e.target.value })}
          />
          <p className="mt-2 text-xs leading-snug text-ink-soft">
            Cholesterol treatment targets depend on your cardiovascular risk, so only enter a
            target your healthcare professional has set for you. Sihatkah uses it to track LDL
            against your goal — it never derives or recommends one.
          </p>
        </div>
      )}

      {/* Estimated energy card */}
      {energy && profile.targetMode !== 'none' && (
        <div className="rounded-card bg-peach-50 p-5 text-center">
          <p className="text-sm font-bold text-ink-soft">Estimated daily energy</p>
          <p className="mt-1 text-4xl font-extrabold text-ink">
            {profile.targetMode === 'professional' && professionalKcal
              ? professionalKcal
              : energy.tdee}
            <span className="text-lg font-bold text-ink-soft"> kcal/day</span>
          </p>
          <p className="mt-2 text-xs font-bold text-ink-soft">
            BMR {energy.bmr} kcal × activity multiplier. An estimate, not a prescribed target.
          </p>
        </div>
      )}

      {profile.targetMode === 'professional' && professionalKcal && (
        <p className="flex items-start gap-2 rounded-2xl bg-ocean-50 px-4 py-3 text-sm leading-relaxed text-ink">
          <Stethoscope size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          Your professional target takes priority over any calculated estimate.
        </p>
      )}

      {/* Condition prioritisation */}
      {profile.conditions.some((c) => conditionNotes[c]) && (
        <ul className="flex flex-col gap-2">
          {profile.conditions
            .filter((c) => conditionNotes[c])
            .map((c) => (
              <li key={c} className="rounded-2xl bg-ocean-50 px-4 py-3 text-sm leading-relaxed text-ink">
                {conditionNotes[c]}
              </li>
            ))}
        </ul>
      )}

      {/* Target cards */}
      <div className="grid grid-cols-2 gap-3">
        {targets.map((t) => {
          const Icon = targetIcons[t.key] ?? Wheat
          const isEditing = editingKey === t.key
          const prioritised = priorityKeys.includes(t.key)
          return (
            <div
              key={t.key}
              className={`rounded-card p-4 shadow-card ${prioritised ? 'bg-ocean-50 ring-2 ring-ocean-600' : 'bg-white'}`}
            >
              <span
                className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-peach-50 text-peach-600"
                aria-hidden="true"
              >
                <Icon size={22} strokeWidth={2} />
              </span>
              <p className="text-sm font-semibold text-ink-soft">{t.label}</p>
              {isEditing ? (
                <div className="mt-1">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={editValue}
                    aria-label={`Edit ${t.label} target`}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="min-h-11 w-full rounded-xl border-2 border-hairline px-2 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => saveEdit(t.key)}
                    className="mt-1.5 inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-ocean-600 text-sm font-bold text-white"
                  >
                    <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                    Confirm
                  </button>
                </div>
              ) : (
                <>
                  <p className="mt-0.5 text-xl font-extrabold text-ink">
                    {t.value === null ? 'Unavailable' : t.value}
                    {t.value !== null && <span className="text-xs font-bold text-ink-soft"> {t.unit}</span>}
                  </p>
                  <p className="mt-0.5 text-[11px] font-bold leading-tight text-ink-soft">
                    {sourceLabels[t.source]}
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
                    {t.value === null ? 'Set target' : 'Edit / disable'}
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>

      <p className="text-xs leading-relaxed text-ink-soft">
        General references are based on WHO guidance and the Malaysian Ministry of Health (RNI 2017
        / MKG 2021) for adults. Free-sugar guidance is intentionally not applied to estimated total
        sugar from food photos. No restrictions are assigned automatically based on a health
        condition — all targets are editable or can be disabled.
      </p>
    </div>
  )
}
