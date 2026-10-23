import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Login from './pages/Login'
import Gate from './pages/Gate'
import AuthGuard from './context/AuthGuard'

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
            borderRadius: '12px',
            fontFamily: "'Google Sans', Roboto, system-ui, sans-serif",
            boxShadow: '0 2px 4px rgba(0,0,0,.4), 0 24px 56px -12px rgba(0,0,0,.7)',
          },
          success: { iconTheme: { primary: '#D4AF37', secondary: '#08080A' } },
          error:   { iconTheme: { primary: '#C4726B', secondary: '#08080A' } },
        }}
      />
      <Routes>
        <Route path="/login" element={<Login/>}/>
        <Route element={<AuthGuard/>}>
          <Route path="/" element={<Gate/>}/>
        </Route>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </BrowserRouter>
  )
}
