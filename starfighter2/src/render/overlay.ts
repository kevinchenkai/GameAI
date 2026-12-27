import { lockHints } from './lockHints'
import { chargeHistory, weaponLights, chargeLevel, ceased, sliding } from './weapon'
import { BEAM_TICKS, burstDelay, previewSettings } from '../engine/vfx'
import { beamOpacity, multiplier, canDestroy, effectDelay, effectLifetime, warningRadius } from '../engine/feedback'
import { armorTier } from './gunship'
import { observeLayout, measureBleed, NO_BLEED } from './bleed'
import { t as copy } from '../ui/i18n'
import { MathUtils } from 'three'
import {
  PIKE_WARNING_TICKS,
  FIELD_W as W,
  FIELD_H as H,
  type SimEvent,
  type SimSnapshot,
  type Tuning,
} from '../contract'

const aqua = '#4bffda',
  red = '#ff643d',
  tau = Math.PI * 2
const lerp = MathUtils.lerp

// Keep the first frame and the beam-arrival boundary exact even between simulation ticks.
function animatedAge(ticks: number, lag: number, beam = false) {
  return beam && ticks === BEAM_TICKS ? ticks : Math.max(0, ticks - lag)
}

export function timerFraction(
  remaining: number,
  tuning: Readonly<Tuning>,
  full: boolean,
  auto: boolean,
  enhanced: boolean,
  observedDuration?: number,
) {
  // K3 intentionally reserves visible motion for the final 20 ticks.
  const duration = enhanced
    ? 20
    : (observedDuration ??
      Math.min(
        tuning.holdTimeoutTicks,
        full ? tuning.fullAutoTicks : Infinity,
        auto ? tuning.autoVolleyTicks : Infinity,
      ))
  return Math.min(1, remaining / Math.max(1, duration))
}

// Screen-space markers and projectiles remain visible even behind a banking ship.
export function createOverlay(
  canvas: HTMLCanvasElement,
  trace?: (
    signal:
      | 'charging'
      | 'cut'
      | 'ceased'
      | 'sliding'
      | 'arrived'
      | 'fracture'
      | 'cracked'
      | 'crackImpact'
      | 'held'
      | 'dim'
      | 'pointer'
      | 'gain'
      | 'clearCount'
      | 'solid'
      | 'discs'
      | 'ready'
      | 'cancel'
      | 'burst'
      | 'warning'
      | 'muzzle'
      | 'socket'
      | 'effects'
      | 'mult'
      | 'full'
      | 'candidate'
      | 'dissolve'
      | 'crystal'
      | 'markers',
    id: number,
    volleyTick?: number,
  ) => void,
  settings = previewSettings(''),
  initialEncounter?: {
    paint(ctx: CanvasRenderingContext2D, snapshot: SimSnapshot, alpha: number, tuning: Readonly<Tuning>): void
    captions(ctx: CanvasRenderingContext2D, snapshot: SimSnapshot, alpha: number): void
  },
) {
  let encounter = initialEncounter
  const ctx = canvas.getContext('2d')!
  let bleed = NO_BLEED,
    sx = 1,
    sy = 1,
    hitFrame = 0
  let fades: { paint: CanvasGradient; box: [number, number, number, number] }[] = []
  const resize = () => {
    const scale = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(canvas.clientWidth * scale)
    canvas.height = Math.round(canvas.clientHeight * scale)
    bleed = measureBleed(canvas)
    sx = canvas.width / (W + bleed.left + bleed.right)
    sy = canvas.height / (H + bleed.top + bleed.bottom)
    ctx.setTransform(sx, 0, 0, sy, bleed.left * sx, bleed.top * sy)
    ctx.lineCap = 'round'
    // Rounds are removed 20 units past the field. Dissolve them there instead of cutting them off.
    fades = []
    const fade = (x0: number, y0: number, x1: number, y1: number, box: [number, number, number, number]) => {
      const paint = ctx.createLinearGradient(x0, y0, x1, y1)
      paint.addColorStop(0, '#0000')
      paint.addColorStop(1, '#000')
      fades.push({ paint, box })
    }
    const { left, top, right, bottom } = bleed,
      w = W + left + right,
      h = H + top + bottom
    if (top) fade(0, 0, 0, -20, [-left, -top, w, top])
    if (bottom) fade(0, H, 0, H + 20, [-left, H, w, bottom])
    if (left) fade(0, 0, -20, 0, [-left, -top, left, h])
    if (right) fade(W, 0, W + 20, 0, [W, -top, right, h])
  }
  function wipe() {
    ctx.clearRect(-bleed.left, -bleed.top, W + bleed.left + bleed.right, H + bleed.top + bleed.bottom)
  }
  // The hit frame belongs to the screen edge, so it is drawn after the marks have been trimmed.
  function finish() {
    if (fades.length) {
      ctx.save()
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'destination-out'
      for (const { paint, box } of fades) {
        ctx.fillStyle = paint
        ctx.fillRect(...box)
      }
      ctx.restore()
    }
    if (hitFrame > 0) {
      ctx.strokeStyle = red
      ctx.lineWidth = hitFrame
      ctx.strokeRect(-bleed.left, -bleed.top, W + bleed.left + bleed.right, H + bleed.top + bleed.bottom)
    }
  }
  resize()
  observeLayout(canvas, resize)
  const enhanced = settings.enabled,
    hints = lockHints(settings)
  const effects: SimEvent[] = []
  const history = chargeHistory(),
    lights = weaponLights(ctx)
  // A legacy ring follows the actual timer window. A replay seek can begin
  // mid-window, so keep tuning as the fallback until a new deadline is observed.
  let lastDeadline: number | undefined
  let observedDuration: number | undefined
  let fullAt = -100,
    prior = 0
  const gained = new Map<number, number>()
  function advance(s: SimSnapshot, events: readonly SimEvent[]) {
    if (enhanced) {
      history.advance(s, events)
      if (!encounter) hints.advance(s, events)
    }
    for (const event of events) emit(event)
    const p = s.player
    if (!enhanced) {
      const deadline = s.tick + p.autoFireIn
      if (p.autoFireIn < 0) observedDuration = undefined
      else if (lastDeadline !== undefined && deadline !== lastDeadline) observedDuration = p.autoFireIn
      lastDeadline = p.autoFireIn < 0 ? -1 : deadline
    }
    if (p.lockTotal === p.lockCap && prior !== p.lockCap) fullAt = s.tick
    prior = p.lockTotal
  }
  // Cache soft light sprites. No per-projectile blur or full-screen bloom pass.
  function light(color: string) {
    const image = document.createElement('canvas')
    image.width = image.height = 64
    const c = image.getContext('2d')!
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, color + 'd9')
    g.addColorStop(0.32, color + '61')
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
    return image
  }
  const burst = light('#9761ef'),
    weak = light('#d381ff'),
    ion = light('#15dfff'),
    charge = light('#21ffce')
  function glow(img: HTMLCanvasElement, x: number, y: number, w: number, h = w) {
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h)
  }
  function gem(ex: number, ey: number) {
    glow(weak, ex, ey, 30)
    ctx.beginPath()
    ctx.moveTo(ex, ey - 10)
    ctx.lineTo(ex + 9, ey)
    ctx.lineTo(ex, ey + 10)
    ctx.lineTo(ex - 9, ey)
    ctx.closePath()
    ctx.fillStyle = '#cf73f0'
    ctx.fill()
    ctx.strokeStyle = '#edbcff'
    ctx.lineWidth = 1.8
    ctx.stroke()
  }
  function emit(e: SimEvent) {
    if (enhanced && e.t === 'damage') return
    if (settings.bare && e.t !== 'flakSolid' && e.t !== 'despawn') return
    switch (e.t) {
      case 'lockGained':
        gained.set(e.total, e.tick)
        break
      case 'lockLost':
        if (enhanced) effects.push(e)
        break
      case 'enemyFire':
        if (e.pattern === 'fan' || e.pattern === 'fan-aimed') effects.push(e)
        break
      case 'despawn':
        if (
          e.reason === 'fizzle' ||
          (enhanced && e.reason === 'levelEnd' && (e.kind === 'flak' || e.kind === 'bullet'))
        )
          effects.push(e)
        break
      case 'flakSolid':
      case 'kill':
      case 'cancel':
      case 'damage':
      case 'volley':
      case 'playerHit':
      case 'coreBreak':
        effects.push(e)
    }
  }
  function ring(x: number, y: number, r: number, color: string, width = 1.5, start = 0, length = tau) {
    ctx.beginPath()
    ctx.arc(x, y, r, start, start + length)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  function line(x: number, y: number, endX: number, endY: number, color: string, width: number) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(endX, endY)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  function text(value: string, x: number, y: number, color: string) {
    ctx.font = 'bold 14px monospace'
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }
  const reserved: number[] = []
  function particles(
    now: number,
    px: number,
    py: number,
    rx: number,
    ry: number,
    aimRadius: number,
    lag = 0,
    beam = 1,
  ) {
    let scoreCount = 0
    reserved.length = 0
    function tag(label: string, x: number, y: number, color: string) {
      const w = ctx.measureText(label).width + 10
      let left = MathUtils.clamp(x - w / 2, 6, W - w - 6)
      let base = MathUtils.clamp(y, 20, H - 9)
      for (let j = 0; j < 8; j++) {
        if (
          Math.abs(base - ry) < aimRadius + 28 &&
          left < rx + aimRadius + 17 &&
          left + w > rx - aimRadius - 17
        )
          left = rx < W / 2 ? rx + aimRadius + 19 : rx - aimRadius - w - 19
        if (Math.abs(base - py) < 32 && left < px + 28 && left + w > px - 28) {
          left = px < W / 2 ? px + 34 : px - w - 34
        }
        if (
          !reserved.some(
            (top, k) =>
              k % 3 === 0 &&
              Math.abs(top - base) < 19 &&
              reserved[k + 1] < left + w &&
              reserved[k + 2] > left,
          )
        )
          break
        base += y < 100 ? 20 : -20
      }
      reserved.push(base, left, left + w)
      ctx.fillStyle = '#050d23cc'
      ctx.fillRect(left, base - 14, w, 18)
      text(label, left + 5, base, color)
    }
    ctx.font = 'bold 14px monospace'
    if (enhanced)
      for (const cut of history.cuts.values()) {
        const age = animatedAge(now - cut.tick, lag, true)
        if (age >= 20) continue
        trace?.('cut', cut.id)
        if (age >= BEAM_TICKS && age < 10) lights.collapse(cut, age - BEAM_TICKS)
        if (age >= BEAM_TICKS) {
          ctx.globalAlpha = Math.min(1, (20 - age) / 7)
          tag(copy('cut'), cut.x, cut.y - 48 - age, '#e9b4ff')
          ctx.globalAlpha = 1
        }
      }
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i],
        ticks =
          now -
          e.tick -
          (enhanced && e.t === 'kill'
            ? burstDelay(e)
            : enhanced && e.t === 'coreBreak'
              ? BEAM_TICKS
              : effectDelay(e))
      if (ticks < 0) continue
      const age = animatedAge(ticks, lag, e.t === 'volley')
      const u =
        age / (enhanced && e.t === 'cancel' ? 48 : enhanced && e.t === 'lockLost' ? 8 : effectLifetime(e))
      if (u >= 1) {
        effects.splice(i, 1)
        continue
      }
      ctx.globalAlpha = 1 - u * u
      switch (e.t) {
        case 'enemyFire': {
          trace?.('muzzle', e.id)
          // Peripheral plasma arcs leave the socket centre clear. Projectiles always win.
          for (const angle of [-0.42, Math.PI - 0.42])
            ring(e.x, e.y, 11 + 3 * u, '#f4ccff', 2.4 - u, angle, 0.84)
          break
        }
        case 'flakSolid':
          // The flash is drawn with the live projectile, never behind a targeting ring.
          break
        case 'lockLost':
          for (let j = 0; j < 4; j++)
            ring(e.x, e.y, 15 + 10 * u, '#80b4c0', 1.8, (j * tau) / 4, 0.7 * (1 - u))
          break
        case 'despawn':
          trace?.('dissolve', e.id)
          ctx.globalAlpha = 1 - u
          for (let j = 0; j < 5; j++)
            ring(e.x, e.y, 8 + u * 12, '#9dafc4', 1.6, (j * tau) / 5 + u, 0.62 * (1 - u))
          break
        case 'volley':
          if (enhanced) {
            const f = Math.min(1, age / BEAM_TICKS),
              width = 1 + e.locks * 0.5
            if (e.locks === 4 && age < 12) {
              ring(e.x, e.y, 5 * (age + 1), '#59ffdfaa', 3 * (1 - age / 12))
              if (age < 8) tag('×4', e.x + 42, e.y - 24 - age, aqua)
            }
            for (const hit of e.hits) {
              if (f === 1) {
                trace?.('arrived', hit.id, e.tick)
                if (hit.kind !== 'turret') glow(charge, hit.x, hit.y, 32)
              } else if (
                effects.some(
                  (o) =>
                    o.tick === e.tick &&
                    ((o.t === 'coreBreak' && o.core === hit.id) || (o.t === 'kill' && o.id === hit.id)),
                )
              ) {
                // The target is gone from simulation, but the beam is still travelling.
                trace?.('held', hit.id, e.tick)
                if (hit.kind === 'core') gem(hit.x, hit.y)
                const r = hit.kind === 'core' ? 24 : hit.kind === 'mine' ? 15 : 21
                ring(hit.x, hit.y, r, '#0b142d', 5)
                ring(hit.x, hit.y, r, '#83d5cb', 2)
                if (hit.kind !== 'core') ring(hit.x, hit.y, r - 5, '#a788ce', 3)
              }
              const opacity = ctx.globalAlpha
              ctx.globalAlpha *= beam
              for (let j = 0; j < hit.locks; j++) {
                const mx = (hit.x + e.x) / 2 + (j - (hit.locks - 1) / 2) * 36 + (hit.x - e.x) * 0.16
                const my = (hit.y + e.y) / 2 + 18,
                  sy = e.y - 12
                const cx = lerp(e.x, mx, f),
                  cy = lerp(sy, my, f)
                ctx.beginPath()
                ctx.moveTo(e.x, sy)
                ctx.quadraticCurveTo(cx, cy, lerp(cx, lerp(mx, hit.x, f), f), lerp(cy, lerp(my, hit.y, f), f))
                ctx.lineWidth = (width + 3) * (1 - u)
                ctx.strokeStyle = '#17ffd74a'
                ctx.stroke()
                ctx.lineWidth = width * (1 - u)
                ctx.strokeStyle = '#68fdec'
                ctx.stroke()
              }
              ctx.globalAlpha = opacity
            }
            if (age >= BEAM_TICKS && age < 10 && e.hits.length >= 2) {
              const mines = e.hits.filter((h) => h.kind === 'mine')
              for (let i = 1; i < mines.length; i++) {
                const a = mines[i - 1],
                  b = mines[i]
                const mx = (a.x + b.x) / 2 + Math.sin(age * 4) * 6,
                  my = (a.y + b.y) / 2 + Math.cos(age * 4) * 6
                line(a.x, a.y, mx, my, aqua, 1.6)
                line(mx, my, b.x, b.y, aqua, 1.6)
              }
            }
            break
          }
          for (const hit of e.hits) {
            glow(charge, hit.x, hit.y, 54)
            for (let j = 0; j < hit.locks; j++) {
              ctx.beginPath()
              ctx.moveTo(e.x, e.y - 12)
              const bend = (j - (hit.locks - 1) / 2) * 36 + (hit.x - e.x) * 0.16
              ctx.quadraticCurveTo((e.x + hit.x) / 2 + bend, (e.y + hit.y) / 2 + 20, hit.x, hit.y)
              ctx.lineWidth = 3 * (1 - u) + 1
              ctx.strokeStyle = '#17ffd774'
              ctx.stroke()
              ctx.lineWidth = 1.7
              ctx.strokeStyle = '#68fdec'
              ctx.stroke()
            }
          }
          break
        case 'cancel':
          trace?.('cancel', e.owner)
          if (enhanced) {
            if (age < 32)
              for (let j = 0; j < e.points.length; j++) {
                const point = e.points[j]
                const f = Math.max(0, (age - 8) / 23)
                const q = f * f
                const turn =
                  Math.atan2(point.y - py, point.x - px) + (j % 2 ? 1 : -1) * 0.42 * Math.sin(Math.PI * f)
                const d = lerp(Math.hypot(point.x - px, point.y - py) + 8 * Math.min(1, age / 8), 20, q)
                if (age < 4) ring(point.x, point.y, 5 + age, '#6df9e6', 1.5 - age * 0.3)
                ctx.save()
                ctx.translate(px + Math.cos(turn) * d, py + Math.sin(turn) * d)
                ctx.rotate(age * 0.17 + j)
                ctx.beginPath()
                ctx.moveTo(0, -5)
                ctx.lineTo(3.4, 0)
                ctx.lineTo(0, 5)
                ctx.lineTo(-3.4, 0)
                ctx.closePath()
                ctx.fillStyle = '#b8fff1'
                ctx.fill()
                ctx.strokeStyle = '#12debd'
                ctx.lineWidth = 1.5
                ctx.stroke()
                ctx.restore()
                trace?.('crystal', j)
              }
            if (age >= 8)
              tag(
                copy('shardGain', e.shards, e.score),
                px < W / 2 ? px + 80 : px - 80,
                py - 28 - age * 0.5,
                aqua,
              )
            if (e.shards >= 8 && age >= 8 && age < 16) ring(px, py, 31 + (age - 8) * 3, '#55ffe799', 2)
            break
          }
          for (const point of e.points) {
            const angle = Math.atan2(point.y - py, point.x - px)
            const distance = lerp(Math.max(20, Math.hypot(point.x - px, point.y - py)), 20, u * u)
            const x = px + Math.cos(angle) * distance,
              y = py + Math.sin(angle) * distance
            line(x - 1.4, y + 3, x + 1.4, y - 3, aqua, 4)
            line(x, y + 1, x + 1.4, y - 3, '#249ba8', 1.5)
          }
          break
        case 'playerHit':
          if (bleed !== NO_BLEED) {
            hitFrame = Math.max(hitFrame, 18 * (1 - u))
            break
          }
          ctx.strokeStyle = red
          ctx.lineWidth = 18 * (1 - u)
          ctx.strokeRect(0, 0, W, H)
          break
        case 'damage':
        case 'kill':
        case 'coreBreak': {
          if (e.t === 'kill') trace?.('burst', e.id)
          if (enhanced && e.t === 'coreBreak') {
            if (age < 10) {
              trace?.('fracture', e.core)
              const cut = history.cuts.has(e.ship)
              if (cut) glow(weak, e.x, e.y, 62 - 4 * age)
              ring(e.x, e.y, 21 * (1 - age / 10), '#8bdeea', 1.8)
              for (let j = 0; j < 6; j++) {
                const angle = (j * tau) / 6 + 0.25,
                  d = 5 + age * (cut ? 2.3 : 1.6)
                ctx.save()
                ctx.translate(e.x + d * Math.cos(angle), e.y + d * Math.sin(angle))
                ctx.rotate(angle + u * 6)
                ctx.fillStyle = '#d08cff'
                ctx.beginPath()
                ctx.moveTo(-2, -3)
                ctx.lineTo(7, 0)
                ctx.lineTo(0, 4)
                ctx.fill()
                ctx.restore()
              }
            }
            // H1 combines the side and the bonus above the corresponding battery.
            if (!encounter && age < 8) tag(copy('coreBonus', e.bonus), e.x, e.y + 38 - 22 * u, aqua)
            break
          }
          if (enhanced && e.t === 'kill') {
            if (scoreCount++ < 3)
              tag((e.mult > 1 ? '×' + e.mult + ' ' : '') + '+' + e.score, e.x, e.y - 14 - 28 * u, '#d5adff')
            break
          }

          const ship = e.t === 'kill' && e.kind === 'gunship'
          const extent = e.t === 'damage' ? 10 : ship ? 70 : 32
          const radius = extent * Math.sqrt(u)
          const impact = e.t === 'damage' && e.by === 'shot'
          const color = impact ? '#a9efff' : e.t === 'coreBreak' ? aqua : '#c3a2ff'
          if (age >= 6 && !ship) ctx.globalAlpha *= 0.45
          glow(impact ? ion : e.t === 'coreBreak' ? charge : burst, e.x, e.y, extent * (1.1 + u * 0.8))
          ring(e.x, e.y, radius * 0.88, color, 2.4 * (1 - u) + 0.5)
          for (let j = 0; j < 13; j++) {
            const theta = j * 2.4,
              dx = Math.cos(theta) * radius,
              dy = Math.sin(theta) * radius
            const k = 0.43 + (j % 4) * 0.13
            line(e.x + dx * k, e.y + dy * k, e.x + dx * (k + 0.18), e.y + dy * (k + 0.18), color, 2)
          }
          if (e.t === 'kill' || e.t === 'coreBreak') {
            const label = e.t === 'kill' ? '+' + e.score : copy('coreBonus', e.bonus)
            const width = e.t === 'kill' ? 48 : 82
            let left = MathUtils.clamp(e.x - width / 2, 6, W - width - 6)
            const base = Math.max(18, e.y - 14 - 30 * u)
            if (
              Math.abs(base - ry) < aimRadius + 22 &&
              left < rx + aimRadius + 10 &&
              left + width > rx - aimRadius - 10
            ) {
              left = rx < W / 2 ? rx + aimRadius + 12 : rx - aimRadius - width - 12
            }
            text(label, left, base, e.t === 'kill' ? '#ceb6ff' : aqua)
          }
        }
      }
      ctx.globalAlpha = 1
    }
  }
  function crackedCore(ex: number, ey: number, age: number, half: boolean) {
    // Leave the centre of the diamond unobstructed, including during a muzzle flash.
    for (const side of half ? [-1, 1] : [-1]) {
      line(ex + 7 * side, ey - 3, ex + 3.8 * side, ey - 1, '#351943', 2)
      line(ex + 3.8 * side, ey - 1, ex + 5 * side, ey + 5, '#351943', 2)
    }
    if (age < 0 || age >= 18) return
    ctx.save()
    ctx.globalAlpha = 1 - age / 18
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) * tau) / 8
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      const r = 10 + age * (i % 2 ? 0.7 : 1.1)
      line(ex + r * dx, ey + r * dy, ex + (r + 6) * dx, ey + (r + 6) * dy, '#e5b4ff', 2)
    }
    ctx.restore()
  }
  function targetGauge(
    e: SimSnapshot['entities'][number],
    ex: number,
    ey: number,
    more: boolean,
    tick: number,
  ) {
    const size = e.kind === 'mine' ? 15 : enhanced && e.kind === 'core' ? 24 : 21
    const lethal = canDestroy(e),
      ink = lethal ? '#96ffea' : aqua
    const core = enhanced && e.kind === 'core'
    const turret = enhanced && e.kind === 'turret'
    const gap = enhanced && lethal && more ? 0.42 : 0
    if (e.kind !== 'mine' || e.locks) {
      ring(ex, ey, size, '#10152b', 4)
      ring(ex, ey, size, '#ac8cca', 1.5)
    }
    const gaugeY = ey + (core || turret ? -1 : 1) * (size + 7)
    const segmented = e.flagship && e.lockHp > 4
    const slots = segmented ? e.lockHp : e.hp
    const step = segmented ? 9 : core ? 18 : enhanced && e.kind === 'turret' ? 19 : 11
    if (segmented && e.coreHit) {
      const age = tick - e.coreHit.tick - BEAM_TICKS
      const hp = e.hp + (age < 0 ? e.coreHit.amount : 0)
      if (hp < slots) {
        crackedCore(ex, ey, age, hp <= slots / 2)
        trace?.('cracked', e.id)
        if (age === 0) trace?.('crackImpact', e.id)
      }
    }
    for (let j = 0; j < slots; j++) {
      const left = ex + (j - slots / 2) * step + 1
      if (segmented) {
        const sx = left + (j < slots / 2 ? -2 : 2)
        ctx.fillStyle = '#100f26'
        ctx.fillRect(sx - 1, gaugeY - 4, 9, 9)
        ctx.fillStyle = j >= e.hp ? '#403659' : j < e.locks ? ink : '#e1aeff'
        ctx.fillRect(sx, gaugeY - 3, 7, 7)
        continue
      }
      line(left, gaugeY, left + step - 4, gaugeY, '#111329', step > 11 ? 8 : 6)
      line(left, gaugeY, left + step - 4, gaugeY, j < e.locks ? ink : '#8376a0', step > 11 ? 5 : 3)
    }
    if (e.locks) {
      const dim =
        enhanced &&
        lethal &&
        e.kind === 'turret' &&
        effects.some((f) => f.t === 'flakSolid' && Math.hypot(f.x - ex, f.y - ey) <= size)
      if (dim) {
        trace?.('dim', e.id)
        ctx.globalAlpha = 0.5
      }
      ring(
        ex,
        ey,
        size,
        core ? (lethal ? '#2c9488' : '#27897c') : ink,
        lethal ? 3.5 : 2.5,
        gap ? Math.PI / 2 + gap : -Math.PI / 2,
        tau * Math.min(1, e.locks / e.hp) - 2 * gap,
      )
      if (dim) ctx.globalAlpha = 1
      if (lethal)
        for (const side of [-1, 1]) {
          if (turret) {
            for (const [color, width] of [
              ['#09132d', 7],
              [ink, 3.5],
            ] as const) {
              line(ex + side * 13, ey - 19, ex + side * 21, ey - 19, color, width)
              line(ex + side * 21, ey - 19, ex + side * 21, ey - 12, color, width)
            }
          } else line(ex + side * (size - 4), ey, ex + side * (size + (core ? 8 : 4)), ey, ink, core ? 4 : 3)
        }
    }
  }
  function draw(...frame: Parameters<typeof paint>) {
    hitFrame = 0
    paint(...frame)
    finish()
  }
  function paint(
    s: SimSnapshot,
    t: Readonly<Tuning>,
    a: number,
    debug: boolean,
    layered: boolean,
    resultTail?: number,
    autoVolley = false,
  ) {
    wipe()
    const p = s.player,
      px = lerp(p.px, p.x, a),
      py = lerp(p.py, p.y, a)
    const x = p.reticle.x + px - p.x,
      y = p.reticle.y + py - p.y,
      r = p.reticle.r
    // Behind the results, finish existing effects without redrawing live targeting.
    if (resultTail !== undefined) {
      particles(s.tick + resultTail, px, py, x, y, r)
      return
    }
    if (enhanced)
      for (const e of s.entities) {
        if (e.kind !== 'gunship') continue
        const q = chargeLevel(e.fireIn)
        const ex = lerp(e.px, e.x, a),
          ey = lerp(e.py, e.y, a)
        if (q) {
          trace?.('charging', e.id)
          const socket = s.entities.find((o) => o.kind === 'core' && o.parent === e.id)
          lights.charge(ex, ey, q, (socket?.x ?? e.x) - e.x)
        }
        if (ceased(e)) trace?.('ceased', e.id)
        if (sliding(e)) {
          trace?.('sliding', e.id)
          lights.exhaust(ex, ey, e.x - e.px, s.tick)
        }
      }
    if (encounter) {
      ctx.save()
      encounter.paint(ctx, s, a, t)
      ctx.restore()
    }
    const beam = s.levelId === 'corona' && effects.some(e => e.t === 'volley')
      ? beamOpacity(s.entities, px, py, a) : 1
    particles(s.tick, px, py, x, y, r, 1 - a, beam)
    const breath = 0.5 + 0.5 * Math.sin((tau * s.tick) / 48)
    let hasCandidate = false
    if (enhanced) {
      ctx.globalCompositeOperation = 'destination-out'
      // Leave alpha headroom for the alternating barrel flash in the world layer.
      ctx.fillStyle = 'rgba(0,0,0,.84)'
      ctx.beginPath()
      ctx.arc(px, py, 26, 0, tau)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      trace?.('effects', s.tick)
      if (p.lockTotal > 0) {
        for (const e of s.entities) {
          if (!e.targetable) continue
          const ex = lerp(e.px, e.x, a),
            ey = lerp(e.py, e.y, a)
          const d = Math.hypot(ex - x, ey - y)
          if (e.locks && d > r + 26) {
            const dx = (ex - x) / d,
              dy = (ey - y) / d
            line(x + dx * r, y + dy * r, ex - dx * 22, ey - dy * 22, '#06142ee0', 3.3)
            line(x + dx * r, y + dy * r, ex - dx * 22, ey - dy * 22, '#73ffddbd', 1.3)
          }
          if (hints.clearNow || hints.danger || e.locks >= e.hp || p.lockTotal >= p.lockCap) continue
          if (ex < 0 || ex > W || ey < 0 || ey > H) continue
          hasCandidate = true
          const guide = e.id === hints.guide
          if (d > 120 || (guide && d > r + 32)) {
            trace?.('pointer', e.id)
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(Math.atan2(ey - y, ex - x))
            if (guide) {
              for (let start = r + 21; start < Math.min(d - 32, r + 34); start += 8) {
                line(start, 0, start + 4, 0, '#06142e', 5)
                line(start, 0, start + 4, 0, '#83f2d7', 2)
              }
            }
            ctx.beginPath()
            ctx.moveTo(r + 18 + breath * 2, 0)
            ctx.lineTo(r + 9, -5)
            ctx.lineTo(r + 9, 5)
            ctx.closePath()
            ctx.lineWidth = 2.6
            ctx.strokeStyle = '#06142e'
            ctx.stroke()
            ctx.fillStyle = '#83f2d7'
            ctx.fill()
            ctx.restore()
          }
          const size = (e.kind === 'mine' ? 15 : 24) + breath * 2
          trace?.('candidate', e.id)
          ctx.beginPath()
          for (const side of [-1, 1])
            for (const v of [-1, 1]) {
              ctx.moveTo(ex + side * (size - 6), ey + v * size)
              ctx.lineTo(ex + side * size, ey + v * size)
              ctx.lineTo(ex + side * size, ey + v * (size - 6))
            }
          if (ey < 36) {
            ctx.moveTo(ex - 5, 9)
            ctx.lineTo(ex, 4)
            ctx.lineTo(ex + 5, 9)
          }
          ctx.strokeStyle = '#061731c0'
          ctx.lineWidth = 4
          ctx.stroke()
          ctx.globalAlpha = 0.68 + 0.32 * breath
          ctx.strokeStyle = '#91ffe5'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      }
    }
    function friendly(ex: number, ey: number) {
      if (!settings.bare) glow(ion, ex, ey, 12, 26)
      line(ex, ey - 5, ex, ey + 6, '#39c9ff88', 4)
      line(ex, ey - 6, ex, ey + 3, '#78efff', 2)
    }
    const drawTargets = () => {
      // A friendly shot crossing the lower band must not paint over the socket.
      if (enhanced)
        for (const e of s.entities) if (e.kind === 'shot') friendly(lerp(e.px, e.x, a), lerp(e.py, e.y, a))

      for (const e of s.entities) {
        const ex = lerp(e.px, e.x, a),
          ey = lerp(e.py, e.y, a)
        if (!enhanced && e.kind === 'shot') friendly(ex, ey)
        if (e.dash) {
          // Follow the committed vector, never the player's current position.
          const { vx, vy, inTicks } = e.dash
          ctx.save()
          ctx.translate(ex, ey)
          ctx.rotate(-Math.atan2(vx, vy))
          if (inTicks > 0) {
            const reach = 36 + (PIKE_WARNING_TICKS - inTicks) * 1.2
            for (const side of [-1, 1]) {
              line(side * 5, 24, side * 5, reach, '#bb83ed88', 1)
              line(side * 7, reach - 7, 0, reach, '#150d32', 5)
              line(side * 7, reach - 7, 0, reach, '#f0a5f6', 2.5)
            }
          } else if (!settings.bare) {
            for (const side of [-1, 1]) line(side * 4, -15, side * 5, -44, '#df85ef93', 2)
          }
          ctx.restore()
        }
        if (!e.h1 && e.kind === 'drone' && e.hpMax > 3 && e.trans === 1) {
          // Violet armour shoulders, below lock markers and all hostile rounds.
          for (const side of [-1, 1]) {
            line(ex + side * 10, ey - 9, ex + side * 17, ey + 2, '#150d32', 5)
            line(ex + side * 10, ey - 9, ex + side * 17, ey + 2, e.hp > 3 ? '#e2a2ff' : '#81669f', 2.5)
          }
        }
        if (e.kind === 'gunship' && e.harmful) {
          if (!settings.bare && !enhanced && armorTier(e.hp, e.hpMax) === 3) {
            for (const side of [-1, 1])
              for (let j = 0; j < 4; j++) {
                const age = ((s.tick + 11 * j) % 44) / 44
                ctx.fillStyle = 'rgba(17,12,36,' + 0.32 * (1 - age) + ')'
                ctx.beginPath()
                ctx.arc(ex + side * (23 + Math.sin(age * 6) * 4), ey - 39 - 35 * age, 4 + age * 9, 0, tau)
                ctx.fill()
              }
          }
          line(ex - 39, ey - 51, ex + 39, ey - 51, '#351831', 4)
          line(ex - 39, ey - 51, ex - 39 + (78 * e.hp) / e.hpMax, ey - 51, '#d58aea', 3)
        }
        if (e.targetable) {
          if (canDestroy(e)) trace?.('ready', e.id)
          if (e.kind === 'core') {
            gem(ex, ey)
            trace?.('socket', e.id)
          }
          targetGauge(e, ex, ey, hasCandidate, s.tick)
        }
        if (debug) {
          ring(ex, ey, e.radius, e.harmful ? red : '#e6e8fa')
          text(e.id + ' ' + e.band, ex + 10, ey - 9, 'white')
        }
      }
    }
    if (!enhanced) drawTargets()
    if (layered) {
      // Leave the approach corridor quiet when a round crosses the aiming lines.
      const crowded = s.entities.some(
        (e) =>
          e.harmful &&
          (e.kind === 'flak' || e.kind === 'bullet') &&
          e.y > y &&
          e.y < py &&
          Math.abs(e.x - px) < 34,
      )
      if (crowded) ctx.globalAlpha = 0.24
      for (const side of [-1, 1]) {
        line(
          px + side * 12,
          py - 18,
          x + side * r * 0.67,
          y + r * 0.74,
          p.lockTotal ? '#59ffdc76' : '#7be9ff36',
          1.1,
        )
      }
      if (crowded) ctx.globalAlpha = 1
    }
    ring(x, y, r, '#031128a6', 3.5)
    ring(x, y, r, '#55edd8c0')
    line(x - 5, y, x + 5, y, aqua, 1.6)
    line(x, y - 5, x, y + 5, aqua, 1.6)
    for (let j = 0; j < p.lockCap; j++) {
      const span = tau / p.lockCap
      if (enhanced && p.lockTotal === p.lockCap) break
      const gap = Math.min(0.09, span * 0.12)
      ring(
        x,
        y,
        r + 4,
        j < p.lockTotal ? aqua : '#91bab988',
        enhanced && j < p.lockTotal && s.tick - (gained.get(j + 1) ?? -100) < 4 ? 5 : 3,
        -Math.PI / 2 + j * span + gap,
        span - gap * 2,
      )
    }
    if (enhanced && p.lockTotal === p.lockCap) {
      trace?.('full', p.lockTotal)
      const inset = Math.max(0, 1 - (s.tick - fullAt) / 7) * 8
      for (let j = 0; j < 4; j++) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(((j + 0.5) * tau) / 4)
        ctx.translate(r + 5 + inset, 0)
        ctx.beginPath()
        ctx.moveTo(-3, -12)
        ctx.lineTo(2, -8)
        ctx.lineTo(2, 8)
        ctx.lineTo(-3, 12)
        ctx.strokeStyle = '#061427'
        ctx.lineWidth = 6
        ctx.stroke()
        ctx.strokeStyle = inset ? '#a4ffdf' : aqua
        ctx.lineWidth = 3.5
        ctx.stroke()
        ctx.restore()
      }
    }
    if (enhanced && p.lockTotal >= 2) {
      trace?.('mult', p.lockTotal)
      const { x: center, y: ty } = multiplier(x, y, r, s.levelId === 'ice')
      const tx = center - 11
      ctx.fillStyle = '#062335ed'
      ctx.fillRect(tx - 3, ty - 11, 28, 22)
      text('×' + p.lockTotal, tx + 2, ty + 5, aqua)
    }
    if (hints.box) {
      const { x: left, y: top, width, height, gain, count, full } = hints.box
      ctx.fillStyle = '#06152ceb'
      ctx.fillRect(left, top, width, height)
      if (count) {
        trace?.('clearCount', count)
        if (!gain) text(copy(full ? 'fullLock' : 'breakCore'), left + 6, top + 15, aqua)
        text(copy('toClear', count), left + 6, top + 33, '#a0eed8')
      }
      if (gain) {
        trace?.('gain', gain)
        text(s.levelId === 'm1b' ? copy('combo', gain) : '+1 → +' + gain, left + 6, top + 15, aqua)
        const span = tau / p.lockCap
        ctx.globalAlpha = 0.35 + 0.6 * breath
        ring(x, y, r + 4, aqua, 3, -Math.PI / 2 + p.lockTotal * span + 0.09, span - 0.18)
        ctx.globalAlpha = 1
      }
    }
    if (p.autoFireIn >= 0) {
      ring(
        x,
        y,
        r - 5,
        enhanced && p.autoFireIn > 20 ? '#85ede45a' : '#85ede4',
        2,
        -Math.PI / 2,
        timerFraction(p.autoFireIn, t, p.lockTotal === p.lockCap, autoVolley, enhanced, observedDuration) *
          tau,
      )
    }
    if (enhanced) drawTargets()
    if (encounter) {
      ctx.save()
      encounter.captions(ctx, s, a)
      ctx.restore()
    }
    trace?.('markers', s.tick)
    // The hollow warning contracts. Only locks fill clockwise.
    for (const e of s.entities) {
      if (e.kind !== 'flak' || e.harmful) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      trace?.('warning', e.id)
      const radius = warningRadius(e.radius, e.trans)
      // A destroyed relay leaves its launched flak alive. Isolate the warning
      // from the burst, without suggesting a new aim point or an extra round.
      if (s.levelId === 'corona' && !s.entities.some(o => o.id === e.owner)) {
        ctx.beginPath()
        ctx.arc(ex, ey, radius + 3, 0, tau)
        ctx.fillStyle = '#080c21db'
        ctx.fill()
        for (const side of [-1, 1]) {
          const x = ex + side * (radius + 5)
          ctx.beginPath()
          ctx.moveTo(x + side * 4, ey - 6)
          ctx.lineTo(x, ey)
          ctx.lineTo(x + side * 4, ey + 6)
          ctx.strokeStyle = '#101328'
          ctx.lineWidth = 4
          ctx.stroke()
          ctx.strokeStyle = '#c9d5ea'
          ctx.lineWidth = 2
          ctx.stroke()
        }
      }
      if (layered) {
        for (let k = 1; k <= 3; k++) {
          const v = (k - ((e.trans * 2) % 1)) / 3.5
          ctx.beginPath()
          ctx.ellipse(ex, ey + 32 * e.trans * v, lerp(radius, 3, v), radius * 0.44, 0, 0, Math.PI)
          ctx.strokeStyle = '#c1bce2a0'
          ctx.lineWidth = 1.2
          ctx.stroke()
        }
      }
      ctx.beginPath()
      ctx.arc(ex, ey, e.radius + 1, 0, tau)
      ctx.fillStyle = '#0d1234d9'
      ctx.fill()
      ctx.setLineDash([2.6, 3.7])
      ring(ex, ey, e.radius - 1.6, '#d4dbea', 1.35)
      ctx.setLineDash([])
      ring(ex, ey, radius, '#080f25', 3.5)
      ring(ex, ey, radius, '#ff9c43', 1.65)
    }
    // A dark surround separates a round from silver armor and bright shock waves.
    // Put all surrounds below the core, before drawing any of the discs.
    for (const e of s.entities) {
      if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      // Darken the ship and crossing tracers, before redrawing the white heart.
      const close = (ex - px) ** 2 + (ey - py) ** 2 < 60 ** 2
      if (close) ring(ex, ey, e.radius + 4.5, '#03071cf0', 7.8)
      else ring(ex, ey, e.radius + 3.6, '#03071cb2', 6.8)
      ring(ex, ey, e.radius + 0.6, '#090e24', 2.8)
    }
    if (p.invuln) ring(px, py, 30, '#75daff', 2)
    ring(px, py, p.coreR + 1, '#001a31', 3)
    if (debug) text('T ' + s.tick + '  X ' + Math.round(px) + ' Y ' + Math.round(py), 12, 704, aqua)
    // Paint every hostile trail before any filled disc, even for overlapping volleys.
    for (const e of s.entities) {
      if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      const flash = e.kind === 'flak' && effects.find((f) => f.t === 'flakSolid' && f.id === e.id)
      // On the transition tick the delta still describes the scrolling mount.
      const fresh = flash && flash.tick === s.tick
      const dx = fresh ? p.x - e.x : e.x - e.px,
        dy = fresh ? p.y - e.y : e.y - e.py
      const k = ((ex - px) ** 2 + (ey - py) ** 2 < 36 ** 2 ? 8 : 12) / (Math.hypot(dx, dy) || 1)
      // A round stays in the simulation beyond the viewport. Don't leave an isolated orange tail.
      if (ex >= -e.radius && ex <= W + e.radius && ey >= -e.radius && ey <= H + e.radius)
        line(ex, ey, ex - k * dx, ey - k * dy, '#ee4916bc', 3.3)
      if (flash) {
        const age = s.tick - flash.tick
        ctx.globalAlpha = 1 - age / 6
        for (let j = 0; j < 6; j++) ring(ex, ey, 15 + age * 1.2, '#f5f8ff', 1.5, (j * tau) / 6, 0.63)
        ctx.globalAlpha = 1
      }
    }
    // Retain the gauge through decorative trails at the muzzle. Live discs stay on top.
    if (enhanced)
      for (const e of s.entities) {
        if (
          e.kind !== 'core' ||
          !e.targetable ||
          !s.entities.some(
            (o) => o.kind === 'bullet' && o.owner === e.parent && Math.hypot(o.x - e.x, o.y - e.y) < 44,
          )
        )
          continue
        if (Math.hypot(e.x - p.x, e.y - p.y) < 46) continue
        targetGauge(e, lerp(e.px, e.x, a), lerp(e.py, e.y, a), hasCandidate, s.tick)
        for (const o of s.entities)
          if (o.kind === 'bullet' && o.owner === e.parent && Math.hypot(o.x - e.x, o.y - e.y) < 44) {
            ring(lerp(o.px, o.x, a), lerp(o.py, o.y, a), o.radius + 1.1, '#070d21', 2)
          }
      }
    for (const e of s.entities) {
      if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      trace?.('solid', e.id)
      ring(ex, ey, e.radius - 0.2, '#ff481c', 1.8)
    }
    // Never obscure a neighbouring bullet's centre with another one's stroke.
    for (const e of s.entities) {
      if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      ctx.beginPath()
      ctx.arc(ex, ey, e.radius - 0.8, 0, tau)
      ctx.fillStyle = (ex - px) ** 2 + (ey - py) ** 2 < 60 ** 2 ? '#ffdf76' : '#ffcf6a'
      ctx.fill()
    }
    trace?.('discs', s.tick)
    // During invulnerability the heart stays visible through the hostile disc.
    // Its rim stays below the disc and the projectile glint is still the last mark.
    ctx.fillStyle = 'white'
    ctx.beginPath()
    ctx.arc(px, py, p.coreR, 0, tau)
    ctx.fill()
    // Raster-align only the glints, so a small highlight survives even on a 1x display.
    // All outlines go underneath all glints, including those from another emitter.
    const dot = Math.max(1.1, 0.82 / sx)
    ctx.beginPath()
    for (const e of s.entities) {
      if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
      const ex = lerp(e.px, e.x, a),
        ey = lerp(e.py, e.y, a)
      const x = (Math.floor((ex + bleed.left) * sx) + 0.5) / sx - bleed.left,
        y = (Math.floor((ey + bleed.top) * sy) + 0.5) / sy - bleed.top
      ctx.moveTo(x + dot, y)
      ctx.arc(x, y, dot, 0, tau)
    }
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#bb4a16'
    ctx.stroke()
    ctx.fillStyle = '#fffaa6'
    ctx.fill()
  }
  return {
    draw,
    advance,
    get danger() {
      return hints.danger
    },
    get clearNow() {
      return hints.clearNow
    },
    get hintBox() {
      return hints.box
    },
    get teaching() {
      return hints.teaching
    },
    reset(next = initialEncounter) {
      encounter = next
      hints.reset()
      history.reset()
      prior = 0
      lastDeadline = observedDuration = undefined
      fullAt = -100
      gained.clear()
      effects.length = 0
      wipe()
    },
  }
}
