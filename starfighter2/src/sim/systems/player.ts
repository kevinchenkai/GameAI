import { DRAG_UNIT, type InputIntent } from '../../contract'
import { clamp } from '../core/math'
import type { World } from '../world'

export function updatePlayer(w: World, input: InputIntent) {
  const t = w.tuning, p = w.player
  const dx = input.dragDx / DRAG_UNIT * t.dragSensitivity + input.axisX * t.keySpeed
  const dy = input.dragDy / DRAG_UNIT * t.dragSensitivity + input.axisY * t.keySpeed
  const nx = clamp(p.x + dx, t.boundsLeft, t.boundsRight)
  const ny = clamp(p.y + dy, t.boundsTop, t.boundsBottom)
  const target = clamp((nx - p.x) / 5, -1, 1)
  p.bank += (target - p.bank) * 0.25
  if (p.bank < 1e-4 && p.bank > -1e-4) p.bank = 0
  p.x = nx
  p.y = ny
  if (p.invuln > 0) p.invuln--
  if (input.fire) p.sinceRelease = 0
  else if (p.sinceRelease >= 0) p.sinceRelease++

  // 自动主炮，双管交替。
  if (--p.shotTimer <= 0) {
    const side = p.barrel === 0 ? -1 : 1
    const level = p.weaponLevel ?? 1
    const fire = (offset: number, vx = 0) => {
      const shot = w.spawn('shot', 'plane', p.x + offset, p.y - 18)
      shot.vx = vx
      shot.vy = -t.shotSpeed
      shot.radius = t.shotRadius
      shot.behavior = { type: 'linear' }
    }
    if (level >= 3) {
      fire(-t.barrelOffset)
      fire(t.barrelOffset)
      if (level === 4 && p.barrel === 0) {
        fire(-22, -1.65)
        fire(22, 1.65)
      }
    } else fire(side * t.barrelOffset)
    p.barrel ^= 1
    p.shotTimer = level === 2 ? Math.max(1, t.shotInterval - 1) : t.shotInterval
  }
}
