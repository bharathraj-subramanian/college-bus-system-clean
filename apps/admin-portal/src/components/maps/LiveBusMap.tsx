import { useEffect, useRef } from 'react'
import { MapContainer, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { differenceInMinutes } from 'date-fns'
import supabase from '../../lib/supabase'
import type { BusLocation } from '../../types'

// Fix Leaflet default icon
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

// Live buses are gold — they are the thing you are looking for on a muted
// greyscale map. Staleness drains toward platinum, then to a dim graphite.
function markerColor(timestamp: string): string {
  const mins = differenceInMinutes(new Date(), new Date(timestamp))
  if (mins < 5) return '#D4AF37'   // gold — reporting now
  if (mins < 15) return '#B5B5B1'  // platinum — going quiet
  return '#4F4F4C'                 // graphite — stale
}

function parseLoc(wkt: string): [number, number] {
  const m = wkt.match(/POINT\(([\d.-]+)\s+([\d.-]+)\)/)
  if (!m) return [9.9252, 78.1198]
  return [parseFloat(m[2]), parseFloat(m[1])] // lat, lng
}

function BusMarkers() {
  const map = useMap()
  const markers = useRef<Map<number, L.CircleMarker>>(new Map())

  const updateMarker = (loc: BusLocation) => {
    const latlng = parseLoc(loc.location)
    const color  = markerColor(loc.timestamp)
    const existing = markers.current.get(loc.bus_number)

    if (existing) {
      existing.setLatLng(latlng)
      existing.setStyle({ color, fillColor: color })
      existing.getPopup()?.setContent(popupHtml(loc))
    } else {
      const marker = L.circleMarker(latlng, {
        radius: 12, color, fillColor: color,
        fillOpacity: 0.85, weight: 2,
      }).bindPopup(popupHtml(loc)).addTo(map)
      markers.current.set(loc.bus_number, marker)
    }
  }

  useEffect(() => {
    // Fetch latest location per bus on mount
    supabase
      .from('bus_locations')
      .select('*')
      .order('timestamp', { ascending: false })
      .then(({ data }) => {
        const seen = new Set<number>()
        for (const loc of data ?? []) {
          if (!seen.has(loc.bus_number)) {
            seen.add(loc.bus_number)
            updateMarker(loc as BusLocation)
          }
        }
      })

    // Subscribe to new locations
    const channel = supabase
      .channel('bus-map-locations')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bus_locations' },
        (payload) => updateMarker(payload.new as BusLocation))
      .subscribe()

    return () => { channel.unsubscribe() }
  }, [map])

  return null
}

function popupHtml(loc: BusLocation): string {
  const mins = differenceInMinutes(new Date(), new Date(loc.timestamp))
  return `
    <div style="font-family:'Google Sans',Roboto,system-ui,sans-serif;font-size:12px;line-height:1.7;color:#E5E4E2">
      <div style="font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#6F6F6B">Coach</div>
      <div style="font-size:19px;font-weight:300;color:#D4AF37;font-family:'Roboto Mono',monospace">${loc.bus_number}</div>
      <div style="height:1px;background:linear-gradient(90deg,rgba(212,175,55,.5),transparent);margin:7px 0"></div>
      <div style="color:#94948F">Speed <span style="color:#E5E4E2">${loc.speed ? Math.round(loc.speed) + ' km/h' : '—'}</span></div>
      <div style="color:#94948F">Seen <span style="color:#E5E4E2">${mins < 1 ? 'just now' : mins + ' min ago'}</span></div>
    </div>`
}

export default function LiveBusMap() {
  return (
    <MapContainer
      center={[9.9252, 78.1198]}
      zoom={13}
      style={{ height: '450px', width: '100%', borderRadius: '8px' }}
      className="z-0"
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; OpenStreetMap contributors'
      />
      <BusMarkers />
    </MapContainer>
  )
}
