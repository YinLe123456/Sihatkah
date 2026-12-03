import { Bell } from 'lucide-react'
import { useOnboarding } from '../../state/OnboardingContext'

const mealReminders = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
] as const

export default function StepPreferences() {
  const { profile, update } = useOnboarding()

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-1.5 block text-base font-bold text-ink">
          Meal recording reminders
        </legend>
        <div className="flex flex-col gap-3">
          {mealReminders.map(({ key, label }) => (
            <div key={key} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-sm font-bold text-ink">{label}</span>
              <input
                type="time"
                aria-label={`${label} reminder time`}
                value={profile.mealReminders?.[key] ?? '07:30'}
                onChange={(e) =>
                  update({
                    mealReminders: {
                      breakfast: profile.mealReminders?.breakfast ?? '07:30',
                      lunch: profile.mealReminders?.lunch ?? '12:30',
                      dinner: profile.mealReminders?.dinner ?? '19:00',
                      [key]: e.target.value,
                    },
                  })
                }
                className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
              />
            </div>
          ))}
          <p className="text-xs font-bold text-ink-soft">
            <Bell size={12} strokeWidth={2.2} className="mr-1 inline" aria-hidden="true" />
            Reminders are in-app only; background push notifications are not enabled.
          </p>
        </div>
      </fieldset>

      <div className="rounded-2xl border-2 border-hairline p-4">
        <p className="text-base font-bold text-ink">
          Medication reminders
          <span className="mt-0.5 block text-xs font-bold text-ink-soft">
            Managed per medication in My Medication — Sihatkah never prescribes timings. Existing
            reminder settings are kept.
          </span>
        </p>
      </div>

      <p className="text-sm leading-relaxed text-ink-soft">
        All preferences can be changed later in your Profile.
      </p>
    </div>
  )
}
