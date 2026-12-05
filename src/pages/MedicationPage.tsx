import { useState } from 'react'
import {
  Archive,
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  EllipsisVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import AddMedicationSheet from '../components/AddMedicationSheet'
import Logo from '../components/Logo'
import { useMedication } from '../state/MedicationContext'
import type { DoseStatus, MedicationSchedule } from '../state/MedicationContext'

const statusStyles: Record<DoseStatus, { chip: string; label: string }> = {
  upcoming: { chip: 'bg-hairline/60 text-ink-soft', label: 'Upcoming' },
  due: { chip: 'bg-peach-100 text-ink', label: 'Due' },
  taken: { chip: 'bg-ocean-50 text-ocean-600', label: 'Taken' },
  overdue: { chip: 'bg-red-50 text-red-600', label: 'Overdue' },
  missed: { chip: 'bg-red-100 text-red-700', label: 'Missed' },
}

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

/** Circular progress ring. */
function ProgressRing({ percent }: { percent: number }) {
  const radius = 30
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.min(100, percent) / 100)
  return (
    <svg
      width="80"
      height="80"
      viewBox="0 0 80 80"
      role="img"
      aria-label={`${percent} percent of today's doses taken`}
    >
      <circle cx="40" cy="40" r={radius} fill="none" stroke="#FBE5D9" strokeWidth="8" />
      <circle
        cx="40"
        cy="40"
        r={radius}
        fill="none"
        stroke="#35658F"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 40 40)"
      />
      <text x="40" y="46" textAnchor="middle" fontSize="18" fontWeight="800" fill="#26384A">
        {percent}%
      </text>
    </svg>
  )
}

type Tab = 'today' | 'meds' | 'history'

export default function MedicationPage() {
  const {
    schedules,
    addSchedule,
    updateSchedule,
    archiveSchedule,
    deleteSchedule,
    recordIntake,
    todayDoses,
    dosesForDate,
  } = useMedication()

  const [tab, setTab] = useState<Tab>('today')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<MedicationSchedule | undefined>()
  const [menuId, setMenuId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<MedicationSchedule | null>(null)
  const [historyDate, setHistoryDate] = useState(todayIso())
  const [historyMed, setHistoryMed] = useState('all')
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')

  const takenToday = todayDoses.filter((d) => d.status === 'taken').length
  const missedToday = todayDoses.filter((d) => d.status === 'missed').length
  const percent =
    todayDoses.length > 0 ? Math.round((takenToday / todayDoses.length) * 100) : 0

  const activeMeds = schedules.filter((s) => !s.archived)

  const historyDoses = dosesForDate(historyDate).filter(
    (d) => historyMed === 'all' || d.schedule.id === historyMed,
  )

  // Weekly summary (last 7 days ending on the selected history date)
  const weeklySummary = (() => {
    const taken: number[] = [0, 0, 0, 0, 0, 0, 0]
    const total: number[] = [0, 0, 0, 0, 0, 0, 0]
    for (let i = 0; i < 7; i++) {
      const d = new Date(`${historyDate}T00:00:00`)
      d.setDate(d.getDate() - (6 - i))
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const doses = dosesForDate(iso)
      total[i] = doses.length
      taken[i] = doses.filter((x) => x.status === 'taken').length
    }
    return { taken, total }
  })()

  function takeDose(scheduleId: string, time: string, actualTime?: string) {
    void recordIntake(scheduleId, todayIso(), time, 'taken', actualTime ?? new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }))
    setNoteFor(null)
    setNoteText('')
  }

  function missDose(scheduleId: string, time: string) {
    void recordIntake(scheduleId, todayIso(), time, 'missed')
  }

  async function handleSheetSave(data: Omit<MedicationSchedule, 'id' | 'archived'>) {
    if (editing) {
      const saved = await updateSchedule(editing.id, data)
      if (saved) setEditing(undefined)
      return saved
    } else {
      return await addSchedule(data)
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      {/* Header */}
      <header
        className="bg-cream px-6 pb-3"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <div className="flex items-center justify-between">
          <Link
            to="/dashboard"
            aria-label="Back to Home"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Logo size="sm" showWordmark={false} />
          <button
            type="button"
            aria-label="Add medication"
            onClick={() => {
              setEditing(undefined)
              setSheetOpen(true)
            }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-600 text-white shadow-card"
          >
            <Plus size={26} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">My Medication</h1>
          <p className="mt-1 text-base text-ink-soft">
            Stay on track with your daily medication.
          </p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Daily progress */}
        <section aria-label="Daily medication progress">
          <div className="rounded-card bg-peach-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <h2 className="text-lg font-extrabold text-ink">Today&apos;s medication</h2>
                <p className="mt-2 text-3xl font-extrabold text-ink">
                  {takenToday}
                  <span className="text-lg font-bold text-ink-soft">
                    {' '}
                    / {todayDoses.length} doses taken
                  </span>
                </p>
                <p className="mt-2 text-sm leading-snug text-ink-soft">
                  {missedToday > 0
                    ? `${missedToday} dose${missedToday === 1 ? '' : 's'} marked as missed.`
                    : 'A dose only counts as missed when you confirm it.'}
                </p>
                <p className="mt-2 text-xs font-bold text-ink-soft">
                  Reminders are in-app only; background push notifications are not enabled.
                </p>
              </div>
              <ProgressRing percent={percent} />
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex rounded-2xl bg-hairline/60 p-1" role="tablist" aria-label="Medication sections">
          {(
            [
              ['today', 'Today'],
              ['meds', 'My Meds'],
              ['history', 'History'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-12 flex-1 rounded-xl text-base font-bold transition-colors ${
                tab === id ? 'bg-white text-ocean-600 shadow-card' : 'text-ink-soft'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <section aria-label="Today's medication schedule" className="flex flex-col gap-3">
            {todayDoses.length === 0 && (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base text-ink-soft">
                  No medication scheduled today. Tap + to add one.
                </p>
              </div>
            )}
            {todayDoses.map(({ schedule, time, intake, status }) => {
              const style = statusStyles[status]
              const noteKey = `${schedule.id}:${time}`
              return (
                <div key={`${schedule.id}-${time}`} className="rounded-card bg-white p-4 shadow-card">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink-soft">{time}</p>
                      <p className="break-words text-base font-bold text-ink">{schedule.name}</p>
                      <p className="text-sm text-ink-soft">
                        {schedule.dosage}
                        {schedule.unit} · {schedule.type}
                      </p>
                      {schedule.mealInstruction !== 'No specific instructions' && (
                        <p className="mt-0.5 text-xs font-bold text-ink-soft">
                          {schedule.mealInstruction}
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${style.chip}`}>
                      {style.label}
                    </span>
                  </div>

                  {status !== 'taken' ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => takeDose(schedule.id, time)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-ocean-600 px-4 text-sm font-bold text-white hover:bg-ocean-700"
                      >
                        <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                        Mark as Taken
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNoteFor(noteKey === noteFor ? null : noteKey)
                        }
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-ocean-50 px-4 text-sm font-bold text-ocean-600 hover:bg-ocean-100"
                      >
                        <Pencil size={15} strokeWidth={2.2} aria-hidden="true" />
                        Record Intake Time
                      </button>
                      {status !== 'missed' && (
                        <button
                          type="button"
                          onClick={() => missDose(schedule.id, time)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-red-50 px-4 text-sm font-bold text-red-600 hover:bg-red-100"
                        >
                          <X size={15} strokeWidth={2.4} aria-hidden="true" />
                          Mark as Missed
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm font-bold text-ocean-600">
                      Taken{intake?.actualTime ? ` at ${intake.actualTime}` : ''}
                    </p>
                  )}

                  {noteFor === noteKey && status !== 'taken' && (
                    <div className="mt-3 rounded-2xl bg-ocean-50 p-3">
                      <label
                        htmlFor={`note-${schedule.id}-${time}`}
                        className="mb-1.5 block text-sm font-bold text-ink"
                      >
                        Actual intake time &amp; note
                      </label>
                      <input
                        id={`note-${schedule.id}-${time}`}
                        type="time"
                        value={noteText || new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })}
                        onChange={(e) => setNoteText(e.target.value)}
                        className="min-h-11 w-full rounded-xl border-2 border-hairline bg-white px-3 text-sm font-bold text-ink focus:border-ocean-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => takeDose(schedule.id, time, noteText || undefined)}
                        className="mt-2 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-ocean-600 px-3 text-sm font-bold text-white"
                      >
                        Confirm Intake
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )}

        {tab === 'meds' && (
          <section aria-label="My medication schedules" className="flex flex-col gap-3">
            {activeMeds.length === 0 && (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base text-ink-soft">No active medications. Tap + to add one.</p>
              </div>
            )}
            {activeMeds.map((med) => (
              <div key={med.id} className="rounded-card bg-white p-4 shadow-card">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-base font-bold text-ink">{med.name}</p>
                    <p className="text-sm text-ink-soft">
                      {med.dosage}
                      {med.unit} · {med.type} · {med.frequency}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-ink">
                      {med.times.join(', ')}
                    </p>
                    {med.mealInstruction !== 'No specific instructions' && (
                      <p className="mt-0.5 text-xs font-bold text-ink-soft">
                        {med.mealInstruction}
                      </p>
                    )}
                  </div>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-label={`Actions for ${med.name}`}
                      aria-expanded={menuId === med.id}
                      onClick={() => setMenuId(menuId === med.id ? null : med.id)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                    >
                      <EllipsisVertical size={20} strokeWidth={2} aria-hidden="true" />
                    </button>
                    {menuId === med.id && (
                      <div
                        role="menu"
                        className="absolute right-0 top-11 z-20 w-44 overflow-hidden rounded-2xl bg-white shadow-float ring-1 ring-hairline"
                        onClick={() => setMenuId(null)}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setMenuId(null)}
                          className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                        >
                          <ChevronLeft size={16} strokeWidth={2.2} aria-hidden="true" />
                          View Details
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setEditing(med)
                            setMenuId(null)
                            setSheetOpen(true)
                          }}
                          className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                        >
                          <Pencil size={16} strokeWidth={2.2} aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            archiveSchedule(med.id)
                            setMenuId(null)
                          }}
                          className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                        >
                          <Archive size={16} strokeWidth={2.2} aria-hidden="true" />
                          Archive
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDeleting(med)
                            setMenuId(null)
                          }}
                          className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={16} strokeWidth={2.2} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                  {med.reminders ? (
                    <>
                      <Bell size={14} strokeWidth={2.2} aria-hidden="true" />
                      Reminders on · {med.reminderTiming} (in-app)
                    </>
                  ) : (
                    <>
                      <BellOff size={14} strokeWidth={2.2} aria-hidden="true" />
                      Reminders off
                    </>
                  )}
                </p>
              </div>
            ))}
          </section>
        )}

        {tab === 'history' && (
          <section aria-label="Medication history" className="flex flex-col gap-4">
            <div className="rounded-card bg-white p-4 shadow-card">
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label htmlFor="history-date" className="mb-1.5 block text-sm font-bold text-ink">
                    Date
                  </label>
                  <input
                    id="history-date"
                    type="date"
                    value={historyDate}
                    onChange={(e) => setHistoryDate(e.target.value)}
                    className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="history-med" className="mb-1.5 block text-sm font-bold text-ink">
                    Filter by medication
                  </label>
                  <select
                    id="history-med"
                    value={historyMed}
                    onChange={(e) => setHistoryMed(e.target.value)}
                    className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
                  >
                    <option value="all">All medications</option>
                    {schedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-xs font-bold text-ink-soft">{longDate(historyDate)}</p>
              </div>
            </div>

            <div className="rounded-card bg-ocean-50 p-4">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-ink">
                Weekly summary
              </h3>
              <div className="mt-2 flex items-end justify-between gap-1" aria-hidden="true">
                {weeklySummary.total.map((total, i) => {
                  const pct = total > 0 ? (weeklySummary.taken[i] / total) * 100 : 0
                  return (
                    <div key={i} className="flex w-full flex-col items-center gap-1">
                      <div className="flex h-16 w-full items-end rounded-lg bg-white/70">
                        <div
                          className="w-full rounded-lg bg-ocean-600"
                          style={{ height: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="mt-2 text-xs font-bold text-ink-soft">
                Last 7 days: {weeklySummary.taken.reduce((a, b) => a + b, 0)} of{' '}
                {weeklySummary.total.reduce((a, b) => a + b, 0)} doses taken
              </p>
            </div>

            <div className="flex flex-col gap-3">
              {historyDoses.length === 0 && (
                <div className="rounded-card bg-white p-6 text-center shadow-card">
                  <p className="text-base text-ink-soft">
                    No medication was scheduled for this day.
                  </p>
                </div>
              )}
              {historyDoses.map(({ schedule, time, intake, status }) => (
                <div key={`${schedule.id}-${time}`} className="rounded-card bg-white p-4 shadow-card">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-base font-bold text-ink">{schedule.name}</p>
                      <p className="text-sm text-ink-soft">Scheduled at {time}</p>
                      <p className="text-sm text-ink-soft">
                        {intake?.actualTime
                          ? `Actual intake at ${intake.actualTime}`
                          : 'No intake recorded'}
                      </p>
                      {intake?.note && (
                        <p className="mt-1 break-words text-xs font-bold text-ink-soft">
                          Note: {intake.note}
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[status].chip}`}>
                      {statusStyles[status].label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Add/Edit sheet */}
      <AddMedicationSheet
        open={sheetOpen}
        editSchedule={editing}
        onClose={() => {
          setSheetOpen(false)
          setEditing(undefined)
        }}
        onSave={handleSheetSave}
      />

      {/* Delete confirmation */}
      {deleting && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDeleting(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete medication"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Delete {deleting.name}?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              This removes the medication schedule. Past intake records in your history and diary
              are preserved.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  deleteSchedule(deleting.id)
                  setDeleting(null)
                }}
                className="min-h-14 w-full rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Delete Medication
              </button>
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Keep Medication
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed bottom navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-hairline bg-white shadow-float"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="flex items-end">
          <li className="flex-1">
            <Link to="/dashboard" className="flex min-h-16 flex-col items-center justify-center gap-1 pt-2 pb-1 text-xs font-bold text-ink-soft">
              Home
            </Link>
          </li>
          <li className="flex-1">
            <span className="flex min-h-16 flex-col items-center justify-center gap-1 pt-2 pb-1 text-xs font-bold text-ocean-600">
              My Medication
            </span>
          </li>
        </ul>
      </nav>
    </div>
  )
}
