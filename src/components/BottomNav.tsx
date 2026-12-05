import { Home, Plus, Sparkles, User, UtensilsCrossed, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon | null
}

/**
 * App-wide navigation destinations. Unimplemented routes are scaffolded
 * as anchors so the design system stays consistent when pages are added.
 */
export const navItems: NavItem[] = [
  { path: '/dashboard', label: 'Home', icon: Home },
  { path: '/food', label: 'Food', icon: UtensilsCrossed },
  { path: '/record', label: 'Record', icon: null },
  { path: '/insights', label: 'Insights', icon: Sparkles },
  { path: '/profile', label: 'Profile', icon: User },
]

interface BottomNavProps {
  activePath: string
  /** When provided, the central + button calls this instead of navigating. */
  onRecord?: () => void
  /** Shows an X instead of + while the recording sheet is open. */
  recording?: boolean
}

export default function BottomNav({ activePath, onRecord, recording = false }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-hairline bg-white shadow-float"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="flex items-end">
        {navItems.map(({ path, label, icon: Icon }) => {
          const active = activePath === path
          const isRecord = Icon === null
          return (
            <li key={path} className="flex-1">
              {isRecord && onRecord ? (
                <button
                  type="button"
                  onClick={onRecord}
                  aria-label={recording ? 'Close recording sheet' : 'Record health activity'}
                  aria-expanded={recording}
                  className="flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 pt-2 pb-1 text-xs font-bold text-ink"
                >
                  <span
                    className="-mt-9 flex h-14 w-14 items-center justify-center rounded-full bg-ocean-600 text-white shadow-float ring-4 ring-white transition-transform duration-200"
                    aria-hidden="true"
                  >
                    <span
                      className="inline-flex transition-transform duration-200"
                      style={{ transform: recording ? 'rotate(45deg)' : 'rotate(0deg)' }}
                    >
                      {recording ? <X size={28} strokeWidth={2.4} /> : <Plus size={28} strokeWidth={2.4} />}
                    </span>
                  </span>
                  <span>{label}</span>
                </button>
              ) : (
                <Link
                  to={path}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 pt-2 pb-1 text-xs font-bold ${
                    isRecord ? 'text-ink' : active ? 'text-ocean-600' : 'text-ink-soft'
                  }`}
                >
                  {isRecord ? (
                    <span
                      className="-mt-9 flex h-14 w-14 items-center justify-center rounded-full bg-ocean-600 text-white shadow-float ring-4 ring-white"
                      aria-hidden="true"
                    >
                      <Plus size={28} strokeWidth={2.4} />
                    </span>
                  ) : (
                    <Icon size={24} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
