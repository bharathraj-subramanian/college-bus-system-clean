import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import supabase from '../../lib/supabase'

export default function TopBar() {
  const [email, setEmail] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setEmail(session.user.email ?? '')
    })
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <header className="h-16 bg-ink-800 border-b border-ink-500 flex items-center justify-between px-6 flex-shrink-0">
      <span className="luxe-eyebrow">Administration</span>

      <div className="flex items-center gap-5">
        <span className="text-platinum-400 text-sm">{email}</span>
        <span className="h-4 w-px bg-ink-400" />
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-platinum-600 hover:text-gold-300 text-sm transition-colors duration-150"
        >
          <LogOut size={15} />
          Sign out
        </button>
      </div>
    </header>
  )
}
