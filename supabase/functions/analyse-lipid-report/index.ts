// Supabase Edge Function: analyse-lipid-report
//
// Extracts a lipid panel (total cholesterol, LDL, HDL, triglycerides) from a
// photograph of a laboratory blood test report using ILMU Vision OCR.
//
// Hard rules encoded in the prompt AND in post-validation:
//  - Values that are unreadable, ambiguous or absent are returned as null —
//    never guessed or estimated.
//  - The lab's printed reference ranges are captured verbatim as text.
//  - No diagnosis, no cardiovascular-risk scoring, no medication advice.
//
// Auth: Supabase user JWT. Consent: explicit `consent: true` body flag.
// Secrets: ILMU_API_KEY, ILMU_API_KEY2.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

const SYSTEM_PROMPT = `You are a careful medical laboratory report reader for a health tracking app.
You receive a photograph of a blood test report and extract the lipid panel.

Rules:
- Extract ONLY values that are clearly printed and legible: total cholesterol, LDL cholesterol, HDL cholesterol, triglycerides, and non-HDL cholesterol if printed.
- If a value is unreadable, ambiguous, or absent, return null for it. NEVER guess, estimate or infer a value.
- If the report's units are mg/dL, still return each numeric value exactly as printed together with the unit you detected.
- Capture the laboratory's own printed reference ranges verbatim as a short string (e.g. "TC < 5.2 mmol/L, LDL < 3.4 mmol/L"). If no ranges are printed, return null.
- Capture the test date printed on the report as YYYY-MM-DD if legible, else null.
- Capture the fasting status only if the report states it; otherwise "unknown".
- Do NOT interpret, diagnose, score cardiovascular risk, or give advice.
- Reply ONLY with JSON:
{"totalCholesterol":number|null,"ldl":number|null,"hdl":number|null,"triglycerides":number|null,"unit":"mmol/L"|"mg/dL","nonHdl":number|null,"labRanges":string|null,"testDate":string|null,"fasting":"fasting"|"non-fasting"|"unknown","notes":string[],"readable":boolean}
- "readable" is true only if at least one lipid value was clearly extracted.
- "notes" may list short factual observations like "LDL not printed on this report".`

function toMmol(value: number, unit: string, isTriglycerides: boolean): number | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const factor = isTriglycerides ? 0.01129 : 0.02586
  return unit === 'mg/dL' ? Math.round(value * factor * 100) / 100 : Math.round(value * 100) / 100
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing authorization header' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)

  let body: { image?: unknown; consent?: unknown }
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }
  if (body.consent !== true) return json({ error: 'User consent required for report processing' }, 403)
  const image = typeof body.image === 'string' ? body.image : ''
  if (!image.startsWith('data:image/')) return json({ error: 'Invalid image payload' }, 400)
  if (image.length > 20_000_000) return json({ error: 'Image too large' }, 413)

  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')].filter(Boolean)
  if (keys.length === 0) return json({ error: 'AI service is not configured.' }, 503)

  for (const key of keys) {
    try {
      const res = await fetch(ILMU_API_URL, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ILMU_VISION_MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Extract the lipid panel from this blood test report photograph.' },
                { type: 'image_url', image_url: { url: image, detail: 'high' } },
              ],
            },
          ],
          max_tokens: 600,
          temperature: 0,
        }),
      })
      if (!res.ok) {
        const t = await res.text().catch(() => '')
        console.error('ILMU error:', res.status, t.slice(0, 200))
        if (res.status === 429) return json({ error: 'AI service is busy. Please try again shortly.' }, 429)
        continue
      }
      const data = await res.json()
      const content: string = data.choices?.[0]?.message?.content ?? ''
      const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')
      const parsed = JSON.parse(cleaned)

      const unit = parsed.unit === 'mg/dL' ? 'mg/dL' : 'mmol/L'
      const isTg = (field: string) => field === 'triglycerides'
      const result = {
        totalCholesterol: toMmol(Number(parsed.totalCholesterol), unit, false),
        ldl: toMmol(Number(parsed.ldl), unit, false),
        hdl: toMmol(Number(parsed.hdl), unit, false),
        triglycerides: toMmol(Number(parsed.triglycerides), unit, isTg('triglycerides')),
        labRanges: typeof parsed.labRanges === 'string' && parsed.labRanges.trim() ? parsed.labRanges.trim().slice(0, 300) : null,
        testDate: typeof parsed.testDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.testDate) ? parsed.testDate : null,
        fasting: parsed.fasting === 'fasting' || parsed.fasting === 'non-fasting' ? parsed.fasting : 'unknown',
        readable: Boolean(parsed.readable) &&
          [parsed.totalCholesterol, parsed.ldl, parsed.hdl, parsed.triglycerides].some(
            (v: unknown) => typeof v === 'number' && Number.isFinite(v) && (v as number) > 0,
          ),
        notes: Array.isArray(parsed.notes) ? parsed.notes.map(String).slice(0, 5) : [],
        model: ILMU_VISION_MODEL,
      }
      return json(result)
    } catch (err) {
      console.error('analyse-lipid-report attempt failed:', err instanceof Error ? err.message : err)
    }
  }
  return json({ error: 'Report analysis failed. Please enter the values manually.' }, 502)
})
