import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  Camera,
  ChevronLeft,
  ImagePlus,
  RefreshCcw,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react'
import Button from './Button'
import TextInput from './TextInput'
import {
  analyseDeviceImage,
  compressImage,
  type DeviceReading,
} from '../services/deviceAnalysis'
import {
  assessGlucose,
  assessBloodPressure,
  assessWeight,
  assessTemperature,
  type AssessmentResult,
} from '../services/healthAssessment'
import AssessmentCard from './AssessmentCard'

export type DeviceType = 'glucose' | 'bloodPressure' | 'weight' | 'thermometer'

const deviceMeta: Record<
  DeviceType,
  { label: string; unit: string; valueLabel: string; placeholder: string }
> = {
  glucose: { label: 'Glucose Meter', unit: 'mmol/L', valueLabel: 'Blood glucose value', placeholder: 'e.g. 6.2' },
  bloodPressure: { label: 'Blood Pressure Monitor', unit: 'mmHg', valueLabel: 'Systolic / Diastolic', placeholder: 'e.g. 128' },
  weight: { label: 'Weighing Scale', unit: 'kg', valueLabel: 'Body weight', placeholder: 'e.g. 68.5' },
  thermometer: { label: 'Thermometer', unit: '°C', valueLabel: 'Temperature', placeholder: 'e.g. 36.8' },
}

const tips = [
  'Place the device display flat and fully in frame',
  'Avoid glare and shadows on the LCD screen',
  'Hold steady about 20 cm from the display',
]

/** Device-specific SVG illustration with a realistic LCD display. */
function DeviceIllustration({ device }: { device: DeviceType }) {
  const lcd = (
    <g>
      <rect x="26" y="30" width="48" height="22" rx="4" fill="#26384A" />
      <text x="50" y="46" textAnchor="middle" fontSize="13" fontWeight="800" fill="#7FE3A0" fontFamily="monospace">
        —
      </text>
    </g>
  )
  return (
    <svg viewBox="0 0 100 100" className="block h-40 w-full" aria-hidden="true">
      <circle cx="18" cy="18" r="10" fill="#F2C5AC" opacity="0.5" />
      <circle cx="86" cy="84" r="12" fill="#E3EFF8" />
      {device === 'glucose' && (
        <g>
          <rect x="22" y="22" width="56" height="56" rx="12" fill="#FFF9F4" stroke="#35658F" strokeWidth="3.5" />
          {lcd}
          <circle cx="38" cy="64" r="5" fill="#F2C5AC" />
          <rect x="50" y="61" width="20" height="6" rx="3" fill="#E3EFF8" />
          <rect x="70" y="34" width="8" height="30" rx="4" fill="#F2C5AC" />
        </g>
      )}
      {device === 'bloodPressure' && (
        <g>
          <rect x="22" y="22" width="56" height="48" rx="12" fill="#FFF9F4" stroke="#35658F" strokeWidth="3.5" />
          {lcd}
          <path d="M30 74c8-8 26-8 34 0" stroke="#35658F" strokeWidth="4" fill="none" strokeLinecap="round" />
          <ellipse cx="47" cy="78" rx="16" ry="7" fill="#E3EFF8" />
        </g>
      )}
      {device === 'weight' && (
        <g>
          <rect x="20" y="46" width="60" height="34" rx="12" fill="#FFF9F4" stroke="#35658F" strokeWidth="3.5" />
          {lcd}
          <circle cx="50" cy="58" r="3" fill="#F2C5AC" />
        </g>
      )}
      {device === 'thermometer' && (
        <g>
          <rect x="40" y="16" width="20" height="56" rx="10" fill="#FFF9F4" stroke="#35658F" strokeWidth="3.5" transform="rotate(12 50 50)" />
          {lcd}
        </g>
      )}
    </svg>
  )
}

interface MedicalDeviceScanProps {
  open: boolean
  device: DeviceType
  onClose: () => void
  /** Called with the confirmed reading. */
  onSave: (data: {
    category: string
    title: string
    value: string
    unit: string
    description: string
    context?: string
    time: string
    method: 'manual' | 'ai'
    /** Guideline-based assessment result for the confirmed reading. */
    assessment?: {
      status: string
      severity: 'info' | 'attention' | 'warning' | 'urgent'
      title: string
      explanation: string
      nextSteps: string[]
      urgent: boolean
      source: string
    } | null
  }) => void
}

const nowTime = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function MedicalDeviceScan({ open, device, onClose, onSave }: MedicalDeviceScanProps) {
  const meta = deviceMeta[device]
  const [image, setImage] = useState<string | null>(null)
  const [analysing, setAnalysing] = useState(false)
  const [analyzed, setAnalyzed] = useState(false)
  const [analysisNote, setAnalysisNote] = useState<string | null>(null)
  const [savedAssessment, setSavedAssessment] = useState<AssessmentResult | null>(null)
  const [consent, setConsent] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [glucoseUnit,setGlucoseUnit] = useState('')
  const [value, setValue] = useState('')
  const [value2, setValue2] = useState('')
  const [pulse, setPulse] = useState('')
  const [date, setDate] = useState(todayIso())
  const [time, setTime] = useState(nowTime())
  const [context, setContext] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | undefined>()
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  if (!open) return null

  function resetReading() {
    setAnalyzed(false)
    setConfirmed(false)
    setGlucoseUnit('')
    setAnalysisNote(null)
    setValue('')
    setValue2('')
    setPulse('')
    setError(undefined)
  }

  function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setError('Photo is too large. Please choose one under 10 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setImage(reader.result as string)
      resetReading()
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  /** Skip AI extraction and type the reading by hand (photo stays for reference). */
  function enterManual() {
    setAnalyzed(true)
    setAnalysisNote(null)
    setValue('')
    setValue2('')
    setPulse('')
    setError(undefined)
  }

  /** Run the real ILMU Vision extraction via the authenticated Edge Function. */
  async function runAnalysis() {
    if (!image) return
    setAnalysing(true)
    setError(undefined)
    try {
      const compressed = await compressImage(image)
      const result = await analyseDeviceImage(compressed, device)
      applyReadings(result.readings, result.readable)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed. Please try again.')
    } finally {
      setAnalysing(false)
    }
  }

  /** Map validated API readings into the editable form fields. */
  function applyReadings(readings: DeviceReading[], readable: boolean) {
    const find = (t: DeviceReading['type']) => readings.find((r) => r.type === t)
    if (device === 'glucose') {
      const r = find('glucose')
      if (r) {setValue(String(r.value));setGlucoseUnit(r.unit === 'mg/dL' ? 'mg/dL' : r.unit === 'mmol/L' ? 'mmol/L' : '')}
    } else if (device === 'bloodPressure') {
      const sys = find('systolic')
      const dia = find('diastolic')
      const p = find('pulse')
      if (sys) setValue(String(sys.value))
      if (dia) setValue2(String(dia.value))
      if (p) setPulse(String(p.value))
    } else if (device === 'weight') {
      const r = find('weight')
      if (r) setValue(String(r.value))
    } else if (device === 'thermometer') {
      const r = find('temperature')
      if (r) setValue(String(r.value))
    }
    if (!readable || readings.length === 0) {
      setAnalysisNote(
        'Some digits were unclear, so nothing was guessed. Check the photo and type the reading yourself.',
      )
    } else {
      setAnalysisNote(null)
    }
    setAnalyzed(true)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!confirmed) {setError('Confirm the reading matches your display.');return}
    if (device === 'glucose' && !glucoseUnit) {setError('Select the glucose unit shown on your meter.');return}
    if (!value.trim() || !Number.isFinite(Number(value)) || Number(value) <= 0) {
      setError('Please enter the reading — unreadable digits are never guessed.')
      return
    }
    if (device === 'bloodPressure' && (!value2.trim() || !Number.isFinite(Number(value2)) || Number(value2) <= 0 || Number(value2) >= Number(value))) {
      setError('Please enter both systolic and diastolic values.')
      return
    }
    setError(undefined)
    const finalValue = device === 'bloodPressure' ? `${value}/${value2}` : value
    // Run the centralised guideline-based assessment on the confirmed reading.
    const glucoseContext = /fast/i.test(context)
      ? 'fasting'
      : /after/i.test(context)
        ? 'after-meal'
        : /before/i.test(context)
          ? 'before-meal'
          : 'random'
    let assessment: AssessmentResult | null = null
    if (device === 'glucose' && Number(value) > 0) {
      assessment = assessGlucose({ ...(glucoseUnit === 'mg/dL' ? {mgDl:Number(value)} : {mmolL:Number(value)}), context: glucoseContext as 'fasting' | 'before-meal' | 'after-meal' | 'random' })
    } else if (device === 'bloodPressure' && Number(value) > 0 && Number(value2) > 0) {
      assessment = assessBloodPressure({ systolic: Number(value), diastolic: Number(value2), setting: 'home' })
    } else if (device === 'weight' && Number(value) > 0) {
      assessment = assessWeight({ kg: Number(value) })
    } else if (device === 'thermometer' && Number(value) > 0) {
      assessment = assessTemperature({ celsius: Number(value) })
    }
    onSave({
      category: device,
      title: meta.label,
      value: finalValue,
      unit: device === 'glucose' ? glucoseUnit : meta.unit,
      description:
        `Recorded via device scan${image ? ' (photo captured)' : ''}` +
        (device === 'bloodPressure' && pulse ? ` · pulse ${pulse} bpm` : '') +
        (notes ? ` · ${notes}` : ''),
      context,
      time,
      // 'ai' = AI Device Scan (DB constraint allows manual|voice|ai).
      method: 'ai',
      assessment: assessment
        ? { status: assessment.status, severity: assessment.severity, title: assessment.title, explanation: assessment.explanation, nextSteps: assessment.nextSteps, urgent: assessment.urgent, source: assessment.source }
        : null,
    })
    // Show the colour-coded assessment card immediately — the user should
    // never need to open Notes to discover an abnormal reading.
    if (assessment) {
      setSavedAssessment(assessment)
    } else {
      onClose()
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${meta.label} scan`}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-3 shadow-float"
      >
        <div className="mx-auto mb-1 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ocean-600 hover:bg-ocean-50"
          >
            <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wide text-ocean-600">
            Smart Health Scan
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scan"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
          >
            <X size={22} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <h2 className="text-center text-xl font-extrabold text-ink">Scan Your Device</h2>
        <p className="mt-1 text-center text-sm text-ink-soft">{meta.label}</p>

        {/* Device selection dropdown */}
        <label className="mt-3 block text-sm font-bold text-ink" htmlFor="device-type">
          Device
        </label>
        <select
          id="device-type"
          value={device}
          onChange={() => undefined}
          className="mt-1 min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-4 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
        >
          <option value={device}>{meta.label}</option>
        </select>

        {!image && (
          <>
            {/* Scanning area */}
            <div className="relative mt-4 overflow-hidden rounded-card bg-ocean-50 p-4">
              <span className="absolute left-3 top-3 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
              <span className="absolute right-3 top-3 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-ocean-600" aria-hidden="true" />
              <span className="absolute bottom-3 left-3 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-ocean-600" aria-hidden="true" />
              <span className="absolute bottom-3 right-3 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-ocean-600" aria-hidden="true" />
              <span className="absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-ocean-600/60" aria-hidden="true" />
              <DeviceIllustration device={device} />
            </div>

            <ul className="mt-3 space-y-1" aria-label="Capture tips">
              {tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs font-semibold text-ink-soft">
                  <Sparkles size={13} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
                  {tip}
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-col gap-3">
              <Button fullWidth onClick={() => cameraRef.current?.click()}>
                <span className="inline-flex items-center gap-2">
                  <Camera size={20} strokeWidth={2.2} aria-hidden="true" />
                  Take Photo
                </span>
              </Button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ocean-600 bg-white text-base font-bold text-ocean-600"
              >
                <ImagePlus size={20} strokeWidth={2.2} aria-hidden="true" />
                Upload from Gallery
              </button>
              <button
                type="button"
                onClick={enterManual}
                className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-bold text-ocean-600"
              >
                <ScanLine size={16} strokeWidth={2.2} aria-hidden="true" />
                Enter Reading Manually
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 text-center text-sm font-bold text-ink-soft"
              >
                Cancel
              </button>
            </div>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImage} />
            <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />
          </>
        )}

        {image && !analyzed && (
          <>
            <div className="mt-4 overflow-hidden rounded-card shadow-card">
              <img src={image} alt="Captured device display" className="max-h-72 w-full object-cover" />
            </div>
            <div className="mt-3 rounded-2xl bg-amber-50 p-3">
              <p className="text-sm font-extrabold text-amber-800">Confirm before processing</p>
              <p className="mt-1 text-xs leading-snug text-amber-900">
                Uploading a health photograph sends it to ILMU Vision for processing (credentials stay
                server-side). Nothing is uploaded without your consent, and photos are not retained
                after extraction.
              </p>
            </div>
            <label className="mt-3 flex items-start gap-3">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
              />
              <span className="text-sm font-bold text-ink">
                I consent to this photo being processed to extract my reading.
              </span>
            </label>
            <div className="mt-4 flex flex-col gap-3">
              <Button fullWidth disabled={!consent || analysing} onClick={() => void runAnalysis()}>
                <span className="inline-flex items-center gap-2">
                  {analysing && <RefreshCcw size={18} strokeWidth={2.2} className="animate-spin" aria-hidden="true" />}
                  {analysing ? 'Analysing photo…' : 'Analyse Photo'}
                </span>
              </Button>
              <button
                type="button"
                onClick={enterManual}
                disabled={analysing}
                className="min-h-11 text-center text-sm font-bold text-ocean-600"
              >
                Enter Reading Manually Instead
              </button>
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                disabled={analysing}
                className="min-h-11 text-center text-sm font-bold text-ocean-600"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={() => {
                  setImage(null)
                  resetReading()
                }}
                disabled={analysing}
                className="min-h-11 text-center text-sm font-bold text-ink-soft"
              >
                Remove Photo
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
                {error}
              </p>
            )}
          </>
        )}

        {/* Review: image (if any) + editable readings */}
        {analyzed && (
          <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
            {image && (
              <div className="relative overflow-hidden rounded-card shadow-card">
                <img src={image} alt="Captured device display" className="max-h-56 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setImage(null)
                    resetReading()
                  }}
                  aria-label="Replace image"
                  className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-ink"
                >
                  <RefreshCcw size={18} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            )}
            {analysisNote && (
              <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-bold leading-snug text-amber-900">
                {analysisNote}
              </p>
            )}

            <div className="rounded-2xl bg-white p-4 ring-2 ring-ocean-50">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                <ScanLine size={14} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />
                {image
                  ? 'Extracted reading — edit anything that looks wrong. Unreadable digits are never guessed.'
                  : 'Enter the reading from your device display.'}
              </p>
              {device === 'bloodPressure' ? (
                <>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <TextInput
                      label="Systolic (mmHg)"
                      type="number"
                      inputMode="numeric"
                      placeholder="e.g. 128"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    />
                    <TextInput
                      label="Diastolic (mmHg)"
                      type="number"
                      inputMode="numeric"
                      placeholder="e.g. 82"
                      value={value2}
                      onChange={(e) => setValue2(e.target.value)}
                    />
                  </div>
                  <div className="mt-3">
                    <TextInput
                      label="Pulse (optional, bpm)"
                      type="number"
                      inputMode="numeric"
                      placeholder="e.g. 72"
                      value={pulse}
                      onChange={(e) => setPulse(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <div className="mt-2">
                  {device === 'glucose' && <label className="text-sm">Meter unit<select className="ml-2 p-2" value={glucoseUnit} onChange={e=>{setGlucoseUnit(e.target.value);setConfirmed(false)}}><option value="">Choose unit</option><option>mmol/L</option><option>mg/dL</option></select></label>}
                  <TextInput
                    label={`${meta.valueLabel} (${device === 'glucose' ? glucoseUnit || 'choose unit' : meta.unit})`}
                    type="number"
                    inputMode="decimal"
                    placeholder={meta.placeholder}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    error={error}
                  />
                </div>
              )}
              {device === 'bloodPressure' && error && (
                <p className="mt-1 text-sm text-red-600">{error}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <TextInput label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <TextInput
              label="Measurement context (optional)"
              placeholder="e.g. Before breakfast"
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
            <TextInput
              label="Notes (optional)"
              placeholder="Any additional details"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-6 w-6 shrink-0 accent-ocean-600"
              />
              <span className="text-sm font-bold text-ink">
                I confirm this reading is correct and matches my device display.
              </span>
            </label>

            <Button type="submit" disabled={!confirmed} fullWidth>
              Confirm &amp; Save Reading
            </Button>
          </form>
        )}

        {savedAssessment && (
          <div className="mt-4 flex flex-col gap-3">
            <AssessmentCard assessment={savedAssessment} />
            <p className="text-center text-sm font-bold text-ink-soft">
              Reading saved to your Health Diary.
            </p>
            <Button fullWidth onClick={() => { onClose(); setSavedAssessment(null) }}>
              Done
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export { DeviceIllustration, deviceMeta, tips as deviceScanTips }
export type { MedicalDeviceScanProps }
