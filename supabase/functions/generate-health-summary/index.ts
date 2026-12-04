// Supabase Edge Function: generate-health-summary
//
// Explains ACTUAL computed health statistics in simple supportive language.
// The client computes all statistics deterministically and sends them; this
// function only phrases the explanation. AI text can never override the
// deterministic clinical rules - it only narrates the provided findings.
//
// Auth: Supabase user JWT. Secrets: ILMU_API_KEY, ILMU_API_KEY2.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer '))
    return json({ error: 'Missing authorization header' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_ANON_KEY'),
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)

  let body
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }
  if (!body.stats || typeof body.stats !== 'object')
    return json({ error: 'Missing computed stats' }, 400)

  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')]
    .filter((k) => Boolean(k))
  if (keys.length === 0) return json({ error: 'AI service is not configured.' }, 503)

  const system = `You write short, supportive health summaries for a health tracking app. You receive pre-computed statistics and a list of findings. Rules:
- Explain ONLY the provided findings. Never invent trends, causes or numbers.
- Never claim a food or meal caused a health change; associations are not causes.
- Never give medical diagnoses or medication advice.
- Use simple, warm language suitable for older adults. 3-6 sentences maximum.
- End with an encouraging practical next step, and suggest professional review when the findings include repeated elevated readings.
- Reply in JSON: {"summary":"<the text>"}`

  for (const key of keys) {
    try {
      const res = await fetch(ILMU_API_URL, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ILMU_VISION_MODEL,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: 'Period: ' + (body.period || 'recent') + '. Computed statistics: ' + JSON.stringify(body.stats) },
          ],
          max_tokens: 400,
          temperature: 0.3,
        }),
      })
      if (!res.ok) {
        const t = await res.text().catch(() => '')
        console.error('ILMU error:', res.status, t.slice(0, 200))
        if (res.status === 429) return json({ error: 'AI service is busy. Please try again shortly.' }, 429)
        continue
      }
      const data = await res.json()
      const content = (data.choices?.[0]?.message?.content || '')
        .replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
      const parsed = JSON.parse(content)
      if (parsed.summary) return json({ summary: parsed.summary })
      return json({ error: 'Could not generate a summary.' }, 502)
    } catch (err) {
      console.error('summary attempt failed:', err instanceof Error ? err.message : err)
    }
  }
  return json({ error: 'Summary generation failed. Please try again later.' }, 502)
})
