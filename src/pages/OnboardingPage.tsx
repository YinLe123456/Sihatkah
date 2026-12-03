import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Logo from '../components/Logo'
import ProgressIndicator from '../components/ProgressIndicator'
import StepComplete from './onboarding/StepComplete'
import StepConditions from './onboarding/StepConditions'
import StepPreferences from './onboarding/StepPreferences'
import StepBodyMeasurements from './onboarding/StepBodyMeasurements'
import StepHealthProfile from './onboarding/StepHealthProfile'
import StepLifestyle from './onboarding/StepLifestyle'
import { useOnboarding } from '../state/OnboardingContext'

const stepHeadings = [
  { title: 'About You.', subtitle: 'Tell us a little about yourself.' },
  { title: 'Body Measurements.', subtitle: 'Optional details for your energy estimate.' },
  { title: "Let's get to know your health.", subtitle: 'Understanding your health helps us personalise your experience.' },
  { title: 'Lifestyle.', subtitle: 'Your daily routine and preferences.' },
  {
    title: 'Your Health Assessment Result.',
    subtitle: 'A supportive summary based on your profile.',
  },
  { title: 'Reminders.', subtitle: 'When you would like to be reminded to record.' },
]

const skipSteps = new Set([2, 3, 4, 5])

export default function OnboardingPage() {
  const { complete, profileLoading } = useOnboarding()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const totalSteps = 6
  const isLast = step === totalSteps

  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  async function goNext() {
    if (saving || profileLoading) return
    if (isLast) {
      // Onboarding is marked complete only when the user confirms setup here.
      setSaving(true)
      setError('')
      try { await complete(); navigate('/dashboard') } catch (err) { setError(err instanceof Error ? err.message : 'Could not save setup. Please retry.') } finally { setSaving(false) }
      return
    }
    setStep((s) => Math.min(s + 1, totalSteps))
  }

  const heading = stepHeadings[step - 1]

  function jumpToStep(target: number) {
    setStep(Math.min(Math.max(target, 1), totalSteps))
  }

  if (profileLoading) return <div className="app-shell p-6" role="status">Loading your profile…</div>

  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-8">
      <div
        className="flex flex-col gap-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <div className="flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              aria-label="Go back to the previous step"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card transition-colors hover:bg-ocean-50"
            >
              <ArrowLeft size={24} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : (
            <Link
              to="/register"
              aria-label="Back to registration"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card transition-colors hover:bg-ocean-50"
            >
              <ArrowLeft size={24} strokeWidth={2.2} aria-hidden="true" />
            </Link>
          )}
          <Logo size="sm" />
        </div>
        <ProgressIndicator currentStep={step} totalSteps={totalSteps} />
      </div>

      <main className="flex flex-1 flex-col gap-5 pt-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{heading.title}</h1>
          {heading.subtitle && (
            <p className="mt-1.5 text-base text-ink-soft">{heading.subtitle}</p>
          )}
        </div>

        {step === 1 && <StepHealthProfile />}
        {step === 2 && <StepBodyMeasurements />}
        {step === 3 && <StepConditions />}
        {step === 4 && <StepLifestyle />}
        {step === 5 && <StepComplete onEdit={jumpToStep} assessmentMode />}
        {step === 6 && <StepPreferences />}
      </main>

      <div
        className="sticky bottom-0 mt-6 flex flex-col gap-3 bg-cream pt-3"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}
      >
        {skipSteps.has(step) && (
          <button
            type="button"
            onClick={goNext}
            className="text-center text-base font-bold text-ocean-600 underline-offset-4 hover:underline"
          >
            Skip for Now
          </button>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {isLast ? (
          <Button type="button" onClick={goNext} disabled={saving || profileLoading} fullWidth>
            Confirm Setup &amp; Go to My Dashboard
          </Button>
        ) : (
          <Button type="button" onClick={goNext} disabled={saving || profileLoading} fullWidth>
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
