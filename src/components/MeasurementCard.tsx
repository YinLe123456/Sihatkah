import type { LucideIcon } from 'lucide-react'

interface MeasurementCardProps {
  icon: LucideIcon
  label: string
  value: string
  unit?: string
  status?: 'good' | 'attention' | 'neutral'
  accent?: 'blue' | 'peach'
}

const statusStyles = {
  good: 'text-ocean-600',
  attention: 'text-peach-600',
  neutral: 'text-ink-soft',
} as const

const accentStyles = {
  blue: 'bg-ocean-50 text-ocean-600',
  peach: 'bg-peach-50 text-peach-600',
} as const

export default function MeasurementCard({
  icon: Icon,
  label,
  value,
  unit,
  status = 'neutral',
  accent = 'blue',
}: MeasurementCardProps) {
  return (
    <div className="rounded-card bg-white p-4 shadow-card">
      <span
        className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${accentStyles[accent]}`}
        aria-hidden="true"
      >
        <Icon size={22} strokeWidth={2} />
      </span>
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-ink">
        {value}
        {unit && <span className="ml-1 text-sm font-bold text-ink-soft">{unit}</span>}
      </p>
      <p className={`mt-1 text-sm font-bold ${statusStyles[status]}`}>{statusLabel(status)}</p>
    </div>
  )
}

function statusLabel(status: MeasurementCardProps['status']) {
  switch (status) {
    case 'good':
      return 'Looking good'
    case 'attention':
      return 'Needs attention'
    default:
      return ''
  }
}
