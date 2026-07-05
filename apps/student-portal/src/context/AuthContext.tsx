import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { clearSession, getStudentData, getRollNo } from '../lib/authClient'

interface StudentData { name: string; bus_number: number; stop_name: string }
interface AuthCtx { student: StudentData | null; rollNo: string | null; logout: () => void }

const AuthContext = createContext<AuthCtx>({ student: null, rollNo: null, logout: () => {} })
export const useAuth = () => useContext(AuthContext)

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [student, setStudent] = useState<StudentData | null>(null)
  const [rollNo,  setRollNo]  = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const rn  = getRollNo()   // also validates JWT expiry
    const stu = getStudentData()
    if (rn && stu) { setRollNo(rn); setStudent(stu) }
    else           { setRollNo(null); setStudent(null) }
  }, [])

  const logout = () => {
    clearSession()
    setStudent(null); setRollNo(null)
    navigate('/login')
  }

  return <AuthContext.Provider value={{ student, rollNo, logout }}>{children}</AuthContext.Provider>
}
