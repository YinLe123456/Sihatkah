// Unit tests for the deterministic health assessment engine.
// Run: node tests/health-assessment.test.cjs
// Guideline boundary tests: complete, partial, invalid and abnormal data.
const assert = require('node:assert/strict')
const { execSync } = require('child_process')
const fs = require('node:fs')
const path = require('node:path')

// Transpile the TS service with the project's rolldown build (TS7 has no
// transpileModule).
const OUT = path.join(__dirname, '_assessment_transpiled.mjs')
async function buildOnce() {
  const { build } = require('rolldown')
  const src = fs.readFileSync(
    path.join(__dirname, '../src/services/healthAssessment.ts'), 'utf8')
  const bundle = await build({
    input: 'virtual-entry',
    plugins: [{
      name: 'virtual',
      resolveId: (id) => (id === 'virtual-entry' ? id : null),
      load: (id) => (id === 'virtual-entry' ? { code: src, moduleType: 'ts' } : null),
    }],
    platform: 'neutral',
  })
  let code = bundle.output[0].code
  code = code.replace(/^export default /m, '')
  code = code.replace(/^export type /gm, '')
  code = code.replace(/^export interface /gm, '')
  fs.writeFileSync(OUT, code)
}

let A // the assessment module under test

const tests = []
function test(name, fn) { tests.push([name, fn]) }

// --- Glucose ---
test('glucose severe low <3.0 is urgent', () => {
  const r = A.assessGlucose({ mmolL: 2.8, context: 'random' })
  assert.equal(r.status, 'severe-low'); assert.equal(r.urgent, true); assert.equal(r.severity, 'urgent')
})
test('glucose low <3.9 is warning, not urgent', () => {
  const r = A.assessGlucose({ mmolL: 3.5, context: 'fasting' })
  assert.equal(r.status, 'low'); assert.equal(r.severity, 'warning'); assert.equal(r.urgent, false)
})
test('glucose fasting in target for treated diabetes', () => {
  const r = A.assessGlucose({ mmolL: 6.5, context: 'fasting', hasDiabetes: true })
  assert.equal(r.status, 'within-target'); assert.equal(r.severity, 'info')
})
test('glucose after-meal 9.5 within target (<10)', () => {
  const r = A.assessGlucose({ mmolL: 9.5, context: 'after-meal', hasDiabetes: true })
  assert.equal(r.status, 'within-target')
})
test('glucose after-meal 10.5 elevated', () => {
  const r = A.assessGlucose({ mmolL: 10.5, context: 'after-meal' })
  assert.equal(r.status, 'elevated'); assert.equal(r.severity, 'attention')
})
test('glucose very high 26 is urgent critical', () => {
  const r = A.assessGlucose({ mmolL: 26, context: 'random' })
  assert.equal(r.status, 'potentially-critical-high'); assert.equal(r.urgent, true)
})
test('glucose mg/dL conversion 126 mg/dL -> ~7.0 mmol/L', () => {
  const r = A.assessGlucose({ mgDl: 126, context: 'fasting' })
  assert.equal(r.meta.mmol, 7.0)
})
test('glucose missing value is insufficient-data', () => {
  const r = A.assessGlucose({ context: 'random' })
  assert.equal(r.status, 'insufficient-data')
})
test('glucose single high reading never diagnoses diabetes', () => {
  const r = A.assessGlucose({ mmolL: 15, context: 'random', hasDiabetes: false })
  assert.ok(!/diagnos/i.test(r.explanation))
})

// --- Blood pressure ---
test('bp home 118/76 within reference', () => {
  const r = A.assessBloodPressure({ systolic: 118, diastolic: 76, setting: 'home' })
  assert.equal(r.status, 'within-reference')
})
test('bp home 138/88 elevated (home threshold 135/85)', () => {
  const r = A.assessBloodPressure({ systolic: 138, diastolic: 88, setting: 'home' })
  assert.equal(r.status, 'elevated'); assert.equal(r.severity, 'attention')
})
test('bp clinic 138/88 within clinic reference (140/90)', () => {
  const r = A.assessBloodPressure({ systolic: 138, diastolic: 88, setting: 'clinic' })
  assert.equal(r.status, 'within-reference')
})
test('bp higher category wins: 128/95 is elevated', () => {
  const r = A.assessBloodPressure({ systolic: 128, diastolic: 95, setting: 'home' })
  assert.equal(r.status, 'elevated')
})
test('bp 185/110 severely elevated (no symptoms) is warning', () => {
  const r = A.assessBloodPressure({ systolic: 185, diastolic: 110 })
  assert.equal(r.status, 'severely-elevated'); assert.equal(r.urgent, false)
})
test('bp 185/115 + chest pain is potential emergency (999)', () => {
  const r = A.assessBloodPressure({ systolic: 185, diastolic: 115, symptoms: ['chest pain'] })
  assert.equal(r.status, 'potential-emergency'); assert.equal(r.urgent, true)
  assert.match(r.nextSteps.join(' '), /999/)
})
test('bp missing diastolic is insufficient-data', () => {
  const r = A.assessBloodPressure({ systolic: 120 })
  assert.equal(r.status, 'insufficient-data')
})
test('bp never auto-diagnoses hypertension', () => {
  const r = A.assessBloodPressure({ systolic: 150, diastolic: 95 })
  assert.ok(!/diagnos/i.test(r.explanation))
})

// --- Weight / BMI ---
test('weight BMI classification: 70kg/170cm healthy', () => {
  const r = A.assessWeight({ kg: 70, heightCm: 170 })
  assert.equal(r.meta.classification, 'Healthy weight')
})
test('weight BMI classification: 95kg/170cm obese, supportive tone', () => {
  const r = A.assessWeight({ kg: 95, heightCm: 170 })
  assert.equal(r.meta.classification, 'Obese')
  assert.ok(/supportive|sustainable/i.test(r.explanation))
  assert.ok(!/shame|restrictive diet required/i.test(r.explanation))
})
test('weight BMI not applied during pregnancy', () => {
  const r = A.assessWeight({ kg: 70, heightCm: 170, pregnant: true })
  assert.equal(r.status, 'bmi-not-applicable')
})
test('weight invalid value insufficient-data', () => {
  const r = A.assessWeight({ kg: -5 })
  assert.equal(r.status, 'insufficient-data')
})

// --- Temperature ---
test('temperature 39.5 fever attention', () => {
  const r = A.assessTemperature({ celsius: 39.5 })
  assert.equal(r.status, 'fever'); assert.equal(r.severity, 'attention')
})
test('temperature 41 high fever warning', () => {
  const r = A.assessTemperature({ celsius: 41 })
  assert.equal(r.status, 'high-fever')
})
test('temperature 36.8 within reference', () => {
  const r = A.assessTemperature({ celsius: 36.8 })
  assert.equal(r.status, 'within-reference')
})
test('temperature F conversion 100.4F -> 38C fever', () => {
  const r = A.assessTemperature({ fahrenheit: 100.4 })
  assert.equal(r.status, 'fever')
})
test('temperature 55C implausible -> insufficient-data', () => {
  const r = A.assessTemperature({ celsius: 55 })
  assert.equal(r.status, 'insufficient-data')
})

// --- Heart rate ---
test('hr 72 resting within reference', () => {
  const r = A.assessHeartRate({ bpm: 72, resting: true })
  assert.equal(r.status, 'within-reference')
})
test('hr 130 not resting = expected, info', () => {
  const r = A.assessHeartRate({ bpm: 130, resting: false })
  assert.equal(r.status, 'elevated-activity'); assert.equal(r.severity, 'info')
})
test('hr 35 urgent', () => {
  const r = A.assessHeartRate({ bpm: 35, resting: true })
  assert.equal(r.urgent, true)
})
test('hr 45 resting attention (below usual range)', () => {
  const r = A.assessHeartRate({ bpm: 45, resting: true })
  assert.equal(r.status, 'out-of-range'); assert.equal(r.severity, 'attention')
})

// --- Repeated elevation ---
test('repeated elevation detection', () => {
  const e1 = A.assessGlucose({ mmolL: 12, context: 'fasting' })
  const e2 = A.assessGlucose({ mmolL: 13, context: 'fasting' })
  assert.equal(A.isRepeatedElevation([e1, e2], 'glucose'), true)
  const ok = A.assessGlucose({ mmolL: 5.5, context: 'fasting' })
  assert.equal(A.isRepeatedElevation([e1, ok], 'glucose'), false)
})

;(async () => {
  await buildOnce()
  const module_ = await import('file:///' + OUT.split(String.fromCharCode(92)).join('/'))
  A = module_
  let pass = 0; let fail = 0
  for (const [name, fn] of tests) {
    try { fn(); pass++; console.log('PASS', name) }
    catch (e) { fail++; console.error('FAIL', name, '-', e.message) }
  }
  fs.rmSync(OUT, { force: true })
  console.log(`\n${pass} passed, ${fail} failed`)
  if (fail > 0) process.exit(1)
})().catch((e) => { console.error('HARNESS ERROR:', e.message); process.exit(1) })
