import { afterEach, expect, test, vi } from 'vitest'
import { fleetUrl, sceneryUrls, StageDownloads } from '../../src/h1/stage-downloads'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function hold(_path: string, options: RequestInit) {
  return new Promise<Response>((_, reject) => {
    options.signal!.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')))
  })
}

test('downloads are opt-out, stage-specific, and never include unused legacy or low-tier resources', () => {
  const fetch = vi.fn(hold)
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads()
  files.prepare('ice', new URLSearchParams(), true)
  files.prepare('ice', new URLSearchParams('prefetch=0'), false)
  files.prepare('corona', new URLSearchParams('scenery=legacy&units=legacy'), false)
  expect(fetch).not.toHaveBeenCalled()
  files.prepare('ice', new URLSearchParams('quality=low'), false)
  expect(fetch.mock.calls.map(([path]) => path)).toEqual([fleetUrl.ice, ...sceneryUrls('ice', false).slice(0,2)])
  files.prepare('corona', new URLSearchParams('units=legacy'), false)
  expect(fetch.mock.calls.slice(0,3).every(([,opt]) => opt.signal!.aborted)).toBe(true)
  expect(fetch.mock.calls.slice(3).map(([path]) => path)).toEqual(sceneryUrls('corona', false))
  files.clear()
  expect(fetch.mock.calls.every(([,opt]) => opt.signal!.aborted)).toBe(true)
})

test('a flight claims in-flight data once, even if the remaining prefetches are dropped', async () => {
  const fetch = vi.fn(async (path: string) => new Response(path))
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads(), marks = {}
  const {signal} = new AbortController()
  files.prepare('ice', new URLSearchParams(), false)
  const first = files.read(fleetUrl.ice, signal, marks)
  files.clear()
  expect(await (await first).text()).toBe(fleetUrl.ice)
  expect(marks).toHaveProperty('prefetched')
  expect(fetch).toHaveBeenCalledTimes(4)
  await files.read(fleetUrl.ice, signal, {})
  expect(fetch).toHaveBeenCalledTimes(5)
})

test('a bad speculative response retries on entry instead of poisoning fallback', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, {status:503})).mockResolvedValueOnce(new Response('ok'))
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads(), marks = {}
  files.prepare('ice', new URLSearchParams('scenery=legacy'), false)
  expect(await (await files.read(fleetUrl.ice, new AbortController().signal, marks)).text()).toBe('ok')
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(marks).not.toHaveProperty('prefetched')
})

test('aborting a claimed request cancels it without retry', async () => {
  const fetch = vi.fn(hold)
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads(), controller = new AbortController()
  files.prepare('corona', new URLSearchParams('scenery=legacy'), false)
  const request = files.read(fleetUrl.corona, controller.signal, {})
  controller.abort()
  await expect(request).rejects.toMatchObject({name:'AbortError'})
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('stale downloads expire and leave a normal request available', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(hold).mockResolvedValueOnce(new Response('first'))
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads()
  files.prepare('ice', new URLSearchParams(), false)
  await vi.advanceTimersByTimeAsync(8001)
  fetch.mockResolvedValueOnce(new Response('retry'))
  const file = await files.read(sceneryUrls('ice',false)[0], new AbortController().signal, {})
  expect(await file.text()).toBe('retry')
  expect(fetch).toHaveBeenCalledTimes(5)
  files.clear()
})

test('a claimed prefetch can finish after 8 seconds without aborting and downloading twice', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn((_path: string, options: RequestInit) => new Promise<Response>((resolve, reject) => {
    const complete = setTimeout(() => resolve(new Response('fleet')), 8600)
    options.signal!.addEventListener('abort', () => {
      clearTimeout(complete)
      reject(new DOMException('cancelled', 'AbortError'))
    })
  }))
  vi.stubGlobal('fetch', fetch)
  const files = new StageDownloads(), marks = {}
  files.prepare('ice', new URLSearchParams('scenery=legacy'), false)
  await vi.advanceTimersByTimeAsync(1500)
  const result = files.read(fleetUrl.ice, new AbortController().signal, marks)
  files.clear()
  await vi.advanceTimersByTimeAsync(7100)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][1].signal!.aborted).toBe(false)
  expect(await (await result).text()).toBe('fleet')
  expect(marks).toHaveProperty('prefetched')
})
