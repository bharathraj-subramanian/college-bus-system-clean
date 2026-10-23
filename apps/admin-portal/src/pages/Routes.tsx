import { useEffect, useState, useRef } from 'react'
import { Plus, Pencil, Trash2, GripVertical, Map } from 'lucide-react'
import toast from 'react-hot-toast'
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { Route, Stop } from '../types'

delete (L.Icon.Default.prototype as unknown as Record<string,unknown>)._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl:'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

function FitBounds({ positions }: { positions: [number,number][] }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length > 1) map.fitBounds(positions, { padding: [20,20] })
  }, [positions, map])
  return null
}

export default function Routes() {
  const [routes, setRoutes] = useState<Route[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Route | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [stops, setStops] = useState<Stop[]>([])
  const dragIndex = useRef<number | null>(null)

  const load = async () => {
    setLoading(true)
    const { data } = await supabase.from('routes').select('*').order('name')
    setRoutes(data as Route[] ?? [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const openAdd = () => { setEditing(null); setName(''); setStops([]); setShowForm(true) }
  const openEdit = (r: Route) => { setEditing(r); setName(r.name); setStops([...r.stops]); setShowForm(true) }

  const addStop = () => setStops(s => [...s, { name:'', lat:9.9252, lng:78.1198, order: s.length+1 }])
  const removeStop = (i: number) => setStops(s => s.filter((_,idx) => idx !== i).map((s,idx) => ({...s, order:idx+1})))
  const updateStop = (i: number, field: keyof Stop, value: string | number) =>
    setStops(s => s.map((st,idx) => idx===i ? {...st,[field]:field==='name'?value:parseFloat(value as string)||0} : st))

  const handleDragOver = (e: React.DragEvent, i: number) => {
    e.preventDefault()
    if (dragIndex.current === null || dragIndex.current === i) return
    setStops(s => {
      const arr = [...s]
      const [dragged] = arr.splice(dragIndex.current!, 1)
      arr.splice(i, 0, dragged)
      dragIndex.current = i
      return arr.map((st, idx) => ({...st, order: idx+1}))
    })
  }

  const handleSave = async () => {
    if (!name.trim()) { toast.error('Route name required'); return }
    const payload = { name, stops }
    if (editing) {
      const { error } = await supabase.from('routes').update(payload).eq('id', editing.id)
      if (error) { toast.error(error.message); return }
      toast.success('Route updated')
    } else {
      const { error } = await supabase.from('routes').insert(payload)
      if (error) { toast.error(error.message); return }
      toast.success('Route created')
    }
    setShowForm(false); load()
  }

  const validPositions: [number,number][] = stops
    .filter(s => s.lat && s.lng)
    .map(s => [s.lat, s.lng])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-platinum-100">Routes</h1>
        <button onClick={openAdd} className="flex items-center gap-2 bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium px-4 py-2 rounded-lg text-sm transition-colors">
          <Plus size={16}/> Add Route
        </button>
      </div>

      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>{['Name','Stops','Actions'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:3}).map((_,i) => <SkeletonRow key={i} cols={3}/>) :
              routes.map(r => (
                <tr key={r.id} className="hover:bg-ink-500/40">
                  <td className="px-4 py-3 text-platinum-200 font-medium">{r.name}</td>
                  <td className="px-4 py-3 text-platinum-500">{r.stops.length} stops</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(r)} className="p-1.5 text-platinum-500 hover:text-gold-300 hover:bg-gold-300/10 rounded"><Pencil size={14}/></button>
                      <button onClick={() => setDeletingId(r.id)} className="p-1.5 text-platinum-500 hover:text-garnet-400 hover:bg-garnet-400/10 rounded"><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Route' : 'New Route'} onClose={() => setShowForm(false)} wide>
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Route Name</label>
              <input value={name} onChange={e => setName(e.target.value)}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100" placeholder="City Express"/>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-platinum-300">Stops (drag to reorder)</span>
              <button onClick={addStop} className="text-xs text-gold-300 hover:text-gold-200 flex items-center gap-1"><Plus size={12}/>Add Stop</button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {stops.map((stop, i) => (
                <div key={i} draggable onDragStart={() => { dragIndex.current = i }} onDragOver={e => handleDragOver(e, i)}
                  className="flex items-center gap-2 bg-ink-800 rounded-lg p-2">
                  <GripVertical size={14} className="text-platinum-700 cursor-grab flex-shrink-0"/>
                  <input value={stop.name} onChange={e => updateStop(i,'name',e.target.value)}
                    placeholder="Stop name" className="flex-1 bg-transparent text-sm text-platinum-200 outline-none border-b border-ink-500 pb-0.5"/>
                  <input type="number" value={stop.lat} onChange={e => updateStop(i,'lat',e.target.value)}
                    placeholder="Lat" className="w-24 bg-transparent text-xs text-platinum-500 outline-none font-mono border-b border-ink-500 pb-0.5"/>
                  <input type="number" value={stop.lng} onChange={e => updateStop(i,'lng',e.target.value)}
                    placeholder="Lng" className="w-24 bg-transparent text-xs text-platinum-500 outline-none font-mono border-b border-ink-500 pb-0.5"/>
                  <button onClick={() => removeStop(i)} className="text-platinum-700 hover:text-garnet-400"><Trash2 size={12}/></button>
                </div>
              ))}
              {stops.length === 0 && <p className="text-platinum-700 text-xs text-center py-4">No stops added yet</p>}
            </div>
            {validPositions.length > 0 && (
              <div>
                <label className="block text-xs text-platinum-500 mb-1 flex items-center gap-1"><Map size={12}/>Route Preview</label>
                <MapContainer center={validPositions[0]} zoom={13} style={{ height:'200px', borderRadius:'8px' }}>
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
                  <FitBounds positions={validPositions}/>
                  <Polyline positions={validPositions} color="#f59e0b" weight={3}/>
                  {validPositions.map((pos, i) => (
                    <CircleMarker key={i} center={pos} radius={6} color="#f59e0b" fillColor="#f59e0b" fillOpacity={1}>
                      <Popup>{stops[i]?.name || `Stop ${i+1}`}</Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              </div>
            )}
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300">Cancel</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm rounded-lg bg-gold-400 text-ink-800 font-medium">Save Route</button>
            </div>
          </div>
        </Modal>
      )}

      {deletingId && (
        <ConfirmDialog message="Delete this route? Buses using it will lose their route assignment."
          confirmLabel="Delete" danger onConfirm={async () => {
            await supabase.from('routes').delete().eq('id', deletingId)
            toast.success('Route deleted'); setDeletingId(null); load()
          }} onCancel={() => setDeletingId(null)}/>
      )}
    </div>
  )
}
