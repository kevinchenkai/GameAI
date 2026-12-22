import { effects, sampleRate } from './effects.js'

let ctx, out
let enabled = false
let biteEnd = 0, nextSnack = 0, lastTake = 0
const buffers = new Map()

export function enable(on = true) {
  enabled = on
  if (!ctx && on) {
    try {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.54
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.knee.value = 8
      limiter.ratio.value = 8
      limiter.attack.value = 0.003
      limiter.release.value = 0.1
      out.connect(limiter)
      limiter.connect(ctx.destination)
    } catch {
      ctx = null
    }
  }
  if (!ctx) return
  if (on && ctx.state !== 'running') ctx.resume().catch(() => {})
  out.gain.setTargetAtTime(on ? 0.54 : 0, ctx.currentTime, 0.01)
}

function play(name, rate = 1, volume = 1, take = 0) {
  if (!enabled || !ctx) return
  const key = name + take
  if (!buffers.has(key)) {
    const data = effects[name](take)
    const buffer = ctx.createBuffer(1, data.length, sampleRate)
    buffer.getChannelData(0).set(data)
    buffers.set(key, buffer)
  }
  const source = ctx.createBufferSource()
  source.buffer = buffers.get(key)
  source.playbackRate.value = rate
  const gain = ctx.createGain()
  gain.gain.value = volume
  source.connect(gain)
  gain.connect(out)
  source.start()
  return source.buffer.duration / rate
}

const pitch = [1.02, 1, 0.97, 1, 0.94]
export function bite(tier, chain) {
  if (!enabled || !ctx) return
  const now = ctx.currentTime
  const big = tier >= 3
  // Leave irregular gaps in a stream of pickups. Big bites can use the gap.
  if (now < biteEnd || (!big && now < nextSnack)) return
  lastTake = (lastTake + 1 + Math.floor(Math.random() * 2)) % 3
  const rate = pitch[tier] * (0.97 + Math.random() * 0.06)
  const volume = now - biteEnd < 0.55 && chain > 1 ? 0.64 : 0.92
  const duration = play(big ? 'meal' : 'snack', rate, volume, lastTake)
  biteEnd = now + duration + 0.05
  nextSnack = biteEnd + 0.27 + Math.random() * 0.38
}

export const click = (name = 'tap') => play(name)
export const up = (big = false) => play(big ? 'win' : 'up')
export const tick = () => play('tick', 1.14, 0.58)
export const timeUp = () => play('timeUp')
export const dash = () => play('dash')
export const bump = () => play('bump')
export const gulp = () => play('gulp')
export const jump = () => play('jump')
export const badge = () => play('badge')
export const bell = () => play('bell')
