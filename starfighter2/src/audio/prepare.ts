import type { WarmCue } from './effects'

// The worker is optional. WebViews without module workers synthesize on demand.
export function prepareCues(recorded = false) {
  const prepared = new Map<WarmCue['cue'], WarmCue>()
  try {
    const worker = new Worker(new URL('../h1/warm.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<WarmCue>) => prepared.set(data.cue, data)
    worker.onerror = () => worker.terminate()
    worker.postMessage(recorded)
  } catch {
    // Fall through to the synchronous path inside Effects.
  }
  return prepared
}
