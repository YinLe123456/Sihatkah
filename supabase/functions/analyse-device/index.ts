// Supabase Edge Function: analyse-device
//
// Authenticated ILMU Vision OCR for medical device displays (glucose meters,
// blood pressure monitors, weighing scales, thermometers).
// - Requires a valid Supabase user JWT (Authorization: Bearer <access_token>).
// - ILMU_API_KEY is a server-side secret — never exposed to the client.
// - Images are processed in memory only; nothing is persisted.
//
// Deploy:
//   supabase functions deploy analyse-device
//   supabase secrets set ILMU_API_KEY=sk-...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface ExtractedReading {
  readings: Array<{
    type: 'glucose' | 'systolic' | 'diastolic' | 'pulse' | 'weight' | 'temperature'
    value: number
    unit: string
  }>
  display_text: string
  readable: boolean
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  // --- Auth: require a valid Supabase user JWT ---
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'Missing authorization header' }, 401)
  }
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)

  // --- Consent gate: the client must confirm AI processing consent ---
  let payload: { image?: string; device?: string; consent?: boolean }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }
  const { image, device, consent } = payload
  if (consent !== true) return json({ error: 'User consent required for image processing' }, 403)
  if (!image || !device) return json({ error: 'Missing image or device field' }, 400)
  if (!['glucose', 'bloodPressure', 'weight', 'thermometer'].includes(device)) {
    return json({ error: 'Unsupported device type' }, 400)
  }
  if (!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) {
    return json({ error: 'Image must be a base64 PNG/JPEG/WebP data URI' }, 400)
  }
  // 20 MB matches the ILMU per-image limit; the client compresses well below this.
  if (image.length > 20 * 1024 * 1024 * 4 / 3) {
    return json({ error: 'Image too large' }, 413)
  }

  const devicePrompt: Record<string, string> = {
    glucose: 'a blood glucose meter',
    bloodPressure: 'a blood pressure monitor (upper display may show systolic/diastolic, a lower row may show pulse/heart rate)',
    weight: 'a weighing scale (body weight)',
    thermometer: 'a thermometer (body temperature)',
  }

  const systemPrompt = `You are a medical device display OCR assistant. The user photographed the LCD display of ${devicePrompt[device]}.

Extract ONLY the numeric values that are clearly visible on the display. Rules:
- Copy digits and decimal points EXACTLY as shown. Never guess, round, infer or complete partial values.
- If a digit, decimal point or unit is ambiguous, unreadable, blurry or obscured, set "readable": false and omit that reading.
- Include the unit exactly as printed on the display (e.g. mmol/L, mmHg, kg, lb, °C, °F). If no unit is printed, use the conventional unit for the device but flag "readable": false ONLY if digits themselves are unreadable — the unit alone being missing does not make the value unreadable.
- For blood pressure monitors: report systolic and diastolic separately; include pulse only if a heart-rate/pulse number is actually displayed.
- Ignore time, date, memoryrecall numbers, battery icons and other non-reading values.

Respond with ONLY valid JSON (no markdown fences) matching:
{"readings":[{"type":"glucose|systolic|diastolic|pulse|weight|temperature","value":<number>,"unit":"<unit as printed>"}],"display_text":"<the raw text visible on the display>","readable":true|false}`

  try {
    const res = await fetch(ILMU_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('ILMU_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ILMU_VISION_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract the reading from this device display photograph.' },
              { type: 'image_url', image_url: { url: image, detail: 'high' } },
            ],
          },
        ],
        max_tokens: 500,
        temperature: 0,
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.error('ILMU API error:', res.status, errText.slice(0, 500))
      const status = res.status === 429 ? 429 : res.status >= 500 ? 502 : 502
      return json(
        {
          error:
            res.status === 429
              ? 'Vision service is busy. Please try again in a moment.'
              : 'Vision service could not process the photo. Please try again or enter the reading manually.',
        },
        status,
      )
    }

    const data = await res.json()
    const content: string = data.choices?.[0]?.message?.content ?? ''
    // The model is instructed to emit bare JSON; strip fences defensively.
    const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
    let parsed: ExtractedReading
    try {
      parsed = JSON.parse(cleaned)
    } catch {
      return json(
        { error: 'Could not interpret the photo. Try a clearer shot or enter the reading manually.' },
        422,
      )
    }

    // --- Server-side validation: numbers must be finite positives; never trust blindly ---
    const validTypes = new Set(['glucose', 'systolic', 'diastolic', 'pulse', 'weight', 'temperature'])
    const readings = (Array.isArray(parsed.readings) ? parsed.readings : [])
      .filter(
        (r) =>
          r &&
          validTypes.has(r.type) &&
          Number.isFinite(r.value) &&
          r.value > 0 &&
          typeof r.unit === 'string' &&
          r.unit.length <= 12,
      )
      .map((r) => ({ type: r.type, value: r.value, unit: r.unit }))

    return json({
      readings,
      display_text: typeof parsed.display_text === 'string' ? parsed.display_text.slice(0, 200) : '',
      readable: Boolean(parsed.readable) && readings.length > 0,
      model: ILMU_VISION_MODEL,
    })
  } catch (err) {
    console.error('analyse-device failure:', err)
    return json({ error: 'Vision service unavailable. Please try again later.' }, 502)
  }
})
