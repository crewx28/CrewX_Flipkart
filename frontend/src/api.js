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
  modelInfo: () => get('/model-info'),
  health: () => get('/health'),
}

// Road-context → styling
export function roadContextStyle(ctx) {
  switch (ctx) {
    case 'Intersection / Signal':  return { bg: 'bg-red-500/15 text-red-300 border-red-500/30', short: 'INTERSECTION' }
    case 'Arterial / Main Road':   return { bg: 'bg-amber-500/15 text-amber-300 border-amber-500/30', short: 'ARTERIAL' }
    default:                       return { bg: 'bg-slate-500/15 text-slate-400 border-slate-500/30', short: 'MID-BLOCK' }
  }
}

// Area-type → colour / icon styling
export function areaTypeStyle(type) {
  switch (type) {
    case 'Metro Spillover': return { color: '#38bdf8', bg: 'bg-sky-500/15 text-sky-300 border-sky-500/30', short: 'METRO' }
    case 'Commercial Area': return { color: '#a78bfa', bg: 'bg-violet-500/15 text-violet-300 border-violet-500/30', short: 'COMMERCIAL' }
    case 'Event Venue':     return { color: '#fb7185', bg: 'bg-rose-500/15 text-rose-300 border-rose-500/30', short: 'EVENT' }
    default:                return { color: '#94a3b8', bg: 'bg-slate-500/15 text-slate-400 border-slate-500/30', short: 'RESIDENTIAL' }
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
    case 'Critical': return 'bg-red-500/20 text-red-400 border-red-500/30'
    case 'High':     return 'bg-orange-500/20 text-orange-400 border-orange-500/30'
    case 'Medium':   return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
    case 'Low':      return 'bg-green-500/20 text-green-400 border-green-500/30'
    default:         return 'bg-slate-500/20 text-slate-400 border-slate-500/30'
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
