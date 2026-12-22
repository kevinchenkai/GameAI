import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { Group, Vector3 } from 'three'
import { createAttack, catalog, createPlayer, synth } from 'nightglass-afterstrike'
import { createPlayer as originalPlayer } from 'nightglass-afterstrike/player'
import { synth as originalSynth } from 'nightglass-afterstrike/synth'
import { catalog as collectionIII } from 'nightglass-afterstrike/iii'
import * as portableII from '../dist/afterstrike-ii.mjs'
import * as portableIII from '../dist/afterstrike-iii.mjs'
import shaders from '../source/fx/shaders.mjs'
import stage from '../source/stage/shaders.mjs'
import shadersIII from '../source/iii/fx/shaders.mjs'
import stageIII from '../source/iii/stage/shaders.mjs'

function checkSources(name, packed) {
  const path = 'source/' + name + '/glsl/'
  const files = readdirSync(path).filter((f) => f.endsWith('.glsl'))
  assert.equal(files.length, Object.keys(packed).length)
  for (const file of files) {
    assert.equal(packed[file.slice(0, -5)], readFileSync(path + file, 'utf8'), file + ' needs repacking')
  }
  console.log(files.length, name, 'shader sources match their packed versions')
}
checkSources('fx', shaders)
checkSources('stage', stage)
checkSources('iii/fx', shadersIII)
checkSources('iii/stage', stageIII)

assert.equal(createPlayer, originalPlayer)
assert.equal(synth, originalSynth)
assert.deepEqual(portableII.catalog, catalog)
assert.deepEqual(portableIII.catalog, collectionIII)
assert.equal(new Set([...catalog, ...collectionIII].map((s) => s.id)).size, 11)
for (const kit of [portableII, portableIII]) {
  for (const { id } of kit.catalog) {
    const fx = kit.createAttack(id)
    fx.seek(0.5)
    assert.equal(fx.time, 0.5)
    fx.dispose()
  }
}
const demo = readFileSync('dist/index.html', 'utf8')
for (const file of ['LICENSE', 'docs/Three-LICENSE.txt']) {
  assert.ok(demo.includes(readFileSync(file, 'utf8').trim()))
}
assert.doesNotMatch(demo, /<script [^>]*src=|<link [^>]*href=|data:video\/|<video\b|<audio\b/)
assert.doesNotMatch(demo, /{{[a-zA-Z]+}}|<img [^>]*src=["']https?:/)
assert.equal(demo.match(/data:image\/jpeg;base64,/g)?.length, collectionIII.length)
for (const set of ['ii', 'iii']) {
  assert.ok(demo.includes('<template id="' + set + '">'))
  assert.ok(demo.includes('href="?set=' + set + '"'))
}
for (const { id } of collectionIII) assert.ok(demo.includes('data-id="' + id + '"'))
assert.equal(catalog.length, 6)
assert.equal(
  catalog.reduce((count, spec) => count + spec.hits.length, 0),
  21
)
const eventsFile = JSON.parse(readFileSync('dist/contacts.json', 'utf8'))
assert.equal(eventsFile.attacks.length, catalog.length)
for (const [index, { id, hits }] of catalog.entries()) {
  const meta = eventsFile.attacks[index]
  assert.equal(meta.id, id)
  assert.equal(meta.contacts.length, hits.length)
  for (const [i, h] of hits.entries()) {
    const event = meta.contacts[i]
    assert.equal(event.seconds, h.at)
    assert.equal(event.frame, Math.round(h.at * 24))
    assert.deepEqual(event.position, [h.x, 0, h.z])
    assert.equal(event.radius, h.radius)
    assert.equal(event.kind, h.kind)
    assert.equal(event.final, i === hits.length - 1)
  }
}
const finite = (ar) => assert.ok(ar.every(Number.isFinite), 'found a non-finite component')
const near = (actual, want) =>
  assert.ok(Math.abs(actual - want) < 1e-7, actual + ' differs from ' + want)
assert.throws(() => createAttack('invalid'), RangeError)
for (const spec of catalog) {
  assert.equal(spec.hits.at(-1).at, spec.hit)
  assert.ok(spec.hits.every((h, i) => h.at > (spec.hits[i - 1]?.at || 0) && h.at < 5 && h.radius > 0))
  const scene = new Group(),
    fx = createAttack(spec.id)
  scene.add(fx.root)
  let disposals = 0
  const meshes = []
  fx.root.traverse((o) => {
    if (!o.material) return
    meshes.push(o)
    for (const attr of Object.values(o.geometry.attributes)) finite(attr.array)
    for (const program of [o.material.vertexShader, o.material.fragmentShader]) {
      assert.match(program, /void main\(\)/)
      assert.doesNotMatch(program, /#include "|sampler[23]D/)
    }
    o.material.addEventListener('dispose', () => disposals++)
    o.geometry.addEventListener('dispose', () => disposals++)
  })
  for (let i = 0; i <= 120; i++) {
    fx.seek(i / 24)
    fx.root.updateMatrixWorld()
    assert.equal(fx.root.visible, i !== 0 && i !== 120)
    finite([fx.time, fx.light])
    for (const { p, c } of fx.lights) {
      finite(p.toArray())
      finite(c.toArray())
    }
    for (const node of meshes) {
      finite(node.matrixWorld.elements)
      for (const u of Object.values(node.material.uniforms)) {
        for (const v of Array.isArray(u.value) ? u.value : [u.value]) {
          if (v?.toArray) finite(v.toArray())
          else if (typeof v === 'number') finite([v])
        }
      }
    }
  }
  const pose = () => [fx.light, ...fx.lights.flatMap(({ p, c }) => [...p.toArray(), ...c.toArray()])]
  fx.seek(spec.peak)
  const before = pose()
  fx.seek(4.95)
  fx.seek(0.05)
  fx.seek(spec.peak)
  assert.deepEqual(pose(), before)
  fx.dispose()
  assert.equal(disposals, meshes.length * 2)
  assert.equal(scene.children.length, 0)
  assert.equal(fx.root.children.length, 0)
  const pair = synth(spec),
    file = readFileSync('dist/sounds/' + spec.id + '.wav')
  assert.equal(file.toString('ascii', 0, 4), 'RIFF')
  assert.equal(file.readUInt16LE(22), 2)
  assert.equal(file.readUInt32LE(24), 48000)
  assert.equal(file.length, 960044)
  for (const [i, ch] of pair.entries()) {
    assert.equal(ch.length, 240000)
    let energy = 0,
      peak = 0
    for (let j = 0; j < ch.length; j++) {
      const v = ch[j]
      energy += v * v
      peak = Math.max(peak, Math.abs(v))
      assert.equal(file.readInt16LE(44 + j * 4 + 2 * i), Math.round(v * 32767) || 0)
    }
    assert.ok(peak < 1 && energy / ch.length > 0.003)
    near(ch.at(-1), 0)
  }
  console.log(
    spec.id,
    meshes.length,
    'meshes · 121 sampled poses, disposal and both PCM channels passed'
  )
}

const scene = new Group(),
  player = createPlayer(scene, { voices: 2 })
assert.throws(() => createPlayer(scene, { voices: 0 }), RangeError)
assert.throws(() => player.update(NaN), RangeError)
assert.throws(() => player.cast('typo'), RangeError)
assert.throws(() => player.cast('thorn-rush', undefined, { scale: 0 }), RangeError)
assert.throws(() => player.cast('star-manta', undefined, { duration: Infinity }), RangeError)
const origin = new Vector3(1.2, 2.1, -3.6)
for (const { id } of catalog) player.warm(id)
assert.equal(scene.children.length, 6)
for (const spec of catalog) {
  const hits = [],
    main = []
  const cast = player.cast(spec.id, origin, {
    duration: 2,
    scale: 1.7,
    yaw: Math.PI / 2,
    onStrike: (s) => hits.push(s),
    onImpact: (p, id) => main.push({ p, id })
  })
  near(cast.impactAfter, spec.hit / 2.5)
  player.update(cast.impactAfter - 0.001)
  assert.equal(main.length, 0)
  player.update(0.001)
  player.update(0)
  assert.equal(main.length, 1)
  assert.equal(main[0].id, spec.id)
  assert.equal(hits.length, spec.hits.length)
  for (const [i, ev] of hits.entries()) {
    const h = spec.hits[i]
    assert.equal(ev.index, i)
    assert.equal(ev.id, spec.id)
    assert.equal(ev.kind, h.kind)
    assert.equal(ev.final, i === hits.length - 1)
    near(ev.time, h.at / 2.5)
    near(ev.radius, h.radius * 1.7)
    near(ev.position.x, origin.x + h.z * 1.7)
    near(ev.position.y, origin.y)
    near(ev.position.z, origin.z - h.x * 1.7)
  }
  near(main[0].p.distanceTo(hits.at(-1).position), 0)
  player.update(2)
  assert.equal(hits.length, spec.hits.length)
  assert.equal(cast.playing, false)
}
const events = []
const log = { onStrike: (e) => events.push(e.kind) }
const old = player.cast('star-manta', origin, log)
player.cast('paper-tempest', origin, log)
const fresh = player.cast('star-manta', origin, log)
old.stop()
assert.ok(!old.playing && fresh.playing)
assert.equal(player.count, 2)
player.update(5.1)
assert.deepEqual(events, [...Array(6).fill('pierce'), 'burst', 'dive', 'breaker'])
assert.equal(player.count, 0)
let replaced
const start = player.cast('silk-reaver', origin, {
  onStrike: (e) => {
    assert.equal(e.index, 0)
    start.stop()
    replaced = player.cast('silk-reaver', origin, log)
  }
})
player.update(5.2)
assert.equal(player.count, 1)
assert.ok(replaced.playing)
start.stop()
player.update(0.31)
assert.equal(events.at(-1), 'sweep')
replaced.stop()
player.dispose()
assert.equal(scene.children.length, 0)
console.log(
  'Event ordering, all 21 contacts, transformed targets, rate, voice reuse and cancellation passed'
)
