import { ReactNode } from 'react'

interface Props {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'danger' | 'secondary'
  disabled?: boolean
  className?: string
}

const VARIANTS = {
  // Gold is the only filled accent in the app — one primary action per view.
  primary:   'bg-gold-400 hover:bg-gold-300 active:bg-gold-500 text-ink-900',
  danger:    'bg-garnet-600 hover:bg-garnet-500 text-platinum-50',
  // Secondary is a hairline, not a fill: it recedes and lets gold lead.
  secondary: 'bg-ink-600 border border-ink-400 hover:border-gold-600 text-platinum-300 hover:text-platinum-100',
}

export default function Button({ children, onClick, variant = 'primary', disabled, className = '' }: Props) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  )
}
