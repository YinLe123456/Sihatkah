import { useState } from 'react'
import type { FormEvent } from 'react'
import Button from './Button'
import TextInput from './TextInput'
import { DAY_NAMES } from '../state/RoutineContext'
import type { ActivityType, RoutineActivity } from '../state/RoutineContext'

const activityTypes: { id: ActivityType; label: string }[] = [
  { id: 'meal', label: 'Meal' },
  { id: 'glucose', label: 'Glucose check' },
  { id: 'bloodPressure', label: 'Blood pressure' },
  { id: 'medication', label: 'Medication' },
  { id: 'exercise', label: 'Exercise' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'custom', label: 'Custom' },
]

interface AddActivitySheetProps {
  open: boolean
  onClose: () => void
  onSave: (data: Omit<RoutineActivity, 'id' | 'paused'>) => void
  editActivity?: RoutineActivity
}

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function AddActivitySheet({
  open,
  onClose,
  onSave,
  editActivity,
}: AddActivitySheetProps) {
  const [name, setName] = useState(editActivity?.name ?? '')
  const [type, setType] = useState<ActivityType>(editActivity?.type ?? 'meal')
  const [time, setTime] = useState(editActivity?.time ?? '08:00')
  const [days, setDays] = useState<string[]>(
    editActivity?.days ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  )
  const [startDate, setStartDate] = useState(editActivity?.startDate ?? todayIso())
  const [endDate, setEndDate] = useState(editActivity?.endDate ?? '')
  const [notes, setNotes] = useState(editActivity?.notes ?? '')
  const [reminders, setReminders] = useState(editActivity?.reminders ?? true)
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (!open) return null

  function validate(): Record<string, string> {
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Please enter an activity name.'
    if (days.length === 0) next.days = 'Select at least one day.'
    if (!startDate) next.startDate = 'Please choose a start date.'
    return next
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    onSave({
      name: name.trim(),
      type,
      time,
      days,
      startDate,
      endDate: endDate || undefined,
      notes: notes.trim() || undefined,
      reminders,
      reminderTiming: reminders ? 'On time' : 'Off',
    })
    onClose()
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editActivity ? 'Edit activity' : 'Add activity'}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-3 shadow-float"
      >
        <div className="mx-auto mb-1 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
        <h2 className="mb-4 text-center text-xl font-extrabold text-ink">
          {editActivity ? 'Edit Activity' : 'Add Activity'}
        </h2>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">Activity type</legend>
            <div className="flex flex-wrap gap-2">
              {activityTypes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  aria-pressed={type === t.id}
                  className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                    type === t.id
                      ? 'border-ocean-600 bg-ocean-600 text-white'
                      : 'border-hairline bg-white text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {type === 'medication' && (
              <p className="mt-1.5 text-xs font-bold text-ink-soft">
                Medication schedules are managed in My Medication and appear automatically — no
                duplicate schedule is created here.
              </p>
            )}
          </fieldset>

          <TextInput
            label="Activity name"
            placeholder="e.g. Morning stretch"
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value)
              setErrors((p) => {
                const q = { ...p }
                delete q.name
                return q
              })
            }}
          />

          <TextInput
            label="Scheduled time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />

          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">Recurring days</legend>
            <div className="flex flex-wrap gap-2">
              {DAY_NAMES.filter((d) => d !== 'Sun').concat('Sun').map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setDays((prev) =>
                      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
                    )
                  }
                  aria-pressed={days.includes(d)}
                  className={`min-h-10 w-14 rounded-full border-2 text-sm font-bold transition-colors ${
                    days.includes(d)
                      ? 'border-ocean-600 bg-ocean-600 text-white'
                      : 'border-hairline bg-white text-ink'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            {errors.days && <p className="mt-1 text-sm text-red-600">{errors.days}</p>}
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <TextInput
              label="Start date"
              type="date"
              value={startDate}
              error={errors.startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <TextInput
              label="End date (optional)"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <TextInput
            label="Notes (optional)"
            placeholder="Instructions for this activity"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="rounded-2xl border-2 border-hairline p-4">
            <label className="flex items-center justify-between gap-3">
              <span className="text-base font-bold text-ink">
                Enable reminders
                <span className="mt-0.5 block text-xs font-bold text-ink-soft">
                  Reminders appear in your in-app notifications
                </span>
              </span>
              <input
                type="checkbox"
                checked={reminders}
                onChange={(e) => setReminders(e.target.checked)}
                className="h-7 w-7 accent-ocean-600"
              />
            </label>
          </div>

          <Button type="submit" fullWidth>
            Save Activity
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 text-center text-base font-bold text-ink-soft"
          >
            Cancel
          </button>
        </form>
      </div>
    </div>
  )
}
