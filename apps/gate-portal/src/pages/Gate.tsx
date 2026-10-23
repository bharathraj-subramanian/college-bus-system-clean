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
    <div className={`luxe-panel p-5 flex items-center gap-5 transition-all ${
      online ? 'border-jade-600/60' : 'border-garnet-600/70'
    } ${!online ? 'animate-pulse' : ''}`}>
      <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 border ${
        online ? 'border-jade-600/50 bg-jade-900/40' : 'border-garnet-600/50 bg-garnet-900/40'
      }`}>
        {online
          ? <Wifi size={22} className="text-jade-300"/>
          : <WifiOff size={22} className="text-garnet-300"/>}
      </div>
      <div>
        <div className={`font-display text-xl font-normal tracking-tight ${online ? 'text-jade-300' : 'text-garnet-300'}`}>
          {online ? 'RFID Online' : 'RFID Offline'}
        </div>
        <div className="text-sm text-platinum-600 mt-0.5">
          {lastPing
            ? (online
                ? `Last ping ${formatDistanceToNow(lastPing, { addSuffix: true })}`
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
    <div className="luxe-panel p-6 space-y-5">
      <h2 className="luxe-eyebrow">Manual Bus Entry</h2>

      <div>
        <label className="block text-sm text-platinum-500 mb-2">Bus Number</label>
        <select
          value={selectedBus ?? ''}
          onChange={e => setSelectedBus(e.target.value ? +e.target.value : null)}
          className="luxe-input text-xl font-mono"
        >
          <option value="">Select bus…</option>
          {BUSES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      {/* Direction stays jade/garnet — this is a safety-critical choice and must
          stay instantly legible across the room. Selected state fills; unselected
          is a hairline, so only one colour is ever loud at a time. */}
      <div className="grid grid-cols-2 gap-3">
        {(['IN', 'OUT'] as const).map(d => (
          <button
            key={d}
            onClick={() => setDirection(d)}
            className={`py-5 rounded-xl font-display text-lg tracking-wide border transition-all duration-150 ${
              direction === d
                ? d === 'IN'
                  ? 'bg-jade-500 border-jade-400 text-ink-900'
                  : 'bg-garnet-500 border-garnet-400 text-ink-900'
                : d === 'IN'
                  ? 'border-jade-700 text-jade-300 hover:bg-jade-900/50 hover:border-jade-600'
                  : 'border-garnet-700 text-garnet-300 hover:bg-garnet-900/50 hover:border-garnet-600'
            }`}
          >
            {d === 'IN' ? 'Bus In' : 'Bus Out'}
          </button>
        ))}
      </div>

      <button
        disabled={!selectedBus || !direction}
        onClick={handleLog}
        className={`w-full py-4 rounded-xl font-display text-lg tracking-luxe uppercase transition-all duration-150 ${
          logState === 'success'       ? 'bg-jade-500 text-ink-900' :
          logState === 'error'         ? 'bg-garnet-500 text-platinum-50' :
          (!selectedBus || !direction) ? 'bg-ink-600 text-platinum-700 cursor-not-allowed' :
                                         'bg-gold-400 hover:bg-gold-300 text-ink-900'
        }`}
      >
        {logState === 'success' ? '✓ Logged' : logState === 'error' ? '✗ Try Again' : 'Log Entry'}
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
    <div className="luxe-panel flex flex-col overflow-hidden h-full min-h-0">
      <div className="px-6 py-5 border-b border-ink-500 flex-shrink-0 flex items-center justify-between">
        <div>
          <h2 className="luxe-eyebrow">Live Feed</h2>
          <p className="text-sm text-platinum-600 mt-1">{logs.length} recent entries</p>
        </div>
        <span className="flex items-center gap-2 text-[10px] uppercase tracking-luxe text-platinum-600">
          <span className="w-1.5 h-1.5 rounded-full bg-jade-400 animate-pulse"/>
          Live
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-ink-500/70">
        {logs.length === 0 && (
          <div className="flex items-center justify-center h-32 text-platinum-700">
            No logs yet today
          </div>
        )}
        {logs.map((log, idx) => (
          <div
            key={log.id}
            style={{ animation: idx === 0 ? 'slideIn 0.34s cubic-bezier(.2,.7,.3,1)' : 'none' }}
            className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-ink-600/60 relative"
          >
            {/* Direction as a coloured edge rather than a tinted row — keeps the
                list calm while still scannable at a glance. */}
            <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${
              log.direction === 'IN' ? 'bg-jade-500' : 'bg-garnet-500'
            }`}/>
            <span className={`font-display text-lg w-12 flex-shrink-0 tracking-wide ${
              log.direction === 'IN' ? 'text-jade-300' : 'text-garnet-300'
            }`}>
              {log.direction}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-platinum-200">
                Bus <span className="font-mono text-gold-300 text-lg">{log.bus_number}</span>
              </div>
              <span className={`inline-block mt-1 text-[10px] uppercase tracking-luxe px-2 py-0.5 rounded border ${
                log.method === 'RFID'
                  ? 'bg-platinum-200/10 text-platinum-300 border-platinum-400/25'
                  : 'bg-gold-400/12 text-gold-300 border-gold-500/30'
              }`}>
                {log.method}
              </span>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="font-mono text-base text-platinum-200">{format(new Date(log.timestamp), 'HH:mm:ss')}</div>
              <div className="text-xs text-platinum-700 mt-0.5">{format(new Date(log.timestamp), 'dd MMM')}</div>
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
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <header className="bg-ink-800 border-b border-ink-500 px-6 py-3.5 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3.5">
          <span className="text-2xl">🚧</span>
          <div>
            <div className="font-display text-[15px] tracking-tight luxe-metal-text">Gate Monitor</div>
            <div className="text-xs text-platinum-600 mt-0.5">{email}</div>
          </div>
        </div>

        {/* The clock is the one place a large gold numeral earns its keep. */}
        <div className="text-center">
          <div className="font-mono text-[26px] font-light text-gold-300 tabular-nums leading-none">
            {format(time, 'HH:mm:ss')}
          </div>
          <div className="luxe-eyebrow mt-1.5">{format(time, 'EEEE, dd MMM yyyy')}</div>
        </div>

        <button onClick={handleLogout} className="flex items-center gap-2 text-platinum-600 hover:text-gold-300 transition-colors text-sm">
          <LogOut size={16}/> Sign out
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
