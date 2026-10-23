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
        <h1 className="text-xl font-bold text-platinum-100">Penalties</h1>
        <button onClick={exportCSV} className="flex items-center gap-2 border border-ink-400 text-platinum-300 px-4 py-2 rounded-lg text-sm">
          <Download size={14}/> Export CSV
        </button>
      </div>
      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>{['Date','Bus','Driver','Stop','Scheduled','Actual','Delay','Status','Action'].map(h =>
              <th key={h} className="px-3 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:5}).map((_,i) => <SkeletonRow key={i} cols={9}/>) :
              penalties.map(p => (
                <tr key={p.id} className="hover:bg-ink-500/40">
                  <td className="px-3 py-3 text-platinum-500 text-xs">{format(new Date(p.created_at),'MMM d')}</td>
                  <td className="px-3 py-3 font-mono text-gold-300">{p.bus_number}</td>
                  <td className="px-3 py-3 text-platinum-300">{(p.driver as {name:string})?.name ?? '—'}</td>
                  <td className="px-3 py-3 text-platinum-300 text-xs">{p.stop_name}</td>
                  <td className="px-3 py-3 text-platinum-500 font-mono text-xs">{p.scheduled_time}</td>
                  <td className="px-3 py-3 text-platinum-500 font-mono text-xs">{format(new Date(p.actual_arrival),'HH:mm')}</td>
                  <td className="px-3 py-3 text-garnet-400 font-medium">+{p.delay_minutes}m</td>
                  <td className="px-3 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${p.excused ? 'bg-platinum-500/20 text-platinum-400' : 'bg-garnet-500/20 text-garnet-400'}`}>
                      {p.excused ? 'Excused' : 'Pending'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {!p.excused && (
                      <button onClick={() => setExcusingId(p.id)} className="text-xs text-gold-300 hover:text-gold-200">Excuse</button>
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
              <label className="block text-xs text-platinum-500 mb-1">Reason / Note</label>
              <textarea value={excuseNote} onChange={e => setExcuseNote(e.target.value)} rows={3}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100 resize-none"
                placeholder="Traffic jam, road closure, etc."/>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setExcusingId(null)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300">Cancel</button>
              <button onClick={handleExcuse} className="px-4 py-2 text-sm rounded-lg bg-gold-400 text-ink-800 font-medium">Excuse Penalty</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
