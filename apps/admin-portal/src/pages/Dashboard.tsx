import { useEffect, useRef, useState } from 'react'
import { Bus, Users, AlertTriangle, Activity } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import supabase from '../lib/supabase'
import LiveBusMap from '../components/maps/LiveBusMap'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import StatusBadge from '../components/ui/StatusBadge'
import type { BusLog } from '../types'

interface Stats { buses: number; activeToday: number; students: number; penaltiesWeek: number }

export default function Dashboard() {
  const [stats, setStats]   = useState<Stats>({ buses: 0, activeToday: 0, students: 0, penaltiesWeek: 0 })
  const [logs, setLogs]     = useState<BusLog[]>([])
  const [loading, setLoading] = useState(true)
  // Which buses have already logged today. Kept so a realtime INSERT can update
  // the "Active Today" tile without refetching, and without double-counting a
  // bus that logs several times.
  const activeBuses = useRef<Set<number>>(new Set())

  useEffect(() => {
    let mounted = true
    const load = async () => {
      const today     = new Date(); today.setHours(0,0,0,0)
      const weekAgo   = new Date(Date.now() - 7*24*3600*1000)

      const [busRes, activeRes, stuRes, penRes, logRes] = await Promise.all([
        supabase.from('buses').select('bus_number', { count: 'exact', head: true }),
        supabase.from('bus_logs').select('bus_number').gte('timestamp', today.toISOString()),
        supabase.from('students').select('roll_no', { count: 'exact', head: true }),
        supabase.from('penalties').select('id', { count: 'exact', head: true }).gte('created_at', weekAgo.toISOString()),
        supabase.from('bus_logs').select('*').order('timestamp', { ascending: false }).limit(10),
      ])

      const activeSet = new Set<number>((activeRes.data ?? []).map(r => r.bus_number))
      activeBuses.current = activeSet
      if (mounted) {
        setStats({
          buses: busRes.count ?? 0,
          activeToday: activeSet.size,
          students: stuRes.count ?? 0,
          penaltiesWeek: penRes.count ?? 0,
        })
        setLogs(logRes.data as BusLog[] ?? [])
        setLoading(false)
      }
    }
    load()

    const channel = supabase.channel('dashboard-logs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bus_logs' },
        payload => {
          const row = payload.new as BusLog
          setLogs(prev => prev.some(l => l.id === row.id) ? prev : [row, ...prev].slice(0, 10))

          // Bump "Active Today" the first time each bus reports today.
          const today = new Date(); today.setHours(0, 0, 0, 0)
          if (new Date(row.timestamp) >= today && !activeBuses.current.has(row.bus_number)) {
            activeBuses.current.add(row.bus_number)
            setStats(s => ({ ...s, activeToday: activeBuses.current.size }))
          }
        })
      .subscribe()

    return () => { mounted = false; channel.unsubscribe() }
  }, [])

  // No per-card colour: the icons are uniformly gold-600 so the numerals carry
  // the hierarchy. Four differently-coloured tiles would spend the whole accent
  // budget on decoration.
  const statCards = [
    { label: 'Total Buses',    value: stats.buses,         icon: Bus },
    { label: 'Active Today',   value: stats.activeToday,   icon: Activity },
    { label: 'Students',       value: stats.students,      icon: Users },
    { label: 'Penalties (7d)', value: stats.penaltiesWeek, icon: AlertTriangle },
  ]

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-2xl font-normal text-platinum-100 tracking-tight">Dashboard</h1>
        <div className="luxe-rule mt-3" />
      </div>

      {/* Figures carry the weight here — large, light-weight numerals in
          platinum, with the icon reduced to a quiet gold mark. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="luxe-panel p-5">
            <div className="flex items-start justify-between">
              <span className="luxe-eyebrow">{label}</span>
              <Icon size={15} className="text-gold-600" />
            </div>
            {loading
              ? <div className="h-9 w-16 bg-ink-500 rounded mt-3 animate-pulse" />
              : <div className="font-display text-[34px] leading-none font-light text-platinum-100 mt-3 tabular-nums">
                  {value}
                </div>}
          </div>
        ))}
      </div>

      <div className="luxe-panel p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="luxe-eyebrow">Live Fleet Position</h2>
          <span className="flex items-center gap-2 text-[10px] uppercase tracking-luxe text-platinum-600">
            <span className="w-1.5 h-1.5 rounded-full bg-jade-400 animate-pulse" />
            Streaming
          </span>
        </div>
        <LiveBusMap />
      </div>

      <div className="luxe-panel p-5">
        <h2 className="luxe-eyebrow mb-4">Recent Gate Activity</h2>
        {loading ? (
          <div className="flex justify-center py-10"><LoadingSpinner /></div>
        ) : logs.length === 0 ? (
          <p className="text-platinum-700 text-sm text-center py-8">No activity yet today</p>
        ) : (
          <div className="divide-y divide-ink-500">
            {logs.map(log => (
              <div key={log.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3.5">
                  <StatusBadge variant={log.direction} />
                  <span className="text-platinum-200 text-sm">
                    Bus <span className="font-mono text-gold-300">{log.bus_number}</span>
                  </span>
                  <StatusBadge variant={log.method} />
                </div>
                <span className="text-platinum-600 text-xs">{formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
