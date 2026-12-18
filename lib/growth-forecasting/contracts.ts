import type { Context } from '../growth/contracts.ts'

export const horizons = [7, 14, 30] as const
export type Horizon = typeof horizons[number]
export type ForecastContext = Context & { provenance: 'measured' | 'simulated' }
export type FollowerPoint = { day: number; followers: number }

export const policy = {
  training: 14,
  selectionOrigins: 5,
  rangeErrors: 20,
  naiveImprovement: 0.05,
  simplerWithin: 0.05,
  eligibleSnapshots: { 7: 14, 14: 28, 30: 45 },
} as const

export type ModelId = 'naive' | 'drift' | 'median' | 'ewma-02' | 'ewma-05' | 'theil-sen' | 'damped'
export type PreparedModel = { id: ModelId; latest: number; trend: number; damping?: number }
export type ErrorRange = [lower: number, upper: number]
