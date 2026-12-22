import { createAttack } from './index.mjs'
import { describe } from './catalog.mjs'
import { makeGrain } from './grain.mjs'

function positive(number, name) {
  if (!Number.isFinite(number) || number <= 0) throw new RangeError(name + ' must be positive')
  return number
}

export function createPlayer(parent, { maxActive = 8, poolLimit = 5, onHit, bank } = {}) {
  if (!parent?.isObject3D) throw new TypeError('The parent must be a Three.js Object3D')
  if (
    !Number.isSafeInteger(maxActive) ||
    maxActive < 1 ||
    !Number.isSafeInteger(poolLimit) ||
    poolLimit < 0
  )
    throw new RangeError('Invalid pool size')
  const grain = makeGrain(),
    active = new Set(),
    idle = []
  let disposed = false
  function check() {
    if (disposed) throw new Error('Player disposed')
  }
  function build(id) {
    return createAttack(id, { grain })
  }
  function release(fx) {
    fx.root.removeFromParent()
    if (disposed || !poolLimit) fx.dispose()
    else {
      if (idle.length >= poolLimit) idle.shift().dispose()
      idle.push(fx)
    }
  }
  function warm(id, count = 1) {
    check()
    const spec = describe(id)
    if (!Number.isSafeInteger(count) || count < 1 || count > poolLimit)
      throw new RangeError('Warm count must fit the pool')
    const cached = idle.filter((fx) => fx.spec === spec)
    for (const item of cached) idle.splice(idle.indexOf(item), 1)
    idle.push(...cached)
    for (let j = cached.length; j < count; j++) release(build(id))
    return bank?.prepare(spec.id)
  }

  function cast(
    id,
    position,
    {
      yaw = 0,
      scale = 1,
      rate = 1,
      intensity = 1,
      onHit: hit = onHit,
      sound = Boolean(bank),
      volume = 0.82,
      destination
    } = {}
  ) {
    check()
    const spec = describe(id)
    positive(scale, 'Scale')
    positive(rate, 'Rate')
    if (
      !Number.isFinite(yaw) ||
      !Number.isFinite(intensity) ||
      intensity < 0 ||
      !Number.isFinite(volume) ||
      volume < 0
    )
      throw new RangeError('Invalid cast parameters')
    if (position && ![position.x, position.y, position.z].every(Number.isFinite))
      throw new TypeError('Expected a finite position')
    if (sound && !bank?.ready(id)) throw new Error('Await player.warm(id) before casting with sound')
    if (active.size >= maxActive) active.values().next().value.stop()
    const index = idle.findIndex((fx) => fx.spec === spec)
    const fx = index < 0 ? build(id) : idle.splice(index, 1)[0]
    const { root, markers } = fx
    root.visible = true
    root.position.set(0, 0, 0)
    if (position) root.position.copy(position)
    root.rotation.set(0, yaw, 0)
    root.scale.setScalar(scale)
    fx.u.uGain.value = intensity
    parent.add(root)
    fx.seek(0)
    let cursor = 0,
      voice,
      elapsed = 0
    function audio() {
      voice?.stop()
      voice = null
      if (sound && elapsed < spec.duration)
        voice = bank.play(id, { offset: elapsed, rate, volume, destination })
    }
    function stop() {
      if (!active.delete(handle)) return
      voice?.stop()
      release(fx)
    }
    function seek(t) {
      if (!active.has(handle)) return
      fx.seek(t)
      elapsed = fx.time
      cursor = 0
      while (cursor < markers.length && markers[cursor].time <= elapsed) cursor++
      audio()
    }
    function advance(dt) {
      if (!active.has(handle)) return
      fx.update(dt * rate)
      elapsed = fx.time
      while (cursor < markers.length && markers[cursor].time <= elapsed) {
        const mark = markers[cursor++]
        if (hit) {
          const point = mark.position.clone().applyMatrix4(root.matrixWorld)
          const factor = fx.u.uWorldScale.value
          const event = {
            id: spec.id,
            kind: mark.kind,
            time: mark.time,
            position: point,
            radius: mark.radius * factor
          }
          if (mark.waveSpeed) event.waveSpeed = mark.waveSpeed * factor
          hit(event, handle)
          if (!active.has(handle)) return
        }
      }
      if (elapsed >= spec.duration) stop()
    }
    const handle = {
      root,
      spec,
      stop,
      seek,
      advance,
      get time() {
        return elapsed
      },
      get active() {
        return active.has(handle)
      }
    }
    active.add(handle)
    try {
      audio()
    } catch (error) {
      stop()
      throw error
    }
    return handle
  }
  function update(dt) {
    check()
    if (!Number.isFinite(dt) || dt < 0)
      throw new RangeError('Delta must be a non-negative number of seconds')
    for (const handle of [...active]) handle.advance(dt)
  }
  function stopAll() {
    for (const handle of active) handle.stop()
  }
  function dispose() {
    if (disposed) return
    disposed = true
    stopAll()
    for (const fx of idle) fx.dispose()
    idle.length = 0
    grain.dispose()
  }
  return {
    warm,
    cast,
    update,
    stopAll,
    dispose,
    get size() {
      return active.size
    }
  }
}
