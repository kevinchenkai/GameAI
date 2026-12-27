// H1 is a short encounter, never a ranked mission. No fields are added to v1.4 snapshots at runtime.
export type H1Id =
  'h1-gates' | 'h1-anchors' | 'h1-score' | 'h1-breaker' | 'h1-echo' | 'h1-eclipse' | 'h1-sealed'
export const H1_CONTRACT = '0.7.0-h1'
export type StageId = 'ice' | 'corona'
export const H2_CONTRACT = '0.8.0-h2'
export type H1Role =
  'skim' | 'shutter' | 'crook' | 'mooring' | 'breaker' | 'glider' | 'chord' | 'scribe' | 'relay' | 'eclipse' | 'socket'
export interface H1Unit {
  role: H1Role
  born: number
  origin: number
  group: number
  side: -1 | 0 | 1
  sealedUntil: number
  // Original mission ticks, not clip-relative ticks. Zero means no pending signal.
  warnAt: number
  fireAt: number
  aim?: Readonly<{ x: number; y: number }>
  // A lure copies the recorded destination only once, before its source may leave the field.
  lure?: Readonly<{ x: number; y: number; approach: number }>
  stopped: boolean
}
