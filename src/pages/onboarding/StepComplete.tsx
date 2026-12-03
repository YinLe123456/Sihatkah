import {
  conditionLabel,
  languageOptions,
  trackerLabel,
} from '../../data/healthOptions'
import {
  useOnboarding,
} from '../../state/OnboardingContext'

/** Friendly success illustration in the established peach & blue style. */
function AllSetIllustration() {
  return (
    <div
      className="relative mx-auto w-full max-w-[210px]"
      role="img"
      aria-label="Illustration of a person celebrating next to a phone with a heart"
    >
      <svg viewBox="0 0 210 140" className="block w-full" aria-hidden="true">
        <circle cx="32" cy="30" r="18" fill="#F2C5AC" opacity="0.5" />
        <circle cx="186" cy="100" r="22" fill="#E3EFF8" />
        <circle cx="194" cy="22" r="9" fill="#F2C5AC" />
        <rect x="120" y="26" width="60" height="102" rx="12" fill="#35658F" />
        <rect x="127" y="36" width="46" height="82" rx="7" fill="#FFF9F4" />
        <path
          d="M150 100c-4-3-15-11-15-21 0-7 5-12 12-12 4 0 8 2 10 6 2-4 6-6 10-6 7 0 12 5 12 12 0 10-11 18-15 21a6 6 0 0 1-8 0z"
          fill="#F2C5AC"
          transform="translate(-7 -8)"
        />
        <circle cx="62" cy="72" r="16" fill="#F2C5AC" />
        <path d="M40 124c0-18 10-28 22-28s22 10 22 28v4H40z" fill="#35658F" />
        <path d="M46 92c-6-8-10-14-12-20" stroke="#F2C5AC" strokeWidth="9" strokeLinecap="round" fill="none" />
        <path d="M78 92c6-8 10-14 12-20" stroke="#F2C5AC" strokeWidth="9" strokeLinecap="round" fill="none" />
        <circle cx="30" cy="56" r="5" fill="#F2C5AC" />
        <circle cx="96" cy="50" r="5" fill="#35658F" />
        <rect x="104" y="72" width="9" height="9" rx="2" fill="#F2C5AC" transform="rotate(20 108 76)" />
        <ellipse cx="105" cy="134" rx="78" ry="7" fill="#E3EFF8" />
      </svg>
    </div>
  )
}

const sourceShort: Record<string, string> = {
  'calculated-estimate': 'Calculated estimate',
  'general-reference': 'General reference',
  'user-defined': 'Your target',
  professional: 'Doctor / dietitian',
  'not-configured': 'Not configured',
}

export default function StepComplete({
  onEdit,
  assessmentMode = false,
}: {
  onEdit?: (step: number) => void
  assessmentMode?: boolean
}) {
  const { profile, targets } = useOnboarding()
  const activeEnergy = targets.find(t=>t.key === "calories")

  // BMI calculation and classification
  const height = Number(profile.heightCm)
  const weight = Number(profile.weightKg)
  const heightM = height > 0 ? height / 100 : 0
  const bmi = Number(profile.age) >= 18 && heightM > 0 && weight > 0 ? Math.round((weight / (heightM * heightM)) * 10) / 10 : null
  const bmiClass =
    bmi === null
      ? null
      : bmi < 18.5
        ? 'Underweight'
        : bmi < 23
          ? 'Healthy weight'
          : bmi < 27.5
            ? 'Overweight'
            : 'Obese'
  const encouragement =
    bmiClass === 'Healthy weight'
      ? 'Great — your BMI is in the healthy range. Small consistent habits will keep you there.'
      : bmiClass === 'Overweight' || bmiClass === 'Obese'
        ? 'Your BMI is above the healthy range. Slow, steady changes to meals and activity make the biggest difference — Sihatkah will help you track them.'
        : bmiClass === 'Underweight'
          ? 'Your BMI is below the healthy range. Gentle, nourishing meals matter most — consider discussing a plan with a professional.'
          : null
  const languageLabel = languageOptions.find((l) => l.id === profile.language)?.label ?? 'English'

  function SummarySection({
    title,
    onEdit,
    children,
  }: {
    title: string
    onEdit?: () => void
    children: React.ReactNode
  }) {
    return (
      <div className="rounded-card bg-white p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-ink-soft">{title}</h3>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="min-h-9 text-sm font-bold text-ocean-600"
            >
              Edit
            </button>
          )}
        </div>
        {children}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <AllSetIllustration />

      <div className="text-center">
        <h2 className="text-2xl font-extrabold text-ink">You&apos;re all set!</h2>
        <p className="mt-1 text-base text-ink-soft">
          Your personalised nutrition and health journey starts here.
        </p>
      </div>

      {assessmentMode && (
        <SummarySection title="Your Health Assessment">
          <div className="mt-2 rounded-2xl bg-peach-50 p-4">
            <p className="text-sm font-bold text-ink-soft">Body Mass Index</p>
            <p className="mt-0.5 text-3xl font-extrabold text-ink">
              {bmi ?? '—'}
              {bmiClass && <span className="text-base font-bold text-ink-soft"> · {bmiClass}</span>}
            </p>
            {encouragement && (
              <p className="mt-2 text-sm leading-snug text-ink">{encouragement}</p>
            )}
          </div>
          {activeEnergy?.value != null && (
            <div className="mt-3 rounded-2xl bg-ocean-50 p-4">
              <p className="text-sm font-bold text-ink-soft">Estimated daily energy needs</p>
              <p className="mt-0.5 text-2xl font-extrabold text-ink">
                {activeEnergy.value.toLocaleString()}
                <span className="text-sm font-bold text-ink-soft"> kcal/day</span>
              </p>
              <p className="mt-1 text-xs font-bold text-ink-soft">
                Energy reference from your profile or configured target. General nutrition references will be saved when you confirm setup — review them anytime in Profile → Nutrition Preferences.
              </p>
            </div>
          )}
        </SummarySection>
      )}

      <SummarySection title="Health conditions" onEdit={() => onEdit?.(3)}>
        {profile.conditions.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {profile.conditions.map((id) => (
              <li key={id} className="rounded-full bg-peach-50 px-3 py-1.5 text-sm font-bold text-ink">
                {conditionLabel(id)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-base text-ink-soft">General wellness</p>
        )}
      </SummarySection>

      <SummarySection title="Prioritised trackers" onEdit={() => onEdit?.(2)}>
        {profile.trackers.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {profile.trackers.map((id) => (
              <li key={id} className="rounded-full bg-ocean-50 px-3 py-1.5 text-sm font-bold text-ink">
                {trackerLabel(id)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-base text-ink-soft">Food and nutrition (always on)</p>
        )}
      </SummarySection>

      <SummarySection title="Personal profile" onEdit={() => onEdit?.(3)}>
        <dl className="mt-2 space-y-1.5 text-base text-ink">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Name</dt>
            <dd className="font-bold">{profile.preferredName || '—'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Age / sex</dt>
            <dd className="font-bold">
              {profile.age || '—'}
              {profile.sex ? `, ${profile.sex}` : ''}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Height / weight</dt>
            <dd className="font-bold">
              {profile.heightCm ? `${profile.heightCm} cm` : '—'} /{' '}
              {profile.weightKg ? `${profile.weightKg} kg` : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Activity</dt>
            <dd className="font-bold capitalize">{profile.activityLevel ?? '—'}</dd>
          </div>
        </dl>
      </SummarySection>

      <SummarySection title="Nutrition targets" onEdit={() => onEdit?.(2)}>
        {!targets.some(t=>t.value != null) ? (
          <p className="mt-2 text-base text-ink-soft">
            Tracking without targets — configure anytime in Profile.
          </p>
        ) : (
          <>
            {activeEnergy?.value != null && (
              <p className="mt-2 rounded-2xl bg-peach-50 px-3 py-2 text-sm font-bold text-ink">
                Daily energy reference: {activeEnergy.value} kcal/day
              </p>
            )}
            <ul className="mt-2 space-y-1 text-sm text-ink">
              {targets.slice(0, 4).map((t) => (
                <li key={t.key} className="flex items-center justify-between gap-2">
                  <span className="text-ink-soft">{t.label}</span>
                  <span className="text-right font-bold">
                    {t.value === null ? 'Not configured' : `${t.value} ${t.unit}`}
                    <span className="block text-[11px] font-semibold text-ink-soft">
                      {sourceShort[t.source]}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs font-bold text-ink-soft">
              All 8 nutrient targets are on the previous step.
            </p>
          </>
        )}
      </SummarySection>

      <SummarySection title="Preferences" onEdit={() => onEdit?.(5)}>
        <dl className="mt-2 space-y-1.5 text-base text-ink">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Language</dt>
            <dd className="font-bold">{languageLabel}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Recording</dt>
            <dd className="font-bold capitalize">{profile.recordingMethod ?? 'voice'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Nutrition alerts</dt>
            <dd className="font-bold">{profile.nutritionAlerts ? 'On' : 'Off'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Meal reminders</dt>
            <dd className="font-bold">
              {profile.mealReminders
                ? `${profile.mealReminders.breakfast} · ${profile.mealReminders.lunch} · ${profile.mealReminders.dinner}`
                : 'Off'}
            </dd>
          </div>
        </dl>
      </SummarySection>
    </div>
  )
}
