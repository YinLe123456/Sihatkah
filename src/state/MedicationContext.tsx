import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { useRecords } from './RecordsContext'

export interface MedicationSchedule {
  id: string
  name: string
  type: string
  dosage: string
  unit: string
  frequency: string
  times: string[]
  days: string[]
  startDate: string
  endDate?: string
  mealInstruction: string
  reminders: boolean
  reminderTiming: string
  notes?: string
  archived?: boolean
}

export interface MedicationIntake {
  id: string
  scheduleId: string
  /** ISO date */
  date: string
  scheduledTime: string
  actualTime?: string
  status: 'taken' | 'missed'
  note?: string
}

export type DoseStatus = 'upcoming' | 'due' | 'taken' | 'overdue' | 'missed'

const toLocalIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const nowTimeStr = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}


interface MedicationState {
  schedules: MedicationSchedule[]
  intakes: MedicationIntake[]
  addSchedule: (s: Omit<MedicationSchedule, 'id' | 'archived'>) => void
  updateSchedule: (id: string, patch: Partial<Omit<MedicationSchedule, 'id'>>) => void
  archiveSchedule: (id: string) => void
  deleteSchedule: (id: string) => void
  /** Records (or updates) an intake; prevents duplicates; mirrors to the Health Diary. */
  recordIntake: (
    scheduleId: string,
    date: string,
    scheduledTime: string,
    status: 'taken' | 'missed',
    actualTime?: string,
    note?: string,
  ) => void
  /** Doses scheduled today (active schedules only). */
  todayDoses: { schedule: MedicationSchedule; time: string; intake?: MedicationIntake; status: DoseStatus }[]
  dosesForDate: (
    date: string,
  ) => { schedule: MedicationSchedule; time: string; intake?: MedicationIntake; status: DoseStatus }[]
}

const MedicationContext = createContext<MedicationState | null>(null)

export function MedicationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { records, addRecord, updateRecord } = useRecords()
  const [schedules, setSchedules] = useState<MedicationSchedule[]>([])
  const [intakes, setIntakes] = useState<MedicationIntake[]>([])
  const userId = user?.id

  /* Load schedules + intakes for the signed-in user. */
  useEffect(() => {
    if (!userId) {
      setSchedules([])
      setIntakes([])
      return
    }
    setSchedules([])
    setIntakes([])
    let cancelled = false
    void supabase
      .from('medications')
      .select('*')
      .eq('user_id', userId)
      .then(({ data }: { data: any[]; error: { message: string } | null }) => {
        if (cancelled) return
        const rows: MedicationSchedule[] = (data ?? []).map((m) => ({
          id: m.id,
          name: m.name,
          type: m.type,
          dosage: m.dosage,
          unit: m.unit,
          frequency: m.frequency,
          times: m.times ?? [],
          days: m.days ?? [],
          startDate: m.start_date,
          endDate: m.end_date ?? undefined,
          mealInstruction: m.meal_instruction,
          reminders: m.reminders,
          reminderTiming: m.reminder_timing,
          notes: m.notes ?? undefined,
          archived: m.archived,
        }))
        setSchedules(rows)
      })
    void supabase
      .from('medication_intakes')
      .select('*')
      .eq('user_id', userId)
      .then(({ data }: { data: any[]; error: { message: string } | null }) => {
        if (cancelled) return
        setIntakes(
          (data ?? []).map((i) => ({
            id: i.id,
            scheduleId: i.medication_id,
            date: i.intake_date,
            scheduledTime: i.scheduled_time.slice(0, 5),
            actualTime: i.actual_time ? i.actual_time.slice(0, 5) : undefined,
            status: i.status,
            note: i.note ?? undefined,
          })),
        )
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const value = useMemo<MedicationState>(() => {
    function intakeFor(scheduleId: string, date: string, time: string) {
      return intakes.find(
        (i) => i.scheduleId === scheduleId && i.date === date && i.scheduledTime === time,
      )
    }

    function doseStatus(scheduleId: string, time: string, date: string): DoseStatus {
      const intake = intakeFor(scheduleId, date, time)
      if (intake?.status === 'taken') return 'taken'
      if (intake?.status === 'missed') return 'missed'
      if (date !== toLocalIso(new Date())) return date < toLocalIso(new Date()) ? 'overdue' : 'upcoming'
      const diff = minutes(time) - minutes(nowTimeStr())
      if (diff < -60) return 'overdue'
      if (diff <= 30) return 'due'
      return 'upcoming'
    }

    function dosesForDate(date: string) {
      const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(`${date}T12:00:00`).getDay()]
      const active = schedules.filter(s=>!s.archived && s.startDate <= date && (!s.endDate || s.endDate >= date) && (s.days.length===0 || s.days.includes(day)))
      return active
        .flatMap((schedule) =>
          schedule.times.map((time) => ({
            schedule,
            time,
            intake: intakeFor(schedule.id, date, time),
            status: doseStatus(schedule.id, time, date),
          })),
        )
        .sort((a, b) => a.time.localeCompare(b.time))
    }

    return {
      schedules,
      intakes,
      addSchedule: (s) => {
        const optimistic: MedicationSchedule = { ...s, id: crypto.randomUUID(), archived: false }
        setSchedules((prev) => [...prev, optimistic])
        if (!userId) return
        void supabase
          .from('medications')
          .insert({
            id: optimistic.id,
            user_id: userId,
            name: s.name,
            type: s.type,
            dosage: s.dosage,
            unit: s.unit,
            frequency: s.frequency,
            times: s.times,
            days: s.days,
            start_date: s.startDate,
            end_date: s.endDate ?? null,
            meal_instruction: s.mealInstruction,
            reminders: s.reminders,
            reminder_timing: s.reminderTiming,
            notes: s.notes ?? null,
          })
          .select('id')
          .then(({ data, error }) => {
            if (error) { setSchedules(prev => prev.filter(x => x.id !== optimistic.id)); console.error("Schedule save failed", error.message); return }
            const row = (data as { id: string }[] | null)?.[0]
            if (row) {
              setSchedules((prev) =>
                prev.map((x) => (x.id === optimistic.id ? { ...x, id: row.id } : x)),
              )
            }
          })
      },
      updateSchedule: (id, patch) => {
        setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase
          .from('medications')
          .update({
            name: patch.name,
            type: patch.type,
            dosage: patch.dosage,
            unit: patch.unit,
            frequency: patch.frequency,
            times: patch.times,
            days: patch.days,
            start_date: patch.startDate,
            end_date: patch.endDate ?? null,
            meal_instruction: patch.mealInstruction,
            reminders: patch.reminders,
            reminder_timing: patch.reminderTiming,
            notes: patch.notes ?? null,
            archived: patch.archived,
          })
          .eq('id', id)
          .eq('user_id', userId)
      },
      archiveSchedule: (id) => {
        setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, archived: true } : s)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('medications').update({ archived: true }).eq('id', id).eq('user_id', userId)
      },
      deleteSchedule: (id) => {
        setSchedules((prev) => prev.filter((s) => s.id !== id))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('medications').delete().eq('id', id).eq('user_id', userId)
      },
      recordIntake: (scheduleId, date, scheduledTime, status, actualTime, note) => {
        const schedule = schedules.find((s) => s.id === scheduleId)
        // Prevent duplicates: update the existing intake instead of adding again.
        const existing = intakes.find(
          (i) =>
            i.scheduleId === scheduleId && i.date === date && i.scheduledTime === scheduledTime,
        )
        if (existing) {
          setIntakes((prev) =>
            prev.map((i) =>
              i.id === existing.id ? { ...i, status, actualTime, note } : i,
            ),
          )
        } else {
          setIntakes((prev) => [
            ...prev,
            {
              id: `tmp-intake-${Date.now()}`,
              scheduleId,
              date,
              scheduledTime,
              actualTime,
              status,
              note,
            },
          ])
        }
        if (userId && !scheduleId.startsWith('tmp-')) {
          const row = {
            user_id: userId,
            medication_id: scheduleId,
            intake_date: date,
            scheduled_time: scheduledTime,
            actual_time: actualTime ?? null,
            status,
            note: note ?? null,
          }
          void supabase
            .from('medication_intakes')
            .upsert(row, { onConflict: 'medication_id,intake_date,scheduled_time' })
        }
        // Mirror into the Health Diary (also feeds Health Insights).
        const marker = `med:${scheduleId}:${date}:${scheduledTime}`
        const diaryRecord = records.find((r) => r.context === marker)
        const diaryPayload = {
          category: 'medication' as const,
          title: schedule ? schedule.name : 'Medication',
          value: schedule ? `1 dose (${schedule.dosage}${schedule.unit})` : '1 dose',
          description:
            status === 'taken'
              ? `Taken${actualTime ? ` at ${actualTime}` : ''}${note ? ` · ${note}` : ''}`
              : 'Marked as missed',
          context: marker,
          method: 'manual' as const,
        }
        if (diaryRecord) {
          updateRecord(diaryRecord.id, { ...diaryPayload, time: actualTime ?? scheduledTime })
        } else {
          addRecord({ date, time: actualTime ?? scheduledTime, ...diaryPayload })
        }
      },
      todayDoses: dosesForDate(toLocalIso(new Date())),
      dosesForDate,
    }
  }, [schedules, intakes, records, addRecord, updateRecord, userId])

  return <MedicationContext.Provider value={value}>{children}</MedicationContext.Provider>
}

export function useMedication(): MedicationState {
  const ctx = useContext(MedicationContext)
  if (!ctx) throw new Error('useMedication must be used inside MedicationProvider')
  return ctx
}
