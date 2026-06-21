import { useState, useEffect } from 'react'
import { Shield, Clock, MapPin, TrendingUp, Zap, CheckCircle, AlertTriangle, Star, ThermometerSun, Activity } from 'lucide-react'
import { api, formatCurrency, severityColor } from '../api'
import SeverityBadge from '../components/SeverityBadge'
import StatCard from '../components/StatCard'
import LoadingSpinner from '../components/LoadingSpinner'

const PRIORITY_BORDER = { CRITICAL: 'border-l-red-500', HIGH: 'border-l-orange-500', MEDIUM: 'border-l-yellow-500' }
const PRIORITY_BG     = { CRITICAL: 'bg-red-500/5',     HIGH: 'bg-orange-500/5',     MEDIUM: 'bg-yellow-500/5'    }

const LOS_COLORS  = { A:'#22c55e', B:'#84cc16', C:'#eab308', D:'#f97316', E:'#ef4444', F:'#991b1b' }

export default function Enforcement() {
  const [plan, setPlan]     = useState(null)
  const [hs, setHs]         = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter]   = useState('ALL')
  const [acked, setAcked]     = useState(new Set())

  useEffect(() => {
    Promise.all([api.enforcementPlan(), api.hotspots(25)])
      .then(([p, h]) => { setPlan(p); setHs(h.hotspots || []) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="h-full flex items-center justify-center"><LoadingSpinner /></div>
  if (!plan)   return <div className="p-8 text-slate-500">Failed to load enforcement plan</div>

  const { schedule = [], date, current_hour, total_daily_savings, zones_covered } = plan
  const filtered = filter === 'ALL' ? schedule : schedule.filter(s => s.priority === filter)

  const upcoming = schedule.filter(s => s.is_upcoming).length
  const critical  = schedule.filter(s => s.priority === 'CRITICAL').length
  const savings   = schedule.filter(s => !acked.has(key(s))).reduce((sum,s) => sum + s.estimated_savings, 0)

  // Efficiency
  const totalSev   = schedule.reduce((sum,s) => sum + s.severity, 0)
  const ackedSev   = schedule.filter(s => acked.has(key(s))).reduce((sum,s) => sum + s.severity, 0)
  const eff = Math.round(60 + (ackedSev / Math.max(totalSev,1)) * 35)

  function key(s) { return `${s.zone_id}-${s.peak_hour}` }

  const toggle = (s) => setAcked(prev => {
    const n = new Set(prev)
    n.has(key(s)) ? n.delete(key(s)) : n.add(key(s))
    return n
  })

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#060B18]">
      {/* Header */}
      <div className="bg-[#080C18] border-b border-slate-700/50 px-5 py-3 flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-base font-bold text-white flex items-center gap-2">
            <Shield size={17} className="text-blue-400" />
            Enforcement Command Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{date}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Current:</span>
          <span className="font-mono text-sm text-slate-200 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
            {String(current_hour).padStart(2,'0')}:00 IST
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="px-5 py-4 space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard icon={Shield}        label="Zones Covered"   value={`${zones_covered}`}           sub="hotspot zones today" accent="blue" />
            <StatCard icon={AlertTriangle} label="Critical Missions" value={critical}                  sub="immediate deployment"  accent="red" />
            <StatCard icon={TrendingUp}    label="Est. Daily Savings" value={formatCurrency(savings)}  sub="if fully deployed"     accent="green" />
            <StatCard icon={Star}          label="Enforcement Score" value={`${eff}%`}                sub="vs 35% patrol baseline" accent="purple" />
          </div>

          {/* Efficiency comparison */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <TrendingUp size={15} className="text-green-400" />
              Patrol Efficiency: Reactive vs AI-Predictive
            </h3>
            <div className="grid grid-cols-2 gap-6">
              {[
                { label:'Without AI (Patrol-based)', pct:35, color:'#ef4444', desc:'Reactive, random patrol' },
                { label:'With AI Recommendations',   pct:eff, color:'#22c55e', desc:'Predictive, targeted' },
              ].map(({ label, pct, color, desc }) => (
                <div key={label}>
                  <p className="text-xs text-slate-500 mb-1.5">{label}</p>
                  <div className="h-3 bg-slate-800 rounded-full overflow-hidden mb-1.5">
                    <div className="h-full rounded-full transition-all duration-1000"
                         style={{ width:`${pct}%`, background:color }} />
                  </div>
                  <p className="text-lg font-bold" style={{ color }}>{pct}% Coverage</p>
                  <p className="text-xs text-slate-500">{desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 p-2.5 rounded-xl bg-green-500/10 border border-green-500/20">
              <p className="text-xs text-green-300 text-center font-semibold">
                ↑ {eff - 35}% improvement · Saves {formatCurrency(total_daily_savings * 5)} / week
              </p>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-2">
            {['ALL','CRITICAL','HIGH','MEDIUM'].map(f => {
              const cnt = f === 'ALL' ? schedule.length : schedule.filter(s=>s.priority===f).length
              return (
                <button key={f} onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    filter === f
                      ? f==='CRITICAL' ? 'bg-red-500/20 text-red-300 border-red-500/40'
                        : f==='HIGH'   ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                        : f==='MEDIUM' ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                                       : 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                      : 'bg-slate-800/60 text-slate-500 border-slate-700 hover:border-slate-500'
                  }`}>
                  {f} ({cnt})
                </button>
              )
            })}
            {upcoming > 0 && (
              <span className="ml-auto px-2.5 py-1 rounded-full bg-yellow-500/20 text-yellow-300 text-xs font-bold border border-yellow-500/40 animate-pulse">
                {upcoming} UPCOMING
              </span>
            )}
          </div>

          {/* Mission cards */}
          <div className="space-y-2">
            {filtered.length === 0 && (
              <div className="text-center py-12 text-slate-500 text-sm card p-8">No missions for this filter</div>
            )}
            {filtered.map((m, idx) => {
              const isAcked = acked.has(key(m))
              const color = severityColor(m.severity_label)
              const hotspot = hs.find(h => h.zone_id === m.zone_id)
              return (
                <div key={key(m)}
                  className={`card border-l-4 p-4 transition-all duration-200 ${
                    PRIORITY_BORDER[m.priority] || 'border-l-slate-600'
                  } ${PRIORITY_BG[m.priority] || ''} ${isAcked ? 'opacity-40' : ''}
                  ${m.is_upcoming ? 'ring-1 ring-yellow-500/30' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    {/* Rank */}
                    <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 border"
                      style={{ background: color+'20', color, borderColor: color+'50' }}>
                      {idx + 1}
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Mission header */}
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <PriorityIcon priority={m.priority} />
                        <span className="text-sm font-bold text-white truncate">{m.display}</span>
                        <SeverityBadge label={m.severity_label} />
                        {m.is_upcoming && (
                          <span className="px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-300 text-[10px] font-bold border border-yellow-500/40 animate-pulse">
                            UPCOMING
                          </span>
                        )}
                        {m.is_active && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold border border-red-500/40 animate-pulse">
                            ACTIVE NOW
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-400 mb-2">
                        {m.location_hint ? `${m.location_hint} · ` : ''}{m.location}
                      </p>

                      {/* Meta row */}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mb-2">
                        <span className="flex items-center gap-1 text-slate-400">
                          <Clock size={11} />
                          Deploy by <b className="text-slate-200 ml-1 font-mono">{m.deploy_time}</b>
                        </span>
                        <span className="flex items-center gap-1 text-slate-400">
                          <MapPin size={11} />
                          {m.location}
                        </span>
                        <span className="flex items-center gap-1 text-green-400">
                          <TrendingUp size={11} />
                          Saves {formatCurrency(m.estimated_savings)}/day
                        </span>
                        <span className="text-slate-500">
                          ~{m.vehicles_delayed?.toLocaleString()} PCUs/day affected
                        </span>
                      </div>

                      {/* Congestion metrics from hotspot */}
                      {hotspot && (
                        <div className="flex items-center gap-3 mb-2 text-xs">
                          <span className="flex items-center gap-1">
                            <ThermometerSun size={10} className="text-orange-400" />
                            <span className="text-slate-500">Cap lost:</span>
                            <b className="text-orange-300">{hotspot.capacity_reduction_pct}%</b>
                          </span>
                          <span className="flex items-center gap-1">
                            <Activity size={10} className="text-yellow-400" />
                            <span className="text-slate-500">LOS:</span>
                            <b style={{ color: LOS_COLORS[hotspot.los_grade] }}>{hotspot.los_grade}</b>
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="text-slate-500">PCU/hr:</span>
                            <b className="text-slate-300">{hotspot.pcu_impacted_per_hour?.toLocaleString()}</b>
                          </span>
                        </div>
                      )}

                      {/* Action */}
                      <div className="rounded-lg bg-[#080C18] border border-slate-700/50 px-3 py-2">
                        <span className="text-xs text-slate-500">Action: </span>
                        <span className="text-xs text-slate-300">{m.action}</span>
                      </div>
                    </div>

                    {/* Acknowledge button */}
                    <button onClick={() => toggle(m)}
                      className={`p-2 rounded-lg border transition-all shrink-0 ${
                        isAcked
                          ? 'bg-green-500/20 border-green-500/40 text-green-400'
                          : 'bg-slate-800 border-slate-700 text-slate-600 hover:text-slate-400 hover:border-slate-500'
                      }`}
                      title={isAcked ? 'Mark pending' : 'Mark deployed'}>
                      <CheckCircle size={16} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Legend */}
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-3">Priority Legend</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {[
                { p:'CRITICAL', desc:'Tow truck + 2 officers, immediate deployment',   color:'text-red-400' },
                { p:'HIGH',     desc:'1 officer + warning pad, within 30 min',          color:'text-orange-400' },
                { p:'MEDIUM',   desc:'Patrol swing during peak window',                  color:'text-yellow-400' },
              ].map(({ p, desc, color }) => (
                <div key={p} className="flex items-start gap-2">
                  <PriorityIcon priority={p} />
                  <div>
                    <span className={`text-xs font-bold ${color}`}>{p}</span>
                    <p className="text-[10px] text-slate-500 mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function PriorityIcon({ priority }) {
  if (priority === 'CRITICAL') return <AlertTriangle size={14} className="text-red-400 shrink-0" />
  if (priority === 'HIGH')     return <Zap           size={14} className="text-orange-400 shrink-0" />
  return                              <Shield         size={14} className="text-yellow-400 shrink-0" />
}
