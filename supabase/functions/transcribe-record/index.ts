// Supabase Edge Function: transcribe-record
//
// Voice-to-records pipeline for Sihatkah:
//   1. Receives a short audio recording (webm/ogg/mp3, <60 s, base64 data URI).
//   2. ILMU transcription converts speech to text (English / Bahasa Melayu /
//      Mandarin / mixed where supported).
//   3. An ILMU language model extracts structured health records from the
//      transcript (glucose, BP, weight, temperature, meals, medication,
//      symptoms, activity) — multiple records per recording supported.
//   4. Returns the transcript AND structured records; the client shows both
//      for user editing/confirmation. NOTHING is saved server-side; audio is
//      processed in memory only.
//
// Auth: Supabase user JWT. Secrets: ILMU_API_KEY, ILMU_API_KEY2.
// Logs: [VOICE] bytes=... status=... | [EXTRACT] records=N | no PHI logging.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ILMU_API_URL = 'https://api.ilmu.ai/v1/chat/completions'
const ILMU_VISION_MODEL = 'ilmu-vision-v1.3' // handles audio+text multimodal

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

const MAX_AUDIO_BASE64 = 8 * 1024 * 1024 // ~6 MB raw audio, ample for 60 s

interface ExtractedRecord {
  category:
    | 'glucose' | 'bloodPressure' | 'cholesterol' | 'weight' | 'temperature'
    | 'meal' | 'medication' | 'symptoms' | 'activity' | 'note'
  /** Numeric value(s); null for meals/symptoms. */
  value: string | null
  unit: string | null
  title: string
  description: string
  /** fasted/before/after/random for glucose; time-of-day for meals. */
  context: string | null
  /** "HH:MM" when the user stated a time; null otherwise. */
  time: string | null
  confidence: 'high' | 'medium' | 'low'
}

const EXTRACT_PROMPT = `You convert spoken health logs into structured records for a health tracking app.

The transcript may contain MULTIPLE records (e.g. "my sugar was 8.5 before breakfast, I ate nasi lemak and took metformin"). Extract each one separately.

Return ONLY valid JSON (no markdown):
{"transcript":"<the full spoken text>","records":[{"category":"glucose|bloodPressure|cholesterol|weight|temperature|meal|medication|symptoms|activity|note","title":"<short title>","value":"<number or systolic/diastolic like 128/82, or null>","unit":"<mmol/L|mmHg|kg|°C|dose|null>","description":"<one-line summary>","context":"<fasting|before breakfast|after meal|random|breakfast|lunch|dinner|null>","time":"<HH:MM or null>","confidence":"high|medium|low"}]}

Rules:
- Blood pressure: value "systolic/diastolic" (e.g. "128/82"), unit "mmHg".
- Glucose: unit null unless the speaker clearly stated mmol/L or mg/dL.
- Cholesterol / lipid panel: use category "cholesterol" when the speaker reports laboratory lipid results (total cholesterol, LDL, HDL, triglycerides, non-HDL). Put the FIRST stated lipid value in "value" (usually total cholesterol or LDL), unit "mmol/L" or "mg/dL" only if clearly stated (null otherwise), and list EVERY stated lipid value with its number in the description (e.g. "Total 5.8, LDL 3.9, HDL 1.1, triglycerides 2.0"). Mention fasting only if the speaker said they fasted. Never infer unstated values; if only one lipid value is spoken, list just that one.
- Do not invent values, times, or medication names that were not spoken.
- If a value is unclear in the audio, set confidence "low" and say what you heard in the description.
- Keep the original language of what was spoken in the description.
- Never output glucose advice, medication dosage recommendations, or diagnoses.`

async function callIlmu(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<string> {
  const res = await fetch(ILMU_API_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    console.error('ILMU error status:', res.status)
    if (res.status === 429) throw new Error('RATE')
    throw new Error('ILMU_FAILED')
  }
  const data = await res.json()
  return (data.choices?.[0]?.message?.content ?? '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer '))
    return json({ error: 'Missing authorization header' }, 401)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Invalid or expired session' }, 401)

  let body: { audio?: string; mimeType?: string; consent?: boolean }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }
  if (body.consent !== true)
    return json({ error: 'User consent required for audio transcription' }, 403)
  if (!body.audio || !/^data:(audio\/(webm|ogg|mp3|mpeg|mp4|m4a|wav)|audio\/\*);base64,[A-Za-z0-9+/=]+$/.test(body.audio)) {
    return json({ error: 'Audio must be a base64 webm/ogg/mp3/m4a/wav data URI' }, 400)
  }
  if (body.audio.length > MAX_AUDIO_BASE64) {
    return json({ error: 'Recording too long. Keep it under about a minute.' }, 413)
  }

  const keys = [Deno.env.get('ILMU_API_KEY'), Deno.env.get('ILMU_API_KEY2')]
    .filter((k): k is string => Boolean(k))
  if (keys.length === 0) return json({ error: 'Transcription service is not configured.' }, 503)

  console.log(`[VOICE] bytes≈${Math.round(body.audio.length * 0.75)} mime=${body.mimeType ?? 'audio/webm'}`)

  try {
    let lastErr = 'ILMU_FAILED'
    for (const key of keys) {
      try {
        // Step 1+2: transcription + extraction in a single multimodal call —
        // ILMU Vision v1.3 accepts audio data URIs alongside the prompt.
        const content = await callIlmu(key, {
          model: ILMU_VISION_MODEL,
          messages: [
            { role: 'system', content: EXTRACT_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Transcribe and extract the health records from this recording.' },
                { type: 'image_url', image_url: { url: body.audio } },
              ],
            },
          ],
          max_tokens: 1200,
          temperature: 0,
        })
        const parsed = JSON.parse(content) as {
          transcript?: string
          records?: ExtractedRecord[]
        }
        const records = Array.isArray(parsed.records) ? parsed.records.slice(0, 10) : []
        console.log(`[EXTRACT] records=${records.length}`)
        return json({
          transcript: typeof parsed.transcript === 'string' ? parsed.transcript : '',
          records,
        })
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err)
        if (lastErr === 'RATE') throw new Error('RATE')
        if (lastErr === 'ILMU_FAILED') continue // try next key
        // JSON.parse failure of the model output -> try next key once
      }
    }
    if (lastErr === 'RATE') {
      return json({ error: 'Transcription service is busy. Please try again shortly.' }, 429)
    }
    return json({ error: 'Could not transcribe the recording. Please try again or record in a quieter place.' }, 502)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === 'RATE')
      return json({ error: 'Transcription service is busy. Please try again shortly.' }, 429)
    console.error('transcribe-record failure:', err)
    return json({ error: 'Transcription failed. Please try again.' }, 502)
  }
})
