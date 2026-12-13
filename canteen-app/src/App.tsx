import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Layout from './components/Layout'
import RoleGuard from './components/RoleGuard'
import Login from './pages/Login'
import Register from './pages/Register'
import Home from './pages/Home'
import Menu from './pages/Menu'
import Orders from './pages/Orders'
import Dashboard from './pages/admin/Dashboard'
import MenuManager from './pages/admin/MenuManager'
import SlotsManager from './pages/admin/SlotsManager'
import { envError } from './lib/supabase'

export default function App() {
  if (envError) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <h1 className="text-xl font-bold text-red-700">Supabase is not configured</h1>
        <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">{envError}</p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-gray-700">
          <li>Copy <code>.env.example</code> to <code>.env.local</code> (same folder as package.json).</li>
          <li>Fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Stop the dev server (Ctrl+C) and run <code>npm run dev</code> again.</li>
        </ol>
      </div>
    )
  }

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Any logged-in user */}
          <Route element={<RoleGuard />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/menu" element={<Menu />} />
              <Route path="/orders" element={<Orders />} />

              {/* Admin only */}
              <Route element={<RoleGuard role="admin" />}>
                <Route path="/admin" element={<Dashboard />} />
                <Route path="/admin/menu" element={<MenuManager />} />
                <Route path="/admin/slots" element={<SlotsManager />} />
              </Route>

              <Route path="*" element={<p className="p-6 text-gray-600">Page not found.</p>} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}