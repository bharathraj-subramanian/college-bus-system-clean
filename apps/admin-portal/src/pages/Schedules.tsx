import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { BusSchedule } from '../types'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const BUSES = Array.from({length:25},(_,i)=>101+i)

export default function Schedules() {
  const [schedules, setSchedules] = useState<BusSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ bus_number:101, stop_name:'', scheduled_arrival:'07:00', day_of_week:'' })

  const load = async () => {
    setLoading(true)
    const { data } = await supabase.from('bus_schedules').select('*').order('bus_number').order('scheduled_arrival')
    setSchedules(data as BusSchedule[] ?? [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const handleSave = async () => {
    if (!form.stop_name.trim()) { toast.error('Stop name required'); return }
    const payload = { ...form, bus_number: +form.bus_number, day_of_week: form.day_of_week !== '' ? +form.day_of_week : null }
    const { error } = await supabase.from('bus_schedules').insert(payload)
    if (error) { toast.error(error.message); return }
    toast.success('Schedule added'); setShowForm(false); load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-platinum-100">Schedules</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium px-4 py-2 rounded-lg text-sm">
          <Plus size={16}/> Add Schedule
        </button>
      </div>
      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>{['Bus','Stop','Scheduled','Day','Actions'].map(h =>
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:5}).map((_,i) => <SkeletonRow key={i} cols={5}/>) :
              schedules.map(s => (
                <tr key={s.id} className="hover:bg-ink-500/40">
                  <td className="px-4 py-3 font-mono text-gold-300">{s.bus_number}</td>
                  <td className="px-4 py-3 text-platinum-200">{s.stop_name}</td>
                  <td className="px-4 py-3 text-platinum-300 font-mono">{s.scheduled_arrival}</td>
                  <td className="px-4 py-3 text-platinum-500">{s.day_of_week !== null ? DAYS[s.day_of_week] : 'Every day'}</td>
                  <td className="px-4 py-3">
                    <button onClick={async () => { await supabase.from('bus_schedules').delete().eq('id',s.id); toast.success('Deleted'); load() }}
                      className="p-1.5 text-platinum-500 hover:text-garnet-400 hover:bg-garnet-400/10 rounded"><Trash2 size={14}/></button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title="Add Schedule" onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Bus Number</label>
              <select value={form.bus_number} onChange={e => setForm(f => ({...f,bus_number:+e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                {BUSES.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Stop Name</label>
              <input value={form.stop_name} onChange={e => setForm(f => ({...f,stop_name:e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100" placeholder="Anna Nagar"/>
            </div>
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Scheduled Arrival</label>
              <input type="time" value={form.scheduled_arrival} onChange={e => setForm(f => ({...f,scheduled_arrival:e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100"/>
            </div>
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Day of Week</label>
              <select value={form.day_of_week} onChange={e => setForm(f => ({...f,day_of_week:e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                <option value="">Every Day</option>
                {DAYS.map((d,i) => <option key={i} value={i}>{d}</option>)}
              </select>
            </div>
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300">Cancel</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm rounded-lg bg-gold-400 text-ink-800 font-medium">Save</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
