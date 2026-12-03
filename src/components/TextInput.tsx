import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
  icon?: ReactNode
  trailing?: ReactNode
}

export default function TextInput({
  label,
  hint,
  error,
  icon,
  trailing,
  className = '',
  id,
  ...rest
}: TextInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = `${inputId}-hint`
  return (
    <div className="w-full">
      <label htmlFor={inputId} className="mb-1.5 block text-base font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <input
          id={inputId}
          aria-describedby={hint || error ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          className={`min-h-12 w-full rounded-2xl border-2 bg-white text-base text-ink placeholder:text-ink-soft/70 focus:outline-none ${
            error
              ? 'border-red-400 focus:border-red-500'
              : 'border-hairline focus:border-ocean-600'
          } ${icon ? 'pl-12' : 'pl-4'} ${trailing ? 'pr-12' : 'pr-4'} ${className}`}
          {...rest}
        />
        {trailing && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</span>
        )}
      </div>
      {(hint || error) && (
        <p id={hintId} className={`mt-1.5 text-sm ${error ? 'text-red-600' : 'text-ink-soft'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}
