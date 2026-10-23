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
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-9">
          <div className="inline-flex items-center justify-center w-[68px] h-[68px] rounded-full border border-gold-400/70 bg-white mb-6 relative shadow-ivory">
            <div className="absolute inset-[3px] rounded-full border border-platinum-200" />
            <span className="text-2xl relative">🚌</span>
          </div>

          <h1 className="font-display text-[26px] font-normal tracking-tight text-ink-900 leading-none">
            Bus Tracker
          </h1>

          <div className="flex items-center justify-center gap-3 mt-4">
            <span className="h-px w-9 bg-gold-line" />
            <span className="luxe-eyebrow">Student Access</span>
            <span className="h-px w-9 bg-gold-line" />
          </div>
        </div>

        <div className="luxe-card p-7 space-y-5">
          {/* Roll number */}
          <div>
            <label className="luxe-eyebrow block mb-2">Roll Number</label>
            <input
              value={rollNo} onChange={e => setRollNo(e.target.value)}
              disabled={step === 'otp' || step === 'loading'}
              onKeyDown={e => e.key === 'Enter' && step === 'roll_no' && sendOTP()}
              className="luxe-input text-base disabled:bg-platinum-100 disabled:text-platinum-500"
              placeholder="e.g. 42589"
            />
          </div>

          {/* OTP digits */}
          {step === 'otp' && (
            <div>
              <label className="luxe-eyebrow block mb-2.5">Enter OTP from Telegram</label>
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
                    className="w-11 h-14 text-center text-xl font-mono font-medium text-ink-900 bg-white border border-platinum-300 rounded-xl outline-none focus:border-gold-400 focus:ring-2 focus:ring-gold-200 transition-all"
                  />
                ))}
              </div>
              <p className="text-xs text-platinum-600 mt-2.5 text-center">Check your Telegram for the 6-digit code</p>
            </div>
          )}

          {/* Actions */}
          {step === 'roll_no' && (
            <button onClick={sendOTP} className="luxe-btn-gold w-full py-3.5 tracking-wide">
              Send OTP via Telegram
            </button>
          )}

          {step === 'loading' && (
            <div className="flex justify-center py-2">
              <div className="w-7 h-7 border border-platinum-300 border-t-gold-400 rounded-full animate-spin"/>
            </div>
          )}

          {step === 'otp' && (
            <div className="space-y-2">
              <button onClick={verifyOTP} className="luxe-btn-gold w-full py-3.5 tracking-wide">
                Verify OTP
              </button>
              <button
                onClick={() => { setDigits(['','','','','','']); sendOTP() }}
                disabled={cooldown > 0}
                className="w-full text-sm text-platinum-600 hover:text-gold-500 disabled:text-platinum-400 transition-colors py-1.5"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-platinum-600 mt-8 tracking-wide">
          College Bus Automation &amp; Live Tracking
        </p>
      </div>
    </div>
  )
}
