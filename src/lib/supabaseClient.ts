import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/**
 * True when Supabase env vars are configured. When false the app runs in
 * demo mode against the localStorage mock in supabase.ts.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

/**
 * Publishable key only — safe for the browser. Secret keys and AI provider
 * keys must stay in Supabase Edge Function secrets, never in this repo.
 * The client is created lazily via getSupabase(); calls when unconfigured
 * fall back to demo mode.
 */
let client: ReturnType<typeof createClient> | null = null
export function getSupabase() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured (demo mode).')
  if (!client) {
    client = createClient(supabaseUrl!, supabasePublishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }
  return client
}
