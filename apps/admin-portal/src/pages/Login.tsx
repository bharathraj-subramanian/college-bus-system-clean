import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'

export default function Login() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) { toast.error(error.message); return }

      // Verify admin role
      const { data: { session } } = await supabase.auth.getSession()
      const { data: roleData } = await supabase
        .from('user_roles').select('role').eq('user_id', session!.user.id).single()

      if (roleData?.role !== 'admin') {
        await supabase.auth.signOut()
        toast.error('Access denied — admin accounts only.')
        return
      }
      navigate('/dashboard')
    } catch {
      toast.error('Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-[26rem]">

        {/* Crest — a thin gold ring is the whole logo. Restraint reads as
            expensive; a filled gold badge would blow the 10% accent budget. */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full border border-gold-600/60 mb-6 relative">
            <div className="absolute inset-[3px] rounded-full border border-ink-400/70" />
            <span className="text-2xl relative">🚌</span>
          </div>

          <h1 className="font-display text-[27px] font-normal tracking-tight luxe-metal-text leading-none">
            Bus Admin Portal
          </h1>

          <div className="flex items-center justify-center gap-3 mt-5">
            <span className="h-px w-10 bg-gold-line" />
            <span className="luxe-eyebrow">Administrator Access</span>
            <span className="h-px w-10 bg-gold-line" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="luxe-panel p-7 space-y-5">
          <div>
            <label className="luxe-eyebrow block mb-2">Email</label>
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="luxe-input"
              placeholder="admin@college.edu"
            />
          </div>
          <div>
            <label className="luxe-eyebrow block mb-2">Password</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="luxe-input"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit" disabled={loading}
            className="luxe-btn-gold w-full py-3 text-sm tracking-wide mt-1"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-[11px] text-platinum-700 mt-8 tracking-wide">
          College Bus Automation &amp; Live Tracking
        </p>
      </div>
    </div>
  )
}
