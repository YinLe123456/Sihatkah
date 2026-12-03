import { HeartPulse } from 'lucide-react'
import type { CSSProperties } from 'react'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
  showWordmark?: boolean
  tone?: 'dark' | 'light'
  className?: string
}

const sizeMap = {
  sm: { box: 40, icon: 22, text: 'text-lg' },
  md: { box: 52, icon: 28, text: 'text-2xl' },
  lg: { box: 64, icon: 34, text: 'text-3xl' },
} as const

export default function Logo({
  size = 'md',
  showWordmark = true,
  tone = 'dark',
  className = '',
}: LogoProps) {
  const s = sizeMap[size]
  const badgeStyle: CSSProperties = { width: s.box, height: s.box }
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span
        style={badgeStyle}
        className="flex shrink-0 items-center justify-center rounded-2xl bg-ocean-600"
        aria-hidden="true"
      >
        <HeartPulse size={s.icon} strokeWidth={2.2} className="text-peach-500" />
      </span>
      {showWordmark && (
        <span
          className={`font-extrabold lowercase tracking-tight ${s.text} ${tone === 'dark' ? 'text-ink' : 'text-white'}`}
        >
          sihat<span className="text-ocean-600">kah</span>
        </span>
      )}
    </div>
  )
}
