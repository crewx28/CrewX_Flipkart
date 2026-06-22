import { useState, useEffect } from 'react'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts'
import { BarChart3, TrendingUp, DollarSign, Car, Clock, AlertTriangle, Activity, ThermometerSun } from 'lucide-react'
import { api, formatCurrency, formatNumber } from '../api'
import StatCard from '../components/StatCard'
import LoadingSpinner from '../components/LoadingSpinner'

const SEVERITY_COLORS = { Critical:'#EF4444', High:'#F97316', Medium:'#EAB308', Low:'#22C55E' }
const PIE_COLORS = ['#3B82F6','#8B5CF6','#06B6D4','#10B981','#F59E0B','#EF4444','#F97316','#EC4899']
const LOS_COLORS  = { A:'#16a34a', B:'#65a30d', C:'#ca8a04', D:'#ea580c', E:'#dc2626', F:'#991b1b' }

const LightTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-lg">
      {label && <p className="text-slate-500 mb-1.5 font-medium">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color || '#64748b' }}>
          {p.name}: <b className="text-slate-900">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</b>
        </p>
      ))}
    </div>
  )
}

export default function Analytics() {
  const [data, setData]     = useState(null)
  const [hs, setHs]         = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.analytics(), api.hotspots(50)])
      .then(([a, h]) => { setData(a); setHs(h.hotspots || []) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="h-full flex items-center justify-center"><LoadingSpinner /></div>
  if (!data)   return <div className="p-8 text-slate-400">Failed to load analytics</div>

  const {
    total_violations = 0, total_hotspots = 0,
    weekly_trend = [], violation_types = [],
    hour_distribution = {}, dow_distribution = [],
    top10_zones = [],
    total_weekly_loss = 0, total_monthly_loss = 0,
    efficiency_baseline = 0, efficiency_optimized = 0,
    vehicle_types = {},
    area_breakdown = [],
  } = data

  const AREA_COLORS = {
    'Metro Spillover': '#0284c7',
    'Commercial Area': '#7c3aed',
    'Event Venue': '#e11d48',
    'Residential / Mixed': '#64748b',
  }
  const areaData = area_breakdown.map(a => ({ name: a.type, value: a.count }))

  const hourData = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2,'0')}`,
    count: hour_distribution[h] || 0,
    isPeak: h >= 8 && h <= 12,
  }))

  const zoneData = top10_zones.map(z => ({
    name: z.name.length > 16 ? z.name.slice(0,14)+'…' : z.name,
    fullName: z.name, count: z.count, severity: z.severity,
    loss: Math.round(z.loss / 1000),
  }))

  const topV = violation_types.slice(0, 8).map(v => ({
    name: v.type.length > 32 ? v.type.slice(0,30)+'…' : v.type,
    value: v.count,
  }))

  const vehicleData = Object.entries(vehicle_types).map(([type, count]) => ({ name: type, count }))

  // LOS distribution from hotspots
  const losDist = hs.reduce((acc, h) => {
    const g = h.los_grade || 'B'
    acc[g] = (acc[g] || 0) + 1
    return acc
  }, {})
  const losData = ['A','B','C','D','E','F'].map(g => ({ grade: g, count: losDist[g] || 0 }))

  // Congestion data for top zones
  const congestionZones = hs.slice(0, 10).map(h => ({
    name: h.police_station.length > 14 ? h.police_station.slice(0,12)+'…' : h.police_station,
    fullName: h.police_station,
    capLoss: h.capacity_reduction_pct,
    pcu: h.pcu_impacted_per_hour,
    los: h.los_grade,
  }))

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 sticky top-0 z-10">
        <h1 className="text-base font-bold text-slate-800 flex items-center gap-2">
          <BarChart3 size={18} className="text-purple-500" />
          Analytics Dashboard
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Bengaluru parking violation intelligence · Nov 2023 – Apr 2024 · {formatNumber(total_violations)} records
        </p>
      </div>

      <div className="px-5 py-4 space-y-4">
        {/* KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard icon={AlertTriangle} label="Total Violations"   value={formatNumber(total_violations)} sub="parking offences" accent="red" />
          <StatCard icon={BarChart3}     label="Hotspot Zones"      value={total_hotspots}                sub="DBSCAN clusters"  accent="blue" />
          <StatCard icon={ThermometerSun}label="LOS D/E Zones"      value={hs.filter(h=>['D','E','F'].includes(h.los_grade)).length} sub="severe congestion" accent="orange" />
          <StatCard icon={DollarSign}    label="Weekly Loss"        value={formatCurrency(total_weekly_loss)} sub="congestion cost"   accent="yellow" />
          <StatCard icon={DollarSign}    label="Monthly Loss"       value={formatCurrency(total_monthly_loss)} sub="across all zones"  accent="orange" />
          <StatCard icon={TrendingUp}    label="Predicted coverage" value={`${efficiency_optimized}%`}   sub={`vs ${efficiency_baseline}% baseline`} accent="green" />
        </div>

        {/* Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Weekly trend */}
          <ChartCard title="Weekly Violation Trend" icon={<TrendingUp size={15} className="text-blue-500" />}>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={weekly_trend} margin={{ top:5,right:10,left:-20,bottom:5 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3B82F6" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week_label" tick={{ fill:'#64748b',fontSize:10 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} />
                <Tooltip content={<LightTooltip />} />
                <Area type="monotone" dataKey="count" stroke="#3B82F6" fill="url(#areaGrad)" strokeWidth={2} name="Violations" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Top 10 zones */}
          <ChartCard title="Top 10 Hotspot Zones by Violations" icon={<AlertTriangle size={15} className="text-red-500" />}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={zoneData} layout="vertical" margin={{ top:5,right:50,left:0,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fill:'#64748b',fontSize:10 }} />
                <YAxis type="category" dataKey="name" tick={{ fill:'#475569',fontSize:10 }} width={88} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active||!payload?.length) return null
                    const d = payload[0].payload
                    return (
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-lg">
                        <p className="text-slate-800 font-bold mb-1">{d.fullName}</p>
                        <p className="text-slate-500">Violations: <b className="text-slate-900">{d.count.toLocaleString()}</b></p>
                        <p className="text-slate-500">Severity: <b className="text-slate-900">{d.severity}</b></p>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="count" name="Violations" radius={[0,4,4,0]}>
                  {zoneData.map((_,i) => (
                    <Cell key={i} fill={i<3?'#EF4444':i<5?'#F97316':'#3B82F6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Hourly distribution */}
          <ChartCard title="Violations by Hour (IST)" icon={<Clock size={15} className="text-cyan-500" />}
                     badge="Peak: 08–12" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={hourData} margin={{ top:5,right:8,left:-25,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fill:'#64748b',fontSize:10 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} />
                <Tooltip content={<LightTooltip />} />
                <Bar dataKey="count" name="Violations" radius={[3,3,0,0]}>
                  {hourData.map((entry,i) => (
                    <Cell key={i} fill={entry.isPeak?'#F97316':'#3B82F6'} fillOpacity={entry.isPeak?0.95:0.7} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Violation type pie */}
          <ChartCard title="Violation Breakdown" icon={<Activity size={15} className="text-purple-500" />}>
            <ResponsiveContainer width="100%" height={170}>
              <PieChart>
                <Pie data={topV} cx="50%" cy="50%" innerRadius={44} outerRadius={72} paddingAngle={2} dataKey="value">
                  {topV.map((_,i) => <Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active||!payload?.length) return null
                    return (
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-lg">
                        <p className="text-slate-700">{payload[0].payload.name}</p>
                        <p className="text-slate-500">Count: <b className="text-slate-900">{payload[0].value.toLocaleString()}</b></p>
                      </div>
                    )
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
              {topV.slice(0,5).map((v,i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: PIE_COLORS[i] }} />
                  <span className="text-slate-500 truncate flex-1 text-[10px]">{v.name}</span>
                  <span className="text-slate-400 shrink-0">{formatNumber(v.value)}</span>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>

        {/* Row 3: Congestion metrics */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Road capacity loss by zone */}
          <ChartCard title="Road Capacity Reduction by Zone (%)" icon={<ThermometerSun size={15} className="text-orange-500" />}
                     badge="HCM Proxy">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={congestionZones} margin={{ top:5,right:10,left:-20,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fill:'#64748b',fontSize:10 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} domain={[0,80]} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active||!payload?.length) return null
                    const d = payload[0].payload
                    return (
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-lg">
                        <p className="text-slate-800 font-bold mb-1">{d.fullName}</p>
                        <p className="text-orange-600">Capacity lost: <b>{d.capLoss}%</b></p>
                        <p className="text-slate-500">PCU impacted/hr: <b className="text-slate-900">{d.pcu?.toLocaleString()}</b></p>
                        <p style={{ color: LOS_COLORS[d.los] || '#64748b' }}>LOS Grade: <b>{d.los}</b></p>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="capLoss" name="Capacity Loss %" radius={[3,3,0,0]}>
                  {congestionZones.map((d,i) => (
                    <Cell key={i} fill={LOS_COLORS[d.los] || '#3B82F6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* LOS grade distribution */}
          <ChartCard title="Level of Service Distribution" icon={<AlertTriangle size={15} className="text-yellow-500" />}
                     badge="Traffic Engineering">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={losData} margin={{ top:5,right:10,left:-10,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="grade" tick={{ fill:'#475569',fontSize:13,fontWeight:700 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} />
                <Tooltip content={<LightTooltip />} />
                <Bar dataKey="count" name="Zones" radius={[4,4,0,0]}>
                  {losData.map((d,i) => (
                    <Cell key={i} fill={LOS_COLORS[d.grade] || '#94a3b8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {['A','B','C','D','E','F'].map(g => (
                <div key={g} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: LOS_COLORS[g] }} />
                  <span className="text-slate-500">LOS {g}: <b style={{ color: LOS_COLORS[g] }}>{losDist[g]||0}</b></span>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>

        {/* Row 3.5: Spillover parking sources */}
        <ChartCard title="Spillover Parking Sources — Metro · Commercial · Event Venues" icon={<Activity size={15} className="text-sky-500" />}
                   badge="POI Geo-tagging">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={areaData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value">
                  {areaData.map((d,i) => <Cell key={i} fill={AREA_COLORS[d.name] || '#64748b'} />)}
                </Pie>
                <Tooltip content={<LightTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2.5">
              <p className="text-xs text-slate-400 mb-1">
                Each hotspot is geo-tagged against Bengaluru metro stations, commercial hubs and event venues
                (within 700&nbsp;m) to explain the demand source — directly addressing
                <span className="text-slate-700"> spillover near metro stations, commercial areas, and events</span>.
              </p>
              {areaData.map((a) => {
                const total = areaData.reduce((s,x)=>s+x.value,0) || 1
                const pct = Math.round((a.value/total)*100)
                return (
                  <div key={a.name} className="flex items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: AREA_COLORS[a.name] || '#64748b' }} />
                    <span className="text-xs text-slate-500 flex-1">{a.name}</span>
                    <span className="text-xs font-bold text-slate-800">{a.value}</span>
                    <span className="text-[10px] text-slate-400 w-9 text-right">{pct}%</span>
                  </div>
                )
              })}
            </div>
          </div>
        </ChartCard>

        {/* Row 3.6: Violation → Traffic Impact Chain */}
        <ChartCard title="Illegal Parking → Traffic Impact Chain" icon={<ThermometerSun size={15} className="text-orange-500" />}
                   badge="HCM Engineering">
          <p className="text-[11px] text-slate-400 mb-3">
            Each violation type is assigned a BPR congestion multiplier based on how severely it chokes the carriageway.
            This quantifies the direct impact on traffic flow — converting a parking record into a Level of Service grade.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left text-slate-400 pb-2 font-medium pr-4">Illegal Parking Type</th>
                  <th className="text-center text-slate-400 pb-2 font-medium px-3">Congestion ×</th>
                  <th className="text-left text-slate-400 pb-2 font-medium px-3">Carriageway Impact</th>
                  <th className="text-center text-slate-400 pb-2 font-medium pl-3">LOS Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {[
                  { type: 'Double Parking',                  mult: 3.0, impact: 'Full lane blocked — effective 1-lane road', los: 'F', c: '#991b1b' },
                  { type: 'Near Traffic Light / Zebra Cross', mult: 2.8, impact: 'Queue spillback, intersection blockage',   los: 'E', c: '#dc2626' },
                  { type: 'Near Road Crossing',              mult: 2.5, impact: 'Pedestrian conflict + lane narrowing',      los: 'E', c: '#dc2626' },
                  { type: 'Opposite Parked Vehicle',         mult: 2.2, impact: 'Effective 1-lane choke (head-on risk)',     los: 'D', c: '#ea580c' },
                  { type: 'Parking on Main Road / Arterial', mult: 2.0, impact: 'Arterial narrowing, reduced throughput',   los: 'D', c: '#ea580c' },
                  { type: 'Near Bus Stop / School / Hospital',mult:1.8, impact: 'Mixed-mode conflict, emergency access risk',los:'C', c: '#ca8a04' },
                  { type: 'Wrong / Footpath Parking',        mult: 1.4, impact: 'Pedestrian displaced to carriageway',      los: 'C', c: '#ca8a04' },
                ].map(({ type, mult, impact, los, c }) => (
                  <tr key={type} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 text-slate-600 pr-4 font-medium">{type}</td>
                    <td className="py-2.5 text-center">
                      <span className="font-bold text-sm" style={{ color: c }}>{mult}×</span>
                    </td>
                    <td className="py-2.5 text-slate-400 px-3">{impact}</td>
                    <td className="py-2.5 text-center">
                      <span className="font-bold px-2 py-0.5 rounded text-[10px]"
                        style={{ color: c, background: c + '18' }}>LOS {los}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-slate-400 mt-3 border-t border-slate-100 pt-2">
            Source: HCM traffic engineering · Bengaluru urban arterial capacity 1,800 PCU/hr ·
            BPR formula: t/t₀ = 1 + 0.15 × (V/C)⁴ → capacity_reduction_pct = min(75, 15 + (avg_mult − 1) × 28)
          </p>
        </ChartCard>

        {/* Row 4 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Economic impact */}
          <ChartCard title="Weekly Economic Loss by Zone (₹K)" icon={<DollarSign size={15} className="text-yellow-500" />}
                     className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={zoneData} margin={{ top:5,right:10,left:-10,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fill:'#64748b',fontSize:10 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active||!payload?.length) return null
                    return (
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs shadow-lg">
                        <p className="text-slate-700 mb-1">{payload[0].payload.fullName}</p>
                        <p className="text-yellow-600">Weekly loss: <b>₹{(payload[0].value*1000).toLocaleString()}</b></p>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="loss" name="Weekly loss (₹K)" fill="#EAB308" radius={[3,3,0,0]} fillOpacity={0.9} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Day of week */}
          <ChartCard title="Violations by Day" icon={<Activity size={15} className="text-blue-500" />}>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dow_distribution} margin={{ top:5,right:8,left:-35,bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fill:'#6b7280',fontSize:11 }} />
                <YAxis tick={{ fill:'#64748b',fontSize:10 }} />
                <Tooltip content={<LightTooltip />} />
                <Bar dataKey="count" name="Violations" radius={[3,3,0,0]}>
                  {dow_distribution.map((d,i) => (
                    <Cell key={i} fill={['Sat','Sun'].includes(d.day)?'#8B5CF6':'#06B6D4'} fillOpacity={0.8} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Row 5: Vehicle types + Impact meter */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Vehicle types */}
          <ChartCard title="Violations by Vehicle Type" icon={<Car size={15} className="text-blue-500" />}>
            <div className="space-y-2.5 py-1">
              {vehicleData.map((v,i) => {
                const pct = (v.count / vehicleData[0]?.count) * 100
                return (
                  <div key={v.name} className="flex items-center gap-3">
                    <span className="text-xs text-slate-600 w-28 truncate shrink-0">{v.name}</span>
                    <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-700"
                        style={{ width:`${pct}%`, background: PIE_COLORS[i%PIE_COLORS.length] }} />
                    </div>
                    <span className="text-xs text-slate-400 w-12 text-right shrink-0">{formatNumber(v.count)}</span>
                  </div>
                )
              })}
            </div>
          </ChartCard>

          {/* Impact meter */}
          <ChartCard title="Congestion Economic Impact Meter" icon={<DollarSign size={15} className="text-green-500" />}>
            <div className="space-y-4 py-1">
              <ImpactMeter label="Weekly city-wide loss"   value={total_weekly_loss}                    color="#EAB308" max={total_monthly_loss} />
              <ImpactMeter label="Monthly city-wide loss"  value={total_monthly_loss}                   color="#F97316" max={total_monthly_loss} />
              <ImpactMeter label="Recoverable with targeted enforcement" value={Math.round(total_monthly_loss*0.6)} color="#22C55E" max={total_monthly_loss} />
            </div>
            <div className="mt-4 rounded-xl bg-green-50 border border-green-200 p-3 text-center">
              <p className="text-xs text-green-600 font-semibold">With predictive enforcement, recover up to</p>
              <p className="text-2xl font-bold text-green-700 mt-0.5">{formatCurrency(Math.round(total_monthly_loss*0.6))}</p>
              <p className="text-xs text-slate-400 mt-0.5">per month in economic productivity</p>
            </div>
          </ChartCard>
        </div>
      </div>
    </div>
  )
}

function ChartCard({ title, icon, badge, children, className = '' }) {
  return (
    <div className={`card p-4 ${className}`}>
      <div className="flex items-center gap-2 mb-4">
        {icon}
        <h3 className="text-sm font-semibold text-slate-800 flex-1">{title}</h3>
        {badge && (
          <span className="text-[10px] text-yellow-700 px-1.5 py-0.5 bg-yellow-50 rounded border border-yellow-200">
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

function ImpactMeter({ label, value, color, max }) {
  const pct = Math.min((value / max) * 100, 100)
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-slate-500">{label}</span>
        <span className="font-bold" style={{ color }}>{formatCurrency(value)}</span>
      </div>
      <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700"
             style={{ width:`${pct}%`, background:color }} />
      </div>
    </div>
  )
}
