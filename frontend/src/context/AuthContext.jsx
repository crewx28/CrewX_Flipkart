import { createContext, useContext, useState } from 'react'

const AuthContext = createContext(null)

const DEFAULT_ADMIN = {
  id: 0,
  name: 'Admin',
  email: 'admin@vismap.in',
  role: 'admin',
  policeId: 'ADMIN001',
  age: null,
  photo: null,
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('vismap_user')) } catch { return null }
  })
  const [officers, setOfficers] = useState(() => {
    try { return JSON.parse(localStorage.getItem('vismap_officers')) || [] } catch { return [] }
  })

  function _saveOfficers(list) {
    setOfficers(list)
    localStorage.setItem('vismap_officers', JSON.stringify(list))
  }

  function login(email, password) {
    if (email.trim().toLowerCase() === DEFAULT_ADMIN.email && password === 'admin123') {
      localStorage.setItem('vismap_user', JSON.stringify(DEFAULT_ADMIN))
      setUser(DEFAULT_ADMIN)
      return { ok: true, role: 'admin' }
    }
    const o = officers.find(x => x.email.toLowerCase() === email.trim().toLowerCase())
    if (o && password === o.policeId) {
      localStorage.setItem('vismap_user', JSON.stringify(o))
      setUser(o)
      return { ok: true, role: 'officer' }
    }
    return { ok: false, error: 'Invalid credentials. Officers: use email + Police ID as password.' }
  }

  function logout() {
    setUser(null)
    localStorage.removeItem('vismap_user')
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
