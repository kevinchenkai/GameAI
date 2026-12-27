import type { Kill } from '../engine/vfx'
import { burstDelay } from '../engine/vfx'

// A broad, open wave below all warnings. The 3D layer carries the actual shards.
export function afterglow(ctx: CanvasRenderingContext2D, e: Kill, t: number, ice: boolean) {
  const age = t - e.tick - burstDelay(e)
  if (age < 0 || age >= 72) return
  const u = age/72, f = (1-u)**2
  ctx.save()
  ctx.translate(e.x,e.y)
  ctx.scale(1,ice ? .39 : .77)
  ctx.strokeStyle = ice ? '#a4cefa' : '#d6aaff'
  for (let j=0;j<2;j++) {
    const r = 14 + (240-j*42)*(1-(1-u)**3)
    ctx.lineWidth = j ? 1.6 : 8*f+1
    ctx.globalAlpha = f*(j ? .58 : .32)
    ctx.beginPath()
    for (let i=0;i<4;i++) {
      const angle = Math.PI*.5*i + (ice ? .2 : u*1.3)
      ctx.moveTo(r*Math.cos(angle),r*Math.sin(angle))
      ctx.arc(0,0,r,angle,angle+1.38)
    }
    ctx.stroke()
  }
  ctx.restore()
}
