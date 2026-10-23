import { useEffect, useRef, useState } from 'react'
import { Plus, QrCode, Pencil, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { QRCodeSVG } from 'qrcode.react'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { Bus, Driver, Route } from '../types'

const BUSES = Array.from({ length: 25 }, (_, i) => 101 + i)

export default function Buses() {
  const [buses, setBuses]     = useState<Bus[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [routes, setRoutes]   = useState<Route[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm]   = useState(false)
  const [editing, setEditing]     = useState<Bus | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [qrBus, setQrBus]     = useState<number | null>(null)
  const qrRef = useRef<SVGSVGElement>(null)

  const [form, setForm] = useState({ bus_number: 101, driver_id: '', route_id: '', rfid_epc: '' })

  const load = async () => {
    setLoading(true)
    const [busRes, drvRes, rteRes] = await Promise.all([
      supabase.from('buses').select('*, driver:driver_id(id,name,phone), route:route_id(id,name)').order('bus_number'),
      supabase.from('drivers').select('*').order('name'),
      supabase.from('routes').select('*').order('name'),
    ])
    setBuses(busRes.data as Bus[] ?? [])
    setDrivers(drvRes.data as Driver[] ?? [])
    setRoutes(rteRes.data as Route[] ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const openAdd = () => { setEditing(null); setForm({ bus_number: 101, driver_id: '', route_id: '', rfid_epc: '' }); setShowForm(true) }
  const openEdit = (b: Bus) => { setEditing(b); setForm({ bus_number: b.bus_number, driver_id: b.driver_id ?? '', route_id: b.route_id ?? '', rfid_epc: b.rfid_epc ?? '' }); setShowForm(true) }

  const handleSave = async () => {
    const payload = { bus_number: form.bus_number, driver_id: form.driver_id || null, route_id: form.route_id || null, rfid_epc: form.rfid_epc || null }
    if (editing) {
      const { error } = await supabase.from('buses').update(payload).eq('bus_number', editing.bus_number)
      if (error) { toast.error(error.message); return }
      toast.success('Bus updated')
    } else {
      const { error } = await supabase.from('buses').insert(payload)
      if (error) { toast.error(error.message); return }
      toast.success('Bus added')
    }
    setShowForm(false); load()
  }

  const handleDelete = async () => {
    if (!deletingId) return
    const { error } = await supabase.from('buses').delete().eq('bus_number', deletingId)
    if (error) { toast.error(error.message) } else { toast.success('Bus deleted') }
    setDeletingId(null); load()
  }

  const downloadQR = () => {
    if (!qrRef.current) return
    const svg = qrRef.current
    const canvas = document.createElement('canvas')
    canvas.width = 256; canvas.height = 256
    const ctx = canvas.getContext('2d')!
    const data = new XMLSerializer().serializeToString(svg)
    const img = new Image()
    img.onload = () => { ctx.drawImage(img, 0, 0); const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = `bus_${qrBus}_qr.png`; a.click() }
    img.src = 'data:image/svg+xml;base64,' + btoa(data)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-platinum-100">Buses</h1>
        <button onClick={openAdd} className="flex items-center gap-2 bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium px-4 py-2 rounded-lg text-sm transition-colors">
          <Plus size={16} /> Add Bus
        </button>
      </div>

      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>
              {['Bus #','Driver','Route','RFID EPC','Last Exit','Actions'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:5}).map((_,i) => <SkeletonRow key={i} cols={6}/>) :
              buses.map(b => (
                <tr key={b.bus_number} className="hover:bg-ink-500/40 transition-colors">
                  <td className="px-4 py-3 font-mono text-gold-300 font-medium">{b.bus_number}</td>
                  <td className="px-4 py-3 text-platinum-200">{(b.driver as Driver)?.name ?? <span className="text-platinum-700 italic">Unassigned</span>}</td>
                  <td className="px-4 py-3 text-platinum-200">{(b.route as Route)?.name ?? <span className="text-platinum-700 italic">None</span>}</td>
                  <td className="px-4 py-3 font-mono text-xs text-platinum-500">{b.rfid_epc ?? '—'}</td>
                  <td className="px-4 py-3 text-platinum-500 text-xs">{b.last_exit ? new Date(b.last_exit).toLocaleString() : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setQrBus(b.bus_number)} className="p-1.5 text-platinum-500 hover:text-platinum-400 hover:bg-platinum-400/10 rounded transition-colors"><QrCode size={14}/></button>
                      <button onClick={() => openEdit(b)} className="p-1.5 text-platinum-500 hover:text-gold-300 hover:bg-gold-300/10 rounded transition-colors"><Pencil size={14}/></button>
                      <button onClick={() => setDeletingId(b.bus_number)} className="p-1.5 text-platinum-500 hover:text-garnet-400 hover:bg-garnet-400/10 rounded transition-colors"><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Bus' : 'Add Bus'} onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            {!editing && (
              <div>
                <label className="block text-xs text-platinum-500 mb-1">Bus Number</label>
                <select value={form.bus_number} onChange={e => setForm(f => ({...f, bus_number: +e.target.value}))}
                  className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                  {BUSES.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Driver</label>
              <select value={form.driver_id} onChange={e => setForm(f => ({...f, driver_id: e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                <option value="">— None —</option>
                {drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Route</label>
              <select value={form.route_id} onChange={e => setForm(f => ({...f, route_id: e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                <option value="">— None —</option>
                {routes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-platinum-500 mb-1">RFID EPC</label>
              <input value={form.rfid_epc} onChange={e => setForm(f => ({...f, rfid_epc: e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100 font-mono"
                placeholder="EPC hex string (uppercase)"/>
            </div>
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300 hover:bg-ink-400">Cancel</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm rounded-lg bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium">Save</button>
            </div>
          </div>
        </Modal>
      )}

      {deletingId !== null && (
        <ConfirmDialog
          message={`Delete Bus ${deletingId}? This cannot be undone.`}
          confirmLabel="Delete" danger
          onConfirm={handleDelete} onCancel={() => setDeletingId(null)}
        />
      )}

      {qrBus !== null && (
        <Modal title={`Bus ${qrBus} — QR Code`} onClose={() => setQrBus(null)}>
          <div className="flex flex-col items-center gap-4">
            <div className="bg-white p-4 rounded-xl">
              <QRCodeSVG ref={qrRef} value={String(qrBus)} size={220} level="M"/>
            </div>
            <p className="text-platinum-500 text-xs text-center">Drivers scan this QR code to confirm their bus assignment</p>
            <button onClick={downloadQR} className="px-4 py-2 bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium rounded-lg text-sm">
              Download PNG
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
