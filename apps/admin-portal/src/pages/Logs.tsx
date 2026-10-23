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

  // Live-prepend newly logged buses instead of waiting for a manual refresh.
  // Only meaningful on the first page — on page 2+ a new row belongs at the top
  // of page 1, so inserting it here would misrepresent the pagination window.
  useEffect(() => {
    if (page !== 0) return

    const matchesFilters = (l: BusLog) => {
      if (bus && l.bus_number !== +bus) return false
      if (method && l.method !== method) return false
      if (dateFrom && l.timestamp < dateFrom) return false
      if (dateTo && l.timestamp > dateTo + 'T23:59:59') return false
      return true
    }

    const channel = supabase
      .channel('admin-logs-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bus_logs' },
        payload => {
          const row = payload.new as BusLog
          if (!matchesFilters(row)) return
          setLogs(prev => prev.some(l => l.id === row.id) ? prev : [row, ...prev].slice(0, PAGE))
          setTotal(t => t + 1)
        })
      .subscribe()

    return () => { channel.unsubscribe() }
  }, [page, bus, method, dateFrom, dateTo])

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
        <h1 className="text-xl font-bold text-platinum-100">Gate Logs <span className="text-platinum-700 text-base font-normal">({total})</span></h1>
        <button onClick={exportCSV} className="flex items-center gap-2 border border-ink-400 text-platinum-300 hover:border-platinum-500 px-4 py-2 rounded-lg text-sm">
          <Download size={14}/> Export CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        {[{label:'Bus #',value:bus,set:setBus,type:'number',placeholder:'101'},
          {label:'Date From',value:dateFrom,set:setDateFrom,type:'date'},
          {label:'Date To',value:dateTo,set:setDateTo,type:'date'},
        ].map(({label,value,set,type,placeholder}) => (
          <div key={label}>
            <label className="block text-xs text-platinum-500 mb-1">{label}</label>
            <input type={type} value={value} onChange={e => { set(e.target.value); setPage(0) }}
              placeholder={placeholder}
              className="bg-ink-700 border border-ink-500 rounded-lg px-3 py-1.5 text-sm text-platinum-200 outline-none focus:border-gold-400 w-32"/>
          </div>
        ))}
        <div>
          <label className="block text-xs text-platinum-500 mb-1">Method</label>
          <select value={method} onChange={e => { setMethod(e.target.value); setPage(0) }}
            className="bg-ink-700 border border-ink-500 rounded-lg px-3 py-1.5 text-sm text-platinum-200">
            <option value="">All</option>
            <option value="RFID">RFID</option>
            <option value="MANUAL">MANUAL</option>
          </select>
        </div>
      </div>

      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>{['Timestamp','Bus #','Direction','Method'].map(h =>
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:8}).map((_,i) => <SkeletonRow key={i} cols={4}/>) :
              logs.map(l => (
                <tr key={l.id} className="hover:bg-ink-500/40">
                  <td className="px-4 py-3 text-platinum-300 text-xs font-mono">{format(new Date(l.timestamp),'yyyy-MM-dd HH:mm:ss')}</td>
                  <td className="px-4 py-3 font-mono text-gold-300 font-medium">{l.bus_number}</td>
                  <td className="px-4 py-3"><StatusBadge variant={l.direction}/></td>
                  <td className="px-4 py-3"><StatusBadge variant={l.method}/></td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-platinum-500">
        <span>Page {page+1} of {totalPages || 1}</span>
        <div className="flex gap-2">
          <button disabled={page===0} onClick={() => setPage(p => p-1)}
            className="px-3 py-1 rounded bg-ink-700 border border-ink-500 disabled:opacity-40">Prev</button>
          <button disabled={page>=totalPages-1} onClick={() => setPage(p => p+1)}
            className="px-3 py-1 rounded bg-ink-700 border border-ink-500 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  )
}
