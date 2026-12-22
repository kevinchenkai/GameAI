import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { catalog, createAttack, createPlayer, synth } from 'nightglass-afterstrike/iii'
import { makeGrain } from '../source/iii/fx/grain.mjs'
import { stage } from '../source/iii/stage/level.mjs'
import shaders from '../source/iii/stage/shaders.mjs'

const finite = (array, tag) => {
  for (let i = 0; i < array.length; i++) if (!Number.isFinite(array[i])) assert.fail(tag + ' at ' + i)
}
function checkMesh(o) {
  finite(o.matrixWorld.elements, o.name + ' matrix')
  const g = o.geometry
  if (!g) return
  for (const [key, a] of Object.entries(g.attributes)) {
    finite(a.array, o.name + ' ' + key)
    if (a.data?.isInstancedInterleavedBuffer) assert.ok(a.count >= g.instanceCount)
    else if (a.isInstancedBufferAttribute)
      assert.ok(a.count * a.meshPerAttribute >= (o.isInstancedMesh ? o.count : g.instanceCount))
    else assert.ok(a.count >= g.attributes.position.count)
  }
  if (g.index)
    for (const j of g.index.array)
      if (j >= g.attributes.position.count) assert.fail(o.name + ' triangle outside vertex buffer')
  if (o.isInstancedMesh) finite(o.instanceMatrix.array, 'instance matrices')
  for (const src of [o.material.vertexShader, o.material.fragmentShader])
    assert.doesNotMatch(src, /#include "/)
}
function state(fx, t) {
  fx.seek(t).root.updateMatrixWorld(true)
  const values = []
  fx.root.traverseVisible((o) => {
    if (!o.geometry) return
    values.push(o.name, ...o.matrixWorld.elements)
    const p = o.geometry.attributes.position.array
    for (let i = 0; i < p.length; i += Math.max(1, Math.floor(p.length / 13))) values.push(p[i])
    if (o.instanceMatrix) values.push(o.count, ...o.instanceMatrix.array.subarray(0, 16 * o.count))
    for (const u of Object.values(o.material.uniforms))
      if (typeof u.value === 'number') values.push(u.value)
  })
  return values
}

function checkWav(id, duration) {
  const wav = readFileSync('dist/sounds/' + id + '.wav')
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt16LE(22), 2)
  assert.equal(wav.readUInt32LE(24), 48000)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.length, 44 + duration * 48000 * 4)
  assert.equal(wav.readUInt32LE(44), 0)
  assert.equal(wav.readUInt32LE(wav.length - 4), 0)
  assert.ok(wav.subarray(44).some((b) => b !== 0))
}

const { attacks } = JSON.parse(readFileSync('dist/contacts-iii.json', 'utf8'))
assert.equal(attacks.length, catalog.length)
const grain = makeGrain()
const sums = []
let strikes = 0
assert.equal(catalog.length, 5)
assert.equal(
  catalog.reduce((a, b) => a + b.duration, 0),
  26
)
assert.throws(() => createAttack('missing'), RangeError)
for (const spec of catalog) {
  const { id, index, duration, hero } = spec
  checkWav(id, duration)
  const fx = createAttack(id, { grain, shaders, displaceWater: true })
  const attack = attacks[index]
  assert.equal(attack.id, id)
  assert.equal(attack.seconds, duration)
  assert.equal(attack.contacts.length, fx.markers.length)
  const s = stage(fx)
  fx.u.uIntegrated.value = 1
  fx.seek(-1)
  assert.equal(fx.time, 0)
  assert.throws(() => fx.seek(NaN), RangeError)
  for (const [j, m] of fx.markers.entries()) {
    assert.ok(m.time >= 0 && m.time <= duration && m.time >= (fx.markers[j - 1]?.time ?? 0))
    finite(m.position.toArray(), id + ' marker')
    const contact = attack.contacts[j]
    assert.equal(contact.frame, Math.round(m.time * spec.rate))
    assert.equal(contact.seconds, m.time)
    assert.equal(contact.kind, m.kind)
    assert.deepEqual(contact.position, m.position.toArray())
    assert.equal(contact.radius, m.radius)
    assert.equal(contact.waveSpeed, m.waveSpeed)
    assert.ok(m.radius > 0 && Number.isFinite(m.radius))
  }
  strikes += fx.markers.length
  assert.ok(fx.markers.length > 0)
  const initial = state(fx, hero)
  for (const t of [0, hero, ...spec.accents, duration]) {
    fx.seek(t)
    s.scene.updateMatrixWorld(true)
    s.scene.traverseVisible(checkMesh)
  }
  const revisit = state(fx, hero)
  assert.deepEqual(revisit, initial, id + ' must be seekable')
  fx.u.uIntegrated.value = 0
  s.level.visible = false
  fx.seek(hero)
  fx.root.updateMatrixWorld(true)
  fx.root.traverseVisible(checkMesh)
  fx.update(duration)
  assert.equal(fx.time, duration)
  fx.dispose()
  assert.equal(fx.bin.size, 0)
  assert.equal(fx.root.children.length, 0)
  assert.equal(fx.root.parent, null)
  const [left, right] = synth(spec)
  assert.equal(left.length, Math.round(48000 * (duration + 0.44)))
  assert.equal(right.length, left.length)
  let energy = 0,
    peak = 0,
    width = 0
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    energy += left[i] ** 2 + right[i] ** 2
    width += Math.abs(left[i] - right[i])
  }
  const rms = Math.sqrt(energy / (2 * left.length))
  assert.ok(peak < 0.981 && rms > 0.048 && rms < 0.26 && width > 20)
  assert.equal(Math.abs(left.at(-1)), 0)
  sums.push({
    id,
    index,
    hits: fx.markers.length,
    duration,
    peak: +peak.toFixed(3),
    rms: +rms.toFixed(3)
  })
}
grain.dispose()
assert.equal(strikes, 69)
checkWav('afterstrike-iii', 26)

const root = new T.Group()
root.position.set(-3, -19, 5)
root.rotation.y = -0.42
root.scale.setScalar(1.5)
const events = []
const player = createPlayer(root, { onHit: (e) => events.push(e), maxActive: 2 })
player.warm(0, 2)
const at = new T.Vector3(1, -7, 1)
const a = player.cast(0, at, { scale: 0.5, yaw: 0.4 })
const b = player.cast(1)
const c = player.cast(0, at, { scale: 0.5, yaw: 0.4 })
assert.equal(a.active, false)
assert.equal(b.active, true)
assert.equal(c.active, true)
assert.equal(player.size, 2)
assert.equal(root.children.length, 2)
a.stop()
b.stop()
player.update(3.51)
assert.equal(events[0].kind, 'impact')
assert.ok(events[0].position.distanceTo(root.localToWorld(at.clone())) < 1e-6)
assert.ok(Math.abs(events[0].radius - 2.19 * 0.75) < 1e-6)
c.seek(3.49)
player.update(2)
assert.equal(events.map((x) => x.kind).join(','), 'impact,impact,fracture')
assert.equal(c.active, false)
events.length = 0
for (const spec of catalog) {
  const h = player.cast(spec.id, at, { rate: 2 })
  player.update(spec.duration / 2 + 0.01)
  assert.equal(h.active, false)
}
assert.equal(events.length, strikes)
assert.deepEqual(
  events.filter((e) => e.kind === 'resonance').map((e) => e.waveSpeed.toFixed(3)),
  ['9.330', '7.095']
)
assert.equal(root.children.length, 0)
assert.throws(() => player.update(-1))
assert.throws(() => player.cast(0, at, { scale: 0 }))
assert.throws(() => player.cast(0, at, { rate: 0 }))
player.dispose()
player.dispose()
assert.throws(() => player.cast(0))

console.table(sums)
console.log('Verified five scenes, 69 markers, transformed casts, stereo effects and 26-second mix.')
