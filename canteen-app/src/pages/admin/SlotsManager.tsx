import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../../lib/supabase'

type Slot = {
  id: string
  slot_date: string
  start_time: string
  end_time: string
  max_orders: number
}

type FormState = {
  slot_date: string
  start_time: string
  end_time: string
  max_orders: string
}

const emptyForm: FormState = { slot_date: '', start_time: '', end_time: '', max_orders: '10' }

const inputClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none'

const todayStr = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD

export default function SlotsManager() {
  const [slots, setSlots] = useState<Slot[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [form, setForm] = useState<FormState>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showPast, setShowPast] = useState(false)

  const load = useCallback(async () => {
    const [slotRes, orderRes] = await Promise.all([
      supabase
        .from('pickup_slots')
        .select('id, slot_date, start_time, end_time, max_orders')
        .order('slot_date')
        .order('start_time'),
      supabase.from('orders').select('slot_id, status'),
    ])

    const err = slotRes.error ?? orderRes.error
    if (err) {
      setError(err.message)
    } else {
      setSlots((slotRes.data ?? []) as Slot[])
      // count only orders that still take a place (not cancelled), same rule as the DB trigger
      const c: Record<string, number> = {}
      for (const o of (orderRes.data ?? []) as { slot_id: string; status: string }[]) {
        if (o.status !== 'cancelled') c[o.slot_id] = (c[o.slot_id] ?? 0) + 1
      }
      setCounts(c)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  function startEdit(s: Slot) {
    setSuccess(null)
    setError(null)
    setEditingId(s.id)
    setForm({
      slot_date: s.slot_date,
      start_time: s.start_time.slice(0, 5),
      end_time: s.end_time.slice(0, 5),
      max_orders: String(s.max_orders),
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    // ---- validation ----
    const max = Number(form.max_orders)
    if (!form.slot_date) return setError('Please choose a date.')
    if (!form.start_time || !form.end_time) return setError('Start time and end time are required.')
    if (form.end_time <= form.start_time) return setError('End time must be later than start time.')
    if (!Number.isInteger(max) || max <= 0) return setError('Max orders must be a whole number greater than 0.')

    if (editingId) {
      const active = counts[editingId] ?? 0
      if (max < active) {
        return setError(`Max orders cannot be less than the ${active} active order(s) already in this slot.`)
      }
    }

    const payload = {
      slot_date: form.slot_date,
      start_time: form.start_time,
      end_time: form.end_time,
      max_orders: max,
    }

    setSaving(true)
    const { error: saveError } = editingId
      ? await supabase.from('pickup_slots').update(payload).eq('id', editingId)
      : await supabase.from('pickup_slots').insert(payload)
    setSaving(false)

    if (saveError) {
      setError(
        saveError.code === '23505'
          ? 'A slot with that date and start time already exists.'
          : saveError.message,
      )
      return
    }

    setSuccess(editingId ? 'Pickup slot updated.' : 'Pickup slot added.')
    resetForm()
    await load()
  }

  async function handleDelete(s: Slot) {
    if (!window.confirm(`Delete the slot ${s.slot_date} ${s.start_time.slice(0, 5)}? This cannot be undone.`)) return
    setError(null)
    setSuccess(null)

    const { error: delError } = await supabase.from('pickup_slots').delete().eq('id', s.id)
    if (delError) {
      setError(
        delError.code === '23503'
          ? 'This slot already has orders, so it cannot be deleted.'
          : delError.message,
      )
      return
    }
    setSuccess('Pickup slot deleted.')
    await load()
  }

  const shown = useMemo(
    () => (showPast ? slots : slots.filter((s) => s.slot_date >= todayStr())),
    [slots, showPast],
  )

  return (
    <section>
      <h1 className="text-2xl font-bold">Manage Pickup Slots</h1>
      <p className="mt-1 text-gray-600">Add, edit, or delete pickup time slots and their order limit.</p>

      {error && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      {success && (
        <p className="mt-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </p>
      )}

      {/* Add / edit form */}
      <form
        onSubmit={handleSubmit}
        className="mt-4 grid gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">
          {editingId ? 'Edit pickup slot' : 'Add pickup slot'}
        </h2>

        <label className="text-sm">
          Date
          <input
            type="date"
            value={form.slot_date}
            onChange={(e) => setForm({ ...form, slot_date: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          Start time
          <input
            type="time"
            value={form.start_time}
            onChange={(e) => setForm({ ...form, start_time: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          End time
          <input
            type="time"
            value={form.end_time}
            onChange={(e) => setForm({ ...form, end_time: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          Max orders
          <input
            type="number"
            step="1"
            min="1"
            value={form.max_orders}
            onChange={(e) => setForm({ ...form, max_orders: e.target.value })}
            className={inputClass}
          />
        </label>

        <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:bg-gray-300"
          >
            {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add slot'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      {/* List */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Pickup slots ({shown.length})</h2>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} />
          Show past slots
        </label>
      </div>

      {loading && <p className="mt-4 text-gray-600">Loading...</p>}

      {!loading && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Orders</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((s) => {
                const used = counts[s.id] ?? 0
                const full = used >= s.max_orders
                return (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-medium">{s.slot_date}</td>
                    <td className="px-3 py-2">
                      {s.start_time.slice(0, 5)} - {s.end_time.slice(0, 5)}
                    </td>
                    <td className="px-3 py-2">
                      <span className={full ? 'font-semibold text-red-600' : 'text-gray-700'}>
                        {used} / {s.max_orders}
                      </span>
                      {full && <span className="ml-2 text-xs text-red-600">Full</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button onClick={() => startEdit(s)} className="mr-2 text-orange-600 hover:underline">
                        Edit
                      </button>
                      <button onClick={() => handleDelete(s)} className="text-red-600 hover:underline">
                        Delete
                      </button>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-gray-500">
                    No pickup slots to show.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}