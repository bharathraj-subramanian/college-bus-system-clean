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
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { toast.error(error.message); setLoading(false); return }
    const { data: { session } } = await supabase.auth.getSession()
    const { data } = await supabase.from('user_roles').select('role').eq('user_id', session!.user.id).single()
    if (data?.role !== 'gate') {
      await supabase.auth.signOut()
      toast.error('Access denied — gate personnel only')
      setLoading(false); return
    }
    navigate('/')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-[70px] h-[70px] rounded-full border border-gold-600/60 mb-6 relative">
            <div className="absolute inset-[3px] rounded-full border border-ink-400/70" />
            <span className="text-3xl relative">🚧</span>
          </div>

          <h1 className="font-display text-[30px] font-normal tracking-tight luxe-metal-text leading-none">
            Gate Portal
          </h1>

          <div className="flex items-center justify-center gap-3 mt-5">
            <span className="h-px w-12 bg-gold-line" />
            <span className="luxe-eyebrow">Security Personnel</span>
            <span className="h-px w-12 bg-gold-line" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="luxe-panel p-8 space-y-5">
          {[{label:'Email',type:'email',val:email,set:setEmail,ph:'guard@college.edu'},
            {label:'Password',type:'password',val:password,set:setPassword,ph:'••••••••'}].map(({label,type,val,set,ph}) => (
            <div key={label}>
              <label className="luxe-eyebrow block mb-2">{label}</label>
              <input type={type} value={val} onChange={e => set(e.target.value)} required placeholder={ph}
                className="luxe-input text-base"/>
            </div>
          ))}
          <button type="submit" disabled={loading}
            className="luxe-btn-gold w-full py-3.5 text-base tracking-wide mt-1">
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-xs text-platinum-700 mt-8 tracking-wide">
          College Bus Automation &amp; Live Tracking
        </p>
      </div>
    </div>
  )
}
