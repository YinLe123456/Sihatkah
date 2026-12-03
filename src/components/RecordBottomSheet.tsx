import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Droplet,
  HeartPulse,
  Mic,
  Pencil,
  ScanLine,
  Sparkles,
  Thermometer,
  Utensils,
  Weight,
  X,
} from 'lucide-react'
import Button from './Button'
import TextInput from './TextInput'
import { useMedication } from '../state/MedicationContext'
import { assessGlucose, assessBloodPressure, assessWeight, assessTemperature } from '../services/healthAssessment'
import MedicalDeviceScan from './MedicalDeviceScan'
import type { DeviceType } from './MedicalDeviceScan'
import { startRecording, transcribeRecording } from '../services/voiceRecord'
import type { VoiceRecord } from '../services/voiceRecord'

export interface RecordDraft {
  category: string
  title: string
  value?: string
  unit?: string
  description: string
  context?: string
  time: string
  method: 'voice' | 'manual' | 'ai'
  /** Guideline-based assessment from the device scanner (glucose/BP/etc). */
  assessment?: {
    status: string
    severity: 'info' | 'attention' | 'warning' | 'urgent'
    title: string
    explanation: string
    nextSteps: string[]
    urgent: boolean
    source: string
  } | null
  nutrition?: {
    kcal: number | null
    satfat?: number | null
    reliable?: boolean
    partial?: boolean
    sources?: string[]
    scanId?: string
    carbs?: number | null
    sugar?: number | null
    protein?: number | null
    fat?: number | null
    fibre?: number | null
    sodium?: number | null
  }
}

export type SheetStep = 'options' | 'scan-type' | 'device-select' | 'voice' | 'review' | 'form'

interface RecordBottomSheetProps {
  open: boolean
  onClose: () => void
  /** When provided, the sheet edits this record; otherwise it creates a new one. */
  editRecord?: (RecordDraft & { id: string }) | undefined
  onSave?: (data: RecordDraft) => void
  /** Called when the user records a scheduled medication intake. */
}

const nowTime = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const categoryOptions = [
  { id: 'meal', label: 'Food and drinks', unit: '' },
  { id: 'glucose', label: 'Blood glucose', unit: 'mmol/L' },
  { id: 'bloodPressure', label: 'Blood pressure', unit: 'mmHg' },
  { id: 'medication', label: 'Medication', unit: '' },
  { id: 'sleep', label: 'Sleep', unit: 'hrs' },
  { id: 'weight', label: 'Weight', unit: 'kg' },
  { id: 'activity', label: 'Exercise', unit: 'min' },
  { id: 'symptoms', label: 'Symptoms', unit: '' },
  { id: 'note', label: 'Other health notes', unit: '' },
] as const

export default function RecordBottomSheet({
  open,
  onClose,
  editRecord,
  onSave,
  initialStep,
}: RecordBottomSheetProps & { initialStep?: SheetStep }) {
  const { schedules } = useMedication()
  const editing = Boolean(editRecord)
  const [step, setStep] = useState<SheetStep>(editing ? 'form' : (initialStep ?? 'options'))
  const [category, setCategory] = useState(editRecord?.category ?? 'glucose')
  const [title, setTitle] = useState(editRecord?.title ?? '')
  const [value, setValue] = useState(editRecord?.category === 'bloodPressure' ? (editRecord.value ?? '').split('/')[0] : editRecord?.value ?? '')
  const [value2, setValue2] = useState(editRecord?.category === 'bloodPressure' ? (editRecord.value ?? '').split('/')[1] ?? '' : '')
  const [pulse, setPulse] = useState('')
  const [date, setDate] = useState(todayIso())
  const [description, setDescription] = useState(editRecord?.description ?? '')
  const [context, setContext] = useState(editRecord?.context ?? '')
  const [time, setTime] = useState(editRecord?.time ?? nowTime())
  const [method, setMethod] = useState<'voice' | 'manual' | 'ai'>(editRecord?.method === 'ai' ? 'manual' : (editRecord?.method ?? 'manual'))
  const [nutrition, setNutrition] = useState<RecordDraft['nutrition']>(editRecord?.nutrition)

  // Voice flow state
  const [phase, setPhase] = useState<'idle' | 'recording' | 'processing' | 'done'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [transcript, setTranscript] = useState('')
  const [missingInfo, setMissingInfo] = useState<string[]>([])
  const [voiceError, setVoiceError] = useState('')
  const [voiceConsent, setVoiceConsent] = useState(false)
  const [voiceRecords, setVoiceRecords] = useState<VoiceRecord[]>([])
  const [voiceUnit,setVoiceUnit] = useState(editRecord?.unit === 'mg/dL' ? 'mg/dL' : 'mmol/L')
  const recording = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null)
  const generation = useRef(0)
  function cancelVoice() { generation.current++; recording.current?.cancel(); recording.current = null }
  useEffect(() => () => { generation.current++; recording.current?.cancel(); recording.current = null }, [])
  useEffect(() => { if (!open || step !== 'voice') cancelVoice() }, [open, step])

  // Medication intake selection (manual form)
  const [medScheduleId, setMedScheduleId] = useState('')
  const [deviceScan, setDeviceScan] = useState<DeviceType | null>(null)

  // Close on Escape; lock body scroll while open.
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  // Recording timer
  useEffect(() => {
    if (phase !== 'recording') return
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [phase])

  useEffect(() => {
    if (!open) {
      setStep(editing ? 'form' : 'options')
      setPhase('idle')
      setSeconds(0)
      setTranscript('')
      setMissingInfo([])
      setNote('')
      setValue2('')
      setPulse('')
      setCategory(editRecord?.category ?? 'glucose')
      setTitle(editRecord?.title ?? '')
      setValue(editRecord?.value ?? '')
      setDescription(editRecord?.description ?? '')
      setContext(editRecord?.context ?? '')
      setNutrition(editRecord?.nutrition)
      setTime(editRecord?.time ?? nowTime())
      setDate(todayIso())
      setMethod(editRecord?.method ?? 'manual')
      setVoiceConsent(false)
      setVoiceRecords([])
      setVoiceError('')
      setVoiceUnit('mmol/L')
      setMedScheduleId('')
      setDeviceScan(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const [note, setNote] = useState('')

  if (!open) return null

  const selectedCategory = categoryOptions.find((c) => c.id === category)
  const needsValue = Boolean(selectedCategory?.unit)

  function startVoice() {
    setMethod('voice'); setStep('voice'); setPhase('idle'); setVoiceError(''); setTranscript(''); setVoiceRecords([]); setNutrition(undefined); setValue(''); setValue2(''); setMissingInfo([])
  }
  async function beginVoice() {
    if (!voiceConsent) return
    cancelVoice(); const run = generation.current
    setVoiceError(''); setSeconds(0); setPhase('processing')
    try {
      const handle = await startRecording()
      if (run !== generation.current) { handle.cancel(); return }
      recording.current = handle; setPhase('recording')
    } catch (err) { if (run === generation.current) {setVoiceError(err instanceof Error ? err.message : 'Microphone unavailable.'); setPhase('idle')} }
  }
  function selectVoiceRecord(r: VoiceRecord) {
    const cat = r.category === 'temperature' ? 'note' : r.category
    setCategory(cat); setTitle(r.title || ''); setDescription(r.description || ''); setContext(r.context || '')
    setTime(r.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : nowTime())
    const [first,second] = String(r.value ?? '').split('/')
    setValue(first); setValue2(second ?? ''); setNutrition(undefined)
    setVoiceUnit(r.unit === 'mg/dL' ? 'mg/dL' : r.unit === 'mmol/L' ? 'mmol/L' : '')
    setMissingInfo((r.confidence === 'low' ? ['Please verify the extracted information.'] : []).concat(cat === 'glucose' && !r.unit ? ['Confirm glucose unit.'] : []))
    if (r.category === 'temperature') setDescription(`${r.value ?? ''} ${r.unit ?? ''} ${r.description ?? ''}`.trim())
  }
  async function stopVoice() {
    const handle = recording.current; if (!handle) return
    recording.current = null; const run = generation.current; setPhase('processing')
    try {
      const audio = await handle.stop()
      const result = await transcribeRecording(audio.dataUrl,audio.mimeType)
      if (run !== generation.current) return
      setTranscript(result.transcript); setVoiceRecords(result.records)
      if (!result.records.length) throw new Error('No health records were recognised. Try again or enter manually.')
      selectVoiceRecord(result.records[0]); setPhase('done')
    } catch (err) { if (run === generation.current) {setVoiceError(err instanceof Error ? err.message : 'Transcription failed.'); setPhase('idle')} }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const catMeta = categoryOptions.find((c) => c.id === category)
    let finalValue = needsValue ? value : undefined
    let finalUnit: string | undefined = needsValue ? selectedCategory?.unit : undefined
    if (category === 'glucose') finalUnit = voiceUnit
    if (needsValue && (!value.trim() || !Number.isFinite(Number(value)) || Number(value) <= 0 || (category === 'glucose' && !finalUnit) || (category === 'bloodPressure' && (!value2.trim() || !Number.isFinite(Number(value2)) || Number(value2) <= 0 || Number(value2) >= Number(value))))) { setVoiceError('Enter valid readings and confirm the unit.'); return }
    setVoiceError('')
    let finalTitle = title || catMeta?.label || 'Record'
    let finalDescription = description

    if (category === 'bloodPressure') {
      finalValue = `${value}/${value2}`
      finalUnit = 'mmHg'
      if (pulse) finalDescription = `${description} · pulse ${pulse} bpm`.trim()
      finalTitle = title || 'Blood pressure'
    }
    if (category === 'medication') {
      const sched = schedules.find((s) => s.id === medScheduleId)
      if (sched) {
        finalTitle = `${sched.name} ${sched.dosage}${sched.unit}`
        finalValue = '1 dose'
        finalDescription = `Taken${context ? ` · ${context}` : ''}${note ? ` · ${note}` : ''}`
      }
    }

    // Guideline-based assessment for numeric vitals (same engine as device
    // scanner and manual entry). Method stays 'voice' = AI Voice Recording.
    let assessment: RecordDraft['assessment'] = null
    const fv = finalValue ?? ''
    const n = Number(fv)
    if (category === 'glucose' && Number.isFinite(n) && n > 0) {
      assessment = assessGlucose({ mmolL: voiceUnit === 'mg/dL' ? undefined : n, mgDl: voiceUnit === 'mg/dL' ? n : undefined, context: /fast/i.test(context) ? 'fasting' : /after/i.test(context) ? 'after-meal' : /before/i.test(context) ? 'before-meal' : 'random' })
    } else if (category === 'bloodPressure' && fv.includes('/')) {
      const [s, d] = fv.split('/').map(Number)
      if (Number.isFinite(s) && Number.isFinite(d)) assessment = assessBloodPressure({ systolic: s, diastolic: d, setting: 'home' })
    } else if (category === 'weight' && Number.isFinite(n) && n > 0) {
      assessment = assessWeight({ kg: n })
    } else if (category === 'note' && voiceUnit === '°C' && Number.isFinite(n) && n > 0) {
      assessment = assessTemperature({ celsius: n })
    }
    onSave?.({
      category,
      title: finalTitle,
      value: finalValue,
      unit: finalUnit,
      description: finalDescription,
      context,
      time,
      method,
      nutrition: category === 'meal'
        ? nutrition
        : assessment
          ? ({ assessment } as unknown as RecordDraft['nutrition'])
          : undefined,
    })
    onClose()
  }

  const timerLabel = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Record Your Health"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[90dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-6 pb-8 pt-3 shadow-float"
      >
        {/* Drag handle */}
        <div className="mx-auto mb-1 h-1.5 w-12 cursor-grab rounded-full bg-hairline" aria-hidden="true" />

        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          {step !== 'options' && !editing ? (
            <button
              type="button"
              onClick={() => setStep('options')}
              aria-label="Back to recording options"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-ocean-600 hover:bg-ocean-50"
            >
              <ArrowLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : (
            <span className="h-11 w-11" aria-hidden="true" />
          )}
          <h2 className="text-xl font-extrabold text-ink">Record Your Health</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recording sheet"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-ocean-50"
          >
            <X size={22} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Step: options */}
        {step === 'options' && (
          <div className="flex flex-col gap-3 pb-2">
            <button
              type="button"
              onClick={() => setStep('scan-type')}
              className="flex min-h-20 w-full items-center gap-3 rounded-2xl bg-ocean-600 px-5 py-4 text-left text-white transition-colors hover:bg-ocean-700"
            >
              <Camera size={30} strokeWidth={2} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold">Scan with AI</span>
                <span className="block text-sm text-white/80">
                  Identify your food and understand its estimated nutrition.
                </span>
              </span>
              <ScanLine size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={startVoice}
              className="flex min-h-20 w-full items-center gap-3 rounded-2xl bg-ocean-50 px-5 py-4 text-left transition-colors hover:bg-ocean-100"
            >
              <Mic size={28} strokeWidth={2} className="shrink-0 text-ocean-600" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-ink">Speak to Record</span>
                <span className="block text-sm text-ink-soft">Tell us about your health naturally.</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMethod('manual')
                setStep('form')
              }}
              className="flex min-h-20 w-full items-center gap-3 rounded-2xl bg-ocean-50 px-5 py-4 text-left transition-colors hover:bg-ocean-100"
            >
              <Pencil size={26} strokeWidth={2} className="shrink-0 text-ocean-600" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-ink">Manual Entry</span>
                <span className="block text-sm text-ink-soft">Fill in the details yourself.</span>
              </span>
            </button>
          </div>
        )}

        {/* Step: scan type - Food & Drinks vs Medical Device */}
        {step === 'scan-type' && (
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-base text-ink-soft">What would you like to scan?</p>
            <button
              type="button"
              onClick={() => {
                onClose()
                window.setTimeout(() => window.location.assign('/food-scan'), 50)
              }}
              className="flex min-h-28 w-full items-center gap-4 rounded-2xl bg-ocean-600 px-5 py-4 text-left text-white transition-colors hover:bg-ocean-700"
            >
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15" aria-hidden="true">
                <Utensils size={32} strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold">Food &amp; Drinks</span>
                <span className="block text-sm text-white/80">
                  Photograph your meal for estimated nutrition.
                </span>
              </span>
              <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setStep('device-select')}
              className="flex min-h-28 w-full items-center gap-4 rounded-2xl bg-peach-50 px-5 py-4 text-left transition-colors hover:bg-peach-100"
            >
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white shadow-card" aria-hidden="true">
                <ScanLine size={30} strokeWidth={2} className="text-ocean-600" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold text-ink">Medical Device</span>
                <span className="block text-sm text-ink-soft">
                  Capture a reading from a connected monitor.
                </span>
              </span>
              <ChevronRight size={20} strokeWidth={2.2} className="text-ink-soft" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Step: medical device selection */}
        {step === 'device-select' && (
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-base text-ink-soft">Choose your device to scan or enter a reading.</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'glucose', label: 'Glucose Meter', icon: Droplet, hint: 'mmol/L reading' },
                { id: 'bloodPressure', label: 'Blood Pressure Monitor', icon: HeartPulse, hint: 'systolic / diastolic' },
                { id: 'weight', label: 'Weighing Scale', icon: Weight, hint: 'kilograms' },
                { id: 'thermometer', label: 'Thermometer', icon: Thermometer, hint: '°C reading' },
              ].map(({ id, label, icon: Icon, hint }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDeviceScan(id as DeviceType)}
                  className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-hairline bg-white p-4 text-center transition-colors hover:border-ocean-600"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600" aria-hidden="true">
                    <Icon size={26} strokeWidth={2} />
                  </span>
                  <span className="text-sm font-extrabold leading-tight text-ink">{label}</span>
                  <span className="text-[11px] font-semibold text-ink-soft">{hint}</span>
                </button>
              ))}
            </div>
            <p className="text-xs font-bold text-ink-soft">
              Upload a device photo or enter readings manually.
            </p>
          </div>
        )}

        {/* Medical device scan flow */}
        {deviceScan !== null && <MedicalDeviceScan
          key={deviceScan}
          open={true}
          device={(deviceScan ?? 'glucose') as DeviceType}
          onClose={() => setDeviceScan(null)}
          onSave={(data) => {
            // Assessment travels as structured data inside nutrition JSON —
            // never appended to the description (prevents duplicated text).
            const assessment = data.assessment
            onSave?.({
              ...data,
              category: data.category === 'thermometer' ? 'note' : data.category,
              description: data.description,
              assessment,
            })
            setDeviceScan(null)
            onClose()
          }}
        />}

        {/* Step: voice */}
        {step === 'voice' && (
          <div className="py-2 text-center">
            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              {phase === 'recording' && (
                <span className="absolute inset-0 animate-ping rounded-full bg-ocean-600/20" aria-hidden="true" />
              )}
              <span
                className={`flex h-24 w-24 items-center justify-center rounded-full ${
                  phase === 'recording' ? 'bg-ocean-600 text-white' : 'bg-ocean-50 text-ocean-600'
                }`}
                aria-hidden="true"
              >
                <Mic size={44} strokeWidth={2} />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-ink" aria-live="polite">
              {phase === 'recording' && timerLabel}
              {phase === 'processing' && 'Processing…'}
              {phase === 'done' && 'Done!'}
            </p>
            <p className="mt-1 text-sm font-bold text-ink-soft">
              English · Bahasa Melayu · Mandarin · mixed languages supported
            </p>

            {voiceError && <p role="alert" className="mt-3 text-sm text-red-700">{voiceError}</p>}
            {phase === 'idle' && <div className="mt-4 flex flex-col gap-3 text-left"><label className="flex gap-2 text-sm"><input type="checkbox" checked={voiceConsent} onChange={e=>setVoiceConsent(e.target.checked)}/>I consent to sending this recording to the AI service for transcription.</label><Button fullWidth disabled={!voiceConsent} onClick={()=>void beginVoice()}>Start Recording</Button><Button fullWidth onClick={()=>{setMethod('manual');setStep('form')}}>Enter manually</Button></div>}
            {phase === 'recording' && (
              <div className="mt-5 flex flex-col gap-3">
                <Button fullWidth onClick={stopVoice}>
                  Stop Recording
                </Button>
                <button
                  type="button"
                  onClick={() => setStep('options')}
                  className="min-h-12 text-center text-base font-bold text-ink-soft"
                >
                  Cancel
                </button>
              </div>
            )}

            {phase === 'processing' && (
              <p className="mt-5 flex items-center justify-center gap-2 text-base font-bold text-ocean-600">
                <Sparkles size={18} strokeWidth={2} className="animate-pulse" aria-hidden="true" />
                Transcribing your recording…
              </p>
            )}

            {phase === 'done' && (
              <div className="mt-4 text-left">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Transcript</p>
                <p className="mt-1 rounded-2xl bg-peach-50 px-4 py-3 text-base font-bold text-ink">
                  “{transcript}”
                </p>
                <p className="mt-2 text-xs font-bold text-ink-soft">
                  Review the transcription and confirm the extracted values before saving.
                </p>

                {voiceRecords.length > 1 && <div className="mt-3 flex flex-col gap-2"><p className="text-sm">Select a record to review and save individually.</p>{voiceRecords.map((r,i)=><button key={i} className="rounded-xl bg-ocean-50 p-2 text-sm" onClick={()=>selectVoiceRecord(r)}>{r.title || r.category} {r.value ?? ""}</button>)}</div>}
                <div className="mt-4 rounded-2xl bg-white p-4 ring-2 ring-ocean-50">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                    Extracted record (editable)
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-ink">
                    {categoryOptions.find((c) => c.id === category)?.label}
                    {value ? ` · ${value}` : ''}
                  </p>
                  {nutrition && (
                    <p className="mt-1 text-sm font-bold text-ocean-600">
                      ≈ {nutrition.kcal} kcal estimated
                    </p>
                  )}
                </div>

                {missingInfo.length > 0 && (
                  <div className="mt-3 rounded-2xl bg-amber-50 p-3">
                    <p className="text-sm font-extrabold text-amber-800">Missing information</p>
                    <ul className="mt-1 list-inside list-disc text-sm text-amber-900">
                      {missingInfo.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs font-bold text-amber-800">
                      You can add these in the next step, or skip them.
                    </p>
                  </div>
                )}

                <div className="mt-5 flex flex-col gap-3">
                  <Button fullWidth onClick={() => setStep('form')}>
                    Edit &amp; Confirm Record
                  </Button>
                  <button
                    type="button"
                    onClick={startVoice}
                    className="min-h-12 text-center text-base font-bold text-ocean-600"
                  >
                    Record again
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('options')}
                    className="min-h-12 text-center text-base font-bold text-ink-soft"
                  >
                    Back to options
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step: review */}
        {step === 'review' && (
          <div>
            <h3 className="mb-3 text-lg font-extrabold text-ink">Review before saving</h3>
            <div className="rounded-card bg-white p-4 ring-2 ring-ocean-50">
              <p className="text-sm font-bold text-ink-soft">
                {categoryOptions.find((c) => c.id === category)?.label}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-ink">
                {value || title}
                {nutrition && <span className="text-base"> · ≈{nutrition.kcal} kcal</span>}
              </p>
              <p className="mt-1 text-sm text-ink-soft">{description}</p>
              <p className="mt-1 text-xs font-bold text-ink-soft">Recorded at {time}</p>
            </div>
            <div className="mt-5 flex flex-col gap-3">
              <Button fullWidth onClick={() => setStep('form')}>
                Edit Details
              </Button>
              <Button
                fullWidth
                onClick={() => handleSubmit({ preventDefault() {} } as FormEvent)}
              >
                Confirm &amp; Save
              </Button>
            </div>
          </div>
        )}

        {/* Step: form */}
        {step === 'form' && (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <fieldset>
              <legend className="mb-1.5 block text-base font-bold text-ink">Category</legend>
              <div className="flex flex-wrap gap-2">
                {categoryOptions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    aria-pressed={category === c.id}
                    className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                      category === c.id
                        ? 'border-ocean-600 bg-ocean-600 text-white'
                        : 'border-hairline bg-white text-ink'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Medication intake: link to existing schedules */}
            {category === 'medication' && !editing && (
              <fieldset>
                <legend className="mb-1.5 block text-base font-bold text-ink">
                  Which medication?
                </legend>
                <select
                  value={medScheduleId}
                  onChange={(e) => setMedScheduleId(e.target.value)}
                  className="min-h-12 w-full rounded-2xl border-2 border-hairline bg-white px-3 text-base font-bold text-ink focus:border-ocean-600 focus:outline-none"
                >
                  <option value="">Select your medication…</option>
                  {schedules
                    .filter((s) => !s.archived)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.dosage}
                        {s.unit} · {s.times.join(', ')}
                      </option>
                    ))}
                </select>
                <p className="mt-1.5 text-xs font-bold text-ink-soft">
                  Intake is recorded against your existing schedule — no dosage is generated.
                </p>
              </fieldset>
            )}

            <TextInput
              label="Title"
              placeholder={selectedCategory?.label ?? 'Title'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            {/* Category-specific value fields */}
            {category === 'glucose' && (<><label className="text-sm">Glucose unit<select value={voiceUnit} onChange={e=>setVoiceUnit(e.target.value)}><option value="">Choose unit</option><option>mmol/L</option><option>mg/dL</option></select></label>
              <TextInput
                label={`Blood glucose value (${voiceUnit || "choose unit"})`}
                type="number"
                inputMode="decimal"
                placeholder="e.g. 6.2"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              /></>
            )}
            {category === 'bloodPressure' && (
              <>
                <div className="grid grid-cols-2 gap-3">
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
                <TextInput
                  label="Pulse (optional, bpm)"
                  type="number"
                  inputMode="numeric"
                  placeholder="e.g. 72"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                />
              </>
            )}
            {needsValue && category !== 'glucose' && category !== 'bloodPressure' && (
              <TextInput
                label={`Value${selectedCategory?.unit ? ` (${selectedCategory.unit})` : ''}`}
                type="number"
                inputMode="decimal"
                placeholder="e.g. 6.2"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            )}

            {/* Food: manual nutrition or unknown */}
            {category === 'meal' && (
              <fieldset>
                <legend className="mb-1.5 block text-base font-bold text-ink">
                  Estimated nutrition (optional)
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  <TextInput
                    label="Calories (kcal)"
                    type="number"
                    inputMode="numeric"
                    placeholder="Unknown?"
                    value={nutrition?.kcal != null ? String(nutrition.kcal) : ''}
                    onChange={(e) =>
                      setNutrition({
                        ...nutrition,
                        kcal: e.target.value && Number(e.target.value) >= 0 ? Number(e.target.value) : null,
                        carbs: nutrition?.carbs ?? null,
                        sugar: nutrition?.sugar ?? null,
                        protein: nutrition?.protein ?? null,
                        fat: nutrition?.fat ?? null,
                        fibre: nutrition?.fibre ?? null,
                        sodium: nutrition?.sodium ?? null,
                      })
                    }
                  />
                  <TextInput
                    label="Carbs (g)"
                    type="number"
                    inputMode="decimal"
                    placeholder="Unknown?"
                    value={nutrition?.carbs != null ? String(nutrition.carbs) : ''}
                    onChange={(e) =>
                      setNutrition({
                        ...nutrition,
                        kcal: nutrition?.kcal ?? null,
                        carbs: e.target.value ? Number(e.target.value) : null,
                        sugar: nutrition?.sugar ?? null,
                        protein: nutrition?.protein ?? null,
                        fat: nutrition?.fat ?? null,
                        fibre: nutrition?.fibre ?? null,
                        sodium: nutrition?.sodium ?? null,
                      })
                    }
                  />
                </div>
                <p className="mt-1.5 text-xs font-bold text-ink-soft">
                  Leave blank if unknown — Sihatkah will show the meal without estimates rather
                  than invent values.
                </p>
              </fieldset>
            )}

            <div className="grid grid-cols-2 gap-3">
              <TextInput
                label="Date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <TextInput
                label="Time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            <TextInput
              label="Context (optional)"
              placeholder="e.g. After breakfast"
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />

            <TextInput
              label="Notes (optional)"
              placeholder="Add a note about this record"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            {voiceError && <p role="alert" className="text-sm text-red-700">{voiceError}</p>}
            <Button type="submit" fullWidth>
              {editing ? 'Save Changes' : 'Review & Save'}
            </Button>
            <button
              type="button"
              onClick={editing ? onClose : () => setStep('options')}
              className="min-h-12 text-center text-base font-bold text-ink-soft"
            >
              {editing ? 'Cancel' : 'Back'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
