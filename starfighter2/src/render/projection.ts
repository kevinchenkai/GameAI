import { PerspectiveCamera, Vector3, Vector4 } from 'three'

import { FIELD_W as WIDTH, FIELD_H as HEIGHT } from '../contract'
import { NO_BLEED, type Bleed } from './bleed'
export { WIDTH, HEIGHT }
export const DEPTH = { plane: 1000, below: 1250, far: 1600 } as const

// Advance once per simulation tick. Drawing twice or skipping a display frame must not change the pan.
export class CameraPan {
  private current = 0
  private previous = 0

  reset() {
    this.current = this.previous = 0
  }

  advance(x: number) {
    this.previous = this.current
    this.current += ((WIDTH / 2 - x) * 0.32 - this.current) * 0.093
  }

  sample(alpha: number) {
    return (1 - alpha) * this.previous + alpha * this.current
  }
}

// +Y is the flight direction and +Z is up. The deck has a fixed world scale.
// Gameplay anchors instead intersect the camera ray at their intended altitude.
export class FieldProjection {
  // Always frames the field exactly. Every gameplay anchor is resolved through it.
  readonly camera = new PerspectiveCamera(38, WIDTH / HEIGHT, 1, 4200)
  // Renders the scene. The same eye with a wider frustum when the canvas exceeds the field.
  readonly view = this.camera.clone()
  // Origin and size of the rendered area in field units, for screen-space shaders.
  readonly frame = new Vector4(0, 0, WIDTH, HEIGHT)
  bleed = NO_BLEED
  private readonly ray = new Vector3()
  private tilt = 0
  unit = 1

  constructor() {
    this.setView(true, 0)
  }

  setBleed(bleed: Bleed) {
    this.bleed = bleed
    const { left, top, right, bottom } = bleed
    this.frame.set(-left, -top, WIDTH + left + right, HEIGHT + top + bottom)
    if (bleed === NO_BLEED) this.view.clearViewOffset()
    else this.view.setViewOffset(WIDTH, HEIGHT, -left, -top, this.frame.z, this.frame.w)
  }

  setView(layered: boolean, pan: number) {
    const fov = layered ? 38 : 16
    this.tilt = ((layered ? 43 : 12) * Math.PI) / 180
    this.unit = (2 * DEPTH.plane * Math.tan((fov * Math.PI) / 360)) / HEIGHT
    if (this.camera.fov !== fov) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
      this.view.fov = fov
      this.view.updateProjectionMatrix()
    }
    this.camera.rotation.set(this.tilt, 0, layered ? pan * 0.00065 : 0, 'ZXY')
    this.camera.updateMatrixWorld()
    this.view.rotation.copy(this.camera.rotation)
    this.view.updateMatrixWorld()
  }

  // A fixed reference plane, independent of camera steering. Positive travel
  // moves the scenery towards the camera, with the shortest spans at the top.
  track(out: Vector3, across: number, travel: number, depth: number) {
    const sin = Math.sin(this.tilt),
      cos = Math.cos(this.tilt)
    return out.set(across * this.unit, depth * sin - (travel * this.unit) / cos, -depth * cos)
  }

  place(out: Vector3, x: number, y: number, depth: number) {
    const ray = this.ray.set((2 * x) / WIDTH - 1, 1 - (2 * y) / HEIGHT, 0).unproject(this.camera)
    return out.copy(ray).multiplyScalar((-depth * Math.cos(this.tilt)) / ray.z)
  }
}
