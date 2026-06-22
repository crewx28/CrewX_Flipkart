import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import { Map, Shield, BarChart3, Radio, AlertTriangle, Activity, DollarSign, Cpu, Siren, Wifi } from 'lucide-react'
import CommandView from './pages/CommandView'
import Enforcement from './pages/Enforcement'
import Analytics from './pages/Analytics'
import LiveTraffic from './pages/LiveTraffic'
import { api, formatCurrency, formatNumber } from './api'

function LiveClock() {
  const [time, setTime] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <span className="font-mono text-sm text-slate-700 tabular-nums">
      {time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })}
      <span className="text-slate-400 text-xs ml-1">IST</span>
    </span>
  )
}

const NAV = [
  { to: '/',            icon: Map,      label: 'Live Command',   exact: true  },
  { to: '/live',        icon: Wifi,     label: 'Live Traffic',   exact: false },
  { to: '/enforcement', icon: Shield,   label: 'Enforcement',    exact: false },
  { to: '/analytics',   icon: BarChart3,label: 'Analytics',      exact: false },
]

export default function App() {
  const [summary, setSummary] = useState(null)
  const [model, setModel] = useState(null)

  useEffect(() => {
    api.summary().then(setSummary).catch(() => {})
    api.modelInfo().then(setModel).catch(() => {})
    const id = setInterval(() => api.summary().then(setSummary).catch(() => {}), 60_000)
    return () => clearInterval(id)
  }, [])

  return (
    <BrowserRouter>
      <div className="flex flex-col h-screen overflow-hidden bg-slate-50">

        {/* ── Top Header ─────────────────────────────────────────────────── */}
        <header className="shrink-0 bg-white border-b border-slate-200
                           flex items-center gap-0 px-0 h-12 relative overflow-hidden">
          {/* Gradient accent line at top */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-blue-500/60 to-transparent" />

          {/* Brand */}
          <div className="flex items-center gap-3 px-4 border-r border-slate-200 h-full shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-sm">
              <Radio size={14} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 leading-none tracking-tight">Gridlock 2.0</p>
              <p className="text-[9px] text-blue-600/70 tracking-widest uppercase">Parking Intelligence</p>
            </div>
          </div>

          {/* Live badge */}
          <div className="px-3 border-r border-slate-200 h-full flex items-center">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-sm animate-pulse" />
              <span className="text-xs text-green-600 font-semibold">LIVE</span>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex items-center h-full border-r border-slate-200">
            {NAV.map(({ to, icon: Icon, label, exact }) => (
              <NavLink key={to} to={to} end={exact}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-4 h-full text-xs font-semibold transition-colors border-b-2 ${
                    isActive
                      ? 'text-blue-600 border-blue-500 bg-blue-50'
                      : 'text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Icon size={14} />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* KPI chips */}
          <div className="flex items-center gap-2 px-4 flex-1">
            {summary && (
              <>
                <KpiChip
                  icon={AlertTriangle}
                  label="Critical"
                  value={summary.critical_zones}
                  cls="text-red-600 border-red-200 bg-red-50"
                />
                <KpiChip
                  icon={Activity}
                  label="High Risk"
                  value={summary.high_risk_zones}
                  cls="text-orange-600 border-orange-200 bg-orange-50"
                />
                {summary.anomaly_zones > 0 && (
                  <KpiChip
                    icon={Siren}
                    label="Anomalies"
                    value={summary.anomaly_zones}
                    cls="text-fuchsia-600 border-fuchsia-200 bg-fuchsia-50"
                  />
                )}
                <KpiChip
                  icon={Shield}
                  label="Patrols"
                  value={summary.patrol_missions_today}
                  cls="text-blue-600 border-blue-200 bg-blue-50"
                />
                <KpiChip
                  icon={DollarSign}
                  label="Weekly Loss"
                  value={formatCurrency(summary.total_weekly_loss)}
                  cls="text-yellow-600 border-yellow-200 bg-yellow-50"
                />
              </>
            )}
          </div>

          {/* Clock */}
          <div className="px-4 h-full flex items-center border-l border-slate-200 shrink-0">
            <LiveClock />
          </div>
        </header>

        {/* ── Sub-header: city info ──────────────────────────────────────── */}
        <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex items-center gap-3">
          <span className="text-[10px] text-slate-400 font-mono">BENGALURU TRAFFIC POLICE · VIOLATION RECORDS NOV 2023 – APR 2024</span>
          {summary && (
            <>
              <span className="text-slate-300">·</span>
              <span className="text-[10px] text-slate-400">
                <span className="text-slate-600 font-semibold">{formatNumber(summary.total_violations)}</span> violations
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-[10px] text-slate-400">
                <span className="text-slate-600 font-semibold">{summary.total_hotspots}</span> hotspot zones
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-[10px] text-slate-400">
                ML: DBSCAN clustering + LOS congestion model + RandomForest forecast
              </span>
            </>
          )}
          {model?.r2 != null && (
            <span className="ml-auto flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-emerald-300 bg-emerald-50 text-[10px] font-semibold text-emerald-700">
              <Cpu size={10} />
              AI Forecast R²={model.r2}
            </span>
          )}
        </div>

        {/* ── Page Content ───────────────────────────────────────────────── */}
        <main className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/"            element={<CommandView />} />
            <Route path="/live"        element={<LiveTraffic />} />
            <Route path="/enforcement" element={<Enforcement />} />
            <Route path="/analytics"   element={<Analytics />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

function KpiChip({ icon: Icon, label, value, cls }) {
  return (
    <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${cls}`}>
      <Icon size={11} />
      <span>{value}</span>
      <span className="text-current/60 font-normal">{label}</span>
    </div>
  )
}
