import TextInput from '../../components/TextInput'
import { useOnboarding } from '../../state/OnboardingContext'

/** Step 1 — About You (name + language basics, previously spread across steps). */
export default function StepHealthProfile() {
  const { profile, update } = useOnboarding()

  return (
    <div className="flex flex-col gap-5">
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
    </div>
  )
}
