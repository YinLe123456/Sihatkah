import { useMemo, useState } from 'react'
import {
  ChevronLeft,
  ClipboardList,
  Download,
  Droplet,
  FileDown,
  HeartPulse,
  Moon,
  Pill,
  Sparkles,
  Utensils,
  TestTube2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'
import type { DiaryRecord } from '../state/RecordsContext'
import { jsPDF } from 'jspdf'

type RangeKey = '7d' | '30d' | 'custom'
type SectionKey = 'glucose' | 'bloodPressure' | 'cholesterol' | 'food' | 'medication' | 'lifestyle' | 'routine'

const sectionsMeta: { key: SectionKey; label: string; desc: string; icon: LucideIcon }[] = [
  { key: 'glucose', label: 'Blood glucose', desc: 'Readings, averages and times', icon: Droplet },
  { key: 'bloodPressure', label: 'Blood pressure', desc: 'Systolic/diastolic readings', icon: HeartPulse },
  { key: 'cholesterol', label: 'Cholesterol / lipid panel', desc: 'LDL, HDL, total cholesterol, triglycerides', icon: TestTube2 },
  { key: 'food', label: 'Food and nutrition', desc: 'Meals with estimated nutrition', icon: Utensils },
  { key: 'medication', label: 'Medication records', desc: 'Scheduled doses and intake', icon: Pill },
  { key: 'lifestyle', label: 'Lifestyle and symptoms', desc: 'Sleep, exercise and symptoms', icon: Moon },
  { key: 'routine', label: 'Daily routine', desc: 'Completed scheduled activities', icon: ClipboardList },
]

function dateRangeFor(range: RangeKey, customDays: number) {
  const days = range === '30d' ? 30 : range === 'custom' ? customDays : 7
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - (days - 1))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: fmt(start), end: fmt(end), days }
}

function avg(list: number[]) {
  return list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null
}

export default function ReportsPage() {
  const { profile } = useOnboarding()
  const { records } = useRecords()
  const [range, setRange] = useState<RangeKey>('7d')
  const [customDays, setCustomDays] = useState(14)
  const [selected, setSelected] = useState<SectionKey[]>([
    'glucose',
    'bloodPressure',
    'cholesterol',
    'food',
    'medication',
    'lifestyle',
    'routine',
  ])
  const [consent, setConsent] = useState(false)
  const [shareConsent, setShareConsent] = useState(false)
  const [preview, setPreview] = useState<string[] | null>(null)

  const { start, end } = useMemo(() => dateRangeFor(range, customDays), [range, customDays])
  const userName = profile.preferredName || 'friend'

  const inRange = records.filter((r) => r.date >= start && r.date <= end)

  function sectionRecords(key: SectionKey): DiaryRecord[] {
    switch (key) {
      case 'glucose':
        return inRange.filter((r) => r.category === 'glucose' && r.value)
      case 'bloodPressure':
        return inRange.filter((r) => r.category === 'bloodPressure' && r.value)
      case 'cholesterol':
        return inRange.filter((r) => r.category === 'cholesterol' && r.lipidPanel)
      case 'food':
        return inRange.filter((r) => r.category === 'meal')
      case 'medication':
        return inRange.filter((r) => r.category === 'medication')
      case 'lifestyle':
        return inRange.filter((r) => ['sleep', 'activity', 'symptoms', 'note'].includes(r.category))
      case 'routine':
        return inRange.filter((r) => ['glucose', 'bloodPressure', 'meal', 'medication', 'sleep'].includes(r.category))
    }
  }

  const glucoseValues = sectionRecords('glucose').filter(r=>r.value?.trim()).map((r) => r.unit === 'mg/dL' ? Number(r.value)/18.0182 : Number(r.value)).filter((v) => !Number.isNaN(v))
  const bpSystolic = sectionRecords('bloodPressure').map((r) => Number((r.value ?? '').split('/')[0])).filter((v) => !Number.isNaN(v))
  const mealNutrition = sectionRecords('food').filter((r) => r.nutrition)

  const lipidPanels = sectionRecords('cholesterol')
  const ldlAll = lipidPanels.map((r) => r.lipidPanel?.ldl).filter((v): v is number => v != null)
  const tcAll = lipidPanels.map((r) => r.lipidPanel?.totalCholesterol).filter((v): v is number => v != null)
  const hdlAll = lipidPanels.map((r) => r.lipidPanel?.hdl).filter((v): v is number => v != null)
  const tgAll = lipidPanels.map((r) => r.lipidPanel?.triglycerides).filter((v): v is number => v != null)

  const stats = {
    glucoseAvg: avg(glucoseValues),
    bpAvg: avg(bpSystolic),
    ldlAvg: avg(ldlAll),
    tcAvg: avg(tcAll),
    hdlAvg: avg(hdlAll),
    tgAvg: avg(tgAll),
    lipidCount: lipidPanels.length,
    kcalAvg: avg(mealNutrition.map((r) => r.nutrition!.kcal).filter((v): v is number => v != null)),
    carbsAvg: avg(mealNutrition.map((r) => r.nutrition!.carbs).filter((v): v is number => v != null)),
    sodiumAvg: avg(mealNutrition.map((r) => r.nutrition!.sodium).filter((v): v is number => v != null)),
    glucoseCount: glucoseValues.length,
    bpCount: bpSystolic.length,
    mealCount: sectionRecords('food').length,
    mealsWithNutrition: mealNutrition.length,
    medCount: sectionRecords('medication').length,
  }

  function buildReportLines(): string[] {
    const lines: string[] = []
    const rangeLabel = `${new Date(`${start}T00:00:00`).toLocaleDateString('en-GB')} – ${new Date(`${end}T00:00:00`).toLocaleDateString('en-GB')}`

    lines.push(`Report range: ${rangeLabel}`)
    lines.push(`Generated: ${new Date().toLocaleString('en-GB')}`)
    lines.push('')

    if (selected.includes('glucose')) {
      lines.push('BLOOD GLUCOSE')
      const recs = sectionRecords('glucose')
      if (recs.length === 0) lines.push('  No readings recorded in this period.')
      else {
        if (stats.glucoseAvg !== null) lines.push(`  Average: ${stats.glucoseAvg} mmol/L (n=${stats.glucoseCount})`)
        recs.forEach((r) => lines.push(`  ${r.date} ${r.time} - ${r.value} mmol/L (${r.context ?? 'reading'})`))
      }
      lines.push('')
    }
    if (selected.includes('bloodPressure')) {
      lines.push('BLOOD PRESSURE')
      const recs = sectionRecords('bloodPressure')
      if (recs.length === 0) lines.push('  No readings recorded in this period.')
      else {
        if (stats.bpAvg !== null) lines.push(`  Average systolic: ${stats.bpAvg} mmHg (n=${stats.bpCount})`)
        recs.forEach((r) => lines.push(`  ${r.date} ${r.time} - ${r.value} mmHg`))
      }
      lines.push('')
    }
    if (selected.includes('cholesterol')) {
      lines.push('CHOLESTEROL / LIPID PANEL')
      const recs = sectionRecords('cholesterol')
      if (recs.length === 0) lines.push('  No lipid panels recorded in this period.')
      else {
        if (stats.ldlAvg !== null) lines.push(`  Average LDL: ${stats.ldlAvg} mmol/L (n=${ldlAll.length})`)
        if (stats.tcAvg !== null) lines.push(`  Average total cholesterol: ${stats.tcAvg} mmol/L`)
        if (stats.hdlAvg !== null) lines.push(`  Average HDL: ${stats.hdlAvg} mmol/L`)
        if (stats.tgAvg !== null) lines.push(`  Average triglycerides: ${stats.tgAvg} mmol/L`)
        if (profile.professionalLdlTarget) lines.push(`  Professional-set LDL target: ${profile.professionalLdlTarget} mmol/L`)
        recs.forEach((r) => {
          const p = r.lipidPanel!
          const f = (v: number | null | undefined) => (v == null ? '—' : String(Math.round(v * 100) / 100))
          lines.push(`  ${r.date} - TC ${f(p.totalCholesterol)} · LDL ${f(p.ldl)} · HDL ${f(p.hdl)} · TG ${f(p.triglycerides)} mmol/L${p.fasting === 'fasting' ? ' (fasting)' : p.fasting === 'non-fasting' ? ' (non-fasting)' : ''}${p.labRanges ? ` | lab ranges: ${p.labRanges}` : ''}`)
        })
        lines.push('  Values are laboratory results interpreted against general reference')
        lines.push('  ranges (MOH CPG). This is not a diagnosis or medication advice.')
      }
      lines.push('')
    }
    if (selected.includes('food')) {
      lines.push('FOOD AND NUTRITION')
      const recs = sectionRecords('food')
      if (recs.length === 0) lines.push('  No meals recorded in this period.')
      else {
        lines.push(`  Meals recorded: ${stats.mealCount} (${stats.mealsWithNutrition} with estimated nutrition)`)
        if (stats.kcalAvg !== null) lines.push(`  Average calories per meal: ${stats.kcalAvg} kcal (est.)`)
        if (stats.carbsAvg !== null) lines.push(`  Average carbohydrates: ${stats.carbsAvg} g (est.)`)
        if (stats.sodiumAvg !== null) lines.push(`  Average sodium: ${stats.sodiumAvg} mg (est.)`)
        lines.push('  Target sources: ' + (profile.targetMode === 'professional' ? 'doctor/dietitian' : profile.targetMode === 'estimated' ? 'calculated estimate' : 'not configured'))
        recs.forEach((r) =>
          lines.push(`  ${r.date} ${r.time} - ${r.title} (${r.nutrition?.kcal != null ? `est. ${r.nutrition.kcal} kcal` : 'nutrition unavailable'})`),
        )
      }
      lines.push('')
    }
    if (selected.includes('medication')) {
      lines.push('MEDICATION RECORDS')
      const recs = sectionRecords('medication')
      if (recs.length === 0) lines.push('  No medication intake recorded in this period.')
      else recs.forEach((r) => lines.push(`  ${r.date} ${r.time} - ${r.title}: ${r.description}`))
      lines.push('')
    }
    if (selected.includes('lifestyle')) {
      lines.push('LIFESTYLE AND SYMPTOMS')
      const recs = sectionRecords('lifestyle')
      if (recs.length === 0) lines.push('  No lifestyle records in this period.')
      else recs.forEach((r) => lines.push(`  ${r.date} ${r.time} - ${r.title}: ${r.description}`))
      lines.push('')
    }
    if (selected.includes('routine')) {
      lines.push('DAILY ROUTINE (completed scheduled activities)')
      const recs = sectionRecords('routine')
      if (recs.length === 0) lines.push('  No routine activity records in this period.')
      else recs.forEach((r) => lines.push(`  ${r.date} ${r.time} - ${r.title}`))
      lines.push('')
    }
    lines.push('DATA COMPLETENESS')
    lines.push(`  Health measurements: ${stats.glucoseCount + stats.bpCount} readings`)
    lines.push(`  Lipid panels: ${stats.lipidCount}`)
    lines.push(`  Meals with estimated nutrition: ${stats.mealsWithNutrition} of ${stats.mealCount}`)
    lines.push('  Notes: Measurements above are actual recorded values. Nutritional values are')
    lines.push('  estimates from food scans, not measurements. This report contains')
    lines.push('  no medical diagnosis.')
    return lines
  }

  function generate() {
    setPreview(buildReportLines())
  }

  function downloadPdf() {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })
    const margin = 48
    let y = margin
    const pageWidth = doc.internal.pageSize.getWidth()

    // Branding
    doc.setFillColor(53, 101, 143)
    doc.rect(0, 0, pageWidth, 70, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.text('sihatkah', margin, 42)
    doc.setFontSize(11)
    doc.setFont('helvetica', 'normal')
    doc.text('Health Report', pageWidth - margin, 42, { align: 'right' })
    y = 100

    doc.setTextColor(38, 56, 74)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(`Health Report — ${userName}`, margin, y)
    y += 20
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.text(buildReportLines(), margin, y, { maxWidth: pageWidth - margin * 2 })

    doc.save(`sihatkah-health-report-${start}-to-${end}.pdf`)
  }


  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <Link to="/insights" aria-label="Back to Insights" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card">
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
          </Link>
          <Logo size="sm" />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-extrabold text-ink">Health Reports</h1>
          <p className="mt-1 text-sm text-ink-soft">Generate a summary of your recorded health data.</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Intro */}
        <section className="rounded-card bg-ocean-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
            <FileDown size={16} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
            About health reports
          </p>
          <p className="mt-1 text-sm leading-snug text-ink-soft">
            Reports summarise your confirmed records for a chosen period — measurements with
            timestamps, estimated nutrition with target sources, and medication history. They
            contain no medical diagnosis. Measurements are actual recorded values; nutritional
            values are estimates.
          </p>
        </section>

        {/* Range */}
        <section aria-label="Report period">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Report period</h2>
          <div className="flex gap-2">
            {(
              [
                ['7d', 'Last 7 Days'],
                ['30d', 'Last 30 Days'],
                ['custom', 'Custom'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRange(id)}
                aria-pressed={range === id}
                className={`min-h-11 flex-1 rounded-2xl border-2 text-sm font-bold transition-colors ${
                  range === id ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline bg-white text-ink'
                }`}
              >
                {label}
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

        {/* Sections */}
        <section aria-label="Report sections">
          <h2 className="mb-2 text-lg font-extrabold text-ink">Report sections</h2>
          <div className="flex flex-col gap-2">
            {sectionsMeta.map(({ key, label, desc, icon: Icon }) => {
              const count = sectionRecords(key).length
              const checked = selected.includes(key)
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelected((prev) => (checked ? prev.filter((k) => k !== key) : [...prev, key]))
                  }
                  aria-pressed={checked}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                    checked ? 'border-ocean-600 bg-ocean-50' : 'border-hairline bg-white'
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                    <Icon size={20} strokeWidth={2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">{label}</span>
                    <span className="block text-xs text-ink-soft">
                      {desc} · {count} record{count === 1 ? '' : 's'} in period
                    </span>
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      checked ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline'
                    }`}
                    aria-hidden="true"
                  >
                    {checked && '✓'}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Consent + actions */}
        <section className="flex flex-col gap-3">
          <label className="flex items-start gap-3 rounded-2xl border-2 border-hairline bg-white p-4">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
            />
            <span className="text-sm font-bold text-ink">
              I consent to generating this report from my records.
            </span>
          </label>
          <button
            type="button"
            onClick={generate}
            disabled={!consent || selected.length === 0}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-600 text-base font-bold text-white transition-colors hover:bg-ocean-700 disabled:opacity-50"
          >
            <Sparkles size={20} strokeWidth={2.2} aria-hidden="true" />
            Generate Report
          </button>
          {preview && (
            <>
              <div className="rounded-card bg-white p-4 shadow-card">
                <p className="text-sm font-extrabold text-ink">Report preview</p>
                <pre className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-[11px] leading-snug text-ink">
                  {preview.join('\n')}
                </pre>
              </div>
              <label className="flex items-start gap-3 rounded-2xl border-2 border-hairline bg-white p-4">
                <input
                  type="checkbox"
                  checked={shareConsent}
                  onChange={(e) => setShareConsent(e.target.checked)}
                  className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
                />
                <span className="text-sm font-bold text-ink">
                  I consent to share this report externally (e.g. with my clinician).
                </span>
              </label>
              <button
                type="button"
                onClick={downloadPdf}
                disabled={!shareConsent}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ocean-600 bg-white text-base font-bold text-ocean-600 disabled:opacity-50"
              >
                <Download size={20} strokeWidth={2.2} aria-hidden="true" />
                Download PDF
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
