import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import ItemPicture from '../components/ItemPicture'; import { useSearchParams } from 'react-router-dom'

type MenuItem = {
  id: string
  name: string
  category: string
  price: number
  stock: number
  is_available: boolean
  image_url: string | null
  stalls: { id: string; name: string; is_open: boolean } | null
}

type Slot = {
  id: string
  slot_date: string
  start_time: string
  end_time: string
  max_orders: number
}

function emojiFor(category: string) {
  const c = category.toLowerCase()
  if (c.includes('drink')) return '🥤'
  if (c.includes('snack')) return '🍢'
  if (c.includes('meal') || c.includes('rice')) return '🍛'
  return '🍽️'
}

const chipClass = (active: boolean) =>
  `shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
    active
      ? 'border-orange-600 bg-orange-600 text-white shadow'
      : 'border-gray-200 bg-white text-gray-700 hover:border-orange-300 hover:bg-orange-50'
  }`

export default function Menu() {
  const { isAdmin, profile } = useAuth(); const [params] = useSearchParams()

  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // search + filter state
  const [search, setSearch] = useState('')
  const [stall, setStall] = useState('all')
  const [category, setCategory] = useState(params.get('category') ?? 'all')
  const [availableOnly, setAvailableOnly] = useState(false)

  // cart + checkout state
  const [cart, setCart] = useState<Record<string, number>>({})
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotId, setSlotId] = useState('')
  const [placing, setPlacing] = useState(false)
  const [orderMsg, setOrderMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [greeting] = useState(() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })
  const firstName = (profile?.full_name ?? '').trim().split(' ')[0]

  // Load menu items (with their stall). RLS allows any logged-in user to read.
  const loadItems = useCallback(async () => {
    const { data, error } = await supabase
      .from('menu_items')
      .select('id, name, category, price, stock, is_available, image_url, stalls(id, name, is_open)')
      .order('name')

    if (error) {
      setError(error.message)
    } else {
      setError(null)
      setItems((data ?? []) as unknown as MenuItem[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  // Load upcoming pickup slots
  useEffect(() => {
    async function loadSlots() {
      const today = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
      const { data, error } = await supabase
        .from('pickup_slots')
        .select('id, slot_date, start_time, end_time, max_orders')
        .gte('slot_date', today)
        .order('slot_date')
        .order('start_time')
      if (error) {
        console.error('SLOTS ERROR:', error.message)
      } else {
        setSlots((data ?? []) as Slot[])
      }
    }
    loadSlots()
  }, [])

  // Options for the filters
  const stallNames = useMemo(
    () =>
      Array.from(
        new Set(items.map((i) => i.stalls?.name).filter((n): n is string => !!n)),
      ).sort(),
    [items],
  )

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))).sort(),
    [items],
  )

  const categoryCounts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const i of items) c[i.category] = (c[i.category] ?? 0) + 1
    return c
  }, [items])

  // Apply search + filters
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((i) => {
      const matchesSearch =
        !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
      const matchesStall = stall === 'all' || i.stalls?.name === stall
      const matchesCategory = category === 'all' || i.category === category
      const orderable = i.is_available && i.stock > 0
      return matchesSearch && matchesStall && matchesCategory && (!availableOnly || orderable)
    })
  }, [items, search, stall, category, availableOnly])

  function clearFilters() {
    setSearch('')
    setStall('all')
    setCategory('all')
    setAvailableOnly(false)
  }

  // ---------- cart helpers ----------
  function addToCart(item: MenuItem) {
    setCart((prev) => {
      const current = prev[item.id] ?? 0
      if (current >= item.stock) return prev
      return { ...prev, [item.id]: current + 1 }
    })
  }

  function changeQty(item: MenuItem, delta: number) {
    setCart((prev) => {
      const next = (prev[item.id] ?? 0) + delta
      const copy = { ...prev }
      if (next <= 0) delete copy[item.id]
      else if (next <= item.stock) copy[item.id] = next
      return copy
    })
  }

  const cartLines = useMemo(
    () => items.filter((i) => cart[i.id]).map((i) => ({ item: i, qty: cart[i.id] })),
    [items, cart],
  )

  const total = cartLines.reduce((sum, l) => sum + Number(l.item.price) * l.qty, 0)

  // ---------- place order ----------
  async function placeOrder() {
    setOrderMsg(null)
    if (isAdmin) return
    if (cartLines.length === 0) return
    if (!slotId) {
      setOrderMsg({ type: 'error', text: 'Please choose a pickup slot.' })
      return
    }

    setPlacing(true)

    const { data: userData } = await supabase.auth.getUser()
    const user = userData.user
    if (!user) {
      setOrderMsg({ type: 'error', text: 'You must be logged in to place an order.' })
      setPlacing(false)
      return
    }

    // 1) create the order (the DB trigger rejects it if the slot is full)
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({ user_id: user.id, slot_id: slotId })
      .select('id')
      .single()

    if (orderError || !order) {
      setOrderMsg({ type: 'error', text: orderError?.message ?? 'Could not place the order.' })
      setPlacing(false)
      return
    }

    // 2) add the items (the DB trigger checks stock, reduces it, and sets the price)
    const { error: itemsError } = await supabase.from('order_items').insert(
      cartLines.map((l) => ({
        order_id: order.id,
        menu_item_id: l.item.id,
        quantity: l.qty,
      })),
    )

    if (itemsError) {
      // undo: cancel the empty order so it does not take a slot
      await supabase.from('orders').update({ status: 'cancelled' }).eq('id', order.id)
      setOrderMsg({ type: 'error', text: itemsError.message })
    } else {
      setCart({})
      setSlotId('')
      setOrderMsg({ type: 'success', text: 'Order placed! You can check it in My Orders.' })
      await loadItems() // refresh stock
    }

    setPlacing(false)
  }

  const filtersActive = search !== '' || stall !== 'all' || category !== 'all' || availableOnly

  return (
    <section>
      {/* Hero banner */}
      <div
        className="relative overflow-hidden rounded-2xl p-6 text-white shadow-md sm:p-8"
        style={{ background: 'linear-gradient(120deg, #321a0e 0%, #6e3a20 55%, #a85a2a 100%)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 -top-4 select-none text-8xl opacity-20 sm:text-9xl"
        >
          🍛🥤
        </div>

        <p className="text-xs font-semibold uppercase tracking-widest text-orange-200">Campus Canteen</p>
        <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
          {greeting}
          {firstName ? `, ${firstName}` : ''}!
        </h1>
        <p className="mt-1 max-w-xl text-sm text-orange-100 sm:text-base">
          {isAdmin
            ? 'Manage the menu, pickup slots, and incoming orders from the admin pages.'
            : 'What would you like to eat today? Pre-order your food and pick it up at your chosen time.'}
        </p>

        <div className="relative mt-4 max-w-xl">
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2">
            🔍
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search food or drinks..."
            className="w-full rounded-full border-0 bg-white py-3 pl-11 pr-4 text-sm text-gray-800 shadow focus:outline-none focus:ring-2 focus:ring-orange-300"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-white/15 px-3 py-1">{items.length} menu items</span>
          <span className="rounded-full bg-white/15 px-3 py-1">{stallNames.length} stalls</span>
          <span className="rounded-full bg-white/15 px-3 py-1">{slots.length} pickup slots open</span>
        </div>
      </div>

      {/* Order message */}
      {orderMsg && (
        <p
          className={`mt-4 rounded-md border p-3 text-sm ${
            orderMsg.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {orderMsg.text}
        </p>
      )}

      {/* Cart / checkout (students only) */}
      {!isAdmin && cartLines.length > 0 && (
        <div className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-4">
          <h2 className="font-semibold">Your order</h2>

          <ul className="mt-2 divide-y divide-orange-100 text-sm">
            {cartLines.map(({ item, qty }) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <span>{item.name}</span>
                <span className="flex items-center gap-2">
                  <button
                    onClick={() => changeQty(item, -1)}
                    className="rounded border border-gray-300 bg-white px-2"
                  >
                    -
                  </button>
                  <span>{qty}</span>
                  <button
                    onClick={() => changeQty(item, 1)}
                    disabled={qty >= item.stock}
                    className="rounded border border-gray-300 bg-white px-2 disabled:opacity-40"
                  >
                    +
                  </button>
                  <span className="w-20 text-right">₱{(Number(item.price) * qty).toFixed(2)}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <select
              value={slotId}
              onChange={(e) => setSlotId(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
            >
              <option value="">Choose pickup slot...</option>
              {slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.slot_date} {s.start_time.slice(0, 5)} - {s.end_time.slice(0, 5)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-3">
              <span className="font-semibold">Total: ₱{total.toFixed(2)}</span>
              <button
                onClick={placeOrder}
                disabled={placing}
                className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {placing ? 'Placing order...' : 'Place order'}
              </button>
            </div>
          </div>

          {slots.length === 0 && (
            <p className="mt-2 text-xs text-gray-600">No pickup slots are available yet.</p>
          )}
        </div>
      )}

      {/* Category chips */}
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setCategory('all')} className={chipClass(category === 'all')}>
          🍽️ All ({items.length})
        </button>
        {categories.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className={chipClass(category === c)}>
            {emojiFor(c)} {c} ({categoryCounts[c]})
          </button>
        ))}
      </div>

      {/* Stall filter + availability */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <select
          value={stall}
          onChange={(e) => setStall(e.target.value)}
          className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm focus:border-orange-500 focus:outline-none"
        >
          <option value="all">All stalls</option>
          {stallNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
          />
          Available items only
        </label>

        {filtersActive && (
          <button onClick={clearFilters} className="text-sm font-semibold text-orange-600 hover:underline">
            Clear filters
          </button>
        )}
      </div>

      {/* States: loading / error / empty / results */}
      {loading && <p className="mt-6 text-gray-600">Loading menu...</p>}

      {error && (
        <p className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Could not load the menu: {error}
        </p>
      )}

      {!loading && !error && (
        <>
          <div className="mt-5 flex items-baseline justify-between">
            <h2 className="text-lg font-bold">
              {category === 'all' ? 'All items' : category}
            </h2>
            <span className="text-sm text-gray-600">
              Showing {filtered.length} of {items.length} items
            </span>
          </div>

          {filtered.length === 0 ? (
            <p className="mt-6 text-gray-600">No menu items match your search.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {filtered.map((item) => {
                const orderable = item.is_available && item.stock > 0
                const inCart = cart[item.id] ?? 0
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
                  >
                    <ItemPicture
                      key={item.image_url ?? 'none'}
                      name={item.name}
                      category={item.category}
                      imageUrl={item.image_url}
                    />

                    <div className="p-3">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-semibold">{item.name}</h2>
                        <span className="shrink-0 text-sm font-semibold text-orange-600">
                          ₱{Number(item.price).toFixed(2)}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-gray-600">
                        {item.stalls?.name ?? 'Unknown stall'}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="rounded-full bg-orange-50 px-2 py-1 text-orange-700">
                          {item.category}
                        </span>
                        <span className={orderable ? 'text-green-700' : 'text-red-600'}>
                          {orderable ? `${item.stock} left` : 'Not available'}
                        </span>
                      </div>

                      {!isAdmin && (
                        <button
                          onClick={() => addToCart(item)}
                          disabled={!orderable || inCart >= item.stock}
                          className="mt-3 w-full rounded-full bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                        >
                          {inCart > 0 ? `Add more (${inCart} in order)` : 'Add to order'}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}