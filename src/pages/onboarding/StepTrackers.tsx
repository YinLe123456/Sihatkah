import { Sparkles } from 'lucide-react'
import SelectCard from '../../components/SelectCard'
import { conditionLabel, trackerOptions } from '../../data/healthOptions'
import { suggestedTrackers, useOnboarding } from '../../state/OnboardingContext'

export default function StepTrackers() {
  const { profile, toggleTracker, applyConditionSuggestions } = useOnboarding()

  const hasSuggestions = suggestedTrackers(profile.conditions).length > 0

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-peach-50 p-4">
        <p className="flex items-start gap-2 text-sm leading-relaxed text-ink">
          <Sparkles size={18} strokeWidth={2} className="mt-0.5 shrink-0 text-peach-600" aria-hidden="true" />
          <span>
            <strong>Food and nutrition</strong> is at the heart of Sihatkah — it is always available
            on your dashboard. Other selections set what appears first.
          </span>
        </p>
      </div>

      {hasSuggestions && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ocean-50 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Sparkles size={18} strokeWidth={2} className="shrink-0 text-ocean-600" aria-hidden="true" />
            Suggested from your health conditions
          </p>
          <button
            type="button"
            onClick={() => applyConditionSuggestions(profile.conditions)}
            className="shrink-0 rounded-xl bg-ocean-600 px-3 py-2 text-sm font-bold text-white transition-colors hover:bg-ocean-700"
          >
            Re-apply
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {trackerOptions.map(({ id, label, icon }) => (
          <SelectCard
            key={id}
            icon={icon}
            label={id === 'meals' ? `${label} ⭐` : label}
            description={
              id === 'meals' ? 'Record meals and see their nutrition (main feature)' : undefined
            }
            selected={profile.trackers.includes(id)}
            onToggle={() => toggleTracker(id)}
          />
        ))}
      </div>

      <p className="text-sm leading-relaxed text-ink-soft">
        These selections set your dashboard priorities only — every recording category stays
        accessible regardless of your choices. Selected conditions:{' '}
        {profile.conditions.length > 0
          ? profile.conditions.map(conditionLabel).join(', ')
          : 'none'}
      </p>
    </div>
  )
}
