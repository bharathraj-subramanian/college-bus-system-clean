import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import supabase from '../../lib/supabase'
import LoadingSpinner from '../ui/LoadingSpinner'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function AuthGuard() {
  const [status, setStatus] = useState<'loading' | 'ok' | 'denied'>('loading')

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { if (mounted) setStatus('denied'); return }

      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .single()

      if (data?.role === 'admin') {
        if (mounted) setStatus('ok')
      } else {
        await supabase.auth.signOut()
        if (mounted) setStatus('denied')
      }
    })()
    return () => { mounted = false }
  }, [])

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    )
  }
  if (status === 'denied') return <Navigate to="/login" replace />

  return (
    <div className="flex h-screen bg-slate-950 overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
