import { createContext, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

interface RecordingState {
  /** Whether a recording sheet is open anywhere (drives the + → X rotation). */
  sheetOpen: boolean
  setSheetOpen: (open: boolean) => void
}

const RecordingContext = createContext<RecordingState | null>(null)

export function RecordingProvider({ children }: { children: ReactNode }) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const value = useMemo(() => ({ sheetOpen, setSheetOpen }), [sheetOpen])
  return <RecordingContext.Provider value={value}>{children}</RecordingContext.Provider>
}

export function useRecording(): RecordingState {
  const ctx = useContext(RecordingContext)
  if (!ctx) throw new Error('useRecording must be used inside RecordingProvider')
  return ctx
}
