import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { format } from 'date-fns'
import Papa from 'papaparse'
import supabase from '../lib/supabase'
import StatusBadge from '../components/ui/StatusBadge'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { BusLog } from '../types'

const PAGE = 50

export default function Logs() {
  const [logs, setLogs]     = useState<BusLog[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage]     = useState(0)
  const [total, setTotal]   = useState(0)
  const [bus, setBus]       = useState('')
  const [method, setMethod] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo]     = useState('')

  const load = async () => {
    setLoading(true)
    let q = supabase.from('bus_logs').select('*', { count: 'exact' })
    if (bus)      q = q.eq('bus_number', +bus)
    if (method)   q = q.eq('method', method)
    if (dateFrom) q = q.gte('timestamp', dateFrom)
    if (dateTo)   q = q.lte('timestamp', dateTo + 'T23:59:59')
    const { data, count } = await q.order('timestamp', { ascending: false }).range(page*PAGE, page*PAGE+PAGE-1)
    setLogs(data as BusLog[] ?? [])
    setTotal(count ?? 0)
    setLoading(false)
  }
  useEffect(() => { load() }, [page, bus, method, dateFrom, dateTo])

  const exportCSV = async () => {
    let q = supabase.from('bus_logs').select('*')
    if (bus)      q = q.eq('bus_number', +bus)
    if (method)   q = q.eq('method', method)
    if (dateFrom) q = q.gte('timestamp', dateFrom)
    if (dateTo)   q = q.lte('timestamp', dateTo + 'T23:59:59')
    const { data } = await q.order('timestamp', { ascending: false })
    const csv = Papa.unparse(data ?? [])
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bus_logs.csv'; a.click()
  }

  const totalPages = Math.ceil(total / PAGE)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-100">Gate Logs <span className="text-slate-500 text-base font-normal">({total})</span></h1>
        <button onClick={exportCSV} className="flex items-center gap-2 border border-slate-600 text-slate-300 hover:border-slate-400 px-4 py-2 rounded-lg text-sm">
          <Download size={14}/> Export CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        {[{label:'Bus #',value:bus,set:setBus,type:'number',placeholder:'101'},
          {label:'Date From',value:dateFrom,set:setDateFrom,type:'date'},
          {label:'Date To',value:dateTo,set:setDateTo,type:'date'},
        ].map(({label,value,set,type,placeholder}) => (
          <div key={label}>
            <label className="block text-xs text-slate-400 mb-1">{label}</label>
            <input type={type} value={value} onChange={e => { set(e.target.value); setPage(0) }}
              placeholder={placeholder}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500 w-32"/>
          </div>
        ))}
        <div>
          <label className="block text-xs text-slate-400 mb-1">Method</label>
          <select value={method} onChange={e => { setMethod(e.target.value); setPage(0) }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200">
            <option value="">All</option>
            <option value="RFID">RFID</option>
            <option value="MANUAL">MANUAL</option>
          </select>
        </div>
      </div>

      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900/60">
            <tr>{['Timestamp','Bus #','Direction','Method'].map(h =>
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-400">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-700">
            {loading ? Array.from({length:8}).map((_,i) => <SkeletonRow key={i} cols={4}/>) :
              logs.map(l => (
                <tr key={l.id} className="hover:bg-slate-700/40">
                  <td className="px-4 py-3 text-slate-300 text-xs font-mono">{format(new Date(l.timestamp),'yyyy-MM-dd HH:mm:ss')}</td>
                  <td className="px-4 py-3 font-mono text-amber-400 font-medium">{l.bus_number}</td>
                  <td className="px-4 py-3"><StatusBadge variant={l.direction}/></td>
                  <td className="px-4 py-3"><StatusBadge variant={l.method}/></td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-400">
        <span>Page {page+1} of {totalPages || 1}</span>
        <div className="flex gap-2">
          <button disabled={page===0} onClick={() => setPage(p => p-1)}
            className="px-3 py-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-40">Prev</button>
          <button disabled={page>=totalPages-1} onClick={() => setPage(p => p+1)}
            className="px-3 py-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  )
}
