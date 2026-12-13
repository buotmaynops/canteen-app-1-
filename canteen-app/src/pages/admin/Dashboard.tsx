import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import OrderThumb from '../../components/OrderThumb'

type Status = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

const STATUSES: Status[] = ['pending', 'preparing', 'ready', 'completed', 'cancelled']

type Summary = { status: Status; total_orders: number; total_sales: number }

type AdminOrder = {
  id: string
  status: Status
  created_at: string
  profiles: { full_name: string; email: string } | null
  pickup_slots: { slot_date: string; start_time: string; end_time: string } | null
  order_items: {
    quantity: number
    unit_price: number
    menu_items: { name: string; category: string; image_url: string | null } | null
  }[]
}

const statusStyle: Record<Status, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready: 'bg-green-100 text-green-800',
  completed: 'bg-gray-200 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
}

const chipClass = (active: boolean) =>
  `shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
    active
      ? 'border-orange-600 bg-orange-600 text-white shadow'
      : 'border-gray-200 bg-white text-gray-700 hover:border-orange-300 hover:bg-orange-50'
  }`

export default function Dashboard() {
  const [summary, setSummary] = useState<Summary[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [filter, setFilter] = useState<'all' | Status>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [sumRes, ordRes] = await Promise.all([
      supabase.from('dashboard_order_summary').select('status, total_orders, total_sales'),
      supabase
        .from('orders')
        .select(
          'id, status, created_at, profiles(full_name, email), pickup_slots(slot_date, start_time, end_time), order_items(quantity, unit_price, menu_items(name, category, image_url))',
        )
        .order('created_at', { ascending: false }),
    ])

    const err = sumRes.error ?? ordRes.error
    if (err) {
      setError(err.message)
    } else {
      setError(null)
      setSummary((sumRes.data ?? []) as Summary[])
      setOrders((ordRes.data ?? []) as unknown as AdminOrder[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function changeStatus(id: string, status: Status) {
    setBusyId(id)
    const { error } = await supabase.from('orders').update({ status }).eq('id', id)
    if (error) setError(error.message)
    await load()
    setBusyId(null)
  }

  // KPIs from the dashboard_order_summary view
  const count = (s: Status) => Number(summary.find((r) => r.status === s)?.total_orders ?? 0)
  const totalSales = summary
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + Number(r.total_sales), 0)

  const kpis = [
    { label: 'Pending', value: String(count('pending')), icon: '⏳', accent: 'border-yellow-400' },
    { label: 'Preparing', value: String(count('preparing')), icon: '👨‍🍳', accent: 'border-blue-400' },
    { label: 'Ready', value: String(count('ready')), icon: '✅', accent: 'border-green-500' },
    { label: 'Completed', value: String(count('completed')), icon: '🎉', accent: 'border-gray-400' },
    { label: 'Total sales', value: `₱${totalSales.toFixed(2)}`, icon: '💰', accent: 'border-orange-500' },
  ]

  const countOf = (s: Status) => orders.filter((o) => o.status === s).length
  const shown = filter === 'all' ? orders : orders.filter((o) => o.status === filter)

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="mt-1 text-gray-600">Order summary and order management.</p>
        </div>
        <button
          onClick={load}
          className="rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold hover:bg-gray-50"
        >
          Refresh
        </button>
      </div>

      {loading && <p className="mt-6 text-gray-600">Loading...</p>}

      {error && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {!loading && (
        <>
          {/* KPI cards */}
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {kpis.map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl border-t-4 bg-white p-4 shadow-sm ${k.accent}`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">{k.label}</p>
                  <span className="text-xl">{k.icon}</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-gray-900">{k.value}</p>
              </div>
            ))}
          </div>

          {/* Status chips */}
          <div className="mt-6 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Orders</h2>
          </div>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            <button onClick={() => setFilter('all')} className={chipClass(filter === 'all')}>
              All ({orders.length})
            </button>
            {STATUSES.map((s) => (
              <button key={s} onClick={() => setFilter(s)} className={chipClass(filter === s)}>
                <span className="capitalize">{s}</span> ({countOf(s)})
              </button>
            ))}
          </div>

          {shown.length === 0 && (
            <div className="mt-4 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
              No orders to show.
            </div>
          )}

          <div className="mt-4 space-y-4">
            {shown.map((o) => {
              const total = o.order_items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price), 0)
              const name = o.profiles?.full_name ?? 'Unknown customer'
              return (
                <article key={o.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-200 font-bold text-orange-900">
                        {name.trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <div>
                        <p className="font-semibold">{name}</p>
                        <p className="text-xs text-gray-500">{o.profiles?.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusStyle[o.status]}`}
                      >
                        {o.status}
                      </span>
                      <p className="mt-1 text-xs text-gray-500">
                        #{o.id.slice(0, 8).toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-gray-700">
                    <span className="font-semibold">Pickup:</span>{' '}
                    {o.pickup_slots
                      ? `${o.pickup_slots.slot_date} · ${o.pickup_slots.start_time.slice(0, 5)} - ${o.pickup_slots.end_time.slice(0, 5)}`
                      : 'N/A'}
                    <span className="ml-3 text-xs text-gray-500">
                      Placed {new Date(o.created_at).toLocaleString()}
                    </span>
                  </p>

                  <ul className="mt-3 divide-y divide-gray-100">
                    {o.order_items.map((i, idx) => (
                      <li key={idx} className="flex items-center gap-3 py-2">
                        <OrderThumb
                          name={i.menu_items?.name ?? 'Item'}
                          category={i.menu_items?.category ?? ''}
                          imageUrl={i.menu_items?.image_url ?? null}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{i.menu_items?.name ?? 'Item'}</p>
                          <p className="text-sm text-gray-500">
                            {i.quantity} × ₱{Number(i.unit_price).toFixed(2)}
                          </p>
                        </div>
                        <p className="font-semibold">₱{(i.quantity * Number(i.unit_price)).toFixed(2)}</p>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                    <span className="text-lg font-bold text-orange-600">Total: ₱{total.toFixed(2)}</span>
                    <label className="flex items-center gap-2 text-sm font-medium">
                      Update status:
                      <select
                        value={o.status}
                        disabled={busyId === o.id}
                        onChange={(e) => changeStatus(o.id, e.target.value as Status)}
                        className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm capitalize focus:border-orange-500 focus:outline-none disabled:opacity-50"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}