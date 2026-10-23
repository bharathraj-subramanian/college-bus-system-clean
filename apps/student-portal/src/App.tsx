import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import AuthProvider, { useAuth } from './context/AuthContext'
import Login   from './pages/Login'
import Home    from './pages/Home'
import Profile from './pages/Profile'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { rollNo } = useAuth()
  if (!rollNo) return <Navigate to="/login" replace/>
  return <>{children}</>
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: '#08080A',
            color: '#E5E4E2',
            borderRadius: '12px',
            fontSize: '14px',
            fontFamily: "'Google Sans', Roboto, system-ui, sans-serif",
            boxShadow: '0 10px 30px -12px rgba(19,19,23,.45)',
          },
          success: { iconTheme: { primary: '#D4AF37', secondary: '#08080A' } },
          error:   { iconTheme: { primary: '#C4726B', secondary: '#08080A' } },
        }}
      />
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login/>}/>
          <Route path="/" element={<ProtectedRoute><Home/></ProtectedRoute>}/>
          <Route path="/profile" element={<ProtectedRoute><Profile/></ProtectedRoute>}/>
          <Route path="*" element={<Navigate to="/" replace/>}/>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
