import { useEffect, useState } from 'react'
import { Eye, EyeOff, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'

const SETTING_META: Record<string, { label: string; description: string; type?: string }> = {
  telegram_bot_token:           { label: 'Telegram Bot Token',         description: 'From @BotFather', type: 'password' },
  telegram_admin_group_id:      { label: 'Admin Telegram Group ID',    description: 'Numeric group chat ID for penalty alerts' },
  eta_alert_cooldown_minutes:   { label: 'ETA Alert Cooldown (min)',   description: 'Min minutes between alerts per bus+stop' },
  penalty_threshold_minutes:    { label: 'Penalty Threshold (min)',    description: 'How late before a penalty is recorded' },
  college_lat:                  { label: 'College Latitude',           description: 'GPS latitude of college gate' },
  college_lng:                  { label: 'College Longitude',          description: 'GPS longitude of college gate' },
  college_geofence_radius_meters:{ label: 'Geofence Radius (m)',       description: 'Radius around college for gate detection' },
  operating_hours_start:        { label: 'Operating Hours Start',      description: 'Tracking active from (HH:MM)' },
  operating_hours_end:          { label: 'Operating Hours End',        description: 'Tracking active until (HH:MM)' },
}

export default function Settings() {
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading]   = useState(true)
  const [saving, setSaving]     = useState(false)
  const [showToken, setShowToken] = useState(false)

  useEffect(() => {
    supabase.from('app_settings').select('key, value').then(({ data }) => {
      const map: Record<string, string> = {}
      for (const row of data ?? []) map[row.key] = row.value
      setValues(map)
      setLoading(false)
    })
  }, [])

  const handleSave = async () => {
    setSaving(true)
    const rows = Object.entries(values).map(([key, value]) => ({ key, value }))
    const { error } = await supabase.from('app_settings').upsert(rows)
    if (error) { toast.error(error.message) } else { toast.success('Settings saved') }
    setSaving(false)
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-slate-700 border-t-amber-400 rounded-full animate-spin"/></div>

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-xl font-bold text-slate-100">Settings</h1>
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 space-y-5">
        {Object.entries(SETTING_META).map(([key, meta]) => (
          <div key={key}>
            <label className="block text-sm font-medium text-slate-200 mb-0.5">{meta.label}</label>
            <p className="text-xs text-slate-500 mb-1.5">{meta.description}</p>
            <div className="relative">
              <input
                type={meta.type === 'password' && !showToken ? 'password' : 'text'}
                value={values[key] ?? ''}
                onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500 pr-10"
              />
              {meta.type === 'password' && (
                <button type="button" onClick={() => setShowToken(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200">
                  {showToken ? <EyeOff size={15}/> : <Eye size={15}/>}
                </button>
              )}
            </div>
          </div>
        ))}
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-900 font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors">
          <Save size={15}/> {saving ? 'Saving…' : 'Save All Settings'}
        </button>
      </div>
    </div>
  )
}
