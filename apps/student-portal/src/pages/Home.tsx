import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, Polyline, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import { formatDistanceToNow, format } from 'date-fns'
import { User, Bus, Clock, MapPin } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getAuthClient } from '../lib/authClient'
import { calculateETA, getBusStatus, parseWKT, isStopPassed } from '../lib/eta'
import type { Stop } from '../types'

// Fix Leaflet icon
delete (L.Icon.Default.prototype as unknown as Record<string,unknown>)._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const BUS_ICON = L.divIcon({ className:'', html:'<div style="font-size:28px;transform-origin:center">🚌</div>', iconSize:[32,32], iconAnchor:[16,16] })
const STOP_ICON = L.divIcon({ className:'', html:'<div style="font-size:22px">📍</div>', iconSize:[24,24], iconAnchor:[12,24] })

interface BusLoc { lat: number; lng: number; speed: number | null; heading: number | null; timestamp: string }
interface BusLog  { id: string; direction: 'IN'|'OUT'; method: string; timestamp: string }

function PanToBus({ pos }: { pos: [number,number] | null }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, map.getZoom(), { duration: 1 }) }, [pos, map])
  return null
}

export default function Home() {
  const { student, rollNo, logout } = useAuth()
  const [busLoc,    setBusLoc]    = useState<BusLoc | null>(null)
  const [stops,     setStops]     = useState<Stop[]>([])
  const [routeName, setRouteName] = useState('')
  const [driverName,setDriverName]= useState('')
  const [todayLogs, setTodayLogs] = useState<BusLog[]>([])
  // Keyed on rollNo so the client (and its realtime socket) is built once per
  // session instead of on every render.
  const authClient = useMemo(() => getAuthClient(), [rollNo])

  useEffect(() => {
    if (!student?.bus_number) return

    // Fetch route + driver info
    authClient.from('buses')
      .select('bus_number, driver:driver_id(name), route:route_id(name, stops)')
      .eq('bus_number', student.bus_number)
      .single()
      .then(({ data }) => {
        if (!data) return
        const r = data.route as unknown as { name: string; stops: Stop[] } | null
        const d = data.driver as unknown as { name: string } | null
        if (r) { setRouteName(r.name); setStops(r.stops ?? []) }
        if (d) setDriverName(d.name)
      })

    // Fetch latest bus location
    authClient.from('bus_locations')
      .select('location, speed, heading, timestamp')
      .eq('bus_number', student.bus_number)
      .order('timestamp', { ascending: false })
      .limit(1)
      .single()
      .then(({ data }) => {
        if (!data) return
        const p = parseWKT(data.location)
        if (p) setBusLoc({ ...p, speed: data.speed, heading: data.heading, timestamp: data.timestamp })
      })

    // Today's logs
    const today = new Date(); today.setHours(0,0,0,0)
    authClient.from('bus_logs')
      .select('id, direction, method, timestamp')
      .eq('bus_number', student.bus_number)
      .gte('timestamp', today.toISOString())
      .order('timestamp', { ascending: false })
      .then(({ data }) => setTodayLogs((data as BusLog[]) ?? []))

    // Realtime bus location
    const ch = authClient.channel(`bus-loc-${student.bus_number}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bus_locations', filter: `bus_number=eq.${student.bus_number}` },
        payload => {
          const p = parseWKT(payload.new.location)
          if (p) setBusLoc({ ...p, speed: payload.new.speed, heading: payload.new.heading, timestamp: payload.new.timestamp })
        })
      .subscribe()

    return () => { ch.unsubscribe() }
  }, [student?.bus_number])

  const myStop = stops.find(s => s.name === student?.stop_name)
  const nextStop = myStop ? stops.find(s => s.order === myStop.order + 1) : undefined

  const etaMinutes = (busLoc && myStop)
    ? calculateETA(busLoc.lat, busLoc.lng, busLoc.speed, myStop.lat, myStop.lng)
    : null

  const status = getBusStatus(busLoc ? new Date(busLoc.timestamp) : null)

  const hasPassed = (busLoc && myStop && nextStop)
    ? isStopPassed(busLoc.lat, busLoc.lng, myStop.lat, myStop.lng, nextStop.lat, nextStop.lng)
    : false

  const mapCenter: [number,number] = busLoc
    ? [busLoc.lat, busLoc.lng]
    : myStop ? [myStop.lat, myStop.lng] : [9.9252, 78.1198]

  const routePolyline: [number,number][] = stops.map(s => [s.lat, s.lng])
  const busPos: [number,number] | null = busLoc ? [busLoc.lat, busLoc.lng] : null
  const stopPos: [number,number] | null = myStop ? [myStop.lat, myStop.lng] : null

  return (
    <div className="min-h-screen max-w-lg mx-auto">
      {/* Header */}
      <header className="bg-white/85 backdrop-blur border-b border-platinum-200 px-4 py-3.5 flex items-center justify-between sticky top-0 z-50">
        <div>
          <div className="font-display text-ink-900 tracking-tight">
            Bus <span className="font-mono text-gold-500">{student?.bus_number}</span>
            <span className="text-platinum-400 mx-1.5">·</span>
            <span className="text-ink-700 text-[15px]">{routeName}</span>
          </div>
          <div className="luxe-eyebrow mt-0.5">{student?.stop_name}</div>
        </div>
        <Link to="/profile" className="p-2.5 rounded-full border border-platinum-300 bg-white hover:border-gold-400 transition-colors">
          <User size={17} className="text-ink-700"/>
        </Link>
      </header>

      {/* ETA hero — the single obsidian surface on an ivory page. State is
          carried by a small coloured dot and the label, so the panel itself
          stays black and the gold numeral remains the focal point. */}
      <div className="mx-4 mt-4 luxe-hero p-5">
        <div className="flex items-center gap-2.5 mb-2 relative z-10">
          <Clock size={14} className="text-gold-400"/>
          <span className="luxe-eyebrow !text-platinum-400">
            {hasPassed ? 'Bus has passed your stop' :
             status === 'offline' ? 'Bus not active' :
             status === 'idle'    ? 'Bus is idle' : 'ETA to your stop'}
          </span>
          <span className={`w-1.5 h-1.5 rounded-full ${
            hasPassed            ? 'bg-platinum-500' :
            status === 'offline' ? 'bg-platinum-600' :
            status === 'idle'    ? 'bg-gold-400' :
                                   'bg-jade-400 animate-pulse'
          }`}/>
        </div>

        {!hasPassed && status !== 'offline' && etaMinutes !== null && (
          <div className="font-display text-[52px] leading-none font-light luxe-metal-text relative z-10 tabular-nums">
            {etaMinutes}
            <span className="text-xl font-normal text-platinum-400 ml-2 tracking-luxe uppercase">min</span>
          </div>
        )}

        {busLoc && (
          <div className="text-[11px] text-platinum-500 mt-3 relative z-10">
            {busLoc.speed ? Math.round(busLoc.speed) + ' km/h' : 'Speed —'}
            <span className="mx-2 text-platinum-700">|</span>
            Updated {formatDistanceToNow(new Date(busLoc.timestamp), { addSuffix: true })}
          </div>
        )}
      </div>

      {/* Map */}
      <div className="mx-4 mt-3 rounded-2xl overflow-hidden shadow-ivory border border-platinum-200">
        <MapContainer center={mapCenter} zoom={13} style={{ height: '300px' }} className="z-0">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          {busPos && <PanToBus pos={busPos}/>}
          {routePolyline.length > 1 && <Polyline positions={routePolyline} color="#D4AF37" weight={3} opacity={0.85}/>}
          {busPos  && <Marker position={busPos}  icon={BUS_ICON}/>}
          {stopPos && <Marker position={stopPos} icon={STOP_ICON}/>}
        </MapContainer>
      </div>

      {/* Bus Info Card */}
      <div className="mx-4 mt-3 luxe-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Bus size={14} className="text-gold-500"/>
          <span className="luxe-eyebrow">Bus Info</span>
        </div>
        <div className="grid grid-cols-2 gap-y-4 gap-x-3 text-sm">
          <div>
            <span className="luxe-eyebrow block mb-1">Driver</span>
            <span className="text-ink-800">{driverName || '—'}</span>
          </div>
          <div>
            <span className="luxe-eyebrow block mb-1">Route</span>
            <span className="text-ink-800">{routeName || '—'}</span>
          </div>
          <div>
            <span className="luxe-eyebrow block mb-1">Bus Number</span>
            <span className="font-mono text-gold-500 text-base">{student?.bus_number}</span>
          </div>
          <div>
            <span className="luxe-eyebrow block mb-1">Your Stop</span>
            <span className="text-ink-800">{student?.stop_name}</span>
          </div>
        </div>
      </div>

      {/* Today's Logs */}
      <div className="mx-4 mt-3 mb-8 luxe-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <MapPin size={14} className="text-gold-500"/>
          <span className="luxe-eyebrow">Today's Gate Activity</span>
        </div>
        {todayLogs.length === 0 ? (
          <p className="text-platinum-600 text-sm text-center py-5">No gate activity today</p>
        ) : (
          <div className="divide-y divide-platinum-200">
            {todayLogs.map(log => (
              <div key={log.id} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                <span className={`text-[10px] uppercase tracking-luxe px-2 py-0.5 rounded border ${
                  log.direction === 'IN'
                    ? 'text-jade-600 border-jade-300 bg-jade-100/60'
                    : 'text-garnet-600 border-garnet-300 bg-garnet-100/60'
                }`}>
                  {log.direction}
                </span>
                <span className="luxe-eyebrow">{log.method}</span>
                <span className="text-sm font-mono text-ink-700">{format(new Date(log.timestamp), 'HH:mm')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
