import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { Driver } from '../types'

export default function Drivers() {
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Driver | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', phone: '' })

  const load = async () => {
    setLoading(true)
    const { data } = await supabase.from('drivers').select('*').order('name')
    setDrivers(data as Driver[] ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const openAdd = () => { setEditing(null); setForm({ name: '', phone: '' }); setShowForm(true) }
  const openEdit = (d: Driver) => { setEditing(d); setForm({ name: d.name, phone: d.phone }); setShowForm(true) }

  const handleSave = async () => {
    if (!form.name.trim() || !form.phone.trim()) { toast.error('Name and phone are required'); return }
    if (editing) {
      const { error } = await supabase.from('drivers').update(form).eq('id', editing.id)
      if (error) { toast.error(error.message); return }
      toast.success('Driver updated')
    } else {
      const { error } = await supabase.from('drivers').insert(form)
      if (error) { toast.error(error.message); return }
      toast.success('Driver added')
    }
    setShowForm(false); load()
  }

  const handleDelete = async () => {
    if (!deletingId) return
    const { error } = await supabase.from('drivers').delete().eq('id', deletingId)
    if (error) { toast.error(error.message) } else { toast.success('Driver deleted') }
    setDeletingId(null); load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-100">Drivers</h1>
        <button onClick={openAdd} className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-900 font-medium px-4 py-2 rounded-lg text-sm transition-colors">
          <Plus size={16} /> Add Driver
        </button>
      </div>

      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-900/60">
            <tr>
              {['Name','Phone','Auth Linked','Created','Actions'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-400">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700">
            {loading ? Array.from({length:3}).map((_,i) => <SkeletonRow key={i} cols={5}/>) :
              drivers.map(d => (
                <tr key={d.id} className="hover:bg-slate-700/40 transition-colors">
                  <td className="px-4 py-3 text-slate-200 font-medium">{d.name}</td>
                  <td className="px-4 py-3 text-slate-300 font-mono text-xs">{d.phone}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${d.auth_id ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'}`}>
                      {d.auth_id ? 'Linked' : 'Pending login'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400 text-xs">{new Date(d.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(d)} className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-400/10 rounded transition-colors"><Pencil size={14}/></button>
                      <button onClick={() => setDeletingId(d.id)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Driver' : 'Add Driver'} onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            {[{label:'Full Name', key:'name', placeholder:'Murugan Selvam'},{label:'Phone (E.164)', key:'phone', placeholder:'+919876543210'}].map(({label,key,placeholder}) => (
              <div key={key}>
                <label className="block text-xs text-slate-400 mb-1">{label}</label>
                <input value={form[key as keyof typeof form]} onChange={e => setForm(f => ({...f,[key]:e.target.value}))}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100"
                  placeholder={placeholder}/>
              </div>
            ))}
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600">Cancel</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-900 font-medium">Save</button>
            </div>
          </div>
        </Modal>
      )}

      {deletingId && (
        <ConfirmDialog message="Delete this driver? Their bus assignment will be cleared." confirmLabel="Delete" danger
          onConfirm={handleDelete} onCancel={() => setDeletingId(null)}/>
      )}
    </div>
  )
}
