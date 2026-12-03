import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { variantClasses, sizeClasses } from './buttonStyles'

interface LinkButtonProps {
  to: string
  variant?: 'primary' | 'outline' | 'ghost' | 'peach'
  size?: 'md' | 'lg'
  fullWidth?: boolean
  icon?: ReactNode
  className?: string
  children: ReactNode
}

export default function LinkButton({
  to,
  variant = 'primary',
  size = 'lg',
  fullWidth = false,
  icon,
  className = '',
  children,
}: LinkButtonProps) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition-colors ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {icon}
      {children}
    </Link>
  )
}
