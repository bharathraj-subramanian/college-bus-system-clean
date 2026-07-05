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
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">🚧</div>
          <h1 className="text-2xl font-bold">Gate Portal</h1>
          <p className="text-gray-400 text-sm mt-1">Security personnel access</p>
        </div>
        <form onSubmit={handleSubmit} className="bg-gray-800 rounded-2xl border border-gray-700 p-6 space-y-4">
          {[{label:'Email',type:'email',val:email,set:setEmail,ph:'guard@college.edu'},
            {label:'Password',type:'password',val:password,set:setPassword,ph:'••••••••'}].map(({label,type,val,set,ph}) => (
            <div key={label}>
              <label className="block text-sm text-gray-400 mb-1">{label}</label>
              <input type={type} value={val} onChange={e => set(e.target.value)} required placeholder={ph}
                className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2.5 text-base outline-none focus:border-green-500"/>
            </div>
          ))}
          <button type="submit" disabled={loading}
            className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-gray-900 font-bold py-3 rounded-lg text-base transition-colors">
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  )
}
