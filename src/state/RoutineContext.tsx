import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

export type ActivityType =
  | 'meal'
  | 'glucose'
  | 'bloodPressure'
  | 'medication'
  | 'exercise'
  | 'sleep'
  | 'custom'

export interface RoutineActivity {
  id: string
  name: string
  type: ActivityType
  /** 24h "HH:MM" */
  time: string
  /** Day names this recurring template applies to. */
  days: string[]
  startDate: string
  endDate?: string
  notes?: string
  reminders: boolean
  reminderTiming: string
  paused?: boolean
  /** Medication schedules are linked, never duplicated here. */
  medicationScheduleId?: string
}

export interface ActivityCompletion {
  id: string
  activityId: string
  /** ISO date */
  date: string
  completed: boolean
}

const toLocalIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']


interface RoutineState {
  activities: RoutineActivity[]
  completions: ActivityCompletion[]
  addActivity: (a: Omit<RoutineActivity, 'id' | 'paused'>) => void
  updateActivity: (id: string, patch: Partial<Omit<RoutineActivity, 'id'>>) => void
  deleteActivity: (id: string) => void
  pauseActivity: (id: string) => void
  resumeActivity: (id: string) => void
  toggleCompletion: (activityId: string, date: string) => void
  /** Activities scheduled for a given date (recurring + not paused + medication-linked not duplicated). */
  activitiesForDate: (date: string) => RoutineActivity[]
  isCompleted: (activityId: string, date: string) => boolean
}

const RoutineContext = createContext<RoutineState | null>(null)

export function RoutineProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [activities, setActivities] = useState<RoutineActivity[]>([])
  const [completions, setCompletions] = useState<ActivityCompletion[]>([])
  const userId = user?.id

  /* Load activities + completions for the signed-in user. */
  useEffect(() => {
    if (!userId) {
      setActivities([])
      setCompletions([])
      return
    }
    setActivities([])
    setCompletions([])
    let cancelled = false
    void supabase
      .from('routine_activities')
      .select('*')
      .eq('user_id', userId)
      .then(({ data, error: loadErr }) => {
        if (cancelled) return
        if (loadErr) window.alert('Daily routines could not be loaded. Please refresh to retry.')
        const rows: RoutineActivity[] = (data ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          time: a.time.slice(0, 5),
          days: a.days ?? [],
          startDate: a.start_date,
          endDate: a.end_date ?? undefined,
          notes: a.notes ?? undefined,
          reminders: a.reminders,
          reminderTiming: a.reminder_timing,
          paused: a.paused,
          medicationScheduleId: a.medication_schedule_id ?? undefined,
        }))
        setActivities(rows)
      })
    void supabase
      .from('routine_completions')
      .select('*')
      .eq('user_id', userId)
      .then(({ data }) => {
        if (cancelled) return
        setCompletions(
          (data ?? []).map((c) => ({
            id: c.id,
            activityId: c.activity_id,
            date: c.completion_date,
            completed: c.completed,
          })),
        )
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const value = useMemo<RoutineState>(
    () => ({
      activities,
      completions,
      addActivity: (a) => {
        const optimistic: RoutineActivity = { ...a, id: crypto.randomUUID(), paused: false }
        setActivities((prev) => [...prev, optimistic])
        if (!userId) return
        void supabase
          .from('routine_activities')
          .insert({
            id: optimistic.id,
            user_id: userId,
            name: a.name,
            type: a.type,
            time: a.time,
            days: a.days,
            start_date: a.startDate,
            end_date: a.endDate ?? null,
            notes: a.notes ?? null,
            reminders: a.reminders,
            reminder_timing: a.reminderTiming,
            medication_schedule_id: a.medicationScheduleId ?? null,
          })
          .select('id')
          .then(({ data, error }) => {
            if (error) { setActivities(prev => prev.filter(x => x.id !== optimistic.id)); window.alert('Routine could not be saved. Please retry.'); return }
            const row = (data as { id: string }[] | null)?.[0]
            if (row) {
              setActivities((prev) =>
                prev.map((x) => (x.id === optimistic.id ? { ...x, id: row.id } : x)),
              )
            }
          })
      },
      updateActivity: (id, patch) => {
        setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase
          .from('routine_activities')
          .update({
            name: patch.name,
            type: patch.type,
            time: patch.time,
            days: patch.days,
            start_date: patch.startDate,
            end_date: patch.endDate ?? null,
            notes: patch.notes ?? null,
            reminders: patch.reminders,
            reminder_timing: patch.reminderTiming,
            paused: patch.paused,
          })
          .eq('id', id)
          .eq('user_id', userId)
      },
      deleteActivity: (id) => {
        setActivities((prev) => prev.filter((a) => a.id !== id))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('routine_activities').delete().eq('id', id).eq('user_id', userId)
      },
      pauseActivity: (id) => {
        setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, paused: true } : a)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('routine_activities').update({ paused: true }).eq('id', id).eq('user_id', userId)
      },
      resumeActivity: (id) => {
        setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, paused: false } : a)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('routine_activities').update({ paused: false }).eq('id', id).eq('user_id', userId)
      },
      toggleCompletion: (activityId, date) => {
        const existing = completions.find(
          (c) => c.activityId === activityId && c.date === date,
        )
        const nextCompleted = !existing?.completed
        if (existing) {
          setCompletions((prev) =>
            prev.map((c) =>
              c.id === existing.id ? { ...c, completed: nextCompleted } : c,
            ),
          )
        } else {
          setCompletions((prev) => [
            ...prev,
            { id: `tmp-cmp-${Date.now()}`, activityId, date, completed: true },
          ])
        }
        if (!userId || activityId.startsWith('tmp-')) return
        void (async () => {
          const { error } = await supabase
            .from('routine_completions')
            .upsert(
              {
                user_id: userId,
                activity_id: activityId,
                completion_date: date,
                completed: nextCompleted,
              },
              { onConflict: 'activity_id,completion_date' },
            )
          if (error) window.alert('Routine completion could not be saved. Please retry.')
        })()
      },
      activitiesForDate: (date) => {
        const dayName = DAY_NAMES[new Date(`${date}T00:00:00`).getDay()]
        return activities
          .filter(
            (a) =>
              !a.paused &&
              a.days.includes(dayName) &&
              a.startDate <= date &&
              (!a.endDate || a.endDate >= date),
          )
          .sort((a, b) => a.time.localeCompare(b.time))
      },
      isCompleted: (activityId, date) =>
        completions.some(
          (c) => c.activityId === activityId && c.date === date && c.completed,
        ),
    }),
    [activities, completions, userId],
  )

  return <RoutineContext.Provider value={value}>{children}</RoutineContext.Provider>
}

export function useRoutine(): RoutineState {
  const ctx = useContext(RoutineContext)
  if (!ctx) throw new Error('useRoutine must be used inside RoutineProvider')
  return ctx
}

export { toLocalIso, DAY_NAMES }
