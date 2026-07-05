import { useEffect, useState } from 'react'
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

      const activeSet = new Set((activeRes.data ?? []).map(r => r.bus_number))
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
        payload => setLogs(prev => [payload.new as BusLog, ...prev].slice(0, 10)))
      .subscribe()

    return () => { mounted = false; channel.unsubscribe() }
  }, [])

  const statCards = [
    { label: 'Total Buses',      value: stats.buses,        icon: Bus,           color: 'text-amber-400' },
    { label: 'Active Today',     value: stats.activeToday,  icon: Activity,      color: 'text-green-400' },
    { label: 'Students',         value: stats.students,     icon: Users,         color: 'text-blue-400' },
    { label: 'Penalties (7d)',   value: stats.penaltiesWeek,icon: AlertTriangle, color: 'text-red-400' },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-100">Dashboard</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-slate-800 rounded-xl border border-slate-700 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">{label}</span>
              <Icon size={16} className={color} />
            </div>
            {loading
              ? <div className="h-7 w-12 bg-slate-700 rounded animate-pulse" />
              : <span className="text-2xl font-bold text-slate-100">{value}</span>}
          </div>
        ))}
      </div>

      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">Live Bus Map</h2>
        <LiveBusMap />
      </div>

      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">Recent Gate Activity</h2>
        {loading ? (
          <div className="flex justify-center py-8"><LoadingSpinner /></div>
        ) : logs.length === 0 ? (
          <p className="text-slate-500 text-sm text-center py-6">No activity yet today</p>
        ) : (
          <div className="space-y-2">
            {logs.map(log => (
              <div key={log.id} className="flex items-center justify-between py-2 border-b border-slate-700 last:border-0">
                <div className="flex items-center gap-3">
                  <StatusBadge variant={log.direction} />
                  <span className="text-slate-200 text-sm font-medium">Bus {log.bus_number}</span>
                  <StatusBadge variant={log.method} />
                </div>
                <span className="text-slate-400 text-xs">{formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
