import { Group, MathUtils, Mesh, MeshStandardMaterial, type Scene } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { LevelId, SimEvent } from '../contract'
import type { FieldProjection } from './projection'
import asset from '../assets/dock-v1.glb?url'

const ramp = MathUtils.smoothstep

// The M1/B flagship enters at 159 s. An escape or a level-end despawn never opens the gate.
export function dockVictory(level: LevelId | undefined, events: readonly SimEvent[]) {
  if (level !== 'm1b' && level !== 'm1') return
  for (const e of events)
    if (e.t === 'kill' && e.kind === 'gunship' && e.tick >= 159 * 60) return e.tick
}

export function dockPhase(level: LevelId | undefined, tick: number, victory?: number, title = false) {
  const story = level === 'm1b' || level === 'm1'
  const t = !story || title ? 0 : tick
  const breach = ramp(t, 3000, 3940)
  const dawn = ramp(t, 6570, 7560)
  const release = victory === undefined ? 0 : ramp(t - victory, 25, 425)
  return { story, breach, dawn, release, spread: .19 * breach + .43 * dawn + .52 * release }
}
export type DockPhase = ReturnType<typeof dockPhase>

export function prepareDock(source: Group) {
  source.rotation.x = Math.PI / 2
  source.updateMatrixWorld(true)
  function part(name: string, strength: number) {
    const original = source.getObjectByName(name)
    if (!(original instanceof Mesh)) throw Error('Missing dock part ' + name)
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: .46, metalness: .38 })
    material.color.setScalar(strength)
    const model = new Mesh(original.geometry.clone().applyMatrix4(original.matrixWorld), material)
    model.name = name
    return model
  }
  const root = new Group()
  const arm = part('Cradle', .49), wreck = part('Derelict', .48)
  const crown = part('Command', .91)
  root.add(arm, wreck)
  function draw(p: FieldProjection, scroll: number, phase: DockPhase, layered: boolean, title: boolean) {
    root.visible = phase.story && layered && !title
    if (!root.visible) return
    const { breach, dawn, release } = phase
    // Every relocation takes place beyond the camera. Keep foreground machinery below turrets.
    const pass = scroll * 1.09 + 640
    const side = Math.floor(pass / 2720) % 2 ? 1 : -1
    const travel = pass % 2720 - 1580
    p.track(arm.position, side * (270 + breach * 310 + 910*ramp(-travel, 1070, 1580)), travel, 1410)
    arm.scale.set(-side * p.unit, p.unit, p.unit)
    arm.visible = breach < .95
    const lane = scroll * .65 + 1020
    const flank = Math.floor(lane / 2040) % 2 ? 1 : -1
    const y = lane % 2040 - 1220
    const offscreen = ramp(-y, 760, 1220) + ramp(y, 590, 820)
    p.track(wreck.position, flank * (610 - 365*breach + 152*dawn + release*360 + 910*offscreen), y, 1550)
    wreck.rotation.set(.18, -.28, flank * (.46 + .13*Math.sin(scroll*.001)))
    wreck.scale.set(flank*p.unit, p.unit, p.unit)
    wreck.visible = breach > .01 && release < .99
  }
  return { root, crown, draw }
}

export async function loadDock(scene: Scene, warm: (group: Group) => Promise<unknown>) {
  const library = prepareDock((await new GLTFLoader().loadAsync(asset)).scene)
  await warm(library.root)
  library.root.visible = false
  scene.add(library.root)
  return library
}
