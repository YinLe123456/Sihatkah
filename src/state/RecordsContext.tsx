import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

export type RecordCategory =
  | 'glucose'
  | 'bloodPressure'
  | 'medication'
  | 'meal'
  | 'sleep'
  | 'weight'
  | 'activity'
  | 'symptoms'
  | 'note'

export interface MealNutrition {
  kcal: number | null
  satfat?: number | null
  reliable?: boolean
  partial?: boolean
  sources?: string[]
  scanId?: string
  /** Guideline-based assessment (glucose/BP/weight/temp) — structured, never
   *  appended to the description. Stored inside nutrition JSON. */
  assessment?: {
    status: string
    severity: 'info' | 'attention' | 'warning' | 'urgent'
    title: string
    explanation: string
    nextSteps: string[]
    urgent: boolean
    source: string
  }
  carbs?: number | null
  sugar?: number | null
  protein?: number | null
  fat?: number | null
  fibre?: number | null
  sodium?: number | null
}

export interface DiaryRecord {
  id: string
  /** ISO date, e.g. 2026-12-01 */
  date: string
  /** 24h "HH:MM" */
  time: string
  category: RecordCategory
  title: string
  value?: string
  unit?: string
  description: string
  context?: string
  method: 'voice' | 'manual' | 'ai'
  /** Estimated nutrition for meal records. */
  nutrition?: MealNutrition
}

export const categoryMeta: Record<
  RecordCategory,
  { label: string; group: 'health' | 'food' | 'medication' | 'lifestyle' }
> = {
  glucose: { label: 'Blood glucose', group: 'health' },
  bloodPressure: { label: 'Blood pressure', group: 'health' },
  medication: { label: 'Medication', group: 'medication' },
  meal: { label: 'Food & drinks', group: 'food' },
  sleep: { label: 'Sleep', group: 'lifestyle' },
  weight: { label: 'Body weight', group: 'health' },
  activity: { label: 'Physical activity', group: 'lifestyle' },
  symptoms: { label: 'Symptoms', group: 'health' },
  note: { label: 'Health note', group: 'health' },
}

interface RecordsState {
  records: DiaryRecord[]
  addRecord: (record: Omit<DiaryRecord, 'id'>) => Promise<boolean>
  updateRecord: (id: string, patch: Partial<Omit<DiaryRecord, 'id'>>) => void
  deleteRecord: (id: string) => void
}

const RecordsContext = createContext<RecordsState | null>(null)

export function RecordsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [records, setRecords] = useState<DiaryRecord[]>([])
  const userId = user?.id

  /* Load records for the signed-in user. */
  useEffect(() => {
    if (!userId) {
      setRecords([])
      return
    }
    let cancelled = false
    setRecords([])
    supabase
      .from('health_records')
      .select('*')
      .eq('user_id', userId)
      .order('recorded_date', { ascending: false })
      .order('recorded_time', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) { console.error('[records] load failed:', error.message); return }
        const rows: DiaryRecord[] = (data ?? []).map((r: any) => ({
          id: r.id,
          date: r.recorded_date,
          time: r.recorded_time.slice(0, 5),
          category: r.category,
          title: r.title,
          value: r.value ?? undefined,
          unit: r.unit ?? undefined,
          description: r.description ?? '',
          context: r.context ?? undefined,
          method: r.method,
          nutrition: r.nutrition ?? undefined,
        }))
        setRecords(rows)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const value = useMemo<RecordsState>(
    () => ({
      records,
      addRecord: async (record) => {
        if (!userId) return false
        const id = crypto.randomUUID()
        const { error } = await supabase.from('health_records').insert({
          id, user_id:userId, category:record.category, title:record.title,
          recorded_date:record.date, recorded_time:record.time, value:record.value ?? null,
          unit:record.unit ?? null, description:record.description, context:record.context ?? null,
          method:record.method, nutrition:record.nutrition ?? null,
        })
        if (error) { console.error('[records] insert failed:',error.message); return false }
        setRecords(prev=>[{...record,id},...prev])
        return true
      },
      updateRecord: (id, patch) => {
        setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
        if (!userId || id.startsWith('tmp-')) return
        void supabase
          .from('health_records')
          .update({
            category: patch.category,
            title: patch.title,
            recorded_date: patch.date,
            recorded_time: patch.time,
            value: patch.value,
            unit: patch.unit,
            description: patch.description,
            context: patch.context,
            method: patch.method,
            nutrition: patch.nutrition,
          })
          .eq('id', id)
          .eq('user_id', userId)
      },
      deleteRecord: (id) => {
        setRecords((prev) => prev.filter((r) => r.id !== id))
        if (!userId || id.startsWith('tmp-')) return
        void supabase.from('health_records').delete().eq('id', id).eq('user_id', userId)
      },
    }),
    [records, userId],
  )

  return <RecordsContext.Provider value={value}>{children}</RecordsContext.Provider>
}

export function useRecords(): RecordsState {
  const ctx = useContext(RecordsContext)
  if (!ctx) throw new Error('useRecords must be used inside RecordsProvider')
  return ctx
}

/** Group records recorded close together in time (within 45 minutes). */
export function groupConnectedRecords(records: DiaryRecord[]): DiaryRecord[][] {
  const sorted = [...records].sort((a, b) => a.time.localeCompare(b.time))
  const groups: DiaryRecord[][] = []
  for (const record of sorted) {
    const last = groups[groups.length - 1]
    if (last) {
      const lastEnd = last[last.length - 1]
      const [lh, lm] = lastEnd.time.split(':').map(Number)
      const [rh, rm] = record.time.split(':').map(Number)
      if (rh * 60 + rm - (lh * 60 + lm) <= 45) {
        last.push(record)
        continue
      }
    }
    groups.push([record])
  }
  return groups
}
