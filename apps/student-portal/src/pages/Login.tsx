import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'

type Step = 'roll_no' | 'otp' | 'loading'

export default function Login() {
  const [step,    setStep]    = useState<Step>('roll_no')
  const [rollNo,  setRollNo]  = useState('')
  const [digits,  setDigits]  = useState(['','','','','',''])
  const [cooldown,setCooldown]= useState(0)
  const inputRefs = useRef<(HTMLInputElement|null)[]>([])
  const navigate  = useNavigate()
  const BASE      = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/telegram-auth'

  // Cooldown countdown
  useEffect(() => {
    if (cooldown <= 0) return
    const id = setInterval(() => setCooldown(c => c - 1), 1000)
    return () => clearInterval(id)
  }, [cooldown])

  const sendOTP = async () => {
    if (!rollNo.trim()) { toast.error('Enter your roll number'); return }
    setStep('loading')
    try {
      const res  = await fetch(`${BASE}/send`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ roll_no: rollNo.trim() }) })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 429) { toast.error(`Wait ${data.retry_after_seconds}s before resending`); setCooldown(data.retry_after_seconds ?? 60) }
        else toast.error(data.error ?? 'Failed to send OTP')
        setStep('roll_no'); return
      }
      toast.success('OTP sent to your Telegram!')
      setCooldown(60)
      setStep('otp')
      setTimeout(() => inputRefs.current[0]?.focus(), 100)
    } catch {
      toast.error('Network error'); setStep('roll_no')
    }
  }

  const handleDigitChange = (i: number, val: string) => {
    const d = val.replace(/\D/g, '').slice(-1)
    const next = [...digits]; next[i] = d
    setDigits(next)
    if (d && i < 5) inputRefs.current[i+1]?.focus()
  }

  const handleDigitKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      inputRefs.current[i-1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const text = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6)
    const next = [...digits]
    for (let i=0; i<6; i++) next[i] = text[i] ?? ''
    setDigits(next)
    inputRefs.current[Math.min(text.length, 5)]?.focus()
  }

  const verifyOTP = async () => {
    const code = digits.join('')
    if (code.length < 6) { toast.error('Enter all 6 digits'); return }
    setStep('loading')
    try {
      const res  = await fetch(`${BASE}/verify`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ roll_no: rollNo.trim(), code }) })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? 'Verification failed')
        if (res.status === 429) { setDigits(['','','','','','']); setStep('roll_no') }
        else { setDigits(['','','','','','']); setStep('otp'); setTimeout(() => inputRefs.current[0]?.focus(), 100) }
        return
      }
      sessionStorage.setItem('student_token', data.token)
      sessionStorage.setItem('student_data',  JSON.stringify(data.student))
      toast.success(`Welcome, ${data.student.name}!`)
      navigate('/')
    } catch {
      toast.error('Network error'); setStep('otp')
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-6xl mb-3">🚌</div>
          <h1 className="text-2xl font-bold text-slate-800">Bus Tracker</h1>
          <p className="text-slate-500 text-sm mt-1">Sign in to track your bus</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg border border-slate-100 p-6 space-y-5">
          {/* Roll number */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Roll Number</label>
            <input
              value={rollNo} onChange={e => setRollNo(e.target.value)}
              disabled={step === 'otp' || step === 'loading'}
              onKeyDown={e => e.key === 'Enter' && step === 'roll_no' && sendOTP()}
              className="w-full border border-slate-200 rounded-xl px-4 py-3 text-base outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50 disabled:text-slate-400 transition-all"
              placeholder="e.g. 42589"
            />
          </div>

          {/* OTP digits */}
          {step === 'otp' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Enter OTP from Telegram</label>
              <div className="flex gap-2 justify-between" onPaste={handlePaste}>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={el => { inputRefs.current[i] = el }}
                    value={d}
                    onChange={e => handleDigitChange(i, e.target.value)}
                    onKeyDown={e => handleDigitKey(i, e)}
                    maxLength={1}
                    inputMode="numeric"
                    className="w-11 h-14 text-center text-xl font-bold border-2 border-slate-200 rounded-xl outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 transition-all"
                  />
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-2 text-center">Check your Telegram for the 6-digit code</p>
            </div>
          )}

          {/* Actions */}
          {step === 'roll_no' && (
            <button onClick={sendOTP}
              className="w-full bg-sky-500 hover:bg-sky-400 text-white font-semibold py-3 rounded-xl transition-colors">
              Send OTP via Telegram
            </button>
          )}

          {step === 'loading' && (
            <div className="flex justify-center py-2">
              <div className="w-7 h-7 border-2 border-slate-200 border-t-sky-500 rounded-full animate-spin"/>
            </div>
          )}

          {step === 'otp' && (
            <div className="space-y-2">
              <button onClick={verifyOTP}
                className="w-full bg-sky-500 hover:bg-sky-400 text-white font-semibold py-3 rounded-xl transition-colors">
                Verify OTP
              </button>
              <button
                onClick={() => { setDigits(['','','','','','']); sendOTP() }}
                disabled={cooldown > 0}
                className="w-full text-sm text-slate-500 hover:text-sky-500 disabled:text-slate-300 transition-colors py-1"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
