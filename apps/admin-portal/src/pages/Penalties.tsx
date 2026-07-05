import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { format } from 'date-fns'
import Papa from 'papaparse'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { Penalty } from '../types'

export default function Penalties() {
  const [penalties, setPenalties] = useState<Penalty[]>([])
  const [loading, setLoading]     = useState(true)
  const [excusingId, setExcusingId] = useState<string | null>(null)
  const [excuseNote, setExcuseNote] = useState('')

  const load = async () => {
    setLoading(true)
    const { data } = await supabase.from('penalties')
      .select('*, driver:driver_id(name)')
      .order('created_at', { ascending: false })
    setPenalties(data as Penalty[] ?? [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const handleExcuse = async () => {
    if (!excusingId) return
    const { error } = await supabase.from('penalties')
      .update({ excused: true, excuse_note: excuseNote })
      .eq('id', excusingId)
    if (error) { toast.error(error.message); return }
    toast.success('Penalty excused'); setExcusingId(null); setExcuseNote(''); load()
  }

  const exportCSV = () => {
    const csv = Papa.unparse(penalties.map(p => ({
      ...p, driver: (p.driver as {name:string})?.name ?? ''
    })))
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'penalties.csv'; a.click()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-100">Penalties</h1>
        <button onClick={exportCSV} className="flex items-center gap-2 border border-slate-600 text-slate-300 px-4 py-2 rounded-lg text-sm">
          <Download size={14}/> Export CSV
        </button>
      </div>
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900/60">
            <tr>{['Date','Bus','Driver','Stop','Scheduled','Actual','Delay','Status','Action'].map(h =>
              <th key={h} className="px-3 py-3 text-left text-xs font-medium text-slate-400">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-700">
            {loading ? Array.from({length:5}).map((_,i) => <SkeletonRow key={i} cols={9}/>) :
              penalties.map(p => (
                <tr key={p.id} className="hover:bg-slate-700/40">
                  <td className="px-3 py-3 text-slate-400 text-xs">{format(new Date(p.created_at),'MMM d')}</td>
                  <td className="px-3 py-3 font-mono text-amber-400">{p.bus_number}</td>
                  <td className="px-3 py-3 text-slate-300">{(p.driver as {name:string})?.name ?? '—'}</td>
                  <td className="px-3 py-3 text-slate-300 text-xs">{p.stop_name}</td>
                  <td className="px-3 py-3 text-slate-400 font-mono text-xs">{p.scheduled_time}</td>
                  <td className="px-3 py-3 text-slate-400 font-mono text-xs">{format(new Date(p.actual_arrival),'HH:mm')}</td>
                  <td className="px-3 py-3 text-red-400 font-medium">+{p.delay_minutes}m</td>
                  <td className="px-3 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${p.excused ? 'bg-blue-500/20 text-blue-400' : 'bg-red-500/20 text-red-400'}`}>
                      {p.excused ? 'Excused' : 'Pending'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {!p.excused && (
                      <button onClick={() => setExcusingId(p.id)} className="text-xs text-amber-400 hover:text-amber-300">Excuse</button>
                    )}
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>
      {excusingId && (
        <Modal title="Excuse Penalty" onClose={() => setExcusingId(null)}>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Reason / Note</label>
              <textarea value={excuseNote} onChange={e => setExcuseNote(e.target.value)} rows={3}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100 resize-none"
                placeholder="Traffic jam, road closure, etc."/>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setExcusingId(null)} className="px-4 py-2 text-sm rounded-lg bg-slate-700 text-slate-300">Cancel</button>
              <button onClick={handleExcuse} className="px-4 py-2 text-sm rounded-lg bg-amber-500 text-slate-900 font-medium">Excuse Penalty</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
