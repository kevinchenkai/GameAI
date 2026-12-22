import { Vector3 } from 'three'
import { createAttack, catalog } from './index.mjs'
import { synth } from './synth.mjs'
export function createPlayer(
  parent,
  { audioContext = null, destination = audioContext?.destination, voices = 4, seed = 42 } = {}
) {
  if (!Number.isInteger(voices) || voices < 1) throw new RangeError('Use at least one voice')
  const bank = new Map(),
    sounds = new Map(),
    active = []
  function allocate(id) {
    if (!catalog.some((s) => s.id === id)) throw new RangeError('Unknown attack ' + id)
    const existing = bank.get(id) ?? []
    if (!bank.has(id)) bank.set(id, existing)
    let slot = existing.find((s) => !s.playing)
    if (!slot) {
      const effect = createAttack(id, { seed: seed + existing.length })
      parent.add(effect.root)
      slot = { effect, playing: false, serial: 0 }
      existing.push(slot)
    }
    return slot
  }
  function warm(id) {
    if (!bank.has(id)) allocate(id)
    if (audioContext && !sounds.has(id)) {
      const pcm = synth(catalog.find((s) => s.id === id))
      const buf = audioContext.createBuffer(2, pcm[0].length, 48000)
      pcm.forEach((a, c) => buf.copyToChannel(a, c))
      sounds.set(id, buf)
    }
  }
  function stop(slot) {
    if (!slot.playing) return
    slot.playing = false
    slot.effect.seek(0)
    active.splice(active.indexOf(slot), 1)
    if (slot.audio) {
      const t = audioContext.currentTime
      slot.gain.gain.setTargetAtTime(0, t, 0.006)
      slot.audio.stop(t + 0.04)
      slot.audio = null
    }
    slot.callback = slot.strike = null
    slot.gain = null
  }
  function cast(
    id,
    position = new Vector3(),
    {
      duration = 5,
      scale = 1,
      intensity = 1,
      tint = 0xffffff,
      yaw = 0,
      volume = 0.75,
      onImpact,
      onStrike
    } = {}
  ) {
    if (
      ![duration, 5 / duration, scale, yaw, volume, intensity, position.x, position.y, position.z].every(
        Number.isFinite
      ) ||
      duration <= 0 ||
      scale <= 0 ||
      intensity < 0 ||
      volume < 0
    )
      throw new RangeError(
        'Use finite coordinates, positive duration and scale, and nonnegative intensity and volume'
      )
    for (const fn of [onStrike, onImpact])
      if (fn != null && typeof fn !== 'function') throw new TypeError('Expected an event callback')
    warm(id)
    if (active.length >= voices) stop(active[0])
    const slot = allocate(id),
      fx = slot.effect,
      serial = ++slot.serial
    slot.playing = true
    slot.rate = 5 / duration
    slot.callback = onImpact
    slot.strike = onStrike
    slot.cursor = 0
    fx.root.position.copy(position)
    fx.root.rotation.set(0, yaw, 0)
    fx.root.scale.setScalar(scale)
    fx.uni.uGain.value = intensity
    fx.uni.uTint.value.set(tint)
    fx.seek(0)
    if (audioContext && volume > 0) {
      const node = audioContext.createBufferSource(),
        gain = audioContext.createGain()
      node.buffer = sounds.get(id)
      node.playbackRate.value = slot.rate
      gain.gain.value = volume
      node.connect(gain)
      gain.connect(destination)
      node.onended = () => {
        node.disconnect()
        gain.disconnect()
      }
      node.start()
      slot.audio = node
      slot.gain = gain
    }
    active.push(slot)
    return {
      impactAfter: fx.spec.hit / slot.rate,
      get playing() {
        return slot.playing && slot.serial === serial
      },
      stop: () => {
        if (slot.serial === serial) stop(slot)
      }
    }
  }
  function update(seconds) {
    if (seconds < 0 || !Number.isFinite(seconds)) throw new RangeError('Expected delta seconds')
    for (const [slot, serial] of active.map((s) => [s, s.serial])) {
      if (!slot.playing || serial !== slot.serial) continue
      const f = slot.effect,
        { id, hits } = f.spec
      f.update(seconds * slot.rate)
      while (slot.playing && serial === slot.serial && slot.cursor < hits.length) {
        const index = slot.cursor,
          hit = hits[index]
        if (f.time + 1e-9 < hit.at) break
        slot.cursor++
        const final = slot.cursor === hits.length
        if (!slot.strike && !(final && slot.callback)) continue
        const root = f.root,
          scale = root.scale.x
        const position = new Vector3(hit.x, 0, hit.z)
          .multiplyScalar(scale)
          .applyQuaternion(root.quaternion)
          .add(root.position)
        if (slot.strike)
          slot.strike({
            id,
            index,
            final,
            kind: hit.kind,
            time: hit.at / slot.rate,
            position: position.clone(),
            radius: hit.radius * scale
          })
        if (final && slot.playing && serial === slot.serial && slot.callback) slot.callback(position, id)
      }
      if (serial === slot.serial && f.time >= 5 - 1e-9) stop(slot)
    }
  }
  function dispose() {
    for (const s of [...active]) stop(s)
    for (const list of bank.values()) for (const s of list) s.effect.dispose()
    bank.clear()
    sounds.clear()
  }
  return {
    cast,
    update,
    warm,
    dispose,
    get count() {
      return active.length
    }
  }
}
