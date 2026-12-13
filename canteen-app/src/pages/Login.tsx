import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (session) return <Navigate to="/" replace />

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    const message = await signIn(email, password)
    setSubmitting(false)
    if (message) setError(message)
    else navigate('/')
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Branding */}
        <div className="mb-6 text-center">
          <div
            className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full text-3xl shadow-lg"
            style={{ background: 'linear-gradient(135deg, #d6336c, #7048e8)' }}
          >
            🍽️
          </div>
          <h1
            className="font-display text-3xl font-bold"
            style={{
              backgroundImage: 'linear-gradient(90deg, #2b1f6e, #c2255c)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            Campus Canteen
          </h1>
          <p className="mt-1 text-sm text-gray-600">Pre-order your food. Skip the line.</p>
        </div>

        {/* Login card */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-white/60 bg-white p-6 shadow-xl"
        >
          <div>
            <h2 className="text-xl font-bold text-gray-900">Welcome back</h2>
            <p className="text-sm text-gray-600">Log in to place your order.</p>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <label className="block text-sm font-medium text-gray-700">
            Email
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900"
            />
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Password
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 pr-16 text-gray-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-orange-600"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-orange-600 py-2.5 font-semibold text-white shadow disabled:opacity-60"
          >
            {submitting ? 'Logging in...' : 'Login'}
          </button>

          <p className="text-center text-sm text-gray-600">
            No account yet?{' '}
            <Link to="/register" className="font-semibold text-orange-600 hover:underline">
              Register
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}