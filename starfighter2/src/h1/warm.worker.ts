// Prepare one-shots in the hangar. Only the gesture handler touches Web Audio.
import { synthesize, type WarmCue } from '../audio/effects'
import { addBody, arsenal, layerRate } from '../audio/arsenal'

self.onmessage = ({ data: recorded }: MessageEvent<boolean>) => {
  for (const cue of ['launch', 'cannon', 'volley', 'shipBurst', 'impact', 'kill', 'cancel', 'coreBreak'] as const) {
    const layered = recorded && cue in arsenal
    const rate = layered ? layerRate : 44100
    const base = synthesize(cue, rate)
    const samples = layered ? addBody(cue as keyof typeof arsenal, base) : base
    const result: WarmCue = { cue, rate, samples }
    self.postMessage(result, { transfer: [samples.buffer] })
  }
  // Ambient noise stays below 3 kHz. Bake last, off the gesture path.
  for (const cue of ['dockAir', 'riftAir', 'mirrorAir'] as const) {
    const samples = synthesize(cue, 16000)
    const result: WarmCue = { cue, rate: 16000, samples }
    self.postMessage(result, { transfer: [samples.buffer] })
  }
  self.close()
}
