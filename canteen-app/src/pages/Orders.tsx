import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import OrderThumb from '../components/OrderThumb'

type Status = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

function StatusTracker({ status }: { status: Status }) {
  const steps: { key: Exclude<Status, 'cancelled'>; label: string }[] = [
    { key: 'pending', label: 'Pending' },
    { key: 'preparing', label: 'Preparing' },
    { key: 'ready', label: 'Ready' },
    { key: 'completed', label: 'Completed' },
  ]

  if (status === 'cancelled') {
    return (
      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
        Cancelled
      </p>
    )
  }

  const activeIndex = steps.findIndex((step) => step.key === status)

  return (
    <ol className="flex items-center gap-2" aria-label="Order status">
      {steps.map((step, index) => (
        <li key={step.key} className="flex flex-1 items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              index <= activeIndex
                ? 'bg-orange-600 text-white'
                : 'bg-gray-200 text-gray-500'
            }`}
          >
            {index + 1}
          </span>
          <span className={index <= activeIndex ? 'text-sm font-semibold text-orange-700' : 'text-sm text-gray-500'}>
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  )
}

type Review = { id: string; rating: number; comment: string | null }

type OrderRow = {
  id: string
  status: Status
  created_at: string
  pickup_slots: { slot_date: string; start_time: string; end_time: string } | null
  order_items: {
    quantity: number
    unit_price: number
    menu_items: { name: string; category: string; image_url: string | null } | null
  }[]
  reviews: Review | Review[] | null
}

// Rating form for completed orders (or the saved review if the order was already reviewed)
function ReviewBox({
  orderId,
  existing,
  onSaved,
}: {
  orderId: string
  existing: Review | null
  onSaved: () => void
}) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (existing) {
    return (
      <div className="mt-3 rounded-lg bg-orange-50 p-3 text-sm">
        <p className="font-semibold text-orange-800">Your review</p>
        <p className="text-lg text-orange-600">
          {'★'.repeat(existing.rating)}
          {'☆'.repeat(5 - existing.rating)}
        </p>
        {existing.comment && <p className="text-gray-700">{existing.comment}</p>}
      </div>
    )
  }

  async function submit() {
    if (rating < 1) {
      setErr('Please choose a rating from 1 to 5.')
      return
    }
    setSaving(true)
    setErr(null)
    const { error } = await supabase
      .from('reviews')
      .insert({ order_id: orderId, rating, comment: comment.trim() || null })
    setSaving(false)
    if (error) {
      setErr(error.code === '23505' ? 'You already reviewed this order.' : error.message)
    } else {
      onSaved()
    }
  }

  return (
    <div className="mt-3 rounded-lg border border-dashed border-orange-300 p-3">
      <p className="text-sm font-semibold">How was your order?</p>
      <div className="mt-1 flex gap-1 text-2xl">
        {[1, 2, 3, 4, 5].map(n => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={n <= rating ? 'text-orange-500' : 'text-gray-300 hover:text-orange-300'}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Write a comment (optional)"
        rows={2}
        className="mt-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
      />
      {err && <p className="mt-1 text-sm text-red-600">{err}</p>}
      <button
        onClick={submit}
        disabled={saving}
        className="mt-2 rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Submit review'}
      </button>
    </div>
  )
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
        'id, status, created_at, pickup_slots(slot_date, start_time, end_time), order_items(quantity, unit_price, menu_items(name, category, image_url)), reviews(id, rating, comment)',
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
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">My Orders</h1>
          <p className="mt-1 text-gray-600">Track your orders and rate the ones you picked up.</p>
        </div>
        <button
          onClick={load}
          className="rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold hover:bg-gray-50"
        >
          Refresh
        </button>
      </div>

      {loading && <p className="mt-6 text-gray-600">Loading orders...</p>}

      {error && (
        <p className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {!loading && orders.length === 0 && !error && (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-4xl">🍽️</p>
          <p className="mt-2 font-semibold">No orders yet</p>
          <p className="text-sm text-gray-600">Pick something tasty from the menu.</p>
          <Link
            to="/"
            className="mt-3 inline-block rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Browse the menu
          </Link>
        </div>
      )}

      <div className="mt-5 space-y-5">
        {orders.map((o) => {
          const total = o.order_items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price), 0)
          const review = Array.isArray(o.reviews) ? (o.reviews[0] ?? null) : o.reviews
          return (
            <article key={o.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Order #{o.id.slice(0, 8).toUpperCase()}
                  </p>
                  <p className="mt-1 font-semibold">
                    Pickup:{' '}
                    {o.pickup_slots
                      ? `${o.pickup_slots.slot_date} · ${o.pickup_slots.start_time.slice(0, 5)} - ${o.pickup_slots.end_time.slice(0, 5)}`
                      : 'N/A'}
                  </p>
                  <p className="text-xs text-gray-500">Placed {new Date(o.created_at).toLocaleString()}</p>
                </div>
                <p className="text-lg font-bold text-orange-600">₱{total.toFixed(2)}</p>
              </div>

              <div className="mt-4">
                <StatusTracker status={o.status} />
              </div>

              <ul className="mt-4 divide-y divide-gray-100">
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

              {o.status === 'pending' && (
                <div className="mt-3 text-right">
                  <button
                    onClick={() => cancelOrder(o.id)}
                    disabled={busyId === o.id}
                    className="rounded-full border border-red-300 px-4 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {busyId === o.id ? 'Cancelling...' : 'Cancel order'}
                  </button>
                </div>
              )}

              {o.status === 'completed' && <ReviewBox orderId={o.id} existing={review} onSaved={load} />}
            </article>
          )
        })}
      </div>
    </section>
  )
}