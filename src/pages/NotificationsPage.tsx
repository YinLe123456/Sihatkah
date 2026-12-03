import { useMemo, useState } from 'react'
import { Bell, Check, Trash2, Utensils, Pill, Clock } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useNotifications } from '../state/NotificationsContext'
import type { NotificationKind } from '../state/NotificationsContext'

const filters: { id: 'all' | NotificationKind; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'medication', label: 'Medication' },
  { id: 'routine', label: 'Routine' },
]

const kindIcons: Record<NotificationKind, LucideIcon> = {
  nutrition: Utensils,
  medication: Pill,
  routine: Clock,
}

function dateGroupLabel(iso: string) {
  const today = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })()
  const yesterday = (() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })()
  if (iso === today) return 'Today'
  if (iso === yesterday) return 'Yesterday'
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

export default function NotificationsPage() {
  const navigate = useNavigate()
  const { notifications, unreadCount, markRead, markAllRead, dismiss } = useNotifications()
  const [filter, setFilter] = useState<'all' | NotificationKind>('all')

  const filtered = notifications.filter((n) => filter === 'all' || n.kind === filter)

  const grouped = useMemo(() => {
    const groups: Record<string, typeof filtered> = {}
    for (const n of [...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))) {
      ;(groups[n.date] ??= []).push(n)
    }
    return groups
  }, [filtered])

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-cream px-6 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-ocean-600 shadow-card"
          >
            &larr;
          </button>
          <Logo size="sm" showWordmark={false} />
          <span className="h-12 w-12" aria-hidden="true" />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">Notifications</h1>
            <p className="mt-0.5 text-sm text-ink-soft">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
          <button
            type="button"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-ocean-50 px-3 text-sm font-bold text-ocean-600 disabled:opacity-50"
          >
            <Check size={16} strokeWidth={2.4} aria-hidden="true" />
            Mark All as Read
          </button>
        </div>

        {/* Filters */}
        <div className="mt-3 flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold transition-colors ${
                filter === f.id
                  ? 'border-ocean-600 bg-ocean-600 text-white'
                  : 'border-hairline bg-white text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-bold text-ink-soft">
          In-app reminders only — background push notifications are not enabled.
        </p>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-6 pb-36 pt-2">
        {filtered.length === 0 ? (
          <div className="rounded-card bg-white p-8 text-center shadow-card">
            <span
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-peach-50 text-peach-600"
              aria-hidden="true"
            >
              <Bell size={30} strokeWidth={1.8} />
            </span>
            <p className="mt-3 text-base font-extrabold text-ink">You're all caught up</p>
            <p className="mx-auto mt-1 max-w-xs text-sm leading-snug text-ink-soft">
              {filter === 'all'
                ? 'No notifications right now. Nutrition and medication reminders will appear here.'
                : `No ${filter} notifications for this filter.`}
            </p>
          </div>
        ) : (
          Object.entries(grouped).map(([date, items]) => (
            <section key={date} aria-label={dateGroupLabel(date)}>
              <p className="mb-2 text-sm font-extrabold text-ink">{dateGroupLabel(date)}</p>
              <div className="flex flex-col gap-2.5">
                {items.map((n) => {
                  const Icon = kindIcons[n.kind]
                  return (
                    <div
                      key={n.id}
                      className={`rounded-card p-4 shadow-card transition-colors ${
                        n.read ? 'bg-white/80' : 'bg-white ring-1 ring-ocean-100'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            n.kind === 'nutrition'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-peach-50 text-peach-600'
                          }`}
                          aria-hidden="true"
                        >
                          <Icon size={20} strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="break-words text-sm font-extrabold text-ink">
                              {n.title}
                              {!n.read && (
                                <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-ocean-600 align-middle" aria-label="Unread" />
                              )}
                            </p>
                            <span className="shrink-0 text-[11px] font-bold text-ink-soft">{n.time}</span>
                          </div>
                          <p className="mt-0.5 break-words text-xs leading-snug text-ink-soft">{n.body}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Link
                              to={n.linkTo}
                              onClick={() => markRead(n.id)}
                              className="inline-flex min-h-9 items-center rounded-lg bg-ocean-50 px-2.5 text-xs font-bold text-ocean-600"
                            >
                              View
                            </Link>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => markRead(n.id)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-ocean-50 px-2.5 text-xs font-bold text-ocean-600"
                              >
                                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                                Mark Read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => dismiss(n.id)}
                              aria-label={`Dismiss ${n.title}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 size={14} strokeWidth={2.2} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  )
}
