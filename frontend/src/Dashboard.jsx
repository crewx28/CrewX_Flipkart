import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  Radio, Shield, BarChart3, Wifi, Map,
  ChevronDown, Settings, Sun, Moon, LogOut,
  LayoutGrid, AlertTriangle, Car, TrendingUp,
} from 'lucide-react'
const CommandView = lazy(() => import('./pages/CommandView'))
const Enforcement = lazy(() => import('./pages/Enforcement'))
const Analytics   = lazy(() => import('./pages/Analytics'))
const LiveTraffic = lazy(() => import('./pages/LiveTraffic'))
import { api, formatCurrency, formatNumber } from './api'
import { useAuth }  from './context/AuthContext'
import { useTheme } from './context/ThemeContext'

/* ── Constants ────────────────────────────────────────────────── */
const NAV = [
  { to: '/dashboard',             icon: Map,      label: 'Command',      exact: true,  badge: null },
  { to: '/dashboard/live',        icon: Wifi,     label: 'Live Traffic', exact: false, badge: 'LIVE' },
  { to: '/dashboard/enforcement', icon: Shield,   label: 'Enforcement',  exact: false, badge: null },
  { to: '/dashboard/analytics',   icon: BarChart3, label: 'Analytics',  exact: false, badge: null },
]

/* ── Live IST clock ───────────────────────────────────────────── */
function LiveClock() {
  const [t, setT] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const hhmm = t.toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, timeZone: 'Asia/Kolkata',
  })
  return (
    <div className="text-right hidden md:block">
      <p className="text-white/80 text-sm font-mono font-semibold tabular-nums leading-none">{hhmm}</p>
      <p className="text-white/30 text-[10px] font-medium mt-0.5 tracking-widest">IST</p>
    </div>
  )
}

/* ── KPI chip in header ───────────────────────────────────────── */
function StatChip({ icon: Icon, label, value, colorClass }) {
  return (
    <div className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg ${colorClass}`}>
      <Icon size={12} className="shrink-0 opacity-70" />
      <div>
        <p className="text-[13px] font-bold leading-none">{value}</p>
        <p className="text-[10px] opacity-60 leading-none mt-0.5">{label}</p>
      </div>
    </div>
  )
}

/* ── Profile avatar helper ────────────────────────────────────── */
function Avatar({ user, size = 'sm' }) {
  const cls  = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-10 h-10 text-sm'
  const init = user.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  return user.photo
    ? <img src={user.photo} className={`${cls} rounded-full object-cover`} alt="" />
    : (
      <div className={`${cls} rounded-full bg-blue-500/20 flex items-center justify-center text-blue-300 font-bold shrink-0`}>
        {init}
      </div>
    )
}

/* ── Profile dropdown ─────────────────────────────────────────── */
function ProfileDropdown({ user, onLogout }) {
  const [open, setOpen]         = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const { theme, toggleTheme }  = useTheme()
  const navigate = useNavigate()
  const ref = useRef()

  useEffect(() => {
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const roleBadge = user.role === 'admin'
    ? { label: 'Administrator', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
    : { label: 'Police Officer', cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30' }

  return (
    <div className="relative" ref={ref}>

      {/* Trigger */}
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl transition-colors hover:bg-white/8 group">
        <Avatar user={user} size="sm" />
        <div className="hidden sm:block text-left">
          <p className="text-white/80 text-xs font-semibold leading-none truncate max-w-[90px] group-hover:text-white transition-colors">
            {user.name}
          </p>
          <p className="text-white/30 text-[10px] mt-0.5 leading-none">{user.role}</p>
        </div>
        <ChevronDown size={12} className={`text-white/30 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="absolute right-0 top-12 z-50 w-60 rounded-2xl shadow-2xl overflow-hidden"
          style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.08)' }}>

          {/* User header */}
          <div className="px-4 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex items-center gap-3">
              <Avatar user={user} size="md" />
              <div className="min-w-0">
                <p className="text-white text-sm font-semibold leading-none truncate">{user.name}</p>
                <p className="text-white/40 text-[11px] mt-1 truncate">{user.email}</p>
                <span className={`inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded-full border font-semibold ${roleBadge.cls}`}>
                  {roleBadge.label}
                </span>
              </div>
            </div>
          </div>

          {/* Menu items */}
          <div className="py-1.5">
            <MenuItem icon={Settings}    label="Profile Settings" onClick={() => { setOpen(false); setShowSettings(true) }} />
            {user.role === 'admin' && (
              <MenuItem icon={LayoutGrid} label="Admin Panel" onClick={() => { setOpen(false); navigate('/admin') }} />
            )}
            <MenuItem
              icon={theme === 'dark' ? Sun : Moon}
              label={theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
              onClick={() => { toggleTheme(); setOpen(false) }}
              iconClass={theme === 'dark' ? 'text-amber-400' : 'text-indigo-400'}
            />
          </div>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }} className="py-1.5">
            <MenuItem icon={LogOut} label="Sign out" onClick={onLogout} danger />
          </div>
        </div>
      )}

      {showSettings && <ProfileSettingsModal user={user} onClose={() => setShowSettings(false)} />}
    </div>
  )
}

function MenuItem({ icon: Icon, label, onClick, danger, iconClass }) {
  return (
    <button onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
        danger
          ? 'text-red-400 hover:bg-red-500/10'
          : 'text-white/60 hover:text-white hover:bg-white/5'
      }`}>
      <Icon size={14} className={danger ? 'text-red-400' : (iconClass || 'text-white/30')} />
      {label}
    </button>
  )
}

/* ── Profile settings modal ───────────────────────────────────── */
function ProfileSettingsModal({ user, onClose }) {
  const init = user.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative rounded-2xl shadow-2xl w-full max-w-sm z-10 overflow-hidden"
        style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.08)' }}>

        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-white font-semibold">Profile</p>
          <button onClick={onClose} className="text-white/30 hover:text-white/70 transition-colors w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/8">
            ✕
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-center gap-4 mb-6">
            {user.photo
              ? <img src={user.photo} className="w-14 h-14 rounded-full object-cover" alt="" />
              : <div className="w-14 h-14 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-300 text-xl font-bold">{init}</div>
            }
            <div>
              <p className="text-white text-base font-bold">{user.name}</p>
              <p className="text-white/40 text-xs mt-0.5">{user.email}</p>
              <span className={`inline-block mt-2 text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${
                user.role === 'admin'
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                  : 'bg-blue-500/20 text-blue-300 border-blue-500/30'
              }`}>
                {user.role === 'admin' ? 'Administrator' : 'Police Officer'}
              </span>
            </div>
          </div>

          <div className="space-y-0 rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.06)' }}>
            {[
              { label: 'Email',     value: user.email },
              { label: 'Police ID', value: user.policeId || '—' },
              { label: 'Age',       value: user.age || '—' },
            ].map(({ label, value }, i, arr) => (
              <div key={label}
                className={`flex items-center justify-between px-4 py-3 ${i < arr.length - 1 ? 'border-b' : ''}`}
                style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
                <span className="text-white/40 text-xs">{label}</span>
                <span className="text-white/80 text-xs font-medium">{value}</span>
              </div>
            ))}
          </div>

          <p className="text-white/25 text-[11px] mt-4">To update your profile, contact an Administrator.</p>
        </div>
      </div>
    </div>
  )
}

/* ── Page title map ───────────────────────────────────────────── */
const PAGE_META = {
  '/dashboard':             { title: 'Live Command',     sub: 'Hotspot map · heatmap · congestion intelligence'   },
  '/dashboard/live':        { title: 'Live Traffic',     sub: 'Mappls V/C feed · parking jam detection'           },
  '/dashboard/enforcement': { title: 'Enforcement',      sub: 'AI-generated patrol schedule · severity-ranked'    },
  '/dashboard/analytics':   { title: 'Analytics',        sub: 'Violation trends · LOS grades · economic impact'   },
}

/* ── Main Dashboard shell ─────────────────────────────────────── */
export default function Dashboard() {
  const [summary, setSummary] = useState(null)
  const { user, logout }      = useAuth()
  const navigate   = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    api.summary().then(setSummary).catch(() => {})
    const id = setInterval(() => api.summary().then(setSummary).catch(() => {}), 60_000)
    return () => clearInterval(id)
  }, [])

  /* Redirect to login when AuthContext auto-clears the user on expiry */
  useEffect(() => {
    if (!user) navigate('/login', { replace: true })
  }, [user, navigate])

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  const pageMeta = PAGE_META[pathname] || PAGE_META['/dashboard']

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-gray-50 dark:bg-slate-950 transition-colors">

      {/* ═══════════════════════════════════════════════════════════
          TOP NAVIGATION BAR — always dark command-center style
      ═══════════════════════════════════════════════════════════ */}
      <header className="shrink-0 flex flex-col" style={{ background: '#060b18' }}>

        {/* Subtle top accent line */}
        <div className="h-[2px] shrink-0"
          style={{ background: 'linear-gradient(90deg, #1d4ed8 0%, #3b82f6 40%, #6366f1 70%, transparent 100%)' }} />

        {/* Main bar */}
        <div className="flex items-center h-14 px-5 gap-4">

          {/* ── Brand ─────────────────────────────────────── */}
          <div className="flex items-center gap-3 shrink-0 select-none">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)', boxShadow: '0 0 12px rgba(37,99,235,0.4)' }}>
              <Radio size={16} className="text-white" />
            </div>
            <div className="hidden sm:block">
              <p className="text-white font-black text-[13px] leading-none tracking-tight">VisMap</p>
              <p className="text-blue-400/60 text-[10px] leading-none mt-0.5 font-medium tracking-wide">PARKING INTELLIGENCE</p>
            </div>
          </div>

          {/* Divider */}
          <div className="w-px h-6 bg-white/10 shrink-0" />

          {/* ── Nav tabs ──────────────────────────────────── */}
          <nav className="flex items-center gap-0.5">
            {NAV.map(({ to, icon: Icon, label, exact, badge }) => (
              <NavLink key={to} to={to} end={exact}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all select-none ${
                    isActive
                      ? 'text-white bg-white/10'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/5'
                  }`
                }>
                {({ isActive }) => (
                  <>
                    <Icon size={14} />
                    <span className="hidden sm:inline">{label}</span>
                    {badge && (
                      <span className="hidden md:inline text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{
                          background: isActive ? 'rgba(34,197,94,0.25)' : 'rgba(34,197,94,0.12)',
                          color: '#4ade80',
                          border: '1px solid rgba(34,197,94,0.3)',
                        }}>
                        {badge}
                      </span>
                    )}
                    {/* Active underline */}
                    {isActive && (
                      <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full"
                        style={{ background: 'linear-gradient(90deg, #3b82f6, #6366f1)' }} />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex-1" />

          {/* ── Live indicator ────────────────────────────── */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full"
            style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}>
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse shrink-0" />
            <span className="text-green-400 text-[10px] font-bold tracking-widest">LIVE</span>
          </div>

          {/* ── KPI chips ─────────────────────────────────── */}
          {summary && (
            <>
              <div className="w-px h-5 bg-white/10 shrink-0" />
              <div className="hidden lg:flex items-center gap-2">
                <StatChip
                  icon={AlertTriangle}
                  label="Critical"
                  value={summary.critical_zones}
                  colorClass="text-red-400 bg-red-500/10 border border-red-500/20"
                />
                <StatChip
                  icon={Shield}
                  label="Patrols today"
                  value={summary.patrol_missions_today}
                  colorClass="text-blue-400 bg-blue-500/10 border border-blue-500/20"
                />
                <StatChip
                  icon={TrendingUp}
                  label="Weekly loss"
                  value={formatCurrency(summary.total_weekly_loss)}
                  colorClass="text-amber-400 bg-amber-500/10 border border-amber-500/20"
                />
              </div>
            </>
          )}

          {/* ── Clock ─────────────────────────────────────── */}
          <div className="w-px h-5 bg-white/10 shrink-0 hidden md:block" />
          <LiveClock />

          {/* ── Profile ───────────────────────────────────── */}
          <div className="w-px h-5 bg-white/10 shrink-0" />
          {user && <ProfileDropdown user={user} onLogout={handleLogout} />}
        </div>
      </header>

      {/* ── Sub-bar: breadcrumb + live dataset summary ──────────── */}
      <div className="shrink-0 flex items-center gap-3 px-5 py-2 transition-colors"
        style={{
          background: 'linear-gradient(135deg, #080e1e 0%, #0b1428 100%)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
        }}>

        {/* Page title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-white/80 text-xs font-bold truncate">{pageMeta.title}</span>
          <span className="text-white/20 text-xs hidden sm:inline">·</span>
          <span className="text-white/30 text-[11px] hidden sm:inline truncate">{pageMeta.sub}</span>
        </div>

        <div className="flex-1" />

        {/* Dataset pulse */}
        {summary ? (
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-white/25">
              <span className="text-white/50 font-medium">{formatNumber(summary.total_violations)}</span> violations
            </span>
            <span className="text-white/15">·</span>
            <span className="text-white/25">
              <span className="text-white/50 font-medium">{summary.total_hotspots}</span> zones
            </span>
            <span className="text-white/15 hidden sm:inline">·</span>
            <span className="text-white/25 hidden sm:inline">
              <span className="text-red-400/80 font-medium">{summary.anomaly_zones}</span> anomalies
            </span>
            <span className="text-white/15 hidden md:inline">·</span>
            <span className="text-white/20 font-mono hidden md:inline">Bengaluru · Nov 2023–Apr 2024</span>
          </div>
        ) : (
          <span className="text-white/20 text-[11px]">Loading dataset…</span>
        )}
      </div>

      {/* ── Page content ────────────────────────────────────────── */}
      <main className="flex-1 overflow-hidden">
        <Suspense fallback={
          <div className="flex-1 flex items-center justify-center">
            <div className="w-9 h-9 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
          </div>
        }>
          <Routes>
            <Route index              element={<CommandView />} />
            <Route path="live"        element={<LiveTraffic />} />
            <Route path="enforcement" element={<Enforcement />} />
            <Route path="analytics"   element={<Analytics />}  />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}
