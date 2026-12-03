/**
 * Sihatkah centralised health measurement assessment engine.
 *
 * Single source of truth for interpreting confirmed health readings — used by
 * manual entry, the AI device scanner, voice recording, the dashboard and
 * notifications. Deterministic, guideline-based rules ONLY; AI text may
 * explain but never override these results.
 *
 * Sources (documented per requirement):
 *  - Glucose: MOH Malaysia Clinical Practice Guidelines (CPG) Management of
 *    Diabetes Mellitus type 2 (2020+ editions) — fasting 4.4–7.0 mmol/L and
 *    post-meal < 10.0 mmol/L are common glycaemic targets for treated adults;
 *    hypoglycaemia threshold < 3.9 mmol/L (standard ADA/MOH guidance);
 *    severe hypoglycaemia < 3.0 mmol/L (ADA/EASD level 1 hypo).
 *    Diagnostic criteria (≥ 7.0 fasting / ≥ 11.1 random+symptoms) are shown
 *    as context only — a single home reading NEVER diagnoses diabetes.
 *  - Blood pressure: MOH Malaysia CPG Hypertension (5th edition) and ESC/ESH
 *    home-monitoring thresholds — home hypertension ≥ 135/85; clinic ≥ 140/90.
 *    Severely elevated ≥ 180 systolic or ≥ 110/120 diastolic warrants urgent
 *    attention, especially with red-flag symptoms.
 *  - These are general adult references, not personalised medical advice.
 */

export type MeasurementKind =
  | 'glucose'
  | 'bloodPressure'
  | 'heartRate'
  | 'weight'
  | 'temperature'
  | 'symptom'

export type Severity = 'info' | 'attention' | 'warning' | 'urgent'

export interface AssessmentResult {
  kind: MeasurementKind
  /** Status key for the UI (i18n-friendly, never raw English in logic). */
  status: string
  severity: Severity
  /** Short user-facing headline. */
  title: string
  /** Supportive explanation with the guideline context. */
  explanation: string
  /** Concrete next steps. */
  nextSteps: string[]
  /** True when the user should seek urgent/emergency care. */
  urgent: boolean
  /** Guideline source string shown to the user. */
  source: string
  /** Extra structured data for the dashboard/notifications. */
  meta?: Record<string, unknown>
}

export interface GlucoseInput {
  mmolL?: number
  mgDl?: number
  /** fasting | before-meal | after-meal | random | unknown */
  context: 'fasting' | 'before-meal' | 'after-meal' | 'random' | 'unknown'
  /** Hours since the meal (after-meal context). */
  hoursAfterMeal?: number
  /** User has declared diabetes / is on glucose-lowering treatment. */
  hasDiabetes?: boolean
}

const MGDL_PER_MMOL = 18.0182

export function glucoseToMmol(input: GlucoseInput): number | null {
  if (typeof input.mmolL === 'number' && Number.isFinite(input.mmolL)) return input.mmolL
  if (typeof input.mgDl === 'number' && Number.isFinite(input.mgDl)) {
    return Math.round((input.mgDl / MGDL_PER_MMOL) * 10) / 10
  }
  return null
}

export function assessGlucose(input: GlucoseInput): AssessmentResult {
  const mmol = glucoseToMmol(input)
  const source = 'MOH Malaysia CPG Diabetes Mellitus; ADA hypoglycaemia thresholds'
  if (mmol === null) {
    return {
      kind: 'glucose', status: 'insufficient-data', severity: 'info',
      title: 'Reading not recorded',
      explanation: 'No numeric glucose value was captured, so the reading cannot be assessed.',
      nextSteps: ['Re-enter the reading, or scan your glucose meter again.'],
      urgent: false, source,
    }
  }
  const mmolStr = `${mmol} mmol/L`

  // Safety rules first — hypoglycaemia.
  if (mmol < 3.0) {
    return {
      kind: 'glucose', status: 'severe-low', severity: 'urgent',
      title: `Severely low reading (${mmolStr})`,
      explanation:
        'A glucose reading below 3.0 mmol/L is severe hypoglycaemia and needs immediate action, especially if you feel shaky, sweaty, confused or unwell.',
      nextSteps: [
        'Take 15–20 g of fast-acting carbohydrate now (glucose tablets, sweet drink like regular soda, or honey).',
        'Recheck after 15 minutes; repeat the carbohydrate if still below 4.0 mmol/L.',
        'If you are drowsy, unable to swallow, or the reading does not improve, get emergency help immediately.',
        'Tell your healthcare professional about this episode soon — your treatment plan may need review.',
      ],
      urgent: true, source,
      meta: { mmol },
    }
  }
  if (mmol < 3.9) {
    return {
      kind: 'glucose', status: 'low', severity: 'warning',
      title: `Low reading (${mmolStr})`,
      explanation:
        'A reading below 3.9 mmol/L is hypoglycaemia. It should be treated promptly even if you feel fine.',
      nextSteps: [
        'Take 15–20 g of fast-acting carbohydrate (glucose tablets, juice, regular soda).',
        'Recheck in 15 minutes and treat again if still below 4.0 mmol/L.',
        'Follow with a snack containing complex carbohydrate if your next meal is more than an hour away.',
      ],
      urgent: false, source,
      meta: { mmol },
    }
  }

  // Very high — potential emergency zone.
  if (mmol >= 25.0 || (input.hasDiabetes && mmol >= 20.0)) {
    return {
      kind: 'glucose', status: 'potentially-critical-high', severity: 'urgent',
      title: `Potentially critical reading (${mmolStr})`,
      explanation:
        'This is a very high reading. If you also feel unwell — vomiting, deep rapid breathing, abdominal pain, drowsiness — this may need urgent medical care.',
      nextSteps: [
        'Drink water and avoid strenuous activity.',
        'Contact your healthcare professional or clinic today.',
        'If you feel seriously unwell, go to the nearest emergency department immediately.',
      ],
      urgent: true, source,
      meta: { mmol },
    }
  }

  // Context-specific interpretation.
  // Random/unknown readings use the general non-diagnostic reference
  // (4.4–7.0 mmol/L) — no timing assumption is made.
  const inTarget =
    (input.context === 'fasting' && mmol >= 4.4 && mmol <= 7.0) ||
    (input.context === 'before-meal' && mmol >= 4.4 && mmol <= 7.0) ||
    (input.context === 'after-meal' && mmol < 10.0) ||
    ((input.context === 'random' || input.context === 'unknown') && mmol >= 4.4 && mmol <= 7.0)
  if (inTarget && input.hasDiabetes) {
    return {
      kind: 'glucose', status: 'within-target', severity: 'info',
      title: `Within your typical target (${mmolStr})`,
      explanation: `For adults managing diabetes, common targets are 4.4–7.0 mmol/L ${input.context === 'after-meal' ? 'below 10.0 mmol/L after meals' : 'fasting/before meals'}. This reading is inside that range.`,
      nextSteps: ['Keep recording — patterns over time matter more than a single reading.'],
      urgent: false, source,
      meta: { mmol },
    }
  }
  if (inTarget) {
    return {
      kind: 'glucose', status: 'within-reference', severity: 'info',
      title: `Within the general reference (${mmolStr})`,
      explanation: 'This reading falls within the general range for adults. Home readings cannot diagnose any condition.',
      nextSteps: ['Record it with its context so patterns can be reviewed over time.'],
      urgent: false, source,
      meta: { mmol },
    }
  }
  const elevated = mmol >= (input.context === 'after-meal' ? 10.0 : 7.0)
  if (elevated) {
    return {
      kind: 'glucose', status: 'elevated', severity: 'attention',
      title: `Elevated reading (${mmolStr})`,
      explanation: `This is above the common reference for ${input.context === 'after-meal' ? 'after a meal (below 10.0 mmol/L)' : 'fasting/before meals (4.4–7.0 mmol/L)'}. A single high home reading does not confirm any condition — repeated elevated readings deserve professional review.`,
      nextSteps: [
        'Note what you ate and when — meals, illness and stress all affect readings.',
        'Recheck at the same context tomorrow to see if it repeats.',
        'If elevated readings repeat, discuss them with your healthcare professional.',
      ],
      urgent: false, source,
      meta: { mmol },
    }
  }
  // Below fasting target but above hypo (4.0–4.3).
  return {
    kind: 'glucose', status: 'slightly-low', severity: 'info',
    title: `Slightly below the usual target (${mmolStr})`,
    explanation: 'This is just under the common fasting target of 4.4 mmol/L and not hypoglycaemia. If you feel well, note it and continue.',
    nextSteps: ['Watch for symptoms (shakiness, sweating) and eat normally.', 'Mention it at your next review if it repeats.'],
    urgent: false, source,
    meta: { mmol },
  }
}

export interface BpInput {
  systolic?: number
  diastolic?: number
  /** home | clinic — home thresholds are lower (≥135/85). */
  setting?: 'home' | 'clinic'
  symptoms?: string[]
  hasHypertension?: boolean
}

const RED_FLAG_SYMPTOMS = [
  'chest pain', 'shortness of breath', 'severe headache', 'blurred vision',
  'confusion', 'weakness on one side', 'slurred speech', 'vomiting', 'seizure',
]

export function assessBloodPressure(input: BpInput): AssessmentResult {
  const source = 'MOH Malaysia CPG Hypertension (5th ed.); home thresholds ≥135/85'
  const sys = input.systolic
  const dia = input.diastolic
  if (
    typeof sys !== 'number' || !Number.isFinite(sys) || sys <= 0 ||
    typeof dia !== 'number' || !Number.isFinite(dia) || dia <= 0
  ) {
    return {
      kind: 'bloodPressure', status: 'insufficient-data', severity: 'info',
      title: 'Reading not recorded',
      explanation: 'Both systolic and diastolic values are needed to assess a blood pressure reading.',
      nextSteps: ['Re-enter both numbers, or scan your monitor again.'],
      urgent: false, source,
    }
  }
  const home = input.setting !== 'clinic' // default to home thresholds
  const hypertensionLine = home ? 135 : 140
  const hypertensionDia = home ? 85 : 90
  const sysStr = `${sys}/${dia} mmHg`

  // Red-flag symptoms with any high reading = urgent.
  const flags = (input.symptoms ?? []).filter((s) =>
    RED_FLAG_SYMPTOMS.some((r) => s.toLowerCase().includes(r)),
  )
  const severe = sys >= 180 || dia >= 110
  if (severe && (flags.length > 0 || sys >= 200 || dia >= 130)) {
    return {
      kind: 'bloodPressure', status: 'potential-emergency', severity: 'urgent',
      title: `Severely elevated reading (${sysStr})`,
      explanation: `This is a severely elevated blood pressure${flags.length ? ` together with symptoms (${flags.join(', ')})` : ''}. This combination can be dangerous and needs immediate medical attention.`,
      nextSteps: [
        'Rest quietly for 5 minutes and recheck once.',
        'If it remains this high — or you have chest pain, breathing difficulty, severe headache, blurred vision or weakness — go to the nearest emergency department or call 999 (Malaysia) now.',
        'Do not drive yourself if you feel unwell.',
      ],
      urgent: true, source,
      meta: { sys, dia },
    }
  }
  if (severe) {
    return {
      kind: 'bloodPressure', status: 'severely-elevated', severity: 'warning',
      title: `Severely elevated reading (${sysStr})`,
      explanation:
        'A reading at this level should be reviewed by a healthcare professional promptly, even without symptoms.',
      nextSteps: [
        'Rest for 5 minutes with your back supported and feet flat, then remeasure.',
        'Contact your clinic today — do not wait for your next scheduled review.',
        'If symptoms develop (chest pain, headache, blurred vision), seek emergency care immediately.',
      ],
      urgent: false, source,
      meta: { sys, dia },
    }
  }

  // Category = the higher of systolic/diastolic classifications.
  const elevatedHome = sys >= hypertensionLine || dia >= hypertensionDia
  const elevatedClinic = sys >= 140 || dia >= 90
  const elevated = home ? elevatedHome : elevatedClinic
  if (severe === false && elevated) {
    const repeated = input.hasHypertension === true
    return {
      kind: 'bloodPressure', status: repeated ? 'high-repeated-context' : 'elevated',
      severity: 'attention',
      title: `Elevated reading (${sysStr})`,
      explanation: `This is above the ${home ? 'home' : 'clinic'} reference (below ${hypertensionLine}/${hypertensionDia} mmHg). Single readings vary with posture, caffeine and stress — the pattern matters.`,
      nextSteps: [
        'Rest quietly for 5 minutes and remeasure to confirm.',
        'Measure at the same times each day for a fair comparison.',
        'If most readings over several days are elevated, arrange a professional review.',
      ],
      urgent: false, source,
      meta: { sys, dia },
    }
  }

  const slightlyHighSys = home && sys >= 130
  if (slightlyHighSys && !elevated) {
    return {
      kind: 'bloodPressure', status: 'slightly-elevated', severity: 'info',
      title: `Slightly elevated reading (${sysStr})`,
      explanation: `This is just above the ideal home range. It is not hypertension on its own.`,
      nextSteps: ['Keep measuring daily at the same time.', 'Reduce salty foods and notice stress levels.'],
      urgent: false, source,
      meta: { sys, dia },
    }
  }

  return {
    kind: 'bloodPressure', status: 'within-reference', severity: 'info',
    title: `Within reference (${sysStr})`,
    explanation: `This reading is within the general ${home ? 'home' : 'clinic'} reference (below ${hypertensionLine}/${hypertensionDia} mmHg).`,
    nextSteps: ['Continue regular measurement — trends are what matter.'],
    urgent: false, source,
    meta: { sys, dia },
  }
}

export interface WeightInput {
  kg?: number
  heightCm?: number
  previousKg?: number
  age?: number
  pregnant?: boolean
  ageUnder18?: boolean
}

export function assessWeight(input: WeightInput): AssessmentResult {
  const source = 'MOH Malaysia adult BMI classification (CPG Obesity)'
  const kg = input.kg
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg <= 0) {
    return {
      kind: 'weight', status: 'insufficient-data', severity: 'info',
      title: 'Weight not recorded',
      explanation: 'No numeric weight was captured.',
      nextSteps: ['Re-enter your weight, or scan your scale again.'],
      urgent: false, source,
    }
  }
  // BMI classification applies only to non-pregnant adults.
  const h = input.heightCm
  const bmi = h && h > 80 && h < 250 ? Math.round((kg / (h / 100) ** 2) * 10) / 10 : null
  if (input.pregnant || input.ageUnder18) {
    return {
      kind: 'weight', status: 'bmi-not-applicable', severity: 'info',
      title: `Weight recorded (${kg} kg)`,
      explanation:
        'Standard adult BMI classification does not apply during pregnancy or under age 18. Weight is recorded and trended only.',
      nextSteps: ['Track the trend across weeks rather than single readings.', 'Discuss weight changes with your healthcare professional.'],
      urgent: false, source,
      meta: { kg },
    }
  }
  let classification = 'Unknown'
  let severity: Severity = 'info'
  let guidance = ''
  if (bmi !== null) {
    if (bmi < 18.5) { classification = 'Underweight'; guidance = 'Gentle, nourishing meals matter most — consider discussing a plan with a professional.' }
    else if (bmi < 25) { classification = 'Healthy weight'; guidance = 'Your BMI is in the healthy range — small consistent habits keep it there.' }
    else if (bmi < 30) { classification = 'Overweight'; guidance = 'Slow, steady changes to meals and activity make the biggest difference. Small sustainable goals beat restrictive diets.' }
    else { classification = 'Obese'; guidance = 'Supportive, sustainable changes work best. Sihatkah tracks trends without judgement — a professional can help set a safe plan.' ; severity = 'attention' }
  }
  const trend =
    typeof input.previousKg === 'number' && input.previousKg > 0
      ? Math.round((kg - input.previousKg) * 10) / 10
      : null
  return {
    kind: 'weight', status: bmi === null ? 'recorded' : `bmi-${classification.toLowerCase().replace(' ', '-')}`,
    severity,
    title: `Weight recorded (${kg} kg)${classification !== 'Unknown' ? ` · BMI ${bmi} — ${classification}` : ''}`,
    explanation: guidance || 'Your weight is recorded. Trends over weeks matter more than a single reading.',
    nextSteps: ['Record at the same time of day for comparable trends.', 'Set small, sustainable goals if weight management is your focus.'],
    urgent: false, source,
    meta: { kg, bmi, classification, trend },
  }
}

export interface TemperatureInput {
  celsius?: number
  fahrenheit?: number
}

export function assessTemperature(input: TemperatureInput): AssessmentResult {
  const source = 'General adult fever references (MOH health education materials)'
  let c = input.celsius
  if (c === undefined && typeof input.fahrenheit === 'number') {
    c = Math.round(((input.fahrenheit - 32) * 5) / 9 * 10) / 10
  }
  if (c === undefined || !Number.isFinite(c) || c < 30 || c > 45) {
    return {
      kind: 'temperature', status: 'insufficient-data', severity: 'info',
      title: 'Reading not usable',
      explanation: 'No usable temperature value was captured (values outside 30–45 °C are usually device errors).',
      nextSteps: ['Retake the temperature with the device placed correctly.', 'Check the device unit setting (°C vs °F).'],
      urgent: false, source,
    }
  }
  const cStr = `${c} °C`
  if (c >= 40) {
    return {
      kind: 'temperature', status: 'high-fever', severity: 'warning',
      title: `High fever (${cStr})`,
      explanation: 'A temperature of 40 °C or above is a high fever and should be reviewed by a healthcare professional, especially if it persists.',
      nextSteps: ['Rest, drink fluids, and use fever-reducing medicine as labelled.', 'Seek care today; urgently if there is confusion, rash, stiff neck or breathing difficulty.'],
      urgent: false, source,
      meta: { c },
    }
  }
  if (c >= 38.0) {
    return {
      kind: 'temperature', status: 'fever', severity: 'attention',
      title: `Fever (${cStr})`,
      explanation: 'This is a fever — most commonly caused by infections that your body can fight, but monitor how you feel.',
      nextSteps: ['Rest and drink plenty of fluids.', 'Seek care if it lasts more than 3 days or you feel increasingly unwell.'],
      urgent: false, source,
      meta: { c },
    }
  }
  if (c >= 37.5) {
    return {
      kind: 'temperature', status: 'low-grade', severity: 'info',
      title: `Slightly raised temperature (${cStr})`,
      explanation: 'This is a mildly raised temperature — it can be normal after activity, a warm drink or a warm environment.',
      nextSteps: ['Rest for a few minutes and remeasure.', 'Watch for it becoming a fever.'],
      urgent: false, source,
      meta: { c },
    }
  }
  return {
    kind: 'temperature', status: 'within-reference', severity: 'info',
    title: `Within reference (${cStr})`,
    explanation: 'This is within the normal body temperature range (roughly 36.1–37.4 °C).',
    nextSteps: ['No action needed.'],
    urgent: false, source,
    meta: { c },
  }
}

export interface HeartRateInput {
  bpm?: number
  resting?: boolean
}

export function assessHeartRate(input: HeartRateInput): AssessmentResult {
  const source = 'General adult resting heart-rate references (60–100 bpm)'
  const bpm = input.bpm
  if (typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm <= 0) {
    return {
      kind: 'heartRate', status: 'insufficient-data', severity: 'info',
      title: 'Heart rate not recorded',
      explanation: 'No numeric pulse value was captured.',
      nextSteps: ['Re-enter the pulse from your monitor.'],
      urgent: false, source,
    }
  }
  if (bpm < 40 || bpm > 180) {
    return {
      kind: 'heartRate', status: 'potentially-critical', severity: 'urgent',
      title: `Unusual pulse (${bpm} bpm)`,
      explanation: 'This pulse is well outside the usual adult range. If you feel dizzy, faint, or have chest pain, this needs urgent attention.',
      nextSteps: ['Sit down and rest.', 'If symptoms are present, seek emergency care now.', 'Recheck after resting and share the readings with a professional.'],
      urgent: true, source,
      meta: { bpm },
    }
  }
  if (!input.resting && bpm > 120) {
    return {
      kind: 'heartRate', status: 'elevated-activity', severity: 'info',
      title: `Elevated pulse (${bpm} bpm)`,
      explanation: 'An elevated pulse is expected after activity, caffeine or stress. Assess it again after resting.',
      nextSteps: ['Rest 5 minutes and remeasure for a resting value.'],
      urgent: false, source,
      meta: { bpm },
    }
  }
  if (input.resting !== false && (bpm > 100 || bpm < 50)) {
    return {
      kind: 'heartRate', status: 'out-of-range', severity: 'attention',
      title: `Resting pulse outside the usual range (${bpm} bpm)`,
      explanation: 'For most adults the resting pulse is 60–100 bpm. Some healthy people sit below that; a single reading is not a diagnosis.',
      nextSteps: ['Recheck when rested.', 'If it repeats or you feel unwell, mention it to a healthcare professional.'],
      urgent: false, source,
      meta: { bpm },
    }
  }
  return {
    kind: 'heartRate', status: 'within-reference', severity: 'info',
    title: `Within reference (${bpm} bpm)`,
    explanation: 'This resting pulse is within the usual adult range of 60–100 bpm.',
    nextSteps: ['No action needed.'],
    urgent: false, source,
    meta: { bpm },
  }
}

/** Records a repeated-elevation flag for the notifications layer. */
export function isRepeatedElevation(recent: AssessmentResult[], kind: MeasurementKind): boolean {
  const same = recent.filter((r) => r.kind === kind)
  return same.length >= 2 && same.every((r) => r.severity === 'attention' || r.severity === 'warning' || r.severity === 'urgent')
}
