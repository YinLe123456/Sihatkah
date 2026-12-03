import { AlertTriangle, CheckCircle2, Info, Siren } from 'lucide-react'

export interface Assessment {
  status: string
  severity: 'info' | 'attention' | 'warning' | 'urgent'
  title: string
  explanation: string
  nextSteps: string[]
  urgent: boolean
  source: string
}

/**
 * Colour-coded health assessment card, shown immediately after a reading is
 * confirmed. Deterministic engine output only — severity maps to colour:
 *   info → green (within reference), attention → yellow (caution),
 *   warning → orange (needs attention), urgent → red (urgent action).
 * Reusable across device scanner, manual entry, voice results, dashboard and
 * record details.
 */
export default function AssessmentCard({
  assessment,
  className = '',
}: {
  assessment: Assessment
  className?: string
}) {
  const theme = {
    info: {
      wrap: 'bg-ocean-50',
      border: 'border-l-4 border-ocean-600',
      icon: <CheckCircle2 size={20} strokeWidth={2.2} className="text-ocean-600" aria-hidden="true" />,
      titleColor: 'text-ocean-800',
      label: 'Within reference',
    },
    attention: {
      wrap: 'bg-amber-50',
      border: 'border-l-4 border-amber-400',
      icon: <Info size={20} strokeWidth={2.2} className="text-amber-600" aria-hidden="true" />,
      titleColor: 'text-amber-800',
      label: 'Caution',
    },
    warning: {
      wrap: 'bg-orange-50',
      border: 'border-l-4 border-orange-500',
      icon: <AlertTriangle size={20} strokeWidth={2.2} className="text-orange-600" aria-hidden="true" />,
      titleColor: 'text-orange-800',
      label: 'Needs attention',
    },
    urgent: {
      wrap: 'bg-red-50',
      border: 'border-l-4 border-red-600',
      icon: <Siren size={20} strokeWidth={2.2} className="text-red-600" aria-hidden="true" />,
      titleColor: 'text-red-800',
      label: 'Urgent',
    },
  }[assessment.severity]

  return (
    <section
      aria-label="Health assessment"
      className={`rounded-card ${theme.wrap} ${theme.border} p-4 ${className}`}
    >
      <p className={`flex items-center gap-2 text-sm font-extrabold ${theme.titleColor}`}>
        {theme.icon}
        {assessment.title}
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
            assessment.severity === 'urgent'
              ? 'bg-red-600 text-white'
              : assessment.severity === 'warning'
                ? 'bg-orange-500 text-white'
                : assessment.severity === 'attention'
                  ? 'bg-amber-400 text-amber-900'
                  : 'bg-ocean-600 text-white'
          }`}
        >
          {theme.label}
        </span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-ink">{assessment.explanation}</p>
      {assessment.nextSteps.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-extrabold text-ink-soft">Recommended actions</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-ink">
            {assessment.nextSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {assessment.urgent && (
        <p className="mt-2 text-xs font-extrabold text-red-700">
          If symptoms are severe, call 999 (Malaysia emergency) or go to the nearest emergency department.
        </p>
      )}
      <p className="mt-2 text-[11px] font-semibold text-ink-soft">Guideline source: {assessment.source}</p>
    </section>
  )
}
