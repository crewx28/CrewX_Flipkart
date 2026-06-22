import { useState, useEffect, useRef, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Circle, Popup, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  Activity, Clock, Wifi, WifiOff, RefreshCw,
  TrendingUp, TrendingDown, Minus, AlertTriangle, Car
} from 'lucide-react'
import { api } from '../api'

const BENGALURU_CENTER = [12.9716, 77.5946]
const MAPPLS_KEY       = import.meta.env.VITE_MAPPLS_MAP_KEY
const POLL_INTERVAL    = 300   // seconds — matches backend cycle

// ── Colour helpers ────────────────────────────────────────────────────────────
function vcColor(vc) {
  if (vc == null) return '#94a3b8'
  if (vc >= 0.9)  return '#ef4444'
  if (vc >= 0.7)  return '#f97316'
  if (vc >= 0.5)  return '#eab308'
  return '#22c55e'
}
function vcLabel(vc) {
  if (vc == null) return 'No data'
  if (vc >= 0.9)  return 'Critical'
  if (vc >= 0.7)  return 'Heavy'
  if (vc >= 0.5)  return 'Moderate'
  return 'Free Flow'
}
function relTime(ts) {
  if (!ts) return null
  const diff = Math.round((Date.now() - new Date(ts)) / 1000)
  if (diff < 30)   return 'just now'
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`
  return `${Math.round(diff / 3600)}h ago`
}

// ── Parking-jam classification ────────────────────────────────────────────────
// A "jam" requires BOTH elevated parking violation severity (historical) AND
// elevated live V/C from Mappls (confirming congestion is happening right now).
function jamStatus(severity, vc) {
  if (vc == null) return null
  if (vc >= 0.7 && severity >= 65) return 'SEVERE'
  if (vc >= 0.5 && severity >= 45) return 'JAM'
  if (vc >= 0.35)                  return 'BUILDING'
  return null
}
const JAM_COLOR = { SEVERE: '#dc2626', JAM: '#ea580c', BUILDING: '#ca8a04' }
const JAM_BG    = { SEVERE: '#fef2f2', JAM: '#fff7ed', BUILDING: '#fefce8' }
const JAM_BORDER = { SEVERE: '#fca5a5', JAM: '#fdba74', BUILDING: '#fde68a' }

// ── Parking jam DivIcon marker ────────────────────────────────────────────────
function makeJamIcon(status) {
  const color  = JAM_COLOR[status]
  const pulse1 = status === 'SEVERE'
    ? `<div style="position:absolute;inset:-16px;border-radius:50%;border:2px solid ${color};opacity:0.45;animation:pulse-ring 1.2s ease-out infinite;"></div>
       <div style="position:absolute;inset:-8px;border-radius:50%;border:2px solid ${color};opacity:0.3;animation:pulse-ring 1.2s ease-out 0.6s infinite;"></div>`
    : status === 'JAM'
    ? `<div style="position:absolute;inset:-12px;border-radius:50%;border:1.5px solid ${color};opacity:0.4;animation:pulse-ring 1.8s ease-out infinite;"></div>`
    : ''
  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative;transform:translate(-50%,-100%) translateY(-6px)">
        ${pulse1}
        <div style="
          background:${color};
          color:#fff;
          border-radius:7px;
          padding:4px 9px 4px 7px;
          font-size:10px;font-weight:900;letter-spacing:0.4px;
          box-shadow:0 3px 14px ${color}66,0 1px 4px rgba(0,0,0,0.25);
          border:2px solid rgba(255,255,255,0.9);
          white-space:nowrap;font-family:system-ui,sans-serif;
          display:flex;align-items:center;gap:5px;
        ">
          <span style="font-size:13px;line-height:1;">🅿</span>
          ${status === 'BUILDING' ? 'BUILDING' : status + ' JAM'}
        </div>
        <div style="
          width:0;height:0;
          border-left:5px solid transparent;
          border-right:5px solid transparent;
          border-top:6px solid ${color};
          margin:0 auto;
        "></div>
      </div>`,
    iconSize:   [0, 0],
    iconAnchor: [0, 0],
  })
}

// ── Mappls live traffic tile overlay ─────────────────────────────────────────
function MapplsTrafficLayer() {
  const map      = useMap()
  const layerRef = useRef(null)
  useEffect(() => {
    if (!MAPPLS_KEY) return
    const layer = L.tileLayer(
      `https://apis.mappls.com/advancedmaps/v1/${MAPPLS_KEY}/traffic_tiles/{z}/{x}/{y}.png`,
      { maxZoom: 18, opacity: 0.88, tileSize: 256, crossOrigin: true,
        attribution: '&copy; <a href="https://www.mappls.com">Mappls</a> live traffic' }
    )
    layer.addTo(map)
    layerRef.current = layer
    return () => { if (layerRef.current) { map.removeLayer(layerRef.current); layerRef.current = null } }
  }, [map])
  return null
}

// ── Tiny sparkline SVG ────────────────────────────────────────────────────────
function Sparkline({ history, color }) {
  if (!history?.length) return <span className="text-slate-300 text-[10px]">—</span>
  const W = 60, H = 20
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

// ── Countdown to next poll ────────────────────────────────────────────────────
function NextPollCountdown({ lastPollTs }) {
  const [secs, setSecs] = useState(null)
  useEffect(() => {
    if (!lastPollTs) return
    const update = () => {
      const elapsed   = Math.round((Date.now() - new Date(lastPollTs)) / 1000)
      const remaining = Math.max(0, POLL_INTERVAL - elapsed)
      setSecs(remaining)
    }
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [lastPollTs])
  if (secs == null) return null
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return (
    <span className="font-mono text-[10px] text-slate-400">
      next poll {m}:{String(s).padStart(2, '0')}
    </span>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function LiveTraffic() {
  const [liveData,  setLiveData]  = useState(null)
  const [hotspots,  setHotspots]  = useState([])
  const [loading,   setLoading]   = useState(true)
  const [selected,  setSelected]  = useState(null)
  const [jamTab,    setJamTab]    = useState(false)  // sidebar tab: false=zones, true=jams

  const hasTileKey    = !!MAPPLS_KEY
  const hasLiveZones  = !!liveData && liveData.status === 'ok'
  const noCredentials = !!liveData && liveData.status === 'credentials_required'

  // Fetch hotspot severity data once (needed for jam classification)
  useEffect(() => {
    api.hotspots(20).then(d => setHotspots(d.hotspots || [])).catch(() => {})
  }, [])

  // Poll live Mappls data every 5 minutes
  useEffect(() => {
    const fetchLive = () =>
      api.liveCongestion()
        .then(d => { setLiveData(d); setLoading(false) })
        .catch(() => setLoading(false))
    fetchLive()
    const id = setInterval(fetchLive, POLL_INTERVAL * 1000)
    return () => clearInterval(id)
  }, [])

  // Zones with a live reading
  const zones = useMemo(() =>
    (liveData?.zones || []).filter(z => z.latest),
    [liveData]
  )

  // Hotspot lookup by zone_id
  const hotspotMap = useMemo(() =>
    Object.fromEntries(hotspots.map(h => [h.zone_id, h])),
    [hotspots]
  )

  // Parking-jam zones: cross-reference live V/C with parking severity
  const jamZones = useMemo(() => {
    return zones
      .map(z => {
        const h      = hotspotMap[z.zone_id]
        const severity = h?.severity ?? 0
        const vc     = z.latest.vc
        const status = jamStatus(severity, vc)
        if (!status) return null
        const jamScore = (severity / 100) * 0.45 + vc * 0.55
        return { ...z, status, jamScore, severity, severity_label: h?.severity_label,
                 capacity_reduction_pct: h?.capacity_reduction_pct,
                 pcu_impacted_per_hour:  h?.pcu_impacted_per_hour }
      })
      .filter(Boolean)
      .sort((a, b) => b.jamScore - a.jamScore)
  }, [zones, hotspotMap])

  const severeCount   = jamZones.filter(j => j.status === 'SEVERE').length
  const jamCount      = jamZones.filter(j => j.status === 'JAM').length
  const lastPoll      = liveData?.last_poll ?? null
  const isOnline      = hasTileKey || hasLiveZones

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Top status bar ────────────────────────────────────────────── */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full shrink-0 ${isOnline ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
          <span className={`text-xs font-bold tracking-wider ${isOnline ? 'text-green-600' : 'text-slate-400'}`}>
            {isOnline ? 'LIVE' : 'OFFLINE'}
          </span>
        </div>

        <span className="text-slate-300">·</span>
        <span className="text-xs font-semibold text-slate-700">Mappls Live Traffic · Bengaluru</span>

        {hasTileKey && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
            <Wifi size={10} /> Traffic Tile Overlay
          </span>
        )}
        {hasLiveZones && (
          <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-300 text-[10px] font-semibold text-blue-700 flex items-center gap-1">
            <Activity size={10} className="animate-pulse" /> {zones.length} zones measured
          </span>
        )}

        {/* Parking jam count badge */}
        {jamZones.length > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-300 text-[10px] font-bold text-red-700 flex items-center gap-1.5 animate-pulse">
            🅿 {severeCount > 0 ? `${severeCount} SEVERE` : ''}{severeCount > 0 && jamCount > 0 ? ' · ' : ''}{jamCount > 0 ? `${jamCount} JAM` : ''}{severeCount === 0 && jamCount === 0 ? `${jamZones.length} BUILDING` : ''} — Parking Induced
          </span>
        )}

        <div className="ml-auto flex items-center gap-3">
          {lastPoll && (
            <>
              <span className="text-[10px] text-slate-400">
                <Clock size={10} className="inline mr-1" />updated {relTime(lastPoll)}
              </span>
              <NextPollCountdown lastPollTs={lastPoll} />
            </>
          )}
          {noCredentials && !hasTileKey && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-700">
              <WifiOff size={12} /> Configure Mappls credentials in <code className="font-mono">.env</code>
            </span>
          )}
        </div>
      </div>

      {/* ── Main: map + panel ─────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden relative">

        {/* ── MAP ───────────────────────────────────────────────────── */}
        <div className="flex-1 relative">
          <MapContainer center={BENGALURU_CENTER} zoom={12} className="w-full h-full z-0" zoomControl>
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>'
              maxZoom={19}
            />

            {/* Mappls live traffic heatmap tiles */}
            <MapplsTrafficLayer />

            {/* ── Parking jam aura rings (bottom layer) ───────────────── */}
            {jamZones.map(j => {
              const color = JAM_COLOR[j.status]
              const isSevere = j.status === 'SEVERE'
              return (
                <Circle
                  key={`jam-aura-${j.zone_id}`}
                  center={[j.lat, j.lng]}
                  radius={isSevere ? 420 : j.status === 'JAM' ? 360 : 300}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: isSevere ? 0.12 : 0.07,
                    weight: isSevere ? 2.5 : 1.5,
                    opacity: isSevere ? 0.7 : 0.45,
                    dashArray: isSevere ? undefined : '8 5',
                  }}
                />
              )
            })}

            {/* ── Live V/C measurement circles ────────────────────────── */}
            {zones.map(z => {
              const vc    = z.latest.vc
              const color = vcColor(vc)
              const isSel = selected === z.zone_id
              const h     = hotspotMap[z.zone_id]
              return (
                <Circle
                  key={z.zone_id}
                  center={[z.lat, z.lng]}
                  radius={isSel ? 270 : 210}
                  eventHandlers={{ click: () => setSelected(isSel ? null : z.zone_id) }}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: isSel ? 0.35 : 0.22,
                    weight: isSel ? 3 : 2.5,
                    opacity: 0.9,
                  }}
                >
                  <Tooltip sticky direction="top" offset={[0, -8]}>
                    <div style={{ fontSize: 11 }}>
                      <b style={{ color }}>{z.location}</b>
                      <br />V/C {vc.toFixed(2)} · {vcLabel(vc)} · {z.latest.congestion_pct}% congested
                    </div>
                  </Tooltip>
                  <Popup closeButton={false}>
                    <div className="text-xs p-1 min-w-[220px]">
                      <div className="font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full animate-pulse shrink-0" style={{ background: color }} />
                        {z.location}
                      </div>
                      <div className="space-y-0.5 text-slate-600">
                        <div className="flex justify-between"><span>V/C Ratio</span><b style={{ color }}>{vc.toFixed(3)}</b></div>
                        <div className="flex justify-between"><span>Status</span><b style={{ color }}>{vcLabel(vc)}</b></div>
                        <div className="flex justify-between"><span>Measured Flow</span><b>{z.latest.flow_pcu_hr.toLocaleString()} PCU/hr</b></div>
                        <div className="flex justify-between"><span>Live Congestion</span><b>{z.latest.congestion_pct}%</b></div>
                        <div className="flex justify-between"><span>Vehicle Delay</span><b>{z.latest.delay_s}s avg</b></div>
                        {h && <div className="flex justify-between"><span>Cap. Reduction</span><b>{h.capacity_reduction_pct}%</b></div>}
                        {h && <div className="flex justify-between"><span>LOS Grade</span><b>{h.los_grade}</b></div>}
                      </div>
                      {z.history?.length > 1 && (
                        <div className="mt-2 pt-1.5 border-t border-slate-200">
                          <p className="text-[9px] text-slate-400 mb-1">2-hr V/C history</p>
                          <Sparkline history={z.history} color={color} />
                        </div>
                      )}
                      <div className="mt-1.5 text-[9px] text-slate-400">
                        {relTime(z.latest.ts)} · Mappls route_adv N-S + E-W BPR
                      </div>
                    </div>
                  </Popup>
                </Circle>
              )
            })}

            {/* ── Parking JAM markers (top layer) ─────────────────────── */}
            {jamZones.map(j => (
              <Marker
                key={`jam-${j.zone_id}`}
                position={[j.lat, j.lng]}
                icon={makeJamIcon(j.status)}
                zIndexOffset={600}
                eventHandlers={{ click: () => setSelected(selected === j.zone_id ? null : j.zone_id) }}
              >
                <Tooltip sticky direction="top" offset={[0, -14]}>
                  <div style={{ fontSize: 11 }}>
                    <b style={{ color: JAM_COLOR[j.status] }}>
                      🅿 Parking-Induced {j.status === 'BUILDING' ? 'Congestion Building' : `${j.status} JAM`}
                    </b>
                    <br />{j.location} · V/C {j.latest.vc.toFixed(2)}
                    <br />Parking severity {j.severity}/100 ({j.severity_label})
                  </div>
                </Tooltip>
                <Popup closeButton={false}>
                  <div className="text-xs p-1 min-w-[230px]">
                    <div className="font-bold mb-1.5" style={{ color: JAM_COLOR[j.status] }}>
                      🅿 {j.status === 'BUILDING' ? 'Congestion Building' : `${j.status} — Parking-Induced Jam`}
                    </div>
                    <div className="font-semibold text-slate-800 mb-1">{j.location}</div>
                    <div className="rounded-lg px-2.5 py-2 mb-2" style={{ background: JAM_BG[j.status], border: `1px solid ${JAM_BORDER[j.status]}` }}>
                      <div className="text-[10px] font-bold mb-0.5" style={{ color: JAM_COLOR[j.status] }}>Why this is a jam</div>
                      <div className="text-[10px] text-slate-600">
                        Illegal parking severity <b>{j.severity}/100</b> ({j.severity_label}) historically,
                        Mappls now confirms <b>V/C {j.latest.vc.toFixed(2)}</b> live congestion — parking is blocking carriageway capacity.
                      </div>
                    </div>
                    <div className="space-y-0.5 text-[11px] text-slate-600">
                      <div className="flex justify-between"><span>Live V/C</span><b style={{ color: JAM_COLOR[j.status] }}>{j.latest.vc.toFixed(3)}</b></div>
                      <div className="flex justify-between"><span>Congestion</span><b>{j.latest.congestion_pct}%</b></div>
                      <div className="flex justify-between"><span>Measured Flow</span><b>{j.latest.flow_pcu_hr.toLocaleString()} PCU/hr</b></div>
                      <div className="flex justify-between"><span>Vehicle Delay</span><b>{j.latest.delay_s}s avg</b></div>
                      {j.capacity_reduction_pct != null && (
                        <div className="flex justify-between"><span>Cap. Blocked</span><b>{j.capacity_reduction_pct}%</b></div>
                      )}
                      {j.pcu_impacted_per_hour != null && (
                        <div className="flex justify-between"><span>PCU/hr impacted</span><b>{j.pcu_impacted_per_hour.toLocaleString()}</b></div>
                      )}
                    </div>
                    {j.history?.length > 1 && (
                      <div className="mt-2 pt-1.5 border-t border-slate-200">
                        <p className="text-[9px] text-slate-400 mb-1">2-hr trend</p>
                        <Sparkline history={j.history} color={JAM_COLOR[j.status]} />
                      </div>
                    )}
                    <div className="mt-1.5 text-[9px] text-slate-400">{relTime(j.latest.ts)}</div>
                  </div>
                </Popup>
              </Marker>
            ))}

            <MapLegend hasTileKey={hasTileKey} hasJams={jamZones.length > 0} />
          </MapContainer>

          {/* No credentials overlay */}
          {!hasTileKey && !hasLiveZones && !loading && (
            <div className="absolute inset-0 z-[900] flex items-center justify-center pointer-events-none">
              <div className="bg-white/95 border border-slate-200 rounded-2xl p-8 shadow-xl max-w-sm text-center pointer-events-auto">
                <WifiOff size={32} className="text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-800 mb-1">Configure Mappls Credentials</h3>
                <p className="text-xs text-slate-500 mb-3">
                  This tab uses Mappls live traffic data to detect parking-induced jams.
                </p>
                <div className="text-left bg-slate-50 rounded-lg p-3 text-[11px] font-mono space-y-1">
                  <p className="text-slate-400"># frontend/.env</p>
                  <p className="text-blue-600">VITE_MAPPLS_MAP_KEY=…</p>
                  <p className="text-slate-400 mt-1"># backend/.env</p>
                  <p className="text-blue-600">MAPPLS_CLIENT_ID=…</p>
                  <p className="text-blue-600">MAPPLS_CLIENT_SECRET=…</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Right panel ───────────────────────────────────────────── */}
        <div className="w-72 bg-white border-l border-slate-200 flex flex-col shrink-0 overflow-hidden">

          {/* Panel tab bar */}
          <div className="shrink-0 flex border-b border-slate-200">
            <button
              onClick={() => setJamTab(false)}
              className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                !jamTab ? 'border-blue-500 text-blue-600 bg-blue-50' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <Activity size={11} /> Live Zones
            </button>
            <button
              onClick={() => setJamTab(true)}
              className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                jamTab ? 'border-red-500 text-red-600 bg-red-50' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              🅿
              Parking Jams
              {jamZones.length > 0 && (
                <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${jamTab ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                  {jamZones.length}
                </span>
              )}
            </button>
          </div>

          {/* ── TAB: Parking Jams ─────────────────────────────────── */}
          {jamTab ? (
            <div className="flex-1 overflow-y-auto">
              {jamZones.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400 px-4 text-center">
                  <Car size={28} className="text-slate-200" />
                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-1">No active parking jams</p>
                    <p className="text-[10px] text-slate-400">Jams appear when Mappls confirms<br />live congestion at a high-severity<br />parking zone.</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Summary strip */}
                  <div className="px-3 py-2 bg-red-50 border-b border-red-100 flex items-center gap-3 flex-wrap">
                    {severeCount > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                        <span className="text-[10px] font-bold text-red-700">{severeCount} SEVERE</span>
                      </div>
                    )}
                    {jamCount > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                        <span className="text-[10px] font-bold text-orange-700">{jamCount} JAM</span>
                      </div>
                    )}
                    {jamZones.filter(j => j.status === 'BUILDING').length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-yellow-500" />
                        <span className="text-[10px] font-bold text-yellow-700">
                          {jamZones.filter(j => j.status === 'BUILDING').length} BUILDING
                        </span>
                      </div>
                    )}
                  </div>

                  {jamZones.map((j, idx) => {
                    const color    = JAM_COLOR[j.status]
                    const bgCls    = j.status === 'SEVERE' ? 'bg-red-50 border-red-100'
                                   : j.status === 'JAM'   ? 'bg-orange-50 border-orange-100'
                                   : 'bg-yellow-50 border-yellow-100'
                    const isSel    = selected === j.zone_id
                    const vcPct    = Math.min(j.latest.vc * 100, 100)
                    return (
                      <button
                        key={j.zone_id}
                        onClick={() => setSelected(isSel ? null : j.zone_id)}
                        className={`w-full text-left px-3 py-2.5 border-b transition-colors hover:brightness-95 ${bgCls} ${isSel ? 'ring-inset ring-1' : ''}`}
                        style={{ '--tw-ring-color': color + '66' }}
                      >
                        {/* Status badge + name */}
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-black tracking-wide text-white shrink-0"
                                style={{ background: color }}>
                            {j.status}
                          </span>
                          <span className="text-[11px] font-bold truncate flex-1" style={{ color }}>
                            {j.location.length > 20 ? j.location.slice(0, 18) + '…' : j.location}
                          </span>
                          <span className="text-[9px] font-mono shrink-0 font-bold" style={{ color }}>
                            {j.latest.vc.toFixed(2)}
                          </span>
                        </div>

                        {/* V/C bar */}
                        <div className="h-1.5 bg-white/60 rounded-full overflow-hidden mb-1.5">
                          <div className="h-full rounded-full transition-all duration-700"
                               style={{ width: `${vcPct}%`, background: color }} />
                        </div>

                        {/* Key metrics */}
                        <div className="text-[10px] text-slate-600 space-y-0.5">
                          <div className="flex gap-3">
                            <span>Parking severity <b>{j.severity}/100</b></span>
                            <span>({j.severity_label})</span>
                          </div>
                          <div className="flex gap-3">
                            <span>Flow <b>{j.latest.flow_pcu_hr.toLocaleString()} PCU/hr</b></span>
                            <span>Delay <b>{j.latest.delay_s}s</b></span>
                          </div>
                          {j.capacity_reduction_pct != null && (
                            <div className="text-[10px]" style={{ color }}>
                              ▼ {j.capacity_reduction_pct}% capacity blocked by parking
                            </div>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </>
              )}
            </div>
          ) : (

          /* ── TAB: Live Zones ────────────────────────────────────── */
          <>
            {/* V/C Legend */}
            <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-3 shrink-0 flex-wrap">
              {[
                { color: '#22c55e', label: 'Free <0.5' },
                { color: '#eab308', label: 'Mod 0.5–0.7' },
                { color: '#f97316', label: 'Heavy 0.7–0.9' },
                { color: '#ef4444', label: 'Crit ≥0.9' },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
                  <span className="text-[9px] text-slate-500">{label}</span>
                </div>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-400">
                  <RefreshCw size={20} className="animate-spin text-blue-300" />
                  <p className="text-xs">Loading Mappls data…</p>
                </div>
              ) : noCredentials && !zones.length ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-400 px-4 text-center">
                  <WifiOff size={20} className="text-slate-300" />
                  <p className="text-xs">Add Mappls OAuth credentials<br />to enable zone monitoring</p>
                </div>
              ) : zones.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-400">
                  <Clock size={20} className="text-blue-300 animate-pulse" />
                  <p className="text-xs">First poll fires ~15s after server start</p>
                </div>
              ) : (
                zones.map((z, idx) => {
                  const vc    = z.latest.vc
                  const color = vcColor(vc)
                  const pct   = Math.min((vc / 1.0) * 100, 100)
                  const isSel = selected === z.zone_id
                  const jam   = jamZones.find(j => j.zone_id === z.zone_id)
                  const TrendIcon = z.trend === 'up' ? TrendingUp : z.trend === 'down' ? TrendingDown : Minus
                  const trendCls  = z.trend === 'up' ? 'text-red-500' : z.trend === 'down' ? 'text-green-600' : 'text-slate-400'
                  return (
                    <button
                      key={z.zone_id}
                      onClick={() => setSelected(isSel ? null : z.zone_id)}
                      className={`w-full text-left px-3 py-2.5 border-b border-slate-100 transition-colors hover:bg-slate-50
                        ${isSel ? 'bg-blue-50 border-blue-100' : ''}`}
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0"
                             style={{ background: '#fff', color, border: `1.5px solid ${color}` }}>
                          {idx + 1}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 truncate flex-1">
                          {z.location.length > 20 ? z.location.slice(0, 18) + '…' : z.location}
                        </span>
                        {jam && (
                          <span className="text-[8px] font-black px-1 py-0.5 rounded text-white shrink-0"
                                style={{ background: JAM_COLOR[jam.status] }}>
                            {jam.status === 'BUILDING' ? 'BLD' : jam.status}
                          </span>
                        )}
                        <TrendIcon size={11} className={`shrink-0 ${trendCls}`} />
                      </div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700"
                               style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <span className="text-[9px] font-mono shrink-0 w-10 text-right font-bold" style={{ color }}>
                          {vc.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 space-y-0.5">
                          <div className="text-[10px] text-slate-500">
                            <b className="text-slate-700">{z.latest.flow_pcu_hr.toLocaleString()}</b> PCU/hr
                            <span className="mx-1 text-slate-300">·</span>
                            <b style={{ color }}>{vcLabel(vc)}</b>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {z.latest.congestion_pct}% congested · {z.latest.delay_s}s delay
                          </div>
                        </div>
                        <Sparkline history={z.history} color={color} />
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </>
          )}

          {/* Panel footer */}
          {lastPoll && (
            <div className="shrink-0 px-3 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-[9px] text-slate-400">
                {liveData?.polled_zones} zones · {relTime(lastPoll)}
              </span>
              <NextPollCountdown lastPollTs={lastPoll} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Corner map legend ─────────────────────────────────────────────────────────
function MapLegend({ hasTileKey, hasJams }) {
  return (
    <div className="leaflet-bottom leaflet-right" style={{ zIndex: 800 }}>
      <div className="leaflet-control bg-white/95 border border-slate-200 rounded-xl shadow-md px-3 py-2.5 m-3 min-w-[165px]">
        <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse inline-block" />
          Mappls Live
        </p>

        {hasTileKey && (
          <div className="mb-2 pb-2 border-b border-slate-100">
            <p className="text-[9px] text-slate-500 mb-1 font-semibold">Traffic Tile Heatmap</p>
            {[
              { bg: 'bg-green-400', label: 'Free flow' },
              { bg: 'bg-yellow-400', label: 'Moderate' },
              { bg: 'bg-red-400', label: 'Heavy / Jam' },
            ].map(({ bg, label }) => (
              <div key={label} className="flex items-center gap-1.5 text-[9px] text-slate-500">
                <span className={`w-3 h-1.5 rounded-sm ${bg} inline-block`} />
                {label}
              </div>
            ))}
          </div>
        )}

        <p className="text-[9px] text-slate-500 mb-1 font-semibold">V/C Circles (BPR)</p>
        {[
          { color: '#22c55e', label: '< 0.5  Free flow' },
          { color: '#eab308', label: '0.5–0.7  Moderate' },
          { color: '#f97316', label: '0.7–0.9  Heavy' },
          { color: '#ef4444', label: '≥ 0.9  Critical' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5 text-[9px] text-slate-500">
            <span className="w-3 h-3 rounded-full inline-block shrink-0 opacity-80" style={{ background: color }} />
            {label}
          </div>
        ))}

        {hasJams && (
          <div className="mt-2 pt-2 border-t border-slate-100">
            <p className="text-[9px] text-slate-500 mb-1 font-semibold">Parking Jam Markers</p>
            {[
              { color: '#dc2626', label: 'SEVERE — carriageway blocked' },
              { color: '#ea580c', label: 'JAM — congestion confirmed' },
              { color: '#ca8a04', label: 'BUILDING — congestion rising' },
            ].map(({ color, label }) => (
              <div key={label} className="flex items-start gap-1.5 text-[9px] text-slate-500 mb-0.5">
                <span className="font-black text-[8px] px-1 rounded text-white shrink-0 mt-px" style={{ background: color }}>🅿</span>
                {label}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
