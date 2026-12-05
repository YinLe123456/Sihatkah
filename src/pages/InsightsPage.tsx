import { useMemo, useState } from 'react'
import {
  Droplet,
  HeartPulse,
  ScanLine,
  Sparkles,
  Utensils,
  TestTube2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from 'recharts'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import type { DiaryRecord } from '../state/RecordsContext'

type RangeKey = 'today' | '7d' | '30d' | '3m' | '6m' | '12m' | 'custom'
type Tab = 'health' | 'nutrition' | 'connections'

const rangeLabels: Record<Exclude<RangeKey, 'custom'>, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
}

function dateRange(range: RangeKey, customDays: number) {
  const days = range === '30d' ? 30 : range === '3m' ? 90 : range === '6m' ? 180 : range === '12m' ? 365 : range === 'custom' ? customDays : range === 'today' ? 1 : 7
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - (days - 1))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end), days }
}

function inRange(record: DiaryRecord, start: string, end: string) {
  return record.date >= start && record.date <= end
}

/** Line/area chart card. */
function TrendChart({
  title,
  unit,
  data,
  color = '#35658F',
  target,
}: {
  title: string
  unit: string
  data: { label: string; value: number | null }[]
  color?: string
  target?: number | null
}) {
  const hasAnyValue = data.some((d) => d.value !== null)
  return (
    <div className="rounded-card bg-white p-4 shadow-card">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-extrabold text-ink">{title}</h3>
        <span className="text-xs font-bold text-ink-soft">{unit}</span>
      </div>
      <div className="h-36">
        {hasAnyValue ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }} />
            <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
            <Tooltip
              contentStyle={{ borderRadius: 12, border: '1px solid #E5E7EB', fontSize: 12, fontWeight: 700 }}
              formatter={(v) => [`${String(v)} ${unit}`, title]}
            />
            {target != null && <ReferenceLine y={target} stroke="#F2C5AC" strokeDasharray="6 4" />}
            <Area type="monotone" dataKey="value" stroke={color} fill={color} fillOpacity={0.15} strokeWidth={2.5} dot={{ r: 4, fill: color, strokeWidth: 0 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center" role="status">
            <p className="text-sm font-bold text-ink-soft">
              No readings in this period yet — record one and the trend will appear.
            </p>
          </div>
        )}
      </div>
      {target != null && (
        <p className="text-[11px] font-bold text-ink-soft">Dashed line: your target reference</p>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  when,
  sample,
}: {
  icon: LucideIcon
  label: string
  value: string
  unit: string
  when: string
  sample: number
}) {
  return (
    <div className="rounded-card bg-white p-4 shadow-card">
      <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600" aria-hidden="true">
        <Icon size={19} strokeWidth={2} />
      </span>
      <p className="text-xs font-semibold text-ink-soft">{label}</p>
      <p className="mt-0.5 text-xl font-extrabold text-ink">
        {value}
        <span className="text-xs font-bold text-ink-soft"> {unit}</span>
      </p>
      <p className="text-[11px] text-ink-soft">
        {when} · {sample} {sample === 1 ? 'reading' : 'readings'}
      </p>
    </div>
  )
}

export default function InsightsPage() {
  const { targets, profile } = useOnboarding()
  const { records, loadError, loading, retry } = useRecords()
  const [range, setRange] = useState<RangeKey>('7d')
  const [customDays, setCustomDays] = useState(14)
  const [tab, setTab] = useState<Tab>('health')
  const [summary, setSummary] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const { start, end, days } = useMemo(() => dateRange(range, customDays), [range, customDays])

  const rangeRecords = records.filter((r) => inRange(r, start, end))
  const glucose = rangeRecords.filter((r) => r.category === 'glucose' && r.value)
  const bp = rangeRecords.filter((r) => r.category === 'bloodPressure' && r.value)
  const lipids = rangeRecords.filter((r) => r.category === 'cholesterol' && r.lipidPanel)
  const meals = rangeRecords.filter((r) => r.category === 'meal' && r.nutrition)

  const refFor = (key: string) => targets.find(t=>t.key===key)?.value ?? null
  const carbsTarget = refFor('carbs')
  const sodiumTarget = refFor('sodium')
  const satfatTarget = refFor('satfat')
  const kcalTarget = refFor('calories')

  const avg = (list: number[]) =>
    list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null

  const glucoseValues = glucose.map((g) => (g.unit === 'mg/dL' ? Number(g.value)/18.0182 : Number(g.value))).filter((v) => !Number.isNaN(v))
  const glucoseAvg = avg(glucoseValues)
  const glucoseLatest = glucose[0]
  // Blood pressure: separate systolic/diastolic series — never combined into
  // a single average. Valid readings have both parts numeric.
  const bpPairs = bp
    .map((b) => (b.value ?? '').split('/').map(Number))
    .filter(([s, d]) => Number.isFinite(s) && Number.isFinite(d) && s > 0 && d > 0)
  const bpValues = bpPairs.map(([s]) => s)
  const bpDiaValues = bpPairs.map(([, d]) => d)
  const bpAvg = avg(bpValues)
  const bpDiaAvg = avg(bpDiaValues)
  const bpLatest = bp[0]

  const mealKcals = meals.map((m) => m.nutrition!.kcal).filter((v): v is number => v != null)
  const kcalAvg = avg(mealKcals)
  const carbsValues = meals.map((m) => m.nutrition!.carbs).filter((v): v is number => v != null)
  const carbsAvg = avg(carbsValues)
  const sugarValues = meals.map((m) => m.nutrition!.sugar).filter((v): v is number => v != null)
  const sugarAvg = avg(sugarValues)
  const sodiumValues = meals.map((m) => m.nutrition!.sodium).filter((v): v is number => v != null)
  const sodiumAvg = avg(sodiumValues)

  /* Trend series: daily buckets for short ranges, monthly buckets for the
     3/6/12-month views (lipid panels are infrequent — daily buckets would be
     mostly empty over a year). */
  function buildSeries(
    list: DiaryRecord[],
    extract: (r: DiaryRecord) => number | null,
  ): { label: string; value: number | null }[] {
    const monthly = days > 60
    const buckets: Record<string, number[]> = {}
    const now = new Date(`${end}T00:00:00`)
    if (monthly) {
      for (let i = Math.ceil(days / 30) - 1; i >= 0; i--) {
        const d = new Date(now)
        d.setMonth(d.getMonth() - i)
        buckets[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`] = []
      }
    } else {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now)
        d.setDate(d.getDate() - i)
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        buckets[iso] = []
      }
    }
    for (const r of list) {
      const key = monthly ? r.date.slice(0, 7) : r.date
      if (buckets[key]) {
        const v = extract(r)
        if (v !== null && Number.isFinite(v)) buckets[key].push(v)
      }
    }
    return Object.entries(buckets).map(([iso, vals]) => ({
      label: monthly
        ? new Date(`${iso}-15T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })
        : new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      value: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
    }))
  }

  const glucoseSeries = buildSeries(glucose, (r) => (r.value ? (r.unit === 'mg/dL' ? Number(r.value)/18.0182 : Number(r.value)) : null))
  const bpSeries = buildSeries(bp, (r) => (r.value ? Number(r.value.split('/')[0]) : null))
  const bpDiaSeries = buildSeries(bp, (r) => (r.value ? Number(r.value.split('/')[1]) : null))
  const kcalSeries = buildSeries(meals, (r) => r.nutrition?.kcal ?? null)
  const carbsSeries = buildSeries(meals, (r) => r.nutrition?.carbs ?? null)
  const sugarSeries = buildSeries(meals, (r) => r.nutrition?.sugar ?? null)
  const sodiumSeries = buildSeries(meals, (r) => r.nutrition?.sodium ?? null)
  const satfatSeries = buildSeries(meals, (r) => r.nutrition?.satfat ?? null)
  const fibreSeries = buildSeries(meals, (r) => r.nutrition?.fibre ?? null)

  /* Cholesterol trend series from the lipid-panel JSON. mg/dL conversion is
     applied at save time, so stored values are always mmol/L. */
  const ldlSeries = buildSeries(lipids, (r) => r.lipidPanel?.ldl ?? null)
  const hdlSeries = buildSeries(lipids, (r) => r.lipidPanel?.hdl ?? null)
  const tcSeries = buildSeries(lipids, (r) => r.lipidPanel?.totalCholesterol ?? null)
  const tgSeries = buildSeries(lipids, (r) => r.lipidPanel?.triglycerides ?? null)
  const ldlValues = lipids.map((r) => r.lipidPanel?.ldl).filter((v): v is number => v != null)
  const ldlAvg = avg(ldlValues)
  const lipidLatest = lipids[0]

  /* Connections: before/after glucose pairs around a meal time */
  const connections = useMemo(() => {
    const allGlucose = records.filter((r) => r.category === 'glucose' && r.value)
    const allMeals = records.filter((r) => r.category === 'meal' && r.nutrition)
    const results: {
      meal: DiaryRecord
      before?: DiaryRecord
      after?: DiaryRecord
    }[] = []
    for (const meal of allMeals) {
      const mealMin = (() => {
        const [h, m] = meal.time.split(':').map(Number)
        return h * 60 + m
      })()
      const sameDay = allGlucose.filter((g) => g.date === meal.date)
      const before = sameDay.find((g) => {
        const [h, m] = g.time.split(':').map(Number)
        return h * 60 + m <= mealMin && (mealMin - (h * 60 + m)) <= 120
      })
      const after = sameDay.find((g) => {
        const [h, m] = g.time.split(':').map(Number)
        return h * 60 + m > mealMin && (h * 60 + m - mealMin) <= 180
      })
      if (before || after) results.push({ meal, before, after })
    }
    return results
  }, [records])

  async function generateSummary() {
    setGenerating(true)
    // Statistics are computed deterministically from confirmed records and
    // sent to the AI only for phrasing. No fabricated trends; AI text never
    // overrides clinical rules.
    const findings: string[] = []
    const glucoseElevated = glucoseValues.filter((g) => (g ?? 0) >= (profile.conditions.includes('diabetes') ? 10 : 7)).length
    if (glucoseAvg !== null) {
      findings.push(`Average blood glucose ${glucoseAvg} mmol/L across ${glucoseValues.length} readings${glucoseElevated > 0 ? `, ${glucoseElevated} above the usual reference` : ''}`)
    }
    if (bpAvg !== null) {
      findings.push(`Average blood pressure ${bpAvg}/${bpDiaAvg} mmHg across ${bpPairs.length} readings`)
    }
    if (kcalAvg !== null) findings.push(`Meals averaged ${kcalAvg} kcal across ${meals.length} recorded meals`)
    if (ldlAvg !== null) {
      const target = profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null
      findings.push(`Average LDL cholesterol ${ldlAvg} mmol/L across ${ldlValues.length} lipid panels${target ? ` — professional-set target ${target} mmol/L` : ' (general reference: below 2.6 mmol/L optimal)'}`)
    }
    const tcLatest = lipids[0]?.lipidPanel?.totalCholesterol
    if (tcLatest != null) findings.push(`Most recent total cholesterol ${tcLatest} mmol/L`)
    if (findings.length === 0) {
      setSummary('Not enough data yet for this period. Scan your meals or record health measurements to unlock your summary.')
      setGenerating(false)
      return
    }
    try {
      const { supabase, isDemoMode } = await import('../lib/supabase')
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) throw new Error('Please sign in again.')
      // Demo mode (no backend configured): skip the AI call and use the
      // deterministic findings computed above as the summary.
      if (isDemoMode() || import.meta.env.VITE_SUPABASE_URL === undefined) throw new Error('demo: use findings')
      const res = await fetch(
        (import.meta.env.VITE_SUPABASE_URL as string) + '/functions/v1/generate-health-summary',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({
            period: rangeLabels[range as keyof typeof rangeLabels] ?? 'the selected period',
            stats: {
              glucose: { average: glucoseAvg, readings: glucoseValues.length, elevatedCount: glucoseElevated },
              bloodPressure: { averageSystolic: bpAvg, averageDiastolic: bpDiaAvg, readings: bpPairs.length },
              cholesterol: ldlValues.length
                ? {
                    averageLdl: ldlAvg,
                    panels: lipids.length,
                    latestTotalCholesterol: lipids[0]?.lipidPanel?.totalCholesterol ?? null,
                    professionalLdlTarget: profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null,
                  }
                : null,
              nutrition: { avgKcal: kcalAvg, mealsRecorded: meals.length, avgSatfat: satfatSeries.reduce((a, b) => (b.value != null ? a + b.value : a), 0) / Math.max(1, satfatSeries.filter(b => b.value != null).length) || null },
            },
            findings,
          }),
        },
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Summary generation failed.')
      // AI text narrates the computed findings; the deterministic stats shown
      // elsewhere on this page remain the authoritative record.
      setSummary(data.summary)
    } catch (e) {
      // Fallback: show the deterministic finding list — the user never loses
      // the computed statistics just because AI phrasing failed.
      setSummary(
        'For ' + (rangeLabels[range as keyof typeof rangeLabels] ?? 'the selected period') + ': ' + findings.join('; ') + '. These are descriptive statistics from your confirmed records - they do not diagnose conditions or explain causes.',
      )
      if (e instanceof Error && !/sign in/i.test(e.message)) console.error('[insights] summary:', e.message)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-center">
          <Logo size="sm" showWordmark={true} />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">Health Insights</h1>
          <p className="mt-1 text-sm text-ink-soft">Understanding your records over time.</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {loading || loadError ? <div role={loadError ? "alert" : "status"} className="rounded-card bg-white p-4">{loadError ?? "Loading saved readings…"} {loadError && <button className="underline" onClick={retry}>Retry</button>}</div> : <>
        {/* Range selector */}
        <section aria-label="Date range">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['today', '7d', '30d', '3m', '6m', '12m', 'custom'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                aria-pressed={range === r}
                className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border-2 px-3.5 text-xs font-bold transition-colors ${
                  range === r ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline bg-white text-ink'
                }`}
              >
                {r === 'custom' ? 'Custom' : rangeLabels[r]}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white p-3 shadow-card">
              <span className="text-sm font-bold text-ink">Days:</span>
              <input
                type="range"
                min={2}
                max={60}
                value={customDays}
                onChange={(e) => setCustomDays(Number(e.target.value))}
                className="flex-1 accent-ocean-600"
                aria-label="Custom range length in days"
              />
              <span className="w-16 text-sm font-extrabold text-ink">{customDays} d</span>
            </div>
          )}
        </section>

        {/* Overview */}
        <section aria-label="Records overview" className="rounded-card bg-ocean-50 p-4">
          <p className="text-sm font-extrabold text-ink">{range === 'custom' ? `Last ${customDays} days` : rangeLabels[range]}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{glucose.length + bp.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">measurements</p>
            </div>
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{meals.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">meals scanned</p>
            </div>
            <div className="rounded-xl bg-white/70 py-2.5">
              <p className="text-xl font-extrabold text-ink">{rangeRecords.length}</p>
              <p className="text-[11px] font-bold text-ink-soft">total records</p>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex rounded-2xl bg-hairline/60 p-1" role="tablist" aria-label="Insight sections">
          {(
            [
              ['health', 'Health'],
              ['nutrition', 'Nutrition'],
              ['connections', 'Connections'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-12 flex-1 rounded-xl text-sm font-bold transition-colors ${
                tab === id ? 'bg-white text-ocean-600 shadow-card' : 'text-ink-soft'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'health' && (
          <section aria-label="Health insights" className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                icon={Droplet}
                label="Latest glucose"
                value={glucoseLatest?.value ? String(glucoseLatest.unit === 'mg/dL' ? Math.round(Number(glucoseLatest.value)/18.0182*10)/10 : glucoseLatest.value) : 'No data'}
                unit="mmol/L"
                when={glucoseLatest ? glucoseLatest.time : '—'}
                sample={glucoseValues.length}
              />
              <StatCard
                icon={HeartPulse}
                label="Latest blood pressure"
                value={bpLatest?.value && bpLatest.value.includes('/') ? bpLatest.value : 'No blood pressure recorded'}
                unit="mmHg"
                when={bpLatest ? bpLatest.time : '—'}
                sample={bpPairs.length}
              />
              <StatCard icon={Droplet} label="Average glucose" value={glucoseAvg !== null ? String(glucoseAvg) : '—'} unit="mmol/L" when="range average" sample={glucoseValues.length} />
              <StatCard icon={HeartPulse} label="Average blood pressure" value={bpAvg !== null && bpDiaAvg !== null ? `${bpAvg}/${bpDiaAvg}` : 'No blood pressure recorded'} unit="mmHg" when="range average" sample={bpPairs.length} />
            </div>
            {glucose.length > 0 || bp.length > 0 ? (
              <>
                <TrendChart title="Blood glucose trend" unit="mmol/L" data={glucoseSeries} />
                <TrendChart title="Blood pressure — systolic" unit="mmHg" data={bpSeries} color="#4a7ba6" />
                <TrendChart title="Blood pressure — diastolic" unit="mmHg" data={bpDiaSeries} color="#8a6fb8" />
                {range === 'today' && (
                  <section aria-label="Today's readings" className="rounded-card bg-white p-4 shadow-card">
                    <h3 className="text-sm font-extrabold text-ink">Today&apos;s readings</h3>
                    {glucose.length === 0 && bp.length === 0 && (
                      <p className="mt-1 text-sm text-ink-soft">No readings recorded today yet.</p>
                    )}
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {[...glucose, ...bp].sort((a, b) => b.time.localeCompare(a.time)).map((r) => (
                        <li key={r.id} className="text-sm text-ink">
                          <span className="font-extrabold">{r.time}</span>{' '}
                          {r.category === 'glucose'
                            ? `Blood glucose ${r.value} ${r.unit ?? 'mmol/L'}`
                            : `Blood pressure ${r.value} mmHg`}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base font-extrabold text-ink">No glucose or blood pressure records in this period</p>
                <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
                  Record a reading from the dashboard (Record → Scan Device or Manual Entry) and
                  your glucose and blood pressure trends will appear here.
                </p>
              </div>
            )}
            {lipids.length > 0 && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard icon={TestTube2} label="Latest LDL" value={lipidLatest?.lipidPanel?.ldl != null ? String(lipidLatest.lipidPanel.ldl) : 'Not recorded'} unit="mmol/L" when={lipidLatest ? lipidLatest.date : '—'} sample={ldlValues.length} />
                  <StatCard icon={TestTube2} label="Latest total cholesterol" value={lipidLatest?.lipidPanel?.totalCholesterol != null ? String(lipidLatest.lipidPanel.totalCholesterol) : 'Not recorded'} unit="mmol/L" when={lipidLatest ? lipidLatest.date : '—'} sample={lipids.length} />
                </div>
                <TrendChart title="LDL cholesterol trend" unit="mmol/L" data={ldlSeries} color="#c2703d" target={profile.professionalLdlTarget ? Number(profile.professionalLdlTarget) : null} />
                <TrendChart title="HDL cholesterol trend" unit="mmol/L" data={hdlSeries} color="#4a7ba6" />
                <TrendChart title="Total cholesterol trend" unit="mmol/L" data={tcSeries} />
                <TrendChart title="Triglycerides trend" unit="mmol/L" data={tgSeries} color="#8a6fb8" />
                <p className="text-xs font-bold text-ink-soft">
                  Cholesterol reference ranges are general adult references (MOH CPG) — not a
                  diagnosis. Individual treatment targets depend on cardiovascular risk: discuss
                  results with your healthcare professional. Lipid results reflect blood tests,
                  not meals.
                </p>
              </>
            )}
            <p className="text-xs font-bold text-ink-soft">
              Missing days are left blank. Trends describe your records
              only.
            </p>
          </section>
        )}

        {tab === 'nutrition' && (
          <section aria-label="Nutrition insights" className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <StatCard icon={Utensils} label="Avg calories / meal" value={kcalAvg !== null ? String(kcalAvg) : '—'} unit="kcal" when="range average" sample={mealKcals.length} />
              <StatCard icon={Droplet} label="Avg carbohydrates" value={carbsAvg !== null ? String(carbsAvg) : '—'} unit="g" when="per meal" sample={carbsValues.length} />
              <StatCard icon={Sparkles} label="Avg total sugar" value={sugarAvg !== null ? String(sugarAvg) : '—'} unit="g" when="per meal" sample={sugarValues.length} />
              <StatCard icon={ScanLine} label="Avg sodium" value={sodiumAvg !== null ? String(sodiumAvg) : '—'} unit="mg" when="per meal" sample={sodiumValues.length} />
            </div>
            <TrendChart title="Calories per meal" unit="kcal" data={kcalSeries} target={kcalTarget ? Math.round(kcalTarget / 3) : null} />
            <TrendChart title="Carbohydrates per meal" unit="g" data={carbsSeries} target={carbsTarget ? Math.round(carbsTarget / 3) : null} />
            <TrendChart title="Total sugar per meal" unit="g" data={sugarSeries} />
            <TrendChart title="Sodium per meal" unit="mg" data={sodiumSeries} color="#4a7ba6" target={sodiumTarget ? Math.round(sodiumTarget / 3) : null} />
            <TrendChart title="Saturated fat per meal" unit="g" data={satfatSeries} color="#c2703d" target={satfatTarget ? Math.round(satfatTarget / 3) : null} />
            <TrendChart title="Dietary fibre per meal" unit="g" data={fibreSeries} color="#4f8a54" />
            <p className="text-xs font-bold text-ink-soft">
              Reference lines use your confirmed targets (divided per meal for comparison). Free-sugar
              guidance is not applied to estimated total sugar.
            </p>
          </section>
        )}

        {tab === 'connections' && (
          <section aria-label="Connections" className="flex flex-col gap-3">
            {connections.length === 0 ? (
              <div className="rounded-card bg-white p-6 text-center shadow-card">
                <p className="text-base font-extrabold text-ink">No linked records yet</p>
                <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
                  Record a before-meal and after-meal glucose reading around a scanned meal to see
                  them connected here.
                </p>
              </div>
            ) : (
              connections.map(({ meal, before, after }) => (
                <div key={meal.id} className="rounded-card bg-white p-4 shadow-card">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                    <Utensils size={16} strokeWidth={2.2} className="text-peach-600" aria-hidden="true" />
                    {meal.title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {meal.time} · {meal.nutrition!.kcal == null ? 'Energy unavailable' : `est. ${meal.nutrition!.kcal} kcal`}
                    {meal.nutrition!.carbs != null && ` · ${meal.nutrition!.carbs} g carbs`}
                  </p>
                  <div className="mt-2 flex flex-col gap-1.5 text-sm">
                    <p className="flex items-center gap-1.5 font-bold text-ink">
                      <Droplet size={15} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                      Before: {before ? `${before.value} mmol/L at ${before.time}` : 'No before-meal reading'}
                    </p>
                    <p className="flex items-center gap-1.5 font-bold text-ink">
                      <Droplet size={15} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                      After: {after ? `${after.value} mmol/L at ${after.time}` : 'No after-meal reading'}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div className="rounded-card bg-ocean-50 p-4">
              <p className="text-sm font-extrabold text-ink">Observations &amp; limitations</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-xs leading-snug text-ink">
                <li>Records are grouped only by recording time — no cause is assumed.</li>
                <li>Sodium and blood pressure observations require sufficient recorded data.</li>
                <li>
                  {sodiumAvg !== null && bpAvg !== null
                    ? `This period: avg meal sodium ${sodiumAvg} mg, avg systolic ${bpAvg} mmHg (n=${sodiumValues.length} meals, ${bpValues.length} readings).`
                    : 'Add more meal scans and blood pressure readings for sodium/BP observations.'}
                </li>
                <li>A food photo cannot measure your blood glucose.</li>
              </ul>
            </div>
          </section>
        )}

        {/* Smart Health Summary */}
        <section aria-label="Smart health summary">
          <div className="rounded-card bg-ocean-50 p-5">
            <p className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Sparkles size={20} strokeWidth={2} className="text-ocean-600" aria-hidden="true" />
              Smart Health Summary
            </p>
            <p className="mt-2 min-h-16 text-sm leading-relaxed text-ink">
              {generating
                ? 'Calculating from your confirmed records…'
                : (summary ??
                  'Generate a summary calculated from your confirmed records for this period.')}
            </p>
            <p className="mt-2 text-xs font-bold text-ink-soft">
              Statistics are computed from your records; AI text only phrases these computed findings
              model is connected. Never a diagnosis.
            </p>
            <button
              type="button"
              onClick={generateSummary}
              disabled={generating}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700 disabled:opacity-60"
            >
              <Sparkles size={20} strokeWidth={2.2} aria-hidden="true" />
              {generating ? 'Generating…' : 'Generate AI Summary'}
            </button>
            <Link
              to="/reports"
              className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-ocean-600 text-base font-bold text-ocean-600"
            >
              View Health Report
            </Link>
          </div>
        </section>
        </>}
      </main>
    </div>
  )
}
