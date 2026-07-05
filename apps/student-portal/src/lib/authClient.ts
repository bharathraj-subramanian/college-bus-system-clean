import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL as string
const KEY  = import.meta.env.VITE_SUPABASE_ANON_KEY as string

/**
 * Returns a Supabase client that injects the student's custom JWT.
 * Called fresh each time so the latest token is always used.
 * Uses sessionStorage (clears on tab close) rather than localStorage.
 */
export function getAuthClient() {
  const token = sessionStorage.getItem('student_token') ?? ''
  return createClient(URL, KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth:   { persistSession: false },
  })
}

export function getStudentData(): { name: string; bus_number: number; stop_name: string } | null {
  try {
    const raw = sessionStorage.getItem('student_data')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function getRollNo(): string | null {
  try {
    const token = sessionStorage.getItem('student_token')
    if (!token) return null
    const payload = JSON.parse(atob(token.split('.')[1]))
    const exp = payload.exp as number
    if (exp && Date.now() / 1000 > exp) {
      sessionStorage.removeItem('student_token')
      sessionStorage.removeItem('student_data')
      return null
    }
    return payload.roll_no as string
  } catch {
    return null
  }
}

export function clearSession() {
  sessionStorage.removeItem('student_token')
  sessionStorage.removeItem('student_data')
}
