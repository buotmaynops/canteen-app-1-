import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const { session, signUp } = useAuth()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (session) return <Navigate to="/" replace />

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setSubmitting(true)
    const message = await signUp(fullName.trim(), email, password)
    setSubmitting(false)
    if (message) setError(message)
    else setDone(true)
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900'

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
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
          <p className="mt-1 text-sm text-gray-600">Create an account to start ordering.</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-white/60 bg-white p-6 shadow-xl"
        >
          <h2 className="text-xl font-bold text-gray-900">Create an account</h2>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {done && (
            <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              Account created. Check your email if confirmation is enabled, then{' '}
              <Link to="/login" className="font-semibold underline">
                login
              </Link>
              .
            </p>
          )}

          <label className="block text-sm font-medium text-gray-700">
            Full name
            <input
              required
              placeholder="Juan Dela Cruz"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Email
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Password
            <input
              type="password"
              required
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-orange-600 py-2.5 font-semibold text-white shadow disabled:opacity-60"
          >
            {submitting ? 'Creating...' : 'Register'}
          </button>

          <p className="text-center text-sm text-gray-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-orange-600 hover:underline">
              Login
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}