import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Circle, Popup, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet.heat'
import {
  AlertTriangle, Clock, TrendingUp, X, MapPin,
  Activity, Car, Zap, ChevronRight, Layers, RefreshCw,
  ThermometerSun, Shield, Train, PartyPopper, Cpu,
  Crosshair, Siren, BadgeCheck, Loader2
} from 'lucide-react'
import { api, severityColor, formatCurrency, formatNumber, areaTypeStyle, roadContextStyle } from '../api'
import SeverityBadge from '../components/SeverityBadge'
import LoadingSpinner from '../components/LoadingSpinner'

const BENGALURU_CENTER = [12.9716, 77.5946]

// ─── Custom pulsing numbered marker ──────────────────────────────────────────
function makeMarkerIcon(label, rank, isAnomaly = false, liveVc = null) {
  const color = severityColor(label)
  const isCritical = label === 'Critical'
  const isHigh = label === 'High'
  const size = isCritical ? 38 : isHigh ? 32 : 26

  const pulseRings = isCritical
    ? `<div style="position:absolute;inset:-14px;border-radius:50%;border:2px solid ${color};opacity:0.5;animation:pulse-ring 1.4s ease-out infinite;"></div>
       <div style="position:absolute;inset:-7px;border-radius:50%;border:2px solid ${color};opacity:0.35;animation:pulse-ring 1.4s ease-out 0.7s infinite;"></div>`
    : isHigh
    ? `<div style="position:absolute;inset:-8px;border-radius:50%;border:1.5px solid ${color};opacity:0.4;animation:pulse-ring 2s ease-out infinite;"></div>`
    : ''

  const anomalyRing = isAnomaly
    ? `<div style="position:absolute;inset:-6px;border-radius:50%;border:2px dashed #e879f9;opacity:0.85;box-shadow:0 0 12px #e879f9aa;"></div>`
    : ''

  // Live Mappls dot — top-right corner, color = current V/C severity
  const liveDotColor = liveVc == null ? null
    : liveVc >= 0.9 ? '#ef4444'
    : liveVc >= 0.7 ? '#f97316'
    : liveVc >= 0.5 ? '#eab308'
    : '#22c55e'
  const liveDot = liveDotColor
    ? `<div style="position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:50%;background:${liveDotColor};border:2px solid #fff;box-shadow:0 0 4px ${liveDotColor}cc;z-index:10;"></div>`
    : ''

  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;transform:translate(-50%,-50%)">
        ${pulseRings}
        ${anomalyRing}
        ${liveDot}
        <div style="
          width:${size}px;height:${size}px;border-radius:50%;
          background:${color};
          border:2.5px solid rgba(255,255,255,0.9);
          box-shadow:0 0 ${isCritical ? 24 : 14}px ${color}99,0 2px 8px rgba(0,0,0,0.3);
          display:flex;align-items:center;justify-content:center;
          font-size:${size <= 26 ? 9 : 12}px;font-weight:800;color:#fff;
          font-family:system-ui,sans-serif;letter-spacing:-0.5px;
        ">${rank}</div>
      </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

// ─── Event venue marker (diamond with calendar glyph) ────────────────────────
function makeEventIcon(risk) {
  const color = risk >= 60 ? '#fb7185' : risk > 0 ? '#fbbf24' : '#94a3b8'
  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative;transform:translate(-50%,-50%)">
        <div style="
          width:22px;height:22px;background:${color};
          border:2px solid rgba(255,255,255,0.9);border-radius:5px;
          transform:rotate(45deg);
          box-shadow:0 0 14px ${color}aa,0 2px 6px rgba(0,0,0,0.3);
          display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(-45deg);font-size:11px;line-height:1;">🎫</span>
        </div>
      </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

// ─── Heatmap layer (uses useMap hook) ────────────────────────────────────────
function HeatLayer({ hour, mode }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    const fetchAndRender = () => {
      const promise = mode === 'congestion'
        ? api.congestionHeatmap()
        : api.heatmap(hour)

      promise.then(({ points }) => {
        if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null }
        if (!points?.length) return

        const lPoints = points.map(p => [p.lat, p.lng, p.intensity])
        const gradient = mode === 'congestion'
          ? { 0.0: '#4B0082', 0.3: '#8B00FF', 0.55: '#FF4500', 0.8: '#FF6347', 1.0: '#FF0000' }
          : { 0.0: '#00cc44', 0.35: '#aaff00', 0.55: '#ffff00', 0.75: '#ff8800', 1.0: '#ff1100' }

        layerRef.current = L.heatLayer(lPoints, {
          radius: 24, blur: 20, maxZoom: 17, max: 1.0,
          gradient,
        }).addTo(map)
        if (layerRef.current._canvas) {
          layerRef.current._canvas.style.opacity = '0.45'
        }
      }).catch(() => {})
    }

    fetchAndRender()
    return () => { if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null } }
  }, [map, hour, mode])

  return null
}

// ─── Mappls live-traffic ground-truth overlay ────────────────────────────────
const MAPPLS_KEY = import.meta.env.VITE_MAPPLS_MAP_KEY
function MapplsTrafficLayer() {
  const map = useMap()
  const layerRef = useRef(null)
  useEffect(() => {
    if (!MAPPLS_KEY) return
    const layer = L.tileLayer(
      `https://apis.mappls.com/advancedmaps/v1/${MAPPLS_KEY}/traffic_tiles/{z}/{x}/{y}.png`,
      { maxZoom: 18, opacity: 0.9, tileSize: 256, crossOrigin: true,
        attribution: '&copy; Mappls (MapmyIndia) live traffic' }
    )
    layer.addTo(map)
    layerRef.current = layer
    return () => { if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null } }
  }, [map])
  return null
}

// ─── Predictive alert ticker ──────────────────────────────────────────────────
function AlertTicker({ predictions }) {
  if (!predictions?.length) return null
  const msg = predictions.map(p => `⚡ ${p.message}`).join('    ·    ')
  return (
    <div className="bg-gradient-to-r from-yellow-100 via-yellow-50 to-yellow-100 border-b border-yellow-300 px-4 py-1.5 overflow-hidden relative">
      <div style={{ display:'inline-block', whiteSpace:'nowrap', animation:'ticker 45s linear infinite' }}
           className="text-xs text-yellow-800 font-medium tracking-wide">
        {msg}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{msg}
      </div>
    </div>
  )
}

// ─── Hotspot Detail Panel ─────────────────────────────────────────────────────
function HotspotPanel({ hotspot, onClose }) {
  if (!hotspot) return null
  const color = severityColor(hotspot.severity_label)

  const losColors = { A:'#16a34a', B:'#65a30d', C:'#ca8a04', D:'#ea580c', E:'#dc2626', F:'#991b1b' }
  const losColor = losColors[hotspot.los_grade] || '#64748b'

  return (
    <div className="absolute top-0 right-0 h-full w-[340px] bg-white/95 backdrop-blur-sm border-l border-slate-200 z-[1000] flex flex-col animate-slide-in overflow-y-auto">
      {/* Colored top stripe */}
      <div style={{ background: `linear-gradient(90deg,${color}20,transparent)` }}
           className="p-4 border-b border-slate-200">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <SeverityBadge label={hotspot.severity_label} size="lg" />
              <span className="text-xs text-slate-400 font-mono">ZONE-{hotspot.zone_id}</span>
            </div>
            <h3 className="text-base font-bold text-slate-800 leading-tight">{hotspot.police_station}</h3>
            {hotspot.location_hint && (
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <MapPin size={10} /> {hotspot.location_hint}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              <AreaTag hotspot={hotspot} />
              <RoadContextTag hotspot={hotspot} />
            </div>
          </div>
          <button onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1">
        {/* Anomaly alert */}
        {hotspot.anomaly_flag && (
          <div className="rounded-xl border border-fuchsia-300 bg-fuchsia-50 p-3 flex items-start gap-2.5">
            <Siren size={16} className="text-fuchsia-500 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <p className="text-xs font-bold text-fuchsia-700 flex items-center gap-1.5">
                AI Anomaly Detected
                <span className="px-1.5 py-px rounded bg-fuchsia-100 text-[9px] font-mono text-fuchsia-600">z={hotspot.anomaly_score}</span>
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">{hotspot.anomaly_desc}</p>
            </div>
          </div>
        )}

        {/* Severity meter */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-500">Severity Score</span>
            <span className="font-bold font-mono" style={{ color }}>{hotspot.severity?.toFixed(1)} / 100</span>
          </div>
          <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full rounded-full"
              style={{
                width: `${hotspot.severity}%`,
                background: `linear-gradient(90deg,#22c55e 0%,#eab308 40%,#f97316 70%,#ef4444 100%)`,
              }}
            />
          </div>
        </div>

        {/* Traffic Engineering KPIs */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-100 px-3 py-2 border-b border-slate-200">
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">
              Traffic Engineering Metrics
            </p>
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-200">
            <MetricCell label="LOS Grade" value={hotspot.los_grade} color={losColor} big />
            <MetricCell label="Capacity Lost" value={`${hotspot.capacity_reduction_pct}%`} color="#ea580c" big />
            <MetricCell label="PCU Blocked/hr" value={`${hotspot.pcu_impacted_per_hour?.toLocaleString()}`} />
            <MetricCell label="Person·hrs Lost" value={`${hotspot.person_hours_lost_daily?.toFixed(0)}/day`} />
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-2">
          <MiniStat icon={Activity} label="Violations" value={formatNumber(hotspot.count)} />
          <MiniStat icon={Clock} label="Peak Hour"
            value={hotspot.peak_hours?.[0] !== undefined ? `${String(hotspot.peak_hours[0]).padStart(2,'0')}:00` : '—'} />
          <MiniStat icon={Car} label="Avg Wt." value={hotspot.avg_vehicle_weight?.toFixed(1)} />
        </div>

        {/* Congestion impact */}
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
          <p className="text-xs text-orange-700 font-semibold mb-2 flex items-center gap-1.5">
            <ThermometerSun size={12} /> Congestion Impact (HCM Proxy)
          </p>
          <div className="space-y-1.5">
            <ImpactRow label="Avg. congestion multiplier" value={`${hotspot.avg_congestion_multiplier}×`} />
            <ImpactRow label="Congestion score (Σ PCU·mult)" value={formatNumber(Math.round(hotspot.total_congestion_score))} />
            <ImpactRow label="Level of Service"
              value={hotspot.los_grade}
              valueStyle={{ color: losColor, fontWeight: 700 }}
            />
          </div>
        </div>

        {/* Economic impact */}
        <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-3">
          <p className="text-xs text-yellow-700 font-semibold mb-2 flex items-center gap-1.5">
            <TrendingUp size={12} /> Economic Loss Estimate
          </p>
          <div className="space-y-1.5">
            <ImpactRow label="Vehicles delayed/day" value={`~${hotspot.vehicles_delayed_daily?.toLocaleString()}`} />
            <ImpactRow label="Daily loss" value={formatCurrency(hotspot.daily_economic_loss)} />
            <ImpactRow label="Weekly loss" value={formatCurrency(hotspot.weekly_economic_loss)} highlight />
            <ImpactRow label="Monthly loss" value={formatCurrency(hotspot.monthly_economic_loss)} />
          </div>
        </div>

        {/* Peak hours */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500 mb-2 flex items-center gap-1.5">
            <Clock size={11} /> Peak Violation Hours (IST)
          </p>
          <div className="flex gap-2 flex-wrap">
            {hotspot.peak_hours?.map((h, i) => (
              <span key={h}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                  i === 0 ? 'bg-red-100 text-red-700 border border-red-300' :
                  i === 1 ? 'bg-orange-100 text-orange-700 border border-orange-300' :
                            'bg-slate-100 text-slate-600 border border-slate-300'
                }`}>
                {String(h).padStart(2,'0')}:00
              </span>
            ))}
          </div>
        </div>

        {/* Top violations */}
        {hotspot.top_violations?.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500 mb-2">Top Violations</p>
            <div className="space-y-2">
              {hotspot.top_violations.map(({ type, count }, i) => {
                const max = hotspot.top_violations[0].count
                return (
                  <div key={i}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-700 truncate flex-1 mr-2">{type}</span>
                      <span className="text-slate-400 shrink-0">{formatNumber(count)}</span>
                    </div>
                    <div className="h-1 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-blue-500"
                        style={{ width: `${(count/max)*100}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Recommended action */}
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
          <p className="text-xs text-blue-600 mb-1.5 font-semibold flex items-center gap-1.5">
            <Shield size={11} /> Recommended Action
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">{hotspot.recommended_action}</p>
        </div>
      </div>
    </div>
  )
}

function MetricCell({ label, value, color, big }) {
  return (
    <div className="p-3 text-center">
      <p className={`font-bold ${big ? 'text-2xl' : 'text-base'}`} style={color ? { color } : {}}>
        {value}
      </p>
      <p className="text-[10px] text-slate-400 mt-0.5">{label}</p>
    </div>
  )
}
function MiniStat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-lg bg-slate-100 border border-slate-200 p-2.5 text-center">
      <Icon size={13} className="text-slate-400 mx-auto mb-1" />
      <p className="text-xs font-bold text-slate-700">{value ?? '—'}</p>
      <p className="text-[10px] text-slate-400">{label}</p>
    </div>
  )
}
function ImpactRow({ label, value, highlight, valueStyle }) {
  return (
    <div className="flex justify-between items-center gap-2">
      <span className="text-xs text-slate-500 flex-1">{label}</span>
      <span className={`text-xs font-semibold shrink-0 ${highlight ? 'text-yellow-700' : 'text-slate-700'}`}
            style={valueStyle}>
        {value}
      </span>
    </div>
  )
}

// ─── Area-type attribution badge ──────────────────────────────────────────────
function AreaTag({ hotspot }) {
  const style = areaTypeStyle(hotspot.area_type)
  const Icon = hotspot.area_type === 'Metro Spillover' ? Train
    : hotspot.area_type === 'Event Venue' ? PartyPopper
    : hotspot.area_type === 'Commercial Area' ? Activity : MapPin
  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${style.bg}`}>
      <Icon size={10} />
      <span>{hotspot.area_type}</span>
      {hotspot.poi_name && (
        <span className="font-normal opacity-70">· {hotspot.poi_name} ({hotspot.poi_distance_m}m)</span>
      )}
    </div>
  )
}

// ─── Road-context badge (intersection / arterial / mid-block) ─────────────────
function RoadContextTag({ hotspot }) {
  if (!hotspot.road_context) return null
  const style = roadContextStyle(hotspot.road_context)
  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${style.bg}`}>
      <Crosshair size={10} />
      <span>{hotspot.road_context}</span>
      {hotspot.intersection_share > 0 && hotspot.road_context === 'Intersection / Signal' && (
        <span className="font-normal opacity-70">· {Math.round(hotspot.intersection_share * 100)}% signal</span>
      )}
    </div>
  )
}

// ─── Mappls ground-truth validation card ─────────────────────────────────────
function ValidationCard({ data, loading, onClose }) {
  const s = data?.summary
  return (
    <div className="absolute top-12 left-1/2 -translate-x-1/2 z-[1100] w-[400px] bg-white border border-emerald-300 rounded-2xl shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-50 border-b border-emerald-200">
        <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
          <BadgeCheck size={14} /> Live Ground-Truth Validation
        </p>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-800"><X size={14} /></button>
      </div>

      {loading ? (
        <div className="p-6 flex flex-col items-center gap-2 text-slate-500">
          <Loader2 size={22} className="animate-spin text-emerald-500" />
          <p className="text-xs">Querying Mappls live traffic per zone…</p>
        </div>
      ) : data?.status === 'credentials_required' ? (
        <div className="p-4 text-xs text-slate-500">
          Mappls OAuth credentials not configured. Add <code className="text-slate-700">MAPPLS_CLIENT_ID</code> + <code className="text-slate-700">MAPPLS_CLIENT_SECRET</code> to <code className="text-slate-700">backend/.env</code>.
        </div>
      ) : s ? (
        <div className="p-4 space-y-3 max-h-[80vh] overflow-y-auto">

          {/* Tier 1 — Confirmation */}
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Tier 1 — Hotspot Confirmation</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
              <p className="text-2xl font-bold text-emerald-700">{s.confirmation_rate}%</p>
              <p className="text-[10px] text-slate-500 mt-0.5">AI hotspots confirmed congested</p>
            </div>
            <div className="rounded-xl bg-orange-50 border border-orange-200 p-3 text-center">
              <p className="text-2xl font-bold text-orange-700">{s.mean_live_congestion_pct}%</p>
              <p className="text-[10px] text-slate-500 mt-0.5">mean live congestion at zones</p>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            {s.confirmed}/{s.zones_checked} AI-flagged zones show real congestion in live Mappls traffic.
            Ranking correlation: <b className="text-slate-600">r = {s.correlation ?? '—'}</b>
          </p>

          {/* Tier 2 — Measured Flow (BPR) */}
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 space-y-2">
            <p className="text-[10px] font-bold text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
              <Activity size={11} /> Tier 2 — Measured Traffic Flow (BPR)
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="bg-white rounded-lg border border-blue-100 p-2 text-center">
                <p className="text-base font-bold text-blue-700">{s.mean_bpr_vc ?? '—'}</p>
                <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">mean V/C ratio</p>
              </div>
              <div className="bg-white rounded-lg border border-blue-100 p-2 text-center">
                <p className="text-base font-bold text-blue-700">{s.total_measured_flow_pcu_hr?.toLocaleString() ?? '—'}</p>
                <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">PCU/hr measured</p>
              </div>
              <div className="bg-white rounded-lg border border-blue-100 p-2 text-center">
                <p className="text-base font-bold text-red-600">{s.total_person_hours_lost_hr ?? '—'}</p>
                <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">person-hrs lost/hr</p>
              </div>
            </div>
            {s.model_vs_measured_pcu_corr != null && (
              <p className="text-[10px] text-blue-600 font-semibold">
                AI model vs. measured flow correlation: r = {s.model_vs_measured_pcu_corr}
              </p>
            )}
            <p className="text-[9px] text-slate-400 leading-relaxed">
              Method: BPR volume-delay inversion on Mappls probe-vehicle travel times.
              V/C = ((t/t₀ − 1) / 0.15)^0.25 · Capacity = 1,800 PCU/hr
            </p>
          </div>

          {/* Per-zone results */}
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {data.results.filter(r => r.live_pct != null).map(r => (
              <div key={r.zone_id} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <div className="flex items-center gap-2 text-xs mb-1">
                  {r.confirmed
                    ? <BadgeCheck size={12} className="text-emerald-500 shrink-0" />
                    : <Crosshair size={12} className="text-slate-400 shrink-0" />}
                  <span className="text-slate-700 truncate flex-1 font-medium">{r.location}</span>
                  <span className="font-mono shrink-0 text-[10px]" style={{ color: r.confirmed ? '#16a34a' : '#94a3b8' }}>
                    {r.live_pct}% live
                  </span>
                </div>
                <div className="flex gap-3 text-[10px] text-slate-500">
                  <span>V/C <b className="text-blue-600">{r.bpr_vc_ratio ?? '—'}</b></span>
                  <span>flow <b className="text-slate-700">{r.measured_flow_pcu_hr?.toLocaleString() ?? '—'} PCU/hr</b></span>
                  <span>delay <b className="text-orange-600">{r.mean_delay_s != null ? `${r.mean_delay_s}s` : '—'}</b>/veh</span>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[9px] text-slate-400 text-center pt-1 border-t border-slate-200">
            Source: Mappls (MapmyIndia) probe-vehicle traffic-aware routing
          </p>
        </div>
      ) : (
        <div className="p-4 text-xs text-slate-500">No live traffic data returned.</div>
      )}
    </div>
  )
}

// ─── Map legend ───────────────────────────────────────────────────────────────
function MapLegend({ mode }) {
  const items = mode === 'congestion'
    ? [{ color: '#7f1d1d', label:'Critical congestion' }, { color: '#FF4500', label:'High' }, { color: '#8B00FF', label:'Moderate' }]
    : [{ color: '#ff1100', label:'High density' }, { color: '#ff8800', label:'Medium' }, { color: '#00cc44', label:'Low' }]
  return (
    <div className="absolute bottom-6 left-3 z-[900] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-2.5 text-xs shadow-sm">
      <p className="text-slate-400 uppercase tracking-widest text-[9px] mb-2 font-semibold">
        {mode === 'congestion' ? 'Congestion Intensity' : 'Violation Density'}
      </p>
      {items.map(({ color, label }) => (
        <div key={label} className="flex items-center gap-2 mb-1">
          <span className="w-3 h-3 rounded-sm" style={{ background: color }} />
          <span className="text-slate-600">{label}</span>
        </div>
      ))}
      <div className="mt-1.5 pt-1.5 border-t border-slate-200">
        {[['Critical','#EF4444'],['High','#F97316'],['Medium','#EAB308'],['Low','#22C55E']].map(([l,c]) => (
          <div key={l} className="flex items-center gap-2 mb-0.5">
            <span className="w-3 h-3 rounded-full border border-white/50" style={{ background: c }} />
            <span className="text-slate-600">{l} zone</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function CommandView() {
  const [hotspots, setHotspots] = useState([])
  const [predictions, setPredictions] = useState([])
  const [events, setEvents] = useState([])
  const [modelR2, setModelR2] = useState(null)
  const [selectedHotspot, setSelectedHotspot] = useState(null)
  const [selectedHour, setSelectedHour] = useState(-1)
  const [loading, setLoading] = useState(true)
  const [heatmapMode, setHeatmapMode] = useState('violations') // 'violations' | 'congestion' | 'off'
  const [showCongestionCircles, setShowCongestionCircles] = useState(true)
  const [showMarkers, setShowMarkers] = useState(true)
  const [showEvents, setShowEvents] = useState(false)
  const [showMapplsTraffic, setShowMapplsTraffic] = useState(false)
  const [validation, setValidation] = useState(null)
  const [validating, setValidating] = useState(false)
  const [showValidation, setShowValidation] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(Date.now())
  const [liveData, setLiveData]       = useState(null)
  const [showLiveCircles, setShowLiveCircles] = useState(true)

  // Poll live congestion every 5 min (aligned with backend polling cycle)
  useEffect(() => {
    const fetchLive = () => api.liveCongestion().then(setLiveData).catch(() => {})
    fetchLive()
    const id = setInterval(fetchLive, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [])

  const runValidation = useCallback(() => {
    setShowValidation(true)
    setValidating(true)
    api.validateCongestion(8)
      .then(setValidation)
      .catch(() => setValidation(null))
      .finally(() => setValidating(false))
  }, [])

  const load = useCallback(() => {
    Promise.all([api.hotspots(), api.predictions(), api.eventZones()])
      .then(([hs, pred, ev]) => {
        setHotspots(hs.hotspots || [])
        setPredictions(pred.predictions || [])
        setModelR2(pred.model_r2 ?? null)
        setEvents(ev.events || [])
        setLastRefresh(Date.now())
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  // Auto-refresh every 60 s
  useEffect(() => {
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [load])

  const handleMarkerClick = useCallback(h => setSelectedHotspot(h), [])

  const top10 = useMemo(() => hotspots.slice(0, 10), [hotspots])
  const rest  = useMemo(() => hotspots.slice(10), [hotspots])

  // Map from zone_id → live zone data (only zones with a reading)
  const liveZoneMap = useMemo(() => {
    if (!liveData?.zones) return {}
    return Object.fromEntries(
      liveData.zones.filter(z => z.latest).map(z => [z.zone_id, z])
    )
  }, [liveData])
  const hasLiveData = Object.keys(liveZoneMap).length > 0
  const anomalyZones = useMemo(
    () => hotspots.filter(h => h.anomaly_flag).sort((a, b) => b.anomaly_score - a.anomaly_score),
    [hotspots]
  )
  const secsSince = Math.round((Date.now() - lastRefresh) / 1000)

  return (
    <div className="flex flex-col h-full">
      {/* Alert ticker */}
      <AlertTicker predictions={predictions} />

      {/* Map controls bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-3 flex-wrap">
        {/* Layer toggles */}
        <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-1 border border-slate-200">
          <Layers size={13} className="text-slate-500 ml-1" />
          {[
            { key: 'violations', label: 'Violations' },
            { key: 'congestion', label: 'Congestion' },
            { key: 'off',        label: 'Off' },
          ].map(({ key, label }) => (
            <button key={key}
              onClick={() => setHeatmapMode(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                heatmapMode === key
                  ? key === 'congestion'
                    ? 'bg-purple-100 text-purple-700 border border-purple-300'
                    : key === 'violations'
                    ? 'bg-blue-100 text-blue-700 border border-blue-300'
                    : 'bg-slate-200 text-slate-700'
                  : 'text-slate-500 hover:text-slate-700'
              }`}>
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" checked={showCongestionCircles}
            onChange={e => setShowCongestionCircles(e.target.checked)}
            className="w-3 h-3 accent-orange-500" />
          <span className="text-xs text-slate-600">Congestion Radius</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" checked={showMarkers}
            onChange={e => setShowMarkers(e.target.checked)}
            className="w-3 h-3 accent-blue-500" />
          <span className="text-xs text-slate-600">Zone Markers</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input type="checkbox" checked={showEvents}
            onChange={e => setShowEvents(e.target.checked)}
            className="w-3 h-3 accent-rose-500" />
          <span className="text-xs text-slate-600 flex items-center gap-1">
            <PartyPopper size={11} className="text-rose-500" /> Event Venues
          </span>
        </label>

        {MAPPLS_KEY && (
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input type="checkbox" checked={showMapplsTraffic}
              onChange={e => setShowMapplsTraffic(e.target.checked)}
              className="w-3 h-3 accent-emerald-500" />
            <span className="text-xs text-slate-600 flex items-center gap-1">
              <Activity size={11} className="text-emerald-500" /> Mappls Live Traffic
            </span>
          </label>
        )}

        {hasLiveData && (
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input type="checkbox" checked={showLiveCircles}
              onChange={e => setShowLiveCircles(e.target.checked)}
              className="w-3 h-3 accent-blue-500" />
            <span className="text-xs text-slate-600 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse inline-block shrink-0" />
              Live V/C Zones
            </span>
          </label>
        )}

        {/* Hour slider */}
        <div className="flex items-center gap-2 flex-1 max-w-56">
          <Clock size={12} className="text-slate-400 shrink-0" />
          <input type="range" min={-1} max={23} value={selectedHour}
            onChange={e => setSelectedHour(+e.target.value)}
            className="flex-1 h-1 accent-blue-500"
            disabled={heatmapMode !== 'violations'}
          />
          <span className="text-xs text-slate-500 font-mono w-16 shrink-0">
            {selectedHour === -1 ? 'All hrs' : `${String(selectedHour).padStart(2,'0')}:00`}
          </span>
        </div>

        {/* Mappls ground-truth validation */}
        <button onClick={runValidation} disabled={validating}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors disabled:opacity-50">
          {validating ? <Loader2 size={12} className="animate-spin" /> : <BadgeCheck size={12} />}
          Validate vs Live Traffic
        </button>

        {/* Model badge + refresh indicator */}
        <div className="ml-auto flex items-center gap-3">
          {modelR2 != null && (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-emerald-300 bg-emerald-50 text-[10px] font-semibold text-emerald-700"
                  title="RandomForest demand-forecasting model accuracy (R²)">
              <Cpu size={10} /> Forecast R²={modelR2}
            </span>
          )}
          <button onClick={load} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 transition-colors">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            {secsSince}s ago
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-1 relative overflow-hidden">
        {/* ── Map ─────────────────────────────────────────── */}
        <div className="flex-1 relative">
          {loading ? (
            <div className="h-full flex items-center justify-center">
              <LoadingSpinner message="Processing 298,450 violation records..." />
            </div>
          ) : (
            <MapContainer
              center={BENGALURU_CENTER}
              zoom={12}
              className="w-full h-full z-0"
              zoomControl
            >
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>'
                maxZoom={19}
              />

              {/* Heatmap layer */}
              {heatmapMode !== 'off' && (
                <HeatLayer
                  hour={heatmapMode === 'violations' ? selectedHour : -1}
                  mode={heatmapMode}
                />
              )}

              {/* Mappls live-traffic ground-truth overlay */}
              {showMapplsTraffic && <MapplsTrafficLayer />}

              {/* Congestion impact radius circles */}
              {showCongestionCircles && hotspots.map(h => (
                <Circle
                  key={`cong-${h.zone_id}`}
                  center={[h.lat, h.lng]}
                  radius={h.congestion_radius_m || 400}
                  pathOptions={{
                    color: severityColor(h.severity_label),
                    fillColor: severityColor(h.severity_label),
                    fillOpacity: h.severity_label === 'Critical' ? 0.10 : 0.05,
                    weight: 1,
                    opacity: h.severity_label === 'Critical' ? 0.5 : 0.25,
                    dashArray: '6 4',
                  }}
                />
              ))}

              {/* Mappls live V/C circles — real measured traffic from route_adv BPR */}
              {showLiveCircles && Object.entries(liveZoneMap).map(([zid, z]) => {
                const vc    = z.latest.vc
                const color = vc >= 0.9 ? '#ef4444' : vc >= 0.7 ? '#f97316' : vc >= 0.5 ? '#eab308' : '#22c55e'
                return (
                  <Circle
                    key={`live-${zid}`}
                    center={[z.lat, z.lng]}
                    radius={220}
                    pathOptions={{
                      color,
                      fillColor: color,
                      fillOpacity: 0.22,
                      weight: 2.5,
                      opacity: 0.9,
                    }}
                  >
                    <Tooltip sticky direction="top" offset={[0, -8]}>
                      <span style={{ fontSize: 11, fontWeight: 700, color }}>
                        Mappls Live · V/C {vc.toFixed(2)} · {z.latest.congestion_pct}% congested
                      </span>
                    </Tooltip>
                    <Popup className="light-popup" closeButton={false}>
                      <div className="text-xs p-1 min-w-[210px]">
                        <div className="font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full animate-pulse shrink-0" style={{ background: color }} />
                          Mappls Live Traffic Data
                        </div>
                        <div className="space-y-0.5 text-slate-600">
                          <div><b className="text-slate-800">{z.location}</b></div>
                          <div>V/C Ratio: <b style={{ color }}>{vc.toFixed(3)}</b></div>
                          <div>Measured Flow: <b>{z.latest.flow_pcu_hr.toLocaleString()} PCU/hr</b></div>
                          <div>Live Congestion: <b>{z.latest.congestion_pct}%</b></div>
                          <div>Avg Vehicle Delay: <b>{z.latest.delay_s}s</b></div>
                          {z.trend && <div>Trend: <b className={z.trend === 'up' ? 'text-red-600' : z.trend === 'down' ? 'text-green-600' : 'text-slate-500'}>
                            {z.trend === 'up' ? '↑ Worsening' : z.trend === 'down' ? '↓ Improving' : '→ Stable'}
                          </b></div>}
                        </div>
                        <div className="mt-1.5 pt-1 border-t border-slate-200 text-[9px] text-slate-400">
                          {relTime(z.latest.ts)} · route_adv N-S + E-W BPR measurement
                        </div>
                      </div>
                    </Popup>
                  </Circle>
                )
              })}

              {/* Top 10 numbered markers */}
              {showMarkers && top10.map((h, idx) => {
                const lz = liveZoneMap[h.zone_id]
                return (
                <Marker
                  key={h.zone_id}
                  position={[h.lat, h.lng]}
                  icon={makeMarkerIcon(h.severity_label, idx + 1, h.anomaly_flag, lz?.latest?.vc ?? null)}
                  eventHandlers={{ click: () => handleMarkerClick(h) }}
                >
                  <Popup className="light-popup" closeButton={false}>
                    <div className="text-xs p-1 min-w-[160px]">
                      <div className="font-bold text-slate-800 mb-0.5">{h.police_station}</div>
                      <div className="text-slate-600">Severity: <b>{h.severity}</b></div>
                      <div className="text-slate-600">LOS Grade: <b>{h.los_grade}</b></div>
                      <div className="text-slate-600">Violations: <b>{h.count?.toLocaleString()}</b></div>
                      {lz?.latest && (() => {
                        const vc = lz.latest.vc
                        const color = vc >= 0.9 ? '#ef4444' : vc >= 0.7 ? '#f97316' : vc >= 0.5 ? '#eab308' : '#22c55e'
                        return (
                          <div className="mt-1 pt-1 border-t border-slate-200">
                            <div className="text-[9px] text-slate-400 mb-0.5">MAPPLS LIVE</div>
                            <div style={{ color }} className="font-bold">
                              V/C {vc.toFixed(2)} · {lz.latest.congestion_pct}% congested
                            </div>
                            <div className="text-slate-500">{lz.latest.flow_pcu_hr.toLocaleString()} PCU/hr measured</div>
                          </div>
                        )
                      })()}
                    </div>
                  </Popup>
                </Marker>
                )
              })}

              {/* Remaining zones — smaller dot markers */}
              {showMarkers && rest.map(h => {
                const color = severityColor(h.severity_label)
                const icon = L.divIcon({
                  className: '',
                  html: `<div style="width:10px;height:10px;border-radius:50%;background:${color};border:1.5px solid rgba(255,255,255,0.8);box-shadow:0 0 6px ${color}80;transform:translate(-50%,-50%)"></div>`,
                  iconSize: [0, 0],
                  iconAnchor: [0, 0],
                })
                return (
                  <Marker key={h.zone_id} position={[h.lat, h.lng]} icon={icon}
                    eventHandlers={{ click: () => handleMarkerClick(h) }} />
                )
              })}

              {/* Event venue overlay */}
              {showEvents && events.map((e, i) => (
                <Marker
                  key={`evt-${i}`}
                  position={[e.lat, e.lng]}
                  icon={makeEventIcon(e.max_severity)}
                  zIndexOffset={500}
                >
                  <Popup className="light-popup" closeButton={false}>
                    <div className="text-xs p-1 min-w-[180px]">
                      <div className="font-bold text-slate-800 mb-0.5">🎫 {e.name}</div>
                      <div className="text-slate-600 mb-1">{e.description}</div>
                      <div className="text-slate-600">Nearby hotspots: <b>{e.nearby_hotspots}</b></div>
                      {e.top_zone && (
                        <div className="text-slate-600">Worst zone: <b>{e.top_zone}</b> (sev {e.max_severity})</div>
                      )}
                      <div className="mt-1 font-semibold" style={{ color: e.max_severity >= 60 ? '#dc2626' : '#d97706' }}>
                        {e.surge_note}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Map legend */}
              <MapLegend mode={heatmapMode === 'off' ? 'violations' : heatmapMode} />

              {/* Mappls ground-truth note */}
              {showMapplsTraffic && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[900] bg-white/90 backdrop-blur-sm border border-emerald-300 rounded-full px-3 py-1.5 text-xs text-emerald-700 flex items-center gap-2 pointer-events-none">
                  <Activity size={12} className="animate-pulse" />
                  Mappls live traffic — ground-truth validation overlay
                </div>
              )}
            </MapContainer>
          )}

          {/* Detail panel overlaid on map */}
          <div className="absolute inset-y-0 right-0 pointer-events-none" style={{ zIndex: 1000 }}>
            <div className="pointer-events-auto h-full">
              <HotspotPanel hotspot={selectedHotspot} onClose={() => setSelectedHotspot(null)} />
            </div>
          </div>

          {/* Mappls ground-truth validation card */}
          {showValidation && (
            <ValidationCard data={validation} loading={validating}
              onClose={() => setShowValidation(false)} />
          )}
        </div>

        {/* ── Right sidebar: hotspot list ─────────────── */}
        {!selectedHotspot && (
          <div className="w-72 bg-white border-l border-slate-200 flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between mb-0.5">
                <h3 className="text-sm font-bold text-slate-800">Hotspot Zones</h3>
                <span className="text-[10px] text-slate-400 font-mono">{hotspots.length} DETECTED</span>
              </div>
              <p className="text-xs text-slate-400">Click a zone or marker to analyse</p>
            </div>

            {/* Anomaly Watch */}
            {anomalyZones.length > 0 && (
              <div className="px-3 py-2.5 border-b border-fuchsia-200 bg-fuchsia-50">
                <p className="text-[10px] text-fuchsia-600 uppercase tracking-widest mb-2 flex items-center gap-1 font-semibold">
                  <Siren size={11} className="animate-pulse" /> AI Anomaly Watch · {anomalyZones.length}
                </p>
                <div className="space-y-1">
                  {anomalyZones.slice(0, 3).map(h => (
                    <button key={h.zone_id} onClick={() => handleMarkerClick(h)}
                      className="w-full flex items-center gap-2 text-left rounded-md px-1.5 py-1 hover:bg-fuchsia-100 transition-colors">
                      <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500 shrink-0" />
                      <span className="text-[11px] text-slate-700 truncate flex-1">{h.police_station}</span>
                      <span className="text-[10px] font-mono text-fuchsia-600 shrink-0">+{h.anomaly_excess}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Zone list */}
            <div className="flex-1 overflow-y-auto">
              {hotspots.slice(0, 25).map((h, idx) => {
                const color = severityColor(h.severity_label)
                const losColors = { A:'#16a34a', B:'#65a30d', C:'#ca8a04', D:'#ea580c', E:'#dc2626', F:'#991b1b' }
                return (
                  <button key={h.zone_id} onClick={() => handleMarkerClick(h)}
                    className="w-full text-left px-3 py-2.5 border-b border-slate-200 hover:bg-slate-50 transition-colors group">
                    <div className="flex items-start gap-2.5">
                      {/* Rank badge */}
                      <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5"
                        style={{ background: '#ffffff', color, border: `1.5px solid ${color}` }}>
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-slate-700 truncate flex-1 flex items-center gap-1">
                            {h.anomaly_flag && <Siren size={11} className="text-fuchsia-500 shrink-0" />}
                            {h.police_station}
                          </span>
                          <SeverityBadge label={h.severity_label} />
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">{h.location_hint || 'Bengaluru'}</p>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {h.area_type && h.area_type !== 'Residential / Mixed' && (
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold border ${areaTypeStyle(h.area_type).bg}`}>
                              {areaTypeStyle(h.area_type).short}
                            </span>
                          )}
                          {h.road_context && h.road_context !== 'Mid-block Street' && (
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold border ${roadContextStyle(h.road_context).bg}`}>
                              {roadContextStyle(h.road_context).short}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-[11px] text-slate-400">
                            <b className="text-slate-700">{formatNumber(h.count)}</b> violations
                          </span>
                          <span className="text-[11px] font-mono"
                            style={{ color: losColors[h.los_grade] }}>
                            LOS {h.los_grade}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {h.capacity_reduction_pct}% cap↓
                          </span>
                        </div>
                      </div>
                      <ChevronRight size={13} className="text-slate-300 group-hover:text-slate-600 shrink-0 mt-1 transition-colors" />
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Live Flow Monitor */}
            <LiveMonitor data={liveData} />

            {/* Predictions footer */}
            {predictions.length > 0 && (
              <div className="border-t border-slate-200 p-3 bg-yellow-50">
                <p className="text-[10px] text-yellow-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                  <Cpu size={10} className="animate-pulse" /> AI Forecast · Next Surges
                </p>
                <div className="space-y-2">
                  {predictions.slice(0, 4).map((p, i) => {
                    const risk = Math.round((p.risk_probability ?? 0) * 100)
                    const riskColor = risk >= 80 ? '#ef4444' : risk >= 55 ? '#f97316' : '#eab308'
                    return (
                      <div key={i}>
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="text-xs text-slate-600 truncate flex-1">{p.location}</span>
                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            <span className="font-mono text-[10px] text-yellow-700">
                              {String(p.predicted_hour).padStart(2,'0')}:00
                            </span>
                            <span className="text-[10px] text-slate-400">+{p.hours_until}h</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1 flex-1 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${risk}%`, background: riskColor }} />
                          </div>
                          <span className="text-[9px] font-mono shrink-0" style={{ color: riskColor }}>{risk}%</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Live monitor helpers ─────────────────────────────────────────────────────
function vcColor(vc) {
  if (vc == null) return '#94a3b8'
  if (vc >= 0.9)  return '#ef4444'
  if (vc >= 0.7)  return '#f97316'
  if (vc >= 0.5)  return '#eab308'
  return '#22c55e'
}

function relTime(ts) {
  if (!ts) return null
  const diff = Math.round((Date.now() - new Date(ts)) / 1000)
  if (diff < 30)   return 'just now'
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`
  return `${Math.round(diff / 3600)}h ago`
}

function Sparkline({ history, color }) {
  if (!history?.length) return null
  const W = 52, H = 16
  const vals = history.map(d => d.vc)
  const max  = Math.max(...vals, 0.1)
  const pts  = vals.map((v, i) => {
    const x = (i / Math.max(vals.length - 1, 1)) * W
    const y = H - (v / max) * (H - 3) - 1
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  const lx = W
  const ly = H - (vals[vals.length - 1] / max) * (H - 3) - 1
  return (
    <svg width={W} height={H} className="overflow-visible shrink-0">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5}
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={2} fill={color} />
    </svg>
  )
}

function LiveMonitor({ data }) {
  if (!data) return null

  if (data.status === 'credentials_required') return (
    <div className="border-t border-slate-200 px-3 py-2 bg-slate-50">
      <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
        <Activity size={10} /> Live monitor — configure Mappls credentials to enable
      </p>
    </div>
  )

  const active    = data.zones?.filter(z => z.latest) || []
  const isPending = active.length === 0

  return (
    <div className="border-t border-blue-200 bg-blue-50 shrink-0">
      {/* Header */}
      <div className="px-3 py-2 flex items-center justify-between">
        <p className="text-[10px] font-bold text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse inline-block" />
          Live Flow Monitor
        </p>
        {data.last_poll
          ? <span className="text-[9px] text-slate-400 font-mono">{relTime(data.last_poll)}</span>
          : <span className="text-[9px] text-slate-400">polling soon…</span>
        }
      </div>

      {isPending ? (
        <div className="px-3 pb-2.5 flex items-center gap-2 text-[10px] text-slate-400">
          <Loader2 size={11} className="animate-spin text-blue-400" />
          First Mappls poll fires ~15 s after server start
        </div>
      ) : (
        <div className="pb-0.5">
          {active.slice(0, 5).map(z => {
            const vc    = z.latest?.vc ?? null
            const color = vcColor(vc)
            const pct   = Math.min(((vc ?? 0) / 1.0) * 100, 100)
            const trendIcon = z.trend === 'up' ? '↑' : z.trend === 'down' ? '↓' : '→'
            const trendCls  = z.trend === 'up'
              ? 'text-red-500' : z.trend === 'down' ? 'text-green-600' : 'text-slate-400'
            return (
              <div key={z.zone_id} className="px-3 py-1.5 border-b border-blue-100 last:border-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-semibold text-slate-700 truncate flex-1">
                    {z.location.length > 20 ? z.location.slice(0, 18) + '…' : z.location}
                  </span>
                  <span className={`text-[10px] font-bold shrink-0 ${trendCls}`}>{trendIcon}</span>
                  <Sparkline history={z.history} color={color} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-blue-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700"
                         style={{ width: `${pct}%`, background: color }} />
                  </div>
                  <span className="text-[9px] font-mono shrink-0 w-[4.5rem] text-right"
                        style={{ color }}>
                    {vc != null ? `V/C ${vc.toFixed(2)}` : '—'} · {z.latest?.congestion_pct ?? '—'}%
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
