export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'peach'
export type ButtonSize = 'md' | 'lg'

export const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-ocean-600 text-white hover:bg-ocean-700 focus-visible:outline-ocean-600',
  outline:
    'bg-white text-ocean-600 border-2 border-ocean-600 hover:bg-ocean-50 focus-visible:outline-ocean-600',
  ghost: 'bg-transparent text-ocean-600 hover:bg-ocean-50 focus-visible:outline-ocean-600',
  peach: 'bg-peach-500 text-ink hover:bg-peach-100 focus-visible:outline-ocean-600',
}

export const sizeClasses: Record<ButtonSize, string> = {
  md: 'min-h-12 px-5 text-base',
  lg: 'min-h-14 px-6 text-lg',
}
