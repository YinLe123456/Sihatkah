import { useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Button from './Button'
import TextInput from './TextInput'
import type { MedicationSchedule } from '../state/MedicationContext'

const medTypes = ['Tablet', 'Capsule', 'Liquid', 'Injection', 'Other']
const mealInstructions = [
  'No specific instructions',
  'Before meals',
  'With meals',
  'After meals',
]
const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface AddMedicationSheetProps {
  open: boolean
  onClose: () => void
  onSave: (data: Omit<MedicationSchedule, 'id' | 'archived'>) => Promise<boolean>
  editSchedule?: MedicationSchedule
}

export default function AddMedicationSheet({
  open,
  onClose,
  onSave,
  editSchedule,
}: AddMedicationSheetProps) {
  const [name, setName] = useState(editSchedule?.name ?? '')
  const [type, setType] = useState(editSchedule?.type ?? 'Tablet')
  const [dosage, setDosage] = useState(editSchedule?.dosage ?? '')
  const [unit, setUnit] = useState(editSchedule?.unit ?? 'mg')
  const [frequency, setFrequency] = useState(editSchedule?.frequency ?? 'Once daily')
  const [times, setTimes] = useState<string[]>(editSchedule?.times ?? ['08:00'])
  const [days, setDays] = useState<string[]>(
    editSchedule?.days ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  )
  const [startDate, setStartDate] = useState(editSchedule?.startDate ?? new Date().toLocaleDateString('sv-SE'))
  const [endDate, setEndDate] = useState(editSchedule?.endDate ?? '')
  const [mealInstruction, setMealInstruction] = useState(
    editSchedule?.mealInstruction ?? 'No specific instructions',
  )
  const [reminders, setReminders] = useState(editSchedule?.reminders ?? true)
  const [reminderTiming, setReminderTiming] = useState(editSchedule?.reminderTiming ?? 'On time')
  const [notes, setNotes] = useState(editSchedule?.notes ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (!open) return null

  function validate(): Record<string, string> {
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Please enter the medication name.'
    if (!dosage.trim()) next.dosage = 'Please enter the prescribed dosage.'
    if (times.length === 0) next.times = 'Add at least one scheduled time.'
    if (days.length === 0) next.days = 'Select at least one day.'
    if (!startDate) next.startDate = 'Please choose a start date.'
    return next
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    const saved = await onSave({
      name: name.trim(),
      type,
      dosage: dosage.trim(),
      unit,
      frequency,
      times: [...times].sort(),
      days,
      startDate,
      endDate: endDate || undefined,
      mealInstruction,
      reminders,
      reminderTiming: reminders ? reminderTiming : 'Off',
      notes: notes.trim() || undefined,
    })
    if (saved) onClose()
    else setErrors({ save: 'Medication could not be saved. Please retry.' })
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
        aria-label={editSchedule ? 'Edit medication' : 'Add medication'}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
        <h2 className="mb-4 text-xl font-extrabold text-ink">
          {editSchedule ? 'Edit medication' : 'Add medication'}
        </h2>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <TextInput
            label="Medication name"
            placeholder="e.g. Metformin"
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value)
              setErrors((p) => { const q = { ...p }; delete q.name; return q })
            }}
          />

          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">Medication type</legend>
            <div className="flex flex-wrap gap-2">
              {medTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  aria-pressed={type === t}
                  className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                    type === t
                      ? 'border-ocean-600 bg-ocean-600 text-white'
                      : 'border-hairline bg-white text-ink'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <TextInput
              label="Prescribed dosage"
              placeholder="e.g. 500"
              type="number"
              inputMode="decimal"
              value={dosage}
              error={errors.dosage}
              onChange={(e) => {
                setDosage(e.target.value)
                setErrors((p) => { const q = { ...p }; delete q.dosage; return q })
              }}
            />
            <TextInput
              label="Unit"
              placeholder="mg"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </div>

          <TextInput
            label="Frequency"
            placeholder="e.g. Once daily, Twice daily"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
          />

          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">Scheduled times</legend>
            <div className="flex flex-col gap-2">
              {times.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="time"
                    value={t}
                    aria-label={`Scheduled time ${i + 1}`}
                    onChange={(e) =>
                      setTimes((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))
                    }
                    className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base text-ink focus:border-ocean-600 focus:outline-none"
                  />
                  {times.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove time ${i + 1}`}
                      onClick={() => setTimes((prev) => prev.filter((_, j) => j !== i))}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600"
                    >
                      <Trash2 size={18} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setTimes((prev) => {
                    const last = prev[prev.length - 1] ?? '08:00'
                    const [h, m] = last.split(':').map(Number)
                    const next = new Date(2026, 0, 1, Math.min(23, h + 4), m)
                    return [
                      ...prev,
                      `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`,
                    ]
                  })
                }
                className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600 hover:bg-ocean-100"
              >
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                Add another time
              </button>
              {errors.times && <p className="text-sm text-red-600">{errors.times}</p>}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">Days of the week</legend>
            <div className="flex flex-wrap gap-2">
              {dayNames.map((d) => (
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

          <fieldset>
            <legend className="mb-1.5 block text-base font-bold text-ink">
              Prescribed meal instructions
            </legend>
            <div className="flex flex-wrap gap-2">
              {mealInstructions.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMealInstruction(m)}
                  aria-pressed={mealInstruction === m}
                  className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                    mealInstruction === m
                      ? 'border-ocean-600 bg-ocean-600 text-white'
                      : 'border-hairline bg-white text-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </fieldset>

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
            {reminders && (
              <div className="mt-3">
                <label htmlFor="reminder-timing" className="mb-1.5 block text-sm font-bold text-ink">
                  Reminder timing
                </label>
                <select
                  id="reminder-timing"
                  value={reminderTiming}
                  onChange={(e) => setReminderTiming(e.target.value)}
                  className="min-h-11 w-full rounded-2xl border-2 border-hairline bg-white px-3 text-sm font-bold text-ink focus:border-ocean-600 focus:outline-none"
                >
                  <option>On time</option>
                  <option>5 minutes before</option>
                  <option>10 minutes before</option>
                  <option>15 minutes before</option>
                  <option>30 minutes before</option>
                </select>
              </div>
            )}
          </div>

          <TextInput
            label="Additional notes (optional)"
            placeholder="Any notes from your doctor"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <p className="text-xs leading-relaxed text-ink-soft">
            Enter medication details exactly as prescribed by your healthcare professional.
            Sihatkah never generates dosages or timings.
          </p>

          {errors.save && <p role="alert" className="text-red-600">{errors.save}</p>}
          <Button type="submit" fullWidth>
            Save Medication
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
