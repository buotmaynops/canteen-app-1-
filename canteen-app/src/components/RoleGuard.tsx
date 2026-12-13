import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { Role } from '../lib/types'

function PageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-gray-600">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-orange-200 border-t-orange-600" />
      <p className="text-sm font-semibold">Loading...</p>
    </div>
  )
}

// Protects routes: guests go to /login; wrong role goes back to the home page.
// The real security is Supabase RLS; this guard only controls what the UI shows.
export default function RoleGuard({ role }: { role?: Role }) {
  const { session, profile, loading } = useAuth()

  if (loading) return <PageLoader />
  if (!session) return <Navigate to="/login" replace />
  if (role && profile?.role !== role) return <Navigate to="/" replace />

  return <Outlet />
}