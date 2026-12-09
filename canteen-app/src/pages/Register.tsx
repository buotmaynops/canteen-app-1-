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

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-lg bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Create an account</h1>
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        {done && (
          <p className="rounded bg-green-50 p-2 text-sm text-green-700">
            Account created. Check your email if confirmation is enabled, then{' '}
            <Link to="/login" className="underline">
              login
            </Link>
            .
          </p>
        )}
        <input
          required
          placeholder="Full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full rounded border p-2"
        />
        <input
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded border p-2"
        />
        <input
          type="password"
          required
          placeholder="Password (min 6 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded border p-2"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded bg-orange-600 p-2 font-semibold text-white disabled:opacity-60"
        >
          {submitting ? 'Creating...' : 'Register'}
        </button>
        <p className="text-center text-sm">
          Already registered?{' '}
          <Link to="/login" className="text-orange-600 underline">
            Login
          </Link>
        </p>
      </form>
    </div>
  )
}
