export type PrototypeScreen = 'map' | 'intro' | 'mission' | 'complete'

export type MissionStage = 1 | 2 | 3

export interface JourneyRegion {
  id: string
  title: string
  mentor: string
  icon: string
  available: boolean
  className: string
}

export interface WallSummary {
  gap: number
  parts: number[]
  gate: number
}
