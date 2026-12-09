import { createClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

function checkEnv(): string | null {
  if (!rawUrl || !rawKey) {
    return 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is empty or missing in .env.local.'
  }
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('bad protocol')
  } catch {
    return 'VITE_SUPABASE_URL is not a valid URL. It must look like https://xxxx.supabase.co (no quotes, no spaces).'
  }
  return null
}

// App.tsx shows this message on screen instead of leaving a blank page.
export const envError = checkEnv()

// Only the anon (publishable) key is used in the browser; RLS protects the data.
export const supabase = createClient(
  envError ? 'http://localhost:54321' : (rawUrl as string),
  envError ? 'missing-anon-key' : (rawKey as string),
)
