import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector2 } from 'three'
import { prepareDebris } from '../../src/render/debris'
import { cannonFX } from '../../src/render/ordnance'
import { createSim, decodeInputs, runReplay } from '../../src/sim'
import type { SimEvent } from '../../src/contract'

async function debris() {
  const bytes = readFileSync('src/assets/gunship-debris.glb')
  expect(bytes.length).toBeLessThan(200_000)
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  expect(scene.children).toHaveLength(27)
  return prepareDebris(scene, new Vector2())
}
it('packs both Blender variants into one draw per hull with nested LOD ranges', async () => {
  const { A, B, hide } = await debris()
  for (const pack of [A, B]) {
    expect(new Set(pack.names).size).toBe(24)
    expect(pack.names.includes('Strut')).toBe(pack === B)
    expect(pack.names.includes('ForkL')).toBe(pack === A)
    expect(pack.names.includes('RamR')).toBe(pack === B)
    for (const tier of [0, 1, 2] as const) {
      pack.pose(8, tier, 8, 2)
      const g = pack.mesh.geometry
      expect(g.drawRange.count).toBe(pack.ends[[6, 12, 24][tier] - 1])
      expect(g.drawRange.count / 3).toBeLessThanOrEqual([600, 1500, 3000][tier])
      expect(pack.mesh.material.uniforms.damage.value).toBe(2)
      expect(g.attributes.pivot.count).toBe(g.attributes.position.count)
      expect(g.attributes.flight.count).toBe(g.attributes.position.count)
      expect(Array.from(g.attributes.flight.array).every(Number.isFinite)).toBe(true)
    }
  }
  hide()
  expect(A.mesh.visible || B.mesh.visible).toBe(false)
})
it('launches the three pieces of each shoulder away from the socket and towards the stern', async () => {
  const { L, R } = await debris()
  for (const pack of [L, R]) {
    const sign = pack === L ? -1 : 1
    const { pivot, flight } = pack.mesh.geometry.attributes
    expect(pack.names.length).toBe(3)
    for (let i = 0; i < pivot.count; i++) {
      expect(sign * pivot.getX(i)).toBeGreaterThan(0)
      expect(sign * flight.getX(i)).toBeGreaterThan(0)
      expect(flight.getY(i)).toBeGreaterThan(0)
    }
  }
})
it('aligns the alternating flash, surface contact and simultaneous hits with round seven', () => {
  const replay = JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-7.json', 'utf8'))
  expect(runReplay(replay).ok).toBe(true)
  const sim = createSim(replay.init),
    fx = cannonFX()
  let count = 0,
    shotTick = -100,
    side = 1
  const hits = new Map<number, number>()
  for (const input of decodeInputs(replay.inputs)) {
    sim.step(input)
    const events: SimEvent[] = []
    sim.drainEvents(events)
    const { tick } = sim.snapshot
    fx.step(sim.snapshot, events)
    for (const e of events) {
      if (e.t === 'spawn' && e.kind === 'shot') {
        side *= -1
        shotTick = tick
        count++
      }
      if (e.t === 'damage' && e.by === 'shot') {
        expect(
          events.some(
            (d) => d.t === 'despawn' && d.kind === 'shot' && d.reason === 'hit' && d.x === e.x && d.y === e.y,
          ),
        ).toBe(true)
        const expected = tick - (hits.get(e.id) ?? -10) >= 3
        expect(fx.impacts.includes(e)).toBe(expected)
        if (expected) hits.set(e.id, tick)
      }
    }
    if (tick === 183) expect(fx.impacts.filter((h) => h.tick === 183)).toHaveLength(2)
    expect(fx.barrelAt(tick)).toBe(tick - shotTick < 2 ? side : 0)
    expect(fx.impacts.every((h) => tick - h.tick < 5)).toBe(true)
  }
  expect(count).toBe(720)
  fx.clear()
  expect(fx.impacts).toHaveLength(0)
  expect(fx.barrelAt(1)).toBe(0)
})
