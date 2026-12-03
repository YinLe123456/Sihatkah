import io

p = 'src/pages/DiaryPage.tsx'
s = io.open(p, encoding='utf-8').read()

# ============ 1. Imports: add icons + onboarding helpers ============
s = s.replace(
    "import { useRecording } from '../state/RecordingContext'",
    "import { useRecording } from '../state/RecordingContext'\nimport { estimatedEnergy, generalReferences, useOnboarding } from '../state/OnboardingContext'",
)
s = s.replace(
    "import type { DiaryRecord, RecordCategory } from '../state/RecordsContext'",
    "import type { DiaryRecord, RecordCategory } from '../state/RecordsContext'\nimport type { MealNutrition } from '../state/RecordsContext'",
)

# ============ 2. Add CalorieRing + NutrientColumn + AlertCard components ============
components = """/** Compact calorie ring (same as Home dashboard). */
function CalorieRing({ recorded, target }: { recorded: number; target: number | null }) {
  const percent = target && target > 0 ? Math.min(100, Math.round((recorded / target) * 100)) : 0
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - percent / 100)
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Calorie progress">
      <circle cx="44" cy="44" r={radius} fill="none" stroke="#E3EFF8" strokeWidth="9" />
      <circle
        cx="44"
        cy="44"
        r={radius}
        fill="none"
        stroke="#35658F"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 44 44)"
      />
      <text x="44" y="42" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
        {target ? `of ${target}` : 'recorded'}
      </text>
      <text x="44" y="58" textAnchor="middle" fontSize="17" fontWeight="800" fill="#26384A">
        {recorded}
      </text>
    </svg>
  )
}

function NutrientColumn({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="text-center">
      <p className="text-lg font-extrabold text-ink">{value === null ? '—' : value}</p>
      <p className="text-[11px] font-bold leading-tight text-ink-soft">{label}</p>
    </div>
  )
}

function AlertCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-card border-l-4 border-amber-400 bg-amber-50 p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-800">
        <Sparkles size={15} strokeWidth={2.2} aria-hidden="true" />
        {title}
      </p>
      <p className="mt-1 text-sm leading-snug text-amber-900">{body}</p>
    </div>
  )
}

const categoryIcons: Record<RecordCategory, LucideIcon> = {"""
s = s.replace("const categoryIcons: Record<RecordCategory, LucideIcon> = {", components, 1)

# ============ 3. Nutrition totals + targets + alerts computation ============
comp_anchor = "  function goToToday() {"
tot_insert = """  /* Nutrition totals for the selected date (shared meal records) */
  const totals = dayRecords.reduce(
    (acc, r) => {
      if (r.nutrition) {
        acc.kcal += r.nutrition.kcal
        acc.carbs = acc.carbs === null && r.nutrition.carbs == null ? null : (acc.carbs ?? 0) + (r.nutrition.carbs ?? 0)
        acc.sugar = acc.sugar === null && r.nutrition.sugar == null ? null : (acc.sugar ?? 0) + (r.nutrition.sugar ?? 0)
        acc.sodium = acc.sodium === null && r.nutrition.sodium == null ? null : (acc.sodium ?? 0) + (r.nutrition.sodium ?? 0)
        acc.incomplete = acc.incomplete && r.nutrition.carbs != null
      }
      return acc
    },
    { kcal: 0, carbs: null as number | null, sugar: null as number | null, sodium: null as number | null, incomplete: true },
  )
  const kcalRounded = Math.round(totals.kcal)

  /* Confirmed targets from the nutrition profile */
  const energy = estimatedEnergy(profile)
  const general = generalReferences(profile)
  const targetFor = (key: string) => {
    if (profile.targetMode === 'professional' && key === 'calories' && profile.professionalKcal)
      return Number(profile.professionalKcal)
    if (profile.targetMode === 'estimated') return general.find((t) => t.key === key)?.value ?? null
    return null
  }
  const calorieTarget = targetFor('calories')
  const carbsTarget = targetFor('carbs')
  const sodiumTarget = targetFor('sodium')

  /* Alerts only when a target exists and intake approaches/exceeds it */
  const nutritionAlerts: { title: string; body: string }[] = []
  if (carbsTarget && totals.carbs !== null && totals.carbs > carbsTarget) {
    nutritionAlerts.push({
      title: 'Carbohydrates above your target',
      body: `Estimated ${Math.round(totals.carbs)} g vs ${carbsTarget} g reference — approximations, not measurements.`,
    })
  } else if (carbsTarget && totals.carbs !== null && totals.carbs >= carbsTarget * 0.8) {
    nutritionAlerts.push({
      title: 'Carbohydrates approaching your target',
      body: `Estimated ${Math.round(totals.carbs)} g is near your ${carbsTarget} g reference.`,
    })
  }
  if (sodiumTarget && totals.sodium !== null && totals.sodium > sodiumTarget) {
    nutritionAlerts.push({
      title: 'Sodium above the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg exceeds the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  } else if (sodiumTarget && totals.sodium !== null && totals.sodium >= sodiumTarget * 0.8) {
    nutritionAlerts.push({
      title: 'Sodium approaching the general reference',
      body: `Estimated ${Math.round(totals.sodium)} mg is near the ${sodiumTarget} mg general reference (WHO/MOH).`,
    })
  }

  function goToToday() {"""
assert comp_anchor in s
s = s.replace(comp_anchor, tot_insert, 1)

# ============ 4. Pull profile from onboarding context ============
s = s.replace(
    "  const { records, addRecord, updateRecord, deleteRecord } = useRecords()",
    "  const { records, addRecord, updateRecord, deleteRecord } = useRecords()\n  const { profile } = useOnboarding()",
)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('part1 ok')
