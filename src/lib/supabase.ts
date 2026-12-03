import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.',
  )
}

/**
 * Publishable key only — safe for the browser. Secret keys and AI provider
 * keys must stay in Supabase Edge Function secrets, never in this repo.
 */
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    // Session persistence + automatic refresh (localStorage under the hood).
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
