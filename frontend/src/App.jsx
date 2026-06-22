import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import Landing    from './pages/Landing'
import Login      from './pages/Login'
import AdminPanel from './pages/AdminPanel'
import Dashboard  from './Dashboard'

function RequireAuth({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireAdmin({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return children
}

function GuestOnly({ children }) {
  const { user } = useAuth()
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/"          element={<Landing />} />
      <Route path="/login"     element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/dashboard/*" element={<RequireAuth><Dashboard /></RequireAuth>} />
      <Route path="/admin"     element={<RequireAdmin><AdminPanel /></RequireAdmin>} />
      {/* Legacy redirects for any bookmarked sub-paths */}
      <Route path="/live"        element={<Navigate to="/dashboard/live"        replace />} />
      <Route path="/enforcement" element={<Navigate to="/dashboard/enforcement" replace />} />
      <Route path="/analytics"   element={<Navigate to="/dashboard/analytics"   replace />} />
      <Route path="*"            element={<Navigate to="/"                      replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  )
}
