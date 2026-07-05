type Variant = 'IN' | 'OUT' | 'RFID' | 'MANUAL' | 'active' | 'idle' | 'offline' | 'excused' | 'pending'

const styles: Record<Variant, string> = {
  IN:      'bg-green-500/20 text-green-400 border-green-500/30',
  OUT:     'bg-red-500/20 text-red-400 border-red-500/30',
  RFID:    'bg-blue-500/20 text-blue-400 border-blue-500/30',
  MANUAL:  'bg-amber-500/20 text-amber-400 border-amber-500/30',
  active:  'bg-green-500/20 text-green-400 border-green-500/30',
  idle:    'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  offline: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
  excused: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  pending: 'bg-red-500/20 text-red-400 border-red-500/30',
}

export default function StatusBadge({ variant }: { variant: Variant }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${styles[variant]}`}>
      {variant.toUpperCase()}
    </span>
  )
}
