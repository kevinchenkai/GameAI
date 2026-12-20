import {
  BoxGeometry,
  CustomBlending,
  OneMinusSrcColorFactor,
  OneFactor,
  OneMinusSrcAlphaFactor,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { DEPTH, FieldProjection } from './projection'
import type { SimSnapshot, SimEvent } from '../contract'
import { budgets, burstDelay, killLife, type Kill, type Quality } from '../engine/vfx'
import { armorTier } from './gunship'

import { loadDebris } from './debris'
import { cannonFX } from './ordnance'
import { grain, particleVertex, particleFragment, sparkFragment } from './plasma'

export function createBreakup(scene: Scene, projection: FieldProjection, quality: Quality) {
  const root = new Group()
  root.name = 'CombatFX'
  root.renderOrder = 20
  scene.add(root)
  const uniforms = { heart: { value: new Vector2() } }
  const cannon = cannonFX()
  let debris: Awaited<ReturnType<typeof loadDebris>> | undefined
  function install(parts: NonNullable<typeof debris>) {
    debris = parts
    root.add(...parts.meshes)
  }
  const material = new ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms: { ...uniforms, grain: { value: grain() } },
    transparent: true,
    depthWrite: false,
  })
  // Screen blend adds light without blowing out the overlapping blast on the
  // final shot. Premultiply the spark colour and preserve alpha for inspection.
  const sparkMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: particleVertex,
    fragmentShader: sparkFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcColorFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  })
  function batch(geometry: BoxGeometry | PlaneGeometry, paint = material) {
    const styles = new InstancedBufferAttribute(new Float32Array(400 * 4), 4).setUsage(DynamicDrawUsage)
    geometry.setAttribute('style', styles)
    const mesh = new InstancedMesh(geometry, paint, 400)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    root.add(mesh)
    return { mesh, styles }
  }
  const metal = batch(new BoxGeometry()),
    plasma = batch(new PlaneGeometry())
  const sparks = batch(new PlaneGeometry(), sparkMaterial)
  const batches = [metal, plasma, sparks]
  plasma.mesh.renderOrder = 2
  sparks.mesh.renderOrder = 3
  const tip = new Vector3()
  const jet = new Vector3()
  const tmp = new Object3D(),
    forward = new Vector3()
  const bursts: Kill[] = []
  const reflection = { x: 0, y: 0, power: 0 }
  const plates: { tick: number; x: number; y: number; side: number }[] = []
  let lastShip = 0,
    lastTier = 0
  let wreck:
    | {
        kill: Kill
        body: Group
        paints: Material[]
        scroll: number
        damage: number
        deck: Object3D | undefined
      }
    | undefined
  function drop() {
    if (!wreck) return
    scene.remove(wreck.body)
    for (const paint of wreck.paints) paint.dispose()
    wreck = undefined
  }
  function step(s: SimSnapshot, events: readonly SimEvent[], active: Map<number, Group>) {
    cannon.step(s, events)
    const ship = s.entities.find((e) => e.kind === 'gunship')
    if (ship) {
      const tier = armorTier(ship.hp, ship.hpMax)
      if (ship.id === lastShip && tier > lastTier)
        plates.push({ tick: s.tick, x: ship.x, y: ship.y, side: tier === 2 ? -1 : 1 })
      lastShip = ship.id
      lastTier = tier
    }
    for (const e of events) {
      if (e.t !== 'kill') continue
      bursts.push(e)
      if (e.kind !== 'gunship') continue
      const body = active.get(e.id)
      if (!body) continue
      active.delete(e.id)
      drop()
      const paints: Material[] = []
      body.traverse((o) => {
        if (!(o instanceof Mesh)) return
        o.material = o.material.clone()
        o.material.transparent = true
        o.material.depthWrite = false
        o.material.emissive?.setHex(0)
        o.castShadow = false
        paints.push(o.material)
      })
      wreck = {
        kill: e,
        body,
        paints,
        scroll: s.scroll.plane,
        damage: lastTier,
        deck: body.getObjectByName('Deck'),
      }
    }
    if (wreck && s.tick - wreck.kill.tick >= 100) drop()
    for (let i = bursts.length - 1; i >= 0; i--)
      if (s.tick - bursts[i].tick >= killLife(bursts[i])) bursts.splice(i, 1)
    for (let i = plates.length - 1; i >= 0; i--) if (s.tick - plates[i].tick >= 32) plates.splice(i, 1)
  }
  let budget: (typeof budgets)[number] = budgets[1]
  function place(
    kind: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    u: number,
    opacity: number,
    angle: number,
  ) {
    if (opacity <= 0 || metal.mesh.count + plasma.mesh.count + sparks.mesh.count >= budget.particles) return
    const { mesh, styles } = kind === 0 ? metal : kind >= 6 ? sparks : plasma
    const k = mesh.count++
    projection.place(tmp.position, x, y, z)
    const unit = (projection.unit * tmp.position.dot(forward)) / DEPTH.plane
    tmp.quaternion.copy(projection.camera.quaternion)
    tmp.rotateZ(angle)
    if (kind === 0) {
      tmp.rotateX(angle * 0.7 + u * 6)
      tmp.rotateY(angle + u * 5)
    }
    tmp.scale.set(w * unit, h * unit, kind === 0 ? unit * h * 0.43 : 1)
    tmp.updateMatrix()
    mesh.setMatrixAt(k, tmp.matrix)
    styles.setXYZW(k, kind, u, opacity, angle)
  }
  function flash(x: number, y: number, z: number, r: number, t: number, duration: number, seed: number) {
    if (t < 0 || t >= duration) return
    const u = t / duration,
      w = r * (1.38 + 0.62 * Math.sqrt(u))
    place(1, x, y, z - 22, w, w, u, 0.94 * (1 - u * u), seed)
  }
  function draw(s: SimSnapshot, layered: boolean, px: number, py: number, player: Group) {
    budget = budgets[quality.tier]
    uniforms.heart.value.set(px, py)
    projection.camera.getWorldDirection(forward)
    for (const b of batches) b.mesh.count = 0
    debris?.hide()
    const barrel = cannon.barrelAt(s.tick)
    if (barrel) {
      const mount = player.getObjectByName(barrel < 0 ? 'GunL' : 'GunR')
      if (mount) mount.getWorldPosition(tip)
      else player.localToWorld(tip.set(barrel * 7, 18, 1))
      player.localToWorld(jet.set(barrel * 7, 26, 1))
      tip.project(projection.camera)
      jet.project(projection.camera)
      const angle = Math.atan2((tip.x - jet.x) * 480, (jet.y - tip.y) * 720)
      const age = cannon.age(s.tick)
      place(7, (tip.x + 1) * 240, (1 - tip.y) * 360, DEPTH.plane, 9, 12, age * 0.5, age ? 0.36 : 0.6, angle)
    }
    // A pair of violet vents opens away from the projectile, always beneath the HUD.
    for (const muzzle of cannon.muzzles) {
      const age = s.tick - muzzle.tick
      for (const side of [-1, 1])
        place(
          5,
          muzzle.x + side * (6 + age * 0.55),
          muzzle.y - 2,
          DEPTH.plane - 16,
          5.4,
          2.4,
          age / 3,
          0.9 - age * 0.28,
          side * 0.36,
        )
    }
    for (const hit of cannon.impacts) {
      const u = (s.tick - hit.tick) / 5
      if (hit.hp > 0) {
        place(
          6,
          hit.x,
          hit.y,
          DEPTH.plane,
          24,
          24,
          u,
          0.95 * (1 - u * u),
          0.29 * Math.sin(hit.id * 19 + hit.tick),
        )
        // Contact glints shear along the hull, with separate lengths and release angles.
        const unit = s.entities.find((e) => e.id === hit.id)
        if (unit && (unit.kind === 'drone' || unit.kind === 'dart')) {
          const normal = Math.atan2(unit.y - hit.y, hit.x - unit.x)
          for (const side of [-1, 1]) {
            const angle = normal + side * (0.88 + u * 0.28)
            const distance = 3 + u * (side < 0 ? 10 : 14)
            place(
              5.5,
              hit.x + Math.cos(angle) * distance,
              hit.y - Math.sin(angle) * distance,
              DEPTH.plane - 20,
              7 - 4 * u,
              2.2 - 0.8 * u,
              u,
              0.9 * (1 - u * u),
              angle,
            )
          }
        }
      }
    }
    if (lastTier === 3 && budget.smoke) {
      const ship = s.entities.find((e) => e.id === lastShip)
      if (ship)
        for (let i = 0; i < 8; i++) {
          const v = ((s.tick + 11 * (i % 4)) % 44) / 44
          place(
            3,
            ship.x + (i < 4 ? 1 : -1) * (23 + 4 * Math.sin(v * 6)),
            ship.y - 39 - v * 35,
            DEPTH.plane + 10,
            12 + v * 23,
            15 + v * 27,
            v,
            0.45 * (1 - v),
            i,
          )
        }
    }
    if (wreck) {
      const { kill, body, paints, scroll } = wreck,
        age = s.tick - kill.tick,
        t = age - burstDelay(kill)
      projection.place(body.position, kill.x, kill.y + s.scroll.plane - scroll, DEPTH.plane)
      const link = body.getObjectByName('Strut')
      if (link) link.visible = age < 2
      const power = body.getObjectByName('Power')
      if (power) power.visible = age < 7 && age % 4 < 2
      const life = debris && wreck.deck ? 10 : 23
      body.visible = t < life
      if (debris && wreck.deck) {
        const chunk = body.userData.variant === 'B' ? debris.B : debris.A
        const offset = burstDelay(kill)
        if (age >= offset || (age >= 2 && body.userData.variant === 'B')) {
          wreck.deck.updateWorldMatrix(true, false)
          wreck.deck.matrixWorld.decompose(chunk.mesh.position, chunk.mesh.quaternion, chunk.mesh.scale)
          chunk.pose(age, quality.tier, offset, wreck.damage)
        }
      }
      for (const paint of paints)
        paint.opacity = Math.max(0, 1 - 0.3 * Math.min(1, age / 8) - (0.7 * Math.max(t, 0)) / life)
    }
    reflection.power = 0
    for (const e of bursts) {
      const age = s.tick - e.tick,
        t = age - burstDelay(e)
      const ship = e.kind === 'gunship',
        turret = e.kind === 'turret',
        mine = e.kind === 'mine',
        dart = e.kind === 'dart'
      const z = layered && (turret || mine) ? DEPTH.below : DEPTH.plane
      const x = e.x,
        y = e.y + (ship && wreck ? s.scroll.plane - wreck.scroll : 0),
        r = ship ? (e.by === 'shot' ? 50 : 60) : turret ? 36 : mine ? 22 : dart ? 24 : 28
      if (t < 0) {
        if (!ship) place(4, x, y, z, 40, 40, 0, 0.47, e.id)
        continue
      }
      const u = t / (killLife(e) - burstDelay(e))
      // Lower-deck discharges expand along the surface. Their silhouette
      // stays flatter than the flying units even when a flak warning is over it.
      if (turret) {
        const tilt = layered ? 0.61 : 1
        place(4, x, y, z - 4, 49 + 34 * u, (45 + 28 * u) * tilt, u, 0.9 * (1 - u), 0.06)
        if (t < 10) place(1, x, y, z - 10, 42 + u * 48, (38 + u * 40) * tilt, t / 10, 0.62 * (1 - t / 10), 0)
      } else if (mine && layered) {
        if (t < 9) place(1, x, y, z - 12, 34 + u * 12, 21 + u * 12, t / 9, 0.74 * (1 - u), -0.1)
      } else flash(x, y, z, r, t, ship ? 12 : 9, e.id)
      if (!ship && !mine && t < 8) {
        const speed = turret ? 1.85 : 2.65
        for (let i = 0; i < 3; i++) {
          const angle = i * 2.094 + e.id + 0.17 * (i % 2)
          const age = t / 8,
            radius = 6 + t * speed
          const along = Math.sin(angle) * (turret && layered ? 0.6 : 1)
          place(
            5,
            x + Math.cos(angle) * radius,
            y - along * radius,
            z - 24,
            13 - 6 * age,
            2.4 - age,
            age,
            0.78 * (1 - age),
            Math.atan2(along, Math.cos(angle)),
          )
        }
      }
      if (ship) {
        if (t < 24) {
          reflection.x = x
          reflection.y = y
          reflection.power = Math.max(0, 1 - t / 13) ** 2
          for (let i = 0; i < Math.min(2, budget.chain); i++) {
            const dt = t - 6 - i * 8
            if (dt >= 0) reflection.power += 0.36 * Math.max(0, 1 - dt / 9) ** 2
          }
        }
        // Secondary lobes peel away from the keel before the larger
        // fuel-cell bursts. Keep both in the same instanced alpha batch.
        if (t >= 2 && t < 14) {
          const v = (t - 2) / 12
          for (const side of [-1, 1]) {
            place(
              1,
              x + side * (9 + 21 * v),
              y + side * 8 - 15 * v,
              z - 25,
              33 + 30 * v,
              47 + 15 * v,
              v,
              0.72 * (1 - v * v),
              side * 0.64,
            )
          }
        }
        const d = 2 * 110 * Math.sqrt((t + 1) / 18)
        if (t < 18) place(2, x, y, z - 30, d, d, t / 18, 0.72 * (1 - t / 18), 0)
        // A short horizontal flare gives way to asymmetric, outward streaks.
        if (t < 10) place(8, x, y, z - 40, r * (3.2 - t * 0.12), 68, t / 10, 0.88 * (1 - t / 10), -0.06)
        for (let j = 0; j < 8 + quality.tier * 5; j++) {
          const a = 2.39996 * j + e.id
          const dt = t - (j % 5)
          if (dt < 0 || dt > 16) continue
          const d = 11 + (dt + 1) * (4.2 + ((j * 47) % 53) / 9) * (1 - (0.24 * dt) / 16),
            p = dt / 16
          place(
            5,
            x + Math.cos(a) * d,
            y - Math.sin(a) * d,
            z - 36,
            12 + 16 * Math.sin(3.14 * p),
            3.25 - p,
            p,
            0.96 * (1 - p * p),
            a,
          )
        }
        for (let i = 0; i < Math.min(budget.chain, e.by === 'shot' ? 2 : 3); i++) {
          flash(
            x + (i === 2 ? 0 : i === 1 ? -23 : 23),
            y + (i === 2 ? 32 : -41),
            z,
            32,
            t - 6 - i * 8,
            14,
            e.id + i,
          )
        }
      }
      const n = ship ? (debris && wreck?.deck ? 0 : budget.debris) : mine ? 3 : turret ? 6 : 4
      for (let i = 0; i < n; i++) {
        const angle = i * 2.39996 + e.id
        const vx = Math.cos(angle),
          vy = Math.sin(angle)
        const speed = 40 + ((e.id * 31 + i * 43) % 81)
        const travel = ship ? 18 + (t * speed) / 60 : turret ? 15 + 18 * u : r * 0.95 * Math.sqrt(u)
        const size = ship ? 8 + (i % 7) : mine ? 4 : 6
        place(
          0,
          x + vx * travel,
          y + vy * travel + (turret ? 8 * u : 0),
          z + Math.sin(i * 4) * travel,
          size,
          size * 0.53,
          u,
          ship ? Math.min(1, (1 - u) * 0.72) : 0.92 * (1 - u),
          angle + u * 4,
        )
      }
      if (ship)
        for (let i = 0; i < budget.smoke; i++) {
          const age = t - i * 2
          if (age < 0) continue
          const v = age / 90,
            d = 20 + 48 * v
          place(
            3,
            x + Math.sin(i * 7) * (29 + 15 * v),
            y + Math.cos(i * 7) * 23 - 44 * v,
            z + 10,
            d,
            d,
            v,
            0.43 * (1 - v),
            i,
          )
        }
    }
    for (const e of plates) {
      const age = s.tick - e.tick,
        u = age / 32,
        x = e.x + e.side * 22
      flash(x, e.y, DEPTH.plane, 18, age, 6, e.tick)
      if (debris) {
        const chip = e.side < 0 ? debris.L : debris.R
        projection.place(chip.mesh.position, e.x, e.y, DEPTH.plane)
        chip.mesh.quaternion.copy(projection.camera.quaternion)
        if (layered) chip.mesh.rotateX(-0.18).rotateY(0.12 * Math.sin(e.tick * 0.029))
        chip.mesh.scale.setScalar((projection.unit * chip.mesh.position.dot(forward)) / DEPTH.plane)
        chip.pose(age, quality.tier)
      } else
        for (let i = 0; i < 3; i++)
          place(
            0,
            x + e.side * u * (23 + 18 * i),
            e.y - u * (70 - i * 21),
            DEPTH.plane - 24 * u,
            10,
            5,
            u,
            1 - u * u,
            i + u * 5,
          )
    }
    // The explosion already supplies the bright centre of a lethal hit.
    // Draw only grazing splinters here, in the alpha pass, after the blast.
    for (const hit of cannon.impacts)
      if (hit.hp <= 0) {
        const u = (s.tick - hit.tick) / 5
        const kill = bursts.find((e) => e.id === hit.id)
        const direction = kill ? Math.atan2(kill.y - hit.y, hit.x - kill.x) : Math.PI / 2
        for (let j = 0; j < 4; j++) {
          const a = direction + (j - 1.5) * 0.86
          const d = 3 + (j % 2) + u * 6
          place(
            5.5,
            hit.x + Math.cos(a) * d,
            hit.y - Math.sin(a) * d,
            DEPTH.plane - 22,
            7 - 3 * u,
            2.3 - u,
            u,
            0.94 * (1 - u * u),
            a,
          )
        }
      }
    for (const b of batches) {
      b.mesh.visible = b.mesh.count > 0
      if (b.mesh.visible) b.mesh.instanceMatrix.needsUpdate = b.styles.needsUpdate = true
    }
  }
  return {
    root,
    cannon,
    get debris() {
      return debris
    },
    async load() {
      install(await loadDebris(uniforms.heart.value))
    },
    step,
    draw,
    bursts,
    reflection,
    plates,
    get wreck() {
      return wreck
    },
    clear() {
      drop()
      reflection.power = 0
      lastShip = lastTier = 0
      cannon.clear()
      debris?.hide()
      bursts.length = plates.length = 0
      for (const b of batches) {
        b.mesh.count = 0
        b.mesh.visible = false
      }
    },
  }
}
