import type { Replay, SimEvent } from '../../src/contract'
import type { createRange } from '../../src/render/range'
import type { createOverlay } from '../../src/render/overlay'
import { createSim, decodeInputs } from '../../src/sim'

// Only used by the test page. Synchronous GPU readback isolates adjacent samples.
// This is a renderer comparison, not an estimate of phone FPS.
export async function shipSamples(
  range: ReturnType<typeof createRange>,
  overlay: ReturnType<typeof createOverlay>,
  replay: Replay,
  kills: number[],
) {
  await range.ready
  const { renderer, fx } = range.inspection
  const gl = renderer.getContext()
  const rgba = new Uint8Array(4)
  const inputs = decodeInputs(replay.inputs),
    events: SimEvent[] = []
  const rows = []
  let links = 0
  let uploadBytes = 0
  const upload = gl.bufferSubData
  const submit = upload.bind(gl)
  gl.bufferSubData = (
    target: number,
    offset: number,
    data: AllowSharedBufferSource,
    start?: number,
    length?: number,
  ) => {
    // Three uses the five-argument overload for active instance ranges.
    if (start !== undefined && ArrayBuffer.isView(data)) {
      const stride = 'BYTES_PER_ELEMENT' in data ? Number(data.BYTES_PER_ELEMENT) : 1
      uploadBytes += length ? length * stride : data.byteLength - start * stride
      return submit(target, offset, data, start, length)
    }
    uploadBytes += data.byteLength
    return submit(target, offset, data)
  }
  const original = gl.linkProgram
  gl.linkProgram = (program) => {
    links++
    original.call(gl, program)
  }
  try {
    for (let pass = 0; pass < 3; pass++) {
      range.clear()
      overlay.reset()
      const sim = createSim(replay.init)
      for (const input of inputs) {
        const tick = sim.snapshot.tick + 1
        // Include both chain flashes and the independent 80 s slowdown.
        const kill = kills.find((k) => tick >= k - 6 && tick <= k + 30)
        const trace = (tick >= 4700 && tick <= 4900) || (tick >= 7195 && tick <= 7230)
        const draw = kill !== undefined || trace || tick === 1 || tick % 240 === 0
        if (draw) await new Promise(requestAnimationFrame)
        links = uploadBytes = 0
        const start = performance.now()
        sim.step(input)
        events.length = 0
        sim.drainEvents(events)
        const s = sim.snapshot
        range.advance(s, events)
        overlay.advance(s, events)
        if (!draw) continue
        const before = performance.now()
        range.draw(s, sim.tuning, 1, true, null)
        const after = performance.now()
        overlay.draw(s, sim.tuning, 1, false, true)
        const hud = performance.now()
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
        const end = performance.now()
        if (kill === undefined && !trace) continue
        if (tick === kill && fx?.wreck?.kill.tick !== tick) throw Error('Missing wreck at ' + tick)
        rows.push({
          pass,
          tick,
          age: kill === undefined ? null : tick - kill,
          weaponLevel: s.player.weaponLevel,
          uploadBytes,
          links,
          update: before - start,
          draw: after - before,
          hud: hud - after,
          readback: end - hud,
          total: end - start,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          programs: renderer.info.programs?.length,
        })
      }
    }
  } finally {
    gl.bufferSubData = upload
    gl.linkProgram = original
  }
  return rows
}
