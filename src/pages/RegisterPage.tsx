import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Dialog from '../components/Dialog'
import Logo from '../components/Logo'
import TextInput from '../components/TextInput'
import { useAuth } from '../state/AuthContext'
import { useOnboarding } from '../state/OnboardingContext'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Compact account-creation illustration in the established peach & blue style. */
function RegisterIllustration() {
  return (
    <div
      className="relative mx-auto w-full max-w-[190px]"
      role="img"
      aria-label="Illustration of a person card with a plus badge, ready for a new account"
    >
      <svg viewBox="0 0 190 120" className="block w-full" aria-hidden="true">
        <circle cx="26" cy="28" r="16" fill="#F2C5AC" opacity="0.5" />
        <circle cx="168" cy="92" r="20" fill="#E3EFF8" />
        <circle cx="176" cy="20" r="8" fill="#F2C5AC" />

        {/* profile card */}
        <rect x="42" y="20" width="88" height="80" rx="14" fill="#FFF9F4" stroke="#35658F" strokeWidth="4" />
        {/* avatar circle + shoulders */}
        <circle cx="70" cy="48" r="12" fill="#F2C5AC" />
        <path d="M56 78c0-11 6-17 14-17s14 6 14 17" fill="#35658F" />
        {/* text lines */}
        <rect x="94" y="44" width="26" height="6" rx="3" fill="#E3EFF8" />
        <rect x="94" y="56" width="20" height="6" rx="3" fill="#F2C5AC" />
        {/* plus badge */}
        <circle cx="128" cy="92" r="18" fill="#35658F" />
        <path d="M128 84v16M120 92h16" stroke="#F2C5AC" strokeWidth="4" strokeLinecap="round" />

        <ellipse cx="95" cy="110" rx="62" ry="7" fill="#E3EFF8" />
      </svg>
    </div>
  )
}

interface FormValues {
  fullName: string
  email: string
  password: string
  confirmPassword: string
  agreed: boolean
}

type FormErrors = Partial<Record<keyof FormValues, string>>

function passwordChecks(password: string) {
  return [
    { label: 'At least 8 characters', met: password.length >= 8 },
  ]
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const { setRegisteredName } = useOnboarding()
  const { signUp } = useAuth()
  const [values, setValues] = useState<FormValues>({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    agreed: false,
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [accountCreated, setAccountCreated] = useState(false)

  function setField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))
  }

  function validate(): FormErrors {
    const next: FormErrors = {}
    if (!values.fullName.trim()) next.fullName = 'Please enter your full name.'
    if (!values.email.trim()) {
      next.email = 'Please enter your email address.'
    } else if (!EMAIL_PATTERN.test(values.email.trim())) {
      next.email = 'That email address does not look right. Please check it.'
    }
    if (!values.password) {
      next.password = 'Please create a password.'
    } else if (values.password.length < 8) {
      next.password = 'Your password must be at least 8 characters.'
    }
    if (!values.confirmPassword) {
      next.confirmPassword = 'Please confirm your password.'
    } else if (values.confirmPassword !== values.password) {
      next.confirmPassword = 'Passwords do not match. Please try again.'
    }
    if (!values.agreed) {
      next.agreed = 'Please agree to the Terms of Service and Privacy Policy.'
    }
    return next
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) return
    const fullName = values.fullName.trim()
    setRegisteredName(fullName)
    setSubmitting(true)
    void signUp(values.email.trim(), values.password, fullName).then(({ error, session }) => {
      setSubmitting(false)
      if (error) {
        setErrors({
          email:
            error.includes('already registered') || error.includes('already exists')
              ? 'An account with this email already exists. Please sign in instead.'
              : error,
        })
        return
      }
      if (session) {
        // Authenticated immediately (email confirmation disabled): show the
        // success message, then continue into onboarding.
        setAccountCreated(true)
      } else {
        // Email confirmation required: send the user to sign in first.
        navigate('/login')
      }
    })
  }

  const checks = passwordChecks(values.password)

  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-8">
      <div
        className="flex items-center"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <Link
          to="/"
          aria-label="Back to Welcome screen"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card transition-colors hover:bg-ocean-50"
        >
          <ArrowLeft size={24} strokeWidth={2.2} aria-hidden="true" />
        </Link>
      </div>

      <main className="flex flex-1 flex-col gap-5 pt-2">
        <Logo size="md" className="mx-auto" />

        <RegisterIllustration />

        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Create Your Account</h1>
          <p className="mt-2 text-lg text-ink-soft">
            Start your journey towards better health.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <TextInput
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Your full name"
            value={values.fullName}
            error={errors.fullName}
            onChange={(e) => setField('fullName', e.target.value)}
            icon={<User size={22} strokeWidth={2} aria-hidden="true" />}
          />

          <TextInput
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            error={errors.email}
            onChange={(e) => setField('email', e.target.value)}
            icon={<Mail size={22} strokeWidth={2} aria-hidden="true" />}
          />

          <div>
            <TextInput
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Create a password"
              value={values.password}
              error={errors.password}
              onChange={(e) => setField('password', e.target.value)}
              icon={<Lock size={22} strokeWidth={2} aria-hidden="true" />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition-colors hover:text-ocean-600"
                >
                  {showPassword ? (
                    <EyeOff size={22} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Eye size={22} strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              }
            />
            <ul className="mt-2 space-y-1" aria-label="Password requirements">
              {checks.map(({ label, met }) => (
                <li
                  key={label}
                  className={`flex items-center gap-2 text-sm font-semibold ${met ? 'text-ocean-600' : 'text-ink-soft'}`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full ${met ? 'bg-ocean-600 text-white' : 'bg-hairline text-white'}`}
                    aria-hidden="true"
                  >
                    {met ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <TextInput
            label="Confirm password"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={values.confirmPassword}
            error={errors.confirmPassword}
            onChange={(e) => setField('confirmPassword', e.target.value)}
            icon={<Lock size={22} strokeWidth={2} aria-hidden="true" />}
            trailing={
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                aria-pressed={showConfirm}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition-colors hover:text-ocean-600"
              >
                {showConfirm ? (
                  <EyeOff size={22} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Eye size={22} strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            }
          />

          <div>
            <label className="flex items-start gap-3 text-base text-ink">
              <input
                type="checkbox"
                checked={values.agreed}
                onChange={(e) => setField('agreed', e.target.checked)}
                className="mt-1 h-6 w-6 shrink-0 rounded-md border-2 border-hairline accent-ocean-600"
              />
              <span>
                I agree to the{' '}
                <Link to="/terms" className="font-bold text-ocean-600 underline-offset-4 hover:underline">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="font-bold text-ocean-600 underline-offset-4 hover:underline">
                  Privacy Policy
                </Link>
              </span>
            </label>
            {errors.agreed && <p className="mt-1.5 text-sm text-red-600">{errors.agreed}</p>}
          </div>

          <Button type="submit" fullWidth disabled={submitting}>
            {submitting ? 'Creating your account…' : 'Create Account'}
          </Button>
        </form>

        <p className="text-center text-base text-ink-soft">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-ocean-600 underline-offset-4 hover:underline">
            Sign In
          </Link>
        </p>

        <p className="mx-auto flex max-w-xs items-start justify-center gap-2 text-center text-sm leading-relaxed text-ink-soft">
          <ShieldCheck size={20} strokeWidth={2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          <span>
            Your personal information is encrypted and never shared without your permission.
          </span>
        </p>
      </main>

      <Dialog
        open={accountCreated}
        title="Account Created Successfully!"
        onClose={() => navigate('/onboarding')}
      >
        <p className="mb-5 text-base text-ink-soft">
          Welcome to Sihatkah. Let&apos;s set up your personal health profile — it only takes a
          minute.
        </p>
        <Button fullWidth onClick={() => navigate('/onboarding')}>
          Continue
        </Button>
      </Dialog>
    </div>
  )
}
