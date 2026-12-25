import { BASTION_GUN_X, type SimEvent, type SimSnapshot } from '../contract'

type Damage = Extract<SimEvent, { t: 'damage' }>
export function cannonFX() {
  let barrel = -1,
    fired = -100
  const impacts: Damage[] = []
  const muzzles: { x: number; y: number; tick: number; id: number }[] = []
  // Events outlive step(). Keep only the five ticks needed for the spark fan.
  function step(s: SimSnapshot, events: readonly SimEvent[]) {
    for (let i = impacts.length - 1; i >= 0; i--) if (s.tick - impacts[i].tick >= 5) impacts.splice(i, 1)
    for (let i = muzzles.length - 1; i >= 0; i--) if (s.tick - muzzles[i].tick >= 3) muzzles.splice(i, 1)
    for (const e of events) {
      // An aimed shot leaves the drone before movement. The event itself is at its origin.
      if (e.t === 'enemyFire' && e.pattern === 'aimed')
        muzzles.push({ id: e.id, x: e.x, y: e.y + 10, tick: e.tick })
      if (e.t === 'enemyFire' && (e.pattern === 'twin' || e.pattern === 'trident')) {
        for (const dx of e.pattern === 'twin' ? [-BASTION_GUN_X, BASTION_GUN_X] : [0])
          muzzles.push({ id: e.id, x: e.x + dx, y: e.y, tick: e.tick })
      }
      if (e.t === 'spawn' && e.kind === 'shot') {
        barrel = e.x < s.player.x ? -1 : 1
        fired = e.tick
      }
      // Shot damage carries the projectile's contact point AND the target ID.
      // The matching despawn has the same position but only the projectile ID.
      if (
        e.t === 'damage' &&
        e.by === 'shot' &&
        !impacts.some((hit) => hit.id === e.id && e.tick - hit.tick < 3)
      )
        impacts.push(e)
    }
  }
  return {
    step,
    impacts,
    muzzles,
    barrelAt(tick: number) {
      return tick >= fired && tick - fired < 2 ? barrel : 0
    },
    age(tick: number) {
      return tick - fired
    },
    clear() {
      impacts.length = muzzles.length = 0
      fired = -100
    },
  }
}
