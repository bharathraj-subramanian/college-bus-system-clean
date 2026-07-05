import { useEffect, useState } from 'react'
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
  const authClient = getAuthClient()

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
    <div className="min-h-screen bg-slate-50 max-w-lg mx-auto">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between sticky top-0 z-50">
        <div>
          <div className="font-bold text-slate-800">Bus {student?.bus_number} — {routeName}</div>
          <div className="text-xs text-slate-400">{student?.stop_name}</div>
        </div>
        <Link to="/profile" className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors">
          <User size={18} className="text-slate-600"/>
        </Link>
      </header>

      {/* ETA Card */}
      <div className={`mx-4 mt-4 rounded-2xl p-4 text-white ${
        hasPassed           ? 'bg-slate-500' :
        status === 'offline'? 'bg-slate-400' :
        status === 'idle'   ? 'bg-amber-500' :
                              'bg-sky-500'
      }`}>
        <div className="flex items-center gap-2 mb-1">
          <Clock size={16}/>
          <span className="text-sm font-medium opacity-90">
            {hasPassed ? 'Bus has passed your stop' :
             status === 'offline' ? 'Bus not active (>10 min)' :
             status === 'idle'    ? 'Bus is idle' : 'ETA to your stop'}
          </span>
        </div>
        {!hasPassed && status !== 'offline' && etaMinutes !== null && (
          <div className="text-4xl font-black">{etaMinutes} <span className="text-2xl font-semibold">min</span></div>
        )}
        {busLoc && (
          <div className="text-xs opacity-75 mt-1">
            Speed: {busLoc.speed ? Math.round(busLoc.speed) + ' km/h' : 'N/A'} ·
            Updated {formatDistanceToNow(new Date(busLoc.timestamp), { addSuffix: true })}
          </div>
        )}
      </div>

      {/* Map */}
      <div className="mx-4 mt-3 rounded-2xl overflow-hidden shadow-sm border border-slate-200">
        <MapContainer center={mapCenter} zoom={13} style={{ height: '300px' }} className="z-0">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          {busPos && <PanToBus pos={busPos}/>}
          {routePolyline.length > 1 && <Polyline positions={routePolyline} color="#0ea5e9" weight={3} opacity={0.7}/>}
          {busPos  && <Marker position={busPos}  icon={BUS_ICON}/>}
          {stopPos && <Marker position={stopPos} icon={STOP_ICON}/>}
        </MapContainer>
      </div>

      {/* Bus Info Card */}
      <div className="mx-4 mt-3 bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <Bus size={16} className="text-sky-500"/>
          <span className="font-semibold text-slate-700 text-sm">Bus Info</span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-slate-400 block text-xs">Driver</span><span className="font-medium text-slate-700">{driverName || '—'}</span></div>
          <div><span className="text-slate-400 block text-xs">Route</span><span className="font-medium text-slate-700">{routeName || '—'}</span></div>
          <div><span className="text-slate-400 block text-xs">Bus Number</span><span className="font-bold text-sky-600">{student?.bus_number}</span></div>
          <div><span className="text-slate-400 block text-xs">Your Stop</span><span className="font-medium text-slate-700">{student?.stop_name}</span></div>
        </div>
      </div>

      {/* Today's Logs */}
      <div className="mx-4 mt-3 mb-6 bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <MapPin size={16} className="text-sky-500"/>
          <span className="font-semibold text-slate-700 text-sm">Today's Gate Activity</span>
        </div>
        {todayLogs.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">No gate activity today</p>
        ) : (
          <div className="space-y-2">
            {todayLogs.map(log => (
              <div key={log.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                <span className={`text-sm font-bold ${log.direction === 'IN' ? 'text-green-600' : 'text-red-500'}`}>
                  {log.direction}
                </span>
                <span className="text-xs text-slate-400">{log.method}</span>
                <span className="text-sm font-mono text-slate-600">{format(new Date(log.timestamp), 'HH:mm')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
