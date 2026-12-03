interface ProgressIndicatorProps {
  currentStep: number // 1-based
  totalSteps: number
}

export default function ProgressIndicator({ currentStep, totalSteps }: ProgressIndicatorProps) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Step ${currentStep} of ${totalSteps}`}>
      {Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => {
        const active = step === currentStep
        const done = step < currentStep
        return (
          <div
            key={step}
            aria-current={active ? 'step' : undefined}
            className={`h-2 flex-1 rounded-full transition-colors ${
              active || done ? 'bg-ocean-600' : 'bg-hairline'
            }`}
          />
        )
      })}
      <span className="ml-1 text-sm font-bold text-ink-soft" aria-hidden="true">
        {currentStep}/{totalSteps}
      </span>
    </div>
  )
}
