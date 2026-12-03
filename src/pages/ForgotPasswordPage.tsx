import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../components/Button'
import Logo from '../components/Logo'
import TextInput from '../components/TextInput'
import { useAuth } from '../state/AuthContext'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Forgot password: sends a Supabase password-reset email. */
export default function ForgotPasswordPage() {
  const { sendPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    setError(undefined)
    setSubmitting(true)
    void sendPasswordReset(email.trim()).then(({ error: err }) => {
      setSubmitting(false)
      if (err) setError(err)
      else setSent(true)
    })
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-8">
      <div className="flex items-center" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <Link
          to="/login"
          aria-label="Back to sign in"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card transition-colors hover:bg-ocean-50"
        >
          <ArrowLeft size={24} strokeWidth={2.2} aria-hidden="true" />
        </Link>
      </div>

      <main className="flex flex-1 flex-col gap-6 pt-4">
        <Logo size="md" className="mx-auto" />
        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Reset Your Password</h1>
          <p className="mt-2 text-lg text-ink-soft">
            Enter your account email and we&apos;ll send you a reset link.
          </p>
        </div>

        {sent ? (
          <div className="rounded-card bg-white p-5 text-center shadow-card">
            <Mail size={36} strokeWidth={2} className="mx-auto text-ocean-600" aria-hidden="true" />
            <p className="mt-3 text-lg font-extrabold text-ink">Check your email</p>
            <p className="mt-2 text-base text-ink-soft">
              If an account exists for <span className="font-bold text-ink">{email}</span>, a
              password-reset link is on its way. The link opens the reset page on this device.
            </p>
            <Link to="/login" className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-ocean-600 px-6 text-base font-bold text-white">
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <TextInput
              label="Email address"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              error={error}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(undefined)
              }}
              icon={<Mail size={22} strokeWidth={2} aria-hidden="true" />}
            />
            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'Sending…' : 'Send Reset Link'}
            </Button>
            <p className="text-center text-base text-ink-soft">
              Remembered it?{' '}
              <Link to="/login" className="font-bold text-ocean-600 underline-offset-4 hover:underline">
                Sign In
              </Link>
            </p>
          </form>
        )}

        <p className="mx-auto flex max-w-xs items-start justify-center gap-2 text-center text-sm leading-relaxed text-ink-soft">
          <ShieldCheck size={20} strokeWidth={2} className="mt-0.5 shrink-0 text-ocean-600" aria-hidden="true" />
          <span>For your security, reset links expire after a short time and can only be used once.</span>
        </p>
      </main>
    </div>
  )
}
