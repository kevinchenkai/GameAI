import { readFileSync } from 'node:fs'
import { test, expect, vi } from 'vitest'
import { Mesh, type MeshBasicMaterial, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { prepareGunships, armorTier, poseGunship } from '../../src/render/gunship'
import { wreckMaterials } from '../../src/render/wreck'
import { effectLifetime, warningRadius } from '../../src/engine/feedback'
import { renderCue } from '../../src/audio/effects'

test('the fitted socket and twin exhausts survive the Blender export and both deck swaps', async () => {
  const glb = readFileSync('src/assets/gunship-v2.glb')
  expect(glb.length).toBeLessThanOrEqual(900000)
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer, '')
  const { A, B } = prepareGunships(gltf.scene)
  for (const ship of [A, B]) {
    expect(ship.getObjectByName('CoreSocket')!.position.y).toBeCloseTo(ship === A ? -44 : -40)
    for (const name of ['EngineL', 'EngineR'])
      expect(ship.getObjectByName(name)!.position.y).toBeGreaterThan(0)
    let count = 0,
      tris = 0
    ship.traverse((o) => {
      if (o instanceof Mesh) {
        count++
        tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      }
    })
    expect(count).toBeLessThanOrEqual(4)
    expect(tris).toBeLessThanOrEqual(20000)
    const geometry = (ship.getObjectByName('Armor') as Mesh).geometry
    const panels = ['ShieldL', 'ShieldR'].map(
      (name) => (gltf.scene.getObjectByName(name) as Mesh).geometry.index!.count,
    )
    for (const tier of [1, 2, 3, 1]) {
      poseGunship(ship, 301, tier, 1, true, false, -1)
      const removed = panels.slice(0, tier - 1).reduce((sum, n) => sum + n, 0)
      expect(geometry.drawRange.count).toBe(geometry.index!.count - removed)
    }
  }
  expect(A.getObjectByName('Strut')).toBeUndefined()
  poseGunship(B, 2100, 1, 0.5, true, false, -1)
  expect(B.getObjectByName('Strut')!.visible).toBe(false)
  poseGunship(B, 2159, 1, 1, true, false, -1)
  expect(B.getObjectByName('Strut')!.visible).toBe(true)
})

test.each([96, 72])('plate damage at the exact thresholds for %i HP', (hp) => {
  expect([hp, (2 * hp) / 3 + 1, (2 * hp) / 3, hp / 3 + 1, hp / 3, 1].map((n) => armorTier(n, hp))).toEqual([
    1, 1, 2, 2, 3, 3,
  ])
})
test('flak converges to its own hit radius and muzzle flash ends on tick four', () => {
  expect([0, 0.5, 1].map((t) => warningRadius(6, t))).toEqual([15, 10.5, 6])
  expect(effectLifetime({ t: 'enemyFire', id: 1, tick: 893, x: 0, y: 0, pattern: 'fan', count: 4 })).toBe(4)
})
test('the two mechanical transients have opposite pitch sweeps in separate bands', () => {
  // Remove noise only in this measurement, leaving the actual phase and envelope.
  const noise = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  try {
    for (const rate of [44100, 48000]) {
      function halves(key: 'lockReady' | 'flakSolid') {
        const samples = renderCue(key, rate)
        return [0, 1].map((half) => {
          const slice = samples.slice((half * samples.length) / 2, ((half + 1) * samples.length) / 2)
          return (slice.reduce((n, v, i) => n + Number(v > 0 && slice[i - 1] <= 0), 0) * rate) / slice.length
        })
      }
      const [a, b] = halves('lockReady'),
        [c, d] = halves('flakSolid')
      expect(b).toBeGreaterThan(a)
      expect(c).toBeGreaterThan(d)
      expect(a).toBeGreaterThan(2 * c)
    }
  } finally {
    noise.mockRestore()
  }
})

test('A/B wrecks reuse prewarmed paints, preserve the last charge and never mutate the live hull', async () => {
  const data = readFileSync('src/assets/gunship-v2.glb')
  const { A, B } = prepareGunships(
    (await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')).scene,
  )
  const pool = wreckMaterials()
  const previews = [pool.preview(A), pool.preview(B)]
  for (const index of [0, 1, 1, 0]) {
    const ship = (index ? B : A).clone()
    const armor = (ship.getObjectByName('Armor') as Mesh).material as MeshStandardMaterial
    const power = (ship.getObjectByName('Power') as Mesh).material as MeshBasicMaterial
    const warmArmor = (previews[index].getObjectByName('Armor') as Mesh).material as MeshStandardMaterial
    const warmPower = (previews[index].getObjectByName('Power') as Mesh).material as MeshBasicMaterial
    armor.emissive.setHex(0x25202e)
    power.color.setScalar(index ? 0.58 : 0.91)
    const paints = pool.apply(ship)
    expect(paints).toHaveLength(index ? 4 : 2)
    expect((ship.getObjectByName('Armor') as Mesh).material).toBe(warmArmor)
    expect((ship.getObjectByName('Power') as Mesh).material).toBe(warmPower)
    expect(warmArmor.emissive.getHex()).toBe(0)
    expect(warmPower.color.equals(power.color)).toBe(true)
    for (const paint of paints) {
      expect(paint).toMatchObject({ opacity: 1, transparent: true, depthWrite: false })
      paint.opacity = 0
    }
    expect(armor.emissive.getHex()).toBe(0x25202e)
    expect(armor).toMatchObject({ opacity: 1, transparent: false, depthWrite: true })
    expect(power.opacity).toBe(1)
  }
})
