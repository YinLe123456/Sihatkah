import type { TrackerId } from '../state/OnboardingContext'

export interface MeasurementRecord {
  value: number
  secondary?: number
  unit: string
  recordedAt: Date
}

export interface TrackerMeta {
  label: string
  unit: string
  icon: string
}

export const trackerMeta: Record<TrackerId, TrackerMeta> = {
  glucose: { label: 'Blood glucose', unit: 'mmol/L', icon: 'droplet' },
  bloodPressure: { label: 'Blood pressure', unit: 'mmHg', icon: 'heart' },
  cholesterol: { label: 'Cholesterol / lipid panel', unit: 'mmol/L', icon: 'testtube' },
  medication: { label: 'Medication intake', unit: 'doses', icon: 'pill' },
  meals: { label: 'Daily meals', unit: 'logged', icon: 'utensils' },
  sleep: { label: 'Sleep duration', unit: 'hrs', icon: 'moon' },
  activity: { label: 'Physical activity', unit: 'steps', icon: 'steps' },
  symptoms: { label: 'Symptoms', unit: 'entries', icon: 'clipboard' },
  weight: { label: 'Body weight', unit: 'kg', icon: 'scale' },
}

