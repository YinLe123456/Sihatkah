import type { ReactNode } from 'react'

interface ScreenHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
}

export default function ScreenHeader({ title, subtitle, action }: ScreenHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-base text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
