import test from 'node:test'
import assert from 'node:assert/strict'
import { effects, sampleRate } from '../src/effects.js'
import * as sound from '../src/sound.js'

test('all effects start and end at silence with headroom for overlapping sounds', () => {
  for (const [name, render] of Object.entries(effects)) {
    const takes = ['snack', 'meal'].includes(name) ? 3 : 1
    for (let take = 0; take < takes; take++) {
      const data = render(take)
      assert.ok(data.length < sampleRate * 1.5, name)
      assert.ok(data[0] === 0 && data.at(-1) === 0, name)
      const peak = data.reduce((n, x) => Math.max(n, Math.abs(x)), 0)
      assert.ok(peak > 0.1 && peak < 0.9, name)
    }
  }
})

test('snacks have brief, varied sounds and buildings have a longer crunch', () => {
  for (let take = 0; take < 3; take++) {
    const snack = effects.snack(take)
    assert.ok(snack.length < sampleRate * 0.22)
    assert.notDeepEqual(snack, effects.snack((take + 1) % 3))
    assert.ok(effects.meal(take).length > snack.length)
  }
})

test('fast bites never overlap, leave pauses and respect mute', (t) => {
  const played = []
  const node = () => ({ connect() {}, gain: { setTargetAtTime() {} } })
  let clock = 0
  const AudioContext = globalThis.AudioContext
  t.after(() => {
    if (AudioContext) globalThis.AudioContext = AudioContext
    else delete globalThis.AudioContext
  })
  globalThis.AudioContext = class {
    state = 'running'
    get currentTime() { return clock }
    createGain = node
    createDynamicsCompressor() {
      return { ...node(), threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }
    }
    createBuffer(channels, size, rate) {
      const data = new Float32Array(size)
      return { duration: size / rate, getChannelData: () => data }
    }
    createBufferSource() {
      return { ...node(), playbackRate: {}, start() { played.push(this) } }
    }
  }
  sound.enable()
  sound.click()
  sound.click()
  assert.equal(played[0].buffer, played[1].buffer)
  sound.bite(0, 1)
  clock += 0.02
  sound.bite(0, 2)
  assert.equal(played.length, 3)
  sound.bite(4, 3)
  assert.equal(played.length, 3)
  clock = 0.32
  sound.bite(4, 4)
  assert.equal(played.length, 4)
  assert.ok(played[3].playbackRate.value < played[2].playbackRate.value)
  assert.ok(played[3].buffer.duration > played[2].buffer.duration)
  clock = 0.8
  sound.bite(0, 5)
  assert.equal(played.length, 4)
  clock = 1.5
  sound.enable(false)
  sound.bite(2, 4)
  sound.click()
  sound.up()
  assert.equal(played.length, 4)
  sound.enable(true)
  sound.bite(2, 5)
  assert.equal(played.length, 5)
  for (let i = 1; i <= 200; i++) {
    clock += 0.02
    sound.bite(0, i)
  }
  const extra = played.length - 5
  assert.ok(extra >= 4 && extra <= 8)
})
