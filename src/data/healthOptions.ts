import {
  ClipboardList,
  TestTube2,
  Droplet,
  Footprints,
  HeartPulse,
  Leaf,
  Moon,
  Pill,
  Scale,
  Stethoscope,
  Utensils,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ConditionId, TrackerId } from '../state/OnboardingContext'

export interface ConditionOption {
  id: ConditionId
  label: string
  description: string
  icon: LucideIcon
}

export const conditionOptions: ConditionOption[] = [
  {
    id: 'diabetes',
    label: 'Diabetes',
    description: 'Log glucose readings and meal patterns.',
    icon: Droplet,
  },
  {
    id: 'hypertension',
    label: 'High blood pressure',
    description: 'Track blood pressure readings over time.',
    icon: HeartPulse,
  },
  {
    id: 'cholesterol',
    label: 'High cholesterol',
    description: 'Track lipid panels (LDL, HDL, total cholesterol, triglycerides) and saturated fat.',
    icon: TestTube2,
  },
  {
    id: 'other',
    label: 'Other health conditions',
    description: 'Tell us anything else you manage.',
    icon: Stethoscope,
  },
  {
    id: 'wellness',
    label: 'General wellness',
    description: 'Stay on top of your everyday health.',
    icon: Leaf,
  },
]

export interface TrackerOption {
  id: TrackerId
  label: string
  icon: LucideIcon
}

export const trackerOptions: TrackerOption[] = [
  { id: 'glucose', label: 'Blood glucose', icon: Droplet },
  { id: 'bloodPressure', label: 'Blood pressure', icon: HeartPulse },
  { id: 'cholesterol', label: 'Cholesterol / lipid panel', icon: TestTube2 },
  { id: 'medication', label: 'Medication intake', icon: Pill },
  { id: 'meals', label: 'Daily meals', icon: Utensils },
  { id: 'sleep', label: 'Sleep duration', icon: Moon },
  { id: 'activity', label: 'Physical activity', icon: Footprints },
  { id: 'symptoms', label: 'Symptoms', icon: ClipboardList },
  { id: 'weight', label: 'Body weight', icon: Scale },
]

export const conditionLabel = (id: ConditionId) =>
  conditionOptions.find((c) => c.id === id)?.label ?? id

export const trackerLabel = (id: TrackerId) =>
  trackerOptions.find((t) => t.id === id)?.label ?? id

export const languageOptions = [
  { id: 'en', label: 'English' },
  { id: 'zh', label: 'Mandarin' },
  { id: 'ms', label: 'Bahasa Melayu' },
] as const

export const goalOptions = [
  { id: 'manage-condition', label: 'Manage my health condition', description: 'Stay on top of an ongoing condition day to day.' },
  { id: 'build-habits', label: 'Build healthier habits', description: 'Small daily routines that add up.' },
  { id: 'track-progress', label: 'Track my progress', description: 'See how my readings change over time.' },
  { id: 'stay-informed', label: 'Understand my health better', description: 'Simple explanations of what my numbers mean.' },
] as const
