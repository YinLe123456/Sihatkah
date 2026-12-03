import TextInput from '../../components/TextInput'
import { useOnboarding } from '../../state/OnboardingContext'

const activityLevels = [
  { id: 'sedentary', label: 'Mostly sitting', description: 'Little physical activity' },
  { id: 'light', label: 'Lightly active', description: 'Light daily movement' },
  { id: 'moderate', label: 'Moderately active', description: 'Regular physical activity' },
  { id: 'very', label: 'Very active', description: 'Frequent or physically demanding activity' },
] as const

/** Step 2 — Body Measurements (height, weight, activity level; all optional). */
export default function StepBodyMeasurements() {
  const { profile, update } = useOnboarding()

  const heightInvalid =
    profile.heightCm !== '' && (Number(profile.heightCm) <= 40 || Number(profile.heightCm) > 250)
  const weightInvalid =
    profile.weightKg !== '' && (Number(profile.weightKg) <= 20 || Number(profile.weightKg) > 400)

  return (
    <div className="flex flex-col gap-5">
      <p className="rounded-2xl bg-peach-50 px-4 py-3 text-sm leading-relaxed text-ink">
        These details are optional — they only power your energy estimate, and you can skip them
        entirely.
      </p>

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
    </div>
  )
}
