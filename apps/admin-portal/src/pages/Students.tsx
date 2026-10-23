import { useEffect, useRef, useState } from 'react'
import { Plus, Pencil, Trash2, Upload, Search } from 'lucide-react'
import Papa from 'papaparse'
import toast from 'react-hot-toast'
import supabase from '../lib/supabase'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import SkeletonRow from '../components/ui/SkeletonRow'
import type { Student, Bus } from '../types'

const EMPTY_FORM = { roll_no:'', name:'', telegram_chat_id:'', telegram_username:'', bus_number:'', stop_name:'', phone:'' }

export default function Students() {
  const [students, setStudents] = useState<Student[]>([])
  const [buses, setBuses]       = useState<Bus[]>([])
  const [loading, setLoading]   = useState(true)
  const [search, setSearch]     = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing]   = useState<Student | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm]         = useState({ ...EMPTY_FORM })
  const [csvRows, setCsvRows]   = useState<Record<string,string>[] | null>(null)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    setLoading(true)
    const [stuRes, busRes] = await Promise.all([
      supabase.from('students').select('*').order('roll_no'),
      supabase.from('buses').select('bus_number').order('bus_number'),
    ])
    setStudents(stuRes.data as Student[] ?? [])
    setBuses(busRes.data as Bus[] ?? [])
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const filtered = students.filter(s =>
    s.roll_no.includes(search) || s.name.toLowerCase().includes(search.toLowerCase())
  )

  const openAdd = () => { setEditing(null); setForm({...EMPTY_FORM}); setShowForm(true) }
  const openEdit = (s: Student) => {
    setEditing(s)
    setForm({ roll_no:s.roll_no, name:s.name, telegram_chat_id:s.telegram_chat_id,
      telegram_username:s.telegram_username??'', bus_number:String(s.bus_number??''),
      stop_name:s.stop_name, phone:s.phone??'' })
    setShowForm(true)
  }

  const handleSave = async () => {
    const payload = { ...form, bus_number: form.bus_number ? +form.bus_number : null,
      telegram_username: form.telegram_username || null, phone: form.phone || null }
    if (editing) {
      const { error } = await supabase.from('students').update(payload).eq('roll_no', editing.roll_no)
      if (error) { toast.error(error.message); return }
      toast.success('Student updated')
    } else {
      const { error } = await supabase.from('students').insert(payload)
      if (error) { toast.error(error.message); return }
      toast.success('Student added')
    }
    setShowForm(false); load()
  }

  const handleCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: (result) => {
        const required = ['roll_no','name','telegram_chat_id','bus_number','stop_name']
        const missing = required.filter(k => !result.meta.fields?.includes(k))
        if (missing.length) { toast.error(`CSV missing columns: ${missing.join(', ')}`); return }
        setCsvRows(result.data as Record<string,string>[])
      }
    })
    e.target.value = ''
  }

  const confirmImport = async () => {
    if (!csvRows) return
    setImporting(true)
    const rows = csvRows.map(r => ({
      roll_no: r.roll_no, name: r.name, telegram_chat_id: r.telegram_chat_id,
      telegram_username: r.telegram_username || null, bus_number: r.bus_number ? +r.bus_number : null,
      stop_name: r.stop_name, phone: r.phone || null,
    }))
    const CHUNK = 50
    let success = 0
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await supabase.from('students').upsert(rows.slice(i, i+CHUNK))
      if (error) { toast.error(`Chunk ${i/CHUNK+1} failed: ${error.message}`) }
      else success += Math.min(CHUNK, rows.length - i)
    }
    toast.success(`Imported ${success} of ${rows.length} students`)
    setImporting(false); setCsvRows(null); load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-platinum-100">Students</h1>
        <div className="flex gap-2">
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 border border-ink-400 text-platinum-300 hover:border-platinum-500 px-4 py-2 rounded-lg text-sm transition-colors">
            <Upload size={14}/> Import CSV
          </button>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSV}/>
          <button onClick={openAdd} className="flex items-center gap-2 bg-gold-400 hover:bg-gold-300 text-ink-800 font-medium px-4 py-2 rounded-lg text-sm">
            <Plus size={16}/> Add Student
          </button>
        </div>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-platinum-500"/>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by roll no or name…"
          className="w-full bg-ink-700 border border-ink-500 rounded-lg pl-9 pr-4 py-2 text-sm text-platinum-200 outline-none focus:border-gold-400"/>
      </div>

      <div className="bg-ink-700 rounded-xl border border-ink-500 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-800/60">
            <tr>{['Roll No','Name','Bus','Stop','Telegram','Phone','Actions'].map(h =>
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-platinum-500">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink-500">
            {loading ? Array.from({length:5}).map((_,i) => <SkeletonRow key={i} cols={7}/>) :
              filtered.map(s => (
                <tr key={s.roll_no} className="hover:bg-ink-500/40">
                  <td className="px-4 py-3 font-mono text-gold-300 text-xs">{s.roll_no}</td>
                  <td className="px-4 py-3 text-platinum-200">{s.name}</td>
                  <td className="px-4 py-3 text-platinum-300">{s.bus_number ?? '—'}</td>
                  <td className="px-4 py-3 text-platinum-300 text-xs">{s.stop_name}</td>
                  <td className="px-4 py-3 text-platinum-500 text-xs font-mono">{s.telegram_username || s.telegram_chat_id}</td>
                  <td className="px-4 py-3 text-platinum-500 text-xs">{s.phone ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(s)} className="p-1.5 text-platinum-500 hover:text-gold-300 hover:bg-gold-300/10 rounded"><Pencil size={14}/></button>
                      <button onClick={() => setDeletingId(s.roll_no)} className="p-1.5 text-platinum-500 hover:text-garnet-400 hover:bg-garnet-400/10 rounded"><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Student' : 'Add Student'} onClose={() => setShowForm(false)}>
          <div className="space-y-3">
            {[{l:'Roll No',k:'roll_no',p:'2021CS001',disabled:!!editing},
              {l:'Full Name',k:'name',p:'Student Name'},
              {l:'Telegram Chat ID (numeric)',k:'telegram_chat_id',p:'123456789'},
              {l:'Telegram Username (optional)',k:'telegram_username',p:'@username'},
              {l:'Stop Name',k:'stop_name',p:'Anna Nagar'},
              {l:'Phone (optional)',k:'phone',p:'+919800000001'},
            ].map(({l,k,p,disabled}) => (
              <div key={k}>
                <label className="block text-xs text-platinum-500 mb-1">{l}</label>
                <input value={form[k as keyof typeof form]} onChange={e => setForm(f => ({...f,[k]:e.target.value}))}
                  disabled={disabled} placeholder={p}
                  className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100 disabled:opacity-50"/>
              </div>
            ))}
            <div>
              <label className="block text-xs text-platinum-500 mb-1">Bus Number</label>
              <select value={form.bus_number} onChange={e => setForm(f => ({...f, bus_number: e.target.value}))}
                className="w-full bg-ink-800 border border-ink-400 rounded-lg px-3 py-2 text-sm text-platinum-100">
                <option value="">— None —</option>
                {buses.map(b => <option key={b.bus_number} value={b.bus_number}>{b.bus_number}</option>)}
              </select>
            </div>
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300">Cancel</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm rounded-lg bg-gold-400 text-ink-800 font-medium">Save</button>
            </div>
          </div>
        </Modal>
      )}

      {csvRows && (
        <Modal title={`Import ${csvRows.length} Students`} onClose={() => setCsvRows(null)} wide>
          <div className="space-y-4">
            <p className="text-platinum-500 text-sm">Preview (first 5 rows):</p>
            <div className="overflow-x-auto">
              <table className="text-xs w-full">
                <thead><tr className="border-b border-ink-500">
                  {['roll_no','name','telegram_chat_id','bus_number','stop_name'].map(h =>
                    <th key={h} className="pb-2 pr-4 text-left text-platinum-500">{h}</th>)}
                </tr></thead>
                <tbody>{csvRows.slice(0,5).map((r,i) => <tr key={i}>
                  {['roll_no','name','telegram_chat_id','bus_number','stop_name'].map(k =>
                    <td key={k} className="py-1 pr-4 text-platinum-300">{r[k]||'—'}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setCsvRows(null)} className="px-4 py-2 text-sm rounded-lg bg-ink-500 text-platinum-300">Cancel</button>
              <button onClick={confirmImport} disabled={importing} className="px-4 py-2 text-sm rounded-lg bg-gold-400 text-ink-800 font-medium disabled:opacity-50">
                {importing ? 'Importing…' : `Import All ${csvRows.length}`}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {deletingId && (
        <ConfirmDialog message={`Delete student ${deletingId}?`} confirmLabel="Delete" danger
          onConfirm={async () => {
            await supabase.from('students').delete().eq('roll_no', deletingId)
            toast.success('Student deleted'); setDeletingId(null); load()
          }} onCancel={() => setDeletingId(null)}/>
      )}
    </div>
  )
}
