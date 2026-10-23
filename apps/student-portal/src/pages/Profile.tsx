import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { getAuthClient } from '../lib/authClient'
import type { Stop } from '../types'

export default function Profile() {
  const { student, rollNo, logout } = useAuth()
  const [stops,      setStops]      = useState<Stop[]>([])
  const [stopName,   setStopName]   = useState(student?.stop_name ?? '')
  const [saving,     setSaving]     = useState(false)

  useEffect(() => {
    if (!student?.bus_number) return
    getAuthClient()
      .from('buses')
      .select('route:route_id(stops)')
      .eq('bus_number', student.bus_number)
      .single()
      .then(({ data }) => {
        const r = data?.route as unknown as { stops: Stop[] } | null
        if (r?.stops) setStops(r.stops)
      })
  }, [student?.bus_number])

  const handleSave = async () => {
    if (!rollNo || !stopName) return
    setSaving(true)
    const { error } = await getAuthClient()
      .from('students')
      .update({ stop_name: stopName })
      .eq('roll_no', rollNo)
    if (error) { toast.error(error.message) }
    else { toast.success('Stop updated!') }
    setSaving(false)
  }

  return (
    <div className="min-h-screen bg-platinum-100 max-w-lg mx-auto">
      <header className="bg-white border-b border-platinum-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-50">
        <Link to="/" className="p-1.5 rounded-full hover:bg-platinum-200 transition-colors">
          <ArrowLeft size={20} className="text-ink-600"/>
        </Link>
        <h1 className="font-bold text-ink-800">Profile</h1>
      </header>

      <div className="p-4 space-y-4">
        {/* Info card */}
        <div className="bg-white rounded-2xl border border-platinum-200 shadow-sm p-5 space-y-3">
          {[
            { label: 'Roll Number', value: rollNo },
            { label: 'Name',        value: student?.name },
            { label: 'Bus Number',  value: student?.bus_number },
          ].map(({ label, value }) => (
            <div key={label} className="flex justify-between items-center py-2 border-b border-platinum-100 last:border-0">
              <span className="text-sm text-platinum-700">{label}</span>
              <span className="font-semibold text-ink-800">{value ?? '—'}</span>
            </div>
          ))}
        </div>

        {/* Change stop */}
        <div className="bg-white rounded-2xl border border-platinum-200 shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-ink-700">Change Boarding Stop</h2>
          <div className="relative">
            <select
              value={stopName}
              onChange={e => setStopName(e.target.value)}
              className="w-full appearance-none border border-platinum-300 rounded-xl px-4 py-3 text-base outline-none focus:border-gold-300 focus:ring-2 focus:ring-gold-100 bg-white pr-10"
            >
              {stops.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
            <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-platinum-600 pointer-events-none"/>
          </div>
          <button
            onClick={handleSave}
            disabled={saving || stopName === student?.stop_name}
            className="w-full bg-gold-400 hover:bg-gold-300 disabled:opacity-40 text-white font-semibold py-3 rounded-xl transition-colors"
          >
            {saving ? 'Saving…' : 'Save Stop'}
          </button>
        </div>

        {/* Logout */}
        <button
          onClick={logout}
          className="w-full border border-garnet-200 text-garnet-500 hover:bg-garnet-100 font-medium py-3 rounded-xl transition-colors text-sm"
        >
          Sign Out
        </button>
      </div>
    </div>
  )
}
