/**
 * Supabase entry point with dual-mode operation:
 *
 * 1. Real backend — when VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
 *    are set, all auth/database/functions calls go to the live Supabase
 *    project (publishable key only; secrets stay in Edge Function env).
 * 2. Demo mode — when no env vars are present (e.g. the open-source snapshot
 *    running without a backend), the localStorage-backed mock client keeps
 *    the whole UI working offline with a demo user.
 *
 * `isDemoMode()` lets AI-backed services degrade gracefully (manual entry)
 * when Edge Functions are unavailable.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isSupabaseConfigured, getSupabase } from './supabaseClient'

export function isDemoMode(): boolean {
  return !isSupabaseConfigured
}

function buildClient(): SupabaseClient {
  if (!isSupabaseConfigured) return createMockClient() as unknown as SupabaseClient
  return getSupabase()
}

export const supabase = buildClient()

/* ------------------------------------------------------------------ */
/* Demo mock (active only when Supabase is not configured)              */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* localStorage-backed mock database                                    */
/* ------------------------------------------------------------------ */

const DB_KEY = 'sihatkah-demo-db'

interface DemoRow {
  id: string
  user_id: string
  [key: string]: unknown
}

function loadDb(): Record<string, DemoRow[]> {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function saveDb(db: Record<string, DemoRow[]>) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch {
    /* storage full — demo data simply does not persist */
  }
}

const DEMO_USER_ID = 'demo-user'

function rowsFor(db: Record<string, DemoRow[]>, table: string): DemoRow[] {
  if (!db[table]) db[table] = []
  return db[table]
}

/* ------------------------------------------------------------------ */
/* Auth                                                                 */
/* ------------------------------------------------------------------ */

const SESSION_KEY = 'sihatkah-demo-session'

const DEMO_PROFILE = {
  id: DEMO_USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'demo@sihatkah.app',
  email_confirmed_at: new Date().toISOString(),
  phone: '',
  confirmed_at: new Date().toISOString(),
  last_sign_in_at: new Date().toISOString(),
  app_metadata: { provider: 'demo' },
  user_metadata: { full_name: 'Demo User' },
  identities: [],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

const DEMO_SESSION = {
  access_token: 'demo-access-token',
  refresh_token: 'demo-refresh-token',
  token_type: 'bearer' as const,
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: DEMO_PROFILE,
}

type AuthListener = (event: string, session: typeof DEMO_SESSION | null) => void

type SupabaseError = { message: string } | null

/** Minimal structural type compatible with @supabase/supabase-js Session/User. */
type SessionLike = {
  access_token: string
  refresh_token: string
  token_type: 'bearer'
  expires_in: number
  expires_at: number
  user: {
    id: string
    aud: string
    role?: string
    email?: string
    app_metadata: Record<string, unknown>
    user_metadata: Record<string, unknown>
    created_at: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

const authListeners = new Set<AuthListener>()

function storedSession(): typeof DEMO_SESSION | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function setStoredSession(session: typeof DEMO_SESSION | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(SESSION_KEY)
}

/* ------------------------------------------------------------------ */
/* Query builder                                                        */
/* ------------------------------------------------------------------ */

type Filter = { col: string; val: unknown; op: '=' | 'neq' }

class MockQuery {
  private table = ''
  private filters: Filter[] = []
  private selectCols = '*'
  private orderCols: string[] = []
  private payloads: Record<string, unknown>[] = []
  private upsertKeys: string[] | null = null
  private mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'

  from(table: string) {
    const q = new MockQuery()
    q.table = table
    return q
  }

  select(cols = '*') {
    this.selectCols = cols
    return this
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, val, op: '=' })
    return this
  }

  neq(col: string, val: unknown) {
    this.filters.push({ col, val, op: 'neq' })
    return this
  }

  order(col: string, _opts?: { ascending?: boolean }) {
    this.orderCols.push(col)
    return this
  }

  insert(payload: Record<string, unknown> | Record<string, unknown>[], _opts?: unknown) {
    this.mode = 'insert'
    this.payloads = Array.isArray(payload) ? payload : [payload]
    return this
  }

  update(payload: Record<string, unknown>) {
    this.mode = 'update'
    this.payloads = [payload]
    return this
  }

  upsert(
    payload: Record<string, unknown> | Record<string, unknown>[],
    opts?: { onConflict?: string; ignoreDuplicates?: boolean },
  ) {
    this.mode = 'upsert'
    this.payloads = Array.isArray(payload) ? payload : [payload]
    this.upsertKeys = opts?.onConflict ? opts.onConflict.split(',') : null
    return this
  }

  delete() {
    this.mode = 'delete'
    return this
  }

  private matches(row: DemoRow): boolean {
    return this.filters.every((f) =>
      f.op === '=' ? row[f.col] === f.val : row[f.col] !== f.val,
    )
  }

  /** Execute against the mock store; resolves with Supabase-style results. */
  private exec(): { data: unknown; error: { message: string } | null } {
    const db = loadDb()
    const rows = rowsFor(db, this.table)

    if (this.mode === 'select') {
      let out = rows.filter((r) => this.matches(r))
      if (this.orderCols.length) {
        out = [...out].sort((a, b) => {
          for (const col of this.orderCols) {
            const av = String(a[col] ?? '')
            const bv = String(b[col] ?? '')
            if (av !== bv) return av < bv ? 1 : -1 // descending, as used by the app
          }
          return 0
        })
      }
      saveDb(db)
      return { data: out, error: null }
    }

    if (this.mode === 'insert') {
      const inserted: DemoRow[] = []
      for (const p of this.payloads) {
        const row = { ...p, id: (p.id as string) ?? crypto.randomUUID() } as DemoRow
        rows.push(row)
        inserted.push(row)
      }
      saveDb(db)
      return { data: this.selectCols !== '*' ? inserted : null, error: null }
    }

    if (this.mode === 'update') {
      for (const r of rows) {
        if (this.matches(r)) Object.assign(r, this.payloads[0])
      }
      saveDb(db)
      return { data: null, error: null }
    }

    if (this.mode === 'upsert') {
      const keys = this.upsertKeys ?? ['id']
      for (const p of this.payloads) {
        const conflict = rows.find((r) => keys.every((k) => p[k] === r[k]))
        if (conflict) Object.assign(conflict, p)
        else {
          const row = { ...p, id: (p.id as string) ?? crypto.randomUUID() } as DemoRow
          rows.push(row)
        }
      }
      saveDb(db)
      return { data: null, error: null }
    }

    if (this.mode === 'delete') {
      db[this.table] = rows.filter((r) => !this.matches(r))
      saveDb(db)
      return { data: null, error: null }
    }

    return { data: null, error: null }
  }

  /**
   * Make the query awaitable with Supabase's `{ data, error }` result shape.
   * Because `then` consumes the query, also expose `maybeSingle`/`single`
   * which return an awaitable with at most one row.
   */
  // `data` is typed loosely (any): rows mirror server schemas that live on
  // the full-app branch, so callers map their own row shapes as before.
  then(
    resolve?: (result: { data: any; error: SupabaseError }) => void,
    reject?: (e: unknown) => void,
  ): Promise<{ data: any; error: SupabaseError }> {
    const promise = new Promise<{ data: any; error: SupabaseError }>((res, rej) => {
      void Promise.resolve().then(() => {
        try {
          const result = this.exec()
          res(result)
        } catch (e) {
          rej(e)
        }
      })
    })
    if (resolve) void promise.then(resolve).catch(() => undefined)
    if (reject) void promise.catch(reject)
    return promise
  }

  maybeSingle<T = Record<string, unknown>>(): Promise<{ data: T | null; error: SupabaseError }> {
    return this.then().then((result) => {
      const arr = Array.isArray(result.data) ? result.data : []
      return { data: (arr[0] as T) ?? null, error: result.error }
    })
  }

  single<T = Record<string, unknown>>(): Promise<{ data: T; error: SupabaseError }> {
    return this.then().then((result) => {
      const arr = Array.isArray(result.data) ? result.data : []
      return { data: arr[0] as T, error: result.error }
    })
  }
}


/* ------------------------------------------------------------------ */
/* Client                                                               */
/* ------------------------------------------------------------------ */

function createMockClient() {
  return {
    from: (table: string) => new MockQuery().from(table),

    auth: {
      async getSession(): Promise<{ data: { session: SessionLike | null }; error: SupabaseError }> {
        return { data: { session: storedSession() as unknown as SessionLike | null }, error: null as SupabaseError }
      },
      onAuthStateChange(listener: AuthListener) {
        authListeners.add(listener)
        // Report the initial state once, mirroring Supabase behaviour.
        void Promise.resolve().then(() => listener('INITIAL_SESSION', storedSession()))
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(listener)
                return undefined
              },
            },
          },
        }
      },
      async signInWithPassword(_credentials?: unknown): Promise<{ data: { session: SessionLike }; error: SupabaseError }> {
        setStoredSession(DEMO_SESSION)
        authListeners.forEach((l) => l('SIGNED_IN', DEMO_SESSION))
        return { data: { session: DEMO_SESSION as unknown as SessionLike }, error: null as SupabaseError }
      },
      async signUp(_credentials?: unknown): Promise<{ data: { session: SessionLike }; error: SupabaseError }> {
        setStoredSession(DEMO_SESSION)
        authListeners.forEach((l) => l('SIGNED_IN', DEMO_SESSION))
        return { data: { session: DEMO_SESSION as unknown as SessionLike }, error: null as SupabaseError }
      },
      async signOut(): Promise<{ error: SupabaseError }> {
        setStoredSession(null)
        authListeners.forEach((l) => l('SIGNED_OUT', null))
        return { error: null }
      },
      async resetPasswordForEmail(_email?: string, _opts?: unknown): Promise<{ error: SupabaseError }> {
        return { error: null as SupabaseError }
      },
      async updateUser(_attrs?: unknown): Promise<{ error: SupabaseError }> {
        return { error: null as SupabaseError }
      },
      async getUser(): Promise<{ data: { user: SessionLike['user'] | null }; error: SupabaseError }> {
        return { data: { user: (storedSession() as unknown as SessionLike | null)?.user ?? null }, error: null as SupabaseError }
      },
    },

    functions: {
      // No Edge Functions in this snapshot — callers fall back to
      // deterministic local analysis instead.
      async invoke<T = unknown>(
        _fn: string,
        _opts?: { body?: unknown; headers?: Record<string, string> },
      ): Promise<{ data: T | null; error: SupabaseError }> {
        return {
          data: null,
          error: { message: 'Not available in the frontend-only snapshot.' },
        }
      },
    },
  }
}
