// Verification matrix from the requirements: BP and glucose test values.
const assert = require('node:assert/strict')
const { build } = require('rolldown')
const fs = require('node:fs')
const path = require('node:path')
const OUT = path.join(__dirname, '_bp_matrix.mjs')

;(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/services/healthAssessment.ts'), 'utf8')
  const bundle = await build({
    input: 'virtual-entry',
    plugins: [{ name: 'v', resolveId: (id) => (id === 'virtual-entry' ? id : null), load: (id) => (id === 'virtual-entry' ? { code: src, moduleType: 'ts' } : null) }],
    platform: 'neutral',
  })
  fs.writeFileSync(OUT, bundle.output[0].code)
  const A = await import('file:///' + OUT.split(path.sep).join('/'))
  fs.rmSync(OUT, { force: true })

  // BP matrix (home setting)
  const bpCases = [
    ['115/75', 'within-reference', false],
    ['135/88', 'elevated', false],
    ['152/96', 'elevated', false],
    ['165/105', 'elevated', false],  // systolic 165 < 180; dia 105 < 110 => elevated
    ['185/125', 'severely-elevated', false], // no symptoms => warning not emergency
  ]
  for (const [v, expected, urgent] of bpCases) {
    const [s, d] = v.split('/').map(Number)
    const r = A.assessBloodPressure({ systolic: s, diastolic: d, setting: 'home' })
    assert.equal(r.status, expected, `BP ${v}: got ${r.status}, expected ${expected}`)
    assert.equal(r.urgent, urgent, `BP ${v} urgency`)
    console.log('PASS BP', v, '->', r.status)
  }
  // 185/125 + symptom => emergency
  const rEm = A.assessBloodPressure({ systolic: 185, diastolic: 125, symptoms: ['severe headache'] })
  assert.equal(rEm.status, 'potential-emergency'); assert.equal(rEm.urgent, true)
  console.log('PASS BP 185/125 + symptom -> potential-emergency')

  // Glucose matrix (fasting)
  const glCases = [
    [2.8, 'severe-low', true],
    [5.1, 'within-target', false],
    [8.5, 'elevated', false],
    [12.5, 'elevated', false],
    [25.0, 'potentially-critical-high', true],
  ]
  for (const [v, expected, urgent] of glCases) {
    const r = A.assessGlucose({ mmolL: v, context: 'fasting', hasDiabetes: true })
    assert.equal(r.status, expected, `glucose ${v}: got ${r.status}, expected ${expected}`)
    assert.equal(r.urgent, urgent, `glucose ${v} urgency`)
    console.log('PASS glucose', v, '->', r.status)
  }
  // 8.5 after-meal for treated diabetes = within target (<10)
  const rAfter = A.assessGlucose({ mmolL: 8.5, context: 'after-meal', hasDiabetes: true })
  assert.equal(rAfter.status, 'within-target')
  console.log('PASS glucose 8.5 after-meal (diabetes) -> within-target')
  // 5.1 random unknown context no diabetes
  const rUn = A.assessGlucose({ mmolL: 5.1, context: 'random', hasDiabetes: false })
  assert.equal(rUn.status, 'within-reference')
  console.log('PASS glucose 5.1 random -> within-reference')
  console.log('ALL MATRIX TESTS PASSED')
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1) })
