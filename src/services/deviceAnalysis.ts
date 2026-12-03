import { supabase, isDemoMode as isDemo } from '../lib/supabase'

export interface DeviceReading {
  type: 'glucose' | 'systolic' | 'diastolic' | 'pulse' | 'weight' | 'temperature'
  value: number
  unit: string
}

export interface DeviceAnalysisResult {
  readings: DeviceReading[]
  display_text: string
  readable: boolean
  model: string
}

/**
 * Compress a captured photo to a base64 JPEG data URI suitable for the
 * analyse-device Edge Function. Images are processed in memory only — never
 * uploaded to storage. Long edge capped at 1024 px; JPEG quality 0.72 keeps
 * most device-display shots around 100–200 KB.
 */
export async function compressImage(
  dataUrl: string,
  maxEdge = 1024,
  quality = 0.72,
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Could not read the photo.'))
    el.src = dataUrl
  })
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Photo processing is not supported on this device.')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

/**
 * Send the (compressed) photo to the authenticated analyse-device Edge
 * Function, which calls ILMU Vision with the server-side ILMU_API_KEY.
 */
export async function analyseDeviceImage(
  imageDataUrl: string,
  device: string,
): Promise<DeviceAnalysisResult> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Please sign in again before scanning a device.')

  // Frontend-only snapshot: no Edge Functions are deployed. Return a neutral
  // placeholder so the scan UI flow stays demonstrable; manual entry remains
  // the way to input real readings.
  if (isDemo()) {
    return {
      readings: [],
      display_text: 'Device analysis is not available in this demo. Please enter the reading manually.',
      readable: false,
      model: 'demo',
    }
  }

  const { data, error } = await supabase.functions.invoke('analyse-device', {
    body: { image: imageDataUrl, device, consent: true },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    // functions.invoke surfaces non-2xx as a FunctionsHttpError with context.
    const ctx = (error as unknown as { context?: { error?: string } }).context
    throw new Error(ctx?.error ?? 'Vision service unavailable. Please try again later.')
  }
  const result = data as DeviceAnalysisResult
  if (!result || !Array.isArray(result.readings)) {
    throw new Error('Could not interpret the photo. Try a clearer shot or enter the reading manually.')
  }
  return result
}
