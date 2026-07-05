// LoadingSpinner.tsx
export default function LoadingSpinner({ size = 32 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="border-2 border-slate-700 border-t-amber-400 rounded-full animate-spin"
    />
  )
}
