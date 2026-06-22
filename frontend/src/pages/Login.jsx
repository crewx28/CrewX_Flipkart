import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Radio, Eye, EyeOff, AlertCircle, Mail, Lock,
  LogIn, ArrowLeft, Info, ShieldCheck,
  TrendingUp, MapPin, Cpu,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const STATS = [
  { value: '298K',  label: 'Violations Analyzed', sub: 'Nov 2023 – Apr 2024'   },
  { value: '87',    label: 'Hotspot Zones',        sub: 'DBSCAN · 400 m radius' },
  { value: '92%',   label: 'AI Model Accuracy',    sub: 'R² = 0.92  MAE ≈ 3.6'  },
]

const FEATURES = [
  { icon: MapPin,      label: 'Parking Heatmap'     },
  { icon: TrendingUp,  label: 'Surge Prediction'    },
  { icon: ShieldCheck, label: 'Patrol Dispatch'     },
  { icon: Cpu,         label: 'Live V/C Monitor'    },
]

export default function Login() {
  const navigate = useNavigate()
  const { login } = useAuth()

  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [showPwd,  setShowPwd]  = useState(false)
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    await new Promise(r => setTimeout(r, 500))
    const result = login(email, password)
    setLoading(false)
    if (result.ok) {
      navigate(result.role === 'admin' ? '/admin' : '/dashboard', { replace: true })
    } else {
      setError(result.error)
    }
  }

  return (
    <div className="min-h-screen flex">

      {/* ── LEFT: Brand / Command Center Panel ───────────────── */}
      <div
        className="hidden lg:flex w-[58%] relative flex-col overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #060b18 0%, #0b1428 60%, #080e20 100%)' }}
      >
        {/* Background grid */}
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage:
            'linear-gradient(rgba(59,130,246,0.05) 1px, transparent 1px),' +
            'linear-gradient(90deg, rgba(59,130,246,0.05) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }} />

        {/* Ambient glow orbs */}
        <div className="absolute top-1/3 left-1/4 w-72 h-72 rounded-full blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.12) 0%, transparent 70%)' }} />
        <div className="absolute bottom-1/4 right-1/3 w-56 h-56 rounded-full blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.10) 0%, transparent 70%)' }} />

        {/* Content */}
        <div className="relative z-10 flex flex-col h-full px-14 py-10">

          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}>
              <Radio size={18} className="text-white" />
            </div>
            <div>
              <p className="text-white font-black text-base leading-none tracking-tight">VisMap</p>
              <p className="text-blue-400 text-[11px] leading-none mt-0.5 font-medium">Parking Intelligence</p>
            </div>
          </div>

          {/* Center content */}
          <div className="flex-1 flex flex-col justify-center max-w-sm">

            {/* Live status */}
            <div className="inline-flex items-center gap-2 mb-7 px-3 py-1.5 rounded-full border border-green-500/20 bg-green-500/5 self-start">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse shrink-0" />
              <span className="text-green-400 text-[11px] font-semibold tracking-widest uppercase">
                System Online · Bengaluru
              </span>
            </div>

            <h1 className="text-[2.6rem] font-black text-white leading-[1.1] mb-4 tracking-tight">
              Traffic<br />Enforcement<br />
              <span style={{ color: '#60a5fa' }}>Command Center</span>
            </h1>

            <p className="text-slate-400 text-sm leading-relaxed mb-10">
              AI-driven parking intelligence for detecting illegal parking hotspots
              and enabling targeted enforcement across Bengaluru's urban arterials.
            </p>

            {/* Real stats */}
            <div className="grid grid-cols-3 gap-3 mb-10">
              {STATS.map(s => (
                <div key={s.label}
                  className="rounded-xl p-3.5"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <p className="text-2xl font-black text-white">{s.value}</p>
                  <p className="text-[11px] text-slate-300 font-medium mt-0.5 leading-tight">{s.label}</p>
                  <p className="text-[10px] text-slate-500 mt-1 leading-tight">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Feature pills */}
            <div className="flex flex-wrap gap-2">
              {FEATURES.map(({ icon: Icon, label }) => (
                <div key={label}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium"
                  style={{ color: '#93c5fd', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.18)' }}>
                  <Icon size={11} />
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-6 border-t border-white/5">
            <p className="text-[11px] text-slate-600">Bengaluru Traffic Police · Flipkart Hackathon 2024</p>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-widest uppercase"
              style={{ color: '#64748b', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', padding: '4px 10px', borderRadius: 6 }}>
              <Lock size={9} />
              Restricted
            </div>
          </div>

        </div>
      </div>

      {/* ── RIGHT: Login Form ──────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center bg-white p-8">
        <div className="w-full max-w-[360px]">

          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <Radio size={15} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">VisMap</p>
              <p className="text-[11px] text-gray-400">Parking Intelligence</p>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-[1.65rem] font-black text-gray-900 tracking-tight">Sign in</h2>
            <p className="text-sm text-gray-500 mt-1.5">Access your enforcement dashboard</p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl p-3.5 mb-6">
              <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">{error}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Email */}
            <div>
              <label className="block text-[11px] font-bold text-gray-500 mb-2 tracking-widest uppercase">
                Email address
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="officer@bengalurupolice.gov.in"
                  required
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                  style={{ background: '#fafafa' }}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-[11px] font-bold text-gray-500 mb-2 tracking-widest uppercase">
                Password 
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-12 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
                  style={{ background: '#fafafa' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors p-1">
                  {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full text-white font-bold py-3.5 rounded-xl text-sm transition-all flex items-center justify-center gap-2.5 mt-2 disabled:opacity-70"
              style={{
                background: loading ? '#3b82f6' : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                boxShadow: '0 4px 20px rgba(37,99,235,0.30)',
              }}>
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Authenticating…
                </>
              ) : (
                <>
                  <LogIn size={15} />
                  Sign in to Dashboard
                </>
              )}
            </button>
          </form>

          {/* Back link */}
          <div className="mt-7 text-center">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-700 transition-colors">
              <ArrowLeft size={12} />
              Back to home
            </Link>
          </div>

        </div>
      </div>

    </div>
  )
}
