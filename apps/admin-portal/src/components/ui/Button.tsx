import { ReactNode } from 'react'

interface Props {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'danger' | 'secondary'
  disabled?: boolean
  className?: string
}

const VARIANTS = {
  primary:   'bg-amber-500 hover:bg-amber-400 text-slate-900',
  danger:    'bg-red-600 hover:bg-red-500 text-white',
  secondary: 'bg-slate-700 hover:bg-slate-600 text-slate-200',
}

export default function Button({ children, onClick, variant = 'primary', disabled, className = '' }: Props) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  )
}
