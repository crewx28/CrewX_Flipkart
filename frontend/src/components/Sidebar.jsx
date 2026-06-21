import { NavLink } from 'react-router-dom'
import { Map, Shield, BarChart3, AlertTriangle, Radio } from 'lucide-react'

const links = [
  { to: '/',            icon: Map,          label: 'Live Command' },
  { to: '/enforcement', icon: Shield,        label: 'Enforcement' },
  { to: '/analytics',   icon: BarChart3,     label: 'Analytics' },
]

export default function Sidebar({ summary }) {
  return (
    <aside className="w-56 shrink-0 bg-bg-secondary border-r border-bg-border flex flex-col h-screen sticky top-0">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-bg-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <Radio size={16} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-100 leading-none">Gridlock 2.0</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Parking Intelligence</p>
          </div>
        </div>
      </div>

      {/* Status dot */}
      <div className="px-4 py-3 border-b border-bg-border">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-xs text-green-400 font-medium">Live · Bengaluru</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `nav-link${isActive ? ' active' : ''}`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Summary KPIs */}
      {summary && (
        <div className="px-3 pb-4 space-y-2">
          <p className="text-[10px] text-slate-600 uppercase tracking-widest px-1 mb-1">Quick Stats</p>
          <KpiRow label="Total Violations" value={summary.total_violations?.toLocaleString()} />
          <KpiRow label="Hotspot Zones" value={summary.total_hotspots} />
          <KpiRow
            label="Critical Zones"
            value={summary.critical_zones}
            valueClass="text-red-400"
          />
          <KpiRow
            label="Today's Patrols"
            value={summary.patrol_missions_today}
            valueClass="text-blue-400"
          />
        </div>
      )}

      {/* Footer */}
      <div className="px-4 py-3 border-t border-bg-border">
        <p className="text-[10px] text-slate-600">
          Data: Nov 2023 – Apr 2024
        </p>
        <p className="text-[10px] text-slate-600">Bengaluru Traffic Police</p>
      </div>
    </aside>
  )
}

function KpiRow({ label, value, valueClass = 'text-slate-200' }) {
  return (
    <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-bg-card border border-bg-border">
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`text-[11px] font-semibold ${valueClass}`}>{value ?? '—'}</span>
    </div>
  )
}
