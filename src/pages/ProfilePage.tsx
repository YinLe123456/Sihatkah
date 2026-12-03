import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  type LucideIcon,
  Activity,
  Bell,
  ChevronRight,
  FileDown,
  HeartPulse,
  LogOut,
  NotebookText,
  Pill,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Wheat,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import BottomNav from '../components/BottomNav'
import TextInput from '../components/TextInput'
import { useAuth } from '../state/AuthContext'
import { useOnboarding } from '../state/OnboardingContext'
import { useRecords } from '../state/RecordsContext'

const healthLinks = [
  { to: '/onboarding', label: 'Personal Health Profile', desc: 'Conditions, trackers and details', icon: UserRound },
  { to: '/nutrition-preferences', label: 'Nutrition Preferences', desc: 'Targets and notifications', icon: Wheat },
  { to: '/dashboard#device-scan', label: 'Health Measurements', desc: 'Scan a device or add a reading', icon: HeartPulse },
  { to: '/food', label: 'Food Diary', desc: 'Meals and nutrition history', icon: NotebookText },
  { to: '/medication', label: 'Medication Management', desc: 'Schedules and intake', icon: Pill },
  { to: '/routine', label: 'Daily Routine', desc: 'Recurring activities', icon: Activity },
  { to: '/reports', label: 'Health Reports', desc: 'Summary and trends', icon: FileDown },
] as const

function GroupCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-lg font-extrabold text-ink">{title}</h2>
      <div className="overflow-hidden rounded-card bg-white shadow-card">{children}</div>
    </section>
  )
}

function Row({
  icon: Icon,
  label,
  desc,
  to,
  onClick,
  tone = 'default',
}: {
  icon: LucideIcon
  label: string
  desc?: string
  to?: string
  onClick?: () => void
  tone?: 'default' | 'danger'
}) {
  const inner = (
    <>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          tone === 'danger' ? 'bg-red-50 text-red-600' : 'bg-peach-50 text-peach-600'
        }`}
        aria-hidden="true"
      >
        <Icon size={20} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-bold ${tone === 'danger' ? 'text-red-600' : 'text-ink'}`}>
          {label}
        </span>
        {desc && <span className="block text-xs text-ink-soft">{desc}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-ink-soft" aria-hidden="true" />
    </>
  )
  const cls =
    'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-ocean-50'
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  )
}

export default function ProfilePage() {
  const { profile, update } = useOnboarding()
  const { records } = useRecords()
  const { user, signOutUser, deleteAccountData } = useAuth()
  const navigate = useNavigate()
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState(profile.preferredName)
  const [nameError, setNameError] = useState<string | undefined>()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saved, setSaved] = useState(false)

  const displayName = profile.preferredName || 'friend'
  const email = user?.email ?? ''

  function saveName(event: FormEvent) {
    event.preventDefault()
    if (!editName.trim()) {
      setNameError('Please enter your preferred name.')
      return
    }
    update({ preferredName: editName.trim() })
    setEditOpen(false)
    setNameError(undefined)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  function exportData() {
    // Client-side export of the user's shared records as JSON.
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sihatkah-health-records.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-center">
          <Logo size="sm" />
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-5 px-6 pb-36 pt-2">
        {/* Profile card */}
        <section aria-label="Profile">
          <div className="rounded-card bg-white p-5 text-center shadow-card">
            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-peach-500 text-2xl font-extrabold text-ink" aria-hidden="true">
              {displayName.charAt(0).toUpperCase()}
            </span>
            <p className="mt-2 text-xl font-extrabold text-ink">{displayName}</p>
            <p className="text-sm text-ink-soft">{email}</p>
            <button
              type="button"
              onClick={() => setEditOpen((v) => !v)}
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-2 border-ocean-600 px-4 text-sm font-bold text-ocean-600"
            >
              <Pencil size={16} strokeWidth={2.2} aria-hidden="true" />
              Edit Profile
            </button>
            {editOpen && (
              <form onSubmit={saveName} noValidate className="mt-4 flex flex-col gap-3 text-left">
                <TextInput
                  label="Preferred name"
                  value={editName}
                  error={nameError}
                  onChange={(e) => setEditName(e.target.value)}
                />
                <button type="submit" className="min-h-12 w-full rounded-2xl bg-ocean-600 text-base font-bold text-white">
                  Save Name
                </button>
              </form>
            )}
            {saved && (
              <p role="status" className="mt-3 rounded-xl bg-ocean-50 px-3 py-2 text-sm font-bold text-ocean-600">
                ✓ Profile updated — the greeting everywhere now uses your name.
              </p>
            )}
          </div>
        </section>

        {/* Health management */}
        <GroupCard title="Health Management">
          <div className="divide-y divide-hairline">
            {healthLinks.map(({ to, label, desc, icon }) => (
              <Row key={to} icon={icon} label={label} desc={desc} to={to} />
            ))}
          </div>
        </GroupCard>

        {/* Preferences */}
        <GroupCard title="Preferences">
          <div className="divide-y divide-hairline">
            <Row icon={Bell} label="Notifications & Reminders" desc="Nutrition alerts, meal and medication reminders" to="/notifications" />
            <Row icon={Wheat} label="Nutrition Preferences" desc="Targets and energy estimate" to="/nutrition-preferences" />
            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                <ShieldCheck size={20} strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">AI processing consent</span>
                <span className="flex items-center justify-between pt-1">
                  <span className="text-xs text-ink-soft">Allow AI photo analysis of meals</span>
                  <input
                    type="checkbox"
                    checked={profile.nutritionAlerts !== false}
                    onChange={(e) => update({ nutritionAlerts: e.target.checked })}
                    aria-label="AI processing consent"
                    className="h-6 w-6 accent-ocean-600"
                  />
                </span>
              </span>
            </div>
            <div className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600" aria-hidden="true">
                <Sparkles size={20} strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">Accessibility</span>
                <span className="mt-1 flex items-center justify-between">
                  <span className="text-xs text-ink-soft">Larger text (system setting respected)</span>
                  <span className="rounded-full bg-ocean-50 px-2 py-0.5 text-[11px] font-bold text-ocean-600">On</span>
                </span>
              </span>
            </div>
          </div>
        </GroupCard>

        {/* Privacy and security */}
        <GroupCard title="Privacy & Security">
          <div className="divide-y divide-hairline">
            <Row icon={ShieldCheck} label="Privacy Policy" desc="How your data is handled" to="/privacy" />
            <Row icon={FileDown} label="Export My Data" desc="Download a copy of your records" onClick={exportData} />
            <Row icon={Trash2} label="Delete Account" desc="Permanently remove all data" onClick={() => setDeleteOpen(true)} tone="danger" />
          </div>
        </GroupCard>

        {/* Logout */}
        <GroupCard title="Account">
          <div className="divide-y divide-hairline">
            <Row icon={LogOut} label="Logout" desc="Sign out of this device" onClick={() => setLogoutOpen(true)} tone="danger" />
          </div>
        </GroupCard>

        <p className="text-center text-xs font-bold text-ink-soft">
          Sihatkah v1.0 · In-app reminders are simulated; push notifications are not sent yet.
        </p>
      </main>

      {/* Logout confirmation */}
      {logoutOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setLogoutOpen(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm logout"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Logout?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              You will need to sign in again to access your health records on this device.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setLogoutOpen(false)
                  void signOutUser().then(() => navigate('/', { replace: true }))
                }}
                className="min-h-14 w-full rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Logout
              </button>
              <button
                type="button"
                onClick={() => setLogoutOpen(false)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Stay Signed In
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete account confirmation */}
      {deleteOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          role="presentation"
          onClick={() => setDeleteOpen(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm account deletion"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[480px] rounded-t-3xl bg-white px-6 pb-8 pt-6 shadow-float"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-ink">Delete your account?</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              This permanently removes your profile, records and schedules from this device. This
              action cannot be undone.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={async () => {
                  // Erases all user-owned rows (cascades), then signs out.
                  const { error } = await deleteAccountData()
                  if (error) console.error('[profile] account deletion:', error)
                  navigate('/', { replace: true })
                }}
                className="min-h-14 w-full rounded-2xl bg-red-600 text-lg font-bold text-white"
              >
                Delete Permanently
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="min-h-12 text-center text-base font-bold text-ocean-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav activePath="/profile" />
    </div>
  )
}

