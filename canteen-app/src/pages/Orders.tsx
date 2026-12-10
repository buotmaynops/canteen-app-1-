import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

type Status = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

type OrderRow = {
  id: string
  status: Status
  created_at: string
  pickup_slots: { slot_date: string; start_time: string; end_time: string } | null
  order_items: {
    quantity: number
    unit_price: number
    menu_items: { name: string } | null
  }[]
}

const statusStyle: Record<Status, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready: 'bg-green-100 text-green-800',
  completed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
}

export default function Orders() {
  const { session } = useAuth()
  const userId = session?.user.id

  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('orders')
      .select(
        'id, status, created_at, pickup_slots(slot_date, start_time, end_time), order_items(quantity, unit_price, menu_items(name))',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      setError(error.message)
    } else {
      setError(null)
      setOrders((data ?? []) as unknown as OrderRow[])
    }
    setLoading(false)
  }, [userId])

  useEffect(() => {
    load()
  }, [load])

  async function cancelOrder(id: string) {
    if (!window.confirm('Cancel this order?')) return
    setBusyId(id)
    const { error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .eq('status', 'pending')
    if (error) setError(error.message)
    await load()
    setBusyId(null)
  }

  return (
    <section>
      <h1 className="text-2xl font-bold">My Orders</h1>
      <p className="mt-1 text-gray-600">Your orders and their status.</p>

      {loading && <p className="mt-6 text-gray-600">Loading orders...</p>}

      {error && (
        <p className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {!loading && orders.length === 0 && !error && (
        <p className="mt-6 text-gray-600">You have no orders yet. Go to the Menu to place one.</p>
      )}

      <div className="mt-4 space-y-4">
        {orders.map((o) => {
          const total = o.order_items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price), 0)
          return (
            <article key={o.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-gray-600">
                    Pickup:{' '}
                    {o.pickup_slots
                      ? `${o.pickup_slots.slot_date} ${o.pickup_slots.start_time.slice(0, 5)} - ${o.pickup_slots.end_time.slice(0, 5)}`
                      : 'N/A'}
                  </p>
                  <p className="text-xs text-gray-500">
                    Placed {new Date(o.created_at).toLocaleString()}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle[o.status]}`}>
                  {o.status}
                </span>
              </div>

              <ul className="mt-3 divide-y divide-gray-100 text-sm">
                {o.order_items.map((i, idx) => (
                  <li key={idx} className="flex justify-between py-1">
                    <span>
                      {i.quantity} x {i.menu_items?.name ?? 'Item'}
                    </span>
                    <span>₱{(i.quantity * Number(i.unit_price)).toFixed(2)}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-center justify-between">
                <span className="font-semibold">Total: ₱{total.toFixed(2)}</span>
                {o.status === 'pending' && (
                  <button
                    onClick={() => cancelOrder(o.id)}
                    disabled={busyId === o.id}
                    className="rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {busyId === o.id ? 'Cancelling...' : 'Cancel order'}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}