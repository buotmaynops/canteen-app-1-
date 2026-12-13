import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (fullName: string, email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [initialized, setInitialized] = useState(false)
  // the user id whose profile has finished loading
  const [profileFor, setProfileFor] = useState<string | null>(null)

  // 1) Keep the session in sync (page refresh, login, logout).
  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session)
      })
      .catch((err) => {
        console.error('SESSION ERROR:', err)
      })
      .finally(() => setInitialized(true))

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      if (!newSession) {
        setProfile(null)
        setProfileFor(null)
      }
      setInitialized(true)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // 2) Load the profile (this holds the role) whenever the logged-in user changes.
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false

    const loadProfile = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle()

        if (cancelled) return
        if (error) console.error('PROFILE ERROR:', error.message, error.code)
        setProfile(error ? null : (data as Profile | null))
      } catch (err) {
        if (!cancelled) console.error('PROFILE FETCH FAILED:', err)
      } finally {
        if (!cancelled) setProfileFor(userId)
      }
    }

    void loadProfile()
    return () => {
      cancelled = true
    }
  }, [userId])

  // Still loading until the session is known AND the logged-in user's profile (role) has loaded.
  // This stops the page from briefly showing the student view to an admin after login.
  const loading = !initialized || (!!userId && profileFor !== userId)

  const signIn: AuthState['signIn'] = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }

  // full_name is read by the handle_new_user() trigger to create the profiles row.
  const signUp: AuthState['signUp'] = async (fullName, email, password) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    return error ? error.message : null
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  const value: AuthState = {
    session,
    profile,
    loading,
    isAdmin: profile?.role === 'admin',
    signIn,
    signUp,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}