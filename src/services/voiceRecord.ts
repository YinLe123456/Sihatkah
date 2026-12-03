import { supabase, isDemoMode as isDemo } from '../lib/supabase'

export interface VoiceRecord {
  category: 'glucose' | 'bloodPressure' | 'weight' | 'temperature' | 'meal' | 'medication' | 'symptoms' | 'activity' | 'note'
  value: string | null
  unit: string | null
  title: string
  description: string
  context: string | null
  time: string | null
  confidence: 'high' | 'medium' | 'low'
}

export interface VoiceResult {
  transcript: string
  records: VoiceRecord[]
}

/**
 * Record audio from the microphone. Returns a base64 data URI of a webm/opus
 * blob. Recording stops after `seconds` or when the user calls stop().
 */
export async function startRecording(): Promise<{
  stop: () => Promise<{ dataUrl: string; mimeType: string }>
  cancel: () => void
  error?: never
}> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      'This browser does not support voice recording. Please use the Manual Entry option instead.',
    )
  }
  if (!window.isSecureContext) {
    throw new Error(
      'Microphone access requires a secure (HTTPS) connection. Open the app via its https:// address.',
    )
  }
  let stream: MediaStream
  try {
    // Called directly from the mic button tap, so the permission prompt is
    // allowed to appear (browser autoplay/permission policies require a user
    // gesture — satisfied here).
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    if (name === 'NotAllowedError') {
      throw new Error(
        'Microphone permission was denied. To enable it: tap the lock/info icon next to the address bar, set Microphone to Allow, then reload the page. You can also use Manual Entry instead.',
      )
    }
    if (name === 'NotFoundError') {
      throw new Error('No microphone was found on this device. Please use Manual Entry instead.')
    }
    throw new Error('Could not start recording. Please use Manual Entry instead.')
  }
  // iOS Safari only supports audio/mp4; Android/Chrome prefer webm/opus.
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const mimeCandidates = isIOS
    ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  recorder.start()

  return {
    cancel: () => { if (recorder.state !== 'inactive') recorder.stop(); stream.getTracks().forEach(t=>t.stop()) },
    stop: () => new Promise((resolve,reject) => {
      if (recorder.state === 'inactive') { reject(new Error('Recording already ended.')); return }
      recorder.onerror = () => {stream.getTracks().forEach(t=>t.stop());reject(new Error('Recording failed.'))}
      recorder.onstop = () => {
        stream.getTracks().forEach(t=>t.stop())
        const mime = (recorder.mimeType || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks,{type:mime})
        if (!blob.size) {reject(new Error('No audio captured.'));return}
        const reader = new FileReader(); reader.onload=()=>resolve({dataUrl:reader.result as string,mimeType:mime}); reader.onerror=()=>reject(new Error('Could not read recording.')); reader.readAsDataURL(blob)
      }
      recorder.stop()
    }),
  }
}

/** Send the recording to the authenticated transcribe-record Edge Function. */
export async function transcribeRecording(
  audioDataUrl: string,
  mimeType: string,
): Promise<VoiceResult> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Please sign in again to use voice recording.')

  // Frontend-only snapshot: transcription runs server-side in the full app.
  // Here the recording is accepted but transcription is unavailable, so the
  // user is steered to Manual Entry.
  if (isDemo()) {
    throw new Error(
      'Voice transcription is not available in this demo. Please use Manual Entry instead.',
    )
  }

  const { data, error } = await supabase.functions.invoke('transcribe-record', {
    body: { audio: audioDataUrl, mimeType, consent: true },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    const ctx = (error as unknown as { context?: Response }).context
    const detail = ctx && typeof ctx.json === 'function' ? await ctx.clone().json().catch(()=>null) : null
    throw new Error(detail?.error ?? 'Transcription failed. Check that transcribe-record is deployed.')
  }
  const result = data as VoiceResult
  if (!result || !Array.isArray(result.records)) {
    throw new Error('Could not understand the recording. Please try speaking a little slower.')
  }
  return result
}
