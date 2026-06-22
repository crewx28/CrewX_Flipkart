import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MapPin, Plus, Pencil, Trash2, X, Upload, User,
  ArrowLeft, Users, Search, CheckCircle
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const EMPTY_FORM = { name: '', email: '', age: '', policeId: '', photo: null }

function Avatar({ officer, size = 'md' }) {
  const dim = size === 'lg' ? 'w-16 h-16 text-lg' : 'w-10 h-10 text-sm'
  if (officer.photo) {
    return <img src={officer.photo} className={`${dim} rounded-full object-cover border-2 border-white shadow-sm`} alt="" />
  }
  const initials = officer.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  const colors = ['bg-blue-100 text-blue-700', 'bg-green-100 text-green-700', 'bg-purple-100 text-purple-700',
                  'bg-orange-100 text-orange-700', 'bg-rose-100 text-rose-700']
  const color = colors[officer.id % colors.length] || colors[0]
  return (
    <div className={`${dim} rounded-full ${color} flex items-center justify-center font-bold border-2 border-white shadow-sm`}>
      {initials}
    </div>
  )
}

function OfficerCard({ officer, onEdit, onDelete }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <Avatar officer={officer} />
        <div className="flex gap-1">
          <button onClick={() => onEdit(officer)}
            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
            <Pencil size={14} />
          </button>
          <button onClick={() => onDelete(officer.id)}
            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <h3 className="text-sm font-semibold text-gray-900 mb-0.5">{officer.name}</h3>
      <p className="text-xs text-gray-400 mb-3">{officer.email}</p>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-medium">
          ID: {officer.policeId}
        </span>
        {officer.age && (
          <span className="inline-flex items-center gap-1 text-[11px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">
            Age {officer.age}
          </span>
        )}
      </div>
    </div>
  )
}

function OfficerModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saved, setSaved] = useState(false)
  const fileRef = useRef()

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  function handlePhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => set('photo', ev.target.result)
    reader.readAsDataURL(file)
  }

  function validate() {
    const e = {}
    if (!form.name.trim())    e.name    = 'Name is required'
    if (!form.email.trim())   e.email   = 'Email is required'
    if (!form.policeId.trim()) e.policeId = 'Police ID is required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function handleSave() {
    if (!validate()) return
    onSave({ ...form, name: form.name.trim(), email: form.email.trim(), policeId: form.policeId.trim() })
    setSaved(true)
    setTimeout(onClose, 800)
  }

  const isEdit = !!initial?.id

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md z-10 overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">{isEdit ? 'Edit Officer' : 'Add Officer'}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Photo upload */}
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gray-100 border-2 border-dashed border-gray-200 flex items-center justify-center overflow-hidden">
              {form.photo
                ? <img src={form.photo} className="w-full h-full object-cover" alt="" />
                : <User size={24} className="text-gray-300" />}
            </div>
            <div>
              <button onClick={() => fileRef.current?.click()}
                className="flex items-center gap-2 text-xs text-blue-600 font-medium hover:text-blue-700 border border-blue-200 hover:border-blue-300 px-3 py-1.5 rounded-lg transition-colors">
                <Upload size={12} /> Upload photo
              </button>
              <p className="text-[10px] text-gray-400 mt-1">JPG, PNG — optional</p>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          </div>

          {/* Fields */}
          {[
            { key: 'name',     label: 'Full Name',    type: 'text',  placeholder: 'Officer Ramesh Kumar' },
            { key: 'email',    label: 'Email Address', type: 'email', placeholder: 'ramesh@police.ka.gov.in' },
            { key: 'policeId', label: 'Police ID',    type: 'text',  placeholder: 'KA1234' },
            { key: 'age',      label: 'Age',           type: 'number', placeholder: '35' },
          ].map(({ key, label, type, placeholder }) => (
            <div key={key}>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {label}{key !== 'age' ? ' *' : ''}
              </label>
              <input
                type={type}
                value={form[key] || ''}
                onChange={e => set(key, e.target.value)}
                placeholder={placeholder}
                className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${
                  errors[key] ? 'border-red-300 bg-red-50' : 'border-gray-200'
                }`}
              />
              {errors[key] && <p className="text-[11px] text-red-500 mt-0.5">{errors[key]}</p>}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100">
          <button onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 font-medium transition-colors">
            Cancel
          </button>
          <button onClick={handleSave}
            className="px-5 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors flex items-center gap-2">
            {saved ? <><CheckCircle size={14} /> Saved</> : (isEdit ? 'Save Changes' : 'Add Officer')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function AdminPanel() {
  const navigate = useNavigate()
  const { user, officers, logout, addOfficer, updateOfficer, deleteOfficer } = useAuth()

  const [search,    setSearch]    = useState('')
  const [modal,     setModal]     = useState(null) // null | 'add' | officer-object
  const [deleteId,  setDeleteId]  = useState(null)

  const filtered = officers.filter(o =>
    o.name.toLowerCase().includes(search.toLowerCase()) ||
    o.email.toLowerCase().includes(search.toLowerCase()) ||
    o.policeId.toLowerCase().includes(search.toLowerCase())
  )

  function handleSave(data) {
    if (data.id) {
      updateOfficer(data.id, data)
    } else {
      addOfficer(data)
    }
    setModal(null)
  }

  function confirmDelete(id) {
    setDeleteId(id)
  }

  function doDelete() {
    deleteOfficer(deleteId)
    setDeleteId(null)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <MapPin size={15} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900 leading-tight">VisMap</p>
              <p className="text-[11px] text-gray-400 leading-tight">Admin Panel</p>
            </div>
          </div>

          <div className="h-5 w-px bg-gray-200" />

          <button onClick={() => navigate('/dashboard')}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors font-medium">
            <ArrowLeft size={13} /> Back to Dashboard
          </button>

          <div className="flex-1" />

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center">
                <User size={12} className="text-blue-700" />
              </div>
              <span className="text-xs text-gray-600 font-medium hidden sm:block">{user?.name}</span>
            </div>
            <button onClick={() => { logout(); navigate('/login', { replace: true }) }}
              className="text-xs text-red-500 hover:text-red-700 font-medium px-2 py-1 hover:bg-red-50 rounded-lg transition-colors">
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Page title + stats */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Police Officer Management</h1>
            <p className="text-sm text-gray-500 mt-0.5">Manage officer profiles and access credentials</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg">
              <Users size={14} />
              <span className="text-sm font-medium">{officers.length} officer{officers.length !== 1 ? 's' : ''}</span>
            </div>
            <button onClick={() => setModal('add')}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
              <Plus size={15} /> Add Officer
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, email, or police ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
          />
        </div>

        {/* Grid */}
        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map(o => (
              <OfficerCard key={o.id} officer={o}
                onEdit={o => setModal(o)}
                onDelete={confirmDelete}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 py-20 text-center">
            <User size={36} className="text-gray-200 mx-auto mb-4" />
            <p className="text-sm font-medium text-gray-400">
              {officers.length === 0 ? 'No officers yet' : 'No results match your search'}
            </p>
            {officers.length === 0 && (
              <button onClick={() => setModal('add')}
                className="mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium">
                Add the first officer
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modal && (
        <OfficerModal
          initial={modal === 'add' ? null : modal}
          onSave={handleSave}
          onClose={() => setModal(null)}
        />
      )}

      {/* Delete confirmation */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDeleteId(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm z-10">
            <h3 className="text-base font-semibold text-gray-900 mb-2">Remove officer?</h3>
            <p className="text-sm text-gray-500 mb-6">This will permanently delete the officer profile and revoke their access.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteId(null)}
                className="px-4 py-2 text-sm text-gray-600 font-medium hover:text-gray-800 transition-colors">
                Cancel
              </button>
              <button onClick={doDelete}
                className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors">
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
