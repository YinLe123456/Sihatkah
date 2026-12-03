import { Activity } from 'lucide-react'
import SelectCard from '../../components/SelectCard'
import TextInput from '../../components/TextInput'
import { conditionOptions } from '../../data/healthOptions'
import { useOnboarding } from '../../state/OnboardingContext'

const conditionPriorities: Record<string, string> = {
  diabetes: 'Carbohydrate and sugar awareness, plus blood glucose monitoring',
  hypertension: 'Sodium awareness, plus blood pressure monitoring',
  cholesterol: 'Saturated fat, fibre and related nutrition information',
  wellness: 'General nutrition information',
}

export default function StepConditions() {
  const { profile, toggleCondition, update } = useOnboarding()

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-2xl bg-peach-50 px-4 py-3 text-sm leading-relaxed text-ink">
        Your selections decide which nutrition and measurement information is prioritised — every
        feature stays available to you either way.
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
        <TextInput
          label="Other conditions (optional)"
          placeholder="e.g. asthma, arthritis"
          value={profile.otherConditions}
          onChange={(e) => update({ otherConditions: e.target.value })}
        />
      )}

      {profile.conditions.some((c) => conditionPriorities[c]) && (
        <div className="rounded-2xl bg-ocean-50 p-4">
          <h3 className="text-sm font-extrabold text-ink">What we&apos;ll prioritise for you</h3>
          <ul className="mt-2 space-y-1.5">
            {profile.conditions
              .filter((c) => conditionPriorities[c])
              .map((c) => (
                <li key={c} className="flex items-start gap-2 text-sm text-ink">
                  <Activity size={15} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
                  {conditionPriorities[c]}
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  )
}
