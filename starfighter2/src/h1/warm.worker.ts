// Prepare H2 one-shots in the hangar. Only the gesture handler touches Web Audio.
import { synthesize, type WarmCue } from '../audio/effects'

const rate = 44100
for (const cue of ['launch', 'cannon', 'impact', 'kill', 'volley', 'cancel', 'coreBreak', 'shipBurst'] as const) {
  const samples = synthesize(cue, rate)
  const result: WarmCue = { cue, rate, samples }
  self.postMessage(result, { transfer: [samples.buffer] })
}
// Ambient noise stays below 3 kHz. Bake last, off the gesture path.
for (const cue of ['dockAir','riftAir','mirrorAir'] as const) {
  const samples = synthesize(cue, 16000)
  const result: WarmCue = { cue, rate: 16000, samples }
  self.postMessage(result, { transfer: [samples.buffer] })
}
self.close()
