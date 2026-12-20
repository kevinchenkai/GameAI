import type { SimEvent, SimSnapshot } from '../contract'

type Damage = Extract<SimEvent, { t: 'damage' }>
export function cannonFX() {
  let barrel = -1,
    fired = -100
  const impacts: Damage[] = []
  // Events outlive step(). Keep only the five ticks needed for the spark fan.
  function step(s: SimSnapshot, events: readonly SimEvent[]) {
    for (let i = impacts.length - 1; i >= 0; i--) if (s.tick - impacts[i].tick >= 5) impacts.splice(i, 1)
    for (const e of events) {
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
    barrelAt(tick: number) {
      return tick >= fired && tick - fired < 2 ? barrel : 0
    },
    age(tick: number) {
      return tick - fired
    },
    clear() {
      impacts.length = 0
      fired = -100
    },
  }
}
