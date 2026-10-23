import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import AuthGuard from './components/layout/AuthGuard'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Buses from './pages/Buses'
import Drivers from './pages/Drivers'
import RoutesPage from './pages/Routes'
import Students from './pages/Students'
import Schedules from './pages/Schedules'
import Logs from './pages/Logs'
import Penalties from './pages/Penalties'
import Settings from './pages/Settings'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#131317',
            color: '#E5E4E2',
            border: '1px solid #2F2F37',
            borderRadius: '10px',
            fontSize: '13px',
            fontFamily: "'Google Sans', Roboto, system-ui, sans-serif",
            boxShadow: '0 2px 4px rgba(0,0,0,.4), 0 24px 56px -12px rgba(0,0,0,.7)',
          },
          success: { iconTheme: { primary: '#D4AF37', secondary: '#08080A' } },
          error:   { iconTheme: { primary: '#C4726B', secondary: '#08080A' } },
        }}
      />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<AuthGuard />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/buses" element={<Buses />} />
          <Route path="/drivers" element={<Drivers />} />
          <Route path="/routes" element={<RoutesPage />} />
          <Route path="/students" element={<Students />} />
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/penalties" element={<Penalties />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
