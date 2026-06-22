const MAP = {
  Critical: 'bg-red-100    text-red-700    border-red-300',
  High:     'bg-orange-100 text-orange-700 border-orange-300',
  Medium:   'bg-yellow-100 text-yellow-700 border-yellow-300',
  Low:      'bg-green-100  text-green-700  border-green-300',
}

export default function SeverityBadge({ label, size = 'sm' }) {
  const cls = MAP[label] || 'bg-slate-100 text-slate-600 border-slate-300'
  const sz  = size === 'lg' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
  return (
    <span className={`border rounded-full font-bold tracking-wide ${cls} ${sz}`}>
      {label}
    </span>
  )
}
