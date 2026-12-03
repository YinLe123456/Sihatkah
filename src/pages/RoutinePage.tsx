import { useState } from 'react'
import {
  ChevronLeft,
  Droplet,
  EllipsisVertical,
  HeartPulse,
  Moon,
  Pencil,
  Pill,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import AddActivitySheet from '../components/AddActivitySheet'
import Logo from '../components/Logo'
import { useRoutine, toLocalIso } from '../state/RoutineContext'
import type { ActivityType, RoutineActivity } from '../state/RoutineContext'
import { useMedication } from '../state/MedicationContext'

const typeIcons: Record<ActivityType, LucideIcon> = {
  meal: Utensils,
  glucose: Droplet,
  bloodPressure: HeartPulse,
  medication: Pill,
  exercise: Sparkles,
  sleep: Moon,
  custom: Sparkles,
}

const statusChips = {
  completed: 'bg-ocean-50 text-ocean-600',
  upcoming: 'bg-peach-50 text-peach-600',
  overdue: 'bg-red-50 text-red-600',
} as const

/** Progress ring. */
function ProgressRing({ percent }: { percent: number }) {
  const radius = 30
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.min(100, percent) / 100)
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" role="img" aria-label={`${percent}% of activities completed`}>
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
      <text x="40" y="46" textAnchor="middle" fontSize="17" fontWeight="800" fill="#26384A">
        {percent}%
      </text>
    </svg>
  )
}

type Tab = 'today' | 'schedule'

export default function RoutinePage() {
  const {
    activities,
    addActivity,
    updateActivity,
    deleteActivity,
    pauseActivity,
    resumeActivity,
    toggleCompletion,
    activitiesForDate,
    isCompleted,
  } = useRoutine()
  const { todayDoses: medDoses } = useMedication()
  const [tab, setTab] = useState<Tab>('today')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<RoutineActivity | undefined>()
  const [menuId, setMenuId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<RoutineActivity | null>(null)

  const now = new Date()
  const todayIso = toLocalIso(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  const todayActivities = activitiesForDate(todayIso)
  const completedCount = todayActivities.filter((a) => isCompleted(a.id, todayIso)).length
  const totalCount = todayActivities.length
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  const recurring = activities.filter((a) => !a.medicationScheduleId)

  function minutes(time: string) {
    const [h, m] = time.split(':').map(Number)
    return h * 60 + m
  }

  function statusFor(a: RoutineActivity): keyof typeof statusChips {
    if (isCompleted(a.id, todayIso)) return 'completed'
    return minutes(a.time) > nowMinutes ? 'upcoming' : 'overdue'
  }

  function handleComplete(a: RoutineActivity) {
    // Measurement activities open the relevant recording flow (Home's record
    // sheet handles glucose/BP manually). Marking complete here is allowed
    // after the reading flow.
    toggleCompletion(a.id, todayIso)
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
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
            aria-label="Add activity"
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
          <h1 className="text-2xl font-extrabold text-ink">Daily Routine</h1>
          <p className="mt-1 text-sm text-ink-soft">{dateLabel}</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Progress card */}
        <section aria-label="Daily progress">
          <div className="rounded-card bg-peach-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <h2 className="text-lg font-extrabold text-ink">Today&apos;s activities</h2>
                <p className="mt-2 text-3xl font-extrabold text-ink">
                  {completedCount}
                  <span className="text-lg font-bold text-ink-soft"> / {totalCount}</span>
                </p>
                <p className="mt-2 text-xs font-bold text-ink-soft">
                  Progress reflects completed routine activities — not a medical score.
                </p>
              </div>
              <ProgressRing percent={percent} />
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex rounded-2xl bg-hairline/60 p-1" role="tablist" aria-label="Routine sections">
          {(
            [
              ['today', 'Today'],
              ['schedule', 'My Schedule'],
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
          <section aria-label="Today's activities" className="flex flex-col gap-3">
            {todayActivities.length === 0 && (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base text-ink-soft">No activities scheduled today. Tap + to add one.</p>
              </div>
            )}
            {todayActivities.map((a) => {
              const Icon = typeIcons[a.type]
              const status = statusFor(a)
              const done = isCompleted(a.id, todayIso)
              return (
                <div key={a.id} className="rounded-card bg-white p-4 shadow-card">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="w-12 shrink-0 pt-1 text-sm font-extrabold text-ink">{a.time}</span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                      <Icon size={20} strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-base font-bold text-ink">{a.name}</p>
                      {a.notes && <p className="mt-0.5 break-words text-xs text-ink-soft">{a.notes}</p>}
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${statusChips[status]}`}>
                        {status === 'completed' ? 'Completed' : status === 'upcoming' ? 'Upcoming' : 'Overdue'}
                      </span>
                    </div>
                    {!done && (
                      <button
                        type="button"
                        onClick={() => handleComplete(a)}
                        aria-label={`Mark ${a.name} as complete`}
                        className="shrink-0 rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600 min-h-11"
                      >
                        Mark Done
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
            {/* Medication-linked doses from Medication Management */}
            {medDoses.map(({ schedule, time, status }) => (
              <div key={`med-${schedule.id}-${time}`} className="rounded-card bg-white p-4 shadow-card">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="w-12 shrink-0 pt-1 text-sm font-extrabold text-ink">{time}</span>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                    <Pill size={20} strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-bold text-ink">
                      {schedule.name} {schedule.dosage}
                      {schedule.unit}
                    </p>
                    <p className="text-xs text-ink-soft">From My Medication</p>
                    <span
                      className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                        status === 'taken' ? 'bg-ocean-50 text-ocean-600' : 'bg-peach-50 text-peach-600'
                      }`}
                    >
                      {status === 'taken' ? 'Taken' : 'Scheduled'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === 'schedule' && (
          <section aria-label="My schedule" className="flex flex-col gap-3">
            {recurring.length === 0 && (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base text-ink-soft">No recurring activities. Tap + to add one.</p>
              </div>
            )}
            {recurring.map((a) => {
              return (
                <div key={a.id} className="rounded-card bg-white p-4 shadow-card">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-base font-bold text-ink">
                        {a.name}
  
                      </p>
                      <p className="text-sm text-ink-soft">
                        {a.time} · {a.days.join(', ')}
                      </p>
                      {a.notes && <p className="mt-0.5 text-xs text-ink-soft">{a.notes}</p>}
                    </div>
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={`Actions for ${a.name}`}
                        aria-expanded={menuId === a.id}
                        onClick={() => setMenuId(menuId === a.id ? null : a.id)}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
                      >
                        <EllipsisVertical size={20} strokeWidth={2} aria-hidden="true" />
                      </button>
                      {menuId === a.id && (
                        <div
                          role="menu"
                          className="absolute right-0 top-11 z-20 w-44 overflow-hidden rounded-2xl bg-white shadow-float ring-1 ring-hairline"
                          onClick={() => setMenuId(null)}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setEditing(a)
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
                              a.paused ? resumeActivity(a.id) : pauseActivity(a.id)
                              setMenuId(null)
                            }}
                            className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-bold text-ink hover:bg-ocean-50"
                          >
                            {a.paused ? 'Resume' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setDeleting(a)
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
                </div>
              )
            })}
          </section>
        )}
      </main>

      <AddActivitySheet
        open={sheetOpen}
        editActivity={editing}
        onClose={() => {
          setSheetOpen(false)
          setEditing(undefined)
        }}
        onSave={(data) => {
          if (editing) updateActivity(editing.id, data)
          else addActivity(data)
          setEditing(undefined)
        }}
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
            aria-label="Delete activity"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Delete {deleting.name}?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              This removes the recurring schedule. Past completion records are kept separate and
              remain in your history.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  deleteActivity(deleting.id)
                  setDeleting(null)
                }}
                className="min-h-14 w-full rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Delete Activity
              </button>
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Keep Activity
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
