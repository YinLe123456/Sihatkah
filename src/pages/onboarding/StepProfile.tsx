import { useState } from 'react'
import TextInput from '../../components/TextInput'
import { useOnboarding } from '../../state/OnboardingContext'

const activityLevels = [
  { id: 'sedentary', label: 'Mostly sitting', description: 'Little physical activity' },
  { id: 'light', label: 'Lightly active', description: 'Light daily movement' },
  { id: 'moderate', label: 'Moderately active', description: 'Regular physical activity' },
  { id: 'very', label: 'Very active', description: 'Frequent or physically demanding activity' },
] as const

export default function StepProfile() {
  const { profile, update } = useOnboarding()
  const [skipped, setSkipped] = useState(false)

  const ageNum = Number(profile.age)
  const ageInvalid = profile.age !== '' && (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120)
  const heightInvalid = profile.heightCm !== '' && (Number(profile.heightCm) <= 40 || Number(profile.heightCm) > 250)
  const weightInvalid = profile.weightKg !== '' && (Number(profile.weightKg) <= 20 || Number(profile.weightKg) > 400)
  const adult = Number.isFinite(ageNum) && ageNum >= 18

  if (skipped) {
    return (
      <div className="rounded-card bg-white p-5 text-center shadow-card">
        <p className="text-base leading-relaxed text-ink-soft">
          No problem — energy estimation is optional and these details are never required for
          general health tracking. You can add them anytime from your Profile.
        </p>
        <button
          type="button"
          onClick={() => setSkipped(false)}
          className="mt-4 min-h-12 text-base font-bold text-ocean-600 underline-offset-4 hover:underline"
        >
          Add details anyway
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="rounded-2xl bg-peach-50 px-4 py-3 text-sm leading-relaxed text-ink">
        These details are used only to estimate your daily energy needs. They are optional — you
        can skip this and still use every Sihatkah feature.
      </p>

      <TextInput
        label="Preferred name"
        placeholder="What should we call you?"
        autoComplete="nickname"
        value={profile.preferredName}
        onChange={(e) => update({ preferredName: e.target.value })}
      />

      <TextInput
        label="Age"
        type="number"
        inputMode="numeric"
        min={1}
        max={120}
        placeholder="Years"
        value={profile.age}
        error={ageInvalid ? 'Please enter an age between 1 and 120.' : undefined}
        onChange={(e) => update({ age: e.target.value })}
      />

      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">Sex</legend>
        <p className="mb-2 text-xs font-bold text-ink-soft">
          Used only for the standard energy estimation formula.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(['female', 'male', 'other'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => update({ sex: s })}
              aria-pressed={profile.sex === s}
              className={`min-h-12 rounded-2xl border-2 px-2 text-sm font-bold capitalize transition-colors ${
                profile.sex === s
                  ? 'border-ocean-600 bg-ocean-600 text-white'
                  : 'border-hairline bg-white text-ink'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <TextInput
          label="Height (cm)"
          type="number"
          inputMode="numeric"
          placeholder="e.g. 165"
          value={profile.heightCm}
          error={heightInvalid ? 'Please enter a height between 40 and 250 cm.' : undefined}
          onChange={(e) => update({ heightCm: e.target.value })}
        />
        <TextInput
          label="Weight (kg)"
          type="number"
          inputMode="decimal"
          placeholder="e.g. 68"
          value={profile.weightKg}
          error={weightInvalid ? 'Please enter a weight between 20 and 400 kg.' : undefined}
          onChange={(e) => update({ weightKg: e.target.value })}
        />
      </div>

      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">
          Daily physical activity level
        </legend>
        <div className="flex flex-col gap-3">
          {activityLevels.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => update({ activityLevel: a.id })}
              aria-pressed={profile.activityLevel === a.id}
              className={`w-full rounded-2xl border-2 px-4 py-3.5 text-left transition-colors min-h-16 ${
                profile.activityLevel === a.id
                  ? 'border-ocean-600 bg-ocean-50'
                  : 'border-hairline bg-white hover:border-ocean-100'
              }`}
            >
              <span className="block text-base font-bold text-ink">{a.label}</span>
              <span className="mt-0.5 block text-sm text-ink-soft">{a.description}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {!adult && profile.age !== '' && (
        <p className="rounded-2xl bg-ocean-50 px-4 py-3 text-sm leading-relaxed text-ink">
          Energy estimation is only applied to adults (18+). For children, pregnancy, breastfeeding
          or other special nutritional needs, please consult a healthcare professional — Sihatkah
          will not calculate an estimate for you.
        </p>
      )}

      <button
        type="button"
        onClick={() => setSkipped(true)}
        className="min-h-12 text-center text-base font-bold text-ocean-600 underline-offset-4 hover:underline"
      >
        Skip energy estimation
      </button>
    </div>
  )
}
