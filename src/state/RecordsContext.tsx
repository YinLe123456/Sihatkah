import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

export type RecordCategory =
  | 'glucose'
  | 'bloodPressure'
  | 'cholesterol'
  | 'medication'
  | 'meal'
  | 'sleep'
  | 'weight'
  | 'activity'
  | 'symptoms'
  | 'note'

/** One lipid panel test result. All concentrations in mmol/L; convert to
 *  mg/dL only at display time (see lipidToMgDl). */
export interface LipidPanel {
  totalCholesterol?: number | null
  ldl?: number | null
  hdl?: number | null
  triglycerides?: number | null
  /** Derived as totalCholesterol − hdl when both are present. */
  nonHdl?: number | null
  /** 'fasting' | 'non-fasting' | 'unknown' */
  fasting?: 'fasting' | 'non-fasting' | 'unknown'
  /** Lab's printed reference ranges, captured verbatim from the report. */
  labRanges?: string
  notes?: string
  /** True when the panel came from a lab report photo (method: 'ai'). */
  extractedFromReport?: boolean
}

const MMOL_PER_MGDL_CHOL = 0.02586 // total cholesterol, LDL, HDL, non-HDL
const MMOL_PER_MGDL_TG = 0.01129 // triglycerides

/** Convert a cholesterol-type concentration mmol/L → mg/dL (rounded 1dp). */
export function lipidToMgDl(value: number, kind: 'cholesterol' | 'triglycerides'): number {
  const factor = kind === 'triglycerides' ? 1 / MMOL_PER_MGDL_TG : 1 / MMOL_PER_MGDL_CHOL
  return Math.round(value * factor * 10) / 10
}

/** Convert a cholesterol-type concentration mg/dL → mmol/L (rounded 2dp). */
export function lipidToMmol(value: number, kind: 'cholesterol' | 'triglycerides'): number {
  const factor = kind === 'triglycerides' ? MMOL_PER_MGDL_TG : MMOL_PER_MGDL_CHOL
  return Math.round(value * factor * 100) / 100
}

/** Derive non-HDL = total cholesterol − HDL (null unless both present). */
export function deriveNonHdl(panel: LipidPanel): number | null {
  const tc = panel.totalCholesterol
  const hdl = panel.hdl
  if (tc == null || hdl == null) return null
  return Math.round((tc - hdl) * 100) / 100
}

export interface MealNutrition {
  kcal: number | null
  satfat?: number | null
  /** Dietary trans fat (g) — from verified reference data when available. */
  transfat?: number | null
  /** Dietary cholesterol (mg) — food content, NOT a blood measurement. */
  dietaryCholesterol?: number | null
  reliable?: boolean
  partial?: boolean
  sources?: string[]
  scanId?: string
  /** Clarification answers confirmed by the user (question → answer). */
  clarifications?: Record<string, string>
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
  /** WHO <10%-energy free sugar estimate; null when not determinable. */
  freeSugar?: number | null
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
  /** Estimated nutrition for meal records; lipid panel JSON for cholesterol. */
  nutrition?: MealNutrition
  /** Structured lipid panel for cholesterol records. */
  lipidPanel?: LipidPanel
}

export const categoryMeta: Record<
  RecordCategory,
  { label: string; group: 'health' | 'food' | 'medication' | 'lifestyle' }
> = {
  glucose: { label: 'Blood glucose', group: 'health' },
  bloodPressure: { label: 'Blood pressure', group: 'health' },
  cholesterol: { label: 'Cholesterol / Lipid profile', group: 'health' },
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
  loadError: string | null
  loading: boolean
  retry: () => void
  addRecord: (record: Omit<DiaryRecord, 'id'>) => Promise<boolean>
  updateRecord: (id: string, patch: Partial<Omit<DiaryRecord, 'id'>>) => Promise<boolean>
  deleteRecord: (id: string) => Promise<boolean>
}

const RecordsContext = createContext<RecordsState | null>(null)

export function RecordsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [records, setRecords] = useState<DiaryRecord[]>([])
  const userId = user?.id
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  /* Load records for the signed-in user. */
  useEffect(() => {
    setLoadError(null)
    setLoading(!!userId)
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
        setLoading(false)
        if (error) { setLoadError('Health records could not be loaded.'); return }
        const rows: DiaryRecord[] = (data ?? []).map((r) => ({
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
          lipidPanel:
            r.category === 'cholesterol' && r.nutrition && typeof r.nutrition === 'object'
              ? (r.nutrition as unknown as LipidPanel)
              : undefined,
        }))
        setRecords(rows)
      })
    return () => {
      cancelled = true
    }
  }, [userId, revision])

  const value = useMemo<RecordsState>(
    () => ({
      records, loadError, loading, retry: () => setRevision(n => n + 1),
      addRecord: async (record) => {
        if (!userId) return false
        const id = crypto.randomUUID()
        // Cholesterol records store the lipid panel as the nutrition jsonb
        // (no schema change needed); meal records keep meal nutrition there.
        const nutritionJson =
          record.category === 'cholesterol'
            ? record.lipidPanel ?? null
            : record.nutrition ?? null
        const { data, error } = await supabase.from('health_records').insert({
          id, user_id:userId, category:record.category, title:record.title,
          recorded_date:record.date, recorded_time:record.time, value:record.value ?? null,
          unit:record.unit ?? null, description:record.description, context:record.context ?? null,
          method:record.method, nutrition:nutritionJson,
        }).select('id,user_id')
        if (error || !data?.some(row => row.id === id && row.user_id === userId)) { console.error('[records] insert not confirmed:',error?.message ?? 'No matching saved row'); return false }
        setRecords(prev=>[{...record,id},...prev])
        return true
      },
      updateRecord: async (id, patch) => {
        if (!userId) return false
        const { error } = await supabase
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
            nutrition:
              (patch.category ?? (patch.lipidPanel ? 'cholesterol' : undefined)) === 'cholesterol'
                ? patch.lipidPanel ?? patch.nutrition
                : patch.nutrition,
          })
          .eq('id', id)
          .eq('user_id', userId)
        if (error) { window.alert('Record update failed. Please retry.'); return false }
        setRecords(prev => prev.map(r => r.id === id ? {...r, ...patch} : r))
        return true
      },
      deleteRecord: async (id) => {
        if (!userId) return false
        const { error } = await supabase.from('health_records').delete().eq('id', id).eq('user_id', userId)
        if (error) { window.alert('Record deletion failed. Please retry.'); return false }
        setRecords(prev => prev.filter(r => r.id !== id))
        return true
      },
    }),
    [records, userId, loadError, loading],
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
