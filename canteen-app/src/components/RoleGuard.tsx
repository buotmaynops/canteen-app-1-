import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { Role } from '../lib/types'

// Protects routes: guests go to /login; wrong role goes back to the home page.
// The real security is Supabase RLS; this guard only controls what the UI shows.
export default function RoleGuard({ role }: { role?: Role }) {
  const { session, profile, loading } = useAuth()

  if (loading) {
    return <p className="p-6 text-center text-gray-500">Loading...</p>
  }
  if (!session) return <Navigate to="/login" replace />
  if (role && profile?.role !== role) return <Navigate to="/" replace />

  return <Outlet />
}
