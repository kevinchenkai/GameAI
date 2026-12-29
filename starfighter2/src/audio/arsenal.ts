// AudioGen layers are baked into the worker, never fetched during combat.
// The procedural attack still defines the exact timing of each gameplay cue.
import boost from './boost.wav?inline'
import pulse from './pulse.wav?inline'
import salvo from './salvo.wav?inline'
import breach from './breach.wav?inline'

export const arsenal = {
  launch: { url: boost, attack: 0.57, body: 0.38 },
  cannon: { url: pulse, attack: 0.76, body: 0.065 },
  volley: { url: salvo, attack: 0.72, body: 0.22 },
  shipBurst: { url: breach, attack: 0.76, body: 0.38 },
}
export const layerRate = 24000

// Only accepts canonical mono PCM16 from tools/music/master.py. AudioContext
// isn't available in a worker and shouldn't be opened before a user gesture.
export function mixLayer(base: Float32Array, bytes: Uint8Array, attack: number, body: number) {
  const wav = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 46 || wav.getUint32(0) !== 0x52494646 || wav.getUint32(16, true) !== 16 ||
    wav.getUint16(20, true) !== 1 || wav.getUint16(22, true) !== 1 || wav.getUint32(24, true) !== layerRate ||
    wav.getUint16(34, true) !== 16 || wav.getUint32(36) !== 0x64617461 ||
    wav.getUint32(40, true) !== bytes.length - 44 || bytes.length % 2) return base
  const frames = (bytes.length - 44) / 2
  const out = new Float32Array(Math.max(base.length, frames))
  for (let i = 0; i < out.length; i++) {
    const sample = i < frames ? wav.getInt16(44 + i * 2, true) / 32768 : 0
    out[i] = Math.min(0.95, Math.max(-0.95, (base[i] ?? 0) * attack + sample * body))
  }
  return out
}

export function addBody(cue: keyof typeof arsenal, base: Float32Array) {
  const { url, attack, body } = arsenal[cue]
  const raw = atob(url.slice(url.indexOf(',') + 1))
  return mixLayer(base, Uint8Array.from(raw, c => c.charCodeAt(0)), attack, body)
}
