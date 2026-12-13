import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import ItemPicture from '../components/ItemPicture'
import StatusTracker from '../components/StatusTracker'

type Item = {
  id: string
  name: string
  category: string
  price: number
  stock: number
  image_url: string | null
}

type Slot = {
  id: string
  slot_date: string
  start_time: string
  end_time: string
}

type ActiveOrder = {
  id: string
  status: 'pending' | 'preparing' | 'ready'
  pickup_slots: { slot_date: string; start_time: string; end_time: string } | null
  order_items: { quantity: number; menu_items: { name: string } | null }[]
}

function infoFor(category: string) {
  const k = category.toLowerCase()
  if (k.includes('drink')) return { emoji: '🥤', blurb: 'Cold and refreshing' }
  if (k.includes('snack')) return { emoji: '🍢', blurb: 'Quick bites for a short break' }
  if (k.includes('meal') || k.includes('rice')) return { emoji: '🍛', blurb: 'Filling and hearty' }
  return { emoji: '🍽️', blurb: 'Fresh from the canteen' }
}

function dayLabel(date: string, today: string) {
  if (date === today) return 'Today'
  const t = new Date(today + 'T00:00:00')
  t.setDate(t.getDate() + 1)
  return date === t.toLocaleDateString('en-CA') ? 'Tomorrow' : date
}

const steps = [
  { icon: '🍽️', title: 'Choose your food', text: 'Browse the menu and add what you like to your order.' },
  { icon: '⏰', title: 'Pick a time slot', text: 'Select the pickup time that fits your break.' },
  { icon: '🛍️', title: 'Pick up and enjoy', text: 'Skip the line. Your order is ready when you arrive.' },
]

export default function Home() {
  const { isAdmin, profile, session } = useAuth()
  const userId = session?.user.id

  const [items, setItems] = useState<Item[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [active, setActive] = useState<ActiveOrder | null>(null)
  const [loading, setLoading] = useState(true)

  const [greeting] = useState(() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })
  const firstName = (profile?.full_name ?? '').trim().split(' ')[0]
  const today = new Date().toLocaleDateString('en-CA')

  useEffect(() => {
    if (isAdmin || !userId) return
    let cancelled = false

    async function load() {
      const [itemRes, slotRes, orderRes] = await Promise.all([
        supabase
          .from('menu_items')
          .select('id, name, category, price, stock, image_url')
          .eq('is_available', true)
          .gt('stock', 0),
        supabase
          .from('pickup_slots')
          .select('id, slot_date, start_time, end_time')
          .gte('slot_date', new Date().toLocaleDateString('en-CA'))
          .order('slot_date')
          .order('start_time')
          .limit(12),
        supabase
          .from('orders')
          .select(
            'id, status, pickup_slots(slot_date, start_time, end_time), order_items(quantity, menu_items(name))',
          )
          .eq('user_id', userId)
          .in('status', ['pending', 'preparing', 'ready'])
          .order('created_at', { ascending: false })
          .limit(1),
      ])
      if (cancelled) return

      // Items with pictures first, shuffled so the picks change every visit
      const list = ((itemRes.data ?? []) as Item[]).slice().sort(() => Math.random() - 0.5)
      list.sort((a, b) => Number(!!b.image_url) - Number(!!a.image_url))
      setItems(list)

      const now = new Date()
      const nowDate = now.toLocaleDateString('en-CA')
      const nowTime = now.toTimeString().slice(0, 5)
      const upcoming = ((slotRes.data ?? []) as Slot[]).filter(
        (s) => s.slot_date > nowDate || s.start_time.slice(0, 5) >= nowTime,
      )
      setSlots(upcoming.slice(0, 6))

      const orders = (orderRes.data ?? []) as unknown as ActiveOrder[]
      setActive(orders[0] ?? null)
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [isAdmin, userId])

  const picks = useMemo(() => items.slice(0, 6), [items])

  const categories = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const i of items) counts[i.category] = (counts[i.category] ?? 0) + 1
    return Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]))
  }, [items])

  if (isAdmin) return <Navigate to="/admin" replace />

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div
        className="relative overflow-hidden rounded-3xl p-7 text-white shadow-lg sm:p-10"
        style={{ background: 'linear-gradient(120deg, #321a0e 0%, #6e3a20 55%, #a85a2a 100%)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -top-6 select-none text-8xl opacity-20 sm:text-[10rem]"
        >
          🍛🥤
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-200">
          Campus Canteen Pre-Order
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">
          {greeting}
          {firstName ? `, ${firstName}` : ''}!
        </h1>
        <p className="mt-2 max-w-xl text-orange-100 sm:text-lg">
          Hungry? Order ahead, choose your pickup time, and skip the long line.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/menu"
            className="rounded-full bg-white px-6 py-2.5 font-semibold text-orange-800 shadow transition hover:bg-orange-50"
          >
            Order now
          </Link>
          <Link
            to="/orders"
            className="rounded-full border border-white/40 px-6 py-2.5 font-semibold text-white transition hover:bg-white/10"
          >
            My orders
          </Link>
        </div>
      </div>

      {/* Active order */}
      {active && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">
                Your current order
              </p>
              <p className="font-semibold">
                {active.order_items
                  .map((i) => `${i.quantity} × ${i.menu_items?.name ?? 'Item'}`)
                  .join(', ')}
              </p>
              {active.pickup_slots && (
                <p className="text-sm text-gray-600">
                  Pickup: {dayLabel(active.pickup_slots.slot_date, today)} ·{' '}
                  {active.pickup_slots.start_time.slice(0, 5)} - {active.pickup_slots.end_time.slice(0, 5)}
                </p>
              )}
            </div>
            <Link
              to="/orders"
              className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              View details
            </Link>
          </div>
          <div className="mt-4">
            <StatusTracker status={active.status} />
          </div>
        </div>
      )}

      {loading && <p className="text-gray-600">Loading...</p>}

      {/* Categories */}
      {categories.length > 0 && (
        <div>
          <h2 className="text-xl font-bold">What are you craving?</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            {categories.map(([name, count]) => {
              const info = infoFor(name)
              return (
                <Link
                  key={name}
                  to={`/menu?category=${encodeURIComponent(name)}`}
                  className="group rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md"
                >
                  <span className="text-4xl">{info.emoji}</span>
                  <p className="mt-2 font-semibold">{name}</p>
                  <p className="text-xs text-gray-500">{info.blurb}</p>
                  <p className="mt-2 text-sm font-semibold text-orange-600 group-hover:underline">
                    {count} items →
                  </p>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Today's picks */}
      {picks.length > 0 && (
        <div>
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-bold">Today&rsquo;s picks</h2>
            <Link to="/menu" className="text-sm font-semibold text-orange-600 hover:underline">
              See full menu →
            </Link>
          </div>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {picks.map((item) => (
              <Link
                key={item.id}
                to="/menu"
                className="w-44 shrink-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <ItemPicture
                  key={item.image_url ?? 'none'}
                  name={item.name}
                  category={item.category}
                  imageUrl={item.image_url}
                />
                <div className="p-3">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="text-sm font-bold text-orange-600">₱{Number(item.price).toFixed(2)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* How it works */}
      <div>
        <h2 className="text-xl font-bold">How it works</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 text-xl">
                  {s.icon}
                </span>
                <span className="text-sm font-bold text-orange-600">Step {i + 1}</span>
              </div>
              <p className="mt-3 font-semibold">{s.title}</p>
              <p className="text-sm text-gray-600">{s.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Next pickup slots */}
      <div>
        <h2 className="text-xl font-bold">Next pickup times</h2>
        {slots.length === 0 ? (
          <p className="mt-2 text-gray-600">No pickup slots are open right now. Please check again later.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {slots.map((s) => (
              <span
                key={s.id}
                className="rounded-full border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-semibold text-orange-800"
              >
                {dayLabel(s.slot_date, today)} · {s.start_time.slice(0, 5)} - {s.end_time.slice(0, 5)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Final call to action */}
      <div className="rounded-3xl bg-gray-900 p-6 text-center text-white sm:p-8">
        <p className="text-xl font-bold text-white">Ready to eat?</p>
        <p className="mt-1 text-gray-300">Place your order now and pick it up when it is ready.</p>
        <Link
          to="/menu"
          className="mt-4 inline-block rounded-full bg-orange-600 px-7 py-2.5 font-semibold text-white hover:bg-orange-700"
        >
          Browse the menu
        </Link>
      </div>
    </div>
  )
}