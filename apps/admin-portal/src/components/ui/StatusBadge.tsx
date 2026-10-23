type Variant = 'IN' | 'OUT' | 'RFID' | 'MANUAL' | 'active' | 'idle' | 'offline' | 'excused' | 'pending'

// Desaturated jade/garnet rather than pure green/red: saturated signal colours
// would out-shout the gold and cheapen the palette. Fills stay ~12% so these
// read as tinted glass on obsidian, not as blocks of colour.
const styles: Record<Variant, string> = {
  IN:      'bg-jade-500/12 text-jade-300 border-jade-500/30',
  OUT:     'bg-garnet-500/12 text-garnet-300 border-garnet-500/30',
  RFID:    'bg-platinum-200/10 text-platinum-300 border-platinum-400/25',
  MANUAL:  'bg-gold-400/12 text-gold-300 border-gold-500/30',
  active:  'bg-jade-500/12 text-jade-300 border-jade-500/30',
  idle:    'bg-gold-400/12 text-gold-300 border-gold-500/30',
  offline: 'bg-ink-400/40 text-platinum-600 border-ink-300',
  excused: 'bg-platinum-200/10 text-platinum-300 border-platinum-400/25',
  pending: 'bg-garnet-500/12 text-garnet-300 border-garnet-500/30',
}

export default function StatusBadge({ variant }: { variant: Variant }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-luxe border ${styles[variant]}`}>
      {variant.toUpperCase()}
    </span>
  )
}
