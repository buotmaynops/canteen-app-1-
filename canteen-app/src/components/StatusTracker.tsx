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
    <ol className="grid grid-cols-4">
      {steps.map((s, i) => {
        const done = i <= current
        return (
          <li key={s.key} className="relative flex flex-col items-center text-center">
            {i > 0 && (
              <span
                className={`absolute right-1/2 top-3.5 h-1 w-full -translate-y-1/2 ${
                  i <= current ? 'bg-orange-600' : 'bg-gray-200'
                }`}
              />
            )}
            <span
              className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                done ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-500'
              }`}
            >
              {i < current ? '✓' : i + 1}
            </span>
            <span
              className={`mt-1 text-[11px] leading-tight ${
                done ? 'font-semibold text-orange-700' : 'text-gray-500'
              }`}
            >
              {s.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}