import { synth } from '../source/fx/synth.mjs'
import { catalog } from '../source/fx/catalog.mjs'
import { synth as synthIII } from '../source/iii/fx/synth.mjs'
import { catalog as collectionIII } from '../source/iii/fx/catalog.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'

const root = 'dist/sounds'
mkdirSync(root, { recursive: true })
const rate = 48000
const clamp = (x) => Math.min(1, Math.max(0, x))
const ramp = (x) => Math.sin(clamp(x) * Math.PI * 0.5) ** 2
function write(id, channels) {
  const path = root + '/' + id + '.wav'
  const frames = channels[0].length
  const buf = Buffer.alloc(frames * 4 + 44)
  buf.write('RIFF')
  buf.writeUInt32LE(buf.length - 8, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(rate, 24)
  buf.writeUInt32LE(rate * 4, 28)
  buf.writeUInt16LE(4, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(buf.length - 44, 40)
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < 2; c++) {
      const value = channels[c][i]
      if (!Number.isFinite(value) || Math.abs(value) > 1)
        throw RangeError(path + ' sample ' + i + ' ' + value)
      buf.writeInt16LE(Math.round(value * 32767), 44 + 4 * i + c * 2)
    }
  }
  writeFileSync(path, buf)
  console.log(path, frames / rate, 's')
}

function writeSequence(shots) {
  const length = (s) => Math.round(s.duration * rate)
  const n = shots.reduce((a, s) => a + length(s), 0)
  const master = [new Float32Array(n), new Float32Array(n)]
  const curve = (x) => 0.817 * Math.tanh(x / 0.89)
  let pos = 0
  for (const [j, shot] of shots.entries()) {
    const src = synthIII(shot, rate)
    const m = length(shot)
    const volume = shot.volume
    const clip = [new Float32Array(m), new Float32Array(m)]
    for (let c = 0; c < 2; c++)
      for (let i = 0; i < src[c].length; i++) {
        const s = src[c][i] * volume * ramp(i / (rate * 0.004))
        const fade = ramp((m - 1 - i) / (rate * 0.146))
        if (i < m) clip[c][i] = curve(s * fade)
        if (pos + i < n) {
          const tail = j === shots.length - 1 ? fade : ramp((m + rate * 0.215 - i) / (rate * 0.26))
          master[c][pos + i] += s * tail
        }
      }
    write(shot.id, clip)
    pos += m
  }
  master.forEach((ch) => {
    for (let i = 0; i < n; i++) ch[i] = curve(ch[i])
  })
  write('afterstrike-iii', master)
}

for (const spec of catalog) write(spec.id, synth(spec, rate))
writeSequence(collectionIII)
