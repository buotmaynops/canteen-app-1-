type Status = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

const steps = [
  { key: 'pending', label: 'Pending' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'completed', label: 'Completed' },
]

export default function StatusTracker({ status }: { status: Status }) {
  if (status === 'cancelled') {
    return (
      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
        This order was cancelled.
      </p>
    )
  }

  const current = steps.findIndex((s) => s.key === status)

  return (
    <ol className="flex items-start">
      {steps.map((s, i) => {
        const done = i <= current
        return (
          <li key={s.key} className="flex flex-1 items-start last:flex-none">
            <div className="flex flex-col items-center">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                  done ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-500'
                }`}
              >
                {i < current ? '✓' : i + 1}
              </span>
              <span
                className={`mt-1 text-[11px] ${
                  done ? 'font-semibold text-orange-700' : 'text-gray-500'
                }`}
              >
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span
                className={`mx-1 mt-3 h-1 flex-1 rounded ${
                  i < current ? 'bg-orange-600' : 'bg-gray-200'
                }`}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}