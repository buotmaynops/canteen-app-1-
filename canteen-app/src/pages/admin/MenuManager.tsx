import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { supabase } from '../../lib/supabase'

type Stall = { id: string; name: string }

type Item = {
  id: string
  stall_id: string
  name: string
  category: string
  price: number
  stock: number
  is_available: boolean
  image_url: string | null
  stalls: { name: string } | null
}

type FormState = {
  stall_id: string
  name: string
  category: string
  price: string
  stock: string
  is_available: boolean
  image_url: string // current saved picture (if any)
}

const emptyForm = (stallId = ''): FormState => ({
  stall_id: stallId,
  name: '',
  category: '',
  price: '',
  stock: '0',
  is_available: true,
  image_url: '',
})

const inputClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none'

const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB

export default function MenuManager() {
  const [stalls, setStalls] = useState<Stall[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [form, setForm] = useState<FormState>(emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')

  // picture upload state
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [fileKey, setFileKey] = useState(0) // changing this clears the file input

  const load = useCallback(async () => {
    const [stallRes, itemRes] = await Promise.all([
      supabase.from('stalls').select('id, name').order('name'),
      supabase
        .from('menu_items')
        .select('id, stall_id, name, category, price, stock, is_available, image_url, stalls(name)')
        .order('name'),
    ])

    const err = stallRes.error ?? itemRes.error
    if (err) {
      setError(err.message)
    } else {
      const stallList = (stallRes.data ?? []) as Stall[]
      setStalls(stallList)
      setItems((itemRes.data ?? []) as unknown as Item[])
      setForm((f) => (f.stall_id || stallList.length === 0 ? f : { ...f, stall_id: stallList[0].id }))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function clearPicture() {
    if (preview) URL.revokeObjectURL(preview)
    setFile(null)
    setPreview(null)
    setRemoveImage(false)
    setFileKey((k) => k + 1)
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm(stalls[0]?.id ?? ''))
    clearPicture()
  }

  function startEdit(item: Item) {
    setSuccess(null)
    setError(null)
    clearPicture()
    setEditingId(item.id)
    setForm({
      stall_id: item.stall_id,
      name: item.name,
      category: item.category,
      price: String(item.price),
      stock: String(item.stock),
      is_available: item.is_available,
      image_url: item.image_url ?? '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function onPickFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setError(null)
    if (f) {
      if (!f.type.startsWith('image/')) {
        setError('Please choose an image file (JPG or PNG).')
        e.target.value = ''
        return
      }
      if (f.size > MAX_IMAGE_BYTES) {
        setError('The picture must be 2 MB or smaller.')
        e.target.value = ''
        return
      }
    }
    if (preview) URL.revokeObjectURL(preview)
    setFile(f)
    setPreview(f ? URL.createObjectURL(f) : null)
    setRemoveImage(false)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    // ---- validation ----
    const price = Number(form.price)
    const stock = Number(form.stock)
    if (!form.stall_id) return setError('Please choose a stall.')
    if (!form.name.trim()) return setError('Name is required.')
    if (!form.category.trim()) return setError('Category is required.')
    if (!(price > 0)) return setError('Price must be greater than 0.')
    if (!Number.isInteger(stock) || stock < 0) return setError('Stock must be a whole number, 0 or more.')

    setSaving(true)

    // ---- upload the picture first (if one was chosen) ----
    let imageUrl: string | null | undefined // undefined = leave the saved picture unchanged
    if (file) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
      const path = `${crypto.randomUUID()}.${ext}`
      const { error: upError } = await supabase.storage
        .from('menu-images')
        .upload(path, file, { contentType: file.type })
      if (upError) {
        setSaving(false)
        return setError('Picture upload failed: ' + upError.message)
      }
      imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
    } else if (removeImage) {
      imageUrl = null
    }

    const payload = {
      stall_id: form.stall_id,
      name: form.name.trim(),
      category: form.category.trim(),
      price,
      stock,
      is_available: form.is_available,
      ...(imageUrl !== undefined ? { image_url: imageUrl } : {}),
    }

    const { error: saveError } = editingId
      ? await supabase.from('menu_items').update(payload).eq('id', editingId)
      : await supabase.from('menu_items').insert(payload)
    setSaving(false)

    if (saveError) {
      setError(
        saveError.code === '23505'
          ? 'This stall already has an item with that name.'
          : saveError.message,
      )
      return
    }

    setSuccess(editingId ? 'Menu item updated.' : 'Menu item added.')
    resetForm()
    await load()
  }

  async function handleDelete(item: Item) {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return
    setError(null)
    setSuccess(null)

    const { error: delError } = await supabase.from('menu_items').delete().eq('id', item.id)
    if (delError) {
      setError(
        delError.code === '23503'
          ? 'This item is already part of past orders, so it cannot be deleted. Set it to unavailable instead.'
          : delError.message,
      )
      return
    }
    setSuccess('Menu item deleted.')
    await load()
  }

  const q = search.trim().toLowerCase()
  const shown = items.filter(
    (i) =>
      !q ||
      i.name.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      (i.stalls?.name ?? '').toLowerCase().includes(q),
  )

  // picture shown in the form: the new one, or the saved one (unless it will be removed)
  const formPicture = preview ?? (removeImage ? null : form.image_url || null)

  return (
    <section>
      <h1 className="text-2xl font-bold">Manage Menu</h1>
      <p className="mt-1 text-gray-600">Add, edit, or delete menu items and their pictures(v2).</p>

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
        className="mt-4 grid gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
      >
        <h2 className="font-semibold sm:col-span-2 lg:col-span-3">
          {editingId ? 'Edit menu item' : 'Add menu item'}
        </h2>

        <label className="text-sm">
          Stall
          <select
            value={form.stall_id}
            onChange={(e) => setForm({ ...form, stall_id: e.target.value })}
            className={inputClass}
          >
            {stalls.length === 0 && <option value="">No stalls yet</option>}
            {stalls.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm">
          Name
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          Category
          <input
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            placeholder="Meals, Snacks, Drinks..."
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          Price (₱)
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="text-sm">
          Stock
          <input
            type="number"
            step="1"
            min="0"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="flex items-center gap-2 text-sm sm:mt-6">
          <input
            type="checkbox"
            checked={form.is_available}
            onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
          />
          Available for ordering
        </label>

        {/* Picture upload */}
        <div className="text-sm sm:col-span-2 lg:col-span-3">
          <span className="block">Picture (optional, JPG or PNG, max 2 MB)</span>
          <div className="mt-1 flex flex-wrap items-center gap-4">
            <input
              key={fileKey}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={onPickFile}
              className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-orange-700 hover:file:bg-orange-200"
            />
            {formPicture && (
              <img
                src={formPicture}
                alt="Preview"
                className="h-20 w-20 rounded-lg border object-cover"
              />
            )}
            {editingId && form.image_url && !file && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={removeImage}
                  onChange={(e) => setRemoveImage(e.target.checked)}
                />
                Remove current picture
              </label>
            )}
          </div>
        </div>

        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:bg-gray-300"
          >
            {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add item'}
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
        <h2 className="text-lg font-semibold">Menu items ({items.length})</h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search..."
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none sm:w-64"
        />
      </div>

      {loading && <p className="mt-4 text-gray-600">Loading...</p>}

      {!loading && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Picture</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Stall</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Price</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2">
                    {i.image_url ? (
                      <img
                        src={i.image_url}
                        alt={i.name}
                        className="h-10 w-10 rounded-md object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-medium">{i.name}</td>
                  <td className="px-3 py-2">{i.stalls?.name ?? '-'}</td>
                  <td className="px-3 py-2">{i.category}</td>
                  <td className="px-3 py-2">₱{Number(i.price).toFixed(2)}</td>
                  <td className="px-3 py-2">{i.stock}</td>
                  <td className="px-3 py-2">
                    <span className={i.is_available ? 'text-green-700' : 'text-red-600'}>
                      {i.is_available ? 'Available' : 'Unavailable'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button onClick={() => startEdit(i)} className="mr-2 text-orange-600 hover:underline">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(i)} className="text-red-600 hover:underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-center text-gray-500">
                    No menu items found.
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