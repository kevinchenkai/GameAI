import { FIELD_H as HEIGHT, FIELD_W as WIDTH, DRAG_UNIT, type InputIntent, type Tuning } from '../contract'

const directions = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']

export class Controls {
  private held = new Set<string>()
  private active: number | null = null
  private firedDuringDrag = false
  private x = 0
  private y = 0
  private dx = 0
  private dy = 0
  private release: 'lift' | 'mouse' | 'key' | null = null

  reset() {
    this.held.clear()
    this.active = this.release = null
    this.dx = this.dy = 0
  }

  get precise() {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight')
  }

  // Space takes over firing for this mouse drag only after a salvo actually launched.
  confirmKeyVolley() {
    if (this.active !== null) this.firedDuringDrag = true
  }

  read(tuning?: Pick<Tuning, 'keySpeed' | 'dragSensitivity'>): InputIntent {
    const isDown = (a: string, b: string) => Number(this.held.has(a) || this.held.has(b))
    const input = {
      dragDx: Math.round(this.dx * DRAG_UNIT),
      dragDy: Math.round(this.dy * DRAG_UNIT),
      axisX: (isDown('ArrowRight', 'KeyD') - isDown('ArrowLeft', 'KeyA')) as -1 | 0 | 1,
      axisY: (isDown('ArrowDown', 'KeyS') - isDown('ArrowUp', 'KeyW')) as -1 | 0 | 1,
      pointerDown: this.active !== null,
      fire: this.release,
    }
    // The replay axes are ternary. Encode half-speed steps in the existing fixed-point
    // displacement fields, keeping actual pointer state and normal keyboard input intact.
    if (this.precise && tuning && tuning.dragSensitivity > 0) {
      const step = (tuning.keySpeed * DRAG_UNIT) / (2 * tuning.dragSensitivity)
      input.dragDx += input.axisX * Math.round(step)
      input.dragDy += input.axisY * Math.round(step)
      input.axisX = input.axisY = 0
    }
    this.dx = this.dy = 0
    this.release = null
    return input
  }

  // The pointer surface may extend past the field. Travel is always measured against the field.
  bind(field: HTMLElement, enabled: () => boolean, scale = field) {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    field.addEventListener(
      'pointerdown',
      (e) => {
        if (!enabled() || this.active !== null || !e.isPrimary || e.button !== 0) return
        field.setPointerCapture(e.pointerId)
        this.firedDuringDrag = false
        this.active = e.pointerId
        this.x = e.clientX
        this.y = e.clientY
      },
      options,
    )
    const move = (e: PointerEvent) => {
      if (e.pointerId !== this.active) return
      const rect = scale.getBoundingClientRect()
      this.dx += ((e.clientX - this.x) * WIDTH) / rect.width
      this.dy += ((e.clientY - this.y) * HEIGHT) / rect.height
      this.x = e.clientX
      this.y = e.clientY
    }
    field.addEventListener('pointermove', move, options)
    field.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId !== this.active) return
        move(e)
        this.active = null
        if (e.pointerType !== 'mouse') this.release = 'lift'
        else if (!this.firedDuringDrag && this.release !== 'key') this.release = 'mouse'
      },
      options,
    )
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === this.active) this.active = null
    }
    field.addEventListener('pointercancel', cancel, options)
    field.addEventListener('lostpointercapture', cancel, options)
    window.addEventListener(
      'keydown',
      (e) => {
        if (!enabled() || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLButtonElement) return
        if (e.code === 'Space' || directions.includes(e.code)) e.preventDefault()
        if (e.code === 'Space' && !e.repeat) this.release = 'key'
        if (directions.includes(e.code) || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          this.held.add(e.code)
        }
      },
      options,
    )
    window.addEventListener('keyup', (e) => this.held.delete(e.code), options)
    return () => {
      controller.abort()
      this.reset()
    }
  }
}
