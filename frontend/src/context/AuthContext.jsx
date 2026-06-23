import { createContext, useContext, useEffect, useState } from 'react'

const AuthContext   = createContext(null)
const SESSION_KEY   = 'vismap_session'
const OFFICERS_KEY  = 'vismap_officers'
const SESSION_MS    = 30 * 60 * 1000   // 30 minutes

const DEFAULT_ADMIN = {
  id: 0,
  name: 'Admin',
  email: 'admin@vismap.in',
  role: 'admin',
  policeId: 'ADMIN001',
  age: null,
  photo: null,
}

/* Read session from localStorage, return user only if not expired */
function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const { user, expiresAt } = JSON.parse(raw)
    if (!user || !expiresAt || Date.now() > expiresAt) {
      localStorage.removeItem(SESSION_KEY)
      return null
    }
    return user
  } catch {
    localStorage.removeItem(SESSION_KEY)
    return null
  }
}

/* Write a fresh 30-min session */
function writeSession(user) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({
    user,
    expiresAt: Date.now() + SESSION_MS,
  }))
}

/* Clear session */
function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readSession())
  const [officers, setOfficers] = useState(() => {
    try { return JSON.parse(localStorage.getItem(OFFICERS_KEY)) || [] } catch { return [] }
  })

  /* Auto-logout when session expires */
  useEffect(() => {
    if (!user) return
    const id = setInterval(() => {
      if (!readSession()) {
        setUser(null)
      }
    }, 60_000)   // check every 60 s
    return () => clearInterval(id)
  }, [user])

  function _saveOfficers(list) {
    setOfficers(list)
    localStorage.setItem(OFFICERS_KEY, JSON.stringify(list))
  }

  function login(email, password) {
    if (email.trim().toLowerCase() === DEFAULT_ADMIN.email && password === 'admin123') {
      writeSession(DEFAULT_ADMIN)
      setUser(DEFAULT_ADMIN)
      return { ok: true, role: 'admin' }
    }
    const o = officers.find(x => x.email.toLowerCase() === email.trim().toLowerCase())
    if (o && password === o.policeId) {
      writeSession(o)
      setUser(o)
      return { ok: true, role: 'officer' }
    }
    return { ok: false, error: 'Invalid credentials. Please contact your administrator.' }
  }

  function logout() {
    clearSession()
    setUser(null)
  }

  function addOfficer(data) {
    const o = { ...data, id: Date.now(), role: 'officer' }
    _saveOfficers([...officers, o])
    return o
  }

  function updateOfficer(id, data) {
    _saveOfficers(officers.map(o => o.id === id ? { ...o, ...data } : o))
  }

  function deleteOfficer(id) {
    _saveOfficers(officers.filter(o => o.id !== id))
  }

  return (
    <AuthContext.Provider value={{ user, officers, login, logout, addOfficer, updateOfficer, deleteOfficer }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
