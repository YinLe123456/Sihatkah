import { Check } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface SelectCardProps {
  icon: LucideIcon
  label: string
  description?: string
  selected: boolean
  onToggle: () => void
}

export default function SelectCard({
  icon: Icon,
  label,
  description,
  selected,
  onToggle,
}: SelectCardProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition-colors min-h-16 ${
        selected
          ? 'border-ocean-600 bg-ocean-50'
          : 'border-hairline bg-white hover:border-ocean-100'
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
          selected ? 'bg-ocean-600 text-white' : 'bg-peach-50 text-peach-600'
        }`}
        aria-hidden="true"
      >
        <Icon size={24} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-ink">{label}</span>
        {description && (
          <span className="mt-0.5 block text-sm leading-snug text-ink-soft">{description}</span>
        )}
      </span>
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
          selected ? 'border-ocean-600 bg-ocean-600 text-white' : 'border-hairline bg-white'
        }`}
        aria-hidden="true"
      >
        {selected && <Check size={16} strokeWidth={3} />}
      </span>
    </button>
  )
}
