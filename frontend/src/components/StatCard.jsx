export default function StatCard({ icon: Icon, label, value, sub, accent = 'blue', trend }) {
  const accentMap = {
    blue:   'text-blue-400 bg-blue-500/10',
    red:    'text-red-400 bg-red-500/10',
    orange: 'text-orange-400 bg-orange-500/10',
    green:  'text-green-400 bg-green-500/10',
    yellow: 'text-yellow-400 bg-yellow-500/10',
    purple: 'text-purple-400 bg-purple-500/10',
    cyan:   'text-cyan-400 bg-cyan-500/10',
  }
  const cls = accentMap[accent] || accentMap.blue

  return (
    <div className="card p-4 flex items-start gap-3 hover:border-slate-300 transition-colors">
      {Icon && (
        <div className={`p-2 rounded-lg ${cls} shrink-0`}>
          <Icon size={20} />
        </div>
      )}
      <div className="min-w-0">
        <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-slate-800 mt-0.5 truncate">{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
        {trend && (
          <p className={`text-xs mt-0.5 font-medium ${trend > 0 ? 'text-red-400' : 'text-green-400'}`}>
            {trend > 0 ? '↑' : '↓'} {Math.abs(trend)}% vs last week
          </p>
        )}
      </div>
    </div>
  )
}
