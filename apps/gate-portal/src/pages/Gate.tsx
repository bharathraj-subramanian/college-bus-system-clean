import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, formatDistanceToNow } from 'date-fns'
import toast from 'react-hot-toast'
import { Wifi, WifiOff, LogOut } from 'lucide-react'
import supabase from '../lib/supabase'

// ─── RFID Status ──────────────────────────────────────────────────────────────
function RFIDStatus() {
  const [lastPing, setLastPing] = useState<Date | null>(null)
  const [online, setOnline]     = useState(false)

  useEffect(() => {
    const check = async () => {
      const { data } = await supabase
        .from('gate_heartbeats').select('last_ping').eq('gate_id', 'GATE_MAIN').single()
      if (data) {
        const ping = new Date(data.last_ping)
        setLastPing(ping)
        setOnline((Date.now() - ping.getTime()) < 60000)
      } else {
        setOnline(false)
      }
    }
    check()
    const id = setInterval(check, 10000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className={`rounded-2xl border-2 p-4 flex items-center gap-4 transition-all ${
      online ? 'border-green-500 bg-green-500/10' : 'border-red-500 bg-red-500/10'
    } ${!online ? 'animate-pulse' : ''}`}>
      {online
        ? <Wifi size={28} className="text-green-400 flex-shrink-0"/>
        : <WifiOff size={28} className="text-red-400 flex-shrink-0"/>}
      <div>
        <div className={`font-bold text-xl ${online ? 'text-green-400' : 'text-red-400'}`}>
          {online ? '● RFID ONLINE' : '● RFID OFFLINE'}
        </div>
        <div className="text-sm text-gray-400">
          {lastPing
            ? (online
                ? `Last ping: ${formatDistanceToNow(lastPing, { addSuffix: true })}`
                : 'Manual logging required')
            : 'No heartbeat received — manual mode'}
        </div>
      </div>
    </div>
  )
}

// ─── Manual Entry Panel ───────────────────────────────────────────────────────
function ManualEntryPanel({ userId }: { userId: string }) {
  const BUSES = Array.from({ length: 25 }, (_, i) => 101 + i)
  const [selectedBus,  setSelectedBus]  = useState<number | null>(null)
  const [direction,    setDirection]    = useState<'IN' | 'OUT' | null>(null)
  const [logState,     setLogState]     = useState<'idle' | 'success' | 'error'>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleLog = async () => {
    if (!selectedBus || !direction) return
    const { error } = await supabase.from('bus_logs').insert({
      bus_number: selectedBus, direction, method: 'MANUAL', gate_user_id: userId,
    })
    if (error) {
      toast.error(error.message)
      setLogState('error')
    } else {
      setLogState('success')
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setSelectedBus(null); setDirection(null); setLogState('idle')
    }, 2000)
  }

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  return (
    <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5 space-y-4">
      <h2 className="font-bold text-lg text-gray-100">Manual Bus Entry</h2>

      <div>
        <label className="block text-sm text-gray-400 mb-1.5">Bus Number</label>
        <select
          value={selectedBus ?? ''}
          onChange={e => setSelectedBus(e.target.value ? +e.target.value : null)}
          className="w-full bg-gray-900 border border-gray-600 rounded-xl px-4 py-3 text-lg font-mono text-gray-100 outline-none focus:border-green-500 transition-colors"
        >
          <option value="">Select bus…</option>
          {BUSES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['IN', 'OUT'] as const).map(d => (
          <button
            key={d}
            onClick={() => setDirection(d)}
            className={`py-4 rounded-xl font-bold text-lg border-2 transition-all ${
              direction === d
                ? d === 'IN' ? 'bg-green-500 border-green-400 text-gray-900' : 'bg-red-500 border-red-400 text-gray-900'
                : d === 'IN' ? 'border-green-600 text-green-400 hover:bg-green-500/10' : 'border-red-600 text-red-400 hover:bg-red-500/10'
            }`}
          >
            {d === 'IN' ? '🟢 BUS IN' : '🔴 BUS OUT'}
          </button>
        ))}
      </div>

      <button
        disabled={!selectedBus || !direction}
        onClick={handleLog}
        className={`w-full py-4 rounded-xl font-bold text-lg transition-all ${
          logState === 'success'              ? 'bg-green-500 text-gray-900' :
          logState === 'error'                ? 'bg-red-500 text-white' :
          (!selectedBus || !direction)        ? 'bg-gray-700 text-gray-500 cursor-not-allowed' :
                                                'bg-amber-500 hover:bg-amber-400 text-gray-900'
        }`}
      >
        {logState === 'success' ? '✓ Logged!' : logState === 'error' ? '✗ Error — Try Again' : 'LOG ENTRY'}
      </button>
    </div>
  )
}

// ─── Live Log Feed ────────────────────────────────────────────────────────────
type LogRow = { id: string; bus_number: number; direction: 'IN' | 'OUT'; method: string; timestamp: string }

function LiveLogFeed() {
  const [logs, setLogs] = useState<LogRow[]>([])

  useEffect(() => {
    supabase.from('bus_logs').select('*').order('timestamp', { ascending: false }).limit(20)
      .then(({ data }) => setLogs((data as LogRow[]) ?? []))

    const ch = supabase.channel('gate-live-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bus_logs' },
        payload => setLogs(prev => [payload.new as LogRow, ...prev].slice(0, 50)))
      .subscribe()
    return () => { ch.unsubscribe() }
  }, [])

  return (
    <div className="bg-gray-800 rounded-2xl border border-gray-700 flex flex-col overflow-hidden h-full min-h-0">
      <div className="px-5 py-4 border-b border-gray-700 flex-shrink-0 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg">Live Feed</h2>
          <p className="text-sm text-gray-400">{logs.length} recent entries</p>
        </div>
        <div className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse"/>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-gray-700/50">
        {logs.length === 0 && (
          <div className="flex items-center justify-center h-32 text-gray-500 text-lg">
            No logs yet today
          </div>
        )}
        {logs.map((log, idx) => (
          <div
            key={log.id}
            style={{ animation: idx === 0 ? 'slideIn 0.3s ease' : 'none' }}
            className={`flex items-center gap-4 px-5 py-4 transition-colors ${
              log.direction === 'IN' ? 'bg-green-500/5 hover:bg-green-500/10' : 'bg-red-500/5 hover:bg-red-500/10'
            }`}
          >
            <span className={`font-black text-2xl w-14 text-center flex-shrink-0 ${
              log.direction === 'IN' ? 'text-green-400' : 'text-red-400'
            }`}>
              {log.direction}
            </span>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-lg">Bus {log.bus_number}</div>
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                log.method === 'RFID' ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'
              }`}>
                {log.method}
              </span>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="font-mono text-base text-gray-200">{format(new Date(log.timestamp), 'HH:mm:ss')}</div>
              <div className="text-xs text-gray-500">{format(new Date(log.timestamp), 'dd MMM')}</div>
            </div>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(-12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}

// ─── Gate Page ────────────────────────────────────────────────────────────────
export default function Gate() {
  const [email, setEmail]   = useState('')
  const [userId, setUserId] = useState('')
  const [time, setTime]     = useState(new Date())
  const navigate            = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) { setEmail(session.user.email ?? ''); setUserId(session.user.id) }
    })
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="h-screen flex flex-col bg-gray-950 overflow-hidden">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <span className="text-2xl">🚧</span>
          <div>
            <div className="font-bold text-gray-100">Gate Monitor</div>
            <div className="text-xs text-gray-400">{email}</div>
          </div>
        </div>
        <div className="text-center">
          <div className="font-mono text-2xl font-bold text-amber-400">{format(time, 'HH:mm:ss')}</div>
          <div className="text-xs text-gray-400">{format(time, 'EEEE, dd MMM yyyy')}</div>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-gray-400 hover:text-red-400 transition-colors text-sm">
          <LogOut size={16}/> Logout
        </button>
      </header>

      {/* Main 2-column layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[60%_40%] gap-4 p-4 min-h-0 overflow-hidden">
        {/* Left: RFID + Manual */}
        <div className="space-y-4 overflow-y-auto">
          <RFIDStatus/>
          {userId && <ManualEntryPanel userId={userId}/>}
        </div>
        {/* Right: Live feed */}
        <div className="min-h-0 flex flex-col">
          <LiveLogFeed/>
        </div>
      </div>
    </div>
  )
}
