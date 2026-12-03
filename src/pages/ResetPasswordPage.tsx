import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Eye, EyeOff, Lock, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Logo from '../components/Logo'
import TextInput from '../components/TextInput'
import { useAuth } from '../state/AuthContext'

/**
 * Reset password: reached from the Supabase reset email link (a session is
 * present in the URL), or from Profile → Change password.
 */
export default function ResetPasswordPage() {
  const { updatePassword, user } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Supabase recovery links sign the user in automatically (detectSessionInUrl).
  useEffect(() => {
    if (saved) {
      const t = window.setTimeout(() => navigate('/dashboard', { replace: true }), 1800)
      return () => window.clearTimeout(t)
    }
  }, [saved, navigate])

  const checks = [
    { label: 'At least 8 characters', met: password.length >= 8 },
  ]

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: typeof errors = {}
    if (password.length < 8) next.password = 'Your password must be at least 8 characters.'
    if (confirm !== password) next.confirm = 'Passwords do not match. Please try again.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setSubmitting(true)
    void updatePassword(password).then(({ error }) => {
      setSubmitting(false)
      if (error) setErrors({ password: error })
      else setSaved(true)
    })
  }

  if (!user && !saved) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-3 px-6">
        <Logo size="md" />
        <p className="text-center text-base text-ink-soft">
          This reset link is missing or has expired. Request a new one to continue.
        </p>
        <Link to="/forgot-password" className="min-h-12 rounded-2xl bg-ocean-600 px-6 flex items-center text-base font-bold text-white">
          Request New Link
        </Link>
      </div>
    )
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-8">
      <div className="flex items-center" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }} />
      <main className="flex flex-1 flex-col gap-6 pt-4">
        <Logo size="md" className="mx-auto" />
        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">
            {saved ? 'Password Updated' : 'Choose a New Password'}
          </h1>
          <p className="mt-2 text-lg text-ink-soft">
            {saved
              ? 'Your password has been changed. Taking you to your dashboard…'
              : 'Enter a new password for your account.'}
          </p>
        </div>

        {saved ? (
          <div className="rounded-card bg-ocean-50 p-4 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-bold text-ocean-600">
              <Check size={18} strokeWidth={2.4} aria-hidden="true" /> Password updated successfully
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div>
              <TextInput
                label="New password"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Create a new password"
                value={password}
                error={errors.password}
                onChange={(e) => setPassword(e.target.value)}
                icon={<Lock size={22} strokeWidth={2} aria-hidden="true" />}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft"
                  >
                    {show ? <EyeOff size={22} strokeWidth={2} aria-hidden="true" /> : <Eye size={22} strokeWidth={2} aria-hidden="true" />}
                  </button>
                }
              />
              <ul className="mt-2 space-y-1" aria-label="Password requirements">
                {checks.map(({ label, met }) => (
                  <li key={label} className={`flex items-center gap-2 text-sm font-semibold ${met ? 'text-ocean-600' : 'text-ink-soft'}`}>
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full ${met ? 'bg-ocean-600 text-white' : 'bg-hairline text-white'}`} aria-hidden="true">
                      {met ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <TextInput
              label="Confirm new password"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirm}
              error={errors.confirm}
              onChange={(e) => setConfirm(e.target.value)}
              icon={<Lock size={22} strokeWidth={2} aria-hidden="true" />}
            />
            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'Updating…' : 'Update Password'}
            </Button>
          </form>
        )}
      </main>
    </div>
  )
}
