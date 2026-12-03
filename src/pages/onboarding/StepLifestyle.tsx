import { Activity } from 'lucide-react'
import SelectCard from '../../components/SelectCard'
import TextInput from '../../components/TextInput'
import { conditionOptions } from '../../data/healthOptions'
import { useOnboarding } from '../../state/OnboardingContext'

/** Step 4 — Lifestyle: conditions, trackers and everyday routine preferences. */
export default function StepLifestyle() {
  const { profile, toggleCondition, toggleTracker, update, applyConditionSuggestions } =
    useOnboarding()

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">
          Any health conditions to prioritise?
        </legend>
        <p className="mb-2 text-xs font-bold text-ink-soft">
          These only set what information is prioritised — every feature stays available.
        </p>
        <div className="flex flex-col gap-3">
          {conditionOptions.map(({ id, label, description, icon }) => (
            <SelectCard
              key={id}
              icon={icon}
              label={label}
              description={description}
              selected={profile.conditions.includes(id)}
              onToggle={() => toggleCondition(id)}
            />
          ))}
        </div>
        {profile.conditions.includes('other') && (
          <div className="mt-3">
            <TextInput
              label="Other conditions (optional)"
              placeholder="e.g. asthma, arthritis"
              value={profile.otherConditions}
              onChange={(e) => update({ otherConditions: e.target.value })}
            />
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">
          What would you like to monitor?
        </legend>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ocean-50 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Activity size={16} strokeWidth={2.2} className="shrink-0 text-ocean-600" aria-hidden="true" />
            Suggested from your conditions
          </p>
          <button
            type="button"
            onClick={() => applyConditionSuggestions(profile.conditions)}
            className="shrink-0 rounded-xl bg-ocean-600 px-3 py-2 text-sm font-bold text-white"
          >
            Re-apply
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(
            [
              ['glucose', 'Blood glucose'],
              ['bloodPressure', 'Blood pressure'],
              ['medication', 'Medication'],
              ['meals', 'Food & nutrition ⭐'],
              ['weight', 'Weight'],
              ['sleep', 'Sleep'],
              ['activity', 'Activity'],
              ['symptoms', 'Symptoms'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => toggleTracker(id)}
              aria-pressed={profile.trackers.includes(id)}
              className={`min-h-12 rounded-2xl border-2 px-2 text-sm font-bold transition-colors ${
                profile.trackers.includes(id)
                  ? 'border-ocean-600 bg-ocean-50 text-ocean-600'
                  : 'border-hairline bg-white text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">Daily check-in time</legend>
        <input
          type="time"
          aria-label="Daily check-in time"
          value={profile.checkInTime}
          onChange={(e) => update({ checkInTime: e.target.value })}
          className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
        />
      </fieldset>
    </div>
  )
}
