const BASE = '/api'

async function get(path) {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) throw new Error(`API error ${res.status}: ${path}`)
  return res.json()
}

export const api = {
  summary: () => get('/summary'),
  hotspots: (limit = 100) => get(`/hotspots?limit=${limit}`),
  hotspot: (id) => get(`/hotspots/${id}`),
  heatmap: (hour = -1) => get(`/heatmap?hour=${hour}&sample=8000`),
  congestionHeatmap: () => get('/congestion-heatmap?sample=8000'),
  enforcementPlan: () => get('/enforcement-plan'),
  analytics: () => get('/analytics'),
  predictions: () => get('/predictions'),
  eventZones: () => get('/event-zones'),
  anomalies: () => get('/anomalies'),
  validateCongestion: (limit = 8) => get(`/validate-congestion?limit=${limit}`),
  liveCongestion: () => get('/live-congestion'),
  zoneLiveDetail: (id) => get(`/zone-live-detail/${id}`),
  modelInfo: () => get('/model-info'),
  health: () => get('/health'),
}

// Road-context → styling
export function roadContextStyle(ctx) {
  switch (ctx) {
    case 'Intersection / Signal':  return { bg: 'bg-red-100 text-red-700 border-red-300', short: 'INTERSECTION' }
    case 'Arterial / Main Road':   return { bg: 'bg-amber-100 text-amber-700 border-amber-300', short: 'ARTERIAL' }
    default:                       return { bg: 'bg-slate-100 text-slate-600 border-slate-300', short: 'MID-BLOCK' }
  }
}

// Area-type → colour / icon styling
export function areaTypeStyle(type) {
  switch (type) {
    case 'Metro Spillover': return { color: '#0284c7', bg: 'bg-sky-100 text-sky-700 border-sky-300', short: 'METRO' }
    case 'Commercial Area': return { color: '#7c3aed', bg: 'bg-violet-100 text-violet-700 border-violet-300', short: 'COMMERCIAL' }
    case 'Event Venue':     return { color: '#e11d48', bg: 'bg-rose-100 text-rose-700 border-rose-300', short: 'EVENT' }
    default:                return { color: '#64748b', bg: 'bg-slate-100 text-slate-600 border-slate-300', short: 'RESIDENTIAL' }
  }
}

export function severityColor(label) {
  switch (label) {
    case 'Critical': return '#EF4444'
    case 'High':     return '#F97316'
    case 'Medium':   return '#EAB308'
    case 'Low':      return '#22C55E'
    default:         return '#6B7280'
  }
}

export function severityBg(label) {
  switch (label) {
    case 'Critical': return 'bg-red-100 text-red-700 border-red-300'
    case 'High':     return 'bg-orange-100 text-orange-700 border-orange-300'
    case 'Medium':   return 'bg-yellow-100 text-yellow-700 border-yellow-300'
    case 'Low':      return 'bg-green-100 text-green-700 border-green-300'
    default:         return 'bg-slate-100 text-slate-600 border-slate-300'
  }
}

export function formatCurrency(amount) {
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Cr`
  if (amount >= 100_000)    return `₹${(amount / 100_000).toFixed(2)} L`
  if (amount >= 1_000)      return `₹${(amount / 1_000).toFixed(1)}K`
  return `₹${amount}`
}

export function formatNumber(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}
