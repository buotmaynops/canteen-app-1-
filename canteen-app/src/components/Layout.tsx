import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-1.5 text-sm font-semibold transition ${
    isActive
      ? 'bg-orange-600 text-white shadow'
      : 'text-gray-300 hover:bg-white/10 hover:text-white'
  }`

// Round profile picture; falls back to the first letter of the name
function Avatar({ url, initial }: { url: string | null; initial: string }) {
  const [failed, setFailed] = useState(false)
  if (url && !failed) {
    return (
      <img
        src={url}
        alt="Profile"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    )
  }
  return (
    <span className="flex h-full w-full items-center justify-center bg-orange-200 text-sm font-bold text-orange-900">
      {initial}
    </span>
  )
}

export default function Layout() {
  const { session, profile, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null)

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const initial = (profile?.full_name ?? '?').trim().charAt(0).toUpperCase() || '?'
  const avatarUrl = (session?.user.user_metadata?.avatar_url as string | undefined) ?? null

  async function onPickAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !session) return

    if (!file.type.startsWith('image/')) {
      setAvatarMsg('Please choose an image file (JPG or PNG).')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarMsg('The picture must be 2 MB or smaller.')
      return
    }

    setUploading(true)
    setAvatarMsg(null)

    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
    const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`

    const { error: upError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { contentType: file.type })
    if (upError) {
      setAvatarMsg('Picture upload failed: ' + upError.message)
      setUploading(false)
      return
    }

    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    const { error: updError } = await supabase.auth.updateUser({ data: { avatar_url: url } })
    if (updError) setAvatarMsg(updError.message)

    setUploading(false)
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 bg-gray-900 shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2 sm:py-3">
          <Link to="/" className="mr-auto flex items-center gap-2 font-display text-base font-bold text-white sm:mr-4 sm:text-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-600 text-lg">
              🍽️
            </span>
            Campus Canteen
          </Link>

        <nav className="order-last flex w-full gap-1 overflow-x-auto whitespace-nowrap sm:order-none sm:w-auto sm:flex-wrap">
            {isAdmin && (
              <>
                <NavLink to="/admin" end className={linkClass}>
                  Admin
                </NavLink>
                <NavLink to="/admin/menu" className={linkClass}>
                  Manage Menu
                </NavLink>
                <NavLink to="/admin/slots" className={linkClass}>
                  Manage Slots
                </NavLink>
              </>
            )}
            {!isAdmin && (
              <NavLink to="/" end className={linkClass}>
                Home
              </NavLink>
            )}
            <NavLink to="/menu" className={linkClass}>
              Menu
            </NavLink>
            {!isAdmin && (
              <NavLink to="/orders" className={linkClass}>
                My Orders
              </NavLink>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onPickAvatar}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                title="Change profile picture"
                aria-label="Change profile picture"
                className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-orange-300/70 disabled:opacity-60"
              >
                <Avatar key={avatarUrl ?? 'none'} url={avatarUrl} initial={initial} />
                <span className="absolute inset-0 hidden items-center justify-center bg-black/55 text-[10px] font-semibold text-white group-hover:flex">
                  {uploading ? '...' : 'Change'}
                </span>
              </button>
              <div className="hidden leading-tight sm:block">
                <p className="text-sm font-semibold text-white">{profile?.full_name}</p>
                <p className="text-xs capitalize text-orange-300">{profile?.role}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-full border border-white/25 px-4 py-1.5 text-sm font-semibold text-gray-200 transition hover:bg-white/10"
            >
              Logout
            </button>
          </div>
        </div>
        <div
          className="h-1"
          style={{ background: 'linear-gradient(90deg, #8a4722, #dfa877, #8a4722)' }}
        />
        {avatarMsg && (
          <p className="bg-red-50 px-4 py-1.5 text-center text-xs text-red-700">{avatarMsg}</p>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-gray-200 py-4 text-center text-xs text-gray-500">
        Campus Canteen Pre-Order &amp; Pickup Slot Manager
      </footer>
    </div>
  )
}