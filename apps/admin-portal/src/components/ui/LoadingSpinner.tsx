// LoadingSpinner.tsx
export default function LoadingSpinner({ size = 32 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="border border-ink-400 border-t-gold-400 rounded-full animate-spin"
    />
  )
}
