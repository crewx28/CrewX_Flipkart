const MAP = {
  Critical: 'bg-red-500/20    text-red-300    border-red-500/40',
  High:     'bg-orange-500/20 text-orange-300 border-orange-500/40',
  Medium:   'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  Low:      'bg-green-500/20  text-green-300  border-green-500/40',
}

export default function SeverityBadge({ label, size = 'sm' }) {
  const cls = MAP[label] || 'bg-slate-500/20 text-slate-400 border-slate-500/40'
  const sz  = size === 'lg' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
  return (
    <span className={`border rounded-full font-bold tracking-wide ${cls} ${sz}`}>
      {label}
    </span>
  )
}
