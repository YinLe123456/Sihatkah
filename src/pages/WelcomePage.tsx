import { ClipboardList, ShieldCheck, Sparkles } from 'lucide-react'
import LinkButton from '../components/LinkButton'
import Logo from '../components/Logo'

const benefits = [
  { icon: ClipboardList, text: 'Easy health recording' },
  { icon: Sparkles, text: 'Personalised AI insights' },
  { icon: ShieldCheck, text: 'All your health information in one place' },
]

/** Friendly healthcare illustration drawn with the peach & blue palette. */
function HeroIllustration() {
  return (
    <div
      className="relative mx-auto w-full max-w-sm overflow-hidden rounded-3xl bg-peach-50"
      role="img"
      aria-label="Illustration of a person checking their health on a phone, surrounded by hearts"
    >
      <svg viewBox="0 0 320 260" className="block w-full" aria-hidden="true">
        {/* decorative circles */}
        <circle cx="52" cy="60" r="26" fill="#F2C5AC" opacity="0.45" />
        <circle cx="286" cy="200" r="34" fill="#E3EFF8" />
        <circle cx="302" cy="52" r="14" fill="#F2C5AC" />

        {/* floating hearts */}
        <g transform="translate(38 128) scale(0.85)" fill="#F2C5AC">
          <path d="M16 28C10 22 0 15 0 8a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 7-10 14-16 20z" />
        </g>
        <g transform="translate(262 84) scale(0.7)" fill="#35658F" opacity="0.9">
          <path d="M16 28C10 22 0 15 0 8a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 7-10 14-16 20z" />
        </g>

        {/* phone */}
        <rect x="128" y="48" width="84" height="164" rx="14" fill="#35658F" />
        <rect x="136" y="60" width="68" height="140" rx="8" fill="#FFF9F4" />
        {/* screen content: pulse line */}
        <path
          d="M142 108h14l6-14 9 26 8-18 5 8h16"
          fill="none"
          stroke="#35658F"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="142" y="132" width="42" height="7" rx="3.5" fill="#F2C5AC" />
        <rect x="142" y="146" width="56" height="7" rx="3.5" fill="#E3EFF8" />
        <rect x="142" y="160" width="34" height="7" rx="3.5" fill="#E3EFF8" />
        <circle cx="170" cy="186" r="10" fill="#F2C5AC" />

        {/* person */}
        <circle cx="88" cy="150" r="18" fill="#F2C5AC" />
        <path d="M62 214c0-20 12-32 26-32s26 12 26 32v6H62z" fill="#35658F" />
        {/* arm toward phone */}
        <path
          d="M108 196c8-10 16-16 24-20"
          stroke="#F2C5AC"
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
        />

        {/* ground shadow */}
        <ellipse cx="170" cy="226" rx="90" ry="10" fill="#E3EFF8" />
      </svg>
    </div>
  )
}

export default function WelcomePage() {
  return (
    <div className="app-shell flex min-h-dvh flex-col px-6 pb-10">
      <div style={{ paddingTop: 'max(env(safe-area-inset-top), 24px)' }}>
        <Logo size="md" />
      </div>

      <main className="flex flex-1 flex-col justify-center gap-8 py-6">
        <HeroIllustration />

        <div className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Your Health, Understood.
          </h1>
          <p className="mx-auto mt-3 max-w-xs text-lg leading-relaxed text-ink-soft">
            Your health starts with a conversation.
          </p>
        </div>

        <ul className="mx-auto w-full max-w-sm space-y-3">
          {benefits.map(({ icon: Icon, text }) => (
            <li
              key={text}
              className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-peach-50 text-peach-600"
                aria-hidden="true"
              >
                <Icon size={22} strokeWidth={2} />
              </span>
              <span className="text-base font-bold text-ink">{text}</span>
            </li>
          ))}
        </ul>

        <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
          <LinkButton to="/register" variant="primary" fullWidth>
            Get Started
          </LinkButton>
          <LinkButton to="/login" variant="outline" fullWidth>
            Sign In
          </LinkButton>
        </div>

        <p className="mx-auto max-w-xs text-center text-sm leading-relaxed text-ink-soft">
          Sihatkah supports your wellbeing and does not replace professional medical advice.
          Your data stays private and secure.
        </p>
      </main>
    </div>
  )
}
