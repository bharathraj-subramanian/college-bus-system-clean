import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import supabase from '../lib/supabase'

export default function AuthGuard() {
  const [status, setStatus] = useState<'loading'|'ok'|'denied'>('loading')
  useEffect(() => {
    let m = true
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { if (m) setStatus('denied'); return }
      const { data } = await supabase.from('user_roles').select('role').eq('user_id', session.user.id).single()
      if (m) setStatus(data?.role === 'gate' ? 'ok' : 'denied')
      if (data?.role !== 'gate') await supabase.auth.signOut()
    })()
    return () => { m = false }
  }, [])
  if (status === 'loading') return <div className="min-h-screen bg-gray-900 flex items-center justify-center"><div className="w-10 h-10 border-2 border-gray-700 border-t-green-400 rounded-full animate-spin"/></div>
  if (status === 'denied') return <Navigate to="/login" replace/>
  return <Outlet/>
}
