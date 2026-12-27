import type { StageId } from '../contract'
import ice from '../assets/ice-v3.glb?url'
import corona from '../assets/corona-v2.glb?url'
import rift from '../assets/rift-v1.glb?url'
import heliostat from '../assets/heliostat-v1.glb?url&no-inline'
import blue from '../assets/rift-sky.webp?url'
import dark from '../assets/umbra-sky.webp?url'
import frost from '../assets/frost.webp?url'

export const fleetUrl = { ice, corona }

export function sceneryUrls(id: StageId, low: boolean) {
  if (id === 'corona') return [heliostat, dark]
  return low ? [rift, blue] : [rift, blue, frost]
}

async function download(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal })
  if (!response.ok) throw Error('Stage asset HTTP ' + response.status)
  return response.blob()
}

interface Pending {
  controller: AbortController
  timer: ReturnType<typeof setTimeout>
  started: number
  data: Promise<Blob | undefined>
}

// One result screen, at most four compressed files. No scene, audio or GPU work.
// select() synchronously claims a file before the corresponding loader first awaits.
export class StageDownloads {
  private pending = new Map<string, Pending>()

  prepare(id: StageId, params: URLSearchParams, saveData: boolean) {
    this.clear()
    if (saveData || params.get('prefetch') === '0') return
    const paths = params.get('scenery') === 'legacy' ? [] : sceneryUrls(id, params.get('quality') === 'low')
    if (params.get('units') !== 'legacy') paths.unshift(fleetUrl[id])
    for (const path of paths) {
      const controller = new AbortController()
      const started = performance.now()
      // Only unclaimed speculative work expires. A flight owns its own cancellation.
      const timer = setTimeout(() => controller.abort(), 8000)
      const data = download(path, controller.signal).catch(() => undefined).finally(() => clearTimeout(timer))
      this.pending.set(path, { controller, timer, started, data })
    }
  }

  async read(path: string, signal: AbortSignal, marks: Record<string, number>) {
    if (signal.aborted) throw new DOMException('Stage changed', 'AbortError')
    const job = this.pending.get(path)
    if (!job) return download(path, signal)
    this.pending.delete(path)
    clearTimeout(job.timer)
    const cancel = () => job.controller.abort()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      const blob = await job.data
      if (signal.aborted) throw new DOMException('Stage changed', 'AbortError')
      if (blob) {
        marks.prefetched = Math.min(marks.prefetched ?? Infinity, job.started)
        return blob
      }
    } finally {
      signal.removeEventListener('abort', cancel)
    }
    return download(path, signal)
  }

  clear() {
    for (const job of this.pending.values()) {
      clearTimeout(job.timer)
      job.controller.abort()
    }
    this.pending.clear()
  }
}
