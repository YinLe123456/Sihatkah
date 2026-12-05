import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useOnboarding } from './OnboardingContext'
import { useAuth } from './AuthContext'
import { useRecords } from './RecordsContext'
import { useMedication } from './MedicationContext'
import { assessGlucose, assessBloodPressure, assessLipids, isRepeatedElevation } from '../services/healthAssessment'

export type NotificationKind = 'nutrition' | 'medication' | 'routine'

export interface AppNotification {
  /** Stable key — prevents duplicate alerts for the same nutrient/day/source. */
  id: string
  kind: NotificationKind
  title: string
  body: string
  date: string
  time: string
  read: boolean
  linkTo: string
}

interface NotificationsState {
  notifications: AppNotification[]
  unreadCount: number
  markRead: (id: string) => void
  markAllRead: () => void
  dismiss: (id: string) => void
}

const NotificationsContext = createContext<NotificationsState | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { profile, targets } = useOnboarding()
  const { user } = useAuth()
  const { records } = useRecords()
  const { todayDoses } = useMedication()
  const [dismissed, setDismissed] = useState<string[]>([])
  const [readIds, setReadIds] = useState<string[]>([])
  const userId = user?.id

  /* Load previously read/dismissed alert keys so markers survive refresh. */
  useEffect(() => {
    if (!userId) {
      setDismissed([])
      setReadIds([])
      return
    }
    setDismissed([]); setReadIds([])
    let cancelled = false
    void supabase
      .from('notification_states')
      .select('alert_key, state')
      .eq('user_id', userId)
      .then(({ data }) => {
        if (cancelled || !data) return
        setDismissed(data.filter((r) => r.state === 'dismissed').map((r) => r.alert_key))
        setReadIds(data.filter((r) => r.state === 'read').map((r) => r.alert_key))
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  /** Persist an alert marker; failures surface an alert (markers are the only
   *  record of read/dismissed state — they must not be silently dropped). */
  function persistState(alertKey: string, state: 'read' | 'dismissed') {
    if (!userId) return
    void supabase
      .from('notification_states')
      .upsert(
        { user_id: userId, alert_key: alertKey, state },
        { onConflict: 'user_id,alert_key' },
      )
      .then(({ error }) => {
        if (error) window.alert('Notification status could not be saved. Please retry.')
      })
  }

  const notifications = useMemo<AppNotification[]>(() => {
    const result: AppNotification[] = []
    const today = (() => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })()
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

    const push = (n: AppNotification) => {
      // Dedupe: one alert per nutrient + date (or dose + date).
      if (!result.some((x) => x.id === n.id)) result.push(n)
    }

    if (profile.nutritionAlerts !== false) {
      const general = targets
      const todayMeals = records.filter((r) => r.date === today && r.category === 'meal' && r.nutrition)
      const reliableMeals = records.filter(r=>r.date===today && r.category==='meal').every(r=>r.nutrition && (r.method !== 'ai' || r.nutrition.reliable === true) && r.nutrition.carbs != null && r.nutrition.sodium != null)
      const totals = todayMeals.reduce(
        (acc, r) => {
          acc.carbs = acc.carbs === null && r.nutrition!.carbs == null ? null : (acc.carbs ?? 0) + (r.nutrition!.carbs ?? 0)
          acc.sodium = acc.sodium === null && r.nutrition!.sodium == null ? null : (acc.sodium ?? 0) + (r.nutrition!.sodium ?? 0)
          return acc
        },
        { carbs: null as number | null, sodium: null as number | null },
      )

      const carbsTarget = general.find((t) => t.key === 'carbs')?.value ?? null
      const sodiumTarget = general.find((t) => t.key === 'sodium')?.value ?? null

      if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs > carbsTarget) {
        push({
          id: `nutrition-carbs-exceeded-${today}`,
          kind: 'nutrition',
          title: 'Carbohydrates above your target',
          body: `Estimated ${Math.round(totals.carbs)} g vs your ${carbsTarget} g reference for today. These are approximations, not measurements.`,
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/food-diary',
        })
      } else if (reliableMeals && targets.some(t=>t.key==='carbs' && ['professional','user-defined'].includes(t.source)) && carbsTarget && totals.carbs !== null && totals.carbs >= carbsTarget * 0.8) {
        push({
          id: `nutrition-carbs-approaching-${today}`,
          kind: 'nutrition',
          title: 'Carbohydrates approaching your target',
          body: `Estimated ${Math.round(totals.carbs)} g is near your ${carbsTarget} g reference.`,
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/food-diary',
        })
      }
      if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium > sodiumTarget) {
        push({
          id: `nutrition-sodium-exceeded-${today}`,
          kind: 'nutrition',
          title: 'Sodium above the general reference',
          body: `Estimated ${Math.round(totals.sodium)} mg exceeds the ${sodiumTarget} mg general adult reference (WHO/MOH). No food is "unhealthy" on its own.`,
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/food-diary',
        })
      } else if (reliableMeals && sodiumTarget && totals.sodium !== null && totals.sodium >= sodiumTarget * 0.8) {
        push({
          id: `nutrition-sodium-approaching-${today}`,
          kind: 'nutrition',
          title: 'Sodium approaching the general reference',
          body: `Estimated ${Math.round(totals.sodium)} mg is near the ${sodiumTarget} mg general adult reference (WHO/MOH).`,
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/food-diary',
        })
      }
      // Saturated fat awareness for high-cholesterol users (satfat target is
      // a general WHO/MOH reference — always available when configured).
      const satfatTarget = targets.find((t) => t.key === 'satfat')?.value ?? null
      const satfatSum = todayMeals.reduce((sum, r) => sum + (r.nutrition?.satfat ?? 0), 0)
      if (profile.conditions.includes('cholesterol') && satfatTarget && satfatSum > satfatTarget) {
        push({
          id: `nutrition-satfat-exceeded-${today}`,
          kind: 'nutrition',
          title: 'Saturated fat above your reference',
          body: `Estimated ${Math.round(satfatSum)} g vs the ${satfatTarget} g reference. Limiting saturated fat supports healthy cholesterol — general guidance, not medical advice.`,
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/food-diary',
        })
      }
      const sugarTarget = targets.find(t => t.key === 'sugar' && ['user-defined','professional'].includes(t.source))?.value
      const sugarKnown = todayMeals.length > 0 && records.filter(r=>r.date===today && r.category==='meal').every(r=>r.nutrition?.sugar != null && (r.method!=='ai' || r.nutrition.reliable===true))
      if (sugarTarget && sugarKnown) {
        const sugar = todayMeals.reduce((sum,r)=>sum+(r.nutrition?.sugar ?? 0),0)
        if (sugar >= 0.8*sugarTarget) push({id:`nutrition-sugar-${today}-${sugar>=sugarTarget?'reached':'near'}`,kind:'nutrition',title:sugar>=sugarTarget?'Total sugar reference reached':'Approaching total sugar reference',body:`Recorded total sugar: ${Math.round(sugar*10)/10} g of your ${sugarTarget} g configured reference.`,date:today,time:nowTime,read:false,linkTo:'/food-diary'})
      }
    }

    // Health measurement assessments (deterministic, from saved vitals).
    // Deduplicated by the record's id so refreshes never duplicate alerts.
    const vitalRecords = records
      .filter((r) => (r.category === 'glucose' || r.category === 'bloodPressure' || r.category === 'cholesterol') && (r.value || r.lipidPanel))
      .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))
      .slice(0, 10)
    const assessments = vitalRecords.map((r) => {
      try {
        if (r.category === 'cholesterol') {
          const p = r.lipidPanel
          if (!p) return null
          return { record: r, result: assessLipids({
            totalCholesterol: p.totalCholesterol,
            ldl: p.ldl,
            hdl: p.hdl,
            triglycerides: p.triglycerides,
            nonHdl: p.nonHdl,
            fasting: p.fasting,
            professionalLdlTarget: profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : undefined,
            sex: profile.sex,
            labRanges: p.labRanges,
          }) }
        }
        if (r.category === 'glucose') {
          const mmol = Number(r.value)
          if (!Number.isFinite(mmol)) return null
          const context = /fast/i.test(r.context ?? '') ? 'fasting' : /after/i.test(r.context ?? '') ? 'after-meal' : /before/i.test(r.context ?? '') ? 'before-meal' : 'random'
          return { record: r, result: assessGlucose({ mmolL: mmol, context: context as 'fasting' | 'before-meal' | 'after-meal' | 'random' }) }
        }
        const [s, d] = (r.value ?? '').split('/').map(Number)
        if (!Number.isFinite(s) || !Number.isFinite(d)) return null
        return { record: r, result: assessBloodPressure({ systolic: s, diastolic: d, setting: 'home' }) }
      } catch { return null }
    }).filter(Boolean) as Array<{ record: typeof vitalRecords[number]; result: ReturnType<typeof assessGlucose> }>
    const glucoseAssessments = assessments.filter((a) => a.record.category === 'glucose').map((a) => a.result)
    const bpAssessments = assessments.filter((a) => a.record.category === 'bloodPressure').map((a) => a.result)
    for (const a of assessments) {
      const sev = a.result.severity
      if (sev === 'info') continue // normal readings do not notify
      const kind = a.record.category === 'glucose' ? 'glucose' : a.record.category === 'cholesterol' ? 'lipid panel' : 'blood pressure'
      push({
        id: `vital-${a.record.id}-${a.result.status}`,
        kind: a.record.category === 'medication' ? 'medication' : 'nutrition',
        title: a.result.title,
        body: `${kind.charAt(0).toUpperCase() + kind.slice(1)} result from ${a.record.date}: ${a.result.explanation}`,
        date: a.record.date,
        time: a.record.time,
        read: false,
        linkTo: '/diary',
      })
    }
    const lipidAssessments = assessments.filter((a) => a.record.category === 'cholesterol').map((a) => a.result)
    if (isRepeatedElevation(lipidAssessments, 'cholesterol')) {
      push({
        id: `vital-lipids-repeated-` + today,
        kind: 'nutrition',
        title: 'Repeated elevated lipid results',
        body: 'Several recent lipid results are above the general reference. Consider discussing the pattern with your healthcare professional.',
        date: today,
        time: nowTime,
        read: false,
        linkTo: '/diary',
      })
    }
    // Periodic blood test reminder: no lipid panel in the last 3 months for
    // users tracking cholesterol (deduped per day).
    if (profile.conditions.includes('cholesterol')) {
      const lastLipid = records
        .filter((r) => r.category === 'cholesterol' && r.lipidPanel)
        .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`))[0]
      const lastDate = lastLipid?.date
      const threeMonthsAgo = (() => {
        const d = new Date()
        d.setMonth(d.getMonth() - 3)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      })()
      if (!lastDate || lastDate < threeMonthsAgo) {
        push({
          id: `lipid-reminder-${today}`,
          kind: 'nutrition',
          title: 'Time for a cholesterol check?',
          body: lastDate
            ? `Your last lipid panel was recorded on ${lastDate}. Periodic blood tests help track cholesterol over time — ask your healthcare professional how often yours should be.`
            : 'No lipid panel recorded yet. A periodic blood test tracks LDL, HDL, total cholesterol and triglycerides over time.',
          date: today,
          time: nowTime,
          read: false,
          linkTo: '/diary',
        })
      }
    }
    if (isRepeatedElevation(glucoseAssessments, 'glucose')) {
      push({
        id: `vital-glucose-repeated-` + today,
        kind: 'nutrition',
        title: 'Repeated elevated glucose readings',
        body: 'Several recent glucose readings are above the usual reference. Consider discussing the pattern with your healthcare professional.',
        date: today,
        time: nowTime,
        read: false,
        linkTo: '/diary',
      })
    }
    if (isRepeatedElevation(bpAssessments, 'bloodPressure')) {
      push({
        id: `vital-bp-repeated-` + today,
        kind: 'nutrition',
        title: 'Repeated elevated blood pressure readings',
        body: 'Several recent blood pressure readings are elevated. Consider arranging a professional review.',
        date: today,
        time: nowTime,
        read: false,
        linkTo: '/diary',
      })
    }

    // Medication reminders from prescribed schedules (upcoming, not taken).
    for (const dose of todayDoses) {
      if (!dose.schedule.reminders || dose.status === 'taken' || dose.status === 'upcoming') continue
      push({
        id: `medication-${dose.schedule.id}-${dose.time}-${today}`,
        kind: 'medication',
        title: `${dose.schedule.name} scheduled`,
        body: `${dose.schedule.dosage}${dose.schedule.unit} scheduled at ${dose.time}${dose.schedule.mealInstruction !== 'No specific instructions' ? ` · ${dose.schedule.mealInstruction}` : ''}.`,
        date: today,
        time: dose.time,
        read: false,
        linkTo: '/medication',
      })
    }

    return result.filter((n) => !dismissed.includes(n.id))
  }, [profile, targets, records, todayDoses, dismissed])

  const withRead = useMemo(
    () => notifications.map((n) => ({ ...n, read: readIds.includes(n.id) || n.read })),
    [notifications, readIds],
  )

  const value = useMemo<NotificationsState>(
    () => ({
      notifications: withRead,
      unreadCount: withRead.filter((n) => !n.read).length,
      markRead: (id) => {
        setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
        persistState(id, 'read')
      },
      markAllRead: () => {
        setReadIds(withRead.map((n) => n.id))
        for (const n of withRead) persistState(n.id, 'read')
      },
      dismiss: (id) => {
        setDismissed((prev) => (prev.includes(id) ? prev : [...prev, id]))
        persistState(id, 'dismissed')
      },
    }),
    [withRead],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications(): NotificationsState {
  const ctx = useContext(NotificationsContext)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationsProvider')
  return ctx
}
