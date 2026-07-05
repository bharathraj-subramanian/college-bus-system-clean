import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Login from './pages/Login'
import Gate from './pages/Gate'
import AuthGuard from './context/AuthGuard'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ style: { background:'#1f2937', color:'#f9fafb', border:'1px solid #374151' } }}/>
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
