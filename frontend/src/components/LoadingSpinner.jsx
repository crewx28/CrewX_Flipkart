export default function LoadingSpinner({ message = 'Loading intelligence data...' }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-slate-400">
      <div className="relative w-12 h-12">
        <div className="absolute inset-0 border-2 border-blue-500/20 rounded-full" />
        <div className="absolute inset-0 border-2 border-transparent border-t-blue-500 rounded-full animate-spin" />
      </div>
      <p className="text-sm">{message}</p>
    </div>
  )
}
