import { supabase, isDemoMode as isDemo } from '../lib/supabase'
import { compressImage } from './deviceAnalysis'

/** Structured lipid panel extracted from a lab report photo. Values the AI
 *  could not read confidently are null — they are never guessed. All
 *  concentrations are returned in mmol/L. */
export interface ExtractedLipidPanel {
  totalCholesterol: number | null
  ldl: number | null
  hdl: number | null
  triglycerides: number | null
  /** Lab's printed reference ranges, captured verbatim (e.g. "TC < 5.2 mmol/L"). */
  labRanges: string | null
  /** Test date printed on the report (YYYY-MM-DD) if legible. */
  testDate: string | null
  /** Fasting status printed on the report, if stated. */
  fasting: 'fasting' | 'non-fasting' | 'unknown'
  /** True when at least one value was read; false means "enter manually". */
  readable: boolean
  /** Non-fatal notes (e.g. "LDL not printed on this report"). */
  notes: string[]
  model: string
}

/**
 * Compress a lab report photo for OCR. Reports are text-heavy, so a larger
 * long edge than device scans keeps small printed digits legible.
 */
export async function compressReportImage(dataUrl: string, maxEdge = 1600): Promise<string> {
  return compressImage(dataUrl, maxEdge, 0.8)
}

/**
 * Extract a lipid panel from a blood test report photo via the authenticated
 * analyse-lipid-report Edge Function. Never guesses: unreadable values come
 * back null. The caller must show the result in the confirmation form before
 * anything is saved.
 */
export async function analyseLipidReport(imageDataUrl: string): Promise<ExtractedLipidPanel> {
  if (isDemo()) {
    throw new Error(
      'Blood report analysis is not available in demo mode. Please enter the lipid values manually.',
    )
  }
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Please sign in again to analyse a blood report.')

  const { data, error } = await supabase.functions.invoke('analyse-lipid-report', {
    body: { image: imageDataUrl, consent: true },
    headers: { Authorization: `Bearer ${token}` },
  })
  if (error) {
    const ctx = (error as unknown as { context?: { error?: string } }).context
    throw new Error(ctx?.error ?? 'Report analysis is unavailable. Please enter the values manually.')
  }
  const result = data as Partial<ExtractedLipidPanel> | null
  if (!result || typeof result !== 'object') {
    throw new Error('Could not interpret the report. Please enter the values manually.')
  }
  return {
    totalCholesterol: result.totalCholesterol ?? null,
    ldl: result.ldl ?? null,
    hdl: result.hdl ?? null,
    triglycerides: result.triglycerides ?? null,
    labRanges: result.labRanges ?? null,
    testDate: result.testDate ?? null,
    fasting: result.fasting === 'fasting' || result.fasting === 'non-fasting' ? result.fasting : 'unknown',
    readable: Boolean(result.readable),
    notes: Array.isArray(result.notes) ? result.notes.map(String) : [],
    model: typeof result.model === 'string' ? result.model : 'unknown',
  }
}
